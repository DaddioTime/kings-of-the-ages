'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
function field(opts={}){
  const g=new K.Game({map:'plains',seed:1552,procedural:true,humans:[0,1],size:'small',stocks:'rich',
    startAge:4,housing:25,limit:200,victory:'conquest',fog:false,...opts})
  g.nodes=[];g.nav.resources()
  const p=(x=0,y=0)=>({x:g.W*.5+x,y:g.H*.5+y*K.ASPECT})
  const unit=(name,id,x,y=0)=>g.addUnit(name,id,p(x,y))
  const target=(x,y=0,type='house')=>g.addBuilding(type,1,p(x,y),true)
  const issue=(a,us,payload={})=>K.issue(g,0,{action:a,ids:us.map(u=>u.id),...payload}).error
  return {g,p,unit,target,issue}
}
function run(g,s){
  g.begin()
  for(let i=0;i<Math.round(s/K.STEP)&&!g.result;i++)g.step()
}
function copy(g){return new K.Game({snapshot:K.validateSnapshot(JSON.parse(JSON.stringify(g.snapshot())))})}

test('9.3 · ein Angriff trifft nacheinander Truppen und Gebäude und endet am Ort',()=>{
  const {g,unit,target,issue}=field(),lead=unit('guard',0,-115)
  const foes=[unit('villager',1,-29),unit('villager',1,40),target(151)]
  const far=target(796)
  foes.forEach(v=>{v.hp=1;v.stance='passive'})
  g.rebuild()
  const point=g.strikePoint([lead])
  assert.deepEqual(point,{x:foes[0].x,y:foes[0].y})
  assert.ok(!issue('engage',[lead],{point}))
  run(g,1.5)
  assert.equal(foes[0].hp,0)
  const restored=copy(g)
  run(g,13);run(restored,13)
  assert.deepEqual(foes.map(v=>v.hp),[0,0,0])
  assert.equal(far.hp,g.stats(far).max)
  assert.equal(lead.job,'idle')
  assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(restored.snapshot()))
})
test('9.3 · nach einem gezielten Angriff bleibt der zweite Gegner nicht unbehelligt',()=>{
  const {g,unit,issue,target}=field()
  const u=unit('archer',0,0),a=unit('villager',1,154),b=unit('villager',1,119),c=target(-110)
  for(const v of [a,b,c])v.hp=1
  g.rebuild()
  assert.ok(!issue('attack',[u],{target:a.id}))
  run(g,.15)
  assert.equal(a.hp,0);assert.equal(b.hp,1)
  run(g,5);assert.equal(b.hp,0);assert.equal(c.hp,0)
})
test('9.3 · hintere Reihen erreichen den letzten Kontakt, auch wenn das erste Ziel schon fällt',()=>{
  const {g,unit,target,issue}=field()
  const group=Array.from({length:96},(_,i)=>unit(i%3?'guard':'archer',0,-720+(i%12)*32,-115+Math.floor(i/12)*33))
  const first=unit('villager',1,98),houses=[target(185),target(286,-72),target(284,85)]
  first.hp=1
  g.rebuild()
  assert.ok(!issue('attack',group,{target:first.id}))
  for(let i=0;i<100&&first.hp>0;i++)run(g,.1)
  assert.equal(first.hp,0)
  assert.ok(group.some(u=>K.dist(u,first)>K.engageRadius))
  const restored=copy(g)
  run(g,22);run(restored,22)
  assert.ok(houses.every(o=>o.hp===0),houses.map(o=>o.hp).join(' '))
  assert.ok(group.every(u=>u.x>first.x-320))
  assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(restored.snapshot()))
})
test('9.3 · Wache reagiert unter Beschuss im Angriff und nimmt danach den Auftrag wieder auf',()=>{
  for(const action of ['attack','march','engage','secure','raidVillage']){
    const {g,unit,target,issue,p}=field()
    const u=unit('guard',0,-100),b=target(140),archer=unit('archer',1,-201)
    archer.hp=5;archer.stance='passive'
    g.rebuild()
    assert.ok(!issue(action,[u],{target:b.id,point:p(140)}))
    g.damage(archer,u);run(g,.3)
    assert.equal(u.counter,archer.id,action)
    assert.match(K.operationStatus(g,u),/Gegenangriff/)
    const restored=copy(g)
    run(g,10);run(restored,10)
    assert.equal(archer.hp,0,action);assert.ok(b.hp<g.stats(b).max,action)
    assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(restored.snapshot()))
  }
})
test('9.3 · Halten, Passiv, Rückzug und ein neuer Angriff haben Vorrang',()=>{
  const {g,unit,issue,p}=field()
  const u=unit('archer',0,0),a=unit('guard',1,85)
  a.stance='passive';g.rebuild()
  assert.ok(!issue('stand',[u]))
  g.damage(a,u);run(g,1)
  assert.ok(a.hp<g.stats(a).max)
  assert.equal(K.dist(u,p()),0)
  assert.ok(!issue('stance',[u],{type:'passive'}))
  const hp=a.hp
  g.damage(a,u);run(g,2);assert.equal(a.hp,hp)
  assert.ok(!issue('engage',[u],{point:p(86)}))
  assert.equal(u.stance,'aggressive')
  run(g,.3);assert.ok(a.hp<hp)
  assert.ok(!issue('move',[u],{point:p(-540)}))
  const start=u.x;run(g,3)
  assert.ok(start-u.x>175)
  assert.equal(u.job,'walk');assert.ok(!u.counter&&!u.operation)
})
test('9.3 · keine Feindsuche durch Nebel, Friedenszeit oder Bündnisse',()=>{
  const {g,unit,p,issue}=field({fog:true,peace:5})
  const a=unit('guard',0,0),b=unit('guard',1,145)
  g.rebuild()
  assert.match(issue('engage',[a],{point:p(145)}),/Friedenszeit/)
  assert.equal(g.strikePoint([a]),null)
  g.settings.peace=0
  const sees=g.visible.bind(g)
  g.visible=(o,id)=>o!==b&&sees(o,id)
  assert.equal(g.strikePoint([a]),null)
  g.visible=sees;g.vision.update()
  assert.ok(g.strikePoint([a]))
  g.relations[0][1]=g.relations[1][0]='ally'
  assert.equal(g.strikePoint([a]),null)
})
test('9.3 · ein unerreichbares erstes Ziel blockiert die nächsten Ziele nicht',()=>{
  const {g,unit,target,p,issue}=field()
  const u=unit('guard',0,0),a=unit('villager',1,47),b=target(-129)
  b.hp=2
  g.rebuild()
  const approach=g.approach.bind(g)
  let attempts=0
  g.approach=(unit,goal,r)=>{if(goal===a){attempts++;return -1}return approach(unit,goal,r)}
  assert.ok(!issue('engage',[u],{point:p()}))
  run(g,3)
  assert.equal(b.hp,0);assert.equal(attempts,1)
  K.validateSnapshot(g.snapshot())
})
test('9.3 · alte Solopartie behält die alten Regeln bis zur bestätigten Umstellung',()=>{
  const {g}=field({strategy:false,humans:[0]})
  const legacy=copy(g)
  assert.equal(legacy.settings.strategy,undefined)
  assert.ok(K.canAdoptStrategy(legacy,0))
  const tape=new K.Recorder(legacy)
  run(legacy,.5)
  assert.ok(!K.issue(legacy,0,{action:'adoptStrategy'}).error)
  assert.equal(legacy.settings.strategy,true)
  assert.ok(!K.canAdoptStrategy(legacy,0))
  run(legacy,3)
  const file=tape.export(legacy),replay=new K.Replay(file)
  replay.seek(file.end);assert.ok(replay.verified)
  assert.equal(copy(legacy).settings.strategy,true)
})

