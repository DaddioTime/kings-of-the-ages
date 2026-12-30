'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')

function village(){
  const g=new K.Game({map:'plains',seed:44070,fog:false,mode:'duel',startAge:3,limit:200,
    stocks:'rich',humans:[0,1],housing:25,relicMode:'off'})
  const centre=K.project(0,0),grid=K.grid(K.snap('tower',centre))
  const at=(x,y=0)=>K.project(grid.u+x,grid.v+y)
  for(const name of ['nodes','decor','fauna','posts'])g[name]=g[name].filter(o=>K.dist(o,centre)>900)
  g.byId=new Map([...g.units,...g.structures,...g.nodes,...g.posts,...g.fish].map(o=>[o.id,o]))
  g.nav=new K.Navigation(g)
  const [outside,inside,third]=g.people(0,'villager')
  for(const [worker,x,y] of [[outside,-7.5,-1],[inside,4.5,4],[third,-12,1]]){
    Object.assign(worker,at(x,y))
    g.setJob(worker,'idle')
  }
  const plot=K.snap('tower',at(-2.5))
  const enclose=()=>{
    for(let x=-6;x<=6;x++)for(let y=-6;y<=6;y++){
      if(Math.max(Math.abs(x),Math.abs(y))===6)g.addBuilding('palisade',0,at(x,y),true)
    }
    g.rebuild()
    const site={...plot,kind:'building',type:'tower',r:K.buildings.tower.r}
    assert.equal(g.canBuild(0,'tower',plot),'')
    assert.ok(K.dist(outside,plot)<K.dist(inside,plot))
    assert.ok(!g.nav.canWork(outside,site)&&g.nav.canWork(inside,site))
  }
  const place=(...workers)=>K.issue(g,0,{action:'build',type:'tower',ids:workers.map(u=>u.id),
    point:plot,resumeWork:true,assist:true})
  return {g,at,plot,enclose,place,outside,inside,third}
}

test('The automatic crew for a closed courtyard comes from inside and can finish the tower',()=>{
  const {g,enclose,place,inside,outside}=village()
  enclose()
  const rec=new K.Recorder(g)
  const res=place()
  assert.ok(!res.error,res.error)
  assert.deepEqual(res.builders,[inside.id])
  assert.equal(outside.job,'idle')
  g.begin()
  for(let i=0;i<1800&&!res.b.done;i++)g.step()
  assert.ok(res.b.done)
  const replay=new K.Replay(rec.export(g))
  replay.seek(g.tick)
  assert.ok(replay.verified)
})

test('An unreachable tower costs nothing. A mixed crew keeps the outside worker on the original job',()=>{
  const {g,enclose,place,inside,outside}=village()
  enclose()
  g.setJob(outside,'auto')
  const rec=new K.Recorder(g)
  const before=K.worldStamp(g.snapshot())
  const failed=place(outside)
  assert.match(failed.error||'',/Weg|erreicht/)
  assert.equal(K.worldStamp(g.snapshot()),before)
  assert.equal(rec.orders.length,0)
  const result=place(outside,inside)
  assert.deepEqual(result.builders,[inside.id])
  assert.equal(outside.job,'auto')
  const repair=K.issue(g,0,{action:'construct',ids:[outside.id],target:result.b.id,resumeWork:true,assist:true})
  assert.ok(repair.error)
  assert.equal(outside.job,'auto')
})

test('An automatic tower does not empty a farm or interrupt a direct movement order',()=>{
  const {g,at,place,inside,outside,third}=village()
  const farm=g.addBuilding('farm',0,at(-8,-2),true)
  g.rebuild()
  assert.ok(g.harvest(outside,farm))
  g.send(third,at(1,-4))
  g.setJob(inside,'auto')
  assert.deepEqual(place().builders,[inside.id])
  assert.equal(g.farmer(farm),outside)
  assert.equal(third.job,'walk')
})

test('A farmer is still available for an explicitly assigned construction job',()=>{
  const {g,at,place,outside}=village()
  const farm=g.addBuilding('farm',0,at(-8,-2),true)
  g.rebuild()
  assert.ok(g.harvest(outside,farm))
  assert.deepEqual(place(outside).builders,[outside.id])
  assert.equal(outside.buildReturn.target,farm.id)
})

