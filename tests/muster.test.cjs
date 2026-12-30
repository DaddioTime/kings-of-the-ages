'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),K=require('../tools/runtime.cjs')
const run=(g,seconds)=>{g.begin();for(let i=0;i<Math.round(seconds/K.STEP);i++)g.step()}
function field(opts={}){
  const g=new K.Game({map:'plains',seed:1552,procedural:true,humans:[0,1],size:'small',stocks:'rich',startAge:4,
    housing:25,limit:200,victory:'conquest',fog:false,...opts})
  g.teams[0].choices[4]=1 // Disable passive food income when checking exact prices.
  g.nodes=[];g.fauna=[];g.nav.resources()
  const p=(x=0,y=0)=>({x:g.W/2+x,y:g.H/2+y*K.ASPECT})
  const b=g.addBuilding('barracks',0,K.snap('barracks',p(-380)),true)
  const other=g.addBuilding('barracks',0,K.snap('barracks',p(-380,-205)),true)
  g.rebuild();g.refreshObjectives()
  const order=(counts,extra={})=>K.issue(g,0,{action:'muster',muster:{...K.newMuster(),active:true,counts,...extra}})
  return {g,p,b,other,order,t:g.teams[0]}
}
test('Verstärkung · Ausbildung bezahlt, Bestand samt manueller Warteschlange und kein doppelter Ersatz',()=>{
  const {g,order,b,other,t}=field()
  assert.ok(!g.enqueue(b,'guard'))
  const before=t.resources.food
  assert.ok(!order({guard:2}).error)
  run(g,1.25)
  assert.equal(b.queue.length,1);assert.ok(!b.queue[0].muster)
  assert.equal(other.queue.length,1);assert.equal(other.queue[0].muster,true)
  assert.equal(t.resources.food,before-g.priceFor('guard',0).cost.food)
  run(g,29);assert.equal(g.people(0,'guard').length,2);assert.equal(g.reserved(0),0)
  g.people(0,'guard')[0].hp=0;run(g,2)
  assert.equal(g.reserved(0),1)
  run(g,15);assert.equal(g.people(0,'guard').length,2)
  assert.equal(g.reserved(0),0)
})
test('Verstärkung · Reserven pro Rohstoff und sofortige Pause bei Stornierung',()=>{
  const {g,order,t}=field(),food=g.priceFor('guard',0).cost.food
  t.resources.food=food+230
  assert.ok(!order({guard:8},{reserve:{food:230,wood:0,gold:900,stone:0}}).error)
  run(g,3)
  assert.equal(t.resources.food,230);assert.equal(g.reserved(0),1)
  const {b,q}=g.allOrders(0)[0]
  assert.ok(!K.issue(g,0,{action:'cancel',target:b.id,serial:q.serial,index:0}).error)
  run(g,5)
  assert.equal(t.muster.active,false);assert.equal(g.reserved(0),0);assert.equal(t.resources.food,230+food)
})
test('Verstärkung · Quartiere und Passagiere bleiben im Bestand',()=>{
  const {g,p,order}=field()
  const [a,b]=[0,1].map(i=>g.addUnit('guard',0,p(i*50)))
  const ship=g.addUnit('ferry',0,p(250))
  g.units=g.units.filter(u=>u!==a&&u!==b);g.home(0).garrison=[a];ship.passengers=[b]
  order({guard:2});g.musterStep(g.teams[0])
  assert.equal(g.musterCounts(0).live.guard,2);assert.equal(g.reserved(0),0)
})
test('Verstärkung · letzte Wohnstelle nur einmal belegen, fehlendes Gebäude und fremde Ziele',()=>{
  const {g,p,order,t}=field()
  while(g.pop(0)<g.cap(0)-1)g.addUnit('villager',0,p())
  const enemy=g.army(1)[0]
  assert.ok(!order({guard:4,ram:1},{links:[enemy.id]}).error)
  assert.deepEqual(t.muster.links,[])
  run(g,1);assert.equal(g.reserved(0),1)
  assert.equal(g.pop(0)+g.reserved(0),g.cap(0))
})
test('Verstärkung · ungültige, unerreichbare und fremde Befehlsdaten ändern die Partie nicht',()=>{
  const {g,order}=field(),before=K.worldStamp(g.snapshot())
  for(const counts of [{guard:-1},{guard:2.5},{guard:150,archer:90},{guard:0},{villager:3},{yeoman:2},{toString:1}]){
    assert.ok(order(counts).error,JSON.stringify(counts))
  }
  for(const extra of [{reserve:{}},{active:1},{links:[1,1]},{point:{x:-1,y:5}},{turn:1},{counts:null}]){
    assert.ok(order({guard:1},extra).error)
  }
  assert.equal(before,K.worldStamp(g.snapshot()))
})
test('Verstärkung · Marsch zum gewählten Trupp, Pause, Raumstand und Wiederholung',()=>{
  const {g,p,order,t}=field(),lead=g.addUnit('knight',0,p(650)),r=new K.Recorder(g)
  assert.ok(!order({guard:2},{links:[lead.id],point:p(480),retreat:true}).error)
  run(g,5)
  const data=K.readRoom(JSON.parse(JSON.stringify(K.roomSave(g,1,false))))
  const copy=data.game
  run(g,11);run(copy,11)
  assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(copy.snapshot()))
  assert.equal(g.people(0,'guard').length,2)
  assert.ok(g.people(0,'guard').every(u=>u.rejoining===lead.id&&u.order.x>g.W/2))
  run(g,13)
  assert.ok(g.people(0,'guard').every(u=>K.dist(u,lead)<110))
  order({guard:3},{active:false})
  run(g,12);assert.equal(t.muster.active,false);assert.equal(g.people(0,'guard').length,2)
  const tape=new K.Replay(r.export(g))
  tape.seek(g.tick);assert.equal(tape.verified,true)
})
test('Verwundete · Rückzug nur bei gewählter Option, kein Löser für Halten oder neue Befehle',()=>{
  const {g,p,order}=field()
  const u=g.addUnit('guard',0,p()),v=g.addUnit('guard',0,p(35))
  for(const a of [u,v]){a.hp=8;a.lastHit=0}
  v.guard=true;v.stance='stand'
  order({},{retreat:true,active:false})
  run(g,.3)
  assert.ok(u.withdrew);assert.equal(u.job,'walk');assert.ok(!v.withdrew)
  g.send(u,p(400),true)
  run(g,.5);assert.equal(u.job,'march')
})
test('9.3 · alte Regeln beibehalten und im Einzelspiel ausdrücklich umstellen',()=>{
  const {g}=field({humans:[0],commanders:false})
  const r=new K.Recorder(g)
  assert.ok(!g.settings.commanders)
  assert.ok(K.issue(g,0,{action:'muster',muster:K.newMuster()}).error)
  assert.ok(!K.issue(g,0,{action:'adoptCommanders'}).error)
  assert.ok(g.settings.commanders)
  assert.ok(!K.issue(g,0,{action:'muster',muster:K.newMuster()}).error)
  run(g,1)
  const replay=new K.Replay(r.export(g));replay.seek(g.tick);assert.ok(replay.verified)
})

