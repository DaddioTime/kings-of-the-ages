'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
function fleet(n=19,count=2,options={}){
  const g=new K.Game({map:'archipelago',mode:'duel',size:'small',humans:[0,1],seed:44070,procedural:true,
    fog:false,startAge:3,stocks:'rich',housing:25,peace:0,victory:'conquest',...options})
  const h=g.home(1),worker=g.people(0,'villager')[0]
  const site=g.harborSites(0,{x:g.W/2,y:g.H/2}).find(p=>!g.canBuild(0,'dock',p)&&g.nav.route(worker,p.land,25).length)
  assert.ok(site)
  const dock=g.addBuilding('dock',0,site,true);g.rebuild()
  const boats=Array.from({length:count},()=>g.addUnit('ferry',0,g.anchorage(dock)))
  const ids=Array.from({length:n},(_,i)=>g.addUnit(i%3?'guard':'archer',0,worker).id)
  g.rebuild()
  return {g,boats,h,ids,point:{x:h.x,y:h.y},worker}
}
function run(g,s,until=()=>false){
  g.begin()
  for(let i=0;i<Math.round(s/K.STEP)&&!g.result&&!until();i++)g.step()
}
const restored=g=>new K.Game({snapshot:K.validateSnapshot(structuredClone(g.snapshot()))})
const failed=(g,ids,h)=>ids.filter(id=>!g.get(id)||g.islandHere(g.get(id))!==g.islandHere(h))

for(const map of ['archipelago','atolls'])test('9.3 · '+map+' · genügend Fahrten für 19 Personen, auch nach erneutem Laden',()=>{
  const {g,ids,boats,h}=fleet(19,2,{map})
  const before=g.pop(0)
  assert.equal(g.settings.strategy,true)
  const order=K.issue(g,0,{action:'attack',ids,target:h.id})
  assert.ok(!order.error,order.error)
  assert.ok(boats.every(b=>b.job==='board'&&b.shuttle))
  assert.equal(ids.filter(id=>g.get(id).waitBoat).length,3)
  const initial=restored(g)
  run(g,60,()=>boats.some(b=>b.job==='land'))
  assert.ok(boats.some(b=>b.job==='land'&&b.passengers.length))
  assert.equal(g.pop(0),before)
  const mid=restored(g)
  run(g,130,()=>boats.every(b=>!b.shuttle))
  assert.ok(boats.every(b=>!b.shuttle&&!b.passengers.length))
  assert.deepEqual(failed(g,ids,h),[])
  assert.equal(g.pop(0),before)
  assert.ok(ids.some(id=>g.get(id).job==='attack'))
  for(const clone of [initial,mid]){
    run(clone,(g.tick-clone.tick)*K.STEP)
    assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(clone.snapshot()))
  }
  run(g,30)
  assert.ok(h.hp<g.stats(h).max)
})
test('9.3 · Truppen vom Strand abziehen, neue Aufträge und manuell belegte Fähren respektieren',()=>{
  const {g,ids,boats,point,worker}=fleet(10,2)
  assert.ok(!K.issue(g,0,{action:'embark',target:boats[0].id,ids:[worker.id]}).error)
  assert.ok(!K.issue(g,0,{action:'march',point,ids}).error)
  assert.ok(!boats[0].shuttle&&boats[1].shuttle)
  const waiting=ids.find(id=>g.get(id).waitBoat)
  assert.ok(waiting)
  assert.ok(!K.issue(g,0,{action:'halt',ids:[waiting]}).error)
  assert.ok(!g.get(waiting).waitBoat)
  assert.ok(!K.issue(g,0,{action:'halt',ids:[boats[1].id]}).error)
  run(g,.5)
  assert.ok(!boats[1].shuttle&&ids.every(id=>g.get(id).job!=='embark'))
})
test('9.3 · ohne freie Fähre, im Frieden und mit einem Fahrzeug keine Scheinaufträge',()=>{
  const {g,ids,h,worker,point}=fleet(4,0,{peace:5})
  const issue=(action,us=ids)=>K.issue(g,0,{action,point,ids:us,target:h.id})
  assert.match(issue('engage').error,/Friedenszeit/)
  assert.match(issue('attack').error,/Friedenszeit/)
  assert.match(issue('move').error,/freie Fähre/)
  g.settings.peace=0
  const ram=g.addUnit('ram',0,worker)
  assert.match(issue('attack',[ram.id]).error,/Fahrzeuge/)
  assert.ok(ids.every(id=>g.get(id).job==='idle'))
})
test('9.3 · verlorene Sicht während der Überfahrt verrät kein bewegliches Ziel',()=>{
  const {g,ids,h,boats}=fleet(5,1)
  const foe=g.addUnit('guard',1,g.people(1,'villager')[0])
  const last={x:foe.x,y:foe.y}
  assert.ok(!K.issue(g,0,{action:'attack',ids,target:foe.id}).error)
  const sees=g.visible.bind(g)
  g.visible=(o,id)=>o!==foe&&sees(o,id)
  Object.assign(foe,g.nav.closest({x:h.x+310,y:h.y},foe))
  run(g,90,()=>!boats[0].shuttle)
  assert.deepEqual(failed(g,ids,h),[])
  for(const id of ids){
    const o=g.get(id)
    assert.equal(o.target,0);assert.equal(o.operation.kind,'engage')
    assert.equal(o.operation.x,last.x);assert.equal(o.operation.y,last.y)
  }
})
test('9.3 · eine versenkte Fähre gibt ihre wartenden Personen frei',()=>{
  const {g,ids,boats,point}=fleet(10,1)
  assert.ok(!K.issue(g,0,{action:'engage',ids,point}).error)
  boats[0].hp=0;g.cleanup();run(g,1)
  assert.ok(ids.every(k=>g.get(k)&&!g.get(k).waitBoat&&g.get(k).job!=='embark'))
})
test('9.3 · ungültige und fremde Fährbefehle werden abgewiesen',()=>{
  const {g,ids,boats,point}=fleet(4,1)
  assert.ok(K.issue(g,1,{action:'engage',ids,point}).error)
  assert.ok(!boats[0].shuttle)
  assert.ok(!K.issue(g,0,{action:'engage',ids,point}).error)
  const snap=g.snapshot()
  snap.units.find(u=>u.id===boats[0].id).shuttle.action='giveup'
  assert.throws(()=>K.validateSnapshot(snap))
})

