'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
function start(extra={}){return new K.Game({mode:'duel',map:'archipelago',size:'small',seed:44070,procedural:true,fog:false,humans:[0,1],stocks:'rich',housing:25,limit:200,peace:0,victory:'conquest',startAge:4,relicMode:'off',...extra})}

function advance(g,n,until=()=>false){
  g.begin()
  for(let i=0;i<n&&!until()&&!g.result;i++)g.step()
}
const pos=(g,x=0,y=0)=>({x:g.W/2+x,y:g.H/2+y})
const restore=g=>new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
const command=(g,u,action,o)=>K.issue(g,u.team,{action,ids:[u.id],target:o?.id})
function port(g){
  const worker=g.people(0,'villager')[0]
  const site=g.harborSites(0,pos(g)).find(p=>!g.canBuild(0,'dock',p)&&g.nav.route(worker,p.land,25).length)
  assert.ok(site)
  const b=g.addBuilding('dock',0,site,true);g.rebuild()
  return b
}
for(const map of ['archipelago','river','atolls'])test('9.9 · '+map+' · villagers fish on foot, deposit and resume after a save',()=>{
  const g=start({map}),w=g.people(0,'villager')[0],f=K.nearest(g.fish,w,o=>g.bankSpot(o,0,w))
  assert.ok(f)
  const amount=f.amount
  assert.equal(g.list(0,'dock').length,0)
  assert.ok(K.issue(g,1,{action:'fish',ids:[w.id],target:f.id}).error)
  assert.ok(!command(g,w,'fish',f).error)
  assert.ok(g.terrain.land(w.order.x,w.order.y))
  advance(g,1100,()=>w.carry>0)
  assert.ok(w.carry>0&&w.cargo==='food'&&w.target===f.id)
  assert.equal(f.amount,amount-w.carry)
  assert.ok(g.terrain.land(w.x,w.y))
  const mirror=restore(g)
  advance(g,1100,()=>f.amount<amount-g.carryLimit(0,'food'))
  advance(mirror,g.tick-mirror.tick)
  assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(mirror.snapshot()))
  assert.ok(f.amount<amount-g.carryLimit(0,'food'))
  assert.equal(w.target,f.id)
})
test('9.9 · deep water and pens require fishing boats, the other island has its own bank',()=>{
  const g=start(),w=g.people(0,'villager')[0],w2=g.people(1,'villager')[0]
  const deep=g.fish.find(f=>!g.bankSpot(f)),pen=g.fish.find(f=>g.bankSpot(f,0,w))
  const away=g.fish.find(f=>g.bankSpot(f,1,w2))
  assert.ok(away&&pen&&deep)
  assert.notEqual(pen.id,away.id)
  assert.ok(!g.bankSpot(away,0,w))
  const ship=g.addUnit('fishing',0,deep)
  assert.ok(command(g,w,'fish',deep).error)
  assert.ok(!command(g,ship,'fish',deep).error)
  pen.pen=true;pen.team=0
  assert.ok(command(g,w,'fish',pen).error)
  assert.equal(w.job,'idle')
})
test('9.9 · a fire ship closes to flame range, a blast needs a deliberate hostile order',()=>{
  const g=start(),bomb=g.addUnit('blastShip',0,pos(g)),victim=g.addUnit('fishing',1,pos(g,46))
  const friend=g.addUnit('fishing',0,pos(g,-42)),extra=g.addUnit('fishing',1,pos(g,-78)),far=g.addUnit('fishing',1,pos(g,0,-173))
  const safe=friend.hp,beyond=far.hp
  g.rebuild();advance(g,20)
  assert.ok(bomb.hp>0&&victim.hp===safe)
  assert.ok(K.issue(g,1,{action:'fireBlast',ids:[bomb.id]}).error)
  assert.ok(command(g,friend,'fireBlast').error)
  const r=new K.Recorder(g)
  assert.ok(!command(g,bomb,'fireBlast').error)
  assert.equal(bomb.hp,0);assert.ok(victim.hp<safe&&extra.hp<safe)
  assert.equal(friend.hp,safe);assert.equal(far.hp,beyond)
  advance(g,8)
  const tape=K.checkTape(r.export(g)),player=new K.Replay(tape)
  player.seek(tape.end);assert.ok(player.verified)
  const fire=g.addUnit('fireShip',0,pos(g,0,88)),goal=g.addUnit('fishing',1,pos(g,0,202))
  const before=goal.hp
  g.rebuild();assert.ok(!command(g,fire,'attack',goal).error)
  advance(g,130,()=>goal.hp<before)
  assert.equal(before-goal.hp,Math.max(1,Math.round(g.stats(fire).attack*2-(g.stats(goal).pierce??g.stats(goal).armor))))
})
test('9.9 · blast ships refrain during peace and patrol, can attack at close quarters',()=>{
  for(const peace of [10,0]){
    const g=start({peace}),u=g.addUnit('blastShip',0,pos(g)),o=g.addUnit('ferry',1,pos(g,0,151))
    g.rebuild()
    assert.ok(command(g,u,'fireBlast').error)
    const before=o.hp
    if(peace){
      assert.ok(command(g,u,'attack',o).error)
      Object.assign(u,pos(g,0,119))
      assert.ok(command(g,u,'fireBlast').error)
      assert.ok(u.hp>0&&o.hp===before)
    }else{
      assert.ok(!command(g,u,'attack',o).error)
      advance(g,160,()=>u.hp<=0)
      assert.ok(u.hp<=0&&o.hp<before)
    }
  }
})
test('9.9 · galleons need gunpowder, keep their distance and shell structures',()=>{
  const g=start(),b=port(g)
  assert.ok(g.canQueue(b,'galleon'))
  g.teams[0].learned.push('powder')
  assert.ok(!g.canQueue(b,'galleon'))
  const ship=g.addUnit('galleon',0,pos(g)),o=g.addUnit('ferry',1,pos(g,0,46)),hp=o.hp
  g.rebuild()
  g.hold(ship);g.damage(ship,o);advance(g,10)
  assert.ok(!g.teams[0].salvos?.length&&o.hp===hp)
  assert.ok(!command(g,ship,'attack',o).error)
  advance(g,180,()=>o.hp<hp)
  assert.ok(o.hp<hp&&K.distance(ship,o)>ship.r+o.r+118)
  const shell=g.addUnit('galleon',1,pos(g,0,264)),dockHp=b.hp
  g.damage(shell,b);advance(g,300,()=>b.hp<dockHp)
  assert.ok(dockHp-b.hp>194)
})
test('9.9 · coastal upgrades affect ships only and the new engines can cross on a ferry',()=>{
  const g=start(),b=port(g),boat=g.addUnit('ferry',0,g.anchorage(b)),w=g.people(0,'villager')[0]
  const engines=['onager','scorpion','bombard'].map(type=>g.addUnit(type,0,w))
  g.rebuild()
  const result=K.issue(g,0,{action:'embark',ids:engines.map(u=>u.id),target:boat.id})
  assert.ok(!result.error,result.error)
  advance(g,1800,()=>engines.every(u=>u.inside))
  assert.ok(engines.every(u=>u.inside&&boat.passengers.includes(u)))
  const tower=g.addBuilding('tower',0,w,true),ship=g.addUnit('galley',1,pos(g)),land=g.addUnit('guard',1,w)
  function hit(o){
    const hp=o.hp
    g.damage(tower,o,{power:20,range:180})
    return hp-o.hp
  }
  const sea=hit(ship),foot=hit(land)
  g.teams[0].learned.push('heated')
  assert.equal(hit(ship),sea+20);assert.equal(hit(land),foot)
})
test('9.9 · admirals counter a visible cluster and land-only games do not sell coastal ammunition',()=>{
  const land=start({map:'plains'}),school=land.addBuilding('university',0,land.home(),true)
  assert.ok(land.restricted(0,'heated')&&land.canQueue(school,'heated'))
  const g=start(),b=port(g),water=g.anchorage(b)
  for(const type of ['fishing','galley','ferry'])g.addUnit(type,0,water)
  for(const key of K.resources)g.teams[0].resources[key]=4000
  const fleet=type=>g.people(0,type)
  g.rebuild();g.seaCounters(b,fleet,true)
  assert.ok(!b.queue.length)
  for(const type of ['galley','cutter'])g.addUnit(type,1,water)
  g.rebuild();g.seaCounters(b,fleet,true)
  assert.equal(b.queue[0].type,'blastShip')
})
