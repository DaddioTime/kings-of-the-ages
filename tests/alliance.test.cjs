'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),K=require('../tools/runtime.cjs')
const play=(g,n)=>{g.begin();for(let i=0;i<n&&!g.result;i++)g.step()}
const start=(options={})=>new K.Game({map:'river',size:'small',mode:'teams',seed:44070,procedural:true,fog:false,humans:[0,1,2,3],stocks:'rich',housing:25,limit:200,peace:0,victory:'ruins',startAge:4,relicMode:'off',...options})
const enter=g=>g.valley.sanctuaries.map((p,i)=>g.addUnit('guard',i===1?2:0,p))
test('10.0 · three reachable public sites on every standard landscape and in the editor',()=>{
  for(const map of K.landscapes){
    const g=start({map}),sites=g.valley.sanctuaries
    assert.equal(sites.length,3)
    for(const p of sites){
      assert.ok(g.terrain.land(p.x,p.y)&&g.nav.free(p.x,p.y))
      assert.ok(g.teams.some(t=>g.nav.districtOf(p,t.id)===g.nav.districtOf(g.people(t.id,'villager')[0],t.id)))
      assert.ok(g.canBuild(0,'tower',p,false,true))
    }
    assert.ok(sites.every(p=>sites.every(o=>o===p||K.dist2(p,o)>=300**2)))
    if(map==='archipelago')assert.ok(new Set(sites.map(p=>g.islandHere(p))).size>1)
    K.validateSnapshot(g.snapshot())
  }
  const draft=K.createDraft({size:'small'})
  draft.goal='ruins'
  const a=K.createScenario(draft,0,true),b=K.createScenario(draft)
  assert.deepEqual(a.valley.sanctuaries,b.valley.sanctuaries)
  K.validateSnapshot(b.snapshot())
})
test('10.0 · three sites count allied colours together, change hands, restart after a challenge and win after 300 seconds',()=>{
  const g=start(),sites=g.valley.sanctuaries,company=enter(g)
  g.rebuild();play(g,1)
  assert.equal(g.securedRuins(2),3);assert.deepEqual(sites.map(p=>p.owner),[0,2,0])
  const deadline=g.timers[0].until
  assert.equal(deadline-g.clock,300)
  Object.assign(company[0],{x:g.home(0).x,y:g.home(0).y})
  g.addUnit('scout',2,sites[0]);g.rebuild();play(g,4)
  assert.equal(g.timers[0].until,deadline);assert.equal(sites[0].owner,2)
  const enemy=g.addUnit('guard',1,sites[2])
  g.rebuild();play(g,1)
  assert.ok(sites[2].contested);assert.equal(g.timers.length,0)
  company[2].hp=0;g.cleanup();play(g,2)
  assert.equal(sites[2].owner,1);assert.equal(g.securedRuins(),2)
  enemy.hp=0;g.cleanup();play(g,1)
  assert.equal(sites[2].owner,1)
  g.addUnit('guard',0,sites[2]);g.rebuild();play(g,1)
  assert.ok(g.timers[0].until>deadline)
  const last=g.timers[0].until,r=new K.Recorder(g)
  play(g,400)
  const loaded=new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
  assert.equal(loaded.timers[0].until,last)
  play(g,5599);assert.ok(!g.result)
  play(g,1);play(loaded,5600)
  assert.deepEqual(g.result,{winner:0,reason:'ruins'})
  assert.deepEqual(loaded.result,g.result)
  assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(loaded.snapshot()))
  const tape=K.checkTape(r.export(g)),reader=new K.Replay(tape)
  reader.seek(tape.end);assert.ok(reader.verified)
})
test('10.0 · no progress during a truce, on a contested site or with falsified ruins in a file',()=>{
  const g=start({peace:10}),us=enter(g)
  g.rebuild();play(g,15);assert.equal(g.timers.length,0)
  g.settings.peace=0;g.refreshObjectives();assert.equal(g.timers.length,1)
  for(const alter of [
    s=>s.valley.sanctuaries.pop(),
    s=>s.valley.sanctuaries[0].owner=9,
    s=>s.valley.sanctuaries[0].x=NaN,
    s=>s.timers[0].until+=2,
    s=>s.timers[0].key='w0',
    s=>s.settings.victory='hill'
  ]){
    const bad=g.snapshot();alter(bad);assert.throws(()=>K.validateSnapshot(bad))
  }
  const old=g.valley.sanctuaries[0]
  us[0].hp=0;g.cleanup()
  assert.equal(old.owner,0)
  g.teams[2].out=true;g.refreshObjectives();assert.equal(g.timers.length,0)
})
test('10.0 · castle allies share basic troops, never elite research, duplicate peoples or a former alliance',()=>{
  const g=start({victory:'conquest',open:true}),b=g.addBuilding('castle',0,g.home(),true)
  const peer=g.nation(2),enemy=g.nation(1)
  assert.ok(g.allySpecial(0,peer.special))
  assert.ok(g.training(b).includes(peer.special))
  assert.ok(!g.training(b).includes(enemy.special))
  assert.ok(g.canQueue(b,peer.elite))
  assert.equal(g.enqueue(b,peer.special),'')
  const before=g.teams[0].resources.gold
  g.relations[0][2]=g.relations[2][0]='neutral'
  assert.ok(g.canQueue(b,peer.special))
  assert.equal(g.teams[0].resources.gold,before)
  assert.equal(b.queue[0].type,peer.special)
  g.relations[0][2]=g.relations[2][0]='ally'
  g.teams[2].out=true
  assert.deepEqual(g.alliedTroops(),[])
  g.teams[2].out=false;g.settings.civilizations[2]=g.settings.civilizations[0]
  assert.deepEqual(g.alliedTroops(),[])
  const legacy=start({victory:'conquest'}).snapshot()
  legacy.settings.edition=99
  const old=new K.Game({snapshot:K.validateSnapshot(legacy)})
  assert.deepEqual(old.alliedTroops(),[])
})
test('10.0 · shared room seats are distinct from shared authority, legacy matches are not promoted',()=>{
  const g=start({shared:true,humans:[0]}),a=K.roomSave(g,1,true)
  assert.equal(a.shared,true);assert.deepEqual(a.places,[0,1]);assert.deepEqual(a.state.humans,[0])
  assert.equal(K.readRoom(a).game.settings.shared,true)
  for(const change of [b=>b.places=[0,2],b=>delete b.shared,b=>b.state.humans.push(1),b=>b.state.settings.edition=99,b=>b.coop=true]){
    const b=structuredClone(a);change(b);assert.throws(()=>K.readRoom(b))
  }
  const teams=start({humans:[0,2]})
  assert.deepEqual(K.readRoom(K.roomSave(teams,1,true)).places,[0,2])
})
