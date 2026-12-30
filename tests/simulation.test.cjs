'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
require('../tools/runtime.cjs')
const {Game,STEP,levels,units,buildings,homes,local,resources,dist,goods,maps}=globalThis.KF

function run(g,time){
  for(let step=0;step<Math.round(time/STEP)&&!g.result;step++)g.step()
}
function stocks(g){return {...g.teams[0].resources}}
function generous(g,n=5000){
  for(const key of resources)g.teams[0].resources[key]=n
}
function buildNear(g,type,x,y){
  if(g.canBuild(0,type))return
  for(let i=0;i<650;i++){
    const loc=local(0,x+Math.round(Math.cos(i*2.399)*.9*i),y+Math.round(Math.sin(i*2.399)*.6*i))
    if(!g.canBuild(0,type,loc)){
      const b=g.build(0,type,loc).b
      if(b)return b
    }
  }
}
test('Gleicher Start in allen Modi, ruhende Uhr und kein vorgebautes Heer',()=>{
  for(const mode of Object.keys(KF.modes)){
    const g=new Game({mode,equalStart:true})
    const before=g.snapshot()
    run(g,100)
    assert.deepEqual(g.snapshot(),before)
    for(const {id} of g.teams){
      assert.deepEqual(stocks(g),g.teams[id].resources)
      assert.deepEqual(g.list(id).map(o=>o.type),['hall'])
      assert.equal(g.pop(id),4);assert.equal(g.cap(id),5)
      assert.equal(g.people(id,'villager').filter(o=>o.job==='idle').length,3)
      assert.deepEqual(g.army(id).map(u=>u.type),['scout'])
      assert.ok(g.enqueue(g.home(id),'age'))
      assert.match(g.canBuild(id,'barracks'),/Holz/)
      const herd=g.nodes.filter(n=>KF.beast(n)&&dist(n,g.home(id))<510)
      assert.equal(herd.length,5)
      assert.ok(herd.every(n=>n.type==='sheep'&&!n.breed&&n.amount===125))
      for(const [kind,count] of [['berries',3],['rock',3],['vein',3]]){
        assert.ok(g.nodes.filter(n=>n.type===kind&&dist(n,g.home(id))<510).length>=count,kind)
      }
    }
  }
})

test('Ausbildung verrechnet Kosten, reserviert Wohnraum und lässt sich abbrechen',()=>{
  const g=new Game(),hall=g.home(0),before=stocks(g)
  assert.equal(g.enqueue(hall,'villager'),'')
  assert.match(g.enqueue(hall,'villager'),/Wohnraum/)
  assert.equal(stocks(g).food,before.food-units.villager.cost.food)
  assert.equal(g.reserved(0),1)
  g.cancel(hall,0)
  assert.deepEqual(stocks(g),before)
  generous(g)
  g.addBuilding('house',0,local(0,185,-80),true)
  const barracks=g.addBuilding('barracks',0,local(0,242,142),true)
  g.rebuild()
  assert.ok(g.enqueue(barracks,'archer'))
  assert.equal(KF.issue(g,0,{action:'queue',target:hall.id,type:'villager',multi:true}).n,5)
  assert.equal(g.enqueue(barracks,'guard'),'')
  assert.match(g.enqueue(barracks,'guard'),/Wohnraum/)
  run(g,65)
  assert.equal(g.pop(0),g.cap(0));assert.equal(g.reserved(0),0)
  assert.equal(g.people(0,'villager').length,8)
})
test('Kein Bau auf belegtem Platz, im Fluss oder ausserhalb des Dorfes',()=>{
  const g=new Game(),before=stocks(g)
  const {riverX}=g.terrain
  assert.ok(g.build(0,'house',g.home(0)).error)
  assert.ok(g.build(0,'house',{x:riverX(1280),y:1280}).error)
  assert.ok(g.build(0,'house',g.home(1)).error)
  assert.ok(g.build(0,'forge',local(0,43,135)).error)
  assert.deepEqual(stocks(g),before)
  const site=buildNear(g,'house',215,-58)
  assert.equal(site.done,false)
  assert.equal(g.cap(0),5)
  assert.equal(stocks(g).wood,before.wood-buildings.house.cost.wood)
  run(g,24)
  assert.ok(site.done);assert.equal(g.cap(0),10)
  site.hp-=90
  g.construct(g.people(0,'villager')[0],site);run(g,16)
  assert.equal(site.hp,g.stats(site).max)
  const other=buildNear(g,'house',260,32)
  assert.ok(other)
  const costBefore=stocks(g).wood
  g.cancelSite(other)
  assert.equal(stocks(g).wood,costBefore+buildings.house.cost.wood*.9)
  assert.ok(!g.get(other.id))
})

test('Zeitalter setzen Bauten voraus und die Wahl wirkt dauerhaft',()=>{
  const g=new Game({humans:[0,1]}),t=g.teams[0],hall=g.home()
  generous(g)
  assert.match(g.enqueue(hall,'age'),/zwei verschiedene/)
  const add=(b,x,y)=>g.addBuilding(b,0,local(0,x,y),true)
  add('lumber',-277,8);add('lumber',-332,145)
  assert.ok(g.enqueue(hall,'age'))
  add('mill',123,156)
  for(const [n,b,x,y] of [[2,'forge',248,-90],[3,'market',-168,152],[4,'castle',256,117],[5]]){
    assert.equal(g.enqueue(hall,'age',1),'')
    assert.ok(g.enqueue(hall,'age'))
    run(g,KF.ages[n].time+1)
    assert.equal(t.age,n);assert.equal(t.choices[n],1)
    assert.equal(hall.hp,g.stats(hall).max)
    if(b){
      assert.ok(g.enqueue(hall,'age'));add(b,x,y)
    }
  }
  assert.ok(g.enqueue(hall,'age'))
  assert.equal(g.art('hall'),'eraHall5')
  assert.equal(hall.hp,4360)
  assert.equal(g.trade(0,'stone',true),'')
  const stock=stocks(g)
  assert.equal(g.trade(0,'food',false),'')
  assert.equal(stocks(g).gold,stock.gold-75)
  assert.equal(stocks(g).food,stock.food+100)
  const g4=new Game({maxAge:4})
  g4.teams[0].age=4
  assert.match(g4.enqueue(g4.home(),'age'),/Höchstes/)
})

