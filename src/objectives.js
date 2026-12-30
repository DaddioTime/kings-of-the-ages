'use strict'
;((K)=>{
  const {dist,nearest,STEP,units}=K
  K.relicQuantity=(s,n)=>s.relicMode==='off'?0:s.victory==='single'?1:
    [3,5,7].includes(s.relicTotal)?s.relicTotal:n>=6?7:n>=4?5:3
  // A relic has precisely one identity. Its location is ground, carrier
  // or chapel. No duplicate item is created during a handover.
  Object.assign(K.Game.prototype,{
    initObjectives(state){
      this.relics=state?.relics||[]
      this.timers=state?.timers||[]
      this.relations=state?.relations||this.teams.map(a=>this.teams.map(b=>a.side===b.side?'ally':'enemy'))
      this.offers=state?.offers||[]
      if(state?.relics){
        for(const r of this.relics)this.byId.set(r.id,r)
      }else{
        const {box,riverX,passes}=this.terrain
        const count=K.relicQuantity(this.settings,this.teams.length)
        for(let i=0;i<count;i++){
          const y=i===0?passes[Math.floor(passes.length/2)]:box.top+box.height*(.12+.76*(i-1)/Math.max(1,count-2))
          const candidate={x:riverX(y)+(i%2?1:-1)*(i===0?194:Math.max(332,this.terrain.waterRadius(y)+92)),y}
          const p=this.valley?this.relicDrop(i,count,candidate):this.nav.closest(candidate)
          this.relics.push(this.create({type:'relic',kind:'relic',team:-1,...p,r:15,w:38,carrier:0,temple:0}))
        }
      }
      if(!state&&this.settings.victory==='regicide'){
        for(const {id} of this.teams){
          const u=this.addUnit('king',id,this.nav.closest(this.local(id,-147,47),this.home(id)))
          u.stance='passive'
        }
      }
    },
    crown(id=this.me){
      return this.units.find(u=>u.team===id&&u.type==='king'&&u.hp>0)||
        this.structures.find(b=>b.team===id&&b.garrison?.some(o=>o.type==='king'&&o.hp>0))||
        this.units.find(u=>u.team===id&&u.passengers?.some(o=>o.type==='king'&&o.hp>0))
    },
    relicGoldPerMinute(id){return this.learned(id,'treasury')?45:30},
    relicCount(id){
      return this.relics.filter(r=>r.temple&&this.get(r.temple)?.team===id).length
    },
    pickup(u,r){
      if(u?.type!=='healer'||u.relic||r?.kind!=='relic'||r.carrier||r.temple||!this.visible(r,u.team))return K.t('Wähle eine freie Reliquie und einen Heiler.')
      this.setJob(u,'pickup',r.id);this.begin();return ''
    },
    bringRelic(u,b){
      if(!u.relic||b?.type!=='chapel'||b.team!==u.team||!b.done||b.hp<=0)return K.t('Wähle ein eigenes fertiges Kloster.')
      if(this.revisedOrders&&!this.nav.canWork(u,b,K.travelReach(b.r+21)))return K.t('Kein Weg zum Kloster. Prüfe die Tore.')
      this.setJob(u,'consecrate',b.id);this.begin();return ''
    },
    relicDestination(u,skip){
      return nearest(this.list(u.team,'chapel',true),u,b=>b!==skip&&
        (!this.revisedOrders||this.nav.canWork(u,b,K.travelReach(b.r+21))))
    },
    returnRelic(u,skip,notify=true){
      const chapel=this.relicDestination(u,skip)
      if(chapel){this.bringRelic(u,chapel);return}
      this.setJob(u,'idle')
      if(this.settings.heritage)u.waitingForChapel=true
      if(!notify)return
      const waiting=this.settings.heritage&&this.list(u.team,'chapel').length
      const blocked=this.revisedOrders&&this.list(u.team,'chapel',true).length
      this.tell(u.team,blocked?K.t('Kein Weg zum Kloster. Prüfe die Tore.'):
        waiting?K.t('Reliquie geborgen. Der Heiler wartet auf die Fertigstellung des Klosters.'):K.t('Reliquie gefunden. Baue ein Kloster.'),'relic',u)
    },
    dropRelic(r,at){
      if(!r)return
      const carrier=this.get(r.carrier)
      if(carrier){delete carrier.relic;delete carrier.waitingForChapel}
      const p=this.nav.closest(at||r,at||r,Math.max(0,at?.team||0))
      Object.assign(r,p,{carrier:0,temple:0})
      this.event('spawn',r,{type:'relic'})
    },
    carryRelic(u){
      const item=this.get(u.target)
      if(u.job==='pickup'){
        if(!item||item.temple||item.carrier){this.setJob(u,'idle');return}
        const state=this.approach(u,item,33)
        if(state===0)return
        if(state<0){this.setJob(u,'idle');this.tell(u.team,K.t('Kein Weg zur Reliquie.'),'flag',u);return}
        item.carrier=u.id;u.relic=item.id
        this.returnRelic(u)
      }else{
        const r=this.get(u.relic)
        if(!r||!item?.done||item.hp<=0||item.team!==u.team){
          if(r&&this.revisedOrders)this.returnRelic(u,item)
          else this.setJob(u,'idle')
          return
        }
        const state=this.approach(u,item,item.r+21)
        if(!state)return
        if(state<0&&this.revisedOrders){this.returnRelic(u,item);return}
        if(state>0){
          r.temple=item.id;r.carrier=0;r.x=item.x;r.y=item.y;delete u.relic
          if(this.settings.edition>=101)this.recorder?.mark(this,'relic',item,u.team,20)
          this.tell(u.team,K.msg('Eine Reliquie im Kloster bringt {0} Gold pro Minute.',this.relicGoldPerMinute(u.team)),'relic',item,'enshrined')
        }
        this.setJob(u,'idle')
      }
    },
    storedGold(id=this.me,chapel=null){
      const count=this.relics.filter(r=>{
        const b=this.get(r.temple)
        return b?.team===id&&b.done&&b.hp>0&&(!chapel||chapel===b)
      }).length
      return {count,rate:this.relicGoldPerMinute(id),income:count*this.relicGoldPerMinute(id)}
    },
    conversionIssue(id,group){
      if(this.peaceLeft())return this.truceText()
      if(!this.learned(id,'faith'))return K.t('Erforsche Überzeugung im Kloster.')
      const priests=group.filter(u=>u.team===id&&u.type==='healer'&&!u.inside&&u.hp>0)
      if(!priests.length)return K.t('Wähle einen eigenen Heiler.')
      const free=priests.filter(u=>!u.relic)
      if(!free.length)return K.t('Lege zuerst die Reliquie im Kloster ab.')
      if(free.every(u=>u.rest>this.clock))return K.reason('Noch {0} s Erholung.',Math.ceil(Math.min(...free.map(u=>u.rest))-this.clock))
      if(this.pop(id)+this.reserved(id)>=this.cap(id))return K.t('Für den Übertritt fehlt ein freier Wohnplatz.')
      return ''
    },
    conversionSeconds(target){return target&&this.learned(target.team,'resolve')?9:6},
    canConvert(u,target){
      return u?.type==='healer'&&!u.relic&&this.learned(u.team,'faith')&&!(u.rest>this.clock)&&
        target?.kind==='unit'&&target.hp>0&&!units[target.type].vehicle&&target.type!=='king'&&!target.relic&&
        this.hostile(u.team,target.team)&&this.visible(target,u.team)
    },
    convert(u,v){
      if(!this.canConvert(u,v))return K.t('Wähle einen gegnerischen Siedler oder Soldaten ohne Krone, Fahrzeug oder Reliquie.')
      if(this.settings.marches){delete u.after;delete u.duty}
      this.setJob(u,'convert',v.id);u.channel=0;this.begin();return ''
    },
    converting(u){
      const v=this.get(u.target)
      const stop=reason=>{
        this.tell(u.team,K.msg('Bekehrung gestoppt. {0}',reason),'book',u)
        this.setJob(u,'idle')
      }
      if(u.hit>0)return stop(K.t('Der Heiler wurde getroffen.'))
      if(!this.canConvert(u,v))return stop(K.t('Das Ziel ist ausser Sicht oder nicht mehr verfügbar.'))
      if(dist(u,v)>155){
        if(u.channel>0&&this.settings.marches)u.channel=0
        if(u.channel>0||this.approach(u,v,142)<0)stop(K.t('Das Ziel ist ausser Reichweite.'))
        return
      }
      u.channel+=STEP;u.action=.24
      if(u.channel+1e-6<this.conversionSeconds(v))return
      const old=v.team,id=u.team
      if(this.pop(id)+this.reserved(id)>=this.cap(id)){
        this.tell(id,K.t('Bekehrung gestoppt. Ohne Wohnraum kann niemand übertreten.'),'house',u)
        this.setJob(u,'idle');return
      }
      const health=v.hp/this.stats(v).max
      // The unit can be targeted by its previous owner in this same tick.
      if(this.localUnits)this.localUnits.converted=true
      if(v.guardPost){delete v.guardPost;delete v.beforeGuard}
      v.team=id;v.hp=health*this.stats(v).max
      v.raiding=false;v.stance='defensive';v.anchor={x:v.x,y:v.y}
      for(const key of ['after','duty','previousJob','alarm','formation','raidingTarget','foe','returning'])delete v[key]
      this.setJob(v,'idle');this.setJob(u,'idle')
      u.rest=this.clock+(this.learned(id,'devotion')?20:35)
      for(const a of this.units)if(a.target===v.id||a.focus===v.id||a.duty?.target===v.id){
        if(a.job==='attack'&&!this.hostile(a.team,id)||a.job==='assist'&&!this.allied(a.team,id)||a.duty?.target===v.id&&!this.allied(a.team,id)){
          delete a.duty;this.setJob(a,'idle')
        }
        a.focus=0
      }
      this.event('converted',v,{unit:v.id,team:id,from:old})
      this.tell(id,K.msg('{0} schliesst sich deinem Reich an.',units[v.type].name),'book',v)
      this.tell(old,K.msg('{0} hat die Seite gewechselt.',units[v.type].name),'book',v)
      this.vision?.update()
    },
    refreshObjectives(){this.updateObjectives(false)},
    updateObjectives(income=true){
      if(this.result)return
      if(income&&this.tick%20===0){
        for(const r of this.relics){
          const b=this.get(r.temple)
          if(b?.hp>0&&b.done)this.credit(this.teams[b.team],'gold',this.relicGoldPerMinute(b.team)/60)
        }
      }
      const mode=this.settings.victory
      if(this.peaceLeft()&&mode!=='defend')return
      if(this.settings.dynasty&&this.contestTick(mode))return
      if(!['relics','single','wonder','standard'].includes(mode))return
      const current=[]
      const track=(id,key,seconds)=>{
        const t=this.timers.find(v=>v.key===key)||{team:id,key,until:this.clock+seconds}
        if(!this.timers.includes(t))this.notice(K.msg('{0} beginnt die Siegesfrist. {1}',this.realm(id),K.fmt(seconds)),key[0]==='w'?'wonder':'relic')
        current.push(t)
        if(this.clock+1e-7>=t.until)this.finish(t.team,key[0]==='w'?'wonder':'relics')
      }
      if(mode==='wonder'||mode==='standard'){
        for(const b of this.structures)if(b.type==='wonder'&&b.done&&b.hp>0)track(b.team,'w'+b.id,K.minutes(this,true)*60)
      }
      if(mode!=='wonder'&&this.relics.length>0){
        const keepers=this.relics.map(r=>this.get(r.temple)).filter(b=>b?.hp>0&&b.done).map(b=>b.team)
        if(keepers.length===this.relics.length&&keepers.every(a=>keepers.every(b=>this.allied(a,b)))){
          const id=Math.min(...keepers)
          track(id,'r'+id,K.minutes(this)*60)
        }
      }
      if(this.timers.length>current.length)this.notice(K.t('Die Siegesfrist wurde unterbrochen.'),'flag')
      this.timers=current
    },
    diplomacy(id,to,choice){
      if(!this.settings.open)return K.t('Die Teams bleiben in dieser Partie fest.')
      if(!this.teams[to]||id===to||this.teams[to].out||this.teams[id].out)return K.t('Dieses Reich ist nicht verfügbar.')
      const find=(a,b)=>this.offers.find(o=>o.from===a&&o.to===b)
      const incoming=find(to,id)
      if(choice==='offer'&&!incoming){
        if(this.allied(id,to)||find(id,to))return K.t('Dieses Bündnis wurde schon vereinbart oder angefragt.')
        this.offers.push({from:id,to,time:this.clock})
        this.tell(to,K.msg('{0} bietet dir ein Bündnis an. Öffne den Kronrat.',this.realm(id)),'treaty')
        this.begin();return ''
      }
      if(['accept','decline'].includes(choice)&&!incoming)return K.t('Das Angebot ist abgelaufen.')
      if(!['offer','accept','decline','neutral','enemy'].includes(choice))return K.t('Unbekannte Beziehung.')
      this.offers=this.offers.filter(o=>!([id,to].includes(o.from)&&[id,to].includes(o.to)))
      if(choice==='decline'){this.tell(to,K.msg('{0} hat abgelehnt.',this.realm(id)),'flag');return ''}
      const kind=choice==='accept'||choice==='offer'?'ally':choice
      this.relations[id][to]=this.relations[to][id]=kind
      for(const t of this.teams){
        if(t.ai.request&&!this.allied(t.id,t.ai.request.from))delete t.ai.request
        if(t.threat&&!this.hostile(t.id,this.get(t.threat.id)?.team))delete t.threat
        if(t.ai.reports)for(const [key,r] of Object.entries(t.ai.reports))if(!this.hostile(t.id,r.team))delete t.ai.reports[key]
      }
      this.rebuild()
      this.vision?.connect();this.vision?.update()
      for(const b of this.structures){
        if(b.type==='market'&&b.rally?.target&&!this.partner(this.get(b.rally.target),b.team))b.rally=null
      }
      for(const u of this.units){
        const target=this.get(u.target)
        if(u.focus&&!this.hostile(u.team,this.get(u.focus)?.team))u.focus=0
        if((['attack','convert'].includes(u.job)&&!this.hostile(u.team,target?.team))||
           (u.job==='assist'&&!this.allied(u.team,target?.team))||
           (u.raiding&&u.raidingTarget>=0&&!this.hostile(u.team,u.raidingTarget))){
          this.setJob(u,'idle');u.raiding=false
        }
        if(u.after)u.after=u.after.filter(q=>q.action!=='attack'||this.hostile(u.team,this.get(q.target)?.team))
        if(u.type==='trader'&&u.job==='trade'&&!this.partner(target,u.team))this.tradeRoute(u,null,this.get(u.origin))
      }
      this.reviewShipping?.()
      const summary={ally:K.t('verbündet'),neutral:'neutral',enemy:K.t('verfeindet')}[kind]
      this.notice(K.msg('{0} und {1} sind jetzt {2}.',this.realm(id),this.realm(to),summary),'treaty')
      this.refreshObjectives()
      const active=this.teams.filter(t=>!t.out)
      if(active.every(a=>active.every(b=>this.allied(a.id,b.id))))this.finish(active[0].id,'alliance')
      this.begin()
      return ''
    },
    councilStep(){
      for(const offer of [...this.offers]){
        const {from,to,time}=offer
        if(this.teams[from].out||this.teams[to].out||this.clock>time+100){
          this.offers=this.offers.filter(o=>o!==offer)
          continue
        }
        if(this.clock-time>=6&&!this.humans.includes(to)){
          const common=this.enemies(to).some(t=>this.hostile(from,t.id))
          this.diplomacy(to,from,common?'accept':'decline')
        }
      }
    },
    objectivePlan(id){
      const t=this.teams[id],healers=this.people(id,'healer').filter(u=>!u.raiding&&!u.duty&&u.job==='idle')
      const policy=this.mandate(id)
      for(const u of healers){
        if(u.relic){
          if(!this.revisedOrders||!u.waitingForChapel)this.bringRelic(u,this.relicDestination(u))
          continue
        }
        const foe=nearest(this.units,u,v=>this.canConvert(u,v),155)
        if(foe){this.convert(u,foe);continue}
        // Easy games with an explicit truce let beginners explore before
        // computer healers join the relic race. Other goals stay active.
        if(this.settings.dynasty&&this.settings.victory==='relics'&&this.difficulty==='easy'&&this.peaceLeft()>0)continue
        if(policy&&!policy.search&&!policy.nearby)continue
        const r=nearest(this.relics,u,r=>!r.carrier&&!r.temple&&this.visible(r,id)&&
          (!policy||policy.search||K.dist2(r,u)<330**2)&&!this.units.some(v=>v.job==='pickup'&&
            (policy?this.allied(v.team,id):v.team===id)&&v.target===r.id))
        if(r&&this.has(id,'chapel'))this.pickup(u,r)
        else if(this.valley&&(policy?policy.search:['relics','single','standard'].includes(this.settings.victory))&&this.has(id,'chapel')&&
          !(t.ai.nextPilgrim>this.clock)&&!(t.threat?.until>this.clock)){
          // Use the same public search sectors as the player. Two allies
          // should not race each other to a site that is already assigned.
          const area=nearest(this.guide(id),u,p=>['unknown','memory'].includes(p.state)&&
            !this.units.some(v=>this.allied(id,v.team)&&(v.searchFor===p.id||v.job==='pickup'&&v.target===p.id)))
          if(area&&!this.searchFor(u,this.get(area.id)))t.ai.nextPilgrim=this.clock+(policy?.cadence||31)
        }
      }
      if(this.settings.victory==='regicide'){
        const king=this.crown(id)
        if(king?.type==='king'&&king.job==='idle'){
          const b=nearest(this.structures,king,b=>b.team===id&&this.shelterSpace(b)>0)
          if(b)this.shelter([king],b)
        }
      }
    }
  })
})(globalThis.KF)
