'use strict'
// Check motion and artwork with the real simulation clock, without a browser.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
K.View=class {}
for(const key of require('../tools/source.cjs').scripts)if(/(^|-)art$/.test(key))require('../src/'+key+'.js')
require('../src/motion.js')
for(const module of ['actors','facades','woodland','materials','quality','seasons','backdrop']){
  require('../src/'+module+'.js')
}
const jobs=['Build','Chop','Mine','Pick','Sow','Reap','Gather','Repair']
const animals=['cow','sheep','goat','deer','boar']
const tau=2*Math.PI
function stage(type='villager',args={}){
  const o={kind:animals.includes(type)?'node':'unit',team:0,type,id:3,x:120,y:80,w:26,
    facing:1,walking:true,...args}
  const view=new K.View()
  const t={x:o.x,y:o.y,px:o.x,py:o.y}
  Object.assign(view,{
    z:2,quality:new K.Quality(),selected:new Set(),time:0,
    game:{clock:0,seed:0,get(){},visible:()=>false},
    motion:{now:0,tracks:new Map([[o.id,t]])}
  })
  function show(){
    const {px:x,py:y}=view.motion.tracks.get(o.id)
    const i={o,x,y,key:type,depth:o.y,w:34,h:42,anchor:.94}
    view.pose(i)
    return i
  }
  function move(dx,dy,dt=K.STEP){
    view.game.clock+=dt
    view.motion.now=view.time=view.game.clock
    t.fromX=o.x;t.fromY=o.y
    t.x=t.px=o.x+=dx;t.y=t.py=o.y+=dy
    t.step=Math.hypot(dx,dy/K.ASPECT);t.moving=t.step>.001;t.interval=dt
    return show()
  }
  return {view,t,o,show,move}
}
test('7.1 · Eine ausgelassene Zeichnung beschleunigt den Rückweg auch in ruhiger Ansicht nicht',()=>{
  const {view,o,show}=stage('villager',{cargo:'food',carry:20,stride:0})
  const m=view.motion=new K.Motion()
  view.reducedMotion={matches:false};view.detail='quiet'
  const start=o.x,leg=K.units.villager.speed*K.STEP
  function render(tick,partial){
    view.game.tick=tick;view.game.clock=tick*K.STEP;view.partial=partial
    m.frame(view);m.sample(o)
    return show()
  }
  render(0,0)
  o.x+=4*leg;o.stride+=4*leg
  const i=render(4,K.STEP/2)
  assert.ok(Math.abs(i.x-start-3.5*leg)<1e-6)
  assert.ok(Math.abs(m.tracks.get(o.id).phase-3.5*leg)<1e-6)
  o.x+=3*leg;o.stride+=leg
  const j=render(5,K.STEP/2)
  assert.ok(j.x>i.x&&j.x-i.x<=1.25*leg+1e-6)
  assert.equal(render(5,K.STEP/2).x,j.x)
})
test('7.1 · Ein kurzer Halt zeigt den Korb auf der Ankunftsseite und endet mit der Spielzeit',()=>{
  const m=new K.Motion(),o={id:2,type:'villager',x:0,y:0,walking:true,carry:12,cargo:'food',facing:-1}
  m.tick=0;m.now=0
  const t=m.sample(o)
  assert.match(m.worker(o,t,{}),/^villagerfood/)
  o.cargo='';o.carry=0;o.facing=1
  m.deposit(o,{key:'food'},0)
  m.now=.05
  assert.equal(m.worker(o,t,{}),'villagerfood1')
  assert.equal(t.handover.left,true)
  m.now=.11
  assert.match(m.worker(o,t,{}),/^villagerWalk/)
  assert.equal(t.handover,null)
})
test('Alle Spielrollen und Arbeitsabläufe besitzen vollständige Bildfolgen',()=>{
  const skins=['levy','leather','mailguard','royalguard','imperialguard','fieldbow','chiefbow','trailrider','pathrider',
    'yeomanElite','repeaterElite','elephantElite','veteran','ranger','paladin','reinforced']
  const roles=new Set([...Object.keys(K.units),...animals,...skins])
  assert.equal(roles.size,59)
  let cycles=0
  for(const name of roles){
    const acts=K.paintActions(name)
    assert.ok(acts.includes('walk')&&acts.includes('rest'))
    for(const act of acts){
      cycles++
      for(const away of [true,false]){
        const frames=K.paintSequence(name,act,away)
        assert.ok(frames.length>0)
        for(const key of frames)assert.ok(K.art[key]?.startsWith('data:image/webp;base64,'),name+' '+act+' '+key)
      }
    }
  }
  assert.equal(cycles,189)
})
test('7 · Alle Einheiten drehen korrekt in die acht Himmelsrichtungen',()=>{
  for(const type of [...Object.keys(K.units),...animals]){
    for(let dir=0;dir<8;dir++){
      const phi=dir*tau/8
      const {move}=stage(type)
      const i=move(2.9*Math.cos(phi),2.9*K.ASPECT*Math.sin(phi))
      assert.equal(i.track.dir,dir,type)
      assert.ok(Number.isFinite(i.top+i.x+i.anchor+i.depth)&&i.h>0&&i.w>0,type)
    }
  }
})
test('7 · Eine Pause verändert weder den Stützfuss noch den Schritttakt',()=>{
  const {show,move,t}=stage()
  move(4,0)
  for(let j=0;j<7;j++)move(3.4,-.1)
  const first=show(),pivot=t.pose.x
  assert.ok(pivot>120)
  for(let j=0;j<24;j++){
    const i=show()
    assert.equal(t.pose.x,pivot)
    assert.equal(i.y,first.y)
    assert.equal(i.top,first.top)
    assert.equal(i.x,first.x)
  }
})
test('7 · Eine Kehrtwende durchläuft Zwischenrichtungen und läuft sanft aus',()=>{
  const {move,t,o}=stage()
  move(0,0)
  const run=Array.from({length:22},()=>move(1.48,0,.02).track.speed)
  assert.ok(run[3]<run[20]&&run[20]>70)
  const reverse=Array.from({length:28},()=>move(-1.48,0,.02).track.dir)
  assert.ok(new Set(reverse).size>=4)
  assert.equal(reverse.at(-1),4)
  o.walking=false
  const target=o.x
  const p=move(0,0,.02).x
  assert.ok(p>target)
  for(let j=0;j<32;j++)move(0,0,.02)
  assert.ok(Math.abs(t.pose.x-target)<.01&&t.pose.speed<.1)
  assert.equal(t.pose.act,'rest')
})
test('Alle acht Arbeiten, Anmarsch und Übergaben verwenden passende Werkzeuge und Lasten',()=>{
  const m=new K.Motion()
  m.newMotion=true
  const o={id:4,type:'villager',working:true,walking:false},t={phase:0}
  const game={clock:0,get:()=>target,gathering:()=>1,farmWork:()=>1}
  const wood=Object.keys(K.goods).find(k=>K.goods[k]==='wood')
  const sources=[null,wood,'rock','berries','farm','farm','sheep',null]
  const target={}
  for(const [j,act] of jobs.entries()){
    target.type=sources[j]
    o.job=act==='Repair'?'repair':act==='Build'||act==='Sow'?'build':'harvest'
    const frames=new Set()
    for(let n=0;n<120;n++){
      game.clock=m.now=o.timer=n/60
      const key=m.worker(o,t,game)
      assert.equal(t.act,act)
      assert.ok(K.paintSequence('villager',act).includes(key),key)
      frames.add(key)
    }
    assert.equal(frames.size,4)
  }
  o.working=false;o.carry=7;o.walking=true
  for(const cargo of K.resources){
    o.cargo=cargo
    for(let n=0;n<4;n++){
      t.phase=8*n
      assert.equal(m.worker(o,t,game),'villager'+cargo+n)
    }
  }
})
test('Reiter behalten die richtige Ausrüstung beim Anhalten und beim Angriff',()=>{
  const m=new K.Motion()
  m.newMotion=true
  for(const type of [...K.riders,'mountain']){
    const u={type,walking:true}
    const sequence=K.paintSequence(type,'walk')
    for(let j=0;j<8;j++)assert.equal(m.walkFrame(u,{phase:j*78/8},type,0),sequence[j])
    u.action=.32
    assert.equal(m.walkFrame(u,{phase:0},type,3),type+'3')
    u.walking=false;u.action=0
    assert.equal(m.walkFrame(u,{phase:0},type,0),type+'0')
  }
})
test('Tiere ruhen, grasen, horchen auf und fliehen, die Pause friert sie ein',()=>{
  for(const name of animals){
    const m=new K.Motion(),breed=name==='goat'||name==='cow'
    const n={id:1,type:breed?'sheep':name,breed:breed?name:null,w:28,x:0,y:0}
    m.newMotion=true;m.tick=0;m.now=0
    const rest=m.animal(n)
    assert.ok(K.art[rest.key])
    m.now=24;m.tick=480
    assert.equal(m.animal(n).key,K.paintSequence(name,'sit')[0])
    n.alert=35
    assert.equal(m.animal(n).key,K.paintSequence(name,'alert')[0])
    n.runUntil=31;n.x=22;m.tick+=5;m.now+=.26
    const step=m.animal(n)
    assert.equal(m.tracks.get(n.id).act,'run')
    assert.ok(K.paintSequence(name,'run').includes(step.key))
    assert.deepEqual(m.animal(n),step)
    n.claimed=true;n.fellAt=25
    assert.equal(m.animal(n).key,K.carcass(n))
  }
})
test('7 · Sichtweite, Wind und Schnee bleiben unabhängig vom Grafikmodus',()=>{
  const g={settings:{weather:'snow'},seed:4711}
  assert.equal(K.deposits(g,0).cover,0)
  assert.ok(K.deposits(g,4).cover<K.deposits(g,11).cover)
  assert.equal(K.deposits(g,70).cover,1)
  g.settings.weather='rain'
  assert.ok(K.deposits(g,5).wet<K.deposits(g,19).wet)
  g.settings.weather='change'
  const climate=K.deposits(g,544.55)
  K.deposits(g,2864)
  assert.deepEqual(K.deposits(g,544.55),climate)
  const sky={time:7.2,wind:.8,bearing:.79}
  assert.equal(K.windAt(sky,12,49,1),K.windAt({...sky,time:6.2},12,49))
  assert.notEqual(K.windAt(sky,120,35),K.windAt(sky,780,35))
  assert.ok(K.windAt({...sky,bearing:-1},44,20)<0)
  assert.equal(K.windAt({...sky,quiet:true},44,20),0)
})
test('9.6 · Dächer tauen langsamer ab und sehen beim Zurückspulen gleich aus',()=>{
  const g={settings:{weather:'change'},seed:0}
  const winter=K.deposits(g,1005),thaw=K.deposits(g,1145)
  assert.ok(winter.roof>.96&&winter.cover===1)
  assert.ok(thaw.cover===0&&thaw.roof>.3&&thaw.roof<winter.roof)
  assert.ok(K.deposits(g,1180).roof<thaw.roof)
  assert.deepEqual(K.deposits(g,1145),thaw)
})
test('7 · Gleiche Parzellen zeigen nach dem Laden dieselben Wohnhäuser',()=>{
  for(let age=1;age<=5;age++){
    const lots=Array.from({length:12},(_,id)=>({team:0,id:id+22}))
    const appearances=lots.map(o=>K.houseStyle(o,913,age))
    assert.ok(new Set(appearances).size>=3)
    assert.deepEqual(appearances,K.clone(lots).map(o=>K.houseStyle(o,913,age)))
  }
})
test('7 · Automatik senkt bei Überlastung Details und holt sie bei Reserve wieder zurück',()=>{
  const v={detail:'auto',reducedMotion:{matches:false},items:[]}
  const q=new K.Quality()
  let stamp=0
  for(let i=0;i<80;i++)q.frame(v,stamp+=38,true)
  assert.equal(q.level,0)
  for(let i=0;i<850;i++)q.frame(v,stamp+=16.67,true)
  assert.equal(q.level,3)
  v.detail='full'
  for(let i=0;i<100;i++)q.frame(v,stamp+=84,true)
  assert.equal(q.level,3)
  v.reducedMotion.matches=true;q.start(v)
  assert.equal(q.level,0)
  assert.equal(K.normalSpeed,.4)
})
test('7 · Bildschirmtakt bremst 75, 90 und 144 Hz nicht auf jedes zweite oder dritte Bild',()=>{
  for(const hz of [30,50,60,75,90,100,120,144,165,240]){
    const q=new K.Quality(),pictures=[]
    for(let f=0;f<hz*10;f++)if(q.due(1000*f/hz,1000/60,false))pictures.push(f)
    assert.ok(Math.abs(pictures.length-Math.min(60,hz)*10)<=1,hz+' Hz: '+pictures.length)
    for(let j=1;j<pictures.length;j++)assert.ok(pictures[j]-pictures[j-1]<=Math.ceil(hz/60),hz+' Hz')
    assert.ok(q.due(15203,1000/60,false))
    assert.ok(!q.due(15204,1000/60,false))
    assert.ok(q.due(15205,1000/60,true))
    assert.ok(q.due(15215,450,false))
    assert.ok(!q.due(15505,450,false))
    assert.ok(q.due(15506,1000/60,false))
    assert.ok(q.due(0,1000/60,false))
  }
})
test('7 · Tiere einer Herde wechseln Blickrichtung und Schritttakt individuell',()=>{
  const phases=new Set(),directions=new Set()
  for(let id=1;id<=15;id++){
    const {show}=stage('sheep',{id})
    directions.add(show().track.dir)
    phases.add(Array.from({length:50},(_,i)=>K.grazingFrame(i/10,id)).join(''))
  }
  assert.ok(directions.size>=7)
  assert.ok(phases.size>=12)
})
test('7 · Leicht ungleichmässige 60-Hz-Signale überspringen keine Bilder',()=>{
  const q=new K.Quality()
  let t=0
  for(let f=0;f<360;f++){
    t+=1000/60+1.12*Math.cos(f*.981)
    assert.ok(q.due(t,1000/60,false),f)
  }
})
test('7 · Stimmen der Siedler bleiben nach dem Laden erhalten',()=>{
  for(const part of ['audio','speech'])require('../src/'+part+'.js')
  const sound=new K.Sound(),names=new Set()
  for(const seed of [0,47,1552,415831,134512132]){
    const g=new K.Game({map:'plains',mode:'duel',size:'small',seed})
    const copy=new K.Game({snapshot:g.snapshot()})
    for(const u of g.people(0,'villager')){
      sound.identity(g)
      const actor=sound.voiceFor(u)
      names.add(actor)
      assert.equal(actor,Math.abs(u.id+u.team+g.seed)%3===1?'hanna':'danko')
      sound.identity(copy)
      assert.equal(sound.voiceFor(copy.get(u.id)),actor)
    }
  }
  assert.deepEqual(names,new Set(['hanna','danko']))
})
