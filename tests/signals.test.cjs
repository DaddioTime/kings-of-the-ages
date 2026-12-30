'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
const {teamSignals}=require('../tools/social.cjs')
const sender=(id)=>({id,stream:true,mail:[]})
const point={x:42,y:91}
function party(coop=false){
  let now=0
  const players=[0,1,2,3].map(sender)
  const g={clock:114,W:100,H:100,teams:players,allied:(a,b)=>a%2===b%2}
  const send=teamSignals(()=>players,p=>coop?0:p.id,(p,m)=>p.mail.push(m),()=>now)
  return {players,g,send:(p,m)=>send(g,p,m),advance:n=>{now+=n}}
}
test('Every team call is an allowlisted private code and point, even in pause',()=>{
  const {players:[a,b,c,d],send,advance}=party()
  for(const type of Object.keys(K.mapSignals)){
    const req={type,point:{...point,token:'no'},from:3,team:1,text:'no'}
    assert.equal(send(a,req).delivered,1)
    const got=c.mail.at(-1)
    assert.deepEqual(JSON.parse(JSON.stringify(got)),{kind:'mapSignal',type,from:0,team:0,point,clock:114,id:c.mail.length})
    assert.ok(send(a,req).error)
    advance(2000)
  }
  assert.equal(a.mail.length,8);assert.equal(b.mail.length+d.mail.length,0)
})
test('Forged acknowledgements, invalid targets, spectators and former allies cannot send',()=>{
  const {players:[a,b,c],g,send,advance}=party()
  const msg={type:'signalHelp',point}
  for(const value of [{type:'__proto__',point},{type:'danger',point},{type:'signalHelp'},null,...[NaN,Infinity,-1,101,null,'20'].map(x=>({...msg,point:{x,y:1}}))])assert.ok(send(a,value).error)
  assert.ok(send({...a,watch:true},msg).error)
  send(a,msg)
  const reply={type:'signalReply',reply:1,point:{x:99,y:99}}
  assert.ok(send(b,reply).error)
  assert.ok(send(a,reply).error)
  assert.equal(send(c,reply).delivered,1)
  assert.deepEqual(a.mail[1].point,point)
  assert.equal(c.mail[1].reply,1)
  advance(2000)
  assert.ok(send(c,reply).error)
  send(a,msg);advance(61000)
  assert.ok(send(c,{...reply,reply:3}).error)
  send(a,msg);g.allied=()=>false
  assert.ok(send(c,{...reply,reply:4}).error)
  assert.ok(send(a,msg).error)
})
test('Campaign partners share one realm but retain separate seats and confirmations',()=>{
  const {players:[a,b,c,d],send}=party(true)
  c.stream=d.stream=false
  assert.equal(send(b,{type:'signalBridge',point}).delivered,1)
  assert.deepEqual([a.mail[0].from,a.mail[0].team],[1,0])
  assert.equal(send(a,{type:'signalReply',reply:1}).delivered,1)
  assert.equal(b.mail[1].from,0)
})
