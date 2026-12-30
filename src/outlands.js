'use strict'
// A landmark is a stop on a journey, never a new obstacle to pathfinding.
// Names and rewards are taken from this catalogue even in imported matches.
;((K)=>{
  const {dist2,random,ASPECT}=K
  const places={
    abbeyRuin:{name:'Überwucherte Abtei',story:'Im Kreuzgang liegt alter Bauschmuck.',key:'stone',amount:35,w:148},
    emptyVillage:{name:'Verlassenes Dorf',story:'Die Mühle birgt noch trockenes Bauholz.',key:'wood',amount:45,w:173},
    ivyTower:{name:'Efeuturm',story:'Im Schutt des Turms liegen behauene Steine.',key:'stone',amount:35,w:122},
    oldFarm:{name:'Verlassener Hof',story:'Im Kornspeicher sind Vorräte geblieben.',key:'food',amount:45,w:160},
    wellVillage:{name:'Brunnendorf',story:'Die Marktleute laden zum Handel ein.',key:'gold',amount:20,w:167},
    neutralInn:{name:'Freier Markt',story:'Im Gasthof warten Händler auf neue Routen.',key:'gold',amount:20,w:156}
  }
  K.placesOfInterest=places
  K.hasVisited=(p,team)=>!!(p.visited&(1<<team))
  K.validateOutlands=(s,fail)=>{
    const list=s.valley?.landmarks
    if(!s.settings.discoveries){fail(list===undefined);return}
    const {W,H}=K.dimensions(s.settings)
    fail(Array.isArray(list)&&list.length<=32)
    for(const p of list){
      fail(p?.kind==='landmark'&&p.team===-1&&Object.hasOwn(places,p.type)&&Number.isInteger(p.visited)&&p.visited>=0&&
        p.visited<(1<<s.teams.length)&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>0&&p.x<W&&p.y>0&&p.y<H)
      if(p.post)fail(s.posts.some(o=>o.id===p.post&&o.x===p.x&&o.y===p.y))
    }
  }
  Object.assign(K.Game.prototype,{
    chartLand(){
      const list=this.valley.landmarks=[],rng=random(this.seed^0xfa817b)
      const add=(type,p,post=0)=>list.push({kind:'landmark',team:-1,type,x:p.x,y:p.y,visited:0,post})
      for(const [i,post] of this.posts.entries())add(i%2?'neutralInn':'wellVillage',post,post.id)
      const monuments=['abbeyRuin','emptyVillage','ivyTower','oldFarm']
      const amount=Math.min(16,Math.max(this.homes.length,Math.round(this.terrain.scale*4)))
      const scouts=this.teams.map(t=>this.people(t.id).find(u=>!K.sailing(u))).filter(Boolean)
      // On compact islands the regular outer ring falls in the sea. Look for
      // small clearings on the same island, beyond the starting plots.
      if(this.terrain.regions&&this.terrain.scale<=1.5){
        let count=0
        for(const region of this.terrain.regions){
          const start=scouts.find(u=>region.team.includes(u.team))
          if(!start)continue
          for(let k=0;k<2;k++){
            for(let n=0;n<160;n++){
              const f=.86-.065*(n%5),a=n*2.3999632+this.seed%31
              const p={x:region.x+region.rx*f*K.cos(a),y:region.y+region.ry*f*K.sin(a)}
              if(!this.terrain.inside(p.x,p.y,60)||this.terrain.wet(p.x,p.y,32)||!this.nav.free(p.x,p.y,start.team)||
                this.homes.some(o=>dist2(o,p)<310**2)||list.some(o=>dist2(o,p)<165**2)||
                this.relics.some(o=>dist2(o,p)<112**2)||this.nodes.some(o=>dist2(o,p)<(o.r+37)**2)||
                this.decor.some(o=>o.solid&&dist2(o,p)<(o.w*.4+44)**2)||!this.nav.route(start,p,84).length)continue
              add(monuments[count++%4],p)
              list.at(-1).compact=true;break
            }
          }
        }
        if(count>=2)return
      }
      for(let i=0;i<amount;i++){
        let attempts=0
        for(let n=0;n<360;n++){
          const side=(this.seed+i)%this.homes.length,h=this.homes[side]
          const a=rng()*Math.PI*2,r=650+rng()*Math.max(320,this.W/5)
          const p=n<100?{x:h.x+r*K.cos(a),y:h.y+r*ASPECT*K.sin(a)}:
            {x:110+rng()*(this.W-220),y:90+rng()*(this.H-180)}
          if(!this.terrain.inside(p.x,p.y,108)||this.terrain.wet(p.x,p.y,75)||!this.nav.free(p.x,p.y,side))continue
          if(list.some(o=>dist2(o,p)<(n>250?240:465)**2)||this.homes.some(o=>dist2(o,p)<(n>250?395:565)**2)||
            this.relics.some(o=>dist2(o,p)<230**2)||this.valley.hill&&dist2(this.valley.hill,p)<225**2||this.valley.sanctuaries?.some(o=>dist2(o,p)<200**2)||
            this.structures.some(o=>K.edge(o,p)<130)||this.decor.some(o=>o.solid&&dist2(o,p)<(o.w*.48+84)**2)||
            this.nodes.some(o=>Math.abs(o.x-p.x)<o.r+76&&dist2(o,p)<(o.r+76)**2))continue
          const start=K.nearest(scouts,p,()=>true)
          if(!start||!this.nav.route(start,p,84).length){if(++attempts>=7)break;continue}
          add(monuments[i%4],p);break
        }
      }
    },
    landmark(post){
      return this.valley?.landmarks?.find(s=>s.post===post.id)
    },
    discoverPlaces(){
      const list=this.valley?.landmarks
      if(!list?.length)return
      for(const p of list){
        for(const u of this.units){
          if(K.hasVisited(p,u.team)||u.hp<=0||u.inside||K.sailing(u)||Math.abs(u.x-p.x)>118||dist2(u,p)>118**2)continue
          const t=this.teams[u.team]
          if(t.out||!this.visible(p,u.team))continue
          const spec=places[p.type]
          p.visited|=1<<u.team
          this.credit(t,spec.key,spec.amount)
          if(this.humans.includes(u.team)){
            this.tell(u.team,p.post?
              K.msg('{0} entdeckt · +{1} {2} · Freier Handel',spec.name,spec.amount,K.names[spec.key]):
              K.msg('{0} entdeckt · +{1} {2}',spec.name,spec.amount,K.names[spec.key]),p.type,p)
            this.event('deposit',p,{team:u.team,key:spec.key,amount:spec.amount})
          }
        }
      }
    },
    mappedPlaces(id=this.me){
      return (this.valley?.landmarks||[]).filter(p=>K.hasVisited(p,id)||this.visible(p,id))
    }
  })
})(globalThis.KF)
