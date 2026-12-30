'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs'),woodline=require('../tools/woodline.cjs')
const play=(g,ticks)=>{g.begin();for(let j=0;j<ticks&&!g.result;j++){g.step();g.events.length=0}}
const start=(opts={})=>new K.Game({map:'plains',seed:44070,fog:false,mode:'duel',startAge:3,limit:200,stocks:'rich',humans:[0,1],housing:25,...opts})
const order=(g,action,opts={},id=0)=>{
  const answer=K.issue(g,id,{action,...opts})
  assert.ok(!answer.error,action+' · '+answer.error)
  return answer
}
const clear=()=>{
  const g=start({relicMode:'off'}),p=K.project(0,0)
  for(const name of ['nodes','decor','fauna','relics','posts']){
    g[name]=g[name].filter(o=>K.dist(o,p)>550)
  }
  for(const u of g.people(0,'villager'))Object.assign(u,K.project(-6,0))
  g.byId=new Map([...g.units,...g.structures,...g.nodes,...g.relics,...g.posts,...g.fish].map(o=>[o.id,o]))
  g.nav=new K.Navigation(g);g.rebuild()
  return g
}
const verifyReplay=(r,g)=>{
  K.validateSnapshot(g.snapshot())
  const file=r.export(g),reader=new K.Replay(K.checkTape(file))
  reader.seek(file.end);assert.ok(reader.verified)
}
test('10.1 · new default, distinct single, three, five or seven relics and uninterrupted allied holding',()=>{
  assert.equal(start().settings.discoveries,false)
  assert.ok(start({discoveries:true}).valley.landmarks?.length)
  const single=start({victory:'single',relicTotal:7})
  assert.equal(single.relics.length,1)
  assert.equal(start({victory:'conquest',relicMode:'off',relicTotal:5}).relics.length,0)
  for(const n of [3,5,7]){
    const g=start({mode:'teams',victory:'relics',relicTotal:n,peace:0,humans:[0,1,2,3]})
    assert.equal(g.relics.length,n)
    assert.equal(new Set(g.relics.map(p=>K.tileAt(p))).size,n)
    assert.equal(new K.Game({snapshot:K.validateSnapshot(g.snapshot())}).settings.relicTotal,n)
    const churches=[0,2].map(id=>g.addBuilding('chapel',id,g.home(id),true))
    for(const [i,r] of g.relics.entries()){
      g.refreshObjectives()
      assert.equal(g.timers.length,0)
      r.temple=churches[i%2].id
    }
    g.refreshObjectives();assert.equal(g.timers.length,1)
    const expiry=g.timers[0].until
    g.relics.at(-1).temple=0
    g.refreshObjectives();assert.equal(g.timers.length,0)
    play(g,40)
    g.relics.at(-1).temple=churches[1].id
    g.refreshObjectives();assert.ok(g.timers[0].until>expiry)
  }
})

test('10.1 · every map and realm size has the right automatic relic count on reachable land',()=>{
  const modes=Object.keys(K.modes)
  const n=Math.max(modes.length,K.landscapes.length)
  for(let i=0;i<n;i++){
    const mode=modes[i%modes.length],map=K.landscapes[i%K.landscapes.length]
    const g=new K.Game({mode,map,procedural:true,size:'small',victory:'relics',fog:true,seed:44070+i})
    const count=g.teams.length<4?3:g.teams.length<6?5:7
    assert.equal(g.relics.length,count,map)
    assert.equal(new Set(g.relics.map(r=>K.tileAt(r))).size,count,map)
    for(const r of g.relics){
      assert.ok(g.terrain.land(r.x,r.y)&&g.nav.free(r.x,r.y),map)
      assert.ok(g.teams.some(t=>{
        const district=g.nav.districtOf(r,t.id)
        return district>=0&&district===g.nav.districtOf(g.people(t.id,'villager')[0],t.id)
      }),map)
    }
  }
})