test('Verstärkung · nach vielen Verlusten bleibt das Heer verknüpft',()=>{
  const {g,p,order,t}=field()
  const leader=g.addUnit('guard',0,p(50)),fresh=g.addUnit('guard',0,p())
  order({guard:2},{links:[leader.id]})
  t.muster.links.push(...Array.from({length:K.selectionMax-1},(_,i)=>1e6+i))
  fresh.rejoining=leader.id;fresh.job='march'
  g.trackMuster(fresh)
  assert.deepEqual(t.muster.links,[leader.id,fresh.id])
})
test('Rückzug · der nächste sichere Ort liegt hinter dem Verwundeten, die nähere Burg hinter einer Mauer',()=>{
  const {g,p,order}=field()
  const u=g.addUnit('guard',0,p())
  const far=g.addBuilding('chapel',0,p(-500),true)
  g.addBuilding('castle',0,p(250),true)
  for(let j=-27;j<=27;j++)g.addBuilding('wall',1,p(110,j*56),true)
  g.rebuild()
  assert.notEqual(g.nav.districtOf(u,0),g.nav.districtOf(p(250,400),0))
  order({},{retreat:true,active:false})
  u.hp=8;u.lastHit=0
  g.withdrawWounded(u)
  assert.ok(u.withdrew&&u.order)
  assert.ok(K.dist(u.order,far)<160)
})

test('Verstärkung · 75 Plätze, gespeicherte Ausbildung, zehn Ausfälle und Nachschub erst über der Reserve',()=>{
  const {g,p,t,order}=field()
  const counts={guard:30,archer:20,knight:15,healer:5,ram:5}
  const reserve={food:300,wood:500,gold:750,stone:100}
  let slot=0
  for(const [type,n] of Object.entries({barracks:2,range:3,stable:3,workshop:2,chapel:2,house:12})){
    for(let i=0;i<n;i++,slot++){
      const q=p(-1150+226*(slot%8),-830+236*Math.floor(slot/8))
      g.addBuilding(type,0,K.snap(type,q),true)
    }
  }
  g.rebuild();g.refreshObjectives()
  const fund=(game,losses)=>{for(const [type,n] of Object.entries(counts)){
    for(const [key,price] of Object.entries(game.priceFor(type,0).cost))
      game.teams[0].resources[key]+=(losses??n)*price
  }}
  const check=(game,missing=0)=>{
    for(const k of K.resources)assert.ok(game.teams[0].resources[k]>=reserve[k],k)
    for(const [type,n] of Object.entries(counts))assert.equal(game.people(0,type).length,n-missing,type)
    assert.equal(game.reserved(0),0)
  }
  Object.assign(t.resources,reserve);fund(g)
  const log=new K.Recorder(g)
  assert.ok(!order(counts,{reserve,point:p(700,425)}).error)
  run(g,50)
  assert.ok(g.reserved(0)>0)
  const copy=K.readRoom(JSON.parse(JSON.stringify(K.roomSave(g,.75,true)))).game
  run(copy,70);run(g,70);check(g)
  assert.equal(t.stats.replaced,75)
  assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(copy.snapshot()))
  const replay=new K.Replay(log.export(g))
  while(replay.step())replay.game.events.length=0
  assert.ok(replay.verified)

  // Apply losses only to the restored world, outside the verified recording.
  for(const type of Object.keys(counts))for(const u of copy.people(0,type).slice(0,2))u.hp=0
  run(copy,10);check(copy,2)
  fund(copy,2)
  run(copy,50);check(copy)
  assert.equal(copy.teams[0].stats.replaced,85)
})
