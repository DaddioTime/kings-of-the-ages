'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
require('../src/motion.js')
function game(options={}){
  return new K.Game({seed:1538,mode:'duel',fog:true,humans:[0,1],victory:'conquest',procedural:true,stocks:'rich',...options})
}
const restore=g=>new K.Game({snapshot:K.validateSnapshot(g.snapshot()),me:g.me})
function play(g,n){
  for(let j=0;j<Math.round(n/K.STEP);j++)g.step()
}
function until(g,ok,seconds=30){
  for(let j=0;j<seconds/K.STEP&&!ok();j++)g.step()
  assert.ok(ok(),'Bedingung nach '+seconds+' s nicht erfüllt')
}
function order(g,action,extra={}){
  const res=K.issue(g,0,{action,...extra})
  assert.ok(!res.error,action+' · '+res.error)
  return res
}
function space(g,type='house',x=222,y=32,id=0){
  for(let i=0;i<250;i++){
    const p=K.snap(type,g.local(id,x+i*1.83*Math.cos(i*2.4),y+i*1.28*Math.sin(i*2.4)))
    if(!g.canBuild(id,type,p))return p
  }
  assert.fail('Kein Bauplatz für '+type+' · '+g.canBuild(id,type))
}
function place(g,type='house',x,y,done=true){
  const b=g.addBuilding(type,0,space(g,type,x,y),done)
  g.rebuild()
  return b
}
function build(g,who,type='house',x,y,append=false){
  return order(g,'build',{type,point:space(g,type,x,y),ids:[who.id],append}).b
}
function queue(g,b,type){return order(g,'queue',{type,target:b.id})}
test('Dorf · Die Wahl 5, 15 oder 25 gilt pro Reich, ein weiteres Zentrum liefert immer fünf',()=>{
  for(const housing of [5,15,25]){
    const g=game({housing,startAge:3})
    for(const t of g.teams){
      assert.equal(g.cap(t.id),housing)
      assert.equal(g.shelterLimit(g.home(t.id)),15)
      assert.equal(g.pop(t.id),4)
    }
    const old=g.home(),extra=place(g,'hall',345)
    assert.equal(g.cap(0),housing+5)
    assert.equal(g.demolitionPlan(0,[extra.id]).capacity,housing)
    old.hp=0;g.cleanup()
    assert.equal(g.home(),extra)
    assert.equal(restore(g).cap(0),housing)
    extra.hp=0
    assert.equal(g.cap(0),0)
  }
  assert.equal(game({housing:100}).cap(0),5)
  const village=game({startAge:3,housing:25})
  const [builder,...miners]=village.people(0,'villager')
  const stone=K.nearest(village.nodes,village.home(),n=>K.goods[n.type]==='stone')
  order(village,'harvest',{ids:miners.map(u=>u.id),target:stone.id})
  until(village,()=>village.teams[0].resources.stone>=K.buildings.castle.cost.stone,45)
  const castle=build(village,builder,'castle',286,66)
  assert.equal(village.cap(0),25)
  assert.equal(village.pendingHousing(0),10)
  until(village,()=>castle.done,K.currentBuildings.castle.time+18)
  assert.equal(village.cap(0),35)
  assert.equal(village.pendingHousing(0),0)
})
test('Dorf · Der Bauplatz allein zählt nicht. Beim Abschluss wird genau einmal Platz frei',()=>{
  const g=game(),[u]=g.people(0,'villager')
  const b=build(g,u)
  assert.equal(g.cap(0),5)
  queue(g,g.home(),'villager')
  assert.equal(g.reserved(0),1)
  assert.match(g.canQueue(g.home(),'villager'),/Wohnraum.*1 reserviert/)
  until(g,()=>b.progress>.35)
  assert.equal(g.cap(0),5)
  const restored=restore(g)
  for(const live of [g,restored]){
    until(live,()=>live.get(b.id).done)
    assert.equal(live.cap(0),10)
    assert.equal(live.cap(1),5)
    assert.equal(live.events.filter(x=>x.kind==='housing'&&x.amount===5).length,1)
    assert.match(live.canQueue(live.get(b.id),'loft'),/Gildenzeit/)
    play(live,4)
    assert.equal(live.pop(0),5)
    assert.equal(live.reserved(0),0)
    assert.equal(live.cap(0),10)
  }
  assert.deepEqual(g.snapshot(),restored.snapshot())
  order(g,'demolish',{target:b.id})
  assert.equal(g.cap(0),5)
})
test('Dorf · Zwei unabhängige Hausausbauten, Kosten, Abbruch, Speicherung, Abriss und Wiedergabe',()=>{
  const g=game({startAge:3,heritage:false}),a=place(g),b=place(g)
  const log=new K.Recorder(g)
  const t=g.teams[0],wood=t.resources.wood,stone=t.resources.stone
  assert.equal(g.cap(0),15)
  assert.match(g.canQueue(a,'storey'),/zuerst/)
  assert.ok(g.canQueue(g.home(),'loft'))
  queue(g,a,'loft')
  assert.equal(t.resources.wood,wood-20)
  assert.ok(g.canQueue(a,'loft'))
  queue(g,b,'loft')
  play(g,5)
  assert.equal(g.cap(0),15)
  assert.equal(g.reserved(0),0)
  order(g,'cancel',{target:b.id,index:0})
  assert.equal(t.resources.wood,wood-20)
  const saved=restore(g)
  for(const world of [g,saved]){
    play(world,7.1)
    assert.equal(world.get(a.id).floor,1)
    assert.equal(world.cap(0),18)
    assert.equal(world.places(world.get(b.id)),5)
    assert.equal(world.art('house',0,world.get(a.id)),'houseLoft3')
    assert.ok(!world.teams[0].learned.includes('loft'))
    queue(world,world.get(a.id),'storey')
    play(world,15.1)
    assert.equal(world.cap(0),20)
    assert.equal(world.teams[0].resources.wood,wood-35)
    assert.equal(world.teams[0].resources.stone,stone-10)
    assert.equal(world.art('house',0,world.get(a.id)),'houseFloor3')
    assert.equal(world.houseStep(world.get(a.id)),null)
    assert.ok(world.canQueue(world.get(a.id),'loft'))
    assert.equal(world.demolitionPlan(0,[a.id]).capacity,10)
  }
  assert.deepEqual(saved.snapshot(),g.snapshot())
  assert.equal(restore(g).cap(0),20)
  order(g,'demolish',{target:a.id})
  assert.equal(g.cap(0),10)
  play(g,.5)
  const replay=new K.Replay(log.export(g))
  assert.deepEqual(replay.seek(g.tick).snapshot(),g.snapshot())
  assert.equal(replay.verified,true)
})
test('Dorf · Eine Reserve fängt Verluste auf, über der eingestellten Grenze wird nicht ausgebildet',()=>{
  const g=game({startAge:3,housing:25,limit:50,heritage:false})
  const homes=Array.from({length:6},()=>place(g))
  assert.equal(g.capacity(0),55)
  assert.equal(g.cap(0),50)
  assert.match(g.canQueue(homes[0],'loft'),/Bevölkerungsgrenze.*50/)
  order(g,'demolish',{target:homes[0].id})
  assert.equal(g.cap(0),50)
  order(g,'demolish',{target:homes[1].id})
  assert.equal(g.cap(0),45)
  assert.equal(g.canQueue(homes[2],'loft'),'')
})
test('Dorf · Manipulierte Ausbauten und Grössen werden beim Import abgelehnt',()=>{
  const g=game({startAge:3,heritage:false}),b=place(g)
  queue(g,b,'loft')
  for(const change of [
    s=>s.settings.housing=33,s=>s.settings.expanse='gross',
    s=>s.structures[0].floor=1,s=>s.structures.at(-1).floor=9,
    s=>s.structures.at(-1).queue[0].type='storey',
    s=>s.structures.at(-1).queue[0].cost.wood=0,
    s=>s.structures.at(-1).queue[0].time=0,
    s=>s.settings.size='medium'
  ]){
    const s=g.snapshot();change(s)
    assert.throws(()=>K.validateSnapshot(s))
  }
})
test('Dorf · 15 Plätze schützen und heilen. Alarm und Entwarnung achten auf manuelle Gäste',()=>{
  const g=game({housing:25}),h=g.home()
  for(let i=0;i<15;i++)g.addUnit('villager',0,g.nav.closest(g.local(0,149+(i%5)*20,i*3)))
  const [u]=g.people(0,'villager')
  const site=build(g,u)
  u.hp-=20
  const hp=u.hp,n=g.pop(0)
  order(g,'shelter',{target:h.id,ids:[u.id]})
  assert.equal(g.shelterSpace(h),14)
  assert.deepEqual(order(g,'bell',{target:h.id}),{saved:14,exposed:3})
  assert.equal(g.shelterSpace(h),0)
  until(g,()=>h.garrison?.length===15)
  assert.equal(g.pop(0),n)
  const live=restore(g)
  play(live,5)
  order(live,'bell',{target:h.id})
  assert.equal(live.get(h.id).garrison.length,1)
  order(live,'leave',{target:h.id})
  assert.ok(live.get(u.id).hp>hp)
  assert.equal(live.get(u.id).job,'build')
  assert.equal(live.get(u.id).target,site.id)
  assert.equal(live.pop(0),n)
  assert.equal(live.cap(0),25)
  until(live,()=>live.get(site.id).done)
  assert.equal(live.cap(0),30)
})

