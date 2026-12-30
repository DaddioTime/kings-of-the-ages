'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
const world=opts=>new K.Game({seed:1552,map:'plains',humans:[0,1],size:'small',procedural:true,
  stocks:'rich',victory:'standard',housing:25,civilizations:[0,1],fog:false,...opts})
const save=g=>new K.Game({snapshot:K.validateSnapshot(structuredClone(g.snapshot()))})
function run(g,seconds){
  g.begin()
  for(let i=0;i<Math.round(seconds/K.STEP)&&!g.result;i++)g.step()
}
function order(g,cmd){
  const res=K.issue(g,0,cmd)
  assert.ok(!res.error,cmd.action+' '+(cmd.type||'')+' '+res.error)
  return res
}
const workers=g=>g.people(0,'villager').map(u=>u.id)
function clear(g){
  const h=g.home()
  for(const n of g.nodes)if(K.dist(n,h)<960)n.amount=0
  g.nav.resources()
  const {u,v}=K.grid(h)
  return (x,y)=>K.project(Math.floor(u)+.5+x,Math.floor(v)+.5+y)
}
function node(g,p,type='fir',r=15){
  const n=g.create({kind:'node',type,x:p.x,y:p.y,r,w:82,amount:360,team:-1})
  g.nodes.push(n);g.nav.resources()
  return n
}
// Unreachable destinations may return a partial route to a wall or tree.
// Inspect the endpoint, not merely the presence of a route.
function reaches(g,a,b,team=1){
  const p=g.nav.closest(a,a,team),goal=g.nav.closest(b,b,team)
  const route=g.nav.route({...p,team},goal)
  return K.dist(route.at(-1)||p,goal)<6
}
test('Dorfwall · auf allen Landschaften mit festem Start steht ein lückenloser Ring zur Verfügung',()=>{
  for(const map of Object.keys(K.maps).filter(key=>key!=='nomad')){
    const g=world({map,fog:true}),h=g.home()
    if(!h){assert.equal(g.teams[0].founding,true);continue}
    const plan=g.wallPlan(0,'palisade',h,h,true,true)
    assert.equal(plan.error,'',map+' '+plan.error)
    assert.equal(plan.tiles.filter(s=>s.type==='woodGate').length,1)
    assert.ok(plan.tiles.length>=52,map)
    const cells=new Set(plan.tiles.map(p=>K.tileAt(p)))
    assert.equal(cells.size,plan.tiles.length,map)
    for(const [i,p] of plan.tiles.entries()){
      assert.ok(Math.abs(K.dist(plan.tiles.at(i-1),p)-K.tile)<.01,map)
    }
    assert.equal(plan.cost.wood,4*(plan.tiles.length-1)+20)
  }
})
test('Dorfwall · drei Siedler schliessen den Ring, Verbündete passieren, Verriegeln und Abriss wirken',()=>{
  const g=world({mode:'teams',humans:[0,1,2,3],fog:true}),h=g.home()
  const team=g.teams.find(t=>g.hostile(0,t.id)).id,ally=g.teams.find(t=>t.id&&g.allied(t.id,0)).id
  const rec=new K.Recorder(g)
  const {sites}=order(g,{action:'build',type:'palisade',point:{x:h.x,y:h.y},ids:workers(g),ring:true,withGate:true})
  const gate=sites.find(s=>s.type==='woodGate')
  run(g,205)
  assert.ok(sites.every(b=>b.done))
  const a=g.local(0,630,0),b=g.local(0,131,0)
  assert.equal(reaches(g,a,b,0),true)
  assert.equal(reaches(g,a,b,ally),true)
  assert.equal(reaches(g,a,b,team),false)
  order(g,{action:'gate',target:gate.id})
  assert.equal(reaches(g,a,b,0),false)
  assert.equal(reaches(save(g),a,b,ally),false)
  const tape=rec.export(g),replay=new K.Replay(tape)
  replay.seek(tape.end)
  assert.equal(replay.verified,true)
  gate.hp=0;g.rebuild()
  assert.equal(reaches(g,a,b,team),true)
})
test('Waldanschluss · eine Baumreihe schliesst die Lücke, Fällen öffnet sie wieder',()=>{
  const g=world(),p=clear(g)
  // A screen-facing edge of the enclosure is a stand of trees.
  const trees=[]
  for(let x=-3;x<=3;x++)trees.push(node(g,p(x,6)))
  for(const [a,b] of [[p(-7,-7),p(7,-7)],[p(-7,-6),p(-7,6)],[p(7,-6),p(7,6)],
    [p(-6,6),p(-2,6)],[p(6,6),p(2,6)]]){
    const plan=g.wallPlan(0,'palisade',a,b)
    assert.ok(!plan.error,plan.error)
    for(const item of plan.tiles)g.addBuilding(item.type,0,item,true)
  }
  g.rebuild()
  assert.equal(reaches(g,p(0,10),p(0,3)),false)
  for(const n of trees.slice(2,5))n.amount=0
  g.nav.resources()
  assert.equal(reaches(g,p(0,10),p(0,3)),true)
})
test('Mauerstrich · eine Erzader umgehen, das Schaf aus dem Weg führen, keine leeren Felder bezahlen',()=>{
  const g=world(),p=clear(g),ore=node(g,p(0,6),'vein',36)
  const sheep=g.nodes.find(n=>n.type==='sheep')
  Object.assign(sheep,p(-5,6),{amount:125,meadow:p(-5,6)})
  const start=p(-6,6),point=p(6,6),plan=g.wallPlan(0,'palisade',start,point,true)
  assert.ok(!plan.error&&plan.adjusted,plan.error)
  for(let i=1;i<plan.tiles.length;i++)assert.ok(K.dist(plan.tiles[i-1],plan.tiles[i])<K.tile+.02)
  const {sites}=order(g,{action:'build',type:'palisade',start,point,withGate:true,ids:workers(g)})
  assert.deepEqual(sites.map(b=>b.type),plan.tiles.map(b=>b.type))
  assert.ok(sites.every(b=>K.edge(b,ore)>ore.r))
  assert.ok(sites.every(b=>K.edge(b,sheep)>=sheep.r))
  assert.ok(K.dist(sheep,sheep.meadow)<.001&&sheep.amount===125)
  assert.equal(g.events.filter(e=>e.kind==='herdStep'&&e.animal===sheep.id).length,1)
  assert.equal(sites.filter(s=>s.type==='woodGate').length,1)
})

