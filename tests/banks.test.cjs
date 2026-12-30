'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
const restore=g=>new K.Game({snapshot:K.validateSnapshot(structuredClone(g.snapshot()))})
const play=(g,seconds)=>{for(let i=0;i<Math.round(seconds/K.STEP);i++)g.step()}
const xy=o=>({x:o.x,y:o.y})
const connected=(nav,a,b,id=1)=>{
  const left=nav.districtOf(a,id),right=nav.districtOf(b,id)
  assert.ok(left&&right,'Die Prüfpunkte müssen begehbar bleiben')
  return left===right
}
function field(options={}){
  const g=new K.Game({map:'river',mode:'duel',size:'small',seed:44070,procedural:true,humans:[0,1],
    fog:false,weather:'clear',startAge:4,stocks:'rich',housing:25,limit:200,peace:20,
    victory:'hall',relicMode:'off',...options})
  const near=o=>o.x>1080&&o.x<2190&&o.y>540&&o.y<1420
  g.nodes=g.nodes.filter(o=>!near(o))
  g.decor=g.decor.filter(o=>!near(o))
  g.fauna=g.nodes.filter(o=>K.wild(o.type))
  g.nav.resources()
  return g
}
// The river forms the fourth side. Walking around the far end of the
// test wall or over another bridge must not give access to the enclosure.
function yard({y=876,tree={x:1772,y:876},type='wall',older=false,door=false,seed=44070}={}){
  const g=field({seed,...(older?{bankWalls:false,humans:[0]}:{})})
  const west=y=>g.terrain.riverX(y)-g.terrain.waterRadius(y)
  const water=y=>({x:west(y)+18,y}),a=K.snap(type,{x:1220,y}),b=K.snap(type,{x:1220,y:1182})
  const inner={x:1420,y:(y+1182)/2},outer={x:west(y)-154,y:y-126}
  if(tree){
    g.nodes.push(g.create({...tree,kind:'node',type:'fir',w:88,r:15,amount:540,team:-1,flip:false}))
    g.nav.resources()
  }
  const place=(start,end,gate=false)=>{
    const p=g.wallPlan(0,type,start,end,gate),wallRun=g.nextId
    assert.equal(p.error,'')
    return p.tiles.map(o=>Object.assign(g.addBuilding(o.type,0,o,true),{axis:o.axis,wallRun}))
  }
  place(b,older?{x:west(1182)-48,y:1182}:water(1182))
  const gate=place(a,b,door).find(o=>K.isGate(o.type))
  if(older)place(a,{x:west(y)-45,y})
  const workers=g.people(0,'villager')
  workers.forEach((u,i)=>Object.assign(u,{x:1380+i*38,y:inner.y}))
  g.rebuild();g.refreshObjectives();g.begin()
  const cmd={action:'build',type,start:a,point:water(y),ids:workers.map(u=>u.id)}
  return {g,cmd,inner,outer,gate,tree}
}

test('Ufer · beide Zugrichtungen und Baustoffe, nur trockene Felder, korrekter Preis und Torzugang',()=>{
  for(const type of ['wall','palisade'])for(const reverse of [false,true]){
    const {g,cmd,inner,outer,gate}=yard({type,door:true})
    const plan=g.wallPlan(0,type,cmd.start,cmd.point)
    if(reverse)[cmd.start,cmd.point]=[cmd.point,cmd.start]
    const p=g.wallPlan(0,type,cmd.start,cmd.point)
    assert.equal(p.error,'')
    assert.deepEqual(p.tiles.map(xy),reverse?plan.tiles.map(xy).reverse():plan.tiles.map(xy))
    assert.ok(p.tiles.every(o=>!g.terrain.wet(o.x,o.y,12)&&!g.terrain.onBridge(o.x,o.y)))
    assert.ok(connected(g.nav,inner,outer))
    const tip=plan.tiles.at(-1),survey=g.wallSurvey(0,p.tiles),grid=g.nav.projectWalls(0,p.tiles)
    const mark=survey.rims.get(K.tileAt(tip)).find(o=>o.bank)
    assert.ok(g.terrain.wet(mark.x,mark.y))
    assert.ok(!connected(grid,inner,outer))
    const good=type==='wall'?'stone':'wood',before=g.teams[0].resources[good]
    const {sites,error}=K.issue(g,0,cmd)
    assert.ok(!error,error)
    assert.equal(before-g.teams[0].resources[good],sites.length*K.buildings[type].cost[good])
    assert.deepEqual(g.nav.rim.get((reverse?sites[0]:sites.at(-1)).id),[mark])
    const repeat=g.wallPlan(0,type,cmd.start,cmd.point)
    assert.equal(repeat.tiles.length,0)
    assert.match(repeat.error,/bereits bis ans Ufer/)
    assert.ok(!connected(g.nav,inner,outer))
    assert.ok(connected(g.nav,inner,outer,0))
    g.toggleGate(gate)
    assert.ok(!connected(g.nav,inner,outer,0))
    play(g,65)
    assert.ok(sites.every(b=>b.done))
    assert.equal(g.wallPlan(0,type,cmd.start,cmd.point).tiles.length,0)
    assert.ok(!connected(restore(g).nav,inner,outer))
    g.toggleGate(gate)
    assert.ok(connected(g.nav,inner,outer,0))
    assert.ok(!connected(g.nav,inner,outer))
  }
})