test('9.3 · KI lässt eine Reserve zurück, nutzt zwei Boote gemeinsam und schützt die Überfahrt',()=>{
  const {g,boats,ids,h}=fleet(19,2)
  const galley=g.addUnit('galley',0,boats[0])
  const t=g.teams[0]
  t.threat={until:g.clock+7}
  assert.equal(g.islandSortie(0,h),0)
  delete t.threat
  assert.equal(g.islandSortie(0,h),16)
  assert.ok(boats.every(b=>b.shuttle?.realm===1))
  assert.equal(g.islandSortie(0,h),0)
  assert.ok(ids.filter(id=>g.get(id).job==='idle').length>=g.strategy(0).keep)
  run(g,65,()=>boats.some(b=>b.job==='land'))
  assert.ok(g.escortFerry(galley))
  assert.equal(galley.job,'march')
  const ship=boats.find(b=>b.job==='land'),foe=g.addUnit('galley',1,ship)
  assert.ok(g.escortFerry(galley))
  assert.equal(galley.target,foe.id)
  const saved=restored(g)
  run(g,24);run(saved,24)
  assert.ok(ids.some(id=>g.get(id)?.raiding&&g.get(id).raidingTarget===1))
  assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(saved.snapshot()))
})

test('9.3 · angehängter Angriff wartet auf den Marsch und holt Nachzügler beim selben Ufer ab',()=>{
  const {g,boats,ids,h,worker}=fleet(10,1)
  const start=g.nav.closest({x:worker.x-155,y:worker.y+90},worker)
  const issue=(action,params)=>K.issue(g,0,{action,ids,...params}).error
  assert.ok(!issue('move',{point:start}))
  assert.ok(!issue('attack',{target:h.id,append:true}))
  assert.ok(ids.every(id=>g.get(id).job==='walk'&&g.get(id).after[0].target===h.id))
  assert.equal(boats[0].job,'idle')
  run(g,10)
  assert.ok(ids.every(id=>g.get(id).job==='embark'))
  const clone=restored(g),arrived=new Set()
  for(let i=0;i<55&&arrived.size<ids.length;i++){
    run(g,1)
    for(const id of ids){
      const u=g.get(id)
      if(u?.job==='attack'&&u.target===h.id&&g.islandHere(u)===g.islandHere(h))arrived.add(id)
    }
  }
  assert.equal(arrived.size,ids.length)
  run(clone,(g.tick-clone.tick)*K.STEP)
  assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(clone.snapshot()))
})
test('9.3 · Folgeauftrag während des Einsteigens bleibt bis nach der Landung bestehen',()=>{
  const {g,boats,ids,h,worker}=fleet(4,1)
  // Leave enough distance to finish the move before entering the hall’s range.
  const point=g.nav.closest({x:h.x-430,y:h.y+112},worker)
  assert.ok(!K.issue(g,0,{action:'move',point,ids}).error)
  assert.ok(!K.issue(g,0,{action:'attack',target:h.id,ids,append:true}).error)
  run(g,65,()=>boats[0].job==='land')
  assert.ok(boats[0].passengers.every(u=>u.after.length===1))
  const clone=restored(g)
  run(g,40,()=>boats[0].job==='idle')
  assert.ok(ids.every(id=>g.get(id)?.after?.[0].target===h.id))
  run(g,15,()=>ids.every(id=>g.get(id)?.job==='attack'))
  assert.ok(ids.every(id=>g.get(id)?.target===h.id))
  run(clone,(g.tick-clone.tick)*K.STEP)
  assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(clone.snapshot()))
})

