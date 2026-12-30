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
function dock(g,id=0){
  const p=g.harborSites(id,g.terrain.regions?{x:g.W/2,y:g.H/2}:g.home(id)).find(o=>!g.canBuild(id,'dock',o)&&
    g.nav.route(g.people(id,'villager')[0],o.land,25).length)
  assert.ok(p,'Kein passender Hafen')
  const b=g.addBuilding('dock',id,p,true);g.rebuild()
  assert.ok(g.anchorage(b),'Kein Wasser am Hafen')
  return b
}
require('../src/bearings.js')
test('02 und 77 · Zahlen für jede reguläre Forschung, inklusive Vorgänger, ohne Eingriff in die Partie',()=>{
  const g=start({fullTree:true,map:'atolls'}),s=g.snapshot()
  for(const [key,t] of Object.entries(K.techs)){
    if(t.legacy||t.dwelling&&g.settings.heritage)continue
    const c=K.compare(g,key)
    assert.ok(c.details.length,key)
    assert.ok(c.details.every(d=>d.left!==undefined&&d.right!==undefined),key)
    assert.ok(K.comparison(g,key).includes('Nachher'),key)
    assert.ok(Number.isFinite(c.count)&&c.count>=0,key)
  }
  assert.deepEqual(g.snapshot(),s)
  assert.deepEqual(K.compare(g,'handcart').details.map(r=>[r.left,r.right])[0],[36,44])
  for(const k of ['spear','skirm','scout','knight']){
    const top=Object.values(K.techs).find(q=>q.line===k&&q.age===5)
    assert.ok(top,k)
  }
  assert.equal(K.compare(g,'royalRiders').needs,'Paladin')
  const n=g.people(0,'villager').length,u=worker(g)
  g.shelter([u],g.home(0));play(g,6)
  assert.equal(g.people(0,'villager').length,n-1)
  assert.equal(K.compare(g,'loom').count,n)
  const ferry=g.addUnit('ferry',0,g.anchorage(dock(g)))
  ferry.passengers=[{...u,id:50001}]
  assert.equal(K.compare(g,'loom').count,n+1)
})
test('78 · Das Suchgebiet führt den Kompass, ein Versteckwechsel verrät nichts',()=>{
  const g=start({fog:true,victory:'relics'}),scout=g.people(0,'scout')[0]
  const p=g.guide().find(p=>p.state==='unknown')
  const a=K.journey(g,p,scout)
  assert.ok(a.seconds>0)
  g.get(p.id).x+=220
  assert.equal(K.journey(g,g.guide().find(v=>v.id===p.id),scout).seconds,a.seconds)
  const priest=g.addUnit('healer',0,g.home(0))
  assert.equal(g.searchFor(priest,g.get(p.id)),'')
  assert.equal(K.journey(g,p).u,priest)
})
test('79 · Marktwert beim Kauf, eine Zahlung je Fahrzeug und gleichzeitige Fahrtzeit',()=>{
  const g=start({fog:true}),market=place(g,'market'),t=g.teams[0]
  g.rebuild()
  for(let i=0;i<2;i++)assert.equal(g.enqueue(market,'trader'),'')
  play(g,85)
  const r=g.tradeReport()[0]
  assert.equal(r.moving,2)
  assert.equal(r.craft,2)
  assert.equal(r.expense,2*(40*100+75*45))
  assert.equal(r.secondsOpen,67)
  assert.equal(r.rate,t.stats.traded*60/67)
  assert.ok(r.average>0)
  assert.ok(Math.abs(r.net-(t.stats.traded-147.50))<.01)
  assert.deepEqual(load(g).tradeReport(),g.tradeReport())
  const save=g.snapshot()
  save.teams[0].routes[0].income=-6
  assert.throws(()=>K.validateSnapshot(save))
  const bad=g.snapshot()
  bad.units.find(u=>u.trip).trip.route=10
  assert.throws(()=>K.validateSnapshot(bad))
})
test('79 · Volle Rückfahrt trotz geändertem Ziel, Verlust mindert niemals doppelt das Netto',()=>{
  const g=start({peace:10}),market=place(g,'market');g.rebuild()
  assert.equal(g.enqueue(market,'trader'),'')
  play(g,19)
  const u=g.people(0,'trader')[0]
  const until=cb=>{for(let i=0;i<1900&&!cb();i++)g.step();assert.ok(cb())}
  until(()=>u.carry>0)
  const cargo=u.carry,dest=g.posts.find(p=>p.id!==u.target)
  assert.equal(g.linkMarkets(0,market,dest),'')
  until(()=>!u.carry)
  assert.equal(g.tradeReport()[0].gold,cargo)
  assert.equal(g.tradeReport()[1].expense,0)
  until(()=>u.carry>0)
  const value=u.carry,net=g.tradeReport()[1].net
  u.hp=0;g.cleanup()
  const r=load(g).tradeReport()[1]
  assert.equal(r.lost,1);assert.equal(r.moving,0)
  assert.equal(r.net,net);assert.equal(r.cargo,value*100)
})
test('46 und 79 · Gemischte Schiffsladung, Handelsgold und Kurs am Liefertag',()=>{
  const g=start({map:'atolls',mode:'teams',humans:[0,1,2,3]}),a=dock(g),b=dock(g,2)
  const u=g.addUnit('merchant',0,g.anchorage(a)),t=g.teams[0]
  assert.ok(g.seaRoute(u,b,a))
  Object.assign(u,{carry:75,cargo:'mixed',inbound:true})
  g.prices.wood=80
  g.deliverLoad(u,'mixed')
  const r=g.tradeReport()[0]
  assert.equal(t.stats.traded,38)
  assert.equal(r.gold,38);assert.equal(r.wood,37)
  assert.equal(r.income,38*100+37*60)
  assert.equal(r.roi,null)
})
test('07 · Eroberung wird im kombinierten Modus als eigener Sieggrund gespeichert',()=>{
  const g=start({victory:'standard'})
  g.eliminate(1)
  assert.equal(g.result.reason,'conquest')
})