test('9.3 · ein gemeinsamer Angriff nutzt mehrere freie Spuren derselben Brücke',()=>{
  const {g,unit,target,issue,p}=field({map:'river',seed:44070})
  const y=g.terrain.bridges[1],x=g.terrain.riverX(y),c={x,y}
  const start={x:x-331,y},end={x:x+335,y}
  const group=Array.from({length:32},(_,i)=>g.addUnit(i%4===3?'knight':i%2?'guard':'archer',0,{x:start.x+(i%8)*27-90,y:start.y+Math.floor(i/8)*23-37}))
  g.rebuild()
  assert.equal(issue('engage',group,{point:end}),'')
  assert.ok(group.every(u=>u.transit?.length===3))
  assert.ok(new Set(group.map(u=>JSON.stringify(u.transit))).size>=2)
  const mean=type=>{
    const troops=group.filter(u=>u.type===type)
    return troops.reduce((n,u)=>n+u.order.x,0)/troops.length
  }
  assert.ok(mean('guard')>mean('archer')+35)
  for(const u of group){
    const [a,b,c]=u.transit
    assert.ok(g.nav.clearLine(a,b,u.team)&&g.nav.clearLine(b,c,u.team))
  }
  run(g,4)
  const saved=copy(g)
  run(g,12);run(saved,12)
  assert.ok(group.every(u=>u.x>c.x+120&&!u.transit&&u.job==='idle'))
  assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(saved.snapshot()))
})
test('9.3 · alle 60 Angreifer kommen durch die Engstelle, auch wenn die Spitze das Ziel schon beseitigt',()=>{
  const {g,unit,target,issue,p}=field()
  const c=K.snap('gate',p())
  for(let i=-15;i<=15;i++)g.addBuilding(i?'wall':'gate',0,{x:c.x+i*K.half,y:c.y+i*K.rise},true)
  const start={x:c.x-321,y:c.y+217},end={x:c.x+382,y:c.y-258}
  const group=Array.from({length:60},(_,i)=>g.addUnit(i%4===3?'knight':i%2?'guard':'archer',0,{x:start.x+(i%10)*22-97,y:start.y+Math.floor(i/10)*24}))
  const b=g.addBuilding('house',1,end,true)
  g.rebuild()
  assert.equal(issue('engage',group,{point:end}),'')
  const forward=q=>q.x-q.y/K.ASPECT
  assert.ok(group.every(u=>u.transit?.length))
  run(g,17)
  assert.equal(b.hp,0)
  assert.ok(group.some(u=>u.transit?.length))
  run(g,21)
  assert.ok(group.every(u=>forward(u)>forward(c)+80&&!u.transit&&u.job==='idle'))
})
test('9.3 · Formationswechsel löscht weder einen Angriff noch einen Folgeauftrag',()=>{
  const {g,unit,target,issue}=field()
  const group=[unit('guard',0,-240),unit('knight',0,-299)]
  const first=target(100),second=target(360)
  first.hp=1;second.hp=1;g.rebuild()
  assert.ok(!issue('attack',group,{target:first.id}))
  assert.ok(!issue('attack',group,{target:second.id,append:true}))
  assert.equal(issue('formation',group,{type:'box'}),'')
  assert.ok(group.every(u=>u.target===first.id&&u.after[0].target===second.id&&u.formation==='box'))
  run(g,15)
  assert.equal(first.hp+second.hp,0)
})

