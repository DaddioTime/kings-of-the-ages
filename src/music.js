'use strict'
// Keep a single decoded recording and the short warning cue.
;((K)=>{
  K.signalLead=1.2
  const limit=x=>Math.min(1,Math.max(0,x))
  const decode=K.decodeClip
  Object.assign(K.Sound.prototype,{
    warmSignal(){
      if(!this.ctx||!K.trumpet||this.signal)return
      this.signal=decode(this.ctx,K.trumpet).catch(()=>null)
    },
    warn(){
      this.warmSignal()
      const identity=this.session
      this.signal?.then(clip=>{
        if(identity!==this.session||!this.on||document.hidden)return
        if(!clip){this.chime([440,587,659]);return}
        const ctx=this.ctx,node=ctx.createBufferSource(),level=ctx.createGain()
        node.buffer=clip
        // Let the brass announce the attack before the spoken warning.
        level.gain.value=.92
        if(this.currentType==='danger'){
          level.gain.setValueAtTime(.92,ctx.currentTime+K.signalLead-.22)
          level.gain.linearRampToValueAtTime(.51,ctx.currentTime+K.signalLead)
        }
        node.connect(level);level.connect(this.gain);node.start()
        this.duckUntil=ctx.currentTime+clip.duration-.2
      })
    },
    firstTrack(){
      if(K.tracks[this.musicChoice])return Number(this.musicChoice)
      return this.realm===9?2:this.realm===10?3:this.realm===8?1:0
    },
    selectTrack(choice){
      const n=Number(choice)
      this.set({musicChoice:Number.isInteger(n)&&K.tracks[n]?n:-1,music:true,on:true})
      this.pauseTrack()
      this.index=this.firstTrack();this.position=0
      this.previewMusic=true
      this.orchestra(true)
    },
    pauseTrack(){
      const channel=this.playing
      if(!channel)return
      this.playing=null
      const now=this.ctx.currentTime
      this.position=limit((now-channel.origin)/channel.span)*channel.span
      channel.node.onended=null
      channel.level.gain.setTargetAtTime(0,now,.028)
      channel.node.stop(now+.17)
    },
    orchestra(active){
      const ctx=this.ctx
      this.wantsTrack=!!(active&&this.music&&this.on&&ctx&&ctx.state==='running'&&this.volume&&this.musicVolume&&!document.hidden)
      if(!this.wantsTrack){this.pauseTrack();return}
      this.index??=this.firstTrack()
      const now=ctx.currentTime
      if(this.playing){
        const dip=this.talking||this.currentType||now<this.duckUntil
        const gain=this.musicVolume*(dip?.395:1)
        if(this.playing.mix!==gain){
          this.playing.mix=gain
          this.playing.level.gain.setTargetAtTime(gain,now,dip?.041:.289)
        }
        return
      }
      if(this.decoding||now<this.retryAt)return
      const index=this.index
      if(this.track?.index!==index){
        this.track=null
        this.decoding=true
        decode(ctx,K.tracks[index].data).then(buffer=>{
          if(index===this.index)this.track={index,buffer}
        }).catch(()=>{this.retryAt=ctx.currentTime+8}).finally(()=>{
          this.decoding=false
          if(this.wantsTrack)this.orchestra(true)
        })
        return
      }
      const buffer=this.track.buffer,node=ctx.createBufferSource(),level=ctx.createGain()
      node.buffer=buffer
      node.connect(level);level.connect(this.gain)
      level.gain.setValueAtTime(0,now)
      const offset=(this.position||0)%buffer.duration
      const channel=this.playing={node,level,origin:now-offset,span:buffer.duration}
      node.onended=()=>{
        if(channel!==this.playing)return
        this.position=0;this.playing=null
        this.index=(this.index+1)%K.tracks.length
        this.refreshTrack()
        if(this.wantsTrack)this.orchestra(true)
      }
      node.start(now,offset)
      this.refreshTrack()
      this.orchestra(active)
    },
    refreshTrack(){
      const select=document.getElementById('trackPicker')
      if(select){
        const n=this.index??this.firstTrack()
        select.options[0].textContent=K.t('Nach Volk')
        select.title=K.t(K.tracks[n].name)+' '+K.t('· Fortlaufende Wiedergabe')
        select.value=this.musicChoice===-1?-1:n
      }
    }
  })
})(globalThis.KF)
