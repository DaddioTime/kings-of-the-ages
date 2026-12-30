'use strict'
// Optional local room. One Node process owns the simulation and
// serves the standalone game or a separate public browser bundle.
const http=require('node:http')
const https=require('node:https')
const {chat,gallery}=require('./social.cjs')
const {createGzip,constants}=require('node:zlib')
const os=require('node:os')
const {randomBytes}=require('node:crypto')
const fs=require('node:fs')
const path=require('node:path')
const K=require('./runtime.cjs')
// In the slim distribution there is no standalone file. Only serve the
// generated browser assets, never files from the server source folder.
function roomFiles(env){
  if(env.KRONENFURT_WEB_ROOT)return env.KRONENFURT_WEB_ROOT
  const directory=path.join(__dirname,'../KOTA-Web')
  return fs.existsSync(path.join(directory,'index.html'))?directory:''
}
const secret=()=>randomBytes(20).toString('hex')
const privateIP=s=>require("node:net").isIPv4(s)&&/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(s)
function address(){
  const interfaces=Object.entries(os.networkInterfaces())
  const physical=name=>/^(en\d+|enp|ens|wlan|eth|wlp|Wi-Fi|Ethernet)/i.test(name)
  // Prefer LAN or Wi-Fi over a virtual bridge on hosts with several adapters.
  const ips=interfaces.sort(([a],[b])=>Number(physical(b))-Number(physical(a))).flatMap(([,entries])=>entries)
  return ips.find(entry=>!entry.internal&&entry.family==='IPv4'&&privateIP(entry.address))?.address
}
// Only the shared entity lists are compressed this way. Orders, events,
// checkpoints and visibility still travel on each seat's own stream.
// Rows are emitted in simulation order. An id reuses a row, an array edits
// it, a full object adds one. Absent ids are gone, including after combat.
function displayValue(key,value,paired){
  switch(key){
    case 'path': case 'pathEnd': case 'pushBudget':
    case 'repath': case 'scan': case 'revision': return undefined
    case 'flock': return value?value.map(f=>({id:f.id})):undefined
    // Only paired animation counters are rounded. Positions and the saved
    // simulation do not pass through any lossy conversion.
    case 'cool': return paired?(value>0?Math.ceil(value*100)/100:0):value
    case 'timer': return paired?Math.round(value*1000)/1000:value
    case 'stride': return paired?Math.round(value*8)/8:value
    default: return value
  }
}
function displayUnit(row,paired){
  const entry={}
  for(const key of Object.keys(row)){
    const value=displayValue(key,row[key],paired)
    if(value!==undefined)entry[key]=value
  }
  return entry
}
function rosterUpdates(minUnits=200){
  const groups=['units','structures','teams']
  let previous=null,number=0
  function frame(state,motion=false,rawUnits=null){
    // In paired games compare projected values in the delta pass itself.
    // Materialise a whole display roster only for joining/recovering clients.
    const full=()=>JSON.stringify(rawUnits?{...state,units:rawUnits.map(u=>displayUnit(u,true))}:state).slice(0,-1)
    if((rawUnits||state.units).length<minUnits){
      previous=null
      const plain=full()
      return ()=>plain
    }
    // Rows mutate between ticks. Store scalar values and detached JSON
    // for nested fields. No full round trip through the JSON parser just
    // to compare two consecutive frames of a 1600-unit match.
    const baseline=previous,next={number:++number},packet={...state}
    for(const name of groups){
      const index=next[name]=new Map()
      const project=name==='units'&&rawUnits
      packet[name]=(project||state[name]).map(row=>{
        const old=baseline?.[name].get(row.id)
        const copy=old||{}
        let fields,removed,dx=0,dy=0
        const moving=motion&&name==='units'&&old
        for(const key in row){
          const v=project?displayValue(key,row[key],true):row[key]
          if(v===undefined)continue
          const nested=v!==null&&typeof v==='object'
          const value=nested?JSON.stringify(v):typeof v==='number'&&!Number.isFinite(v)?null:v
          // A nested string and its serialized form must remain distinct.
          if(nested?copy[key]?.json===value:copy[key]===value)continue
          const prior=copy[key]
          copy[key]=nested?{json:value}:value
          // An exact displacement costs less than two long decimal positions.
          // Scale by a power of two. Large jumps and subpixel edge cases use
          // absolute values unless the receiver can recover the exact double.
          if(moving&&(key==='x'||key==='y')&&Number.isFinite(prior)&&Number.isFinite(v)){
            const d=(v-prior)*2**46
            if(d&&Number.isSafeInteger(d)&&prior+d/2**46===v){
              if(key==='x')dx=d
              else dy=d
              continue
            }
          }
          if(old)(fields??={})[key]=v
        }
        if(old)for(const key in copy)if(row[key]===undefined||project&&key==='flock'&&!row[key]){
          delete copy[key]
          ;(removed??=[]).push(key)
        }
        index.set(row.id,copy)
        if(!old)return project?displayUnit(row,true):row
        if(dx||dy)return removed?[row.id,dx,dy,fields||{},removed]:fields?[row.id,dx,dy,fields]:[row.id,dx,dy]
        return removed?[row.id,fields||{},removed]:fields?[row.id,fields]:row.id
      })
    }
    previous=next
    const compact=baseline&&JSON.stringify({...packet,frame:number,base:baseline.number}).slice(0,-1)
    // update() writes every seat synchronously before the next step.
    // Only a new or recovering seat needs to serialize the full world.
    let plain
    return p=>{
      const ready=p.changes&&baseline&&p.frame===baseline.number
      if(p.changes)p.frame=next.number
      if(ready)return compact
      plain??=full()
      return p.changes?plain+',"frame":'+next.number:plain
    }
  }
  return {frame,reset(){previous=null}}
}
// A full sight packet is still sent on join and recovery. The three
// fields describe very different things, so a moving scout need not
// resend every remembered structure or an entire unchanged explored map.
function sightUpdate(reader,id,frame){
  if(!reader.patchSight)return frame.full
  const previous=reader.chart
  reader.chart=frame
  if(!previous||previous.id!==id)return frame.full
  const parts=[]
  for(const name of ['sight','memory','known'])if(previous[name]!==frame[name])parts.push('"'+name+'":'+frame[name])
  return parts.length?',"vision":{'+parts.join(',')+'}':''
}
function sightFrame(vision,id){
  const frame={id}
  for(const [name,value] of Object.entries(vision.packet(id)))frame[name]=JSON.stringify(value)
  frame.full=',"vision":{"sight":'+frame.sight+',"memory":'+frame.memory+',"known":'+frame.known+'}'
  return frame
}
// Do not stack more compressed frames behind a blocked socket. Keep both
// commanders at the same simulation tick when a connection falls behind.
// Node reports socket progress separately from queued uncompressed input.
function roomPressure(p,time){
  const res=p.stream
  if(!res||res.destroyed||!res.writableNeedDrain&&
    res.writableLength+(p.writer===res?0:p.writer.writableLength)<=524288){
    p.lag=null
    return ''
  }
  const bytes=res.socket?.bytesWritten||0
  if(!p.lag||p.lag.stream!==res)p.lag={stream:res,bytes,changed:time,since:time}
  const lag=p.lag
  if(lag.bytes!==bytes){lag.bytes=bytes;lag.changed=time}
  if(time-lag.changed>=20000)return 'lost'
  return time-lag.since>=360?'wait':'merge'
}
function createRoom({ip='127.0.0.1',port=0,origin='',tls=null,webRoot='',prefix='/',pairSocket='',stateDirectory=''}={}){
  const publicURL=origin?new URL(origin):null
  // Only a local authenticating proxy on a private Unix socket can supply roles.
  // A normal LAN or online listener never honours role headers.
  const paired=!!pairSocket
  if(paired&&(!path.isAbsolute(pairSocket)||!publicURL||tls||webRoot||port||ip!=='127.0.0.1'))
    throw Error('Ein privater Zweierraum braucht einen Unix-Socket und eine HTTPS-Adresse.')
  const mount=publicURL?.pathname||prefix
  if(!/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(mount)||publicURL&&
      (publicURL.protocol!=='https:'||publicURL.href!==publicURL.origin+mount))
    throw Error('Nutze eine private HTTPS-Adresse mit abschliessendem Schrägstrich, z. B. https://kota.example.org/.')
  if(publicURL&&!tls&&ip!=='127.0.0.1')throw Error('Den HTTPS-Proxy auf die lokale Adresse 127.0.0.1 richten.')
  if(!publicURL&&!tls&&ip!=='127.0.0.1'&&!privateIP(ip))throw Error('Für das Internet wird HTTPS benötigt.')
  const invalidByAddress=new Map()
  const hostKey=secret(),peers=new Map()
  // This is the shipped lesson outside the document root. No file name,
  // map data or simulation options are accepted from the browser.
  const lessons=new Map()
  for(const [key,file] of [['bridge','Twin-Bridges.json'],['gate','Gate-Breach.json']]){
    const source=path.join(__dirname,'..','examples',file)
    if(fs.existsSync(source))lessons.set(key,source)
  }
  const canPractise=(p,key)=>lessons.has(key)&&p.host&&!!p.stream&&!game&&!saved&&(paired||peers.size===1)
  let roomKey=secret(),saved=null
  const shortKey=()=>roomKey.slice(0,18)
  const hostOnly=p=>!p.host?{}:paired?{invite:url+'raum/'}:{invite:url+'#room='+roomKey,watchInvite:url+'#watch='+hall.key,code:shortKey().match(/.{6}/g).join('-')}
  const store=stateDirectory?require('./room-store.cjs').roomStore(stateDirectory,webRoot,paired):null
  const checkpoint=force=>store?.checkpoint(game,speed,paused,force)
  const serveWeb=webRoot?require('./web-files.cjs').webFiles(webRoot):null
  const file=paired||serveWeb?null:fs.readFileSync(path.join(__dirname,'../Kings-of-the-Ages.html'))
  const icon=paired?null:fs.readFileSync(path.join(__dirname,'../favicon.ico'))
  const initialConfig=()=>({delay:30,coop:null,mode:'teams',map:'river',fog:true,pace:K.normalSpeed,maxAge:5,difficulty:'normal',seed:randomBytes(4).readUInt32LE(),...K.setupOptions({procedural:true},'teams')})
  let config=initialConfig()
  let stopping=false,game=null,paused=false,speed=K.normalSpeed,remainder=0,previous=0,timer,url,dirty=false
  const orders=new Set(['fireBlast','groundShot','mendPolicy','sealCut','muster','queue','cancel','rally','gate','build','cancelSite','unassign','march','engage','secure','raidVillage','move','automatic','stand','halt','explore',
    'quarter','planPriority','villageGuard','protectTree','restoreDistrict','autoAssign','queueMove','escortSiege','sketch','planWork','erasePlan','movePlan','dismiss','deliverNow','seekRefuge','resumeShift','care','hunt','unseal','releaseRelic','netPen','freight','pilgrimage','flock','harvest','construct','attack','route','deliver','heal','request','tribute','trade','ship','giveup','reply','link','herd','shelter','sow','autoSeed','stance','formation','patrol','escort','deploy','convert','relic','diplomacy','fish','embark','land','seaway','seaRoute','bell','leave','demolish','reinforce'])
  const seats=()=>(config.shared?[0,1]:K.modes[config.mode].sides).map((_,id)=>Array.from(peers.values()).find(p=>p.id===id))
  // Seats 0 and 2 share the west bank in a default 2 vs 2.
  function partnerSeat(){
    if(saved)return saved.places.find(id=>id!==0)
    if(config.shared)return 1
    const ally=config.sides.findIndex((side,i)=>i>0&&side===config.sides[0])
    return ally<1?1:ally
  }
  // A LAN guest may already have picked green in the 2v2 lobby. Entering
  // co-op only changes the control seat. Restore the previous colour on
  // return to a free match if the current map still supports that slot.
  function reseatPair(){
    if(!paired){
      if(saved||peers.size!==2)return
      const guest=[...peers.values()].find(p=>!p.host)
      if(!guest)return
      if(config.shared||config.coop!=null){
        if(guest.id>1)guest.oldSeat=guest.id
        guest.id=1
      }else if(guest.oldSeat!=null){
        if(guest.oldSeat<K.modes[config.mode].sides.length)guest.id=guest.oldSeat
        delete guest.oldSeat
      }
      return
    }
    for(const v of peers.values()){
      v.id=v.host?0:partnerSeat()
      v.confirmed=false
    }
  }
  const delivery={peakQueued:0,coalesced:0,drops:0}
  const queued=p=>p.stream.writableLength+(p.writer===p.stream?0:p.writer.writableLength)
  const write=(p,json)=>{
    if(!p?.stream||p.stream.destroyed)return
    const writer=p.writer
    const bytes=queued(p)
    delivery.peakQueued=Math.max(bytes,delivery.peakQueued)
    if(bytes>6e6){delivery.drops++;p.stream.destroy();return}
    writer.write('data: '+json+'\n\n')
  }
  const send=(p,data)=>write(p,JSON.stringify(data))
  const hall=gallery(write,send)
  const playerId=p=>K.sharedRealm(game)?0:p.id
  const teamSignals=require('./social.cjs').teamSignals(seats,playerId,send)
  const table=require('./social.cjs').warTable(seats,playerId,send)
  const assaultPlans=require('./attack-plans.cjs')(seats,playerId,table.issue)
  const partnerOrders=p=>{
    const orders=table.partnerOrders(game,p)
    if(!orders)return
    const pending=assaultPlans.reserved(game,p)
    return pending.length?[...new Set([...orders,...pending])]:orders
  }
  const privateOrders=p=>({attackPlan:assaultPlans.packet(game,p),partnerOrders:partnerOrders(p)})
  // A fresh round has a soft ready check. A recovered save still requires
  // explicit, binding seat confirmations from every original participant.
  let lastLayout='',revision=0
  const lobby=()=>{
    const order=seats()
    const layout=JSON.stringify([config,order.map(p=>!!p?.stream),!!saved])
    if(lastLayout!==layout){revision++;lastLayout=layout}
    const prepared=order.map(p=>!!p?.stream&&p.readyAt===revision)
    const occupied=order.map((p,i)=>p?(p.stream?'human':'absent'):saved?.places.includes(i)?'reserved':
      (paired||config.shared)&&(i===0||i===partnerSeat())?'expected':'ai')
    const resume=saved&&{practice:!!saved.practice,places:saved.places,tick:saved.game.tick,confirmed:order.map(p=>!!p?.stream&&!!p.confirmed),speed:saved.speed}
    for(const p of peers.values())send(p,{kind:'lobby',seat:p.id,occupied,revision,prepared,canPractise:canPractise(p,'bridge'),canDrillGate:canPractise(p,'gate'),recovery:p.host&&!resume?store?.offer():undefined,config:config.hiddenNations&&!p.host?{...config,civilizations:config.sides.map(()=>-1)}:config,resume,...hostOnly(p)})
  }
  function welcome(p,practice=false){
    if(p.watch)return hall.start(p,game,config,speed,paused)
    if(!game)return lobby()
    p.sight=-1;p.chart=null
    p.frame=0
    send(p,{kind:'start',practice,checkpoint:store?.status(game),seat:p.id,player:playerId(p),seq:p.seq,...privateOrders(p),state:game.snapshot(),members:seats().map(v=>!!v?.stream),speed,paused,...hostOnly(p)})
  }
  let sentTrail=-1,sentHistory=-1
  const rosters=rosterUpdates(paired?0:200)
  const lastGrazing=new WeakMap()
  function update(){
    if(!game)return
    const events=game.events.splice(0)
    const nodes=[]
    for(const n of game.nodes){
      const sent=game.settings.frontier&&n.type==='sheep'&&lastGrazing.get(n)
      const moved=game.settings.frontier&&n.type==='sheep'&&(!sent||n.x!==sent.x||n.y!==sent.y||n.awareUntil!==sent.aware)
      if(K.wild(n.type)||n.amount!==n.sent||moved||n.claimed!==n.wasClaimed||n.leader||n.wasLed){
        const row=[n.id,n.amount,!!n.claimed]
        if(n.type==='sheep'||K.wild(n.type))row.push(n.x,n.y,n.leader||0,n.flip)
        if(n.bred)row.push(true)
        if(n.awareUntil)row[12]=n.awareUntil
        if(n.fellAt!=null){row[10]=n.fellAt;row[11]=n.carvedAt||0}
        if(K.goods[n.type]==='wood'&&game.valley)row.push(null,null,null,null,false,n.sprout||0,n.germinated||0)
        if(moved)lastGrazing.set(n,{x:n.x,y:n.y,aware:n.awareUntil})
        nodes.push(row);n.sent=n.amount;n.wasClaimed=n.claimed;n.wasLed=!!n.leader
      }
    }
    const compact=paired&&[...peers.values()].some(p=>p.stream&&p.changes)
    const project=compact&&!hall.connected()
    const state={
      kind:'state',speed,paused,revision:game.nav.revision,tick:game.tick,clock:game.clock,nextId:game.nextId,nextOrder:game.nextOrder,started:game.started,
      result:game.result,prices:game.prices,relations:game.relations,offers:game.offers,relics:game.relics,fish:game.fish,timers:game.timers,teams:game.teams,structures:game.structures,nodes,
      units:project?null:game.units.map(u=>displayUnit(u,paired))
    }
    if(game.mission)state.mission=game.mission
    if(game.valley){
      const v=game.valley,trail=Math.floor(game.tick/40),history=v.history.at(-1)?.[0]
      // Rates need only both endpoints. The full minute stays on the host.
      state.teams=game.teams.map(t=>({...t,balance:t.balance.length>2?[t.balance[0],t.balance.at(-1)]:t.balance}))
      state.rural={ruins:v.ruins,sanctuaries:v.sanctuaries,landmarks:v.landmarks,charts:v.charts,hill:v.hill,protected:v.protected}
      if(trail!==sentTrail||game.result){state.rural.trails=v.trails;sentTrail=trail}
      if(history!==sentHistory||game.result){
        state.rural.history=v.history;state.rural.stride=v.stride;sentHistory=history
      }
    }
    // Encode the shared world only once, even when eight players join.
    // Sight, identity and private signals remain specific to each seat.
    const motion=compact&&[...peers.values()].every(p=>!p.stream||!p.changes||p.motion)
    const encode=compact?rosters.frame(state,motion,project?game.units:null):null
    const base=compact?null:JSON.stringify(state).slice(0,-1)
    if(hall.connected())hall.frame(base,config,state,game)
    const sight=new Map()
    for(const p of peers.values())if(p.stream){
      const personal={checkpoint:store?.status(game),seq:p.seq,...privateOrders(p),events:events.filter(e=>e.to==null||e.to===playerId(p))}
      let visibility=''
      if(game.vision&&(p.sight!==game.vision.version||dirty)){
        const id=playerId(p)
        if(!sight.has(id))sight.set(id,sightFrame(game.vision,id))
        visibility=sightUpdate(p,id,sight.get(id))
        p.sight=game.vision.version
      }
      write(p,(encode?encode(p):base)+visibility+','+JSON.stringify(personal).slice(1))
    }
    dirty=false
  }
  function simulate(){
    const time=performance.now()
    const delta=Math.min(.24,(time-previous)/1000)
    previous=time
    let merge=false,wait=false
    if(paired&&game)for(const p of peers.values()){
      const status=roomPressure(p,time)
      if(status==='lost'){delivery.drops++;p.stream.destroy();return}
      if(status==='wait')wait=true
      if(status)merge=true
    }
    // Keep pending events and remote baselines intact. A short burst can
    // skip intermediate displays. If it persists, release the event loop
    // to drain both writers instead of simulating beyond either player.
    if(merge&&(wait||!game.started||game.result||paused)){delivery.coalesced++;return}
    if(!game||game.result||paused||!game.started){
      if(dirty)update()
      return
    }
    const before=game.teams[0].age,previousTick=game.tick
    remainder+=delta*speed
    while(remainder>=K.STEP&&!game.result){game.step();assaultPlans.step(game);remainder-=K.STEP}
    if(game.tick===previousTick&&!dirty)return
    if(before!==game.teams[0].age)speed=K.eraRate(game.settings,game.teams[0].age,speed)
    checkpoint(!!game.result)
    if(merge){delivery.coalesced++;dirty=true;return}
    update()
  }
  function pairPresence(person,online){
    if(!paired||!game||game.result)return
    if(!online){paused=true;dirty=true;checkpoint(true)}
    const members=seats().map(p=>!!p?.stream)
    for(const other of peers.values())if(other!==person)send(other,{kind:'presence',members,online})
  }
  function enterPair(role,changes,patchSight,motion){
    const host=role==='host'
    // Reopening the URL reclaims only this account's seat. Retire the old
    // stream and ticket so that a second tab cannot issue competing orders.
    const entry=Array.from(peers).find(([,v])=>v.host===host)
    const person=entry?.[1]||{host,id:host?0:partnerSeat(),seq:0,stream:null}
    if(entry){
      peers.delete(entry[0])
      if(person.stream){
        send(person,{kind:'replaced'})
        person.stream=null
        person.writer.end()
        pairPresence(person,false)
      }
    }
    person.changes=changes===1
    person.patchSight=patchSight===1&&person.changes
    person.motion=motion===1&&person.changes
    const token=secret()
    peers.set(token,person)
    return {token}
  }
  function enter(token,key){
    if(peers.has(token))return {token}
    if(hall.watches.has(token))return {token,watch:true}
    if(key===hall.key)return hall.enter()
    if(key===shortKey())key=roomKey
    if(game)return {error:'Die Partie läuft bereits.'}
    if(key!==hostKey&&key!==roomKey)return {error:'Ungültige Einladung.'}
    const host=key===hostKey
    const options=seats()
    const id=host?0:saved?-1:options.findIndex((p,i)=>i>0&&!p)
    if(!host&&saved){
      if([...peers.values()].filter(p=>!p.host).length>=saved.places.length-1)return {error:'Alle gespeicherten Plätze sind vergeben.'}
    }else if(id<0||options[id])return {error:'Alle Plätze sind besetzt.'}
    const ticket=secret()
    const place={id,host,stream:null,seq:0}
    peers.set(ticket,place)
    if(!host)setTimeout(()=>{if(!game&&!place.stream&&!place.joined)peers.delete(ticket)},20000).unref()
    return {token:ticket}
  }
  function restore(p,data,practice=false){
    if(!p?.host||game||saved)return {error:'Lade die Datei als Gastgeber in einem neuen, leeren Spielraum.'}
    if(!paired&&peers.size!==1)return {error:'Lade den Spielstand vor der Einladung weiterer Mitspieler.'}
    try{
      const state=K.readRoom(data),g=state.game
      if(paired&&state.places.length!==2)return {error:'Wähle eine Netzwerkpartie für zwei Personen.'}
      config={...g.settings,mode:g.mode,map:g.map,difficulty:g.difficulty,maxAge:g.maxAge,seed:g.seed,fog:g.fog,pace:state.speed}
      config.coop=g.mission?.chapter??null;config.delay=30
      if(g.mission)Object.assign(config,{mode:'duel',sides:[0,1],civilizations:[0,1]})
      roomKey=secret();hall.rotate()
      saved=state;saved.practice=practice;p.confirmed=false;reseatPair()
      lobby()
      return {}
    }catch(e){return {error:'Die Datei ist ungültig oder gehört zu einer anderen Version. Wähle einen gespeicherten Netzwerkspielstand.'}}
  }
  function input(p,msg){
    if(p.watch)return {error:'Eine Zuschauerkarte erlaubt nur das Zuschauen.'}
    if(msg.kind==='warTable')return table.signal(game,p,msg.value)
    if(msg.kind==='mapSignal')return teamSignals(game,p,msg.value)
    if(msg.kind==='chat')return chat(p,msg,peers,game,config,send)
    if(msg.kind==='record'&&p.host&&game?.recorder)return {archive:game.recorder.export(game)}
    if(msg.kind==='practice'){
      const lesson=msg.value??'bridge'
      if(!canPractise(p,lesson))return {error:'Nur für Gastgeber im neuen Spielraum.'}
      try{return restore(p,JSON.parse(fs.readFileSync(lessons.get(lesson),'utf8')),true)}
      catch{return {error:'Die Übung konnte nicht geladen werden.'}}
    }
    if(msg.kind==='recover'){
      if(!p.host||game||saved||!store)return {error:'Nur für Gastgeber im neuen Spielraum.'}
      const archive=store.load()
      return archive?restore(p,archive):{error:'Die Raumsicherung konnte nicht geladen werden.'}
    }
    if(msg.kind==='save'){
      if(!p.host||!game||game.result)return {error:'Nur der Gastgeber kann eine laufende Partie speichern.'}
      return {archive:K.roomSave(game,speed,paused,!!game.mission)}
    }
    if(msg.kind==='prepared'&&!game&&!saved&&p.stream&&!p.host){
      if(msg.value!==revision)return {error:'Die Aufstellung hat sich geändert. Bitte erneut prüfen.'}
      p.readyAt=p.readyAt===revision?0:revision
      lobby();return {}
    }
    if(msg.kind==='ready'&&saved&&!game){
      if(!saved.places.includes(p.id)||!p.stream)return {error:'Wähle zuerst deinen früheren Platz.'}
      p.confirmed=!p.confirmed
      lobby();return {}
    }
    if(paired&&p.host&&((msg.kind==='resetPair'&&game)||(msg.kind==='discard'&&!game&&saved))){
      checkpoint(true)
      game=null;saved=null;paused=false;speed=K.normalSpeed;remainder=0;dirty=false
      config=initialConfig()
      reseatPair();lobby();return {}
    }
    if(msg.kind==='discard'&&p.host&&saved&&!game&&peers.size===1){
      saved=null;p.confirmed=false;roomKey=secret();hall.rotate();config=initialConfig()
      lobby();return {}
    }
    if(msg.kind==='rematch'&&p.host&&game?.result){
      checkpoint(true)
      const repeat=msg.value==='same'&&!game.mission
      if(game.mission&&game.result.winner===0&&config.coop<K.chapters.length-1)config.coop++
      // Let the last delayed frames reach viewers. A new match starts a
      // new stream generation and never interleaves the two worlds.
      game=null;saved=null;paused=false;speed=K.normalSpeed;remainder=0;dirty=false
      if(!repeat){config.seed=randomBytes(4).readUInt32LE();config.expanse=true;config.procedural=true}
      lastLayout=''
      for(const v of peers.values())v.confirmed=false
      for(const [token,v] of peers)if(!v.stream&&!v.host)peers.delete(token)
      lobby()
      return {}
    }
    if(msg.kind==='config'&&p.host&&!game&&!saved){
      if([0,15,30,60,120].includes(msg.delay))config.delay=msg.delay
      if(msg.shared===true){
        if(!paired&&peers.size>2)return {error:'Das gemeinsame Reich hat zwei Plätze.'}
        config.coop=null;config.shared=true
        reseatPair()
      }else if(msg.shared===false)delete config.shared
      if(msg.coop===null){
        config.coop=null
        if(msg.shared===false)reseatPair()
      }else if(msg.shared===false&&msg.coop===undefined)reseatPair()
      if(Number.isInteger(msg.coop)&&K.chapters[msg.coop]){
        if(!paired&&peers.size>2)return {error:'Die gemeinsame Chronik hat zwei Plätze.'}
        delete config.shared
        config.coop=msg.coop;config.mode='duel'
        Object.assign(config,K.setupOptions({...config,sides:[0,1],procedural:true},'duel'))
        reseatPair()
      }
      if(config.coop!=null){lobby();return {}}
      const {mode,map,difficulty,fog,maxAge}=msg
      const previousMode=config.mode
      if(mode!==undefined&&typeof mode==='string'&&Object.hasOwn(K.modes,mode)){
        if(!paired&&[...peers.values()].some(v=>v.id>=K.modes[mode].sides.length))return {error:'Ein belegter Platz würde entfallen.'}
        if(config.mode!==mode)config.sides=K.modes[mode].sides.slice()
        config.mode=mode
      }
      if(typeof map==='string'&&Object.hasOwn(K.maps,map))config.map=map
      if(typeof difficulty==='string'&&Object.hasOwn(K.levels,difficulty))config.difficulty=difficulty
      if(typeof fog==='boolean')config.fog=fog
      if(maxAge===4||maxAge===5)config.maxAge=maxAge
      if(K.speeds.includes(msg.pace))config.pace=msg.pace
      const prefs={}
      for(const name of ['housing','limit','startAge','stocks','victory','relicMode','relicTotal','size','civilizations','sides','open','advances',...K.valleyKeys,'weather','discoveries','wonderTime','relicTime',...Object.keys(K.dynastyOptions({},2)).filter(k=>k!=='dynasty')])if(Object.hasOwn(msg,name))prefs[name]=msg[name]
      if(prefs.sides&&!K.validSides(prefs.sides,K.modes[config.mode].sides.length))return {error:'Es müssen mindestens zwei Teams übrig bleiben.'}
      if(Number.isSafeInteger(msg.seed))config.seed=msg.seed>>>0
      if(prefs.relicTotal===0)delete config.relicTotal
      Object.assign(config,K.setupOptions({...config,...prefs,procedural:true},config.mode))
      if(config.mode!==previousMode||prefs.sides)reseatPair()
      lobby();return {}
    }
    if(!paired&&msg.kind==='seat'&&!game&&!p.host){
      const n=msg.seat
      if(!Number.isInteger(n)||n<1||n>=seats().length||seats()[n])return {error:'Platz belegt.'}
      if(saved&&!saved.places.includes(n))return {error:'Dieser Platz gehört dem Computer.'}
      p.id=n;p.confirmed=false;lobby();return {}
    }
    if(msg.kind==='start'&&p.host&&!game){
      const humans=seats().filter(q=>q?.stream).map(q=>q.id)
      if((paired||config.shared)&&humans.length!==2)return {error:'Warte auf die zweite Person.'}
      if(!humans.includes(0))return {error:'Der Gastgeber ist noch nicht verbunden.'}
      const practice=!!saved?.practice
      if(saved){
        const order=seats()
        if(saved.places.some(id=>!order[id]?.stream||!order[id].confirmed))
          return {error:'Alle bisherigen Mitspieler müssen ihren Platz bestätigen.'}
        game=saved.game;speed=saved.speed;paused=game.started
        saved=null
      }else{
        for(const [token,v] of peers)if(!v.stream)peers.delete(token)
        speed=config.pace??K.normalSpeed
        if(config.coop!=null&&!humans.includes(1))return {error:'Warte auf die zweite Person für die Chronik.'}
        game=config.coop!=null?K.startChapter(config.coop):new K.Game({...config,humans:config.shared?[0]:humans})
        speed=K.eraRate(game.settings,game.teams[0].age,speed)
      }
      hall.round()
      checkpoint(true)
      sentTrail=-1;sentHistory=-1;rosters.reset()
      if(!game.recorder)new K.Recorder(game)
      previous=performance.now();remainder=0
      for(const n of game.nodes)n.sent=n.amount
      for(const v of [...peers.values(),...hall.watches.values()])if(v.stream)welcome(v,practice)
      return {}
    }
    if(!game||game.result)return {error:'Keine laufende Partie.'}
    if(msg.kind==='speed'||msg.kind==='pause'){
      if(!p.host)return {error:'Nur der Gastgeber kann Zeit und Tempo steuern.'}
      if(msg.kind==='speed'&&K.speeds.includes(msg.value))speed=msg.value
      if(msg.kind==='pause'){
        if(paired&&(!game.started||paused)&&seats().filter(q=>q?.stream).length!==2)return {error:'Warte, bis ihr wieder beide verbunden seid.'}
        previous=performance.now()
        if(game.started)paused=!paused
        else {game.begin();paused=false}
        checkpoint(true)
      }
      dirty=true
      return {}
    }
    if(msg.kind==='planAttack'){
      dirty=true
      return assaultPlans.command(game,p,msg.value)
    }
    if(msg.kind==='order'){
      const c=msg.cmd
      if(!c||c.arrival!=null||!orders.has(c.action)||!Number.isSafeInteger(msg.seq)||msg.seq<=p.seq||
         c.type!=null&&typeof c.type!=='string'||c.target!=null&&!Number.isInteger(c.target)||
         c.dest!=null&&!Number.isInteger(c.dest)||
         c.ids!=null&&(!Array.isArray(c.ids)||c.ids.length>K.selectionMax))return {error:'Ungültiger Befehl.'}
      p.seq=msg.seq
      dirty=true
      if(game.settings.shared&&c.action==='giveup'&&!p.host)return {error:'Nur der Gastgeber kann das gemeinsame Reich aufgeben.'}
      if(game.mission&&c.action==='giveup'&&!p.host)return {error:'Nur der Gastgeber beendet das Kapitel.'}
      // The other seat may have issued an order while an F selection
      // was in flight. Record only the troops that actually received it.
      if(msg.value==='field'&&K.sharedRealm(game)&&game.settings.edition>=101&&c.ids?.length){
        const busy=new Set(partnerOrders(p))
        c.ids=c.ids.filter(id=>{
          const u=game.get(id)
          return u?.kind==='unit'&&u.team===playerId(p)&&!u.inside&&u.hp>0&&!game.fieldReserve(u)&&!busy.has(id)
        })
        if(!c.ids.length)return {error:'Zurzeit sind keine Truppen frei.'}
      }
      const {result:{error,b,n},messages}=K.withReasons(()=>table.issue(game,p,c))
      if(!error||n>0)table.note(game,p,c,b)
      if(!error)assaultPlans.override(game,p,c)
      if(game.result)checkpoint(true)
      return {error:n?'':error,message:n?undefined:messages.get(error),id:b?.id}
    }
    return {error:'Unbekannter Auftrag.'}
  }
  const handle=(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    function reply(value,status=200){
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
      res.end(JSON.stringify(value))
    }
    const role=paired?req.headers['x-kronenfurt-role']:null
    if(paired&&role!=='host'&&role!=='guest')return reply({},403)
    const allowed=p=>!!p&&(!paired||p.host===(role==='host'))
    if(paired&&req.method==='POST'&&req.headers.origin!==publicURL.origin)return reply({},403)
    if(!url||req.headers.host!==new URL(url).host||req.headers.origin&&req.headers.origin!==new URL(url).origin)return reply({},403)
    if(req.method==='GET'&&mount!=='/'&&req.url===mount.slice(0,-1)){
      res.writeHead(308,{Location:mount});return res.end()
    }
    if(!req.url.startsWith(mount))return reply({},404)
    req.url=req.url.slice(mount.length-1)
    if(req.headers['sec-fetch-site']==='cross-site'&&req.url!=='/')return reply({},403)
    if(serveWeb&&(req.method==='GET'||req.method==='HEAD')&&serveWeb(req,res))return
    if(!paired&&!serveWeb&&req.url==='/'&&req.method==='GET'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
      return res.end(file)
    }
    if(req.method==='GET'&&req.url.startsWith('/events/')){
      const ticket=req.url.slice(8),p=peers.get(ticket)||hall.watches.get(ticket)
      if(paired&&!p){res.writeHead(204);return res.end()}
      if(!allowed(p))return reply({},403)
      if(p.stream)p.writer.end()
      res.setHeader('X-Accel-Buffering','no')
      p.stream=res;p.joined=true
      p.connectionStart=res.socket.bytesWritten
      const headers={'Content-Type':'text/event-stream; charset=utf-8','Connection':'keep-alive'}
      const compressed=/(^|,\s*)gzip(,|$)/i.test(req.headers['accept-encoding']||'')
      const writer=compressed?createGzip({level:paired?3:1,chunkSize:paired?65536:16384,flush:constants.Z_SYNC_FLUSH}):res
      if(compressed){
        headers['Content-Encoding']='gzip'
        writer.on('error',()=>res.destroy())
        writer.pipe(res)
        res.on('close',()=>writer.destroy())
      }
      p.writer=writer
      res.writeHead(200,headers)
      writer.write('retry: 1200\n\n')
      res.on('close',()=>{
        if(stopping||p.stream!==res)return
        p.stream=null
        pairPresence(p,false)
        if(p.watch){
          setTimeout(()=>{if(!p.stream)hall.watches.delete(ticket)},20000).unref()
          return
        }
        if(!game){
          p.confirmed=false
          lobby()
          if(paired)return
          const timer=setTimeout(()=>{
            if(!game&&!p.stream&&!p.host){peers.delete(req.url.slice(8));lobby()}
          },8000)
          timer.unref()
        }
      })
      welcome(p);pairPresence(p,true);return
    }
    if(icon&&req.method==='GET'&&req.url==='/favicon.ico'){
      res.writeHead(200,{'Content-Type':'image/x-icon','Content-Length':icon.length})
      return res.end(icon)
    }
    const loading=req.url==='/restore'
    if(req.method!=='POST'||(!loading&&req.url!=='/input')||req.headers['content-type']!=='application/json')return reply({},404)
    const loader=loading?peers.get(req.headers['x-kronenfurt']):null
    if(loading&&(!allowed(loader)||!loader.host||game||saved))return reply({error:'Nur für Gastgeber im neuen Spielraum.'},403)
    const maxBody=loading?16*1024*1024:8192
    let data='',size=0
    req.setEncoding('utf8')
    req.on('data',part=>{
      size+=Buffer.byteLength(part)
      if(size<=maxBody)data+=part
    })
    req.on('end',()=>{
      if(size>maxBody)return reply({error:'Die Datei ist zu gross.'},413)
      try{
        const msg=JSON.parse(data)
        if(loading)return peers.get(req.headers['x-kronenfurt'])===loader?reply(restore(loader,msg)):reply({},403)
        if(msg.kind==='join'){
          if(msg.ruleset!=null&&msg.ruleset!==K.ruleset)return reply({error:'Spiel und Raum haben verschiedene Versionen. Aktualisiere das Browserfenster.'},409)
          if(paired)return reply({...enterPair(role,msg.changes,msg.patchSight,msg.motion),ruleset:K.ruleset})
          const address=req.socket.remoteAddress,now=performance.now()
          const attempts=invalidByAddress.get(address)
          if(attempts&&attempts.until>now&&attempts.count>=24)return reply({error:'Zu viele ungültige Einladungen. Bitte kurz warten.'},429)
          const result=enter(msg.token,msg.key)
          if(result.error&&result.error.startsWith('Ungültige')){
            if(!attempts||attempts.until<=now)invalidByAddress.set(address,{until:now+60000,count:1})
            else attempts.count++
          }
          return reply({...result,ruleset:K.ruleset})
        }
        const peer=peers.get(msg.token)||hall.watches.get(msg.token)
        if(!allowed(peer))return reply({error:'Keine Verbindung zum Spielraum.'},403)
        reply(input(peer,msg))
      }catch{return reply({error:'Ungültige Anfrage.'},400)}
    })
  }
  const server=tls?https.createServer(tls,handle):http.createServer(handle)
  const keepalive=setInterval(()=>{
    for(const [a,q] of invalidByAddress)if(q.until<performance.now())invalidByAddress.delete(a)
    for(const p of [...peers.values(),...hall.watches.values()])if(p.stream)p.writer.write(': ping\n\n')
  },12000)
  keepalive.unref()
  const stop=()=>{
    // Closing event streams also emits a late disconnect for each player.
    // Never let those callbacks overwrite the new server's active checkpoint.
    if(stopping)return
    stopping=true
    clearInterval(timer);clearInterval(keepalive);checkpoint(true);hall.rotate()
    for(const p of peers.values())p.writer?.end()
    server.close();server.closeAllConnections()
  }
  return {stop,server,state:()=>game,delivery:()=>({...delivery,streamBytes:[...peers.values()].reduce((n,p)=>
    n+(p.stream?.socket?p.stream.socket.bytesWritten-p.connectionStart:0),0)}),listen:()=>new Promise((resolve,reject)=>{
    server.once('error',reject)
    const endpoint=paired?{path:pairSocket}:{port,host:ip}
    server.listen(endpoint,()=>{
      url=publicURL?.href||(tls?'https://':'http://')+ip+':'+server.address().port+mount
      previous=performance.now();timer=setInterval(simulate,90)
      if(paired)return resolve({url:url+'raum/'})
      resolve({host:url+'#room='+hostKey,guest:url+'#room='+roomKey,watch:url+'#watch='+hall.key,code:shortKey(),url})
    })
  })}
}
module.exports={createRoom,roomFiles,rosterUpdates,sightFrame,sightUpdate,roomPressure}
if(require.main===module){
  const lan=process.argv.includes('--lan')
  const ip=lan?address():'127.0.0.1'
  if(!ip){
    console.error('Keine private Netzwerkadresse gefunden. Prüfe deine WLAN- oder Kabelverbindung.')
    process.exitCode=1
  }else{
    const room=createRoom({ip,webRoot:roomFiles(process.env),stateDirectory:process.env.KRONENFURT_STATE_DIR})
    room.listen().then(({host,guest})=>{
      console.log('\n  KINGS OF THE AGES '+K.release+'    ·    '+(lan?'Lokales Netzwerk':'Auf diesem Mac')+'\n')
      console.log('  Nur für den Gastgeber\n  '+host+'\n')
      console.log('  Einladung für Mitspieler\n  '+guest+'\n')
      console.log('  Lass dieses Fenster während der Partie offen. Ctrl + C beendet den Spielraum.\n')
      if(process.argv.includes('--open')&&process.platform==='darwin')require('node:child_process').spawn('/usr/bin/open',[host])
    }).catch(e=>{console.error(e.message);room.stop();process.exitCode=1})
    process.once('SIGINT',()=>room.stop())
    process.once('SIGTERM',()=>room.stop())
  }
}
