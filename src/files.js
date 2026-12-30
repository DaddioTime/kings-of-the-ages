'use strict'
;((K)=>{
  const fileDate=()=>new Date().toISOString().slice(0,19).replace(/[T:]/g,'-')
  function downloadJSON(file,content){
    const blob=new Blob([JSON.stringify(content)],{type:'application/json'})
    const url=URL.createObjectURL(blob),a=document.createElement('a')
    a.href=url;a.download='KOTA-'+file+'-'+fileDate()+'.json'
    document.body.appendChild(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  async function loadJSON(input,maxMiB=16){
    const file=input?.files?.[0]
    if(!file)throw Error(K.t('Wähle eine Datei.'))
    if(file.size>maxMiB*1024**2)throw Error(K.t('Die Datei ist grösser als')+' '+maxMiB+' MB.')
    try{return JSON.parse(await file.text())}catch{throw Error(K.t('Die Datei ist kein lesbares JSON-Dokument.'))}
  }
  const escapeText=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
  Object.assign(K,{downloadJSON,loadJSON,escapeText})
})(globalThis.KF)
