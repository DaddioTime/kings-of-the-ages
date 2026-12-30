'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const {rosterUpdates}=require('../tools/room.cjs')
const K=require('../tools/runtime.cjs')
const clone=data=>JSON.parse(JSON.stringify(data))

// Use the shipped decoder, including the real negotiation in Room.join.
function client(){
  const requests=[]
  const KF={web:{hasRoom:true,inRoom:true},$:()=>({querySelector:()=>({})}),t:s=>s,ruleset:K.ruleset}
  const fetch=(_,opts)=>{requests.push(JSON.parse(opts.body));return new Promise(()=>{})}
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/room.js'),'utf8'),{KF,fetch})
  const app={hud:{showBackdrop(){}}}
  KF.joinRoom(app)
  assert.equal(requests[0].changes,1)
  return {room:app.net,requests}
}
const make=()=>({
  units:Array.from({length:210},(_,id)=>({id,type:'guard',hp:50,x:20+id,y:10,job:{type:'walk',ids:[140,168]}})),
  structures:[{id:408,queue:[{type:'villager',cost:30}]}],teams:[{id:0,food:100},{id:1,food:20}]
})
const read=(encode,seat)=>JSON.parse(encode(seat)+'}')
function match(room,packet,source){
  assert.ok(room.expandRoster(packet))
  const {frame,base,...rest}=packet
  assert.deepEqual(clone(rest),clone(source))
}
test('Spielraum · beide Plätze erhalten vollständige Listen trotz lokaler Vorschau und wechselnder Reihenfolge',()=>{
  const source=make(),server=rosterUpdates(),a=client(),b=client()
  const one={changes:true},two={changes:true},legacy={}
  let encode=server.frame(source)
  const first=read(encode,one)
  match(a.room,first,source);match(b.room,read(encode,two),source)
  first.units[8].job.ids.pop();first.structures[0].queue[0].cost=9999
  first.teams[0].food=55
  source.units[50].job.ids.push(7)
  source.units[51].hp=0
  source.units[29].job=null
  source.units[36].hp=undefined
  delete source.units[66].job
  source.units.splice(19,1)
  source.units.reverse()
  source.units.push({id:507,type:'villager',hp:12})
  source.teams[1].food=0
  encode=server.frame(source)
  const next=read(encode,one)
  assert.equal(next.base,first.frame)
  assert.ok(JSON.stringify(next).length<JSON.stringify(source).length/3)
  match(a.room,next,source);match(b.room,read(encode,two),source)
  assert.deepEqual(read(encode,legacy),clone(source))
})
test('Spielraum · Wiederbeitritt, Wechsel an der Schwelle und Neustart beginnen mit vollständigen Daten',()=>{
  const source=make(),server=rosterUpdates(),one={changes:true},two={changes:true}
  const a=client(),b=client()
  match(a.room,read(server.frame(source),one),source)
  let encode=server.frame(source)
  const other=read(encode,two)
  assert.equal(other.base,undefined)
  match(b.room,other,source)
  const next=read(encode,one)
  assert.ok(next.base);match(a.room,next,source)
  const removed=source.units.splice(0,11)
  match(a.room,read(server.frame(source),one),source)
  assert.equal(a.room.roster,null)
  source.units.push(...removed)
  assert.equal(read(server.frame(source),one).base,undefined)
  server.reset()
  assert.equal(read(server.frame(source),one).base,undefined)
})
test('Spielraum · bei fehlendem Ausgangsstand fordert der Browser vollständige Daten an',()=>{
  const {room,requests}=client()
  let closed=false
  room.waiting=false
  room.stream={close(){closed=true}}
  room.message({kind:'state',frame:6,base:5})
  assert.ok(closed&&room.frozen)
  assert.equal(requests.length,2)
  assert.equal(requests[1].changes,undefined)
})
test('Spielraum · vollständige und kompakte Meldungen einer laufenden Simulation stimmen überein',()=>{
  const {room}=client(),server=rosterUpdates(),seat={changes:true}
  const g=new K.Game({seed:194,mode:'teams',limit:200,humans:[0,2],fog:true})
  for(const t of g.teams)for(let i=0;i<55;i++)g.addUnit('guard',t.id,g.home(t.id))
  g.begin()
  for(let i=0;i<20;i++){
    g.step();g.step()
    const source={tick:g.tick,units:g.units,structures:g.structures,teams:g.teams}
    const packet=read(server.frame(source),seat)
    match(room,packet,source)
  }
})

