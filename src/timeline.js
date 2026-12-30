'use strict'
;((K)=>{
  const {check,clone,validateSnapshot,ruleset}=K
  const typ='kronenfurt.replay'
  const fields=['action','type','target','point','start','arrival','ids','choice','append','withGate','ring','dest','decline','sell','multi','serial','index','resumeWork','batch','assist']
  function cleanOrder(cmd){
    const out={}
    for(const k of fields)if(cmd[k]!=null){
      if(k==='point'||k==='start')out[k]={x:cmd[k].x,y:cmd[k].y}
      else out[k]=cmd[k]
    }
    if(cmd.action==='quarter')out.lots=cmd.lots.map(({type,u,v,axis})=>({type,u,v,axis:axis||0}))
    if(cmd.action==='muster')out.muster=K.copyMuster(cmd.muster)
    return clone(out)
  }
  // A lightweight equality check for comparing a played and a replayed
  // world. Network-only delta metadata does not belong to either world.
  function stamp(state){
    const data=JSON.stringify(state,(k,v)=>['sent','wasLed','wasClaimed','frameTime','px','py'].includes(k)?undefined:v)
    let h=2166136261
    for(let j=0;j<data.length;j++)h=Math.imul(h^data.charCodeAt(j),16777619)
    return (h>>>0).toString(36)
  }
  const rulesOK=file=>check(file?.format===typ&&K.compatible(file.ruleset),K.t('Diese Datei gehört zu einer anderen Spielversion.'))
  const validTime=t=>Number.isSafeInteger(t)&&t>=0&&t<=1728000
  function checkTape(file){
    rulesOK(file)
    const {initial,orders,end,frames}=file
    validateSnapshot(initial)
    check(validTime(end)&&end>=initial.tick&&Array.isArray(orders)&&orders.length<=200000)
    check(Array.isArray(frames)&&frames.length<=16)
    if(file.orderUpdate!=null){
      const {tick,index}=file.orderUpdate
      check(initial.settings.edition>=101&&validTime(tick)&&tick>=initial.tick&&tick<=end&&
        Number.isInteger(index)&&index>=0&&index<=orders.length&&
        !(orders[index-1]?.tick>tick||orders[index]?.tick<tick))
    }
    if(file.moments!=null){
      const {W,H}=K.dimensions(initial.settings)
      check(Array.isArray(file.moments)&&file.moments.length<=6)
      for(const m of file.moments){
        check(m&&validTime(m.tick)&&m.tick>=initial.tick&&m.tick<=end&&
          Number.isInteger(m.actor)&&m.actor>=0&&m.actor<initial.teams.length&&
          ['battle','breach','relic'].includes(m.kind)&&
          Number.isFinite(m.x)&&m.x>=-512&&m.x<=W+512&&Number.isFinite(m.y)&&m.y>=-512&&m.y<=H+512&&
          Number.isFinite(m.weight)&&m.weight>=0&&m.weight<=1e7)
        check(Object.keys(m).every(k=>['tick','kind','x','y','actor','weight'].includes(k)))
      }
    }
    let t=initial.tick,adoption=-1
    for(const [index,e] of orders.entries()){
      check(validTime(e.tick)&&e.tick>=t&&e.tick<=end&&Number.isInteger(e.actor)&&initial.humans.includes(e.actor))
      const c=e.cmd
      check(c&&typeof c.action==='string'&&c.action.length<=28)
      if(c.action==='adoptVillage'){
        check(adoption<0&&K.canAdoptVillage(initial,e.actor))
        adoption=index
      }
      if(c.type!=null)check(typeof c.type==='string'&&/^[A-Za-z][A-Za-z0-9]{0,39}$/.test(c.type))
      if(c.ids)check(Array.isArray(c.ids)&&c.ids.length<=K.selectionMax&&c.ids.every(Number.isSafeInteger))
      if(c.resumeWork!=null)check(['build','construct'].includes(c.action)&&typeof c.resumeWork==='boolean')
      if(c.assist!=null)check(K.validBuildAssist(c))
      if(c.batch!=null)check(c.action==='build'&&K.canBatch(c.type)&&Number.isInteger(c.batch)&&c.batch>=1&&c.batch<=9)
      for(const key of ['point','start'])if(c[key])check(Number.isFinite(c[key].x)&&Number.isFinite(c[key].y))
      for(const key of ['target','choice','dest','index','serial'])if(c[key]!=null)check(Number.isSafeInteger(c[key]))
      if(c.arrival!=null)check(c.action==='secure'&&Number.isSafeInteger(c.arrival)&&c.arrival>e.tick&&c.arrival<=e.tick+36000)
      if(c.action==='quarter')check(K.validQuarter(c.lots))
      if(c.action==='muster')check(K.validMuster(c.muster,initial.settings.limit,K.dimensions(initial.settings)))
      K.checkPlain(c)
      t=e.tick
    }
    t=initial.tick
    for(const f of frames){
      const s=validateSnapshot(f.state)
      check(s.tick>t&&s.tick<=end&&s.mode===initial.mode&&s.seed===initial.seed&&s.map===initial.map&&s.settings.size===initial.settings.size)
      check(Number.isSafeInteger(f.index)&&f.index>=0&&f.index<=orders.length)
      const changed=adoption>=0&&f.index>adoption
      check(s.settings.expanse===(changed?false:initial.settings.expanse)&&s.settings.housing===(changed?5:initial.settings.housing))
      check(!(orders[f.index-1]?.tick>s.tick||orders[f.index]?.tick<s.tick))
      t=s.tick
    }
    return file
  }
  class Recorder{
    constructor(g,part=null){
      if(part)checkTape(part)
      this.initial=part?.initial||g.snapshot()
      this.orders=part?.orders.slice()||[]
      if(g.revisedOrders)this.orderUpdate=part?.orderUpdate||{tick:g.tick,index:this.orders.length}
      this.frames=part?.frames.slice()||[]
      this.moments=clone(part?.moments||[])
      this.fights=[]
      this.every=1200
      g.recorder=this
    }
    accept(g,id,cmd){
      if(g.humans.includes(id))this.orders.push({tick:g.tick,actor:id,cmd:cleanOrder(cmd)})
    }
    // Index real encounters, including AI attacks, without recording video
    // or making a game snapshot for every casualty. Keep memory bounded
    // independently of game length. No random numbers or orders are used.
    mark(g,kind,at,actor,weight){
      if(g.settings.edition<101||!g.teams[actor])return
      const own=g.humans.includes(actor)||g.humans.includes(at.team)
      const score=weight*(own?2:1)
      let front=kind==='battle'&&this.fights.find(m=>g.tick-m.tick<160&&K.dist2(at,m)<330**2)
      if(front)front.weight=Math.min(1e7,front.weight+score)
      else{
        front={tick:g.tick,actor,kind,x:at.x,y:at.y,weight:score}
        if(kind==='battle'){
          this.fights.unshift(front)
          if(this.fights.length>32)this.fights.pop()
        }
      }
      if(kind==='battle'&&front.weight<6)return
      const nearby=this.moments.find(m=>Math.abs(m.tick-front.tick)<240)
      if(nearby===front||nearby&&nearby.weight>=front.weight)return
      if(nearby)this.moments.splice(this.moments.indexOf(nearby),1)
      this.moments.push(front)
      if(this.moments.length>6){
        this.moments.sort((a,b)=>b.weight-a.weight||a.tick-b.tick)
        this.moments.pop()
      }
    }
    capture(g){
      if((g.tick-this.initial.tick)%this.every!==0||g.tick===this.initial.tick||g.result)return
      const max=g.settings.limit>=300&&g.teams.length>=5?8:14
      if(this.frames.length>=max){
        this.frames=this.frames.filter((_,i)=>i%2===1)
        this.every*=2
        if((g.tick-this.initial.tick)%this.every!==0)return
      }
      this.frames.push({index:this.orders.length,state:g.snapshot()})
    }
    export(g,brief=false){
      const frames=brief?[]:this.frames.slice()
      // Keyframes only accelerate seeking. Reduce them first to stay within
      // the import limit even on large maps. Keep the command log intact.
      if(frames.length){
        let budget=47*1024**2-JSON.stringify(this.initial).length-JSON.stringify(this.orders).length
        for(let i=frames.length-1;i>=0;i--){
          const size=JSON.stringify(frames[i]).length
          if(size>budget)frames.splice(i,1)
          else budget-=size
        }
      }
      const moments=clone(this.moments).sort((a,b)=>a.tick-b.tick)
      return {format:typ,ruleset,initial:this.initial,orders:this.orders.slice(),frames,...(moments.length?{moments}:{}),
        ...(this.orderUpdate?{orderUpdate:{...this.orderUpdate}}:{}),
        end:g.tick,result:g.result,started:g.started,checksum:brief?null:stamp(g.snapshot())}
    }
  }
  class Replay{
    constructor(file,viewer){
      this.file=checkTape(file)
      this.me=file.initial.teams[viewer]?viewer:file.initial.humans[0]||0
      this.start=file.initial.tick
      this.end=file.end
      this.reset(this.start)
    }
    perspective(id){
      if(!Number.isInteger(id)||!this.game.teams[id])return
      this.game.me=this.me=id
    }
    reset(tick){
      const frame=this.file.frames.filter(f=>f.state.tick<=tick).at(-1)
      this.index=frame?.index||0
      this.game=new K.Game({me:this.me,snapshot:clone(frame?.state||this.file.initial)})
      this.verified=null
      this.dispatch()
      return this.game
    }
    dispatch(){
      const g=this.game,log=this.file.orders,update=this.file.orderUpdate
      // A recording without this boundary predates the fixes. It must
      // still reproduce losses, assistance and interrupted deliveries.
      g.legacyOrders=!update||g.tick<update.tick||this.index<update.index
      while(this.index<log.length&&log[this.index].tick===g.tick){
        const e=log[this.index++],result=K.issue(g,e.actor,e.cmd)
        check(!result.error||result.n>0,K.t('Auftrag')+' '+this.index+' '+K.t('weicht bei')+' '+K.fmt(g.clock)+' '+K.t('von der Aufzeichnung ab.'))
        if(update&&g.tick===update.tick&&this.index===update.index)g.legacyOrders=false
      }
      if(g.tick===this.end&&this.verified==null){
        if(this.file.started)g.begin()
        this.verified=this.file.checksum?stamp(g.snapshot())===this.file.checksum:true
        check(this.verified,K.t('Der Endstand stimmt nicht mit der gespeicherten Partie überein.'))
      }else check(!g.result||g.tick===this.end,K.t('Die Partie endete früher als in der Aufzeichnung.'))
    }
    step(){
      const g=this.game
      if(g.tick>=this.end)return false
      if(!g.started)g.begin()
      g.step();this.dispatch()
      return true
    }
    seek(tick){
      const target=K.clamp(Math.floor(tick),this.start,this.end)
      this.reset(target)
      while(this.game.tick<target){this.step();this.game.events.length=0}
      return this.game
    }
  }
  Object.assign(K,{Recorder,Replay,checkTape,worldStamp:stamp})
})(globalThis.KF)
