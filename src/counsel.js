'use strict'
// Deliberate at a low frequency. The council records observed threats, its
// own labour distribution and past expeditions. No hidden objects are targets.
;((K)=>{
  const {dist2,dist,nearest,units,buildings,goods}=K
  const free=u=>!u.inside&&!u.guard&&!['build','repair','shelter','embark'].includes(u.job)
  const intents={settle:'Aufbau',food:'Ernährung',timber:'Holzwirtschaft',outpost:'Zweite Siedlung',sea:'Seefahrt',
    markets:'Handel',devotion:'Klöster',monument:'Sternenpalast',protect:'Verteidigung',race:'Sieg verhindern',recover:'Neu sammeln'}
  // A preferred route only applies to games with a choice of win conditions.
  // The public biography describes an inclination, never a hidden build order.
  K.agendas={
    merchant:{goal:'wonder',trade:true,early:['market','mine','lumber'],delay:125,keepers:2},
    mason:{goal:'wonder',early:['tower','mine','castle'],delay:215,keepers:4},
    vanguard:{goal:'conquest',early:['barracks','range','stable'],delay:0,keepers:1},
    steward:{goal:'relics',early:['mill','chapel','pasture'],delay:92,keepers:3},
    pilot:{goal:'relics',trade:true,early:['market','lumber','chapel'],delay:145,keepers:2},
    prior:{goal:'relics',early:['chapel','mine','university'],delay:0,keepers:4},
    horse:{goal:'conquest',early:['stable','farm','forge'],delay:0,keepers:1},
    master:{goal:'wonder',early:['mine','lumber','university'],delay:0,keepers:3}
  }
  const makeMemory=()=>({intent:'settle',history:[],review:0,failed:0})
  Object.assign(K.Game.prototype,{
    mandate(id){
      const t=this.teams[id],persona=t.ai.persona,contest=this.settings.victory
      if(!this.settings.frontier||!K.agendas[persona])return null
      const bio=K.agendas[persona]
      const goal=contest==='standard'?bio.goal:contest==='single'?'relics':contest==='rush'?'wonder':contest
      const pilgrim=goal==='relics',monument=goal==='wonder'
      const coastal=this.terrain.type==='atolls'&&contest==='standard'
      const trade=goal==='trade'||bio.trade
      const ownProject=monument&&this.structures.some(b=>b.type==='wonder'&&b.hp>0&&this.allied(id,b.team))
      const headStart=this.difficulty==='easy'&&['standard','single','relics'].includes(contest)?this.settings.peace*60:0
      const begin=contest==='standard'?bio.delay:0
      return {
        goal,trade,monument,pilgrim,early:this.settings.captains?this.openingPlan(t,bio.early):bio.early,keepers:bio.keepers,
        buildPalace:monument&&!ownProject&&t.age===this.maxAge&&this.clock>=begin,
        search:pilgrim&&this.clock>=Math.max(headStart,begin),
        nearby:!pilgrim&&this.clock>=headStart&&(contest!=='standard'||this.clock>=380),
        cadence:persona==='prior'?14:persona==='pilot'?29:38,
        merchants:persona==='merchant'?(this.settings.captains?7:5):persona==='pilot'&&coastal?2:3
      }
    },
    // Once a friendly timer runs, keep a small contingent near the actual
    // site. Other groups remain available for alliances and expeditions.
    keepWatch(t,group){
      const id=t.id,ai=t.ai
      if(!this.timers.length)return group
      const timer=this.timers.find(x=>this.allied(x.team,id))
      if(!timer)return group
      const sites=timer.key[0]==='w'?[this.get(+timer.key.slice(1))]:this.relics.map(r=>this.get(r.temple))
      const b=nearest(sites.filter(s=>s&&s.hp>0&&this.allied(s.team,id)),this.home(id))
      if(!b)return group
      const count=K.agendas[ai.persona].keepers+Math.floor(group.length*.18)
      const guard=group.filter(u=>!u.guard&&!u.duty&&u.job==='idle'&&!u.rescue&&units[u.type].attack&&
        !units[u.type].ship&&!units[u.type].vehicle).sort((a,c)=>dist2(a,b)-dist2(c,b)).slice(0,count)
      const walk=guard.filter(u=>K.edge(b,u)>165)
      if(walk.length){
        const point=this.nav.closest({x:b.x,y:b.y+b.r*K.ASPECT+45},walk[0],id)
        if(point)this.moveGroup(walk,point,true)
      }
      return group.filter(u=>!guard.includes(u))
    },
    recordVoyage(t,group,target){
      if(!this.settings.dynasty)return
      const a=t.ai.counsel??=makeMemory()
      if(this.settings.captains&&a.expedition)this.reviewWave(t,a,true)
      a.expedition={start:this.clock,force:group.map(u=>u.id),kills:t.stats.kills,to:target.team}
      if(this.settings.captains){
        a.expedition.hits=0
        a.expedition.destroyed=0
        a.expedition.point={x:target.x,y:target.y}
      }
    },
    assess(t,workers,incomplete,saving){
      const g=this,id=t.id,ai=t.ai,a=ai.counsel??=makeMemory(),now=g.clock,home=g.home(id)
      if(a.review>now||!home)return a
      a.review=now+10+id*.29
      const stock=t.resources,stores=g.list(id,null,true),flow=g.flow(id)
      const busy=k=>workers.filter(u=>u.pref===k).length
      const ex=a.expedition
      if(g.settings.captains&&ex)g.reviewWave(t,a)
      else if(ex&&now-ex.start>35){
        const live=ex.force.filter(uid=>g.get(uid)?.hp>0).length
        if(live<=ex.force.length*.35&&t.stats.kills-ex.kills<ex.force.length*.6){
          a.failed++;a.regroup=now+65
          ai.wave=Math.max(ai.wave,a.regroup)
          delete a.expedition
        }else if(now-ex.start>140||t.stats.kills-ex.kills>=ex.force.length)delete a.expedition
      }
      const trace=g.guide(id),urgent=g.timers.filter(t=>g.hostile(id,t.team)).sort((a,b)=>a.until-b.until)[0]
      const contest=g.settings.victory
      const known=['standard','relics','single'].includes(contest)?trace.filter(r=>r.state==='temple'&&g.hostile(id,r.owner)):[]
      const palace=['standard','rush','wonder'].includes(contest)&&g.structures.find(b=>b.type==='wonder'&&
        b.hp>0&&g.hostile(id,b.team)&&g.visible(b,id))
      const rival=urgent?.team??palace?.team??(known.length>=Math.max(1,trace.length-1)?known[0].owner:null)
      const atSea=g.terrain.type==='atolls'&&!stores.some(b=>b.type==='dock')
      const noGold=t.age>=2&&stock.gold<118&&flow[2].earned<60
      a.lacking=K.resources.filter((k,i)=>stock[k]<75&&flow[i].net<15)
      const market=stores.find(o=>o.type==='market')
      const policy=g.mandate(id)
      a.trade=!!market&&(noGold&&now>195||contest==='trade'||!!policy?.trade&&g.people(id,'trader').length<policy.merchants)
      a.intent=rival!=null?'race':t.threat?.until>now?'protect':a.regroup>now?'recover':
        atSea?'sea':a.trade?'markets':stock.food<95&&busy('food')<workers.length*.42?'food':
        stock.wood<135?'timber':t.age>=3&&(policy?policy.pilgrim:['relics','single','standard'].includes(contest))&&
        trace.some(p=>!p.owned)?'devotion':t.age===g.maxAge&&(policy?policy.monument:['standard','wonder','rush'].includes(contest))?'monument':
        t.age>=3&&g.list(id,'hall').length<2?'outpost':'settle'
      if(a.history.at(-1)?.goal!==a.intent){
        a.history.push({at:Math.floor(now),goal:a.intent});if(a.history.length>18)a.history.shift()
      }
      delete a.priority
      delete a.goalType
      if(rival!=null){
        a.priority=rival
        a.goalType=urgent?urgent.key[0]==='w'?'wonder':'chapel':palace?'wonder':'chapel'
        ai.wave=Math.min(ai.wave,now)
        if(!(a.warned>now)){
          for(const ally of g.allies(id)){
            const message=palace&&!palace.done?
              K.msg('{0} meldet den Palastbau von {1}.',g.realm(id),g.realm(rival)):
              K.msg('{0} warnt vor dem nahenden Sieg von {1}.',g.realm(id),g.realm(rival))
            g.tell(ally.id,message,'flag',palace&&g.visible(palace,ally.id)?palace:null)
            if(!g.humans.includes(ally.id))ally.ai.wave=Math.min(ally.ai.wave,now+8)
          }
          a.warned=now+80
        }
      }
      if(market){
        for(const cart of g.people(id,'trader')){
          if(cart.job!=='idle'&&!(cart.stalledUntil>now))continue
          // A blocked homeward load needs a reachable warehouse first.
          const reachable=p=>g.roadLink(cart,p)&&(K.distance(cart,p)<=p.r+23||g.nav.route(cart,p,p.r+23).length)
          const home=stores.filter(b=>b.type==='market').sort((v,w)=>dist2(v,cart)-dist2(w,cart)).find(reachable)
          if(!home)continue
          const rate=p=>g.routeValue(id,home,p)/(Math.max(0,dist(home,p)-home.r-p.r-44)+180)
          const partners=[...g.posts,...g.allies(id).flatMap(s=>g.list(s.id,'market',true))]
            .filter(p=>(p.kind==='post'||g.visible(p,id))&&p.id!==cart.target&&g.roadLink(home,p))
            .sort((v,w)=>rate(w)-rate(v))
          const alt=partners.find(reachable)
          if(alt||cart.carry)g.tradeRoute(cart,alt||g.get(cart.target),home)
        }
      }
      const mill=stores.find(b=>b.type==='mill')
      // Start the next field before the last nearby berries run out.
      // Ignore remote food, animals behind a wall and unexplored deposits.
      let provision=false
      if(g.settings.marches&&mill&&workers.length>=5){
        const fields=stores.filter(b=>b.type==='farm')
        const idle=fields.find(b=>b.amount>0&&!g.farmer(b))
        const local=n=>goods[n.type]==='food'&&n.amount>0&&!n.leader&&dist2(n,home)<370**2&&
          g.visible(n,id)&&(n.type!=='boar'||n.claimed)&&g.nav.canWork(workers[0],n)
        const nearby=g.nodes.reduce((sum,n)=>sum<610&&local(n)?sum+n.amount:sum,0)
        const need=Math.ceil(workers.length*(t.age===1?.24:.35))
        if(idle&&busy('food')<=need){
          const hand=nearest(workers,idle,u=>free(u)&&!u.carry&&!u.after?.length&&
            (u.job==='idle'||u.job==='auto'||u.pref==='food'&&g.get(u.target)?.type!=='farm')&&g.nav.canWork(u,idle))
          if(hand)g.harvest(hand,idle)
        }
        provision=!idle&&fields.length<need&&nearby<Math.max(180,Math.min(600,workers.length*42))&&
          stock.wood>=buildings.farm.cost.wood+(fields.length?K.seedCost:0)&&
          (t.age>=2||stock.food<200||!nearby)
      }
      if(workers.length>=7&&g.has(id,'mill')&&stock.wood>110)t.autoSeed=true
      if(workers.length<(provision?5:7)||incomplete.length||!workers.some(free)||a.reviewSites>now)return a
      a.reviewSites=now+21
      const found=(type,near,d=141)=>{
        if(g.canBuild(id,type))return false
        for(let i=0;i<46;i++){
          const r=d+Math.floor(i/13)*43
          const p=K.snap(type,{x:near.x+K.cos(i*2.39996)*r,y:near.y+K.sin(i*2.39996)*r*K.ASPECT})
          if(g.canBuild(id,type,p))continue
          const worker=nearest(workers,p,free)
          if(!worker||!g.nav.route(worker,p,buildings[type].r+21).length&&dist(p,worker)>buildings[type].r+21)continue
          const site=g.build(id,type,p,[worker]).b
          if(!site)continue
          if(type==='hall'){
            a.colony=site.id
            for(const u of workers.filter(free).sort((x,y)=>dist2(x,site)-dist2(y,site)).slice(0,2))g.construct(u,site)
          }
          return true
        }
      }
      if(provision&&found('farm',mill,149))return a
      if(a.intent==='devotion'&&!g.list(id,'chapel').length&&found('chapel',home,245))return a
      if(!saving&&t.age>=2&&g.list(id,'mill').length&&g.list(id,'farm').length<Math.ceil(workers.length*.28)&&stock.wood>200&&
        (stock.food<140||a.colony)&&found('farm',g.get(a.colony)||g.list(id,'mill')[0],166))return a
      if(t.age>=3&&!saving&&g.list(id,'hall').length<2&&stock.wood>390&&stock.stone>170){
        const options=g.nodes.filter(n=>n.amount>100&&goods[n.type]!=='food'&&
          dist2(n,home)>510**2&&dist2(n,home)<1500**2&&g.visible(n,id))
        const pick=nearest(options,home,n=>goods[n.type]==='gold')||nearest(options,home)
        if(pick&&found('hall',pick,201))return a
      }
      if(stock.wood>168){
        for(const key of ['wood','gold','stone']){
          const type=key==='wood'?'lumber':'mine'
          const existing=stores.filter(b=>b.type===type||b.type==='hall')
          const long=workers.map(u=>g.get(u.target)).filter(n=>n?.kind==='node'&&goods[n.type]===key&&
            n.amount>40&&g.visible(n,id)&&!nearest(existing,n,()=>true,335))
          if(long.length&&(long.length>=2||stock[key]<135)&&found(type,long[0],115))return a
        }
      }
      if(t.age>=3&&!saving&&stock.wood>310&&stock.stone>200){
        const type=g.nation(id)?.workplace
        if(type&&!g.list(id,type).length)found(type,home,264)
      }
      return a
    },
    chooseStudy(t,workers,army,saving,allow){
      // Research follows the workforce and army. Difficulty changes how
      // often the council makes a decision, never prices or training time.
      const a=t.ai.counsel,id=t.id
      if(a.nextStudy>this.clock)return
      const people=this.people(id),size=filter=>people.filter(filter).length,keep=this.strategy(id).keep
      const count=k=>size(u=>u.type===k),busy=k=>workers.filter(u=>u.pref===k).length
      const groups={foot:size(u=>K.foot.has(u.type)),riders:size(u=>K.riders.has(u.type)),bows:size(u=>K.bows.has(u.type))}
      const weights={
        loom:workers.length>6?12:0,basket:workers.length,barrow:workers.length*.7,handcart:workers.length*.5,
        harvest:busy('food')*2,sawmill:busy('wood')*2,forest:busy('wood'),watermill:busy('wood')*.8,
        quarry:busy('stone')*1.5,shaft:busy('gold')*2,winch:busy('gold'),gallery:busy('gold'),
        furrows:this.list(id,'farm').length,nets:count('fishing')*3,sails:size(u=>K.units[u.type].ship)*2,
        caravan:count('trader')*3+count('merchant')*3,silk:count('trader')*5+count('merchant')*5,
        steel:groups.foot+groups.riders,mail:groups.foot+groups.riders,volley:groups.bows+1,
        travellers:a.intent==='devotion'?14:0,medicine:count('healer')*2,
        treasury:6*this.relicCount(id),masonry:a.intent==='protect'?15:0,watch:a.intent==='protect'?11:2,
        scaffold:a.intent==='monument'?22:0,canals:workers.length*.75
      }
      let best=null
      for(const b of this.list(id,null,true)){
        if(b.queue.length||b.type==='house')continue
        for(const k of K.buildings[b.type].research||[]){
          const q=K.techs[k]
          if(q.age>t.age||this.learned(id,k)||this.restricted(id,k))continue
          if(q.dynasty&&(saving||workers.length<9||army.length<keep+2&&t.age>=3))continue
          if(k==='loom'&&workers.length<6||k==='mint'&&this.learned(id,'freeTrade'))continue
          const branch=Object.keys(groups).find(group=>k.startsWith(group))
          const score=(q.line?2.6*count(q.line):branch?groups[branch]*1.4:weights[k]??1)+1/q.age
          if(best&&score<=best.score||!allow(k)||this.canQueue(b,k))continue
          best={score,b,k}
        }
      }
      a.nextStudy=this.clock+4
      if(best&&!this.enqueue(best.b,best.k))a.nextStudy=this.clock+({easy:42,normal:16,hard:6}[this.difficulty]||16)
    },
    strategicTarget(id,base){
      const a=this.teams[id].ai.counsel,who=a?.priority
      if(who!=null&&this.hostile(id,who)){
        const key=a.goalType||'chapel'
        const seen=this.structures.find(b=>b.type===key&&b.team===who&&this.visible(b,id))
        const memory=this.vision&&[...this.vision.memory[id].values()].find(b=>b.team===who&&b.type===key)
        return seen||memory||this.knownPosition(who,id)||base
      }
      return base
    }
  })
  K.intents=intents
})(globalThis.KF)
