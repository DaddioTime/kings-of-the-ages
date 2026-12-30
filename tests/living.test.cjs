'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
const start=(args={})=>new K.Game({map:'plains',seed:47,mode:'duel',size:'small',stocks:'rich',humans:[0,1],startAge:3,procedural:true,victory:'conquest',...args})
const play=(g,seconds)=>{g.begin();for(let k=0;k<Math.ceil(seconds/K.STEP)&&!g.result;k++)g.step()}
const restore=g=>new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
const villagers=g=>g.people(0,'villager')
const act=(g,action,params={})=>K.issue(g,0,{action,...params})
function plots(g,type,n){
  for(let i=-8;i<14;i++)for(let j=-11;j<12;j++){
    const p=K.snap(type,g.local(0,i*28,j*19.32))
    const {u,v}=K.grid(p)
    const end=K.project(u+(n-1)*(K.isPlot(type)?3:1),v)
    const plan=K.isPlot(type)?g.plotPlan(0,type,p,end):g.wallPlan(0,type,p,end)
    if(plan.tiles.length===n&&!plan.error&&plan.tiles.every(o=>g.nav.free(o.x,o.y)))return {p,end,plan}
  }
  throw Error('Kein Platz für '+type)
}
test('01 und 02 · Spuren entstehen durch wiederholte Wege, Strassen und Pflaster beschleunigen den Verkehr',()=>{
  const g=start(),u=villagers(g)[0],{p,end}=plots(g,'road',5)
  const key=K.tileAt(p)
  for(let i=0;i<5;i++){
    g.footprint(u,key);g.footprint(u,key);g.footprint(u,K.tileAt(end))
  }
  assert.equal(g.valley.trails[key][0],5)
  const money=g.teams[0].resources
  const r=act(g,'build',{type:'road',start:p,point:end,ids:[u.id]})
  assert.equal(r.sites?.length,5)
  assert.equal(money.wood,890)
  play(g,22)
  assert.ok(r.sites.every(b=>b.done&&g.nav.free(b.x,b.y)))
  assert.equal(g.groundFactor({...p,type:'trader'},end),1.25)
  const stone=money.stone,gold=money.gold
  const upgraded=act(g,'build',{type:'paving',start:p,point:end,ids:[u.id]})
  assert.equal(upgraded.sites?.length,5);assert.equal(money.stone,stone-15);assert.equal(money.gold,gold-5)
  assert.equal(upgraded.b.previous.type,'road')
  g.cancelSite(upgraded.b)
  assert.equal(g.roads.get(key).type,'road')
  play(g,30)
  assert.equal(g.groundFactor({...end,type:'trader'},p),1.45)
  assert.equal(restore(g).roads.size,5)
  play(g,90)
  assert.ok(!g.valley.trails[key]||g.valley.trails[key][0]<5)
})
test('03 bis 06 · Baustufen, Wohnraum und befristete Ruinen, während der Abriss sofort Platz schafft',()=>{
  const g=start(),p=plots(g,'house',1).p,u=villagers(g)[0],cap=g.cap(0)
  const b=g.build(0,'house',p,[u]).b
  assert.ok(b&&!b.done);assert.equal(g.cap(0),cap)
  play(g,30);assert.equal(g.cap(0),cap+8)
  b.hp=0;g.cleanup();assert.equal(g.valley.ruins.length,1);assert.equal(g.cap(0),cap)
  const x=g.build(0,'house',p,[u]);assert.ok(x.b);assert.equal(g.valley.ruins.length,0)
  play(g,30);assert.ok(x.b.done)
  assert.equal(g.demolish(0,[x.b.id]).error,undefined);assert.equal(g.valley.ruins.length,0)
  const stone=g.addBuilding('tower',0,p,true)
  stone.hp=0;g.cleanup();play(g,106)
  assert.equal(g.valley.ruins.length,0)
})
test('07 und 08 · Gipfel, Tal, Inseln, Küste und Ebene sind reproduzierbar, Wasser und Land getrennt',()=>{
  for(const map of ['highlands','coast','islands','plains']){
    const g=start({map}),again=restore(g),t=g.terrain
    assert.equal(t.elevation(1241,782),again.terrain.elevation(1241,782))
    if(map==='islands'){
      assert.equal(t.islets.length,3)
      for(const o of t.islets){
        assert.ok(!t.wet(o.x,o.y)&&t.wet(o.x+o.rx+64,o.y))
        assert.ok(g.nodes.some(n=>n.type==='vein'&&K.dist(n,o)<100))
      }
    }
    if(map==='highlands'){
      const points=g.decor.filter(b=>b.style==='peak')
      assert.ok(points.length>4)
      assert.ok(points.some(p=>t.elevation(p.x,p.y)>80&&!g.nav.free(p.x,p.y)))
    }
    assert.equal(!!g.sea,['islands','coast'].includes(map))
    assert.ok(g.nav.route(villagers(g)[0],g.home(1),115).length)
  }
})
test('09 · Ein Siedler baut eine begehbare Brücke. Einsturz stellt beide Ufer wieder her',()=>{
  const g=start({map:'river',seed:13}),u=villagers(g)[0]
  let p
  for(let y=144;y<g.H-144;y+=12){
    const x=g.terrain.riverX(y)
    Object.assign(u,g.nav.closest({x:x-g.bridgeSpan(y)-9,y}))
    if(!g.canBuild(0,'trestle',{x,y})){p={x,y};break}
  }
  assert.ok(p);assert.ok(!g.nav.free(p.x,p.y))
  const b=g.build(0,'trestle',p,[u]).b
  assert.ok(b&&!g.nav.free(p.x,p.y))
  play(g,48);assert.ok(b.done);assert.ok(g.nav.free(p.x,p.y))
  const v=restore(g)
  assert.ok(v.nav.free(p.x,p.y))
  Object.assign(u,p);g.setJob(u,'idle')
  b.hp=0;g.cleanup()
  assert.ok(!g.nav.free(p.x,p.y));assert.ok(g.nav.free(u.x,u.y))
  assert.ok(g.terrain.land(u.x,u.y))
})
test('10 · Nachwuchs blockiert weder eine Person noch Wege. Ein freier Baum wächst wieder',()=>{
  const g=start({regrow:true}),u=villagers(g)[0]
  const tree=K.nearest(g.nodes,u,o=>K.goods[o.type]==='wood')
  tree.amount=0;g.scheduleSprout(tree);assert.ok(tree.sprout>180)
  tree.sprout=2;g.nav.resources()
  Object.assign(u,{x:tree.x,y:tree.y});g.setJob(u,'idle')
  play(g,10);assert.equal(tree.amount,0)
  Object.assign(u,g.nav.closest(g.local(0,184,30)))
  play(g,61);assert.ok(tree.amount>0);assert.equal(g.nav.free(tree.x,tree.y),false)
  assert.equal(restore(g).get(tree.id).amount,tree.amount)
})
test('13 und 25 · Einkünfte und Verbrauch über die letzte Minute, Zeitreihe und fortgesetzte Aufzeichnung',()=>{
  const g=start(),t=g.teams[0]
  play(g,10);g.credit(t,'gold',200);t.resources.gold-=50
  play(g,50)
  const row=g.flow(0).find(f=>f.k==='gold')
  assert.deepEqual([row.earned,row.spent,row.net,row.seconds],[200,50,150,60])
  assert.equal(g.valley.history.length,3)
  const h=restore(g);play(g,30);play(h,30)
  assert.deepEqual(h.valley,g.valley);assert.equal(h.flow(0)[2].net,0)
  assert.equal(h.valley.history[2][8],750)
})
test('14 · Zuchtpaar, Nachwuchs, ein Schaf am Gatter, Viehverkauf und Abbruch ohne Fremdzugriff',()=>{
  const g=start(),t=g.teams[0];g.addBuilding('mill',0,g.local(0,-140,-70),true)
  const p=plots(g,'farm',1)
  const b=g.addBuilding('pasture',0,p.p,true)
  assert.ok(K.issue(g,1,{action:'flock',type:'buy',target:b.id}).error)
  const before=t.resources.gold
  assert.ok(!act(g,'flock',{type:'buy',target:b.id}).error);assert.equal(b.sheep,2)
  assert.equal(t.resources.gold,before-35)
  assert.ok(act(g,'flock',{type:'buy',target:b.id}).error)
  play(g,69);assert.equal(b.sheep,2)
  play(g,1);assert.equal(b.sheep,3)
  assert.ok(!act(g,'flock',{type:'release',target:b.id}).error)
  assert.equal(b.sheep,2)
  const lamb=g.nodes.find(n=>n.bred)
  assert.ok(lamb&&g.source(lamb,0)&&lamb.type==='sheep')
  act(g,'flock',{type:'auto',target:b.id})
  const food=t.resources.food
  play(g,70)
  assert.equal(t.resources.food,food+62);assert.equal(b.sheep,2)
  assert.equal(restore(g).get(b.id).autoBreed,true)
})

