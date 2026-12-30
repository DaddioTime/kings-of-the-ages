'use strict'
;((K)=>{
  const {STEP,ASPECT,buildings,nearest,dist,random}=K
  const crop=420,seedCost=45,boarSight=136
  const wild=type=>type==='deer'||type==='boar'
  Object.assign(K.Game.prototype,{
    newFauna(){
      const rng=random(this.seed^0x64d7),missing=[]
      const clear=(p,gap)=>this.terrain.inside(p.x,p.y,45)&&this.nav.free(p.x,p.y)&&
        !this.homes.some(c=>dist(c,p)<gap)&&!this.nodes.some(n=>dist(n,p)<n.r+24)&&!this.posts.some(b=>dist(b,p)<120)
      const place=(type,{x,y})=>{
        const boar=type==='boar'
        this.nodes.push(this.create({kind:'node',team:-1,type,x,y,w:boar?59:48,r:boar?18:14,amount:boar?325:175,flip:rng()>.5,
          den:{x,y},alert:0,claimed:false}))
      }
      for(const [team,h] of this.homes.entries()){
        const pack={}
        for(const type of ['deer','deer','deer','boar','boar']){
          const isBoar=type==='boar',before=this.nodes.length
          // In a crowded valley a forest can occupy most of the hunting
          // circle. Sweep the remaining arcs on concentric rings if random
          // sampling alone misses the available clearings.
          for(let i=0;i<1124;i++){
            const sweep=i-100
            const clustered=this.settings.frontier&&pack[type]!==undefined&&i<36
            const a=clustered?pack[type]+(rng()-.5)*.44:sweep<0?rng()*Math.PI*2:Math.PI*2*((sweep%128)+Math.floor(sweep/128)*.381966)/128
            const r=this.settings.reigns?K.pastureEdge+(isBoar?125:12)+(sweep<0?rng()*118:Math.floor(sweep/128)*63):
              sweep<0?(isBoar?495:315)+rng()*(isBoar?130:90):
              (isBoar?470:294)+Math.floor(sweep/128)*(isBoar?22:16)
            const x=h.x+K.cos(a)*r,y=h.y+K.sin(a)*r*ASPECT,p={x,y}
            if(!clear(p,this.settings.reigns?K.pastureEdge:isBoar?445:290))continue
            pack[type]??=a
            place(type,p);break
          }
          if(this.settings.edition>=101&&this.nodes.length===before)missing.push({team,h,type})
        }
      }
      // Never displace another village's herd or advance its random stream.
      // In a narrow valley the only clearing may lie beyond the last arc.
      // Stay on connected land and leave tiny islands empty if necessary.
      const full=new Set()
      const clearing=p=>clear(p,K.pastureEdge)&&!this.terrain.wet(p.x,p.y,18)
      for(const {team,h,type} of missing){
        if(full.has(team))continue
        const worker=this.units.find(u=>u.team===team&&u.type==='villager')
        if(!worker)continue
        let site
        if(type==='boar'){
          // Avoid putting several additional wild boars on a single path.
          const boars=this.nodes.filter(n=>n.type==='boar')
          for(const gap of [2*boarSight,boarSight]){
            site=this.nav.reachableSite(worker,h,p=>clearing(p)&&boars.every(b=>dist(p,b)>=gap))
            if(site)break
          }
        }
        site??=this.nav.reachableSite(worker,h,clearing)
        if(site)place(type,site)
        else full.add(team)
      }
    },
    wildlifeStep(){
      // Use a fixed interval, including flight delays and resting times.
      if(this.settings.frontier)this.flockStep()
      for(const animal of this.fauna){
        if(animal.amount<=0||animal.claimed)continue
        const boar=animal.type==='boar',h=animal.den
        const hunter=nearest(this.units,animal,u=>u.hp>0&&!K.units[u.type].vehicle,boar?boarSight:126)
        const home=dist(animal,h)>(boar?218:175)
        let target=home?h:null,speed=23
        if(hunter&&dist(hunter,h)<280){
          const d=dist(hunter,animal)
          if(hunter.job==='gather'&&hunter.target===animal.id&&d<=36){this.takeGame(animal,hunter);continue}
          if(boar&&!home){
            target=hunter;speed=52
            if(d<31&&this.clock>=animal.alert){
              hunter.hp-=4;hunter.hit=.18;hunter.lastHit=this.clock
              this.raiseAlarm(hunter,animal)
              // Leave a dangerous gathering spot rather than returning
              // there after each delivery. Ordered hunts still take priority.
              if(this.settings.housing&&hunter.job==='gather'&&hunter.type==='villager'&&!wild(this.get(hunter.target)?.type)){
                hunter.blocked??={}
                hunter.blocked[hunter.target]=this.clock+75
                if(hunter.carry)this.setJob(hunter,'deliver')
                else if(hunter.after?.length)this.setJob(hunter,'idle')
                else this.seek(hunter)
              }
              animal.alert=this.clock+2.2
              if(!animal.snorted||this.clock-animal.snorted>12){
                animal.snorted=this.clock;this.tell(hunter.team,K.t('Ein Wildschwein verteidigt sein Revier.'),'boar',animal)
              }
            }
          }else if(!boar&&!home){
            if(this.clock>=animal.alert){animal.alert=this.clock+5;animal.runUntil=this.clock+1.75}
            if(animal.runUntil>this.clock){
              target={x:2*animal.x-hunter.x,y:2*animal.y-hunter.y};speed=60
            }
          }
        }else if(!target){
          if(this.settings.frontier){
            const neighbour=boar?null:nearest(this.fauna,animal,n=>n!==animal&&n.type==='deer'&&!n.claimed&&n.amount>0&&n.runUntil>this.clock,108)
            if(neighbour){
              animal.runUntil=Math.max(animal.runUntil||0,neighbour.runUntil)
              target={x:animal.x+(neighbour.flip?-44:44),y:animal.y};speed=49
            }else{
              if(K.restingAnimal(animal,this.clock))continue
              target=this.grazingSpot(animal,h,this.fauna);speed=8
            }
          }else{
            const angle=Math.floor((this.clock+animal.id)/7)*2.4+animal.id
            target={x:h.x+28*K.cos(angle),y:h.y+19*K.sin(angle)}
            speed=8
          }
        }
        if(!target)continue
        const d=dist(animal,target)
        if(d<3||boar&&target===hunter&&d<26)continue
        const f=Math.min(1,speed*STEP*5/d)
        const x=animal.x+f*(target.x-animal.x),y=animal.y+f*(target.y-animal.y)
        if(this.nav.free(x,y)&&!this.terrain.wet(x,y,5)){
          animal.flip=x<animal.x;animal.x=x;animal.y=y
        }
      }
    },
    sow(field,manual=true){
      if(!field?.done||field.hp<=0||field.type!=='farm'||field.amount>0)return K.t('Der Acker braucht noch keine Saat.')
      const id=field.team,t=this.teams[id]
      if(!this.has(id,'mill'))return K.t('Zum Bestellen brauchst du eine Mühle.')
      if(t.resources.wood<seedCost)return K.reason('Für die Aussaat fehlen {0} Holz.',Math.ceil(seedCost-t.resources.wood))
      t.resources.wood-=seedCost;field.amount=this.cropYield(id)
      if(this.settings.frontier)field.sown=this.clock
      if(manual)this.tell(id,K.msg('Acker für {0} Holz neu bestellt.',seedCost),'field',field)
      const u=this.get(field.lastFarmer)
      if(u?.team===id&&u.type==='villager'&&['idle','awaitSeed'].includes(u.job)&&!this.farmer(field))this.harvest(u,field)
      this.begin()
      return ''
    },
    tendFarms(){
      for(const b of this.structures){
        if(b.type!=='farm'||!b.done||b.amount>0||b.hp<=0)continue
        const t=this.teams[b.team]
        if(t.autoSeed||!this.humans.includes(t.id))this.sow(b,false)
      }
    },
    // Multiple prerequisite sets, one per route. A type only counts once.
    routesFor(age){
      const a=K.ages[age]
      if(!a?.requires)return []
      if(a.count){
        return a.requires.flatMap((k,i)=>a.requires.slice(i+1).map(other=>[k,other]))
      }
      return a.paths||[a.requires]
    },
    missingRoutes(id,age=this.teams[id].age+1){
      return this.routesFor(age).map(keys=>keys.filter(k=>!this.has(id,k)))
    },
    ageNeeds(id){
      const age=this.teams[id].age+1
      if(age>this.maxAge)return K.t('Höchstes Zeitalter erreicht.')
      const paths=this.missingRoutes(id,age)
      if(paths.some(path=>!path.length))return ''
      if(age===2)return K.reason('Baue zwei verschiedene Gebäude aus dieser Auswahl – {0}.',K.list(K.ages[2].requires.map(k=>buildings[k].name)))
      return K.reason('Es fehlt noch {0}.',K.list(paths.map(path=>K.list(path.map(k=>buildings[k].name),'und')),'oder'))
    }
  })
  Object.assign(K,{wild,crop,seedCost})
})(globalThis.KF)
