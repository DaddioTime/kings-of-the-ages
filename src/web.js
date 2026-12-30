'use strict'
// Only the HTTP build includes this module. An atlas is a sequence of
// complete, unchanged WebPs. Blob slices keep the compressed bytes shared
// between HUD images and the canvas without hundreds of small requests.
;((K)=>{
  const loader=document.getElementById('loader')
  const files=K.webSheets
  const caption=loader.querySelector('small')
  let pending,finished=0
  function visible(show){
    loader.hidden=!show
    document.getElementById('backdrop').inert=show
  }
  // Keep the same game, menu and pending action while a failed transfer
  // waits for the player. Never navigate or persist room credentials.
  function retry(){
    visible(true)
    caption.textContent=K.t('Die Spieldaten konnten nicht geladen werden.')
    const button=document.createElement('button')
    button.type='button';button.className='btn';button.textContent=K.t('Erneut versuchen')
    loader.append(button)
    button.focus()
    return new Promise(resolve=>{
      button.onclick=()=>{
        button.disabled=true
        button.remove()
        progress()
        resolve()
      }
    })
  }
  const total=files.reduce((n,f)=>n+f.size,0)
  function progress(){
    caption.textContent=(K.t('Landschaft laden ·')+' ')+K.percent(Math.floor(finished*100/total))
  }
  async function read(sheet,refresh){
    for(let attempt=0;;attempt++){
      try{
        const res=await fetch(sheet.src,{mode:'same-origin',cache:refresh||attempt?'reload':'default'})
        if(!res.ok)throw Error(K.t('Landschaft fehlt (')+res.status+').')
        const data=await res.blob()
        if(data.size!==sheet.size)throw Error(K.t('Unvollständige Bildtafel'))
        return data
      }catch(error){if(attempt)throw error}
    }
  }
  const pair=document.querySelector('meta[name="kronenfurt-pair"]')?.content
  K.web={
    hasRoom:!!pair,inRoom:pair==='room',
    loading:true,
    async load(prepare){
      const queue=files.slice()
      let refresh=false,failed
      async function worker(){
        while(!failed&&queue.length){
          const sheet=queue.shift(),images=[]
          try{
            const data=await read(sheet,refresh)
            for(const [key,start,end] of sheet.items){
              const url=URL.createObjectURL(data.slice(start,end,'image/webp'))
              images.push([key,url])
            }
            await prepare(images.slice())
            for(const [key,url] of images)K.art[key]=url
            finished+=data.size;progress()
          }catch{
            for(const [,url] of images)URL.revokeObjectURL(url)
            queue.unshift(sheet)
            failed=true
          }
        }
      }
      while(queue.length){
        failed=false
        // Drain in-flight workers first. This keeps successful atlases and
        // makes each retry exclusive even after several parallel failures.
        await Promise.all(Array.from({length:3},worker))
        if(failed){await retry();refresh=true}
      }
    },
    wait(action){
      if(pending)return
      pending=action
      visible(true)
      progress()
    },
    ready(){
      this.loading=false
      visible(false)
      const action=pending
      pending=null
      action?.()
    },
    failure:retry
  }
})(globalThis.KF)
