'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
function field(opts={}){
  const g=new K.Game({map:'plains',seed:1552,procedural:true,humans:[0,1],size:'small',stocks:'rich',startAge:4,housing:25,victory:'conquest',fog:false,...opts})
  g.nodes=[];g.nav.resources()
  const p=(dx=0,dy=0)=>({x:g.W*.51+dx,y:g.H*.48+dy})
  return {g,p}
}
function play(g,s){
 g.begin()
 for(let i=0;i<Math.round(s/K.STEP);i++)g.step()
}
const plansFor=require('../tools/attack-plans.cjs')

test('Der 8.1-Spielstand wechselt nur auf Wunsch und lässt sich über die Umstellung hinweg wiedergeben',()=>{
  const saved=structuredClone(require('./fixtures/three-realms.json').game)
  const g=new K.Game({snapshot:K.validateSnapshot(saved)})
  assert.ok(!g.settings.reigns)
  const tape=new K.Recorder(g)
  play(g,2)
  const {settings,...before}=g.snapshot()
  assert.ok(!K.issue(g,0,{action:'adoptReigns'}).error)
  const {settings:newSettings,...after}=g.snapshot()
  assert.deepEqual(after,before)
  assert.deepEqual(newSettings,{...settings,reigns:true,relicMode:'gold'})
  assert.ok(!K.canAdoptReigns(g,0))
  const restored=new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
  play(restored,4);play(g,4)
  assert.equal(K.worldStamp(restored.snapshot()),K.worldStamp(g.snapshot()))
  const data=tape.export(g),replay=new K.Replay(K.checkTape(data))
  replay.seek(data.end)
  assert.ok(replay.verified)
})
test('Auf jeder Landschaft stehen genau fünf Schafe beim Dorf. Abgelegene Herden und Wild bleiben draussen',()=>{
  for(const [index,map] of Object.keys(K.maps).entries()){
    const g=new K.Game({mode:index%2?'duel':'free',seed:1931+index,procedural:true,fog:true,size:'medium',map})
    const animals=g.nodes.filter(K.beast)
    for(const [team,home] of g.homes.entries()){
      const flock=animals.filter(o=>K.dist(home,o)<490)
      assert.equal(flock.length,5,map+' · '+team)
      assert.ok(flock.every(n=>n.type==='sheep'&&!n.breed&&K.dist(home,n)<266&&g.visible(n,team)),map)
      assert.ok(flock.every(n=>g.people(team,'villager').some(v=>g.nav.canWork(v,n))),map)
      assert.ok(animals.filter(n=>K.wild(n.type)||n.breed).every(n=>K.dist(n,home)>=K.pastureEdge),map)
    }
    assert.equal(animals.filter(n=>K.wild(n.type)).length,g.teams.length*5,map)
  }
})
test('Wild findet auf dicht besiedelten Ufern eine freie Lichtung ausserhalb der Dörfer',()=>{
  // Each fixture records how many animals the original rings could place.
  // At seed 47 four extra boars once blocked the same coastal crossing.
  for(const [map,mode,seed,previous] of [['lakes','trios',0,25],['coast','quartets',0,32],['coast','quartets',47,30]]){
    const config={map,mode,size:'small',seed,procedural:true}
    const g=new K.Game(config)
    assert.equal(g.fauna.filter(n=>n.type==='deer').length,g.teams.length*3,map)
    assert.equal(g.fauna.filter(n=>n.type==='boar').length,g.teams.length*2,map)
    for(const h of g.homes){
      assert.ok(g.fauna.every(n=>K.dist(n,h)>=K.pastureEdge))
      assert.equal(g.nodes.filter(n=>n.type==='sheep'&&K.dist(n,h)<266).length,5)
    }
    for(const n of g.fauna.slice(previous)){
      assert.ok(g.nav.free(n.x,n.y))
      assert.ok(g.teams.some(t=>g.nav.canWork(g.people(t.id)[0],n,32)))
      assert.ok(g.nodes.every(o=>o.id>=n.id||K.dist(n,o)>=o.r+24))
      if(n.type==='boar')assert.ok(g.fauna.every(b=>b===n||b.type!=='boar'||K.dist(n,b)>=272))
    }
    assert.deepEqual(g.fauna,new K.Game(config).fauna)
    assert.deepEqual(g.fauna,new K.Game({snapshot:K.validateSnapshot(g.snapshot())}).fauna)
  }
})
test('Seeland · auch eine Ausweichstelle hält die sieben Reliquien getrennt und erreichbar',()=>{
  for(const mode of ['seven','quartets']){
    const g=new K.Game({mode,map:'lakes',size:'vast',seed:21672690,procedural:true,victory:'relics'})
    const scout=g.people(0,'scout')[0]
    assert.equal(g.relics.length,7)
    for(const [i,r] of g.relics.entries()){
      const sector=g.valley.sectors[i]
      for(const other of g.relics.slice(0,i))assert.ok(K.dist(r,other)>=436,mode+' · '+i)
      assert.ok(g.nav.free(r.x,r.y)&&g.nav.route(scout,r,33).length)
      assert.ok(K.dist(sector,r)<=180&&g.nav.route(scout,sector,32).length)
    }
    const loaded=new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
    assert.deepEqual(loaded.relics,g.relics)
    assert.deepEqual(loaded.valley.sectors,g.valley.sectors)
  }
})
test('Ohne Reliquien bleiben Palastsieg, Speichern und Laden unabhängig von der Schatzforschung',()=>{
  const {g,p}=field({victory:'wonder',relicMode:'off',wonderTime:8})
  assert.equal(g.relics.length,0)
  assert.equal(g.storedGold().income,0)
  assert.match(g.restricted(0,'treasury'),/keine Reliquien/)
  g.addBuilding('wonder',0,p(),true);g.rebuild();g.refreshObjectives()
  assert.equal(g.timers[0].until,8*60)
  const saved=g.snapshot()
  const h=new K.Game({snapshot:K.validateSnapshot(saved)})
  assert.equal(h.relics.length,0)
  assert.equal(h.settings.relicMode,'off')
  saved.settings.victory='single'
  assert.throws(()=>K.validateSnapshot(saved))
})
test('Goldquelle zahlt pro Minute und je Kloster, auch ohne Siegfrist und nach dem Laden',()=>{
  const {g,p}=field({victory:'conquest',relicMode:'gold'})
  const first=g.addBuilding('chapel',0,p(-240),true),other=g.addBuilding('chapel',0,p(220),true)
  g.rebuild()
  for(const [i,r] of g.relics.entries())r.temple=i===0?first.id:other.id
  assert.deepEqual(g.storedGold(0,other),{count:2,rate:30,income:60})
  const before=g.teams[0].resources.gold
  play(g,60)
  assert.equal(g.teams[0].resources.gold-before,90)
  assert.deepEqual(g.timers,[])
  const c=new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
  c.teams[0].learned.push('treasury')
  assert.equal(c.storedGold().income,135)
  assert.equal(c.storedGold(0,c.get(first.id)).income,45)
  play(c,60)
  assert.equal(c.teams[0].resources.gold-before,225)
  assert.deepEqual(c.timers,[])
  assert.ok(!K.issue(c,0,{action:'unseal',target:first.id,dest:c.relics[0].id}).error)
  assert.equal(c.storedGold().income,90)
})
test('Bündnisse teilen die Haltezeit und behalten das Gold des eigenen Klosters',()=>{
  const {g,p}=field({mode:'teams',humans:[0,1,2,3],victory:'standard',relicTime:5,wonderTime:10,peace:5})
  const b=g.addBuilding('chapel',0,p(-240),true),ally=g.addBuilding('chapel',2,p(220),true)
  const palace=g.addBuilding('wonder',2,p(490),true)
  g.rebuild()
  for(const [i,r] of g.relics.entries())r.temple=i===0?b.id:ally.id
  assert.equal(g.settings.relicMode,'victory')
  assert.equal(g.storedGold().income,30)
  assert.equal(g.storedGold(2).income,120)
  g.refreshObjectives();assert.deepEqual(g.timers,[])
  g.settings.peace=0
  g.refreshObjectives()
  assert.deepEqual(g.timers.map(t=>t.until).sort((a,b)=>a-b),[300,600])
  play(g,2)
  assert.ok(!K.issue(g,0,{action:'unseal',target:b.id,dest:g.relics[0].id}).error)
  assert.deepEqual(g.timers.map(t=>t.key),['w'+palace.id])
  g.relics[0].temple=b.id;g.refreshObjectives()
  assert.equal(g.timers.find(t=>t.key==='r0').until,302)
})
for(const edition of [100,101])test('Torwache · '+(edition===100?'Auch die Formation über dem Turm':'Die gestaffelte Formation')+' erreicht den Vorposten durch das Tor',()=>{
  const solo=K.readSolo(structuredClone(require('./fixtures/gate-legacy.json')))
  assert.equal(solo.game.settings.edition,101)
  // The same outpost exercises both steering rules. The old rectangular
  // formation deliberately assigns slots inside the target tower.
  solo.game.settings.edition=edition
  const g=new K.Game({snapshot:K.validateSnapshot(solo.game)})
  const ids=solo.groups[1],troops=ids.map(id=>g.get(id)),gate=g.get(solo.groups[2][0])
  const tower=g.list(1,'tower')[0],point={x:tower.x,y:tower.y}
  const outpost=g.structures.filter(b=>b.team===1&&K.dist(b,tower)<250)
  assert.equal(outpost.length,3)
  assert.equal(g.storedGold().income,60)
  assert.equal(ids.length,20)
  assert.ok(!K.issue(g,0,{action:'secure',ids,point}).error)
  const obstructed=troops.filter(u=>u.operation&&!g.nav.free(u.order.x,u.order.y,u.team))
  if(edition===100)assert.ok(obstructed.length>0)
  else assert.equal(obstructed.length,0)
  const inside=new Set(),stuck=new Set()
  let open=false
  for(let i=0;i<40/K.STEP;i++){
    g.step()
    open||=gate.open
    for(const u of troops){
      if(Math.abs(u.x-gate.x)<47&&Math.abs(u.y-gate.y)<20)inside.add(u.id)
      if(u.lastAction?.key==='blocked')stuck.add(u.id)
    }
  }
  assert.equal(stuck.size,0)
  assert.ok(open&&!gate.open)
  assert.equal(inside.size,20)
  assert.ok(outpost.every(b=>b.hp<=0))
  for(const u of troops){
    if(edition===101&&u.hp<=0)assert.ok(!g.get(u.id))
    else assert.ok(!u.operation&&!u.rearguard)
  }
  K.validateSnapshot(g.snapshot())
})
test('Ein Teil der Auswahl ist blockiert und ein neuer Befehl löscht die Meldung',()=>{
  const {g,p}=field()
  const group=Array.from({length:80},(_,i)=>g.addUnit('guard',0,p(i*6)))
  g.rebuild()
  const ids=group.map(u=>u.id)
  assert.ok(!K.issue(g,0,{action:'secure',ids,point:p(380)}).error)
  for(const u of group.slice(0,12))g.finishAttack(u,'blocked')
  assert.equal(K.forceStatus(g,group),'12 / 80 · Weg blockiert')
  assert.ok(!K.issue(g,0,{action:'march',ids,point:p(250)}).error)
  assert.equal(K.forceStatus(g,group),'80 · Vorrücken')
  assert.equal(K.forceStatus(g,g.units.filter(u=>u.team===1)),'')
})
test('9.2 · Einzelziel, Bereich und Dorf behalten in alten Partien die bisherigen Grenzen',()=>{
  for(const kind of ['attack','secure','raidVillage']){
    const {g,p}=field({strategy:false})
    const houses=[-163,53,398,870].map(dx=>g.addBuilding('house',1,p(dx),true))
    for(const h of houses)h.hp=5
    const u=g.addUnit('guard',0,p(-300))
    g.rebuild()
    assert.ok(!K.issue(g,0,{action:kind,ids:[u.id],point:p(),target:houses[0].id}).error)
    play(g,22)
    const n=kind==='attack'?1:kind==='secure'?2:3
    assert.equal(houses.filter(o=>o.hp<=0).length,n,kind)
    assert.equal(u.job,'idle')
    assert.equal(u.lastAction.key,['target','clear','raid'][n-1])
  }
})
test('Marsch, Halten, Friedenszeit und eine neue Formation haben klare Priorität',()=>{
  const {g,p}=field({peace:5})
  const squad=['guard','archer','ram','healer'].map((k,i)=>g.addUnit(k,0,p(-510,-60+40*i)))
  g.rebuild()
  const issue=(action,type)=>K.issue(g,0,{action,type,ids:squad.map(u=>u.id),point:p()}).error
  assert.match(issue('raidVillage'),/Friedenszeit/)
  g.settings.peace=0
  assert.ok(!issue('secure'))
  assert.ok(!issue('formation','box'))
  assert.equal(squad[0].operation.kind,'secure')
  assert.equal(squad[3].rearguard.x,p().x)
  assert.ok(!issue('move'))
  assert.ok(squad.every(u=>!u.operation&&!u.rearguard&&u.job==='walk'))
  assert.ok(!issue('stance','stand'))
  assert.match(issue('secure'),/halten/)
  assert.ok(!issue('stance','aggressive'))
  assert.ok(!issue('secure'))
  assert.ok(!issue('halt'))
  assert.ok(squad.every(u=>!u.operation&&!u.rearguard&&u.job==='idle'))
})
test('Bedrohungen und Wehrbauten zuerst. Schützen gewinnen Abstand, Mönche bleiben hinter der Front',()=>{
  const {g,p}=field()
  const army=['guard','archer','ram','healer'].map((type,i)=>g.addUnit(type,0,p(i===3?-260:0,-9+i*8)))
  const danger=g.addUnit('guard',1,p(51))
  const tower=g.addBuilding('tower',1,p(165),true)
  g.addBuilding('house',1,p(142,60),true)
  g.rebuild()
  K.issue(g,0,{action:'raidVillage',ids:army.map(u=>u.id),point:p(150)})
  assert.equal(g.operationTarget(army[0]).id,danger.id)
  assert.equal(g.operationTarget(army[2]).id,tower.id)
  const bow=army[1],d=K.dist(bow,danger)
  bow.cool=g.stats(bow).period
  g.keepRange(bow,danger,g.stats(bow))
  assert.ok(K.dist(bow,danger)>d)
  play(g,1)
  assert.ok(army[3].x<army[0].x)
  assert.ok(army[3].rearguard)
})
test('Belagerung mit Begleitung übersteht Speichern und Laden in Bewegung',()=>{
  for(const type of ['guard','archer','ram','engine']){
    const {g,p}=field()
    const a=g.addBuilding('house',1,p(-142),true),b=g.addBuilding('house',1,p(75),true)
    a.hp=b.hp=9
    const u=g.addUnit(type,0,p(-395)),m=g.addUnit('healer',0,p(-510))
    g.rebuild()
    assert.ok(!K.issue(g,0,{action:'raidVillage',ids:[u.id,m.id],point:p()}).error)
    play(g,3)
    const saved=K.validateSnapshot(g.snapshot())
    const c=new K.Game({snapshot:saved})
    play(g,27);play(c,27)
    assert.equal(a.hp+b.hp,0)
    assert.equal(u.job,'idle')
    assert.equal(m.job,'idle')
    assert.deepEqual(g.get(u.id).lastAction,c.get(u.id).lastAction)
    assert.equal(c.get(u.id).x,u.x)
    assert.equal(c.get(m.id).x,m.x)
  }
})
test('120 Einheiten führen den Dorfangriff bis zum letzten erreichbaren Gebäude aus',()=>{
  const {g,p}=field({limit:200})
  const a=g.addBuilding('house',1,p(-150),true),b=g.addBuilding('house',1,p(10),true)
  const army=Array.from({length:120},(_,i)=>g.addUnit(['guard','archer','ram','knight','healer'][i%5],0,p(-350-(i%10)*29,(Math.floor(i/10)-6)*19)))
  g.rebuild()
  assert.ok(!K.issue(g,0,{action:'raidVillage',ids:army.map(u=>u.id),point:p()}).error)
  play(g,20)
  assert.equal(a.hp+b.hp,0)
  assert.ok(army.every(u=>!u.operation&&!u.rearguard&&Number.isFinite(u.x)))
  K.validateSnapshot(g.snapshot())
})
test('Der gemeinsame Angriff ist freiwillig, bündnisintern und startet nach 30 Spielsekunden',()=>{
  const {g,p}=field({mode:'teams',humans:[0,1,2,3]})
  const members=g.humans.map(id=>({id,stream:true})),host=members[0],friend=members[2],foe=members[1]
  const plans=plansFor(()=>members,x=>x.id)
  const u=g.addUnit('guard',0,p(-440)),v=g.addUnit('guard',2,p(440)),stay=g.addUnit('guard',2,p(585))
  g.rebuild()
  const proposal={action:'propose',ids:[u.id,v.id],point:p()}
  assert.ok(!plans.command(g,host,proposal).error)
  const {serial,until}=plans.packet(g,friend)
  assert.equal(plans.packet(g,foe),null)
  assert.equal(plans.packet(g,host).committed,1)
  assert.equal(until-g.tick,30/K.STEP)
  assert.ok(plans.command(g,foe,{action:'join',serial,ids:[v.id]}).error)
  assert.ok(!plans.command(g,friend,{action:'join',serial,ids:[v.id,stay.id]}).error)
  assert.equal(plans.packet(g,host).ready,2)
  plans.override(g,friend,{action:'stand',ids:[stay.id]})
  assert.equal(plans.packet(g,friend).committed,1)
  play(g,29.95);plans.step(g)
  assert.equal(u.operation,undefined)
  g.step();plans.step(g)
  assert.equal(plans.packet(g,host),null)
  assert.equal(u.operation.kind,'secure')
  assert.deepEqual(u.operation,v.operation)
  assert.equal(stay.operation,undefined)
  assert.ok(!plans.command(g,host,proposal).error)
  assert.ok(!plans.command(g,host,{serial:plans.packet(g,host).serial,action:'leave'}).error)
  assert.equal(plans.packet(g,friend),null)
})
