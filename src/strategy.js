'use strict'
// Keep the underlying profile IDs. Imported maps, scenarios, and replays
// may still contain the two older specialist rulers.
;((K)=>{
  const {dist2,dist,ASPECT}=K
  const personalities={
    vanguard:()=>K.t('Der Eroberer'),mason:()=>K.t('Der Baumeister'),merchant:()=>K.t('Der Händler'),
    steward:()=>K.t('Der Stratege'),pilot:()=>K.t('Der Admiral'),prior:()=>K.t('Der Papst')
  }
  K.captainKeys=Object.keys(personalities)
  K.captainName=key=>personalities[key]?.()||K.personas[key]?.name
  K.captainNames=current=>Object.fromEntries([...K.captainKeys,...(current&&Object.hasOwn(K.personas,current)&&!personalities[current]?[current]:[])].map(k=>[k,K.captainName(k)]))
  K.canAdoptCaptains=(g,id)=>!!g.settings.commanders&&!g.settings.captains&&g.humans.length===1&&g.humans[0]===id&&!g.result&&!g.teams[id].out
  const siege=u=>u.type==='ram'||u.type==='engine'
  // Each unique troop has a different partner. The range is common to
  // all pairings, the benefit never stacks, and a unit cannot aid itself.
  const pairs={
    border:['scout','range',16],warden:['ram','pierce',2],woodland:['spear','attack',2],
    rider:['trader','armor',2],harborGuard:['ferry','attack',3],mountain:['healer','pierce',2],
    envoy:['knight','range',16],nomarch:['villager','attack',2],yeoman:['guard','range',16],
    repeater:['engine','attack',2],elephant:['archer','armor',2]
  }
  K.formationPartner=type=>pairs[type]
  K.pairText=(type,g,id)=>{
    const [partner,stat,value]=pairs[type]
    const title={attack:K.t('Angriff'),range:K.t('Reichweite'),armor:K.t('Rüstung'),pierce:K.t('Pfeilschutz')}[stat]
    return K.phrase('{0} im Umkreis von 145 Schritten · +{1} {2}',g?g.level(partner,id).name:K.units[partner].name,value,title)
  }
  Object.assign(K.Game.prototype,{
    // The stock balance already includes every paid queue entry.
    // Forecast only unpaid needs, and never turn a prediction into an order.
    outlook(id=this.me){
      const t=this.teams[id],m=t.muster,active=!!m?.active
      const goods=this.flow(id).map(f=>{
        const floor=active?m.reserve[f.k]:0,amount=t.resources[f.k]
        const soon=f.seconds>=18&&f.net<0
        const seconds=soon?Math.ceil(60*amount/-f.net):Infinity
        const buffer=soon&&floor>0&&amount>floor?Math.ceil(60*(amount-floor)/-f.net):Infinity
        return {...f,amount,floor,secondsLeft:seconds,buffer,soon:Math.min(seconds,buffer)<=75}
      })
      const unpaid=[],missing=[],locked=[],owed=Object.fromEntries(K.resources.map(k=>[k,0]))
      let shortage=0
      if(active){
        const {queued,live}=this.musterCounts(id)
        const ready=this.list(id,null,true)
        const available=Object.keys(K.buildings).filter(k=>K.buildings[k].train)
        for(const type of K.musterTypes){
          const n=(m.counts[type]||0)-(queued[type]||0)-(live[type]||0)
          if(n<=0)continue
          const item=this.priceFor(type,id),cost=item.cost
          const source=available.find(k=>K.buildings[k].train.includes(type))
          const equipped=ready.some(b=>K.buildings[b.type].train?.includes(type))
          for(const k of K.resources)owed[k]+=n*(cost[k]||0)
          if(item.age>t.age)locked.push({type,age:item.age})
          else if(!equipped&&source&&!missing.includes(source))missing.push(source)
          else for(const k of K.resources){
            if(!cost[k])continue
            const more=Math.ceil(m.reserve[k]+cost[k]-t.resources[k])
            if(more>0)unpaid.push({k,type,more})
          }
          shortage+=n
        }
      }
      const homes=shortage?Math.max(0,shortage+this.pop(id)+this.reserved(id)-this.cap(id)-this.pendingHousing(id)):0
      return {goods,unpaid,missing,locked,owed,shortage,homes}
    },
    // Group live references, never positions or ownership. Conversions,
    // casualties and movement must be visible later in the same tick.
    unitCandidates(type){
      if(!this.stepStats)return this.units
      if(this.stepTypes?.units!==this.units||this.stepTypes.size!==this.units.length){
        const byType=Object.create(null)
        for(const u of this.units)(byType[u.type]??=[]).push(u)
        this.stepTypes={units:this.units,size:this.units.length,byType}
      }
      return this.stepTypes.byType[type]||[]
    },
    traderNear(u,radius){
      return this.unitCandidates('trader').some(v=>v.type==='trader'&&this.allied(u.team,v.team)&&dist2(v,u)<radius**2)
    },
    partnerNear(u){
      const pair=pairs[u.type]
      if(!pair||this.nation(u.team)?.special!==u.type)return false
      const inFormation=v=>v.team===u.team&&v.hp>0&&!v.inside&&v.type===pair[0]&&dist2(u,v)<=145**2
      return this.unitCandidates(pair[0]).some(inFormation)
    },
    formationPerk(u,stats){
      if(!this.partnerNear(u))return
      const [,stat,value]=pairs[u.type]
      stats[stat]+=value
    },
    openingPlan(t,fallback){
      const ai=t.ai,enemy=ai.style
      if(ai.counsel?.setbacks>=2&&t.age>=3)return ['workshop','forge','barracks','range']
      switch(ai.persona){
        case 'vanguard':return ['barracks','stable','forge','range']
        case 'mason':return ['mine','tower','castle','university']
        case 'merchant':return ['market','lumber','mill','stable']
        case 'steward':return enemy==='antiHorse'?['barracks','forge','range']:enemy==='antiBow'?['stable','range','forge']:['range','barracks','university','stable']
        case 'pilot':return this.sea?['lumber','market','range','mine']:['range','stable','mill','barracks']
        case 'prior':return ['chapel','mine','barracks','university']
        default:return fallback
      }
    },
    adjustRanks(t,mix){
      const {persona,style}=t.ai
      if(persona==='steward'){
        if(style==='antiHorse')mix.spear+=.24
        if(style==='antiBow')mix.skirm+=.24
        if(style==='balanced'){mix.knight+=.08;mix.archer+=.08}
      }
      if(persona==='pilot'&&this.sea){mix.skirm+=.16;mix.guard+=.09;mix.knight*=.74}
      if(persona==='prior'){mix.guard+=.14;mix.spear+=.08}
      if(persona==='merchant')mix.knight+=.09
      if(persona==='mason')mix.spear+=.1
      if(persona==='vanguard')mix.guard+=.16
    },
    countDeed(t,kind,n=1){
      const stats=t.stats
      stats[kind]=(stats[kind]||0)+n
    },
    battleReport(attacker,victim,damage){
      const team=this.teams[attacker.team],other=this.teams[victim.team]
      if(!team||!other||!this.hostile(team.id,other.id))return
      const fallen=victim.hp>0&&victim.hp<=damage
      const fort=victim.kind==='building'
      if(fallen){
        this.countDeed(team,fort?'razed':'defeated')
        this.countDeed(other,fort?'ruins':'casualties')
      }
      const wave=team.ai.counsel?.expedition
      if(!wave||wave.to!==victim.team||!wave.point||!wave.force.includes(attacker.id))return
      wave.hits+=Math.min(damage,Math.max(0,victim.hp))
      if(fallen)wave.destroyed+=fort?3:1
    },
    reviewWave(t,a,replacing=false){
      const ex=a.expedition,now=this.clock
      if(!ex||!ex.point||!ex.force.length)return
      const elapsed=now-ex.start
      const afloat=new Set(this.people(t.id,'ferry').flatMap(boat=>(boat.passengers||[]).map(u=>u.id)))
      const alive=ex.force.map(k=>this.get(k)).filter(u=>u?.team===t.id&&u.hp>0)
      const n=ex.force.length,survivors=ex.force.filter(k=>afloat.has(k)||alive.some(u=>u.id===k)).length
      const stalled=elapsed>75&&ex.hits<10*n&&!ex.force.some(k=>afloat.has(k))&&
        alive.every(u=>u.job==='idle'||u.lastAction?.key==='blocked')
      const wasLost=survivors<=n*.35&&ex.destroyed<n*.6
      if(!replacing&&elapsed<35&&survivors)return
      const success=ex.destroyed>=Math.max(2,n*.6)||ex.hits>=n*100
      if(!success&&(wasLost||stalled||elapsed>=155&&ex.hits===0)){
        a.failed=(a.failed||0)+1
        a.setbacks=(a.lastRival===ex.to?a.setbacks||0:0)+1
        a.lastRival=ex.to;a.regroup=now+(a.setbacks>=2?40:65)
        t.ai.wave=Math.max(t.ai.wave,a.regroup)
        const loc=ex.route||ex.point
        a.lastApproach={x:loc.x,y:loc.y}
        this.countDeed(t,'repelled')
      }else if(success){
        a.setbacks=0;delete a.lastApproach
        this.countDeed(t,'successful')
      }else if(!replacing&&elapsed<155)return
      delete a.expedition
    },
    nextApproach(t,group,target){
      const a=t.ai.counsel,home=this.home(t.id),ex=a?.expedition
      if(!home||!ex||this.scenario||this.mission||a.priority!=null||!group.length||!this.hostile(t.id,target.team))return
      const adapt=a.setbacks>=2&&a.lastRival===target.team
      const bridges=(this.terrain.bridges||[]).map(y=>({x:this.terrain.riverX(y),y}))
        .filter(p=>(p.x-home.x)*(p.x-target.x)<0&&this.charted(p,t.id))
      const base=K.nearest(group,home)
      const reachable=p=>this.nav.free(p.x,p.y,t.id)&&this.nav.districtOf(base,t.id)===this.nav.districtOf(p,t.id)
      const watch=this.structures.filter(b=>b.hp>0&&b.done&&this.hostile(t.id,b.team)&&this.visible(b,t.id)&&['tower','castle'].includes(b.type))
      const score=p=>dist(home,p)+dist(target,p)+watch.filter(b=>dist(b,p)<this.stats(b).range+120).length*520
      const rank=points=>points.filter(p=>(!adapt||!a.lastApproach||dist(p,a.lastApproach)>=250)&&reachable(p))
        .sort((p,q)=>score(p)-score(q))[0]
      const crossing=rank(bridges)
      if(crossing)ex.route=crossing
      if(!adapt&&t.ai.persona!=='steward')return
      let chosen=crossing
      if(!chosen){
        const {dx,dy}=K.direction(home,target)
        const flanks=[-1,1,-.56,.56].map(side=>({x:target.x-dx*300-dy*side*440,y:target.y+ASPECT*(-dy*300+dx*side*440)}))
        chosen=rank(flanks.filter(p=>p.x>0&&p.x<this.W&&p.y>0&&p.y<this.H&&this.charted(p,t.id)))
      }
      if(chosen){
        ex.route=chosen
        if(adapt){this.countDeed(t,'rerouted');a.response=group.some(siege)?'siege':'flank'}
      }
      return chosen
    }
  })
})(globalThis.KF)