test('Ufer · enger Bogen um den letzten Baum, geschlossene Baustelle, Laden und Wiederholung',()=>{
  for(const [y,x,ty] of [[876,1741,883],[876,1783,883],[900,1725,935],[948,1753,934]]){
    const {g,cmd,inner,outer,tree}=yard({y,tree:{x,y:ty}})
    const n=g.nodes.find(o=>o.x===tree.x&&o.y===tree.y)
    const tap=g.wallPlan(0,'wall',cmd.start,tree)
    assert.equal(tap.error,'')
    assert.ok(!connected(g.nav.projectWalls(0,tap.tiles),inner,outer))
    const record=new K.Recorder(g),{sites,error}=K.issue(g,0,cmd)
    assert.ok(!error,error)
    assert.equal(n.amount,540,'Der Bauauftrag rodet keinen Baum')
    play(g,20)
    const saved=restore(g)
    play(g,40);play(saved,40)
    assert.ok(sites.every(o=>o.done),'Alle Segmente einschliesslich Innenknick')
    assert.equal(K.worldStamp(saved.snapshot()),K.worldStamp(g.snapshot()))
    const file=record.export(g),replay=new K.Replay(K.checkTape(file))
    replay.seek(file.end)
    assert.ok(replay.verified)
    assert.ok(n.amount>0,'Nach Fertigstellung dürfen die Siedler bereits Holz sammeln')
    n.amount=0;g.nav.resources();g.rebuild()
    assert.ok(!connected(g.nav,inner,outer),'Das feste Mauerende hält auch ohne den Baum')
  }
})

test('Ufer · das letzte Stück zwischen vorhandener Mauer, Tanne und Wasser lässt sich einzeln nachbauen',()=>{
  const {g,cmd,inner,outer}=yard()
  const run=g.nextId,plan=g.wallPlan(0,'wall',cmd.start,cmd.point)
  const tip=plan.tiles.slice(0,-1).map(o=>Object.assign(g.addBuilding('wall',0,o,true),{axis:o.axis,wallRun:run})).at(-1)
  g.rebuild()
  assert.ok(connected(g.nav,inner,outer))
  const before=g.teams[0].resources.stone
  const [hole]=g.breaches()
  assert.ok(hole?.path?.length,'Ein begehbarer Spalt zur Flusskante bleibt markiert')
  const quote=g.sealQuote(0,hole)
  assert.equal(quote.tiles.length,1)
  assert.equal(quote.cost.stone,7)
  const repair={...cmd,start:xy(tip)}
  const {sites,error}=K.issue(g,0,repair)
  assert.ok(!error,error)
  assert.equal(sites.length,1)
  play(g,30)
  assert.ok(sites[0].done&&!connected(g.nav,inner,outer))
  assert.ok(K.issue(g,0,repair).error)
  assert.equal(before-g.teams[0].resources.stone,K.buildings.wall.cost.stone)
})

test('Ufer · ein Wachturm an der Ecke des letzten Stücks darf den Uferanschluss nicht aufheben',()=>{
  for(const first of [true,false]){
    const {g,cmd,inner,outer}=yard({y:1007,tree:null,seed:44072})
    const at=K.snap('tower',{x:1736,y:959})
    const tower=()=>{
      assert.equal(g.canBuild(0,'tower',at),'')
      g.addBuilding('tower',0,at,true)
      g.rebuild()
    }
    if(first)tower()
    const p=g.wallPlan(0,'wall',cmd.start,cmd.point),tip=p.tiles.at(-1)
    assert.equal(p.error,'')
    const survey=g.wallSurvey(0,p.tiles)
    if(first)assert.ok(survey.around.get(tip).some(o=>o.type==='tower'))
    assert.ok(connected(g.nav,inner,outer))
    assert.ok(!connected(g.nav.projectWalls(0,p.tiles),inner,outer))
    const rim=survey.rims.get(K.tileAt(tip))
    assert.ok(rim?.some(o=>o.bank))
    const {sites,error}=K.issue(g,0,cmd)
    assert.ok(!error,error)
    play(g,65)
    assert.ok(sites.every(o=>o.done))
    if(!first)tower()
    assert.deepEqual(g.nav.rim.get(sites.at(-1).id),rim)
    assert.ok(!connected(g.nav,inner,outer))
    assert.ok(!connected(restore(g).nav,inner,outer))
  }
})

