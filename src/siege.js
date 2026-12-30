'use strict'
// The simulation owns flight time, aim and impacts. A renderer can disappear,
// rejoin mid-flight or switch language without resampling the trajectory.
;((K)=>{
  const {buildings:B,units:U,ASPECT,STEP,dist2,dist,distance,study}=K
  const register=(site,type,spec)=>{
    U[type]=spec
    B[site].train.push(type)
    if(!spec.ship&&!spec.civil)K.musterTypes.push(type)
  }
  K.addTroop=register
  K.addDesign('cannonTower',{name:'Kanonenturm',edition:98,age:4,cost:{stone:190,gold:105},time:49,hp:1220,armor:5,attack:70,period:3.6,range:302,
    tiles:1,w:81,fort:true,needs:'powder',desc:'Schwere Kugeln treffen Schiffe und dichte Gruppen. Feuert langsamer als ein Wachturm.'})
  register('workshop','onager',{name:'Onager',plural:'Onager',edition:98,age:3,cost:{wood:175,gold:120},time:31,hp:162,armor:2,
    speed:43,attack:61,period:4.7,range:256,r:19,h:79,vehicle:true,
    desc:'Schleudert Steine in Gruppen. Ein gezielter Bodenschuss kann eine Schneise in einen Wald schlagen.'})
  register('workshop','scorpion',{name:'Skorpion',plural:'Skorpione',edition:98,age:3,cost:{wood:90,gold:75},time:22,hp:108,armor:1,
    speed:55,attack:24,period:2.9,range:229,r:17,h:58,vehicle:true,
    desc:'Ein Bolzen durchdringt bis zu vier Gegner in einer Linie. Gebäude halten ihn auf.'})
  register('workshop','bombard',{name:'Feldkanone',plural:'Feldkanonen',edition:98,age:4,cost:{wood:205,gold:220},time:40,hp:172,armor:2,
    speed:40,attack:69,period:5.3,range:360,r:20,h:66,vehicle:true,needs:'powder',
    desc:'Mobile Kanone gegen Türme, Tore und Burgen. Verursacht dreifachen Gebäudeschaden.'})
  register('range','gunner',{name:'Handbüchsenschütze',plural:'Handbüchsenschützen',edition:98,age:4,cost:{food:60,gold:52},time:20,hp:76,armor:1,
    speed:73,attack:29,period:2.6,range:188,r:11,h:51,needs:'powder',
    desc:'Schiesst langsam und durchschlägt Rüstungen. Besonders wirksam gegen Fusstruppen.'})
  K.bows.add('gunner')
  study('university','ballistics','Ballistik',3,{wood:175,gold:130},
    'Fernkämpfer, Türme und Schiffe halten bei beweglichen Zielen vor. Ein Richtungswechsel kann den Schuss ablenken.','',{edition:98,icon:'scorpion'})
  study('university','powder','Schwarzpulver',4,{food:260,gold:180},
    'Schaltet Handbüchsenschützen, Feldkanonen, Kanonentürme und auf Seekarten Kanonengaleonen frei.','',{edition:98,icon:'bombard'})
  study('workshop','torsion','Torsionsfedern',4,{wood:190,gold:115},
    'Onager treffen im Umkreis von 77 statt 62 Schritten. Skorpione durchschlagen sechs statt vier Ziele.','',{edition:98,icon:'onager'})
  const heavy=type=>['bombard','cannonTower','galleon'].includes(type)
  const speedOf=k=>k==='onager'?370:k==='scorpion'?610:heavy(k)?670:k==='gunner'?950:560
  const point=p=>({x:p.x,y:p.y})
  const people=(g,id,o)=>!o.inside&&o.hp>0&&g.hostile(id,o.team)
  function lead(g,who,o,seconds){
    const next=o.path?.[0]
    if(!next)return point(o)
    const len=dist(o,next)
    if(!len)return point(o)
    // Only trained marksmen lead the target. They know its current
    // heading, never a hidden future waypoint.
    if(!g.learned(who.team,'ballistics'))return point(o)
    const ratio=Math.min(1,g.stats(o).speed*seconds/len)
    return {x:o.x+(next.x-o.x)*ratio,y:o.y+(next.y-o.y)*ratio}
  }
  function shoot(g,who,target,ground=false){
    const id=who.team,s=g.stats(who),type=who.type,team=g.teams[id],speed=speedOf(type)
    let aim=point(target)
    if(!ground&&target.kind==='unit'&&target.path?.length){
      for(let i=0;i<3;i++)aim=lead(g,who,target,dist(who,aim)/speed)
    }
    const cross=type==='scorpion',torsion=g.learned(id,'torsion')
    if(cross){
      const reach=(s.range+38)/Math.max(1,dist(who,aim))
      aim={x:K.clamp(who.x+(aim.x-who.x)*reach,0,g.W),y:K.clamp(who.y+(aim.y-who.y)*reach,0,g.H)}
    }
    const ticks=Math.max(2,Math.round(dist(who,aim)/speed/STEP))
    const radius=type==='onager'?(torsion?77:62):heavy(type)?35:0
    const q={...aim,start:point(who),by:who.id,type,power:s.attack,range:s.range,tick:g.tick,end:g.tick+ticks,
      radius,target:ground?0:target.id,ground,...(cross?{pierce:torsion?6:4,hits:[]}:{})}
    ;(team.salvos??=[]).push(q)
    who.cool=s.period
    if(who.kind==='unit'){who.facing=aim.x<who.x?-1:1;who.action=.32}
    g.combatTime=g.clock
    return true
  }
  // Each shaft advances by one fixed time step. A moving target can cross
  // the trajectory, but one bolt can never hit the same unit twice.
  function pierce(g,t,q,harm){
    const dx=q.x-q.start.x,dy=(q.y-q.start.y)/ASPECT,len=Math.hypot(dx,dy)||1
    const from=(g.tick-1-q.tick)*len/(q.end-q.tick),to=(g.tick-q.tick)*len/(q.end-q.tick)
    const hits=[]
    for(const list of [g.units,g.structures])for(const o of list){
      if(o.id===q.by||o.inside||o.hp<=0||q.hits.includes(o.id)||o.kind==='unit'&&!g.hostile(t.id,o.team)||
        o.kind==='building'&&(B[o.type].walkable||K.isGate(o.type)&&g.allied(o.team,t.id)&&!o.locked))continue
      const x=o.x-q.start.x,y=(o.y-q.start.y)/ASPECT,r=o.r+5
      const along=(dx*x+dy*y)/len
      if(along<from-r||along>to+r)continue
      const across=(dy*x-dx*y)/len
      if(Math.abs(across)>r)continue
      const front=along-Math.sqrt(r*r-across*across)
      if(front<=to&&along>=0)hits.push({o,front})
    }
    hits.sort((a,b)=>a.front-b.front||a.o.id-b.o.id)
    for(const {o} of hits){
      if(people(g,t.id,o))harm(o,(o.kind==='building'?.45:1)*(.83**q.hits.length))
      q.hits.push(o.id)
      if(o.kind==='building'||q.hits.length>=q.pierce)return true
    }
    return g.tick>=q.end
  }
  function impact(g,t,q){
    if(q.tick>=g.tick)return false
    const origin={...q.start,id:q.by,team:t.id,kind:B[q.type]?'building':'unit',type:q.type,r:(B[q.type]||U[q.type]).r}
    const harm=(o,factor)=>g.damage(origin,o,{power:q.power*factor,range:q.range})
    if(q.type==='scorpion')return pierce(g,t,q,harm)
    if(q.end>g.tick)return false
    if(q.radius){
      for(const list of [g.units,g.structures])for(const o of list){
        if(!people(g,t.id,o)||B[o.type]?.track)continue
        const gap=Math.max(0,distance(q,o)-o.r)
        if(gap>q.radius)continue
        harm(o,(1-.68*gap/q.radius)*(o.kind==='building'?(q.type==='bombard'||q.type==='galleon'?3:q.type==='onager'?1.2:1):1))
      }
      if(q.type==='onager'&&q.ground){
        // Resource depletion is the only operation that removes a tree.
        // Reuse its alerts, navigation revision and seasonal regrowth.
        for(const n of g.nodes)if(n.amount>0&&K.goods[n.type]==='wood'&&dist2(n,q)<(q.radius-5)**2){
          n.amount=0
          if(g.valley)g.scheduleSprout(n)
          g.doorsteps=null;g.checkClearing(n);g.event('empty',n,{type:n.type})
        }
      }
      g.event('impact',q,{team:t.id,type:q.type,radius:q.radius})
    }else{
      const o=g.get(q.target)
      if(o&&people(g,t.id,o)&&distance(q,o)<=o.r+4)harm(o,1)
    }
    return true
  }
  Object.assign(K.Game.prototype,{
    flight(who,o,s){
      if(!(this.settings.edition>=98)||s.range<=45||who.type==='engine')return false
      if(heavy(who.type)||who.type==='onager'||who.type==='scorpion'||who.type==='gunner'||o.kind==='unit'&&o.path?.length)
        return shoot(this,who,o)
      return false
    },
    resolveFlights(){
      for(const t of this.teams)if(t.salvos?.length){
        t.salvos=t.salvos.filter(q=>!impact(this,t,q))
        if(!t.salvos.length)delete t.salvos
      }
    },
    aimGround(u){
      const p=u.order
      if(!p||this.peaceLeft()||!this.charted(p,u.team)){this.setJob(u,'idle');return}
      const reach=this.stats(u).range
      if(dist2(u,p)>reach*reach){
        if(this.approach(u,p,reach)<0){
          this.tell(u.team,K.t('Kein Weg in Schussweite.'),'onager',p)
          this.setJob(u,'idle')
        }
        return
      }
      if(u.cool<=0){shoot(this,u,p,true);this.setJob(u,'idle')}
    }
  })
})(globalThis.KF)
