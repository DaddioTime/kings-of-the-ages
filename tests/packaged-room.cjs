'use strict'
// Smoke-test the extracted release in isolation, without a developer checkout.
const assert=require('node:assert/strict')
const path=require('node:path')
const root=path.resolve(process.argv[2])
const K=require(path.join(root,'tools/runtime.cjs'))
const {createRoom}=require(path.join(root,'tools/room.cjs'))

async function check(){
  const save=K.readSolo(require(path.join(root,'examples/Gatewatch.json')))
  assert.equal(save.ruleset,K.ruleset)
  assert.ok(save.paused&&save.game.settings.reigns)
  const match=new K.Game({snapshot:save.game})
  assert.equal(save.groups[1].length,20)
  assert.ok(K.isGate(match.get(save.groups[2][0]).type))
  for(const example of ['Gate-Breach','Twin-Bridges']){
    const lesson=K.readRoom(require(path.join(root,'examples',example+'.json')))
    assert.equal(lesson.places.length,2)
  }
  const room=createRoom()
  const controllers=[]
  try{
    const {host,guest,url}=await room.listen()
    const submit=async msg=>{
      const r=await fetch(url+'input',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(msg),signal:AbortSignal.timeout(15000)})
      assert.equal(r.status,200)
      const body=await r.json()
      assert.ok(!body.error,body.error)
      return body
    }
    const join=async invite=>{
      const key=new URLSearchParams(new URL(invite).hash.slice(1)).get('room')
      const {token}=await submit({kind:'join',ruleset:K.ruleset,key})
      assert.ok(token)
      const ctl=new AbortController()
      controllers.push(ctl)
      const stream=await fetch(url+'events/'+token,{signal:AbortSignal.any([ctl.signal,AbortSignal.timeout(20000)])})
      assert.equal(stream.status,200)
      assert.match(stream.headers.get('content-type'),/^text\/event-stream/)
      return token
    }
    const token=await join(host)
    await submit({kind:'config',shared:true,token})
    const other=await join(guest)
    assert.ok(token!==other)
    await submit({kind:'start',token})
    assert.equal(room.state().settings.shared,true)
    assert.deepEqual(room.state().humans,[0])
    console.log('The extracted game loads all examples and starts a shared realm with two players.')
  }finally{
    for(const ctl of controllers)ctl.abort()
    room.stop()
  }
}
check().catch(error=>{console.error(error.message);process.exitCode=1})