test('Bau · Nach dem Haus packt der Siedler an der aktiven Kaserne mit an',()=>{
  const g=game(),[u,v]=g.people(0,'villager')
  const rec=new K.Recorder(g)
  const a=build(g,u,'house',158,41),b=build(g,v,'barracks',324,48)
  until(g,()=>a.done&&u.target===b.id)
  assert.ok(!b.done)
  assert.equal(v.target,b.id)
  const done=g.clock,solo=(1-b.progress)*K.currentBuildings.barracks.time/g.buildPace(0)
  until(g,()=>b.done)
  assert.ok(g.clock-done<solo*.72)
  assert.equal(g.cap(0),10)
  const replay=new K.Replay(rec.export(g))
  assert.deepEqual(replay.seek(g.tick).snapshot(),g.snapshot())
})
test('Bau · Eine verlassene Baustelle hat Vorrang, auch nach dem Laden',()=>{
  const g=game(),[u,v,w]=g.people(0,'villager')
  const a=build(g,u,'house',175,61)
  const active=build(g,v,'barracks',300,65)
  const abandoned=build(g,w,'house',406,26)
  order(g,'halt',{ids:[w.id]})
  until(g,()=>a.progress>.5)
  const saved=restore(g)
  for(const world of [g,saved]){
    until(world,()=>world.get(a.id).done)
    play(world,.1)
    assert.equal(world.get(u.id).target,abandoned.id)
    assert.equal(world.get(v.id).target,active.id)
    until(world,()=>world.get(abandoned.id).done&&world.get(active.id).done)
    assert.equal(world.cap(0),15)
  }
  assert.deepEqual(g.snapshot(),saved.snapshot())
})
test('Bau · Umschalt-Baukette und anschliessender Wegpunkt haben Vorrang vor der Hilfe',()=>{
  const g=game(),[u]=g.people(0,'villager')
  const a=build(g,u,'house',160,24)
  const free=place(g,'house',277,44,false)
  const b=build(g,u,'house',401,60,true)
  const point=g.nav.closest(g.local(0,25,204))
  order(g,'move',{ids:[u.id],point,append:true})
  until(g,()=>a.done&&u.target===b.id)
  assert.equal(free.progress,0)
  until(g,()=>b.done&&u.job==='walk')
  assert.equal(free.progress,0)
  until(g,()=>u.job==='idle')
  assert.ok(K.dist(u,point)<50)
  assert.equal(free.progress,0)
})
test('Bau · Unerreichbare, ferne und fremde Aufträge ziehen keine Helfer ab',()=>{
  const g=game(),[u]=g.people(0,'villager')
  const a=place(g,'house',170,50)
  Object.assign(u,g.nav.closest(g.local(0,186,120)))
  const unreachable=place(g,'house',373,42,false)
  const p=K.grid(unreachable)
  for(let i=-2.5;i<=2.5;i++)for(let j=-2.5;j<=2.5;j++){
    if(Math.max(Math.abs(i),Math.abs(j))===2.5)g.addBuilding('palisade',0,K.project(p.u+i,p.v+j),true)
  }
  g.addBuilding('house',1,g.local(0,185,184),false)
  g.addBuilding('house',0,g.local(0,645,101),false)
  g.rebuild()
  assert.equal(g.nav.route(u,unreachable,unreachable.r+21).length,0)
  assert.equal(g.nearbySite(u,a),undefined)
  const valid=place(g,'house',190,220,false)
  assert.equal(g.nearbySite(u,a),valid)
  for(let i=0;i<4;i++)g.construct(g.addUnit('villager',0,g.nav.closest(g.local(0,10,186))),valid)
  assert.equal(g.nearbySite(u,a),undefined)
})
test('Bau · Die automatische Arbeitssuche respektiert Wildschweine. Ein Jagdauftrag bleibt möglich',()=>{
  const g=game(),[u]=g.people(0,'villager')
  const ore=K.nearest(g.nodes,u,o=>o.type==='vein')
  const boar=g.fauna.find(o=>o.type==='boar')
  const p=g.nav.closest({x:ore.x-54,y:ore.y})
  Object.assign(u,p,{pref:'gold'})
  Object.assign(boar,p,{den:p})
  g.vision.update()
  g.seek(u)
  assert.notEqual(u.target,ore.id)
  g.harvest(u,ore);u.carry=4;u.cargo='gold'
  g.wildlifeStep()
  assert.equal(u.job,'deliver')
  assert.equal(u.target,0)
  g.harvest(u,boar);u.carry=0
  g.harvest(u,boar)
  g.wildlifeStep()
  assert.equal(boar.claimed,true)
})
test('Karte · Nebel verbirgt Land und Zentrum der Gegenseite, nicht die verbündeten Dörfer',()=>{
  const g=game({mode:'teams',humans:[0,1,2,3],map:'lakes'})
  assert.ok(g.visible(g.home()))
  assert.ok(g.visible(g.home(2)))
  assert.equal(g.visible(g.home(1)),false)
  assert.equal(g.knownPosition(1),undefined)
  assert.equal(g.vision.known[0].length,359*212)
  assert.ok(g.vision.known[0].reduce((sum,n)=>sum+n,0)<g.vision.known[0].length*.12)
  const post=g.posts[0]
  assert.equal(g.visible(post),false)
  const scout=g.people(0,'scout')[0]
  Object.assign(scout,g.nav.closest(post,scout))
  g.vision.update()
  assert.ok(g.visible(post))
  Object.assign(scout,g.nav.closest(g.home(0),scout))
  g.vision.update()
  assert.ok(restore(g).visible(post))
})
test('Karte · Drei gleichzeitig geöffnete Geometrien behalten ihre Sicht und Navigation',()=>{
  const worlds=['small','medium','large'].map(size=>game({size}))
  for(const [i,g] of worlds.entries()){
    const scale=1+i*.5,home=g.home(1),b=K.snap('house',g.local(1,211,7))
    assert.deepEqual([g.W,g.H],[3584*scale,2112*scale])
    assert.equal(g.terrain.box.width,g.W)
    assert.ok(g.terrain.inside(home.x,home.y,165))
    assert.ok(b.x<home.x)
    assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(restore(g).snapshot()))
    assert.ok(g.nav.route(g.people(0)[0],home,140).length)
    const outside={x:g.W+1,y:g.H-50}
    assert.ok(K.issue(g,0,{action:'move',ids:[g.people(0)[0].id],point:outside}).error)
  }
})


