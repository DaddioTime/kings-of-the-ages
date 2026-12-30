'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs'),plans=require('../tools/attack-plans.cjs')
function field(){
  const g=new K.Game({map:'plains',seed:1552,procedural:true,humans:[0,1,2,3],mode:'teams',
    size:'small',stocks:'rich',startAge:4,housing:25,limit:200,victory:'conquest',fog:false})
  g.nodes=[];g.fauna=[];g.nav.resources()
  const p=(x=0,y=0)=>({x:g.W/2+x,y:g.H/2+y*K.ASPECT})
  const u=g.addUnit('knight',0,p(-690,-45)),v=g.addUnit('ram',2,p(-930,45))
  g.rebuild();g.refreshObjectives()
  const seats=g.teams.map(t=>({id:t.id,stream:true})),[a,enemy,b]=seats
  const room=plans(()=>seats,x=>x.id)
  const packet=x=>room.packet(g,x)
  const change=(x,action,data={})=>room.command(g,x,{action,serial:packet(x)?.serial,...data})
  const propose=(timing='arrival')=>change(a,'propose',{ids:[u.id],point:p(),timing})
  const join=()=>change(b,'join',{ids:[v.id]})
  const step=()=>{g.step();room.step(g)}
  return {g,p,u,v,a,b,enemy,room,packet,change,propose,join,step}
}
test('Angriffsplan · eine neue Formation hebt die Zusage vor dem Aufbruch nicht auf',()=>{
  const {g,u,v,a,b,room,packet,propose,join,step}=field()
  assert.ok(!propose().error&&!join().error)
  for(const cmd of [{action:'formation',type:'line'},{action:'stance',type:'defensive'}]){
    cmd.ids=[v.id]
    const result=K.issue(g,b.id,cmd)
    assert.ok(!result.error,result.error)
    room.override(g,b,cmd)
    assert.equal(packet(b).committed,1)
  }
  const departure=Math.max(packet(b).depart,packet(a).depart)
  while(g.tick<departure)step()
  assert.ok(u.operation&&v.operation)
})

test('Angriffsplan · nach dem Aufbruch bleiben Wegpunkt und Ankunft bei Formationswechsel erhalten',()=>{
  const {g,p,u,a}=field()
  const rec=new K.Recorder(g),waypoint=p(-280,-250),arrival=g.tick+280
  const give=cmd=>{
    const result=K.issue(g,a.id,{ids:[u.id],...cmd})
    assert.ok(!result.error,result.error)
  }
  give({action:'secure',point:p(),start:waypoint,arrival})
  give({action:'formation',type:'line'})
  assert.equal(u.formation,'line')
  assert.deepEqual(u.transit,[waypoint])
  assert.equal(u.operation.arrival,arrival)
  for(let i=0;i<24;i++)g.step()
  const replay=new K.Replay(rec.export(g))
  replay.seek(g.tick)
  assert.ok(replay.verified)
})

test('Angriffsplan · eine blockierende Haltung hat einen konkreten Hinweis',()=>{
  const {g,u,propose,a,packet}=field()
  for(const type of ['stand','passive']){
    assert.ok(!K.issue(g,a.id,{action:'stance',type,ids:[u.id]}).error)
    assert.match(propose().error,/Haltung/)
    assert.equal(packet(a),null)
  }
})

