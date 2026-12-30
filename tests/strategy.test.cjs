'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),K=require('../tools/runtime.cjs')
const field=(opts={})=>new K.Game({map:'river',seed:123,procedural:true,humans:[0,1],fog:false,size:'small',startAge:4,
  stocks:'rich',housing:25,limit:200,victory:'conquest',personas:['vanguard','steward'],...opts})
const run=(g,s)=>{g.begin();for(let i=0;i<s/K.STEP;i++)g.step()}
test('9.5 · six distinct councils, prior saves keep their specialist',()=>{
  const g=field({map:'archipelago'}),t=g.teams[1],openings=new Set()
  assert.equal(K.captainKeys.length,6)
  for(const role of K.captainKeys){
    t.ai.persona=role
    const policy=g.mandate(1)
    openings.add(policy.early.join(','))
    assert.ok(policy.early.every(k=>K.buildings[k]))
    if(role==='merchant')assert.equal(policy.merchants,7)
  }
  assert.equal(openings.size,6)
  t.ai.persona='steward';t.ai.style='antiHorse'
  const mix={spear:.1,skirm:.1}
  g.adjustRanks(t,mix)
  assert.ok(mix.spear>mix.skirm)
  const legacy=field({captains:false,humans:[0],personas:['random','horse']})
  const snap=K.validateSnapshot(legacy.snapshot())
  assert.equal(snap.settings.captains,undefined)
  const old=new K.Game({snapshot:snap}),rec=new K.Recorder(old)
  assert.equal(old.teams[1].ai.persona,'horse')
  assert.ok(!K.issue(old,0,{action:'adoptCaptains'}).error)
  assert.ok(old.settings.captains)
  run(old,2)
  const tape=new K.Replay(rec.export(old));tape.seek(old.tick);assert.ok(tape.verified)
  assert.ok(K.issue(field({captains:false}),1,{action:'adoptCaptains'}).error)
})
test('9.5 · two destroyed expeditions change the bridge, a success clears the loss streak',()=>{
  const g=field(),t=g.teams[1],home=g.home(0),rendezvous=g.people(1,'villager')[0],paths=[]
  for(let n=0;n<3;n++){
    const crew=Array.from({length:5},()=>g.addUnit('guard',1,rendezvous))
    g.recordVoyage(t,crew,home)
    paths.push(g.nextApproach(t,crew,home))
    if(n<2)for(const u of crew)u.hp=0
    else{
      const a=t.ai.counsel
      assert.equal(a.setbacks,2)
      assert.equal(g.mandate(1).early[0],'workshop')
      assert.equal(t.stats.repelled,2)
      assert.equal(t.stats.rerouted,1)
      assert.ok(K.dist(paths[0],paths[2])>250)
      assert.deepEqual(paths[0],paths[1])
      g.battleReport(crew[1],home,home.hp)
      assert.equal(t.stats.razed,1)
      assert.equal(g.teams[0].stats.ruins,1)
      a.expedition.start=g.clock-50
    }
    g.reviewWave(t,t.ai.counsel)
  }
  assert.equal(t.ai.counsel.setbacks,0)
  assert.equal(t.stats.successful,1)
})
test('9.5 · expedition records tolerate an old route but reject corrupt unit lists or counters',()=>{
  const g=field(),t=g.teams[1]
  g.recordVoyage(t,g.army(1),g.home())
  const s=g.snapshot()
  K.validateSnapshot(s)
  const old=structuredClone(s)
  old.teams[1].ai.counsel.expedition.force=[null]
  assert.throws(()=>K.validateSnapshot(old))
  s.teams[1].stats.repelled=-2
  assert.throws(()=>K.validateSnapshot(s))
})
test('9.5 · formation bonuses depend on a living partner, do not stack and affect all 11 houses',()=>{
  for(let i=0;i<K.nations.length;i++){
    const g=field({map:'plains',civilizations:[i,0]})
    const type=g.nation(0).special,[partner,stat,n]=K.formationPartner(type)
    const p={x:g.W/2,y:g.H/2},u=g.addUnit(type,0,p),base=g.stats(u)[stat]
    g.addUnit(partner,1,p)
    assert.equal(g.stats(u)[stat],base,type)
    const a=g.addUnit(partner,0,p),b=g.addUnit(partner,0,p)
    assert.equal(g.stats(u)[stat],base+n,type)
    a.inside=1;b.hp=0
    assert.equal(g.stats(u)[stat],base,type)
    delete a.inside;a.x+=151
    assert.equal(g.stats(u)[stat],base,type)
  }
})
test('9.5 · the forecast explains missing training, housing and depleted reserves without billing twice',()=>{
  const g=field(),t=g.teams[0]
  const m={...K.newMuster(),active:true,counts:{guard:60}}
  t.resources.food=280;m.reserve.food=260
  assert.ok(g.setMuster(0,m))
  assert.ok(g.outlook().missing.includes('barracks'))
  const b=g.addBuilding('barracks',0,{x:g.W/2,y:g.H/2},true)
  const r=g.outlook()
  assert.ok(r.homes>0)
  assert.ok(r.unpaid.some(x=>x.k==='food'))
  assert.equal(r.owed.food,g.priceFor('guard',0).cost.food*60)
  g.musterStep(t);assert.equal(b.queue.length,0)
  m.reserve.food=0;g.setMuster(0,m);g.musterStep(t)
  assert.ok(b.queue[0].muster)
  assert.equal(g.outlook().shortage,59)
  assert.equal(g.outlook().owed.food,g.priceFor('guard',0).cost.food*59)
  const stock=t.resources.food
  m.reserve.food=stock-50;g.setMuster(0,m)
  t.balance[0][5]=stock+100
  g.tick=Math.round(30/K.STEP);g.clock=g.tick*K.STEP
  const flow=g.outlook().goods[0]
  assert.equal(flow.buffer,15)
  assert.ok(flow.soon)
  assert.equal(t.resources.food,stock)
})
test('9.5 · a direct hit counts one friendly loss and one enemy kill',()=>{
  const g=field(),p=g.people(1,'villager')[0],a=g.addUnit('guard',0,p)
  p.hp=1
  g.damage(a,p)
  assert.equal(g.teams[1].stats.casualties,1)
  assert.equal(g.teams[0].stats.defeated,1)
  g.battleReport(a,p,6)
  assert.equal(g.teams[0].stats.defeated,1)
})

test('9.5 · the Admiral re-embarks a surviving beachhead instead of filling the population cap on a cleared island',()=>{
  const g=field({map:'archipelago',mode:'triple',seed:44070,humans:[0],fog:true,startAge:3,limit:110,
    difficulty:'hard',personas:['random','pilot','merchant'],victory:'standard'})
  const r=new K.Recorder(g),third=g.islandHere(g.home(2)),boats=new Set(),survivors=new Set()
  g.begin()
  for(let frame=0;frame<18000&&!g.result;frame++){
    g.step();g.events.length=0
    if(frame%20===0){
      for(const u of g.army(1))if(u.raiding&&g.islandHere(u)===third)survivors.add(u.id)
      if(g.teams[2].out)for(const boat of g.people(1,'ferry'))if(boat.passengers?.some(u=>survivors.has(u.id)))boats.add(boat.id)
    }
    if(frame%3000===0)K.validateSnapshot(g.snapshot())
  }
  assert.ok(survivors.size>0)
  assert.ok(boats.size>0)
  assert.equal(g.result?.winner,1)
  const tape=new K.Replay(r.export(g));tape.seek(g.tick);assert.ok(tape.verified)
})