test('Spieltempo · Sieben Stufen und 30 Sekunden für den ersten Siedler bei 0,4×',()=>{
  assert.deepEqual(K.speeds,[.15,.25,.3,.4,.5,.75,1,1.5,2])
  assert.equal(K.normalSpeed,.4)
  assert.equal(K.speedLabel(.25),'0,25×')
  const g=game()
  queue(g,g.home(),'villager')
  assert.equal(g.home().queue[0].time/K.normalSpeed,30)
  play(g,29.8*K.normalSpeed)
  assert.equal(g.pop(0),4)
  play(g,.35*K.normalSpeed)
  assert.equal(g.pop(0),5)
})
test('Animation · Gehphasen und vier Arbeiten haben passende Bilder, ohne den Spielstand zu ändern',()=>{
  require('../src/art.js')
  const g=game(),m=new K.Motion(),unit=g.people(0,'villager')[0]
  const before=K.worldStamp(g.snapshot())
  const working={...unit,working:true,timer:.1},seen=new Set()
  const view={game:g,time:0,reducedMotion:{matches:false}}
  m.frame(view)
  const track=m.sample(unit)
  for(let i=0;i<8;i++)for(const away of [true,false]){
    // One painted cycle covers 60 world units, or 32 with a basket.
    const key=m.worker({...unit,walking:true},{...track,away,phase:60*(i+.5)/8},g)
    assert.equal(key,K.paintSequence('villager','walk',away)[i])
    seen.add(key);assert.ok(K.art[key])
  }
  assert.equal(seen.size,16)
  const rest=new Set()
  for(let i=0;i<480;i++){
    m.now=i/20
    const key=m.worker(unit,track,g)
    assert.ok(K.art[key])
    rest.add(key)
  }
  assert.equal(rest.size,12)
  for(const cargo of K.resources){
    const poses=new Set()
    for(let i=0;i<4;i++){
      const key=m.worker({...unit,walking:true,carry:8,cargo},{phase:32*(i+.5)/4},g)
      assert.equal(key,K.paintSequence('villager',cargo)[i])
      assert.ok(key.includes(cargo)&&K.art[key])
      poses.add(key)
    }
    assert.equal(poses.size,4)
  }
  for(const [type,job] of [['fir','Chop'],['vein','Mine'],['rock','Mine'],['house','Build'],['berries','Pick']]){
    const target=type==='house'?g.home():g.nodes.find(o=>o.type===type)
    const poses=new Set()
    for(let tick=0;tick<50;tick++){
      m.now=tick*K.STEP
      const key=m.worker({...working,job:job==='Build'?'build':'gather',timer:m.now,target:target.id},track,g)
      poses.add(key)
      assert.ok(key.startsWith('villager'+job)&&K.art[key])
    }
    assert.equal(poses.size,4)
  }
  assert.equal(K.worldStamp(g.snapshot()),before)
})
test('Animation · Positionen gleiten auch zwischen zwei Spielschritten. Tiere grasen, gehen und rennen',()=>{
  const motion=new K.Motion(),view={game:{tick:0,clock:0},time:0,partial:0,rate:.4,reducedMotion:{matches:false}}
  const at=(tick,part=0)=>{
    view.game.tick=tick;view.game.clock=tick*K.STEP;view.partial=part;view.time=(view.game.clock+part)/view.rate
    motion.frame(view)
  }
  const unit={id:3,x:0,y:0,stride:0}
  at(0);motion.sample(unit)
  unit.x=4;unit.stride=4
  at(1,.025)
  const t=motion.sample(unit)
  assert.ok(Math.abs(t.px-2)<1e-8&&Math.abs(t.phase-2)<1e-8)
  at(2);assert.equal(motion.sample(unit).px,4)
  require('../src/art.js')
  for(const [id,type] of ['sheep','deer','boar'].entries()){
    const animal={id,type,x:250,y:19,w:48},poses=new Set()
    for(let n=0;n<=240;n++){
      at(n)
      const f=motion.animal(animal)
      assert.ok(K.art[f.key]&&Math.abs(f.x-animal.x)<=5.51)
      poses.add(f.key)
    }
    assert.ok(poses.size>=4)
    const ticks=type==='sheep'?1:5
    at(240+ticks);animal.x+=1
    assert.match(motion.animal(animal).key,/Walk/)
    at(240+2*ticks);animal.x+=ticks*3
    assert.match(motion.animal(animal).key,/Run/)
    animal.claimed=true
    assert.match(motion.animal(animal).key,/Rest/)
  }
  view.reducedMotion.matches=true
  const sheep={id:12,type:'sheep',x:4,y:1,w:50}
  at(300);const rest=motion.animal(sheep)
  at(348);assert.deepEqual(motion.animal(sheep),rest)
})
test('Speicher · Auto und drei lokale Plätze komprimieren grosse Karten samt Aufzeichnung',()=>{
  require('../src/slots.js')
  const g=game({mode:'quartets',housing:25}),rec=new K.Recorder(g)
  order(g,'queue',{target:g.home().id,type:'villager'})
  g.begin();play(g,1)
  const item={game:g.snapshot(),tape:rec.export(g,true),note:'Öl, Käse, Schafe, Brücke, 🏘️, 𐄷, 鳳'}
  const raw=JSON.stringify(item),data=K.packLocal(raw)
  assert.equal(K.unpackLocal(data),raw)
  assert.equal(K.unpackLocal(raw),raw)
  assert.ok(data.length*4*2<4*1024*1024)
  assert.ok(data.length<raw.length*.3)
  for(const value of [data.slice(0,-1),data+'X','KF1/1300/x','KF1/67108864/x','KF1/4/Ȁa']){
    assert.throws(()=>K.unpackLocal(value))
  }
  for(const raw of ['abc','a'.repeat(70000),'Ä漢🦌'.repeat(12000),JSON.stringify(Array.from({length:64000},(_,i)=>String.fromCharCode(i)))]){
    assert.equal(K.unpackLocal(K.packLocal(raw)),raw)
  }
})

