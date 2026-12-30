'use strict'
// Exercise the exact UI script with a deterministic worker queue. A slow
// response can arrive after the setup form has been rebuilt in a new language.
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const source=fs.readFileSync(require.resolve('../src/map-preview.js'),'utf8')

function setup(){
  const timers=new Set(),workers=[],loads=[]
  class PreviewWorker{
    constructor(){workers.push(this)}
    postMessage(opts){loads.push(opts.seed)}
    terminate(){this.closed=true}
    finish(){
      this.onmessage({data:{nx:1,ny:1,heights:[0],starts:[],material:[],ridges:[],walls:[]}})
    }
  }
  const K={landscapes:['river'],previewRules(){},t:name=>name,random:()=>()=>.5,
    Game:class{
      constructor(){
        this.terrain={box:{left:0,top:0,width:1,height:1},wet:()=>false}
        this.nodes=[];this.decor=[];this.structures=[];this.homes=[]
      }
    }}
  vm.runInNewContext(source,{KF:K,Blob,URL:{createObjectURL:()=>'blob:local'},Worker:PreviewWorker,
    setTimeout(fn){timers.add(fn);return fn},clearTimeout(fn){timers.delete(fn)}})
  const canvas=()=>{
    const note={},ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},
      createRadialGradient:()=>({addColorStop(){}}),fillRect(){}}
    return {isConnected:true,dataset:{},parentElement:{querySelector:()=>note},getContext:()=>ctx,setAttribute(){},note}
  }
  const request=(el,seed,map='river')=>{
    K.matchPreview.preview(el,{map,seed})
    for(const f of [...timers]){timers.delete(f);f()}
  }
  return {canvas,request,workers,loads,stop:K.matchPreview.stop}
}

test('The setup reuses the loaded preview worker until the game starts',()=>{
  const {canvas,request,workers,loads,stop}=setup(),el=canvas()
  request(el,42)
  workers[0].finish()
  request(el,43)
  assert.equal(workers.length,1)
  assert.deepEqual(loads,[42,43])
  workers[0].finish()
  assert.equal(el.dataset.mapReady,'43')
  stop()
  assert.ok(workers[0].closed)
})

test('Changing languages and seeds paints only the last requested canvas, with no duplicate work',()=>{
  const {canvas,request,workers,loads}=setup(),old=canvas(),fresh=canvas()
  request(old,42);old.isConnected=false
  request(fresh,42)
  assert.deepEqual(loads,[42])
  workers[0].finish()
  assert.equal(old.dataset.mapReady,undefined)
  assert.equal(fresh.dataset.mapReady,'42')
  request(fresh,43);request(fresh,44);request(fresh,45)
  workers[0].finish()
  assert.equal(fresh.dataset.mapReady,undefined)
  assert.deepEqual(loads,[42,43,45])
  workers[0].finish()
  assert.equal(fresh.dataset.mapReady,'45')
  request(fresh,46);request(fresh,47,'unknown')
  workers[0].finish()
  assert.equal(fresh.dataset.mapReady,'hidden')
  assert.equal(fresh.note.hidden,false)
})

test('An interrupted preview uses the local fallback and stale replies cannot replace it',()=>{
  const {canvas,request,workers,stop}=setup(),a=canvas(),b=canvas()
  request(a,51)
  stop()
  request(b,52)
  workers[0].finish()
  assert.equal(a.dataset.mapReady,undefined)
  assert.equal(b.dataset.mapReady,undefined)
  workers[1].onerror({preventDefault(){}})
  assert.equal(b.dataset.mapReady,'52')
  assert.ok(b.note.hidden)
})