function repairShift(wood){
  const g=new K.Game({seed:1538,mode:'duel',fog:false,humans:[0,1],victory:'conquest',procedural:true,stocks:'rich'})
  const [u]=g.people(0,'villager'),home=g.home()
  const trees=g.nodes.filter(n=>K.goods[n.type]==='wood'&&K.dist(n,home)<600&&g.nav.canWork(u,n))
  const tree=trees.sort((a,b)=>K.dist(a,home)-K.dist(b,home)).at(-1)
  home.hp-=50
  g.teams[0].resources.wood=wood
  const rec=new K.Recorder(g)
  assert.ok(!K.issue(g,0,{action:'harvest',ids:[u.id],target:tree.id}).error)
  for(let i=0;i<350&&!u.carry;i++)g.step()
  assert.ok(u.carry>0)
  assert.ok(!K.issue(g,0,{action:'construct',ids:[u.id],target:home.id,resumeWork:true,assist:true}).error)
  assert.equal(u.job,'repair')
  return {g,rec,u,tree,home}
}

for(const wood of [600,0])test('A lumberjack returns to the same tree '+(wood?'after a repair':'when a repair runs out of wood'),()=>{
  const {g,u,home,tree,rec}=repairShift(wood)
  const saved=K.validateSnapshot(g.snapshot()),again=new K.Game({snapshot:saved})
  for(const game of [g,again]){
    const worker=game.get(u.id),target=game.get(home.id)
    for(let i=0;i<1000&&worker.job!=='gather';i++)game.step()
    assert.equal(game.stats(target).max-target.hp,wood?0:50)
    assert.equal(worker.job,'gather')
    assert.equal(worker.target,tree.id)
    assert.equal(worker.buildReturn,undefined)
  }
  assert.equal(K.worldStamp(again.snapshot()),K.worldStamp(g.snapshot()))
  const replay=new K.Replay(rec.export(g))
  replay.seek(g.tick)
  assert.ok(replay.verified)
})

test('Depositing logs during a repair keeps the worker’s original tree across a save',()=>{
  const {g,u,tree,home}=repairShift(600)
  assert.ok(!K.issue(g,0,{action:'deliverNow',ids:[u.id]}).error)
  assert.ok(u.afterDeposit)
  const again=new K.Game({snapshot:K.validateSnapshot(g.snapshot())}),worker=again.get(u.id)
  for(let i=0;i<1000&&worker.job!=='gather';i++)again.step()
  assert.equal(again.get(home.id).hp,again.stats(again.get(home.id)).max)
  assert.equal(worker.job,'gather')
  assert.equal(worker.target,tree.id)
})

test('The town bell keeps both the repair and the previous task through a save',()=>{
  const {g,u,tree,home}=repairShift(600)
  g.ringBell(0)
  for(let i=0;i<1000&&!u.inside;i++)g.step()
  assert.ok(u.inside)
  const again=new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
  again.ringBell(0)
  const worker=again.get(u.id)
  assert.equal(worker.job,'repair')
  for(let i=0;i<1000&&worker.job!=='gather';i++)again.step()
  assert.equal(again.get(home.id).hp,again.stats(again.get(home.id)).max)
  assert.equal(worker.job,'gather')
  assert.equal(worker.target,tree.id)
})

test('A direct halt cancels both the repair and its return trip',()=>{
  const {g,u,home}=repairShift(600)
  assert.ok(!K.issue(g,0,{action:'halt',ids:[u.id]}).error)
  for(let i=0;i<100;i++)g.step()
  assert.equal(u.job,'idle')
  assert.equal(u.buildReturn,undefined)
  assert.equal(g.stats(home).max-home.hp,50)
})

test('A completed tower behind walls does not pull an unreachable worker off a task for repairs',()=>{
  const {g,enclose,plot,inside,outside}=village()
  enclose()
  const tower=g.addBuilding('tower',0,plot,true)
  g.rebuild()
  tower.hp-=50
  g.send(outside,g.home())
  const repair=(...crew)=>K.issue(g,0,{action:'construct',ids:crew.map(u=>u.id),target:tower.id,resumeWork:true,assist:true})
  assert.ok(repair(outside).error)
  assert.equal(outside.job,'walk')
  assert.ok(!repair(outside,inside).error)
  assert.equal(inside.job,'repair')
  assert.equal(outside.job,'walk')
})