test('15 · Belegte Parzellen bleiben frei, Bezahlen und Planen mehrerer Häuser und Äcker teilen dieselben Daten',()=>{
  for(const type of ['house','farm']){
    const g=start(),t=g.teams[0]
    if(type==='farm')g.addBuilding('mill',0,g.local(0,-192,43),true)
    const {p,end,plan}=plots(g,type,3)
    const b=g.addBuilding(type,0,plan.tiles[1],true)
    g.rebuild()
    const area=g.plotPlan(0,type,p,end),stock=t.resources.wood
    assert.equal(area.skipped.length,1);assert.equal(area.tiles.length,2)
    const result=act(g,'build',{type,start:p,point:end,ids:villagers(g).map(u=>u.id)})
    assert.equal(result.sites.length,2)
    assert.equal(t.resources.wood,stock-area.cost.wood)
    assert.equal(new Set(villagers(g).map(u=>u.target)).size,2)
    play(g,42)
    assert.ok(result.sites.every(s=>s.done));assert.equal(g.get(b.id),b)
    assert.equal(g.list(0,type,true).length,3)
  }
})
test('16 · Bei einem versperrten Lager wählt ein Siedler ein erreichbares Lager',()=>{
  const g=start(),u=villagers(g)[0],beside=g.addBuilding('lumber',0,g.local(0,-376,84),true)
  u.cargo='wood'
  const nav=g.nav,real=nav.route.bind(nav)
  let sawShort=false
  nav.route=(a,b,r)=>{
    if(b===g.home(0)){sawShort=true;return []}
    return real(a,b,r)
  }
  const best=g.dropOff(u)
  assert.ok(sawShort);assert.equal(best,beside)
  nav.route=real
  assert.equal(g.dropOff(u),g.home(0))
})
test('17, 18 und 19 · Alle Profile, unterschiedliche Entwicklung, Preise und keine Gratisrohstoffe',()=>{
  const g=start({mode:'teams',humans:[],startAge:1,ageCost:150,abundance:150,personas:['merchant','mason','vanguard','steward']})
  const reference=start({mode:'teams',humans:[],startAge:1})
  assert.deepEqual(g.teams.map(t=>t.ai.persona),['merchant','mason','vanguard','steward'])
  assert.equal(new Set(g.teams.map(t=>t.ai.pace)).size,4)
  for(const t of g.teams)assert.deepEqual(t.resources,reference.teams[t.id].resources)
  assert.equal(g.epoch(2).cost.food,Math.ceil(K.ages[2].cost.food*1.5))
  assert.equal(g.nodes[0].amount,Math.round(reference.nodes[0].amount*1.5))
  const a=g.addBuilding('market',0,{x:200,y:500},true),b=g.addBuilding('market',2,{x:360,y:500},true)
  const short=g.routeValue(0,a,b)
  assert.ok(short<=2)
  b.x+=1350;assert.ok(g.routeValue(0,a,b)>20)
  const h=start({mode:'teams',humans:[],startAge:1,personas:['merchant','mason','vanguard','steward'],peace:10})
  play(h,275)
  assert.ok(new Set(h.teams.map(t=>t.stats.ages[1])).size>=3)
  assert.equal(h.teams.reduce((n,t)=>n+t.stats.kills,0),0)
})
test('20 · Zwei angeschlossene Mauerflügel mit je einem Tor und ein zusammenhängendes Wohnviertel',()=>{
  const g=start({startAge:2,personas:['mason','random']})
  const plan=g.fortPlan(g.teams[0])
  assert.ok(plan&&plan.tiles.length>=9)
  assert.equal(plan.tiles.filter(b=>K.isGate(b.type)).length,2)
  for(const [i,t] of plan.tiles.entries()){
    if(i)assert.ok(Math.abs(K.dist(plan.tiles[i-1],t)-K.tile)<.01)
    if(K.isGate(t.type))assert.ok([plan.tiles[i-1],plan.tiles[i+1]].every(o=>o.type===K.buildings[t.type].gateFor))
  }
  assert.ok(g.raiseWalls(g.teams[0],villagers(g)));play(g,100)
  const walls=g.structures.filter(b=>K.isBarrier(b.type))
  assert.ok(walls.every(b=>b.done))
  assert.ok(walls.every(b=>b.wallRun===walls[0].wallRun))
  const {p}=plots(g,'house',1),house=g.addBuilding('house',0,p,true)
  const newLot=g.neighbourhood(0,'house',house)
  assert.ok(newLot&&K.dist(house,newLot)<180)
})
test('21 · Ein Verbündeter schlägt einen Handelsweg vor, nimmt die Antwort an und reagiert auf Knappheit',()=>{
  const g=start({mode:'teams',humans:[0,1,2,3]})
  const a=g.addBuilding('market',0,g.local(0,308,0),true),b=g.addBuilding('market',2,g.local(2,308,0),true)
  const t=g.teams[2];t.ai.nextAid=0
  g.allyPlan(t,g.home(2),[])
  assert.equal(g.openRequest(0).order,'commerce')
  assert.ok(!act(g,'reply').error)
  assert.equal(a.rally.target,b.id);assert.equal(b.rally.target,a.id);assert.equal(g.openRequest(0),null)
  t.ai.nextAid=0;g.teams[0].resources.food=0
  g.allyPlan(t,g.home(2),[])
  assert.equal(g.teams[0].resources.food,100)
})
test('22 · Friedenszeit hält auch bei direktem Angriff, Umschalten der Spielgeschwindigkeit und Laden',()=>{
  const g=start({peace:5})
  const f=g.addUnit('knight',0,g.local(0,254,89)),v=g.addUnit('guard',1,g.local(0,254,91))
  const cmd=()=>act(g,'attack',{ids:[f.id],target:v.id})
  assert.match(cmd().error,/Friedenszeit/)
  play(g,299)
  assert.equal(g.peaceLeft(),1);assert.equal(v.hp,g.stats(v).max)
  const restored=restore(g)
  play(g,1);play(restored,1)
  assert.equal(g.peaceLeft(),0);assert.ok(g.hostile(0,1));assert.ok(restored.hostile(0,1))
  assert.ok(!cmd().error)
  assert.ok(g.events.some(e=>e.text?.includes('Friedenszeit ist vorbei')))
})
test('Reliquien · Der Kartennachweis überlebt Nebel und Laden, ein fremder Träger bleibt verborgen',()=>{
  const g=start({fog:true,victory:'relics'})
  const sector=g.guide().find(p=>p.state==='unknown'),r=g.get(sector.id),u=g.people(0,'scout')[0]
  assert.ok(K.dist(r,sector)<180)
  const before={x:u.x,y:u.y}
  assert.ok(!act(g,'pilgrimage',{ids:[u.id],target:r.id}).error)
  for(let i=0;i<2400&&g.guide().find(p=>p.id===r.id).state!=='ground';i++)g.step()
  assert.ok(g.visible(r))
  Object.assign(u,before);g.setJob(u,'idle');g.vision.update();g.updateCharts()
  const memory=g.guide().find(p=>p.id===r.id)
  assert.equal(memory.state,'memory')
  const hidden=g.addUnit('healer',1,g.local(1,260,62))
  hidden.relic=r.id;r.carrier=hidden.id;g.updateCharts()
  assert.deepEqual(g.guide().find(p=>p.id===r.id),memory)
  assert.deepEqual(restore(g).guide(),g.guide())
})
test('Reliquien · Heiler untersucht eine unbekannte Stelle und trägt die echte Truhe ins Kloster',()=>{
  const g=start({fog:true,victory:'relics'}),monk=g.addUnit('healer',0,villagers(g)[0])
  const b=g.addBuilding('chapel',0,plots(g,'house',1).p,true)
  g.rebuild()
  const r=g.guide().find(p=>p.state==='unknown')
  assert.ok(!act(g,'pilgrimage',{target:r.id,ids:[monk.id]}).error)
  play(g,240)
  assert.equal(g.get(r.id).temple,b.id)
  assert.equal(g.relicCount(0),1)
  const before=g.teams[0].resources.gold
  play(g,60)
  assert.equal(g.teams[0].resources.gold,before+30)
})
test('Reliquien · Klosterschatz erhöht Vergleich und Auszahlung nur für das eigene Reich',()=>{
  const g=start({startAge:4,fog:false}),b=g.addBuilding('chapel',0,plots(g,'house',1).p,true)
  const r=g.relics[0],monk=g.addUnit('healer',0,r)
  g.rebuild()
  assert.equal(g.pickup(monk,r),'')
  play(g,180)
  assert.equal(r.temple,b.id)
  const offer=K.compare(g,'treasury')
  assert.deepEqual(offer.details.map(d=>[d.left,d.right]),[[30,45]])
  assert.equal(g.relicGoldPerMinute(0),30)
  assert.equal(g.enqueue(b,'treasury'),'')
  play(g,K.techs.treasury.time+1)
  assert.equal(g.relicGoldPerMinute(0),45)
  assert.equal(g.relicGoldPerMinute(1),30)
  const loaded=restore(g),before=loaded.teams[0].resources.gold
  play(loaded,60)
  assert.equal(loaded.teams[0].resources.gold-before,45)
})
test('Aufzeichnung · Weide, Wirtschaftsreihen, Kartenhinweise und Strassen bleiben deterministisch',()=>{
  const g=start({fog:true,dayCycle:true,seasons:true,regrow:true})
  const b=g.addBuilding('pasture',0,g.local(0,-216,-69),true)
  const rec=new K.Recorder(g)
  act(g,'flock',{type:'buy',target:b.id})
  const {p,end}=plots(g,'road',4)
  act(g,'build',{type:'road',start:p,point:end,ids:[villagers(g)[0].id]})
  play(g,135)
  const file=rec.export(g),replay=new K.Replay(K.checkTape(file))
  const copy=replay.seek(g.tick)
  assert.ok(replay.verified);assert.deepEqual(copy.snapshot(),g.snapshot())
})

