'use strict'
// All planning, from pointer preview to replay or room order, uses the same
// projected land registry. Paths and footprints are separate from the nav mesh.
;((K)=>{
  const {buildings,dist,dist2,grid,project,snap,clamp,goods}=K
  const tileId=(u,v)=>(Math.floor(u)+512)*1024+Math.floor(v)+512
  const tileAt=p=>{const {u,v}=grid(p);return tileId(u,v)}
  const tileCentre=id=>project(Math.floor(id/1024)-511.5,id%1024-511.5)
  const isStroke=type=>!!(buildings[type]?.line||buildings[type]?.track)
  const isPlot=type=>type==='house'||type==='farm'
  K.validBuildAssist=c=>typeof c.assist==='boolean'&&(c.action==='planWork'?c.choice===1:
    (c.action==='build'||c.action==='construct')&&c.resumeWork===true)
  const canBatch=type=>!!buildings[type]&&!isStroke(type)&&!buildings[type].gateFor&&buildings[type].nation==null&&type!=='wonder'
  const plotCap=24,trailCap=4096,breedCost={food:60,gold:35},gestation=70
  // Fill the four sides before the corners, then continue outwards.
  // Reusing these offsets keeps a second click aligned with the first.
  const fieldOffsets=[]
  for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)if(i||j)fieldOffsets.push([i,j])
  // At equal range, fill the visible flanks before the plot behind the roof.
  fieldOffsets.sort(([i,j],[x,y])=>i*i+j*j-x*x-y*y||Math.abs(i+j)-Math.abs(x+y)||x+y-i-j)
  const total=(cost,n)=>Object.fromEntries(Object.entries(cost).map(([k,v])=>[k,n*v]))
  const valid=(n,limit)=>Number.isInteger(n)&&n>=0&&n<=limit
  const validateCountryside=(s,fail)=>{
    const {trails,ruins}=s.valley
    fail(trails&&typeof trails==='object'&&!Array.isArray(trails)&&Object.keys(trails).length<=trailCap)
    for(const [k,o] of Object.entries(trails))fail(valid(+k,1048575)&&Array.isArray(o)&&o.length===2&&valid(o[0],30)&&valid(o[1],s.tick))
    fail(Array.isArray(ruins)&&ruins.length<=120&&ruins.every(f=>Number.isFinite(f.x)&&Number.isFinite(f.y)&&Number.isFinite(f.until)&&Object.hasOwn(buildings,f.type)))
    for(const b of s.structures){
      if(b.type==='pasture')fail(valid(b.sheep||0,6)&&valid(b.birth||0,gestation)&&(!b.autoBreed||b.autoBreed===true))
      if(b.type==='trestle')fail(['river','coast'].includes(s.map)&&Number.isInteger(b.span)&&b.span>=57&&b.span<=165)
    }
  }
  Object.assign(K,{tileAt,tileCentre,isStroke,isPlot,canBatch,breedCost,gestation,validateCountryside})
  Object.assign(K.Game.prototype,{
    initCountryside(state){
      if(!state)Object.assign(this.valley,{trails:{},ruins:[]})
      this.trailCount=Object.keys(this.valley.trails).length
      this.indexRoads()
    },
    indexRoads(){
      this.doorsteps=null;this.roads=new Map();this.lanes=null
      for(const b of this.structures)if(buildings[b.type].track&&b.hp>0)this.roads.set(tileAt(b),b)
    },
    roadPlan(id,type,start,end){
      const path=K.wallLine(start,end),tiles=[]
      let error=path.length>64?K.t('Ziehe höchstens 64 Wegstücke auf einmal.'):''
      for(const p of path){
        const old=this.roads?.get(tileAt(p))
        if(old&&(old.type===type||type==='road'))continue
        tiles.push({...p,type})
        error||=this.canBuild(id,type,p,true)
      }
      const cost=total(buildings[type].cost,tiles.length)
      return {tiles,cost,error:error||(!tiles.length?K.t('Dieser Weg besteht schon.'):this.paying(id,cost))}
    },
    // Translate the drag into rows on the two diagonals. Leave a lane by
    // houses. Fields are walkable and can share edges. Snake back on odd rows.
    plotPlan(id,type,start,end,limit=plotCap){
      const a=grid(snap(type,start)),b=grid(snap(type,end)),stride=type==='house'?3:buildings[type].tiles
      const width=1+Math.floor(Math.abs(b.u-a.u)/stride+.00001)
      const height=1+Math.floor(Math.abs(b.v-a.v)/stride+.00001)
      const tiles=[],skipped=[]
      let first=''
      if(width*height>plotCap)return {tiles,skipped,cost:{},error:K.reason('Plane maximal {0} Grundstücke auf einmal.',plotCap)}
      for(let j=0;j<height&&tiles.length<limit;j++)for(let i=0;i<width&&tiles.length<limit;i++){
        const u=a.u+(j%2?width-1-i:i)*stride*Math.sign(b.u-a.u)
        const v=a.v+j*stride*Math.sign(b.v-a.v)
        const p={type,...project(u,v)},error=this.canBuild(id,type,p)
        if(error){first||=error;skipped.push(p)}else tiles.push(p)
      }
      const cost=total(this.buildSpec(id,type).cost,tiles.length)
      const reserved=tiles.length&&K.isPlot(type)&&this.planWood(id,type)+.00001<cost.wood&&this.teams[id].resources.wood>=cost.wood
      return {tiles,skipped,cost,error:reserved?K.t('Holz ist für den Bauplan reserviert.'):tiles.length?this.paying(id,cost):first}
    },
    // A mill occupies two tiles and a hall four. Keep each side on the
    // same three-tile lattice, including after the first plots are occupied.
    fieldSlots(b){
      const {u,v}=grid(b),size=buildings.farm.tiles
      // Odd plots sit on half tiles. The four-tile hall needs an extra
      // tile on its negative sides to clear the foundation.
      const offset=i=>i*size+.5-(i<0&&b.type==='hall'?1:0)
      return fieldOffsets.map(([i,j])=>({...snap('farm',project(u+offset(i),v+offset(j))),type:'farm'}))
    },
    // Do not pull farmers off existing plots, even while they carry food,
    // wait for seed or walk towards an unfinished field.
    tending(u){
      return ['gather','deliver','awaitSeed','build'].includes(u.job)&&this.get(u.target)?.type==='farm'||
        u.job==='build'&&u.sites?.some(k=>this.get(k)?.type==='farm')
    },
    fieldPlan(id,{anchor,point,start,workers=[],batch,append=false,quick=false,keep=[]}){
      const empty=error=>({tiles:[],workers:[],cost:{},error})
      const error=this.canBuild(id,'farm')
      if(error)return empty(error)
      if(anchor&&!this.farmAnchor(id,anchor,anchor))return empty(K.t('Dieser Auftrag ist nicht möglich.'))
      const centre=anchor||point,spec=this.buildSpec(id,'farm')
      const limit=start?plotCap:anchor?9:1
      const wanted=Math.min(limit,batch??(start||quick?limit:append?1:Math.max(1,workers.length)))
      const affordable=Math.floor((this.planWood(id,'farm')+.00001)/spec.cost.wood)
      const selectable=u=>u?.type==='villager'&&u.team===id&&u.hp>0&&!u.inside&&!this.tending(u)
      const crew=workers.filter(selectable)
      // The building shortcut previews each reassignment. Normal placement
      // can supplement a numbered order only with genuinely idle hands.
      if(!workers.length||batch&&workers.length<wanted||append&&!crew.length){
        const ready=this.people(id,'villager').filter(u=>selectable(u)&&!crew.includes(u)&&
          !u.after?.length&&!u.afterDeposit&&dist2(u,centre)<=760**2&&
          (u.job==='idle'||!workers.length&&['gather','deliver','auto'].includes(u.job)))
        // Walking to the store should not reshuffle a preview between two
        // frames. An idle replacement still takes priority over a gatherer.
        const priority=new Map(keep.map((id,i)=>[id,i]))
        const rank=u=>priority.get(u.id)??keep.length
        ready.sort((a,b)=>Number(a.job!=='idle')-Number(b.job!=='idle')||rank(a)-rank(b)||
          dist2(a,centre)-dist2(b,centre)||a.id-b.id)
        // Dragging without a selection may recruit one working villager
        // at most. Reassigning several requires a selection or the preview.
        const busy=ready.findIndex(u=>u.job!=='idle')
        crew.push(...(!quick&&busy>=0?ready.slice(0,Math.max(1,busy)):ready))
      }
      if(!crew.length)return empty(K.t('Kein weiterer Siedler für einen Acker verfügbar.'))
      const max=Math.min(wanted,affordable,crew.length)
      const plan=anchor?{tiles:this.fieldSlots(anchor)}:start?this.plotPlan(id,'farm',start,point,max):
        {tiles:[{...snap('farm',point),type:'farm'}]}
      if(plan.error)return empty(plan.error)
      const tiles=[],assigned=[]
      let blocked=false
      for(const p of plan.tiles){
        if(!start){
          const reason=this.canBuild(id,'farm',p)
          if(reason){if(!anchor)return empty(reason);continue}
        }
        const plot={...p,r:spec.r,kind:'building'}
        const i=crew.findIndex(u=>this.nav.canWork(u,plot))
        if(i<0){blocked=true;continue}
        assigned.push(crew.splice(i,1)[0])
        tiles.push(p)
        if(tiles.length>=max)break
      }
      if(!tiles.length)return empty(blocked?K.t('Kein Siedler erreicht die freien Felder.'):K.t('Kein freier Platz in der Nähe.'))
      return {tiles,workers:assigned,skipped:plan.skipped,cost:total(spec.cost,tiles.length),error:''}
    },
    farmAnchor(id,p,hit){
      if(!p||!this.settings.dynasty)return
      const test=b=>b?.team===id&&b.done&&b.hp>0&&['hall','mill'].includes(b.type)
      if(test(hit)&&K.dist2(p,hit)<200**2)return hit
      return this.structures.find(b=>test(b)&&K.edge(b,p)<.01)
    },
    // Earlier replays use the former placement order and shared queue.
    orchard(id,b,count){
      const tiles=[],cost={},unit=this.buildSpec(id,'farm').cost.wood,available=Math.floor((this.planWood(id,'farm')+.00001)/unit)
      const limit=Math.max(1,Math.min(8,count,available))
      const error=this.canBuild(id,'farm')
      if(error)return {tiles,cost,error}
      const {u,v}=grid(b),r=(buildings[b.type].tiles+buildings.farm.tiles)/2
      const candidates=[]
      for(const dir of [-1,1])for(let i=0;i<3;i++){
        const d=r+i*3
        for(let j=-3;j<=3;j++){
          const along=j*3+.5
          if(Math.abs(along)>d+1)continue
          candidates.push(project(u+dir*d,v+along),project(u-along,v+dir*d))
        }
      }
      candidates.sort((a,c)=>K.dist2(b,a)-K.dist2(b,c))
      for(const p of candidates){
        if(tiles.some(o=>K.overlaps('farm',p,o))||this.canBuild(id,'farm',p))continue
        tiles.push({...p,type:'farm'})
        if(tiles.length===limit)break
      }
      cost.wood=tiles.length*unit
      return {tiles,cost,error:tiles.length?'':K.t('Kein freier Platz in der Nähe.')}
    },
    buildPlots(id,type,start,end,workers,append,anchor,limit=plotCap,resumeWork=false){
      const plan=anchor?this.orchard(id,anchor,Math.min(workers.length,limit)):this.plotPlan(id,type,start,end,limit)
      if(plan.error)return {error:plan.error}
      const result=this.startSites(id,plan.tiles,plan.cost,workers,append,resumeWork)
      if(!result.error&&result.sites.length>1&&result.builders.length>1&&!append){
        // Give each builder a separate lot, preserving the explicit work queues.
        const assigned=result.builders.map(k=>this.get(k))
        for(const [i,u] of assigned.entries()){
          const lot=result.sites[i%result.sites.length]
          this.construct(u,lot)
          u.sites=result.sites.filter((b,j)=>j%assigned.length===i&&b!==lot).map(b=>b.id)
        }
      }
      return result
    },
    // Mark only cells actually crossed. Standing at a mine must never dig
    // a trail, and a single long journey must never cover the countryside.
    footprint(u,key){
      if(key===u.printTile)return
      u.printTile=key
      const trails=this.valley.trails
      if(!trails[key]){
        if(this.trailCount>=trailCap)return
        trails[key]=[0,this.tick];this.trailCount++
      }
      const a=trails[key]
      a[0]=Math.min(30,a[0]+1);a[1]=this.tick
    },
    groundFactor(u,next){
      if(K.units[u.type]?.ship||!u.type)return 1
      const key=tileAt(u),road=this.roads.get(key),cart=u.type==='trader'
      if(road?.done&&road.hp>0)return road.type==='paving'?(cart?1.45:1.25):(cart?1.25:1.15)
      if(this.settings.frontier&&this.entrances().tiles.has(key))return cart?1.25:1.15
      if(cart||u.type==='villager')this.footprint(u,key)
      const normal=(this.valley.trails[key]?.[0]||0)>=5?1.05:1
      if(!this.terrain.elevation)return normal
      const rise=this.terrain.elevation(next.x,next.y)-this.terrain.elevation(u.x,u.y)
      return normal*clamp(1-1.7*rise/Math.max(26,dist(next,u)),.76,1.1)
    },
    decayTrails(){
      for(const [k,a] of Object.entries(this.valley.trails)){
        if(a[1]+1200>this.tick)continue
        if(--a[0]<=0){delete this.valley.trails[k];this.trailCount--}
      }
    },
    recordRuin(b){
      if(!b.done||b.cancelled||b.dismantled||buildings[b.type].track||b.type==='farm'||b.type==='trestle')return
      const ruins=this.valley.ruins
      if(ruins.length>=120)ruins.shift()
      ruins.push({x:b.x,y:b.y,type:b.type,until:this.clock+105})
    },
    openPasture(b){
      return this.nodes.filter(n=>n.type==='sheep'&&!n.breed&&!n.claimed&&n.amount>=100&&!n.leader&&dist2(b,n)<=380**2&&
        this.visible(n,b.team)&&!this.units.some(u=>u.target===n.id&&['herd','gather','deliver'].includes(u.job))&&
        this.nav.clearLine(b,n,b.team)).sort((a,c)=>dist2(b,a)-dist2(b,c))
    },
    breedError(b,action){
      if(!b.done||b.hp<=0||b.type!=='pasture')return K.t('Wähle eine fertige Weide.')
      const size=b.sheep||0
      if(action==='buy')return size>=2?K.t('Die Weide hat schon ein Zuchtpaar.'):this.paying(b.team,breedCost)
      if(action==='collect')return size>=6?K.t('Die Weide ist voll.'):this.openPasture(b).length?'':K.t('Keine freien Schafe im Umkreis. Ein Späher kann Schafe ins Dorf führen.')
      if(action==='release')return size?'':K.t('Die Weide ist leer.')
      if(action==='auto')return ''
      return K.t('Unbekannter Weideauftrag.')
    },
    tendFlock(b,action){
      const trouble=this.breedError(b,action)
      if(trouble)return trouble
      const t=this.teams[b.team]
      if(action==='buy'){
        for(const [k,v] of Object.entries(breedCost))t.resources[k]-=v
        b.sheep=(b.sheep||0)+2
      }else if(action==='collect'){
        const batch=this.openPasture(b).slice(0,6-(b.sheep||0))
        for(const n of batch)n.amount=0
        b.sheep=(b.sheep||0)+batch.length
      }else if(action==='auto'){
        b.autoBreed=!b.autoBreed
      }else{
        const count=this.nodes.filter(n=>n.type==='sheep'&&n.amount>0&&dist2(b,n)<180**2).length
        if(count>=8)return K.t('Acht Schafe stehen schon vor dem Gatter.')
        const p=this.nav.closest({x:b.x+(count%3-1)*25,y:b.y+74+Math.floor(count/3)*18},b,b.team)
        if(!p||dist2(p,b)>180**2)return K.t('Das Gatter ist blockiert.')
        const data={kind:'node',type:'sheep',x:p.x,y:p.y,r:12,w:37,amount:125,flip:!!(count%2),team:-1,bred:true}
        const old=this.nodes.find(n=>n.bred&&!n.amount&&!n.leader&&!this.units.some(u=>u.target===n.id))
        if(old){Object.assign(old,data);delete old.claimed;delete old.fellAt;delete old.carvedAt;delete old.meadow;delete old.awareUntil;delete old.pauseUntil}
        else if(this.nodes.length<12490)this.nodes.push(this.create(data))
        else return K.t('Auf der Karte ist kein Platz mehr für weitere Schafe.')
        b.sheep--
        if(b.sheep<2)b.birth=0
      }
      this.begin()
      return ''
    },
    pastureYear(b){
      if(!(b.sheep>=2)||b.sheep>=6)return
      b.birth=(b.birth||0)+1
      if(b.birth<gestation)return
      b.birth=0;b.sheep++;b.lambAt=this.clock
      if(b.autoBreed){
        // A small dairy income instead of a free, instantly harvested animal.
        this.credit(this.teams[b.team],'food',62)
        this.teams[b.team].stats.gathered+=62;b.sheep--
        this.event('deposit',b,{team:b.team,amount:62,key:'food'})
      }else this.tell(b.team,K.msg('Ein Lamm wurde geboren. {0} von 6 Tieren auf der Weide.',b.sheep),'sheep',b)
    },
    scheduleSprout(n){
      if(!this.settings.regrow||goods[n.type]!=='wood')return
      n.sprout=this.clock+188+(n.id*193)%95
    },
    regrowTrees(){
      let any=false
      // On a dense map the returning tree can bridge to its neighbours.
      // Leave the full length of that connection free of people and relics.
      const gap=this.settings.marches?K.tile*3:45
      for(const n of this.nodes){
        if(!n.sprout||n.sprout>this.clock||n.amount>0)continue
        // Paths with traffic, relics and infrastructure have priority.
        if(this.structures.some(b=>K.edge(b,n)<n.r+24)||this.units.some(u=>dist2(u,n)<gap*gap)||
           this.settings.marches&&this.fauna.some(u=>u.amount>0&&dist2(u,n)<gap*gap)||
           this.relics.some(r=>dist2(n,r)<Math.max(gap,53)**2)||this.valley.trails[tileAt(n)]?.[0]>=3){
          n.sprout=this.clock+60;continue
        }
        n.amount=this.settings.heritage?190:95;n.germinated=this.clock;delete n.sprout;any=true
      }
      if(any){this.doorsteps=null;this.nav.resources()}
    },
    // Rebuild straight sections lazily after the street network changes.
    // A delivery can join partway down a street and leave at any tile.
    streetSections(){
      if(this.lanes)return this.lanes
      const list=[]
      for(const [key,b] of this.roads){
        if(!b.done||b.hp<=0)continue
        const same=q=>q?.done&&q.hp>0&&q.team===b.team
        for(const delta of [1,1024]){
          if(same(this.roads.get(key-delta)))continue
          let end=key
          while(same(this.roads.get(end+delta)))end+=delta
          if(end-key<delta*3)continue
          const first=tileCentre(key),last=tileCentre(end)
          list.push({first,last,team:b.team,length:dist(first,last)})
        }
      }
      return this.lanes=list
    },
    legCost(a,b,cart){
      const length=dist(a,b),samples=Math.min(96,Math.max(1,Math.ceil(length/20)))
      let total=0
      for(let i=0;i<samples;i++){
        const k=(i+.5)/samples,p={x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k}
        const id=tileAt(p),road=this.roads.get(id)
        const factor=road?.done&&road.hp>0?(road.type==='paving'?(cart?1.45:1.25):(cart?1.25:1.15)):
          this.settings.frontier&&this.entrances().tiles.has(id)?(cart?1.25:1.15):(this.valley.trails[id]?.[0]>=5?1.05:1)
        total+=1/factor
      }
      return length*total/samples
    },
    streetRoute(u,path){
      if(this.roads.size<4||!path.length||!['villager','trader'].includes(u.type)||
        !['trade','deliver','auto','gather'].includes(u.job))return path
      const sections=this.streetSections()
      if(!sections.length)return path
      const outcome=[],cart=u.type==='trader'
      let a=u
      for(const b of path){
        const direct=dist(a,b)
        let best=Infinity,chosen
        if(direct>145)for(const {first:f,last:l,team,length} of sections){
          if(!this.allied(team,u.team)||dist2(a,f)>(direct+length+88)**2)continue
          const dx=l.x-f.x,dy=l.y-f.y
          const projectOn=p=>{
            const k=clamp(((p.x-f.x)*dx+(p.y-f.y)*dy/(K.ASPECT*K.ASPECT))/(length*length),0,1)
            return {x:f.x+k*dx,y:f.y+k*dy}
          }
          // Join at an angle so a modest lateral offset can still save
          // time. The original walk remains valid if a gate closes.
          const enter=projectOn(a),exit=projectOn(b),span=dist(enter,exit)
          if(span<100||dist(a,enter)+dist(b,exit)>direct-.57*span)continue
          const shift=(p,q,d)=>({x:p.x+(q.x-p.x)*d,y:p.y+(q.y-p.y)*d})
          const t=shift(enter,exit,Math.min(.29,dist(a,enter)*1.3/span))
          const s=shift(exit,enter,Math.min(.29,dist(b,exit)*1.3/span))
          if(best===Infinity)best=this.legCost(a,b,cart)*.975
          const score=this.legCost(a,t,cart)+this.legCost(t,s,cart)+this.legCost(s,b,cart)
          if(score>=best||!this.nav.clearLine(a,t,u.team)||!this.nav.clearLine(t,s,u.team)||!this.nav.clearLine(s,b,u.team))continue
          best=score;chosen=[]
          if(dist(a,t)>3)chosen.push(t)
          if(dist(s,b)>3)chosen.push(s)
        }
        if(chosen)outcome.push(...chosen)
        outcome.push(b);a=b
      }
      return outcome
    },
    // Score a few plausible stores by their actual navigable paths. Reuse
    // the result while walking. Abandon that decision when the village changes.
    bestStore(u,exclude=0){
      const stores=this.structures.filter(b=>this.accepts(b,u.cargo,u.team)&&b.id!==exclude)
      if(stores.length<2)return stores[0]
      const distance=b=>Math.max(0,K.edge(b,u)-20)
      stores.sort((a,b)=>distance(a)-distance(b)||a.id-b.id)
      let best,score=Infinity
      for(const b of stores.slice(0,4)){
        const direct=distance(b)
        if(direct<=0)return b
        if(direct/1.25>score)break
        const way=this.nav.route(u,b,b.r+20)
        if(!way.length)continue
        let time=0,prev=u
        for(const p of way){
          time+=this.legCost(prev,p,false)
          prev=p
        }
        if(time<score){best=b;score=time}
      }
      return best||stores[0]
    },
    siteAt(type,p){
      if(type!=='trestle')return snap(type,p)
      const y=Math.round(p.y/12)*12,x=this.terrain.riverX(y)
      return {x,y,span:this.bridgeSpan(y)}
    },
    bridgeSpan(y){
      const {waterRadius,riverX}=this.terrain
      let span=0
      for(const dy of [-30,-20,-10,0,10,20,30])span=Math.max(span,waterRadius(y+dy)+Math.abs(riverX(y+dy)-riverX(y)))
      return Math.ceil(span)+28
    },
    crossingSites(id,y0,y1){
      // Look for examples on the visible river only. Hints stay far enough
      // apart to keep the cursor and the water visible at a low zoom level.
      const sites=[],t=this.terrain
      const top=Math.ceil(Math.max(y0,t.box.top+50)/12)*12
      const bottom=Math.min(y1,t.box.bottom-50)
      for(let y=top;y<=bottom;y+=12){
        const x=t.riverX(y)
        if(!this.visible({x,y},id)||t.waterRadius(y)>137||t.waterRadius(y)<19)continue
        const site=this.siteAt('trestle',{x,y})
        if(!this.visible({x:x-site.span,y},id)||!this.visible({x:x+site.span,y},id)||this.canBuild(id,'trestle',site))continue
        sites.push(site);y+=84
      }
      return sites
    },
    bridgeError(site,p){
      const t=this.terrain
      if(site.span<57||site.span>165||Math.abs(p.x-site.x)>site.span+28||!t.wet(site.x,site.y,-19))return K.t('Wähle die Mitte eines schmalen Wasserlaufs.')
      if(t.bridges.some(y=>Math.abs(y-site.y)<94))return K.t('Halte Abstand zur bestehenden Brücke.')
      for(const dir of [-1,1]){
        for(const d of [-18,0,18])if(!t.land(site.x+dir*site.span,site.y+d))return K.t('Die Brücke braucht zwei freie Ufer.')
      }
      if(this.structures.some(b=>this.blocksSpan(site,b))||
         [...this.nodes,...this.posts,...this.relics,...this.decor].some(o=>(o.amount>0||o.solid||o.r&&o.kind!=='node')&&
          Math.abs(o.x-site.x)<site.span+(o.r||o.w*.35)&&Math.abs(o.y-site.y)<35+(o.r||o.w*.35)))return K.t('Halte beide Brückenköpfe frei.')
      return ''
    },
    blocksSpan(bridge,b){
      if(buildings[b.type]?.track)return false
      if(b.type==='trestle')return Math.abs(b.y-bridge.y)<85&&Math.abs(b.x-bridge.x)<370
      return Math.abs(b.x-bridge.x)<bridge.span+buildings[b.type].tiles*28+5&&Math.abs(b.y-bridge.y)<32+buildings[b.type].tiles*K.rise
    },
    countrysideStep(){
      if(this.tick%20)return
      const v=this.valley
      if(v.ruins.length)v.ruins=v.ruins.filter(o=>o.until>this.clock)
      if(this.tick%200===0){
        this.decayTrails()
        if(this.settings.regrow)this.regrowTrees()
      }
      for(const b of this.structures)if(b.type==='pasture'&&b.done&&b.hp>0)this.pastureYear(b)
    }
  })
})(globalThis.KF)
