'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
const start=(opts={})=>new K.Game({humans:[0,1],map:'plains',size:'small',seed:47,stocks:'rich',housing:25,startAge:5,victory:'conquest',...opts})
const load=g=>new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
const play=(g,s)=>{g.begin();for(let i=0;i<Math.round(s/K.STEP)&&!g.result;i++)g.step()}
const act=(g,action,params={})=>K.issue(g,0,{action,...params})
const worker=g=>g.people(0,'villager')[0]
const place=(g,k,dx=245,dy=12)=>g.addBuilding(k,0,K.snap(k,g.local(0,dx,dy)),true)
const ids=g=>g.people(0,'villager').map(u=>u.id)
function grant(g,b,k){
  Object.assign(g.teams[0].resources,{food:9900,gold:9900,wood:9900,stone:9900})
  assert.equal(g.enqueue(b,k),'',k)
  const q=b.queue.shift()
  g.completeOrder(b,q)
  assert.ok(g.learned(0,k),k)
}
test('01–03 · 11 verschiedene Bäume, Ketten auch für vorhandene Truppen und gesperrte Nachfolger',()=>{
  const locks=new Set()
  for(const [i,n] of K.nations.entries()){
    const g=start({civilizations:[i,0]})
    for(const k of n.blocked)assert.ok(g.restricted(0,k))
    locks.add(n.blocked.join())
    g.settings.fullTree=true
    for(const k of n.blocked)assert.equal(g.restricted(0,k),'')
    assert.ok(g.restricted(0,K.nations[(i+1)%K.nations.length].special))
  }
  assert.equal(locks.size,11)
  const g=start(),c=place(g,'barracks'),u=g.addUnit('guard',0,g.local(0,140,20))
  const old=u.hp
  u.hp/=2
  for(const [i,k] of ['blades','veterans','captains','imperials'].entries()){
    assert.ok(g.studies(c).some(e=>e.k===k))
    if(i<3)assert.ok(g.canQueue(c,'imperials'))
    grant(g,c,k)
    assert.equal(g.level('guard',0).rank,i+1)
    assert.equal(g.stats(u).max,u.hp*2)
  }
  assert.ok(u.hp>old*.85)
  assert.deepEqual(load(g).teams[0].learned,g.teams[0].learned)
})
test('04 · Mehrere Äcker als ein Befehl, Preis und Arbeiter exakt wie in der Vorschau',()=>{
  const g=start(),mill=place(g,'mill',175,-45),wood=g.teams[0].resources.wood
  const p=g.orchard(0,mill,3)
  assert.equal(p.tiles.length,3)
  const r=act(g,'build',{type:'farm',ids:ids(g),point:{x:mill.x,y:mill.y},target:mill.id})
  assert.ok(!r.error,r.error)
  assert.equal(wood-g.teams[0].resources.wood,p.cost.wood)
  assert.equal(new Set(g.people(0,'villager').map(u=>u.target)).size,3)
  play(g,45)
  assert.equal(g.list(0,'farm',true).length,3)
})
test('05 und 06 · Karte und Rückzugsmeldung der KI bleiben beim Laden erhalten',()=>{
  assert.ok(Object.keys(K.maps).length>=20)
  const g=start({map:'arena',fog:true}),t=g.teams[1]
  const u=g.addUnit('guard',1,g.local(1,200,0))
  g.recordVoyage(t,[u],g.home())
  u.hp=0;g.cleanup();play(g,38)
  const info=g.assess(t,g.people(1,'villager'),[],true)
  assert.equal(info.failed,1);assert.ok(info.regroup>g.clock)
  assert.deepEqual(load(g).teams[1].ai.counsel,info)
})
test('07 · Drei Wege zum Sieg laufen gemeinsam, Klosterverlust stoppt nur eine Frist',()=>{
  const g=start({victory:'standard',relicTime:2,wonderTime:3}),c=place(g,'chapel')
  place(g,'wonder',445,199)
  g.relics.forEach(r=>r.temple=c.id)
  g.refreshObjectives();assert.equal(g.timers.length,2)
  g.relics[0].temple=0;g.refreshObjectives()
  assert.equal(g.timers.length,1);assert.match(g.timers[0].key,/^w/)
  g.relics[0].temple=c.id;play(g,121)
  assert.equal(g.result?.reason,'relics')
})
test('08–16 · Bauten, Volksvorteile, Elitestufen und beide Burgforschungen gelten für alle elf Reiche',()=>{
  const startGold=[]
  for(const [i,n] of K.nations.entries()){
    const g=start({civilizations:[i,0]}),t=g.teams[0],b=place(g,'castle'),guild=n.workplace
    assert.equal(g.art('castle',0,b),i<8?'eraCastle5':'era'+i+'Castle')
    // Every house shares its age and culture, independently of its lot.
    const houses=[0,1,2,3].map(style=>g.art('house',0,{id:1,style}))
    assert.deepEqual(houses,Array(4).fill(i<8?'eraHouse5':'era'+i+'House5'))
    assert.equal(g.art('house',0,{id:1}),houses[1])
    startGold.push(t.resources.gold)
    assert.equal(g.canBuild(0,guild),'');place(g,guild,-156,63)
    assert.ok(g.canBuild(0,guild))
    const spec=K.buildings[guild],before=t.resources[spec.payout]
    g.guildPayment(t,spec.accept[0],100)
    assert.equal(t.resources[spec.payout]-before,Math.round(spec.ratio*100))
    const u=g.addUnit(n.special,0,g.local(0,-30,-120)),hp=u.hp
    for(const k of [...n.patents,n.elite])grant(g,b,k)
    assert.ok(u.hp>hp)
    assert.equal(g.level(n.special,0).name,'Elite-'+K.units[n.special].name)
    assert.equal(load(g).nation().name,n.name)
  }
  assert.ok(new Set(startGold).size>1)
  assert.equal(start({civilizations:[7,0]}).people(0,'villager').length,4)
  assert.equal(start({equalStart:true,civilizations:[7,0]}).people(0,'villager').length,3)
})
test('17–20 und 39 · Erträge, Tragkraft, Schritttempo, Stadtwache und Saat steigen in Stufen',()=>{
  const g=start({fullTree:true}),u=worker(g)
  const branches=[['mill','crop','furrows','irrigation','terraces'],['lumber','wood','sawmill','forest','watermill'],['mine','stone','quarry','crane','marble'],['mine','gold','shaft','winch','gallery'],['hall','sight','watch','patrols'],['hall','carry','basket','barrow','handcart']]
  for(const [site,stat,...keys] of branches){
    const b=site==='hall'?g.home():place(g,site)
    const read=()=>stat==='sight'?g.watchBonus(0):stat==='carry'?g.carryLimit(0):stat==='crop'?g.cropYield(0):g.gathering(0,stat)
    for(const k of keys){const n=read();grant(g,b,k);assert.ok(read()>n,k)}
  }
  assert.ok(g.stats(u).speed>K.units.villager.speed)
})
test('21–22 · Fleisch verdirbt ausschliesslich bei angefangener Jagd mit aktivierter Regel',()=>{
  for(const decay of [false,true]){
    const g=start({decay}),a=g.nodes.find(n=>n.breed==='cow'),b=g.nodes.find(n=>n.breed==='goat')
    a.claimed=true;play(g,11)
    assert.equal(a.amount,235-(decay?11:0));assert.equal(b.amount,105)
    assert.equal(load(g).get(a.id).breed,'cow')
    assert.equal(g.harvest(worker(g),b),true)
    play(g,22);assert.ok(b.amount<105)
  }
})
test('23 und 24 · Karawanen und Bankwesen mit tatsächlichen Kursen und Gebühren',()=>{
  const g=start(),b=place(g,'market'),cart=g.addUnit('trader',0,g.local(0,100,100)),s=g.stats(cart).speed
  grant(g,b,'caravan');assert.ok(g.stats(cart).speed>s)
  grant(g,b,'mint');assert.equal(g.rates(0).tariff,5)
  grant(g,b,'freeTrade');const free=g.rates(0)
  grant(g,b,'bills');assert.ok(g.rates(0).sell>free.sell);assert.equal(g.rates(0).tariff,0)
})
test('25–27 · Teilladung jetzt abgeben, Schutz suchen und genau die vorige Arbeit fortsetzen',()=>{
  const g=start(),u=worker(g),src=K.nearest(g.nodes,u,n=>n.type==='berries')
  assert.ok(!act(g,'harvest',{ids:[u.id],target:src.id}).error)
  const list=[u.id],before=g.teams[0].resources.food
  for(let i=0;i<160&&!u.carry;i++)g.step()
  assert.ok(u.carry&&u.carry<20)
  assert.equal(act(g,'deliverNow',{ids:list}).n,1)
  for(let i=0;i<150&&u.job==='deliver';i++)g.step()
  assert.ok(g.teams[0].resources.food>before)
  assert.equal(u.target,src.id)
  assert.equal(act(g,'seekRefuge',{ids:list}).saved,1)
  play(g,6);assert.equal(g.home().garrison[0].id,u.id)
  const again=load(g)
  assert.equal(act(again,'resumeShift').n,1)
  assert.equal(again.get(u.id).target,src.id)
  assert.equal(again.get(u.id).job,'gather')
  assert.ok(act(again,'seekRefuge',{ids:again.people(1).map(o=>o.id)}).error)
})
test('28–31 · Auswahlfilter, kürzeste Restdauer und räumlich getrennte Formationen',()=>{
  const g=start(),a=place(g,'barracks'),b=place(g,'barracks',-200,-113)
  assert.equal(K.acceptsFilter(worker(g),'army'),false)
  assert.equal(K.acceptsFilter(g.army(0)[0],'army'),true)
  for(const hall of [a,b])g.enqueue(hall,'guard')
  b.queue[0].elapsed=11
  assert.equal(act(g,'queue',{type:'guard',target:a.id,ids:[a.id,b.id]}).n,1)
  assert.equal(b.queue.length,2)
  g.nodes=[];g.structures=[];g.nav=new K.Navigation(g)
  const group=Array.from({length:9},(_,i)=>g.addUnit(i===8?'healer':'guard',0,{x:600,y:600+i}))
  const dest={x:1010,y:600}
  const box=g.formationSlots(group,dest,'box')
  assert.ok(K.dist(box.find(v=>v.u.type==='healer').point,dest)<20)
  const wings=g.formationSlots(group.slice(0,8),dest,'wings')
  assert.ok(wings.every(p=>Math.abs(p.point.y-dest.y)>36))
})
test('32 · Reliquie ablegen und erneut aufnehmen',()=>{
  const g=start(),r=g.relics[0],u=g.addUnit('healer',0,r)
  Object.assign(r,{carrier:u.id});u.relic=r.id
  assert.equal(act(g,'releaseRelic',{ids:[u.id]}).error,undefined)
  assert.equal(r.carrier,0);assert.ok(!u.relic)
  assert.ok(K.dist(u,r)<36)
  assert.ok(!act(g,'relic',{ids:[u.id],target:r.id}).error)
  play(g,2);assert.equal(u.relic,r.id)
})

