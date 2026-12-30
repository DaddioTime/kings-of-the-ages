'use strict'
// A private directory per service, outside every public web root. No room
// tickets, chat history or signalling state are included in K.roomSave.
const fs=require('node:fs'),path=require('node:path')
const {randomBytes}=require('node:crypto')
const K=require('./runtime.cjs')
const limit=48*1024*1024,interval=45000
function roomStore(directory,webRoot,paired,now=()=>performance.now()){
  if(!directory)return null
  if(!path.isAbsolute(directory))throw Error('Absoluten Speicherpfad für den Spielraum angeben.')
  const root=fs.realpathSync(directory)
  const inside=(dir,parent)=>dir===parent||dir.startsWith(parent+path.sep)
  if(!fs.statSync(root).isDirectory()||root===path.parse(root).root||
      webRoot&&inside(root,fs.realpathSync(webRoot)))throw Error('Der Spielraum braucht einen privaten Speicherordner.')
  const files=[0,1].map(i=>path.join(root,'kronenfurt-room-'+i+'.json'))
  let current=null,lastGame=null,failed=false,next=0
  function valid(file){
    const info=fs.lstatSync(file,{throwIfNoEntry:false})
    if(info&&(!info.isFile()||info.size>limit))throw Error('Unzulässige Raumsicherung.')
    return info
  }
  function read(file){
    if(!valid(file))return null
    const value=JSON.parse(fs.readFileSync(file,'utf8'))
    if(!Number.isSafeInteger(value.serial)||value.serial<1)throw Error('Raumsicherung beschädigt.')
    if(value.finished)return {serial:value.serial,finished:true}
    const data=value.archive
    if(paired&&data.places.length!==2)throw Error('Falsche Anzahl Spielplätze.')
    K.readRoom(data)
    return value
  }
  function summary(file,{serial,finished,archive}){
    return {file,serial,finished,info:finished?null:{tick:archive.state.tick,map:archive.state.map,places:archive.places.length}}
  }
  // Validate before offering recovery. If the newest copy is damaged, the
  // other one remains independently loadable.
  for(const file of files){
    try{
      const record=read(file)
      if(record&&(!current||current.serial<record.serial))current=summary(file,record)
    }catch{failed=true}
  }
  function publish(record){
    const file=files[current?.file===files[0]?1:0]
    valid(file)
    const data=JSON.stringify(record)
    if(Buffer.byteLength(data)>limit)throw Error('Raumsicherung zu gross.')
    const temp=file+'.'+randomBytes(8).toString('hex')+'.tmp'
    const fd=fs.openSync(temp,'wx',0o600)
    try{
      try{fs.writeFileSync(fd,data);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
      fs.renameSync(temp,file)
    }catch(e){try{fs.unlinkSync(temp)}catch{};throw e}
    current=summary(file,record)
    failed=false
  }
  function checkpoint(game,speed,paused,force=false){
    if(!game||!game.started||!force&&now()<next)return
    next=now()+interval
    try{
      if(game.result){
        if(!current?.finished&&lastGame===game)publish({serial:(current?.serial||0)+1,finished:true})
      }else{
        const archive=K.roomSave(game,speed,paused,!!game.mission)
        // The authoritative snapshot must pass the same structural checks
        // as a manual file. Never overwrite the last good copy on failure.
        K.validateSnapshot(archive.state)
        publish({serial:(current?.serial||0)+1,archive})
        lastGame=game
      }
    }catch{failed=true}
  }
  function load(){
    if(!current?.info)return
    try{
      const value=read(current.file)
      if(value.serial===current.serial)return value.archive
    }catch{failed=true}
  }
  return {checkpoint,load,offer:()=>({failed,info:current?.info}),
    status:game=>({failed,tick:lastGame===game?current?.info?.tick:null})}
}
module.exports={roomStore}
