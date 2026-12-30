'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')

function valley(){
  const g=new K.Game({map:'plains',seed:1552,procedural:true,humans:[0,1],size:'small',stocks:'rich',
    startAge:4,housing:25,limit:200,victory:'relics',fog:false})
  g.nodes=[];g.nav.resources()
  const p=(x=0,y=0)=>({x:g.W/2+x,y:g.H/2+y*K.ASPECT})
  const r=g.relics[0],u=g.addUnit('healer',0,p())
  Object.assign(r,p())
  const chapel=(x,done=true)=>g.addBuilding('chapel',0,p(x),done)
  const order=(action,target,unit=u)=>{
    const result=K.issue(g,0,{action,target:target.id,ids:unit?[unit.id]:[]})
    assert.ok(!result.error,action+' '+result.error)
  }
  const step=(n=1)=>{g.begin();for(let i=0;i<n;i++)g.step()}
  function start(){
    g.rebuild()
    const record=new K.Recorder(g)
    order('relic',r);step()
    assert.equal(r.carrier,u.id)
    return record
  }
  function finish(record,temple){
    step(420)
    assert.equal(r.temple,temple.id)
    assert.equal(r.carrier,0)
    assert.ok(!u.relic&&!u.waitingForChapel)
    assert.equal(g.storedGold(0).count,1)
    K.validateSnapshot(g.snapshot())
    const replay=new K.Replay(record.export(g))
    replay.seek(g.tick)
    assert.ok(replay.verified)
  }
  return {g,p,r,u,chapel,order,step,start,finish}
}

test('A relic carrier changes destination when the original monastery is lost',()=>{
  const {u,chapel,start,order,step,finish}=valley()
  const near=chapel(310),far=chapel(-490)
  const record=start()
  assert.equal(u.target,near.id)
  order('demolish',near,null)
  step(2)
  assert.equal(u.target,far.id)
  finish(record,far)
})

test('A replacement monastery resumes a stranded delivery, including across a save',()=>{
  const {g,p,u,chapel,start,order,step,finish}=valley()
  const near=chapel(310),next=chapel(-350,false)
  next.progress=.997
  const builder=g.addUnit('villager',0,p(-350+next.r+15))
  const record=start()
  order('demolish',near,null)
  step(2)
  assert.ok(u.waitingForChapel)
  const h=new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
  const result=K.issue(h,0,{action:'construct',ids:[builder.id],target:next.id})
  assert.ok(!result.error)
  for(let i=0;i<420;i++)h.step()
  assert.equal(h.relics[0].temple,next.id)
  order('construct',next,builder)
  finish(record,next)
})

test('Automatic delivery uses a reachable monastery when a closer one is behind a wall',()=>{
  const {g,p,u,chapel,start,finish}=valley()
  const near=chapel(305),far=chapel(-505)
  for(let j=-27;j<=27;j++)g.addBuilding('wall',1,p(115,j*56),true)
  const record=start()
  assert.ok(!g.nav.canWork(u,near))
  assert.equal(u.target,far.id)
  finish(record,far)
})

function lockedPassage(){
  const world=valley(),{g,p,u,chapel,start}=world
  const temple=chapel(420),gates=[]
  for(let j=-27;j<=27;j++){
    const door=Math.abs(j)<=2
    const b=g.addBuilding(door?'gate':'wall',0,p(160,j*56),true)
    if(door){b.locked=true;gates.push(b)}
  }
  // Navigation revisions are local caches and can be different on load.
  g.rebuild()
  g.rebuild()
  const record=start()
  assert.ok(!g.nav.canWork(u,temple))
  assert.ok(u.waitingForChapel)
  return {...world,record,temple,gates}
}

test('A carrier resumes when gates reopen and replays across a save with fresh navigation',()=>{
  const {g,u,order,step,temple,record,gates,finish}=lockedPassage()
  const h=new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
  step(30)
  for(let i=0;i<30;i++)h.step()
  assert.equal(K.worldStamp(h.snapshot()),K.worldStamp(g.snapshot()))
  for(const gate of gates)order('gate',gate,null)
  assert.ok(g.nav.canWork(u,temple))
  finish(record,temple)
})

test('A deliberate halt while waiting for a monastery is respected when the route opens',()=>{
  const {g,u,r,order,step,temple,gates}=lockedPassage()
  assert.ok(!K.issue(g,0,{action:'halt',ids:[u.id]}).error)
  for(const gate of gates)order('gate',gate,null)
  assert.ok(g.nav.canWork(u,temple))
  step(120)
  assert.equal(u.job,'idle')
  assert.equal(r.carrier,u.id)
  assert.ok(!u.waitingForChapel)
})