test('9.3 · abgewiesene Überfahrt mit Umschalt lässt laufende und freie Truppen unverändert',()=>{
  const {g,ids,h,point,worker}=fleet(2,0)
  g.send(g.get(ids[0]),worker)
  const before=K.worldStamp(g.snapshot())
  const tape=new K.Recorder(g)
  for(const action of ['move','march','attack']){
    const target=action==='attack'?{target:h.id}:{point}
    const r=K.issue(g,0,{action,ids,...target,append:true})
    assert.match(r.error,/freie Fähre/)
    assert.equal(K.worldStamp(g.snapshot()),before)
    assert.equal(tape.orders.length,0)
  }
})
test('9.3 · Fähre und Krieger gemeinsam markiert, ein Auftrag bis ans Ziel und in der Wiederholung',()=>{
  for(const shore of [false,true]){
    const {g,boats,ids,h,point}=fleet(4,1)
    const boat=boats[0]
    const goal=shore?g.landing(boat,point).land:point
    const tape=new K.Recorder(g)
    const r=K.issue(g,0,{action:'move',ids:[...ids,boat.id],point:goal})
    assert.ok(!r.error,r.error)
    assert.equal(boat.job,'board')
    assert.ok(boat.shuttle)
    assert.equal(tape.orders.length,1)
    run(g,90,()=>!boat.shuttle)
    assert.deepEqual(failed(g,ids,h),[])
    const file=tape.export(g),replay=new K.Replay(file)
    while(replay.step())replay.game.events=[]
    assert.ok(replay.verified)
  }
})
test('9.3 · Heiler am Ziel verhindert den gemeinsamen Inselangriff nicht',()=>{
  const {g,h,boats,ids,point}=fleet(3,1)
  const local=g.addUnit('healer',0,g.nav.closest(h,g.people(1,'villager')[0]))
  g.hold(local);g.rebuild()
  const r=K.issue(g,0,{action:'engage',ids:[local.id,...ids],point})
  assert.ok(!r.error,r.error)
  assert.equal(boats[0].shuttle?.action,'engage')
  assert.equal(local.stance,'stand')
  assert.equal(local.job,'idle')
  run(g,90,()=>!boats[0].shuttle)
  assert.deepEqual(failed(g,ids,h),[])
})

test('9.5 · inland orders avoid a known tower, direct shore choices and fog still win',()=>{
  const {g,h,boats}=fleet(1,1)
  const ship={...boats[0],passengers:[{}]},first=g.landing(ship,h)
  const tower=g.addBuilding('tower',1,{x:first.land.x+65,y:first.land.y+50},true)
  const avoid=g.landing(ship,h)
  assert.ok(K.dist(avoid.land,first.land)>150)
  assert.deepEqual(g.landing(ship,first.land),first)
  const sight=g.visible.bind(g)
  g.visible=(o,id)=>o!==tower&&sight(o,id)
  assert.deepEqual(g.landing(ship,h),first)
})
test('9.5 · selected warships share escort duty and companions survive save and replay',()=>{
  const {g,boats,ids,point}=fleet(12,2)
  const guard=boats.map(b=>g.addUnit('galley',0,b))
  const neutral=g.addUnit('galley',0,boats[0])
  const r=new K.Recorder(g)
  assert.ok(!K.issue(g,0,{action:'engage',ids:[...ids,...guard.map(o=>o.id)],point}).error)
  assert.deepEqual(new Set(guard.map(o=>o.duty.target)),new Set(boats.map(o=>o.id)))
  assert.equal(neutral.duty,undefined)
  assert.equal(g.teams[0].stats.convoys,2)
  run(g,25)
  const save=restored(g)
  run(g,45);run(save,45)
  assert.ok(g.teams[0].stats.landed>0)
  assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(save.snapshot()))
  const replay=new K.Replay(r.export(g));replay.seek(g.tick);assert.ok(replay.verified)
})
test('9.5 · two automatic replacements can take the same ferry without cancelling its first crossing',()=>{
  const {g,h,boats,ids}=fleet(2,1)
  const m={...K.newMuster(),active:true,point:{x:h.x,y:h.y},counts:{guard:1,archer:1}}
  assert.ok(g.setMuster(0,m))
  for(const id of ids)assert.ok(g.rallyMuster(g.get(id)))
  assert.equal(g.waitingAt(boats[0]).length,2)
  run(g,95)
  assert.equal(g.teams[0].stats.landed,2)
})