test('Ernte leert eine Quelle und die Siedler wechseln zum nächsten Baum',()=>{
  const g=new Game(),w=g.people(0,'villager')[0]
  w.pref='wood';g.setJob(w,'auto');g.begin();run(g,.1)
  const tree=g.get(w.target)
  assert.equal(goods[tree.type],'wood')
  tree.amount=4
  run(g,20)
  assert.equal(tree.amount,0)
  assert.equal(w.pref,'wood')
  assert.notEqual(w.target,tree.id)
  assert.notEqual(w.job,'idle')
})

test('Nur Teaminseln und fremde Stadtmauern sperren den Landweg ins andere Dorf',()=>{
  for(const map of Object.keys(maps))for(const seed of [1538,2,70,10001,893248]){
    const g=new Game({seed,map})
    for(const n of g.nodes)assert.ok(!g.terrain.wet(n.x,n.y),n.type)
    for(const u of g.units){
      const target=g.home(1-u.team)||g.homes[1-u.team]
      const route=g.nav.route(u,target,120)
      if(g.terrain.type==='atolls'||map==='arena'){assert.equal(route.length,0);continue}
      assert.ok(route.length,map+' '+seed+' '+u.id)
      let prev=u
      for(const point of route){
        assert.ok(g.nav.free(point.x,point.y))
        assert.ok(g.nav.clearLine(prev,point))
        prev=point
      }
      assert.ok(KF.distance(route.at(-1),target)<=120.001)
    }
  }
})

test('Keine Abkürzung durch eine knapp angeschnittene Hindernisecke',()=>{
  const g=new Game(),a={x:2592.772212759992,y:1005.2898914106554},b={x:2568,y:1038}
  g.nav.cells.fill(0)
  g.nav.cells[83*(KF.W/16)+161]=1
  assert.equal(g.nav.clearLine(a,b),false)
})

test('Ein abgeschnittener Zielpunkt führt zur nächsten begehbaren Stelle',()=>{
  const g=new Game()
  const u=g.army(0)[0],p={x:1950,y:1218.5}
  g.moveGroup([u],p,false)
  run(g,31)
  assert.equal(u.job,'idle')
  assert.ok(dist(u,p)<80)
})

test('Ein grösserer Trupp kommt gemeinsam über die Brücke',()=>{
  const g=new Game()
  const troops=Array.from({length:22},(_,i)=>g.addUnit('guard',0,g.nav.closest(local(0,210+i%5*34,5+Math.floor(i/5)*26))))
  const dest={x:1870,y:1230}
  g.moveGroup(troops,dest,false)
  run(g,28)
  assert.ok(troops.every(u=>u.x>1700&&dist(u,dest)<180))
})

test('Kriegsnebel und Spielstand erhalten Sicht, Forschung, Bau und laufende Aufträge',()=>{
  const g=new Game({fog:true,map:'pass'})
  assert.ok(!g.visible(g.home(1)))
  assert.ok(g.visible(g.home(0)))
  assert.ok(!g.visible(g.army(1)[0]))
  generous(g);g.addBuilding('lumber',0,local(0,-275,-79),true);g.addBuilding('mill',0,local(0,168,144),true);g.rebuild()
  assert.equal(g.enqueue(g.home(0),'age'),'')
  buildNear(g,'house',50,140)
  run(g,3)
  const snap=JSON.parse(JSON.stringify(g.snapshot())),restored=new Game({snapshot:snap})
  assert.equal(restored.clock,g.clock)
  assert.deepEqual(stocks(restored),stocks(g))
  assert.deepEqual(g.home(0).queue,restored.home(0).queue)
  assert.equal(restored.terrain.name,'Steinpass')
  assert.deepEqual(g.vision.save(),restored.vision.save())
  run(restored,35)
  assert.equal(restored.teams[0].age,2);assert.equal(restored.cap(0),11)
  assert.equal(g.teams[0].age,1)
  const scout=restored.army(0)[0]
  restored.send(scout,homes[1])
  for(let i=0;i<35*20&&!restored.visible(restored.home(1));i++)restored.step()
  assert.ok(restored.visible(restored.home(1)))
})

test('Drei Schwierigkeitsstufen bauen, forschen und besiegen ein passives Dorf',()=>{
  const attacks={}
  for(const difficulty of Object.keys(levels)){
    const g=new Game({difficulty})
    g.begin()
    for(let i=0;i<20*950&&!g.result;i++){
      g.step()
      if(!attacks[difficulty]&&g.ai.round)attacks[difficulty]=g.clock
      g.events.length=0
    }
    assert.equal(g.result?.winner,1,difficulty)
    assert.equal(g.result.reason,'hall')
    assert.ok(g.teams[1].age>=2)
    assert.ok(g.teams[1].stats.buildings>=2)
    assert.ok(g.teams[1].stats.trained>=5)
    const time=g.clock
    run(g,17);assert.equal(g.clock,time)
  }
  assert.ok(attacks.hard<attacks.normal&&attacks.normal<attacks.easy)
})
test('Komplette Partie mit fünf Zeitaltern und einem Sieg ohne Zusatzressourcen',()=>{
  const {playMatch}=require('./strategy.cjs')
  const g=new Game()
  const report=playMatch(g,KF)
  assert.equal(report.ages.length,5)
  assert.equal(report.winner,0)
  assert.equal(report.reason,'hall')
  assert.ok(report.attacks>0)
  assert.ok(g.teams[1].age>=3)
  assert.ok(g.home(0).hp>0)
  for(const t of g.teams)for(const k of resources)assert.ok(t.resources[k]>=-.00001)
})
test('Fern der Dorfmitte ausgebildete Einheiten nehmen am nächsten Angriff teil',()=>{
  const g=new Game({difficulty:'hard',fog:true})
  const place=g.nav.closest(local(1,-570,330))
  for(let i=0;i<7;i++)g.addUnit('guard',1,place)
  assert.ok(dist(place,g.home(1))>540)
  g.ai.wave=0
  KF.plan(g)
  assert.equal(g.ai.round,1)
  assert.ok(g.army(1).some(u=>u.raiding&&dist(g.home(1),u)>540))
})

test('Schafe geben endliche Nahrung ab und Siedler tragen zum Zentrum zurück',()=>{
  const g=new Game({humans:[0,1]}),workers=g.people(0,'villager').slice(0,2)
  const sheep=KF.nearest(g.nodes,g.home(),n=>n.type==='sheep')
  const before=stocks(g)
  assert.ok(!KF.issue(g,0,{action:'harvest',target:sheep.id,ids:workers.map(w=>w.id)}).error)
  run(g,7)
  assert.ok(sheep.claimed)
  assert.ok(sheep.amount<125)
  run(g,48)
  assert.equal(sheep.amount,0)
  assert.ok(stocks(g).food>=before.food+125)
  assert.ok(workers.every(u=>u.pref==='food'&&u.target!==sheep.id))
  assert.ok(!g.source(sheep,0))
})

