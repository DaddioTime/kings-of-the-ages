'use strict'
// Victory clocks use simulation time, including in replays and rooms.
;((K)=>{
  const {dist2,random,nearest,ASPECT}=K
  const objectiveModes=['ruins','hill','single','rush','defend','time','trade']
  const tradeGoal=3000
  function blindDraw(seed,count){
    const r=random(seed^0x3667ab34),bag=K.nations.map((_,i)=>i)
    for(let n=bag.length;n>1;n--){
      const j=(r()*n)|0
      ;[bag[n-1],bag[j]]=[bag[j],bag[n-1]]
    }
    return bag.slice(0,count)
  }
  function entitlement(t){
    // Count productive actions. Unspent opening stock and gifts score nothing.
    const s=t.stats
    return Math.floor((s.gathered+s.traded)/10+s.buildings*12+s.trained*5+t.learned.length*16+(t.age-1)*90+s.kills*12+s.healed/25)
  }
  function remainingTime(g){return Math.max(0,Math.ceil(g.settings.timeLimit*60+(g.settings.peace||0)*60-g.clock))}
  function plant(g,id,type,home,phase=0){
    const island=g.islandHere(home),tried=new Set()
    const place=p=>{
      const key=Math.round(p.x)+':'+Math.round(p.y)
      if(tried.has(key)||island&&island!==g.islandHere(p))return
      tried.add(key)
      if(g.canBuild(id,type,p,false,true)||g.units.some(u=>K.edge({...p,type,r:K.buildings[type].r},u)<u.r+3))return
      return g.addBuilding(type,id,p,true)
    }
    for(let j=0;j<260;j++){
      const a=phase+j*2.3999632,d=133+Math.sqrt(j)*22
      const b=place(K.snap(type,{x:home.x+d*K.cos(a),y:home.y+d*K.sin(a)*ASPECT}))
      if(b)return b
    }
    // A narrow island might only have one valid site. Check all intervening
    // grid positions in order, staying on the same island as the village.
    const {u,v}=K.grid(K.snap(type,home))
    for(let r=1;r<=(type==='wonder'?36:21);r++)for(let j=-r;j<=r;j++){
      for(const [a,c] of [[r,j],[-r,j],[j,r],[j,-r]]){
        const b=place(K.project(u+a,v+c))
        if(b)return b
      }
    }
  }
  Object.assign(K.Game.prototype,{
    advancedVillage(id){
      const h=this.home(id)
      if(!h||!this.settings.advanced)return
      const t=this.teams[id]
      if(t.startedVillage)return
      t.startedVillage=true
      for(const [i,k] of ['house','house','mill','lumber','farm','farm'].entries())plant(this,id,k,h,i*.94)
      this.nav.rebuild()
      const farms=this.list(id,'farm',true)
      const before=this.people(id,'villager')
      for(let j=0;j<4;j++){
        const p=this.nav.closest({x:h.x+142+j*15,y:h.y+29+j*11},h)
        const u=this.addUnit('villager',id,p||h)
        if(!this.harvest(u,farms[j])){
          u.pref=j<2?'food':'wood'
          this.setJob(u,'auto')
        }
      }
      // Leave one builder free. Founders on the nomad map keep their orders.
      if(!this.started)for(const [i,u] of before.slice(1).entries()){
        u.pref=['food','gold','stone'][i]||'wood'
        this.setJob(u,'auto')
      }
    },
    prepareContest(){
      const v=this.valley,mode=this.settings.victory
      if(mode==='ruins')this.placeRuins()
      if(mode==='hill'){
        const center={x:this.W/2,y:this.H/2}
        for(let i=0;i<1600;i++){
          const a=i*2.4,d=Math.sqrt(i)*31
          const p={x:Math.round(center.x+d*K.cos(a)),y:Math.round(center.y+d*K.sin(a)*ASPECT)}
          if(!this.nav.free(p.x,p.y)||!this.terrain.land(p.x,p.y)||nearest(this.relics,p,()=>true,84)||
             nearest(this.nodes,p,n=>n.amount>0,72)||nearest(this.structures,p,()=>true,165))continue
          v.hill=p;break
        }
        v.hill??=this.nav.closest(center)
      }
      if(mode==='defend'){
        const b=plant(this,0,'wonder',this.homes[0],.7)
        if(!b)throw Error(K.t('Für den Palast fehlt Platz.'))
        v.protected=b.id
      }
      if(this.settings.advanced)for(const t of this.teams)this.advancedVillage(t.id)
      if(this.settings.advanced||mode==='defend')this.nav.rebuild()
    },
    teamScores(){
      const groups=[]
      for(const t of this.teams){
        if(t.out)continue
        let side=groups.find(g=>g.ids.every(i=>this.allied(i,t.id)))
        if(!side){side={ids:[],points:0};groups.push(side)}
        side.ids.push(t.id);side.points+=entitlement(t)
      }
      return groups.sort((a,b)=>b.points-a.points||a.ids[0]-b.ids[0])
    },
    contestTick(mode){
      if(mode==='ruins'){
        this.contestRuins()
      }else if(mode==='time'){
        if(!remainingTime(this)){
          const [lead,next]=this.teamScores()
          this.finish(lead&&lead.points!==next?.points?lead.ids[0]:-1,'time')
        }
      }else if(mode==='trade'){
        const candidates=this.teams.filter(t=>!t.out&&t.stats.traded>=tradeGoal)
          .sort((a,b)=>b.stats.traded-a.stats.traded)
        if(candidates.length){
          const lead=candidates[0]
          const tied=candidates.some(t=>t.stats.traded===lead.stats.traded&&!this.allied(lead.id,t.id))
          this.finish(tied?-1:lead.id,'trade')
        }
      }else if(mode==='rush'){
        const palace=this.structures.find(b=>b.type==='wonder'&&b.done&&b.hp>0)
        if(palace)this.finish(palace.team,'rush')
      }else if(mode==='defend'){
        const b=this.get(this.valley.protected)
        if(!b||b.hp<=0){
          const enemy=this.teams.find(t=>!t.out&&!this.allied(0,t.id))
          this.finish(enemy?.id??-1,'breach')
        }else if(!remainingTime(this))this.finish(0,'defend')
      }else if(mode==='hill'){
        const site=this.valley.hill,active=new Set()
        for(const o of this.units)if(!o.inside&&o.hp>0&&!K.units[o.type].vehicle&&dist2(o,site)<=150**2)active.add(o.team)
        const sides=[...active].sort((a,b)=>a-b),timer=this.timers[0]
        if(!sides.length||!sides.every(a=>sides.every(b=>this.allied(a,b)))){
          if(timer)this.notice(K.t('Der Sonnenhügel ist wieder frei.'),'sunShrine',site)
          this.timers=[]
        }else if(!timer||this.teams[timer.team].out||!sides.every(i=>this.allied(timer.team,i))){
          this.timers=[{key:'h'+sides[0],team:sides[0],until:this.clock+120}]
          this.notice(K.msg('{0} hält den Sonnenhügel.',this.realm(sides[0])),'sunShrine',site)
        }else if(this.clock>=timer.until)this.finish(timer.team,'hill')
      }else return false
      return true
    }
  })
  Object.assign(K,{blindDraw,objectiveModes,tradeGoal,remainingTime,score:entitlement})
})(globalThis.KF)
