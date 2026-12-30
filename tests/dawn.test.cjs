'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {Writable}=require('node:stream'),{once}=require('node:events')
const {webFiles}=require('../tools/web-files.cjs')
const {index,scripts}=require('../tools/source.cjs')
const K=require('../tools/runtime.cjs')

test('The public title changes without splitting saves, replays or the room',()=>{
  assert.equal(K.gameTitle,'Kings of the Ages')
  assert.equal(K.ruleset,'Kronenfurt 10.1')
  assert.equal(K.release,'1.1')
  assert.ok(K.compatible('Kronenfurt 10.0'))
  assert.ok(K.compatible('Kronenfurt 9.9'))
  assert.ok(K.compatible(K.ruleset))
  assert.ok(index.includes('<meta name="application-name" content="'+K.gameTitle+'">'))
  assert.ok(index.includes('<title>'+K.gameTitle+' · '))
  assert.ok(index.includes('<span>KOTA</span>'))
  assert.ok(!index.includes('Kronenfurt'))
  assert.ok(scripts.indexOf('dawn-media')>=0&&scripts.indexOf('dawn')>scripts.indexOf('dawn-media'))
})

test('Local title media contain four masks, cloud texture and cropped film, with no remote references',()=>{
  require('../src/dawn-media.js')
  const {current,...layers}=globalThis.KF.dawnMedia
  assert.deepEqual(Object.keys(layers).sort(),['clouds','leaves','movement','sky','stream'])
  const sizes={clouds:[1920,240],leaves:[672,720],movement:[1408,1080],sky:[1920,432],stream:[768,1080]}
  for(const [name,data] of Object.entries(layers)){
    assert.ok(data.startsWith('data:image/png;base64,'))
    const bytes=Buffer.from(data.split(',')[1],'base64')
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],sizes[name])
  }
  assert.ok(current.startsWith('data:video/mp4;base64,'))
  const mp4=Buffer.from(current.split(',')[1],'base64')
  assert.equal(mp4.toString('ascii',4,8),'ftyp')
  assert.ok(mp4.indexOf('moov')>0&&mp4.indexOf('moov')<mp4.indexOf('mdat'))
  assert.ok(mp4.includes('vide')&&!mp4.includes('soun'))
  assert.ok(mp4.length<2*1024*1024)
})

test('The room serves byte ranges for the menu video without exposing source media',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'kota-dawn-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const url='/static/123456789abcdefabcdef123.mp4'
  fs.mkdirSync(path.join(root,'static'))
  fs.writeFileSync(path.join(root,'index.html'),'Kings of the Ages')
  fs.writeFileSync(path.join(root,url),'0123456789')
  fs.writeFileSync(path.join(root,'static/valley.mp4'),'source')
  const serve=webFiles(root)
  assert.equal(serve({url:'/static/valley.mp4'},{}),false)
  async function request(range,method='GET'){
    const meta={},chunks=[]
    const res=new Writable({write(data,_,next){chunks.push(data);next()}})
    res.setHeader=(key,value)=>{meta[key]=value}
    res.writeHead=(code,headers)=>Object.assign(meta,headers,{code})
    const done=once(res,'finish')
    assert.equal(serve({method,url,headers:{range}},res),true)
    await done
    assert.equal(meta['Accept-Ranges'],'bytes')
    if(meta.code!==416)assert.equal(meta['Content-Type'],'video/mp4')
    const body=Buffer.concat(chunks).toString()
    if(method==='GET')assert.equal(meta['Content-Length'],body.length)
    return [meta.code,meta['Content-Range'],body]
  }
  assert.deepEqual(await request('bytes=0-1'),[206,'bytes 0-1/10','01'])
  assert.deepEqual(await request('bytes=7-'),[206,'bytes 7-9/10','789'])
  assert.deepEqual(await request('bytes=-3'),[206,'bytes 7-9/10','789'])
  assert.deepEqual(await request('bytes=9-99'),[206,'bytes 9-9/10','9'])
  assert.deepEqual(await request('bytes=10-'),[416,'bytes */10',''])
  assert.deepEqual(await request('bytes=5-3'),[416,'bytes */10',''])
  assert.deepEqual(await request(undefined),[200,undefined,'0123456789'])
  assert.deepEqual(await request('bytes=0-1','HEAD'),[200,undefined,''])
})
