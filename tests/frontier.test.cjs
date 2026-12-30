'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
const start=(change={})=>new K.Game({seed:47,map:'plains',humans:[0,1],size:'small',housing:25,stocks:'rich',startAge:5,victory:'conquest',...change})
const reload=g=>new K.Game({snapshot:K.validateSnapshot(structuredClone(g.snapshot()))})
const run=(g,sec)=>{g.begin();for(let i=0;i<Math.round(sec/K.STEP)&&!g.result;i++)g.step()}
const act=(g,u,action,target,extra={})=>assert.ok(!K.issue(g,0,{ids:[u.id],action,target:target?.id,...extra}).error,action)
const worker=g=>g.people(0,'villager')[0]
function free(g,type,dx=320,dy=15){
  for(let r=0;r<440;r+=41)for(let i=0;i<12;i++){
    const p=K.snap(type,g.local(0,dx+K.cos(i*.524)*r,dy+K.sin(i*.524)*r*K.ASPECT))
    if(!g.canBuild(0,type,p,false,true))return p
  }
  throw Error('Kein Bauplatz '+type)
}
function add(g,type,dx,dy){
  const b=g.addBuilding(type,0,free(g,type,dx,dy),true)
  g.rebuild();return b
}
test('Sieg · beide Standardfristen laufen zehn Spielminuten, einzeln konfigurierbar',()=>{
  for(const settings of [{},{relicTime:15,wonderTime:8},{relicTime:5,wonderTime:30}]){
    const g=start({victory:'standard',...settings}),c=add(g,'chapel'),b=add(g,'wonder',570,174)
    for(const r of g.relics)r.temple=c.id
    g.refreshObjectives()
    assert.equal(g.timers.find(t=>t.key==='w'+b.id).until,(settings.wonderTime||10)*60)
    assert.equal(g.timers.find(t=>t.key==='r0').until,(settings.relicTime||10)*60)
    const h=reload(g),first=Math.min(...h.timers.map(t=>t.until))
    h.clock=first-.1;h.refreshObjectives();assert.equal(h.result,null)
    h.clock=first;h.refreshObjectives();assert.equal(h.result.winner,0)
  }
})
test('Reliquien · eine bestimmte entnehmen, vor fremdem Zugriff schützen, zurückbringen und Frist neu beginnen',()=>{
  const g=start({victory:'standard',fog:true}),c=add(g,'chapel')
  add(g,'wonder',520,155)
  for(const r of g.relics)r.temple=c.id
  g.refreshObjectives();run(g,2)
  const r=g.relics[1],args={action:'unseal',target:c.id,dest:r.id}
  assert.ok(K.issue(g,1,args).error)
  assert.ok(!K.issue(g,0,args).error)
  assert.ok(K.issue(g,0,args).error)
  assert.ok(!r.carrier&&!r.temple&&g.nav.free(r.x,r.y,0))
  assert.equal(g.relicCount(0),g.relics.length-1)
  assert.deepEqual(g.timers.map(t=>t.key[0]),['w'])
  const h=reload(g),u=h.addUnit('healer',0,r)
  h.vision.update()
  act(h,u,'relic',r);run(h,8)
  assert.equal(h.get(r.id).temple,c.id)
  assert.ok(h.timers.find(t=>t.key==='r0').until>601)
  assert.equal(h.timers.find(t=>t.key[0]==='w').until,600)
})
test('Jagd · jedes Tier geht vor dem Sammeln zu Boden und verschwindet nach 90 ungenutzten Sekunden',()=>{
  for(const type of ['sheep','boar','deer']){
    const g=start({decay:false}),u=worker(g),n=g.nodes.find(n=>n.type===type)
    Object.assign(u,{x:n.x-9,y:n.y})
    act(g,u,'harvest',n);run(g,2)
    assert.ok(n.claimed&&n.fellAt!=null&&n.carvedAt>n.fellAt&&u.carry>0,type)
    const h=reload(g),m=h.get(n.id),last=m.carvedAt,pos={x:m.x,y:m.y}
    h.setJob(h.get(u.id),'idle')
    h.clock=last+89.99;h.ageGame();assert.ok(m.amount>0)
    h.wildlifeStep();assert.deepEqual({x:m.x,y:m.y},pos)
    h.clock=last+90;h.ageGame();assert.equal(m.amount,0)
    assert.ok(!h.source(m,0))
  }
})
test('Jagd · Späher erlegt Wild und überlässt die Nahrung den Siedlern',()=>{
  const g=start(),u=g.people(0,'scout')[0],n=g.nodes.find(n=>n.type==='boar')
  Object.assign(u,{x:n.x-12,y:n.y})
  const before=n.amount
  act(g,u,'hunt',n);run(g,.35)
  assert.ok(n.claimed&&u.job==='idle')
  assert.equal(n.amount,before)
  assert.equal(u.carry,0)
  const v=worker(g);Object.assign(v,{x:n.x+10,y:n.y})
  act(g,v,'harvest',n);run(g,2)
  assert.ok(v.carry>0)
  n.amount=1;run(g,2)
  assert.equal(n.amount,0)
})
test('Schutz · entfernter Angreifer am Nachbargebäude, passive Truppe und Marschbefehl',()=>{
  const g=start(),b=add(g,'house',585,160)
  const put=(type,id,x,y)=>g.addUnit(type,id,g.nav.closest({x:b.x+x,y:b.y+y},undefined,id))
  const sentry=put('guard',0,-125,0),quiet=put('guard',0,-101,-20),runner=put('guard',0,-140,38)
  const enemy=put('archer',1,180,0)
  g.changeStance([sentry],'defensive');g.changeStance([quiet],'passive')
  g.send(runner,{x:b.x-485,y:b.y+150})
  g.damage(enemy,b)
  run(g,.6)
  assert.equal(sentry.rescue?.foe,enemy.id)
  assert.equal(quiet.focus,0);assert.equal(runner.job,'walk')
  const h=reload(g),a=h.get(sentry.id),p={...a.rescue}
  assert.equal(a.rescue.foe,enemy.id)
  h.get(enemy.id).hp=0;h.cleanup();run(h,5)
  assert.ok(!a.rescue&&K.dist(a,p)<45)
})
test('Schutz · ein arbeitender Siedler wehrt sich und behält seinen Auftrag',()=>{
  const g=start(),u=worker(g),n=g.nodes.find(n=>n.type==='sheep')
  act(g,u,'harvest',n)
  const foe=g.addUnit('guard',1,{x:u.x+16,y:u.y}),hp=foe.hp
  g.damage(foe,u);run(g,.1)
  assert.ok(foe.hp<hp)
  assert.equal(u.target,n.id)
  assert.equal(u.job,'gather')
})
test('Wartung · repariert nacheinander, wartet auf Holz, bleibt nach dem Laden am Ort und lässt sich beenden',()=>{
  const g=start(),u=worker(g),a=add(g,'house',285),b=add(g,'house',355,107)
  a.hp-=30;b.hp-=40;g.teams[0].resources.wood=0
  act(g,u,'care');run(g,2)
  assert.equal(u.job,'care');assert.equal(u.target,0)
  const h=reload(g),v=h.get(u.id);h.teams[0].resources.wood=100
  run(h,32)
  for(const o of [a,b])assert.equal(h.get(o.id).hp,h.stats(o).max)
  assert.ok(h.teams[0].resources.wood<100)
  assert.equal(v.job,'care');assert.equal(v.target,0)
  assert.ok(K.dist(v,v.order)<68)
  act(h,v,'care');assert.equal(v.job,'idle')
})
test('Hofweg · beide Baureihenfolgen, echter Tempobonus, Hindernisse und Abriss',()=>{
  for(const reverse of [false,true]){
    const g=start(),p=free(g,'house',280,225),{u,v}=K.grid(p),q=K.project(u-.5,v+3.5)
    let home,road
    if(reverse)road=g.addBuilding('road',0,q,true)
    home=g.addBuilding('house',0,p,true)
    if(!reverse)road=g.addBuilding('road',0,q,true)
    g.rebuild()
    const path=g.entrances().paths.get(home.id)
    assert.equal(path?.road,road.id)
    assert.equal(path.steps.length,2)
    assert.equal(g.groundFactor({...K.tileCentre(path.steps[0]),type:'trader'},q),1.25)
    const h=reload(g)
    assert.deepEqual(h.entrances().paths.get(home.id),path)
    const obstruction=h.addBuilding('palisade',0,K.tileCentre(path.steps[0]),true)
    assert.equal(h.entrances().paths.has(home.id),false)
    obstruction.hp=0;h.cleanup()
    assert.ok(h.entrances().paths.has(home.id))
    h.get(road.id).hp=0;h.cleanup()
    assert.equal(h.entrances().paths.size,0)
  }
})