test('10.1 · guard and general reinforcement spend once and leave the food reserve intact',()=>{
  const g=clear(),t=g.teams[0],post=K.project(0,0),u=g.addUnit('guard',0,post)
  const barracks=[-4.5,4.5].map(x=>g.addBuilding('barracks',0,K.project(x,3.5),true))
  g.rebuild()
  order(g,'villageGuard',{choice:1,ids:[u.id]})
  const target=g.musterCounts(0).live.guard,cost=g.priceFor('guard',0).cost.food
  const reserve={...K.newMuster().reserve,food:120}
  order(g,'muster',{muster:{...K.newMuster(),reserve,counts:{guard:target},active:true}})
  t.resources.food=reserve.food+cost-1
  u.hp=0;g.cleanup()
  const training=()=>barracks.flatMap(b=>b.queue)
  const step=()=>{g.guardStep(t);g.musterStep(t)}
  step();assert.equal(training().length,0)
  t.resources.food++
  step();assert.equal(t.resources.food,reserve.food)
  assert.equal(training().length,1)
  assert.ok(training()[0].guardPost)
  t.resources.food+=1000
  step();assert.equal(training().length,1)
  const saved=new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
  const r=new K.Recorder(saved)
  play(saved,420)
  assert.equal(saved.guardRoster(0).living.length,1)
  assert.equal(saved.musterCounts(0).live.guard,target)
  assert.equal(saved.musterCounts(0).queued.guard||0,0)
  verifyReplay(r,saved)
})

test('10.1 · a shared 375 wood budget, paid sites obey priority and work resumes after income',()=>{
  for(const priority of ['farm','house']){
    const g=clear(),t=g.teams[0]
    g.addBuilding('mill',0,K.project(-8,5),true)
    g.rebuild()
    t.resources.wood=375
    const lots=['farm','house'].flatMap((type,k)=>Array.from({length:5},(_,i)=>({type,u:i*3-6+(k?0:.5),v:k?3:-2.5})))
    assert.equal(order(g,'quarter',{lots,point:K.project(0,0),choice:0}).n,10)
    order(g,'planPriority',{type:priority})
    const {short,ready}=g.plannedBudget(0)
    assert.deepEqual(short,{wood:50})
    assert.deepEqual(ready,priority==='house'?{house:5,farm:4}:{farm:5,house:3})
    order(g,'planWork',{choice:1,assist:true})
    assert.equal(g.planWood(0,priority==='farm'?'house':'farm'),priority==='farm'?75:250)
    order(g,'planWork',{choice:0})
    assert.equal(g.planWood(0,'farm'),375)
    order(g,'planWork',{choice:1,assist:true})
    for(let n=0;n<10;n++)g.addUnit('villager',0,K.project(n-5,1))
    const types=[]
    for(let i=0;i<10;i++){
      const count=g.structures.length
      g.planStep(t)
      if(g.structures.length>count)types.push(g.structures.at(-1).type)
    }
    assert.deepEqual(types.slice(0,5),Array(5).fill(priority))
    assert.equal(t.resources.wood,priority==='house'?10:0)
    t.resources.wood+=50
    g.planStep(t);g.planStep(t)
    assert.equal(t.layout.items.length,0)
    assert.equal(t.resources.wood,0)
  }
})
test('10.1 · a partial farm reserve never appears as spendable wood for a house',()=>{
  const g=clear(),t=g.teams[0]
  g.addBuilding('mill',0,K.project(-8,5),true)
  g.rebuild()
  const lots=[{type:'house',u:2,v:3},{type:'farm',u:.5,v:-2.5}]
  order(g,'quarter',{lots,point:K.project(0,0),choice:0})
  order(g,'planPriority',{type:'farm'})
  t.resources.wood=40
  assert.deepEqual(g.plannedBudget(0).ready,{})
  order(g,'planWork',{choice:1,assist:true})
  g.planStep(t)
  assert.equal(t.layout.items.length,2)
  assert.equal(g.planWood(0,'house'),0)
  assert.equal(g.plannedBudget(0).unfunded.size,2)
  t.resources.wood+=20
  assert.deepEqual(g.plannedBudget(0).ready,{farm:1})
  g.planStep(t)
  assert.deepEqual(t.layout.items.map(p=>p.type),['house'])
  assert.equal(t.resources.wood,0)
  t.resources.wood=25
  assert.deepEqual(g.plannedBudget(0).ready,{house:1})
  g.planStep(t)
  assert.equal(t.layout.items.length,0)
})