test('33–36 · Forschungsstufen wirken nur auf die richtige Gruppe. Fremde Stalltypen brauchen den vollständigen Baum',()=>{
  const g=start(),b=place(g,'forge'),s=place(g,'stable',-170,122)
  const before=g.stats(worker(g))
  for(const [k,j] of [['guard','foot'],['archer','bows'],['knight','riders']]){
    const u=g.addUnit(k,0,g.local(0,-205,14))
    const old=g.stats(u)
    for(let i=1;i<=3;i++)for(const name of ['Power','Vest'])grant(g,b,j+name+i)
    const v=g.stats(u)
    assert.ok(v.attack>old.attack&&v.armor-old.armor===3&&v.pierce-old.pierce===4)
    if(k==='archer')assert.equal(v.range-old.range,36)
    assert.deepEqual(g.stats(worker(g)),before)
  }
  assert.ok(g.training(s).includes('courier'));assert.ok(!g.training(s).includes('herald'))
  g.settings.fullTree=true;assert.ok(g.training(s).includes('herald'))
  const c=g.addUnit('courier',0,g.local(0,50,150)),v=g.stats(c)
  grant(g,s,'stud');grant(g,s,'vitality')
  assert.ok(g.stats(c).speed>v.speed);assert.equal(g.stats(c).max,v.max+24)
  load(g)
})
test('37–40 · Zehn Studien an der Universität, Ordnung im Kloster und Fahrzeugreparatur',()=>{
  const g=start({map:'archipelago',procedural:true}),b=place(g,'university'),c=place(g,'chapel',-240,100),h=place(g,'house',130,-195)
  assert.ok(K.buildings.university.research.length>=10)
  const cap=g.cap(0),space=g.shelterLimit(g.home()),work=g.orderTime(0,'house')
  for(const k of K.buildings.university.research)grant(g,b,k)
  assert.equal(g.cap(0),cap+2);assert.equal(g.places(h),12);assert.equal(g.shelterLimit(g.home()),space+4)
  assert.ok(g.orderTime(0,'house')<work)
  const healer=g.addUnit('healer',0,g.local(0,-112,81)),v=g.stats(healer)
  for(const k of K.buildings.chapel.research)grant(g,c,k)
  assert.ok(g.stats(healer).speed>v.speed&&g.stats(healer).max>v.max)
  const gold=g.teams[0].resources.gold
  g.relics[0].temple=c.id;play(g,2);assert.equal(g.teams[0].resources.gold,gold+1.5)
  const machine=g.addUnit('ram',0,worker(g)),wood=g.teams[0].resources.wood
  machine.hp-=87
  assert.ok(!act(g,'construct',{ids:ids(g),target:machine.id}).error)
  play(g,3);assert.equal(machine.hp,g.stats(machine).max)
  assert.ok(g.teams[0].resources.wood<wood)
  assert.ok(act(g,'construct',{ids:ids(g),target:healer.id}).error)
  load(g)
})
function dock(g,id=0){
  const p=g.harborSites(id,g.terrain.regions?{x:g.W/2,y:g.H/2}:g.home(id)).find(o=>!g.canBuild(id,'dock',o)&&
    g.nav.route(g.people(id,'villager')[0],o.land,25).length)
  assert.ok(p,'Kein passender Hafen')
  const b=g.addBuilding('dock',id,p,true);g.rebuild()
  assert.ok(g.anchorage(b),'Kein Wasser am Hafen')
  return b
}
test('41 und 45 · Zwei Fähren teilen zehn Passagiere auf, laden die Fahrt und landen auf der zweiten Insel',()=>{
  let g=start({map:'atolls',fog:false})
  const b=dock(g),origin=g.anchorage(b),u=worker(g)
  assert.equal(g.nav.route(u,g.home(1),110).length,0)
  assert.equal(new Set(g.relics.map(r=>g.islandHere(r)?.team[0])).size,2)
  for(let i=0;i<7;i++)g.addUnit('villager',0,u)
  const ships=[0,1].map(()=>g.addUnit('ferry',0,origin)),boats=ships.map(s=>s.id),list=ids(g),pop=g.pop(0)
  assert.ok(!act(g,'embark',{target:ships[0].id,ids:list}).error)
  play(g,52)
  assert.deepEqual(ships.map(o=>o.passengers?.length),[8,2])
  assert.equal(g.pop(0),pop)
  const dst=g.landing(ships[0],g.home(1))
  assert.ok(dst&&g.islandHere(dst.land)?.team.includes(1))
  assert.ok(!act(g,'land',{ids:boats,point:dst.land}).error)
  play(g,1);g=load(g);play(g,64)
  for(const id of list)assert.ok(g.get(id)&&g.islandHere(g.get(id))?.team.includes(1),'Passagier '+id)
  assert.equal(g.pop(0),pop)
})
test('42–44 · Fischzucht mit Erneuerung, ausgeschiffte Ernte, Hafen als Zuflucht',()=>{
  const g=start({map:'atolls'}),b=dock(g)
  grant(g,b,'nets');grant(g,b,'baskets')
  const f=g.addUnit('fishing',0,g.anchorage(b)),key=f.id,food=g.teams[0].resources.food
  assert.equal(g.fishCapacity(0),48)
  const plant=()=>act(g,'netPen',{ids:[key]})
  assert.equal(plant().n,1)
  const net=g.fish.find(v=>v.pen)
  assert.equal(net.amount,750)
  play(g,25);assert.ok(g.teams[0].resources.food>food)
  assert.equal(act(g,'seekRefuge',{ids:[key]}).saved,1)
  play(g,8);assert.equal(g.get(key),undefined)
  const copy=load(g)
  assert.equal(act(copy,'resumeShift').n,1);assert.equal(copy.get(key).job,'fish')
  assert.ok(copy.sea.free(copy.get(key).x,copy.get(key).y))
  act(g,'resumeShift');Object.assign(f,{x:net.x,y:net.y});net.amount=0
  const wood=g.teams[0].resources.wood
  assert.equal(plant().n,1);assert.equal(wood-g.teams[0].resources.wood,40)
  assert.equal(net.amount,750)
})
test('46–48 · Echte Fracht, Seehandel, Flottenforschung und Reparatur im Hafen',()=>{
  const g=start({map:'atolls',mode:'teams',humans:[0,1,2,3]})
  const a=dock(g),b=dock(g,2)
  const m=g.addUnit('merchant',0,g.anchorage(a)),s=g.addUnit('flagship',0,m),c=g.addUnit('cutter',0,m)
  assert.ok(K.units.cutter.ship&&K.units.flagship.ship)
  const v=g.stats(s),value=g.seaValue(0,a,b)
  for(const k of ['sails','holds','hulls','admiralty'])grant(g,a,k)
  assert.ok(g.stats(c).speed>K.units.cutter.speed)
  assert.ok(g.stats(s).max>v.max&&g.stats(s).attack>v.attack&&g.stats(s).range>v.range)
  assert.ok(g.seaValue(0,a,b)>=value)
  assert.equal(g.boatSeats({team:0}),12)
  assert.equal(act(g,'freight',{ids:[m.id],type:'wood'}).n,1)
  assert.ok(!act(g,'seaRoute',{target:b.id,ids:[m.id]}).error)
  const wood=g.teams[0].resources.wood
  play(g,185);assert.ok(g.teams[0].resources.wood>wood)
  const beach=g.landing(c,c)
  Object.assign(c,beach.water);Object.assign(worker(g),beach.land)
  c.hp-=20
  assert.ok(!act(g,'construct',{ids:[worker(g).id],target:c.id}).error)
  play(g,4);assert.equal(c.hp,g.stats(c).max)
  load(g)
})

