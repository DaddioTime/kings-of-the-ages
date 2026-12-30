'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),K=require('../tools/runtime.cjs')
const field=(opts={})=>new K.Game({map:'river',mode:'duel',size:'small',seed:44070,procedural:true,humans:[0,1],
  fog:false,weather:'clear',startAge:4,stocks:'rich',housing:25,limit:200,peace:0,victory:'conquest',relicMode:'off',...opts})
const play=(g,seconds)=>{g.begin();for(let i=0;i<Math.round(seconds/K.STEP);i++)g.step()}
function court(opts={}){
  const g=field(opts)
  const centre=K.snap('wall',{x:1310,y:910}),{u,v}=K.grid(centre),p=(i,j)=>K.project(u+i,v+j)
  g.nodes=g.nodes.filter(n=>K.dist2(n,centre)>505**2);g.fauna=g.nodes.filter(n=>K.wild(n.type))
  const run=g.nextId,wall=(i,j,axis=0)=>Object.assign(g.addBuilding(i===0&&j===-4?'gate':'wall',0,p(i,j),true),{axis,wallRun:run})
  for(let i=-4;i<=4;i++){wall(i,-4);wall(i,4);if(Math.abs(i)<4){wall(-4,i,1);wall(4,i,1)}}
  const workers=g.people(0,'villager')
  workers.forEach((o,i)=>{g.setJob(o,'idle');Object.assign(o,p(i%3-1,Math.floor(i/3)))})
  g.nav.resources();g.rebuild();g.refreshObjectives()
  const gate=g.barrierAt(0,p(0,-4)),a=p(0,0),b=p(0,-8)
  const linked=(id=1)=>g.nav.districtOf(a,id)===g.nav.districtOf(b,id)
  return {g,p,a,b,gate,workers,linked}
}
test('9.7 · door is never flagged until a real loss, old lock retained and one atomic charge',()=>{
  const {g,gate,linked}=court()
  assert.equal(linked(),false);assert.equal(linked(0),true);assert.deepEqual(g.breaches(),[])
  g.toggleGate(gate);gate.hp=0;g.cleanup()
  assert.equal(linked(),true)
  const [hole]=g.breaches();assert.ok(hole?.path.length)
  const before=K.worldStamp(g.snapshot()),q=g.sealQuote(0,hole)
  assert.ok(!q.error,q.error);assert.equal(q.tiles[0].type,'gate')
  assert.equal(K.worldStamp(g.snapshot()),before)
  const cmd={action:'sealCut',serial:q.serial,point:{x:hole.x,y:hole.y}}
  assert.ok(K.issue(g,1,cmd).error)
  assert.ok(K.issue(g,0,{...cmd,serial:q.serial+1}).error)
  assert.equal(K.worldStamp(g.snapshot()),before)
  const recorder=new K.Recorder(g)
  const stock={...g.teams[0].resources}
  const r=K.issue(g,0,cmd)
  assert.ok(!r.error,r.error);assert.equal(r.b.locked,true)
  for(const [k,n] of Object.entries(q.cost))assert.equal(g.teams[0].resources[k],stock[k]-n)
  assert.ok(K.issue(g,0,cmd).error)
  assert.equal(linked(),false);assert.equal(g.breaches().length,0)
  play(g,25)
  assert.equal(r.b.done,true);assert.equal(linked(0),false)
  assert.equal(g.teams[0].cuts.length,0)
  K.issue(g,0,{action:'gate',target:r.b.id});assert.equal(linked(0),true);assert.equal(linked(),false)
  K.issue(g,0,{action:'gate',target:r.b.id})
  const tape=K.checkTape(recorder.export(g)),rep=new K.Replay(tape)
  rep.seek(tape.end)
  assert.ok(rep.verified)
})
test('9.7 · consecutive breaches, price preview, enemy access, no workers and a fragmented elbow',()=>{
  for(const slots of [[[2,4],[1,4],[0,4]],[[4,4]],[[4,1],[4,2]]]){
    const {g,p,workers,linked}=court()
    for(const [i,j] of slots)g.barrierAt(0,p(i,j)).hp=0
    g.cleanup()
    assert.equal(linked(),true)
    const snap=K.validateSnapshot(g.snapshot()),clone=new K.Game({snapshot:snap})
    assert.deepEqual(g.breaches(),clone.breaches())
    const [hole]=g.breaches()
    assert.ok(hole)
    const q=g.sealQuote(0,hole)
    assert.ok(!q.error,q.error)
    assert.equal(q.cost.stone,slots.length*7)
    workers.forEach(u=>g.setJob(u,'walk'))
    assert.match(g.sealQuote(0,hole).error,/Siedler/)
    workers.forEach(u=>g.setJob(u,'idle'))
    const old=g.teams[0].resources.stone
    g.teams[0].resources.stone=0
    const cmd={action:'sealCut',serial:q.serial,point:hole}
    assert.ok(K.issue(g,0,cmd).error)
    g.teams[0].resources.stone=old
    const result=K.issue(g,0,cmd)
    assert.ok(!result.error,result.error)
    play(g,40)
    assert.ok(result.sites.every(b=>b.done));assert.equal(linked(),false)
  }
})
test('9.7 · optional maintenance uses idle workers only, reserves wood and stops in danger',()=>{
  const {g,p,gate,workers}=court()
  gate.hp-=200
  const stock=g.teams[0].resources
  play(g,1)
  assert.equal(workers.some(u=>u.mending),false)
  assert.equal(g.wallDamage(0)[0].id,gate.id)
  K.issue(g,0,{action:'mendPolicy',choice:1})
  const old=stock.wood
  stock.wood=10;play(g,1);assert.equal(workers.some(u=>u.mending),false)
  stock.wood=old
  g.setJob(workers[0],'walk');workers[0].order=p(2,1)
  g.patrolStep(g.teams[0])
  const u=workers.find(u=>u.mending)
  assert.ok(u);assert.notEqual(u.id,workers[0].id)
  const enemy=g.addUnit('guard',1,p(0,-6))
  play(g,.35)
  assert.ok(!u.mending)
  enemy.hp=0;g.cleanup()
  K.issue(g,0,{action:'mendPolicy',choice:0})
  assert.equal(g.teams[0].autoMend,false)
  K.issue(g,0,{action:'mendPolicy',choice:1})
  play(g,25)
  assert.equal(gate.hp,g.stats(gate).max)
  assert.ok(stock.wood<old&&stock.wood>=10)
})
test('9.7 · outpost grants long sight without weapons and a legacy game does not gain buildings',()=>{
  const {g,p}=court({fog:true})
  assert.ok(!g.canBuild(0,'outpost'))
  const b=g.addBuilding('outpost',0,p(0,0),true)
  assert.ok(!g.stats(b).attack)
  g.vision.update();assert.ok(g.visible(p(17,0),0))
  const old=field({captains:false})
  assert.ok(old.canBuild(0,'outpost'));assert.ok(!old.settings.edition)
  assert.deepEqual(old.breaches(),[])
})