test('9.3 · leichte Angriffsgruppe wählt die unbewachte Flanke, Belagerung den sichtbaren Turm',()=>{
  const {g,unit,target}=field()
  const army=[unit('knight',0,-637,-71),unit('guard',0,-726)]
  const base=target(0,0,'hall'),tower=target(-130,56,'tower'),farm=target(42,-520,'farm')
  g.rebuild()
  const t=g.teams[0],aim=()=>g.raidApproach(t,army,base)
  assert.equal(aim(),farm)
  const watcher=g.visible.bind(g)
  g.visible=(o,id)=>o===farm?false:watcher(o,id)
  assert.equal(aim(),base)
  g.visible=watcher
  army.push(unit('ram',0,-622))
  assert.equal(aim(),tower)
  t.ai.counsel={priority:1}
  assert.equal(aim(),base)
  delete t.ai.counsel;g.difficulty='easy'
  assert.equal(aim(),base)
})

test('9.3 · eine untätige Wache wehrt sich von selbst und hält auch bei Kreuzfeuer auf einen Schützen zu',()=>{
  for(const ready of [true,false]){
    const {g,unit,p,issue}=field()
    const u=unit('guard',0,0),a=unit('archer',1,150),b=unit('archer',1,-150)
    a.stance=b.stance='passive';g.rebuild()
    if(!ready)assert.ok(!issue('engage',[u],{point:p(310)}))
    const before=u.hp
    g.damage(a,u);run(g,.2)
    assert.ok(u.hp<before)
    assert.equal(K.operationStatus(g,u),'Gegenangriff')
    // Two shooters alternating every scan must not pin a guard in place.
    for(let i=0;i<22;i++){
      g.raiseAlarm(u,i%2?a:b);run(g,.1)
    }
    assert.ok(a.hp<g.stats(a).max&&u.x>p(86).x)
    assert.equal(b.hp,g.stats(b).max)
    g.relations[0][1]=g.relations[1][0]='ally'
    const safe=a.hp
    run(g,8)
    assert.equal(a.hp,safe)
    assert.ok(!u.counter&&!u.respondTo)
  }
})