test('10.1 · five towers behind a continuous wall stay with the selected woodcutter in both directions',()=>{
  for(const axis of [0,1])for(const direction of [-1,1]){
    const g=clear(),t=g.teams[0],[u,v,w]=g.people(0,'villager')
    const at=(a,b)=>axis?K.project(b+.5,a+.5):K.project(a+.5,b+.5)
    const blocks=[]
    for(let i=-9;i<=9;i++)blocks.push(Object.assign(g.addBuilding('wall',0,at(i,0),true),{axis}))
    t.resources.wood=600;t.resources.stone=600
    Object.assign(u,at(-5*direction,4));Object.assign(v,at(-5,6));Object.assign(w,at(5,6))
    g.nav=new K.Navigation(g);g.rebuild()
    const tree=K.nearest(g.nodes,u,n=>K.goods[n.type]==='wood'&&g.nav.canWork(u,n))
    assert.ok(tree)
    order(g,'harvest',{ids:[u.id],target:tree.id})
    const towers=[]
    for(let i=-2;i<=2;i++){
      const p=at(i*direction,1)
      assert.equal(g.canBuild(0,'tower',p),'')
      const result=order(g,'build',{type:'tower',point:p,ids:[u.id],resumeWork:true,assist:true,append:towers.length>0})
      assert.deepEqual(result.builders,[u.id])
      towers.push(result.b)
      assert.deepEqual([u.target,...u.sites],towers.map(b=>b.id))
    }
    assert.equal(u.buildReturn.target,tree.id)
    g.begin()
    let all=false
    for(let i=0;i<20*240&&!all;i++){
      g.step()
      if(!towers.every(b=>b.done))assert.ok(K.grid(u)[axis?'u':'v']>0,'worker must remain behind the wall')
      assert.ok(v.job!=='build'&&w.job!=='build')
      all=towers.every(b=>b.done)&&u.target===tree.id&&u.job==='gather'
    }
    assert.ok(all,[direction,g.clock,u.job,u.target,towers.map(b=>b.done)].join('/'))
    assert.ok(towers.every(b=>b.done&&b.hp===g.stats(b).max))
    assert.ok(blocks.every(b=>b.hp===g.stats(b).max))
    assert.equal(t.resources.wood,600-5*g.buildSpec(0,'tower').cost.wood)
    assert.equal(t.resources.stone,600-5*g.buildSpec(0,'tower').cost.stone)
    K.validateSnapshot(g.snapshot())
  }
})