test('Zweierraum · Sicht, Erinnerung und Erkundung ändern sich je Sitz unabhängig und sind nach dem Wiedereinstieg vollständig',()=>{
  const {sightFrame,sightUpdate}=require('../tools/room.cjs')
  const game=new K.Game({seed:194,mode:'duel',humans:[0,1],limit:200,fog:true})
  const local=new K.Game({snapshot:game.snapshot()})
  const a={patchSight:true},b={patchSight:true}
  const frame=(id=0)=>sightFrame(game.vision,id)
  const parse=(who,s)=>JSON.parse('{"type":"state"'+sightUpdate(who,s.id,s)+'}').vision
  const sync=(who,s,keys=['sight','known','memory'])=>{
    const patch=parse(who,s)
    assert.deepEqual(Object.keys(patch||{}).sort(),[...keys].sort())
    if(patch)local.vision.apply(s.id,patch)
    assert.deepEqual(clone(local.vision.packet(s.id)),clone(game.vision.packet(s.id)))
  }
  sync(a,frame())
  sync(b,frame(1))
  sync(a,frame(),[])
  const pos=game.vision.known[0].indexOf(0)
  assert.ok(pos>=0)
  game.vision.known[0][pos]=1
  sync(a,frame(),['known'])
  game.vision.sight[0][pos]=1
  sync(a,frame(),['sight'])
  const hall={id:777,team:1,hp:60,type:'hall'}
  game.vision.memory[0].set(777,hall)
  sync(a,frame(),['memory'])
  hall.hp--
  sync(a,frame(),['memory'])
  game.vision.memory[0].clear()
  sync(a,frame(),['memory'])
  sync(b,frame(1),[])
  sync(b,frame())
  a.chart=null
  sync(a,frame())
  sync({},frame())
  assert.equal(client().requests[0].patchSight,1)
})
test('Zweierraum · bei Stau Zwischenstände zusammenfassen, ohne noch laufende Verbindungen zu trennen',()=>{
  const {roomPressure}=require('../tools/room.cjs')
  const res={socket:{bytesWritten:100},writableLength:0}
  const seat={stream:res,writer:{writableLength:600000}}
  assert.equal(roomPressure(seat,10),'merge')
  assert.equal(roomPressure(seat,400),'wait')
  for(let i=1;i<50;i++){
    res.socket.bytesWritten+=4096
    assert.equal(roomPressure(seat,i*1000),'wait')
  }
  seat.writer.writableLength=1000
  assert.equal(roomPressure(seat,50000),'')
  res.writableNeedDrain=true
  assert.equal(roomPressure(seat,51000),'merge')
  assert.equal(roomPressure(seat,70999),'wait')
  assert.equal(roomPressure(seat,71000),'lost')
  seat.stream={...res}
  assert.equal(roomPressure(seat,80000),'merge')
  seat.stream=null
  assert.equal(roomPressure(seat,80100),'')
})

test('10.1 · Bewegungsdaten bleiben nach Terrainwechseln, Rücksprüngen und lokalen Änderungen exakt',()=>{
  const a=client(),state=make(),server=rosterUpdates(0),seat={changes:true}
  assert.equal(a.requests[0].motion,1)
  match(a.room,read(server.frame(state,true),seat),state)
  for(let step=1;step<95;step++){
    for(const u of state.units){
      u.x+=Math.sin(u.id+step*.3)*.871
      u.y+=Math.cos(u.id*.1+step)*1.64
      if(u.id%2)u.hp=45+step%5
    }
    state.units[1].x=step%2?4096.0123456789:.000000000000011
    state.units[2].y=.00000000000003*step
    state.units[3].x=19.5
    if(step===4)delete state.units[37].job
    if(step===6)state.units.reverse()
    if(step===7)state.units.pop()
    if(step===14)state.units[8].job={type:'idle'}
    if(step===19)state.units.push({id:410,x:3001,y:680,hp:20,job:null})
    const use=step%15!==0
    const encode=server.frame(state,use),packet=read(encode,seat)
    assert.equal(packet.units.some(r=>Array.isArray(r)&&typeof r[1]==='number'),use)
    if(step===40)match(client().room,read(encode,{changes:true}),state)
    match(a.room,packet,state)
    packet.units[87].x=-100
    if(packet.units[66].job)packet.units[66].job.ids=[]
  }
})

test('Spielraum · Direktvergleich und vollständige Anmeldung liefern die gleiche Ansicht ohne interne Wegdaten',()=>{
  const rows=make().units.map((u,i)=>({...u,cool:i/813-.1,timer:i/99,stride:i/16,path:[{x:200,y:333}],
    pathEnd:44,pushBudget:6,revision:9,repath:12,scan:11,flock:i===2?[{id:600,extra:3}]:undefined}))
  const source={units:null,structures:[],teams:[]},seat={changes:true},server=rosterUpdates(0),viewer=client().room
  const compose=()=>({...source,units:rows.map(({path,pathEnd,pushBudget,revision,repath,scan,flock,...o})=>{
    o.cool=o.cool>0?Math.ceil(o.cool*100)/100:0
    o.timer=Math.round(o.timer*1000)/1000
    o.stride=Math.round(o.stride*8)/8
    if(flock)o.flock=flock.map(f=>({id:f.id}))
    return o
  })})
  for(let i=0;i<8;i++){
    const intact=JSON.stringify(rows),want=compose(),send=server.frame(source,true,rows)
    const update=read(send,seat),first=read(send,{changes:true})
    assert.equal(JSON.stringify(rows),intact)
    assert.equal(source.units,null)
    assert.ok(!JSON.stringify(update).includes('pathEnd'))
    match(viewer,update,want)
    match(client().room,first,want)
    assert.deepEqual(read(send,{}),clone(want))
    rows[2].flock=i%2===0?null:[{id:601,extra:i}]
    rows[6].x+=.25;rows[7].stride+=.09;rows[12].cool-=.11;rows[10].timer+=1/127
    if(i===3)rows.push({...rows[4],id:800})
    if(i===4){rows.splice(70,1);rows.reverse()}
    if(i===5)server.reset()
  }
})
