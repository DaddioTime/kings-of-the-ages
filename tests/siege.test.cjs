'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),K=require('../tools/runtime.cjs')
function field(opts={}){
  const g=new K.Game({map:'plains',mode:'duel',size:'small',seed:44070,procedural:true,humans:[0,1],
    fog:false,weather:'clear',startAge:4,stocks:'rich',housing:25,limit:200,peace:0,victory:'conquest',relicMode:'off',...opts})
  g.nodes=g.nodes.filter(n=>K.dist2(n,{x:1710,y:1150})>560**2)
  g.fauna=g.nodes.filter(n=>K.wild(n.type));g.nav.resources()
  for(const t of g.teams)for(const k of K.resources)t.resources[k]=2000
  return g
}
const ticks=(g,n)=>{g.begin();for(let i=0;i<n;i++)g.step()}
const pos=(x,y=1150)=>({x:1500+x,y})
const pause=u=>{u.stance='passive';return u}
test('9.8 · one ground shot opens a real path, saves mid-flight, never damages allies or delivers wood',()=>{
  const g=field(),gun=g.addUnit('onager',0,pos(0)),p=pos(199),foe=pause(g.addUnit('spear',1,pos(222)))
  const friend=pause(g.addUnit('guard',0,pos(236))),before=friend.hp
  const tree=g.create({...p,kind:'node',type:'fir',w:82,r:14,amount:420,team:-1})
  g.nodes.push(tree);g.nav.resources();g.rebuild()
  const stock=g.teams[0].resources.wood
  const start=K.worldStamp(g.snapshot()),command={action:'groundShot',ids:[gun.id],point:p}
  assert.ok(!g.nav.free(p.x,p.y,1))
  assert.ok(K.issue(g,1,command).error)
  assert.ok(K.issue(g,0,{...command,ids:[friend.id]}).error)
  assert.ok(K.issue(g,0,{...command,point:{x:NaN,y:96}}).error)
  assert.equal(start,K.worldStamp(g.snapshot()))
  const r=new K.Recorder(g)
  assert.ok(!K.issue(g,0,command).error)
  ticks(g,4);assert.ok(tree.amount>0)
  const bad=g.snapshot();bad.teams[0].salvos[0].radius=750
  assert.throws(()=>K.validateSnapshot(bad))
  const saved=new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
  ticks(g,14);ticks(saved,14)
  assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(saved.snapshot()))
  assert.equal(tree.amount,0);assert.ok(g.nav.free(p.x,p.y,1))
  assert.equal(g.teams[0].resources.wood,stock);assert.equal(friend.hp,before)
  assert.ok(foe.hp<g.stats(foe).max)
  const tape=K.checkTape(r.export(g)),reread=new K.Replay(tape)
  reread.seek(tape.end);assert.ok(reread.verified)
})
test('9.8 · ground shots respect peace and unexplored land',()=>{
  for(const opts of [{peace:10},{fog:true}]){
    const g=field(opts),u=g.addUnit('onager',0,pos(0))
    assert.ok(K.issue(g,0,{action:'groundShot',point:{x:2650,y:1023},ids:[u.id]}).error)
    assert.equal(u.job,'idle')
  }
})
test('9.8 · scorpion pierces a line once, loses energy and stops at a stone wall',()=>{
  for(const mode of [0,1,2]){
    const g=field(),u=g.addUnit('scorpion',0,pos(0))
    if(mode===1)g.teams[0].learned.push('torsion')
    const line=Array.from({length:6},(_,i)=>pause(g.addUnit('guard',1,pos(mode===2?[38,70,102,196,228,260][i]:44+i*37))))
    if(mode===2){
      const wall=g.addBuilding('wall',1,pos(154),true)
      u.y=wall.y
      for(const o of line)o.y=wall.y
    }
    g.damage(u,line[0])
    ticks(g,12)
    const damage=line.map(o=>g.stats(o).max-o.hp)
    assert.equal(damage.filter(n=>n>0).length,mode===1?6:mode===2?3:4)
    assert.ok(damage[0]>damage[1]&&damage[1]>damage[2])
    assert.ok(!g.teams[0].salvos?.length)
  }
})
test('9.8 · a marksman leads a moving target, but a turn can defeat the prediction',()=>{
  const trial=(tech,turn)=>{
    const g=field(),u=g.addUnit('archer',0,pos(0)),enemy=g.addUnit('knight',1,pos(170))
    if(tech)g.teams[0].learned.push('ballistics')
    g.send(enemy,pos(170,1540));ticks(g,1)
    g.teams[0].salvos=[];u.cool=1
    const before=enemy.hp
    g.damage(u,enemy)
    const shot=g.teams[0].salvos[0]
    assert.equal(shot.y>enemy.y,tech)
    if(turn)g.send(enemy,pos(170,780))
    ticks(g,shot.end-g.tick)
    return before-enemy.hp
  }
  assert.equal(trial(false,false),0)
  assert.ok(trial(true,false)>0)
  assert.equal(trial(true,true),0)
})
test('9.8 · university unlocks all three powder weapons via paid research',()=>{
  const g=field(),uni=g.addBuilding('university',0,pos(100),true),work=g.addBuilding('workshop',0,pos(345),true),range=g.addBuilding('range',0,pos(-170),true)
  for(const msg of [g.canBuild(0,'cannonTower'),g.canQueue(work,'bombard'),g.canQueue(range,'gunner')])assert.match(msg,/Schwarzpulver/)
  const initial=g.teams[0].resources.gold
  assert.ok(!g.enqueue(uni,'powder'));assert.equal(g.teams[0].resources.gold,initial-K.techs.powder.cost.gold)
  ticks(g,600)
  assert.ok(g.learned(0,'powder'))
  assert.ok(!g.canBuild(0,'cannonTower'))
  assert.ok(!g.enqueue(work,'bombard'));assert.ok(!g.enqueue(range,'gunner'))
  K.validateSnapshot(g.snapshot())
  const old=field({captains:false})
  assert.ok(old.canBuild(0,'cannonTower'))
  assert.ok(!old.training({type:'workshop',team:0}).includes('onager'))
})
test('9.8 · the old shipwreck rule now covers standard games, excluding crew and humans',()=>{
  const g=field({victory:'standard',humans:[0]})
  const t=g.teams[1]
  for(const b of g.list(1))b.hp=0
  for(const u of g.people(1))u.hp=0
  const boat=g.addUnit('ferry',1,pos(310))
  g.cleanup()
  g.clock=5;K.plan(g,1);assert.ok(!t.out)
  g.clock=36;K.plan(g,1);assert.ok(t.out)
  assert.ok(!g.teams[0].out)
})