test('Wartung · vor dem Abliefern widerrufen oder einen neuen Zielort festlegen',()=>{
  const g=start(),u=worker(g)
  Object.assign(u,{cargo:'wood',carry:7})
  act(g,u,'care')
  assert.equal(u.job,'deliver')
  assert.equal(u.afterDeposit.job,'care')
  const h=reload(g),v=h.get(u.id),wood=h.teams[0].resources.wood
  act(h,v,'care');assert.ok(!v.afterDeposit)
  run(h,5)
  assert.ok(h.teams[0].resources.wood>=wood+7)
  assert.notEqual(v.job,'care')
  run(g,6)
  assert.equal(u.job,'care');assert.equal(u.carry,0)
  const b=add(g,'house',250);b.hp-=40;b.lastHit=g.clock
  run(g,4)
  assert.equal(u.target,0);assert.equal(b.hp,g.stats(b).max-40)
  run(g,20);assert.equal(b.hp,g.stats(b).max)
})
test('Schutz · bei zwei Angriffen die eigene Gefahr zuerst abwehren und neue Aufträge sofort befolgen',()=>{
  const g=start(),b=add(g,'house',600,240)
  const at=(dx,dy)=>g.nav.closest({x:b.x+dx,y:b.y+dy},undefined,0)
  const first=g.addUnit('guard',0,at(-115,0)),second=g.addUnit('guard',0,at(-119,27))
  const raider=g.addUnit('archer',1,at(142,0)),other=g.addUnit('archer',1,at(-312,0))
  g.raiseAlarm(b,raider);g.raiseAlarm(first,other)
  assert.equal(g.teams[0].distress.length,2)
  assert.equal(g.localHelp(first)?.id,other.id)
  run(g,.2)
  assert.equal(first.rescue?.foe,other.id)
  assert.ok(second.rescue)
  g.send(first,at(322,-45))
  g.changeStance([second],'passive')
  run(g,.3)
  assert.ok(!first.rescue&&!second.rescue&&!second.focus)
  assert.equal(first.job,'walk')
  raider.hp=0;other.hp=0;g.cleanup();run(g,9)
  assert.equal(g.teams[0].distress.length,0)
})
test('Schutz · Halten erwidert Treffer in Reichweite und verlässt den Posten nicht',()=>{
  const g=start(),b=add(g,'house',580,120)
  const where=g.nav.closest({x:b.x+140,y:b.y-25},undefined,0)
  const post=g.addUnit('archer',0,where),foe=g.addUnit('guard',1,{x:where.x+98,y:where.y})
  g.changeStance([post],'stand');g.changeStance([foe],'passive')
  const hp=foe.hp
  g.raiseAlarm(b,foe)
  run(g,1)
  assert.ok(foe.hp<hp)
  assert.ok(K.dist(post,where)<3)
  Object.assign(foe,{x:where.x+340,y:where.y})
  g.raiseAlarm(b,foe);run(g,3)
  assert.ok(K.dist(post,where)<3&&!post.rescue)
})
test('Landmarken · erst erkunden, je Reich nur einmal belohnen und Aussehen im Spielstand erhalten',()=>{
  const g=start({fog:true,discoveries:true})
  const pick=g.valley.landmarks.find(p=>!p.post&&!g.visible(p,0)&&!g.visible(p,1))
  assert.ok(pick)
  const spec=K.placesOfInterest[pick.type]
  assert.ok(spec)
  g.discoverPlaces();assert.equal(pick.visited,0)
  for(const team of [0,1]){
    const {resources}=g.teams[team],before=resources[spec.key]
    g.addUnit('scout',team,pick);g.vision.update()
    g.discoverPlaces();g.discoverPlaces()
    assert.ok(K.hasVisited(pick,team))
    assert.equal(resources[spec.key],before+spec.amount)
  }
  const h=reload(g)
  assert.deepEqual(h.valley.landmarks,g.valley.landmarks)
  assert.ok(!start({discoveries:false}).valley.landmarks)
})
test('Computerreiche · acht Neigungen, drei Strategien und Vorrang des gewählten Spielziels',()=>{
  const personas=Object.keys(K.agendas),g=start({mode:'quartets',victory:'standard',personas,humans:[]})
  assert.equal(personas.length,8)
  assert.deepEqual(g.teams.map(t=>g.mandate(t.id).goal),['wonder','wonder','conquest','relics','relics','relics','conquest','wonder'])
  assert.ok(g.mandate(5).search&&!g.mandate(3).search)
  assert.ok(g.mandate(7).buildPalace&&!g.mandate(1).buildPalace)
  g.clock=300
  assert.ok(g.mandate(3).search&&g.mandate(1).buildPalace)
  add(g,'wonder',460,200)
  assert.ok(!g.mandate(0).buildPalace)
  for(const goal of ['conquest','wonder','relics']){
    const h=start({victory:goal,personas:['merchant','horse']})
    assert.deepEqual(h.teams.map(t=>h.mandate(t.id).goal),[goal,goal])
  }
})
test('Welten · fünf Grössen behalten Zeiten, Wetter, Orte und Sicht nach dem Laden bei',()=>{
  for(const [i,size] of Object.keys(K.sizes).entries()){
    const opts={size,procedural:true,weather:Object.keys(K.climates)[i],wonderTime:8,relicTime:20,fog:true}
    const g=start(opts)
    assert.deepEqual([g.W,g.H],[3584*(1+i*.5),2112*(1+i*.5)])
    run(g,.6)
    const h=reload(g)
    for(const key of Object.keys(opts))assert.equal(key==='fog'?h.fog:h.settings[key],opts[key])
    assert.equal(K.worldStamp(h.snapshot()),K.worldStamp(g.snapshot()))
  }
})
test('Archive · beschädigte Zeiten, Wetter, Fundorte, Aufträge und Besitzangaben abweisen',()=>{
  const g=start({discoveries:true}),u=worker(g),n=g.nodes.find(n=>n.type==='deer')
  act(g,u,'care');g.takeGame(n,u)
  const source=g.snapshot()
  K.validateSnapshot(structuredClone(source))
  for(const edit of [
    s=>s.settings.relicTime=-10,
    s=>s.settings.wonderTime=111,
    s=>s.settings.weather='invalid',
    s=>s.valley.landmarks[0].type='market',
    s=>s.valley.landmarks[0].visited=65,
    s=>s.units.find(o=>o.id===u.id).order=null,
    s=>s.nodes.find(o=>o.id===n.id).fellAt=500
  ]){
    const s=structuredClone(source)
    edit(s)
    assert.throws(()=>K.validateSnapshot(s))
  }
})