test('Wohnraum · dasselbe Haus wächst durch echte Aufstiege und behält die Plätze nach dem Laden',()=>{
  const g=world(),h=g.home(),p=clear(g)
  const house=g.addBuilding('house',0,p(5,0),true)
  for(const [i,b] of ['mill','mine','lumber','barracks','forge','market','castle'].entries())
    g.addBuilding(b,0,p(i*4-11,7),true)
  g.rebuild()
  for(const key of K.resources)g.teams[0].resources[key]=16000
  for(let age=1;age<=5;age++){
    if(age>1){
      order(g,{action:'queue',target:h.id,type:'age',choice:0})
      run(g,K.ages[age].time+2)
    }
    assert.equal(g.teams[0].age,age)
    const places=[0,5,6,8,9,10][age]
    assert.equal(g.places(house),places)
    assert.equal(g.cap(0),25+K.buildings.castle.cap+places)
    assert.equal(save(g).cap(0),g.cap(0))
    for(const key of ['loft','storey'])assert.ok(g.canQueue(house,key))
    assert.equal(g.houseStep(house),null)
    assert.equal(g.art('house',0,{style:0}),'eraHouse'+age)
    assert.equal(g.art('hall',0,h),'eraHall'+age)
  }
  assert.equal(g.home().id,h.id)
  assert.equal(house.queue.length,0)
})
test('Bauzeit · Akkord und Hilfsarbeit folgen dem Gebäude, die Mühle sät nach sobald Holz vorhanden ist',()=>{
  const g=world({startAge:5}),p=clear(g)
  const lengths=['palisade','gate','lumber','mill','barracks','chapel','hall','castle','wonder']
  assert.deepEqual(lengths.map(type=>g.orderTime(0,type)),[2.5,14,15,21,31,48,78,165,600])
  const c=g.addBuilding('castle',0,p(7,6)),group=g.people(0,'villager')
  for(const u of group)Object.assign(u,{x:c.x,y:c.y-(c.r+5)*K.ASPECT,job:'build',target:c.id})
  assert.equal(g.sitePace(c)*group.length,2)
  const m=g.addBuilding('mill',0,p(-6,2),true),field=g.addBuilding('farm',0,p(-5,6),true)
  field.amount=0
  g.teams[0].resources.wood=44;g.tendFarms()
  assert.equal(field.amount,0)
  assert.ok(K.issue(g,0,{action:'autoSeed',target:m.id}).error)
  g.teams[0].resources.wood=45;g.tendFarms();g.tendFarms()
  assert.equal(field.amount,g.cropYield(0))
  assert.equal(g.teams[0].resources.wood,0)
})
test('Völker · die Burgen bilden eigene Truppen aus und verbessern bestehende Einheiten',()=>{
  for(const [n,who] of [[8,'yeoman'],[9,'repeater'],[10,'elephant']]){
    const g=world({startAge:4,civilizations:[n,2]}),p=clear(g)
    const b=g.addBuilding('castle',0,p(8,0),true)
    g.rebuild()
    assert.equal(g.nation().special,who)
    assert.equal(g.art('hall'),'era'+n+'Hall4')
    assert.equal(g.art('chapel'),'era'+n+'Chapel')
    assert.equal(g.art('castle'),'era'+n+'Castle')
    assert.ok(g.canQueue(b,n===8?'elephant':'yeoman'))
    order(g,{action:'queue',target:b.id,type:who})
    run(g,g.orderTime(0,who)+1)
    const fighter=g.people(0,who)[0]
    assert.ok(fighter)
    assert.equal(g.level(who,0).skin,who)
    const hp=fighter.hp
    order(g,{action:'queue',target:b.id,type:'elite'+n})
    run(g,g.orderTime(0,'elite'+n)+1)
    assert.equal(g.level(who,0).skin,who+'Elite')
    assert.ok(fighter.hp>hp)
    assert.equal(save(g).get(fighter.id).hp,fighter.hp)
  }
})
test('Schutzkreis · zwei Heiler ziehen mit den Langbogenschützen, die mittleren Plätze bleiben geschützt',()=>{
  const g=world({startAge:4,civilizations:[8,9]}),p=clear(g)
  const group=Array.from({length:16},(_,i)=>g.addUnit(i<2?'healer':i<12?'yeoman':'guard',0,p(6+i%4,Math.floor(i/4))))
  const ids=group.map(u=>u.id),dest=p(6,-10)
  order(g,{action:'formation',type:'circle',ids})
  order(g,{action:'move',point:dest,ids})
  assert.ok(group.every(u=>u.formation==='circle'&&u.order&&u.marchPace))
  run(g,1)
  const restored=save(g)
  run(g,15);run(restored,15)
  assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(restored.snapshot()))
  const distances=group.map(u=>K.dist(u,dest))
  assert.ok(Math.max(...distances.slice(0,2))<45,distances.join(','))
  assert.ok(distances.slice(2,12).every(d=>d>65&&d<100),distances.join(','))
  assert.ok(distances.slice(12).every(d=>d>110),distances.join(','))
  const quadrants=new Set(group.slice(2,12).map(u=>Math.sign(u.x-dest.x)+2*Math.sign(u.y-dest.y)))
  assert.ok(quadrants.size>=4)
})
test('Alarm · auch die ersten Treffer auf Truppen melden, mehrere gleichzeitige Treffer zusammenfassen',()=>{
  const g=world(),u=g.addUnit('guard',0,g.local(0,153,19)),a=g.addUnit('guard',1,g.local(0,153,36))
  for(let i=0;i<2;i++)g.damage(a,u)
  assert.deepEqual(g.events.filter(e=>e.kind==='alarm').map(e=>e.to),[0])
  assert.ok(g.events.some(e=>e.kind==='notice'&&e.text.includes('Truppen')))
})
test('Vorräte · mehr Ertrag pro Baum und wenige grosse Erzadern, keine zufälligen Wegsperren',()=>{
  const opt={map:'river',size:'large',seed:1552}
  const current=world(opt),old=world({...opt,heritage:false})
  for(const kind of ['wood','gold','stone']){
    const values=g=>g.nodes.filter(n=>K.goods[n.type]===kind)
    const total=nodes=>nodes.reduce((sum,n)=>sum+n.amount,0)
    const a=values(current),b=values(old)
    if(kind==='wood')assert.ok(a.length>values(world({...opt,marches:false})).length,'Mehr Holz in zusammenhängenden Wäldern')
    else assert.ok(a.length<b.length,kind)
    assert.ok(total(a)/a.length>1.65*total(b)/b.length,kind)
    assert.ok(total(a)>.94*total(b),kind)
  }
  assert.equal(current.decor.filter(o=>['fence','cart','well'].includes(o.type)).length,0)
  assert.equal(current.list(0,'road').length,0)
})

