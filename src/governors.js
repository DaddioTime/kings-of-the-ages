'use strict'
;((K)=>{
  const {grid,project,snap,dist,dist2,buildings,resources}=K
  const available=u=>!u.guard&&!['repair','build','shelter','inside'].includes(u.job)
  function spend(tiles){
    const cost={}
    for(const p of tiles)for(const [k,n] of Object.entries(buildings[p.type].cost))cost[k]=(cost[k]||0)+n
    return cost
  }
  Object.assign(K.Game.prototype,{
    // Align lots around existing homes, leaving one tile between doors.
    // Keep checking the current registry after destruction or resettlement.
    neighbourhood(id,type,centre){
      const plots=this.list(id,type).slice(-10)
      const candidates=[],stride=type==='house'?3:buildings[type].tiles
      for(const b of plots){
        const {u,v}=grid(b)
        for(const [a,c] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1]]){
          const p=project(u+a*stride,v+c*stride)
          if(dist(centre,p)>485||this.canBuild(id,type,p))continue
          const neighbours=plots.filter(o=>dist2(p,o)<(stride*43)**2).length
          candidates.push({p,score:dist(p,centre)-neighbours*115})
        }
      }
      return candidates.sort((a,b)=>a.score-b.score)[0]?.p
    },
    fortPlan(t){
      const id=t.id,side=this.homes[id].x<this.W/2?1:-1,rich=t.resources.stone>=172&&t.age>=2
      const materials=rich?['wall','palisade']:['palisade']
      const hall=this.home(id)
      // The vertex faces the enemy bank. Two orthogonal wings meet at
      // that corner. Gates are always flanked by matching wall segments.
      const row=t.ai.persona==='mason'?[8,6,5,4]:[6,5,4]
      const gate=(type,k,len)=>k===Math.ceil(len/2)?buildings[type].gateType:type
      for(const len of row)for(const dx of [467,523,409,575,351,293])for(const dy of [0,-79,78,-157,157,-218,218]){
        const p=snap('wall',{x:hall.x+dx*side,y:hall.y+dy}),{u,v}=grid(p)
        const points=[{...p,axis:0,k:0}]
        for(let k=1;k<=len;k++){
          points.unshift({...project(u-k*side,v),axis:0,k})
          points.push({...project(u,v+k*side),axis:1,k})
        }
        if(points.some(p=>dist(p,hall)<199||!this.terrain.inside(p.x,p.y,32)||this.terrain.wet(p.x,p.y,34)))continue
        for(const type of materials){
          const tiles=points.map(({k,...p})=>({...p,type:gate(type,k,len)})),cost=spend(tiles)
          if(this.paying(id,cost)||tiles.some(q=>this.canBuild(id,q.type,q,true)))continue
          return {tiles,cost}
        }
      }
    },
    raiseWalls(t,workers){
      const g=this,plan=g.fortPlan(t)
      if(!plan)return false
      const chosen=workers.filter(available).sort((a,b)=>dist2(plan.tiles[0],a)-dist2(plan.tiles[0],b)).slice(0,2)
      if(!chosen.length)return false
      const wall=g.startSites(t.id,plan.tiles,plan.cost,chosen,false)
      if(wall.error)return false
      if(chosen.length===2){
        const second=chosen[1]
        g.construct(second,wall.sites.at(-1));second.sites=wall.sites.slice(0,-1).reverse().map(b=>b.id)
      }
      t.ai.fortified=true;t.ai.front=wall.b.wallRun
      return true
    },
    improveWay(t,workers){
      // Pave an observed route. These streets cannot be planned on unseen
      // land, over resources or through another kingdom's buildings.
      const id=t.id,home=this.home(id)
      const type=t.age>=2&&t.resources.stone>125&&t.resources.gold>175?'paving':'road'
      const paths=Object.entries(this.valley.trails).filter(([,v])=>v[0]>=7).map(([key,v])=>({p:K.tileCentre(+key),score:v[0]}))
        .filter(o=>dist2(home,o.p)<460**2&&!this.roads.has(K.tileAt(o.p))).sort((a,b)=>b.score-a.score).slice(0,24)
      let best=[]
      for(const start of paths){
        if(this.canBuild(id,type,start.p))continue
        const chain=[start.p]
        while(chain.length<8){
          const p=chain.at(-1)
          const next=paths.find(q=>!chain.includes(q.p)&&dist2(p,q.p)<44**2&&!this.canBuild(id,type,q.p))
          if(!next)break
          chain.push(next.p)
        }
        if(chain.length>best.length)best=chain
        if(best.length>=5)break
      }
      if(best.length<3)return false
      const sites=best.map(p=>({...p,type})),cost=spend(sites)
      if(this.paying(id,cost))return false
      return !this.startSites(id,sites,cost,[],false).error
    },
    districtPlan(t,workers,incomplete,saving){
      const g=this,id=t.id,ai=t.ai,res=t.resources,now=g.clock
      if(workers.length<4||ai.townReview>now)return
      ai.townReview=now+8
      const steward=ai.persona==='steward',fortress=ai.persona==='mason'
      for(const b of g.list(id,'pasture',true)){
        if((b.sheep||0)<2){
          if(g.openPasture(b).length)g.tendFlock(b,'collect')
          if((b.sheep||0)<2&&res.food>210&&res.gold>95)g.tendFlock(b,'buy')
        }
        if(b.sheep>=5)g.tendFlock(b,'release')
        if(b.sheep>=3&&!b.autoBreed)g.tendFlock(b,'auto')
      }
      if(g.has(id,'market')&&res.gold>620&&(ai.buyNext||0)<now){
        const lack=['food','wood','stone'].filter(k=>res[k]<(k==='stone'?130:245)).sort((a,b)=>res[a]-res[b])[0]
        if(lack&&!g.trade(id,lack,false))ai.buyNext=now+14
      }
      if(incomplete.length||!workers.some(available))return
      if(!ai.fortified&&workers.length>=7&&now>(fortress?127:259)&&res.wood>(fortress?120:178)&&
        (fortress||t.age>=2)&&!(ai.wallsAgain>now)){
        ai.wallsAgain=now+54
        if(g.raiseWalls(t,workers))return
      }
      if(ai.front&&fortress&&t.age>=3&&res.stone>235&&!saving&&!ai.reinforced){
        const wood=g.list(id).filter(b=>b.wallRun===ai.front&&['palisade','woodGate'].includes(b.type))
        if(!wood.length)ai.reinforced=true
        else if(!g.reinforce(id,wood.map(b=>b.id)).error){ai.reinforced=true;return}
      }
      if(saving||t.age<2||res.wood<130||workers.length<7)return
      if((steward||now>485)&&!g.list(id,'pasture').length&&g.has(id,'mill')){
        const centre=g.list(id,'mill',true)[0]
        for(let n=0;n<32;n++){
          const p={x:centre.x+K.sin(n*2.4)*(167+n*5),y:centre.y+K.cos(n*2.4)*(121+n*4)}
          if(!g.canBuild(id,'pasture',p)&&!g.build(id,'pasture',p).error)return
        }
      }
      if(res.wood>235&&g.has(id,'market')&&!(ai.roadReview>now)&&g.list(id).filter(b=>buildings[b.type].track).length<(ai.persona==='merchant'?27:11)){
        ai.roadReview=now+52
        g.improveWay(t,workers)
      }
    },
    // A long trip should not turn one company into several arrivals.
    // Hold faster travellers to the speed of their escort in open country.
    // Local orders, immediate encounters and the final approach take priority.
    marchTogether(group,target){
      if(this.settings.marches&&group.length>=5&&!this.humans.includes(group[0].team)){
        const id=group[0].team,style=this.teams[id].ai.style
        const riders=group.filter(u=>K.riders.has(u.type)).length
        const escort=group.some(u=>u.type==='healer'||u.type==='engine')
        const narrow=['highwood','forest','pass','arena'].includes(this.map)
        // Keep the healers inside, and fan out only on open ground.
        // Observations expire together with the army composition report.
        const shape=escort||narrow?'box':style==='antiBow'&&riders*3>=group.length?'wings':
          style==='antiHorse'?'line':group.length>=12?'box':'loose'
        for(const u of group)u.formation=shape
      }
      this.moveGroup(group,target,true)
      const regular=group.filter(u=>u.type!=='healer')
      const pace=Math.min(...regular.map(u=>K.units[u.type].speed))
      for(const u of group){
        u.raiding=true;u.raidingTarget=target.team
        if(regular.length>=5&&u.job==='march'&&K.units[u.type].speed>pace)u.marchPace=pace
      }
    },
    // Pick an approach using the information actually available to this
    // realm. Light troops avoid a defended centre, siege parties clear a
    // tower on their route. An urgent victory objective always takes priority.
    raidApproach(t,group,target){
      const id=t.id,base=this.home(id)
      if(!this.settings.strategy||this.difficulty==='easy'||!target||!base||
          !this.hostile(id,target.team)||t.ai.counsel?.priority!=null||this.scenario||this.mission||
          this.timers.some(q=>q.team===target.team)||this.settings.victory==='defend'||
          ['wonder','chapel','king'].includes(target.type))return target
      const sites=this.structures.filter(b=>b.team===target.team&&b.hp>0&&b.done&&
        this.visible(b,id)&&dist2(target,b)<=750**2&&(!this.terrain.regions||this.islandHere(b)===this.islandHere(target)))
      const towers=sites.filter(b=>b.type==='tower'||b.type==='castle')
      if(!towers.length)return target
      const covers=(tower,b)=>dist(tower,b)<this.stats(tower).range+tower.r+(b.r||0)+65
      const defended=towers.filter(b=>covers(b,target))
      if(!defended.length)return target
      if(group.some(u=>u.type==='ram'||u.type==='engine'))return K.nearest(defended,base)
      const sitesByValue={barracks:100,stable:100,range:100,workshop:100,market:78,mill:62,farm:42,house:35}
      let aim=target,low=Infinity
      for(const b of sites){
        const value=sitesByValue[b.type]
        if(!value||towers.some(o=>covers(o,b)))continue
        const near=this.units.filter(u=>u.team===target.team&&K.canFight(u)&&dist2(b,u)<205**2&&this.visible(u,id)).length
        if(near>=group.length)continue
        const cost=dist(base,b)+dist(target,b)*.45+near*103-value*3
        if(cost<low||cost===low&&b.id<aim.id){aim=b;low=cost}
      }
      return aim
    },
    rally(t,target,available,profile){
      const ai=t.ai,now=this.clock,late=ai.round>=5&&t.age>=3
      const budget=available.length-profile.keep
      const easy=this.difficulty==='easy',hard=this.difficulty==='hard'
      const strength=Math.floor((easy?4:hard?7:5)+ai.round*(easy?1.6:2.5))+Math.min(6,(ai.counsel?.failed||0)*2)
      let group
      if(late&&!easy){
        // Launch together. If the economy has suffered, don't wait forever
        // for a number of recruits that a damaged village cannot support.
        const quota=Math.min(profile.force*.87,this.cap(t.id)-this.people(t.id,'villager').length-4)
        if(available.length<quota&&now-ai.wave<230)return false
        group=available.slice(0,budget)
      }else{
        const size=Math.min(budget,strength),reserve=[]
        const weight=u=>({ram:3,engine:3,knight:2,healer:1,rider:2,warden:2,woodland:1}[u.type]||0)
        const ranked=available.slice().sort((a,b)=>weight(b)-weight(a)||a.id-b.id)
        group=[]
        for(const u of ranked){
          if(group.length===size)break
          if((u.type==='ram'||u.type==='engine')&&group.length>=Math.ceil(size*.21))reserve.push(u)
          else group.push(u)
        }
        group.push(...reserve.slice(0,size-group.length))
      }
      target=this.raidApproach(t,group,target)
      this.recordVoyage(t,group,target)
      const detour=this.settings.captains&&this.nextApproach(t,group,target)
      this.marchTogether(group,target)
      if(detour)for(const u of group)if(u.job==='march')u.transit=[{...detour}]
      ai.round++;ai.wave=now+profile.interval;ai.warned=false
      this.event('raid',this.home(t.id),{count:group.length,team:t.id})
      if(!easy&&t.age>=4&&ai.round>=5&&!this.scenario&&!this.mission)this.invitePartner(t,target,profile)
      return true
    },
    // Nearby computer allies may accept one joint objective. For a human
    // the only channel is a proposal in the council, never a forced order.
    invitePartner(t,target,profile){
      const now=this.clock
      if(t.ai.jointCooldown>now||this.peaceLeft())return
      const partners=this.allies(t.id).filter(a=>!this.humans.includes(a.id)&&
        a.age>=3&&this.home(a.id)&&a.ai.round>=3&&!(a.threat?.until>now)&&!(a.ai.jointCooldown>now)&&
        this.hostile(a.id,target.team)&&this.knownPosition(target.team,a.id))
      const friend=partners.sort((a,b)=>dist2(this.home(a.id),target)-dist2(this.home(b.id),target))[0]
      if(!friend)return
      const ally=friend.id,backup=this.army(ally).filter(u=>u.job==='idle'&&!u.focus&&!u.raiding&&!u.relic&&!u.duty)
      const reserve=this.strategy(ally).keep
      if(backup.length<=reserve+12)return
      const count=Math.floor((backup.length-reserve)*.83)
      this.marchTogether(backup.slice(0,count),this.knownPosition(target.team,ally))
      friend.ai.wave=Math.max(friend.ai.wave,now+profile.interval*.77)
      t.ai.jointCooldown=friend.ai.jointCooldown=now+224
      this.event('raid',this.home(ally),{count,team:ally})
    },
    // Aid stays tied to a real ally, market and treasury. The same limits
    // and transfer fee apply to computer and human players.
    allyPlan(t,hall,army){
      const ai=t.ai,id=t.id,now=this.clock
      if(ai.nextAid>now)return
      ai.nextAid=now+18
      const allies=this.allies(id).filter(o=>this.home(o.id)).sort((a,b)=>Number(this.humans.includes(b.id))-Number(this.humans.includes(a.id)))
      for(const ally of allies){
        const to=ally.id,other=this.home(to),underFire=ally.threat?.until>now
        if(underFire&&army.length>=4&&!(ai.sentAid>now)&&!(t.threat?.until>now)&&!this.peaceLeft()){
          const group=army.filter(u=>u.job==='idle'&&!u.guard).slice(0,Math.min(6,Math.ceil(army.length*.4)))
          if(group.length){
            this.moveGroup(group,other,true);ai.sentAid=now+95
            this.tell(to,K.msg('{0} schickt {1} Einheiten zur Hilfe.',this.realm(id),group.length),'flag',other)
            return
          }
        }
        const store=this.list(id,'market',true)[0]
        if(store&&!(ai.gave>now)){
          const need=['wood','food','gold','stone'].find(k=>ally.resources[k]<35&&t.resources[k]>490)
          if(need&&!this.tribute(id,to,need)){ai.gave=now+155;return}
        }
        if(!this.humans.includes(to)||this.openRequest(to)||ai.proposed>now||ally.ai.heard>now)continue
        const partner=this.list(to,'market',true)[0]
        if(store&&partner&&store.rally?.target!==partner.id&&partner.rally?.target!==store.id&&!ai.offeredTrade){
          ally.ai.request={from:id,order:'commerce',expires:now+115}
          ai.offeredTrade=true
          this.tell(to,K.msg('{0} schlägt eine gemeinsame Handelsroute vor. Öffne den Kronrat.',this.realm(id)),'treaty',store,'trade')
        }else if(t.threat?.until>now&&!this.peaceLeft()){
          if(this.request(id,to,'assist'))continue
        }else if(!this.peaceLeft()&&army.length>=7&&this.enemy(to)&&this.army(to).length>=3){
          if(this.request(id,to,'raid'))continue
          ally.ai.request.joint=true
        }else{
          const key=resources.find(k=>t.resources[k]<50&&ally.resources[k]>325)
          if(!key||!partner||this.request(id,to,key))continue
        }
        ai.proposed=now+214;ally.ai.heard=now+94
        return
      }
    },
    tradePact(id,other){
      const a=this.list(id,'market',true)[0],b=this.list(other,'market',true)[0]
      if(!a||!b||!this.allied(id,other))return K.t('Beide Reiche brauchen einen fertigen Markt.')
      this.linkMarkets(id,a,b);this.linkMarkets(other,b,a)
      this.tell(id,K.msg('Handelsroute mit {0} eingerichtet. Bilde Karren am Markt aus.',this.realm(other)),'trader',a)
      this.tell(other,K.msg('{0} hat die Handelsroute bestätigt.',this.realm(id)),'trader',b)
      return ''
    }
  })
})(globalThis.KF)