test('Die Fähre meidet ein abgeschnittenes Ufer und setzt den Siedler auf der Goldinsel ab',()=>{
  const g=new K.Game({map:'islands',size:'giant',seed:7,mode:'teams',humans:[0,1,2,3],procedural:true,startAge:3,stocks:'rich'})
  const sea=g.sea,o=g.terrain.islets[1]
  const base=[...sea.rim].sort((a,b)=>sea.areas[b.basin]-sea.areas[a.basin])[0]
  const ferry=g.addUnit('ferry',0,base),u=worker(g),vein=K.nearest(g.nodes,o,n=>n.type==='vein')
  const board=g.landing(ferry,{x:o.x-2000,y:o.y-35})
  Object.assign(ferry,board.water);Object.assign(u,board.land)
  g.rebuild();g.updateCharts()
  act(g,u,'embark',ferry)
  run(g,.5)
  assert.equal(ferry.passengers.length,1)
  act(g,ferry,'land',null,{point:{x:o.x,y:o.y}})
  assert.ok(K.dist(ferry.beach.water,o)>170)
  run(g,12)
  assert.equal(ferry.passengers.length,0)
  assert.ok(g.get(u.id)&&g.terrain.land(u.x,u.y)&&Math.abs(u.x-o.x)<=o.rx)
  const amount=vein.amount
  act(g,u,'harvest',vein)
  run(g,6)
  assert.ok(u.carry>0&&vein.amount<amount)
})