test('10.1 · all five reusable quarters rotate without overlap and a blocked preview never spends',()=>{
  const g=clear(),point=K.project(0,0),templates=K.quarterSets(g,0)
  for(const [key,a] of Object.entries(templates)){
    assert.ok(K.validQuarter(a),key)
    for(let choice=0;choice<4;choice++){
      const plan=g.quarterPreview(0,a,point,choice)
      assert.equal(plan.tiles.length,a.length,key+' · '+plan.reason)
      assert.ok(K.validQuarter(K.savedQuarter(plan.tiles)))
    }
  }
  const r=new K.Recorder(g),lots=templates.border
  order(g,'quarter',{lots,point,choice:1})
  const stock=g.teams[0].resources.wood
  for(const items of [lots,[],[{type:'house',u:'1',v:null}],[{type:'castle',u:Infinity,v:0}],Array(121).fill(lots[0]),[{type:'constructor',u:0,v:0}]]){
    assert.ok(K.issue(g,0,{action:'quarter',lots:items,point,choice:1}).error)
  }
  assert.equal(g.teams[0].resources.wood,stock)
  order(g,'planWork',{choice:1,assist:true})
  play(g,110);verifyReplay(r,g)
})
test('10.1 · the village guard is independent of F, replaces losses once and accounts for reserves',()=>{
  const g=clear(),post=K.project(0,0),u=g.addUnit('guard',0,post),t=g.teams[0]
  const b=g.addBuilding('barracks',0,K.project(4.5,3.5),true)
  g.rebuild()
  assert.ok(K.issue(g,1,{action:'villageGuard',choice:1,ids:[u.id]}).error)
  order(g,'villageGuard',{choice:1,ids:[u.id]})
  assert.ok(!g.fieldArmy().includes(u))
  assert.equal(u.guardPost,1)
  g.guardStep(t);assert.equal(b.queue.length,0)
  const before=t.resources.food
  u.hp=0;g.cleanup()
  g.guardStep(t);g.guardStep(t)
  assert.equal(b.queue.length,1)
  assert.equal(t.resources.food,before-g.priceFor('guard',0).cost.food)
  assert.equal(b.queue[0].guardPost,1)
  const r=new K.Recorder(g)
  play(g,360)
  const guard=g.army(0).find(u=>u.guardPost)
  assert.ok(guard)
  assert.equal(b.queue.length,0)
  order(g,'villageGuard',{choice:0})
  assert.ok(g.fieldArmy().includes(guard))
  verifyReplay(r,g)
})
test('10.1 · mobilised guards carry out a temporary order and return while the field army stays',()=>{
  const g=clear(),post=K.project(0,0),defender=g.addUnit('guard',0,post),soldier=g.addUnit('guard',0,K.project(0,1))
  g.rebuild()
  order(g,'villageGuard',{choice:1,ids:[defender.id],point:post})
  const dest=K.project(5,0),r=new K.Recorder(g)
  order(g,'move',{ids:[defender.id,soldier.id],point:dest})
  let arrived=false
  for(let step=0;step<440;step++){
    play(g,1)
    if(K.dist(defender,dest)<54)arrived=true
  }
  assert.ok(arrived,'A manual march must not be cancelled by the guard post')
  assert.equal(defender.guardPost,1)
  assert.ok(K.dist(defender,post)<105)
  assert.ok(K.dist(soldier,dest)<52)
  assert.ok(g.fieldArmy().includes(soldier)&&!g.fieldArmy().includes(defender))
  verifyReplay(r,g)
})
test('10.1 · losing a district can be confirmed once, with the original unupgraded footprint and full cost',()=>{
  const g=clear(),p=K.project(0,0),b=g.addBuilding('house',0,p,true)
  b.hp=0;g.cleanup()
  const q=g.rebuildQuote(0,b.id)
  assert.equal(q.tiles.length,1)
  const serial=g.districtSerial(q)
  assert.ok(K.issue(g,0,{action:'restoreDistrict',serial:serial+1,target:b.id}).error)
  const before=g.teams[0].resources.wood
  order(g,'restoreDistrict',{serial,target:b.id})
  assert.ok(K.issue(g,0,{action:'restoreDistrict',serial,target:b.id}).error)
  g.planStep(g.teams[0])
  assert.equal(g.teams[0].resources.wood,before-q.cost.wood)
  assert.equal(g.structures.at(-1).done,false)
  assert.ok(K.dist(g.structures.at(-1),p)<1)
})
test('10.1 · queue reordering uses stable serials, never refunds or erases work',()=>{
  const g=start(),b=g.home(),r=new K.Recorder(g)
  for(let i=0;i<2;i++)order(g,'queue',{target:b.id,type:'villager'})
  play(g,12)
  const before={...g.teams[0].resources},[one,two]=b.queue
  order(g,'queueMove',{target:b.id,serial:one.serial,dest:two.serial})
  assert.equal(b.queue[1],one);assert.ok(one.elapsed>0)
  assert.deepEqual(g.teams[0].resources,before)
  assert.ok(K.issue(g,0,{action:'queueMove',target:b.id,serial:one.serial,dest:999999}).error)
  play(g,10);verifyReplay(r,g)
})
test('10.1 · removing a crucial pine predicts a walkable passage, protection and paid reinforcement keep it shut',()=>{
  const {g,trees}=woodline(K,{fog:false})
  g.teams[0].resources.stone=550
  const t=trees[1],before=K.worldStamp(g.snapshot()),worker=g.people(0,'villager')[0]
  const risk=g.forestRisk(0,t)
  assert.ok(risk.cut.path.length&&risk.tiles.length)
  assert.equal(K.worldStamp(g.snapshot()),before)
  order(g,'protectTree',{choice:1,target:t.id})
  assert.ok(K.issue(g,0,{action:'harvest',target:t.id,ids:[worker.id]}).error)
  assert.equal(g.harvest(worker,t),false)
  order(g,'protectTree',{choice:0,target:t.id})
  assert.equal(g.harvest(worker,t),true)
  g.setJob(worker,'idle')
  order(g,'protectTree',{choice:2,target:t.id,serial:risk.serial})
  assert.equal(g.teams[0].resources.stone,550-risk.cost.stone)
  for(const s of g.structures)s.done=true
  g.rebuild();t.amount=0;g.nav.resources()
  const edge=g.get(risk.cut.key)
  assert.equal(g.nav.bypass(edge,g.nav.wallNeighbours,0).length,0)
  K.validateSnapshot(g.snapshot())
})
test('10.1 · attack detours in a forest hit a reachable wall and resume, peace and move orders never do',()=>{
  const {g,crew,target,tip}=woodline(K,{fog:false,owner:1,closed:true})
  const u=crew[0]
  u.stance='aggressive';g.send(u,target,true)
  assert.equal(g.nav.breachTarget(u,target,target),undefined)
  g.settings.peace=0
  g.send(u,target,false);assert.equal(g.nav.breachTarget(u,target,target),undefined)
  g.send(u,target,true)
  const wide={x:tip.x-170,y:tip.y-77}
  const b=g.nav.breachTarget(u,wide,target)
  assert.ok(b&&K.isBarrier(b.type))
  assert.ok(K.dist(b,wide)>126)
  g.teams[1].ai.plan=99999;g.humans=[0]
  const hp=g.structures.filter(b=>K.isBarrier(b.type)).reduce((n,b)=>n+b.hp,0)
  for(const unit of crew){unit.stance='aggressive';g.send(unit,target,true)}
  play(g,350)
  const after=g.structures.filter(b=>K.isBarrier(b.type)).reduce((n,b)=>n+b.hp,0)
  assert.ok(after<hp,[u.job,u.breach,u.focus,u.order?.x].join('/'))
  play(g,850)
  assert.ok(crew.some(v=>v.hp>0&&K.dist(v,target)<65),'After the breach the assault continued')
})
test('10.1 · private co-command notes go to online allies only, never a spectator or the other side',()=>{
  const g=start({mode:'teams',humans:[0,1,2,3]}),players=g.teams.map(({id})=>({id,stream:true}))
  const sent=[],table=require('../tools/social.cjs').warTable(()=>players,p=>p.id,(p,m)=>sent.push([p.id,m]))
  players[3].watch=true
  const p={x:100,y:100}
  table.signal(g,players[0],{type:'camera',point:p,from:1})
  assert.deepEqual(sent.map(o=>o[0]),[2])
  assert.equal(sent[0][1].from,0)
  assert.ok(table.signal(g,players[0],{type:'arrow',start:p,point:{x:NaN,y:0}}).error)
  assert.ok(table.signal(g,players[3],{type:'claim',point:p}).error)
  table.signal(g,players[0],{type:'claim',point:p})
  assert.deepEqual(sent.slice(1).map(o=>o[0]),[0,2])
  g.relations[0][2]=g.relations[2][0]='enemy'
  table.signal(g,players[0],{type:'private'})
  assert.equal(sent.length,3)
})
test('10.1 · a posted guard in a tower or ferry is counted once, including after reload',()=>{
  const g=start({map:'archipelago'}),t=g.teams[0],worker=g.people(0,'villager')[0]
  const site=g.harborSites(0,{x:g.W/2,y:g.H/2}).find(o=>!g.canBuild(0,'dock',o)&&g.nav.route(worker,o.land,25).length)
  assert.ok(site)
  const dock=g.addBuilding('dock',0,site,true)
  const station=(type,p)=>{
    const lot=K.snap(type,p)
    for(let j=0;j<26;j++)for(let i=0;i<24;i++){
      const q=K.snap(type,{x:lot.x+Math.cos(i*.27)*j*15,y:lot.y+Math.sin(i*.27)*j*12})
      if(!g.canBuild(0,type,q)&&g.nav.canWork(worker,{...q,r:K.buildings[type].r,kind:'building'}))return g.addBuilding(type,0,q,true)
    }
  }
  const tower=station('tower',worker),b=station('barracks',site.land)
  assert.ok(tower&&b)
  g.rebuild()
  const ship=g.addUnit('ferry',0,g.anchorage(dock))
  const a=g.addUnit('guard',0,worker),c=g.addUnit('guard',0,worker)
  order(g,'villageGuard',{choice:1,ids:[a.id,c.id]})
  order(g,'shelter',{target:tower.id,ids:[a.id]})
  order(g,'embark',{target:ship.id,ids:[c.id]})
  play(g,1400)
  assert.equal(tower.garrison?.length,1)
  assert.equal(ship.passengers?.length,1)
  assert.equal(g.guardRoster(t.id).living.length,2)
  const h=new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
  h.guardStep(h.teams[0])
  assert.deepEqual(h.guardRoster(0).living.map(u=>u.id).sort(),[a.id,c.id].sort())
  assert.equal(h.get(b.id).queue.length,0)
  order(h,'villageGuard',{choice:0,target:1})
  assert.equal(h.guardRoster(0).living.length,0)
  assert.ok(!h.get(ship.id).passengers[0].guardPost&&!h.get(tower.id).garrison[0].guardPost)
})
test('10.1 · detours are previews on a separate chart and never reveal a passage in the fog',()=>{
  const {g,crew,target}=woodline(K,{fog:false,owner:1,closed:true})
  const u=crew[0]
  g.settings.peace=0
  g.send(u,target,true);g.finishAttack(u,'blocked')
  assert.deepEqual(u.lastAction.point,target)
  const n=g.nav,state=JSON.stringify(g.snapshot()),work=n.work,tag=n.tag
  const route=n.detour(u,target)
  assert.equal(route.kind,'breach')
  assert.ok(K.isBarrier(g.get(route.wall).type))
  for(const [i,p] of route.path.entries())if(i)assert.ok(n.clearLine(route.path[i-1],p,u.team))
  assert.equal(n.work,work);assert.equal(n.tag,tag)
  assert.equal(JSON.stringify(g.snapshot()),state)
  K.validateSnapshot(g.snapshot())
  g.fog=true;g.charted=()=>false
  assert.equal(n.detour(u,target),undefined)
})
test('10.1 · mounted escorts release a stalled siege train and orders clear the wait',()=>{
  const g=clear(),from=K.project(0,0),target=K.project(5,-5)
  const u=g.addUnit('knight',0,from),ram=g.addUnit('ram',0,K.project(-6,6))
  g.rebuild();g.send(u,target,true);g.send(ram,target,true)
  u.siegeLead=ram.id
  assert.equal(g.approach(u,u.order,8),0)
  assert.ok(u.waitForSiege>0)
  K.validateSnapshot(g.snapshot())
  g.clock=u.waitForSiege+.05
  g.approach(u,u.order,8)
  assert.equal(u.siegeLead,undefined);assert.equal(u.waitForSiege,undefined)
  u.siegeLead=ram.id;u.waitForSiege=g.clock+6;g.setJob(u,'idle')
  assert.equal(u.siegeLead,undefined);assert.equal(u.waitForSiege,undefined)
})

