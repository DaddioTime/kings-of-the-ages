'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
const {warTable}=require('../tools/social.cjs')

function field(options={}){
  const g=new K.Game({mode:'duel',map:'plains',seed:44070,startAge:3,fog:false,humans:[0],
    stocks:'rich',victory:'relics',limit:200,housing:25,peace:0,...options})
  const at=(x,y)=>g.nav.closest(g.local(0,x,y),g.people(0)[0],0)
  const add=(type,x,y)=>g.addUnit(type,0,at(x,y))
  const give=(action,units,options={},actor=0)=>{
    const c={action,ids:units.map(u=>u.id),...options}
    const result=K.issue(g,actor,c)
    assert.ok(!result.error,action+' '+result.error)
    return c
  }
  const step=n=>{g.begin();for(let i=0;i<n;i++)g.step()}
  return {g,at,add,give,step}
}

test('F keeps a wounded soldier on the road home, even after a save, without blocking a direct order',()=>{
  for(const shared of [false,true]){
    const {g,add,at,give,step}=field({shared})
    const u=add('guard',385,73)
    u.hp=8;u.lastHit=0;g.rebuild()
    give('muster',[],{muster:{...K.newMuster(),retreat:true}})
    step(9)
    assert.ok(u.withdrew&&u.order.x<u.x)
    const h=new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
    assert.ok(!h.fieldArmy().some(v=>v.id===u.id))
    give('march',g.fieldArmy(),{point:at(725,80)})
    step(9)
    assert.ok(u.order.x<u.x)
    give('march',[u],{point:at(725,80)})
    assert.ok(u.order.x>u.x)
    u.hp=g.stats(u).max
    step(6)
    assert.ok(g.fieldArmy().includes(u))
  }
})

test('Disabling automatic retreat releases the old marker, including after replay',()=>{
  const {g,add,give,step}=field()
  const u=add('guard',435,64)
  g.rebuild()
  u.hp=7;u.lastHit=0
  const recorder=new K.Recorder(g)
  give('muster',[],{muster:{...K.newMuster(),retreat:true}})
  step(10)
  assert.ok(u.withdrew)
  give('muster',[],{muster:{...K.newMuster(),retreat:false,links:[u.id]}})
  assert.ok(!u.withdrew)
  assert.equal(g.musterLeader(g.teams[0].muster,{team:0}),u)
  step(7)
  const replay=new K.Replay(recorder.export(g))
  replay.seek(g.tick)
  assert.ok(replay.verified)
})

test('Picking up and delivering a relic survive a field march, even with automatic retreat',()=>{
  const {g,give,step,at}=field()
  const relic=g.relics[0],u=g.addUnit('healer',0,relic)
  const temple=g.addBuilding('chapel',0,at(-300,110),true)
  g.rebuild()
  give('muster',[],{muster:{...K.newMuster(),retreat:true}})
  assert.equal(g.pickup(u,relic),'')
  assert.ok(!g.fieldArmy().includes(u))
  step(1)
  assert.equal(u.relic,relic.id)
  give('march',g.fieldArmy(),{point:at(250,200)})
  assert.equal(u.job,'consecrate')
  assert.equal(u.target,temple.id)
  Object.assign(u,g.nav.closest(temple,u))
  step(10)
  assert.equal(relic.temple,temple.id)
  assert.ok(g.fieldArmy().includes(u))
})

test('An accepted allied call for help leaves the village guard in place and replays exactly',()=>{
  const {g,add,give,step}=field({mode:'teams',humans:[0,1,2,3]})
  const post=add('guard',130,120),soldier=add('guard',120,150)
  g.rebuild()
  const recorder=new K.Recorder(g)
  give('villageGuard',[post],{choice:1})
  give('request',[],{target:0,type:'assist'},2)
  give('reply',[])
  assert.equal(soldier.job,'march')
  assert.equal(post.job,'idle')
  step(12)
  const replay=new K.Replay(recorder.export(g))
  replay.seek(g.tick)
  assert.ok(replay.verified)
})

test('The shared army shortcut leaves ongoing allied orders alone, then releases them again',()=>{
  const {g,at,add,give,step}=field({shared:true})
  const players=[0,1].map(id=>({id,stream:true}))
  const table=warTable(()=>players,()=>0,()=>{})
  const troops=(n,type,x,y)=>Array.from({length:n},(_,i)=>add(type,x+i%4*22,y+Math.floor(i/4)*23))
  troops(24-g.army(0).length,'knight',111,68)
  const post=troops(6,'guard',-100,85),partner=troops(12,'guard',125,-124)
  g.rebuild()
  give('villageGuard',post,{choice:1,point:at(-187,128)})
  const order=(seat,action,units,options)=>assert.ok(!table.issue(g,players[seat],{action,ids:units.map(u=>u.id),...options}).error)
  const select=seat=>{
    g.partnerOrders=new Set(table.partnerOrders(g,players[seat]))
    assert.ok(!('partnerOrders' in g.snapshot()))
    const list=g.fieldArmy()
    delete g.partnerOrders
    return list
  }
  order(1,'secure',partner,{point:at(140,-388)})
  assert.equal(select(1).length,36)
  assert.equal(select(0).length,24)
  const main=select(0)
  order(0,'march',main,{point:at(483,222)})
  assert.equal(select(1).length,12)
  step(64)
  assert.equal(partner.filter(u=>u.operation?.kind==='secure').length,12)
  assert.equal(post.filter(u=>u.guardPost).length,6)
  const arrived=main.filter(u=>u.job==='idle')
  assert.deepEqual(select(1),[...arrived,...partner])
  order(0,'march',partner.slice(0,6),{point:at(470,232)})
  assert.equal(select(0).length,30)
  assert.deepEqual(select(1),[...arrived,...partner.slice(6)])
  players[1].stream=null
  assert.equal(select(0).length,36)
  players[1].stream=true
  order(1,'halt',partner.slice(6))
  assert.equal(select(0).length,36)
})