test('Wiederholung · Jagd, Wartung und Entnahme bleiben beim Zurückspulen synchron',()=>{
  const g=start({victory:'standard'}),temple=add(g,'chapel'),house=add(g,'house',285,-187)
  const u=worker(g),scout=g.people(0,'scout')[0],animal=g.nodes.find(n=>n.type==='boar')
  house.hp-=90
  const chest=g.relics[0]
  for(const r of g.relics)r.temple=temple.id
  g.refreshObjectives()
  Object.assign(scout,{x:animal.x-12,y:animal.y})
  const recorder=new K.Recorder(g)
  act(g,scout,'hunt',animal)
  act(g,u,'care')
  run(g,1)
  assert.ok(animal.claimed&&g.timers.some(t=>t.key[0]==='r'))
  assert.ok(!K.issue(g,0,{action:'unseal',target:temple.id,dest:chest.id}).error)
  run(g,62)
  const saved=K.worldStamp(g.snapshot()),tick=g.tick
  assert.ok(!chest.temple&&!g.timers.length&&animal.amount>0)
  run(g,1)
  act(g,u,'care')
  const stopped=K.worldStamp(g.snapshot())
  run(g,31)
  assert.equal(animal.amount,0)
  const tape=JSON.parse(JSON.stringify(recorder.export(g)))
  assert.deepEqual(tape.orders.map(o=>o.cmd.action),['hunt','care','unseal','care'])
  for(const frames of [tape.frames,[]]){
    const replay=new K.Replay({...tape,frames})
    replay.seek(tape.end);assert.ok(replay.verified)
    replay.seek(tick)
    const copy=replay.game
    assert.equal(K.worldStamp(copy.snapshot()),saved)
    assert.equal(copy.get(u.id).job,'care')
    for(let i=0;i<20;i++)replay.step()
    assert.equal(K.worldStamp(copy.snapshot()),stopped)
    assert.equal(copy.get(u.id).job,'idle')
    while(replay.step())copy.events.length=0
    assert.ok(replay.verified)
  }
})