test('10.1 · replay highlights rank actual skirmishes and remain optional, bounded and detachable',()=>{
  const g=clear(),actor=g.addUnit('guard',0,K.project(0,0))
  const h=g.addBuilding('house',1,K.project(2,0),true)
  const targets=Array.from({length:4},(_,i)=>g.addUnit('villager',1,K.project(1,i)))
  g.rebuild()
  const r=new K.Recorder(g)
  g.begin()
  h.hp=1
  g.damage(actor,h)
  assert.equal(r.moments[0].kind,'breach')
  assert.equal(r.moments[0].x,h.x)
  g.tick+=400;g.clock=g.tick*K.STEP
  for(const u of targets){u.hp=1;g.damage(actor,u)}
  assert.equal(r.moments[1].kind,'battle')
  assert.equal(r.moments[1].weight,8)
  for(let i=0;i<18;i++){
    g.tick+=300;g.clock=g.tick*K.STEP
    r.mark(g,i===0?'relic':'battle',g.home(0),0,10+i)
  }
  assert.equal(r.moments.length,6)
  const file=r.export(g,true)
  K.checkTape(file)
  file.moments.at(-1).weight=42
  assert.ok(!r.moments.some(m=>m.weight===42))
  delete file.moments
  K.checkTape(file)
  for(const broken of [[{}],['hello'],Array(7).fill(r.moments[0]),[{...r.moments[0],actor:17}],
    [{...r.moments[0],tick:g.tick+1}],[{...r.moments[0],x:NaN}],[{...r.moments[0],label:'hidden'}]]){
    assert.throws(()=>K.checkTape({...file,moments:broken}))
  }
})
test('10.1 · collecting highlights never changes the result when resuming a room and playing its recording',()=>{
  const g=clear(),post=K.project(0,0)
  const troops=Array.from({length:7},(_,i)=>g.addUnit('guard',0,K.project(-1,1+i/4)))
  for(let i=0;i<6;i++)g.addUnit('spear',1,K.project(1,i/4))
  g.rebuild();new K.Recorder(g)
  order(g,'engage',{ids:troops.map(u=>u.id),point:post})
  play(g,650)
  assert.ok(g.recorder.moments.length)
  const h=K.readRoom(K.roomSave(g,1,true)).game
  assert.deepEqual(h.recorder.moments,g.recorder.moments)
  play(h,100)
  order(h,'giveup',{})
  assert.ok(h.result)
  verifyReplay(h.recorder,h)
})

