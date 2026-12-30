'use strict'
;((K)=>{
  const {study,units:U,buildings:B,dist2,nearest}=K
  B.dock.shelter=5
  B.dock.train.push('cutter','flagship')
  U.cutter={name:'Lotsenboot',plural:'Lotsenboote',ship:true,vehicle:true,dynasty:true,hp:111,speed:154,r:17,h:58,
    age:2,time:14,cost:{wood:95},attack:9,period:1.2,range:148,desc:'Schnelles Erkundungsschiff. Seine Besatzung überblickt das Wasser und die Küste.'}
  U.flagship={name:'Flaggschiff',plural:'Flaggschiffe',ship:true,vehicle:true,dynasty:true,hp:367,armor:4,pierce:3,speed:81,r:27,h:91,
    age:4,time:36,cost:{wood:235,gold:160},attack:38,period:2.2,range:265,desc:'Langsames, widerstandsfähiges Flottenschiff mit grosser Reichweite.'}
  study('dock','nets','Treibnetze',2,{food:100,wood:75},'Fischer arbeiten 25 % schneller.')
  study('dock','baskets','Fangkörbe',3,{wood:145,gold:85},'Fischer tragen 48 statt 28 Nahrung. Neue Fischzuchten enthalten 750 statt 500 Nahrung.','nets')
  study('dock','sails','Segelmacherei',2,{wood:120,food:100},'Alle Schiffe sind 15 % schneller.')
  study('dock','holds','Grosse Laderäume',3,{wood:180,gold:95},'Fähren bieten 12 Plätze, Handelsschiffe bringen 20 % mehr ein.')
  study('dock','hulls','Schiffbau',3,{wood:165,gold:100},'Schiffe erhalten 20 % mehr Leben und 2 Fernschutz.')
  study('dock','admiralty','Admiralität',4,{wood:220,gold:160},'Schiffe mit Angriff erhalten 30 Reichweite und 5 Angriff.','hulls')
  const freight=['gold','wood','mixed','food','stone']
  K.divideCargo=(key,n)=>key==='mixed'?{wood:Math.floor(n/2),gold:Math.ceil(n/2)}:{[key]:n}
  K.freight=freight
  Object.assign(K.Game.prototype,{
    fishCapacity(id){return this.learned(id,'baskets')?48:28},
    boatSeats(ship){return U.ferry.seats+(this.learned(ship.team,'holds')?4:0)},
    catchSite(u,where=u){
      for(let j=0;j<90;j++){
        const a=j*2.4,d=Math.sqrt(j)*13,p={x:Math.round(where.x+K.cos(a)*d),y:Math.round(where.y+K.sin(a)*d*K.ASPECT)}
        if(!this.sea.free(p.x,p.y)||!this.connected(u,p)||!this.terrain.wet(p.x,p.y,-32))continue
        if(this.fish.some(n=>(n.amount||n.pen)&&dist2(n,p)<84**2)||this.structures.some(b=>b.type==='dock'&&K.edge(b,p)<42))continue
        return p
      }
    },
    netPen(id,group){
      if(!this.sea||!this.settings.dynasty)return {error:K.t('Wähle eine Seekarte.')}
      if(!this.has(id,'dock'))return {error:K.t('Baue zuerst einen Hafen.')}
      const team=this.teams[id]
      let n=0,reason=K.t('Wähle ein Fischerboot im freien Wasser.')
      for(const u of group.filter(u=>u.type==='fishing')){
        const old=nearest(this.fish,u,f=>f.pen&&f.team===id&&!f.amount&&this.connected(f,u),155)
        const price=old?40:70
        if(team.resources.wood<price){reason=K.reason(K.shortage,K.msg('{0} {1}',Math.ceil(price-team.resources.wood),'Holz'));break}
        const p=old||this.catchSite(u)
        if(!p)continue
        let f=old
        if(!f){
          if(this.fish.length>=198||this.fish.filter(v=>v.pen&&v.team===id).length>=16){reason=K.t('Alle 16 Fischzuchten sind belegt.');break}
          f=this.create({...p,kind:'shoal',type:'fish',r:26,w:92,pen:true,team:id})
          this.fish.push(f)
        }
        team.resources.wood-=price
        f.amount=this.learned(id,'baskets')?750:500
        this.goFishing(u,f);this.event('built',f,{team:id,type:'netFarm'});n++
      }
      if(n){this.begin();return {n}}
      return {error:reason}
    },
    setFreight(id,group,type){
      if(!this.settings.dynasty||!freight.includes(type))return {error:K.t('Unbekannte Fracht.')}
      const list=group.filter(u=>u.type==='merchant')
      if(!list.length)return {error:K.t('Wähle ein Handelsschiff.')}
      for(const u of list)u.freight=type
      this.begin();return {n:list.length}
    },
    embarkFleet(group,ship){
      if(!this.settings.dynasty||!ship||ship.type!=='ferry')return this.embark(group,ship)
      const fleet=[ship,...this.people(ship.team,'ferry').filter(s=>s!==ship&&!s.expedition&&!s.shuttle&&
        ['idle','board'].includes(s.job)&&dist2(s,ship)<410**2&&this.connected(ship,s)).sort((a,b)=>dist2(ship,a)-dist2(ship,b))]
      const waiting=group.filter(u=>K.canBoard(u)&&!u.relic&&u.job!=='embark')
      let num=0,reason=''
      for(const s of fleet){
        const candidates=waiting.filter(u=>u.job!=='embark')
        if(!candidates.length)break
        const msg=this.embark(candidates,s,true)
        if(msg){reason=msg;continue}
        num+=candidates.filter(u=>u.job==='embark').length
      }
      if(!num)return reason||K.t('Wähle Personen an Land.')
      this.tell(ship.team,num<waiting.length?
        K.msg('{0} Personen steigen ein. Noch {1} an Land.',num,waiting.length-num):
        K.msg('{0} Personen steigen ein.',num),'ferry',ship)
      return ''
    },
    landFleet(group,p){
      let result=K.t('Wähle eine Fähre mit Passagieren.'),count=0
      for(const ship of group)if(ship.type==='ferry'&&ship.passengers?.length){
        const msg=this.cross(ship,p)
        if(msg)result=msg
        else count++
      }
      return count?'':result
    },
    islandHere(p){
      const lands=this.terrain.regions
      return lands&&p?lands.find(v=>Math.abs(p.x-v.x)<=v.rx+15&&Math.abs(p.y-v.y)<=v.ry+12):null
    },
    // A landing party needs a follow-up order when the last known landmark
    // disappears. Stay on that shore until a new embarkation is ordered.
    shoreOrders(id,target){
      const home=this.islandHere(this.home(id)),ai=this.teams[id].ai
      if(ai.shoreReview>this.clock)return
      ai.shoreReview=this.clock+11
      const groups=new Map()
      for(const u of this.army(id)){
        if(!u.raiding||u.focus||u.job!=='idle'||u.relic||u.duty)continue
        const area=this.islandHere(u)
        if(!area||area===home){u.raiding=false;continue}
        if(!groups.has(area))groups.set(area,[])
        groups.get(area).push(u)
      }
      for(const [area,group] of groups){
        const seen=this.enemies(id).map(t=>this.knownPosition(t.id,id)).filter(p=>p&&this.islandHere(p)===area)
        const important=target&&this.islandHere(target)===area
        const aim=important?target:nearest(seen,group[0])
        if(aim&&K.dist(aim,group[0])>95){this.moveGroup(group,aim,true);continue}
        if(important&&this.valley.hill)continue
        // Search a different sector of the island without looking up bases.
        const a=id*.79+Math.floor(this.clock/33)*2.4
        const p={x:area.x+area.rx*.6*K.cos(a),y:area.y+area.ry*.6*K.sin(a)}
        this.moveGroup(group,p,true)
      }
    },
    // Before first contact only the directions of distant shores are known.
    // Pick a coast, never the coordinates of an unseen town or moving unit.
    islandGoal(id,target){
      const here=this.islandHere(this.position(id)),lands=this.terrain.regions
      if(!here||!lands)return target
      if(target&&this.islandHere(target)&&this.islandHere(target)!==here)return target
      const known=this.enemies(id).map(t=>this.knownPosition(t.id,id)).filter(p=>p&&this.islandHere(p)&&this.islandHere(p)!==here)
      if(known.length)return nearest(known,this.position(id))
      const candidates=lands.filter(r=>r!==here&&r.team.some(i=>this.hostile(id,i)))
      if(!candidates.length)return target
      const area=candidates[(id+Math.floor(this.clock/380))%candidates.length]
      return {x:area.x+area.rx*.19,y:area.y-area.ry*.22,team:-1}
    }
  })
})(globalThis.KF)
