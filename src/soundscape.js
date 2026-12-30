'use strict'
// Quiet, position-aware environmental effects. No audio downloads, samples,
// timers or simulation events. All sources go through the effects fader.
;((K)=>{
  const {clamp}=K
  const interval={chapel:54,forge:16,market:31,mill:24}
  function sources(v){
    const list=new Map(),g=v.game,a=v.sky
    if(!a||!g.teams[g.me]||v.weather.night>.62)return list
    const range=clamp(.62*v.w/v.z,330,718)
    for(const {o} of v.items){
      if(o.kind!=='building'||!Object.hasOwn(interval,o.type)||!o.done||o.ghost||
        o.team!==g.me||o.hp<v.maxHealth(o)*.49||!g.visible(o))continue
      // A modest audible radius avoids hearing an entire city when zoomed out.
      const dx=o.x-v.cx,dy=o.y-v.cy
      const far=o.type==='chapel'?range*1.16:range
      const nearby=clamp(1-Math.hypot(dx,dy/K.ASPECT)/far,0,1)
      if(nearby<.074)continue
      const busy=o.type==='forge'&&!!o.queue?.length
      const gain=Math.sqrt(nearby)*(1-.41*a.rain-.19*a.snow)*(busy?1.16:1)*clamp(v.z,.42,1)
      if(list.has(o.type)&&list.get(o.type).gain>=gain)continue
      list.set(o.type,{type:o.type,busy,gain,pan:clamp(1.69*dx*v.z/v.w,-.84,.84)})
    }
    return list
  }
  class TownSounds{
    constructor(sound){
      this.sound=sound;this.due={};this.next=0;this.active=null
    }
    stop(){
      const group=this.active
      if(!group)return
      this.active=null
      const t=this.sound.ctx.currentTime
      group.output.gain.setTargetAtTime(0,t,.009)
      for(const node of group.voices)try{node.stop(t+.053)}catch{}
    }
    sample(v){
      const snd=this.sound,t=snd.ctx.currentTime
      if(!snd.on||!snd.ambience||!snd.volume||document.hidden){this.stop();return}
      if(snd.talking||snd.currentReport){this.stop();this.next=Math.max(this.next,t+1.2);return}
      if(t<this.next&&!this.active)return
      const audible=sources(v)
      if(this.active){
        const from=audible.get(this.active.from)
        if(!from)this.stop()
        else{
          this.active.output.gain.setTargetAtTime(from.gain,t,.23)
          this.active.pan?.pan.setTargetAtTime(from.pan,t,.28)
        }
      }
      if(t<this.next||this.active)return
      let choice,rank=-Infinity
      for(const source of audible.values()){
        const type=source.type
        if(t<(this.due[type]||0))continue
        const score=source.gain+Number(source.busy)*.48+Math.random()*.17
        if(score>rank){choice=source;rank=score}
      }
      if(choice){
        this.strike(choice)
        this.due[choice.type]=t+interval[choice.type]*(.86+.39*Math.random())*(choice.busy?.61:1)
      }
      this.next=t+(choice?4.6+Math.random()*3.84:1.2)
    }
    strike({type,gain,pan}){
      if(!Object.hasOwn(interval,type))return
      this.stop()
      const snd=this.sound,c=snd.ctx,at=c.currentTime+.024
      const output=c.createGain(),stereo=c.createStereoPanner?.()
      output.gain.value=gain
      if(stereo){stereo.pan.value=pan;output.connect(stereo);stereo.connect(snd.gain)}
      else output.connect(snd.gain)
      const group=this.active={output,pan:stereo,from:type,voices:new Set()}
      const play=(node,signal,dt,length,level,rise=.004)=>{
        const amp=c.createGain(),start=at+dt
        signal.connect(amp);amp.connect(output)
        amp.gain.setValueAtTime(.00001,start)
        amp.gain.exponentialRampToValueAtTime(level,start+rise)
        amp.gain.exponentialRampToValueAtTime(.00001,start+length)
        group.voices.add(node)
        node.onended=()=>{
          node.disconnect();amp.disconnect();group.voices.delete(node)
          if(!group.voices.size){
            if(this.active===group)this.active=null
            output.disconnect();stereo?.disconnect()
          }
        }
        node.start(start);node.stop(start+length+.004)
      }
      const resonance=(hz,dt,length,level,ratio=1,rise)=>{
        const tone=c.createOscillator()
        tone.frequency.setValueAtTime(hz,at+dt)
        if(ratio!==1)tone.frequency.exponentialRampToValueAtTime(hz*ratio,at+dt+length*.73)
        play(tone,tone,dt,length,level,rise)
      }
      const impact=(freq,dt,length,level,q)=>{
        const noise=c.createBufferSource(),filter=c.createBiquadFilter()
        noise.buffer=snd.buffer;filter.type='bandpass';filter.frequency.value=freq;filter.Q.value=q
        noise.connect(filter);play(noise,filter,dt,length,level)
      }
      if(type==='chapel'){
        // Bell hum, prime and inharmonic upper partials from a single blow.
        impact(1150,0,.21,.048,1.6)
        for(const [hz,level,seconds] of [[191,.045,4.5],[383,.051,4.1],[385.17,.024,3.6],[462,.031,2.92],[571,.014,2.16],[769,.034,2.37],[1014,.009,1.3],[1589,.006,.75]]){
          resonance(hz,0,seconds,level,1,.019)
        }
      }else if(type==='forge'){
        for(const dt of [0,.535,1.17]){
          const ratio=.975+Math.random()*.05
          impact(2380,dt,.123,.195,.89);resonance(217,dt,.13,.081,.79)
          resonance(1089*ratio,dt,.69,.033);resonance(1743*ratio,dt,.46,.016)
          resonance(3141*ratio,dt,.32,.011)
        }
      }else if(type==='market'){
        for(let j=0;j<6;j++){
          const dt=j*.18+Math.random()*.027
          impact(660,dt,.19,.104,1.53)
          resonance(174+j%2*33,dt,.114,.047,.62)
        }
        resonance(639,.21,.46,.019,.61,.08)
      }else{
        for(const dt of [0,1.03]){
          impact(340,dt,.33,.167,2.7);resonance(124,dt,.28,.076,.67)
          resonance(485,dt+.13,.67,.014,.52,.14)
        }
      }
    }
  }
  K.audibleVillage=sources
  K.TownSounds=TownSounds
})(globalThis.KF)