test('Sieben Mauerstücke, ein Durchgang für zwei verbündete Farben und ein Schloss',()=>{
  const g=new Game({mode:'teams',humans:[0,1,2,3]})
  generous(g);g.teams[0].age=3
  const p=g.local(0,420,0)
  const a={x:p.x-3*KF.half,y:p.y-3*KF.rise},b={x:p.x+3*KF.half,y:p.y+3*KF.rise}
  const before=stocks(g)
  const r=g.buildLine(0,'wall',a,b)
  assert.equal(r.sites.length,7)
  assert.equal(stocks(g).stone,before.stone-49)
  const old=r.sites[3]
  run(g,60)
  assert.ok(r.sites.every(s=>s.done))
  for(const {id} of g.teams)assert.equal(g.nav.free(old.x,old.y,id),false)
  const gate=g.build(0,'gate',old).b
  assert.ok(gate)
  assert.ok(!g.get(old.id))
  run(g,23)
  assert.equal(gate.done,true)
  const canCross=()=>g.teams.map(t=>g.nav.free(gate.x,gate.y,t.id))
  assert.deepEqual(canCross(),[true,false,true,false])
  g.toggleGate(gate);assert.deepEqual(canCross(),[false,false,false,false])
  g.toggleGate(gate)
  const start={x:gate.x+49,y:gate.y-49*KF.ASPECT},end={x:gate.x-49,y:gate.y+49*KF.ASPECT}
  assert.equal(g.nav.clearLine(start,end,0),true)
  assert.equal(g.nav.clearLine(start,end,1),false)
  assert.ok(g.nav.route({...start,team:1},end).length>1)
})

test('Wohnhäuser besetzen jeweils 2 × 2 Felder und können bündig aneinandergrenzen',()=>{
  const g=new Game({humans:[0,1]})
  const a=KF.snap('house',g.local(0,213,-25)),b={x:a.x+56,y:a.y+KF.rise*2}
  const first=g.build(0,'house',a).b
  assert.ok(first)
  assert.equal(buildings.house.tiles,2)
  assert.ok(g.canBuild(0,'house',{x:a.x+28,y:a.y+KF.rise}))
  assert.equal(g.canBuild(0,'house',b),'')
  const second=g.build(0,'house',b,[g.people(0,'villager')[1]]).b
  assert.ok(second)
  const middle={x:a.x+28,y:a.y+KF.rise}
  assert.equal(g.nav.free(middle.x,middle.y),false)
  for(const {x,y} of KF.corners(a,1.85))assert.equal(g.nav.free(x,y),false)
  assert.deepEqual(KF.snap('house',{x:a.x+4,y:a.y-3}),a)
})

test('Lager nehmen passende Ladungen an, ein Acker beschäftigt genau einen Siedler',()=>{
  const g=new Game({humans:[0,1]})
  const camp=g.addBuilding('lumber',0,g.local(0,-320,-72),true)
  const mine=g.addBuilding('mine',0,g.local(0,-176,134),true)
  const mill=g.addBuilding('mill',0,g.local(0,233,127),true)
  const farm=g.addBuilding('farm',0,g.local(0,144,203),true)
  g.rebuild()
  const workers=g.people(0,'villager')
  for(const [i,k,c] of [[0,'wood',camp],[1,'gold',mine],[2,'stone',mine]]){
    const u=workers[i]
    Object.assign(u,g.nav.closest({x:c.x+73,y:c.y},u),{cargo:k,carry:18})
    assert.equal(g.dropOff(u),c)
    g.setJob(u,'deliver')
  }
  const before=stocks(g)
  g.begin();run(g,4)
  for(const k of ['wood','gold','stone'])assert.equal(stocks(g)[k],before[k]+18)
  for(const u of workers)g.setJob(u,'idle')
  assert.ok(g.harvest(workers[0],farm))
  assert.equal(g.harvest(workers[1],farm),false)
  assert.ok(g.accepts(mill,'food',0));assert.ok(!g.accepts(mill,'wood',0))
  run(g,50)
  assert.ok(stocks(g).food>before.food)
})

test('Heiler helfen automatisch, folgen über die Teamgrenze und heilen keine Maschinen',()=>{
  const g=new Game({mode:'teams',humans:[0,1,2,3]})
  const p=g.local(0,222,-16)
  const u=g.addUnit('healer',0,p),friend=g.addUnit('guard',2,{x:p.x+78,y:p.y})
  const ram=g.addUnit('ram',2,p)
  friend.hp=15;ram.hp=1;g.begin();run(g,7)
  assert.ok(friend.hp>15);assert.equal(ram.hp,1)
  assert.ok(!g.assist(u,ram));assert.ok(!g.assist(u,g.army(1)[0]))
  assert.ok(g.assist(u,friend))
  g.send(friend,g.local(0,535,80))
  run(g,13)
  assert.equal(friend.hp,g.stats(friend).max)
  assert.ok(dist(u,friend)<130)
  assert.ok(g.teams[0].stats.healed>60)
  assert.equal(g.stats(u).attack,0)
})

test('Forschung verbessert bestehende und zukünftige Truppen ohne Gratisheilung',()=>{
  const g=new Game({humans:[0,1]}),t=g.teams[0]
  generous(g);t.age=3
  const barracks=g.addBuilding('barracks',0,g.local(0,235,-65),true)
  const second=g.addBuilding('barracks',0,g.local(0,204,145),true)
  g.addBuilding('house',0,g.local(0,-172,-99),true)
  const guard=g.addUnit('guard',0,g.local(0,235,88))
  const prev=g.stats(guard)
  guard.hp*=.5;g.rebuild()
  assert.ok(g.enqueue(barracks,'veterans'))
  assert.equal(g.enqueue(barracks,'blades'),'')
  assert.match(g.enqueue(second,'blades'),/in Arbeit/)
  run(g,21)
  const advanced=g.stats(guard)
  assert.ok(advanced.attack>prev.attack)
  assert.equal(guard.hp,advanced.max*.5)
  assert.equal(g.art('guard'),'mailguard0')
  assert.equal(g.enqueue(barracks,'veterans'),'')
  assert.equal(g.enqueue(barracks,'guard'),'')
  run(g,35)
  const trained=g.people(0,'guard')[1]
  assert.ok(trained)
  assert.equal(g.stats(trained).attack,g.stats(guard).attack)
  assert.equal(g.level('guard',0).name,'Gardist')
  assert.equal(g.level('guard',1).name,'Wache')
  assert.equal(g.stats(trained).armor,prev.armor+1)
})