test('Dorf · Sammelausbau bezahlt weder fremde noch doppelte noch überzählige Häuser',()=>{
  const g=game({startAge:3,housing:25,limit:50,heritage:false})
  const [a,b,c,d]=Array.from({length:4},()=>place(g))
  const foreign=g.addBuilding('house',1,space(g,'house',222,32,1),true)
  const wood=g.teams[0].resources.wood
  const multi={target:a.id,ids:[a.id,a.id,foreign.id,b.id,c.id,d.id],type:'loft',multi:true}
  assert.equal(order(g,'queue',multi).n,2)
  assert.equal(g.cap(0),45)
  assert.equal(g.pendingHousing(0),5)
  assert.equal(g.teams[0].resources.wood,wood-40)
  assert.ok(K.issue(g,0,{action:'queue',...multi}).error)
  assert.equal(foreign.queue.length,0)
  assert.equal(g.pendingHousing(1),0)
  play(g,12.1)
  assert.equal(g.cap(0),50)
  assert.equal(g.capacity(0),51)
  assert.equal(g.pendingHousing(0),0)
  assert.deepEqual([a,b,c,d].map(h=>g.places(h)),[8,8,5,5])
  assert.equal(g.growth(0,'house'),0)
  assert.equal(K.placesText(0),'Reserve')
  assert.equal(K.placesText(1),'+1 Wohnplatz')
})

