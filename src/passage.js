'use strict'
// A ferry owns the itinerary. The people waiting on shore still belong to
// the simulation and can be redirected, attacked or dismissed individually.
// A new player order supersedes the itinerary through setJob, on either end.
;((K)=>{
  const {dist2,units}=K
  const position=p=>({x:p.x,y:p.y})
  const ready=ship=>ship.job==='idle'&&!ship.inside&&!ship.passengers?.length&&!ship.expedition&&!ship.shuttle
  const passenger=u=>K.canBoard(u)&&!u.relic&&!u.inside
  const actions=new Set(['engage','attack','march','move','secure','raidVillage'])
  K.passageActions=actions
  Object.assign(K.Game.prototype,{
    // Coordinate a single wave and leave a home guard. Do not requisition
    // a boat, worker or escort that already has a job. Scouting uses the
    // published island geometry until a landmark is actually discovered.
    islandSortie(id,target){
      const t=this.teams[id],ai=t.ai,home=this.home(id)
      if(!target||!home||ai.nextBoat>this.clock||this.peaceLeft()||t.threat?.until>this.clock||
         this.islandHere(home)===this.islandHere(target)||!this.islandHere(target))return 0
      const boats=this.people(id,'ferry').filter(ready)
      if(!boats.length)return 0
      const available=this.army(id).filter(u=>passenger(u)&&!u.guard&&!u.focus&&!u.duty&&
        !u.searchFor&&u.stance!=='passive')
      const base=this.islandHere(home)
      const urgent=ai.counsel?.priority!=null||this.valley.hill||this.valley.sanctuaries
      // Reuse a beachhead after its opponents have fallen. Otherwise a
      // full population can leave the army patrolling an empty island forever.
      // Do not withdraw troops from a live battle or an objective.
      let fit=available.filter(u=>u.job==='idle'&&!u.raiding&&this.islandHere(u)===base)
      let reserve=urgent?1:this.settings.captains?this.strategy(id).keep:Math.min(4,this.strategy(id).keep)
      if(this.settings.captains&&!this.scenario&&!this.mission&&!this.humans.includes(id)){
        const shore=this.islandHere(target)
        const clear=this.terrain.regions.filter(r=>r!==shore&&r!==base&&r.team.length&&r.team.every(k=>this.teams[k]?.out)&&
          !this.valley.sanctuaries?.some(p=>this.islandHere(p)===r&&!this.allied(id,p.owner))&&
          (!this.valley.hill||this.islandHere(this.valley.hill)!==r)&&
          !this.enemies(id).some(t=>this.islandHere(this.knownPosition(t.id,id))===r))
        for(const region of clear){
          const group=available.filter(u=>this.islandHere(u)===region&&u.raiding&&['idle','march'].includes(u.job)&&
            this.clock-(u.lastHit??-60)>12)
          if(group.filter(K.canFight).length<2)continue
          fit=group;reserve=0;break
        }
      }
      const capacity=boats.reduce((n,b)=>n+this.boatSeats(b),0)
      const count=Math.min(capacity,fit.length-reserve)
      if(count<(urgent||reserve===0?2:Math.min(6,3+t.age-2)))return 0
      const healers=fit.filter(u=>u.type==='healer')
      const main=fit.filter(K.canFight).sort((a,b)=>dist2(a,target)-dist2(b,target)||a.id-b.id)
      const force=main.slice(0,count)
      if(force.length<2)return 0
      if(healers.length&&force.length>4)force[force.length-1]=healers[0]
      const aim=this.raidApproach(t,force,target)
      const result=this.arrangePassage(id,force,'engage',aim,null,true)
      if(!result?.booked){ai.nextBoat=this.clock+12;return 0}
      if(this.settings.captains){
        const advance=force.filter(u=>u.job==='embark')
        if(advance.length&&this.hostile(id,aim.team)){
          this.recordVoyage(t,advance,aim)
          const trip=ai.counsel?.expedition
          if(trip)trip.sea=true
        }
      }
      ai.nextBoat=this.clock+(urgent?24:this.settings.captains&&ai.persona==='pilot'?30:38)
      this.event('raid',home,{count:result.booked,team:id})
      return result.booked
    },
    escortFerry(ship){
      const id=ship.team
      const convoy=K.nearest(this.people(id,'ferry'),ship,b=>b.shuttle&&b.job==='land'&&this.connected(b,ship))
      if(!convoy)return false
      const threat=K.nearest(this.units,convoy,u=>K.sailing(u)&&this.hostile(id,u.team)&&K.canFight(u)&&
        this.visible(u,id)&&this.connected(u,ship),400)
      if(threat){
        if(ship.job!=='attack'||ship.target!==threat.id)this.attack(ship,threat)
      }else if(ship.job!=='march'||dist2(ship.order,convoy)>140**2){
        this.send(ship,convoy,true)
      }
      return true
    },
    arrangePassage(id,group,action,point,enemy,raid=false){
      if(!this.terrain.regions||!this.sea||!this.terrain.land(point.x,point.y))return
      const island=this.islandHere(point)
      if(!island)return
      const local=[],coasts=new Map()
      let remote=0
      for(const u of group){
        if(K.sailing(u)||this.islandHere(u)===island||
           action==='attack'&&K.distance(u,enemy)<=this.stats(u).range+u.r+enemy.r){
          local.push(u);continue
        }
        remote++
        if(!passenger(u))continue
        const sector=this.nav.districtOf(u,id)
        if(!coasts.has(sector))coasts.set(sector,[])
        coasts.get(sector).push(u)
      }
      if(!remote)return
      const ferries=this.people(id,'ferry').filter(ready)
      const transports=[]
      let booked=0,boats=0
      for(const [sector,pool] of coasts){
        if(!ferries.length)break
        // Prefer the nearest free ferry to a boat already committed to
        // trade, manual boarding or an earlier expedition.
        const anchor=K.nearest(pool,point)
        const byDistance=(a,b)=>dist2(a,anchor)-dist2(b,anchor)||a.id-b.id
        const choices=[]
        let capacity=0
        for(const boat of ferries.sort(byDistance)){
          const pickup=this.landing(boat,anchor,Infinity,{to:point,sector,occupied:choices.map(c=>c.pickup.water)})
          if(!pickup||this.islandHere(pickup.land)!==this.islandHere(anchor)||
              sector&&this.nav.districtOf(pickup.land,id)!==sector||!this.landing(boat,point))continue
          choices.push({boat,pickup,people:[]})
          capacity+=this.boatSeats(boat)
          if(capacity>=pool.length)break
        }
        if(!choices.length)continue
        // Balance waves by capacity. Reserve people, not anonymous places:
        // a player can pull out a single troop without vacating the ferry.
        pool.sort(byDistance)
        for(const u of pool){
          const seat=choices.reduce((a,b)=>a.people.length*this.boatSeats(b.boat)<=b.people.length*this.boatSeats(a.boat)?a:b)
          seat.people.push(u)
        }
        for(const {boat,pickup,people} of choices){
          if(!people.length)continue
          const route={action,...position(point),from:position(pickup.land)}
          if(enemy)route.target=enemy.id
          if(raid)route.realm=point.team
          for(const u of people){
            delete u.after;delete u.duty;delete u.raiding;delete u.raidingTarget
            this.setJob(u,'embark',boat.id)
            u.waitBoat=true
          }
          this.collectWave(boat,route,pickup)
          transports.push(boat)
          ferries.splice(ferries.indexOf(boat),1)
          booked+=people.length;boats++
        }
      }
      if(booked){
        this.begin()
        this.tell(id,K.msg('Überfahrt · Personen {0} · Fähren {1}',booked,boats),'ferry',point)
      }
      if(booked<remote){
        const reason=!coasts.size?K.t('Nur Personen ohne Fahrzeuge oder Reliquien können einsteigen.'):
          !boats&&!ferries.length?K.t('Für diese Überfahrt brauchst du eine freie Fähre.'):
          !boats?K.t('Kein erreichbarer Anlegeplatz für diese Überfahrt.'):
          K.msg('An Land geblieben · {0}. Prüfe Fähren, Fahrzeuge und Reliquien.',remote-booked)
        if(!booked&&!local.length)return {error:reason}
        this.tell(id,reason,'ferry',point)
      }
      return {local,booked,transports}
    },
    // Only the warships included in this order can change duty. Balance
    // them over the ferries in their own sea basin, in stable selection order.
    coverPassage(group,boats){
      const byBoat=new Map(boats.map(b=>[b,[]]))
      for(const u of group){
        if(!K.sailing(u)||!units[u.type].attack)continue
        const next=boats.filter(b=>this.connected(b,u)).sort((a,b)=>byBoat.get(a).length-byBoat.get(b).length||dist2(a,u)-dist2(b,u))[0]
        if(next)byBoat.get(next).push(u)
      }
      const assigned=new Set()
      for(const [boat,guards] of byBoat)if(guards.length&&!this.setDuty(guards,'escort',boat)){
        this.countDeed(this.teams[boat.team],'convoys')
        for(const u of guards)assigned.add(u)
      }
      return assigned
    },
    // A shift order may finish after the other members of a column.
    // Join their itinerary at the same coast, even when the first boat
    // has already sailed. Keep subsequent orders on the passenger.
    continuePassage(u,q,foe){
      if(!['move','march','attack'].includes(q.action)||K.sailing(u))return false
      const to=q.action==='attack'?foe:q.point
      if(!to||!this.terrain.land(to.x,to.y)||!this.islandHere(to)||this.islandHere(to)===this.islandHere(u))return false
      if(foe&&(!this.hostile(u.team,foe.team)||!this.visible(foe,u.team)||foe.hp<=0||
               K.distance(u,foe)<=this.stats(u).range+u.r+foe.r))return false
      const ship=passenger(u)&&this.people(u.team,'ferry').find(b=>{
        const r=b.shuttle
        return r&&r.action===q.action&&r.realm==null&&
          (foe?r.target===foe.id:this.islandHere(r)===this.islandHere(to)&&dist2(r,to)<100**2)&&
          this.nav.districtOf(r.from,u.team)===this.nav.districtOf(u,u.team)
      })
      if(ship){
        this.setJob(u,'embark',ship.id)
        if(ship.job!=='board'||ship.passengers.length+this.waitingAt(ship).filter(v=>!v.waitBoat).length>this.boatSeats(ship))
          u.waitBoat=true
        return true
      }
      const later=u.after
      const route=this.arrangePassage(u.team,[u],q.action,to,foe)
      if(later?.length)u.after=later
      if(route?.error)this.tell(u.team,route.error,'ferry',u)
      return !!(route?.booked||route?.error)
    },
    waitingAt(boat){
      return this.units.filter(u=>u.job==='embark'&&u.target===boat.id&&u.team===boat.team&&!u.inside&&u.hp>0)
    },
    collectWave(boat,route,spot=null){
      const waiting=this.waitingAt(boat)
      if(!waiting.length)return
      const pickup=spot||this.landing(boat,route.from)
      if(!pickup){
        for(const u of waiting)this.setJob(u,'idle')
        this.tell(boat.team,K.t('Der Anlegeplatz ist blockiert. Wähle ein anderes Ufer.'),'ferry',route.from)
        return
      }
      waiting.sort((a,b)=>dist2(a,pickup.land)-dist2(b,pickup.land)||a.id-b.id)
      const seats=this.boatSeats(boat)
      this.setJob(boat,'board')
      boat.passengers??=[]
      boat.shuttle=route;boat.beach=pickup
      route.since=this.tick
      delete route.arrived
      for(const [i,u] of waiting.entries()){
        if(i<seats){delete u.waitBoat;this.clearPath(u)}
        else u.waitBoat=true
      }
    },
    shuttleStep(boat){
      const route=boat.shuttle,waiting=this.waitingAt(boat)
      const active=waiting.filter(u=>!u.waitBoat)
      const stop=()=>{
        for(const u of waiting)this.setJob(u,'idle')
        this.setJob(boat,'idle')
        this.tell(boat.team,K.t('Der Anlegeplatz ist blockiert. Wähle ein anderes Ufer.'),'ferry',boat)
      }
      if(boat.job==='land'){
        const step=this.approach(boat,boat.beach.water,9)
        if(step===0&&this.tick-route.since<240/K.STEP)return
        if(step>0&&this.disembark(boat))return
        // A foundation or a newly placed wall may have sealed the landing.
        // Try another reachable beach once. Keep any passengers aboard if
        // no landing exists and give control back to the player.
        if(!route.retry){
          const beach=this.landing(boat,route)
          if(beach){
            route.retry=true;route.since=this.tick;boat.beach=beach;this.clearPath(boat);return
          }
        }
        return stop()
      }
      if(active.length){
        const step=this.approach(boat,boat.beach.water,9)
        if(step<0)return stop()
        if(step>0)route.arrived??=this.tick
        if(this.tick-route.since<240/K.STEP&&
           (route.arrived==null||this.tick-route.arrived<60/K.STEP))return
        // One blocked soldier must never keep a loaded vessel at the pier.
        for(const u of active)this.setJob(u,'idle')
        this.tell(boat.team,K.t('Nicht alle Truppen konnten das Ufer erreichen.'),'ferry',boat.beach.land)
      }
      if(boat.passengers.length){
        if(this.cross(boat,route))return stop()
        boat.shuttle=route;route.since=this.tick
        delete route.retry;delete route.arrived
      }else{
        this.setJob(boat,'idle')
        this.collectWave(boat,route)
      }
    },
    landWave(boat,route,group){
      const target=this.get(route.target),kind=route.action,point=position(route)
      const queued=group.filter(u=>u.after?.length).map(u=>[u,u.after])
      const attack=kind==='attack'&&target?.hp>0&&this.hostile(boat.team,target.team)&&
        this.visible(target,boat.team)&&this.islandHere(target)===this.islandHere(point)
      if(attack){
        const leader=group.find(K.canFight)
        for(const u of group){
          if(u.type==='healer'&&leader)this.assist(u,leader)
          else this.attack(u,target)
        }
      }else if(['secure','engage','raidVillage','attack'].includes(kind)&&!this.peaceLeft()&&group.some(K.canFight)){
        const order=kind==='attack'?'engage':kind
        if(this.orderOperation(boat.team,group,point,order))this.moveGroup(group,point,true)
      }else this.moveGroup(group,point,kind!=='move')
      for(const [u,later] of queued)u.after=later
      if(route.realm!=null)for(const u of group){u.raiding=true;u.raidingTarget=route.realm}
      this.collectWave(boat,route)
    }
  })
})(globalThis.KF)
