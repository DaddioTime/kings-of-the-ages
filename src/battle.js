'use strict'
// One set of target rules for the Attack button, movement and retaliation.
// The UI may propose a destination. It cannot reveal a unit to the simulation.
;((K)=>{
  const {units,buildings,distance,dist2}=K
  const engageRadius=224
  const canFight=u=>u?.kind==='unit'&&u.hp>0&&!u.inside&&!!units[u.type].attack&&!units[u.type].civil
  const siege=u=>u.type==='engine'||u.type==='ram'
  Object.assign(K,{canFight,engageRadius})

  Object.assign(K.Game.prototype,{
    avoidTarget(u,o){
      // A failed approach must not monopolise the next scan. Reconsider
      // later, since a gate, the forest edge or the target itself can move.
      u.avoided=(u.avoided||[]).filter(e=>e.until>this.clock&&e.id!==o.id).slice(-5)
      u.avoided.push({id:o.id,until:this.clock+4})
      this.clearPath(u);u.scan=0;u.focus=0
    },
    roleBias(u,o){
      if(u.type==='galleon'&&o.kind==='building')return 224
      if(u.type==='fireShip'&&K.sailing(o))return 77
      if(u.type==='spear'&&K.riders.has(o.type))return 76
      if(K.riders.has(u.type)&&K.bows.has(o.type))return 39
      if(!siege(u))return 0
      if(K.isGate(o.type))return 210
      if(K.isBarrier(o.type))return 68
      if(o.type==='castle'||o.type==='tower')return 115
      return 0
    },
    siegeGoal(u,o,op,fresh=false){
      // An order to move is never permission to raze a wall. Once a gate
      // is down the breaching code can take the army through the gap.
      return this.settings.commanders&&siege(u)&&(fresh||op&&(K.isGate(o.type)||dist2(op,o)<(o.r+6)**2))
    },
    canEngage(u,o,reach,op=null,fresh=false){
      if(!o||o.hp<=0||o.inside||!this.hostile(u.team,o.team)||!this.visible(o,u.team))return false
      if(u.type==='blastShip'&&u.job!=='attack'&&u.job!=='march')return false
      if(u.type==='galleon'&&distance(u,o)-u.r-o.r<130&&u.guard)return false
      if(o.kind==='building'){
        if(buildings[o.type].track||K.isBarrier(o.type)&&!this.siegeGoal(u,o,op,fresh))return false
      }else if(o.kind!=='unit'||siege(u))return false
      if(K.sailing(o)&&!K.sailing(u)&&distance(u,o)>reach+o.r)return false
      if(u.avoided?.some(e=>e.id===o.id&&e.until>this.clock))return false
      return true
    },
    battleTarget(u,radius,op=null,atGoal=false,fresh=false){
      if(this.clock<this.settings.peace*60)return null
      const from=atGoal?op:u
      let best=null,score=Infinity,reach
      const visit=o=>{
        if(o.team===u.team||o.hp<=0||o.inside||op?.skip?.includes(o.id))return
        const d=distance(from,o)-o.r
        if(d>radius)return
        reach??=this.stats(u).range+u.r
        if(!this.canEngage(u,o,reach,op,fresh))return
        if(!op&&!fresh&&u.stance==='defensive'&&u.job==='idle'&&u.anchor&&dist2(o,u.anchor)>(reach+o.r+128)**2)return
        // Once inside the designated area, do not start an endless chain
        // across the map. At the approach the column still fights its way in.
        if(op&&!atGoal&&dist2(u,op)<(K.operationRadius.engage+112)**2&&
           distance(op,o)-o.r>K.operationRadius.engage&&d>reach)return
        const range=atGoal?distance(u,o)-o.r:d
        // Compare actual surface distances, including square buildings. A
        // small preference keeps a fighter from dithering between neighbours.
        const value=range-(u.focus===o.id&&!fresh?14:0)-(this.settings.commanders?this.roleBias(u,o):0)
        if(value<score||value===score&&o.id<best.id){best=o;score=value}
      }
      // Never use a last-tick spatial index when choosing a point between
      // simulation steps. It could differ after a save and restore.
      if(!siege(u)){
        if(!fresh&&this.localUnits)this.localUnits.each(from,radius+56,visit,-1,u.team)
        else for(const o of this.units)visit(o)
      }
      if(!fresh&&this.localStructures)this.localStructures.each(from,radius+164,visit,-1,u.team)
      else for(const o of this.structures)visit(o)
      return best
    },
    strikePoint(group){
      let best=null,low=Infinity
      for(const u of group){
        if(!canFight(u)||K.sailing(u))continue
        const foe=this.battleTarget(u,Math.max(engageRadius,this.stats(u).range+32),null,false,true)
        if(!foe)continue
        const gap=distance(u,foe)-foe.r-u.r
        if(gap<low||gap===low&&foe.id<best.id){best=foe;low=gap}
      }
      return best&&{x:best.x,y:best.y}
    },
    // Remember only positions seen by this team. Stragglers continue to
    // the last contact when the front rank kills the target en route.
    afterContact(u,key){
      const dest=u.pursuit
      if(this.settings.edition>=101&&key==='target'&&dest&&u.stance==='aggressive'&&!u.duty&&!u.after?.length&&canFight(u)&&!K.sailing(u)&&!this.peaceLeft()){
        const next=this.battleTarget(u,Math.max(engageRadius,this.stats(u).range+32))
        if(next){
          this.send(u,dest,true)
          u.operation={kind:'engage',x:dest.x,y:dest.y};u.focus=next.id;u.scan=0
          return
        }
      }
      if(dest&&u.stance==='aggressive'&&!u.duty&&!u.after?.length&&!K.sailing(u)&&
         dist2(u,dest)>Math.max(engageRadius,this.stats(u).range+36)**2){
        this.send(u,dest,true)
        u.scan=0
      }else this.finishAttack(u,key)
    },
    // Retaliate without replacing the order, queued waypoints or work
    // carried by a unit. Retreating troops can hit back but never turn
    // around. Guards never step off a hold position.
    counterStep(u){
      if(!u.respondTo&&!u.counter)return false
      if(!(u.respondUntil>this.clock)){
        delete u.respondTo;delete u.respondUntil
        if(u.counter){delete u.counter;this.clearPath(u);u.scan=0}
        return false
      }
      const reach=this.stats(u).range+u.r
      let foe=this.get(u.respondTo)
      // Alternating hits from archers on opposite sides must not make a
      // melee unit turn back and forth. Prefer an attacker already in reach.
      if(u.counter&&u.counter!==u.respondTo&&foe&&distance(u,foe)>reach+foe.r){
        const current=this.get(u.counter)
        if(this.canEngage(u,current,reach)&&distance(u,current)-current.r<=distance(u,foe)-foe.r+28)
          foe=current
      }
      const ready=foe&&this.canEngage(u,foe,reach)&&u.stance!=='passive'&&!u.inside&&
        (u.job==='walk'||u.job==='march'||u.job==='attack'||u.job==='idle'||u.job==='explore'||u.job==='embark')&&!u.breach
      // The village watch retains its existing return-to-post behaviour.
      if(ready&&!u.guard&&u.job==='idle'&&!u.counter&&!K.sailing(u)&&u.type!=='ram'&&
         this.teams[u.team].distress?.some(e=>e.from===foe.id&&e.end>this.clock))return false
      if(ready){
        const gap=distance(u,foe)-foe.r
        if(gap<=reach){
          if(u.cool<=0)this.damage(u,foe)
          if(u.job==='walk'||u.job==='explore'||u.job==='embark')return false
          if(u.counter!==foe.id){this.clearPath(u);u.counter=foe.id}
          return true
        }
        if(!u.guard&&u.stance!=='stand'&&u.job!=='walk'&&u.job!=='explore'&&u.job!=='embark'&&
            gap<=Math.max(engageRadius+60,reach+36,this.stats(foe).range+foe.r+30)&&
            (u.stance!=='defensive'||!u.anchor||dist2(foe,u.anchor)<(reach+foe.r+135)**2)){
          if(u.counter!==foe.id){this.clearPath(u);u.counter=foe.id}
          if(this.approach(u,foe,reach+foe.r)>=0)return true
          this.avoidTarget(u,foe)
        }
      }
      if(u.counter){delete u.counter;this.clearPath(u);u.scan=0}
      return false
    }
  })
})(globalThis.KF)
