'use strict'
;((K)=>{
  const {units:U,buildings:B,STEP,ASPECT,dist2,dist,distance,nearest}=K
  const ship=(type,spec)=>K.addTroop('dock',type,{edition:99,ship:true,vehicle:true,dynasty:true,...spec})
  ship('fireShip',{name:'Feuerschiff',plural:'Feuerschiffe',age:3,cost:{wood:105,gold:75},time:24,
    hp:184,armor:2,pierce:4,speed:126,attack:11,period:.62,range:61,r:20,h:70,
    desc:'Kurze Reichweite. Das Feuer richtet an Schiffen doppelten Schaden an.'})
  ship('blastShip',{name:'Sprengschiff',plural:'Sprengschiffe',age:3,cost:{wood:85,gold:60},time:18,
    hp:73,armor:1,pierce:3,speed:152,attack:236,period:1,range:18,r:18,h:57,
    desc:'Zündet nur auf Befehl. Trifft Gegner im Umkreis von 105 Schritten und geht dabei verloren.'})
  ship('galleon',{name:'Kanonengaleone',plural:'Kanonengaleonen',age:4,cost:{wood:250,gold:195},time:42,
    needs:'powder',hp:258,armor:3,pierce:5,speed:72,attack:72,period:5.2,range:372,r:28,h:99,
    desc:'Dreifacher Gebäudeschaden an der Küste. Braucht 130 Schritte Abstand und Geleitschutz gegen schnelle Schiffe.'})
  K.study('university','heated','Glühende Geschosse',3,{food:175,gold:95},
    'Wachtürme, Kanonentürme und Burgen verursachen doppelten Schaden gegen Schiffe.','',{edition:99,icon:'fireShip'})
  const coastal=['tower','cannonTower','castle']
  K.coastGuns=coastal
  K.canBoard=u=>!!U[u?.type]&&(!U[u.type].vehicle||['onager','scorpion','bombard'].includes(u.type))
  const gap=(u,o)=>distance(u,o)-o.r-u.r
  const bankRange=91,blastRadius=105
  const plain=p=>({x:p.x,y:p.y})
  const polar=(p,a,d)=>({x:p.x+K.cos(a)*d,y:p.y+K.sin(a)*d*ASPECT})
  const natural=(g,f)=>g.settings.edition>=99&&f?.kind==='shoal'&&!f.pen&&f.amount>0&&g.terrain.wet(f.x,f.y)
  function shoreClear(g,p,f,id){
    if(!p||!g.terrain.land(p.x,p.y)||!g.nav.free(p.x,p.y,id)||dist2(p,f)>bankRange**2)return false
    // Check every part of the line which is on dry ground, including
    // foundations and the far bank. A net cannot cross a wall or bridge.
    for(let i=1;i<12;i++){
      const x=p.x+(f.x-p.x)*i/12,y=p.y+(f.y-p.y)*i/12
      if(g.terrain.wet(x,y))continue
      if(!g.nav.free(x,y,id)&&!g.terrain.wet(x+(f.x-p.x)*.15,y+(f.y-p.y)*.15))return false
    }
    return true
  }
  function plant(g,p,slot){
    if(slot)Object.assign(slot,plain(p))
    else g.fish.push(g.create({...plain(p),kind:'shoal',type:'fish',team:-1,r:18,w:57,amount:320}))
  }
  Object.assign(K.Game.prototype,{
    // On navigable maps re-site one natural school per start. This keeps
    // the total food and existing object identifiers stable. Fish farms
    // and loaded worlds are never redistributed.
    placeBankFish(){
      const t=this.terrain,used=new Set()
      if(!this.sea){
        if(t.type!=='river')return
        for(const k of [.21,.41,.62,.82]){
          for(const d of [0,.03,-.03,.06,-.06]){
            const y=t.box.top+t.box.height*(k+d)
            if(t.bridges?.some(b=>Math.abs(y-b)<72))continue
            const x=t.riverX(y)+(k<.3||k>.6&&k<.7?-1:1)*(t.waterRadius(y)-29)
            const p={x,y}
            if(!t.wet(x,y,-14)||!shoreClear(this,this.nav.closest(p,p,0),p,0))continue
            plant(this,p);break
          }
        }
        return
      }
      for(const team of this.teams){
        const id=team.id,home=this.home(id)||this.homes[id],worker=this.people(id,'villager')[0]
        if(!home||!worker)continue
        const sector=this.nav.districtOf(worker,id)
        const viable=p=>this.nav.districtOf(p,id)===sector&&(!t.regions||this.islandHere(p)===this.islandHere(home))
        const points=this.sea.rim.filter(p=>dist2(p,home)>275**2&&this.sea.areas[p.basin]>=45)
          .sort((p,q)=>dist2(p,home)-dist2(q,home))
        let count=0
        for(const rim of points){
          if(count++>420)break
          const land=this.nav.closest(rim,home,id)
          if(!land||!viable(land))continue
          const dx=rim.x-land.x,dy=rim.y-land.y
          const scale=62/Math.max(1,dist(rim,land))
          const p={x:land.x+dx*scale,y:land.y+dy*scale}
          if(!this.sea.free(p.x,p.y)||!t.wet(p.x,p.y,-19)||!shoreClear(this,land,p,id)||
            nearest(this.fish,p,f=>used.has(f),145))continue
          const slot=nearest(this.fish,p,f=>!used.has(f)&&this.sea.basin(f)===rim.basin)
          if(slot&&this.fish.some(f=>f!==slot&&dist2(f,p)<106**2))continue
          if(!slot&&this.fish.length>=14)continue
          plant(this,p,slot);used.add(slot||this.fish.at(-1));break
        }
      }
    },
    bankSpot(f,id=this.me,u=null){
      if(!natural(this,f))return null
      const sector=u&&this.nav.districtOf(u,id)
      const valid=p=>shoreClear(this,p,f,id)&&(!sector||this.nav.districtOf(p,id)===sector)
      const direct=this.nav.closest(f,u||f,id)
      if(valid(direct))return direct
      if(!direct||dist(f,direct)>bankRange*1.48)return null
      let best,low=Infinity
      for(let i=0;i<24;i++)for(const r of [39,54,71,87]){
        const p=polar(f,i*Math.PI/12,r)
        if(!valid(p))continue
        const score=dist2(u||f,p)
        if(score<low){low=score;best=p}
      }
      return best||null
    },
    angleFromBank(u,f){
      if(u.type!=='villager'||u.inside||u.hp<=0)return false
      const face=this.bankSpot(f,u.team,u)
      if(!face)return false
      u.pref='food'
      this.setJob(u,u.carry&&u.cargo!=='food'?'deliver':'gather',f.id)
      if(u.job==='gather')u.order=plain(face)
      return true
    },
    shoreWork(u,f){
      const stop=()=>this.setJob(u,u.carry?'deliver':'idle')
      if(!natural(this,f)){stop();return}
      if(!shoreClear(this,u.order,f,u.team)){
        if(!this.angleFromBank(u,f)){stop();return}
      }
      const travel=this.approach(u,u.order,5)
      if(travel<0){
        this.tell(u.team,K.t('Kein freier Weg zum Ufer.'),'fish',u)
        stop();return
      }
      if(!travel)return
      u.working=true;u.facing=f.x<u.x?-1:1
      const full=this.carryLimit(u.team,'food')
      u.timer+=STEP*this.gathering(u.team,'food')*(this.teamPerk(u.team,'nets')?1.12:1)
      if(u.timer<1.12)return
      u.timer-=1.12
      const taken=Math.min(3,f.amount,Math.max(0,full-u.carry))
      u.cargo='food';u.carry+=taken;f.amount-=taken
      this.event('gather',u,{team:u.team,key:'food'})
      if(!f.amount)this.event('empty',f,{type:'fish'})
      if(u.carry>=full||!f.amount)this.setJob(u,'deliver',f.id)
    },
    // Choose counters only for threats that this port can actually see.
    // An admiral must still reserve transports before building warships.
    seaCounters(b,fleet,mayTrain){
      const id=b.team,t=this.teams[id]
      if(t.age<3||this.peaceLeft())return
      const seen=o=>o.hp>0&&!o.inside&&this.hostile(id,o.team)&&this.visible(o,id)
      const enemy=this.units.filter(o=>K.sailing(o)&&seen(o)&&this.connected(b,o)&&U[o.type].attack)
      const docks=this.structures.filter(o=>o.type==='dock'&&seen(o)&&this.connected(b,o))
      const close=enemy.filter(o=>enemy.some(q=>o!==q&&dist2(o,q)<95**2))
      for(const [type,foes] of [['galleon',docks],['fireShip',enemy],['blastShip',close.length?close:enemy]]){
        const ships=fleet(type)
        for(const u of ships)if(u.job==='idle'&&!u.duty){
          const target=nearest(foes,u,()=>true)
          if(target)this.attack(u,target)
        }
      }
      if(!mayTrain||t.resources.wood<330||t.resources.gold<145||!fleet('galley').length||
          this.terrain.regions&&!fleet('ferry').length)return
      if(close.length>=2&&!fleet('blastShip').length&&!this.enqueue(b,'blastShip'))return
      if(enemy.length>=2&&fleet('fireShip').length<Math.min(2,enemy.length/2)&&!this.enqueue(b,'fireShip'))return
      if(docks.length&&this.learned(id,'powder')&&!fleet('galleon').length)this.enqueue(b,'galleon')
    },
    detonate(u){
      if(u.type!=='blastShip'||u.inside||u.hp<=0||this.peaceLeft())return false
      const victims=[...this.units,...this.structures].filter(o=>o.hp>0&&!o.inside&&this.hostile(u.team,o.team)&&
        !B[o.type]?.track&&distance(u,o)-o.r<=blastRadius)
      if(!victims.some(o=>this.visible(o,u.team)))return false
      const power=this.stats(u).attack
      for(const o of victims){
        const surface=Math.max(0,distance(u,o)-o.r-u.r)
        const modifier=o.kind==='building'?1.25:K.sailing(o)?1:.55
        this.damage(u,o,{power:power*(1-.8*surface/blastRadius)*modifier,range:18,period:1})
      }
      u.hp=0;this.event('impact',u,{radius:blastRadius,team:u.team,type:u.type})
      return true
    },
    // A galleon cannot fire through its own foredeck. Try a short
    // connected retreat, respecting a hold order, shallows and harbours.
    backWater(u,o){
      if(u.type!=='galleon'||gap(u,o)>=130)return false
      if(u.guard||u.stance==='stand')return true
      const a=Math.atan2((u.y-o.y)/ASPECT,u.x-o.x)
      for(const i of [0,1,-1,2,-2,3,-3]){
        const p=polar(u,a+i*.39,Math.max(36,164-gap(u,o)))
        if(!this.sea.free(p.x,p.y)||!this.sea.clearLine(u,p,u.team))continue
        this.approach(u,p,6);return true
      }
      if(u.job==='attack')this.finishAttack(u,'blocked')
      else this.avoidTarget(u,o)
      return true
    }
  })
})(globalThis.KF)