test('An old saved game with retreat already off can still lead reinforcements',()=>{
  const {g,add,give}=field()
  const u=add('guard',130,60)
  g.rebuild()
  give('muster',[],{muster:{...K.newMuster(),retreat:false,links:[u.id]}})
  // Earlier 10.1 saves may still have this flag even at full health.
  u.withdrew=true
  const h=new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
  const lead=()=>h.musterLeader(h.teams[0].muster,{team:0})?.id
  assert.equal(lead(),u.id)
  h.legacyOrders=true
  assert.equal(lead(),undefined)
})

test('Reinforcements follow the remaining group when their leader takes a guard post',()=>{
  const {g,add,at,give}=field()
  const lead=add('guard',350,-130),second=add('guard',420,160),fresh=add('guard',-115,45)
  g.rebuild()
  give('muster',[],{muster:{...K.newMuster(),active:true,counts:{guard:3},links:[lead.id,second.id]}})
  assert.ok(g.rallyMuster(fresh))
  assert.equal(fresh.rejoining,lead.id)
  give('villageGuard',[lead],{choice:1,point:at(350,-130)})
  g.trackMuster(fresh)
  assert.equal(fresh.rejoining,second.id)
  assert.ok(K.dist(fresh.order,second)<1)
})

test('Replacement soldiers do not follow a healer away from the army on a relic delivery',()=>{
  const {g,add,give,step}=field()
  const r=g.relics[0],healer=g.addUnit('healer',0,r)
  const soldier=add('guard',380,160),fresh=add('guard',-95,50)
  g.rebuild()
  give('muster',[],{muster:{...K.newMuster(),active:true,counts:{guard:3},links:[healer.id,soldier.id]}})
  give('relic',[healer],{target:r.id})
  assert.equal(g.musterLeader(g.teams[0].muster,fresh)?.id,soldier.id)
  step(1)
  assert.equal(healer.relic,r.id)
  assert.ok(g.rallyMuster(fresh))
  assert.equal(fresh.rejoining,soldier.id)
})

test('Continuing a prior recording changes rules between orders on the same tick',()=>{
  const {g,add,give,step}=field()
  const wounded=add('guard',435,64)
  wounded.hp=7;wounded.lastHit=0
  g.rebuild()
  g.legacyOrders=true
  const before=new K.Recorder(g)
  give('muster',[],{muster:{...K.newMuster(),retreat:true}})
  step(10)
  const stop={...K.newMuster(),retreat:false}
  give('muster',[],{muster:stop})
  const prior=before.export(g)
  assert.equal(prior.orderUpdate,undefined)
  const oldReplay=new K.Replay(prior)
  oldReplay.seek(prior.end)
  assert.ok(oldReplay.verified&&oldReplay.game.get(wounded.id).withdrew)
  const h=new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
  const rec=new K.Recorder(h,prior)
  assert.ok(!K.issue(h,0,{action:'muster',muster:stop}).error)
  assert.ok(!h.get(wounded.id).withdrew)
  for(let i=0;i<10;i++)h.step()
  const tape=rec.export(h)
  assert.deepEqual(tape.orderUpdate,{tick:prior.end,index:prior.orders.length})
  const replay=new K.Replay(tape)
  replay.seek(prior.end-1)
  assert.ok(replay.game.legacyOrders)
  replay.step()
  assert.ok(replay.game.revisedOrders&&!replay.game.get(wounded.id).withdrew)
  replay.seek(tape.end)
  assert.ok(replay.verified)
  for(const [tick,index] of [[-1,0],[prior.end-1,2],[prior.end+1,2],[prior.end,4],[h.tick+1,3]]){
    assert.throws(()=>K.checkTape({...tape,orderUpdate:{tick,index}}))
  }
})

test('A partner’s pending joint attack stays reserved until withdrawal or departure',()=>{
  const {g,at,add}=field({shared:true})
  const players=[0,1].map(id=>({id,stream:true}))
  const table=warTable(()=>players,()=>0,()=>{})
  const plans=require('../tools/attack-plans.cjs')(()=>players,()=>0,table.issue)
  const u=add('guard',130,60)
  g.rebuild()
  const propose=()=>{
    const result=plans.command(g,players[1],{action:'propose',ids:[u.id],point:at(400,150)})
    assert.ok(!result.error,result.error)
    return plans.packet(g,players[0])
  }
  const {serial}=propose()
  assert.equal(u.job,'idle')
  assert.deepEqual(plans.reserved(g,players[0]),[u.id])
  assert.deepEqual(plans.reserved(g,players[1]),[])
  assert.deepEqual(plans.reserved(g,{watch:true}),[])
  assert.ok(!plans.command(g,players[1],{action:'leave',serial}).error)
  assert.deepEqual(plans.reserved(g,players[0]),[])
  const {until}=propose()
  while(g.tick<until)g.step()
  plans.step(g)
  assert.deepEqual(plans.reserved(g,players[0]),[])
  assert.deepEqual(table.partnerOrders(g,players[0]),[u.id])
})
