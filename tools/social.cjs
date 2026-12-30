'use strict'
const {randomBytes}=require('node:crypto')
const {deflateRawSync,inflateRawSync}=require('node:zlib')
const K=require('./runtime.cjs')
// Chat never enters game orders, saves or the spectator stream.
function chat(sender,msg,peers,game,config,send){
  if(sender.id<0||!sender.stream)return {error:'Wähle zuerst einen Platz.'}
  const to=msg.to
  if(!(to==='all'||to==='team'||Number.isInteger(to)&&to>=0&&to<8))return {error:'Ungültiger Empfänger.'}
  if(typeof msg.text!=='string'||msg.text.length>240)return {error:'Maximal 240 Zeichen pro Nachricht.'}
  const body=msg.text.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu,' ').trim()
  if(!body)return {error:'Die Nachricht ist leer.'}
  const now=performance.now()
  sender.sentAt=(sender.sentAt||[]).filter(n=>now-n<4000)
  if(sender.sentAt.length>=6)return {error:'Warte kurz vor der nächsten Nachricht.'}
  sender.sentAt.push(now)
  const members=[...peers.values()].filter(p=>p.stream&&p.id>=0)
  const ally=p=>config.coop!=null||config.shared||(game?game.allied(sender.id,p.id):config.sides[p.id]===config.sides[sender.id])
  const targets=members.filter(p=>p===sender||to==='all'||to==='team'&&ally(p)||to===p.id)
  if(to!=='all'&&targets.length<2)return {error:'Niemand aus diesem Kreis ist verbunden.'}
  const data={kind:'chat',to,from:sender.id,text:body,clock:game?.clock??null}
  for(const p of targets)send(p,data)
  return {delivered:targets.length}
}
// Position signals are private room messages, including in a shared campaign.
// They never become orders, appear on the public tape or require a running clock.
function teamSignals(seats,actor,send,now=()=>performance.now()){
  const history=new WeakMap()
  let serial=0
  return (g,sender,value)=>{
    if(!g||g.result||!sender?.stream||sender.watch||sender.id<0||g.teams[actor(sender)]?.out||
       !value||typeof value.type!=='string'||!Object.hasOwn(K.mapSignals,value.type))return {error:'Ungültiger Befehl.'}
    const from=sender.id,team=actor(sender),time=now(),{type,reply}=value
    const members=seats()
    if(members[from]!==sender)return {error:'Wähle zuerst einen Platz.'}
    const recent=history.get(g)||new Map()
    history.set(g,recent)
    for(const [id,item] of recent)if(time-item.at>60000)recent.delete(id)
    const parent=reply!=null?recent.get(reply):null
    if(reply!=null&&(type!=='signalReply'||!parent||!parent.to.has(sender)||parent.answered.has(sender)||
       parent.type==='signalReply'||members[parent.from]!==parent.sender))return {error:'Dieses Signal ist nicht mehr aktiv.'}
    const point=parent?.point??value.point
    if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y)||point.x<0||point.y<0||point.x>g.W||point.y>g.H)
      return {error:'Wähle ein gültiges Ziel.'}
    const to=new Set(members.filter(p=>p?.stream&&!p.watch&&p!==sender&&(!parent||p===parent.sender)&&
      !g.teams[actor(p)]?.out&&g.allied(team,actor(p))))
    if(!to.size)return {error:'Kein verbündeter Mitspieler ist verbunden.'}
    const slot=parent?'lastReply':'lastSignal'
    if(sender[slot]>time)return {error:'Warte kurz vor dem nächsten Signal.'}
    sender[slot]=time+(parent?800:1700)
    const packet={kind:'mapSignal',id:++serial,from,team,type,point:{x:point.x,y:point.y},clock:g.clock,reply:parent?.id}
    if(type!=='signalReply')recent.set(packet.id,{id:packet.id,sender,from,type,point:packet.point,to,at:time,answered:new Set()})
    parent?.answered.add(sender)
    for(const p of [sender,...to])send(p,packet)
    return {delivered:to.size}
  }
}
// Co-command annotations live for a few seconds on connected clients only.
// Always derive authorship, unit ownership and building types on the server.
function warTable(seats,actor,send,now=()=>performance.now()){
  const recent=new WeakMap()
  // Only the shared realm needs authorship. It belongs to the running
  // room, never to the simulation, recorded commands or spectators.
  const authors=new WeakMap()
  const shared=(g,p)=>K.sharedRealm(g)&&g.settings.edition>=101&&!p.watch&&seats()[p.id]===p
  const troop=(u,id)=>u?.kind==='unit'&&u.hp>0&&!u.inside&&u.team===id&&K.musterTypes.includes(u.type)
  const busy=u=>u.job!=='idle'||u.operation||u.guard||u.duty||u.follow||u.after?.length||u.transit||u.waitBoat
  function partnerOrders(g,p){
    if(!shared(g,p))return
    const ids=[],members=seats(),team=actor(p)
    for(const [id,seat] of authors.get(g)||[]){
      const u=g.get(id)
      if(!troop(u,team)||!busy(u)||u.guardPost){authors.get(g).delete(id);continue}
      if(seat!==p.id&&members[seat]?.stream&&actor(members[seat])===team)ids.push(id)
    }
    return ids
  }
  function issue(g,p,c){
    const id=actor(p)
    if(!shared(g,p)||!c.ids?.length)return K.issue(g,id,c)
    const before=[]
    for(const uid of new Set(c.ids)){
      const u=g.get(uid)
      if(troop(u,id))before.push([u,u.path,u.order,u.duty,u.after?.length,u.guard])
    }
    const answer=K.issue(g,id,c)
    if(answer.error&&!answer.n)return answer
    const owners=authors.get(g)||new Map()
    authors.set(g,owners)
    // setJob clears the path. Also cover queued commands and patrols.
    // A mixed selection can include troops that ignored this order.
    for(const [u,path,order,duty,queued,guard] of before){
      if(u.path===path&&u.order===order&&u.duty===duty&&u.after?.length===queued&&u.guard===guard)continue
      if(!busy(u)||u.guardPost||c.action==='halt')owners.delete(u.id)
      else owners.set(u.id,p.id)
    }
    return answer
  }
  const dispatch=(g,p,packet,echo=false)=>{
    if(!g||g.result||!p?.stream||p.watch||seats()[p.id]!==p||!g.teams[actor(p)]||g.teams[actor(p)].out)return false
    const team=actor(p),msg={kind:'warTable',from:p.id,team,...packet}
    let delivered=0
    for(const q of seats()){
      if(!q?.stream||q.watch||q===p&&!echo||g.teams[actor(q)]?.out||!g.allied(team,actor(q)))continue
      send(q,msg)
      if(p!==q)delivered++
    }
    return delivered
  }
  const pos=p=>({x:p.x,y:p.y})
  return {
    issue,partnerOrders,
    signal(g,p,value){
      const rejected={error:'Ungültiger Befehl.'}
      if(!g||g.result||!value||!p||p.watch||seats()[p.id]!==p)return rejected
      const allowed=v=>v&&Number.isFinite(v.x)&&Number.isFinite(v.y)&&v.x>=0&&v.y>=0&&v.x<=g.W&&v.y<=g.H
      const {type,point,start}=value
      if(!['camera','private','claim','arrow'].includes(type)||type!=='private'&&!allowed(point)||
         type==='arrow'&&(!allowed(start)||K.dist2(start,point)<24**2))return rejected
      const times=recent.get(p)||{},time=now()
      if(times[type]>time)return {error:'Warte kurz vor dem nächsten Signal.'}
      times[type]=time+(type==='arrow'?900:450)
      recent.set(p,times)
      const packet={type}
      if(type!=='private')packet.point=pos(point)
      if(type==='arrow')packet.start=pos(start)
      const delivered=dispatch(g,p,packet,type==='arrow'||type==='claim')
      return delivered===false?rejected:{delivered}
    },
    note(g,p,c,b){
      if(!g||g.result||!p||p.watch||!seats().some(q=>q?.stream&&q!==p&&g.allied(actor(p),actor(q))))return
      const id=actor(p)
      if(c.action==='build'&&b?.team===id)return dispatch(g,p,{type:'build',key:b.type,point:pos(b)})
      if(c.action==='queue'&&Object.hasOwn(K.techs,c.type)){
        const site=g.get(c.target)||g.get(c.ids?.[0])
        if(site?.team===id&&site.kind==='building')return dispatch(g,p,{type:'study',key:c.type,point:pos(site)})
      }
      if(!['attack','march','move','raidVillage','secure','engage','patrol','villageGuard','stand','halt'].includes(c.action))return
      const ids=(c.ids||[]).filter(k=>{
        const u=g.get(k)
        return u?.team===id&&u.kind==='unit'&&!K.units[u.type].civil&&u.hp>0&&!u.inside
      })
      if(ids.length)dispatch(g,p,{type:'force',key:c.action,ids})
    }
  }
}
const token=()=>randomBytes(20).toString('hex')
// Spectators have a separate capability. Delayed frames are shared and
// reference only the connections that were present when the frame was made.
function gallery(write,send){
  const watches=new Map(),pending=new Set()
  let key=token(),bytes=0,epoch=0,orderIndex=0,nextFrame=0
  const changes=new Map()
  let charts={}
  function round(){
    epoch++;orderIndex=0;nextFrame=0;changes.clear();charts={}
  }
  function enqueue(json,seconds,who){
    const links=(who?[who]:[...watches.values()]).filter(p=>p?.stream).map(p=>[p,p.stream])
    if(!links.length)return
    const generation=epoch
    const flush=data=>{
      for(const [p,stream] of links){
        if(p.stream!==stream||stream.destroyed||p.epoch>generation)continue
        p.epoch=generation
        write(p,data)
      }
    }
    if(seconds===0){flush(json);return 0}
    // Keep one compressed copy regardless of spectator count. The timer
    // must not retain the much larger raw frame through a closure.
    const packed=deflateRawSync(json,{level:1}),size=packed.byteLength
    json=null
    if(bytes+size>92*1024*1024){
      // Never fall back to live delivery when a busy match exceeds the buffer.
      for(const [p] of links)p.stream?.destroy()
      return
    }
    bytes+=size
    const timer=setTimeout(()=>{
      pending.delete(timer);bytes-=size
      if(links.some(([p,stream])=>p.stream===stream&&!stream.destroyed&&!(p.epoch>generation)))flush(inflateRawSync(packed).toString())
    },seconds*1000)
    pending.add(timer);timer.unref()
    return size
  }
  function reset(){
    for(const timer of pending)clearTimeout(timer)
    pending.clear();bytes=0;round()
  }
  function rotate(){
    key=token();reset()
    for(const p of watches.values())p.writer?.end()
    watches.clear()
  }
  function enter(){
    if(watches.size>=8)return {error:'Die acht Zuschauerplätze sind belegt.'}
    const id=token(),p={watch:true,stream:null,id:-2}
    watches.set(id,p)
    setTimeout(()=>{if(!p.stream)watches.delete(id)},20000).unref()
    return {token:id,watch:true}
  }
  function start(p,game,config,speed,paused){
    const delay=config.delay??30
    if(!game||p.welcomed!==p.stream)send(p,{kind:'watch',delay,waiting:!game})
    p.welcomed=p.stream
    if(!game)return
    // Omniscient map, absolutely no access to participant private messages.
    const state=game.snapshot()
    state.fog=false
    delete state.explored;delete state.memory;delete state.sight
    // The tape contains accepted commands and the initial simulation only.
    // It travels with the delayed starting snapshot, never ahead of that view.
    const tape=game.recorder?.export(game,true)
    enqueue(JSON.stringify({kind:'start',watch:true,delay,seat:0,seq:0,state,speed,paused,tape}),delay,p)
  }
  function frame(base,config,state,game){
    const delay=config.delay??30,now=performance.now()
    if(now<nextFrame&&!state.result&&state.started&&!state.paused){
      for(const row of state.nodes)changes.set(row[0],row)
      if(state.rural?.trails)charts.trails=state.rural.trails
      if(state.rural?.history){charts.history=state.rural.history;charts.stride=state.rural.stride}
      return
    }
    if(changes.size||charts.trails||charts.history){
      for(const row of state.nodes)changes.set(row[0],row)
      base=JSON.stringify({...state,nodes:[...changes.values()],rural:state.rural&&{...charts,...state.rural}}).slice(0,-1)
      changes.clear();charts={}
    }
    const orders=game.recorder?.orders||[],extra={events:[],seq:0}
    if(orders.length>orderIndex){
      extra.offset=orderIndex;extra.moves=orders.slice(orderIndex);orderIndex=orders.length
    }
    const size=enqueue(base+','+JSON.stringify(extra).slice(1),delay)||0
    // Bound the rolling window to ~56 MiB on large games. Always include
    // production, map changes, pauses and the last frame of the match.
    nextFrame=now+size*delay*1000/(56*1024*1024)
  }
  return {get key(){return key},rotate,round,enter,start,watches,frame,
    connected:()=>[...watches.values()].some(p=>p.stream)}
}
module.exports={chat,gallery,teamSignals,warTable}