test('Grosse Karte · der Späher erschliesst nach der Dorfrunde unbekanntes Land',()=>{
  const g=game({size:'large'}),[u]=g.people(0,'scout'),v=g.vision
  assert.ok(g.settings.expanse)
  const map=v.known[0]
  const all=map.slice()
  map.fill(1)
  assert.equal(v.frontier(u,9),undefined)
  // This is more than twice the original local exploration radius away.
  let cells=0
  for(let y=0;y<v.h;y++)for(let x=0;x<v.w;x++){
    if(x*20>g.W*.8&&y*20>300&&y*20<g.H-300){map[y*v.w+x]=0;cells++}
  }
  assert.ok(cells>200)
  const p=v.frontier(u,9)
  assert.ok(p.x>g.W*.8&&g.terrain.land(p.x,p.y))
  assert.deepEqual(v.frontier(u,9),p)
  u.roamStep=9;u.job='explore'
  g.explore(u)
  assert.ok(u.order.x>g.W*.8-70)
  assert.ok(u.roamUntil>39)
  map.set(all)
})
test('Grosse Karte · ein Landheer bevorzugt erkundete Dörfer vor Schiffen',()=>{
  const g=game({mode:'teams',map:'lakes',size:'large',humans:[]})
  const [a,b]=g.enemies(0)
  assert.ok(a&&b)
  const h=g.home(b.id),shore=g.terrain.box
  assert.equal(g.enemy(0),null)
  const boat=g.addUnit('ferry',a.id,g.home(0))
  assert.ok(g.visible(boat,0)&&shore.width>4000)
  assert.equal(g.enemy(0)?.id,boat.id)
  g.vision.memory[0].set(h.id,{id:h.id,type:'hall',x:h.x,y:h.y,team:b.id,kind:'building',ghost:true})
  assert.equal(g.enemy(0)?.id,h.id)
  g.vision.memory[0].clear()
  assert.equal(g.enemy(0)?.id,boat.id)
})
test('Eroberung · die KI mit gestrandeten Karren gibt erst nach einer Schonfrist auf',()=>{
  function stranded(opts={}){
    const g=game({humans:[0],...opts})
    const h=g.home(1)
    for(const u of g.people(1))u.hp=0
    g.addUnit('trader',1,g.local(1,-100,0))
    h.hp=0;g.cleanup();g.begin()
    return g
  }
  const g=stranded()
  play(g,15)
  assert.equal(g.teams[1].out,false)
  assert.equal(typeof g.teams[1].ai.strandedAt,'number')
  const copy=restore(g)
  play(copy,25)
  assert.ok(copy.teams[1].out&&copy.result)
  assert.equal(copy.teams[0].out,false)
  const human=stranded({humans:[0,1]})
  play(human,45)
  assert.ok(!human.teams[1].out&&!human.result)
  g.addUnit('villager',1,g.local(1,0,20))
  play(g,40)
  assert.ok(!g.teams[1].out&&g.list(1,'hall').length)
  assert.equal(g.teams[1].ai.strandedAt,undefined)
  const legacy=stranded({expanse:false})
  play(legacy,45)
  assert.ok(!legacy.result)
})

