'use strict'
;((K)=>{
  // The compiled game uses this same function in a private, local Worker.
  // Return only the terrain relief, resources and starting positions.
  function sample(options){
    const g=new globalThis.KF.Game({...options,fog:false}),t=g.terrain
    const {left,top,width,height}=t.box,nx=440,ny=232
    const heights=new Uint8ClampedArray(nx*ny)
    for(let j=0;j<ny;j++){
      const y=top+(j+.5)*height/ny
      for(let i=0;i<nx;i++){
        const x=left+(i+.5)*width/nx
        heights[j*nx+i]=t.wet(x,y)?t.onBridge(x,y)?1:0:Math.min(255,3+Math.round(t.elevation?.(x,y)||0))
      }
    }
    const pos=p=>[(p.x-left)*nx/width,(p.y-top)*ny/height]
    const group=['fir','birch','oak','pines','vein','rock','berries']
    const material=g.nodes.filter(n=>group.includes(n.type)&&n.amount>0)
      .map(n=>[...pos(n),group.indexOf(n.type)]).sort((a,b)=>a[1]-b[1])
    const ridges=g.decor.filter(b=>b.type==='crag'&&b.solid).map(b=>[...pos(b),b.w*nx/width])
    const walls=g.structures.filter(b=>globalThis.KF.isBarrier(b.type)).map(b=>[...pos(b),b.team])
    return {nx,ny,heights,material,ridges,walls,starts:g.homes.map(pos)}
  }
  function paint(el,chart,seed){
    const {nx,ny,heights:a,starts,material}=chart,c=el.getContext('2d'),random=K.random(seed^0xa541)
    const field=c.createImageData(nx,ny),d=field.data
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const k=j*nx+i,h=a[k],shore=h>1&&(!a[k-1]||!a[k+1]||!a[k+nx]||!a[k-nx])
      const land=h>1?Math.min(24,(a[k+1]-a[k-1]+a[k+nx]-a[k-nx])*4):0
      const light=(random()-.5)*13+(land||0)+Math.sin(j*.17+i*.076)*3
      const rgb=h===0?[39,100,131]:h===1?[182,128,70]:shore?[217,190,121]:
        [133+Math.min(52,h),150+Math.min(24,h*.35),85+Math.min(43,h*.64)]
      for(let v=0;v<3;v++)d[k*4+v]=rgb[v]+light
      d[k*4+3]=255
    }
    c.putImageData(field,0,0)
    const dot=(x,y,r,color)=>{
      c.beginPath();c.ellipse(x,y,r,r*.84,0,0,Math.PI*2);c.fillStyle=color;c.fill()
    }
    const size=Math.max(1.9,Math.min(4.2,112/Math.sqrt(material.length)))
    for(const [x,y,n] of material){
      if(n>3)continue
      const r=size*(.74+.44*random())
      dot(x+.9,y+.6,r+.8,'#17351d9d')
      dot(x,y,r,['#234535','#597733','#315e32','#255239'][n])
      dot(x-.7,y-.62,r*.6,['#326043','#789346','#467941','#3d6946'][n])
    }
    for(const [x,y,n] of material){
      if(n<4)continue
      dot(x,y,3.3,'#303023d5')
      dot(x,y,2.45,['#ffd450','#d7d7d6','#ca4940'][n-4])
      dot(x-.5,y-.7,.97,'#fff9c9')
    }
    // A pass and an arena must already be recognisable on the small map.
    for(const [x,y,w] of chart.ridges){
      const r=K.clamp(w*.37,2.7,6.5)
      dot(x+.5,y+1,r+.4,'#4c4736');dot(x,y,r,'#877e6e')
      dot(x-.8,y-r*.26,r*.6,'#c7bfab')
    }
    for(const [x,y,id] of chart.walls){
      dot(x,y,2.6,'#f6e5c6');dot(x,y,1.9,K.colors[id])
    }
    const fade=c.createRadialGradient(nx*.5,ny*.46,ny*.35,nx*.5,ny*.46,nx*.59)
    fade.addColorStop(0,'#111a2400');fade.addColorStop(1,'#0c14176b')
    c.fillStyle=fade;c.fillRect(0,0,nx,ny)
    c.textAlign='center';c.textBaseline='middle';c.lineWidth=1.7
    for(const [id,[x,y]] of starts.entries()){
      c.beginPath();c.arc(x,y,13,0,Math.PI*2);c.fillStyle='#152334';c.fill()
      c.strokeStyle=id?'#fff0b9':'#fff7dd';c.stroke()
      c.beginPath();c.arc(x,y,10.2,0,Math.PI*2);c.fillStyle=K.colors[id];c.fill()
      c.font='bold 16px Georgia';c.fillStyle='#0c1425';c.fillText(id+1,x,y+1)
    }
    el.dataset.mapReady=String(seed)
    el.setAttribute('aria-label',K.t('Kartenvorschau ·')+' '+starts.length+' '+K.t('Startplätze, Wald, Gewässer, Gold, Stein und Beeren'))
  }
  const cache=new Map()
  function chartKey(o){
    const {map,mode,size,seed,procedural,expanse,advanced,victory,abundance,sides,shores}=o
    return JSON.stringify([map,mode,size,seed,procedural,expanse,advanced,victory,abundance,sides,shores])
  }
  function remember(key,chart){
    if(cache.has(key))return
    if(cache.size>=K.landscapes.length+1)cache.delete(cache.keys().next().value)
    cache.set(key,chart)
  }
  // Both previews run the same immutable program. In WebKit, killing a worker
  // does not cancel its pending fetch synchronously. A URL per document lets
  // quick seed changes and a quick start cancel work without revoking the URL
  // under the loader. The browser releases it with the document.
  let previewURL
  function programURL(){
    if(!previewURL){
      const code='('+K.previewRules.toString()+')();onmessage=e=>postMessage(('+sample.toString()+')(e.data))'
      previewURL=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
    }
    return previewURL
  }
  // Generate the atlas lazily, one landscape at a time. The compiled game
  // reuses one private worker for the whole batch, never eight simulations
  // on the UI thread. A closed or replaced atlas drops all pending results.
  let current
  function closeAtlas(){
    if(!current)return
    clearTimeout(current.timer)
    current.worker?.terminate()
    current=null
  }
  function atlas(root,options){
    closeAtlas()
    if(!root||root.hidden)return
    const jobs=[]
    for(const el of root.querySelectorAll('.map-preview')){
      if(el.parentElement.hidden)continue
      const world={...options,map:el.dataset.map},key=chartKey(world)
      if(el.dataset.key===key&&el.dataset.mapReady)continue
      el.width=440;el.height=232;el.dataset.key=key;delete el.dataset.mapReady
      if(cache.has(key))paint(el,cache.get(key),world.seed)
      else jobs.push({el,world,key})
    }
    if(!jobs.length)return
    const run=current={}
    const active=()=>current===run&&root.isConnected&&!root.hidden&&!root.closest('[data-pane][hidden]')
    const next=()=>{
      if(current!==run)return
      if(!active()||!jobs.length)return closeAtlas()
      const {el,world,key}=jobs.shift()
      const finish=chart=>{
        if(current!==run)return
        if(!active())return closeAtlas()
        if(chart&&el.dataset.key===key){
          remember(key,chart)
          paint(el,chart,world.seed)
        }
        run.timer=setTimeout(next,0)
      }
      const local=()=>{
        if(current!==run)return
        run.worker?.terminate();run.worker=null
        try{finish(sample(world))}catch(e){console.error(e);finish(null)}
      }
      if(!run.worker)return local()
      run.worker.onmessage=e=>finish(e.data)
      run.worker.onerror=e=>{e.preventDefault();local()}
      run.worker.postMessage(world)
    }
    if(K.previewRules&&globalThis.Worker)try{
      run.worker=new Worker(programURL(),{name:K.t('KOTA-Kartenatlas')})
    }catch{/* Source build or local worker unavailable. */}
    run.timer=setTimeout(next,30)
  }
  // Reuse one worker while the setup is open. In particular, a language
  // switch replaces the canvas but does not require a new worker or map.
  // Reopening the blob on every change raced navigation in offline WebKit.
  let worker,timer,pending,busy,idle
  function cancelPreview(){
    clearTimeout(timer)
    timer=null;pending=null
  }
  function stopWorker(){
    worker?.terminate();worker=null;busy=null
  }
  function stop(){
    clearTimeout(idle)
    cancelPreview();stopWorker()
  }
  // The title can reopen this draft immediately after a language change.
  // Keep the same worker long enough for the pending chart to reach the
  // cache. A second blob fetch racing a file: reload can fail in WebKit.
  function suspend(){
    cancelPreview()
    closeAtlas()
    clearTimeout(idle)
    idle=setTimeout(stop,15000)
  }
  function display(key,chart){
    if(pending?.key!==key)return
    const {el,note,options}=pending
    cancelPreview()
    if(!el.isConnected)return
    paint(el,chart,options.seed)
    note.hidden=true
  }
  function localPreview(){
    if(!pending)return
    const {key,options,note}=pending
    if(!pending.el.isConnected)return cancelPreview()
    try{
      const chart=sample(options)
      remember(key,chart)
      display(key,chart)
    }catch(error){
      cancelPreview()
      note.textContent=K.t('Vorschau nicht verfügbar.')
      console.error(error)
    }
  }
  function renderPreview(){
    if(!pending||timer!=null||busy)return
    if(!pending.el.isConnected)return cancelPreview()
    if(!K.previewRules||!globalThis.Worker)return localPreview()
    try{
      if(!worker){
        const instance=worker=new Worker(programURL(),{name:K.t('KOTA-Kartenvorschau')})
        instance.onmessage=e=>{
          if(instance!==worker||!busy)return
          const key=busy
          busy=null
          remember(key,e.data)
          display(key,e.data)
          // Only the most recent change during generation is still relevant.
          renderPreview()
        }
        instance.onerror=instance.onmessageerror=e=>{
          e.preventDefault()
          if(instance!==worker)return
          stopWorker()
          if(timer==null)localPreview()
        }
      }
      busy=pending.key
      worker.postMessage(pending.options)
    }catch{
      stopWorker()
      localPreview()
    }
  }
  function preview(el,options){
    if(!el)return
    clearTimeout(idle)
    const {map}=options,key=chartKey(options)
    const note=el.parentElement.querySelector('[data-preview-note]')
    if(el.dataset.key===key&&(el.dataset.mapReady||pending?.el===el))return
    cancelPreview()
    el.dataset.key=key;delete el.dataset.mapReady
    el.width=440;el.height=232
    if(map==='unknown'){
      note.hidden=false;note.textContent=K.t('Die Landschaft bleibt bis zum Start geheim.')
      el.dataset.mapReady='hidden';return
    }
    pending={el,note,key,options}
    if(cache.has(key))return display(key,cache.get(key))
    note.hidden=false;note.textContent=K.t('Karte wird gezeichnet …')
    timer=setTimeout(()=>{timer=null;renderPreview()},70)
  }
  K.matchPreview={preview,suspend,stop:()=>{stop();closeAtlas()},sample,atlas,closeAtlas}
})(globalThis.KF)
