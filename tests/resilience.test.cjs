'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
const {makeCrowd}=require('./stress.cjs')

test('34 + 38 · Derselbe Sammelbefehl mit kaltem und gefülltem Wegspeicher ergibt dieselbe Partie',()=>{
  const g=makeCrowd(K,'teams')
  const ids=g.people(0).map(u=>u.id)
  assert.equal(ids.length,200)
  const h=g.home(1)
  assert.ok(!K.issue(g,0,{action:'march',ids,point:{x:h.x,y:h.y}}).error)
  assert.ok(!K.issue(g,0,{action:'move',ids,point:{x:g.home().x,y:g.home().y},append:true}).error)
  for(let i=0;i<8;i++)g.step()
  assert.ok(g.nav.fields.size>0)
  const other=new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
  assert.equal(other.nav.fields.size,0)
  for(let i=0;i<55;i++){g.step();other.step()}
  assert.equal(K.worldStamp(g.snapshot()),K.worldStamp(other.snapshot()))
  g.nav.rebuild()
  assert.equal(g.nav.fields.size,0)
  for(const u of g.units)assert.ok(g.nav.free(u.x,u.y,u.team))
})

test('04 + 34 · Das gemeinsame Sichtfeld grosser Armeen stimmt pixelgenau mit der vollständigen Berechnung überein',()=>{
  const g=makeCrowd(K,'teams'),v=g.vision
  for(const i of [0,1]){
    if(i){g.settings.open=true;g.diplomacy(0,1,'offer');g.diplomacy(1,0,'accept')}
    v.known.forEach(a=>a.fill(0));v.update()
    const known=v.save(),view=v.capture()
    v.known.forEach(a=>a.fill(0));v.sight.forEach(a=>a.fill(0))
    for(const b of g.structures)v.reveal(b,b.type==='hall'?733:297)
    for(const u of g.units)v.reveal(u,u.type==='scout'?585+(g.teamPerk(u.team,'sight')?55:0):u.type==='knight'?456:u.type==='villager'?284:346)
    assert.deepEqual(v.capture(),view);assert.deepEqual(v.save(),known)
  }
})

test('29 + 37 · Gleiche Verbündete und unterschiedliche neutrale Nachbarn sind ein gültiger Speicherstand',()=>{
  const g=new K.Game({humans:[0,2],mode:'teams',open:true,fog:true})
  assert.ok(!g.diplomacy(0,1,'neutral'))
  assert.equal(g.vision.sight[0],g.vision.sight[2])
  assert.notDeepEqual(g.relations[0],g.relations[2])
  const data=K.roomSave(g,.75,true)
  const h=K.readRoom(data).game
  assert.equal(K.worldStamp(h.snapshot()),K.worldStamp(g.snapshot()))
  assert.equal(h.vision.sight[0],h.vision.sight[2])
})

test('37 + 38 · Beschädigte Aufträge, Bewohner, Tierstandorte und Forschungsdaten werden früh abgewiesen',()=>{
  const g=new K.Game({humans:[0,1],fog:true,mode:'duel'})
  g.enqueue(g.home(),'villager')
  const archive=K.roomSave(g,.75,false)
  const changes=[
    s=>delete s.nodes.find(n=>n.type==='deer').den,
    s=>s.units[0].job='unbekannt',
    s=>s.units[0].duty={kind:'patrol',points:[],next:75},
    s=>s.units[0].after=[{action:'move'}],
    s=>s.units[0].passengers={},
    s=>s.structures[0].garrison=[null],
    s=>s.structures[0].queue[0].type='ferry',
    s=>Object.assign(s.structures[0].queue[0],{type:'age',age:10}),
    s=>s.teams[0].stats.ages='',
    s=>s.teams[1].ai.reports={1:null},
    s=>s.teams[0].shipment={key:'gold'},
    s=>s.settings.limit=0,
    s=>s.units[0].stance='all',
    s=>s.units[0].previousJob={job:'march',order:null}
  ]
  for(const change of changes){
    const data=K.clone(archive)
    change(data.state)
    assert.throws(()=>K.readRoom(data),Error,String(change))
  }
})

test('39 · Eine Szenariodatei ohne erforderliches Banner ist kein gültiger Spielstand',()=>{
  const g=K.createScenario(K.createDraft(),1)
  const data={format:'kronenfurt.solo',ruleset:K.ruleset,game:g.snapshot(),speed:1,paused:true,selection:[],groups:{},camera:{...g.homes[1],zoom:1},me:1}
  assert.equal(K.readSolo(data).me,1)
  assert.throws(()=>K.readSolo({...data,me:0}))
  assert.throws(()=>K.readSolo({...data,groups:{1:'0'}}))
  data.game.scenario.plan.goal='capture'
  assert.throws(()=>K.readSolo(data))
})
