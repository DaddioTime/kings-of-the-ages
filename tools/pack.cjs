// node tools/pack.cjs [ziel.html] · no runtime packages required
const fs=require('node:fs'),path=require('node:path')
const {root,read,scriptTag,index,css,license,program,simulation}=require('./source.cjs')
const target=process.argv[2]?path.resolve(process.argv[2]):path.resolve(root,'Kings-of-the-Ages.html')
function embed(file){
  if(simulation.includes(path.basename(file,'.js')))return file==='src/rules.js'?'<script>\n'+program+'\n</script>':''
  return '<script>\n'+read(file)+'\n</script>'
}
const html=require('./favicon.cjs').embed(index)
  .replace(/<link rel="stylesheet" href="src\/game.css">/,()=>'<style>\n'+css+'\n</style>')
  .replace(scriptTag,(_,file)=>embed(file))
  .replace('</body>',()=>'<template id="font-licenses"><pre>'+license.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre></template>\n</body>')
if(/<script src|<link rel="stylesheet"|url\(\.\.\//.test(html))throw Error('Nicht alle Dateien wurden eingebettet.')
// A browser or room may be reading the previous edition while we pack.
// Rename in the same directory so readers never see a half-written game.
const tmp=fs.mkdtempSync(path.join(path.dirname(target),'.pack-'))
const staged=path.join(tmp,path.basename(target))
try{
  fs.writeFileSync(staged,html)
  fs.renameSync(staged,target)
}finally{
  if(fs.existsSync(staged))fs.unlinkSync(staged)
  fs.rmdirSync(tmp)
}
console.log(path.basename(target)+': '+Math.round(Buffer.byteLength(html)/1024)+' KiB')