test('Schutzkreis · zwölf Schützen wechseln auf freiem Gelände auch nach einer Kehrtwende nicht durch die Mitte',()=>{
  const g=world({startAge:4,civilizations:[8,9]}),h=g.home()
  clear(g)
  const p=(x,y)=>({x:h.x+x,y:h.y+y})
  const group=Array.from({length:14},(_,i)=>g.addUnit(i<2?'healer':'yeoman',0,p(220+(i%5)*45,Math.floor(i/5)*46-46)))
  const ids=group.map(u=>u.id)
  order(g,{action:'formation',type:'circle',ids})
  const first=p(393,35)
  order(g,{action:'move',ids,point:first})
  run(g,11)
  const check=()=>{
    const [a,b]=group,mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2}
    assert.ok(K.dist(a,b)<48)
    const rim=group.slice(2).map(u=>K.dist(u,mid))
    assert.ok(rim.every(d=>d>63&&d<91),rim.join(','))
    for(const u of group.slice(2)){
      const next=K.nearest(group, u, o=>o!==u)
      assert.ok(K.dist(u,next)>27)
    }
    return mid
  }
  check()
  for(const dest of [p(661,-22),p(386,65)]){
    order(g,{action:'move',ids:[...ids].reverse(),point:dest})
    for(let j=0;j<32;j++){run(g,.25);check()}
    assert.ok(K.dist(check(),dest)<8)
  }
})
