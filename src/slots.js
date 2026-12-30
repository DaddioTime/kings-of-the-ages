'use strict'
;((K)=>{
  // Web Storage is synchronous, including during pagehide. Keep the game and
  // its recorder in a single atomic write. Downloaded files stay plain JSON.
  // A literal below 256 occupies one code unit. Escape everything larger
  // (including surrogate pairs). Two code units can repeat 4–259 previous
  // characters within the last 32 KiB of text. Repeats can overlap.
  const prefix='KF1/',max=16*1024*1024,escape=256,copy=512
  function string(buffer,length){
    let s=''
    for(let i=0;i<length;i+=8192)s+=String.fromCharCode.apply(null,buffer.subarray(i,Math.min(length,i+8192)))
    return s
  }
  function packLocal(s){
    if(s.length<16384||s.length>max)return s
    const out=new Uint16Array(s.length),seen=new Uint32Array(65536)
    let i=0,j=0
    while(i<s.length){
      if(j+2>=s.length)return s
      const a=s.charCodeAt(i)
      if(i+3<s.length){
        const hash=(a*3137^s.charCodeAt(i+1)*421^s.charCodeAt(i+2)*61^s.charCodeAt(i+3))&65535
        const prev=seen[hash]-1,offset=i-prev
        seen[hash]=i+1
        if(prev>=0&&offset<=32768){
          const limit=Math.min(259,s.length-i)
          let n=0
          while(n<limit&&s.charCodeAt(prev+n)===s.charCodeAt(i+n))n++
          if(n>=4){
            out[j++]=copy+((n-4)<<7)+((offset-1)>>8)
            out[j++]=(offset-1)&255
            i+=n
            continue
          }
        }
      }
      if(a>=escape)out[j++]=escape
      out[j++]=a;i++
    }
    return prefix+s.length+'/'+string(out,j)
  }
  function unpackLocal(s){
    if(!s?.startsWith(prefix))return s
    const end=s.indexOf('/',prefix.length),size=Number(s.slice(prefix.length,end))
    const reject=()=>{throw Error(K.t('Der lokale Spielstand ist beschädigt.'))}
    if(end<0||!Number.isSafeInteger(size)||size<=0||size>max)reject()
    const raw=new Uint16Array(size)
    let n=0
    for(let i=end+1;i<s.length;i++){
      if(n>=size)reject()
      const c=s.charCodeAt(i)
      if(c<escape)raw[n++]=c
      else if(c===escape){
        if(++i>=s.length)reject()
        raw[n++]=s.charCodeAt(i)
      }else{
        const v=c-copy,low=s.charCodeAt(++i)
        const len=(v>>7)+4,offset=((v&127)<<8)+low+1
        if(v<0||v>=32768||i>=s.length||low>255||offset>n||n+len>size)reject()
        for(let j=0;j<len;j++){raw[n]=raw[n-offset];n++}
      }
    }
    if(n!==size)reject()
    // JSON.stringify escapes lone surrogates, so the restored JSON can
    // be decoded in bulk on little-endian machines without a second copy.
    if(typeof TextDecoder==='function'&&new Uint8Array(new Uint16Array([1]).buffer)[0]===1){
      try{return new TextDecoder('utf-16le',{fatal:true,ignoreBOM:true}).decode(raw)}catch{}
    }
    return string(raw,n)
  }
  // A timed save can compress a large, already serialized checkpoint off
  // the render thread. Only this document writes the resulting storage slot.
  // Keep the program URL for the document lifetime, like the map preview.
  let program
  function packLater(raw,write){
    if(typeof Worker!=='function'||raw.length<16384||raw.length>max)return null
    let worker,timer
    function cancel(){
      if(!worker)return
      clearTimeout(timer)
      worker.terminate()
      worker=null
    }
    function commit(packed){
      if(!worker)return
      cancel()
      write(packed??packLocal(raw))
    }
    const flush=()=>commit()
    try{
      if(!program){
        const constants='const prefix='+JSON.stringify(prefix)+',max='+max+',escape='+escape+',copy='+copy+';'
        const source=[constants,string.toString(),packLocal.toString(),'self.onmessage=e=>self.postMessage(packLocal(e.data))']
        program=URL.createObjectURL(new Blob([source.join('\n')],{type:'text/javascript'}))
      }
      worker=new Worker(program,{name:'KOTA autosave'})
      worker.onmessage=e=>commit(e.data)
      worker.onerror=e=>{e.preventDefault();flush()}
      worker.onmessageerror=flush
      timer=setTimeout(flush,4000)
      worker.postMessage(raw)
      return {cancel,flush}
    }catch{cancel();return null}
  }
  Object.assign(K,{packLocal,unpackLocal,packLater})
})(globalThis.KF)