test('02 · Ein Handelskarren spart auch dann Zeit, wenn die Pflasterstrasse einen Umweg erfordert',()=>{
  const g=start(),{u,v}=K.grid(g.home())
  const at=(x,y=0)=>K.project(u-10+x+.5,v-9+.5+y)
  const a=at(-1,1.4),b=at(12,1.4),cart=g.addUnit('trader',0,a)
  assert.ok(g.nav.clearLine(a,b))
  g.setJob(cart,'trade')
  for(let i=0;i<12;i++){
    assert.ok(!g.canBuild(0,'paving',at(i)))
    g.addBuilding('paving',0,at(i),true)
  }
  const path=g.nav.route(cart,b,0)
  assert.ok(path.length>=3)
  let duration=0,p=a
  for(const node of path){duration+=g.legCost(p,node,true);p=node}
  assert.ok(K.dist(p,b)<1)
  assert.ok(duration<g.legCost(a,b,true)*.9)
  for(const street of g.list(0,'paving'))street.hp=0
  g.cleanup()
  assert.equal(g.streetSections().length,0)
})
test('13 · Verbrauch und Einnahmen verlassen das rollende Minutenfenster sekundengenau',()=>{
  const g=start(),t=g.teams[0],money=()=>g.flow(0).find(row=>row.k==='gold')
  play(g,2);g.credit(t,'gold',19)
  play(g,8);t.resources.gold-=13
  play(g,52)
  assert.deepEqual(money(),{k:'gold',earned:19,spent:13,net:6,seconds:60})
  play(g,1)
  assert.deepEqual(money(),{k:'gold',earned:0,spent:13,net:-13,seconds:60})
  play(g,8)
  assert.deepEqual(money(),{k:'gold',earned:0,spent:0,net:0,seconds:60})
  assert.equal(t.balance.length,61)
})
test('21 · Ein gemeinsamer Vorstoss lässt den menschlichen Verbündeten und seine Befehle unangetastet',()=>{
  for(const [human,peace,fog,commit] of [[0,0,false,true],[1,0,false,false],[0,5,false,false],[0,0,true,false]]){
    const g=start({mode:'teams',humans:human?[2]:[],fog,peace,startAge:4})
    const ally=g.teams[2],h=g.home(2),chief=g.teams[0]
    ally.ai.round=4
    const backup=Array.from({length:32},(_,i)=>g.addUnit(i%3?'knight':'guard',2,h))
    const call=()=>g.invitePartner(chief,g.home(1),g.strategy(0))
    call()
    const moving=backup.filter(u=>u.raiding)
    assert.equal(moving.length>0,commit)
    if(commit){
      assert.ok(moving.length<=backup.length-g.strategy(2).keep)
      assert.ok(moving.every(u=>u.raidingTarget===1))
      assert.ok(moving.some(u=>u.marchPace))
      assert.equal(ally.ai.jointCooldown,chief.ai.jointCooldown)
      assert.ok(ally.ai.jointCooldown>g.clock)
      call();assert.equal(backup.filter(u=>u.raiding).length,moving.length)
    }else assert.ok(backup.every(u=>u.job==='idle'))
  }
})
test('Speichern · Fremde Suchziele, fehlerhafte Strassen, Viehzahlen, Brückenspannen und Karten werden abgewiesen',()=>{
  const g=start({map:'river',seed:13})
  const paddock=g.addBuilding('pasture',0,g.local(0,248,102),true)
  assert.ok(K.validateSnapshot(g.snapshot()))
  for(const change of [
    s=>s.units.find(u=>u.type==='scout').searchFor=paddock.id,
    s=>s.valley.trails[3003]=[31,0],
    s=>s.structures.find(o=>o.id===paddock.id).sheep=7,
    s=>Object.assign(s.structures.find(o=>o.id===paddock.id),{type:'trestle',span:300}),
    s=>s.valley.charts[0][0]={state:'ground',x:65,y:65,owner:4},
    s=>s.valley.sectors.pop(),
    s=>s.teams[0].balance[0].pop(),
    s=>s.settings.peace=120,
    s=>s.settings.personas[0]='king'
  ]){
    const s=K.clone(g.snapshot());change(s)
    assert.throws(()=>K.validateSnapshot(s),'Unerwartet akzeptiert · '+change.toString())
  }
})