test('49–56 · Die Karten verändern Bauplätze, Startdörfer, Landformen und Vorräte',()=>{
  const map=k=>start({map:k,startAge:1})
  const arena=map('arena')
  assert.equal(arena.list(0,'gate').length,4);assert.ok(arena.list(0,'wall').length>=36)
  const plain=map('plains'),trees=g=>g.nodes.filter(n=>K.goods[n.type]==='wood').length
  assert.ok(trees(map('forest'))>trees(plain))
  const gold=map('goldfields')
  assert.ok(gold.nodes.some(n=>n.amount===4600&&n.type==='vein'&&Math.abs(n.x-gold.W/2)<250))
  const lakes=map('ponds')
  assert.equal(lakes.terrain.ponds.length,4)
  assert.equal(new Set(lakes.terrain.ponds.map(p=>lakes.lake(p))).size,4)
  assert.ok(map('mesa').terrain.plateaux.length===2)
  const n=map('nomad')
  assert.equal(n.home(),undefined)
  const res=act(n,'build',{ids:ids(n),type:'hall',point:n.homes[0]})
  assert.ok(!res.error,res.error);play(n,73)
  assert.ok(n.home());assert.ok(!n.teams[0].founding)
  assert.ok(map('oasis').terrain.ponds.length>=1)
  const hidden=map('unknown')
  assert.equal(load(hidden).terrain.type,hidden.terrain.type)
  assert.ok(new Set([7,11,21,47,2344,601,108].map(seed=>start({seed,map:'unknown'}).terrain.type)).size>=3)
})
test('57 · Sonnenhügel nach Friedenszeit halten, Gegner unterbricht und Rückkehr startet neu',()=>{
  const g=start({victory:'hill',peace:5}),p=g.valley.hill,u=worker(g),f=g.people(1,'villager')[0]
  Object.assign(u,p)
  g.refreshObjectives();assert.equal(g.timers.length,0)
  g.tick=6000;g.clock=300;g.refreshObjectives()
  assert.equal(g.timers[0].until,420)
  Object.assign(f,p);g.refreshObjectives();assert.equal(g.timers.length,0)
  Object.assign(f,g.local(1,-155,23));g.tick+=80;g.clock=304;g.refreshObjectives()
  const newer=load(g)
  assert.equal(newer.timers[0].until,424)
  newer.clock=424;newer.refreshObjectives();assert.equal(newer.result.winner,0)
})
test('58–60 · Einzelreliquie, sofortiger Wunderlauf und Schutz des Anfangspalasts',()=>{
  const g=start({victory:'single',relicTime:2});assert.equal(g.relics.length,1)
  const b=place(g,'chapel')
  g.relics[0].temple=b.id;g.refreshObjectives()
  g.clock=120;g.refreshObjectives();assert.equal(g.result?.winner,0)
  const rush=start({victory:'rush'})
  place(rush,'wonder');rush.refreshObjectives();assert.equal(rush.result?.winner,0)
  const hold=start({victory:'defend',timeLimit:15,peace:5})
  const copy=load(hold),palace=hold.get(hold.valley.protected)
  assert.ok(palace.done)
  palace.hp=0;hold.cleanup()
  assert.equal(hold.result?.winner,1)
  copy.clock=1199;copy.refreshObjectives();assert.equal(copy.result,null)
  copy.clock=1200;copy.refreshObjectives();assert.equal(copy.result?.winner,0)
})
test('61–64 · Startvorteile, Ertrag, Teamzeit und verdeckte Auslosung sind reproduzierbar',()=>{
  const opts={mode:'quartets',humans:[0,1,2,3,4,5,6,7],advanced:true,startAge:1,handicap:[150],hiddenNations:true,timeLimit:15,victory:'time'}
  const g=start(opts)
  assert.equal(g.teams[0].age,2)
  assert.equal(g.list(0,'farm').length,2)
  assert.ok(g.people(0,'villager').length>=7)
  assert.equal(new Set(g.settings.civilizations).size,8)
  assert.deepEqual(load(g).settings,g.settings)
  assert.deepEqual(g.settings.civilizations,start(opts).settings.civilizations)
  const old=g.gathering(0,'gold');g.settings.handicap[0]=100
  assert.ok(Math.abs(old/g.gathering(0,'gold')-1.5)<.001)
  g.teams[0].stats.gathered=100
  g.teams[2].stats.gathered=100
  g.teams[1].stats.gathered=150
  g.clock=900;g.refreshObjectives()
  assert.equal(g.result?.winner,0)
})

