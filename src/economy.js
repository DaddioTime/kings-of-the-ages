'use strict'
;((K)=>{
  const {dist,nearest,resources,names}=K
  const supplies={
    bread:{name:'Proviant',icon:'food',goods:{food:240,wood:100}},
    lumber:{name:'Bauholz',icon:'wood',goods:{wood:240,stone:100}},
    gold:{name:'Schatztruhe',icon:'gold',goods:{gold:170,stone:80}}
  }
  const supplyGoal=200
  Object.assign(K.Game.prototype,{
    quoteStep(id){return this.learned(id,'guilds')?1:3},
    rates(id,key='food'){
      const base=this.prices[key]??60,free=this.learned(id,'freeTrade')
      const bills=this.learned(id,'bills'),mint=this.learned(id,'mint')
      const fee=Math.max(bills?1:3,Math.round(base*(bills?1/22:free?1/12:1/4)))
      return {base,buy:base+fee,sell:base-fee,tariff:free?0:mint?5:10}
    },
    partner(o,id){
      return !!o&&(o.kind==='post'||o.type==='market'&&o.team!==id&&this.allied(id,o.team)&&o.done&&o.hp>0)
    },
    roadLink(market,target){
      return !this.terrain.regions||this.islandHere(market)===this.islandHere(target)
    },
    destination(market){
      if(!market)return
      const id=market.team,target=this.get(market.rally?.target)
      return this.partner(target,id)&&this.roadLink(market,target)?target:
        nearest(this.structures,market,b=>this.partner(b,id)&&this.roadLink(market,b))||nearest(this.posts,market,p=>this.roadLink(market,p))
    },
    routeName(partner){
      if(!partner)return K.t('Kein Handelsziel')
      if(partner.kind==='post'&&this.terrain.regions)return K.t('Inselposten')+' '+(this.posts.indexOf(partner)+1)
      if(partner.kind==='post')return partner.x<this.W/2?K.t('Posten West'):K.t('Posten Ost')
      const markets=this.list(partner.team,'market',true)
      const index=markets.indexOf(partner)
      return this.realm(partner.team)+(markets.length>1?' · '+(index+1):'')
    },
    linkMarkets(id,market,target){
      if(!market?.done||market.type!=='market'||market.team!==id||market.hp<=0||
         !this.partner(target,id))return K.t('Wähle einen eigenen Markt und ein gültiges Handelsziel.')
      if(!this.roadLink(market,target))return K.t('Die beiden Orte liegen auf verschiedenen Inseln. Wähle für den Seehandel einen Hafen.')
      market.rally={x:target.x,y:target.y,target:target.id}
      // Keep the return load and its original price. A new route starts
      // with the next outward trip, even when the destination changes.
      for(const u of this.people(id,'trader')){
        if(u.origin===market.id&&u.job==='trade')this.tradeRoute(u,target,market)
      }
      this.begin()
      return ''
    },
    routeValue(id,market,partner){
      const t=this.teams[id],distance=dist(market,partner)
      // Scale with the trip. Very short corner-to-corner routes must not
      // produce fixed gold for oscillating across a single interaction radius.
      if(this.valley){
        const leg=Math.max(0,distance-(market.r||0)-(partner.r||0)-48)
        const bonus=this.tradeBonus(id)*(partner.kind==='post'?1:1.20)*(t.choices[3]===0?1.35:1)*(this.learned(id,'silk')?1.6:1)*(this.teamPerk(id,'trade')?1.08:1)
        return Math.max(1,Math.round(Math.min(this.W,leg)*(.017+.006*Math.min(1,leg/1800))*bonus))
      }
      return Math.round((18+Math.min(3400,distance)*.05)*(partner.kind==='post'?1:1.25)*
        (t.choices[3]===0?1.35:1)*(this.learned(id,'silk')?1.6:1)*(this.teamPerk(id,'trade')?1.08:1))
    },
    tradeRoute(u,destination,origin=null){
      if(u.type!=='trader')return false
      const id=u.team
      const market=origin||nearest(this.list(id,'market',true),u)
      if(!market){
        const previous=u.job==='trade'?u.target:u.waitingForMarket
        this.setJob(u,'idle')
        if(previous)u.waitingForMarket=previous
        return false
      }
      const partner=this.partner(destination,id)?destination:this.destination(market)
      if(!partner||!this.roadLink(market,partner))return false
      this.setJob(u,'trade',partner.id)
      u.origin=market.id;u.stalledUntil=0
      u.inbound=!!u.carry
      this.depart(u,market,partner)
      this.begin()
      return true
    },
    caravan(u){
      if(u.job==='walk'||u.job==='march'){
        if(this.approach(u,u.order,4)!==0)this.setJob(u,'idle')
        return
      }
      if(u.job!=='trade'||u.stalledUntil>this.clock)return
      const id=u.team
      let market=this.get(u.origin),partner=this.get(u.target)
      if(!market||market.hp<=0||!this.partner(partner,id)){
        if(!this.tradeRoute(u,partner)){
          this.tell(id,K.t('Handelsroute unterbrochen. Baue einen Markt.'),'trader',u)
          return
        }
        market=this.get(u.origin);partner=this.get(u.target)
      }
      if(u.unloadUntil>this.clock)return
      const dest=u.inbound?market:partner
      const state=this.approach(u,dest,dest.r+24)
      if(!state)return
      if(state<0){
        if(!(u.stalledUntil>this.clock-22))this.tell(id,K.t('Handelsweg versperrt. Prüfe die Tore.'),'trader',u)
        u.stalledUntil=this.clock+5;return
      }
      if(u.inbound){
        const t=this.teams[id]
        this.credit(t,'gold',u.carry);t.stats.traded+=u.carry
        this.bankTrade(u,{gold:u.carry},this.guildPayment(t,'gold',u.carry,true))
        if(this.valley)u.unloadUntil=this.clock+2
        if(this.mission?.chapter===1&&id===0&&u.salt)this.saltDelivery(u)
        this.earn(id,18)
        this.event('deposit',u,{team:id,amount:u.carry,key:'gold'})
        u.carry=0;u.cargo='';delete u.salt
        this.depart(u,market,partner)
      }else{
        u.carry=this.routeValue(id,market,partner);u.cargo='gold'
        if(this.mission?.chapter===1&&id===0&&partner.team===1)u.salt=true
      }
      u.inbound=!u.inbound;this.clearPath(u)
    },
    tribute(id,to,key){
      if(!this.allies(id).some(t=>t.id===to)||!resources.includes(key))return K.t('Kein Bündnis verfügbar.')
      if(!this.has(id,'market'))return K.t('Baue zuerst einen Markt.')
      const amount=100+this.rates(id).tariff
      const reason=this.paying(id,{[key]:amount})
      if(reason)return reason
      this.teams[id].resources[key]-=amount;this.credit(this.teams[to],key,100)
      if(this.mission?.chapter===7&&id===0&&to===1&&key==='food')this.mission.gift+=100
      const ai=this.teams[id].ai
      if(ai.request?.from===to&&ai.request.order===key)ai.request=null
      this.tell(id,K.msg('100 {0} an {1} gesendet.',names[key],this.realm(to)),key)
      this.tell(to,K.msg('{0} schickt dir 100 {1}.',this.realm(id),names[key]),key)
      this.begin()
      return ''
    },
    request(id,to,order){
      if(this.mission)return K.t('Die Dörfer folgen in dieser Mission ihrem eigenen Auftrag.')
      const t=this.teams[to]
      if(!t||!this.allies(id).includes(t))return K.t('Kein Bündnis verfügbar.')
      if(![...resources,'assist','raid'].includes(order))return K.t('Unbekannter Auftrag.')
      if(t.ai.request&&t.ai.request.expires>this.clock)return K.t('Eine Bitte ist noch offen.')
      t.ai.request={from:id,order,expires:this.clock+55}
      this.tell(to,K.msg('{0} bittet um {1}.',this.realm(id),names[order]||(order==='raid'?'einen Angriff':'Schutz')),'treaty',this.home(id))
      this.begin()
      return ''
    },
    openRequest(id){
      const r=this.teams[id].ai.request
      return r&&r.expires>this.clock&&this.home(r.from)?r:null
    },
    // Use the same list for the council's promise and the troops it sends.
    // Seat-local selection hints must never affect a recorded order.
    availableAid(id){
      return this.army(id).filter(u=>u.job==='idle'&&!u.guard&&!u.focus&&
        (!this.revisedOrders||!u.inside&&!u.guardPost&&!u.relic&&!u.duty&&!u.operation&&!u.after?.length&&!this.retreating(u)))
    },
    respond(id,decline=false){
      const r=this.openRequest(id)
      if(!r)return K.t('Diese Bitte ist abgelaufen.')
      if(decline)this.tell(r.from,K.msg('{0} kann gerade nicht helfen.',this.realm(id)),'treaty')
      else if(r.order==='commerce'){
        const error=this.tradePact(id,r.from)
        if(error)return error
      }
      else if(resources.includes(r.order))return this.tribute(id,r.from,r.order)
      else{
        const group=this.availableAid(id)
        if(!group.length)return K.t('Zurzeit sind keine Truppen frei.')
        const goal=r.order==='assist'?this.home(r.from):this.enemy(r.from)
        if(!goal)return K.t('Kein Ziel vorhanden.')
        this.moveGroup(group,goal,true)
        if(r.joint){
          const second=(this.revisedOrders?this.availableAid(r.from):this.army(r.from).filter(o=>!o.relic&&o.job==='idle'&&!o.guard)).slice(0,9)
          if(second.length){
            this.moveGroup(second,goal,true)
            for(const o of second){o.raiding=true;o.raidingTarget=goal.team}
            this.tell(id,K.msg('{0} greift mit {1} Einheiten an.',this.realm(r.from),second.length),'flag',goal)
          }
        }
        this.tell(r.from,K.msg('{0} schickt {1} Einheiten.',this.realm(id),group.length),'flag',goal)
      }
      this.teams[id].ai.request=null
      return ''
    },
    signal(id,point){
      const t=this.teams[id],allies=this.allies(id).filter(other=>this.humans.includes(other.id))
      if(!allies.length)return K.t('Kein menschlicher Verbündeter im Spiel.')
      if(t.nextSignal>this.clock)return K.t('Warte kurz vor dem nächsten Signal.')
      t.nextSignal=this.clock+2
      for(const to of [id,...allies.map(a=>a.id)]){
        this.event('ping',point,{team:id,to})
        if(to!==id)this.tell(to,K.msg('{0} zeigt dir einen Ort.',this.realm(id)),'flag',point)
      }
      return ''
    },
    earn(id,n){
      const t=this.teams[id],before=t.renown
      t.renown=Math.min(supplyGoal*2,t.renown+n)
      if(before<supplyGoal&&t.renown>=supplyGoal)this.tell(id,K.t('Eine Lieferung ist bereit. Öffne den Kronrat.'),'shipment')
    },
    ship(id,key){
      const t=this.teams[id]
      if(!Object.hasOwn(supplies,key))return K.t('Wähle eine Lieferung.')
      if(t.shipment)return K.t('Eine Lieferung ist unterwegs.')
      if(t.renown<supplyGoal)return K.reason('Du brauchst {0} Ansehen.',supplyGoal)
      t.renown-=supplyGoal
      t.shipment={key,arrival:this.clock+20}
      this.begin()
      return ''
    },
    receive(t){
      const s=supplies[t.shipment.key]
      for(const [k,v] of Object.entries(s.goods))this.credit(t,k,v*(t.choices[5]===0?2:1))
      t.shipment=null;t.deliveries++
      this.tell(t.id,K.msg('{0} im Dorf angekommen.',s.name),s.icon,this.home(t.id))
    },
    eliminate(id){
      const t=this.teams[id]
      if(t.out)return
      t.out=true
      for(const o of [...this.units,...this.structures])if(o.team===id)o.hp=0
      if(this.mission){this.missionLoss(id);return}
      const survivors=this.teams.filter(a=>!a.out)
      if(!survivors.length){this.finish(-1,'draw');return}
      const winner=survivors[0]
      if(survivors.every(a=>survivors.every(b=>this.allied(a.id,b.id)))){
        const mode=this.settings.victory
        this.finish(winner.id,this.settings.dynasty&&!['hall','regicide'].includes(mode)?'conquest':mode)
      }else if(this.humans.length&&!this.humans.some(h=>!this.teams[h].out)){
        this.finish(survivors.find(a=>!this.allied(this.humans[0],a.id))?.id??winner.id,this.settings.dynasty?'fallen':'hall')
      }else this.notice(K.msg('{0} ist gefallen.',this.realm(id)),'flag',this.fog?null:this.homes[id])
    }
  })
  // Network-only messages use a stable code. Text and audio are both local.
  K.mapSignals=Object.freeze({
    signalAttack:'Greif hier an!',
    signalDefend:'Verteidige diese Stelle!',
    signalHelp:'Ich brauche Hilfe!',
    signalRally:'Sammeln wir uns hier!',
    signalGold:'Ich brauche Gold!',
    signalWait:'Warte auf meine Truppen!',
    signalReply:'Bin unterwegs!',
    signalBridge:'Verteidige diese Brücke!'
  })
  Object.assign(K,{supplies,supplyGoal})
})(globalThis.KF)
