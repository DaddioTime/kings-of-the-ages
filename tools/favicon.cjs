'use strict'
// Run with node tools/favicon.cjs after changes to the vector artwork.
// The 16 px lion keeps a compact silhouette. Force the intended variant in
// rasterizers which ignore the media query in the standalone SVG.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
const read=file=>fs.readFileSync(path.join(root,file))
const write=(file,data)=>fs.writeFileSync(path.join(root,file),data)
async function render(){
  const sharp=require('sharp')
  const source=read('favicon.svg').toString()
  const sizes=[16,32,48]
  const layers=await Promise.all(sizes.map(async size=>{
    const hide=size<24?'full':'small'
    const svg=source.replace(/<style>[\s\S]*?<\/style>/,'').replace('id="'+hide+'"','display="none"')
    const png=await sharp(Buffer.from(svg),{density:432}).resize(size).png().toBuffer()
    if(size!==48)write('assets/favicon-'+size+'.png',png)
    return png
  }))
  // ICO directory entries reference the three full-colour PNG representations.
  const dir=Buffer.alloc(6+16*sizes.length)
  dir.writeUInt16LE(1,2);dir.writeUInt16LE(sizes.length,4)
  let offset=dir.length
  sizes.forEach((size,i)=>{
    const entry=6+i*16
    dir[entry]=dir[entry+1]=size;dir.writeUInt16LE(1,entry+4);dir.writeUInt16LE(32,entry+6)
    dir.writeUInt32LE(layers[i].length,entry+8);dir.writeUInt32LE(offset,entry+12)
    offset+=layers[i].length
  })
  write('favicon.ico',Buffer.concat([dir,...layers]))
  const shield=await sharp(read('favicon.svg'),{density:432}).resize(146).png().toBuffer()
  const tile=await sharp({create:{width:180,height:180,channels:3,background:'#101e32'}})
    .composite([{input:shield,top:17,left:17}]).removeAlpha().png().toBuffer()
  write('assets/apple-touch-icon.png',tile)
}
function rewriteIcons(html,resolve){
  let count=0
  const out=html.replace(/(<link rel="(?:icon|apple-touch-icon)" [^>]*?href=")([\w./-]+)"/g,(_,tag,file)=>{
    assert.ok(['favicon.svg','assets/favicon-16.png','assets/favicon-32.png','assets/apple-touch-icon.png'].includes(file))
    const mime=file.endsWith('.svg')?'image/svg+xml':'image/png'
    count++
    return tag+resolve(read(file),mime,file)+'"'
  })
  assert.equal(count,4)
  return out
}
function embed(html){
  return rewriteIcons(html,(data,mime)=>'data:'+mime+';base64,'+data.toString('base64'))
}
module.exports={embed,rewriteIcons}
if(require.main===module)render().catch(error=>{console.error(error);process.exitCode=1})
