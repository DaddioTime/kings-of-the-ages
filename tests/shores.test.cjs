'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
const start=(extra={})=>new K.Game({map:'plains',size:'small',humans:[0,1],seed:44070,procedural:true,fog:false,
  startAge:4,stocks:'rich',housing:25,peace:0,victory:'hall',...extra})
const load=g=>new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
const play=(g,s)=>{g.begin();for(let i=0;i<Math.round(s/K.STEP)&&!g.result;i++)g.step()}
function field(){
  const g=start()
  g.nodes=[];g.structures=[];g.decor=[];g.posts=[]
  g.units=g.people(0,'villager')
  Object.assign(g.teams[0].resources,{wood:10000,stone:10000})
  g.nav.resources()
  return g
}
function connected(nav,a,b,team){
  const from=nav.districtOf(a,team),to=nav.districtOf(b,team)
  assert.ok(from&&to,'Prüfpunkte müssen frei sein')
  return from===to
}

test('Mauer bis an alle vier Kartenränder · Vorschau, fertiger Zug, verbündetes Tor und Bresche stimmen überein',()=>{
  const g=field()
  for(const vertical of [true,false])for(const delta of [-206,0,122])for(const type of ['wall','palisade']){
    const at=(x,y)=>vertical?{x:y,y:x}:{x,y},span=vertical?g.H:g.W,mid=(vertical?g.W:g.H)*.5
    const from=at(0,mid),to=at(span,mid+delta)
    const a=at(span/2,mid-350),b=at(span/2,mid+350)
    g.structures=[];g.nav.rebuild()
    const plan=g.wallPlan(0,type,from,to,true)
    assert.equal(plan.error,'')
    assert.ok(plan.attached)
    for(const p of plan.tiles)assert.ok(K.corners(p,1).every(q=>g.terrain.inside(q.x,q.y,12)))
    const future=g.nav.projectWalls(0,plan.tiles)
    assert.ok(!connected(future,a,b,1))
    assert.ok(connected(g.nav,a,b,1),'Vorschau blockiert das Spiel')
    const survey=g.wallSurvey(0,plan.tiles)
    assert.ok(survey.contacts.filter(c=>c.border).length>=2)
    assert.equal(survey.open.length,0)
    const parts=plan.tiles.map(p=>{
      const o=g.addBuilding(p.type,0,p,true)
      o.wallRun=100
      return o
    })
    const door=parts.find(o=>K.isGate(o.type))
    g.nav.rebuild()
    assert.ok(!connected(g.nav,a,b,1))
    assert.ok(connected(g.nav,a,b,0))
    door.locked=true;g.nav.rebuild()
    assert.ok(!connected(g.nav,a,b,0))
    door.hp=0;g.nav.rebuild()
    assert.ok(connected(g.nav,a,b,1),'Ein zerstörtes Tor muss den Weg freigeben')
    door.hp=150;parts[0].hp=0;g.nav.rebuild()
    assert.ok(connected(g.nav,a,b,1),'Ein bewusst zurückgesetzter Wall lässt einen Weg am Rand')
  }
})
test('Wachtürme mit gemeinsamen Spitzen · keine diagonale Lücke, kein unsichtbarer Lückenschluss nach Abriss',()=>{
  const g=field(),axis=K.grid({x:g.W/2,y:g.H/2})
  for(const vertical of [true,false]){
    g.structures=[]
    const parts=[]
    for(let n=-80;n<=80;n++){
      const p=K.project(Math.floor(axis.u)+.5+n,Math.floor(axis.v)+.5+(vertical?n:-n))
      if(K.corners(p,1).every(q=>g.terrain.inside(q.x,q.y,12)))parts.push(g.addBuilding('tower',0,p,true))
    }
    g.nav.rebuild()
    const a={x:g.W*.35,y:g.H*.32},b={x:g.W*.67,y:g.H*.64}
    assert.ok(!connected(g.nav,a,b,0)&&!connected(g.nav,a,b,1))
    parts[Math.floor(parts.length/2)].hp=0;g.nav.rebuild()
    assert.ok(connected(g.nav,a,b,0)&&connected(g.nav,a,b,1))
  }
})
test('Wachturm als Maueranschluss · bezahlt wird nur der Neubau, ein alter Turm bleibt stehen',()=>{
  const g=field(),h=K.grid({x:g.W/2,y:g.H/2}),at=n=>K.project(Math.floor(h.u)+n+.5,Math.floor(h.v)+.5)
  const tower=g.addBuilding('tower',0,at(0),true)
  const trunk=g.create({...at(-2),kind:'node',type:'fir',r:15,w:90,amount:540,team:-1})
  g.nodes.push(trunk);g.nav.resources()
  const plan=g.wallPlan(0,'wall',at(0),at(6))
  assert.equal(plan.error,'')
  assert.equal(plan.tiles.length,6)
  assert.equal(plan.cost.stone,6*K.buildings.wall.cost.stone)
  assert.ok(g.wallSurvey(0,plan.tiles).contacts.some(c=>c.b===tower&&c.trunk===trunk))
  assert.ok(g.nav.projectWalls(0,plan.tiles).contacts.get(tower.id).includes(trunk))
  trunk.amount=0;g.nav.resources()
  assert.ok(!g.nav.contacts.has(tower.id))
  assert.equal(g.get(tower.id),tower)
  g.addBuilding('tower',1,at(9),true)
  assert.match(g.wallPlan(0,'wall',at(5),at(9)).error,/belegt/)
})
test('Landschaften · acht verschiedene Spielweisen, verdeckte Ziehung und alte Entwürfe',()=>{
  assert.equal(Object.keys(K.mapChoices()).length,8)
  assert.deepEqual(Object.keys(K.mapChoices()),K.landscapes)
  for(const k of ['unknown','divide','goldfields','atolls']){
    assert.equal(K.mapChoices()[k],undefined)
    assert.ok(K.mapChoices(k)[k].name.includes('Archiv'))
  }
  assert.ok(K.mapChoices(null,true).unknown)
  const g=start({map:'unknown'})
  assert.equal(g.map,K.drawLandscape(g.seed))
  assert.ok(K.landscapes.includes(g.map))
  assert.equal(load(g).map,g.map)
  const legacy=K.createDraft({map:'divide',seed:44070,size:'small'})
  delete legacy.shores
  const old=K.createScenario(legacy)
  assert.equal(old.map,'divide')
  assert.ok(!old.settings.shores)
  assert.equal(K.worldStamp(old.snapshot()),K.worldStamp(load(old).snapshot()))
})
test('Wald · grosse zusammenhängende Flächen, je Landschaft eine eigene Verteilung und reproduzierbare Lichtungen',()=>{
  const get=g=>g.nodes.filter(o=>K.goods[o.type]==='wood')
  const views=['river','plains','highwood','pass','arena','lakes','islands','archipelago'].map(map=>get(start({map})))
  const woods=views[2],coords=list=>list.map(o=>[o.x,o.y,o.type])
  assert.deepEqual(coords(woods),coords(get(start({map:'highwood'}))))
  assert.ok(woods.length>2*views[1].length)
  const plots=views.map(list=>new Set(list.map(o=>Math.floor(o.x/128)+Math.floor(o.y/90)*60)))
  for(let i=0;i<plots.length;i++)for(let j=0;j<i;j++){
    const overlap=[...plots[i]].filter(n=>plots[j].has(n)).length
    assert.ok(overlap<.89*Math.max(plots[i].size,plots[j].size))
  }
  const left=new Set(woods)
  let largest=0
  while(left.size){
    const queue=[left.values().next().value];left.delete(queue[0])
    for(const a of queue)for(const b of left){
      if(Math.abs(a.x-b.x)<=105&&K.dist(a,b)<=K.treeSpan(a,b)){left.delete(b);queue.push(b)}
    }
    largest=Math.max(largest,queue.length)
  }
  assert.ok(largest>woods.length*.15,'Königsforst braucht wenigstens einen grossen Wald')
})
test('Königsarena · die neutrale Lichtung bleibt von beiden Festungen aus erreichbar',()=>{
  const g=start({map:'arena',seed:1538,size:'giant',startAge:1})
  for(const {id} of g.teams)assert.ok(g.nav.route(g.people(id)[0],{x:g.W/2,y:g.H/2},85).length)
})

