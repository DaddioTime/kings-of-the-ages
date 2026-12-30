'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const K=require('../tools/runtime.cjs')
const game=()=>new K.Game({seed:1538,mode:'duel',fog:false,humans:[0,1],victory:'conquest',procedural:true,stocks:'rich'})
function order(g,action,params){
  const r=K.issue(g,0,{action,...params})
  assert.ok(!r.error,action+' · '+r.error)
  return r
}
function until(g,ok,seconds=60){
  for(let i=0;i<seconds/K.STEP&&!ok();i++)g.step()
  assert.ok(ok(),'Zeitlimit bei '+g.clock+' s')
}
function site(g,x=230,y=30,type='house'){
  for(let i=0;i<250;i++){
    const p=K.snap(type,g.local(0,x+i*1.83*Math.cos(i*2.4),y+i*1.28*Math.sin(i*2.4)))
    if(!g.canBuild(0,type,p))return p
  }
  assert.fail('Kein Bauplatz')
}
const build=(g,crew,params={})=>order(g,'build',{type:'house',ids:crew.map(u=>u.id),point:site(g),resumeWork:true,...params})
const source=(g,key)=>K.nearest(g.nodes,g.home(),n=>K.goods[n.type]===key&&g.nav.canWork(g.people(0,'villager')[0],n))
function harvest(g,u,n){
  order(g,'harvest',{ids:[u.id],target:n.id})
  assert.equal(u.target,n.id)
}
test('Serie · fünf Häuser, ein Holzfäller, derselbe Baum nach Laden und Wiedergabe',()=>{
  const g=game(),[u,v,w]=g.people(0,'villager'),tree=source(g,'wood')
  const rec=new K.Recorder(g)
  harvest(g,u,tree);harvest(g,v,source(g,'stone'));harvest(g,w,source(g,'gold'))
  until(g,()=>u.carry>0)
  const goods=u.carry,stock=g.teams[0].resources.wood,sites=[]
  for(let i=0;i<5;i++){
    const r=build(g,[u],{append:i>0,batch:5-i})
    sites.push(r.b.id)
    assert.deepEqual(r.builders,[u.id])
    assert.deepEqual([u.target,...u.sites],sites)
    assert.equal(u.carry,goods)
    assert.equal(u.buildReturn.target,tree.id)
    assert.ok([v,w].every(o=>o.job==='gather'&&!o.buildReturn))
  }
  assert.equal(g.teams[0].resources.wood,stock-5*g.buildSpec(0,'house').cost.wood)
  until(g,()=>g.get(sites[1]).done)
  const restored=K.readRoom(JSON.parse(JSON.stringify(K.roomSave(g,1,true)))).game
  for(const world of [g,restored]){
    const builder=world.get(u.id)
    until(world,()=>builder.job==='gather'&&builder.working,130)
    assert.ok(sites.every(key=>world.get(key).done))
    assert.equal(builder.target,tree.id)
    assert.equal(builder.buildReturn,undefined)
    assert.equal(builder.carry,goods)
  }
  assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(restored.snapshot()))
  const tape=rec.export(g)
  assert.deepEqual(tape.orders.filter(e=>e.cmd.action==='build').map(e=>e.cmd.batch),[5,4,3,2,1])
  const replay=new K.Replay(tape)
  assert.equal(K.worldStamp(replay.seek(g.tick).snapshot()),K.worldStamp(g.snapshot()))
  assert.ok(replay.verified)
})
test('Serie · gezogene Vorschau und tatsächlicher Preis respektieren die Restmenge',()=>{
  const g=game(),[u]=g.people(0,'villager'),start=site(g,-250,-225),{u:a,v:b}=K.grid(start)
  const point=K.project(a,b+3*6),wood=g.teams[0].resources.wood
  const all=g.plotPlan(0,'house',start,point)
  assert.ok(all.tiles.length>3)
  const preview=g.plotPlan(0,'house',start,point,3)
  const r=build(g,[u],{start,point,batch:3})
  assert.deepEqual(r.sites.map(b=>[b.x,b.y]),preview.tiles.map(b=>[b.x,b.y]))
  assert.equal(r.sites.length,3)
  assert.equal(g.teams[0].resources.wood,wood-preview.cost.wood)
  assert.equal(u.sites.length,2)
  const next=g.plotPlan(0,'house',start,point,1)
  assert.ok(next.skipped.length>=3)
  assert.equal(build(g,[u],{start,point,batch:1,append:true}).sites.length,1)
  assert.equal(u.sites.length,3)
})
test('Serie · ungültiger Ort, fehlende Mittel oder verlorener Bautrupp belasten niemanden',()=>{
  const g=game(),[u,v,w]=g.people(0,'villager')
  harvest(g,u,source(g,'gold'))
  const r=build(g,[])
  assert.ok([v.id,w.id].includes(r.builders[0]))
  const cmd={action:'build',point:site(g),type:'house',ids:r.builders,resumeWork:true,append:true}
  const before=K.worldStamp(g.snapshot())
  for(const patch of [{ids:[9999999]},{ids:[g.people(1,'villager')[0].id]},{point:r.b},{batch:0},{batch:10},{batch:1.5},{batch:'5'}])
    assert.ok(K.issue(g,0,{...cmd,...patch}).error)
  assert.equal(K.worldStamp(g.snapshot()),before)
  g.teams[0].resources.wood=0
  assert.ok(K.issue(g,0,cmd).error)
  assert.equal(g.get(r.builders[0]).sites.length,0)
  assert.equal(g.teams[0].resources.wood,0)
  assert.equal(u.job,'gather')
})
test('Bautrupp · Dorfglocke und Abbruch behalten die beiden ursprünglichen Arbeitsplätze',()=>{
  const g=game(),crew=g.people(0,'villager').slice(0,2),targets=[source(g,'gold'),source(g,'stone')]
  crew.forEach((u,i)=>harvest(g,u,targets[i]))
  const first=build(g,crew).b,second=build(g,crew,{append:true}).b
  g.ringBell(0)
  until(g,()=>crew.every(u=>u.inside))
  K.validateSnapshot(g.snapshot())
  g.ringBell(0)
  order(g,'cancelSite',{target:first.id})
  assert.ok(crew.every(u=>u.target===second.id))
  order(g,'cancelSite',{target:second.id})
  crew.forEach((u,i)=>{
    assert.equal(u.target,targets[i].id)
    assert.equal(u.job,'gather')
    assert.ok(!u.buildReturn)
  })
})
test('Bau · ein ausdrücklicher Folgeauftrag oder Stopp hat Vorrang',()=>{
  const g=game(),[u]=g.people(0,'villager'),gold=source(g,'gold')
  harvest(g,u,source(g,'wood'))
  const b=build(g,[u]).b
  order(g,'harvest',{ids:[u.id],target:gold.id,append:true})
  until(g,()=>b.done&&u.job==='gather')
  assert.equal(u.target,gold.id)
  assert.ok(!u.buildReturn)
  build(g,[u]);order(g,'halt',{ids:[u.id]})
  assert.equal(u.job,'idle')
  assert.ok(!u.buildReturn)
})
test('Bau · erschöpfte Mine, besetzter Acker und gesperrter Abbauplatz',()=>{
  const g=game(),[u,v]=g.people(0,'villager'),ore=source(g,'gold')
  harvest(g,u,ore)
  const a=build(g,[u]).b
  ore.amount=0
  order(g,'cancelSite',{target:a.id})
  assert.equal(u.job,'gather')
  assert.equal(u.pref,'gold')
  assert.notEqual(u.target,ore.id)
  assert.ok(K.dist(g.get(u.target),ore)<360)
  const second=u.target,b=build(g,[u]).b
  u.blocked={[second]:g.clock+10}
  order(g,'cancelSite',{target:b.id})
  assert.notEqual(u.target,second)
  g.addBuilding('mill',0,site(g,100,-140,'mill'),true)
  g.rebuild()
  const farm=g.addBuilding('farm',0,site(g,120,130,'farm'),true)
  g.rebuild()
  harvest(g,u,farm)
  const c=build(g,[u]).b
  harvest(g,v,farm)
  order(g,'cancelSite',{target:c.id})
  assert.equal(g.farmer(farm),v)
  assert.notEqual(u.target,farm.id)
})
test('Bau · eine volle Ladung kommt nach dem Bau ins Lager, dann geht es an dieselbe Quelle',()=>{
  const g=game(),[u]=g.people(0,'villager'),ore=source(g,'gold')
  harvest(g,u,ore)
  until(g,()=>u.job==='deliver')
  const amount=u.carry,before=g.teams[0].resources.gold
  const b=build(g,[u]).b
  until(g,()=>b.done&&u.job==='deliver')
  assert.equal(u.carry,amount)
  assert.equal(u.target,ore.id)
  until(g,()=>u.job==='gather')
  assert.equal(g.teams[0].resources.gold,before+amount)
  assert.equal(u.target,ore.id)
})
test('Bauhilfe · manuell zugeteilte Helfer gehen an den eigenen Arbeitsplatz zurück',()=>{
  const g=game(),[u,v]=g.people(0,'villager'),rock=source(g,'stone')
  const rec=new K.Recorder(g)
  harvest(g,u,rock)
  const first=build(g,[v]).b
  order(g,'construct',{ids:[u.id],target:first.id,resumeWork:true})
  const other=build(g,[v],{append:true}).b
  until(g,()=>first.done&&u.job==='gather')
  assert.equal(u.target,rock.id)
  assert.equal(v.target,other.id)
  assert.equal(K.worldStamp(new K.Replay(rec.export(g)).seek(g.tick).snapshot()),K.worldStamp(g.snapshot()))
})
test('Bau · zwischenzeitliches Abliefern und die Rückkehr in einen Wartungsbezirk',()=>{
  const g=game(),[u,v]=g.people(0,'villager'),tree=source(g,'wood')
  harvest(g,u,tree)
  until(g,()=>u.carry>0)
  const first=build(g,[u]).b,second=build(g,[u],{append:true}).b
  order(g,'deliverNow',{ids:[u.id]})
  K.validateSnapshot(g.snapshot())
  assert.equal(u.afterDeposit.buildReturn.target,tree.id)
  until(g,()=>!u.carry&&u.target===first.id)
  assert.deepEqual(u.sites,[second.id])
  order(g,'care',{ids:[v.id]})
  const origin={...v.order}
  const site=build(g,[v]).b
  K.validateSnapshot(g.snapshot())
  order(g,'cancelSite',{target:site.id})
  assert.equal(v.job,'care')
  assert.deepEqual(v.order,origin)
  until(g,()=>second.done&&u.job==='gather')
  assert.equal(u.target,tree.id)
})
test('Bau · ein Auftrag ohne neue Kennzeichnung behält die früheren Regeln',()=>{
  const g=game(),[u]=g.people(0,'villager')
  harvest(g,u,source(g,'wood'))
  const first=order(g,'build',{type:'house',point:site(g),ids:[u.id]}).b
  assert.equal(u.buildReturn,undefined)
  order(g,'cancelSite',{target:first.id})
  assert.equal(u.job,'auto')
  build(g,[u])
  const saved=g.snapshot()
  const worker=saved.units.find(o=>o.id===u.id)
  worker.buildReturn={job:'gather',x:worker.x,y:worker.y,target:-1}
  assert.throws(()=>K.validateSnapshot(saved))
})