test('Markt, Zoll, Freihandel, Pendelroute und Wechsel bei Verlust des Partners',()=>{
  const g=new Game({mode:'teams',humans:[0,1,2,3],fog:true})
  const t=g.teams[0];t.age=2;generous(g)
  const a=g.addBuilding('market',0,g.local(0,221,113),true)
  const b=g.addBuilding('market',2,g.local(2,221,113),true)
  const c=g.addBuilding('market',1,g.local(1,221,113),true)
  g.rebuild();g.vision.update()
  assert.ok(g.visible(b));assert.ok(!g.visible(c))
  assert.equal(g.partner(c,0),false)
  const stock=stocks(g),other=g.teams[2].resources.wood
  assert.ok(g.tribute(0,1,'wood'))
  assert.equal(g.tribute(0,2,'wood'),'')
  assert.equal(t.resources.wood,stock.wood-110)
  assert.equal(g.teams[2].resources.wood,other+100)
  assert.equal(g.enqueue(a,'freeTrade'),'')
  assert.equal(g.enqueue(a,'trader'),'')
  run(g,17)
  assert.equal(g.tribute(0,2,'wood'),'')
  assert.equal(t.resources.wood,stock.wood-210-units.trader.cost.wood)
  run(g,20)
  const cart=g.people(0,'trader')[0]
  assert.equal(cart.target,b.id);assert.equal(t.stats.traded,0)
  for(let i=0;i<50*20&&!cart.inbound;i++)g.step()
  assert.ok(cart.inbound);assert.equal(t.stats.traded,0)
  const gold=cart.carry,prev=t.resources.gold
  for(let i=0;i<50*20&&cart.inbound;i++)g.step()
  assert.equal(t.stats.traded,gold)
  assert.equal(t.resources.gold,prev+gold)
  b.hp=0;g.cleanup();run(g,.2)
  assert.ok(g.posts.some(p=>p.id===cart.target))
})
test('Burg verteidigt gegen zwei Ziele, Verbündete bleiben verschont',()=>{
  const g=new Game({mode:'teams',humans:[0,1,2,3]})
  const fort=g.addBuilding('castle',0,g.local(0,365,0),true)
  const unit=id=>g.addUnit('guard',id,{x:fort.x+146,y:fort.y+id*23})
  const a=unit(1),b=unit(3),c=unit(2)
  a.cool=b.cool=c.cool=5 // isolate the two automatic attacks from the castle
  g.rebuild();g.begin();run(g,.2)
  assert.ok(a.hp<units.guard.hp&&b.hp<units.guard.hp)
  assert.equal(c.hp,units.guard.hp)
  assert.equal(g.cap(0),15)
})
test('Erst das letzte gegnerische Zentrum entscheidet im Bündnis',()=>{
  const g=new Game({mode:'teams',humans:[0,1,2,3]})
  g.home(1).hp=0;g.cleanup()
  assert.equal(g.result,null);assert.equal(g.home(1),undefined)
  assert.equal(g.enemy(0).team,3)
  g.home(3).hp=0;g.cleanup()
  assert.ok(g.allied(0,g.result.winner))
  assert.equal(g.result.reason,'hall')
})
test('Eine Lieferung verbraucht Ansehen, kommt zeitversetzt und übersteht Laden',()=>{
  const g=new Game()
  assert.ok(g.ship(0,'gold'));g.earn(0,200)
  const before=stocks(g)
  assert.equal(g.ship(0,'gold'),'')
  run(g,17)
  const restored=new Game({snapshot:g.snapshot()})
  assert.equal(stocks(restored).gold,before.gold)
  run(restored,4)
  assert.equal(stocks(restored).gold,before.gold+170)
  assert.equal(restored.teams[0].deliveries,1)
})

function walledTown(fog=false){
  const g=new Game({humans:[0,1],fog})
  for(const u of g.units)u.hp=0
  g.cleanup()
  g.nodes=[];g.decor=[];g.nav=new KF.Navigation(g)
  const h=g.home(1),c=KF.grid(h),p=(u,v)=>KF.project(c.u+u,c.v+v)
  for(let j=-6;j<6;j++)for(let i=-6;i<6;i++){
    if(i===-6||i===5||j===-6||j===5)
      g.addBuilding(i===-6&&j===0?'gate':'wall',1,p(i+.5,j+.5),true)
  }
  const ram=g.addUnit('ram',0,p(-20.5,.5))
  g.rebuild();g.vision?.update();g.begin()
  return {g,h,p,ram}
}
test('Eine Belagerung öffnet genau eine Bresche und zieht auch im Nebel weiter',()=>{
  const {g,h,ram}=walledTown(true)
  const walls=g.list(1,'wall').length
  g.send(ram,h,true)
  run(g,36)
  assert.ok(h.hp>0&&h.hp<buildings.hall.hp)
  assert.equal(g.list(1,'gate').length,0)
  assert.equal(g.list(1,'wall').length,walls)
  run(g,35)
  assert.equal(g.result?.winner,0)
})
test('Bewegen allein gibt keinen Befehl zum Durchbrechen einer Mauer',()=>{
  const {g,h,ram}=walledTown()
  g.send(ram,h,false)
  run(g,36)
  assert.equal(g.list(1,'gate')[0].hp,buildings.gate.hp)
  assert.ok(g.list(1,'wall').every(o=>o.hp===buildings.wall.hp))
  assert.equal(h.hp,buildings.hall.hp)
})
test('Der Zugang im Mauerring funktioniert auch nach Verriegelung und erneutem Öffnen',()=>{
  const {g,p}=walledTown()
  const gate=g.list(1,'gate')[0]
  const u=g.addUnit('scout',1,p(-9,.5))
  const goal=p(-3.5,.5)
  assert.ok(g.nav.route(u,goal,30).length>0)
  g.toggleGate(gate)
  assert.equal(g.nav.route(u,goal,30).length,0)
  g.toggleGate(gate)
  g.send(u,goal)
  run(g,6)
  assert.ok(dist(u,goal)<30)
})
test('Bei Mehrfachauswahl werden freie Ausbildungsplätze aller Kasernen genutzt',()=>{
  const g=new Game({humans:[0,1]})
  generous(g)
  const a=g.addBuilding('barracks',0,local(0,220,90),true)
  const b=g.addBuilding('barracks',0,local(0,-320,120),true)
  g.addBuilding('castle',0,local(0,320,-190),true)
  for(let i=0;i<6;i++)assert.equal(g.enqueue(a,'guard'),'')
  const r=KF.issue(g,0,{action:'queue',target:a.id,ids:[a.id,b.id],multi:true,type:'guard'})
  assert.equal(r.n,5)
  assert.equal(b.queue.length,5)
})


