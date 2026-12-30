'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
const start=()=>K.createDraft({map:'plains',size:'small',seed:450})
const water={x:1692,y:1035,type:'water',radius:250}
const stroke=(type,x,y)=>({x,y,type,radius:170})
const time=(g,n)=>{g.begin();for(let i=0;i<n/K.STEP&&!g.result;i++)g.step()}
const load=g=>new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
test('71 · Alle zwanzig Grundkarten erlauben ein geprüftes Szenario',()=>{
  for(const map of Object.keys(K.maps)){
    const d=K.createDraft({map,size:'small'}),g=K.createScenario(d)
    assert.equal(g.scenario.plan.map,map)
    assert.doesNotThrow(()=>K.validateSnapshot(g.snapshot()))
  }
})
test('71 · Eigene Gewässer, Hügel, Wald, Senken und Land ändern Wege und überstehen Speichern und Laden',()=>{
  const d=start(),base=K.createScenario(d),h=stroke('hill',2148,624),f=stroke('forest',1332,550)
  d.paint.push(water,h,f)
  const g=K.createScenario(d)
  assert.ok(g.terrain.wet(water.x,water.y)&&g.sea.free(water.x,water.y))
  assert.ok(!g.nav.free(water.x,water.y))
  assert.ok(g.terrain.elevation(h.x,h.y)>65)
  const count=b=>b.nodes.filter(n=>K.goods[n.type]==='wood'&&K.dist2(n,f)<f.radius**2).length
  assert.ok(count(g)>count(base))
  const copy=load(g)
  assert.equal(copy.terrain.bank(h.x,h.y),g.terrain.bank(h.x,h.y))
  assert.equal(copy.terrain.elevation(h.x,h.y),g.terrain.elevation(h.x,h.y))
  assert.deepEqual(copy.nav.base,g.nav.base)
  time(g,8);time(copy,8)
  assert.equal(K.worldStamp(copy.snapshot()),K.worldStamp(g.snapshot()))
  d.paint.push({...water,type:'land'},{...h,type:'valley'},{...f,type:'glade'})
  const next=K.createScenario(d)
  assert.ok(next.terrain.land(water.x,water.y))
  assert.equal(count(next),0)
  assert.ok(next.terrain.elevation(h.x,h.y)<12)
  const bad=K.clone(d)
  bad.paint[0].radius=100000
  assert.throws(()=>K.readDraft(bad))
})
function event(p,params){
  return {x:p.x,y:p.y,team:0,when:'time',value:2,what:'stock',resource:'wood',amount:160,text:'Der Wagen ist da.',unit:'villager',building:'mill',...params}
}
test('72 · Sechs Auslöser, Lieferungen, Nachrichten, Verstärkung und Sieg lösen genau einmal aus, auch nach Laden',()=>{
  const d=start(),p=K.createScenario(d).people(0,'villager')[0]
  d.events=[event(p,{}),event(p,{when:'area',value:80,what:'note'}),event(p,{when:'built',value:1,what:'note'}),
    event(p,{when:'age',value:1,what:'unit',amount:2}),event(p,{when:'people',value:5,what:'stock',resource:'gold',amount:50}),
    event(p,{when:'stock',value:99999,what:'note'}),event(p,{when:'time',value:9,what:'win'})]
  const g=K.createScenario(d),rec=new K.Recorder(g)
  const wood=g.teams[0].resources.wood
  time(g,3)
  assert.equal(g.teams[0].resources.wood,wood+160)
  assert.equal(g.people(0,'villager').length,5)
  assert.deepEqual(g.scenario.fired,[40,10,0,10,10,0,0])
  const h=load(g)
  time(g,7);time(h,7)
  assert.deepEqual(h.result,{winner:0,reason:'event'})
  assert.equal(h.teams[0].resources.wood,wood+160)
  assert.equal(K.worldStamp(h.snapshot()),K.worldStamp(g.snapshot()))
  const movie=new K.Replay(rec.export(g))
  movie.seek(g.tick)
  assert.ok(movie.verified)
  for(const change of [{what:'code'},{when:'damage'},{unit:'king'},{amount:1e9},{team:7},{text:'<script>'},{value:0}]){
    const bad=K.clone(d)
    Object.assign(bad.events[0],change)
    assert.throws(()=>K.readDraft(bad))
  }
  const invalid=g.snapshot()
  invalid.scenario.fired[1]=g.tick+1
  assert.throws(()=>K.validateSnapshot(invalid))
})
test('71–72 · Berge sperren den Weg, Strassen gehören dem gewählten Reich und ein neuer Bauauftrag belohnt nur einmal',()=>{
  const d=start(),g=K.createScenario(d)
  const m=stroke('mountain',1921,420)
  let p
  for(let j=0;j<140;j++){
    const q=K.snap('road',g.local(0,124+j*2,-162))
    if(!g.canBuild(0,'road',q)){p=q;break}
  }
  d.paint.push(m,{...p,type:'road',radius:64,team:0})
  d.events=[event(p,{when:'age',value:1,what:'task',building:'house',amount:1,text:'Ein Dach für den Boten.'})]
  const a=K.createScenario(d)
  assert.equal(a.list(0,'road').length,1)
  assert.equal(a.nav.free(m.x,m.y),false)
  time(a,1);assert.match(a.sceneStatus().short,/Zusatzauftrag/)
  const gold=a.teams[0].resources.gold
  a.addBuilding('house',0,a.local(0,-222,92),true)
  time(a,2);assert.equal(a.teams[0].resources.gold,gold+100)
  const copy=load(a);time(copy,8)
  assert.equal(copy.teams[0].resources.gold,gold+100)
})
const game=(extra={})=>new K.Game({seed:47,stocks:'rich',map:'plains',humans:[0,1],...extra})
const act=(g,action,cmd)=>K.issue(g,0,{action,...cmd})
test('73 · Das Tempo lässt sich für jedes Zeitalter festlegen und auf den manuellen Wert zurückstellen',()=>{
  const g=game({autoPace:true,eraPace:[.15,.25,.3,.5,.75]})
  for(const [i,n] of [.15,.25,.3,.5,.75].entries())assert.equal(K.eraRate(g.settings,i+1,2),n)
  assert.equal(K.eraRate(load(g).settings,3,.25),.3)
  assert.equal(K.eraRate(game({eraPace:[-4]}).settings,1,.4),.4)
  assert.deepEqual(game({autoPace:true}).settings.eraPace,[.3,.4,.5,.5,.5])
})
test('74 · Die Prognose zählt Reservierungen und Ausbau, ohne laufende Bauwerke doppelt anzurechnen (Bestand)',()=>{
  const g=game({heritage:false})
  assert.equal(g.forecast().level,1)
  act(g,'queue',{target:g.home().id,type:'villager'})
  assert.equal(g.forecast().level,2)
  assert.equal(g.forecast().eta,12)
  const house=g.addBuilding('house',0,g.local(0,150,20))
  assert.equal(g.forecast().level,0)
  assert.equal(g.forecast().pending,5)
  house.done=true;g.teams[0].age=2
  for(let k=0;k<4;k++)g.addUnit('villager',0,g.local(0,122,99))
  assert.equal(g.forecast().expand,house.id)
  act(g,'queue',{target:house.id,type:'loft'})
  assert.equal(g.forecast().pending,3)
  assert.equal(g.forecast().level,0)
})
test('75 · Entwürfe bleiben kostenlos, beginnen bei ausreichendem Holz und überstehen Laden, Wiederholung und manuelles Entfernen',()=>{
  const g=game(),{u,v}=K.grid(g.home()),t=g.teams[0]
  const start=K.project(u+4,v-10),point=K.project(u+6,v-8)
  t.resources.wood=25
  const rec=new K.Recorder(g)
  assert.equal(act(g,'sketch',{point,start,type:'house'}).n,4)
  assert.ok(act(g,'sketch',{point:start,type:'house'}).error)
  assert.equal(g.started,false)
  assert.equal(t.resources.wood,25)
  assert.equal(act(g,'planWork',{choice:1}).n,1)
  time(g,5)
  assert.equal(t.resources.wood,0);assert.equal(t.layout.items.length,3)
  const h=load(g)
  const w=g.people(0,'villager').find(u=>u.job==='idle')
  const tree=K.nearest(g.nodes,w,n=>K.goods[n.type]==='wood'&&n.amount>120)
  for(const a of [g,h]){
    assert.ok(!act(a,'harvest',{ids:[w.id],target:tree.id}).error)
    time(a,200)
    assert.equal(a.list(0,'house',true).length,4)
    assert.equal(a.cap(0),25)
    assert.equal(a.teams[0].layout.items.length,0)
  }
  assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(h.snapshot()))
  const movie=new K.Replay(rec.export(g));movie.seek(g.tick);assert.ok(movie.verified)
  const b=game()
  assert.equal(act(b,'sketch',{type:'farm',point:start}).n,1)
  assert.match(b.lotStatus(0,b.teams[0].layout.items[0]),/Mühle/)
  assert.equal(act(b,'erasePlan',{point:start}).n,1)
  assert.equal(act(b,'sketch',{type:'castle',point:start}).n,1)
  assert.match(b.lotStatus(0,b.teams[0].layout.items[0]),/Burgenzeit/)
  const bad=b.snapshot();bad.teams[0].layout.items[0].type='king'
  assert.throws(()=>K.validateSnapshot(bad))
})
