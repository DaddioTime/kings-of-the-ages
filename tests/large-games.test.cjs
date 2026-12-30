'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
const make=opts=>new K.Game({map:'plains',seed:1552,procedural:true,humans:[0,1],size:'small',fog:false,
  startAge:4,housing:25,stocks:'rich',limit:200,victory:'conquest',...opts})

test('Grosse Partien · Wald, Stümpfe und Erz bleiben nach jedem Abbau wie beim vollständigen Neuaufbau',()=>{
  const g=make({fog:true}),nav=g.nav,rng=K.random(2511)
  const ids=map=>Array.from(map,([key,row])=>[key,row.map(n=>n.id)])
  const reference=new K.Navigation(g)
  const check=()=>{
    nav.resources()
    reference.resources(false)
    assert.equal(Buffer.compare(nav.base,reference.base),0,'Boden')
    assert.equal(Buffer.compare(nav.cells,reference.cells),0,'Wege')
    for(const table of ['thickets','stumps','understory','contacts'])assert.deepEqual(ids(nav[table]),ids(reference[table]),table)
  }
  const trees=g.nodes.filter(n=>K.goods[n.type]==='wood')
  assert.ok(trees.length>128)
  g.addBuilding('wall',0,trees[0],true)
  check()
  assert.ok(nav.contacts.size)
  const samples=[trees[0],...['rock','vein','berries'].map(type=>g.nodes.find(n=>n.type===type))]
  for(let i=0;i<18;i++)samples.push(trees[Math.floor(rng()*trees.length)])
  for(const n of samples){n.amount=0;check()}
  for(const n of samples)n.amount=250
  check()
  trees[0].x+=22;trees[1].w+=36
  check()
  g.nodes.reverse()
  check()
  const before=nav.base.slice()
  for(const march of [true,false])nav.chartedGrid(0,march)
  assert.equal(Buffer.compare(nav.base,before),0)
  check()
})

test('Grosse Partien · offene und verriegelte Tore trennen nur die tatsächlich gesperrten Wege',()=>{
  const g=make(),nav=g.nav,gate=g.addBuilding('gate',0,g.home(0),true)
  gate.locked=false
  nav.rebuild([gate])
  assert.ok(nav.districtOf(gate,0)>0)
  assert.equal(nav.districtOf(gate,1),0)
  assert.notEqual(nav.district(0),nav.district(1))
  gate.locked=true
  nav.rebuild([gate])
  assert.equal(nav.districtOf(gate,0),0)
  assert.equal(nav.district(1),nav.district(0))
  gate.locked=false
  nav.rebuild([gate])
  assert.equal(nav.districtOf(gate,1),0)
  assert.ok(nav.districtOf(gate,0)>0)
})

test('Grosse Partien · gemeinsame Wegsuche liefert in beiden Marschreihenfolgen dieselben Abschnitte',()=>{
  const g=make(),nav=g.nav
  const free=p=>({...nav.closest(p,p,0),team:0})
  const goal=free(g.local(0,173,0))
  const starts=[free(g.local(0,222,0)),free(g.home(1)),free(g.local(0,0,-220)),free(g.local(1,0,240))]
  const first=nav.convoyLeg(starts[0],goal)
  assert.ok(first)
  const partial=nav.fields.values().next().value
  assert.ok(partial.frontier.length>0)
  // District detection and a second destination reuse the shared queue.
  nav.district(0)
  nav.convoyLeg(starts[2],starts[1])
  const forward=starts.map(p=>nav.convoyLeg(p,goal))
  assert.deepEqual(forward[0],first)
  nav.rebuild()
  assert.equal(nav.fields.size,0)
  const backward=starts.slice().reverse().map(p=>nav.convoyLeg(p,goal))
  assert.deepEqual(backward.reverse(),forward)
})

test('Grosse Partien · Ortsboni lesen Bewegung, Partner und Besitzer im laufenden Schritt',()=>{
  const g=make({civilizations:[0,1]}),home=g.home(0),away=g.home(1)
  const wood=g.nodes.find(n=>K.goods[n.type]==='wood')
  const scout=g.addUnit('scout',0,away),trader=g.addUnit('trader',0,home)
  const at=(type,p)=>g.stats({type,team:0,x:p.x,y:p.y})
  const normal=at('border',away),envoy=at('herald',away),ranger=at('woodland',home)
  g.stepStats=g.teams.map(()=>Object.create(null))
  assert.equal(at('border',home).armor,normal.armor+4)
  assert.equal(at('border',away).armor,normal.armor)
  assert.equal(at('herald',home).armor,envoy.armor+4)
  assert.equal(at('herald',away).armor,envoy.armor)
  assert.equal(at('woodland',wood).range,ranger.range+45)
  assert.equal(at('woodland',home).range,ranger.range)
  trader.team=1
  assert.equal(at('herald',home).armor,envoy.armor)
  scout.x=home.x;scout.y=home.y
  assert.equal(at('border',away).range,normal.range-16)
  scout.x=away.x;scout.y=away.y
  assert.equal(at('border',away).range,normal.range)
  scout.hp=0
  assert.equal(at('border',away).range,normal.range-16)
})