test('Spielstand · bisherige Einzelpartie auf Wunsch umstellen und vor sowie nach dem Wechsel wiedergeben',()=>{
  const legacy=game({humans:[0],startAge:3,expanse:false,heritage:false})
  const home=place(legacy)
  const source=legacy.snapshot()
  delete source.settings.housing;delete source.settings.expanse
  const g=new K.Game({snapshot:K.validateSnapshot(source)})
  const recorder=new K.Recorder(g)
  g.begin()
  play(g,62)
  const house=g.get(home.id)
  assert.equal(g.shelterLimit(g.home()),8)
  assert.ok(g.canQueue(house,'loft'))
  const before=g.snapshot()
  assert.equal(K.canAdoptVillage(g,0),true)
  assert.ok(K.issue(g,1,{action:'adoptVillage'}).error)
  order(g,'adoptVillage')
  const after=g.snapshot()
  assert.deepEqual(after,{...before,settings:{housing:5,expanse:false,...before.settings}})
  assert.equal(g.shelterLimit(g.home()),15)
  assert.ok(K.issue(g,0,{action:'adoptVillage'}).error)
  queue(g,house,'loft')
  play(g,62)
  assert.equal(g.places(house),8)
  assert.equal(K.worldStamp(restore(g).snapshot()),K.worldStamp(g.snapshot()))
  const file=recorder.export(g),r=new K.Replay(file)
  assert.equal(file.frames.length,2)
  assert.equal(file.frames[0].state.settings.housing,undefined)
  assert.equal(file.frames[1].state.settings.housing,5)
  r.seek(1200)
  assert.equal(r.game.shelterLimit(r.game.home()),8)
  while(r.step())r.game.events.length=0
  assert.ok(r.verified)
  r.seek(file.end)
  assert.ok(r.verified)
  const altered=K.clone(file)
  altered.frames[0].state.settings={...after.settings}
  assert.throws(()=>K.checkTape(altered))
  const duplicate=K.clone(file)
  duplicate.orders.unshift(duplicate.orders[0])
  assert.throws(()=>K.checkTape(duplicate))
  const shared=new K.Game({snapshot:K.clone(before)})
  shared.humans=[0,1]
  assert.ok(K.issue(shared,0,{action:'adoptVillage'}).error)
})
