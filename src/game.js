'use strict'
;((K)=>{
  const {STEP,ASPECT,clamp,team,buildings,units,resources,names,ages,techs,goods,dist,dist2,nearest,levels,distance,VERSION,modes}=K
  const saveFields=['seed','difficulty','map','fog','clock','started','nextId','tick','teams','structures','units','nodes','decor','posts','mode','maxAge','humans','result','settings','homes']
  // Selection and order validation are independent of available housing.
  const queueMax=6, selectionMax=512, popMax=selectionMax
  const known = (obj,key)=>Object.prototype.hasOwnProperty.call(obj,key)
  const isTraining=type=>known(units,type)
  const isTech=type=>known(techs,type)
  const allCosts=(t,cost,sign=1)=>{
    for(const k of resources){
      const change=sign*(cost[k]||0)
      t.resources[k]+=change
      if(t.inflow&&change>0)t.inflow[k]+=change
    }
  }
  const price=(t,cost)=>{
    const missing=resources.filter(k=>t.resources[k]+1e-5<(cost[k]||0))
    if(!missing.length)return ''
    const amounts=missing.map(k=>K.msg('{0} {1}',Math.ceil(cost[k]-t.resources[k]),names[k]))
    return K.reason(K.shortage,K.list(amounts,'und'))
  }
  class Game {
    constructor(options={}){
      const {seed=1538,mode='duel',maxAge=5,me=0,humans=[0],difficulty='normal',map:requested='river',fog=false,snapshot=null}=options
      // A blind draw starts a real landscape. Snapshots and old editor files
      // already encode their original roll and must never draw a second time.
      const map=!snapshot&&!options.customStarts&&requested==='unknown'&&options.shores!==false?
        K.drawLandscape(seed):requested
      this.me=me;this.mode=snapshot?.mode||mode
      this.settings=K.setupOptions(snapshot?.settings||(K.provinces[requested]?{...options,procedural:true}:options),this.mode,snapshot?.version===2,!!snapshot)
      this.seed=snapshot?.seed??seed
      if(!snapshot&&this.settings.hiddenNations)this.settings.civilizations=K.blindDraw(this.seed,this.settings.sides.length)
      this.scenario=snapshot?.scenario||null
      this.mission=snapshot?.mission||null
      this.homes=snapshot?.homes||options.customStarts||K.mapStarts(map,this.mode,this.settings,this.seed)
      this.maxAge=maxAge===4?4:5;this.humans=humans
      this.map=snapshot?.map||map;this.terrain=K.makeTerrain(this.map,this.settings,this.seed);this.fog=!!fog
      K.paintTerrain(this.terrain,this.scenario?.plan.paint||options.paint,this.map,this.seed)
      this.W=this.terrain.W;this.H=this.terrain.H
      this.events=[]
      this.byId=new Map()
      this.attackMessage=-99
      this.combatTime=-99
      this.damageFlash=0
      this.tick=0
      this.result=null
      if(snapshot){
        if(![2,VERSION].includes(snapshot.version)||!known(levels,snapshot.difficulty))throw Error(K.t('Ungültiger Spielstand'))
        for(const field of saveFields){
          if(field==='settings'||field==='homes')continue
          if(!known(snapshot,field))throw Error(K.t('Unvollständiger Spielstand'))
          this[field]=snapshot[field]
        }
        for(const o of [...this.structures,...this.units,...this.nodes,...this.posts])this.byId.set(o.id,o)
        if(!modes[this.mode]||!this.terrain||this.teams.length!==modes[this.mode].sides.length||
          this.teams.some(t=>!t.out&&this.settings.victory==='hall'&&!t.founding&&!this.get(t.home)))throw Error(K.t('Unvollständiger Spielstand'))
        for(const t of this.teams){
          if(t.learned.includes('tools'))t.learned=[...new Set([...t.learned.filter(k=>k!=='tools'),'basket',...Object.values(K.economies)])]
        }
      }else{
        this.seed=seed;this.difficulty=difficulty;this.started=false
        this.clock=0;this.nextId=1
        this.teams=this.settings.sides.map((side,id)=>{
          const t=team(id,side)
          t.age=this.settings.startAge
          if(this.settings.heritage)t.autoSeed=true
          t.resources={...K.opening[this.settings.stocks].resources}
          t.choices={...this.settings.advances}
          t.stats.ages=Array(t.age).fill(0)
          t.ai={plan:.45+id*.28,wave:levels[difficulty].wave+id*11,round:0,warned:false}
          return t
        })
        this.structures=[];this.units=[];this.nodes=[];this.posts=[];this.decor=[]
        K.createWorld(this)
        if(this.settings.dynasty&&!this.settings.equalStart)this.foundingGifts()
      }
      this.nextOrder=snapshot?.nextOrder||1
      for(const b of this.structures)for(const q of b.queue)q.serial??=this.nextOrder++
      this.prices=snapshot?.prices||{food:60,wood:60,stone:60}
      for(const b of this.structures)if(b.type==='farm')b.amount??=K.crop
      if(snapshot?.relations)this.relations=snapshot.relations
      if(this.settings.living)this.initValley(snapshot?.valley)
      this.nav=new K.Navigation(this)
      if(!snapshot&&this.settings.shores&&K.landscapes.includes(this.map))this.nav.connectClearings()
      if(!snapshot){this.newFauna();if(this.settings.dynasty)this.graze()}
      this.initWater(snapshot)
      if(!snapshot&&this.settings.edition>=99)this.placeBankFish()
      this.fauna=this.nodes.filter(n=>K.wild(n.type))
      if(!snapshot||snapshot.version===2)for(const u of this.units)if(!this.navFor(u).free(u.x,u.y,u.team))Object.assign(u,this.navFor(u).closest(u))
      this.initObjectives(snapshot)
      if(!snapshot&&this.settings.dynasty){
        this.prepareContest()
        for(const u of this.units)if(!this.navFor(u).free(u.x,u.y,u.team))Object.assign(u,this.navFor(u).closest(u))
      }
      if(this.settings.open&&!snapshot)this.nav.rebuild()
      if(snapshot?.revisions){
        this.nav.revision=snapshot.revisions[0]
        if(this.sea)this.sea.revision=snapshot.revisions[1]
      }
      if(this.sea)this.harbors=this.structures.filter(b=>b.type==='dock'&&b.hp>0).map(b=>b.id).join('.')
      if(!snapshot&&this.settings.discoveries)this.chartLand()
      if(this.fog)this.vision=new K.Vision(this,snapshot?.explored,snapshot?.memory,snapshot?.sight)
      if(this.valley){
        this.initCharts()
        if(!snapshot)this.valley.history[0]=this.historyPoint()
      }
    }
    snapshot(){return JSON.parse(JSON.stringify(this.snapshotData()))}
    // Live references for immediate serialization only. Replays, room
    // handoffs and callers retaining the object use the detached snapshot.
    snapshotData(){
      const state={version:VERSION,fish:this.fish,prices:this.prices,nextOrder:this.nextOrder,relics:this.relics,timers:this.timers,relations:this.relations,offers:this.offers}
      for(const field of saveFields)state[field]=this[field]
      if(this.valley)state.valley=this.valley
      if(this.scenario)state.scenario=this.scenario
      if(this.mission)state.mission=this.mission
      state.revisions=[this.nav.revision,this.sea?.revision||0]
      if(this.fog){state.explored=this.vision.save();state.memory=this.vision.history();state.sight=this.vision.capture()}
      return state
    }
    charted(o,id=this.me){return this.settings.marches?!!o&&(!this.fog||this.result||this.vision.charted(o,id)):this.visible(o,id)}
    visible(o,id=this.me){return !!o&&(!this.fog||this.result||this.vision.sees(o,id))}
    create(data){
      data.id=this.nextId++
      this.byId.set(data.id,data)
      return data
    }
    get(id){return this.byId.get(id)}
    local(id,x,y){return K.local(id,x,y,this.homes,this.W)}
    allied(a,b){return a>=0&&b>=0&&(this.relations?this.relations[a]?.[b]==='ally':this.teams[a]?.side===this.teams[b]?.side)}
    alliedMask(id){return this.teams.reduce((v,t)=>this.allied(t.id,id)?v|(1<<t.id):v,0)}
    truceText(){return K.reason('Noch {0} Friedenszeit. Angreifen und Bekehren sind danach möglich.',K.fmt(this.peaceLeft()))}
    hostile(a,b){return !(this.clock<this.settings.peace*60)&&a>=0&&b>=0&&this.relations?.[a]?.[b]==='enemy'&&!this.teams[b].out}
    allies(id){return this.teams.filter(t=>t.id!==id&&this.allied(id,t.id)&&!t.out)}
    enemies(id=this.me){return this.teams.filter(t=>this.hostile(id,t.id))}
    knownPosition(id,viewer=this.me){
      if(!this.fog||this.result||this.allied(id,viewer))return this.position(id)
      if(!this.teams[id]||this.teams[id].out)return
      const reports=Array.from(this.vision.memory[viewer].values()).filter(b=>b.team===id&&!buildings[b.type]?.track)
      const visible=this.structures.filter(b=>b.team===id&&b.hp>0&&!buildings[b.type]?.track&&this.visible(b,viewer))
      return visible.find(b=>b.type==='hall')||reports.find(b=>b.type==='hall')||
        visible.find(b=>buildings[b.type].train)||reports.find(b=>buildings[b.type].train)||
        visible[0]||reports[0]||this.units.find(u=>u.team===id&&this.visible(u,viewer))
    }
    enemy(id=this.me){
      const targets=this.enemies(id).map(t=>this.knownPosition(t.id,id)).filter(Boolean)
      const closest=list=>nearest(list,this.homes[id])
      if(this.settings.expanse&&!this.mission&&!this.humans.includes(id)){
        // A passing ferry should not divert a whole land army when the
        // scouts have already located an enemy village.
        return closest(targets.filter(o=>o.type==='hall'))||
          closest(targets.filter(o=>buildings[o.type]?.train))||
          closest(targets.filter(o=>!units[o.type]?.ship))||closest(targets)
      }
      return closest(targets)
    }
    home(id=this.me){const h=this.get(this.teams[id]?.home);return h?.hp>0?h:undefined}
    get limit(){return this.settings.limit}
    // Updated 10.1 simulations, including a continued save. Replay switches
    // at the original load boundary, even between orders in the same tick.
    get revisedOrders(){return this.settings.edition>=101&&!this.legacyOrders}
    get ai(){return this.teams[1].ai}
    list(id,type,ready=false){
      return this.structures.filter(b=>b.team===id&&b.hp>0&&(!type||b.type===type)&&(!ready||b.done))
    }
    people(id,type){return this.units.filter(u=>u.team===id&&u.hp>0&&(!type||u.type===type))}
    army(id){return this.units.filter(u=>u.team===id&&u.hp>0&&!units[u.type].civil&&!units[u.type].ship)}
    learned(id,key){return this.teams[id].learned.includes(key)}
    has(id,key){return this.structures.some(b=>b.team===id&&b.type===key&&b.done&&b.hp>0)}
    pop(id){
      return this.people(id).reduce((n,u)=>n+1+(u.passengers?.length||0),0)+this.list(id).reduce((n,b)=>n+(b.garrison?.length||0),0)
    }
    places(b){
      if(b.type==='house')return (this.settings.heritage?K.homeSize[this.teams[b.team].age]:b.floor?(b.floor===1?techs.loft:techs.storey).places:buildings.house.cap)+(this.teams[b.team]?.learned.includes('district')?2:0)+(this.settings.dynasty&&this.settings.civilizations[b.team]===5?1:0)
      return buildings[b.type].cap||0
    }
    // The additional opening allotment belongs to the realm, including when
    // another town becomes its capital. Never multiply it by building centres.
    capacity(id,exclude=null){
      let places=0,centre=false
      for(const b of this.structures){
        if(b.team!==id||!b.done||b.hp<=0||exclude?.has(b))continue
        if(b.type==='hall')centre=true
        places+=this.places(b)
      }
      return places+(centre?(this.settings.housing||5)-5:0)
    }
    cap(id){return Math.min(this.limit,this.capacity(id))}
    growth(id,type){
      const spec=buildings[type]||techs[type]
      const places=type==='house'?this.places({type,team:id}):spec.cap||0
      if(type==='hall'&&!this.home(id))return Math.min(this.limit-this.cap(id),this.settings.housing||places)
      const gain=spec.dwelling?spec.places-(spec.dwelling===1?buildings.house.cap:techs.loft.places):places
      return Math.min(this.limit-this.cap(id),gain)
    }
    pendingHousing(id){
      let n=0
      for(const b of this.structures){
        if(b.team!==id||b.hp<=0)continue
        if(!b.done&&buildings[b.type].cap)n+=this.growth(id,b.type)
        else if(b.type==='house'&&b.queue.length)n+=this.growth(id,b.queue[0].type)
      }
      return Math.min(this.limit-this.cap(id),n)
    }
    housingNotice(b,before){
      const cap=this.cap(b.team),added=cap-before
      const title=added>0?
        K.msg('+{0} {1} · {2}',added,added===1?'Wohnplatz':'Wohnplätze',cap===this.limit?'Grenze erreicht':K.msg('{0} insgesamt',cap)):
        K.msg('Grenze von {0} erreicht · Reserve gebaut',this.limit)
      this.tell(b.team,title,'people',b)
      if(added>0)this.event('housing',b,{team:b.team,amount:added})
    }
    houseStep(b){return this.settings.heritage||b.floor===2?null:b.floor===1?'storey':'loft'}
    reserved(id){
      return this.list(id).reduce((sum,b)=>sum+b.queue.filter(q=>isTraining(q.type)).length,0)
    }
    paying(id,cost){return price(this.teams[id],cost)}
    level(type,id){
      const t=this.teams[id]
      if(!t)return {}
      const stats={...units[type],skin:type,rank:0}
      for(const k of t.learned){
        const tech=techs[k]
        if(tech?.line!==type)continue
        stats.name=tech.name;stats.plural=tech.plural;stats.rank++
        if(tech.skin)stats.skin=tech.skin
        for(const [key,n] of Object.entries(tech.bonus))stats[key]=(stats[key]||0)+n
      }
      if(this.settings.heritage)stats.skin=K.eraSoldier(type,t.age,stats.rank)||stats.skin
      return stats
    }
    art(type,id=this.me,building=null){
      const t=this.teams[id]
      if(t&&buildings[type]&&this.settings.heritage){
        const n=this.nation(id)?this.settings.civilizations[id]:-1
        const key=this.settings.reigns&&K.landmark(type,t.age,n)||K.eraBuilding(type,t.age,n,building)
        if(key)return key
      }
      if(this.settings.dynasty&&this.nation(id)){
        const n=this.settings.civilizations[id]
        if(type==='castle')return n>=8?'era'+n+'Castle':'citadelStyle'+n
        if(n<8&&type==='house'&&building&&!building.floor&&t.age>=2&&building?.style==null&&(building?.id%3!==0))return 'estate'+n
      }
      if(type==='house'&&building?.floor)return (building.floor===1?'houseLoft':'houseFloor')+Math.max(t.age,2)
      if(type==='hall'&&t?.choices[5]===1)return 'citadel'
      if(type==='knight'&&t?.learned.includes('paladin'))return 'paladin0'
      if(type==='ram'&&t?.learned.includes('heavy'))return 'reinforced'
      return units[type]&&!units[type].vehicle?this.level(type,id).skin+'0':K.artKey(type,t?.age||1)
    }
    stats(obj){
      const {type,team:id}=obj,t=this.teams[id],isBuilding=!!buildings[type]
      if(!t)return {}
      // Research and ranks are common to the team. Proximity effects use
      // live positions, including conversions and movement earlier this tick.
      const cached=this.stepStats&&!isBuilding?this.stepStats[id]:null
      const local=type==='herald'||units[type]?.nation!=null
      if(cached?.[type])return local?this.localBonus(obj,{...cached[type]}):cached[type]
      const base=buildings[type]||this.level(type,id)
      const a=t.age-1,isHall=type==='hall',isSoldier=!isBuilding&&!base.civil&&!base.vehicle&&type!=='healer'
      const fort=isBuilding&&base.attack,has=key=>t.learned.includes(key)
      let health=base.hp+(isHall?a*340+(t.choices[5]===1?1200:0):0)
      const loom=type==='villager'&&has('loom'),keep=type==='tower'&&has('keeps')
      if(loom)health+=16
      if(keep)health+=280
      if(has('royal')&&['guard','knight'].includes(type))health*=1.3
      if(isBuilding&&has('masonry'))health*=1.2
      if(base.fort&&t.choices[3]===1)health*=1.3
      const stats={
        max:Math.round(health),
        armor:(base.armor||0)+(loom?1:0)+(isSoldier&&has('mail')?2:0)+(isHall?a:0),
        attack:Math.round(((base.attack||0)+(keep?8:0))*(fort?1+.06*a+.05*(obj.garrison?.length||0):1)*(isSoldier&&has('steel')?1.2:1)*(!isBuilding&&!base.civil&&t.choices[5]===1?1.2:1)),
        period:(base.period||1)/(fort&&has('volley')?1.5:1),
        range:(base.range||0)+(keep?40:0)+(isHall?10*a:0),speed:base.speed||0,heal:base.heal||0
      }
      const result=this.settings.dynasty?this.evolvedStats(obj,base,stats):stats
      if(cached)cached[type]=result
      return local?this.localBonus(obj,cached?{...result}:result):result
    }
    improve(id,change){
      const structures=this.list(id)
      const list=[...structures,...this.people(id),...this.people(id,'ferry').flatMap(s=>s.passengers||[]),...structures.flatMap(b=>b.garrison||[])]
      const previous=list.map(o=>this.stats(o).max)
      change()
      list.forEach((o,i)=>{
        const max=this.stats(o).max
        if(max!==previous[i])o.hp=Math.min(max,o.hp*max/previous[i])
      })
    }
    addUnit(type,id,p){
      const spec=units[type],u=this.create({kind:'unit',type,team:id,x:p.x,y:p.y,r:spec.r,hp:spec.hp,
        job:'idle',order:null,target:0,focus:0,pref:'',carry:0,cargo:'',timer:0,cool:0,scan:0,
        stance:'aggressive',facing:id?-1:1,stride:0,walking:false,working:false,action:0,hit:0,path:[],repath:0,guard:false})
      u.hp=this.stats(u).max
      this.units.push(u)
      return u
    }
    addBuilding(type,id,p,done=false){
      const s=buildings[type],pos=this.siteAt(type,p),b=this.create({kind:'building',type,team:id,...pos,r:s.r,
        hp:done?s.hp:s.hp*.13,queue:[],done,progress:done?1:0,rally:null,cool:0,hit:0,scan:0})
      b.hp=this.stats(b).max*(done?1:.13)
      if(type==='farm')b.amount=this.cropYield(id)
      this.structures.push(b)
      this.doorsteps=null
      if(s.track&&this.roads){this.roads.set(K.tileAt(b),b);this.lanes=null}
      return b
    }
    event(kind,at,extra={}){
      if(this.events.length>180)this.events.shift()
      if(kind==='notice'&&extra.text?.key){
        extra={...extra,message:extra.text,text:K.format(extra.text)}
      }
      this.events.push({kind,x:at?.x,y:at?.y,...extra})
    }
    tell(id,text,icon,at=null,cue){
      if(this.humans.includes(id))this.event('notice',at,{text,icon,to:id,...(cue&&{cue})})
    }
    notice(text,icon,at=null,cue){
      this.event('notice',at,{text,icon,...(cue&&{cue})})
    }
    begin(){
      if(!this.result)this.started=true
    }
    finish(winner,reason='hall'){
      if(this.result)return
      this.result={winner,reason}
      this.event('end',null,{winner})
    }
    orderTime(id,type,spec=this.priceFor(type,id)){
      if(!spec?.time)return 0
      const rate=isTraining(type)&&!spec.civil&&this.teams[id].choices[2]===1?1.25:
        buildings[type]?this.buildPace(id):1
      return spec.time/rate
    }
    priceFor(type,id){
      const age=this.teams[id].age
      return type==='age'?(age<this.maxAge?this.epoch(age+1):null):this.adjustPrice(units[type]||this.researchSpec(type)||this.buildSpec(id,type),type,id)
    }
    canQueue(b,type,ignorePrice=false,detail){
      if(!b||b.hp<=0||!b.done||b.kind!=='building')return K.t('Gebäude noch nicht bereit.')
      const id=b.team,t=this.teams[id],spec=buildings[b.type],item=this.priceFor(type,id)
      if(type==='age'){
        if(b.type!=='hall')return K.t('Wähle das Dorfzentrum aus.')
        if(!item)return K.t('Höchstes Zeitalter erreicht.')
        if(this.list(id,'hall').some(h=>h.queue.some(q=>q.type==='age')))return K.t('Der Aufstieg ist bereits in Arbeit.')
        const missing=this.ageNeeds(id)
        if(missing)return missing
      }else{
        const restriction=this.restricted(id,type)
        if(restriction)return restriction
        if(!item||(!this.training(b).includes(type)&&!spec.research?.includes(type)))return K.t('Hier nicht verfügbar.')
        if(units[type]?.needs&&!this.learned(id,item.needs))return K.reason('Erforsche zuerst {0}.',techs[item.needs].name)
        if(item.age>t.age)return K.reason('Verfügbar ab der {0}.',ages[item.age].name)
        if(isTraining(type)&&this.pop(id)+this.reserved(id)>=this.cap(id)){
          if(this.cap(id)>=this.limit)return K.reason('Bevölkerungsgrenze von {0} erreicht.',this.limit)
          if(detail)detail.cue='housing'
          const reserved=this.reserved(id)
          const pending=this.list(id,'house').some(h=>!h.done||h.queue.length)
          const help=pending?'Stelle den Hausbau fertig.':t.age>1&&this.settings.housing&&!this.settings.heritage?'Baue ein Wohnhaus oder erweitere ein bestehendes.':'Baue ein Wohnhaus.'
          return reserved?K.reason('Kein Wohnraum frei. {0} reserviert. {1}',reserved,help):K.reason('Kein Wohnraum frei. {0}',help)
        }
        if(item.dwelling){
          if(this.settings.heritage)return K.t('Wohnhäuser wachsen beim Aufstieg automatisch.')
          if(b.type!=='house'||!this.settings.housing)return K.t('Für den Hausausbau brauchst du die neuen Dorfregeln.')
          if(b.queue.length)return K.t('Dieses Haus wird bereits ausgebaut.')
          if(item.dwelling<=(b.floor||0))return K.t('Dieses Haus hat diese Ausbaustufe bereits.')
          if(type!==this.houseStep(b))return K.t('Baue zuerst das Dachgeschoss aus.')
          if(this.cap(id)>=this.limit)return K.reason('Bevölkerungsgrenze von {0} erreicht.',this.limit)
        }else if(isTech(type)){
          if(type==='mint'&&t.learned.includes('freeTrade'))return K.t('Durch Freihandel ist die Lieferung bereits zollfrei.')
          if(item.needs&&!t.learned.includes(item.needs))return K.reason('Erforsche zuerst {0}.',techs[item.needs].name)
          if(t.learned.includes(type))return K.t('Schon erforscht.')
          if(this.list(id).some(o=>o.queue.some(q=>q.type===type)))return K.t('Bereits in Arbeit.')
        }
      }
      if(b.queue.length>=queueMax)return K.t('Warteschlange voll.')
      return ignorePrice?'':this.paying(id,item.cost)
    }
    enqueue(b,type,choice=0,detail){
      const msg=this.canQueue(b,type,false,detail)
      if(msg)return msg
      const t=this.teams[b.team],spec=this.priceFor(type,b.team)
      allCosts(t,spec.cost,-1)
      const time=this.orderTime(b.team,type,spec)
      b.queue.push({type,time,serial:this.nextOrder++,elapsed:0,cost:spec.cost,age:type==='age'?t.age+1:0,choice:choice===1?1:0})
      this.begin()
      return ''
    }
    allOrders(id=this.me){
      const result=[]
      for(const b of this.structures)if(b.team===id&&b.hp>0&&b.done&&b.queue.length){
        let left=0
        b.queue.forEach((q,index)=>{
          left+=Math.max(0,q.time-q.elapsed)
          result.push({q,b,index,left:Math.ceil(left)})
        })
      }
      return result.sort((a,b)=>a.index-b.index||a.q.serial-b.q.serial)
    }
    cancel(b,index){
      if(!b?.queue?.[index])return
      const [item]=b.queue.splice(index,1)
      if(item.guardPost)this.releaseGuardSlot(b.team,item.guardPost,item.type)
      if(item.muster&&this.teams[b.team].muster)this.teams[b.team].muster.active=false
      allCosts(this.teams[b.team],item.cost)
    }
    trade(id,key,sell){
      if(!['wood','food','stone'].includes(key)||!this.has(id,'market'))return K.t('Kein Markt verfügbar.')
      const t=this.teams[id],rate=this.rates(id,key),cost=sell?{[key]:100}:{gold:rate.buy},msg=price(t,cost)
      if(msg)return msg
      allCosts(t,cost,-1)
      allCosts(t,sell?{gold:rate.sell}:{[key]:100})
      this.prices[key]=clamp(this.prices[key]+(sell?-1:1)*this.quoteStep(id),20,165)
      this.begin()
      return ''
    }
    rallyTrainee(u,b,q){
      if(q.guardPost&&this.joinGuard(u,q.guardPost))return
      if(q.muster&&this.rallyMuster(u))return
      const id=b.team
      if(units[q.type].ship)this.launchShip(u,b)
      else if(u.type==='trader'){
        this.tradeRoute(u,this.get(b.rally?.target),b)
      }else if(b.rally){
        const obj=this.get(b.rally.target)
        if(obj&&this.source(obj,id)&&u.type==='villager')this.harvest(u,obj)
        else this.send(u,b.rally,u.type!=='villager')
      }else if(u.type==='villager'){
        u.job='auto'
      }else{
        // Assemble on the village side of the production building.
        const h=nearest(this.list(id,'hall',true),b)||b,dx=h.x-b.x,dy=h.y-b.y
        const f=(b.r+70)/Math.max(1,dist(h,b))
        this.send(u,{x:b.x+dx*f+(u.id*77%112)-56,y:b.y+dy*f+(u.id*97%52)-26},true)
      }
    }
    completeOrder(b,q){
      const id=b.team,t=this.teams[id]
      if(isTraining(q.type)){
        const pos=units[q.type].ship?this.anchorage(b):this.nav.closest({x:b.x+(id?1:-1)*b.r*.28,y:b.y+b.r*ASPECT+22},b)
        if(!pos)return false
        const u=this.addUnit(q.type,id,pos)
        this.prepareTrade(u,q.cost)
        t.stats.trained++
        if(this.settings.captains&&q.muster)this.countDeed(t,'replaced')
        this.earn(id,8)
        this.rallyTrainee(u,b,q)
        this.event('spawn',u,{team:id,type:q.type,unit:u.id,building:b.id})
      }else if(q.type==='age'){
        const before=this.cap(id)
        this.improve(id,()=>{
          t.age=q.age;t.choices[t.age]=q.choice
          if(this.settings.marches&&t.age===2)this.stonework(id)
        })
        if(this.settings.heritage&&this.cap(id)>before)this.housingNotice(b,before)
        t.stats.ages.push(Math.floor(this.clock))
        if(t.age===3&&q.choice===0)this.credit(t,'gold',160)
        this.earn(id,t.age===5&&q.choice===0?200:40)
        this.event('age',b,{age:t.age,team:id})
        for(const to of this.humans)this.tell(to,id===to?
          K.msg('Du erreichst die {0}!',ages[t.age].name):
          K.msg('{0} erreicht die {1}!',this.realm(id),ages[t.age].name),this.hostile(to,id)?'swords':'crown',this.visible(b,to)?b:null)
      }else if(techs[q.type]?.dwelling){
        const before=this.cap(id)
        b.floor=techs[q.type].dwelling
        this.event('built',b,{team:id,type:b.type,building:b.id})
        this.housingNotice(b,before)
      }else if(isTech(q.type)){
        const before=this.cap(id)
        this.improve(id,()=>{t.learned=[...new Set(t.learned.concat(q.type==='tools'?['basket',...Object.values(K.economies)]:[q.type]))]})
        if(q.type==='district'&&this.cap(id)>before)this.housingNotice(b,before)
        this.earn(id,18)
        this.tell(id,K.msg('{0} erforscht',techs[q.type].name),techs[q.type].icon,b,'upgrade')
      }
      return true
    }
    barrierAt(id,p){
      return this.structures.find(o=>o.team===id&&o.hp>0&&K.isBarrier(o.type)&&dist2(o,p)<1)
    }
    adjacentBarriers(id,p){
      const at=(i,j)=>this.barrierAt(id,{x:p.x+i*K.half,y:p.y+j*K.rise})
      // Clockwise from the upper left. Opposite entries are collinear.
      return [at(-1,-1),at(1,-1),at(1,1),at(-1,1)]
    }
    gatePosition(id,type,p,axis=0){
      const spec=buildings[type],old=this.barrierAt(id,p)
      if(old){
        if(!old.done)return {error:K.t('Warte, bis dieses Mauerstück fertig ist.')}
        if(spec.gateFor===old.type||spec.upgradeFrom===old.type)return {axis:old.axis||0}
        return {error:K.reason('Hier passt kein {0} hin.',spec.name)}
      }
      const sides=this.adjacentBarriers(id,p)
      const matches=b=>b?.done&&b.type===spec.gateFor
      for(const dir of [axis,1-axis]){
        const a=sides[dir],b=sides[dir+2]
        if(matches(a)&&matches(b))return {axis:dir,wallRun:a.wallRun===b.wallRun?a.wallRun:0}
      }
      // Horizontal and vertical strokes zigzag on the isometric grid.
      for(let i=0;i<4;i++){
        const a=sides[i],b=sides[(i+1)%4]
        if(!matches(a)||!matches(b)||!a.wallRun||a.wallRun!==b.wallRun)continue
        const opposite={x:a.x+b.x-p.x,y:a.y+b.y-p.y}
        if(!this.barrierAt(id,opposite))return {axis,wallRun:a.wallRun}
      }
      return {error:K.reason('{0} auf eine eigene {1} oder in eine Lücke setzen.',spec.name,buildings[spec.gateFor].name)}
    }
    canBuild(id,type,p,inLine=false,starting=false,draft=false){
      const spec=this.buildSpec(id,type),t=this.teams[id]
      const restriction=this.restricted(id,type)
      if(restriction)return restriction
      if(!spec?.cost||spec.living&&!this.valley||spec.edition&&!(this.settings.edition>=spec.edition))return K.t('Kein Bauplan verfügbar.')
      if(this.structures.length>=6400)return K.t('Die Baugrenze dieser Karte ist erreicht.')
      if(!draft&&!starting&&spec.age>t.age){
        if(spec.upgradeFrom)return K.reason('{0} ab der {1}. Jetzt kannst du {2} bauen.',
          spec.name,ages[spec.age].name,type==='wall'?'eine Holzmauer':'ein Holztor')
        return K.reason('Verfügbar ab der {0}.',ages[spec.age].name)
      }
      if(type==='trestle'&&!['river','coast'].includes(this.map))return K.t('Baubare Brücken gibt es in Kronenfurt und an der Bernsteinküste.')
      if(type==='dock'&&!this.sea)return K.t('Wähle eine Karte mit schiffbarem Wasser für Häfen.')
      if(spec.nation!=null&&this.list(id,type).length)return K.reason('{0} gibt es nur einmal pro Reich.',spec.name)
      if(type==='wonder'&&this.list(id,type).length)return K.t('Du besitzt bereits einen Sternenpalast.')
      if(!draft&&spec.needs&&!this.learned(id,spec.needs))return K.reason('Erforsche zuerst {0}.',techs[spec.needs].name)
      if(!draft&&spec.requires&&!this.has(id,spec.requires))return K.reason('Baue zuerst eine {0}.',buildings[spec.requires].name)
      if(!draft&&!this.people(id,'villager').length)return K.t('Bilde zuerst einen Siedler aus.')
      const msg=starting||draft?'':this.paying(id,spec.cost)
      if(!msg&&!draft&&!starting&&K.isPlot(type)&&t.layout?.active&&this.planWood(id,type)+.00001<spec.cost.wood)
        return K.t('Holz ist für den Bauplan reserviert.')
      if(msg||!p)return msg
      if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return K.t('Ungültiger Bauplatz.')
      const site={...this.siteAt(type,p),r:spec.r,type}
      const corners=K.corners(site,spec.tiles)
      if(type==='trestle'&&Math.abs(p.x-site.x)>Math.min(165,site.span)+28)return K.t('Wähle einen schmalen Flussabschnitt.')
      if(!starting&&!this.charted(site,id))return this.settings.marches?K.t('Erkunde zuerst diesen Bauplatz.'):K.t('Der Platz liegt ausser Sichtweite.')
      if(this.valley?.sanctuaries?.some(p=>K.edge(site,p)<K.ruinRadius))return K.t('Halte den Kreis um die Ruine frei.')
      if(this.valley?.hill&&K.edge(site,this.valley.hill)<92)return K.t('Halte den Sonnenhügel frei.')
      if(corners.some(({x,y})=>!this.terrain.inside(x,y,12)))return K.t('Zu nah am Kartenrand.')
      if(!this.settings.marches&&!starting&&!draft&&type!=='dock'&&!this.structures.some(o=>o.team===id&&o.done&&dist2(o,site)<(this.settings.expanse?765:660)**2)&&
         !this.people(id,'villager').some(u=>dist2(u,site)<365**2))return K.t('Schicke zuerst einen Siedler in die Nähe.')
      const {wet,bridges,riverX}=this.terrain
      if(type==='trestle')return this.bridgeError(site,p)
      if(type==='dock'){
        const error=this.shoreTest(site)
        if(error)return error
      }else if(this.settings.bankWalls&&spec.line){
        if(K.wallFooting(this.terrain,site,corners))return K.t('Halte Gewässer und Brücken frei.')
      }else for(let i=0;i<4;i++){
        const a=corners[i],b=corners[(i+1)%4]
        for(let j=0;j<spec.tiles*2;j++){
          const f=j/(spec.tiles*2),x=a.x+(b.x-a.x)*f,y=a.y+(b.y-a.y)*f
          if(wet(x,y,12)||bridges.some(by=>Math.abs(y-by)<35&&Math.abs(x-riverX(by))<158))return K.t('Halte Gewässer und Brücken frei.')
        }
      }
      if(spec.gateFor&&!inLine){
        const position=this.gatePosition(id,type,site)
        if(position.error)return position.error
      }
      for(const o of this.structures){
        if(o.hp<=0)continue
        if(o.type==='trestle'){if(this.blocksSpan(o,site))return K.t('Halte die Brücke frei.');continue}
        if(!K.overlaps(type,site,o))continue
        if(type==='paving'&&o.type==='road'&&o.team===id&&o.done)continue
        const replaces=spec.gateFor===o.type||spec.upgradeFrom===o.type||
          (inLine&&type==='gate'&&o.type==='palisade')
        if(replaces&&o.team===id&&o.done&&dist2(o,site)<1)continue
        return K.t('Bauplatz belegt.')
      }
      // Upgrading an existing fence doesn't consume a new lot. A recently
      // hunted animal beside it must not prevent reinforcing that same tile.
      const upgrade=this.settings.frontier&&K.isBarrier(type)&&this.barrierAt(id,site)
      if(this.nodes.some(n=>n.amount>0&&!((upgrade||this.settings.heritage)&&K.beast(n))&&(!K.wild(n.type)||n.claimed)&&Math.abs(n.x-site.x)<spec.tiles*28+55&&K.edge(site,n)<n.r+4)||
         this.relics.some(r=>!r.temple&&!r.carrier&&K.edge(site,r)<r.r+5)||this.posts.some(n=>K.edge(site,n)<n.r+8)||
         this.decor.some(o=>o.solid&&K.edge(site,o)<o.w*.35+4))return K.t('Bauplatz belegt.')
      if(this.units.some(u=>u.team!==id&&K.edge(site,u)<u.r+4))return this.settings.marches&&!this.visible(site,id)?K.t('Bauplatz belegt.'):K.t('Eine andere Einheit steht im Weg.')
      if(this.settings.shores&&type==='dock'&&!starting&&!draft&&!this.dockBuilders(id,site).length)
        return K.t('Kein Weg zum Hafen. Wähle ein erreichbares Ufer.')
      return ''
    }
    wallPlan(id,type,start,end,withGate=false,ring=false){
      if(buildings[type]?.track)return this.roadPlan(id,type,start,end)
      // Preview, price and execution use the same material for every tile.
      const plan=this.settings.heritage?this.fortLine(id,type,start,end,ring):{path:K.wallLine(start,end)}
      const {path}=plan,tiles=[],cost={},spec=buildings[type]
      const limit=this.settings.marches?192:64
      let error=plan.error||(!plan.ring&&path.length>limit?K.reason('Maximal {0} Segmente auf einmal.',limit):'')
      if(withGate&&path.length<3)error=K.t('Ziehe für ein Tor eine Mauer von mindestens drei Feldern.')
      const middle=!withGate?-1:this.settings.heritage?K.gateIndex(path):Math.floor(path.length/2)
      for(const [i,p] of path.entries()){
        if(this.settings.shores&&this.structures.some(b=>b.team===id&&b.type==='tower'&&b.hp>0&&dist2(b,p)<1)){
          if(i===middle)error||=K.t('Hier steht ein Wachturm. Verschiebe das Tor um ein Feld.')
          continue
        }
        const old=this.barrierAt(id,p)
        const required=i===middle?spec.gateType:type
        let part=required
        if(old){
          if(!old.done){
            if(i===middle&&!K.isGate(old.type))error||=K.t('Hier ist die Mauer noch im Bau.')
            continue
          }
          if(type==='wall'&&old.type==='woodGate')part='gate'
          else if(i===middle){
            if(K.isGate(old.type))continue
            if(old.type==='wall'&&type==='palisade'){error||=K.t('Für die Steinmauer brauchst du ein Steintor.');continue}
          }else if(old.type!==spec.upgradeFrom)continue
        }
        const near=path[i+1]||path[i-1]
        const axis=old?.axis??(near&&(near.x-p.x)*(near.y-p.y)<0?1:0)
        tiles.push({...p,type:part,axis})
        for(const [k,n] of Object.entries(buildings[part].cost))cost[k]=(cost[k]||0)+n
        if(!error)error=this.canBuild(id,part,p,true)
      }
      let occupied=''
      if(!tiles.length){
        const joined=this.settings.bankWalls&&plan.attached&&path.some(p=>
          this.nav.rim?.get(this.barrierAt(id,p)?.id)?.some(end=>end.bank&&this.charted(end,id)))
        occupied=joined?K.t('Die Mauer reicht bereits bis ans Ufer.'):K.t('Hier steht bereits eine Mauer.')
      }
      return {tiles,cost,error:error||occupied||this.paying(id,cost),...(plan.adjusted?{adjusted:true}:{}),...(plan.attached?{attached:true}:{})}
    }
    buildLine(id,type,start,end,workers=[],append=false,withGate=false,ring=false,resumeWork=false){
      if(!K.isStroke(type))return {error:K.t('Wähle eine Mauer oder eine Strasse.')}
      const {tiles,cost,error}=this.wallPlan(id,type,start,end,withGate,ring)
      return error?{error}:this.startSites(id,tiles,cost,workers,append,resumeWork)
    }
    build(id,type,p,workers=[],append=false,axis=0,resumeWork=false){
      if(!p)return {error:K.t('Wähle einen Bauplatz.')}
      const error=this.canBuild(id,type,p)
      if(error)return {error}
      const pos=this.siteAt(type,p)
      const direction=K.isGate(type)?this.gatePosition(id,type,pos,axis):{axis}
      return this.startSites(id,[{...pos,type,...direction}],this.buildSpec(id,type).cost,workers,append,resumeWork)
    }
    rebuild(){
      this.doorsteps=null
      this.nav.rebuild();this.updateWater()
      for(const n of this.fauna)if(n.amount>0&&!this.nav.free(n.x,n.y)){n.den=this.nav.closest(n,n,0);Object.assign(n,n.den)}
      for(const u of this.units)if(!this.navFor(u).free(u.x,u.y,u.team))Object.assign(u,this.navFor(u).closest(u))
    }
    toggleGate(b){
      if(!K.isGate(b?.type)||!b.done||b.hp<=0)return
      b.locked=!b.locked
      this.rebuild()
      this.begin()
    }
    // A drag is one selectable run. Independent walls touching at a corner
    // remain separate, even when a segment is converted into a gate.
    wallRun(b,done=b.done){
      return b.wallRun?this.structures.filter(o=>o.team===b.team&&o.wallRun===b.wallRun&&o.hp>0&&o.done===done):[b]
    }
    reinforcementCost(list){
      const cost={}
      let time=0
      for(const b of list){
        const spec=buildings[b.type==='palisade'?'wall':'gate']
        time+=this.settings.heritage?K.currentBuildings[b.type==='palisade'?'wall':'gate'].time:spec.time
        for(const [key,n] of Object.entries(spec.cost))cost[key]=(cost[key]||0)+n
      }
      return {cost,time}
    }
    reinforce(id,targets){
      const list=[...new Set(targets)].map(key=>this.get(key))
      if(!list.length||list.length>popMax||list.some(o=>o?.team!==id||o.hp<=0||!o.done||!['palisade','woodGate'].includes(o.type)))
        return {error:K.t('Wähle nur eigene fertige Holzmauern und Holztore.')}
      const points=[]
      for(const b of list){
        const type=b.type==='palisade'?'wall':'gate'
        const error=this.canBuild(id,type,b)
        if(error)return {error}
        points.push({x:b.x,y:b.y,type,axis:b.axis,wallRun:b.wallRun})
      }
      const {cost}=this.reinforcementCost(list),error=this.paying(id,cost)
      return error?{error}:this.startSites(id,points,cost,[],false,this.revisedOrders)
    }
    // Preview and payment use the same reachability check. Water landings,
    // wall scaffolds and individual fields have their own placement rules.
    checksBuildingCrew(type){
      return this.revisedOrders&&!K.isStroke(type)&&!K.isGate(type)&&!['farm','dock','trestle'].includes(type)
    }
    // Only a deliberate selection may redirect a farmer or a villager
    // who is fleeing, fighting, or already following a personal order.
    automaticWorker(id,point,reaches,people=this.people(id,'villager')){
      const available=people.filter(u=>!u.inside&&!u.after?.length&&!u.afterDeposit&&!this.tending(u)&&
        (!point.id||u.target!==point.id)&&(['idle','auto','gather','deliver'].includes(u.job)||
          u.job==='build'&&this.get(u.target)?.done&&!u.sites?.length&&!u.buildReturn))
      return nearest(available,point,u=>u.job==='idle'&&reaches(u))||nearest(available,point,reaches)
    }
    buildingCrew(id,points,workers){
      const first=points[0]
      const sites=points.map(p=>({...p,kind:'building',r:buildings[p.type].r}))
      const reaches=u=>!u.inside&&sites.every(b=>this.nav.canWork(u,b,K.travelReach(this.serviceRadius(b))))
      if(workers.length){
        const chosen=workers.filter(reaches)
        return chosen.length?{chosen}:{error:K.t('Kein Weg zur Baustelle. Prüfe den Zugang.')}
      }
      const worker=this.automaticWorker(id,first,reaches)
      return worker?{chosen:[worker]}:{error:K.t('Kein freier Siedler erreicht die Baustelle.')}
    }
    startSites(id,points,cost,workers,append,resumeWork=false,individual=false){
      if(this.valley){
        if(this.structures.length+points.length>6480)return {error:K.t('Die Baugrenze dieser Karte ist erreicht.')}
      }
      let chosen=workers.filter(u=>u.team===id&&u.hp>0&&u.type==='villager')
      const p=points[0],pier=this.settings.shores&&p.type==='dock'
      if(resumeWork&&!individual&&this.humans.includes(id)&&this.checksBuildingCrew(p.type)){
        const crew=this.buildingCrew(id,points,chosen)
        if(crew.error)return crew
        chosen=crew.chosen
      }
      if(pier&&chosen.length){
        chosen=this.dockBuilders(id,p,chosen)
        if(!chosen.length)return {error:K.t('Kein ausgewählter Siedler erreicht dieses Ufer.')}
      }
      if(!chosen.length){
        const people=pier?this.dockBuilders(id,p):this.people(id,'villager')
        const automatic=this.revisedOrders&&resumeWork&&this.humans.includes(id)
        const worker=automatic?this.automaticWorker(id,p,()=>true,people):
          nearest(people,p,u=>u.job==='idle')||nearest(people,p,u=>u.job!=='build'&&u.job!=='repair')
        if(!worker)return {error:automatic?K.t('Kein freier Siedler erreicht die Baustelle.'):K.t('Alle Siedler bauen bereits.')}
        chosen.push(worker)
      }
      allCosts(this.teams[id],cost,-1)
      if(this.valley)this.valley.ruins=this.valley.ruins.filter(o=>!points.some(p=>K.overlaps(p.type,p,o)))
      const wallRun=points.length>1?this.nextId:0
      const sites=points.map(p=>{
        const old=p.type==='paving'?this.roads.get(K.tileAt(p)):K.isBarrier(p.type)&&this.barrierAt(id,p)
        const b=this.addBuilding(p.type,id,p)
        b.axis=p.axis||0
        if(K.isBarrier(p.type))b.wallRun=p.wallRun||wallRun||old?.wallRun||b.id
        if(K.isGate(b.type))b.paid=buildings[b.type].cost
        if(b.type==='hall')b.paid=cost
        if(old){
          b.previous={type:old.type,hp:old.hp,axis:old.axis,locked:!!old.locked,wallRun:old.wallRun}
          if(K.isGate(old.type))b.locked=!!old.locked
          this.structures.splice(this.structures.indexOf(old),1);this.byId.delete(old.id)
        }
        return b
      })
      this.rebuild()
      if(this.settings.heritage)this.clearHerd(sites)
      for(const [i,u] of chosen.entries()){
        const assigned=individual?[sites[i]]:sites
        if(append&&u.job==='build')u.sites.push(...assigned.map(s=>s.id))
        else{
          delete u.after
          this.construct(u,assigned[0],resumeWork)
          u.sites=assigned.slice(1).map(s=>s.id)
        }
      }
      this.begin()
      return {b:sites[0],sites,builders:chosen.map(u=>u.id)}
    }
    nearbySite(u,last){
      // Explicit chains and Shift orders are handled first by nextSite.
      // A short route matters more than proximity across water or a wall.
      const candidates=[],area=u.buildArea||last
      let counts
      for(const b of this.structures){
        if(b.done||b.hp<=0||b.team!==u.team||b===last||dist2(b,area)>410**2||K.edge(b,u)>365)continue
        // A farmer finishes their own plot. Passing builders must never
        // claim that field before its intended farmer arrives.
        if(u.buildArea&&b.type==='farm')continue
        if(!counts){
          counts=new Map()
          for(const v of this.units)if(v.hp>0&&v.team===u.team&&v.job==='build')
            counts.set(v.target,(counts.get(v.target)||0)+1)
        }
        const builders=counts.get(b.id)||0
        if(builders>=4)continue
        candidates.push({b,gap:K.edge(b,u),builders})
      }
      candidates.sort((a,b)=>Number(!!a.builders)-Number(!!b.builders)||a.gap-b.gap||a.b.id-b.b.id)
      for(const {b,gap} of candidates){
        if(gap<=21)return b
        const face=this.nav.workFace(u,b)
        const reach=this.settings.bankWalls&&K.isBarrier(b.type)?K.travelReach(this.serviceRadius(b)):b.r+21
        const path=this.nav.route(u,face,reach)
        if(!path.length)continue
        let distance=0,previous=u
        for(const step of path){distance+=dist(previous,step);previous=step}
        if(distance<=440)return b
      }
    }
    nextSite(u,last){
      const rest=u.sites
      while(rest?.length){
        const next=this.get(rest.shift())
        if(!next||next.hp<=0||next.done||next.team!==u.team)continue
        if(u.buildArea)u.buildArea={x:next.x,y:next.y}
        this.construct(u,next);u.sites=rest
        return
      }
      if(u.after?.length){this.setJob(u,'idle');return}
      // Only an explicitly ordered site moves the centre of the work area.
      // Helping must not draw a crew across the whole map by successive hops.
      if(u.buildArea&&last?.done&&last.hp>0&&last.team===u.team){
        if(last.type==='farm'){
          if(this.harvest(u,last))return
        }else{
          const next=this.nearbySite(u,last)
          if(next){this.construct(u,next);return}
        }
      }
      if(u.buildReturn){
        if(u.buildReturn.job==='care')this.scheduleCare(u,u.buildReturn)
        else this.seek(u,0,u.buildReturn)
        return
      }
      if(!u.buildArea&&this.settings.housing&&u.job==='build'&&last?.done&&last.hp>0){
        const next=this.nearbySite(u,last)
        if(next){this.construct(u,next);return}
      }
      if(last?.planLot&&this.teams[u.team].layout?.active&&this.teams[u.team].layout.items.length){this.setJob(u,'idle');return}
      if(last?.type==='farm'&&last.done&&!this.farmer(last)){this.harvest(u,last);return}
      if(last?.done&&['mill','lumber','mine'].includes(last.type)){
        const source=nearest(this.nodes,last,n=>!n.leader&&n.amount>0&&buildings[last.type].accept.includes(goods[n.type])&&this.visible(n,u.team),420)
        if(source){this.harvest(u,source);return}
      }
      this.setJob(u,u.carry?'deliver':'auto')
    }
    cancellationPlan(id,targets){
      const list=[...new Set(targets)].map(key=>this.get(key))
      if(!list.length||list.length>popMax||list.some(b=>b?.kind!=='building'||b.team!==id||b.done||b.hp<=0))
        return {error:K.t('Die Auswahl hat sich geändert. Wähle die offenen Baustellen erneut.')}
      const refund={}
      for(const b of list){
        // Older version 2 saves paid only wood for an unfinished gate.
        const cost=b.paid||(b.type==='gate'?{wood:35}:buildings[b.type].cost)
        for(const [key,n] of Object.entries(cost))refund[key]=(refund[key]||0)+n
      }
      for(const key in refund)refund[key]=Math.round(refund[key]*9)/10
      return {list,refund,restored:list.filter(b=>b.previous).length}
    }
    cancelSite(b){
      if(b)return this.cancelSites(b.team,[b.id])
    }
    cancelSites(id,targets){
      const plan=this.cancellationPlan(id,targets)
      if(plan.error)return plan
      allCosts(this.teams[id],plan.refund)
      for(const b of plan.list){
        if(b.previous)Object.assign(this.addBuilding(b.previous.type,id,b,true),b.previous)
        b.cancelled=true;b.hp=0
      }
      this.cleanup()
      const removed=new Set(targets)
      for(const u of this.people(id,'villager')){
        if(u.sites?.length)u.sites=u.sites.filter(key=>!removed.has(key))
        if(u.job==='build'&&removed.has(u.target))this.nextSite(u)
      }
      this.vision?.update()
      return {count:plan.list.length}
    }
    demolitionPlan(id,targets){
      // Check the entire selection before removing or refunding anything.
      const list=[...new Set(targets)].map(key=>this.get(key))
      if(!list.length||list.length>popMax||list.some(b=>b?.kind!=='building'||b.team!==id||b.hp<=0))
        return {error:K.t('Wähle nur eigene Gebäude aus.')}
      if(list.some(b=>b.type==='hall'&&b.id===this.teams[id].home))return {error:K.t('Das Dorfzentrum ist geschützt. Unter «Menü» kannst du aufgeben.')}
      if(list.some(b=>!b.done))return {error:K.t('Wähle die Baustelle einzeln und brich den Bau ab.')}
      const removing=new Set(list)
      const capacity=Math.min(this.limit,this.capacity(id,removing))
      const refund={}
      let orders=0,residents=0,training=0
      for(const b of list){
        residents+=b.garrison?.length||0
        for(const item of b.queue){
          orders++
          if(isTraining(item.type))training++
          for(const [key,n] of Object.entries(item.cost))refund[key]=(refund[key]||0)+n
        }
      }
      return {list,capacity,occupied:this.pop(id)+this.reserved(id)-training,refund,orders,residents}
    }
    demolish(id,targets){
      const plan=this.demolitionPlan(id,targets)
      if(plan.error)return plan
      const {list,refund}=plan,removed=new Set(targets)
      allCosts(this.teams[id],refund)
      for(const b of list){
        b.queue.length=0;b.dismantled=true;b.hp=0
      }
      this.cleanup()
      for(const b of this.structures)if(removed.has(b.rally?.target))b.rally=null
      for(const u of this.units){
        if(u.job==='trade'&&(removed.has(u.origin)||removed.has(u.target))){
          this.tradeRoute(u,this.get(u.target),this.get(u.origin))
        }
        if(u.team!==id)continue
        if(removed.has(u.drop)){u.drop=0;u.dropFailed=false;this.clearPath(u)}
        if(!removed.has(u.target))continue
        if(u.job==='repair')this.nextSite(u)
        else if(u.job==='shelter'){this.setJob(u,'idle');delete u.previousJob}
        else if(u.job==='gather'||u.job==='deliver')this.setJob(u,u.carry?'deliver':'auto')
      }
      this.vision?.update()
      const message=list.length===1?K.msg('{0} abgerissen.',buildings[list[0].type].name):
        K.msg('{0} Gebäude abgerissen.',list.length)
      this.tell(id,message,'hammer',list[0])
      this.begin()
      return {count:list.length}
    }
    clearPath(u){
      u.path=[];u.repath=0;u.pathEnd=null;delete u.shortLeg;delete u.routeWait
    }
    setJob(u,job,target=0){
      if(u.buildArea&&job!=='build')delete u.buildArea
      if(u.buildReturn&&job!=='build'&&!(this.revisedOrders&&job==='repair'))delete u.buildReturn
      if(u.mending)delete u.mending
      if(u.rejoining)delete u.rejoining
      if(u.shuttle)delete u.shuttle
      if(u.waitBoat)delete u.waitBoat
      if(u.operation)delete u.operation
      if(u.pursuit)delete u.pursuit
      if(u.siegeLead)delete u.siegeLead
      if(u.waitForSiege!=null)delete u.waitForSiege
      if(u.flankStep)delete u.flankStep
      if(u.counter)delete u.counter
      if(u.watch)delete u.watch
      if(u.avoided&&job!=='idle')delete u.avoided
      if(u.lastAction)delete u.lastAction
      if(u.rearguard)delete u.rearguard
      if(u.rescue)delete u.rescue
      if(u.trip&&job!=='trade'&&job!=='sailTrade')this.interruptTrade(u)
      if(u.afterDeposit&&job!=='deliver')delete u.afterDeposit
      if(u.evacuated&&job!=='inside')delete u.evacuated
      // A manual order supersedes any interrupted trade route.
      if(u.channel)delete u.channel
      if(job!=='idle'&&job!=='attack')delete u.duty
      delete u.transit
      delete u.convoy
      if(job==='idle'&&u.stance==='defensive'&&!u.returning)u.anchor={x:u.x,y:u.y}
      if(u.searchFor)delete u.searchFor
      if(u.marchPace)delete u.marchPace
      if(u.waitingForMarket)delete u.waitingForMarket
      if(u.waitingForChapel)delete u.waitingForChapel
      if(u.job==='shelter'&&job!=='inside'){delete u.alarm;delete u.previousJob}
      if(u.flock)this.releaseFlock(u)
      u.sites=[];u.drop=0;u.dropFailed=false;u.checkBarrier=false;u.breach=0;u.follow=0;u.job=job;u.target=target;u.focus=0;u.order=null;u.timer=0;u.guard=u.stance==='stand'
      this.clearPath(u)
    }
    send(u,point,fight=false){
      this.setJob(u,fight?'march':'walk')
      u.order={x:clamp(point.x,12,this.W-12),y:clamp(point.y,10,this.H-10)}
    }
    construct(u,b,resumeWork=false,assist=false){
      if(u.type!=='villager'||u.team!==b.team||b.hp<=0)return
      if(b.kind!=='building'&&!this.mechanic(b,u.team))return
      // Both placing a new site and helping at an existing one can interrupt
      // work. Keep one return point per builder, not one per building.
      const repairing=b.done||b.kind==='unit'
      if(resumeWork&&(!repairing||this.revisedOrders)&&!u.buildReturn){
        const post=u.job==='care'?u.order:u.afterDeposit?.job==='care'?u.afterDeposit.order:null
        if(post)u.buildReturn={job:'care',x:post.x,y:post.y}
        else if(u.afterDeposit?.buildReturn)u.buildReturn=u.afterDeposit.buildReturn
        else if(['gather','deliver','awaitSeed'].includes(u.job)){
          const n=this.get(u.target)
          if(n)u.buildReturn={job:u.job,target:n.id,x:n.x,y:n.y}
        }
      }
      this.setJob(u,repairing?'repair':'build',b.id)
      if(assist&&u.job==='build')u.buildArea={x:b.x,y:b.y}
    }
    attack(u,obj){
      if(!this.hostile(u.team,obj.team)||obj.hp<=0)return
      if(!units[u.type].attack){
        if(u.type==='healer')this.send(u,obj,true)
        return
      }
      this.setJob(u,'attack',obj.id)
      if(this.settings.strategy&&K.canFight(u)){
        // A direct attack is an explicit decision to leave a holding post.
        // Passive units obey just this target, then resume their stance.
        if(u.stance==='stand'){u.stance='aggressive';u.guard=false}
        u.pursuit={x:obj.x,y:obj.y}
        u.scan=0
      }
    }
    hold(u){
      u.stance='stand';this.setJob(u,'idle')
      u.guard=true
    }
    farmer(n,except=null){
      return this.units.find(u=>u!==except&&u.type==='villager'&&u.target===n.id&&(u.job==='gather'||u.job==='deliver'))
    }
    source(n,id){
      return n&&((n.kind==='node'&&n.amount>0&&!n.leader)||(n.type==='farm'&&n.team===id&&n.done&&n.hp>0&&n.amount>0))
    }
    harvest(u,n){
      if(n&&this.teams[u.team]?.savedTrees?.includes(n.id))return false
      if(n?.kind==='shoal'&&this.settings.edition>=99)return this.angleFromBank(u,n)
      if(u.type!=='villager'||!this.source(n,u.team))return false
      if(n.type==='farm'&&this.farmer(n,u))return false
      u.pref=goods[n.type]
      this.setJob(u,u.carry>0&&u.cargo!==u.pref?'deliver':'gather',n.id)
      return true
    }
    accepts(b,key,id){return b&&b.done&&b.hp>0&&b.team===id&&buildings[b.type].accept?.includes(key)}
    dropOff(u,exclude=0){
      if(this.valley)return this.bestStore(u,exclude)
      return nearest(this.structures,u,b=>this.accepts(b,u.cargo,u.team)&&b.id!==exclude)
    }
    suggest(id){
      const counts={wood:0,food:0,stone:0,gold:0},stock=this.teams[id].resources
      for(const u of this.people(id,'villager'))if(u.pref)counts[u.pref]++
      const weights={food:.36,wood:.3,gold:.22,stone:.12}
      return resources.map(k=>[k,(counts[k]+.3+Math.min(stock[k],800)/800)/weights[k]]).sort((a,b)=>a[1]-b[1])[0][0]
    }
    seek(u,except=0,post=null){
      const id=u.team,key=u.pref||this.suggest(id)
      // Remember more than just the last obstruction. A pair of trees
      // beyond a closed wall must not cause two full path searches per tick.
      // Unassigned villagers avoid gathering near a visible boar. An
      // explicit order can still take them into its range to hunt it.
      const danger=this.settings.housing?this.fauna.filter(a=>a.type==='boar'&&!a.claimed&&a.amount>0&&this.visible(a,id)):[]
      // Automatic work after construction must not lure a builder into
      // a known firing arc. Direct player orders still take precedence.
      const defences=this.settings.shores?this.structures.filter(b=>b.hp>0&&b.done&&buildings[b.type].attack&&
        this.hostile(id,b.team)&&this.visible(b,id)&&(post||dist2(b,u)<1800**2))
        .map(b=>({x:b.x,y:b.y,r2:(this.stats(b).range+75)**2})):[]
      const safe=n=>n.id!==except&&!this.teams[id].savedTrees?.includes(n.id)&&!(u.blocked?.[n.id]>this.clock)&&!danger.some(a=>dist2(n,a)<158**2)&&
        !defences.some(b=>dist2(n,b)<b.r2)
      const allowed=n=>safe(n)&&(!this.settings.marches||this.nav.canWork(u,n))
      // Use the old workplace even when another source is closer to the
      // building. Do not evict a new farmer or walk through a closed gate.
      const find=(k,from=u,r=1270)=>nearest(this.nodes,from,n=>goods[n.type]===k&&!n.leader&&n.amount>0&&this.visible(n,id)&&allowed(n),r)
      if(post){
        const old=this.get(post.target)
        const resume=n=>{
          if(!n||!this.harvest(u,n))return false
          if(post.job==='deliver'&&u.carry&&u.job==='gather')this.setJob(u,'deliver',n.id)
          return true
        }
        if(old&&(old.kind==='shoal'?safe(old):allowed(old))){
          if(resume(old))return
          if(old.type==='farm'&&old.team===id&&old.hp>0&&!old.amount&&this.teams[id].autoSeed&&this.has(id,'mill')&&!this.farmer(old,u)){
            this.setJob(u,u.carry?'deliver':'awaitSeed',old.id)
            return
          }
        }
        const field=key==='food'&&nearest(this.structures,post,b=>b.type==='farm'&&this.source(b,id)&&!this.farmer(b,u)&&allowed(b),260)
        if(resume(field||find(key,post,360)))return
      }
      let n=find(key)
      if(key==='food'){
        const farm=nearest(this.structures,u,b=>b.type==='farm'&&this.source(b,id)&&allowed(b)&&!this.farmer(b,u),560)
        if(farm&&(!n||dist(u,n)>230||this.settings.marches&&dist(u,farm)+45<dist(u,n)))n=farm
      }
      if(!n)n=find('wood')||find('food')||find('gold')||find('stone')
      if(n)this.harvest(u,n)
      else this.setJob(u,u.carry?'deliver':'idle')
    }
    // Shift queues finite orders. Gathering finishes when a source runs
    // out or, for a permanent field, after the next delivery.
    canDefer(u,order){
      const booked=this.settings.strategy&&u.job==='embark'&&this.get(u.target)?.shuttle&&
        ['move','march','attack'].includes(order.action)
      return booked||['walk','march','attack','repair','build','gather','deliver','herd'].includes(u.job)
    }
    defer(u,order,append){
      if(!append)delete u.after
      if(!append||!this.canDefer(u,order))return false
      u.after??=[]
      if(u.after.length<32)u.after.push(order)
      return true
    }
    continueOrders(u){
      while(u.after?.length){
        const q=u.after.shift(),o=this.get(q.target)
        if(this.settings.strategy&&this.terrain.regions&&this.continuePassage(u,q,q.action==='attack'?o:null)){
          if(u.job!=='idle')return
          continue
        }
        if(q.action==='move'||q.action==='march'){
          this.send(u,q.point,q.action==='march')
          if(q.convoy)u.convoy=q.convoy
        }
        else if(q.action==='harvest')this.harvest(u,o)
        else if(q.action==='construct'&&o&&(!o.done||o.hp<this.stats(o).max))this.construct(u,o,q.assist,q.assist)
        else if(q.action==='attack'&&o&&this.visible(o,u.team))this.attack(u,o)
        if(u.job!=='idle')return
      }
    }
    moveGroup(group,p,fight=true,append=false){
      if(!group.length)return
      if(group.some(u=>u.formation))return this.squadMove(group,p,fight,append)
      const cols=Math.ceil(Math.sqrt(group.length*1.32)),rows=Math.ceil(group.length/cols)
      const convoy=group.length>=28?{x:p.x,y:p.y}:null
      const ordered=group.slice().sort((a,b)=>a.y-b.y)
      for(let j=0;j<rows;j++){
        const row=ordered.slice(j*cols,(j+1)*cols).sort((a,b)=>a.x-b.x)
        row.forEach((u,i)=>{
          const point={x:p.x+(i-(row.length-1)/2)*32,y:p.y+(j-(rows-1)/2)*23}
          const fightNow=fight&&u.type!=='villager'
          const order={action:fightNow?'march':'move',point}
          if(convoy&&!K.sailing(u))order.convoy=convoy
          if(!this.defer(u,order,append)){
            this.send(u,point,fightNow)
            if(order.convoy)u.convoy=convoy
          }
        })
      }
      if(fight){
        const escort=group.find(u=>['guard','knight','archer','scout'].includes(u.type))
        if(escort)for(const u of group)if(u.type==='healer'&&!u.after?.length)u.follow=escort.id
      }
      this.begin()
    }
    // Return 1 in reach, 0 while travelling and -1 if no route exists.
    approach(u,target,reach,speed=units[u.type]?.speed){
      if(target===u.order&&u.transit?.length){
        // A fight can carry the front rank past its crossing. Do not
        // drag it back to the entry point after the last opponent falls.
        if(this.settings.strategy){
          const exit=u.transit[u.transit.length-1]
          if((u.x-exit.x)*(target.x-exit.x)+(u.y-exit.y)*(target.y-exit.y)/(ASPECT*ASPECT)>=0){
            delete u.transit;this.clearPath(u)
            return this.approach(u,target,reach,speed)
          }
          if(this.gatePace?.size)speed*=this.gatePace.get(u)??1
        }
        const step=this.approach(u,u.transit[0],5,speed)
        if(step===1)u.transit.shift()
        if(step<0||!u.transit.length)delete u.transit
        return 0
      }
      const d=distance(u,target)
      if(d<=reach){this.clearPath(u);return 1}
      if(target===u.order&&this.gatePace?.size)speed*=this.gatePace.get(u)??1
      if(u.siegeLead&&target===u.order&&!u.focus&&!u.breach){
        const lead=this.get(u.siegeLead)
        if(!lead||lead.team!==u.team||lead.hp<=0||lead.inside||!lead.order||dist2(lead.order,target)>490**2){
          delete u.siegeLead;delete u.waitForSiege
        }else{
          const gap=dist(lead,target)-d
          if(gap>125&&lead.job==='march'&&!lead.focus&&!lead.breach){
            // Stop waiting if the siege train cannot close the distance.
            // Reset the grace period whenever it genuinely catches up.
            if(gap>182){
              u.waitForSiege??=this.clock+6
              if(this.clock<u.waitForSiege)return 0
              delete u.siegeLead;delete u.waitForSiege
            }else{
              delete u.waitForSiege
              speed=Math.min(speed,units[lead.type].speed*.68)
            }
          }else delete u.waitForSiege
        }
      }
      if(u.marchPace&&target===u.order&&(u.formation==='circle'||u.job==='march'&&d>535))speed=Math.min(speed,u.marchPace)
      const nav=this.navFor(u)
      if(!u.path.length||u.revision!==nav.revision||
         (u.repath<=0&&u.pathEnd&&dist2(target,u.pathEnd)>400)){
        const route=this.planJourney(u,target,reach)
        if(!route)return 0
        u.path=route
        u.repath=.42;u.revision=nav.revision
        u.pathEnd={x:target.x,y:target.y}
        if(!u.path.length)return -1
      }
      // A bend is a guide, not a rendezvous. Once the next segment is
      // clear, neighbours needn't all stand on the same point at a bridge.
      while(u.path.length>1&&dist2(u,u.path[0])<1024&&nav.clearLine(u,u.path[1]))u.path.shift()
      const next=u.path[0],delta=dist(u,next)
      let len=speed*STEP*(this.settings.dynasty?this.paceFactor(u):1)*(this.valley?this.groundFactor(u,next):1)
      const rendezvous=u.operation?.arrival
      if(rendezvous>this.tick&&!u.focus&&!u.breach&&(target===u.order||target===u.transit?.[0])){
        // Regulate a mixed column in world distance. Only slow down. The
        // ordinary speed limit, obstacle handling and combat take precedence.
        let remaining=delta
        for(let j=1;j<u.path.length;j++)remaining+=dist(u.path[j-1],u.path[j])
        const tail=u.path.at(-1)
        if(u.operation.waypoint)remaining+=dist(tail,u.operation)-15
        else remaining+=dist(u,u.operation)-dist(u,u.order)
        len=Math.min(len,Math.max(.18,(remaining-82)/(rendezvous-this.tick)))
      }
      if(Math.abs(next.x-u.x)>1)u.facing=Math.sign(next.x-u.x)
      if(delta<=len){
        if(this.settings.marches&&!nav.canStep(u,next.x,next.y)){this.clearPath(u);return 0}
        u.x=next.x;u.y=next.y;u.path.shift()
        if(!u.path.length&&u.shortLeg){delete u.shortLeg;return 0}
        if(!u.path.length&&reach<=5){
          // A distant, unseen fortification was blocking our route. Once
          // we have sight of it, reconsider the way forward.
          if(u.job==='march'&&u.checkBarrier){u.checkBarrier=false;return 0}
          return 1
        }
      }else{
        const x=u.x+(next.x-u.x)*len/delta,y=u.y+(next.y-u.y)*len/delta
        if(nav.canStep(u,x,y)){u.x=x;u.y=y}
        else{this.clearPath(u);return 0}
      }
      u.stride+=len;u.walking=true
      // Complete the interaction before other units push the traveller back
      // out of range at a busy gate, harbour or storehouse.
      if(this.settings.dynasty&&reach>5&&!u.path.length&&distance(u,target)<=reach)return 1
      return 0
    }
    work(u){
      const id=u.team,t=this.teams[id]
      if(u.job==='care'){this.maintain(u);return}
      if(u.job==='auto'){this.seek(u);return}
      if(u.job==='awaitSeed'){
        const field=this.get(u.target)
        if(!field||!t.autoSeed||!this.has(id,'mill'))this.setJob(u,'idle')
        else if(field.amount&&!this.harvest(u,field))this.setJob(u,'idle')
        return
      }
      if(u.job==='deliver'){
        if(!u.carry){if(u.after?.length)this.setJob(u,'idle');else this.seek(u);return}
        let home=this.get(u.drop)
        if(!this.accepts(home,u.cargo,id)||this.valley&&!u.dropFailed&&u.storeRevision!==this.nav.revision){
          home=this.dropOff(u)
          if(this.valley)u.storeRevision=this.nav.revision
        }
        if(!home)return
        if(home.id!==u.drop){this.clearPath(u);u.drop=home.id}
        const state=this.approach(u,home,home.r+20)
        if(state<0){
          const alternative=this.dropOff(u,home.id)
          if(!alternative||u.dropFailed){
            this.tell(id,K.t('Kein Weg zum Lager. Prüfe die Tore.'),'flag',u)
            this.setJob(u,'idle');return
          }
          u.dropFailed=true;u.drop=alternative.id;this.clearPath(u);return
        }
        if(!state)return
        u.dropFailed=false
        if(u.carry>0){
          this.credit(t,u.cargo,u.carry);this.guildPayment(t,u.cargo,u.carry);t.stats.gathered+=u.carry
          this.earn(id,u.carry*.018)
          this.event('deposit',u,{team:id,amount:u.carry,key:u.cargo,unit:u.id,building:home.id})
        }
        u.carry=0;u.cargo=''
        if(u.afterDeposit){u.previousJob=u.afterDeposit;this.returnFromShelter(u);return}
        const prev=this.get(u.target)
        if(u.after?.length&&(!this.source(prev,id)||prev.type==='farm'))this.setJob(u,'idle')
        else if(prev?.type==='farm'&&!prev.amount)this.setJob(u,t.autoSeed?'awaitSeed':'idle',prev.id)
        else if(!this.harvest(u,prev))this.seek(u)
        return
      }
      const target=this.get(u.target)
      if(u.job==='gather'){
        if(target?.kind==='shoal'&&this.settings.edition>=99)return this.shoreWork(u,target)
        if(!this.source(target,id)){
          if(u.carry)this.setJob(u,'deliver')
          else if(u.after?.length)this.setJob(u,'idle')
          else this.seek(u)
          return
        }
        const m=this.approach(u,target,target.r+18)
        if(m<0){
          u.blocked??={}
          u.blocked[target.id]=this.clock+25
          this.seek(u,target.id)
          if(u.job==='idle')this.tell(id,K.t('Kein Weg zu den Rohstoffen. Prüfe die Tore.'),'flag',u)
          return
        }
        if(!m)return
        if(u.blocked)delete u.blocked
        u.working=true;u.facing=target.x<u.x?-1:1
        const capacity=this.carryLimit(id,goods[target.type])
        if(K.beast(target)){
          this.takeGame(target,u)
          if(this.settings.frontier&&target.carvedAt!==this.clock)target.carvedAt=this.clock
        }
        u.timer+=STEP*this.gathering(id,goods[target.type])*this.farmWork(id,target)
        if(u.timer>=1.12){
          u.timer-=1.12
          const amount=Math.min(target.amount??4,4,Math.max(0,capacity-u.carry))
          u.cargo=goods[target.type]
          u.carry+=amount
          this.event('gather',u,{key:u.cargo,team:id})
          target.amount-=u.cargo==='wood'&&this.learned(id,'forest')?Math.min(amount,3):amount
          if(target.type==='farm'&&target.amount<=0){
            target.lastFarmer=u.id
            if(!t.autoSeed||t.resources.wood<K.seedCost)this.tell(id,t.autoSeed?K.t('Acker wartet auf Holz.'):K.t('Acker abgeerntet. Neue Saat kostet 45 Holz.'),'field',target)
          }else if(target.amount<=0){
            if(this.valley)this.scheduleSprout(target)
            if(target.type!=='sheep'&&!K.wild(target.type)){
              this.doorsteps=null
              if(this.settings.marches)this.checkClearing(target)
              else this.nav.resources()
            }
            this.event('empty',target,{type:target.type})
          }
          if(u.carry>=capacity||target.amount<=0)this.setJob(u,'deliver',target.id)
        }
      }else if(u.job==='build'||u.job==='repair'){
        if(!target||target.hp<=0||target.team!==id||target.kind==='unit'&&!this.mechanic(target,id)||
          ((target.done||target.kind==='unit')&&(u.job==='build'||target.hp>=this.stats(target).max))){
          if(u.mending){this.setJob(u,'idle');return}
          this.nextSite(u,target);return
        }
        const face=this.nav.workFace(u,target)
        const m=this.approach(u,face,this.serviceRadius(target))
        if(m<0){
          if(u.sites?.length)this.nextSite(u)
          else{
            this.tell(id,K.t('Kein Weg zur Baustelle. Prüfe den Zugang.'),'hammer',target)
            if(u.buildReturn)this.nextSite(u)
            else this.setJob(u,'idle')
          }
          return
        }
        if(!m)return
        u.working=true;u.facing=target.x<u.x?-1:1
        const max=this.stats(target).max
        if(target.kind==='building'&&!target.done){
          const step=STEP*this.sitePace(target)/(this.settings.heritage?K.currentBuildings:buildings)[target.type].time
          target.progress=Math.min(1,target.progress+step)
          target.hp=Math.min(max,target.hp+.87*max*step)
          if(target.progress>=1){
            const homes=this.places(target)>0?this.cap(id):null
            target.done=true;t.stats.buildings++
            if(target.ashlar){
              delete target.ashlar
              target.type=target.type==='palisade'?'wall':'gate'
              target.hp=Math.min(1,target.hp/max)*this.stats(target).max
            }
            if(this.settings.frontier&&target.type==='farm')target.sown=this.clock
            if(target.type==='hall'&&!this.home(id)){const found=t.founding;delete t.founding;this.refreshCapital(id);if(found)this.advancedVillage(id)}
            this.event('built',target,{team:id,type:target.type,building:target.id})
            this.doorsteps=null
            if(buildings[target.type].track)this.lanes=null
            if(K.isGate(target.type)||target.type==='trestle'||this.valley&&buildings[target.type].accept)this.nav.rebuild()
            if(target.type==='dock')this.reviewShipping()
            if(target.type==='chapel'&&this.settings.heritage){
              for(const pilgrim of this.people(id,'healer')){
                if(pilgrim.job!=='idle'||!pilgrim.relic||!pilgrim.waitingForChapel)continue
                if(this.revisedOrders)this.returnRelic(pilgrim,null,false)
                else this.bringRelic(pilgrim,target)
              }
            }
            if(target.type==='market'){
              for(const u of this.people(id,'trader')){
                if(u.job==='idle'&&u.waitingForMarket)this.tradeRoute(u,this.get(u.waitingForMarket),target)
              }
            }
            delete target.previous;delete target.paid
            if(!K.isStroke(target.type))this.earn(id,14)
            if(homes!=null)this.housingNotice(target,homes)
            else if(!K.isStroke(target.type)||!u.sites.length)
              this.tell(id,K.msg('{0} fertiggestellt',buildings[target.type].name),this.art(target.type,id,target),target)
            // Claim the new crop in this tick, before a job seeker can take it.
            if(target.type==='farm'&&u.buildArea&&!u.sites.length&&!u.after?.length)this.harvest(u,target)
          }
        }else{
          if(!this.repairWork(u,target,max)){
            this.tell(id,K.t('Für die Reparatur fehlt Holz.'),'wood',target)
            if(u.buildReturn)this.nextSite(u)
            else this.setJob(u,'auto')
            return
          }
        }
      }
    }
    shelterLimit(b){
      if(b.type==='dock'&&!this.settings.dynasty)return 0
      if(b.type==='hall'&&!this.settings.housing)return 8
      return (buildings[b.type]?.shelter||0)+(['hall','castle','tower'].includes(b.type)&&this.learned(b.team,'belfry')?4:0)
    }
    shelterSpace(b){
      if(!b||!b.done||b.hp<=0||!buildings[b.type]?.shelter)return 0
      const reservations=this.units.filter(u=>u.job==='shelter'&&u.target===b.id&&u.hp>0).length
      return Math.max(0,this.shelterLimit(b)-(b.garrison?.length||0)-reservations)
    }
    shelter(group,b){
      const space=this.shelterSpace(b)
      if(!space)return K.t('In diesem Gebäude ist kein Platz frei.')
      const entering=group.filter(u=>u.team===b.team&&(b.type==='dock'?u.type==='fishing'&&this.connected(u,b):!units[u.type].vehicle)&&!u.inside&&!u.relic&&
        !(u.job==='shelter'&&u.target===b.id)).sort((a,c)=>dist2(a,b)-dist2(c,b)).slice(0,space)
      if(!entering.length)return K.t('Wähle eigene Siedler oder Truppen ohne Fahrzeuge.')
      for(const u of entering){
        u.previousJob={job:u.job,target:u.target,sites:u.sites,guard:u.guard,order:u.order,after:u.after,timer:u.timer}
        if(u.buildReturn)u.previousJob.buildReturn=u.buildReturn
        if(u.buildArea)u.previousJob.buildArea=u.buildArea
        delete u.after
        this.setJob(u,'shelter',b.id)
      }
      this.begin()
      return ''
    }
    enter(u){
      const b=this.get(u.target)
      if(!b||b.hp<=0||!b.done||(b.garrison?.length||0)>=this.shelterLimit(b)){
        this.setJob(u,'idle');return
      }
      const state=this.approach(u,b,b.r+(b.type==='dock'?27:21))
      if(state<0){
        this.tell(u.team,K.t('Kein Weg zur Zuflucht.'),'flag',b)
        this.setJob(u,'idle');return
      }
      if(!state)return
      b.garrison??=[]
      this.setJob(u,'inside')
      u.inside=b.id
      b.garrison.push(u)
      this.byId.delete(u.id)
      this.entered=true
      this.event('sheltered',b,{team:u.team,unit:u.id,building:b.id})
    }
    leave(b,onlyAlarm=false,onlyWorkers=false){
      if(!b?.garrison?.length)return K.t('Hier ist niemand einquartiert.')
      const residents=b.garrison.filter(u=>(!onlyAlarm||u.alarm)&&(!onlyWorkers||u.type==='villager'||u.type==='fishing'))
      b.garrison=b.garrison.filter(u=>!residents.includes(u))
      for(const [i,u] of residents.entries()){
        const a=Math.PI/2+2.4*i,d=b.r*1.36+31
        const pos=K.sailing(u)?this.sea.closest(u,u):(this.nav.free(u.x,u.y,u.team)?{x:u.x,y:u.y}:
          this.nav.closest({x:b.x+d*K.cos(a),y:b.y+ASPECT*d*K.sin(a)},b))
        Object.assign(u,pos)
        this.byId.set(u.id,u);this.units.push(u)
        this.returnFromShelter(u)
      }
      return ''
    }
    healable(u,v){
      return v&&v.kind==='unit'&&!v.inside&&u!==v&&v.hp>0&&!units[v.type].vehicle&&this.allied(v.team,u.team)
    }
    assist(u,v){
      if(u.type!=='healer'||!this.healable(u,v))return false
      this.setJob(u,'assist',v.id)
      u.follow=v.id;this.begin()
      return true
    }
    support(u){
      if(u.job==='walk'){this.fight(u);return}
      if(u.job==='idle'&&u.relic&&u.waitingForChapel&&this.revisedOrders){
        // Changes to walls, gates or trees can reopen a route even
        // without another monastery. Never replace a manual order.
        // Stagger the check by unit. A navigation cache revision is local
        // to each client, so it must never end up in a save or a replay.
        if(this.tick%20===u.id%20){
          const chapel=this.relicDestination(u)
          if(chapel)this.bringRelic(u,chapel)
        }
        return
      }
      if(u.rearguard)this.followLine(u)
      const s=this.stats(u),escort=this.get(u.follow)
      if(u.job==='assist'&&!escort)this.setJob(u,'idle')
      let patient=this.get(u.focus)
      if(!this.healable(u,patient)||patient.hp>=this.stats(patient).max)patient=null
      if(u.scan<=0){
        u.scan=.32
        const hurt=v=>this.healable(u,v)&&v.hp<this.stats(v).max-.01
        if(this.settings.commanders&&(!escort||u.rearguard)){
          // Preserve explicit escorts. A field medic considers the severity
          // of nearby wounds, without running after an unreachable patient.
          const radius=u.guard||u.formation==='circle'?s.range:s.range+55
          let low=Infinity
          patient=null
          for(const v of this.units){
            const d=dist(u,v)
            if(d>radius||!hurt(v))continue
            const score=v.hp/this.stats(v).max+d/radius*.16-(u.focus===v.id?.03:0)
            if(score>=low||d>s.range&&this.nav.districtOf(u,u.team)!==this.nav.districtOf(v,u.team))continue
            low=score;patient=v
          }
        }else if(escort&&hurt(escort)&&dist(u,escort)<s.range*1.55)patient=escort
        else patient=nearest(this.units,u,hurt,u.guard||u.formation==='circle'?s.range:s.range+68)
        if((patient?.id||0)!==u.focus){this.clearPath(u);u.focus=patient?.id||0}
      }
      if(patient&&dist(u,patient)<=s.range){
        if(u.cool<=0){
          const amount=Math.min(s.heal,this.stats(patient).max-patient.hp)
          this.teams[u.team].stats.healed+=amount
          patient.hp+=amount
          u.cool=s.period;u.action=.52;u.facing=patient.x<u.x?-1:1
          this.event('heal',patient,{team:u.team,amount})
        }
      }else if(patient&&!u.guard&&u.formation!=='circle'){
        if(this.approach(u,patient,s.range-10)<0){u.focus=0;this.clearPath(u)}
      }else if(escort&&(u.rearguard||this.healable(u,escort))){
        if(dist(u,escort)>98)this.approach(u,escort,85)
      }else if(u.job==='march'&&this.approach(u,u.order,4)!==0)this.setJob(u,'idle')
    }
    pickEnemy(u,range,build=false,skip=0){
      let target=null,score=Infinity
      const see=o=>{
        // Large selections share most of their neighbourhood. Rule out
        // fellow team members before looking up the type or alliance.
        if(o.team===u.team||o.inside||o.id===skip||o.hp<=0||buildings[o.type]?.track||!this.hostile(u.team,o.team))return
        const d=distance(u,o)-o.r
        if(d>range||!this.visible(o,u.team))return
        if(o.kind==='unit'&&units[o.type].ship&&u.kind==='unit'&&!units[u.type].ship&&d>(units[u.type].range||0)+u.r)return
        // A group on the march should use a gap once it exists. Breach
        // blocking walls through pathfinding, never clear an entire perimeter
        // just because another segment came into range.
        if(o.kind==='building'&&K.isBarrier(o.type)&&
           !(u.job==='march'&&u.order&&K.edge(o,u.order)<5))return
        const penalty=o.kind==='building'?((u.type==='ram'?-190:60)+(buildings[o.type].line?128:0)):o.type==='villager'?34:0
        if(d+penalty<score){score=d+penalty;target=o}
      }
      if(u.type!=='ram'){
        if(this.localUnits)this.localUnits.each(u,range+30,see,-1,u.team)
        else for(const a of this.units)see(a)
      }
      if(build){
        if(this.localStructures)this.localStructures.each(u,range+152,see,-1,u.team)
        else for(const a of this.structures)see(a)
      }
      return target
    }
    damage(attacker,victim,impact=null){
      if(victim.inside||!this.hostile(attacker.team,victim.team)||victim.hp<=0||!this.stats(attacker).attack)return
      const s=impact||this.stats(attacker),def=this.stats(victim)
      if(!impact&&attacker.type==='blastShip'){
        if(['attack','march'].includes(attacker.job))this.detonate(attacker)
        return
      }
      if(!impact&&attacker.type==='galleon'&&distance(attacker,victim)-victim.r-attacker.r<130)return
      if(!impact&&attacker.type!=='fireShip'&&this.flight(attacker,victim,s))return
      const type=attacker.type,target=victim.type
      let value=impact?impact.power:s.attack
      if(K.sailing(victim)&&(type==='fireShip'||K.coastGuns.includes(type)&&this.learned(attacker.team,'heated')))value*=2
      if(type==='gunner'&&K.foot.has(target))value+=12
      if(type==='gunner'&&target==='skirm')value*=.55
      if(type==='archer'&&target==='guard')value*=1.55
      if(type==='guard'&&target==='ram')value*=1.9
      if(type==='spear'&&K.riders.has(target))value+=33
      if(type==='spear'&&target==='elephant')value+=58
      if(type==='elephant'&&victim.kind==='building')value*=1.8
      if(type==='skirm'&&['archer','woodland','envoy','yeoman','repeater'].includes(target))value+=16
      if(target==='skirm'&&['archer','woodland','envoy','yeoman','repeater'].includes(type))value*=.29
      if(target==='skirm'&&K.riders.has(type))value*=1.75
      if(type==='warden'&&victim.kind==='building')value*=2
      if(type==='engine'&&(!attacker.deployed||attacker.changing||victim.kind!=='building'))return
      if(type==='archer'&&target==='spear')value*=1.65
      if(type==='knight'&&target==='archer')value*=1.5
      if(type==='ram'&&victim.kind!=='building')value=5
      if(type==='archer'&&victim.kind==='building')value*=.64
      if(target==='ram'&&s.range>40)value*=.13
      const armor=s.range>50?(def.pierce??def.armor):def.armor
      const damage=Math.max(1,Math.round(value-armor*(type==='gunner'?.45:1)))
      if(this.settings.captains)this.battleReport(attacker,victim,damage)
      victim.hp=Math.max(0,victim.hp-damage);victim.hit=.26;victim.lastHit=this.clock
      attacker.cool=s.period
      if(attacker.kind==='unit'){
        attacker.facing=victim.x<attacker.x?-1:1
        attacker.action=.32
      }
      this.combatTime=this.clock
      this.raiseAlarm(victim,attacker)
      if(victim.hp<=0&&this.recorder&&this.settings.edition>=101){
        const breach=victim.kind==='building'&&victim.done
        const value=breach?(['hall','wonder','castle'].includes(victim.type)?32:K.isBarrier(victim.type)?5:9):1
        this.recorder.mark(this,breach?'breach':'battle',victim,attacker.team,value)
      }
      if(victim.kind==='building'||target==='villager'){
        // Alert idle troops in the same settlement. Explicit orders and
        // units told to hold their position always take precedence.
        this.teams[victim.team].threat={x:victim.x,y:victim.y,id:attacker.id,until:this.clock+5}
      }
      if(victim.hp<=0&&victim.kind==='unit'){this.teams[attacker.team].stats.kills++;this.earn(attacker.team,7)}
      const territory=this.teams[victim.team]
      const civilian=victim.kind==='building'||target==='villager'
      if(this.humans.includes(victim.team)&&(civilian||this.settings.heritage)&&this.clock-(territory.lastAlert??-99)>18){
        territory.lastAlert=this.clock
        this.event('notice',victim,{to:victim.team,battle:victim.type,icon:'swords',
          text:civilian?K.t('Deine Siedlung wird angegriffen!'):K.t('Deine Truppen werden angegriffen!')})
        this.event('alarm',victim,{to:victim.team})
      }
      this.event('hit',attacker,{target:victim.id,tx:victim.x,ty:victim.y,victimTeam:victim.team,victimType:victim.type,
        damage,team:attacker.team,type,projectile:!impact&&type!=='fireShip'&&s.range>40})
    }
    releaseFlock(u){
      for(const f of u.flock){
        const sheep=this.get(f.id)
        if(sheep?.leader===u.id){
          delete sheep.leader
          if(this.settings.frontier){delete sheep.meadow;sheep.pauseUntil=this.clock+4}
        }
      }
      delete u.flock;delete u.pen
    }
    herd(u){
      const id=u.team,h=this.home(id)
      if(!h){this.setJob(u,'idle');return}
      if(!u.flock){
        const n=this.get(u.target)
        if(!this.source(n,id)||n.claimed){this.setJob(u,'idle');return}
        const state=this.approach(u,n,36)
        if(!state)return
        if(state<0){
          this.tell(id,K.t('Kein Weg zur Herde.'),'sheep',n)
          this.setJob(u,'idle');return
        }
        // A scout gathers only animals that share the same side of a wall.
        const herd=this.nodes.filter(o=>o.type==='sheep'&&this.source(o,id)&&!o.claimed&&
          dist2(n,o)<105**2&&this.nav.clearLine(u,o,id)).sort((a,b)=>dist2(n,a)-dist2(n,b)).slice(0,6)
        u.flock=herd.map(o=>{
          o.leader=u.id
          return {id:o.id,x:o.x,y:o.y,team:id,path:[],repath:0,stride:0}
        })
        this.clearPath(u)
        if(!herd.length){this.tell(id,K.t('Die Herde ist nicht erreichbar.'),'sheep',n);this.setJob(u,'idle');return}
      }
      const state=u.pen?1:this.approach(u,h,h.r+35,56)
      if(state<0){this.tell(id,K.t('Kein Weg mit der Herde ins Dorf.'),'sheep',u);this.setJob(u,'idle');return}
      if(state&&!u.pen){
        const {dx,dy}=K.direction(h,u)
        u.pen=u.flock.map((_,i)=>{
          const a=(i-(u.flock.length-1)*.5)*.32
          return this.nav.closest({x:h.x+145*(dx*K.cos(a)-dy*K.sin(a)),y:h.y+145*(dy*K.cos(a)+dx*K.sin(a))*ASPECT},u)
        })
        for(const f of u.flock)this.clearPath(f)
      }
      let arrived=true
      for(const [i,f] of u.flock.entries()){
        const n=this.get(f.id)
        if(!n||n.leader!==u.id)continue
        f.repath-=STEP
        const dest=u.pen?.[i]||(i?u.flock[i-1]:u)
        const r=this.approach(f,dest,u.pen?4:38,73)
        n.x=f.x;n.y=f.y;n.flip=f.facing<0
        if(!r)arrived=false
      }
      if(state&&arrived){
        this.tell(id,u.flock.length===1?K.t('Ein Tier ist beim Dorf.'):K.msg('{0} Tiere sind beim Dorf.',u.flock.length),'sheep',u)
        this.setJob(u,'idle')
      }
    }
    explore(u){
      if(!u.order||u.roamUntil<this.clock){
        const i=u.roamStep||0
        const a=2.4*i+.48*u.team,rad=385+Math.min(1250,i*64)
        const next=this.settings.expanse&&this.fog&&i>=5&&this.vision.frontier(u,i)
        const p=next||this.local(u.team,K.cos(a)*rad,K.sin(a)*rad*ASPECT)
        u.roamStep=i+1;u.roamUntil=this.clock+(next?Math.max(39,dist(u,p)/70):39)
        u.order=this.nav.closest({x:clamp(p.x,100,this.W-100),y:clamp(p.y,90,this.H-90)},u)
        this.clearPath(u)
      }
      if(this.approach(u,u.order,4)!==0)u.order=null
    }
    fight(u){
      const modern=this.settings.strategy&&K.canFight(u)
      if(this.settings.frontier&&this.rescue(u))return
      if(u.job==='walk'||u.stance==='passive'&&u.job==='march'){
        if(this.approach(u,u.order,4)!==0){delete u.returning;this.setJob(u,'idle')}
        return
      }
      if(u.stance==='passive'&&u.job!=='attack')return
      // Between scans an idle soldier with no target, post or rescue has
      // no decision to make. Defensive anchors still need a distance check.
      if(u.job==='idle'&&u.focus===0&&!u.breach&&!u.watch&&u.stance!=='defensive'&&u.scan>0)return
      const spec=this.stats(u)
      if(u.stance==='defensive'&&u.job==='idle'){
        u.anchor??={x:u.x,y:u.y}
        const target=this.get(u.focus)
        if(dist2(u,u.anchor)>126**2||dist2(u,u.anchor)>28**2&&(!target||target.hp<=0||dist2(target,u.anchor)>(spec.range+134)**2)){
          u.returning=true;this.send(u,u.anchor);return
        }
      }
      let barrier=this.get(u.breach)
      if(u.breach&&(!barrier||barrier.hp<=0||!this.visible(barrier,u.team))){
        u.breach=0;barrier=null;this.clearPath(u)
      }
      const explicit=u.job==='attack'||!!barrier
      let enemy=barrier||this.get(explicit?u.target:u.focus)
      if(enemy&&(!this.hostile(u.team,enemy.team)||!this.visible(enemy,u.team)))enemy=null
      if(enemy&&enemy.hp<=0)enemy=null
      if(modern&&explicit&&enemy&&u.pursuit&&!barrier){
        u.pursuit.x=enemy.x;u.pursuit.y=enemy.y
      }
      if(explicit&&!enemy){
        if(u.breach)u.breach=0
        const key=this.get(u.target)?.hp>0?'lost':'target'
        if(modern)return this.afterContact(u,key)
        this.finishAttack(u,key);return
      }
      const range=spec.range+u.r
      if(!explicit){
        if(enemy&&distance(u,enemy)>enemy.r+(u.guard?range:range+240))enemy=null
        if(modern&&(!enemy&&u.focus||enemy?.inside)){enemy=null;u.scan=0}
        if(modern&&u.watch&&u.job==='idle'&&dist2(u,u.watch)>(range+205)**2){
          const post=u.watch
          this.send(u,post);u.returning=true;return
        }
        if(u.scan<=0&&u.type!=='villager'){
          const closest=modern?this.battleTarget(u,u.guard?range:Math.max(u.type==='ram'?163:K.engageRadius,range+32)):
            this.pickEnemy(u,u.guard?range:Math.max(163,range+32),u.job==='march'||u.type==='ram')
          if(closest&&(u.stance!=='defensive'||u.job==='march'||dist2(closest,u.anchor||u)<(range+128)**2)&&(!enemy||enemy.kind==='building'||distance(u,enemy)>range+enemy.r+24))enemy=closest
          const alert=this.teams[u.team].threat
          if(!enemy&&u.job==='idle'&&u.stance!=='defensive'&&!u.guard&&u.type!=='ram'&&alert&&alert.until>this.clock&&dist2(u,alert)<520*520){
            const threat=this.get(alert.id)
            if(threat?.hp>0&&threat.kind==='unit'&&this.hostile(u.team,threat.team)&&this.visible(threat,u.team))enemy=threat
          }
          u.scan=.32+(u.id%5)*.032
        }
        if((enemy?.id||0)!==u.focus){
          u.focus=enemy?.id||0;this.clearPath(u)
          if(modern){
            if(!enemy)delete u.watch
            else if(u.job==='idle'&&!u.guard&&u.stance==='aggressive')u.watch??={x:u.x,y:u.y}
            if(enemy)delete u.lastAction
          }
        }
      }
      if(enemy){
        const reach=range+enemy.r
        if(u.type==='galleon'&&this.backWater(u,enemy))return
        if(distance(u,enemy)<=reach){
          if(u.cool<=0)this.damage(u,enemy)
          else if(this.settings.reigns&&(u.job==='march'||u.job==='attack'))this.keepRange(u,enemy,spec)
        }else if(!u.guard){
          if(this.approach(u,enemy,reach)<0){
            if(!barrier&&this.breach(u,enemy))return
            if(barrier&&this.settings.edition>=101){
              u.breach=0
              if(this.redirectAssault(u,u.order||this.get(u.target),barrier.id))return
              this.clearPath(u)
            }
            if(modern)this.avoidTarget(u,enemy)
            if(explicit)this.finishAttack(u,'blocked')
            else u.focus=0
          }
        }
      }else if(u.job==='march'){
        const code=this.approach(u,u.order,4)
        if(code<0&&this.breach(u))return
        if(code!==0&&this.settings.edition>=101&&dist2(u,u.order)>80**2&&this.redirectAssault(u))return
        if(code!==0)this.finishAttack(u,code<0?'blocked':'arrived')
      }
    }
    redirectAssault(u,goal=u.operation||u.order,ignore=0){
      if(!goal||this.settings.edition<101||!this.settings.edition||!K.canFight(u)||K.sailing(u)||this.peaceLeft())return false
      const piece=this.nav.breachTarget(u,u,goal,ignore)
      if(piece){u.breach=piece.id;this.clearPath(u);return true}
      // A blind bank is a reason to look around it, not to aim at an
      // unseen wall. Bounded attempts keep an isolated island from looping.
      if(this.humans.includes(u.team)||u.job!=='march'||!this.fog||u.transit?.length||u.flankStep>=3)return false
      const district=this.nav.districtOf(u,u.team),{dx,dy}=K.direction(u,goal)
      if(!district)return false
      const side=(u.id%2?1:-1)*(u.flankStep===1?-1:1),span=u.flankStep===2?460:285
      u.flankStep=(u.flankStep||0)+1
      for(const sign of [side,-side]){
        const aim={x:u.x+dx*70-dy*span*sign,y:u.y+ASPECT*(dy*70+dx*span*sign)}
        const next=this.nav.bank(this.nav.district(u.team),district,aim,u,182,p=>dist2(p,u)>100**2)
        if(next){this.clearPath(u);u.transit=[next];return true}
      }
      return false
    }
    breach(u,enemy=null){
      const b=this.navFor(u).obstacle
      if(b&&b!==enemy&&this.visible(b,u.team)&&(!this.settings.strategy||this.hostile(u.team,b.team))){
        u.breach=b.id;this.clearPath(u)
        return true
      }
      return false
    }
    updateStructure(b){
      b.hit=Math.max(0,b.hit-STEP)
      if(b.hp<=0||!b.done)return
      const s=buildings[b.type],t=this.teams[b.team]
      if(b.garrison?.length)for(const u of b.garrison)u.hp=Math.min(this.stats(u).max,u.hp+STEP*(t.learned.includes('hospice')?5:2.5))
      if(K.isGate(b.type)){
        b.scan-=STEP
        if(b.scan<=0){
          b.open=!b.locked&&this.units.some(u=>this.allied(u.team,b.team)&&dist2(u,b)<70**2)
          b.scan=.15
        }
      }
      if(s.attack){
        b.cool-=STEP;b.scan-=STEP
        if(b.cool<=0&&b.scan<=0){
          b.scan=.22
          const o=this.pickEnemy(b,this.stats(b).range)
          if(o){
            this.damage(b,o)
            if(b.type==='castle'){
              const second=this.pickEnemy(b,this.stats(b).range,false,o.id)
              if(second)this.damage(b,second)
            }
          }
        }
      }
      if(b.queue.length){
        const order=b.queue[0]
        order.elapsed=Math.min(order.time,order.elapsed+STEP)
        if(order.elapsed>=order.time&&(!isTraining(order.type)||this.pop(b.team)<this.cap(b.team))){
          if(this.completeOrder(b,order))b.queue.shift()
        }
      }
    }
    separate(){
      const units=this.units
      for(const u of units)u.pushBudget=u.walking?K.units[u.type].speed*STEP*.68:5
      const shift=(a,x,y)=>{
        if(a.pushBudget<=0)return
        const mag=Math.sqrt(x*x+(y/ASPECT)*(y/ASPECT))
        if(mag>a.pushBudget){x*=a.pushBudget/mag;y*=a.pushBudget/mag}
        const nav=this.navFor(a)
        if(!nav.canStep(a,a.x+x,a.y+y))return
        // Rendering interpolates the whole tick. A walk followed by even
        // a tiny sideways push must not cut a blocked diagonal on screen.
        const from=this.footing?.get(a)
        if(from&&!nav.clearLine(from,{x:a.x+x,y:a.y+y},a.team))return
        // A neighbour must not push a traveller back behind a corner
        // just after the turn. Keep the next leg clear even in a crowd.
        if(this.settings.marches&&a.walking&&a.path?.length&&
          !nav.clearLine({x:a.x+x,y:a.y+y},a.path[0],a.team))return
        a.x+=x;a.y+=y;a.pushBudget-=mag
      }
      if(this.localUnits&&this.localUnits.units!==units)this.localUnits.reset(units)
      for(let i=0;i<units.length;i++){
        const a=units[i]
        const repel=b=>{
          const d=a.r+b.r+2
          if(Math.abs(a.x-b.x)>d||Math.abs(a.y-b.y)>d*ASPECT)return
          let dx=a.x-b.x,dy=a.y-b.y
          if(!dx&&!dy)dx=.1
          const len=Math.sqrt(dx*dx+dy*dy/(ASPECT*ASPECT))
          if(len>=d)return
          const force=(d-len)*(a.walking&&b.walking?.19:.29)/len
          const f1=a.walking&&!b.walking?1.6:b.walking&&!a.walking?.4:1
          shift(a,dx*force*f1,dy*force*f1)
          shift(b,-dx*force*(2-f1),-dy*force*(2-f1))
        }
        if(this.localUnits)this.localUnits.each(a,a.r+27,repel,i)
        else for(let j=i+1;j<units.length;j++)repel(units[j])
      }
    }
    cleanup(){
      this.checkRealms()
      const survivors=[]
      let lostBuilding=false,lostUnit=false
      for(const b of this.structures)if(b.hp<=0){
        if(b.type==='chapel')for(const r of this.relics)if(r.temple===b.id)this.dropRelic(r,b)
        if(b.garrison?.length&&!this.teams[b.team].out)survivors.push(b)
        this.byId.delete(b.id);lostBuilding=true
        if(this.settings.edition>=101&&!b.cancelled&&!b.dismantled&&b.done)this.rememberLoss(b)
        if(this.valley)this.recordRuin(b)
        if(!b.cancelled)this.event('collapse',b,{type:b.type,team:b.team})
        if(this.settings.edition>=97&&!b.cancelled&&!b.dismantled&&b.done&&K.isBarrier(b.type))this.noteBreach(b)
        if(!b.dismantled&&b.done&&!K.isStroke(b.type))this.tell(b.team,K.msg('{0} zerstört',buildings[b.type].name),'swords',b)
      }
      for(const u of this.units)if(u.hp<=0){
        if(u.type==='ferry'&&u.passengers?.length&&!this.teams[u.team].out){
          if(!this.disembark(u)){
            this.tell(u.team,K.msg('Deine Fähre ist mit {0} Personen gesunken.',u.passengers.length),'ferry',u)
            u.passengers=[]
          }
        }
        if(u.relic)this.dropRelic(this.get(u.relic),u)
        if(u.flock)this.releaseFlock(u)
        if(u.trip)this.interruptTrade(u,true)
        this.byId.delete(u.id);lostUnit=true
        if(!u.dismissed)this.event('fallen',u,{team:u.team})
      }
      if(lostBuilding){
        const broken=this.structures.some(b=>b.type==='trestle'&&b.done&&b.hp<=0)
        this.structures=this.structures.filter(b=>b.hp>0)
        if(this.valley)this.indexRoads()
        if(broken)this.rebuild()
        else{this.nav.rebuild();this.updateWater()}
        for(const b of survivors)this.leave(b)
      }
      if(lostUnit)this.units=this.units.filter(u=>u.hp>0)
      if(lostBuilding||lostUnit){this.checkRealms();this.refreshObjectives()}
    }
    step(){
      if(!this.started||this.result)return
      this.clock=++this.tick*STEP
      if(this.valley)this.valleyStep()
      if(this.tick%5===0)this.wildlifeStep()
      if(this.settings.decay&&this.tick%20===0)this.spoilage()
      if(this.settings.frontier&&this.tick%20===0){
        this.ageGame()
        for(const t of this.teams)if(t.distress?.length)t.distress=t.distress.filter(v=>v.end>this.clock)
      }
      if(this.tick%10===0)this.tendFarms()
      for(const t of this.teams){
        if(t.out)continue
        if(this.settings.edition>=97&&this.tick%20===t.id&&(t.autoMend||t.cuts?.length))this.patrolStep(t)
        if(this.settings.edition>=101&&this.tick%20===t.id&&this.humans.includes(t.id))this.settlementStep(t)
        if(this.settings.commanders&&t.muster?.active&&this.tick%20===t.id)this.musterStep(t)
        if(this.tick%15===0&&t.layout?.items.length)this.planStep(t)
        if(!this.mission&&!this.humans.includes(t.id)&&this.clock>=t.ai.plan)K.plan(this,t.id)
        if(t.choices[4]===0)this.credit(t,'food',STEP*3)
        if(t.shipment&&t.shipment.arrival<=this.clock)this.receive(t)
      }
      this.prepareTraffic()
      for(const b of this.structures){
        this.updateStructure(b)
        if(b.type==='outpost'&&b.done&&b.hp>0&&this.tick%20===b.id%20)this.watchHorizon(b)
      }
      if(this.settings.dynasty&&this.units.length>=120)this.stepStats=this.teams.map(()=>Object.create(null))
      if(this.settings.marches)this.footing??=new WeakMap()
      for(const u of this.units){
        if(u.hp<=0)continue
        if(this.footing){
          let from=this.footing.get(u)
          if(!from){from={};this.footing.set(u,from)}
          from.x=u.x;from.y=u.y
        }
        u.walking=false;u.working=false;u.cool-=STEP;u.scan-=STEP;u.repath-=STEP
        u.hit=Math.max(0,u.hit-STEP);u.action=Math.max(0,u.action-STEP)
        if(this.teams[u.team].choices[4]===1&&!units[u.type].vehicle&&this.clock-(u.lastHit??-99)>7)
          u.hp=Math.min(this.stats(u).max,u.hp+STEP*2)
        if(u.type==='rider'&&this.tick%10===0&&this.traderNear(u,160))u.hp=Math.min(this.stats(u).max,u.hp+2)
        if(u.after?.length&&u.job==='idle')this.continueOrders(u)
        if(this.settings.commanders&&u.rejoining&&this.tick%10===u.id%10)this.trackMuster(u)
        if(u.mending&&this.tick%5===u.id%5&&!this.safeMend(u,this.get(u.target)))this.setJob(u,'idle')
        if(this.settings.commanders&&this.teams[u.team].muster?.retreat&&this.tick%5===u.id%5)this.withdrawWounded(u)
        if(u.duty)this.dutyStep(u)
        if(u.job==='groundShot'){this.aimGround(u);continue}
        if(this.settings.frontier&&u.type==='villager'&&this.defendWork(u))continue
        if(this.settings.strategy&&!['blastShip','galleon'].includes(u.type)&&(u.respondTo||u.counter)&&K.canFight(u)&&u.type!=='engine'&&this.counterStep(u))continue
        if(units[u.type].ship&&u.job==='shelter')this.enter(u)
        else if(units[u.type].ship)this.shipStep(u)
        else if(this.valley&&u.searchFor)this.searchStep(u)
        else if(u.job==='hunt')this.huntWild(u)
        else if(u.job==='embark')this.boarding(u)
        else if(u.job==='shelter')this.enter(u)
        else if(u.type==='scout'&&u.job==='herd')this.herd(u)
        else if(u.type==='scout'&&u.job==='explore')this.explore(u)
        else if(u.operation)this.advanceOperation(u)
        else if(u.type==='engine')this.engineStep(u)
        else if(u.job==='convert')this.converting(u)
        else if(u.job==='pickup'||u.job==='consecrate')this.carryRelic(u)
        else if(u.type==='healer')this.support(u)
        else if(u.type==='king'){if(u.job==='walk'||u.job==='march')this.fight(u)}
        else if(u.type==='trader')this.caravan(u)
        else if(u.type==='villager'&&!['attack','idle','march','walk'].includes(u.job))this.work(u)
        else this.fight(u)
      }
      this.stepStats=null
      this.stepTypes=null
      if(this.entered){this.units=this.units.filter(u=>!u.inside);this.entered=false}
      this.separate()
      if(this.settings.edition>=98)this.resolveFlights()
      this.cleanup()
      this.updateObjectives()
      if(this.scenario&&!this.result)this.sceneStep()
      if(this.mission&&!this.result)this.missionStep()
      if(this.offers.length&&this.tick%20===0)this.councilStep()
      if(this.fog&&this.tick%5===0)this.vision.update()
      if(this.settings.discoveries&&this.tick%10===0)this.discoverPlaces()
      if(this.valley&&this.tick%5===0)this.updateCharts()
      if(this.valley&&this.tick%20===0)this.recordBalance()
      this.recorder?.capture(this)
    }
  }
  Object.assign(K,{Game,popMax,selectionMax,queueMax})
})(globalThis.KF)
