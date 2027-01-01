'use strict'
// node tools/web.cjs [new or empty output directory] [--pair]
// This builds only public game files. Server sources, recordings of matches,
// save files, room secrets, and the offline distribution stay out of it.
const fs=require('node:fs'),path=require('node:path')
const {createHash}=require('node:crypto'),z=require('node:zlib')
const {root,index,scripts,scriptTag,read,css,license,simulation,program:rules}=require('./source.cjs')
const dir=path.resolve(process.argv[2]||path.join(root,'KOTA-Web'))
if(fs.existsSync(dir)&&fs.readdirSync(dir).length)throw Error('Bitte ein neues oder leeres Web-Ziel angeben.')
for(const folder of ['static','audio'])fs.mkdirSync(path.join(dir,folder),{recursive:true})
const digest=data=>createHash('sha256').update(data).digest('hex').slice(0,24)
const paired=process.argv[3]==='--pair'
const sizes={start:0,compressed:0,sprites:0,audio:0,scenery:0,screenshots:0}
const files=new Set()
function write(name,content,kind='start'){
  if(files.has(name))return name
  files.add(name)
  const raw=Buffer.isBuffer(content)?content:Buffer.from(content)
  const file=path.join(dir,name)
  fs.writeFileSync(file,raw);sizes[kind]+=raw.length
  if(kind==='start'){
    const br=z.brotliCompressSync(raw,{params:{[z.constants.BROTLI_PARAM_QUALITY]:6}})
    fs.writeFileSync(file+'.br',br)
    fs.writeFileSync(file+'.gz',z.gzipSync(raw,{level:7}))
    sizes.compressed+=br.length
  }
  return name
}
const asset=(kind,ext,data,folder='static')=>write(folder+'/'+digest(data)+'.'+ext,data,kind)
function image(url){
  if(!url.startsWith('data:image/webp;base64,'))throw Error('Bildformat prüfen.')
  const bytes=Buffer.from(url.slice(url.indexOf(',')+1),'base64')
  if(bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP'||bytes.readUInt32LE(4)+8!==bytes.length)throw Error('WebP prüfen.')
  return bytes
}
// Reuse the authored data tables directly. Externalize only their payloads,
// never rewrite the game logic or its audio routines with text substitutions.
globalThis.KF={}
const art=scripts.filter(name=>/(^|-)art$/.test(name))
for(const name of art)require('../src/'+name+'.js')
const {art:images,...metadata}=globalThis.KF
const boot={},sheets=[]
const early=new Set('valley crest book crown flag hammer treaty guard0 helm knight0 villager0 scout0 food people wood gold stone swords shrine relic hall sheep berries castle grass vein peak crag field townBell studyLoom'.split(' '))
for(const [,key] of index.matchAll(/data-img="([\w-]+)"/g))early.add(key)
let size=0,items=[],parts=[]
function flush(){
  if(!items.length)return
  sheets.push({src:asset('sprites','bin',Buffer.concat(parts)),size,items})
  size=0;items=[];parts=[]
}
for(const [key,url] of Object.entries(images)){
  const bytes=image(url)
  if(early.has(key)||/^(?:estate\d|era(?:8|9|10)?Hall\d)$/.test(key))boot[key]=url
  else{
    if(size+bytes.length>2350000)flush()
    items.push([key,size,size+bytes.length]);parts.push(bytes);size+=bytes.length
  }
}
flush()
// The public gallery reuses the README images. Only ship their URLs in the
// initial script. The room and standalone game have no external player.
const webShots=paired?undefined:Object.fromEntries(['founding','harvest','fleet','gatewatch','attack'].map(name=>
  [name,asset('screenshots','jpg',fs.readFileSync(path.join(root,'docs',name+'.jpg')))]))
const graphics='Object.assign(globalThis.KF,'+JSON.stringify({...metadata,art:boot,webSheets:sheets,webShots})+')'
const sounds=new Set(scripts.filter(s=>s==='voices'||s==='dialects'||s==='partitur'||s.startsWith('voices-')))
function mp3(data){
  const bytes=Buffer.from(data,'base64')
  if(bytes.toString('ascii',0,3)!=='ID3'&&bytes[0]!==255)throw Error('MP3 prüfen.')
  return asset('audio','mp3',bytes,'audio')
}
globalThis.KF={}
for(const name of sounds)require('../src/'+name+'.js')
const sound=globalThis.KF
for(const bank of [sound,...Object.values(sound.voiceBanks)]){
  for(const [key,list] of Object.entries(bank.voices))bank.voices[key]=list.map(mp3)
  for(const set of bank.dialects)for(const key of Object.keys(set))set[key]=mp3(set[key])
}
for(const cue of sound.tracks)cue.data=mp3(cue.data)
sound.trumpet=mp3(sound.trumpet)
// Only request the muted current and its layer masks when motion is enabled.
globalThis.KF={}
require('../src/dawn-media.js')
const vista={}
for(const [key,data] of Object.entries(globalThis.KF.dawnMedia)){
  const video=key==='current',prefix=video?'data:video/mp4;base64,':'data:image/png;base64,'
  if(!data.startsWith(prefix))throw Error('Invalid title media: '+key)
  vista[key]=asset('scenery',video?'mp4':'png',Buffer.from(data.slice(prefix.length),'base64'))
}
const program=[rules]
for(const name of scripts){
  if(simulation.includes(name))continue
  if(art.includes(name)){
    if(name===art[0]){
      program.push(graphics,read('src/web.js'))
      if(!paired)program.push(read('src/showcase.js'))
    }
  }else if(name==='dawn-media')program.push('globalThis.KF.dawnMedia='+JSON.stringify(vista))
  else if(sounds.has(name)){
    if(name==='voices')program.push('Object.assign(globalThis.KF,'+JSON.stringify(sound)+')')
  }else program.push(read('src/'+name+'.js'))
}
const js=program.join('\n;\n')
const script=asset('start','js',js),style=asset('start','css',paired?css:css+'\n'+read('src/showcase.css'))
// A real versioned URL for browser tabs, bookmarks and pinned shortcuts.
// Keep the relative prefix so the same build can live under /kronenfurt/.
const ico=asset('sprites','ico',fs.readFileSync(path.join(root,'favicon.ico')))
const html=require('./favicon.cjs').rewriteIcons(index,(data,_,file)=>asset('sprites',path.extname(file).slice(1),data))
  .replace('<link rel="icon" sizes="16x16"', '<link rel="icon" type="image/x-icon" href="'+ico+'">\n  <link rel="icon" sizes="16x16"')
  .replace(scriptTag,'').replace(/(\n[ \t]*){3,}/g,'\n')
  .replace('<link rel="stylesheet" href="src/game.css">','<link rel="stylesheet" href="'+style+'">\n  <script defer src="'+script+'"></script>')
  .replace('</body>',()=>'<template id="font-licenses"><pre>'+license.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre></template>\n</body>')
if(!html.includes('src="'+script+'"')||/href="src\/|src="src\//.test(html))throw Error('Modulverweise prüfen.')
// Only the private two-seat build advertises the room. Both pages share
// the same hashed browser files, cache and relative API paths.
if(paired){
  fs.mkdirSync(path.join(dir,'raum'))
  write('raum/index.html',html.replace('<head>','<head>\n  <base href="../">\n  <meta name="kronenfurt-pair" content="room">'))
}
write('index.html',paired?html.replace('<head>','<head>\n  <meta name="kronenfurt-pair" content="home">'):html)
fs.copyFileSync(path.join(root,'favicon.ico'),path.join(dir,'favicon.ico'))
console.log(JSON.stringify({sprites:Object.keys(images).length,early:Object.keys(boot).length,sheets:sheets.length,files:files.size,sizes}))