// Commands issued by the current UI carry assist. Old tapes above deliberately do not.
const place=(g,crew,params={})=>build(g,crew,{assist:true,...params})
const millAt=g=>{
  const m=g.addBuilding('mill',0,site(g,225,-110,'mill'),true)
  g.rebuild()
  return m
}
const restore=g=>K.readRoom(JSON.parse(JSON.stringify(K.roomSave(g,1,true)))).game
const coords=items=>items.map(({x,y})=>[x,y])
test('Bauhilfe · zwei getrennte Baustellen, gemeinsamer Abschluss und persönliche Rückkehr',()=>{
  const g=game(),[u,v,w]=g.people(0,'villager'),tree=source(g,'wood'),ore=source(g,'gold'),rock=source(g,'stone')
  const rec=new K.Recorder(g)
  harvest(g,u,tree);harvest(g,v,ore);harvest(g,w,rock)
  const a=place(g,[u]).b
  until(g,()=>a.progress>.52)
  const b=place(g,[v],{type:'mill',point:site(g,285,-90,'mill')}).b
  until(g,()=>a.done&&u.target===b.id)
  assert.equal(u.buildReturn.target,tree.id)
  assert.equal(v.buildReturn.target,ore.id)
  assert.equal(w.target,rock.id)
  assert.ok(!b.done)
  until(g,()=>u.working&&u.target===b.id&&v.working&&v.target===b.id)
  const save=restore(g)
  for(const h of [g,save]){
    const x=h.get(u.id),y=h.get(v.id)
    until(h,()=>h.get(b.id).done&&x.job==='gather'&&y.job==='gather')
    assert.deepEqual([x.target,y.target],[tree.id,ore.id])
    assert.ok(!x.buildReturn&&!y.buildReturn&&!x.buildArea&&!y.buildArea)
    assert.equal(h.get(w.id).target,rock.id)
  }
  assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(save.snapshot()))
  const tape=rec.export(g),replay=new K.Replay(tape)
  assert.equal(K.worldStamp(replay.seek(g.tick).snapshot()),K.worldStamp(g.snapshot()))
  assert.ok(replay.verified)
})
test('Bauhilfe · erst die Bauserie, dann die verlassene Baustelle, dann zurück ans Holz',()=>{
  const g=game(),[u,v]=g.people(0,'villager'),tree=source(g,'wood')
  harvest(g,u,tree)
  const a=place(g,[u]).b
  const spare=place(g,[v],{point:site(g,200,107)}).b
  order(g,'halt',{ids:[v.id]})
  const next=place(g,[u],{point:site(g,350,0),append:true}).b
  until(g,()=>a.done&&u.target===next.id)
  assert.equal(spare.progress,0)
  until(g,()=>next.done&&u.target===spare.id)
  assert.equal(u.buildReturn.target,tree.id)
  until(g,()=>spare.done&&u.job==='gather')
  assert.equal(u.target,tree.id)
})
test('Bauhilfe · manuelle Hilfe und Folgebefehl haben Vorrang vor Automatik',()=>{
  const g=game(),[u,v]=g.people(0,'villager'),tree=source(g,'wood'),gold=source(g,'gold')
  harvest(g,u,tree)
  const a=place(g,[v]).b
  order(g,'construct',{ids:[u.id],target:a.id,resumeWork:true,assist:true})
  const spare=place(g,[v],{point:site(g,310,-115)}).b
  order(g,'halt',{ids:[v.id]})
  order(g,'harvest',{ids:[u.id],target:gold.id,append:true})
  until(g,()=>a.done&&u.job==='gather')
  assert.equal(u.target,gold.id)
  assert.ok(!u.buildReturn&&!u.buildArea)
  assert.equal(spare.progress,0)
})
test('Bauhilfe · keine Wanderkette, keine fremden oder bereits voll besetzten Baustellen',()=>{
  const g=game(),[u,v]=g.people(0,'villager'),a=place(g,[u]).b
  const p=site(g,465,0),b=g.addBuilding('house',0,p)
  g.rebuild()
  Object.assign(u,{x:b.x-68,y:b.y})
  assert.equal(g.nearbySite(u,a),b)
  const helpers=[v,...Array.from({length:3},()=>g.addUnit('villager',0,g.local(0,35,40)))]
  helpers.forEach(z=>g.construct(z,b))
  assert.equal(g.nearbySite(u,a),undefined)
  const c=g.addBuilding('house',0,site(g,735,0))
  const d=g.addBuilding('house',1,site(g,461,95))
  g.rebuild()
  Object.assign(u,{x:b.x,y:b.y})
  assert.ok(K.dist2(b,c)<410**2&&K.dist2(a,c)>410**2&&K.dist2(b,d)<410**2)
  assert.equal(g.nearbySite(u,b),undefined)
})
test('Bauhilfe · Umschalt-Hilfe und Dorfglocke behalten die ursprüngliche Arbeit',()=>{
  const g=game(),[u,v]=g.people(0,'villager'),ore=source(g,'gold')
  harvest(g,u,ore)
  const a=place(g,[u]).b
  const b=place(g,[v],{point:site(g,215,-128)}).b
  order(g,'halt',{ids:[v.id]})
  for(let i=0;i<2;i++)order(g,'construct',{ids:[u.id],target:b.id,append:true,resumeWork:true,assist:true})
  assert.deepEqual(u.sites,[b.id])
  g.ringBell(0)
  until(g,()=>u.inside)
  const h=restore(g)
  h.ringBell(0)
  const x=h.get(u.id)
  assert.equal(x.target,a.id)
  assert.equal(x.buildReturn.target,ore.id)
  assert.deepEqual(x.sites,[b.id])
  until(h,()=>h.get(a.id).done&&h.get(b.id).done&&x.job==='gather')
  assert.equal(x.target,ore.id)
})
test('Ackerbau · Holz abliefern, eigenen Acker bestellen, Nachbarhäuser ignorieren und neu säen',()=>{
  const g=game(),[u,v]=g.people(0,'villager'),tree=source(g,'wood')
  const mill=millAt(g)
  harvest(g,u,tree)
  until(g,()=>u.carry>0)
  const cargo=u.carry
  const field=place(g,[u],{type:'farm',point:mill,target:mill.id}).b
  const unbuilt=place(g,[v],{point:site(g,240,45)}).b
  const stock=g.teams[0].resources.wood
  order(g,'halt',{ids:[v.id]})
  const h=restore(g),x=h.get(u.id),farm=h.get(field.id)
  until(h,()=>farm.done&&x.job==='deliver')
  assert.equal(h.farmer(farm),x)
  assert.equal(x.carry,cargo)
  assert.equal(x.cargo,'wood')
  until(h,()=>x.job==='gather'&&x.working&&x.carry>0)
  assert.equal(x.target,farm.id)
  assert.equal(x.cargo,'food')
  assert.equal(h.teams[0].resources.wood,stock+cargo)
  assert.equal(h.get(unbuilt.id).progress,0)
  assert.ok(!x.buildArea&&!x.buildReturn)
  farm.amount=.1
  until(h,()=>farm.amount>50&&x.target===farm.id&&x.job==='gather')
  assert.equal(h.teams[0].resources.wood,stock+cargo-K.seedCost)
})
test('Ackerbau · freie Plätze rund um Mühle und Dorfzentrum, ein Siedler je Acker',()=>{
  for(const kind of ['mill','hall']){
    const g=game(),mill=millAt(g),anchor=kind==='mill'?mill:g.home()
    const crew=g.people(0,'villager')
    while(crew.length<9)crew.push(g.addUnit('villager',0,g.local(0,70+crew.length*5,30)))
    const tree=source(g,'wood')
    crew.slice(3).forEach(u=>harvest(g,u,tree))
    const stock=g.teams[0].resources.wood
    const plan=g.fieldPlan(0,{anchor,quick:true})
    assert.equal(plan.error,'')
    assert.equal(plan.tiles.length,9)
    assert.equal(plan.cost.wood,9*60)
    assert.ok(plan.workers.slice(0,3).every(u=>u.job==='idle'))
    assert.ok(plan.tiles.every((p,i)=>!K.overlaps('farm',p,anchor)&&
      !plan.tiles.slice(0,i).some(q=>K.overlaps('farm',p,q))&&!g.canBuild(0,'farm',p)))
    const r=place(g,plan.workers,{type:'farm',point:anchor,target:anchor.id,batch:9})
    assert.deepEqual(coords(r.sites),coords(plan.tiles))
    assert.equal(g.teams[0].resources.wood,stock-plan.cost.wood)
    r.sites.forEach((b,i)=>assert.equal(plan.workers[i].target,b.id))
    until(g,()=>r.sites.every(b=>b.done&&g.farmer(b)?.working),95)
    r.sites.forEach((b,i)=>assert.equal(g.farmer(b),plan.workers[i]))
    assert.ok(g.fieldPlan(0,{anchor,quick:true}).error)
  }
})
test('Ackerbau · Umschalt verteilt einen Acker pro Klick und schützt bestehende Bauern',()=>{
  const g=game(),m=millAt(g),crew=g.people(0,'villager'),a=[]
  const stock=g.teams[0].resources.wood
  for(const u of crew){
    const r=place(g,crew,{type:'farm',point:m,target:m.id,append:true})
    assert.equal(r.sites.length,1)
    assert.deepEqual(r.builders,[u.id])
    a.push(r.b)
  }
  const extra=K.issue(g,0,{action:'build',type:'farm',ids:crew.map(u=>u.id),point:m,assist:true,resumeWork:true,append:true})
  assert.ok(extra.error)
  assert.equal(g.teams[0].resources.wood,stock-3*60)
  until(g,()=>a.every(b=>b.done&&g.farmer(b)))
  assert.ok(a.every((b,i)=>g.farmer(b)===crew[i]))
})
test('Ackerbau · zu wenig Holz oder Platz reserviert weder Siedler noch unnötige Kosten',()=>{
  const g=game(),m=millAt(g),crew=g.people(0,'villager')
  g.teams[0].resources.wood=125
  const partial=place(g,crew,{type:'farm',point:m,target:m.id,batch:5})
  assert.equal(partial.sites.length,2)
  assert.equal(crew[2].job,'idle')
  assert.equal(g.teams[0].resources.wood,5)
  assert.ok(g.fieldPlan(0,{anchor:m,quick:true}).error)
  g.teams[0].resources.wood=240
  const blocked=K.issue(g,0,{action:'build',type:'farm',point:partial.b,resumeWork:true,assist:true,ids:[crew[2].id]})
  assert.ok(blocked.error)
  assert.equal(crew[2].job,'idle')
  assert.equal(g.teams[0].resources.wood,240)
  const first=partial.b
  order(g,'cancelSite',{target:first.id})
  assert.ok(!crew[0].buildArea)
  assert.equal(g.teams[0].resources.wood,240+.9*60)
})
test('Ackerbau · Einzelplatz und Ziehen binden nur so viele Siedler wie nötig',()=>{
  const g=game(),m=millAt(g),crew=g.people(0,'villager')
  const p=g.fieldPlan(0,{anchor:m,quick:true}).tiles[0]
  const first=place(g,crew,{type:'farm',point:p})
  assert.equal(first.builders.length,1)
  const start=site(g,-230,170,'farm'),a=K.grid(start)
  // The inward row runs past the hall and the new plot. Only the
  // starting tile fits. The outward row offers five free plots.
  const inward=K.project(a.u,a.v-12)
  const blocked=g.fieldPlan(0,{start,point:inward,workers:crew})
  assert.equal(blocked.tiles.length,1)
  assert.equal(blocked.cost.wood,60)
  assert.equal(blocked.workers.length,1)
  const end=K.project(a.u-12,a.v)
  assert.equal(g.plotPlan(0,'farm',start,end).tiles.length,5)
  const r=place(g,crew,{type:'farm',point:end,start})
  assert.equal(r.sites.length,2)
  assert.equal(new Set(r.builders).size,2)
  until(g,()=>[...first.sites,...r.sites].every(b=>b.done&&g.farmer(b)))
})

