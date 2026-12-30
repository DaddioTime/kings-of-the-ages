'use strict'
;((K)=>{
  const {random,units,dist,dist2,nearest,ASPECT,STEP}=K
  const sailing=u=>!!units[u?.type]?.ship
  const position=p=>({x:p.x,y:p.y})
  const islandAt=(g,p)=>{
    if(g.map==='archipelago'||g.settings.strategy&&g.terrain.regions)return g.terrain.land(p.x,p.y)?g.islandHere(p):null
    const bank=g.settings.frontier&&g.terrain.shore?.(p.y)
    if(!bank||Math.abs(p.x-bank.x)>=bank.radius||!g.terrain.land(p.x,p.y))return null
    return g.terrain.islets.find(o=>Math.abs(p.y-o.y)<o.ry)
  }
  Object.assign(K.Game.prototype,{
    navFor(u){return sailing(u)&&this.sea?this.sea:this.nav},
    initWater(state){
      this.fish=state?.fish||[]
      if(!this.terrain.naval){
        if(state?.fish)for(const f of this.fish)this.byId.set(f.id,f)
        return
      }
      this.sea=new K.Navigation(this,true)
      this.anchorages=new Map()
      if(state?.fish){for(const f of this.fish)this.byId.set(f.id,f);return}
      const rng=random(this.seed^13817567)
      const {box,waterRadius,riverX}=this.terrain
      for(const half of [0,1]){
        let count=0
        for(let i=0;i<450&&count<7;i++){
          const y=box.top+box.height*(half+rng())/2,span=this.terrain.bank?box.width/2-60:waterRadius(y)-83
          if(span<=0)continue
          const x=(this.terrain.bank?this.W/2:riverX(y))+(rng()*2-1)*span,p={x,y}
          if(!this.sea.free(x,y)||this.sea.areas[this.sea.basin(p)]<45||
              nearest(this.fish,p,()=>true,116)||!this.terrain.wet(x,y-42,-39)||!this.terrain.wet(x,y+42,-39))continue
          this.fish.push(this.create({kind:'shoal',type:'fish',team:-1,x,y,r:20,w:65,amount:510}))
          count++
        }
      }
    },
    updateWater(force=false){
      if(!this.sea)return
      const key=this.structures.filter(b=>b.type==='dock'&&b.hp>0).map(b=>b.id).join('.')
      if(!force&&key===this.harbors)return
      this.harbors=key;this.anchorages.clear();this.sea.rebuild()
      for(const u of this.units)if(sailing(u)&&!this.sea.free(u.x,u.y))Object.assign(u,this.sea.closest(u))
      this.reviewShipping()
    },
    shoreTest(p){
      if(!this.sea)return K.t('Wähle eine Karte mit schiffbarem Wasser für Häfen.')
      const corners=K.corners(p,K.buildings.dock.tiles)
      if(!corners.some(q=>this.terrain.land(q.x,q.y))||!corners.some(q=>this.sea.free(q.x,q.y))||
        !nearest(this.sea.rim,p,q=>this.sea.areas[q.basin]>50,80))
        return K.t('Setze den Hafen halb aufs Land und halb ins Wasser.')
      if(this.fish.some(n=>n.amount>0&&K.edge(p,n)<23))return K.t('Lass den Fischschwarm frei.')
      return ''
    },
    // A free coastal plot can be a pocket between trees and water. Count
    // only working squares that will remain free outside the new pier.
    // Reuse the navigation labels, including each team's gate permissions.
    dockBuilders(id,p,workers=this.people(id,'villager')){
      const dock={x:p.x,y:p.y,kind:'building',type:'dock',r:K.buildings.dock.r}
      const areas=new Map(),labels=this.nav.district(id)
      return workers.filter(u=>{
        const area=this.nav.districtOf(u,id)
        if(!area)return false
        if(!areas.has(area))areas.set(area,!!this.nav.bank(labels,area,dock,u,
          this.serviceRadius(dock),q=>K.edge(dock,q)>4))
        return areas.get(area)
      })
    },
    anchorage(b){
      if(!this.sea||!b||b.type!=='dock'||b.hp<=0)return null
      if(!this.anchorages.has(b.id)){
        const p=this.sea.closest(b,b)
        this.anchorages.set(b.id,p&&K.edge(b,p)<40?p:null)
      }
      return this.anchorages.get(b.id)
    },
    lake(o){
      return this.sea?.basin(o?.type==='dock'?this.anchorage(o):o)||0
    },
    connected(a,b){
      const lake=this.lake(a)
      return !!lake&&lake===this.lake(b)
    },
    harbor(u){
      return nearest(this.list(u.team,'dock',true),u,b=>this.connected(u,b))
    },
    partnersAt(o,id=o.team){
      return this.structures.filter(b=>b.type==='dock'&&b.hp>0&&b.done&&b.team!==id&&this.allied(id,b.team)&&this.connected(o,b))
    },
    seaValue(id,a,b){return Math.round(1.18*this.routeValue(id,a,b)*(this.learned(id,'holds')?1.2:1))},
    seaDestination(b){
      if(!b)return null
      const choices=this.partnersAt(b)
      return choices.find(o=>o.id===b.seaway)||nearest(choices,b)
    },
    launchShip(u,b){
      const target=this.get(b.rally?.target)
      if(u.type==='fishing'){
        this.goFishing(u,target?.kind==='shoal'?target:null)
      }else if(u.type==='merchant')this.seaRoute(u,this.seaDestination(b),b)
      else if(b.rally&&this.connected(u,b.rally))this.send(u,b.rally,!!units[u.type].attack)
      else{
        const p=nearest(this.fish,u,n=>this.connected(u,n))
        if(p){
          const f=Math.min(1,79/Math.max(1,dist(u,p)))
          this.send(u,{x:u.x+(p.x-u.x)*f,y:u.y+(p.y-u.y)*f},false)
        }
      }
    },
    goFishing(u,target=null){
      if(!this.sea||u.type!=='fishing')return false
      const ok=n=>n?.kind==='shoal'&&(!n.pen||n.team===u.team)&&n.amount>0&&this.connected(u,n)&&this.visible(n,u.team)
      if(target&&!ok(target))return false
      const dest=target||nearest(this.fish,u,ok)
      this.setJob(u,'fish',dest?.id||0)
      u.inbound=!!u.carry;u.stalledUntil=0
      return true
    },
    deliverLoad(u,key){
      if(!u.carry)return
      const t=this.teams[u.team],value=u.carry
      if(this.mission?.chapter===3&&u.team===0&&u.type==='fishing'&&key==='food')this.mission.catch+=value
      const load=K.divideCargo(key,value)
      let bonus=0
      for(const [resource,amount] of Object.entries(load)){
        this.credit(t,resource,amount);bonus+=this.guildPayment(t,resource,amount,u.type==='merchant')||0
        this.event('deposit',u,{team:u.team,amount,key:resource,resource})
      }
      if(u.type==='merchant'){
        t.stats.traded+=this.settings.dynasty?(load.gold||0):value
        this.bankTrade(u,load,bonus)
      }else t.stats.gathered+=value
      this.earn(u.team,key==='gold'||key==='mixed'?8:2)
      u.carry=0;u.inbound=false;u.cargo=''
    },
    fishStep(u){
      if(u.stalledUntil>this.clock)return
      let fish=this.get(u.target)
      const stores=this.fishCapacity(u.team)
      if(u.inbound){
        const port=this.harbor(u)
        if(!port){
          if(!u.waitingPort)this.tell(u.team,K.t('Der Fang wartet auf einen Hafen am selben See.'),'dock',u)
          u.waitingPort=true;u.stalledUntil=this.clock+2;return
        }
        u.waitingPort=false
        const state=this.approach(u,port,port.r+27)
        if(state>0)this.deliverLoad(u,'food')
        else if(state<0)u.stalledUntil=this.clock+1
        return
      }
      if(!fish?.amount||!this.connected(u,fish)){
        this.goFishing(u)
        if(!u.target&&!u.carry)u.stalledUntil=this.clock+2
        return
      }
      const state=this.approach(u,fish,43)
      if(state<0){u.stalledUntil=this.clock+1;return}
      if(!state)return
      u.working=true;u.timer+=STEP*(this.teamPerk(u.team,'nets')?1.12:1)*(this.learned(u.team,'nets')?1.25:1)*this.yieldFactor(u.team,'food')
      if(u.timer+.000001<.74)return
      u.timer=0
      const amount=Math.min(3,stores-u.carry,fish.amount)
      fish.amount-=amount;u.carry+=amount;u.cargo='food'
      if(u.carry>=stores||!fish.amount)u.inbound=true
    },
    setSeaway(id,b,dest){
      if(!b?.done||b.type!=='dock'||b.team!==id||!this.partnersAt(b).includes(dest))return K.t('Wähle einen verbündeten Hafen am selben See.')
      b.seaway=dest.id
      for(const u of this.people(id,'merchant'))if(u.origin===b.id&&u.job==='sailTrade')this.seaRoute(u,dest,b)
      this.begin();return ''
    },
    seaRoute(u,dest=null,home=null){
      if(u.type!=='merchant')return false
      const port=home?.done&&home.hp>0&&home.team===u.team&&home.type==='dock'&&this.connected(u,home)?home:this.harbor(u)
      if(dest&&(!port||!this.partnersAt(port).includes(dest)))return false
      const target=dest||this.seaDestination(port)
      this.setJob(u,'sailTrade',target?.id||0)
      u.origin=port?.id||0;u.inbound=!!u.carry
      u.waitingPort=!target;u.stalledUntil=0
      if(target)this.depart(u,port,target)
      else this.interruptTrade(u)
      return true
    },
    reviewShipping(){
      if(!this.sea)return
      for(const b of this.structures)if(b.type==='dock'&&b.seaway&&!this.partnersAt(b).includes(this.get(b.seaway)))delete b.seaway
      for(const u of this.units){
        if(u.job==='fish')u.stalledUntil=0
        if(u.job!=='sailTrade')continue
        const port=this.get(u.origin),partner=this.get(u.target)
        if(!port?.done||port.hp<=0||!this.partnersAt(port).includes(partner))this.seaRoute(u,null,port)
      }
    },
    merchantStep(u){
      if(u.stalledUntil>this.clock)return
      let home=this.get(u.origin),partner=this.get(u.target)
      if(!home?.done||home.hp<=0||!partner?.done||partner.hp<=0||!this.allied(u.team,partner.team)||!this.connected(u,partner)||!this.connected(u,home)){
        this.seaRoute(u,null,home)
        if(u.waitingPort){u.stalledUntil=this.clock+2;return}
        home=this.get(u.origin);partner=this.get(u.target)
      }
      if(u.unloadUntil>this.clock)return
      const dest=u.inbound?home:partner
      const state=this.approach(u,dest,dest.r+25)
      if(state<0){u.stalledUntil=this.clock+1;return}
      if(!state)return
      if(u.inbound){this.deliverLoad(u,u.cargo||'gold');this.depart(u,home,partner);if(this.valley)u.unloadUntil=this.clock+2}
      else{
        u.inbound=true;u.carry=this.seaValue(u.team,home,partner);u.cargo=u.freight||'gold'
      }
    },

    beachCosts(u){
      // Never consider a defender hidden from the boat's realm. Own landings
      // reserve space temporarily. An explicit shore click bypasses the score.
      const id=u.team,guards=[]
      for(const b of this.structures)if(b.hp>0&&b.done&&['tower','castle','hall'].includes(b.type)&&
        this.hostile(id,b.team)&&this.visible(b,id)){
        const s=this.stats(b)
        if(s.attack&&s.range)guards.push({p:b,area:(s.range+b.r+48)**2,price:620})
      }
      for(const ship of this.units)if(ship!==u&&ship.hp>0&&sailing(ship)){
        if(ship.team===id&&ship.job==='land'&&ship.beach)guards.push({p:ship.beach.water,area:72**2,price:185})
        else if(this.hostile(id,ship.team)&&units[ship.type].attack&&this.visible(ship,id))
          guards.push({p:ship,area:(this.stats(ship).range+90)**2,price:315})
      }
      const council=this.teams[id].ai.counsel
      if(!this.humans.includes(id)&&council?.setbacks>=2&&council.lastApproach)
        guards.push({p:council.lastApproach,area:255**2,price:1050})
      return p=>{
        let score=0
        for(const o of guards)if(dist2(p,o.p)<o.area)score+=o.price
        return score
      }
    },
    landing(u,point,radius=Infinity,trip=null){
      if(!this.sea||!point)return null
      const basin=this.lake(u),isle=islandAt(this,point)
      // An inland click may be on a town centre. Resolve its nearest
      // walkable square once, then compare connected areas for each bay.
      const realm=isle&&(this.map==='archipelago'||this.settings.strategy&&this.terrain.regions)
      const district=realm&&this.nav.districtOf(this.nav.closest(point,point,u.team),u.team)
      let fallback
      // Look on this continuous shoreline only. Check the bank separately,
      // since trees, construction sites and locked gates can close a beach.
      const points=this.sea.rim.filter(p=>p.basin===basin&&dist2(p,point)<radius*radius)
      // A specific beach takes precedence. For an inland order include
      // sailing distance as well, to avoid circling an entire island for
      // a marginally shorter walk. Never change the embarkation point.
      const inland=realm&&u.passengers?.length&&radius===Infinity&&
        !points.some(p=>dist2(p,point)<170**2)
      if(trip){
        // Minimise the whole journey. The nearest shore to a villager may
        // be on the far side of an island, a long sail from both the boat
        // and the destination. Give neighbouring ferries separate berths.
        const cost=new Map(points.map(p=>[p,1.25*dist(p,point)+.8*dist(p,u)+.84*dist(p,trip.to)+
          (trip.occupied.some(q=>dist2(p,q)<54**2)?140:0)]))
        points.sort((a,b)=>cost.get(a)-cost.get(b))
      }else if(inland){
        const exposure=this.settings.captains?this.beachCosts(u):()=>0
        const cost=new Map(points.map(p=>[p,dist(p,point)*1.35+dist(p,u)+exposure(p)]))
        points.sort((a,b)=>cost.get(a)-cost.get(b))
      }else points.sort((a,b)=>dist2(point,a)-dist2(point,b))
      for(const p of points){
        const land=this.nav.closest(p,p,u.team)
        if(!land||dist(p,land)>=68||!this.terrain.land(land.x,land.y)||
          this.structures.some(b=>K.edge(b,land)<5&&!K.buildings[b.type].walkable))continue
        // On large islands a deposit or a wood can isolate the closest beach.
        // Require a walk from the landing to the requested destination.
        if(isle&&islandAt(this,land)!==isle)continue
        if(trip?.sector&&this.nav.districtOf(land,u.team)!==trip.sector)continue
        if(realm){
          if(this.nav.districtOf(land,u.team)!==district){
            // Even if a defender has walled off the town, a ship may
            // unload outside the walls. Never put it on a different island.
            fallback??={water:position(p),land}
            continue
          }
        }else if(isle&&dist2(land,point)>42**2&&!this.nav.route({...land,team:u.team},point,42).length)continue
        return {water:position(p),land}
      }
      return fallback||null
    },
    embark(group,ship,quiet=false){
      const first=group[0],capacity=ship?this.boatSeats(ship):0
      if(!this.sea||ship?.type!=='ferry'||!first||ship.team!==first.team||ship.hp<=0)return K.t('Wähle eine eigene Fähre.')
      const waiting=this.units.filter(u=>u.job==='embark'&&u.target===ship.id)
      const room=capacity-(ship.passengers?.length||0)-waiting.length
      if(room<=0)return K.t('Die Fähre ist voll belegt.')
      const choices=group.filter(u=>u.team===ship.team&&u.hp>0&&K.canBoard(u)&&!u.relic&&!waiting.includes(u))
      if(!choices.length)return K.t('Nur Personen ohne Fahrzeuge oder Reliquien können einsteigen.')
      const near=nearest(choices,ship)
      let beach=waiting.length&&ship.job==='board'?ship.beach:this.landing(ship,near)
      if(!waiting.length&&this.settings.dynasty&&this.terrain.regions){
        // Minimise idle sailing without turning a trip into a walk across water.
        const spot=this.landing(ship,ship,260)
        if(spot&&this.islandHere(near)===this.islandHere(spot.land)&&
            (dist2(near,spot.land)<24**2||this.nav.route(near,spot.land,23).length))beach=spot
      }
      if(!beach)return K.t('Kein freier Anlegeplatz.')
      const take=choices.filter(u=>dist2(u,beach.land)<23**2||this.nav.route(u,beach.land,23).length).sort((a,b)=>dist2(a,beach.land)-dist2(b,beach.land)).slice(0,room)
      if(!take.length)return K.t('Das Ufer ist für diese Gruppe nicht erreichbar.')
      this.setJob(ship,'board')
      ship.beach=beach;ship.passengers??=[]
      for(const u of take){
        delete u.after;delete u.duty;u.raiding=false
        this.setJob(u,'embark',ship.id)
      }
      if(!quiet&&take.length<choices.length)this.tell(first.team,K.msg('{0} Personen gehen an Bord. Die übrigen bleiben an Land.',take.length),'ferry',ship)
      this.begin();return ''
    },
    boarding(u){
      const ship=this.get(u.target)
      if(u.waitBoat){
        if(!ship?.shuttle||ship.team!==u.team||ship.hp<=0){this.setJob(u,'idle');return}
        return
      }
      if(!ship||ship.hp<=0||ship.job!=='board'||ship.passengers.length>=this.boatSeats(ship)){this.setJob(u,'idle');return}
      const gathering=this.settings.dynasty&&dist(u,ship.beach.land)<=49&&this.nav.clearLine(u,ship.beach.land,u.team)
      const state=gathering?1:this.approach(u,ship.beach.land,26)
      if(state<0){this.setJob(u,'idle');return}
      if(!state||dist(ship,ship.beach.water)>(this.settings.dynasty?43:17)||dist(ship,u)>(this.settings.dynasty?134:108))return
      this.setJob(u,'inside')
      u.inside=ship.id;u.walking=false
      ship.passengers.push(u)
      this.byId.delete(u.id);this.entered=true
      this.event('sheltered',ship,{team:u.team,unit:u.id,building:ship.id})
      if(!ship.shuttle&&!this.units.some(v=>v.job==='embark'&&v.target===ship.id)){
        this.setJob(ship,'idle')
        this.tell(ship.team,this.map==='archipelago'?
          K.msg('{0} an Bord. Fähre wählen und Zielinsel rechts anklicken.',ship.passengers.length):
          K.msg('{0} an Bord. Wähle ein Zielufer.',ship.passengers.length),'ferry',ship)
      }
    },
    cross(ship,point){
      if(!ship||ship.type!=='ferry'||!ship.passengers?.length)return K.t('Auf der Fähre sind keine Passagiere.')
      const beach=this.landing(ship,point,islandAt(this,point)?Infinity:170)
      if(!beach)return this.map==='archipelago'?K.t('Wähle die Zielinsel oder ein freies Ufer.'):K.t('Wähle ein freies Ufer am selben See.')
      if(this.settings.captains){
        const t=this.teams[ship.team],a=t.ai.counsel,ex=a?.expedition
        if(ex?.sea&&!ex.route&&ship.passengers.some(v=>ex.force.includes(v.id))){
          ex.route=position(beach.land)
          if(a.setbacks>=2&&a.lastApproach&&dist(a.lastApproach,ex.route)>250)this.countDeed(t,'rerouted')
        }
      }
      this.setJob(ship,'land');ship.beach=beach;this.begin();return ''
    },
    disembark(ship){
      const route=ship.shuttle
      let spot=ship.beach
      if(!spot||dist(spot.water,ship)>36||!this.nav.free(spot.land.x,spot.land.y,ship.team))spot=this.landing(ship,ship,45)
      if(!spot||route&&ship.hp>0&&this.islandHere(spot.land)!==this.islandHere(route))return false
      const group=ship.passengers.splice(0)
      for(const [i,u] of group.entries()){
        let p=spot.land
        for(let j=0;j<64;j++){
          const angle=(i+j)*2.4,rad=j?Math.sqrt(j)*12:0
          const trial={x:spot.land.x+K.cos(angle)*rad,y:spot.land.y+K.sin(angle)*rad*ASPECT}
          if(!this.nav.free(trial.x,trial.y,u.team)||!this.nav.clearLine(spot.land,trial,u.team)||!this.terrain.land(trial.x,trial.y))continue
          if(this.units.some(v=>!v.inside&&dist2(v,trial)<(u.r+v.r+1)**2))continue
          p=trial;break
        }
        Object.assign(u,p);delete u.inside
        this.setJob(u,'idle')
        this.byId.set(u.id,u);this.units.push(u)
      }
      if(ship.expedition&&group.length){
        const dest=ship.expedition
        this.moveGroup(group,dest,true)
        for(const u of group){u.raiding=true;u.raidingTarget=dest.team}
        delete ship.expedition
      }
      if(this.settings.captains&&ship.hp>0&&group.length)this.countDeed(this.teams[ship.team],'landed',group.length)
      this.event('landed',spot.land,{team:ship.team,ship:ship.id,ids:group.map(o=>o.id)})
      this.setJob(ship,'idle');delete ship.beach
      if(route&&ship.hp>0)this.landWave(ship,route,group)
      this.tell(ship.team,K.msg('Landung gelungen. {0} Personen an Land.',group.length),'ferry',spot.land)
      return true
    },
    shipStep(u){
      if(u.shuttle)return this.shuttleStep(u)
      if(u.job==='fish')return this.fishStep(u)
      if(u.job==='sailTrade')return this.merchantStep(u)
      if(u.job==='board'||u.job==='land'){
        const loading=u.job==='board'
        if(loading&&!this.units.some(v=>v.job==='embark'&&v.target===u.id)){this.setJob(u,'idle');return}
        const state=this.approach(u,u.beach.water,9)
        if(state<0||state>0&&!loading&&!this.disembark(u)){
          this.setJob(u,'idle')
          this.tell(u.team,K.t('Der Anlegeplatz ist blockiert. Wähle ein anderes Ufer.'),'ferry',u)
        }
        return
      }
      if(u.type==='blastShip'&&u.job==='idle')return
      if(units[u.type].attack){this.fight(u);return}
      if(u.job==='walk'||u.job==='march')if(this.approach(u,u.order,4)!==0)this.setJob(u,'idle')
    },
    // Search shore candidates in order of travel cost. A plan is still
    // subject to the same visibility and builder range as a human order.
    harborSites(id,origin=this.position(id)){
      if(!this.sea||!origin)return []
      const seen=new Set(),sites=[]
      const isle=this.map==='archipelago'&&(this.islandHere(origin)||this.islandHere(this.position(id)))
      const workers=isle&&this.people(id,'villager').filter(w=>this.islandHere(w)===isle)
      const reachable=workers?.length?new Set(workers.map(w=>this.nav.districtOf(w,id))):null
      for(const p of this.sea.rim){
        if(this.sea.areas[p.basin]<60)continue
        const land=this.nav.closest(p,p,id)
        if(!land||dist(land,p)>75)continue
        if(isle&&(this.islandHere(land)!==isle||reachable&&!reachable.has(this.nav.districtOf(land,id))))continue
        const s=K.snap('dock',{x:(p.x+land.x)/2,y:(p.y+land.y)/2}),key=s.x+':'+s.y
        if(seen.has(key))continue
        seen.add(key)
        if(this.shoreTest({...s,r:K.buildings.dock.r}))continue
        sites.push({...s,land})
      }
      return sites.sort((a,b)=>dist2(origin,a)-dist2(origin,b))
    },
    fleetPlan(id,target){
      const t=this.teams[id],ai=t.ai,workers=this.people(id,'villager')
      const islands=this.terrain.type==='atolls'
      if(!this.sea||t.age<(islands||ai.persona==='pilot'?1:2)||workers.length<6)return
      if(islands)target=this.islandGoal(id,target)
      const ports=this.list(id,'dock')
      if(!ports.length&&t.resources.wood>=190){
        const worker=this.get(ai.mariner)
        if(worker&&worker.job==='walk'&&ai.portPlan&&dist(worker,ai.portPlan)>250)return
        for(const site of this.harborSites(id,ai.portPlan||this.home(id))){
          const error=this.canBuild(id,'dock',site)
          const available=this.settings.shores&&!error?this.dockBuilders(id,site,workers):workers
          const builder=nearest(available,site,w=>!['build','repair','shelter','embark'].includes(w.job))
          if(!builder){
            if(available.length<workers.length)continue
            return
          }
          if(!error){
            if(this.build(id,'dock',site,[builder]).b){delete ai.portPlan;delete ai.mariner}
            return
          }
          // Dock sites have no village proximity requirement. Send a
          // scout-builder for an uncharted shore, in either interface.
          if((!this.settings.marches||this.settings.shores)&&!this.charted(site,id)&&dist(builder,site)>212&&this.nav.route(builder,site.land,30).length){
            ai.mariner=builder.id;ai.portPlan=position(site)
            this.send(builder,site.land);return
          }
        }
      }
      for(const b of ports){
        if(!b.done)continue
        const fleet=type=>this.people(id,type).filter(u=>this.connected(b,u))
        if(this.settings.dynasty&&t.age>=(islands?2:3)&&target&&!this.peaceLeft()&&(!islands||this.clock>=this.strategy(id).wave||ai.counsel?.priority!=null||this.valley.hill||this.valley.sanctuaries)){
          const coordinated=this.settings.strategy&&islands
          if(coordinated)this.islandSortie(id,target)
          for(const boat of fleet('ferry'))if(boat.job==='idle'){
            if(boat.passengers?.length){
              const shore=this.landing(boat,target)
              if(shore&&!this.cross(boat,shore.land))boat.expedition={...position(target),team:target.team}
            }else if(!coordinated&&(!ai.nextBoat||this.clock>=ai.nextBoat)){
              const home=this.islandHere(this.home(id))
              const group=this.army(id).filter(u=>u.job==='idle'&&!u.raiding&&!u.duty&&!units[u.type].vehicle&&!u.relic&&!u.searchFor&&
                (!islands||this.islandHere(u)===home))
              const convoy=islands&&fleet('ferry').length>1
              const need=islands?this.valley.hill||this.valley.sanctuaries?2:Math.min(9,3+(t.age-2)*2):6
              if(group.length>=need){
                const choice=group.slice(0,islands?this.boatSeats(boat):4)
                if(!this.embark(choice,boat))ai.nextBoat=this.clock+(convoy?6:islands?38:110)
              }
            }
          }
        }
        // Escort duty continues when the dock is training or full.
        const admiral=this.settings.captains&&islands&&ai.persona==='pilot'
        if(this.settings.captains&&islands&&!this.peaceLeft()){
          for(const ship of [...fleet('galley'),...fleet('flagship'),...fleet('cutter')])
            if(!ship.duty)this.escortFerry(ship)
        }
        if(this.settings.edition>=99)this.seaCounters(b,fleet,!b.queue.length&&this.cap(id)>this.reserved(id)+this.pop(id))
        if(b.queue.length||this.cap(id)<=this.reserved(id)+this.pop(id))continue
        if(fleet('fishing').length<(ai.persona==='pilot'?2:1)&&this.fish.some(n=>n.amount>0&&this.connected(b,n))){this.enqueue(b,'fishing');continue}
        if(this.settings.dynasty&&t.resources.wood>250){
          const boat=fleet('fishing').find(u=>u.job==='fish'&&!u.carry&&!this.get(u.target)?.amount)
          if(boat)this.netPen(id,[boat])
        }
        if(t.resources.wood<(islands?130:165))continue
        if(this.partnersAt(b).length&&!fleet('merchant').length){this.enqueue(b,'merchant');continue}
        const galley=fleet('galley')[0]
        if(!galley){this.enqueue(b,'galley');continue}
        const opponent=nearest(this.units,galley,u=>sailing(u)&&this.hostile(id,u.team)&&this.visible(u,id)&&this.connected(u,galley))
        const escorts=this.settings.strategy&&islands&&(this.settings.captains&&galley.duty||this.escortFerry(galley))
        if(!escorts&&opponent)this.attack(galley,opponent)
        else if(!escorts&&galley.job==='idle'){
          const marker=nearest(this.fish,b,n=>this.connected(b,n)&&dist(n,galley)>210)
          if(marker)this.send(galley,marker,true)
        }
        if(admiral&&fleet('ferry').length&&fleet('galley').length<2&&t.resources.wood>220&&
            t.age>=3&&!this.enqueue(b,'galley'))continue
        if(this.settings.dynasty&&islands&&target&&t.age>=3&&this.difficulty!=='easy'&&fleet('ferry').length===1&&
           this.army(id).length>14&&t.resources.wood>260&&t.resources.gold>115){
          if(!this.enqueue(b,'ferry'))continue
        }
        if(this.settings.dynasty&&t.age>=3&&t.resources.wood>400&&t.resources.gold>180&&fleet('galley').length&&(!islands||fleet('ferry').length)){
          const next=['nets','sails','holds','hulls','admiralty','baskets'].find(k=>!this.canQueue(b,k))
          if(next){this.enqueue(b,next);continue}
          if(!fleet('flagship').length&&t.age>=4){this.enqueue(b,'flagship');continue}
        }
        if(t.age<(islands?2:3)||!target||this.peaceLeft())continue
        const ferry=fleet('ferry')[0]
        if(!ferry){if(this.army(id).length>(islands?3:7))this.enqueue(b,'ferry');continue}
        if(this.settings.dynasty||ferry.job!=='idle')continue
        if(ferry.passengers?.length){
          const landing=this.landing(ferry,target)
          if(landing){
            ferry.expedition={...position(target),team:target.team}
            this.cross(ferry,landing.land)
          }
        }else if(!coordinated&&(!ai.nextBoat||this.clock>=ai.nextBoat)){
          const group=this.army(id).filter(u=>u.job==='idle'&&!u.raiding&&!u.duty&&!units[u.type].vehicle&&!u.relic&&u.type!=='healer')
          if(group.length>=(islands?3:6)&&!this.embark(group.slice(0,islands?this.boatSeats(ferry):4),ferry))ai.nextBoat=this.clock+(islands?38:110)
        }
      }
    }
  })
  K.sailing=sailing
})(globalThis.KF)
