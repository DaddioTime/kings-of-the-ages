'use strict'
;((K)=>{
  const {buildings,units,nearest}=K
  // All human orders pass through the same ownership, quantity, visibility
  // and cost checks in the local game and in a network room.
  // Opt in without relocating a single tree or modifying a stored replay.
  // This local order is never accepted by the network server.
  const canAdoptVillage=(g,id)=>!g.settings.housing&&!g.scenario&&!g.mission&&!g.result&&
    g.humans.length===1&&g.humans[0]===id&&g.teams[id]&&!g.teams[id].out
  K.canAdoptVillage=canAdoptVillage
  K.dismissable=(u,id)=>u?.kind==='unit'&&u.team===id&&u.hp>0&&!u.inside&&u.type!=='king'&&!u.passengers?.length
  K.canAdoptMarches=(g,id)=>!!g.settings.heritage&&!g.settings.marches&&g.humans.length===1&&g.humans[0]===id&&!g.result&&!g.teams[id].out
  K.canAdoptReigns=(g,id)=>!!g.settings.marches&&!g.settings.reigns&&!g.scenario&&!g.mission&&
    g.humans.length===1&&g.humans[0]===id&&!g.result&&!g.teams[id].out
  K.canAdoptBanks=(g,id)=>!!g.settings.shores&&!g.settings.bankWalls&&
    g.humans.length===1&&g.humans[0]===id&&!g.result&&!g.teams[id].out
  K.canAdoptStrategy=(g,id)=>!!g.settings.bankWalls&&!g.settings.strategy&&
    g.humans.length===1&&g.humans[0]===id&&!g.result&&!g.teams[id].out
  function issue(g,id,cmd){
    const {action,type,target,point}=cmd||{}
    const err=error=>({error})
    const invalid=()=>err(K.t('Dieser Auftrag ist nicht möglich.'))
    const own=g.teams[id]
    if(!own||own.out||g.result||typeof action!=='string')return invalid()
    if(cmd.assist!=null&&!K.validBuildAssist(cmd))return invalid()
    const o=g.get(target)
    const owns=o&&o.team===id&&o.hp>0
    const choice=cmd.choice===1?1:0
    const ids=Array.isArray(cmd.ids)?Array.from(new Set(cmd.ids)).slice(0,K.selectionMax):[]
    let group=ids.map(i=>g.get(i)).filter(u=>u&&u.kind==='unit'&&u.team===id&&u.hp>0)
    const workers=group.filter(u=>u.type==='villager')
    const pts=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.y>=0&&p.x<=g.W&&p.y<=g.H
    const ok=()=>{g.begin();return {}}
    if(g.peaceLeft()&&['attack','convert'].includes(action))return err(g.truceText())
    if(g.settings.edition>=101&&K.settlementOrders.has(action)){
      if(point!=null&&!pts(point)||action==='quarter'&&!pts(point)||ids.length!==group.length)return invalid()
      return g.settlementOrder(id,cmd,group,workers,invalid,ok)
    }
    if(action==='groundShot'){
      if(!(g.settings.edition>=98)||!pts(point)||!group.length||ids.length!==group.length||
        !group.every(u=>u.type==='onager'&&!u.inside)||!g.terrain.inside(point.x,point.y))return invalid()
      if(g.peaceLeft())return err(g.truceText())
      if(!g.charted(point,id))return err(K.t('Erkunde zuerst die Gegend.'))
      for(const u of group){
        g.setJob(u,'groundShot')
        u.order={x:point.x,y:point.y}
      }
      return ok()
    }
    if(action==='mendPolicy'||action==='sealCut'){
      if(!(g.settings.edition>=97))return invalid()
      if(action==='mendPolicy'){
        if(![0,1].includes(cmd.choice))return invalid()
        own.autoMend=!!choice
        if(!choice)for(const u of g.people(id,'villager'))if(u.mending)g.setJob(u,'idle')
        return ok()
      }
      if(!pts(point)||!Number.isSafeInteger(cmd.serial))return invalid()
      return g.confirmCut(id,cmd)
    }
    if(action==='adoptCaptains'){
      if(!K.canAdoptCaptains(g,id))return invalid()
      g.settings=K.setupOptions({...g.settings,captains:true},g.mode,false,true)
      // Legacy campaigns may have a wave without an origin or damage ledger.
      for(const team of g.teams)if(team.ai.counsel)delete team.ai.counsel.expedition
      return {}
    }
    if(action==='adoptCommanders'){
      if(!K.canAdoptCommanders(g,id))return invalid()
      g.settings=K.setupOptions({...g.settings,commanders:true},g.mode,false,true)
      return {}
    }
    if(action==='muster'){
      if(!g.settings.commanders||!g.humans.includes(id)||!g.setMuster(id,cmd.muster))return invalid()
      return ok()
    }
    if(action==='adoptStrategy'){
      if(!K.canAdoptStrategy(g,id))return invalid()
      g.settings=K.setupOptions({...g.settings,strategy:true},g.mode,false,true)
      return {}
    }
    if(action==='adoptBanks'){
      if(!K.canAdoptBanks(g,id))return invalid()
      // Record the switch like a normal order so earlier replay frames
      // keep their original routes, including the old open bank.
      g.settings=K.setupOptions({...g.settings,bankWalls:true},g.mode,false,true)
      g.rebuild()
      g.vision?.update()
      return {}
    }
    if(action==='adoptReigns'){
      if(!K.canAdoptReigns(g,id))return invalid()
      // Keep every entity, timer and explored cell. The formation of the
      // starting flock applies to freshly generated maps only.
      g.settings=K.setupOptions({...g.settings,reigns:true},g.mode,false,true)
      return {}
    }
    if(action==='adoptMarches'){
      if(!K.canAdoptMarches(g,id))return invalid()
      // Normalise the key order exactly as on restore. The deterministic
      // replay stamp includes the order of settings in the saved snapshot.
      const weather=g.settings.weather==='change'?'clear':g.settings.weather
      g.settings=K.setupOptions({...g.settings,weather,marches:true},g.mode,false,true)
      for(const t of g.teams)if(t.age>=2)g.improve(t.id,()=>g.stonework(t.id))
      g.nav.resources()
      g.rebuild()
      g.vision?.update()
      return {}
    }
    if(action==='dismiss'){
      if(!ids.length||!Array.isArray(cmd.ids)||ids.length!==cmd.ids.length||ids.length!==group.length||
        !group.every(u=>K.dismissable(u,id)))return err(K.t('Diese Auswahl kann nicht entlassen werden.'))
      for(const u of group){u.dismissed=true;u.hp=0}
      g.cleanup()
      g.vision?.update()
      return ok()
    }
    if(action==='adoptVillage'){
      if(!canAdoptVillage(g,id))return invalid()
      g.settings={housing:5,expanse:false,...g.settings}
      return {}
    }
    if(action==='diplomacy'&&Number.isInteger(target))return err(g.diplomacy(id,target,type))
    if(action==='pilgrimage'&&g.valley&&group.length===1)return err(g.searchFor(group[0],o))
    if(action==='unseal')return err(g.unseal(id,o,g.get(cmd.dest)))
    if(action==='flock'&&owns&&o.type==='pasture'&&o.done&&g.valley)return err(g.tendFlock(o,type))
    if(action==='sow'&&owns)return err(g.sow(o))
    if(action==='autoSeed'&&owns&&o.type==='mill'&&o.done){
      if(g.settings.heritage)return err(K.t('Äcker werden immer automatisch neu bestellt.'))
      own.autoSeed=!own.autoSeed
      g.tell(id,own.autoSeed?K.t('Automatische Aussaat aktiviert.'):K.t('Automatische Aussaat ausgeschaltet.'),'field',o)
      return ok()
    }
    if(action==='bell'&&owns&&o.type==='hall'&&o.done)return g.ringBell(id)
    if(action==='resign'&&g.humans.length===1){
      g.finish(g.enemies(id)[0]?.id??g.teams.find(t=>!g.allied(id,t.id)&&!t.out)?.id??-1,'giveup')
      return {}
    }
    if(action==='giveup'){g.eliminate(id);g.cleanup();return {}}
    if(g.settings.dynasty&&['sketch','planWork','erasePlan','movePlan'].includes(action)){
      if(action==='movePlan'&&(!g.settings.marches||!Number.isSafeInteger(target)))return invalid()
      if((action==='sketch'||action==='movePlan'||point!=null)&&!pts(point)||cmd.start!=null&&!pts(cmd.start))return invalid()
      return g.layoutOrder(id,cmd,workers)
    }
    if(action==='build'){
      if(!Object.hasOwn(buildings,type)||!pts(point))return invalid()
      // These fields are recorded with the order. Older replays retain their
      // original automatic reassignment and unrestricted drag behaviour.
      const {batch}=cmd,resume=cmd.resumeWork===true,append=!!cmd.append
      if(batch!==undefined&&(!K.canBatch(type)||!Number.isInteger(batch)||batch<1||batch>9))return invalid()
      if(resume&&ids.length&&(!workers.length||workers.some(u=>u.inside)))
        return err(K.t('Der Bautrupp ist nicht mehr verfügbar. Wähle neue Siedler.'))
      const anchor=type==='farm'&&!cmd.start&&g.farmAnchor(id,point,o)
      if(type==='farm'&&cmd.assist&&g.settings.dynasty){
        if(cmd.start!=null&&!pts(cmd.start))return invalid()
        const plan=g.fieldPlan(id,{anchor,point,start:cmd.start,workers,batch,append})
        if(plan.error)return err(plan.error)
        return g.startSites(id,plan.tiles,plan.cost,plan.workers,append,true,true)
      }
      if(anchor||g.valley&&K.isPlot(type)&&pts(cmd.start))
        return g.buildPlots(id,type,cmd.start||point,point,workers,append,anchor,batch,resume)
      if(cmd.ring===true&&g.settings.heritage&&buildings[type]?.line)
        return g.buildLine(id,type,point,point,workers,append,cmd.withGate===true,true,resume)
      if(K.isStroke(type)&&pts(cmd.start))return g.buildLine(id,type,cmd.start,point,workers,append,cmd.withGate===true,false,resume)
      return g.build(id,type,point,workers,append,choice,resume)
    }
    if(['demolish','cancelSite','reinforce'].includes(action)){
      if(!owns||cmd.ids!=null&&(!Array.isArray(cmd.ids)||cmd.ids.length>K.selectionMax))return invalid()
      const targets=[target,...ids]
      if(action==='reinforce')return g.reinforce(id,targets)
      return action==='cancelSite'?g.cancelSites(id,targets):g.demolish(id,targets)
    }
    if(g.settings.dynasty){
      if(action==='resumeShift'){
        if(target!=null&&(!owns||o.type!=='hall'||!o.done))return invalid()
        return g.resumeShift(id,o)
      }
      if(action==='seekRefuge')return g.seekRefuge(id,group.filter(u=>u.type==='villager'||u.type==='fishing'))
      if(action==='deliverNow')return g.deliverNow(group)
      if(action==='releaseRelic')return g.releaseRelic(group.find(u=>u.relic))
    }
    if(action==='leave'&&owns&&o.kind==='building')return err(g.leave(o))
    if(action==='shelter'&&owns&&o.kind==='building')return err(g.shelter(group,o))
    if(action==='seaway'&&g.sea)return err(g.setSeaway(id,o,g.get(cmd.dest)))
    if(action==='link')return err(g.linkMarkets(id,o,g.get(cmd.dest)))
    if(action==='reply')return err(g.respond(id,!!cmd.decline))
    if(action==='signal'&&pts(point))return err(g.signal(id,point))
    if(action==='trade')return err(g.trade(id,type,!!cmd.sell))
    if(action==='request')return err(g.request(id,target,type))
    if(action==='tribute')return err(g.tribute(id,target,type))
    if(action==='ship')return err(g.ship(id,type))
    if(['queue','cancel','gate','rally'].includes(action)){
      if(!owns||o.kind!=='building')return invalid()
      if(action==='queue'){
        if(type!=='age'&&!Object.hasOwn(units,type)&&!Object.hasOwn(K.techs,type))return invalid()
        let n=0,error=''
        const count=cmd.multi&&Object.hasOwn(units,type)?5:1
        const buildingsToUse=[o,...ids.filter(i=>i!==o.id).map(i=>g.get(i)).filter(b=>b?.type===o.type&&b.team===id&&b.done)]
        if(cmd.multi&&K.techs[type]?.dwelling&&o.type==='house'){
          // Each house needs its own work order. Stop before paying for
          // expansions that would only add capacity beyond the limit.
          let room=g.limit-g.cap(id)-g.pendingHousing(id)
          for(const b of buildingsToUse){
            if(room<=0)break
            if(b.queue.length||g.houseStep(b)!==type)continue
            error=g.enqueue(b,type)
            if(error)break
            n++;room-=g.growth(id,type)
          }
          if(!n&&!error)error=room<=0?K.t('Die laufenden Bauten erreichen die Bevölkerungsgrenze.'):g.canQueue(o,type)
          return {n,error}
        }
        const detail={}
        for(;n<count;n++){
          const b=buildingsToUse.filter(b=>!g.canQueue(b,type)).sort((a,b)=>g.settings.dynasty?K.remaining(a)-K.remaining(b)||a.id-b.id:a.queue.length-b.queue.length)[0]||o
          error=g.enqueue(b,type,choice,detail)
          if(error)break
        }
        return {error,n,...detail}
      }
      if(action==='cancel'){
        const index=cmd.serial!=null?o.queue.findIndex(q=>q.serial===cmd.serial):cmd.index
        if(!Number.isInteger(index)||!o.queue[index])return err(K.t('Der Auftrag ist nicht mehr in Arbeit.'))
        g.cancel(o,index);return {}
      }
      if(action==='gate'&&K.isGate(o.type)){g.toggleGate(o);return {}}
      if(action==='rally'&&buildings[o.type].train&&pts(point)){
        const dest=g.get(cmd.dest)
        if(o.type==='dock'&&dest?.type==='dock'&&dest!==o)return err(g.setSeaway(id,o,dest))
        if(o.type==='dock'&&dest!==o&&!g.connected(o,point))return err(K.t('Wähle einen Treffpunkt auf diesem See.'))
        if(o.type==='market'&&g.partner(dest,id))return err(g.linkMarkets(id,o,dest))
        o.rally=dest===o?null:{x:point.x,y:point.y,target:g.visible(dest,id)?dest.id:0}
        return {}
      }
      return invalid()
    }
    if(action==='unassign'){
      const u=g.people(id,'villager').find(w=>w.target===target)
      if(!u)return err(K.t('Hier arbeitet gerade niemand.'))
      g.send(u,g.position(id)||g.homes[id]);return ok()
    }
    if(action==='care'&&g.settings.frontier&&workers.length){
      const stop=workers.every(u=>u.job==='care'||u.afterDeposit?.job==='care')
      for(const u of workers){
        if(stop){delete u.afterDeposit;g.setJob(u,u.carry?'deliver':'idle')}
        else if(u.job!=='care'&&u.afterDeposit?.job!=='care')g.scheduleCare(u)
      }
      return ok()
    }
    if(action==='hunt'&&g.settings.frontier&&o?.kind==='node'&&K.wild(o.type)&&!o.claimed&&g.source(o,id)&&g.visible(o,id)){
      const hunters=group.filter(u=>units[u.type].attack&&!units[u.type].civil&&!units[u.type].vehicle&&!units[u.type].ship&&!u.inside)
      if(!hunters.length)return err(K.t('Wähle einen Späher, einen Siedler oder deine Truppen zur Jagd.'))
      for(const u of hunters){delete u.after;g.setJob(u,'hunt',o.id)}
      return ok()
    }
    if(action==='herd'){
      if(o?.type!=='sheep'||o.claimed||!g.source(o,id)||!g.visible(o,id))return err(K.t('Wähle ein frei weidendes Schaf.'))
      const scouts=group.filter(u=>u.type==='scout')
      const u=nearest(scouts.length?scouts:g.people(id,'scout'),o,s=>scouts.length||s.job==='idle'||s.job==='explore')
      if(!u)return err(K.t('Du brauchst einen freien Späher.'))
      delete u.after
      g.setJob(u,'herd',o.id)
      return ok()
    }
    if(!group.length)return err(K.t('Wähle zuerst eine eigene Einheit.'))
    if(action==='embark'&&g.sea&&owns)return err(g.embarkFleet(group,o))
    if(action==='land'&&g.sea&&pts(point))return err(g.settings.dynasty?g.landFleet(group,point):g.cross(group.find(u=>u.type==='ferry'),point))
    if(action==='netPen'&&g.sea)return g.netPen(id,group)
    if(action==='freight'&&g.sea)return g.setFreight(id,group,type)
    if(action==='fireBlast'&&g.settings.edition>=99){
      if(g.peaceLeft())return err(g.truceText())
      if(!group.every(u=>u.type==='blastShip'&&!u.inside)||ids.length!==group.length)return invalid()
      return group.filter(u=>g.detonate(u)).length?ok():err(K.t('Kein sichtbarer Gegner im Sprengradius.'))
    }
    if(action==='fish'&&(g.sea||g.settings.edition>=99)){
      if(target&&!o||o&&(o.kind!=='shoal'||!g.visible(o,id)))return invalid()
      const fishing=group.filter(u=>u.type==='fishing'&&g.goFishing(u,o))
      if(workers.length&&o&&g.settings.edition>=99){
        for(const u of workers)if(g.angleFromBank(u,o))fishing.push(u)
        if(!fishing.length)return err(K.t('Kein freier Uferplatz. Für tiefes Wasser und Fischzuchten brauchst du ein Fischerboot.'))
      }
      return fishing.length?ok():err(K.t('Wähle ein Fischerboot und Fische auf demselben See.'))
    }
    if(action==='seaRoute'&&g.sea){
      const boats=group.filter(u=>u.type==='merchant'&&g.seaRoute(u,o))
      return boats.length?ok():err(K.t('Du brauchst ein Handelsschiff und zwei verbündete Häfen an diesem See.'))
    }
    if(action==='stance')return err(g.changeStance(group,type))
    if(action==='formation')return err(g.changeFormation(group,type))
    if(action==='patrol'&&pts(point))return err(g.setDuty(group,'patrol',point,!!cmd.append))
    if(action==='escort'&&o?.kind==='unit'&&g.allied(id,o.team)&&o.hp>0)return err(g.setDuty(group,'escort',o))
    if(action==='deploy'){
      const engines=group.filter(u=>u.type==='engine')
      if(!engines.length)return invalid()
      const deploy=engines.some(u=>!u.deployed)
      if(!engines.filter(u=>g.fold(u,deploy)).length)return err(K.t('Der Wechsel läuft bereits.'))
      return ok()
    }
    if(g.settings.strategy&&g.terrain.regions&&K.passageActions.has(action)&&
        (action==='attack'?o&&g.visible(o,id)&&g.hostile(id,o.team):pts(point))){
      const raid=['engage','secure','raidVillage'].includes(action)
      if(raid&&g.peaceLeft())return err(g.truceText())
      // Inter-island orders are resolved by the simulation, identically on
      // host, clients and replay. A hidden target never reveals a destination.
      const destination=action==='attack'?o:point
      const eligible=raid?group.filter(u=>!K.sailing(u)&&!u.relic&&
        (K.canFight(u)||u.type==='healer')&&(action==='engage'||!['stand','passive'].includes(u.stance))):
          action==='attack'?group.filter(u=>units[u.type].attack||u.type==='healer'):group
      if(raid&&!eligible.some(K.canFight))return err(K.t('Wähle kampfbereite Landtruppen.'))
      if(action==='attack'&&!eligible.some(u=>units[u.type].attack))return err(K.t('Wähle kampfbereite Landtruppen.'))
      // Stage queued orders until the immediate passengers have a crossing.
      // A rejected command never appears in a replay, so it must not mutate
      // even the units that could have queued their part of the trip.
      const queued=new Set()
      const next=action==='attack'?{action,target}:{action,point:{x:destination.x,y:destination.y}}
      if(cmd.append&&!raid){
        const shore=g.islandHere(destination)
        for(const u of eligible)if(!K.sailing(u)&&(u.job==='embark'||g.islandHere(u)!==shore)&&g.canDefer(u,next))
          queued.add(u)
      }
      const now=queued.size?eligible.filter(u=>!queued.has(u)):eligible
      const route=g.arrangePassage(id,now,action,destination,action==='attack'?o:null)
      if(route?.error)return err(route.error)
      for(const u of queued)g.defer(u,next,true)
      if(route||queued.size)group=route?.local||group.filter(u=>!queued.has(u))
      if(route?.booked&&g.settings.captains&&!cmd.append){
        const ships=g.coverPassage(ids.map(k=>g.get(k)).filter(u=>u?.kind==='unit'&&u.team===id&&u.hp>0),route.transports)
        if(ships.size)group=group.filter(u=>!ships.has(u))
      }
      if(route?.booked||queued.size){
        // A selected ferry now owns a pickup order. A second water move
        // would overwrite it. Healers alone at the destination stay put.
        if(action==='move'||action==='march')group=group.filter(u=>!K.sailing(u))
        if(!group.length||raid&&!group.some(K.canFight))return ok()
      }
    }
    if((g.settings.reigns&&['secure','raidVillage'].includes(action)||g.settings.strategy&&action==='engage')&&pts(point)){
      const via=g.settings.commanders&&action==='secure'&&pts(cmd.start)&&g.charted(cmd.start,id)?cmd.start:null
      const arrival=cmd.arrival
      if(arrival!=null&&(!g.settings.commanders||action!=='secure'||!Number.isSafeInteger(arrival)||arrival<=g.tick||arrival>g.tick+36000))return invalid()
      return err(g.orderOperation(id,group,point,action,via,arrival))
    }
    if(['move','march'].includes(action)&&pts(point)){
      const ships=group.filter(K.sailing),land=group.filter(u=>!K.sailing(u))
      if(ships.length){
        const nearby=g.sea?.closest(point,ships[0])
        if(nearby&&K.dist(nearby,point)<110){
          const valid=ships.filter(u=>g.connected(u,nearby))
          if(valid.length)g.moveGroup(valid,nearby,action==='march',!!cmd.append)
          else if(!land.length)return err(K.t('Dieses Ziel liegt auf einem anderen See.'))
        }else if(!land.length)return err(K.t('Wähle eine Stelle auf dem Wasser.'))
      }
      if(land.length)g.moveGroup(land,point,action==='march',!!cmd.append)
      return {}
    }
    if(['automatic','stand','halt','explore'].includes(action)){
      for(const u of group){
        delete u.after;delete u.duty;delete u.returning
        if(action==='stand')g.hold(u)
        else if(action==='automatic'&&u.type==='villager'){u.pref='';g.setJob(u,u.carry?'deliver':'auto')}
        else if(action==='explore'&&u.type==='scout')g.setJob(u,'explore')
        else g.setJob(u,'idle')
      }
      return ok()
    }
    // The council lists neutral trading posts before their land is charted.
    // A route can target one without granting vision around the destination.
    if(action==='convert'){
      const issue=g.conversionIssue(id,group)
      if(issue&&(!o||!g.visible(o,id)||g.settings.marches||!group.some(u=>g.canConvert(u,o))))return err(issue)
      if(!o||!g.visible(o,id)||o.kind!=='unit')return err(K.t('Klicke direkt auf einen sichtbaren gegnerischen Siedler oder Soldaten.'))
      if(!g.hostile(id,o.team))return err(K.t('Nur Einheiten eines gegnerischen Reiches können übertreten.'))
      const u=nearest(group,o,u=>g.canConvert(u,o))
      return err(g.convert(u,o))
    }
    if(!o||!(action==='route'&&o.kind==='post')&&!g.visible(o,id))return invalid()
    if(action==='construct'&&owns&&(o.kind==='building'||g.mechanic(o,id))&&workers.length){
      const assist=cmd.assist===true
      const crew=assist&&o.kind==='building'&&g.checksBuildingCrew(o.type)?
        g.buildingCrew(id,[o],workers):{chosen:workers}
      if(crew.error)return err(crew.error)
      for(const u of crew.chosen){
        if(assist&&cmd.append&&!o.done&&o.kind==='building'&&u.job==='build'&&!u.after?.length){
          if(u.target!==o.id&&!u.sites.includes(o.id)&&u.sites.length<6500)u.sites.push(o.id)
          u.buildArea??={x:o.x,y:o.y}
        }else if(!g.defer(u,assist?{action,target,assist}:{action,target},cmd.append))
          g.construct(u,o,cmd.resumeWork===true,assist)
      }
      return ok()
    }
    if(action==='harvest'&&workers.length&&g.source(o,id)){
      if(own.savedTrees?.includes(target))return err(K.t('Dieser Baum schützt die Mauer. Gib ihn zuerst frei.'))
      let accepted=false
      for(const u of workers)if(g.defer(u,{action,target},cmd.append)||g.harvest(u,o))accepted=true
      return accepted?ok():err(K.t('Der Acker ist bereits besetzt.'))
    }
    if(action==='deliver'&&owns&&workers.length){
      for(const u of workers)if(u.carry&&g.accepts(o,u.cargo,id)){
        g.setJob(u,'deliver',u.target);u.drop=o.id
      }
      return ok()
    }
    if(action==='attack'&&g.hostile(id,o.team)){
      const escort=group.find(u=>units[u.type].attack)
      for(const u of group){
        if(g.defer(u,{action,target},cmd.append))continue
        if(u.type==='healer'&&escort)g.assist(u,escort)
        else{
          g.attack(u,o)
          if(g.settings.marches&&group.length>=24&&o.kind==='building'&&u.job==='attack'&&!K.sailing(u))u.convoy={x:o.x,y:o.y}
        }
      }
      return ok()
    }
    if(action==='relic'){
      if(o.kind==='relic')return err(g.pickup(nearest(group,o,u=>u.type==='healer'&&!u.relic),o))
      const u=group.find(u=>u.type==='healer'&&u.relic)
      if(u)return err(g.bringRelic(u,o))
      return invalid()
    }
    if(action==='heal'){
      let any=false
      for(const u of group)if(g.assist(u,o)){delete u.after;any=true}
      return any?ok():err(K.t('Wähle eine lebende eigene oder verbündete Einheit.'))
    }
    if(action==='route'&&g.partner(o,id)){
      let any=false
      for(const u of group)if(g.tradeRoute(u,o)){delete u.after;any=true}
      return any?ok():err(K.t('Du brauchst einen eigenen Markt und einen Karren.'))
    }
    return invalid()
  }
  K.issue=(g,id,cmd)=>{
    const answer=issue(g,id,cmd)
    // This marker is carried by new orders only. Older recordings keep
    // their original return-before-help behaviour and their checksums.
    if(cmd?.assist&&cmd.action==='build'&&answer.builders){
      for(const uid of answer.builders){
        const u=g.get(uid),b=g.get(u.target)
        if(b&&u.job==='build'&&(!cmd.append||!u.buildArea))u.buildArea={x:b.x,y:b.y}
      }
    }
    if(g.recorder&&(!answer.error||answer.n>0))g.recorder.accept(g,id,cmd)
    return answer
  }
})(globalThis.KF)