test('Stadtplanung · der Erbauer eines geplanten Ackers bleibt auch bei offener Bauliste Bauer',()=>{
  const g=game(),[u,v,w]=g.people(0,'villager'),rec=new K.Recorder(g)
  const m=place(g,[v],{type:'mill',point:site(g,235,-100,'mill')}).b
  until(g,()=>m.done)
  const p=g.fieldPlan(0,{anchor:m,workers:[u]}).tiles[0]
  order(g,'sketch',{type:'farm',point:p})
  order(g,'sketch',{type:'house',point:site(g,-278,28)})
  order(g,'planWork',{ids:[u.id],choice:1,assist:true})
  until(g,()=>u.job==='build'&&u.buildArea)
  const id=u.target
  const h=restore(g)
  for(const x of [g,h]){
    until(x,()=>x.get(id).done&&x.get(u.id).job==='gather')
    assert.equal(x.farmer(x.get(id)).id,u.id)
    assert.equal(x.teams[0].layout.items.length,1)
    order(x,'planWork',{choice:1,ids:[w.id],assist:true})
    until(x,()=>!x.teams[0].layout.active)
    assert.ok(!x.teams[0].layout.assist)
    assert.equal(x.get(u.id).target,id)
    K.validateSnapshot(x.snapshot())
  }
  assert.equal(K.worldStamp(h.snapshot()),K.worldStamp(g.snapshot()))
  const r=new K.Replay(rec.export(g))
  assert.equal(K.worldStamp(r.seek(g.tick).snapshot()),K.worldStamp(g.snapshot()))
})
test('Bauhilfe · nach einer Zwischenlieferung die Baustelle fortsetzen und das Feld dem Bauern lassen',()=>{
  const g=game(),m=millAt(g),[u,v]=g.people(0,'villager'),tree=source(g,'wood')
  harvest(g,u,tree);until(g,()=>u.carry>0)
  const b=place(g,[u]).b
  const field=place(g,[v],{type:'farm',point:m,target:m.id}).b
  order(g,'halt',{ids:[v.id]})
  order(g,'deliverNow',{ids:[u.id]})
  const h=restore(g),x=h.get(u.id)
  until(h,()=>x.job==='build'&&x.target===b.id&&!x.carry)
  assert.deepEqual(x.buildArea,{x:b.x,y:b.y})
  until(h,()=>h.get(b.id).done&&x.job==='gather')
  assert.equal(x.target,tree.id)
  assert.equal(h.get(field.id).progress,0)
})
test('Ackerbau · ein doppelter Auftrag im gemeinsamen Reich rekrutiert keine ungewählten Siedler',()=>{
  const g=game(),m=millAt(g),crew=g.people(0,'villager')
  const cmd={action:'build',type:'farm',point:{x:m.x,y:m.y},target:m.id,batch:2,
    resumeWork:true,assist:true,ids:crew.slice(0,2).map(u=>u.id)}
  const first=K.issue(g,0,cmd),stock=g.teams[0].resources.wood
  assert.equal(first.sites.length,2)
  assert.ok(K.issue(g,0,cmd).error)
  assert.equal(g.teams[0].resources.wood,stock)
  assert.equal(crew[2].job,'idle')
})
test('Ackerbau · keine Mühle, Land hinter Mauern und zu wenig Holz liefern keine unbeaufsichtigten Bauplätze',()=>{
  const g=game(),home=g.home(),crew=g.people(0,'villager')
  assert.match(g.fieldPlan(0,{anchor:home,quick:true}).error,/Mühle/)
  const m=millAt(g)
  const x=g.fieldPlan(0,{anchor:m,quick:true}).tiles[0]
  const p=K.grid(x)
  for(const u of crew)Object.assign(u,g.nav.closest(g.local(0,-190,50)))
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
    if(Math.max(Math.abs(i),Math.abs(j))===4)g.addBuilding('palisade',0,K.project(p.u+i,p.v+j),true)
  }
  g.rebuild()
  const wood=g.teams[0].resources.wood
  const bad=K.issue(g,0,{action:'build',type:'farm',point:x,ids:crew.map(u=>u.id),resumeWork:true,assist:true})
  assert.match(bad.error,/erreicht/)
  assert.equal(g.teams[0].resources.wood,wood)
  assert.equal(g.list(0,'farm').length,0)
  assert.ok(crew.every(u=>u.job==='idle'))
  g.teams[0].resources.wood=59
  assert.equal(g.fieldPlan(0,{anchor:m,quick:true}).tiles.length,0)
})
test('Bauhilfe · ungültige Befehle und defekte Speicherstände werden abgelehnt',()=>{
  const g=game(),[u]=g.people(0,'villager')
  const order={action:'build',type:'house',point:site(g),ids:[u.id],assist:true}
  assert.ok(K.issue(g,0,order).error)
  assert.ok(K.issue(g,0,{...order,resumeWork:true,assist:'ja'}).error)
  assert.equal(g.list(0,'house').length,0)
  place(g,[u])
  const snapshot=g.snapshot()
  snapshot.units.find(v=>v.id===u.id).buildArea={x:'?',y:0}
  assert.throws(()=>K.validateSnapshot(snapshot))
})