test('Angriffsplan · gleiche Ankunft, getrennte Abmarschzeiten, privater Plan und wiederholbare Befehle',()=>{
  const {g,p,u,v,a,b,enemy,packet,propose,join,step}=field()
  const r=new K.Recorder(g)
  assert.ok(!propose().error);assert.ok(!join().error)
  assert.equal(packet(enemy),null);assert.equal(packet({...a,watch:true}),null)
  const plan=packet(a),second=packet(b)
  assert.equal(plan.routes.length,2);assert.equal(plan.eta,second.eta)
  assert.equal(second.depart,600);assert.ok(plan.depart>second.depart+5/K.STEP)
  const times=[]
  for(let i=0;i<plan.eta+100;i++){
    step()
    if(g.tick===600){assert.ok(v.operation);assert.ok(!u.operation)}
    for(const [j,o] of [u,v].entries())if(!times[j]&&K.dist(o,p())<82)times[j]=g.tick
  }
  assert.equal(packet(a),null)
  assert.ok(times[0]&&times[1]&&Math.abs(times[0]-times[1])<.55/K.STEP,JSON.stringify({times,eta:plan.eta}))
  const data=r.export(g)
  assert.equal(data.orders.length,2);assert.equal(data.orders[0].tick,600)
  assert.equal(data.orders[1].tick,plan.depart)
  const tape=new K.Replay(data);tape.seek(data.end);assert.ok(tape.verified)
})
test('Angriffsplan · gemeinsamer Aufbruch bleibt verfügbar, eigene Anmarschpunkte und Neuzusage',()=>{
  const {g,p,u,v,a,b,enemy,packet,change,propose,join,step}=field()
  const r=new K.Recorder(g)
  propose('departure');join()
  assert.equal(packet(a).depart,packet(b).depart)
  assert.ok(change(enemy,'timing').error)
  assert.ok(change(b,'timing').error)
  assert.ok(!change(a,'timing').error);assert.equal(packet(a).ready,1);assert.ok(packet(b).sync)
  join()
  const waypoint=p(-290,240)
  assert.ok(!change(b,'via',{point:waypoint}).error)
  assert.deepEqual(packet(a).routes[1].via,waypoint)
  assert.ok(change(b,'via',{point:p(-50000,0)}).error)
  while(g.tick<600)step()
  assert.deepEqual(v.transit,[waypoint])
  assert.ok(change(a,'timing').error)
  assert.ok(!change(a,'leave').error)
  assert.equal(packet(a),null);assert.ok(!u.operation)
  const data=r.export(g);assert.deepEqual(data.orders[0].cmd.start,waypoint)
  const tape=new K.Replay(data);tape.seek(data.end);assert.ok(tape.verified)
})
test('Angriffsplan · keine Alleinfahrt ohne Zusage und kein Überschreiben eines neueren Befehls',()=>{
  for(const fail of ['alone','disconnect','newOrder','casualty']){
    const {g,u,v,b,propose,join,room,step}=field()
    propose()
    if(fail!=='alone')join()
    if(fail==='disconnect')b.stream=null
    if(fail==='newOrder')room.override(g,b,{action:'halt',ids:[v.id]})
    if(fail==='casualty')v.hp=0
    g.tick=599;step()
    assert.ok(!u.operation&&!v.operation,fail)
  }
})

test('Angriffsplan · die Vorhut bleibt beim langsamen Trupp bis zum vereinbarten Zielkreis',()=>{
  const {g,p,u,v,a,b,packet,change,propose,step}=field()
  const rider=g.addUnit('knight',2,p(-929,94)),foot=g.addUnit('guard',2,p(-959,62))
  g.rebuild()
  const record=new K.Recorder(g)
  assert.ok(!propose().error)
  assert.ok(!change(b,'join',{ids:[v.id,rider.id,foot.id]}).error)
  const deadline=packet(a).eta,group=[v,rider,foot,u],times=group.map(()=>0)
  for(let i=0;i<deadline+80;i++){
    step()
    for(const [index,o] of group.entries())if(!times[index]&&K.dist(o,p())<82)times[index]=g.tick
  }
  assert.ok(times.every(t=>t>0)&&Math.max(...times)-Math.min(...times)<1.25/K.STEP,JSON.stringify({times,deadline}))
  const data=record.export(g),playback=new K.Replay(data)
  playback.seek(data.end);assert.ok(playback.verified)
})

test('Ankunft im Nebel · erkundete Brücken statt Luftlinie, keine Auskunft über verdeckte Feindbauten',()=>{
  const g=new K.Game({map:'river',seed:44070,procedural:true,humans:[0,1,2,3],mode:'teams',size:'small',
    stocks:'rich',startAge:4,housing:25,limit:200,victory:'conquest',fog:true,peace:0})
  const y=(g.terrain.bridges[1]+g.terrain.bridges[2])/2,x=g.terrain.riverX(y)
  g.nodes=[];g.fauna=[];g.nav.resources()
  const rider=g.addUnit('knight',0,{x:x-530,y}),point={x:x+425,y}
  g.rebuild();g.refreshObjectives()
  const seats=g.teams.map(t=>({id:t.id,stream:true}))
  const time=()=>{
    const r=plans(()=>seats,p=>p.id),a=seats[0]
    const tag=g.nav.tag,work=g.nav.work
    assert.ok(!r.command(g,a,{action:'propose',ids:[rider.id],timing:'arrival',point}).error)
    const packet=r.packet(g,a)
    assert.equal(g.nav.tag,tag);assert.equal(g.nav.work,work)
    return packet.eta-packet.depart
  }
  g.vision.known[0].fill(0);g.vision.sight[0].fill(0)
  const unseen=time()
  g.vision.known[0].fill(1)
  const discovered=time()
  assert.ok(discovered>unseen+30)
  const bank=g.terrain.bridges[1]
  for(let k=-6;k<=6;k++)g.addBuilding('wall',1,{x:g.terrain.riverX(bank),y:bank+k*24},true)
  g.rebuild()
  assert.equal(time(),discovered)
})
