'use strict'
;((K)=>{
  // Same clips for both editions. Offline data is decoded in memory.
  // Only the optimized web build contains hashed relative audio paths.
  K.decodeClip=async (ctx,data)=>{
    if(K.web&&/^audio\/[0-9a-f]{24}\.mp3$/.test(data)){
      const response=await fetch(data,{mode:'same-origin'})
      if(!response.ok)throw Error(K.t('Tonspur fehlt (')+response.status+').')
      return ctx.decodeAudioData(await response.arrayBuffer())
    }
    const binary=atob(data),bytes=new Uint8Array(binary.length)
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i)
    return ctx.decodeAudioData(bytes.buffer)
  }
  const defaults={on:true,music:true,musicChoice:-1,musicVolume:.42,volume:.5,speechVolume:.8,voices:true,reports:true,ambience:true}
  class Sound{
    constructor(){
      let opts
      try{opts=JSON.parse(K.storage.get('sound')||'null')}catch{}
      Object.assign(this,defaults,opts)
      this.ctx=null;this.next=0;this.beat=0;this.last={}
    }
    identity(g){
      const i=g.settings.dynasty?g.settings.civilizations[g.me]:-1
      this.pauseTrack?.();this.wantsTrack=false;this.previewMusic=false
      this.index=null;this.position=0;this.session=(this.session||0)+1
      this.scenery?.stop();this.scenery=null
      this.silence();this.realm=i;this.seed=g.seed;this.beat=0;this.next=0
      this.variants={};this.lastSpoken={}
    }
    enable(){
      const Context=window.AudioContext||window.webkitAudioContext
      if(!Context||!this.on)return
      try{
        if(!this.ctx){
          const c=this.ctx=new Context()
          this.gain=c.createGain();this.gain.connect(c.destination)
          this.gain.gain.value=this.volume*.5
          this.speechBus=c.createGain()
          this.speechBus.gain.value=this.speechVolume/.8
          this.speechBus.connect(this.gain)
          this.buffer=c.createBuffer(1,c.sampleRate,c.sampleRate)
          const d=this.buffer.getChannelData(0)
          for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1
        }
        this.warmSignal?.()
        if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{})
      }catch{this.on=false}
    }
    set(values){
      Object.assign(this,values)
      const {on,music,musicChoice,musicVolume,volume,speechVolume,voices,reports,ambience}=this
      K.storage.set('sound',JSON.stringify({on,music,musicChoice,musicVolume,volume,speechVolume,voices,reports,ambience}))
      if(!on||!speechVolume||!volume||!(this.currentReport?reports:voices))this.silence()
      if(!voices)this.cancelReady()
      if(!on||!ambience)this.stopWind()
      if(!on||!music||!volume||!musicVolume){this.wantsTrack=false;this.pauseTrack?.()}
      this.enable()
      if(this.ctx){
        this.gain.gain.setTargetAtTime(on?volume*.5:0,this.ctx.currentTime,.025)
        this.speechBus.gain.setTargetAtTime(speechVolume/.8,this.ctx.currentTime,.025)
      }
    }
    tone(freq,duration,gain=.2,offset=0,type='sine',to=freq){
      if(!this.ctx||!this.on)return
      const c=this.ctx,t=c.currentTime+offset,o=c.createOscillator(),v=c.createGain()
      o.type=type;o.frequency.setValueAtTime(freq,t)
      o.frequency.exponentialRampToValueAtTime(to,t+duration)
      v.gain.setValueAtTime(.0001,t)
      v.gain.exponentialRampToValueAtTime(Math.max(.001,gain),t+.008)
      v.gain.exponentialRampToValueAtTime(.0001,t+duration)
      o.connect(v);v.connect(this.gain);o.start(t);o.stop(t+duration+.02)
    }
    noise(hz,duration,volume,offset=0){
      if(!this.on||!this.ctx)return
      const c=this.ctx,t=c.currentTime+offset,src=c.createBufferSource(),v=c.createGain(),filter=c.createBiquadFilter()
      src.buffer=this.buffer
      filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=1.6
      v.gain.setValueAtTime(volume,t);v.gain.exponentialRampToValueAtTime(.0001,t+duration)
      src.connect(filter);filter.connect(v);v.connect(this.gain)
      src.start(t,Math.random()*.25,duration)
    }
    pluck(f,offset=0,vol=.16,len=1.5){
      this.tone(f,len,vol,offset,'triangle',f*.999)
      this.tone(f*2.002,len*.53,vol*.45,offset)
      this.tone(f*3,len*.2,vol*.38,offset)
      this.noise(f*2,.077,vol*.28,offset)
    }
    chime(notes,step=.12){
      notes.forEach((f,i)=>this.pluck(f,i*step,.26,1.62))
    }
    sfx(key){
      if(!this.ctx||!this.on)return
      const now=this.ctx.currentTime
      if(now-(this.last[key]??-10)<({hit:.16,gather:.67,deposit:1,spawn:.3}[key]||.06))return
      this.last[key]=now
      switch(key){
        case 'select':this.tone(400,.12,.08,0,'triangle',620);this.noise(1420,.054,.18);break
        case 'order':this.pluck(330,0,.13,.24);this.pluck(440,.06,.085,.28);break
        case 'deny':this.tone(174,.26,.19,0,'triangle',94);break
        case 'build':case 'gather':{
          const vol=key==='build'?.25:.035
          this.tone(151,.135,vol,0,'triangle',84);this.noise(1160,.17,vol*2.5)
          if(key==='build')this.noise(780,.24,.42,.13)
          break
        }
        case 'deposit':this.tone(845,.24,.025);break
        case 'queue':this.pluck(395,0,.14,.45);this.pluck(592,.05,.13,.43);break
        case 'spawn':case 'built':this.chime([392,523,659],.085);break
        case 'impact':this.noise(310,.32,.32);this.tone(92,.29,.18,0,'triangle',36);break
        case 'hit':this.noise(700+Math.random()*1700,.26,.44);this.tone(140,.16,.13,0,'triangle',65);this.tone(1407+Math.random()*300,.32,.036);break
        case 'collapse':this.noise(390,.69,.85);this.tone(105,.78,.5,0,'triangle',44);break
        case 'alarm':if(this.warn){this.warn();break}this.tone(196,.82,.43,0,'triangle');this.tone(294,.7,.38,.24,'triangle');break
        case 'age':this.chime([262,330,392,523,659,784],.12);break
        case 'win':this.chime([262,330,392,523,392,523,659,784,1046],.17);break
        case 'loss':this.chime([330,294,262,220,165,147],.29);break
      }
    }
    stopWind(){
      if(this.wind){this.wind.source.stop();this.wind=null}
      this.scenery?.stop()
    }
    landscape(v,active){
      const c=this.ctx
      if(!c||!this.on||!active||!this.ambience||document.hidden){
        if(this.wind||this.scenery?.active)this.stopWind()
        return
      }
      const t=c.currentTime
      if(t<(this.nextNature||0))return
      this.nextNature=t+.65
      if(!this.wind){
        const source=c.createBufferSource(),gain=c.createGain(),filter=c.createBiquadFilter()
        source.buffer=this.buffer;source.loop=true
        filter.type='lowpass';filter.frequency.value=350;filter.Q.value=.55
        gain.gain.value=.001
        source.connect(filter);filter.connect(gain);gain.connect(this.gain);source.start()
        this.wind={source,gain,filter}
      }
      const g=v.game,nearWater=g.terrain.wet(v.cx,v.cy,245),night=K.climate(g).night
      const level=(nearWater?.082:.044)+.01*Math.sin(.58*t)
      this.wind.gain.gain.setTargetAtTime(level,t,.5)
      this.wind.filter.frequency.setTargetAtTime((nearWater?1380:440)+100*Math.sin(t*.43),t,.42)
      if(v.sky)(this.scenery??=new K.TownSounds(this)).sample(v)
      else this.scenery?.stop()
      if(t<(this.nextBird||0))return
      this.nextBird=t+4.3+Math.random()*5.2
      if(night>.6){
        this.tone(382,.46,.035,0,'sine',327);this.tone(340,.37,.028,.49,'sine',305)
      }else{
        const pitch=1720+Math.random()*630
        this.tone(pitch,.14,.034,0,'sine',pitch*1.51)
        this.tone(pitch*1.22,.21,.027,.14,'sine',pitch*.81)
        if(Math.random()>.5)this.tone(pitch,.18,.022,.42,'sine',pitch*1.33)
      }
    }
    score(active=true){
      if(K.tracks&&this.orchestra)return this.orchestra(active)
      if(!active||!this.ctx||!this.on||!this.music||this.ctx.state!=='running')return
      const t=this.ctx.currentTime
      if(t<this.next-.08)return
      const i=this.beat%64,r=Math.max(0,this.realm??0)%8
      const mode=[1,.8909,1.1225,1.0595,1.1892,.9439,1.2599,.8409][r]
      const theme=['0231432101245321','0102301410520312','0342135203254123','0243524310532410','0245312031542123','0131042103421531','0142531204321452','0314214301523541'][r]
      const notes=[
        [146.83,220,293.66,349.23,440,523.25],[130.81,196,261.63,329.63,392,493.88],
        [116.54,174.61,233.08,293.66,349.23,440],[130.81,196,261.63,329.63,392,493.88],
        [146.83,220,293.66,349.23,440,523.25],[174.61,261.63,349.23,440,523.25,659.26],
        [130.81,196,261.63,329.63,392,493.88],[146.83,220,293.66,349.23,440,587.33]
      ][(Math.floor(i/8)+r)%8].map(f=>f*mode)
      const off=Math.max(0,this.next-t),idx=Number(theme[i%16])
      this.pluck(notes[idx],off,idx===0?.108:.056,2.35)
      if(i%8===0)this.pluck(notes[0]/2,off,.095,3.38)
      if(i%16===4||i%16===10)this.pluck(notes[5],off+.09,.036,1.6)
      if(r%2&&i%8===3)this.tone(notes[3]*2,.85,.016,off+.06,'sine')
      if(r>=4&&i%4===2)this.pluck(notes[1],off+.11,.022,1.2)
      this.beat++;this.next=t+off+[.355,.404,.337,.372,.326,.394,.309,.381][r]
    }
  }
  K.Sound=Sound
  K.soundDefaults=Object.freeze(defaults)
})(globalThis.KF)