test('10.1 · a lost crew releases its lots to idle workers but a sheltered crew stays assigned',()=>{
  const g=clear(),t=g.teams[0],b=g.home(0),v=g.people(0,'villager')[0]
  order(g,'quarter',{lots:[{type:'house',u:0,v:0}],point:K.project(0,0),choice:0})
  order(g,'planWork',{ids:[v.id],choice:1,assist:true})
  assert.deepEqual(g.planBuilders(t).map(u=>u.id),[v.id])
  g.units=g.units.filter(u=>u!==v)
  b.garrison=[v];v.inside=b.id
  g.planStep(t)
  assert.deepEqual(t.layout.crew,[v.id])
  assert.equal(t.layout.items.length,1)
  b.garrison=[];delete v.inside
  v.hp=0
  g.planStep(t)
  assert.deepEqual(t.layout.crew,[])
  assert.equal(t.layout.items.length,0)
  assert.ok(g.people(0,'villager').some(u=>u.job==='build'))
})
test('10.1 · a designated farmer stays on the new field while an idle villager starts the next house',()=>{
  const g=clear(),t=g.teams[0],v=g.people(0,'villager')[0]
  g.addBuilding('mill',0,K.project(-8,5),true)
  g.rebuild()
  order(g,'quarter',{lots:[{type:'farm',u:.5,v:.5},{type:'house',u:4,v:0}],point:K.project(0,0),choice:0})
  order(g,'planWork',{ids:[v.id],choice:1,assist:true})
  g.planStep(t)
  const field=g.structures.at(-1)
  assert.equal(field.type,'farm')
  assert.equal(v.target,field.id)
  field.done=true;field.progress=1;field.hp=g.stats(field).max
  g.nextSite(v,field)
  g.planStep(t)
  assert.equal(t.layout.items.length,0)
  assert.equal(v.target,field.id)
  assert.equal(v.job,'gather')
  assert.ok(g.people(0,'villager').some(u=>u.id!==v.id&&u.job==='build'))
})
test('10.1 · rams go for a visible gate, infantry can breach in fog and the original raid continues',()=>{
  for(const [fog,type,command] of [[false,'ram','engage'],[true,'guard','raidVillage'],[true,'ram','march']]){
    const {g,crew,target,inside}=woodline(K,{owner:1,closed:true,fog})
    g.settings.peace=0
    const gate=g.structures.filter(b=>b.type==='wall')[2]
    gate.type='gate';gate.hp=g.stats(gate).max
    const house=g.addBuilding('house',0,target,true)
    g.teams[1].ai.plan=99999;g.humans=[0]
    g.units=g.units.filter(u=>!crew.includes(u))
    const attackers=crew.slice(0,type==='ram'?3:6).map(u=>g.addUnit(type,1,u))
    g.nav=new K.Navigation(g);g.rebuild()
    for(const u of attackers){u.stance='aggressive';g.send(u,target,true)}
    const hit=[],damage=g.damage
    g.damage=function(a,b,...args){
      if(attackers.includes(a)&&!hit.includes(b)){
        assert.ok(g.visible(b,1),'no attack against an unseen target')
        hit.push(b)
      }
      return damage.call(g,a,b,...args)
    }
    if(command!=='march')order(g,command,{point:target,ids:attackers.map(u=>u.id)},1)
    play(g,1800)
    if(!fog)assert.equal(hit[0]?.id,gate.id)
    assert.ok(K.isBarrier(hit[0]?.type))
    assert.ok(hit[0].hp<=0&&house.hp<=0)
    assert.ok(attackers.some(inside))
  }
})