test('Seeland · unerreichbare Waldbucht kostet kein Holz, nächster Hafen wird fertig',()=>{
  const g=new K.Game({map:'lakes',mode:'teams',size:'small',humans:[0,1,2,3]})
  const t=g.teams[0],v=g.people(0,'villager')
  t.age=3;t.resources.wood=12000
  const pocket={x:1428,y:399.12}
  assert.match(g.canBuild(0,'dock',pocket),/erreichbares Ufer/)
  assert.ok(g.build(0,'dock',pocket,v).error)
  assert.equal(t.resources.wood,12000)
  assert.equal(g.list(0,'dock').length,0)
  const coast=g.harborSites(0).find(p=>p.y<K.H/2&&!g.canBuild(0,'dock',p))
  assert.ok(coast)
  const foreign=g.addUnit('villager',0,g.nav.closest(pocket,pocket,0))
  assert.notEqual(g.nav.districtOf(foreign,0),g.nav.districtOf(v[0],0))
  assert.match(g.build(0,'dock',coast,[foreign]).error,/ausgewählter Siedler/)
  assert.equal(t.resources.wood,12000)
  const {b}=g.build(0,'dock',coast,[...v,foreign])
  assert.ok(b)
  assert.notEqual(foreign.job,'build')
  play(g,35)
  assert.ok(b.done&&g.anchorage(b))
})
test('Inselreiche · auch Verbündete wohnen getrennt und brauchen Boote',()=>{
  const g=start({map:'archipelago',mode:'quartets',humans:[0,1,2,3,4,5,6,7]})
  const regions=new Set()
  for(const {id} of g.teams){
    const u=g.people(id,'villager')[0]
    assert.deepEqual(g.islandHere(u).team,[id])
    regions.add(g.nav.districtOf(u,0))
    for(const t of g.teams)if(id!==t.id)assert.equal(g.nav.route(u,g.home(t.id),110).length,0)
  }
  assert.equal(regions.size,8)
  assert.ok(!regions.has(0))
  assert.equal(g.terrain.bridges.length,0)
})
test('Inselreiche · zwei Fähren holen Krieger ab und landen nach dem Laden am richtigen Ufer. Klick auf das Dorf im Inland genügt',()=>{
  let g=start({map:'archipelago',startAge:3,seed:44070})
  const goal=g.home(1)
  const worker=g.people(0,'villager')[0]
  const p=g.harborSites(0,{x:g.W/2,y:g.H/2}).find(o=>!g.canBuild(0,'dock',o)&&g.nav.route(worker,o.land,25).length)
  assert.ok(p)
  const b=g.addBuilding('dock',0,p,true);g.rebuild()
  const origin=g.anchorage(b)
  const boats=[0,1].map(()=>g.addUnit('ferry',0,origin).id)
  const ids=Array.from({length:10},()=>g.addUnit('guard',0,worker).id)
  const pop=g.pop(0)
  assert.ok(!K.issue(g,0,{action:'embark',ids,target:boats[0]}).error)
  play(g,70)
  assert.deepEqual(boats.map(n=>g.get(n).passengers?.length),[8,2])
  assert.equal(g.pop(0),pop)
  const point={x:goal.x,y:goal.y}
  const order=K.issue(g,0,{action:'land',ids:boats,point})
  assert.ok(!order.error,order.error)
  play(g,1);g=load(g);play(g,100)
  for(const id of ids){
    const u=g.get(id)
    assert.ok(u&&!u.inside&&g.islandHere(u)===g.islandHere(goal))
    assert.ok(g.nav.route(u,g.home(1),115).length)
  }
  assert.equal(g.pop(0),pop)
  assert.ok(boats.every(k=>!g.get(k).passengers.length))
})