// A distant pair makes the return trip long enough to save or interrupt it.
// Since V9 the five home sheep already start next to the hall.
function distantPair(g){
  const pair=g.nodes.filter(n=>n.type==='sheep'&&dist(n,g.home())<265).slice(0,2)
  const site=[g.local(0,-327,83),g.local(0,-288,69)]
  for(const [j,n] of pair.entries())Object.assign(n,site[j])
  return pair[0]
}
test('Späher sammeln eine Herde ein, auch beim Laden auf halbem Weg',()=>{
  const g=new Game({mode:'teams',fog:true,humans:[0,1,2,3]})
  const scout=g.people(0,'scout')[0]
  const sheep=distantPair(g)
  const u=g.people(0,'villager')[0]
  assert.equal(KF.issue(g,0,{action:'herd',target:sheep.id,ids:[scout.id]}).error,undefined)
  run(g,5)
  assert.equal(sheep.leader,scout.id)
  assert.equal(scout.flock.length,2)
  assert.equal(g.harvest(u,sheep),false)
  const replay=new Game({snapshot:g.snapshot()})
  run(g,15);run(replay,15)
  assert.equal(scout.job,'idle')
  assert.deepEqual(sheep,replay.get(sheep.id))
  assert.ok(dist(sheep,g.home())<185)
  assert.equal(g.harvest(u,sheep),true)
  run(g,8)
  assert.ok(sheep.amount<125)
  assert.ok(KF.issue(g,0,{action:'herd',target:sheep.id}).error)
  assert.equal(g.pop(0),4)
})
test('Eine Herde wird nach Abbruch oder Verlust des Spähers wieder frei',()=>{
  for(const interrupt of ['halt','loss']){
    const g=new Game({humans:[0,1]})
    const scout=g.people(0,'scout')[0]
    const sheep=distantPair(g)
    KF.issue(g,0,{action:'herd',target:sheep.id})
    run(g,5)
    assert.equal(sheep.leader,scout.id)
    if(interrupt==='halt')KF.issue(g,0,{action:'halt',ids:[scout.id]})
    else {scout.hp=0;g.cleanup()}
    assert.ok(!g.nodes.some(o=>o.leader))
    assert.equal(g.source(sheep,0),true)
  }
})
test('Ein Handelswechsel behält die Ladung und gilt für alle Karren desselben Marktes',()=>{
  const g=new Game({mode:'teams',humans:[0,1,2,3]})
  const origin=g.addBuilding('market',0,g.local(0,230,40),true)
  const ally=g.addBuilding('market',2,g.local(2,310,20),true)
  const foe=g.addBuilding('market',1,g.local(1,310,20),true)
  g.rebuild()
  const cart=g.addUnit('trader',0,g.local(0,0,125))
  g.tradeRoute(cart,ally,origin)
  for(let i=0;i<60*20&&!cart.inbound;i++)g.step()
  const cargo=cart.carry
  assert.ok(cargo>0)
  const route=dest=>KF.issue(g,0,{action:'link',target:origin.id,dest:dest.id})
  assert.ok(route(foe).error)
  assert.equal(route(g.posts[1]).error,'')
  assert.equal(cart.target,g.posts[1].id)
  assert.equal(cart.inbound,true)
  assert.equal(g.destination(origin),g.posts[1])
  for(let i=0;i<60*20&&cart.inbound;i++)g.step()
  assert.equal(g.teams[0].stats.traded,cargo)
})
test('Ein verbündeter Computer liefert Rohstoffe und behält das richtige Angriffsziel',()=>{
  const g=new Game({mode:'teams',humans:[0,1,3]})
  const t=g.teams[2]
  t.resources.wood=1100
  g.addBuilding('market',2,g.local(2,250,-40),true)
  const before=stocks(g)
  assert.equal(g.request(0,2,'wood'),'')
  run(g,5)
  assert.equal(stocks(g).wood,before.wood+100)
  assert.ok(!g.openRequest(2))
  for(let i=0;i<6;i++)g.addUnit('guard',2,g.local(2,i*24,136))
  assert.equal(g.request(0,2,'raid'),'')
  run(g,4)
  const group=g.army(2).filter(u=>u.raiding)
  assert.ok(group.length>=3)
  assert.ok(group.every(u=>u.raidingTarget===g.enemy(0).team))
})


test('Zuflucht schützt, heilt und reserviert Wohnraum auch nach dem Laden',()=>{
  const g=new Game({humans:[0,1]})
  const h=g.home(),u=g.people(0,'villager')[0],sheep=g.nodes.find(n=>n.type==='sheep')
  const attack=g.stats(h).attack
  g.harvest(u,sheep);u.hp=10
  const ids=g.people(0,'villager').map(v=>v.id)
  assert.ok(KF.issue(g,1,{action:'shelter',ids,target:h.id}).error)
  assert.equal(KF.issue(g,0,{action:'shelter',ids,target:h.id}).error,'')
  run(g,8)
  assert.equal(h.garrison.length,3)
  assert.equal(g.people(0,'villager').length,0)
  assert.equal(g.pop(0),4)
  assert.ok(g.stats(h).attack>attack)
  assert.ok(u.hp>10)
  assert.ok(!g.get(u.id))
  const saved=new Game({snapshot:g.snapshot()})
  assert.equal(saved.pop(0),4)
  assert.ok(KF.issue(saved,1,{action:'leave',target:h.id}).error)
  assert.equal(KF.issue(saved,0,{action:'leave',target:h.id}).error,'')
  assert.equal(saved.people(0,'villager').length,3)
  assert.equal(saved.pop(0),4)
  assert.equal(saved.get(u.id).job,'gather')
  assert.equal(saved.get(u.id).target,sheep.id)
  assert.equal(saved.stats(saved.home()).attack,attack)
})
test('Turm nimmt höchstens vier Personen auf, die beim Einsturz wieder herauskommen',()=>{
  const g=new Game({humans:[0,1]})
  const b=g.addBuilding('tower',0,g.local(0,248,88),true)
  const ram=g.addUnit('ram',0,g.local(0,180,130))
  const extra=g.addUnit('guard',0,g.local(0,195,66))
  g.rebuild()
  assert.ok(g.shelter([ram],b))
  assert.equal(g.shelter(g.people(0),b),'')
  assert.equal(g.shelterSpace(b),0)
  run(g,12)
  assert.equal(b.garrison.length,4)
  assert.ok(g.get(ram.id))
  assert.ok(!g.get(extra.id))
  assert.equal(g.pop(0),6)
  b.hp=0;g.cleanup()
  assert.equal(g.people(0).length,6)
  assert.equal(g.pop(0),6)
  for(const u of g.people(0)){
    assert.equal(u,g.get(u.id))
    assert.ok(!u.inside&&g.nav.free(u.x,u.y,0))
  }
})


