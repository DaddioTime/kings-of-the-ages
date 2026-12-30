'use strict'
;((K)=>{
  const {buildings:B,units:U,dist,dist2,check}=K
  const layoutTypes=['house','mill','farm','road','paving','lumber','mine','hall','market','pasture','dock','barracks','stable','range','forge','tower','castle','workshop','chapel','university','wonder']
  const maxLots=120
  const options=(g,id)=>[...layoutTypes,...(g.nation(id)?.workplace?[g.nation(id).workplace]:[])]
  const cost=(g,id,items)=>{
    const total={}
    for(const p of items)for(const [res,n] of Object.entries(g.buildSpec(id,p.type).cost))total[res]=(total[res]||0)+n
    return total
  }
  function checkLayout(s,t,point){
    const a=t.layout
    if(!a)return
    check(s.settings.dynasty&&Array.isArray(a.items)&&a.items.length<=maxLots&&typeof a.active==='boolean')
    if(a.assist!=null)check(a.assist===true&&a.active)
    check(Number.isSafeInteger(a.next)&&a.next>0&&Number.isSafeInteger(a.batch)&&a.batch>=0)
    const keys=new Set()
    for(const p of a.items){
      check(Object.hasOwn(B,p.type)&&point(p)&&Number.isInteger(p.lot)&&p.lot>0&&p.lot<a.next&&!keys.has(p.lot))
      check(layoutTypes.includes(p.type)||s.settings.edition>=101&&K.defenceLots.includes(p.type)||B[p.type].nation!=null&&B[p.type].nation===s.settings.civilizations[t.id])
      check(Number.isSafeInteger(p.batch)&&p.batch>=1&&p.batch<=a.batch)
      keys.add(p.lot)
    }
    check(Array.isArray(a.crew)&&a.crew.length<=K.selectionMax&&a.crew.every(n=>Number.isSafeInteger(n)&&n>0))
  }
  function sites(type,p,start){
    if(!start)return [K.snap(type,p)]
    if(B[type].track)return K.wallLine(start,p)
    if(!K.isPlot(type))return [K.snap(type,p)]
    const a=K.grid(K.snap(type,start)),b=K.grid(K.snap(type,p)),step=B[type].tiles
    const w=1+Math.floor(Math.abs(b.u-a.u)/step+.000001),h=1+Math.floor(Math.abs(b.v-a.v)/step+.000001)
    if(w*h>48)return []
    const cells=[]
    for(let j=0;j<h;j++)for(let i=0;i<w;i++)cells.push(K.project(a.u+Math.sign(b.u-a.u)*(j%2?w-1-i:i)*step,a.v+Math.sign(b.v-a.v)*j*step))
    return cells
  }
  Object.assign(K.Game.prototype,{
    sketch(id,type,p,start){
      const blank=error=>({tiles:[],cost:{},error})
      if(!options(this,id).includes(type))return blank(K.t('Kein Bauplan verfügbar.'))
      const pending=this.teams[id].layout?.items||[]
      const points=sites(type,p,start),skipped=[],tiles=[]
      if(!points.length||points.length>64)return blank(K.t('Plane höchstens 48 Grundstücke oder 64 Wegstücke pro Zug.'))
      if((type==='wonder'||B[type].nation!=null)&&pending.some(s=>s.type===type))return blank(K.t('Schon eingeplant.'))
      let first=''
      for(const pos of points){
        const message=this.canBuild(id,type,pos,false,false,true)||
          (pending.some(o=>K.overlaps(type,pos,o))?K.t('Bereits eingeplant.'):'')
        if(message){first||=message;skipped.push(pos)}
        else tiles.push({...pos,type})
      }
      if(tiles.length+pending.length>maxLots)return blank(K.t('Im Entwurf ist Platz für 120 Grundstücke.'))
      return {tiles,skipped,cost:cost(this,id,tiles),error:tiles.length?'':first||K.t('Kein Bauplatz.')}
    },
    draftAt(id,point){
      return this.teams[id].layout?.items.find(o=>K.edge({...o,r:B[o.type].r},point)<3)
    },
    movePreview(id,lot,point){
      const items=this.teams[id].layout?.items,from=items?.find(o=>o.lot===lot)
      if(!from)return {error:K.t('Dieser Entwurf ist bereits vergeben oder entfernt.')}
      const to=K.snap(from.type,point)
      const error=this.canBuild(id,from.type,to,false,false,true)||
        (items.some(p=>p!==from&&K.overlaps(from.type,to,p))?K.t('Bereits eingeplant.'):'')
      return {from,to,error}
    },
    layoutOrder(id,c,workers){
      const t=this.teams[id],a=t.layout||{items:[],active:false,next:1,batch:0,crew:[]}
      if(c.action==='sketch'){
        const plan=this.sketch(id,c.type,c.point,c.start)
        if(plan.error)return {error:plan.error}
        a.batch++
        for(const p of plan.tiles)a.items.push({...p,batch:a.batch,lot:a.next++})
        t.layout=a
        return {n:plan.tiles.length}
      }
      if(!a.items.length)return {error:K.t('Zeichne zuerst ein Gebäude ein.')}
      if(c.action==='movePlan'){
        const {from,to,error}=this.movePreview(id,c.target,c.point)
        if(error)return {error}
        // The same object keeps the order, batch and crew assignment.
        from.x=to.x;from.y=to.y
      }else if(c.action==='planWork'){
        a.active=c.choice===1
        if(c.assist&&a.active)a.assist=true
        else delete a.assist
        if(a.active){
          a.crew=workers.map(u=>u.id)
          this.begin()
        }
      }else if(c.action==='erasePlan'){
        if(c.point){
          const item=a.items.find(p=>K.edge({...p,r:B[p.type].r},c.point)<8)
          if(!item)return {error:K.t('An dieser Stelle liegt kein Entwurf.')}
          a.items.splice(a.items.indexOf(item),1)
        }else if(c.type==='all')a.items=[]
        else if(c.type==='last'){
          const last=a.items.at(-1).batch
          a.items=a.items.filter(p=>p.batch!==last)
        }else a.items=a.items.filter(p=>p.lot!==c.target)
        if(!a.items.length){a.active=false;a.crew=[];delete a.assist}
      }else return {error:K.t('Unbekannter Entwurf.')}
      return {n:1}
    },
    lotStatus(id,p){
      const rule=this.canBuild(id,p.type,p,this.settings.edition>=101&&K.isBarrier(p.type))
      if(rule)return rule
      return ''
    },
    planBuilders(t){
      const a=t.layout,id=t.id,modern=this.settings.edition>=101
      const settlers=this.people(id,'villager')
      if(modern&&a.crew.length){
        // A casualty or conversion must not leave plots reserved forever.
        // Farmers stay on their completed field. Temporarily sheltered and
        // embarked crew members keep their assignment across the interruption.
        const keep=new Set(settlers.filter(u=>u.job==='build'||!this.tending(u)).map(u=>u.id))
        if(!a.crew.every(k=>keep.has(k))){
          for(const b of this.list(id))for(const u of b.garrison||[])if(u.team===id&&u.hp>0)keep.add(u.id)
          for(const s of this.people(id,'ferry'))for(const u of s.passengers||[])if(u.team===id&&u.hp>0)keep.add(u.id)
          a.crew=a.crew.filter(k=>keep.has(k))
        }
      }
      return settlers.filter(u=>!u.after?.length&&(!a.crew.length||a.crew.includes(u.id))&&
        (!u.carry&&(u.job==='idle'||u.job==='auto'&&!u.pref)||
          modern&&a.crew.length&&!u.inside&&!this.tending(u)&&['gather','deliver'].includes(u.job)))
    },
    planStep(t){
      const a=t.layout,id=t.id
      // Eliminate sites that have already been built by hand.
      a.items=a.items.filter(o=>!this.structures.some(b=>b.team===id&&o.type===b.type&&dist2(b,o)<1))
      if(a.items.length&&a.active){
        const modern=this.settings.edition>=101
        const workers=this.planBuilders(t)
        let trials=0
        if(workers.length)for(const p of this.sortPlans(a)){
          if(this.lotStatus(id,p))continue
          const sorted=workers.slice().sort((a,b)=>dist2(p,a)-dist2(p,b))
          const r=B[p.type].r+45
          const worker=sorted.find(u=>modern&&p.type!=='dock'?this.nav.canWork(u,{...p,kind:'building',r:B[p.type].r}):dist(u,p)<r||this.nav.route(u,p,r).length)
          if(!worker){if(++trials>8)break;continue}
          const result=modern&&K.isBarrier(p.type)?
            this.startSites(id,[{x:p.x,y:p.y,type:p.type,axis:p.axis||0}],this.buildSpec(id,p.type).cost,[worker],false,true):
            this.build(id,p.type,p,[worker],false,0,modern)
          if(!result.error){
            if(a.assist)worker.buildArea={x:result.b.x,y:result.b.y}
            result.b.planLot=p.lot;a.items.splice(a.items.indexOf(p),1);break
          }
        }
      }
      if(!a.items.length&&a.active){
        a.active=false;a.crew=[];delete a.assist
        this.tell(id,K.t('Alle Grundstücke sind vergeben. Die letzten Bauarbeiten laufen.'),'hammer')
      }
    },
    forecast(id=this.me){
      const cap=this.cap(id),pop=this.pop(id),held=this.reserved(id),pending=this.pendingHousing(id),free=cap-pop-held
      if(cap>=this.limit)return {cap,pop,held,pending,free,level:0,limit:true}
      const ends=[]
      let production=0,threshold=1
      for(const b of this.structures)if(b.team===id&&b.hp>0&&b.queue.length){
        let elapsed=0,last
        for(const q of b.queue){
          elapsed+=q.time-q.elapsed
          if(U[q.type]){ends.push(elapsed);last=q}
        }
        if(last){
          production++
          threshold+=Math.floor(14/Math.max(4,last.time))
        }
      }
      const level=(free+pending<=0?2:free+pending<=Math.max(1,threshold+production-1)?1:0)
      const eta=held&&free<=0?Math.ceil(Math.max(...ends)):0
      const expand=level&&this.list(id,'house',true).find(b=>this.houseStep(b)&&!this.canQueue(b,this.houseStep(b)))
      const suggestion=expand?K.t('Wohnhaus ausbauen'):K.t('Wohnhaus bauen')
      const hint=free<=0?(held&&eta?K.phrase('In {0} ist der letzte Platz belegt.',K.fmt(eta)):K.t('Alle Wohnplätze sind belegt.')):
        free===1?K.t('Noch 1 Platz frei.'):K.phrase('Noch {0} Plätze frei.',free)
      return {level,cap,pop,free,pending,held,eta,expand:expand?.id||0,suggestion,hint}
    }
  })
  Object.assign(K,{checkLayout,layoutTypes:options,layoutCost:cost})
})(globalThis.KF)
