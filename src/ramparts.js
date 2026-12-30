'use strict'
// Fortification watch. References to grid objects, routes and quotes are
// derived data. Only the former lot and the player's opt-in travel in saves.
;((K)=>{
  K.edition=101
  const {buildings:B,dist2,grid,project,tileAt}=K
  K.addDesign=(key,spec)=>{
    B[key]=K.currentBuildings[key]={...spec,r:spec.tiles*28/Math.SQRT2}
  }
  K.addDesign('outpost',{name:'Vorposten',edition:97,age:1,cost:{wood:32,stone:5},time:9,hp:330,armor:0,tiles:1,w:52,
    desc:'Unbewaffnet. Deckt 840 Schritte weit auf und warnt früh vor anrückenden Truppen.'})
  const defensive=b=>b&&(K.isBarrier(b.type)||['tower','outpost','cannonTower'].includes(b.type))
  const neighbours=p=>{
    const {u,v}=grid(p)
    return [project(u+1,v),project(u,v+1),project(u-1,v),project(u,v-1)]
  }
  const xy=p=>({x:p.x,y:p.y})
  const wallType=(g,id)=>g.teams[id].age>=2?'wall':'palisade'
  const axes=p=>p.axis?[1,0]:[0,1]
  const trace=(nav,p,id)=>{
    if(p.tree||p.bank){
      const tower=nav.game.get(p.key)
      if(!tower?.hp)return []
      return nav.bypass(tower,nav.game.nav.wallNeighbours||new Map(),id)
    }
    for(const axis of axes(p)){
      const side={x:p.x+28,y:p.y+(axis?-28:28)*K.ASPECT}
      const path=nav.bypass(p,new Map([[p,[side]]]),id,p)
      if(path.length)return path
    }
    return []
  }
  // Discover short gaps even when a player built the two halves separately.
  // Destroyed runs also retain the gate type, hinge and previous lock.
  const candidates=(g,id)=>{
    const entries=new Map(),t=g.teams[id]
    if(!t||t.out||!(g.settings.edition>=97))return []
    const walls=g.structures.filter(b=>b.team===id&&b.hp>0&&K.fortTile(g,b))
    if(!walls.length)return []
    const at=new Map(walls.map(b=>[tileAt(b),b]))
    const put=p=>{
      const key=tileAt(p)
      if(!at.has(key)&&!entries.has(key)&&g.charted(p,id))entries.set(key,p)
    }
    for(const c of t.cuts||[]){
      if(c.tree){
        if(at.get(tileAt(c))?.id===c.key)entries.set('tree'+c.key,c)
      }else put(c)
    }
    for(const p of g.wallSurvey(id).gaps)put({x:p.x,y:p.y,key:p.b.id,axis:(p.x-p.b.x)*(p.y-p.b.y)<0?1:0,
      type:wallType(g,id),run:p.b.wallRun||0,locked:false})
    const spans=g.structures.filter(b=>b.hp>0&&b.type==='trestle')
    for(const b of walls){
      if(!b.done||(g.nav.wallNeighbours?.get(b)?.length||0)>1)continue
      const prev=g.nav.wallNeighbours?.get(b)?.[0]
      if(prev&&!g.nav.rim.has(b.id)&&!entries.has('tree'+b.id)){
        const bank=K.bankGap(g,b,prev,spans)
        if(bank&&g.charted(bank,id))entries.set('bank'+b.id,{...xy(b),key:b.id,bank,axis:b.axis||0,run:b.wallRun||0,type:wallType(g,id)})
      }
      const {u,v}=grid(b)
      for(const [a,d] of [[1,0],[0,1]]){
        const gap=[]
        for(let n=1;n<=4;n++){
          const p=project(u+a*n,v+d*n),end=at.get(tileAt(p))
          if(end){
            if(end.done&&gap.length>=2&&(g.nav.wallNeighbours?.get(end)?.length||0)<2)
              for(const tile of gap)put({...tile,key:b.id,axis:d,type:wallType(g,id),run:b.wallRun||0,locked:false})
            break
          }
          if(!g.charted(p,id))break
          gap.push(p)
        }
      }
    }
    return [...entries.values()]
  }
  function merge(rows){
    const table=new Map(rows.filter(p=>!p.tree&&!p.bank).map(p=>[tileAt(p),p])),seen=new Set(),groups=[]
    for(const row of rows){
      if(seen.has(row))continue
      seen.add(row)
      const lots=[row]
      if(!row.tree&&!row.bank)for(let i=0;i<lots.length&&lots.length<24;i++)for(const p of neighbours(lots[i])){
        const other=table.get(tileAt(p))
        if(other&&!seen.has(other)&&lots.length<24){seen.add(other);lots.push(other)}
      }
      const visible=lots.find(p=>p.path.length)
      if(visible)groups.push({...visible,lots,kind:'open'})
    }
    return groups
  }
  const safeWorker=u=>u.hp>0&&u.job==='idle'&&!u.inside&&!u.carry&&!u.after?.length&&!u.sites?.length&&!u.follow&&!u.order
  const loose=(g,id,p)=>g.people(id,'villager').filter(u=>safeWorker(u)&&g.nav.canWork(u,p)).sort((a,b)=>dist2(a,p)-dist2(b,p)||a.id-b.id)
  const signature=(tiles,cost)=>{
    let v=0
    for(const s of tiles.map(b=>[b.x,b.y,b.type,b.axis,b.wallRun,!!b.locked].join('/')).concat(JSON.stringify(cost)))
      for(let i=0;i<s.length;i++)v=(v*31+s.charCodeAt(i))>>>0
    return v
  }
  // Extend a felled forest contact one connected lot at a time. A proposed
  // seal must survive the same raster test as an actual finished wall.
  function forestPlan(g,id,cut){
    const tower=g.get(cut.key),trunk=g.get(cut.tree)||cut.path[Math.floor(cut.path.length/2)]
    if(cut.bank){
      const plan=g.wallPlan(id,cut.type,tower,cut.bank)
      if(plan.tiles?.length&&plan.tiles.length<=6&&plan.tiles.every(p=>!g.barrierAt(id,p))&&
        !trace(g.nav.projectWalls(id,plan.tiles),cut,id).length)return plan.tiles
    }
    const type=wallType(g,id),queue=[[]],seen=new Set([tileAt(tower)])
    // A second or third tree can open the route further along the
    // forest edge. Try the actual opening before extending a wall tip.
    if(cut.tree&&trunk){
      const centre=K.snap(type,trunk)
      for(const p of [centre,...neighbours(centre)]){
        if(g.barrierAt(id,p)||g.canBuild(id,type,p,true,false,true))continue
        const tiles=[{...p,type,axis:cut.axis,wallRun:cut.run}]
        if(!trace(g.nav.projectWalls(id,tiles),cut,id).length)return tiles
      }
    }
    for(let i=0;i<queue.length&&i<14;i++){
      const path=queue[i],last=path.at(-1)||tower
      if(path.length>=5)continue
      const next=neighbours(last).sort((a,b)=>dist2(a,trunk)-dist2(b,trunk))
      for(const p of next){
        const k=tileAt(p)
        if(seen.has(k))continue
        seen.add(k)
        if(g.barrierAt(id,p)||g.canBuild(id,type,p,true,false,true))continue
        const tiles=path.concat({...p,type,axis:(p.x-last.x)*(p.y-last.y)<0?1:0,wallRun:cut.run})
        if(!trace(g.nav.projectWalls(id,tiles),cut,id).length)return tiles
        queue.push(tiles)
      }
    }
    return []
  }
  Object.assign(K.Game.prototype,{
    treeLinks(id,n){
      if(!n||n.amount<=0||K.goods[n.type]!=='wood'||!this.charted(n,id))return []
      const links=[]
      for(const [key,trees] of this.nav.contacts){
        const b=this.get(key)
        if(b?.team===id&&b.done&&b.hp>0&&trees.some(t=>t.id===n.id||dist2(t,n)<113**2))links.push(b)
      }
      return links
    },
    forestRisk(id,n){
      const links=this.treeLinks(id,n).filter(b=>!this.nav.bypass(b,this.nav.wallNeighbours,id).length)
      if(!links.length)return null
      const after=this.nav.projectClearing(n)
      for(const b of links){
        const path=after.bypass(b,this.nav.wallNeighbours,id)
        if(!path.length)continue
        const cut={...xy(b),key:b.id,type:wallType(this,id),axis:b.axis||0,run:b.wallRun||0,tree:n.id,path}
        // Project the barrier after felling, but require free foundations
        // now. Never ask a builder to stand on the tree being protected.
        const preview=Object.assign(Object.create(this),{nav:after})
        const tiles=forestPlan(preview,id,cut)
        const cost=K.layoutCost(this,id,tiles)
        const overlay=this.nav.projectWalls(id,tiles)
        const workers=tiles.length?this.people(id,'villager').filter(u=>safeWorker(u)&&
          tiles.every(p=>overlay.canWork(u,{...p,kind:'building',r:B[p.type].r}))).sort((a,b)=>dist2(n,a)-dist2(n,b)||a.id-b.id):[]
        const error=!tiles.length?K.t('Kein sicherer Anschluss. Verlängere die Mauer von Hand.'):
          tiles.map(p=>this.canBuild(id,p.type,p,true)).find(Boolean)||this.paying(id,cost)||
          (!workers.length?K.t('Kein freier Siedler erreicht die Baustelle.'):'')
        return {cut,tiles,cost,workers,error,serial:signature(tiles,cost)}
      }
      return null
    },
    protectTree(t,c,invalid,ok){
      const {target,choice}=c,n=this.get(target),id=t.id
      if(!Number.isSafeInteger(target)||![0,1,2].includes(choice))return invalid()
      const saved=t.savedTrees||[]
      if(!choice){
        if(!saved.includes(target))return invalid()
        t.savedTrees=saved.filter(k=>k!==target)
        return ok()
      }
      if(!n||n.kind!=='node'||!this.treeLinks(id,n).length||!saved.includes(target)&&saved.length>=256)return invalid()
      let result
      if(choice===2){
        const risk=this.forestRisk(id,n)
        if(!risk||c.serial!==risk.serial)return {error:K.t('Der Durchgang hat sich geändert. Erneut prüfen.')}
        if(risk.error)return {error:risk.error}
        result=this.startSites(id,risk.tiles,risk.cost,[risk.workers[0]],false,0)
        if(result.error)return result
      }
      if(!saved.includes(target))t.savedTrees=saved.concat(target)
      for(const u of this.people(id,'villager'))if(u.target===target&&u.job==='gather'){
        if(u.carry)this.setJob(u,'deliver')
        else this.seek(u,target)
      }
      return result||ok()
    },
    watchHorizon(b){
      if(!this.humans.includes(b.team)||b.nextWarning>this.clock)return
      const invader=K.nearest(this.units,b,u=>u.hp>0&&!u.inside&&K.units[u.type]?.attack&&!K.units[u.type].civil&&
        this.hostile(b.team,u.team)&&this.visible(u,b.team),840)
      if(!invader)return
      b.nextWarning=this.clock+30
      this.tell(b.team,K.t('Vorposten meldet feindliche Truppen'),'outpost',invader)
    },
    noteBreach(b,n){
      const id=b.team,t=this.teams[id]
      if(!t||t.out||!this.humans.includes(id))return
      const links=this.nav.wallNeighbours?.get(b)||[]
      if(!n&&!links.length&&!this.nav.contacts.has(b.id)&&!this.nav.rim.has(b.id))return
      t.cuts=(t.cuts||[]).filter(p=>tileAt(p)!==tileAt(b))
      t.cuts.push({...xy(b),key:b.id,axis:b.axis||0,run:b.wallRun||0,locked:!!b.locked,
        type:n?wallType(this,id):b.type,...(n?{tree:n.id}:{})})
      if(t.cuts.length>6400)t.cuts.shift()
    },
    breaches(id=this.me){
      const seen=new Set()
      return merge(candidates(this,id).map(p=>({...p,path:trace(this.nav,p,id)}))).filter(p=>{
        if(!p.tree)return true
        if(seen.has(p.tree))return false
        seen.add(p.tree);return true
      })
    },
    wallDamage(id=this.me){
      return this.structures.filter(b=>b.team===id&&b.done&&b.hp>0&&defensive(b)&&b.hp<this.stats(b).max-.001)
        .sort((a,b)=>a.hp/this.stats(a).max-b.hp/this.stats(b).max||a.id-b.id)
    },
    sealQuote(id,point){
      const cut=this.breaches(id).find(p=>dist2(point,p)<1)
      if(!cut)return {error:K.t('Der Durchgang hat sich geändert. Erneut prüfen.')}
      const tiles=cut.tree||cut.bank?forestPlan(this,id,cut):cut.lots.map(p=>({...xy(p),type:p.type,axis:p.axis,wallRun:p.run,locked:p.locked}))
      const cost={}
      if(!tiles.length)return {cut,tiles,cost,error:K.t('Kein sicherer Anschluss. Verlängere die Mauer von Hand.')}
      let error=''
      for(const p of tiles){
        for(const [k,n] of Object.entries(B[p.type].cost))cost[k]=(cost[k]||0)+n
        if(this.barrierAt(id,p))error=K.t('Bauplatz belegt.')
        error||=this.canBuild(id,p.type,p,true)
      }
      const overlay=this.nav.projectWalls(id,tiles)
      if(!error&&cut.lots.some(p=>trace(overlay,p,id).length))error=K.t('Kein sicherer Anschluss. Verlängere die Mauer von Hand.')
      const workers=loose(this,id,{...tiles[0],r:B[tiles[0].type].r}).filter(u=>
        tiles.every(p=>overlay.canWork(u,{...p,r:B[p.type].r})))
      if(!workers.length&&!error)error=K.t('Kein freier Siedler erreicht die Baustelle.')
      error||=this.paying(id,cost)
      return {cut,tiles,cost,workers,serial:signature(tiles,cost),error}
    },
    confirmCut(id,cmd){
      const q=this.sealQuote(id,cmd.point)
      if(q.error)return {error:q.error}
      if(q.serial!==cmd.serial)return {error:K.t('Der Durchgang hat sich geändert. Erneut prüfen.')}
      const result=this.startSites(id,q.tiles,q.cost,[q.workers[0]],false)
      if(result.sites)for(const [i,b] of result.sites.entries())if(K.isGate(b.type))b.locked=q.tiles[i].locked
      return result
    },
    safeMend(u,b){
      if(!b||!defensive(b)||!b.done||b.team!==u.team||b.hp<=0||!this.teams[u.team].autoMend||
        this.teams[u.team].resources.wood<10.12||this.clock-(b.lastHit??-30)<8||this.clock-(u.lastHit??-30)<8)return false
      return ![this.units,this.structures].some(set=>set.some(o=>o.hp>0&&!o.inside&&this.hostile(u.team,o.team)&&
        this.visible(o,u.team)&&(B[o.type]?.attack||K.units[o.type]?.attack)&&
        Math.min(dist2(o,u),dist2(o,b))<Math.max(340,(this.stats(o).range||0)+65)**2))
    },
    patrolStep(t){
      if(t.out)return
      if(t.cuts?.length){
        const active=t.cuts.filter(c=>c.tree?this.get(c.key)&&trace(this.nav,c,t.id).length:
          !this.barrierAt(t.id,c)?.done)
        if(active.length!==t.cuts.length)t.cuts=active
      }
      if(!t.autoMend||t.resources.wood<11)return
      const busy=this.units.filter(u=>u.team===t.id&&u.hp>0&&['build','repair','care'].includes(u.job))
      if(busy.some(u=>u.mending))return
      for(const b of this.wallDamage(t.id)){
        if(busy.some(u=>u.target===b.id))continue
        const worker=loose(this,t.id,b).find(u=>dist2(u,b)<=680**2&&this.safeMend(u,b))
        if(worker){this.construct(worker,b);worker.mending=true;return}
      }
    }
  })
})(globalThis.KF)