test('Umschalt hängt Rohstoffaufträge an Bauten und Wegpunkte an einen Marsch an',()=>{
  const g=new Game({humans:[0,1]})
  const u=g.people(0,'villager')[0],ids=[u.id]
  const tree=KF.nearest(g.nodes,g.home(),n=>goods[n.type]==='wood')
  const b=KF.issue(g,0,{action:'build',type:'house',point:g.local(0,218,-30),ids}).b
  assert.ok(b)
  assert.ok(!KF.issue(g,0,{action:'harvest',target:tree.id,ids,append:true}).error)
  assert.equal(u.job,'build')
  run(g,23)
  assert.ok(b.done)
  assert.equal(u.pref,'wood')
  assert.equal(u.target,tree.id)
  run(g,16)
  assert.ok(g.teams[0].stats.gathered>0)
  const v=g.people(0,'scout')[0]
  const send=(x,y,append=false)=>KF.issue(g,0,{action:'move',ids:[v.id],point:g.local(0,x,y),append})
  send(-175,125);send(178,165,true)
  assert.equal(v.after.length,1)
  run(g,13)
  assert.equal(v.job,'idle')
  assert.ok(dist(v,g.local(0,178,165))<15)
  send(-175,125);send(188,154,true);KF.issue(g,0,{action:'halt',ids:[v.id]})
  assert.ok(!v.after)
})


function fenceTest(){
  const g=new Game({mode:'teams',humans:[0,1,2,3]})
  const p=KF.snap('palisade',g.local(0,420,0))
  const at=i=>({x:p.x+i*KF.half,y:p.y+i*KF.rise})
  const line=(type='palisade',withGate=true)=>KF.issue(g,0,{
    action:'build',type,start:at(-3),point:at(3),ids:g.people(0,'villager').map(u=>u.id),withGate
  })
  return {g,p,at,line}
}

test('In der Siedlerzeit passen Holzmauer und Holztor zusammen. Stein braucht die Gildenzeit',()=>{
  const {g,p,at,line}=fenceTest()
  const before=stocks(g)
  for(const type of ['palisade','woodGate'])assert.equal(g.canBuild(0,type),'')
  for(const type of ['wall','gate'])assert.match(g.canBuild(0,type),/Gildenzeit/)
  assert.ok(g.build(0,'woodGate',p).error)
  assert.ok(g.buildLine(0,'palisade',p,at(1),[],false,true).error)
  assert.match(line('wall').error,/Gildenzeit/)
  assert.deepEqual(stocks(g),before)
  assert.equal(g.structures.length,4)
  const plan=g.wallPlan(0,'palisade',at(-3),at(3),true)
  assert.equal(plan.error,'')
  assert.deepEqual(plan.cost,{wood:44})
  g.teams[0].resources.wood=43
  assert.match(line().error,/1 Holz/)
  assert.equal(g.structures.length,4)
  assert.equal(stocks(g).wood,43)
  g.teams[0].resources.wood=44
  const {sites}=line()
  assert.equal(stocks(g).wood,0)
  assert.deepEqual(sites.map(b=>b.type),plan.tiles.map(t=>t.type))
  const gate=sites[3]
  assert.equal(gate.type,'woodGate')
  assert.equal(g.nav.free(gate.x,gate.y,0),false)
  run(g,36)
  assert.ok(sites.every(b=>b.done))
  const access=()=>g.teams.map(t=>g.nav.free(gate.x,gate.y,t.id))
  assert.deepEqual(access(),[true,false,true,false])
  assert.ok(KF.issue(g,2,{action:'gate',target:gate.id}).error)
  assert.deepEqual(access(),[true,false,true,false])
  KF.issue(g,0,{action:'gate',target:gate.id})
  assert.deepEqual(access(),[false,false,false,false])
  assert.equal(KF.issue(g,0,{action:'demolish',target:gate.id}).count,1)
  assert.deepEqual(access(),[true,true,true,true])
  g.teams[0].resources.wood=20
  assert.equal(g.gatePosition(0,'woodGate',p,1).axis,0)
  assert.equal(g.build(0,'woodGate',p).b.type,'woodGate')
})

test('Stein verstärkt ganze Züge samt Schloss. Der Abbruch stellt das alte Tor nach dem Laden wieder her',()=>{
  const {g,p,at,line}=fenceTest()
  const old=line().sites[3]
  run(g,40);g.toggleGate(old)
  old.hp-=31
  g.teams[0].age=2;generous(g)
  const plan=g.wallPlan(0,'wall',at(-3),at(3))
  assert.deepEqual(plan.cost,{stone:67,wood:20})
  const {sites}=line('wall',false)
  assert.equal(sites.length,7)
  const gate=sites[3]
  assert.equal(gate.type,'gate')
  assert.equal(gate.locked,true)
  assert.equal(stocks(g).stone,4933)
  assert.equal(stocks(g).wood,4980)
  const copy=new Game({snapshot:g.snapshot()})
  const cmd={action:'cancelSite',target:gate.id}
  assert.ok(!KF.issue(copy,0,cmd).error)
  const back=copy.barrierAt(0,p)
  assert.equal(back.type,'woodGate')
  assert.equal(back.hp,old.hp)
  assert.equal(back.locked,true)
  assert.equal(stocks(copy).stone,4955.5)
  assert.equal(stocks(copy).wood,4998)
  assert.ok(KF.issue(copy,0,cmd).error)
  assert.equal(stocks(copy).wood,4998)
  run(g,75)
  assert.ok(sites.every(b=>b.done&&!b.previous))
  assert.equal(g.list(0,'wall',true).length,6)
  assert.equal(g.list(0,'gate',true).length,1)
  assert.equal(g.nav.free(p.x,p.y,0),false)
  g.toggleGate(gate)
  assert.equal(g.nav.free(p.x,p.y,0),true)
  assert.equal(g.nav.free(p.x,p.y,1),false)
  assert.ok(KF.issue(g,0,cmd).error)
})

