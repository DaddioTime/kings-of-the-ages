'use strict'
;((K)=>{
  // Keep unit identity independent of selection order, replays and saves.
  // A party is led by the voice of its realm, a single worker always
  // answers in the same voice. No speech choices touch simulation state.
  const worker=id=>K.workerVoices[id%K.workerVoices.length]
  function choose(s,type,{actor,group}){
    const lang=K.language?.spoken||'de'
    const bank=lang==='de'?K:K.voiceBanks?.[lang]
    if(!bank)return
    const prefix=lang==='de'?'':lang+'/'
    const local=group&&bank.dialectCues[s.realm]?.[type]
    const turns=s.variants??={}
    if(local&&(type!=='age'||(turns.age=(turns.age||0)+1)%2)){
      return {id:prefix+'realm/'+s.realm+'/'+type,cue:local,bytes:bank.dialects[s.realm][type]}
    }
    const list=bank.voiceCues[type]
    if(!list)return
    const choices=[]
    for(let i=0;i<list.length;i++)if(!actor||list[i].actor===actor)choices.push(i)
    if(!choices.length)return
    const key=type+'/'+(actor||'any'),pos=turns[key]||0
    turns[key]=(pos+1)%choices.length
    const index=choices[pos]
    return {id:prefix+type+'/'+index,cue:list[index],bytes:bank.voices[type][index]}
  }
  Object.assign(K.Sound.prototype,{
    voiceFor(u){
      if(u.type==='villager'&&Number.isFinite(this.seed)){
        // Preserve the speaker for existing games, even across reconnects.
        return Math.abs(u.id+u.team+this.seed)%3===1?'hanna':'danko'
      }
      return worker(u.id)
    },
    audible(report){
      return !!(this.ctx&&this.on&&this.volume&&this.speechVolume&&!document.hidden&&(report?this.reports:this.voices))
    },
    cancelReady(){
      clearTimeout(this.readyTimer);this.readyTimer=null;this.pendingOrder=null
    },
    selection(units){
      this.cancelReady()
      const villagers=units.filter(u=>u.type==='villager')
      if(!villagers.length||!this.audible(false))return
      const actor=this.voiceFor(villagers[0]),group=villagers.length>1
      // A quick right click should acknowledge the job instead of starting
      // a question and immediately cutting it off.
      this.readyTimer=setTimeout(()=>{
        this.readyTimer=null
        this.speak('ready',false,false,{actor,group})
      },235)
    },
    silence(){
      this.cancelReady()
      this.speechId=(this.speechId||0)+1
      this.speechUntil=0;this.currentType='';this.currentReport=false
      if(!this.talking)return
      const now=this.ctx.currentTime,vol=this.talkGain.gain
      vol.cancelScheduledValues(now)
      vol.setTargetAtTime(0,now,.009)
      this.talking.stop(now+.045)
      this.talking=this.talkGain=null
    },
    speak(type,report=false,urgent=false,who={}){
      if(!this.audible(report))return
      const c=this.ctx,now=c.currentTime
      if(!urgent&&now<this.speechUntil&&(!report||this.currentReport)){
        // Never accumulate a queue of old commands. The latest job may
        // follow a greeting that has already started playing.
        if(!report&&type!=='ready'&&this.currentType==='ready'){
          // Regional greetings can last up to 1.8 s. Tie freshness
          // to the actual end of the line, including a small timing margin.
          this.pendingOrder={type,who,until:this.speechUntil+.2}
        }
        return
      }
      const recent=this.lastSpoken??={}
      if(!urgent&&now-(recent[type]??-20)<(report?8:type==='ready'?3:2.1))return
      const line=choose(this,type,who)
      if(!line)return
      const {id,cue,bytes}=line
      this.silence()
      this.currentReport=report;this.currentType=type
      const token=this.speechId
      const earliest=now+(type==='danger'&&this.signal?K.signalLead:0)
      this.speechUntil=earliest+cue.play+.16
      this.spoken??=new Map()
      if(!this.spoken.has(id)){
        this.spoken.set(id,K.decodeClip(c,bytes))
      }
      this.spoken.get(id).then(buffer=>{
        if(token!==this.speechId)return
        if(!this.audible(report)){this.silence();return}
        const src=c.createBufferSource(),mix=c.createGain(),start=Math.max(earliest,c.currentTime)
        const duration=Math.min(cue.play,buffer.duration-cue.offset)
        const level=cue.gain*(report?1:.92)
        src.buffer=buffer
        mix.gain.setValueAtTime(0,start)
        mix.gain.linearRampToValueAtTime(level,start+.006)
        mix.gain.setValueAtTime(level,start+duration-.028)
        mix.gain.linearRampToValueAtTime(0,start+duration)
        src.connect(mix);mix.connect(this.speechBus)
        src.onended=()=>{
          src.disconnect();mix.disconnect()
          if(this.talking!==src)return
          this.talking=this.talkGain=null;this.currentType='';this.currentReport=false
          const next=this.pendingOrder
          this.pendingOrder=null
          if(next&&c.currentTime<next.until){
            this.speechUntil=0
            this.speak(next.type,false,false,next.who)
          }
        }
        this.talking=src;this.talkGain=mix
        recent[type]=start
        this.speechUntil=start+duration+.14
        src.start(start,cue.offset,duration)
      }).catch(()=>{
        this.spoken.delete(id)
        if(token===this.speechId)this.silence()
      })
      return cue
    },
    reply(g,cmd){
      const {action,ids,target}=cmd
      if(action==='unseal')return this.speak('unseal',true,true)
      if(!this.audible(false))return
      const o=g.get(target)
      const party=(ids||[]).map(id=>g.get(id)).filter(u=>u?.team===g.me&&u.kind==='unit')
      const villagers=party.filter(u=>u.type==='villager')
      const who=villagers.length?{actor:this.voiceFor(villagers[0]),group:villagers.length>1}:{}
      let type
      if(action==='pilgrimage'||action==='relic'){
        type=action==='relic'&&o?.kind!=='relic'?'carry':'find'
        delete who.actor
      }else if(action==='herd'||action==='flock'){
        type='flock'
        const speaker=action==='herd'?g.people(g.me,'scout').find(u=>u.job==='herd'&&u.target===target):o
        if(speaker)who.actor=this.voiceFor(speaker)
      }else if(action==='hunt'){
        type='hunt'
        if(party.length)who.actor=this.voiceFor(party[0])
      }else if(action==='build')type='build'
      else if(!villagers.length)return
      else if(action==='harvest'&&o){
        if(K.beast(o))type=o.claimed?'meat':o.type==='sheep'?'food':'hunt'
        else type=o.type==='farm'?'field':K.goods[o.type]
      }else if(action==='construct')type=o?.done?'repair':'build'
      else if(action==='care')type=villagers.some(u=>u.job==='care'||u.afterDeposit?.job==='care')?'care':'order'
      else if(action==='move')type='move'
      else if(['halt','shelter','escort'].includes(action))type='order'
      if(type){
        this.cancelReady()
        this.speak(type,false,false,who)
      }
    },
    report(g,e){
      const k=e.kind
      if(k==='discovery'){
        this.chime([659,988,1319],.15);this.speak('discovery',true)
      }else if(k==='alarm')this.speak('danger',true)
      else if(k==='bell')this.speak(e.clear?'safe':'alarm',true,true)
      else if(k==='end')this.speak(g.allied(e.winner,g.me)?'victory':'loss',true,true)
      else if(e.team===g.me&&k==='age')this.speak('age',true,true,{group:true})
      else if(e.team===g.me&&k==='built'&&!K.isStroke(e.type))this.speak('built',true)
      else if(k==='notice'&&e.cue)this.speak(e.cue,true)
    }
  })
})(globalThis.KF)
