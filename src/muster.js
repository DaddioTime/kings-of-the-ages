'use strict'
// One policy per realm. A normal paid, cancellable queue entry is the only
// way a replacement can be created. This module also runs on the LAN host.
;((K)=>{
  const types=Object.keys(K.units).filter(k=>!K.units[k].civil&&!K.units[k].ship)
  const integer=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max
  const dict=v=>v&&typeof v==='object'&&!Array.isArray(v)
  const keys=(v,allowed)=>dict(v)&&Object.keys(v).every(k=>allowed.includes(k))
  const validMuster=(m,limit,{W,H},saved=false)=>{
    if(!keys(m,['counts','reserve','links','point','active','retreat',...(saved?['turn']:[])])||
       typeof m.active!=='boolean'||typeof m.retreat!=='boolean'||
       !keys(m.counts,types)||!keys(m.reserve,K.resources)||
       !K.resources.every(k=>integer(m.reserve[k],99999))||
       !Array.isArray(m.links)||m.links.length>K.selectionMax||new Set(m.links).size!==m.links.length||
       !m.links.every(id=>id>0&&integer(id,1e9))||
       saved&&!integer(m.turn,types.length-1))return false
    if(m.point!==null&&(!keys(m.point,['x','y'])||!Number.isFinite(m.point.x)||!Number.isFinite(m.point.y)||
       m.point.x<0||m.point.y<0||m.point.x>W||m.point.y>H))return false
    const goals=Object.values(m.counts)
    return goals.every(n=>integer(n,limit))&&goals.reduce((a,b)=>a+b,0)<=limit&&(!m.active||goals.some(n=>n>0))
  }
  const copyMuster=m=>({counts:{...m.counts},reserve:{...m.reserve},active:m.active,retreat:m.retreat,
    links:m.links.slice(),point:m.point&&{x:m.point.x,y:m.point.y}})
  const base=()=>({counts:{},reserve:{food:0,wood:0,gold:0,stone:0},links:[],active:false,retreat:false,point:null})
  const fit=u=>u?.kind==='unit'&&u.hp>0&&!u.inside&&types.includes(u.type)
  K.canAdoptCommanders=(g,id)=>!!g.settings.strategy&&!g.settings.commanders&&g.humans.length===1&&g.humans[0]===id&&!g.result&&!g.teams[id].out
  Object.assign(K,{validMuster,copyMuster,musterTypes:types,newMuster:base})
  Object.assign(K.Game.prototype,{
    musterOptions(id){
      const available=new Set()
      for(const [type,b] of Object.entries(K.buildings))if(b.train)
        for(const k of this.training({type,team:id}))if(types.includes(k))available.add(k)
      return [...available]
    },
    setMuster(id,m){
      if(!validMuster(m,this.limit,this))return false
      const available=this.musterOptions(id)
      if(Object.keys(m.counts).some(k=>!available.includes(k)))return false
      const t=this.teams[id],copy=copyMuster(m)
      // A party may lose its leader while its owner is editing the policy.
      copy.links=copy.links.filter(k=>{const u=this.get(k);return fit(u)&&u.team===id})
      // Once retreat is disabled withdrawWounded no longer runs. Without
      // clearing its flag even a fully healed soldier could never lead
      // reinforcements or go back to a village post after disembarking.
      if(this.revisedOrders&&(!copy.retreat||!t.muster?.retreat)){
        const release=u=>{if(u.team===id&&u.withdrew)delete u.withdrew}
        for(const u of this.people(id)){
          release(u)
          u.passengers?.forEach(release)
        }
        for(const b of this.list(id))b.garrison?.forEach(release)
      }
      t.muster={...copy,turn:t.muster?.turn||0}
      return true
    },
    musterCounts(id){
      const live={},queued={}
      const count=u=>{if(u.hp>0&&types.includes(u.type))live[u.type]=(live[u.type]||0)+1}
      for(const u of this.people(id)){
        count(u)
        for(const v of u.passengers||[])count(v)
      }
      for(const b of this.list(id)){
        for(const v of b.garrison||[])count(v)
        for(const q of b.queue)if(types.includes(q.type))queued[q.type]=(queued[q.type]||0)+1
      }
      return {live,queued}
    },
    musterStep(t){
      const m=t.muster,id=t.id
      if(!m?.active||t.out||this.pop(id)+this.reserved(id)>=this.cap(id))return
      const {live,queued}=this.musterCounts(id)
      const idle=this.list(id,null,true).filter(b=>!b.queue.length&&K.buildings[b.type].train)
      const start=m.turn,roster=this.settings.edition>=98?types:types.filter(k=>!K.units[k].edition)
      // Round-robin across unit types, one free slot per building. Never fill
      // a manual queue or assume two buildings can spend the same resources.
      for(let i=0;i<roster.length&&idle.length;i++){
        const idx=(start+i)%roster.length,k=roster[idx]
        let need=(m.counts[k]||0)-(live[k]||0)-(queued[k]||0)
        if(need<=0)continue
        const cost=this.priceFor(k,id).cost
        for(let j=0;j<idle.length&&need>0;j++){
          const b=idle[j]
          if(!K.buildings[b.type].train.includes(k))continue
          if(K.resources.some(r=>cost[r]&&t.resources[r]-cost[r]<m.reserve[r]))break
          if(this.enqueue(b,k))continue
          b.queue[0].muster=true
          idle.splice(j--,1);need--;m.turn=(idx+1)%roster.length
        }
      }
    },
    musterLeader(m,u){
      // Stable order avoids replacing an entire column with a different
      // leader whenever the front rank swaps positions.
      for(const id of m.links){
        const v=this.get(id)
        if(v!==u&&fit(v)&&!v.guardPost&&v.team===u.team&&!v.rejoining&&!this.retreating(v)&&
           (!this.revisedOrders||!this.onRelicDuty(v)))return v
      }
    },
    rallyMuster(u){
      const m=this.teams[u.team].muster
      if(!m?.active)return false
      const lead=this.musterLeader(m,u),dest=lead||m.point
      if(!dest)return false
      if(this.terrain.regions&&this.islandHere(u)!==this.islandHere(dest)){
        if(this.settings.captains&&!K.units[u.type].vehicle){
          // Another replacement may already be on the way in the same
          // shuttle. Share its next trip even if the first load has sailed.
          const sector=this.nav.districtOf(u,u.team)
          const ship=this.people(u.team,'ferry').find(b=>b.shuttle?.action==='march'&&b.shuttle.realm==null&&
            this.islandHere(b.shuttle)===this.islandHere(dest)&&K.dist2(b.shuttle,dest)<100**2&&
            this.nav.districtOf(b.shuttle.from,u.team)===sector)
          if(ship)return this.continuePassage(u,{action:'march',point:dest})
        }
        return !!this.arrangePassage(u.team,[u],'march',dest,null)?.booked
      }
      this.send(u,dest,true)
      if(lead)u.rejoining=lead.id
      return true
    },
    trackMuster(u){
      const m=this.teams[u.team].muster
      let v=this.get(u.rejoining)
      if(!m?.active||u.job!=='march'||u.after?.length){delete u.rejoining;return}
      if(!fit(v)||v.team!==u.team||this.retreating(v)||this.revisedOrders&&(v.guardPost||this.onRelicDuty(v))){
        v=this.musterLeader(m,u)
        if(v&&this.revisedOrders)u.rejoining=v.id
      }
      if(!v){delete u.rejoining;return}
      if(K.dist2(u,v)<96**2){
        delete u.rejoining
        // A long battle can replace the entire force several times. Old
        // casualties must not use up all slots for fresh arrivals. Preserve
        // temporarily absent members on ferries and in garrisons.
        if(m.links.length>=K.selectionMax){
          const present=new Set(),remember=v=>{if(v.hp>0&&v.team===u.team)present.add(v.id)}
          for(const v of this.people(u.team)){remember(v);v.passengers?.forEach(remember)}
          for(const b of this.list(u.team))b.garrison?.forEach(remember)
          m.links=m.links.filter(id=>present.has(id))
        }
        if(m.links.length<K.selectionMax&&!m.links.includes(u.id))m.links.push(u.id)
        if(v.operation&&K.canFight(u)&&!this.peaceLeft())this.orderOperation(u.team,[u],v.operation,v.operation.kind)
        else if(u.type==='healer')u.follow=v.id
      }else if(u.order&&K.dist2(u.order,v)>90**2&&!u.focus&&!u.counter){
        this.send(u,v,true);u.rejoining=v.id
      }
    },
    withdrawWounded(u){
      if(!fit(u)||K.units[u.type].vehicle||u.relic)return
      const health=u.hp/this.stats(u).max
      if(health>.5)delete u.withdrew
      if(health>.25||u.withdrew||u.guard||u.duty||u.after?.length||u.stance==='passive'||
         !['idle','attack','march'].includes(u.job)||this.clock-(u.lastHit??-30)>4)return
      const district=this.nav.districtOf(u,u.team)
      if(!district)return
      // The closest haven as the crow flies may be across a river or
      // behind a wall. Try the next reachable refuge on our own side.
      let distance=Infinity,point
      for(const b of this.list(u.team,null,true)){
        if(!['hall','chapel','castle'].includes(b.type))continue
        const d=K.dist(b,u)
        if(d>=distance)continue
        const entrance=this.nav.closest(b,u)
        if(!entrance||this.nav.districtOf(entrance,u.team)!==district)continue
        if(d<b.r+72)return
        point=entrance;distance=d
      }
      if(!point)return
      this.send(u,point,false)
      u.withdrew=true
    }
  })
})(globalThis.KF)