test('Bei einem alten Bauplan ohne Kosteneintrag wird nur der frühere Holzpreis erstattet',()=>{
  const {g,p}=fenceTest()
  const site=g.addBuilding('gate',0,p)
  const old=new Game({snapshot:g.snapshot()})
  const before=stocks(old)
  KF.issue(old,0,{action:'cancelSite',target:site.id})
  assert.deepEqual(stocks(old),{...before,wood:before.wood+31.5})
})

test('Abriss prüft zuerst die gesamte Auswahl einschliesslich Dorfzentrum, Verbündeter und Baustellen',()=>{
  const {g,p,at}=fenceTest()
  const first=g.addBuilding('palisade',0,p,true),second=g.addBuilding('palisade',0,at(1),true)
  const ally=g.addBuilding('palisade',2,at(2),true),enemy=g.addBuilding('wall',1,at(3),true)
  const site=g.addBuilding('palisade',0,at(-1))
  g.rebuild()
  const before=stocks(g),cmd={action:'demolish',target:first.id}
  for(const o of [ally,enemy,g.home(),site,g.people(0)[0],g.nodes[0],{id:-1}]){
    assert.ok(KF.issue(g,0,{...cmd,ids:[second.id,o.id]}).error)
    assert.equal(g.get(first.id),first)
    assert.equal(g.get(second.id),second)
  }
  assert.ok(KF.issue(g,0,{...cmd,ids:Array(KF.popMax+1).fill(second.id)}).error)
  assert.ok(KF.issue(g,2,cmd).error)
  assert.ok(KF.issue(g,0,{action:'cancelSite',target:first.id}).error)
  assert.equal(KF.issue(g,0,{...cmd,ids:[first.id,second.id,second.id]}).count,2)
  assert.ok(!g.get(first.id)&&!g.get(second.id))
  assert.deepEqual(stocks(g),before)
  assert.ok(g.get(ally.id)&&g.get(enemy.id)&&g.get(site.id))
  assert.ok(g.home()&&!g.result&&g.nav.free(p.x,p.y,1))
  assert.ok(g.build(0,'palisade',p).b)
})

test('Wohnraum und laufende Aufträge werden beim Abriss genau einmal verrechnet',()=>{
  const g=new Game({humans:[0,1]})
  generous(g);g.teams[0].age=2
  const house=buildNear(g,'house',218,-30)
  run(g,25)
  assert.ok(house.done)
  const barracks=g.addBuilding('barracks',0,g.local(0,40,168),true)
  g.addUnit('guard',0,g.local(0,155,95))
  g.addUnit('guard',0,g.local(0,162,105))
  const before=stocks(g)
  assert.equal(g.enqueue(barracks,'guard'),'')
  assert.equal(g.enqueue(barracks,'blades'),'')
  barracks.queue[0].elapsed=8
  const ids=[house.id,barracks.id,barracks.id]
  const plan=g.demolitionPlan(0,ids)
  assert.equal(plan.orders,2)
  assert.equal(plan.occupied,6)
  assert.equal(plan.capacity,5)
  assert.deepEqual(plan.refund,{food:175,wood:18,gold:65})
  const cmd={action:'demolish',target:house.id,ids}
  assert.equal(KF.issue(g,0,cmd).count,2)
  assert.ok(KF.issue(g,0,cmd).error)
  assert.deepEqual(stocks(g),before)
  assert.equal(g.cap(0),5)
  assert.equal(g.pop(0),6)
  assert.equal(g.reserved(0),0)
  assert.match(g.enqueue(g.home(),'villager'),/Wohnraum/)
  assert.ok(!g.learned(0,'blades'))
  assert.ok(g.build(0,'house',house).b)
})

test('Einquartierte verlassen einen abgerissenen Turm lebend und setzen ihre Arbeit fort',()=>{
  const g=new Game({humans:[0,1]})
  const b=g.addBuilding('tower',0,g.local(0,248,88),true)
  const sheep=g.nodes.find(n=>n.type==='sheep')
  const workers=g.people(0,'villager')
  g.harvest(workers[0],sheep);g.rebuild()
  assert.equal(g.shelter(workers,b),'')
  run(g,14)
  assert.equal(g.demolitionPlan(0,[b.id]).residents,3)
  const copy=new Game({snapshot:g.snapshot()})
  assert.equal(copy.demolish(0,[b.id]).count,1)
  assert.equal(copy.people(0).length,4)
  assert.equal(copy.pop(0),4)
  for(const u of workers){
    const v=copy.get(u.id)
    assert.ok(v&&!v.inside&&v.hp>0&&copy.nav.free(v.x,v.y,0))
  }
  assert.equal(copy.get(workers[0].id).target,sheep.id)
  assert.equal(copy.get(workers[0].id).job,'gather')
})

test('Beim Marktabriss bleiben Handelsladung und neue Wege erhalten, ungültige Treffpunkte verschwinden',()=>{
  const {g}=fenceTest()
  const origin=g.addBuilding('market',0,g.local(0,340,0),true)
  const backup=g.addBuilding('market',0,g.local(0,58,165),true)
  const ally=g.addBuilding('market',2,g.local(2,310,20),true)
  g.rebuild()
  const cart=g.addUnit('trader',0,g.local(0,0,125))
  g.linkMarkets(0,origin,ally)
  g.tradeRoute(cart,ally,origin)
  cart.inbound=true;cart.carry=55;cart.cargo='gold'
  assert.equal(g.demolish(2,[ally.id]).count,1)
  assert.ok(!origin.rally&&g.posts.includes(g.get(cart.target)))
  assert.equal(g.demolish(0,[origin.id]).count,1)
  assert.equal(cart.origin,backup.id)
  assert.equal(cart.carry,55)
  assert.equal(cart.inbound,true)
  assert.equal(g.demolish(0,[backup.id]).count,1)
  assert.equal(cart.job,'idle')
  assert.equal(cart.carry,55)
  assert.ok(cart.waitingForMarket)
  const saved=new Game({snapshot:g.snapshot()})
  saved.teams[0].age=2;generous(saved)
  const wagon=saved.get(cart.id)
  const manual=saved.addUnit('trader',0,g.local(0,0,110))
  manual.waitingForMarket=wagon.waitingForMarket
  KF.issue(saved,0,{action:'halt',ids:[manual.id]})
  const next=saved.build(0,'market',origin,saved.people(0,'villager')).b
  assert.ok(next)
  for(let i=0;i<35*20&&!next.done;i++)saved.step()
  assert.ok(next.done)
  assert.equal(wagon.job,'trade')
  assert.equal(wagon.origin,next.id)
  assert.equal(wagon.inbound,true)
  assert.equal(manual.job,'idle')
  assert.ok(!wagon.waitingForMarket)
  run(saved,10)
  assert.equal(saved.teams[0].stats.traded,55)
})

