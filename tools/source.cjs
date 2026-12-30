'use strict'
// Shared module order, stylesheet and font notices for both builds.
const fs=require('node:fs')
const path=require('node:path')
const root=path.resolve(__dirname,'..')
const read=f=>fs.readFileSync(path.resolve(root,f),'utf8')
// Browser, Node and the portable LAN host must initialise the same rules in the same order.
// Both packers replace the first tag with the complete stylesheet.
const styles=[]
const index=read('index.html').replace(/<link rel="stylesheet" href="(src\/[\w-]+\.css)">/g,(tag,file)=>{
  styles.push(read(file))
  return styles.length===1?tag:''
})
const simulation=require('./simulation.json')
const scriptTag=/<script src="(src\/[\w-]+\.js)"><\/script>/g
const scripts=[...index.matchAll(scriptTag)].map(m=>path.basename(m[1],'.js'))
// The language and artwork modules run only on the client. Load the text
// preferences before the offline edition begins decoding the large atlases.
const renderer=scripts.indexOf('english')
const model=scripts.slice(0,renderer)
if(renderer<0||!simulation.length||scripts.length!==new Set(scripts).size||
   model.length!==simulation.length||model.some((name,i)=>name!==simulation[i])){
  throw Error('Modulliste prüfen. index.html und tools/simulation.json stimmen nicht überein oder ein Skript ist doppelt.')
}
const css=styles.join('\n').replace(/url\(\.\.\/(assets\/fonts\/[\w-]+\.woff2)\)/g,(_,file)=>
  'url("data:font/woff2;base64,'+fs.readFileSync(path.resolve(root,file)).toString('base64')+'")')
const license=['LICENSE','NOTICE','assets/fonts/CINZEL-LICENSE.txt','assets/fonts/SOURCE-LICENSE.txt']
  .map(file=>read(file).trimEnd()).join('\n\n')
// Preserve one copy of the rule modules. Their function source also powers
// the offline map preview worker without network requests or a second engine.
const program='(function(){function simulation(){\n'+simulation.map(name=>read('src/'+name+'.js')).join('\n;\n')+
  '\n}\nsimulation();globalThis.KF.previewRules=simulation\n})()'
module.exports={root,read,scriptTag,index,css,license,scripts,program,simulation}