test('9.3 · Angreifen reicht über den Verteidigungsposten hinaus, die automatische Wache hält ihn',()=>{
  const {g,unit,issue}=field()
  const u=unit('guard',0,0),enemy=unit('villager',1,212)
  enemy.hp=1;enemy.stance='passive'
  g.rebuild()
  assert.ok(!issue('stance',[u],{type:'defensive'}))
  assert.equal(g.battleTarget(u,K.engageRadius),null)
  const point=g.strikePoint([u])
  assert.deepEqual(point,{x:enemy.x,y:enemy.y})
  assert.ok(!issue('engage',[u],{point}))
  run(g,9)
  assert.equal(enemy.hp,0)
  assert.equal(u.stance,'defensive')
})
test('9.3 · ohne Kämpfer verändert ein abgelehnter Angriff die Haltung des Heilers nicht',()=>{
  const {g,unit,issue,p}=field()
  const medic=unit('healer',0,0)
  g.hold(medic);g.rebuild()
  const before=K.worldStamp(g.snapshot())
  assert.match(issue('engage',[medic],{point:p(50)}),/Landtruppen/)
  assert.equal(K.worldStamp(g.snapshot()),before)
})

test('9.4 · Speerträger decken die Reiter, Rammböcke suchen Tore, Schützen bleiben hinten',()=>{
  const {g,p,unit,target}=field()
  const u=unit('spear',0,-250),horse=unit('knight',1,-108)
  unit('guard',1,-144)
  const ram=unit('ram',0,270),gate=target(91,0,'gate')
  target(150,85,'wall')
  g.rebuild()
  assert.equal(g.battleTarget(u,230,null,false,true).id,horse.id)
  assert.equal(g.battleTarget(ram,230,null,false,true).id,gate.id)
  const team=['knight','guard','guard','spear','archer','archer','archer','knight','healer'].map((k,i)=>unit(k,0,-550,180+i*16))
  const slots=g.formationSlots(team,p(120,244),'wings')
  const riders=slots.filter(s=>s.u.type==='knight').map(s=>s.point.y)
  assert.ok(riders[0]<p(0,244).y&&riders[1]>p(0,244).y)
  assert.equal(slots.find(s=>s.u.type==='healer').row,2)
  assert.equal(slots.filter(s=>s.u.type==='archer'&&s.row===0).length,0)
})
test('9.4 · Heiler versorgt den Schwerverletzten zuerst und beachtet persönlichen Begleitschutz',()=>{
  const {g,unit}=field(),medic=unit('healer',0,0),light=unit('guard',0,-32),critical=unit('guard',0,51)
  critical.hp=8;light.hp-=10
  medic.scan=0;medic.cool=0;g.support(medic)
  assert.equal(medic.focus,critical.id)
  medic.follow=light.id;medic.scan=0;medic.cool=0;g.support(medic)
  assert.equal(medic.focus,light.id)
})
test('9.4 · ein seitlicher Umweg hinter der Truppe wird auch nach dem Laden eingehalten',()=>{
  const {g,p,unit,issue}=field(),u=unit('knight',0,-400),via=p(-540,270)
  g.fauna=[];g.rebuild();g.refreshObjectives()
  assert.ok(!issue('secure',[u],{point:p(40),start:via}))
  run(g,1);const twin=copy(g)
  let near=Infinity
  for(let i=0;i<600;i++){g.step();twin.step();near=Math.min(near,K.dist(u,via))}
  assert.ok(near<25&&K.dist(u,p(40))<100)
  assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(twin.snapshot()))
})
