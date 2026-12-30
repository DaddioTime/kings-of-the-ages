'use strict'
;((K)=>{
  const {dist2,clamp,ASPECT}=K
  const labels={unknown:'Suchgebiet',ground:'Gefunden',memory:'Letzter Fundort',carrier:'Unterwegs',temple:'Im Kloster',missing:'Spur verloren'}
  const checked=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)
  K.checkCharts=(s,fail)=>{
    const {sectors,charts}=s.valley
    fail(Array.isArray(sectors)&&sectors.length<=7&&sectors.length===s.relics?.length&&sectors.every(checked))
    fail(Array.isArray(charts)&&charts.length===s.teams.length&&charts.every(a=>Array.isArray(a)&&a.length===sectors.length&&
      a.every(o=>o===null||checked(o)&&Object.hasOwn(labels,o.state)&&Number.isInteger(o.owner)&&o.owner>=-1&&o.owner<s.teams.length)))
  }
  Object.assign(K.Game.prototype,{
    // Stagger side valleys instead of piling seven markers onto the river.
    // Check a route from the starting mainland so no ferry is mandatory.
    relicDrop(i,count,original){
      const {box,riverX,waterRadius,inside,land,onBridge}=this.terrain
      const isle=this.terrain.regions?.[i%this.terrain.regions.length]
      const start=this.people(isle?.team[0]??0,'villager')[0]
      const rng=K.random(this.seed^Math.imul(i+71,0x165667b1))
      if(isle){
        const turn=Math.PI*2*rng()
        for(let j=0;j<145;j++){
          const a=turn+j*2.4,d=.36+.5*((j*29)%100)/100
          const p={x:isle.x+isle.rx*K.cos(a)*d,y:isle.y+isle.ry*K.sin(a)*d}
          if(!this.nav.free(p.x,p.y)||!land(p.x,p.y)||this.homes.some(h=>dist2(h,p)<275**2)||
            this.relics.some(o=>dist2(o,p)<300**2)||this.nodes.some(o=>dist2(o,p)<(o.r+38)**2))continue
          if(this.nav.route(start,p,32).length)return p
        }
      }
      const n=count-1,side=i%2?1:-1
      const y=i?box.top+box.height*(.119+.758*(i-1)/(n-1)):box.top+box.height*.5
      const x=riverX(y)+side*Math.max(waterRadius(y)+154,box.width*(i?.17:.055))
      const gap=Math.min(714,box.width*.133)
      let fallback
      for(let k=0;k<156;k++){
        const d=k===0?0:(46+Math.sqrt(k)*39),a=rng()*Math.PI*2
        const p={x:x+K.cos(a)*d,y:y+K.sin(a)*d*ASPECT}
        if(!inside(p.x,p.y,100)||!land(p.x,p.y)||onBridge(p.x,p.y)||!this.nav.free(p.x,p.y)||
          this.relics.some(o=>dist2(o,p)<gap*gap)||this.homes.some(h=>dist2(h,p)<320**2))continue
        if(this.nodes.some(o=>Math.abs(o.x-p.x)<91&&dist2(o,p)<(o.r+(k<76?61:35))**2)||
          this.decor.some(o=>o.solid&&dist2(o,p)<(o.w*.49+54)**2))continue
        if(this.nav.route(start,p,32).length)return p
        fallback=p
      }
      if(this.settings.marches){
        // In a marsh or a deep wood the entire sampled area can be
        // impassable. Even the nearest empty tile can be cut off by trees.
        const near=isle||original
        // A blocked search sector on the mainland must still respect the
        // spacing of the other relics. Island starts have less land.
        const separation=!isle&&this.settings.edition>=101?Math.min(436,this.W*.11):Math.min(300,gap)
        const clear=p=>land(p.x,p.y)&&!onBridge(p.x,p.y)&&inside(p.x,p.y,80)&&
          !this.relics.some(r=>dist2(p,r)<separation**2)&&
          !this.homes.some(h=>dist2(p,h)<275**2)&&
          !this.nodes.some(o=>Math.abs(o.x-p.x)<100&&dist2(o,p)<(o.r+35)**2)&&
          !this.decor.some(o=>o.solid&&dist2(p,o)<(o.w*.49+54)**2)
        return this.nav.reachableSite(start,near,clear)||this.nav.reachableSite(start,near)||{x:start.x,y:start.y}
      }
      return this.nav.closest(original)||fallback||original
    },
    // Separate the rumoured area from the live relic. Never derive it from
    // a hidden carrier or from a monastery to which the relic was delivered.
    sectorFor(n,r){
      const {box,passes,riverX,waterRadius}=this.terrain
      const y=n===0?passes[Math.floor(passes.length/2)]:box.top+box.height*(.12+.76*(n-1)/Math.max(1,this.relics.length-2))
      const x=riverX(y)+(n%2?1:-1)*(n===0?194:Math.max(332,waterRadius(y)+92))
      const dx=((this.seed+n*41)%5-2)*42,dy=((this.seed+n*13)%7-3)*17
      const p=r||{x,y}
      const q={x:clamp(Math.round((p.x+dx)/48)*48,box.left+80,box.right-80),y:clamp(Math.round((p.y+dy)/36)*36,box.top+60,box.bottom-60)}
      const dest=this.nav.closest(q)||q
      if(r&&(dist2(dest,p)>170**2||!this.nav.route(this.people(this.islandHere(r)?.team[0]??0,'scout')[0]||this.home(0),dest,32).length))return {x:p.x,y:p.y}
      return {x:dest.x,y:dest.y}
    },
    initCharts(){
      const v=this.valley
      if(!v||v.charts)return
      v.sectors=this.relics.map((r,i)=>this.sectorFor(i,r))
      v.charts=this.teams.map(()=>this.relics.map(()=>null))
      this.updateCharts(false)
    },
    sighting(r,id){
      const at=this.get(r.temple||r.carrier)||r
      if(!this.visible(at,id))return null
      return {x:at.x,y:at.y,state:r.temple?'temple':r.carrier?'carrier':'ground',owner:at.team??-1}
    },
    updateCharts(notify=true){
      const v=this.valley
      for(const t of this.teams){
        if(t.out)continue
        const a=v.charts[t.id]
        for(const [i,r] of this.relics.entries()){
          const seen=this.sighting(r,t.id),prev=a[i]
          if(seen){
            if(!prev||prev.state!==seen.state||prev.x!==seen.x||prev.y!==seen.y)a[i]=seen
            if(notify&&seen.state==='ground'&&(!prev||prev.state==='missing')){
              if(this.humans.includes(t.id))this.event('notice',seen,{to:t.id,text:K.msg('Reliquie {0} entdeckt. Ein Heiler kann sie bergen.',i+1),icon:'shrine',relicNo:i+1})
              this.event('discovery',seen,{to:t.id,team:t.id})
            }
          }else if(prev&&prev.state!=='missing'&&this.visible(prev,t.id)){
            a[i]={x:prev.x,y:prev.y,state:'missing',owner:-1}
          }
        }
      }
    },
    guide(id=this.me){
      return this.relics.map((r,i)=>{
        const seen=this.sighting(r,id),last=this.valley?.charts[id]?.[i]
        const prev=seen||last||this.valley?.sectors[i]||this.sectorFor(i)
        const state=seen?.state||(!last?'unknown':last.state==='missing'?'missing':'memory')
        const owned=state==='temple'&&this.allied(id,prev.owner)
        const danger=(state==='carrier'||state==='temple')&&!this.allied(id,prev.owner)
        return {id:r.id,x:prev.x,y:prev.y,n:i+1,state,owned,danger,label:owned?K.t('Gesichert'):K.t(labels[state]),
          owner:seen?.owner??-1,radius:state==='unknown'?180:state==='missing'?125:0}
      })
    },
    searchFor(u,r){
      if(!this.valley||!r||r.kind!=='relic'||!['healer','scout'].includes(u?.type)||u.relic)return K.t('Wähle einen freien Heiler oder Späher.')
      const info=this.guide(u.team).find(p=>p.id===r.id)
      if(!info||['carrier','temple'].includes(info.state))return K.t('Diese Reliquie wird bereits getragen oder bewahrt.')
      if(info.state==='ground'&&u.type==='healer')return this.pickup(u,r)
      this.send(u,{x:info.x,y:info.y},false)
      u.searchFor=r.id
      this.begin()
      return ''
    },
    searchStep(u){
      const r=this.get(u.searchFor),seen=r&&this.sighting(r,u.team)
      if(seen){
        delete u.searchFor
        if(seen.state==='ground'&&u.type==='healer')this.pickup(u,r)
        else this.setJob(u,'idle')
        return
      }
      if(u.job!=='walk'||!u.order||this.approach(u,u.order,32)!==0){
        delete u.searchFor
        this.setJob(u,'idle')
        this.tell(u.team,K.t('Hier liegt keine sichtbare Reliquie mehr. Prüfe die Karte.'),'shrine',u)
      }
    }
  })
})(globalThis.KF)