test('Grosse Partien · eine Bekehrung ändert die Zielwahl noch im selben Schritt',()=>{
  const g=make(),p={x:1168,y:810}
  g.teams[0].learned.push('faith')
  const healer=g.addUnit('healer',0,{x:p.x+150,y:p.y})
  const defender=g.addUnit('guard',1,{x:p.x-23,y:p.y}),target=g.addUnit('guard',1,p)
  while(g.units.length<135)g.addUnit('guard',1,g.home(1))
  g.prepareTraffic()
  assert.equal(g.battleTarget(defender,80),null)
  assert.equal(g.convert(healer,target),'')
  healer.channel=6;g.converting(healer)
  assert.equal(target.team,0)
  assert.equal(g.battleTarget(defender,80)?.id,target.id)
  g.prepareTraffic()
  assert.equal(g.battleTarget(defender,80)?.id,target.id)
})

test('Grosse Partien · gespeicherte Sicht und Raumpakete behalten ihre exakten Karten und getrennten Spielstände',()=>{
  const g=make({mode:'quartets',fog:true}),vision=g.vision
  const state=g.snapshot()
  assert.equal(JSON.stringify(g.snapshotData()),JSON.stringify(state))
  for(const {id} of g.teams){
    const expected=vision.known[id].join('')
    assert.equal(state.explored[id],expected)
    assert.equal(vision.packet(id).known,expected)
  }
  g.units[0].hp=0
  assert.ok(state.units[0].hp>0)
})

test('Grosse Partien · Sichtlücken, weiche Ränder und getrennte Verbündete bleiben erhalten',()=>{
  const g=make({mode:'quartets',fog:true}),v=g.vision
  const rng=K.random(3497)
  for(const split of [false,true]){
    if(split){
      g.relations[0][2]=g.relations[2][0]='neutral'
      v.connect()
    }
    const targets=v.targets[0]
    assert.equal(targets.length>1,split)
    const expected=targets.map((s,k)=>{
      for(let i=0;i<s.length;i++)s[i]=(i+3*k)%17===0?0:(i+k)%13===0?140:255
      return s.slice()
    })
    const history=v.groups[0].map(id=>v.known[id].fill(0).slice())
    for(let i=0;i<15;i++){
      const x=i===0?0:i===1?g.W:rng()*g.W,y=i===2?0:i===3?g.H:rng()*g.H,r=100+rng()*600
      v.paintRadius({team:0,x,y},r)
      for(let j=0;j<v.w*v.h;j++){
        const dx=(j%v.w+.5)*20-x,dy=((Math.floor(j/v.w)+.5)*20-y)/K.ASPECT
        const value=Math.min(255,Math.floor((r-Math.sqrt(dx*dx+dy*dy))*4))
        if(value<=0||targets.length===1&&expected[0][j]===255)continue
        for(const sight of expected)sight[j]=Math.max(sight[j],value)
        if(value>80)for(const known of history)known[j]=1
      }
    }
    targets.forEach((a,i)=>assert.equal(Buffer.compare(a,expected[i]),0,'Sicht'))
    v.groups[0].forEach((id,i)=>assert.equal(Buffer.compare(v.known[id],history[i]),0,'Erkundung'))
  }
})

test('Grosse Partien · die Grafikautomatik hält kurze Spitzen aus und gewinnt die Auflösung wieder zurück',()=>{
  require('../src/quality.js')
  const q=new K.Quality(),v={detail:'auto',items:[],game:{units:Array(1200)},reducedMotion:{matches:false},dpr:2}
  let stamp=0
  const show=(n,ms)=>{for(let i=0;i<n;i++)q.frame(v,stamp+=ms,true)}
  q.reset(1200)
  show(50,16.67);show(1,135);show(30,16.67)
  assert.equal(q.densityLevel,0)
  show(120,41)
  assert.equal(q.densityLevel,2)
  assert.equal(q.density(1920,1080,2,q.densityLevel),1)
  assert.equal(q.density(1920,1080,1,0),1)
  assert.ok(q.density(1920,1080,2,0)>1.8)
  show(1700,16.67)
  assert.equal(q.densityLevel,0)
  assert.equal(q.level,3)
  q.reset(1200)
  show(20,75)
  assert.equal(q.densityLevel,2)
  q.reset()
  v.detail='full'
  show(120,55)
  assert.equal(q.densityLevel,0)
  assert.equal(q.level,3)
})