test('Ufer · See, Insel und Meeresbucht bleiben auf dem Wasser schiffbar',()=>{
  for(const [map,x,y] of [['lakes',1440,470],['archipelago',1660,1060],['coast',1610,1060]]){
    const g=field({map})
    g.nodes=[];g.decor=[];g.fauna=[];g.nav.resources()
    const water=g.sea.cells.slice()
    assert.ok(g.terrain.wet(x,y)&&g.sea.free(x+40,y))
    const {sites,error}=g.buildLine(0,'wall',{x:x-360,y},{x,y},g.people(0,'villager'))
    assert.ok(!error,error)
    const tip=sites.at(-1)
    assert.ok(!g.terrain.wet(tip.x,tip.y)&&g.nav.rim.get(tip.id).some(p=>p.bank))
    assert.ok(water.every((cell,i)=>g.sea.cells[i]===cell),map)
  }
})

test('Ufer · laufender Befehl für 96 Feinde, erneuter Anmarsch und Durchgang erst nach der Bresche',()=>{
  const {g,cmd,inner,outer}=yard()
  const soldiers=Array.from({length:96},(_,i)=>{
    const p={x:outer.x-260+i%12*30,y:outer.y-150+Math.floor(i/12)*23}
    return g.addUnit('guard',1,g.nav.closest(p,p,1))
  })
  g.rebuild()
  const march=()=>assert.ok(!K.issue(g,1,{action:'move',point:inner,ids:soldiers.map(o=>o.id)}).error)
  const inside=()=>soldiers.filter(o=>o.x>1265&&o.x<1750&&o.y>940&&o.y<1140).length
  march();play(g,1)
  const {sites,error}=K.issue(g,0,cmd)
  assert.ok(!error,error)
  for(let n=0;n<60;n++){
    play(g,1)
    assert.equal(inside(),0)
    if(n===45)march()
  }
  assert.ok(sites.every(o=>o.done))
  assert.ok(!connected(g.nav,inner,outer))
  const last=sites.at(-1)
  assert.ok(g.nav.rim.has(last.id))
  last.hp=0;g.cleanup()
  assert.ok(!g.nav.rim.has(last.id))
  assert.ok(connected(g.nav,inner,outer))
  march();play(g,35)
  assert.ok(inside()>60,'Die Truppen gehen durch die echte Öffnung')
})

test('Ufer · keine Bauten im Fluss, auf Brücken oder auf unbekanntem Land, keine Abbuchung bei Ablehnung',()=>{
  const g=field(),t=g.terrain,by=t.bridges[1],y=1060,x=t.riverX(y)
  const bank={x:x-355,y},point={x,y},stone=g.teams[0].resources.stone
  const bridge={x:t.riverX(by),y:by}
  const invalid=(a,b)=>assert.ok(g.buildLine(0,'wall',a,b).error)
  invalid(point,point)
  invalid(bank,{x:x+320,y})
  invalid({x:bridge.x-360,y:by},bridge)
  for(const type of ['tower','gate','house','wall','palisade'])assert.ok(g.canBuild(0,type,point))
  assert.ok(g.nav.free(bridge.x,bridge.y))
  assert.equal(g.canBuild(0,'trestle',point),'')
  const deck=g.addBuilding('trestle',0,g.siteAt('trestle',point),true)
  g.rebuild()
  invalid(bank,point)
  assert.ok(g.nav.free(deck.x,deck.y))
  assert.equal(g.teams[0].resources.stone,stone)
  const fog=field({fog:true})
  assert.ok(!fog.charted(point,0))
  assert.ok(fog.wallPlan(0,'wall',bank,point).error)
})

test('Ufer · alte Solopartie bleibt bis zur Umstellung offen, der Wechsel wird mitgespeichert',()=>{
  const {g,inner,outer}=yard({y:972,tree:null,older:true})
  assert.ok(connected(g.nav,inner,outer))
  const game=restore(g),tape=new K.Recorder(game)
  assert.ok(!game.settings.bankWalls&&K.canAdoptBanks(game,0))
  assert.ok(connected(game.nav,inner,outer))
  play(game,1)
  assert.ok(!K.issue(game,0,{action:'adoptBanks'}).error)
  assert.ok(!connected(game.nav,inner,outer))
  assert.ok(!K.canAdoptBanks(game,0))
  play(game,4)
  const file=tape.export(game),replay=new K.Replay(K.checkTape(file))
  replay.seek(file.end)
  assert.ok(replay.verified)
  assert.ok(!connected(restore(game).nav,inner,outer))
  assert.ok(connected(g.nav,inner,outer))
  const room=field({bankWalls:false})
  assert.ok(!K.canAdoptBanks(room,0)&&K.issue(room,0,{action:'adoptBanks'}).error)
})