test('14 · Lilienfels hat auf jeder Ausbaustufe einen zusätzlichen Platz, auch nach dem Laden',()=>{
  const g=start({civilizations:[5,4],housing:5,heritage:false}),h=place(g,'house')
  assert.equal(g.cap(0),11)
  for(const [i,k] of ['loft','storey'].entries()){
    assert.equal(g.growth(0,k),[3,2][i])
    assert.equal(g.enqueue(h,k),'')
    g.completeOrder(h,h.queue.shift())
    assert.equal(g.places(h),[9,11][i])
  }
  assert.equal(load(g).cap(0),16)
})
test('24 · Handelsgilden dämpfen die tatsächliche Kursänderung nur bei eigenen Geschäften',()=>{
  const g=start(),b=place(g,'market')
  g.addBuilding('market',1,g.local(1,240,-31),true)
  for(const k of ['freeTrade','bills','guilds'])grant(g,b,k)
  assert.equal(g.trade(0,'wood',true),'');assert.equal(g.prices.wood,59)
  assert.equal(g.trade(1,'wood',false),'');assert.equal(g.prices.wood,62)
  assert.equal(g.rates(0,'wood').tariff,0)
})
test('27 · Entwarnung im gewählten Viertel lässt die andere Siedlung geschützt',()=>{
  const g=start(),home=g.home(0),out=place(g,'hall',710,-135)
  const a=worker(g),b=g.addUnit('villager',0,g.nav.closest({x:out.x+114,y:out.y}))
  g.rebuild()
  assert.ok(!act(g,'shelter',{target:home.id,ids:[a.id]}).error)
  assert.ok(!act(g,'shelter',{target:out.id,ids:[b.id]}).error)
  play(g,14)
  assert.equal(home.garrison.length,1);assert.equal(out.garrison.length,1)
  assert.ok(act(g,'resumeShift',{target:g.home(1).id}).error)
  assert.equal(act(g,'resumeShift',{target:home.id}).n,1)
  assert.ok(g.get(a.id));assert.equal(out.garrison.length,1)
  assert.equal(act(g,'resumeShift').n,1)
  assert.ok(g.get(b.id))
})
test('41 · Ein erreichbarer eigener Inselposten pro Bündnis, auch bei ungleich grossen Teams',()=>{
  const g=start({map:'atolls',mode:'quartets',seed:1538,sides:[0,0,0,1,2,3,4,5],procedural:true})
  assert.equal(g.posts.length,6)
  for(const t of g.teams){
    const dest=g.destination(g.home(t.id)),u=g.people(t.id)[0]
    assert.equal(g.islandHere(u),g.islandHere(dest))
    assert.ok(g.nav.route(u,dest,dest.r+23).length)
  }
  const m=place(g,'market')
  assert.match(g.linkMarkets(0,m,g.posts.at(-1)),/Inseln/)
})
test('Handelssieg · blosses Vermögen, Schenkungen und Verkäufe zählen nicht',()=>{
  const g=start({victory:'trade'}),m=place(g,'market')
  assert.equal(Object.keys(K.victoryRules).length,13)
  g.teams[0].resources.gold=9000
  assert.equal(g.trade(0,'wood',true),'')
  const ship=g.addUnit('merchant',0,g.home(0))
  ship.carry=200;g.deliverLoad(ship,'mixed')
  g.refreshObjectives()
  assert.equal(g.result,null);assert.equal(g.teams[0].stats.traded,100)
  g.teams[0].stats.traded=K.tradeGoal-1;g.refreshObjectives();assert.equal(g.result,null)
  ship.carry=1;g.deliverLoad(ship,'gold')
  g.refreshObjectives()
  assert.deepEqual(g.result,{reason:'trade',winner:0})
})
test('06 · Die KI meldet einen sichtbaren Palastbau, einen verborgenen entdeckt sie nicht',()=>{
  const g=start({victory:'rush',mode:'teams',fog:true}),t=g.teams[1],crew=g.people(1,'villager')
  const palace=place(g,'wonder');palace.done=false
  assert.equal(g.visible(palace,1),false)
  assert.equal(g.assess(t,crew,[],true).priority,undefined)
  g.addUnit('scout',1,{x:palace.x+155,y:palace.y});g.rebuild()
  play(g,13);assert.equal(g.visible(palace,1),true)
  const a=g.assess(t,crew,[],true)
  assert.equal(a.priority,0)
  assert.equal(a.intent,'race')
  assert.equal(g.strategicTarget(1)?.id,palace.id)
})