test('10.1 · assistance covers missing wood without taking the construction crew or a recently attacked villager',()=>{
  const g=clear(),t=g.teams[0],[builder,hurt,free]=g.people(0,'villager')
  for(const u of [builder,hurt,free]){g.setJob(u,'idle');delete u.pref}
  t.resources.wood=0
  order(g,'quarter',{lots:[{type:'house',u:0,v:0}],point:K.project(0,0),choice:0})
  order(g,'planWork',{choice:1,ids:[builder.id],assist:true})
  hurt.lastHit=g.clock
  g.settlementStep(t)
  assert.equal(free.job,'idle')
  order(g,'autoAssign',{choice:1})
  g.settlementStep(t)
  assert.equal(free.pref,'wood')
  assert.notEqual(free.job,'idle')
  assert.equal(builder.job,'idle')
  assert.equal(hurt.job,'idle')
  assert.deepEqual(t.layout.crew,[builder.id])
  order(g,'autoAssign',{choice:0})
  const assigned=free.job
  g.settlementStep(t)
  assert.equal(free.job,assigned)
  assert.equal(t.autoAssign,false)
})
test('10.1 · the computer plans its own breach past a woodline and reaches a previously scouted hall',()=>{
  // Let the opponent choose targets, army, approach and attacks. Only bring
  // its first wave forward so this regression need not simulate the economy.
  const g=start({size:'small',humans:[0],seed:1552,procedural:true,fog:true,peace:0,weather:'clear',stocks:'normal'})
  const hall=g.home(0),base=K.grid(K.snap('wall',hall))
  const mark=(u,v)=>K.project(base.u+u,base.v+v)
  for(const k of ['nodes','decor','fauna'])g[k]=g[k].filter(p=>K.dist(hall,p)>650)
  const scout=g.people(1,'scout')[0],home={x:scout.x,y:scout.y}
  Object.assign(scout,{x:hall.x+124,y:hall.y+48});g.rebuild();g.vision.update()
  Object.assign(scout,home);g.rebuild();g.vision.update()
  assert.ok(!g.visible(hall,1))
  assert.equal(g.knownPosition(0,1).type,'hall')

  // A double row of trees seals the tip facing the attackers. A gate is
  // around the corner, out of sight. The attacking army has no rams.
  const barriers=[]
  for(let u=-9;u<=9;u++)for(let v=-9;v<=9;v++){
    if(Math.max(Math.abs(u),Math.abs(v))!==9)continue
    const offset=18-u+v
    if(offset<=8){
      for(const k of [0,1])g.nodes.push(g.create({kind:'node',type:'pines',team:-1,w:107,r:20,amount:400,...mark(u+k,v-k)}))
    }else barriers.push(g.addBuilding(offset===11&&v===-9?'gate':'wall',0,mark(u,v),true))
  }
  g.byId=new Map([...g.units,...g.structures,...g.nodes,...g.relics,...g.posts,...g.fish].map(o=>[o.id,o]))
  g.nav=new K.Navigation(g);g.rebuild()
  const outside=g.nav.closest(mark(13,-13)),inside=g.nav.closest(mark(3,-3))
  const exterior=g.nav.districtOf(outside,1),interior=g.nav.districtOf(inside,1)
  assert.ok(interior>0&&exterior>0&&interior!==exterior)
  const army=Array.from({length:18},(_,i)=>g.addUnit('guard',1,
    g.nav.closest({x:outside.x+100+45*(i%5),y:outside.y-58+40*Math.floor(i/5)})))
  g.rebuild()
  g.teams[1].ai.wave=g.teams[1].ai.plan=0
  let breached=false,insideWall=false,hitHall=false
  const damage=g.damage
  g.damage=function(a,b,...args){
    if(army.includes(a)){
      assert.ok(g.visible(b,1))
      if(b===hall)hitHall=true
    }
    return damage.call(g,a,b,...args)
  }
  g.begin()
  for(let i=0;i<2600&&!g.result&&!(hitHall&&insideWall);i++){
    g.step();g.events.length=0
    if(!breached)breached=barriers.some(b=>b.hp<=0)
    if(army.some(u=>u.hp>0&&K.dist(u,hall)<278)){
      assert.ok(breached,'Infantry must only enter after a breach')
      insideWall=true
    }
  }
  assert.ok(g.teams[1].ai.round>=1&&breached&&insideWall&&hitHall)
})
