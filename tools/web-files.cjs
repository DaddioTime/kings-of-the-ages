'use strict'
// Optional optimized files for the private Node room. No arbitrary paths,
// directory listings, cache persistence for the lobby or reads from the repo.
const fs=require('node:fs'),path=require('node:path')
const mime={js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',bin:'application/octet-stream',
  png:'image/png',jpg:'image/jpeg',svg:'image/svg+xml',mp4:'video/mp4',mp3:'audio/mpeg',html:'text/html; charset=utf-8',ico:'image/x-icon'}
function webFiles(root){
  const base=fs.realpathSync(root)
  if(!fs.statSync(path.join(base,'index.html')).isFile())throw Error('Webfassung fehlt.')
  return (req,res)=>{
    const page=req.url==='/'||req.url==='/index.html',icon=req.url==='/favicon.ico'
    if(!page&&!icon&&!/^\/(?:static\/[a-f0-9]{24}\.(?:bin|js|css|png|jpg|svg|ico|mp4)|audio\/[a-f0-9]{24}\.mp3)$/.test(req.url))return false
    const name=page?'index.html':req.url.slice(1),ext=path.extname(name).slice(1)
    let file=path.join(base,name)
    const valid=p=>{try{return fs.realpathSync(p)===p&&fs.statSync(p).isFile()}catch{return false}}
    if(!valid(file))return false
    if(['html','js','css'].includes(ext)){
      res.setHeader('Vary','Accept-Encoding')
      const accepts=(req.headers['accept-encoding']||'').toLowerCase().split(',').map(s=>s.trim())
      for(const [coding,suffix] of [['br','.br'],['gzip','.gz']]){
        if(accepts.includes(coding)&&valid(file+suffix)){
          file+=suffix;res.setHeader('Content-Encoding',coding);break
        }
      }
    }
    if(!page&&!icon)res.setHeader('Cache-Control','private, max-age=31536000, immutable')
    const size=fs.statSync(file).size
    let range
    if(ext==='mp4'){
      // Safari probes the first two bytes before playing from the LAN host.
      // Caddy serves its own ranges for the two-seat build.
      res.setHeader('Accept-Ranges','bytes')
      const partial=req.method==='GET'&&/^bytes=(\d*)-(\d*)$/.exec(req.headers.range)
      if(partial&&(partial[1]||partial[2])){
        const start=partial[1]?Number(partial[1]):Math.max(0,size-Number(partial[2]))
        const end=partial[1]&&partial[2]?Math.min(size-1,Number(partial[2])):size-1
        if(start>end||start>=size){
          res.writeHead(416,{'Content-Range':'bytes */'+size,'Content-Length':0})
          res.end()
          return true
        }
        range={start,end}
        res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size)
      }
    }
    res.writeHead(range?206:200,{'Content-Type':mime[ext],'Content-Length':range?range.end-range.start+1:size})
    if(req.method==='HEAD')res.end()
    else{
      const data=fs.createReadStream(file,range)
      res.on('close',()=>data.destroy())
      data.on('error',()=>res.destroy()).pipe(res)
    }
    return true
  }
}
module.exports={webFiles}
