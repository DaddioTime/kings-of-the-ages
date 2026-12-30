'use strict'
// Orders for an explicitly selected force. Each unit carries its own small,
// serializable objective. A new order always cancels the old one in setJob.
;((K)=>{
  const {units,buildings,dist,dist2,distance,STEP}=K
  const radii={secure:252,raidVillage:488,engage:256}
  const siege=u=>u.type==='ram'||u.type==='engine'
  const combatant=u=>!u.inside&&u.hp>0&&!K.sailing(u)&&!units[u.type].civil&&units[u.type].attack
  const active=u=>combatant(u)&&!['passive','stand'].includes(u.stance)
  const eligible=u=>u&&!u.inside&&u.hp>0&&!u.relic&&u.type==='healer'
  const labels={blocked:'Weg blockiert',arrived:'Zielpunkt erreicht',target:'Ziel besiegt',lost:'Ziel ausser Sicht',clear:'Gebiet gesichert',raid:'Dorfangriff beendet'}
  K.operationRadius=radii
  K.operationStatus=(g,u)=>u.waitBoat?K.t('Wartet auf die Fähre'):u.shuttle?(u.job==='land'?K.t('Überfahrt'):K.t('Truppen abholen')):
    g.settings.strategy&&u.job==='embark'?K.t('Zum Ufer'):
    u.counter||g.settings.strategy&&u.rescue&&u.focus?K.t('Gegenangriff'):
    u.breach?K.t('Durchbruch'):
    u.operation?.kind==='engage'||g.settings.strategy&&u.job==='idle'&&u.focus&&K.canFight(u)&&!u.guard?
      K.t('Angreifen'):
    u.operation?(u.operation.kind==='secure'?K.t('Gebiet sichern'):K.t('Dorf angreifen')):
    u.rearguard?K.t('Heer begleiten'):u.lastAction?.until>g.clock?K.t(labels[u.lastAction.key]):
    u.job==='attack'?K.t('Ziel angreifen'):u.job==='march'?K.t('Vorrücken'):u.guard?K.t('Halten'):''
  K.forceStatus=(g,list)=>{
    if(!g.settings.reigns||list[0]?.kind!=='unit'||list[0].team!==g.me)return ''
    const states=new Map()
    for(const u of list){
      const key=K.operationStatus(g,u)
      if(key)states.set(key,(states.get(key)||0)+1)
    }
    if(!states.size)return ''
    const [label,n]=[...states].sort((a,b)=>b[1]-a[1])[0]
    const count=list.length
    if(count===1)return label
    const problem=states.get(K.t(labels.blocked))
    if(problem)return problem+' / '+count+' · '+K.t(labels.blocked)
    return (n===count?n:n+' / '+count)+' · '+label
  }
  K.relicRule=options=>['relics','standard','single'].includes(options.victory)?'victory':options.relicMode==='off'?'off':'gold'
  K.canJoinAttack=active
  K.attackStanceIssue=group=>group.some(combatant)&&!group.some(active)?
    'Die Truppen halten oder sind passiv. Wähle eine andere Haltung.':''
  Object.assign(K.Game.prototype,{
    finishAttack(u,key){
      const show=this.settings.reigns&&this.humans.includes(u.team)&&!u.duty&&!u.after?.length
      const goal=show&&key==='blocked'&&this.settings.edition>=101&&(u.operation||u.order||this.get(u.target))
      this.setJob(u,'idle')
      if(this.settings.strategy)u.scan=0
      if(show){
        u.lastAction={key,until:this.clock+(goal?30:10)}
        if(goal)u.lastAction.point={x:goal.x,y:goal.y}
      }
    },
    orderOperation(id,group,point,kind,via=null,arrival=null){
      if(this.peaceLeft())return this.truceText()
      if(kind==='engage'&&!group.some(combatant))return K.t('Wähle kampfbereite Landtruppen.')
      if(kind==='engage')for(const u of group){
        if((combatant(u)||eligible(u))&&['passive','stand'].includes(u.stance)){
          u.stance='aggressive';u.guard=false
        }
      }
      const troops=group.filter(active)
      if(!troops.length)return K.t(K.attackStanceIssue(group)||'Wähle kampfbereite Landtruppen.')
      const pos={x:point.x,y:point.y}
      const medics=group.filter(u=>eligible(u)&&!['passive','stand'].includes(u.stance))
      const modern=this.settings.edition>=101
      const train=modern&&this.teams[id].escortSiege?troops.filter(siege):[]
      if(kind==='engage'&&troops.length>=5||modern&&troops.length>1&&troops.some(u=>K.bows.has(u.type)))this.squadMove(troops,pos,true,false)
      else this.moveGroup(troops,pos,true,false)
      for(const u of troops){
        u.operation={kind,...pos}
        if(train.length&&K.riders.has(u.type))u.siegeLead=K.nearest(train,u).id
        if(arrival)u.operation.arrival=arrival
        if(via){u.transit=[{x:via.x,y:via.y}];u.operation.waypoint=true}
        u.scan=0
        delete u.returning
      }
      const line=troops.filter(u=>!siege(u))
      if(this.settings.commanders)line.sort((a,b)=>Number(K.riders.has(a.type))-Number(K.riders.has(b.type)))
      for(const [i,u] of medics.entries()){
        delete u.after
        const lead=line[i%line.length]||troops[i%troops.length]
        this.send(u,pos,true)
        u.follow=lead.id
        u.rearguard={...pos}
      }
      this.begin()
      return ''
    },
    followLine(u){
      const lead=this.get(u.follow),p=u.rearguard
      if(lead?.operation&&lead.hp>0&&this.allied(u.team,lead.team)&&!lead.inside)return
      const fresh=K.nearest(this.units,u,v=>v.team===u.team&&v.operation&&dist2(v.operation,p)<4&&active(v))
      if(fresh){u.follow=fresh.id;return}
      this.setJob(u,'idle')
    },
    // Stepping back is bounded and uses the same collision check as a walk.
    // Never kite forever, retreat through a wall or cancel a manual hold.
    keepRange(u,o,spec){
      if(!K.bows.has(u.type)||u.guard||u.formation==='circle'||o.kind!=='unit'||units[o.type].range>55||
        u.cool<spec.period*.6||dist2(u,o)>Math.min(88,spec.range*.48)**2)return
      const d=dist(u,o)
      if(d<1)return
      const f=spec.speed*STEP*.72/d
      const x=u.x+(u.x-o.x)*f,y=u.y+(u.y-o.y)*f
      if(!this.nav.canStep(u,x,y))return
      u.x=x;u.y=y;u.walking=true;u.stride+=d*f
    },
    // Visit the last *known* locations of buildings when attacking a
    // settlement. Never query unseen enemies or chase their live positions.
    scoutSettlement(u,op){
      if(!this.fog||op.kind!=='raidVillage')return false
      let mark=op.check&&this.vision.memory[u.team].get(op.check)
      if(!mark){
        delete op.check
        if(op.searched||dist2(u,op)>240**2)return false
        const reports=[...this.vision.memory[u.team].values()]
        mark=K.nearest(reports,u,b=>!K.isBarrier(b.type)&&!buildings[b.type]?.track&&
          this.hostile(u.team,b.team)&&!this.visible(b,u.team)&&dist2(b,op)<radii.raidVillage**2&&!op.skip?.includes(b.id))
        if(!mark){op.searched=true;return false}
        op.check=mark.id;this.clearPath(u)
      }
      if(!this.hostile(u.team,mark.team)||this.visible(mark,u.team)){
        delete op.check;u.scan=0;this.clearPath(u);return true
      }
      delete op.quiet
      if(u.type==='engine'&&u.deployed){this.fold(u,false);return true}
      if(this.approach(u,mark,60)!==0){
        delete op.check
        if((op.skip?.length||0)<8)(op.skip??=[]).push(mark.id)
        else op.searched=true
        this.clearPath(u)
      }
      return true
    },
    operationTarget(u){
      const op=u.operation,s=this.stats(u),zone=radii[op.kind],near=dist2(u,op)<(zone+115)**2
      if(op.kind==='engage'){
        const local=this.battleTarget(u,Math.max(K.engageRadius,s.range+32),op)
        if(local||!near)return local
        return this.battleTarget(u,zone,op,true)
      }
      const reach=Math.max(166,s.range+40)
      let best=null,score=Infinity
      const visit=o=>{
        if(o.hp<=0||o.inside||!this.hostile(u.team,o.team)||op.skip?.includes(o.id))return
        const structure=o.kind==='building'
        if(structure&&(buildings[o.type].track||K.isBarrier(o.type)&&!this.siegeGoal(u,o,op)))return
        const d=distance(u,o)-o.r,inZone=near&&dist2(o,op)<(zone+o.r)**2
        if(!inZone&&(structure||d>reach))return
        if(!structure&&(siege(u)||K.sailing(o)&&d>s.range+u.r))return
        if(!this.visible(o,u.team))return
        // Threats in striking distance first. Rams and engines concentrate
        // on towers, strongholds and production before cheaper buildings.
        const armed=structure?['tower','castle','hall'].includes(o.type):!!units[o.type].attack&&!units[o.type].civil
        const value=d+(structure?(armed?20:buildings[o.type].train?100:200):armed?-145:45)
          -(o.id===u.focus?42:0)-(d<=s.range+u.r?55:0)-(this.settings.commanders?this.roleBias(u,o):0)
        if(value<score||value===score&&o.id<best.id){best=o;score=value}
      }
      const scan=(index,items,from,r)=>{if(index)index.each(from,r,visit);else for(const o of items)visit(o)}
      if(!siege(u)){
        scan(this.localUnits,this.units,u,reach+68)
        if(near&&this.localUnits)scan(this.localUnits,this.units,op,zone+50)
      }
      if(near)scan(this.localStructures,this.structures,op,zone+164)
      return best
    },
    advanceOperation(u){
      const op=u.operation,spec=this.stats(u),engine=u.type==='engine'
      if(engine&&u.changing){this.engineStep(u);return}
      // A deliberate rally point can even be behind the army. The shortcut
      // for a bridge already crossed would otherwise silently skip it.
      if(op.waypoint){
        const waypoint=u.transit?.[0]
        if(waypoint&&dist2(u,waypoint)>22**2){
          if(engine&&u.deployed){this.fold(u,false);return}
          const state=this.approach(u,waypoint,15)
          if(state===0)return
          if(state<0)return this.finishAttack(u,'blocked')
        }
        this.clearPath(u);delete u.transit;delete op.waypoint
      }
      let obj=this.get(u.breach||u.focus)
      if(!obj||obj.hp<=0||obj.inside||!this.hostile(u.team,obj.team)||!this.visible(obj,u.team)){
        if(u.breach||u.focus){u.breach=0;u.focus=0;this.clearPath(u);u.scan=0}
        obj=null
      }
      if(!u.breach&&u.scan<=0){
        const next=this.operationTarget(u)
        if(next!==obj)this.clearPath(u)
        obj=next;u.focus=next?.id||0
        u.scan=.33+(u.id%7)*.021
      }
      const travel=()=>{
        if(!engine||!u.deployed)return true
        this.fold(u,false);return false
      }
      if(obj){
        delete op.quiet;delete op.searched;delete op.check
        if(op.arrival)delete op.arrival
        const reach=spec.range+u.r+obj.r
        if(distance(u,obj)<=reach){
          if(engine&&!u.deployed){
            // Deployment is part of the operation, not a new manual order.
            u.changing=6;u.unfold=true;u.scan=0;this.clearPath(u);return
          }
          if(u.cool<=0)this.damage(u,obj)
          else this.keepRange(u,obj,spec)
          return
        }
        if(!travel())return
        if(this.approach(u,obj,reach)>=0)return
        if(!u.breach&&this.breach(u,obj)&&this.hostile(u.team,this.get(u.breach)?.team))return
        if(u.breach){
          if(this.settings.edition>=101&&this.redirectAssault(u,op,u.breach))return
          return this.finishAttack(u,'blocked')
        }
        op.skip??=[]
        if(op.skip.length===8)return this.finishAttack(u,'blocked')
        if(this.settings.strategy)this.avoidTarget(u,obj)
        op.skip.push(obj.id);u.focus=0;u.scan=0;this.clearPath(u);return
      }
      if(this.scoutSettlement(u,op))return
      // Keep the formation slot, but stop short of blocked foundations.
      // Several quiet scans allow the vision update and trailing ranks to
      // catch up before claiming the area is clear.
      const close=dist2(u,u.order)<46**2||dist2(u,op)<82**2
      if(!close){
        if(!travel())return
        // A formation slot can lie underneath the very tower being attacked.
        // Use ordinary march navigation to its nearest walkable cell. A strict
        // interaction radius would reject the order before the first step.
        const result=this.approach(u,u.order,4)
        if(result===0)return
        if(result>0&&dist2(u,u.order)>46**2&&dist2(u,op)>166**2){
          if(this.settings.edition>=101&&this.redirectAssault(u))return
          return this.finishAttack(u,'blocked')
        }
        if(result<0){
          if(this.breach(u)&&this.hostile(u.team,this.get(u.breach)?.team))return
          u.breach=0
          if(this.settings.edition>=101&&this.redirectAssault(u))return
          if(dist2(u,op)>166**2)return this.finishAttack(u,'blocked')
        }
      }
      op.quiet??=this.tick
      if(this.tick-op.quiet<28)return
      const stuck=op.skip?.some(id=>{const o=this.get(id);return o?.hp>0&&this.visible(o,u.team)&&this.hostile(u.team,o.team)})
      this.finishAttack(u,stuck?'blocked':op.kind==='raidVillage'?'raid':'clear')
    }
  })
})(globalThis.KF)
