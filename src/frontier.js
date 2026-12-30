'use strict'
// Kronenfurt 6. Old recordings keep the original simulation and deadlines.
;((K)=>{
  const {dist2,dist,distance,units:U,STEP,ASPECT}=K
  K.sizes={small:'Klein',medium:'Mittel',large:'Gross',vast:'Sehr gross',giant:'Gigantisch'}
  K.climates={change:'Wechselhaft',clear:'Klar',rain:'Regen',mist:'Nebel',snow:'Schnee'}
  K.periods=[2,3,5,8,10,15,20,30]
  K.frontierOptions=v=>({
    frontier:true,weather:Object.hasOwn(K.climates,v.weather)?v.weather:'change',
    discoveries:v.discoveries===true,
    relicTime:K.periods.includes(v.relicTime)?v.relicTime:10,
    wonderTime:K.periods.includes(v.wonderTime)?v.wonderTime:10
  })
  K.minutes=(g,wonder=false)=>wonder?g.settings.wonderTime||3:g.settings.relicTime||2
  K.lengthLabel=(g,wonder=false)=>K.minutes(g,wonder)+' '+K.t('Spielminuten')
  K.beast=n=>!!n&&(K.wild(n.type)||n.type==='sheep')
  K.beastKey=n=>n.breed||n.type
  K.meatLife=90
  K.meatLeft=(g,n)=>Math.max(0,Math.ceil(K.meatLife-g.clock+(n.carvedAt??n.fellAt??g.clock)))
  K.meatTime=(g,n)=>Math.min(K.meatLeft(g,n),g.settings.decay?Math.ceil(n.amount):Infinity)
  K.carcass=n=>'fallen'+K.beastKey(n)
  K.restingAnimal=(n,time)=>!n.leader&&!n.claimed&&!(n.runUntil>time)&&!(n.alert>time)&&
    !(n.awareUntil>time)&&(time+n.id*5.73)%34>28.2
  Object.assign(K.Game.prototype,{
    // Group drift is bounded by each animal's grazing area. Separation
    // keeps individual animals easy to point at even within a small herd.
    grazingSpot(n,h,group){
      const grazing=this.settings.reigns&&n.type==='sheep'&&!n.breed
      const base=Math.floor((this.clock+Math.floor(h.x/220))/(grazing?11:8))*2.4
      const radius=n.type==='sheep'?12:27
      let dx=K.cos(base)*radius+K.cos(base+n.id)*radius*.5
      let dy=K.sin(base)*radius+K.sin(base+n.id)*radius*.5
      let x=0,y=0,count=0
      for(const other of group){
        if(other===n||other.claimed||other.amount<=0||other.type!==n.type||other.leader||Math.abs(other.x-n.x)>145)continue
        const d=dist(n,other)
        if(d>145)continue
        if(d<other.r+n.r+14){
          const f=(other.r+n.r+14-d)/Math.max(1,d)
          dx+=(n.x-other.x)*f;dy+=(n.y-other.y)*f/ASPECT
        }else{x+=other.x;y+=other.y;count++}
      }
      if(count){dx+=(x/count-h.x)*.10;dy+=(y/count-h.y)*.10/ASPECT}
      // Keep the same square-root operation as K.dist. Native hypot uses
      // different rounding in Chromium and WebKit, which breaks replay hashes.
      const f=Math.min(1,(n.type==='sheep'?24:48)/Math.max(1,Math.sqrt(dx*dx+dy*dy)))
      return {x:h.x+dx*f,y:h.y+dy*f*ASPECT}
    },
    flockStep(){
      if(this.sheepIndex?.size!==this.nodes.length)this.sheepIndex={size:this.nodes.length,stock:this.nodes.filter(n=>n.type==='sheep')}
      const herd=this.sheepIndex.stock
      for(const n of herd){
        if(!n.amount||n.claimed||n.leader)continue
        const home=n.meadow??={x:n.x,y:n.y}
        if(n.pauseUntil>this.clock)continue
        let startle
        for(const u of this.units){
          if(Math.abs(u.x-n.x)>86||u.hp<=0||u.inside)continue
          if((u.action>.04||u.hit>0||u.type==='knight'&&u.walking)&&dist2(u,n)<86**2){startle=u;break}
        }
        if(startle){n.awareUntil=this.clock+3;n.flip=n.x<startle.x}
        if(K.restingAnimal(n,this.clock))continue
        if(this.settings.reigns&&!n.breed&&!startle&&!(n.awareUntil>this.clock)){
          const cycle=8.3+(n.id%7)*.68
          // Neighbours graze at slightly different times and occasionally
          // glance up. Timing depends only on simulation time and identity.
          if((this.clock+n.id*3.169)%cycle<cycle*.61)continue
        }
        const escape=startle&&dist2(n,home)<38**2
        const p=escape?{x:2*n.x-startle.x,y:2*n.y-startle.y}:this.grazingSpot(n,home,herd)
        const d=dist(n,p)
        if(d<3)continue
        const f=Math.min(1,(escape?35:6)*STEP*5/d)
        const x=n.x+f*(p.x-n.x),y=n.y+f*(p.y-n.y)
        if(this.nav.free(x,y)&&!this.terrain.wet(x,y,5)&&!this.structures.some(b=>b.hp>0&&
          Math.abs(b.x-x)<b.r*1.5+n.r+5&&K.edge(b,{x,y})<n.r+5)){
          if(Math.abs(x-n.x)>.10)n.flip=x<n.x
          n.x=x;n.y=y
        }
      }
    },
    unseal(id,chapel,r){
      if(!this.settings.frontier||!chapel?.done||chapel.team!==id||chapel.hp<=0||chapel.type!=='chapel'||
        r?.kind!=='relic'||r.temple!==chapel.id)return K.t('Diese Reliquie liegt nicht in deinem Kloster.')
      // Pick a reachable vacant spot at the door, even in a dense city.
      let pos
      for(let ring=0;ring<4&&!pos;ring++)for(let j=0;j<20;j++){
        const a=Math.PI/2+j*Math.PI/10,d=chapel.r+35+ring*28
        const p={x:chapel.x+K.cos(a)*d,y:chapel.y+K.sin(a)*d*ASPECT}
        if(!this.terrain.inside(p.x,p.y,24)||!this.nav.free(p.x,p.y,id)||this.terrain.wet(p.x,p.y,8)||
          this.relics.some(q=>!q.temple&&!q.carrier&&dist2(p,q)<55*55))continue
        pos=p;break
      }
      if(!pos)return K.t('Vor dem Kloster fehlt ein freier Platz.')
      this.dropRelic(r,{...pos,team:id})
      if(this.timers.some(t=>t.key[0]==='r')){
        this.timers=this.timers.filter(t=>t.key[0]!=='r')
        this.notice(K.t('Die Siegesfrist der Reliquien wurde unterbrochen.'),'shrine')
      }
      this.updateCharts()
      this.tell(id,K.msg('Reliquie {0} liegt vor dem Kloster. Ein Heiler kann sie bergen.',1+this.relics.indexOf(r)),'shrine',r)
      this.begin();return ''
    },
    takeGame(n,u){
      if(n.claimed||n.amount<=0||n.leader)return false
      n.claimed=true
      if(!this.settings.frontier)return true
      n.fellAt=this.clock
      delete n.runUntil
      this.event('quarry',n,{team:u.team,type:n.type})
      if(K.wild(n.type)&&this.humans.includes(u.team))
        this.tell(u.team,K.msg('{0} erlegt · {1} Nahrung',n.type==='boar'?'Wildschwein':'Reh',n.amount),n.type,n)
      return true
    },
    ageGame(){
      for(const n of this.nodes){
        if(!n.claimed||n.amount<=0||!K.beast(n))continue
        if(!K.meatLeft(this,n)){
          n.amount=0
          this.event('empty',n,{type:n.type})
        }
      }
    },
    huntWild(u){
      const n=this.get(u.target)
      if(!n||n.amount<=0||n.claimed||!this.visible(n,u.team)){
        this.setJob(u,'idle');return
      }
      const reach=n.r+Math.min(this.stats(u).range+u.r,108)
      if(distance(u,n)>reach){
        if(u.guard||this.approach(u,n,reach)<0)this.setJob(u,'idle')
        return
      }
      if(u.cool>0)return
      u.action=.32;u.facing=n.x<u.x?-1:1;u.cool=this.stats(u).period
      this.takeGame(n,u)
      this.setJob(u,'idle')
    },
    // The table lives on the team in the saved simulation. Independent
    // sightings cannot overwrite one another in simultaneous incidents.
    raiseAlarm(victim,attacker){
      const t=this.teams[victim.team]
      if(!t||!this.settings.frontier)return
      const events=t.distress??=[]
      let a=events.find(e=>e.from===attacker.id)
      if(!a){
        if(events.length>=24)events.splice(events.reduce((i,q,j)=>q.end<events[i].end?j:i,0),1)
        a={from:attacker.id};events.push(a)
      }
      a.end=this.clock+7;a.id=victim.id;a.x=victim.x;a.y=victim.y
      a.r=victim.r;a.building=victim.kind==='building'
      if(victim.kind==='unit'&&victim.hp>0){victim.respondTo=attacker.id;victim.respondUntil=a.end;victim.scan=0}
    },
    localHelp(u){
      const now=this.clock,t=this.teams[u.team]
      if(!this.settings.frontier||!t.distress?.length||u.stance==='passive'||u.type==='engine'||!U[u.type].attack||u.relic||u.inside)return
      const range=this.stats(u).range+u.r,posted=u.stance==='stand'||u.guard
      let result,low=Infinity
      for(const a of t.distress){
        if(a.end<=now)continue
        const self=a.id===u.id||u.respondTo===a.from&&u.respondUntil>now
        if(!self&&u.type==='villager')continue
        const radius=(a.building?294:232)+a.r
        const d=dist2(u,a)
        if(!self&&d>radius*radius)continue
        const o=this.get(a.from)
        if(!o||o.inside)continue
        const wild=o.type==='boar'&&!o.claimed&&o.amount>0
        if(!wild&&(!(o.hp>0)||!this.hostile(u.team,o.team)))continue
        if(!this.visible(o,u.team)||this.settings.strategy&&u.avoided?.some(v=>v.id===o.id&&v.until>now))continue
        if(u.type==='ram'&&o.kind!=='building')continue
        const gap=distance(u,o)-o.r
        if(posted&&gap>range||K.sailing(o)&&!K.sailing(u)&&gap>range)continue
        if(!self&&gap>radius+280)continue
        const s=(self?-2000:0)+(a.building?-65:0)+gap+.22*Math.sqrt(d)
        if(s<low){low=s;result=o}
      }
      return result
    },
    // An adjacent attacker can be turned away without clearing a worker's
    // destination, cargo, harvest progress or queued construction sites.
    defendWork(u){
      if(!(u.respondUntil>this.clock)||u.stance==='passive'||u.job==='attack'||u.job==='walk'||
         u.job==='shelter'||u.job==='embark'||u.job==='deliver'||u.job==='inside'||u.job==='march')return false
      const foe=this.get(u.respondTo)
      if(!foe||!this.visible(foe,u.team)||distance(u,foe)>u.r+foe.r+this.stats(u).range)return false
      const boar=foe.type==='boar'&&!foe.claimed&&foe.amount>0
      if(!boar&&(!(foe.hp>0)||!this.hostile(u.team,foe.team)))return false
      if(u.cool<=0){
        if(boar){
          this.takeGame(foe,u);u.action=.32;u.facing=foe.x<u.x?-1:1;u.cool=this.stats(u).period
        }else this.damage(u,foe)
      }
      return true
    },
    // A normal walking order is deliberately not interrupted. A defensive
    // rescue starts at the assigned post and ends there, even after a chase.
    rescue(u){
      if(u.type==='villager'||u.type==='ram'||u.type==='engine'||u.guard||u.stance==='stand'||u.stance==='passive'||
        !U[u.type]?.attack||u.inside||u.breach||u.after?.length||u.job!=='idle'&&!(u.duty&&u.job==='march'))return false
      if(!this.teams[u.team].distress?.length&&!u.rescue)return false
      if(!u.rescue&&u.scan>0)return false
      const a=u.rescue
      let foe=a&&this.get(a.foe)
      if(!a||u.scan<=0||!foe||foe.hp<=0||foe.claimed){
        foe=this.localHelp(u)
        if(!foe&&a){
          const arrived=dist2(u,a)<(u.r+14)**2
          if(!arrived&&this.clock<a.returnBy&&!u.duty){
            u.focus=0
            if(this.approach(u,a,u.r+10)===0)return true
          }
          this.clearPath(u);delete u.rescue;u.focus=0;u.scan=0
          return false
        }
        if(!foe)return false
        u.scan=.21+(u.id%4)*.025
        u.rescue??={x:u.x,y:u.y}
        if(foe.id!==u.rescue.foe)this.clearPath(u)
        u.rescue.foe=foe.id;u.rescue.returnBy=this.clock+12
      }
      if(!foe||!this.visible(foe,u.team)||!K.wild(foe.type)&&!this.hostile(u.team,foe.team)){
        u.scan=0;return true
      }
      if(u.stance==='defensive'&&dist2(foe,u.rescue)>(410+foe.r+this.stats(u).range)**2){
        delete u.rescue;u.focus=0;this.clearPath(u);return false
      }
      u.focus=foe.id
      const reach=this.stats(u).range+u.r+foe.r
      if(distance(u,foe)<=reach){
        if(u.cool<=0){
          if(foe.type==='boar'){this.takeGame(foe,u);u.action=.32;u.cool=this.stats(u).period}
          else this.damage(u,foe)
        }
      }else if(this.approach(u,foe,reach)<0){
        if(this.settings.strategy)this.avoidTarget(u,foe)
        u.focus=0;delete u.rescue;this.clearPath(u)
        return false
      }
      return true
    }
  })
})(globalThis.KF)
