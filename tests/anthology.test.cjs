'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),K=require('../tools/runtime.cjs'),A=K.anthology
const make=()=>({format:A.format,ruleset:K.ruleset,name:'Auf den Spuren der Krone',chapters:['Osten','Westen','Talfahrt'].map((name,i)=>({plan:{...K.createDraft({size:'small',seed:44070+i}),name},seat:i%2}))})
test('10.0 · campaign files contain verified maps and player seats, not progress',()=>{
  const source=make()
  source.won=['skip'];source.chapters[0].unlocked=true
  const book=A.read(source)
  assert.equal(book.chapters.length,3);assert.ok(!book.won)
  assert.equal(book.chapters[0].unlocked,undefined)
  assert.throws(()=>A.play(book,1,[]))
  assert.throws(()=>A.play(book,0.5,[]))
  const g=A.play(book,0,[])
  g.finish(1);assert.deepEqual(A.award(book,[],g),[])
  const a=A.play(book,0,[])
  a.finish(0)
  const won=A.award(book,[],a),b=A.play(book,1,won)
  assert.equal(b.me,1);assert.deepEqual(b.humans,[1])
  assert.equal(A.award(book,won,a).length,1)
  b.finish(1)
  assert.equal(A.award(book,[],b).length,0)
  assert.equal(A.award(book,won,b).length,2)
  const c=A.play(book,2,A.award(book,won,b));c.finish(-1)
  assert.equal(A.award(book,A.award(book,won,b),c).length,2)
})
test('10.0 · progress follows unchanged chapters, replay and portable save preserve the campaign link',()=>{
  const book=A.read(make()),won=A.stamps(book)
  const g=A.play(book,1,won),rec=new K.Recorder(g)
  g.begin()
  for(let i=0;i<350;i++)g.step()
  const s=K.validateSnapshot(g.snapshot()),r=new K.Game({snapshot:s,me:1}),t=K.checkTape(rec.export(g))
  assert.deepEqual(r.scenario.journey,g.scenario.journey)
  assert.deepEqual(t.initial.scenario.journey,g.scenario.journey)
  const replay=new K.Replay(t)
  replay.seek(t.end);assert.ok(replay.verified)
  book.name='Zweiter Band'
  assert.deepEqual(A.victories(book,won),won)
  const changed=structuredClone(book)
  changed.chapters[1].seat=0
  assert.deepEqual(A.victories(changed,won),won.slice(0,1))
  r.finish(1);assert.deepEqual(A.award(changed,won,r),won.slice(0,1))
  for(const modify of [j=>j.index=1.5,j=>j.index=6,j=>j.name='',j=>j.route=[],j=>j.route[1]='xxx',j=>j.route[0]='<bad>']){
    const bad=structuredClone(s);modify(bad.scenario.journey)
    assert.throws(()=>K.validateSnapshot(bad))
  }
})
test('10.0 · reject invalid chapter files before installing anything, including an unreachable scenario',()=>{
  for(const edit of [b=>b.chapters=[],b=>b.chapters=Array(13).fill(b.chapters[0]),b=>b.chapters[0].seat=2,b=>b.chapters[0].seat=-1,b=>b.chapters[0].plan.name='<tag>',b=>b.chapters[0].plan.seed=-1,b=>b.name='',b=>b.name='a'.repeat(53),b=>b.format='kronenfurt.scenario',b=>b.ruleset='foo',b=>b.chapters[1].plan.goal='capture',b=>b.chapters[0].plan.homes[0]={x:0,y:0}]){
    const f=make();edit(f);assert.throws(()=>A.read(f))
  }
  const book=make();book.chapters[2].plan.goal='ruins'
  const g=A.play(A.read(book),2,A.stamps(book))
  assert.equal(g.valley.sanctuaries.length,3)
  K.validateSnapshot(g.snapshot())
})

test('10.0 · Die drei Zeichen uses three playable scenarios with their proper seats and reproducible openings',()=>{
  const book=A.read(require('./fixtures/three-signs.json'))
  assert.deepEqual(book.chapters.map(c=>[c.plan.map,c.plan.goal,c.seat]),[
    ['pass','capture',0],['archipelago','hall',1],['river','ruins',0]
  ])
  const won=A.stamps(book)
  for(let i=0;i<book.chapters.length;i++){
    const g=A.play(book,i,won.slice(0,i)),rec=new K.Recorder(g)
    assert.ok(g.home(g.me))
    g.begin()
    for(let j=0;j<340;j++)g.step()
    assert.ok(!g.result)
    K.validateSnapshot(g.snapshot())
    const replay=new K.Replay(K.checkTape(rec.export(g)))
    replay.seek(g.tick)
    assert.ok(replay.verified)
  }
})
