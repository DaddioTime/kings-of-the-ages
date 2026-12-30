'use strict'
;((K)=>{
  const {dist,nearest,buildings,resources,random}=K
  const buildersAvailable=u=>!u.guard&&!['repair','build'].includes(u.job)
  // Allocate labour where the next order needs it. One reassignment per
  // interval prevents distant workers from walking back and forth forever.
  function balance(g,t,workers,want){
    const id=t.id,res=t.resources,ai=t.ai
    if(ai.balance>g.clock)return
    ai.balance=g.clock+11
    const targets=t.age===1?{food:370,wood:270,gold:workers.length>=7?52:0,stone:0}:
      {food:300,wood:g.has(id,'range')?250:415,gold:225,stone:g.has(id,'castle')?115:225}
    if(ai.counsel)for(const key of ai.counsel.lacking)targets[key]+=targets[key]?120:0
    if(want)for(const k of resources)targets[k]+=(want.cost[k]||0)*.5
    if(g.valley&&t.age>1){
      if(ai.persona==='master')targets.stone+=160
      if(ai.persona==='pilot')targets.wood+=130
      if(ai.persona==='prior')targets.gold+=90
      if(ai.persona==='horse')targets.food+=100
      if(ai.persona==='mason')targets.stone+=120
      if(ai.persona==='steward')targets.wood+=90
      if(ai.persona==='vanguard')targets.food+=80
      if(res.gold>1250+(want?.cost.gold||0))targets.gold=0
    }
    const count=k=>workers.filter(w=>w.pref===k).length
    const score=k=>targets[k]?(count(k)+Math.min(res[k],1500)/250+.3)/targets[k]:999
    const order=[...resources].sort((a,b)=>score(a)-score(b))
    const need=order[0],surplus=order.slice().reverse().find(k=>count(k)>1||count(k)&&!targets[k])
    const idle=workers.find(u=>u.job==='idle'||!u.pref&&u.job==='auto')
    const u=idle||workers.find(w=>w.pref===surplus&&buildersAvailable(w)&&w.job!=='deliver'&&
      !(g.settings.marches&&w.job==='gather'&&g.get(w.target)?.type==='farm'&&res.food<targets.food))
    if(u&&(idle||surplus!==need&&score(surplus)>score(need)*1.25)){
      u.pref=need;g.setJob(u,u.carry?'deliver':'auto')
    }
    if(g.has(id,'market')){
      const low=resources.filter(k=>targets[k]>0&&res[k]<targets[k]*.4).sort((a,b)=>res[a]/targets[a]-res[b]/targets[b])[0]
      if(low&&low!=='gold'&&res.gold>targets.gold+125)g.trade(id,low,false)
      if(low==='gold'){
        const high=resources.find(k=>k!=='gold'&&res[k]>targets[k]+250)
        if(high)g.trade(id,high,true)
      }
    }
  }
  function buildNear(g,id,type,x,y,anchor){
    if(g.canBuild(id,type))return false
    const rng=random(g.seed+g.tick+id)
    // A surviving woodcutter may have founded a new capital far from
    // the start. Centre new districts here, even with an uncharted old site.
    const home=g.settings.marches&&!anchor&&g.home(id)
    const moved=home&&dist(home,g.homes[id])>K.tile*3
    const center=anchor||(moved?{x:home.x+(home.x>g.W/2?-x:x),y:home.y+y}:g.local(id,x,y))
    const step=2.399963
    if(g.valley&&K.isPlot(type)){
      const p=g.neighbourhood(id,type,center)
      if(p)return !!g.build(id,type,p).b
    }
    // A small buffer leaves walking space between production buildings.
    for(let i=0;i<172;i++){
      const radius=i*3.05,a=i*step+rng()*.4
      const p=K.snap(type,{x:center.x+radius*K.cos(a),y:center.y+radius*K.ASPECT*K.sin(a)})
      if(i<130&&g.structures.some(o=>o.team===id&&dist(p,o)<o.r+buildings[type].r+47))continue
      if(!g.canBuild(id,type,p))return !!g.build(id,type,p).b
    }
    return false
  }
  function fortify(g,t){
    const id=t.id,ai=t.ai
    // Older game saves may still have a plain wall awaiting a gate.
    if(ai.wallIds){
      const centre=g.get(ai.wallIds[3])
      if(centre?.done&&!g.canBuild(id,'gate',centre)){
        if(g.build(id,'gate',centre).b)ai.fortified=true
      }else if(!centre)ai.fortified=true
      return
    }
    if(ai.tries>=4||t.resources.stone<100||t.resources.wood<70)return
    ai.tries=(ai.tries||0)+1
    const side=g.homes[id].x<g.W/2?1:-1
    for(const dx of [380,332,422,286])for(const dy of [0,-48,52,104,-110]){
      const p=K.snap('wall',g.local(id,dx,dy))
      const a={x:p.x-side*K.half*3,y:p.y+K.rise*3},b={x:p.x+side*K.half*3,y:p.y-K.rise*3}
      const result=g.buildLine(id,'wall',a,b,[],false,true)
      if(result.sites?.length){ai.fortified=true;return}
    }
  }
  function diplomacy(g,t,hall,available){
    const id=t.id,ai=t.ai,request=ai.request
    if(!request)return
    const ally=g.home(request.from)
    if(!ally||request.expires<g.clock){ai.request=null;return}
    if(resources.includes(request.order)){
      if(t.resources[request.order]<165||g.tribute(id,request.from,request.order))return
    }else{
      const target=request.order==='assist'?ally:g.enemy(request.from)
      if(!target||available.length<3)return
      const troops=available.slice(0,Math.ceil(available.length*.6))
      g.moveGroup(troops,target,true)
      for(const u of troops){
        u.raiding=request.order==='raid'
        if(u.raiding)u.raidingTarget=target.team
      }
      g.tell(request.from,K.msg('{0} schickt {1} Einheiten.',g.realm(id),troops.length),'flag',hall)
    }
    ai.request=null
  }

  function observe(g,id){
    const t=g.teams[id],ai=t.ai,seen=ai.reports??={}
    const cutoff=g.clock-72
    for(const key of Object.keys(seen))if(seen[key].time<cutoff||!g.hostile(id,seen[key].team))delete seen[key]
    for(const u of g.units){
      if(!g.hostile(id,u.team)||!g.visible(u,id)||u.hp<=0||unitsCivil(u))continue
      const horse=K.riders.has(u.type)||g.settings.marches&&u.type==='elephant'
      const ranged=g.settings.marches?K.bows.has(u.type):['archer','woodland','envoy'].includes(u.type)
      const kind=horse?'horse':ranged?'bow':'other'
      seen[u.id]={team:u.team,kind,time:g.clock}
    }
    const count=kind=>Object.values(seen).filter(o=>o.kind===kind).length
    const horse=count('horse'),bow=count('bow')
    const stock=t.resources
    const style=horse>bow&&horse>=2?'antiHorse':bow>horse&&bow>=2?'antiBow':'balanced'
    const ranged=g.map==='pass'?.43:g.map==='river'?.34:.29
    const mix={guard:.46,knight:.23,archer:ranged,spear:.12,skirm:.08}
    if(style==='antiHorse')Object.assign(mix,{guard:.38,knight:.1,archer:.22,spear:.54})
    if(style==='antiBow')Object.assign(mix,{guard:.18,knight:.48,archer:.14,skirm:.45})
    if(g.valley&&style==='balanced'){
      if(ai.persona==='mason'){mix.archer+=.19;mix.spear+=.12;mix.knight*=.5}
      if(ai.persona==='horse'){mix.knight+=.36;mix.guard*=.55}
      if(ai.persona==='prior'){mix.spear+=.15;mix.archer+=.12}
      if(ai.persona==='vanguard'){mix.knight+=.21;mix.guard*=.7}
      if(ai.persona==='merchant')mix.skirm+=.13
    }
    if(stock.gold<50){mix.archer*=.35;mix.knight*=.25;mix.skirm+=.15;mix.spear+=.14}
    if(stock.wood<60&&stock.gold>100)mix.knight+=.16
    ai.style=style;ai.mix=mix
    return mix
  }
  // Spending a last reserve is useful only if a unit can actually leave
  // the building. A queued order cannot finish without housing.
  function reinforce(g,id){
    if(!g.cap(id)||g.reserved(id))return
    for(const b of g.list(id,null,true)){
      if(b.queue.length)continue
      for(const type of g.training(b)){
        const unit=K.units[type]
        if(unit.attack&&!unit.civil&&!unit.ship&&!g.enqueue(b,type))return
      }
    }
  }
  // A rebuilt village can be well outside the starting region. After two
  // waves without a current target, search the outer strips too. A golden
  // ratio step spreads visits over each edge without peeking into the fog.
  function patrolPoint(g,id,hall,profile){
    const box=g.terrain.box,left=hall.x<g.W/2
    if(g.settings.marches&&!g.scenario&&!g.mission&&g.teams[id].ai.round>=2){
      const n=Math.floor(g.clock/profile.planning)+id*7
      const fraction=.035+.93*((n*.618034)%1)
      if(n%4===0||n%8===3){
        const right=n%8===3?!left:left
        return {x:right?box.right-150:box.left+150,y:box.top+box.height*fraction}
      }
      if(n%8===6)return {x:box.left+box.width*fraction,y:n%16===6?box.top+100:box.bottom-100}
    }
    const rng=random(id*200+g.tick+g.seed)
    return {x:box.left+box.width*(left?.64+rng()*.23:.12+rng()*.26),y:box.top+box.height*(.14+rng()*.72)}
  }
  function recover(g,id,target){
    const workers=g.people(id,'villager')
    if(!workers.length){
      const shelter=g.list(id).find(b=>b.garrison?.some(u=>u.type==='villager'))
      if(shelter)g.leave(shelter)
      else if(target)for(const u of g.army(id))if(u.job==='idle')g.send(u,target,true)
      return
    }
    const site=g.list(id,'hall')[0]
    if(!site){
      const anchor=K.nearest(workers,g.homes[id])
      if(!buildNear(g,id,'hall',0,0,anchor))g.send(anchor,g.homes[id])
      return
    }
    for(const u of workers.slice(0,4))if(u.target!==site.id)g.construct(u,site)
  }
  function plan(g,id=1){
    const t=g.teams[id],state=t.ai,profile=g.strategy(id),now=g.clock
    const hall=g.home(id)
    let target=g.enemy(id)
    state.plan=now+profile.planning
    if(t.out)return
    // A civilian cart cannot rebuild a village. In a living game a last
    // galley may still support an ally or finish an engagement. A crew
    // stranded without either option gets 90 quiet seconds to recover.
    // In a standard match, do not keep a defeated island alive forever
    // on one empty transport. Never abandon a relic, a wonder, a loaded
    // ferry, a production queue or a player-controlled seat.
    const standard=g.settings.edition>=98&&g.settings.victory==='standard'&&
      !g.hasProduction(id)&&!g.list(id,'wonder').length&&!g.relics.some(r=>g.get(r.temple)?.team===id)
    const displaced=!hall&&g.settings.expanse&&(g.settings.victory==='conquest'||standard)&&
      !g.mission&&!g.scenario&&!g.humans.includes(id)
    if(displaced&&!g.hasProduction(id)){
      const remaining=g.people(id)
      const empty=u=>!u.passengers?.length
      const civilian=u=>unitsCivil(u)&&K.units[u.type].vehicle&&empty(u)
      if(remaining.every(civilian)){
        state.strandedAt??=now
        if(now-state.strandedAt>=30)g.eliminate(id)
        return
      }
      if(!standard&&g.valley&&remaining.every(u=>civilian(u)||(u.type==='galley'||g.settings.dynasty&&K.units[u.type].ship)&&empty(u)&&!u.focus&&u.cool<=0&&now-(u.lastHit??-10)>5)&&
          !g.allies(id).some(a=>g.hasProduction(a.id)||g.people(a.id,'villager').length)){
        state.adriftAt??=now
        if(now-state.adriftAt>=90)g.eliminate(id)
        return
      }
    }
    delete state.strandedAt
    delete state.adriftAt
    if(!hall){
      if(displaced&&g.settings.marches&&!g.pop(id))reinforce(g,id)
      recover(g,id,target)
      return
    }
    g.objectivePlan(id)
    const mix=observe(g,id)
    if(g.settings.captains)g.adjustRanks(t,mix)
    const hard=g.difficulty==='hard',easy=g.difficulty==='easy',pace=hard?.74:easy?1.38:1
    const workers=g.people(id,'villager'),army=g.army(id)
    const ready=key=>g.list(id,key,true)
    const count=key=>g.list(id,key).length
    const next=(b,type,choice=0)=>b&&!b.queue.length&&!g.enqueue(b,type,choice)
    const res=t.resources,policy=g.mandate(id)
    const bank=policy?.buildPalace&&workers.length>=8&&!(t.threat?.until>now)?buildings.wonder.cost:null
    const canSpend=cost=>!bank||Object.keys(cost).every(k=>!cost[k]||!bank[k]||res[k]>=bank[k]+cost[k])
    const build=(type,x,y)=>(['house','wonder','lumber','mine','market'].includes(type)||canSpend(buildings[type].cost))&&buildNear(g,id,type,x,y)
    if(!state.opened){
      state.opened=true
      workers.forEach((u,i)=>{if(t.startedVillage&&u.job!=='idle')return;u.pref=i<2?'food':'wood';g.setJob(u,'auto')})
      next(hall,'villager')
      build('house',-207,-62)
      const scout=army.find(u=>u.type==='scout')
      if(scout)scout.job='explore'
    }
    const incomplete=g.list(id).filter(b=>!b.done)
    for(const b of incomplete){
      if(workers.some(u=>u.target===b.id||u.sites?.includes(b.id)))continue
      const w=nearest(workers,b,buildersAvailable)
      if(w)g.construct(w,b)
      break
    }
    if(hall.hp<g.stats(hall).max*.78&&res.wood>48&&workers.length>=4&&!workers.some(u=>u.job==='repair')){
      const w=nearest(workers,hall,buildersAvailable)
      if(w)g.construct(w,hall)
    }
    const ageReady=g.advanceReady(id,workers,pace)
    const saving=ageReady&&!g.upgradeHall(id)?.queue.some(q=>q.type==='age')
    const want=saving?g.epoch(t.age+1):null
    if(g.settings.dynasty){
      const state=g.assess(t,workers,incomplete,saving)
      target=g.strategicTarget(id,target)
      if(g.valley.sanctuaries){
        const goal=g.ruinTarget(id,hall,p=>!g.terrain.regions||g.islandHere(p)!==g.islandHere(hall))
        if(goal)target={...goal,team:-1}
      }
      if(g.valley.hill)target={...g.valley.hill,team:-1}
      if(g.settings.victory==='defend'&&!g.allied(id,0))target=g.get(g.valley.protected)||target
      if(state.intent==='recover')mix.spear=Math.max(.28,mix.spear)
    }
    balance(g,t,workers,bank?{cost:bank}:want)
    for(const u of workers)if(u.job==='idle')g.setJob(u,u.carry?'deliver':'auto')
    const pending=g.reserved(id),spare=g.cap(id)-pending-g.pop(id)
    if(g.valley)g.districtPlan(t,workers,incomplete,saving||!!bank)
    if(spare<=2&&g.cap(id)<g.limit&&!incomplete.some(b=>b.type==='house')){
      const homes=ready('house')
      if(!homes.some(b=>b.queue.length)){
        const room=g.settings.housing&&t.age>=2&&homes.find(b=>g.houseStep(b)&&!g.canQueue(b,g.houseStep(b)))
        if(!room||!next(room,g.houseStep(room)))build('house',-263,166)
      }
    }
    if(saving&&workers.length>=Math.min(7,profile.workforce)){
      const paths={mason:[0,0,1,1,1],merchant:[0,0,0,0,0],vanguard:[0,1,1,1,1],steward:[0,0,1,0,0]}
      next(hall,'age',paths[state.persona]?.[t.age]??(id+t.age)%2)
    }
    if(workers.length<profile.workforce&&(!saving||workers.length<8)&&spare>0){
      let needed=Math.min(spare,profile.workforce-workers.length)
      for(const center of ready('hall'))if(needed>0&&next(center,'villager'))needed--
    }
    if(t.renown>=K.supplyGoal&&!t.shipment)g.ship(id,res.wood<175?'lumber':res.food<200?'bread':g.valley&&res.gold>900?(res.food<res.wood?'bread':'lumber'):'gold')
    if(incomplete.length<2){
      if((policy?policy.buildPalace:t.age===g.maxAge&&['standard','wonder','rush'].includes(g.settings.victory))&&!count('wonder'))build('wonder',-288,275)
      const order=[
        ['lumber',-350,-80],['mill',48,201],['mine',-205,161],
        ['barracks',204,113],['market',-75,-136],['forge',95,-162],
        ['range',215,-51],['tower',300,13],['stable',112,237],
        ['chapel',-158,-123],['workshop',276,-201],['castle',305,64],
        ['farm',154,270],['university',-289,56]
      ]
      if(profile.persona&&t.age>=2){
        const sequence=policy?[...policy.early,...profile.persona.priority]:profile.persona.priority
        const priority=g.settings.victory==='trade'?['market',...sequence]:policy?.pilgrim&&t.age>=3?['chapel',...sequence]:sequence
        const rank=([k])=>priority.includes(k)?priority.indexOf(k):100
        order.sort((a,b)=>rank(a)-rank(b))
      }
      if(saving&&t.age>=2){
        const routes=g.missingRoutes(id)
        const cost=route=>route.reduce((sum,type)=>sum+(count(type)?0:Object.entries(buildings[type].cost).reduce((n,[k,v])=>n+Math.max(v-res[k],0)+v*.15,0)),0)
        const path=routes.sort((a,b)=>cost(a)-cost(b))[0]
        const need=path?.find(k=>!count(k))
        if(need)build(need,119,-121)
      }
      for(const [key,x,y] of order){
        if(count(key)||buildings[key].age>t.age)continue
        if(key==='mine'&&workers.length<6)continue
        if(key==='barracks'&&now<62*pace)continue
        if(key==='tower'&&now<160*pace)continue
        if(build(key,x,y))break
        if(key==='lumber'||key==='barracks'&&t.age===1)break
      }
      if(!g.valley&&!state.fortified&&t.age>=2&&now>240*pace&&!easy&&res.wood>130)fortify(g,t)
      if(t.age>=3&&!g.settings.dynasty&&g.settings.victory!=='hall'&&count('hall')===1&&res.wood>330&&res.stone>155&&!saving)build('hall',-425,300)
      if(t.age>=3&&!easy&&count('barracks')<2&&res.wood>265)build('barracks',-277,248)
    }
    const tradeGoal=g.settings.victory==='trade',merchants=state.counsel?.trade
    const routes=tradeGoal?(hard?7:easy?3:5):merchants?(policy?.merchants||3):g.valley?(state.persona==='merchant'?3:hard?2:1):(hard?3:1)
    if(g.has(id,'market')&&t.age>=2&&res.wood>(merchants?135:215)&&res.gold>=(merchants?40:91)&&g.people(id,'trader').length<routes){
      next(ready('market')[0],'trader')
    }
    const allow=type=>{
      if(bank&&army.length>=profile.keep+3&&!canSpend(g.priceFor(type,id).cost))return false
      if(!saving||army.length<profile.keep+2)return true
      const cost=g.priceFor(type,id).cost
      return Object.keys(cost).every(k=>res[k]>=cost[k]+(want.cost[k]||0))
    }
    if(g.settings.dynasty)g.chooseStudy(t,workers,army,saving,allow)
    else for(const b of g.list(id,null,true)){
      if(g.valley&&b.type==='house')continue
      for(const tech of buildings[b.type].research||[]){
        if(K.techs[tech].dynasty)continue
        if(tech==='loom'&&workers.length<6)continue
        if(allow(tech)&&next(b,tech))break
      }
    }

    if(army.length+pending<profile.force&&now>65*pace){
      const train=(building,unit,limit)=>{
        if(!allow(unit))return
        const queued=g.list(id).reduce((n,b)=>n+b.queue.filter(q=>q.type===unit).length,0)
        let missing=limit-g.people(id,unit).length-queued
        for(const b of ready(building))if(missing>0&&next(b,unit))missing--
      }
      const defended=g.settings.marches&&target&&army.length>=4&&g.structures.some(b=>
        b.hp>0&&b.done&&b.team===target.team&&g.hostile(id,b.team)&&g.visible(b,id)&&
        (K.isBarrier(b.type)||b.type==='castle')&&dist(target,b)<630)
      const siege=g.settings.captains&&state.counsel?.setbacks>=2
      if(g.settings.edition>=99&&t.age>=3&&army.length>=7&&!g.terrain.regions){
        const foes=g.units.filter(o=>o.hp>0&&!o.inside&&K.canFight(o)&&!K.sailing(o)&&g.hostile(id,o.team)&&g.visible(o,id))
        if(defended&&g.learned(id,'powder'))train('workshop','bombard',1)
        else if(foes.length>=5)train('workshop',foes.some(u=>foes.filter(v=>K.dist2(u,v)<85**2).length>=4)?'onager':'scorpion',1)
        if(g.learned(id,'powder')&&foes.filter(o=>K.foot.has(o.type)).length>=3)train('range','gunner',2)
      }
      if(siege&&t.age>=3)train('workshop','ram',2)
      if(t.age>=4)train('workshop','engine',Math.max(siege?2:defended?1:0,Math.floor(army.length/9)))
      if(g.nation(id))train('castle',g.nation(id).special,Math.ceil(army.length/6))
      train('workshop','ram',Math.min(hard?4:3,Math.floor(army.length/5)+(defended?1:0)))
      train('chapel','healer',Math.min(3,Math.max(policy?.pilgrim&&state.persona==='prior'?3:(policy?.pilgrim||state.counsel?.intent==='devotion'||state.persona==='prior')?2:0,Math.floor(army.length/6))))
      const desired=Math.min(profile.force,Math.max(7,army.length+4))
      if(K.units.spear&&state.style==='antiHorse')train('barracks','spear',Math.ceil(desired*mix.spear))
      if(K.units.skirm&&state.style==='antiBow')train('range','skirm',Math.ceil(desired*mix.skirm))
      if(g.settings.dynasty&&t.age>=3&&(state.persona==='horse'||army.length>=8)){
        const k=g.restricted(id,'herald')?'courier':'herald'
        train('stable',k,Math.ceil(desired*(state.persona==='horse'?.18:.085)))
      }
      train('stable','knight',Math.ceil(desired*mix.knight))
      train('range','archer',Math.ceil(desired*mix.archer))
      train('barracks','guard',Math.max(3,Math.ceil(desired*mix.guard)))
      if(K.units.spear)train('barracks','spear',Math.ceil(desired*mix.spear))
      if(K.units.skirm)train('range','skirm',Math.ceil(desired*mix.skirm))
    }
    const enemy=g.units.filter(u=>g.hostile(id,u.team)&&!unitsCivil(u)&&dist(u,hall)<510&&g.visible(u,id))
    if(g.settings.dynasty&&g.terrain.regions&&!g.peaceLeft())g.shoreOrders(id,target)
    if(g.sea)g.fleetPlan(id,target)
    if(g.scenario)g.scenePlan(id)
    let available=army.filter(u=>!u.searchFor&&u.job!=='embark'&&!u.raiding&&!u.relic&&!['march','pickup','convert','consecrate'].includes(u.job))
    if(policy)available=g.keepWatch(t,available)
    if(g.valley)g.allyPlan(t,hall,available)
    diplomacy(g,t,hall,available)
    if(g.peaceLeft())return
    if(enemy.length){
      for(const u of available){
        if(['ram','healer'].includes(u.type)||u.job==='attack')continue
        const foe=nearest(enemy,u)
        if(foe&&dist(foe,u)<485)g.attack(u,foe)
      }
    }
    if(g.valley?.sanctuaries){g.guardRuins(id,available);return}
    if(g.terrain.type==='atolls'&&(!target||g.islandHere(hall)!==g.islandHere(target)))return
    if(g.valley?.hill){
      if(now>(state.nextHill||0)&&available.length){
        const group=available.filter(u=>u.job==='idle'&&dist(u,g.valley.hill)>117).slice(0,8)
        if(group.length){g.moveGroup(group,g.valley.hill,true);state.nextHill=now+22}
      }
      return
    }
    if(!target){
      if(now>=state.wave&&available.length>=profile.keep+2&&enemy.length<3){
        // A reconnaissance wave sweeps an unexplored sector, never the
        // undiscovered opponent's actual coordinates.
        const rng=random(g.seed+state.round*787+id),box=g.terrain.box
        const sweep={x:box.left+box.width*(hall.x<g.W/2?.68+rng()*.19:.13+rng()*.19),
          y:box.top+box.height*(.22+(state.round%3)*.25+rng()*.08)}
        const group=available.slice(profile.keep)
        g.moveGroup(group,sweep,true)
        for(const u of group){u.raiding=true;u.raidingTarget=-1}
        state.round++;state.wave=now+profile.interval;state.warned=false
      }else if(available.length>1&&now>state.wave-75){
        const explorer=available.find(u=>u.type==='scout'&&u.job==='idle')||available.find(u=>u.job==='idle'&&K.units[u.type].attack)
        if(explorer)g.send(explorer,patrolPoint(g,id,hall,profile),true)
      }
      for(const u of army)if(u.raiding&&u.job==='idle')u.raiding=false
      return
    }
    if(now>=state.wave-34&&!state.warned&&available.length>=profile.keep+2){
      state.warned=true
      g.tell(target.team,K.msg('{0} · Angriff in Vorbereitung',g.realm(id)),'helm',g.visible(hall,target.team)?hall:null)
    }
    if(g.valley&&now>=state.wave&&available.length>=profile.keep+2&&enemy.length<3){
      g.rally(t,target,available,profile)
    }else if(!g.valley&&now>=state.wave&&available.length>=profile.keep+2&&enemy.length<3){
      const size=Math.min(available.length-profile.keep,Math.floor((easy?4:hard?7:5)+state.round*(easy?1.6:2.5)))
      const weight=u=>({ram:3,engine:3,knight:2,healer:1,rider:2,warden:2,woodland:1}[u.type]||0)
      const group=available.sort((a,b)=>weight(b)-weight(a)||a.id-b.id).slice(0,size)
      g.moveGroup(group,target,true)
      for(const u of group){u.raiding=true;u.raidingTarget=target.team}
      state.round++;state.wave=now+profile.interval;state.warned=false
      g.event('raid',hall,{count:group.length,team:id})
    }
    for(const u of army){
      if(!u.raiding)continue
      if(u.raidingTarget===-1)u.raidingTarget=target.team
      if(!g.knownPosition(u.raidingTarget,id)){u.raiding=false;g.send(u,hall,true);continue}
      if(u.job==='idle'&&!u.focus)g.send(u,g.knownPosition(u.raidingTarget,id),true)
    }
  }
  const unitsCivil=u=>K.units[u.type].civil
  Object.assign(K,{plan,observe})
})(globalThis.KF)
