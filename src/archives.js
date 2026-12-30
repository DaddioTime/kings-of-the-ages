'use strict'
;((K)=>{
  // Keep the internal name for existing campaigns and files. New games
  // use the 10.1 rules. Older recordings retain their simulation edition.
  const ruleset='Kronenfurt 10.1'
  // The public version is independent of the simulation and save format.
  const gameTitle='Kings of the Ages',release='1.1'
  const compatible=v=>v===ruleset||v==='Kronenfurt 10.0'||v==='Kronenfurt 9.9'||v==='Kronenfurt 9.8'||v==='Kronenfurt 9.7'||v==='Kronenfurt 9.6'||v==='Kronenfurt 9.5'||v==='Kronenfurt 9.4'||v==='Kronenfurt 9.3'||v==='Kronenfurt 9.2'||v==='Kronenfurt 9.1'||v==='Kronenfurt 9.0'||v==='Kronenfurt 8.1'||v==='Kronenfurt 8.0'||v==='Kronenfurt 6.0'||v==='Kronenfurt 5.0'||v==='Kronenfurt 4.0'||v==='Kronenfurt 3.1'||v==='Kronenfurt 3.0'
  const clone=x=>JSON.parse(JSON.stringify(x))
  const fail=(ok,text=K.t('Diese Datei enthält keinen gültigen Spielstand für Kings of the Ages.'))=>{if(!ok)throw Error(text)}
  const int=(x,max=1e9)=>Number.isSafeInteger(x)&&x>=0&&x<=max
  const contains=(dict,x)=>typeof x==='string'&&Object.hasOwn(dict,x)
  const array=(items,max)=>Array.isArray(items)&&items.length<=max
  const positive=x=>Number.isFinite(x)&&x>=0&&x<1e10
  const record=v=>v&&typeof v==='object'&&!Array.isArray(v)
  const numberKeys=(o,keys)=>record(o)&&keys.every(k=>Number.isFinite(o[k]))
  const jobs=new Set('idle walk march attack groundShot hunt gather deliver build repair care auto awaitSeed explore herd shelter inside assist embark board land fish sailTrade trade pickup consecrate convert'.split(' '))
  const inWorld=({W,H})=>p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=-512&&p.y>=-512&&p.x<=W+512&&p.y<=H+512
  const checkPlain=(v,depth=0)=>{
    fail(depth<26)
    if(typeof v==='number')fail(Number.isFinite(v)&&Math.abs(v)<=1e15)
    if(typeof v==='string')fail((v.length<=24000||v.length<=170546&&/^[01]+$/.test(v))&&!/[<>&"']/.test(v))
    if(v&&typeof v==='object'){
      for(const k of Object.keys(v)){
        fail(!['constructor','prototype','__proto__','toString','valueOf','token','invite','hostKey','roomKey'].includes(k)&&/^[a-zA-Z0-9_.-]{1,64}$/.test(k))
        checkPlain(v[k],depth+1)
      }
    }
  }
  // Check structure, field bounds and object ownership before constructing a
  // simulation from a file. Room credentials exist only in the room process.
  function validateSnapshot(s){
    fail(s&&s.version===K.VERSION,K.t('Diese Regelversion wird nicht unterstützt.'))
    checkPlain(s)
    if(s.scenario){
      K.readDraft(s.scenario.plan)
      if(s.scenario.journey!==undefined)K.anthology.validateLink(s)
    }
    if(s.mission)K.checkMission(s)
    fail(contains(K.modes,s.mode)&&contains(K.maps,s.map)&&contains(K.levels,s.difficulty))
    const n=K.modes[s.mode].sides.length
    const player=id=>int(id,n-1),id=x=>int(x)&&x>0
    const settings=s.settings
    fail(settings&&contains(K.victoryRules,settings.victory)&&K.validSides(settings.sides,n))
    if(Object.hasOwn(settings,'housing'))fail([5,15,25].includes(settings.housing)&&typeof settings.expanse==='boolean'&&(!settings.expanse||settings.procedural))
    else fail(settings.expanse===undefined)
    if(settings.dynasty!==undefined){
      const known=K.dynastyOptions(settings,n)
      fail(settings.living&&Object.keys(known).every(k=>JSON.stringify(known[k])===JSON.stringify(settings[k])))
    }
    if(settings.shores!==undefined)fail(settings.shores===true&&settings.reigns===true)
    if(settings.shared!==undefined)fail(settings.shared===true&&settings.edition>=100&&!s.scenario&&!s.mission&&
      Array.isArray(s.humans)&&s.humans.length===1&&s.humans[0]===0)
    if(settings.relicTotal!==undefined)fail(settings.edition>=101&&[0,3,5,7].includes(settings.relicTotal))
    if(settings.edition!==undefined)fail(settings.captains===true&&int(settings.edition,K.edition)&&settings.edition>=97)
    if(settings.captains!==undefined)fail(settings.captains===true&&settings.commanders===true)
    if(settings.commanders!==undefined)fail(settings.commanders===true&&settings.strategy===true)
    if(settings.strategy!==undefined)fail(settings.strategy===true&&settings.bankWalls===true)
    if(settings.bankWalls!==undefined)fail(settings.bankWalls===true&&settings.shores===true)
    if(settings.reigns!==undefined){
      fail(settings.reigns===true&&settings.marches===true&&settings.relicMode===K.relicRule(settings))
      if(settings.relicMode==='off')fail(s.relics?.length===0)
    }
    if(settings.marches!==undefined)fail(settings.marches===true&&settings.heritage===true)
    if(settings.heritage!==undefined)fail(settings.heritage===true&&settings.frontier===true)
    if(settings.frontier!==undefined){
      K.validateOutlands(s,fail)
      const expected=K.frontierOptions(settings)
      fail(settings.dynasty&&Object.keys(expected).every(k=>settings[k]===expected[k]))
    }
    if(settings.living!==undefined)K.validateValley(s,fail)
    else fail(s.valley===undefined)
    const geometry=K.dimensions(settings),point=inWorld(geometry)
    fail([4,5].includes(s.maxAge)&&int(s.tick,1728000)&&s.tick*K.STEP===s.clock&&int(s.seed,4294967295))
    fail(Array.isArray(s.teams)&&s.teams.length===n&&s.homes?.length===n&&s.homes.every(point))
    fail([50,80,120,200,300,500].includes(settings.limit)&&Object.hasOwn(K.sizes,settings.size)&&(!['vast','giant'].includes(settings.size)||settings.frontier&&settings.expanse))
    fail(int(settings.startAge,s.maxAge)&&settings.startAge>0&&contains(K.opening,settings.stocks))
    fail(array(settings.civilizations,n)&&settings.civilizations.length===n&&settings.civilizations.every(i=>i===-1||int(i,K.nations.length-1)))
    fail([s.started,s.fog,settings.procedural,settings.open].every(x=>typeof x==='boolean'))
    fail(!s.result||record(s.result)&&(s.result.winner===-1||player(s.result.winner))&&typeof s.result.reason==='string')
    if(K.objectiveModes.includes(settings.victory)){
      fail(settings.dynasty===true)
      if(settings.victory==='ruins'){
        const sites=s.valley.sanctuaries
        fail(settings.edition>=100&&array(sites,3)&&sites.length===3&&sites.every((p,i)=>point(p)&&
          (p.owner===-1||player(p.owner))&&typeof p.contested==='boolean'&&sites.slice(0,i).every(o=>K.dist2(o,p)>=300**2)))
        fail(array(s.timers,1)&&s.timers.every(t=>t?.key==='u'+t.team&&t.until<=s.clock+K.ruinTime+.0001))
      }
      if(settings.victory==='hill')fail(point(s.valley.hill))
      if(settings.victory==='defend')fail(id(s.valley.protected))
    }
    for(const t of s.teams){K.checkLayout(s,t,point);K.checkRoutes(s,t);K.validateSettlement(s,t,point)}
    if(s.scenario){
      const {plan,owner,since}=s.scenario
      fail(plan.mode===s.mode&&plan.map===s.map&&plan.seed===s.seed&&(owner===-1||player(owner))&&int(since,s.tick))
      fail(plan.goal!=='capture'||point(plan.flag))
      if(plan.events?.some(e=>e.what==='task')){
        for(const [field,max] of [['baseline',6500],['done',s.tick]])fail(array(s.scenario[field],32)&&s.scenario[field].length===plan.events.length&&s.scenario[field].every(n=>int(n,max)))
      }
      if(plan.events?.length||s.scenario.fired!==undefined)fail(array(s.scenario.fired,32)&&s.scenario.fired.length===(plan.events?.length||0)&&s.scenario.fired.every(n=>int(n,s.tick)))
    }
    fail(array(s.humans,n)&&s.humans.every(player)&&new Set(s.humans).size===s.humans.length)
    fail(array(s.nodes,settings.expanse?Math.max(12500,Math.round(2200*geometry.scale**2)):6400)&&array(s.units,settings.limit>200?Math.max(2300,settings.limit*n+640):2300)&&array(s.structures,6500)&&array(s.decor,3600))
    fail(array(s.posts,20)&&array(s.relics,50)&&array(s.fish,200)&&array(s.timers,32)&&array(s.offers,64))
    fail(s.relations?.length===n&&s.relations.every((row,i)=>row.length===n&&row[i]==='ally'&&row.every((v,j)=>['ally','enemy','neutral'].includes(v)&&s.relations[j]?.[i]===v)))
    for(const o of s.offers)fail(player(o.to)&&player(o.from)&&positive(o.time))
    if(settings.victory!=='ruins')fail(s.valley?.sanctuaries===undefined)
    for(const t of s.timers)fail(player(t.team)&&positive(t.until)&&(settings.victory==='ruins'||/^[wrh]\d+$/.test(t.key)))
    fail(s.revisions?.length===2&&s.revisions.every(x=>int(x)))
    fail(id(s.nextId)&&id(s.nextOrder)&&s.prices&&['gold','stone','food','wood'].every(k=>k==='gold'||positive(s.prices[k])))
    for(const [i,t] of s.teams.entries()){
      if(settings.heritage)fail(t.autoSeed===true)
      if(t.muster!==undefined)fail(settings.commanders&&K.validMuster(t.muster,settings.limit,geometry,true))
      fail(t.id===i&&t.side===settings.sides[i]&&int(t.age,s.maxAge)&&t.age>=1&&t.ai&&t.stats&&t.choices)
      fail(t.resources&&K.resources.every(k=>Number.isFinite(t.resources[k])&&t.resources[k]>=-.0001&&t.resources[k]<1e10))
      fail(array(t.learned,160)&&t.learned.every(k=>contains(K.techs,k)&&!K.techs[k].dwelling))
      fail(record(t.choices)&&Object.entries(t.choices).every(([k,v])=>/^[2-5]$/.test(k)&&[0,1].includes(v)))
      fail(numberKeys(t.stats,['kills','trained','gathered','traded','buildings','healed'])&&array(t.stats.ages,5)&&t.stats.ages.every(positive))
      fail(numberKeys(t.ai,['plan','wave','round'])&&int(t.home)&&typeof t.out==='boolean')
      fail(!t.shipment||contains(K.supplies,t.shipment.key)&&positive(t.shipment.arrival))
      fail(!t.ai.request||player(t.ai.request.from)&&positive(t.ai.request.expires)&&[...K.resources,'assist','raid','commerce'].includes(t.ai.request.order))
      if(t.distress)fail(settings.frontier&&array(t.distress,24)&&t.distress.every(e=>point(e)&&id(e.from)&&id(e.id)&&positive(e.end)&&positive(e.r)))
      if(t.salvos!=null)fail(settings.edition>=98&&array(t.salvos,6500)&&t.salvos.every(q=>
        point(q)&&point(q.start)&&int(q.tick,s.tick)&&int(q.end,s.tick+200)&&q.end>s.tick&&id(q.by)&&int(q.target)&&
        (contains(K.units,q.type)||contains(K.buildings,q.type))&&(K.units[q.type]||K.buildings[q.type]).attack&&
        settings.edition>=((K.units[q.type]||K.buildings[q.type]).edition||0)&&q.type!=='engine'&&
        positive(q.power)&&q.power<=2000&&positive(q.range)&&q.range<=2000&&
        (q.type==='onager'?[62,77].includes(q.radius):q.radius===(['bombard','cannonTower','galleon'].includes(q.type)?35:0))&&
        typeof q.ground==='boolean'&&(q.ground?q.type==='onager'&&q.target===0:id(q.target))&&
        (q.type!=='scorpion'||[4,6].includes(q.pierce)&&array(q.hits,q.pierce-1)&&q.hits.every(id)&&new Set(q.hits).size===q.hits.length)))
      if(t.autoMend!=null)fail(settings.edition>=97&&typeof t.autoMend==='boolean')
      if(t.cuts!=null)fail(settings.edition>=97&&array(t.cuts,6400)&&t.cuts.every(c=>point(c)&&id(c.key)&&int(c.axis,1)&&int(c.run)&&
        (c.tree==null||id(c.tree))&&typeof c.locked==='boolean'&&typeof c.type==='string'&&contains(K.buildings,c.type)&&K.isBarrier(c.type)))
      if(settings.captains){
        for(const key of ['defeated','casualties','razed','ruins','successful','repelled','rerouted','replaced','landed','convoys'])
          if(t.stats[key]!=null)fail(int(t.stats[key]))
        const a=t.ai.counsel,ex=a?.expedition
        if(a?.lastApproach)fail(point(a.lastApproach))
        if(a?.setbacks!=null)fail(int(a.setbacks))
        if(ex)fail(positive(ex.start)&&array(ex.force,500)&&ex.force.every(id)&&positive(ex.hits)&&int(ex.destroyed)&&
          point(ex.point)&&(!ex.route||point(ex.route)))
      }
      if(t.ai.reports)fail(record(t.ai.reports)&&Object.values(t.ai.reports).every(r=>player(r.team)&&positive(r.time)&&['bow','horse','other'].includes(r.kind)))
    }
    if(s.fog){
      const cells=Math.ceil(geometry.W/20)*Math.ceil(geometry.H/20)
      for(const list of [s.explored,s.sight,s.memory])fail(array(list,n)&&list.length===n)
      for(let i=0;i<n;i++){
        fail(s.explored[i].length===cells&&/^[01]+$/.test(s.explored[i]))
        const row=s.sight[i]
        fail(array(row,cells*2)&&!(row.length%2))
        let total=0
        for(let j=0;j<row.length;j+=2){
          fail(int(row[j],255)&&int(row[j+1],cells)&&row[j+1]>0)
          total+=row[j+1]
        }
        // Sharing depends solely on allies. Two partners can differ in
        // their treatment of a third player while using the same sight.
        fail(total===(s.relations.findIndex(r=>r.every((v,j)=>(v==='ally')===(s.relations[i][j]==='ally')))===i?cells:0))
        fail(array(s.memory[i],8000)&&s.memory[i].every(b=>point(b)&&player(b.team)&&contains(K.buildings,b.type)&&typeof b.art==='string'&&/^[a-zA-Z0-9]+$/.test(b.art)))
      }
    }
    const known=new Set()
    const entity=(o,kind)=>{
      fail(point(o)&&o.kind===kind&&id(o.id)&&o.id<s.nextId&&!known.has(o.id))
      known.add(o.id)
    }
    const validLegs=list=>array(list,40000)&&list.every(point)
    const job=o=>{
      if(o.operation!=null)fail(settings.reigns&&o.job==='march'&&point(o.operation)&&
        (['secure','raidVillage'].includes(o.operation.kind)||settings.strategy&&o.operation.kind==='engage')&&(!o.operation.skip||array(o.operation.skip,8)&&o.operation.skip.every(id))&&
        (o.operation.quiet==null||int(o.operation.quiet,s.tick))&&(o.operation.check==null||id(o.operation.check))&&
        (o.operation.arrival==null||settings.commanders&&o.operation.kind==='secure'&&int(o.operation.arrival,s.tick+36000))&&
        (o.operation.waypoint==null||settings.commanders&&o.operation.waypoint===true&&o.transit?.length===1)&&
        (o.operation.searched==null||o.operation.searched===true))
      if(o.rejoining!=null)fail(settings.commanders&&id(o.rejoining))
      if(o.withdrew!=null)fail(settings.commanders&&o.withdrew===true)
      if(o.pursuit!=null)fail(settings.strategy&&o.job==='attack'&&point(o.pursuit))
      if(o.counter!=null)fail(settings.strategy&&id(o.counter))
      if(o.avoided!=null)fail(settings.strategy&&array(o.avoided,6)&&o.avoided.every(e=>id(e.id)&&positive(e.until)))
      if(o.watch!=null)fail(settings.strategy&&point(o.watch))
      if(o.rearguard!=null)fail(settings.reigns&&o.type==='healer'&&o.job==='march'&&point(o.rearguard))
      if(o.lastAction!=null)fail(settings.reigns&&['blocked','arrived','target','lost','clear','raid'].includes(o.lastAction.key)&&positive(o.lastAction.until))
      fail(jobs.has(o.job)&&(!o.order||point(o.order)))
      fail(!['walk','march','care'].includes(o.job)||point(o.order))
      if(o.sites!=null)fail(array(o.sites,6500)&&o.sites.every(id))
      if(o.buildArea!=null)fail(o.job==='build'&&point(o.buildArea))
      if(o.buildReturn!=null){
        const post=o.buildReturn
        fail((o.job==='build'||settings.edition>=101&&o.job==='repair')&&point(post)&&(post.job==='care'?settings.frontier:
          ['gather','deliver','awaitSeed'].includes(post.job)&&id(post.target)&&post.target<s.nextId))
      }
      if(o.after!=null)fail(array(o.after,32)&&o.after.every(q=>q&&(q.assist==null||q.action==='construct'&&q.assist===true)&&
        (['move','march'].includes(q.action)?point(q.point)&&(!q.convoy||point(q.convoy)):
        ['attack','construct','harvest'].includes(q.action)&&id(q.target))))
    }
    const unit=(u,parent=null)=>{
      entity(u,'unit')
      fail(contains(K.units,u.type)&&player(u.team)&&positive(u.hp)&&validLegs(u.path))
      fail(numberKeys(u,['stride','timer','cool','scan','action','hit','repath','r','carry'])&&u.r>0&&u.r<128)
      fail(!u.carry||positive(u.carry)&&(K.resources.includes(u.cargo)||settings.dynasty&&u.type==='merchant'&&u.cargo==='mixed'))
      job(u)
      if(u.marchPace!=null)fail(settings.living&&positive(u.marchPace)&&u.marchPace<=K.units[u.type].speed)
      if(u.searchFor!=null)fail(settings.living&&['scout','healer'].includes(u.type)&&id(u.searchFor)&&s.relics.some(r=>r.id===u.searchFor))
      if(u.rescue)fail(settings.frontier&&point(u.rescue)&&id(u.rescue.foe)&&positive(u.rescue.returnBy))
      if(u.job==='groundShot')fail(settings.edition>=98&&u.type==='onager'&&point(u.order))
      if(u.guardPost!=null)fail(settings.edition>=101&&id(u.guardPost)&&K.musterTypes.includes(u.type)&&
        s.teams[u.team].guards?.some(p=>p.serial===u.guardPost&&p.counts[u.type]>0))
      if(u.beforeGuard!=null)fail(!!u.guardPost&&contains(K.stances,u.beforeGuard))
      if(u.siegeLead!=null)fail(settings.edition>=101&&id(u.siegeLead)&&K.riders.has(u.type))
      if(u.waitForSiege!=null)fail(!!u.siegeLead&&positive(u.waitForSiege)&&u.waitForSiege<=s.clock+7)
      if(u.flankStep!=null)fail(settings.edition>=101&&int(u.flankStep,3))
      if(u.lastAction?.point!=null)fail(settings.edition>=101&&u.lastAction.key==='blocked'&&point(u.lastAction.point))
      if(u.mending!=null)fail(settings.edition>=97&&u.type==='villager'&&u.job==='repair'&&u.mending===true)
      if(K.units[u.type].edition)fail(settings.edition>=K.units[u.type].edition)
      if(u.job==='care')fail(settings.frontier&&u.type==='villager'&&point(u.order))
      if(u.respondTo!==undefined)fail(settings.frontier&&id(u.respondTo)&&positive(u.respondUntil))
      if(u.job==='hunt')fail(settings.frontier&&id(u.target))
      if(u.previousJob)job(u.previousJob)
      if(u.afterDeposit)job(u.afterDeposit)
      for(const k of ['convoy','anchor','pathEnd'])if(u[k])fail(point(u[k]))
      if(u.stance)fail(contains(K.stances,u.stance))
      if(u.formation)fail(contains(K.formations,u.formation))
      if(u.transit!=null)fail(array(u.transit,24)&&u.transit.every(point))
      const d=u.duty
      if(d)fail(d.kind==='escort'?id(d.target)&&Number.isFinite(d.angle):d.kind==='patrol'&&array(d.points,24)&&d.points.length>1&&d.points.every(point)&&int(d.next,d.points.length-1))
      if(u.flock!=null)fail(u.type==='scout'&&array(u.flock,6)&&u.flock.every(f=>point(f)&&id(f.id)&&f.team===u.team&&validLegs(f.path)))
      if(u.pen!=null)fail(array(u.pen,6)&&u.pen.every(point))
      fail(parent?u.inside===parent.id&&u.team===parent.team&&u.job==='inside'&&(parent.type==='dock'?u.type==='fishing':!K.sailing(u)):!u.inside&&u.job!=='inside')
      fail(!K.sailing(u)||(K.waterMap(s.map)||s.scenario?.plan.paint?.some(p=>p.type==='water')))
      K.checkJourney(s,u)
      if(u.freight)fail(settings.dynasty&&u.type==='merchant'&&K.freight.includes(u.freight))
      if(u.passengers!=null){
        fail(!parent&&u.type==='ferry'&&array(u.passengers,K.units.ferry.seats+(s.teams[u.team].learned.includes('holds')?4:0)))
        for(const o of u.passengers)unit(o,u)
      }
      if(u.waitBoat!=null)fail(settings.strategy&&u.waitBoat===true&&u.job==='embark'&&id(u.target))
      if(u.shuttle!=null){
        const trip=u.shuttle
        fail(settings.strategy&&['board','land'].includes(u.job)&&u.type==='ferry'&&point(trip)&&point(trip.from)&&
          (trip.realm==null||player(trip.realm)||trip.realm===-1)&&
          K.passageActions.has(trip.action)&&int(trip.since,s.tick)&&(trip.arrived==null||int(trip.arrived,s.tick))&&
          (trip.target==null||id(trip.target))&&(trip.retry==null||trip.retry===true))
      }
      if(u.job==='board'||u.job==='land')fail(u.type==='ferry'&&Array.isArray(u.passengers)&&point(u.beach?.water)&&point(u.beach?.land))
    }
    const serials=new Set()
    for(const b of s.structures){
      entity(b,'building')
      if(K.buildings[b.type]?.edition)fail(settings.edition>=K.buildings[b.type].edition)
      if(b.nextWarning!=null)fail(b.type==='outpost'&&positive(b.nextWarning))
      fail(player(b.team)&&contains(K.buildings,b.type)&&positive(b.hp)&&array(b.queue,K.queueMax)&&positive(b.progress))
      fail(typeof b.done==='boolean'&&numberKeys(b,['r','cool','hit','scan'])&&b.r>0&&b.r<256&&(!b.rally||point(b.rally)))
      if(b.floor!==undefined)fail(!settings.heritage&&!!settings.housing&&b.done&&b.type==='house'&&[1,2].includes(b.floor)&&s.teams[b.team].age>b.floor)
      if(b.type==='dock')fail((K.waterMap(s.map)||s.scenario?.plan.paint?.some(p=>p.type==='water')))
      if(b.previous)fail(contains(K.buildings,b.previous.type))
      if(b.ashlar!=null)fail(settings.marches&&b.ashlar===true&&!b.done&&['palisade','woodGate'].includes(b.type))
      for(const q of b.queue){
        fail((q.type==='age'||contains(K.units,q.type)||contains(K.techs,q.type))&&positive(q.time)&&q.time>0&&positive(q.elapsed)&&id(q.serial)&&q.serial<s.nextOrder&&!serials.has(q.serial))
        if(q.guardPost!=null)fail(settings.edition>=101&&id(q.guardPost)&&K.musterTypes.includes(q.type)&&!q.muster&&
          s.teams[b.team].guards?.some(p=>p.serial===q.guardPost&&p.counts[q.type]>0))
        if(q.muster!==undefined)fail(settings.commanders&&q.muster===true&&K.musterTypes.includes(q.type))
        serials.add(q.serial)
        if(q.type==='age')fail(b.type==='hall'&&q.age===s.teams[b.team].age+1&&q.age<=s.maxAge&&[0,1].includes(q.choice))
        const tech=K.techs[q.type]
        if(tech?.dwelling)fail(!settings.heritage&&!!settings.housing&&b.type==='house'&&b.done&&b.queue.length===1&&
          tech.dwelling===(b.floor||0)+1&&tech.age<=s.teams[b.team].age&&q.time===tech.time&&
          K.resources.every(k=>(q.cost?.[k]||0)===(tech.cost[k]||0)))
        if(contains(K.units,q.type))fail(K.buildings[b.type].train?.includes(q.type))
        fail(record(q.cost)&&Object.entries(q.cost).every(([key,x])=>K.resources.includes(key)&&positive(x)))
      }
      if(b.garrison!=null){
        const bonus=['hall','castle','tower'].includes(b.type)&&s.teams[b.team].learned.includes('belfry')?4:0
        fail(array(b.garrison,(K.buildings[b.type].shelter||0)+bonus))
        for(const u of b.garrison)unit(u,b)
      }
    }
    for(const u of s.units)unit(u)
    for(const o of s.nodes){
      entity(o,'node')
      fail(contains(K.goods,o.type)&&o.type!=='farm'&&positive(o.amount)&&numberKeys(o,['w','r']))
      for(const field of ['fellAt','carvedAt'])if(o[field]!=null)fail(settings.frontier&&K.beast(o)&&o.claimed&&positive(o[field])&&o[field]<=s.clock)
      if(o.meadow)fail(settings.frontier&&o.type==='sheep'&&point(o.meadow))
      if(o.breed!=null)fail(o.type==='sheep'&&['cow','goat'].includes(o.breed))
      if(K.wild(o.type))fail(point(o.den)&&positive(o.alert))
    }
    for(const f of s.fish){entity(f,'shoal');fail(f.type==='fish'&&positive(f.amount)&&(!f.pen||settings.dynasty&&player(f.team)))}
    for(const p of s.posts){entity(p,'post');fail(p.type==='post')}
    for(const r of s.relics){entity(r,'relic');fail(r.type==='relic'&&!(r.temple&&r.carrier))}
    for(const d of s.decor)fail(point(d)&&['well','cart','fence','flowers','crag'].includes(d.type)&&(!d.style||['peak','bluff','headland'].includes(d.style)))
    for(const t of s.teams)if(!t.out&&t.home)fail(s.structures.some(b=>b.team===t.id&&b.id===t.home&&b.type==='hall'))
    return s
  }
  const scores=K.speeds
  // A portable solo checkpoint includes the viewpoint and the compact log.
  // Old local slots stay readable, file imports require the current envelope.
  function readSolo(data){
    fail(data?.format==='kronenfurt.solo'&&compatible(data.ruleset),K.t('Wähle eine Einzelspieler-Datei dieser Version.'))
    const s=validateSnapshot(data.game)
    fail(!s.result&&int(data.me,s.teams.length-1)&&s.humans.includes(data.me)&&scores.includes(data.speed)&&typeof data.paused==='boolean')
    fail(inWorld(K.dimensions(s.settings))(data.camera)&&Number.isFinite(data.camera.zoom)&&data.camera.zoom>0&&data.camera.zoom<16)
    const selection=ids=>array(ids,K.selectionMax)&&ids.every(x=>int(x))
    fail(selection(data.selection)&&record(data.groups)&&Object.entries(data.groups).every(([k,v])=>/^[0-9]$/.test(k)&&selection(v)))
    if(data.tape){
      const {initial,end}=K.checkTape(data.tape)
      fail(end===s.tick&&initial.seed===s.seed&&initial.mode===s.mode&&initial.map===s.map&&initial.humans.join()===s.humans.join())
    }
    return data
  }
  function roomSave(game,speed,paused,coop=false){
    const state=game.snapshot()
    for(const n of state.nodes){delete n.sent;delete n.wasClaimed;delete n.wasLed}
    const shared=game.settings.shared===true
    return {format:'kronenfurt.room',ruleset,speed,paused,places:coop||shared?[0,1]:state.humans.slice(),...(coop?{coop:true}:{}),...(shared?{shared:true}:{}),state,tape:game.recorder?.export(game,true)}
  }
  function readRoom(data){
    fail(data?.format==='kronenfurt.room'&&compatible(data.ruleset),K.t('Wähle einen Netzwerkspielstand dieser Version.'))
    const s=validateSnapshot(data.state)
    fail(data.shared===s.settings.shared)
    fail(!s.result&&!s.scenario&&(!s.mission&&!data.coop||data.coop===true&&s.mission),K.t('Dieser Spielstand kann nicht als Netzwerkpartie fortgesetzt werden.'))
    fail(scores.includes(data.speed)&&typeof data.paused==='boolean'&&s.humans.includes(0)&&array(data.places,s.teams.length)&&data.places.join()===(data.coop||data.shared?'0,1':s.humans.join()))
    const game=new K.Game({snapshot:clone(s)})
    if(data.tape){
      fail(data.tape.end===game.tick&&data.tape.initial?.seed===game.seed&&data.tape.initial?.mode===game.mode)
      new K.Recorder(game,data.tape)
    }
    return {speed:data.speed,paused:data.paused,places:data.places.slice(),game}
  }
  Object.assign(K,{gameTitle,release,ruleset,compatible,validateSnapshot,readSolo,roomSave,readRoom,clone,checkPlain,check:fail})
})(globalThis.KF)