test('Der Baustopp spart fertige Segmente aus und lässt Folgeaufträge bestehen',()=>{
  const {g,line}=fenceTest()
  const job=line().sites
  const atStart=stocks(g)
  const tree=g.nodes.find(n=>n.type==='fir')
  const worker=g.people(0,'villager')[0]
  assert.ok(!KF.issue(g,0,{action:'harvest',target:tree.id,ids:[worker.id],append:true}).error)
  for(let i=0;i<20*35&&!job[1].done;i++)g.step()
  const pending=g.wallRun(job.at(-1))
  assert.equal(pending.length,5)
  const ids=pending.map(s=>s.id)
  const action={action:'cancelSite',ids,target:ids[0]}
  const before=stocks(g)
  assert.ok(KF.issue(g,2,action).error)
  assert.ok(KF.issue(g,0,{...action,ids:[...ids,job[0].id]}).error)
  assert.equal(stocks(g).wood,atStart.wood)
  assert.equal(KF.issue(g,0,action).count,5)
  assert.deepEqual(stocks(g),{...before,wood:before.wood+32.4})
  assert.ok(KF.issue(g,0,action).error)
  assert.equal(g.list(0,'palisade',true).length,2)
  assert.equal(g.list(0,'woodGate').length,0)
  run(g,.5)
  assert.equal(worker.job,'gather')
  assert.equal(worker.target,tree.id)
})

test('Verstärken und Rückbau betreffen nur den ausgewählten Mauerzug, auch mit Tor und nach dem Laden',()=>{
  const {g,line,at}=fenceTest()
  const pieces=line().sites
  run(g,38)
  const end=at(3)
  const branch=g.addBuilding('palisade',0,{x:end.x+KF.half,y:end.y-KF.rise},true)
  assert.deepEqual(g.wallRun(pieces[2]),pieces)
  g.toggleGate(pieces[3])
  g.teams[0].resources.wood=20
  g.teams[0].resources.stone=66
  const cmd={action:'reinforce',target:pieces[0].id,ids:pieces.map(b=>b.id)}
  assert.match(KF.issue(g,0,cmd).error,/Gildenzeit/)
  g.teams[0].age=2
  assert.ok(KF.issue(g,2,cmd).error)
  assert.ok(KF.issue(g,0,{...cmd,ids:[g.home().id]}).error)
  assert.match(KF.issue(g,0,cmd).error,/1 Stein/)
  assert.equal(stocks(g).stone,66)
  g.teams[0].resources.stone=67
  const {sites}=KF.issue(g,0,cmd)
  assert.equal(stocks(g).stone,0)
  assert.equal(stocks(g).wood,0)
  assert.equal(sites.length,7)
  const saved=new Game({snapshot:g.snapshot()})
  const group=saved.wallRun(saved.get(sites[0].id))
  assert.equal(group.length,7)
  assert.equal(saved.cancelSites(0,group.map(b=>b.id)).count,7)
  assert.equal(stocks(saved).stone,60.3)
  assert.equal(stocks(saved).wood,18)
  const gate=saved.list(0,'woodGate')[0]
  assert.ok(gate.locked)
  assert.equal(saved.wallRun(gate).length,7)
  assert.equal(saved.demolish(0,saved.wallRun(gate).map(b=>b.id)).count,7)
  assert.ok(saved.get(branch.id))
  run(g,75)
  assert.ok(sites.every(b=>b.done))
  assert.equal(g.wallRun(sites[3]).length,7)
  assert.ok(sites[3].locked)
  assert.equal(g.list(0,'palisade').length,1)
})

test('Waagerechte und senkrechte Mauern lassen Verbündete durch das Tor, nach dem Abriss alle durch die Lücke',()=>{
  for(const [dx,dy] of [[0,144],[135,0],[168,116],[168,-116]]){
    const {g}=fenceTest()
    g.nodes=[];g.posts=[];g.decor=[];g.nav=new KF.Navigation(g)
    const p=KF.snap('palisade',g.local(0,305,0))
    const a={x:p.x-dx,y:p.y-dy},b={x:p.x+dx,y:p.y+dy}
    const {sites}=g.buildLine(0,'palisade',a,b,g.people(0,'villager'),false,true)
    run(g,65)
    assert.ok(sites.every(b=>b.done))
    const gate=sites.find(b=>b.type==='woodGate')
    const k=80/Math.hypot(dx,dy/KF.ASPECT)
    const start={x:gate.x-k*dy/KF.ASPECT,y:gate.y+k*dx*KF.ASPECT}
    const end={x:gate.x+k*dy/KF.ASPECT,y:gate.y-k*dx*KF.ASPECT}
    const paths=()=>g.teams.map(({id})=>{
      const route=g.nav.route({...start,team:id},end)
      const length=route.reduce((n,q,i)=>n+dist(q,i?route[i-1]:start),0)
      return length>100&&length<245
    })
    assert.deepEqual(paths(),[true,false,true,false])
    const ally=g.addUnit('villager',2,start)
    g.send(ally,end);run(g,4)
    assert.ok(dist(ally,end)<14)
    g.toggleGate(gate)
    assert.deepEqual(paths(),[false,false,false,false])
    assert.equal(g.demolish(0,[gate.id]).count,1)
    assert.deepEqual(paths(),[true,true,true,true])
    const next=g.build(0,'woodGate',gate).b
    assert.ok(next)
    assert.equal(next.wallRun,gate.wallRun)
    assert.deepEqual(paths(),[false,false,false,false])
    run(g,24)
    assert.deepEqual(paths(),[true,false,true,false])
  }
})
