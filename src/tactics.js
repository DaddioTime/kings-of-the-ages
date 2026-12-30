'use strict'
;((K)=>{
  const {units,buildings,dist,dist2,distance,nearest,ASPECT,STEP}=K
  const stances={aggressive:'Aggressiv',defensive:'Defensiv',stand:'Halten',passive:'Passiv'}
  const formations={line:'Linie',column:'Kolonne',loose:'Locker',box:'Karree',wings:'Flügel',circle:'Schutzkreis'}
  const point=o=>({x:o.x,y:o.y})
  const rank=u=>u.type==='healer'?4:u.type==='engine'?3:units[u.type].range>50?2:units[u.type].civil?1:0
  const center=group=>group.reduce((m,u)=>({x:m.x+u.x/group.length,y:m.y+u.y/group.length}),{x:0,y:0})
  const soldier=u=>!units[u.type].civil&&!units[u.type].ship
  Object.assign(K.Game.prototype,{
    training(b){
      const unit=this.nation(b.team)?.special
      return (buildings[b.type].train||[]).filter(k=>(units[k].nation==null||k===unit||b.type==='castle'&&this.allySpecial(b.team,k))&&!this.restricted(b.team,k))
    },
    borderBonus(u){
      return u.type==='border'&&this.structures.some(b=>b.team===u.team&&b.hp>0&&b.done&&dist2(u,b)<240**2)
    },
    circleSlots(group,dest){
      const heart=this.nav.closest(dest,group[0])||dest
      const mid=center(group),{dx,dy}=K.direction(mid,heart)
      const byDistance=(a,b)=>dist2(a,mid)-dist2(b,mid)||a.id-b.id
      const healers=group.filter(u=>u.type==='healer').sort(byDistance)
      const archers=group.filter(u=>u.type!=='healer'&&K.bows.has(u.type)).sort(byDistance)
      const rest=group.filter(u=>u.type!=='healer'&&!K.bows.has(u.type)).sort(byDistance)
      const slots=[]
      let radius=0,row=0
      function band(pool,spacing){
        while(pool.length){
          // Centre a small group of healers around the same midpoint.
          // Spread a few extra archers around the rim instead of leaving
          // a single one in an otherwise empty outer ring.
          let size=Math.max(1,Math.floor(radius*2*Math.PI/spacing))
          if(!radius&&pool.length<=6){
            size=pool.length
            if(size>1)radius=Math.ceil(spacing/(2*K.sin(Math.PI/size)))
          }else if(radius&&pool.length>size&&pool.length<=size+3){
            size=pool.length
            radius=Math.ceil(spacing/(2*K.sin(Math.PI/size)))
          }
          size=Math.min(size,pool.length)
          for(let i=0;i<size;i++){
            const a=Math.PI*2*(i/size+(row%2?.5/size:0))
            // Match by offset at the *start* of the move. A distant
            // destination otherwise assigns all near-side slots to the
            // front rank, making it cross through the healers on the way.
            const x=radius*(size===1?dx:K.cos(a))
            const y=radius*(size===1?dy:K.sin(a))*ASPECT
            const aim={x:heart.x+x,y:heart.y+y}
            const u=nearest(pool,{x:mid.x+x,y:mid.y+y})
            pool.splice(pool.indexOf(u),1)
            const point=this.nav.closest(aim,u)||heart
            slots.push({u,point,row})
          }
          row++;radius+=spacing
        }
      }
      band.call(this,healers,36)
      radius=Math.max(68,radius+22)
      band.call(this,archers,38)
      band.call(this,rest,rest.some(u=>u.type==='elephant')?56:42)
      return slots
    },
    formationSlots(group,dest,shape){
      if(shape==='circle')return this.circleSlots(group,dest)
      const mid=center(group),cols=shape==='box'?Math.ceil(Math.sqrt(group.length)):shape==='wings'?Math.max(2,Math.ceil(Math.sqrt(group.length)/2)*2):shape==='column'?1:shape==='line'?Math.min(10,group.length):Math.ceil(Math.sqrt(group.length*1.32))
      const gap=shape==='loose'?56:34,rows=Math.ceil(group.length/cols)
      const {dx,dy}=K.direction(mid,dest)
      const lateral=o=>dx*o.y/ASPECT-dy*o.x
      const order=group.slice().sort((a,b)=>rank(a)-rank(b)||lateral(a)-lateral(b))
      const slots=[]
      if(this.settings.commanders&&shape==='wings'){
        // Mirror the riders on the two outside edges, then fill the
        // centre from the first rank backwards. Short rows stay centred.
        const horse=order.filter(u=>K.riders.has(u.type)),foot=order.filter(u=>!K.riders.has(u.type))
        const plan=order.map((u,i)=>{
          const row=Math.floor(i/cols),n=Math.min(cols,order.length-row*cols)
          return {row,span:i%cols-(n-1)/2}
        })
        plan.sort((a,b)=>Math.abs(b.span)-Math.abs(a.span)||a.row-b.row||a.span-b.span)
        const wings=plan.splice(0,horse.length).sort((a,b)=>a.span-b.span||a.row-b.row)
        plan.sort((a,b)=>a.row-b.row||a.span-b.span)
        return wings.concat(plan).map(({row,span},i)=>{
          const u=i<horse.length?horse[i]:foot[i-horse.length]
          const side=span*gap+Math.sign(span)*58,fwd=((rows-1)*.5-row)*gap+Math.abs(span)*15
          const aim={x:dest.x+dx*fwd-dy*side,y:dest.y+(dy*fwd+dx*side)*ASPECT}
          return {u,point:this.nav.closest(aim,u)||dest,row}
        })
      }
      if(shape==='box'){
        // Fill the outside ring with hardy troops, then the protected centre.
        const grid=[]
        for(let i=0;i<order.length;i++){
          const row=Math.floor(i/cols),n=Math.min(cols,order.length-row*cols)
          const side=i%cols-(n-1)*.5,fwd=(rows-1)*.5-row
          grid.push({side,fwd,row,ring:Math.max(Math.abs(side),Math.abs(fwd))})
        }
        grid.sort((a,b)=>b.ring-a.ring||a.row-b.row||a.side-b.side)
        return grid.map(({side,fwd,row},i)=>{
          const aim={x:dest.x+(dx*fwd-dy*side)*gap,y:dest.y+(dy*fwd+dx*side)*ASPECT*gap}
          return {u:order[i],point:this.nav.closest(aim,order[i])||dest,row}
        })
      }
      for(let row=0;row<rows;row++){
        const line=order.slice(row*cols,row*cols+cols).sort((a,b)=>lateral(a)-lateral(b))
        for(let i=0;i<line.length;i++){
          const sign=i-(line.length-1)*.5
          const side=sign*gap+(shape==='wings'?Math.sign(sign)*58:0)
          const fwd=((rows-1)*.5-row)*gap+(shape==='wings'?Math.abs(sign)*15:0)
          const aim={x:dest.x+dx*fwd-dy*side,y:dest.y+(dy*fwd+dx*side)*ASPECT}
          const u=line[i]
          slots.push({u,point:this.nav.closest(aim,u)||dest,row})
        }
      }
      return slots
    },
    crossing(group,dest){
      if(group.length<4)return
      const mid=center(group),team=group[0].team
      const actor=nearest(group,mid)
      const bridges=this.terrain.bridges.map(y=>({x:this.terrain.riverX(y),y}))
      const gates=this.structures.filter(b=>K.isGate(b.type)&&b.done&&!b.locked&&this.allied(team,b.team))
      if(!bridges.length&&!gates.length)return
      const path=[actor,...this.nav.route(actor,dest)]
      // Use an actual shared path. A gate on the other side of a wall or a
      // bridge on an unrelated road should never pull a group off course.
      for(let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i],dx=b.x-a.x,dy=b.y-a.y,len=dist2(a,b)
        if(len<1)continue
        for(const c of [...gates,...bridges]){
          if(dist2(c,dest)<115**2||dist2(c,mid)<60**2)continue
          const f=K.clamp(((c.x-a.x)*dx+(c.y-a.y)*dy/(ASPECT*ASPECT))/len,0,1)
          if(dist2(c,{x:a.x+dx*f,y:a.y+dy*f})>(c.type?33:61)**2)continue
          const vx=c.type?dx/Math.sqrt(len):Math.sign(dest.x-mid.x),vy=c.type?dy/Math.sqrt(len):0
          const span=c.type?49:130
          return [-1,0,1].map(d=>this.nav.closest({x:c.x+span*d*vx,y:c.y+span*d*vy},actor))
        }
      }
    },
    // When a crossing is wide enough, use parallel lines through it. Each
    // line must fit from entry to exit on the current team's walking grid.
    // If only the middle is clear, leave the route to normal pathfinding.
    crossingLanes(group,transit){
      const [a,c,b]=transit,team=group[0].team,nav=this.nav
      const {dx,dy}=K.direction(a,b)
      const lateral=p=>(p.y-c.y)*dx/ASPECT-(p.x-c.x)*dy
      const near=[]
      const offset=d=>transit.map(p=>({x:p.x-dy*d,y:p.y+dx*d*ASPECT}))
      for(const d of [-32,-16,0,16,32]){
        const path=offset(d)
        if(path.every(t=>nav.free(t.x,t.y,team))&&nav.clearLine(path[0],path[1],team)&&nav.clearLine(path[1],path[2],team))
          near.push(path)
      }
      const lanes=new Map()
      if(near.length<2)return lanes
      const ordered=group.slice().sort((u,v)=>lateral(u)-lateral(v)||u.id-v.id)
      for(const [i,u] of ordered.entries())lanes.set(u,near[Math.floor(i*near.length/group.length)])
      return lanes
    },
    squadMove(group,p,fight,append){
      const shape=group.find(u=>u.formation)?.formation
      const transit=this.crossing(group,p)
      const lanes=transit&&this.settings.strategy?this.crossingLanes(group,transit):null
      const slots=this.formationSlots(group,p,shape)
      const travel=shape==='circle'?Math.max(...slots.map(s=>dist(s.u,s.point)/(units[s.u.type].speed*this.paceFactor(s.u)))):0
      for(const {u,point:dest} of slots){
        const combat=fight&&u.type!=='villager'&&u.stance!=='passive'
        const order={action:combat?'march':'move',point:dest}
        if(group.length>=28)order.convoy=point(p)
        if(this.defer(u,order,append))continue
        this.send(u,dest,combat)
        if(travel>1&&!transit)u.marchPace=Math.min(units[u.type].speed,Math.max(24,dist(u,dest)/travel/this.paceFactor(u)))
        if(order.convoy)u.convoy=order.convoy
        if(transit)u.transit=(lanes?.get(u)||transit).map(point)
      }
      this.begin()
    },
    changeStance(group,stance){
      const troops=group.filter(soldier)
      if(!Object.hasOwn(stances,stance)||!troops.length)return K.t('Wähle zuerst deine Truppen.')
      for(const u of troops){
        delete u.rescue;delete u.counter;delete u.watch;u.stance=stance;u.focus=0;u.scan=0;u.guard=stance==='stand'
        u.anchor=point(u)
        if(stance==='stand'){delete u.duty;delete u.after;this.hold(u)}
        else if(stance==='passive'&&u.job==='march'){u.job='walk';delete u.operation;delete u.rearguard}
      }
      this.begin();return ''
    },
    changeFormation(group,shape){
      const troops=group.filter(soldier)
      if(!Object.hasOwn(formations,shape)||!troops.length)return K.t('Wähle zuerst deine Truppen.')
      for(const u of troops)u.formation=shape
      // Changing shape during a raid only changes the ranks. Do not
      // silently downgrade a continuing area order to a one-way march.
      if(this.settings.strategy&&troops.some(u=>u.job==='attack'||u.job==='embark'||u.after?.length||
         this.revisedOrders&&(u.operation?.waypoint||u.operation?.arrival))){
        // Reissuing the objective would discard its timed approach or
        // waypoint. Take up the new ranks at the next move as a group.
        this.begin();return ''
      }
      const pending=troops.find(u=>u.operation)?.operation
      if(pending&&troops.every(u=>u.rearguard||u.operation?.kind===pending.kind&&dist2(u.operation,pending)<1))
        return this.orderOperation(troops[0].team,troops,pending,pending.kind)
      const goal=troops.find(u=>u.order&&['walk','march'].includes(u.job))?.order
      this.squadMove(troops,goal||center(troops),troops.some(u=>u.job==='march'),false)
      return ''
    },
    setDuty(group,kind,target,append){
      const onWater=this.settings.captains&&kind==='escort'&&K.sailing(target)
      const troops=group.filter(u=>u!==target&&(onWater?
        K.sailing(u)&&units[u.type].attack&&this.connected(u,target):
        soldier(u)&&u.type!=='engine'))
      if(!troops.length)return K.t('Wähle eine Begleitgruppe.')
      for(const [i,u] of troops.entries()){
        if(append&&kind==='patrol'&&u.duty?.kind==='patrol'){
          if(u.duty.points.length<24)u.duty.points.push(point(target))
          continue
        }
        delete u.after;this.setJob(u,'idle')
        if(u.stance==='stand')u.stance='defensive'
        u.guard=false;u.anchor=point(u)
        u.duty=kind==='patrol'?{kind,points:[point(u),point(target)],next:1,laps:0}:
          {kind,target:target.id,angle:2.4*i}
      }
      this.begin();return ''
    },
    dutyStep(u){
      const d=u.duty
      if(!d||u.job==='attack'||u.job==='shelter')return false
      let dest
      if(d.kind==='escort'){
        const leader=this.get(d.target)
        if(!leader||leader.hp<=0||!this.allied(u.team,leader.team)){
          delete u.duty;this.setJob(u,'idle');return false
        }
        dest={x:leader.x+K.cos(d.angle)*56,y:leader.y+K.sin(d.angle)*37}
        if(this.settings.captains&&K.sailing(u)){
          if(!K.sailing(leader)||!this.connected(u,leader)){delete u.duty;this.setJob(u,'idle');return false}
          if(!this.sea.free(dest.x,dest.y)||this.sea.basin(dest)!==this.lake(u))dest=point(leader)
        }
      }else{
        dest=d.points[d.next]
        if(dist2(dest,u)<38**2||d.until&&d.until<this.clock){
          if(d.next===0)d.laps++
          d.next=(d.next+1)%d.points.length
          dest=d.points[d.next];d.until=0
        }
        if(!d.until)d.until=this.clock+15+dist(dest,u)/Math.max(1,units[u.type].speed)*3
      }
      const passive=u.stance==='passive'
      u.job=passive?'walk':'march';u.order=dest;u.anchor=point(u)
      if(d.kind==='escort'&&dist2(dest,u)<36**2)u.job='idle'
      return false
    },
    fold(u,deploy){
      if(u.type!=='engine'||u.changing||!!u.deployed===deploy)return false
      if(deploy)this.setJob(u,'idle')
      u.changing=deploy?6:4
      u.unfold=deploy;u.focus=0;this.clearPath(u)
      return true
    },
    engineStep(u){
      if(u.changing){
        u.changing=Math.max(0,u.changing-STEP)
        if(!u.changing){u.deployed=u.unfold;u.scan=0;u.cool=0}
        return
      }
      const walking=u.job==='walk'||u.job==='march'
      const target=u.job==='attack'?this.get(u.target):null
      if(u.job==='attack'&&(!target||target.kind!=='building'||!this.visible(target,u.team)||!this.hostile(u.team,target.team)||this.settings.strategy&&target.hp<=0)){
        if(this.settings.strategy)return this.afterContact(u,'target')
        this.setJob(u,'idle');return
      }
      const range=this.stats(u).range
      const inRange=b=>distance(u,b)<=range+b.r
      if(u.deployed){
        if(walking||target&&!inRange(target)){this.fold(u,false);return}
        if(u.cool>0||u.scan>0||!target&&u.stance==='passive')return
        const obj=target||nearest(this.structures,u,b=>!buildings[b.type].track&&this.hostile(u.team,b.team)&&b.hp>0&&this.visible(b,u.team)&&inRange(b))
        if(obj)this.damage(u,obj)
        u.scan=.35
      }else if(target){
        if(inRange(target)){
          this.fold(u,true);u.job='attack';u.target=target.id
        }else if(this.approach(u,target,range+target.r-10)<0)this.setJob(u,'idle')
      }else if(walking){
        if(u.job==='march'&&u.stance!=='passive'&&u.scan<=0){
          u.scan=.5
          const obj=nearest(this.structures,u,b=>!buildings[b.type].track&&b.hp>0&&this.hostile(u.team,b.team)&&this.visible(b,u.team)&&inRange(b))
          if(obj){this.fold(u,true);u.target=obj.id;u.job='attack';return}
        }
        if(this.approach(u,u.order,4)!==0)this.setJob(u,'idle')
      }
    }
  })
  Object.assign(K,{stances,formations})
})(globalThis.KF)