test('08 und 19 · Ohne Heimat und Landtruppen gibt eine gestrandete Flotte nach 90 ruhigen Sekunden auf',()=>{
  function castaway(extra={}){
    const g=start({map:'islands',humans:[0],...extra})
    for(const u of g.people(1))u.hp=0
    const port=g.sea.rim.find(p=>K.dist(p,g.home(0))>900)
    assert.ok(port)
    g.addUnit('fishing',1,port);g.addUnit('galley',1,port)
    g.home(1).hp=0;g.cleanup();g.begin()
    return g
  }
  const g=castaway()
  play(g,74)
  assert.ok(!g.result&&g.teams[1].ai.adriftAt<20)
  const saved=restore(g)
  play(saved,25)
  assert.equal(saved.result?.winner,0)
  const galley=g.people(1,'galley')[0]
  galley.lastHit=g.clock;K.plan(g,1)
  assert.equal(g.teams[1].ai.adriftAt,undefined)
  play(g,42)
  assert.ok(!g.result)
  for(const extra of [{humans:[0,1]},{mode:'teams',humans:[0,2,3]}]){
    const h=castaway(extra)
    play(h,105)
    assert.ok(!h.result&&!h.teams[1].out)
    assert.equal(h.teams[1].ai.adriftAt,undefined)
  }
  const rescue=castaway()
  const ship=rescue.addUnit('ferry',1,rescue.people(1,'galley')[0])
  ship.passengers=[{type:'villager',hp:27}]
  K.plan(rescue,1)
  assert.equal(rescue.teams[1].ai.adriftAt,undefined)
})
