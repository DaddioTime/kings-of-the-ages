'use strict'
// Living Kingdoms. The absence of settings.living is deliberate on older
// saves: their economic decisions and replay hashes stay on the old rules.
;((K)=>{
  const {resources,random}=K
  const personas={
    merchant:{name:'Handelshaus',desc:'Baut früh einen Markt, handelt und versorgt Verbündete.',age:.96,force:.88,work:1.23,first:1.10,interval:1.12,keep:1,priority:['market','mill','stable','university']},
    mason:{name:'Festungsbauer',desc:'Sichert die Siedlung mit Toren, Türmen und einer Burg.',age:1.1,force:1,work:1.13,first:1.15,interval:1.18,keep:3,priority:['mine','tower','forge','castle']},
    vanguard:{name:'Eroberer',desc:'Setzt früh auf eine grosse mobile Streitmacht.',age:1.04,force:1.16,work:1,first:.83,interval:.8,keep:0,priority:['barracks','stable','forge','workshop']},
    steward:{name:'Landvogt',desc:'Besiedelt früh neues Land, legt Weiden an und erforscht Verbesserungen.',age:.91,force:.95,work:1.36,first:1.02,interval:1,keep:1,priority:['mill','pasture','farm','chapel']},
    pilot:{name:'Hafenmeister',desc:'Setzt auf Häfen, Fischerei und den Handel mit fernen Ufern.',age:1,force:1,work:1.21,first:1.13,interval:1,keep:1,priority:['lumber','market','range','mine']},
    prior:{name:'Äbtissin',desc:'Bevorzugt Klöster, Reliquien und eine starke Begleitung.',age:.90,force:.91,work:1.13,first:1.23,interval:1.09,keep:2,priority:['chapel','mine','range','university']},
    horse:{name:'Reitervogt',desc:'Sammelt früh Nahrung und sucht bewegliche Gegner mit Reitern.',age:.99,force:1.11,work:1.05,first:.92,interval:.88,keep:0,priority:['stable','mill','farm','forge']},
    master:{name:'Baumeisterin',desc:'Baut eine grosse Wirtschaft auf und strebt nach dem Sternenpalast.',age:.89,force:.89,work:1.31,first:1.15,interval:1.14,keep:3,priority:['mine','lumber','university','castle']}
  }
  const profiles=Object.keys(personas)
  const valleyKeys=['ageCost','peace','abundance','dayCycle','seasons','regrow','personas']
  const oneOf=(value,list,fallback)=>list.includes(value)?value:fallback
  const valleyOptions=(v={},count=2)=>({
    living:true,ageCost:oneOf(v.ageCost,[75,100,150],100),peace:oneOf(v.peace,[0,5,10,20,30],0),
    abundance:oneOf(v.abundance,[75,100,150,200],100),dayCycle:v.dayCycle===true,seasons:v.seasons===true,regrow:v.regrow===true,
    personas:Array.from({length:count},(_,i)=>oneOf(v.personas?.[i],profiles,'random'))
  })
  const report=(t,time)=>[time,...resources.map(k=>t.inflow[k]),...resources.map(k=>t.resources[k])]
  const validateValley=(s,fail)=>{
    fail(Array.isArray(s.teams)&&s.teams.length<=8)
    const v=s.valley,cfg=s.settings,normal=valleyOptions(cfg,s.teams.length)
    fail(v&&cfg.living===true&&valleyKeys.every(k=>JSON.stringify(cfg[k])===JSON.stringify(normal[k])))
    fail(Number.isInteger(v.stride)&&v.stride>=30&&v.stride<=15360)
    fail(Array.isArray(v.history)&&v.history.length<=360&&v.history.every(row=>Array.isArray(row)&&row.length===1+s.teams.length*9&&row.every(Number.isFinite)))
    for(const t of s.teams){
      fail(profiles.includes(t.ai?.persona)&&Number.isFinite(t.ai?.pace))
      fail(t.inflow&&resources.every(k=>Number.isFinite(t.inflow[k])))
      fail(Array.isArray(t.balance)&&t.balance.length>0&&t.balance.length<=61&&t.balance.every(row=>Array.isArray(row)&&row.length===9&&row.every(Number.isFinite)))
    }
    K.validateCountryside(s,fail)
    K.checkCharts(s,fail)
  }
  Object.assign(K.Game.prototype,{
    epoch(n){
      const a=K.ages[n],factor=this.settings.ageCost||100
      if(factor===100||!a?.cost)return a
      return {...a,cost:Object.fromEntries(Object.entries(a.cost).map(([k,v])=>[k,Math.ceil(v*factor/100)]))}
    },
    peaceLeft(){return Math.max(0,(this.settings.peace||0)*60-this.clock)},
    initValley(state){
      this.valley=state||{history:[],stride:30}
      if(!state){
        // Keep the starting ruler of established seeds when that ruler
        // is still in the pool. Reroll retired profiles uniformly.
        const pool=this.settings.captains?profiles.filter(key=>K.captainKeys.includes(key)):profiles
        const count=this.settings.dynasty?pool.length:4
        const draw=random(this.seed^0xbda2c)
        const original=Math.floor(draw()*(this.settings.dynasty?profiles.length:count))
        const offset=original<count?original:Math.floor(draw()*count)
        for(const t of this.teams){
          const ai=t.ai,id=t.id,rng=random(this.seed^Math.imul(id+23,0x359da21))
          ai.persona=this.settings.personas[id]==='random'?pool[(offset+id)%count]:this.settings.personas[id]
          const p=personas[ai.persona]
          ai.pace=p.age*(.9+.20*rng())
          ai.wave=Math.max(this.settings.peace*60+24+Math.floor(rng()*44),Math.round(ai.wave*p.first))
          ai.nextAid=65+id*13
          t.inflow={food:0,wood:0,gold:0,stone:0}
          t.balance=[report(t,0)]
        }
        if(this.settings.abundance!==100)for(const n of this.nodes){
          if(!K.wild(n.type)&&n.type!=='sheep')n.amount=Math.round(n.amount*this.settings.abundance/100)
        }
        this.captureYear()
      }
      this.initCountryside?.(state)
    },
    credit(t,k,amount){
      t.resources[k]+=amount
      if(t.inflow)t.inflow[k]+=amount
    },
    flow(id){
      const t=this.teams[id],row=t.balance?.[0]
      const latest=this.clock<60?report(t,this.clock):t.balance?.at(-1)
      const seconds=row?latest[0]-row[0]:0
      return resources.map((k,i)=>{
        if(seconds<=0)return {k,earned:0,spent:0,net:0,seconds:0}
        const earned=latest[i+1]-row[i+1],net=latest[i+5]-row[i+5]
        const income=Math.round(earned*60/seconds),expense=Math.max(0,Math.round((earned-net)*60/seconds))
        return {k,earned:income,spent:expense,net:income-expense,seconds}
      })
    },
    // Close a full second after production and deliveries, using the same
    // endpoints for all four goods. Don't extrapolate a partial last bucket.
    recordBalance(){
      for(const t of this.teams){
        t.balance.push(report(t,this.clock))
        if(t.balance.length>61)t.balance.shift()
      }
      if(this.tick%(this.valley.stride*20)===0)this.captureYear()
    },
    historyPoint(){
      const point=[this.clock]
      for(const t of this.teams)point.push(this.pop(t.id),this.people(t.id,'villager').length,t.age,t.stats.gathered,t.stats.traded,...resources.map(k=>Math.round(t.resources[k])))
      return point
    },
    captureYear(){
      const v=this.valley
      if(v.history.length>=360){
        v.history=v.history.filter((_,i)=>!(i%2))
        v.stride*=2
      }
      v.history.push(this.historyPoint())
    },
    valleyStep(){
      const s=this.settings
      if(s.peace&&this.tick===s.peace*1200)this.notice(K.t('Die Friedenszeit ist vorbei.'),'flag',null,'peace')
      if(s.peace&&this.tick===s.peace*1200-600)this.notice(K.t('Noch 30 Sekunden Friedenszeit.'),'flag',null,'peaceSoon')
      this.countrysideStep?.()
    },
    strategy(id){
      const base=K.levels[this.difficulty],ai=this.teams[id].ai,p=personas[ai.persona]
      if(!p||!this.valley)return base
      const strength=this.difficulty==='hard'?1:0
      let force=Math.max(10,Math.min(this.limit-12,Math.round((base.force+Math.max(0,this.limit-80)*.23)*p.force)))
      const workforce=Math.min(this.limit-10,Math.round((base.workforce+strength*Math.max(0,this.limit-80)*.06)*p.work))
      // Late cities can sustain a larger expedition. Grow the target only
      // with time, a real population ceiling and a developed economy.
      if(this.difficulty!=='easy'&&this.teams[id].age>=3&&!this.mission&&!this.scenario){
        const ceiling=(this.limit-workforce-4)*(strength?.96:.67)
        const share={merchant:.86,steward:.91,vanguard:1,mason:.96,pilot:.89,horse:.98,prior:.88,master:.85}[ai.persona]??.91
        force=Math.max(force,Math.min(Math.floor(ceiling*share),Math.floor(force+Math.max(0,this.clock-660)/12)))
      }
      return {...base,force,workforce,keep:base.keep+p.keep,interval:Math.round(base.interval*p.interval),persona:p}
    },
    // A sustainable settlement needs a work force and productive buildings.
    // Scouting and a lost centre can postpone the next age independently of
    // difficulty. Different goals do not grant free goods or hidden sight.
    advanceReady(id,workers,pace){
      const t=this.teams[id],age=t.age,ai=t.ai
      if(age>=this.maxAge)return false
      if(!this.valley)return this.clock>=[0,95,271,530,790][age]*pace
      const since=t.stats.ages.at(-1)||0
      const economy=workers.length/Math.max(1,[0,7,11,15,19][age])
      const delay=[0,85,162,228,275][age]*pace*ai.pace*(.79+(.21/Math.max(.45,Math.min(1.4,economy))))*(this.settings.ageCost/100)**.5
      const alert=t.threat&&t.threat.until>this.clock-23
      return this.clock-since>=delay+((alert&&this.army(id).length<5)?45:0)
    }
  })
  Object.assign(K,{personas,valleyOptions,valleyKeys,validateValley})
})(globalThis.KF)
