'use strict'
// 10.1. Plans are shared simulation data. A template is just a bounded list of
// offsets. Costs, age, ownership and construction are always checked again here.
;((K)=>{
  const {buildings:B,units:U,dist2,check}=K
  const actions=new Set(['quarter','planPriority','villageGuard','protectTree','restoreDistrict','autoAssign','queueMove','escortSiege'])
  const defences=['palisade','woodGate','wall','gate','outpost']
  const lot=(type,u,v,axis=0)=>({type,u,v,axis})
  const districtTypes=['residential','farmstead','camp','border','trade']
  const quarterSets=(g,id)=>{
    const stone=g.teams[id].age>=B.wall.age
    const corners=(type,d)=>[-d,d].flatMap(i=>[-d,d].map(j=>lot(type,i,j)))
    return {
      residential:[...[-2,0,2].flatMap(u=>[lot('house',u,-1),lot('house',u,2)]),
        ...[-2,-1,0,1,2,3].map(u=>lot('road',u-.5,.5))],
      farmstead:[lot('mill',0,0),...corners('farm',3.5),lot('farm',.5,3.5),lot('farm',.5,-3.5),lot('farm',-3.5,.5),lot('farm',3.5,.5)],
      camp:[lot('barracks',-1.5,-1.5),lot('barracks',2.5,-1.5),lot('stable',-1.5,2.5),lot('range',2.5,2.5)],
      border:[lot('tower',-1.5,1.5),...[-3,-2,-1,1,2,3].map(u=>lot(stone?'wall':'palisade',u+.5,.5)),lot(stone?'gate':'woodGate',.5,.5)],
      trade:[lot('market',.5,.5),lot('mine',-3,0),lot('lumber',4,0)]
    }
  }
  const metric=n=>Number.isFinite(n)&&Number.isInteger(n*2)&&Math.abs(n)<=96
  const validQuarter=a=>Array.isArray(a)&&a.length>0&&a.length<=120&&a.every(o=>o&&typeof o==='object'&&
    typeof o.type==='string'&&Object.hasOwn(B,o.type)&&metric(o.u)&&metric(o.v)&&(o.axis==null||[0,1].includes(o.axis))&&
    Object.keys(o).every(k=>['type','u','v','axis'].includes(k)))
  const savedQuarter=a=>{
    if(!a?.length)return []
    const cells=a.map(K.grid),u=Math.round(cells.reduce((s,c)=>s+c.u,0)/a.length),v=Math.round(cells.reduce((s,c)=>s+c.v,0)/a.length)
    return a.map((o,i)=>lot(o.type,Math.round((cells[i].u-u)*2)/2,Math.round((cells[i].v-v)*2)/2,o.axis))
  }
  const fresh=()=>({items:[],active:false,next:1,batch:0,crew:[]})
  const insert=(t,tiles)=>{
    const a=t.layout??=fresh()
    a.batch++
    for(const p of tiles)a.items.push({...p,batch:a.batch,lot:a.next++})
  }
  const point=p=>({x:p.x,y:p.y})
  const countSet=(o,type)=>o[type]=(o[type]||0)+1
  const places=(g,id)=>[...K.layoutTypes(g,id),...defences]
  const position=(base,p,turn)=>{
    let {u,v}=p
    for(let k=0;k<turn;k++)[u,v]=[-v,u]
    const pos=K.snap(p.type,K.project(Math.round(base.u)+u,Math.round(base.v)+v))
    return {...pos,type:p.type,...(K.isBarrier(p.type)?{axis:((p.axis||0)+turn)%2}:{})}
  }
  function validateSettlement(s,t,inWorld){
    const current=s.settings.edition>=101
    for(const flag of ['autoAssign','escortSiege'])if(t[flag]!==undefined)check(current&&typeof t[flag]==='boolean')
    if(t.layout?.priority!=null)check(current&&['house','farm','order'].includes(t.layout.priority))
    if(t.ruinedLots!=null)check(current&&Array.isArray(t.ruinedLots)&&t.ruinedLots.length<=120&&
      t.ruinedLots.every(p=>inWorld(p)&&Object.hasOwn(B,p.type)&&Number.isSafeInteger(p.lost)&&p.lost>0&&Number.isSafeInteger(p.until)&&p.until>0))
    if(t.savedTrees!=null)check(current&&Array.isArray(t.savedTrees)&&t.savedTrees.length<=256&&
      t.savedTrees.every(n=>Number.isSafeInteger(n)&&n>0))
    if(t.guards!=null){
      check(current&&Array.isArray(t.guards)&&t.guards.length<=16&&Number.isSafeInteger(t.nextGuard)&&t.nextGuard>0)
      const keys=new Set()
      let count=0
      for(const p of t.guards){
        check(inWorld(p)&&Number.isSafeInteger(p.serial)&&p.serial>0&&p.serial<t.nextGuard&&!keys.has(p.serial))
        check(p.counts&&typeof p.counts==='object'&&!Array.isArray(p.counts))
        keys.add(p.serial)
        for(const [type,n] of Object.entries(p.counts)){
          check(K.musterTypes.includes(type)&&Number.isInteger(n)&&n>0)
          count+=n
        }
      }
      check(count<=s.settings.limit)
    }
  }
  Object.assign(K,{settlementOrders:actions,defenceLots:defences,districtTypes,quarterSets,validQuarter,savedQuarter,validateSettlement})
  Object.assign(K.Game.prototype,{
    quarterPreview(id,lots,at,turn=0){
      const blank=error=>({tiles:[],skipped:[],cost:{},error})
      if(!validQuarter(lots)||![0,1,2,3].includes(turn))return blank(K.t('Ungültiger Entwurf.'))
      const base=K.grid(at),allowed=places(this,id)
      if(lots.some(p=>!allowed.includes(p.type)))return blank(K.t('Kein Bauplan verfügbar.'))
      return this.districtQuote(id,lots.map(p=>position(base,p,turn)))
    },
    districtQuote(id,sites){
      const tiles=[],skipped=[],pending=this.teams[id].layout?.items||[],available=places(this,id)
      let first=''
      for(const p of sites){
        const unique=p.type==='wonder'||B[p.type]?.nation!=null
        const reason=!available.includes(p.type)?K.t('Kein Bauplan verfügbar.'):
          this.canBuild(id,p.type,p,K.isBarrier(p.type),false,true)||
          (pending.concat(tiles).some(o=>unique&&p.type===o.type||K.overlaps(p.type,p,o))?K.t('Bereits eingeplant.'):'')
        if(reason){skipped.push(p);first||=reason}
        else tiles.push(p)
      }
      const error=tiles.length+pending.length>120?K.t('Im Entwurf ist Platz für 120 Grundstücke.'):
        tiles.length?'':first||K.t('Kein Bauplatz.')
      return {tiles,skipped,cost:K.layoutCost(this,id,tiles),error,reason:first}
    },
    // Priority reserves planned wood only against the competing type while
    // construction is active. Pausing or erasing the plan frees it immediately.
    planWood(id,type){
      const t=this.teams[id],a=t.layout
      let wood=t.resources.wood
      if(a?.active&&a.priority&&a.priority!=='order'&&a.priority!==type&&K.isPlot(type))
        for(const p of a.items)if(p.type===a.priority)wood-=this.buildSpec(id,p.type).cost.wood||0
      return Math.max(0,wood)
    },
    plannedBudget(id){
      const t=this.teams[id],a=t.layout,items=a?.items||[],pending=this.sortPlans(a),left={...t.resources},ready={},waiting={},unfunded=new Set()
      // Even a partly funded priority lot holds its wood against the
      // competing plot type. Preview this before the crew starts as well.
      let reserved=0
      for(const p of pending){
        const c=this.buildSpec(id,p.type).cost
        const held=K.isPlot(p.type)&&p.type!==a.priority?reserved:0
        if(Object.keys(c).some(k=>left[k]-(k==='wood'?held:0)+.00001<c[k])){
          if(p.type===a.priority)reserved+=c.wood||0
          countSet(waiting,p.type);unfunded.add(p.lot);continue
        }
        countSet(ready,p.type)
        for(const k in c)left[k]-=c[k]
      }
      const cost=K.layoutCost(this,id,items),short={}
      for(const k in cost)if(cost[k]>t.resources[k]+.00001)short[k]=Math.ceil(cost[k]-t.resources[k]-.00001)
      return {ready,waiting,cost,short,unfunded}
    },
    sortPlans(a){
      if(!a)return []
      const k=a.priority
      return k&&k!=='order'?a.items.filter(p=>p.type===k).concat(a.items.filter(p=>p.type!==k)):a.items
    },
    rememberLoss(b){
      const t=this.teams[b.team]
      if(!t||t.out||!this.humans.includes(b.team)||!places(this,b.team).includes(b.type)||
         K.isBarrier(b.type)||K.isStroke(b.type)||b.type==='wonder')return
      const a=t.ruinedLots=(t.ruinedLots||[]).filter(p=>dist2(p,b)>1&&p.until>this.tick)
      a.push({...point(b),type:b.type,lost:b.id,until:this.tick+20*180})
      if(a.length>120)a.shift()
    },
    rebuildQuote(id,key){
      const lost=(this.teams[id].ruinedLots||[]).filter(p=>p.until>this.tick)
      const at=lost.find(p=>p.lost===key)
      const nearby=at?lost.filter(p=>dist2(p,at)<=370**2):[]
      return {...this.districtQuote(id,nearby.map(p=>({...point(p),type:p.type}))),at,nearby}
    },
    settlementOrder(id,c,group,workers,invalid,ok){
      const t=this.teams[id],{action,type,choice,target,point:p}=c
      if(!this.humans.includes(id)||!this.settings.dynasty)return invalid()
      if(action==='planPriority'){
        if(!['house','farm','order'].includes(type))return invalid()
        ;(t.layout??=fresh()).priority=type
        return {}
      }
      if(action==='quarter'||action==='restoreDistrict'){
        const restore=action==='restoreDistrict'
        const plan=restore?this.rebuildQuote(id,target):this.quarterPreview(id,c.lots,p,choice)
        if(plan.error)return {error:plan.error}
        if(!restore&&plan.skipped.length&&c.append!==true)return {error:plan.reason}
        if(restore){
          const bill=this.paying(id,plan.cost)
          if(bill)return {error:bill}
          if(!Number.isSafeInteger(c.serial)||c.serial!==this.districtSerial(plan))return {error:K.t('Der Bauplan hat sich geändert. Bitte erneut prüfen.')}
        }
        insert(t,plan.tiles)
        if(restore){
          t.ruinedLots=t.ruinedLots.filter(o=>!plan.tiles.some(p=>dist2(o,p)<1))
          if(!t.layout.active){t.layout.active=true;t.layout.assist=true;t.layout.crew=workers.map(u=>u.id)}
          this.begin()
        }
        return {n:plan.tiles.length}
      }
      if(action==='villageGuard')return this.guardOrder(t,c,group,invalid,ok)
      if(action==='protectTree')return this.protectTree(t,c,invalid,ok)
      if(action==='autoAssign'||action==='escortSiege'){
        if(![0,1].includes(choice))return invalid()
        t[action]=!!choice
        return ok()
      }
      if(action==='queueMove'){
        const b=this.get(target)
        if(!b||b.team!==id||b.hp<=0||!b.done||!Number.isSafeInteger(c.serial)||!Number.isSafeInteger(c.dest))return invalid()
        const from=b.queue.findIndex(q=>q.serial===c.serial),to=b.queue.findIndex(q=>q.serial===c.dest)
        if(from<0||to<0||from===to)return invalid()
        // The same paid object moves. Pre-emption neither resets progress nor
        // creates another payment. An order whose serial just expired is stale.
        b.queue.splice(to,0,b.queue.splice(from,1)[0])
        return ok()
      }
      return invalid()
    },
    retreating(u){
      return u.withdrew&&(!this.revisedOrders||this.teams[u.team].muster?.retreat&&u.hp<=this.stats(u).max*.5)
    },
    onRelicDuty(u){
      return !!u.relic||u.job==='pickup'||u.job==='consecrate'
    },
    // Only implicit selections use this filter. Clicking a unit or recalling
    // a saved control group is an explicit decision to change its orders.
    fieldReserve(u){
      if(u.guardPost)return 'post'
      if(!(this.settings.edition>=101))return ''
      if(this.onRelicDuty(u))return 'relic'
      if(this.retreating(u))return 'retreat'
      // Seat-specific. Kept out of the simulation, recording and saves.
      if(u.team===this.me&&this.partnerOrders?.has(u.id))return 'partner'
      return ''
    },
    fieldArmy(id=this.me){
      return this.army(id).filter(u=>!u.inside&&!this.fieldReserve(u))
    },
    // Keep temporarily garrisoned or embarked guards in the count. Replacing a
    // person twice on boarding would drain both the population and the treasury.
    guardRoster(id){
      const living=[],queued=[]
      for(const u of this.people(id)){
        living.push(u)
        if(u.passengers)living.push(...u.passengers)
      }
      for(const b of this.list(id)){
        if(b.garrison)living.push(...b.garrison)
        queued.push(...b.queue.filter(q=>q.guardPost))
      }
      return {living:living.filter(u=>u.team===id&&u.hp>0&&u.guardPost),queued}
    },
    guardOrder(t,c,group,invalid,ok){
      const id=t.id,posts=t.guards||[]
      if(c.choice===0){
        if(!posts.length||c.target!=null&&!posts.some(p=>p.serial===c.target))return invalid()
        const {living,queued}=this.guardRoster(id)
        for(const item of [...living,...queued])if(!c.target||item.guardPost===c.target){
          delete item.guardPost
          if(item.kind==='unit'){
            item.stance=item.beforeGuard||'aggressive';delete item.beforeGuard
            if(!item.inside&&this.get(item.id)===item)this.setJob(item,'idle')
          }
        }
        t.guards=posts.filter(p=>c.target&&p.serial!==c.target)
        return ok()
      }
      const dest=c.point||group[0]
      if(c.choice!==1||posts.length>=16||!dest||!group.length||
         group.some(u=>u.guardPost||u.inside||u.relic||!U[u.type].attack||!K.musterTypes.includes(u.type)))return invalid()
      if(!this.charted(dest,id))return {error:K.t('Erkunde zuerst die Gegend.')}
      const size=posts.reduce((n,p)=>n+Object.values(p.counts).reduce((x,y)=>x+y,0),0)
      if(group.length+size>this.limit)return invalid()
      const centre=this.nav.closest(dest,group[0])
      if(!centre||dist2(centre,dest)>100**2||group.some(u=>this.nav.districtOf(u,id)!==this.nav.districtOf(centre,id)))
        return {error:K.t('Kein Weg zur Dorfwache.')}
      t.nextGuard??=1
      const post={serial:t.nextGuard++,...point(centre),counts:{}}
      ;(t.guards??=[]).push(post)
      for(const u of group){
        countSet(post.counts,u.type)
        this.joinGuard(u,post.serial)
      }
      return ok()
    },
    joinGuard(u,serial){
      const post=this.teams[u.team].guards?.find(p=>p.serial===serial)
      if(!post||!post.counts[u.type])return false
      u.guardPost=serial;u.beforeGuard=u.stance||'aggressive'
      delete u.after;delete u.duty
      u.stance='defensive'
      if(dist2(u,post)>64**2)this.send(u,post,true)
      else this.setJob(u,'idle')
      u.anchor=point(post)
      return true
    },
    releaseGuardSlot(id,serial,type){
      const t=this.teams[id],post=t.guards?.find(p=>p.serial===serial)
      if(!post?.counts[type])return
      if(!--post.counts[type])delete post.counts[type]
      if(!Object.keys(post.counts).length)t.guards=t.guards.filter(p=>p!==post)
    },
    guardStep(t){
      const id=t.id,{living,queued}=this.guardRoster(id)
      const free=this.list(id,null,true).filter(b=>!b.queue.length&&B[b.type].train)
      for(const post of t.guards){
        const left={...post.counts}
        for(const u of living)if(u.guardPost===post.serial){
          left[u.type]--
          if(u.inside||this.get(u.id)!==u||u.job!=='idle'||u.focus||u.after?.length||this.retreating(u))continue
          if(dist2(u,post)>105**2)this.send(u,post,true)
          u.anchor=point(post)
        }
        for(const q of queued)if(q.guardPost===post.serial)left[q.type]--
        for(const [type,n] of Object.entries(left)){
          if(n<=0||this.pop(id)+this.reserved(id)>=this.cap(id))continue
          const cost=this.priceFor(type,id).cost
          if(K.resources.some(k=>cost[k]&&t.resources[k]-cost[k]<(t.muster?.reserve[k]||0)))continue
          const district=this.nav.districtOf(post,id)
          const b=K.nearest(free,post,b=>B[b.type].train.includes(type)&&!this.canQueue(b,type)&&
            this.nav.districtOf(this.nav.closest(b,post)||b,id)===district)
          if(!b||this.enqueue(b,type))continue
          b.queue[0].guardPost=post.serial;free.splice(free.indexOf(b),1)
        }
      }
    },
    settlementStep(t){
      if(t.guards?.length)this.guardStep(t)
      if(t.savedTrees?.length)t.savedTrees=t.savedTrees.filter(key=>this.get(key)?.amount>0)
      if(t.ruinedLots?.length)t.ruinedLots=t.ruinedLots.filter(p=>p.until>this.tick&&
        !this.structures.some(b=>b.hp>0&&b.team===t.id&&K.overlaps(p.type,p,b)))
      if(t.autoAssign&&this.tick%60===t.id){
        const crew=t.layout?.active?t.layout.crew:[]
        const u=this.people(t.id,'villager').find(u=>u.job==='idle'&&!u.inside&&!u.carry&&!u.after?.length&&
          !u.previousJob&&!u.afterDeposit&&!u.sites?.length&&!crew.includes(u.id)&&this.clock-(u.lastHit??-20)>12)
        if(!u)return
        const missing=this.plannedBudget(t.id).short
        if(t.muster?.active){
          const {live,queued}=this.musterCounts(t.id)
          for(const [type,n] of Object.entries(t.muster.counts))if(n>(live[type]||0)+(queued[type]||0)){
            const bill=this.priceFor(type,t.id).cost
            for(const k in bill)missing[k]=Math.max(missing[k]||0,bill[k]+t.muster.reserve[k]-t.resources[k])
          }
        }
        u.pref=K.resources.filter(k=>missing[k]>0).sort((a,b)=>missing[b]-missing[a])[0]||this.suggest(t.id)
        this.seek(u)
      }
    },
    districtSerial(plan){
      const key=JSON.stringify([plan.tiles,plan.cost])
      let n=0
      for(let i=0;i<key.length;i++)n=(Math.imul(31,n)+key.charCodeAt(i))>>>0
      return n
    }
  })
})(globalThis.KF)