test('Ackerbau · eine nummerierte Reihe nutzt nach der Auswahl nur weitere freie Hände',()=>{
  const g=game(),m=millAt(g),[u,v,w]=g.people(0,'villager')
  const ore=source(g,'gold')
  harvest(g,w,ore)
  const [a,b,c]=g.fieldPlan(0,{anchor:m,quick:true}).tiles
  const first=place(g,[u],{type:'farm',point:a,batch:3})
  const second=place(g,[u],{type:'farm',point:b,batch:2,append:true})
  assert.deepEqual(first.builders,[u.id])
  assert.deepEqual(second.builders,[v.id])
  const third=K.issue(g,0,{action:'build',type:'farm',point:c,ids:[u.id],batch:1,append:true,resumeWork:true,assist:true})
  assert.ok(third.error)
  assert.equal(w.target,ore.id)
  assert.equal(g.list(0,'farm').length,2)
})
test('Ackerbau · Arbeitswege vertauschen die Vorschau nicht, freie Hände gehen vor',()=>{
  const g=game(),m=millAt(g),[u,v,w]=g.people(0,'villager')
  const ore=source(g,'gold')
  for(const x of [u,v,w])harvest(g,x,ore)
  const first=g.fieldPlan(0,{anchor:m,quick:true}),keep=first.workers.map(x=>x.id)
  const tail=first.workers.at(-1)
  Object.assign(tail,g.nav.closest(m))
  const p=g.fieldPlan(0,{anchor:m,quick:true,keep})
  assert.deepEqual(p.workers.map(x=>x.id),keep)
  order(g,'halt',{ids:[tail.id]})
  assert.equal(g.fieldPlan(0,{anchor:m,quick:true,keep}).workers[0],tail)
})
test('Ackerbau · Bauern auch beim Warten auf Saat schützen und nach Holzlieferung weiterarbeiten lassen',()=>{
  const g=game(),m=millAt(g),[u]=g.people(0,'villager')
  const field=place(g,[u],{type:'farm',point:m,target:m.id}).b
  until(g,()=>field.done&&u.job==='gather')
  const plan=g.fieldPlan(0,{anchor:m,quick:true})
  assert.ok(!plan.workers.includes(u))
  g.teams[0].resources.wood=0
  field.amount=.1
  until(g,()=>u.job==='awaitSeed')
  assert.ok(g.tending(u))
  assert.equal(u.target,field.id)
  g.teams[0].resources.wood=100
  assert.ok(!g.fieldPlan(0,{anchor:m,quick:true}).workers.includes(u))
  until(g,()=>u.job==='gather'&&field.amount>0)
  assert.equal(g.farmer(field),u)
  assert.equal(g.teams[0].resources.wood,100-K.seedCost)
})
