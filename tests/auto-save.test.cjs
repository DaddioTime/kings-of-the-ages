'use strict'
// Drive the real controller and generated compressor without a browser or a
// wall-clock race. Deliver replies by hand, including a stale, cancelled one.
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const K=require('../tools/runtime.cjs')
function harness(){
  let worker,writes=0
  class Worker{
    constructor(blob){this.blob=blob;worker=this}
    postMessage(raw){this.raw=raw}
    terminate(){this.done=true}
    async reply(){
      const self={postMessage:data=>this.onmessage({data})}
      vm.runInNewContext(await this.blob.text(),{self})
      self.onmessage({data:this.raw})
    }
  }
  const slots=new Map()
  const storage={get:key=>slots.get(key),set(key,packed){
    writes++
    if(this.reject>0){this.reject--;return false}
    slots.set(key,packed)
    return true
  },reject:0}
  const KF={...K,storage,loadArt:()=>new Promise(()=>{})}
  const context=vm.createContext({KF,Worker,Blob,URL:{createObjectURL:blob=>blob},setTimeout,clearTimeout})
  for(const name of ['slots','controls'])vm.runInContext(fs.readFileSync(require.resolve('../src/'+name+'.js'),'utf8'),context)
  const app=Object.create(KF.App.prototype)
  const g=new K.Game({seed:814,mode:'teams',limit:200,humans:[0],fog:true})
  while(g.units.length<300)g.addUnit('guard',1,g.home(1))
  g.begin()
  new K.Recorder(g)
  Object.assign(app,{game:g,view:{cx:300,cy:240,zoomFactor:1,selected:new Set()},groups:{},paused:false,speed:1})
  const timed=()=>{app.save('auto',true);return worker}
  return {app,g,storage,timed,writes:()=>writes}
}
test('Speicher · eine verspätete Antwort überschreibt beim Tabwechsel keinen neueren Spielstand',async()=>{
  const {app,g,timed,writes}=harness()
  const first=timed()
  assert.equal(writes(),0)
  g.step()
  assert.ok(app.save())
  assert.ok(first.done)
  await first.reply()
  assert.equal(writes(),1)
  assert.equal(app.saved('auto').game.tick,g.tick)
  assert.ok(app.saved('auto').tape)
})
test('Speicher · Hintergrund und Platzmangel behalten den eingefrorenen Spielschritt',async()=>{
  const {app,g,timed,storage,writes}=harness()
  const first=timed()
  g.step()
  await first.reply()
  assert.equal(app.saved('auto').game.tick,0)
  assert.equal(app.saved('auto').tape.end,0)
  storage.reject=1
  const second=timed()
  g.step()
  await second.reply()
  assert.equal(writes(),3)
  const lean=app.saved('auto')
  assert.equal(lean.game.tick,1)
  assert.equal(lean.tape,undefined)
  assert.ok(second.done)
})
test('Speicher · Fehler und vorzeitiges Laden sichern lokal genau einmal',()=>{
  const {app,g,timed,writes}=harness()
  const first=timed()
  first.onerror({preventDefault(){}})
  assert.ok(first.done)
  assert.equal(writes(),1)
  g.step()
  const pending=timed()
  assert.equal(app.saved('auto').game.tick,g.tick)
  assert.ok(pending.done)
  assert.equal(writes(),2)
})
