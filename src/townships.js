'use strict'
// Work districts and doorstep paths. Paths are a derived index, not extra
// buildings. They are rebuilt from the actual lots after loading or demolition.
;((K)=>{
  const {buildings,grid,project,tileAt,tileCentre,dist2,STEP}=K
  const radius=680,woodPerSecond=2.2
  const eligible=b=>!K.isStroke(b.type)&&!['farm','trestle','dock'].includes(b.type)
  const directions=[[0,1],[1,0],[0,-1],[-1,0]]
  K.careRadius=radius
  Object.assign(K.Game.prototype,{
    scheduleCare(u,post=u){
      const point={x:post.x,y:post.y}
      delete u.after
      if(u.carry){
        this.setJob(u,'deliver')
        u.afterDeposit={job:'care',target:0,order:point}
        return
      }
      this.setJob(u,'care')
      u.order=point
    },
    repairWork(u,b,max){
      const t=this.teams[u.team]
      if(t.resources.wood<(u.mending?10:0)+STEP*woodPerSecond)return false
      b.hp=Math.min(max,b.hp+STEP*(t.learned.includes('masonry')?50:25))
      t.resources.wood-=STEP*woodPerSecond
      return true
    },
    // Automatic workers always stay assigned to the original district. A
    // blocked target is skipped for a while, not retried on every frame.
    maintain(u){
      const t=this.teams[u.team],home=u.order
      const valid=b=>b?.kind==='building'&&b.team===u.team&&b.hp>0&&b.done&&
        b.hp<this.stats(b).max&&K.edge(b,home)<=radius&&(u.blocked?.[b.id]||0)<=this.clock&&
        (b.lastHit??-99)+5<this.clock
      let target=this.get(u.target)
      if(!valid(target)||t.resources.wood<STEP*woodPerSecond){
        if(u.target){u.target=0;this.clearPath(u);u.timer=0}
        u.timer=Math.max(0,u.timer-STEP)
        if(!u.timer&&t.resources.wood>=STEP*woodPerSecond){
          u.timer=1.35+(u.id%5)*.08
          let best=Infinity
          target=null
          for(const b of this.structures){
            if(!valid(b))continue
            const assigned=this.units.some(a=>a!==u&&a.hp>0&&a.target===b.id&&(a.job==='care'||a.job==='repair'))
            if(assigned)continue
            const score=K.edge(b,u)+430*b.hp/this.stats(b).max
            if(score<best){best=score;target=b}
          }
          if(target){u.target=target.id;this.clearPath(u)}
        }
        if(!u.target){
          if(dist2(home,u)>54**2&&(u.path.length||u.repath<=0)&&this.approach(u,home,34)<0)u.repath=2
          return
        }
      }
      const approach=this.approach(u,target,this.serviceRadius(target))
      if(approach<0){
        u.blocked??={};u.blocked[target.id]=this.clock+20
        u.target=0;u.timer=0;this.clearPath(u)
      }else if(approach){
        u.working=true;u.facing=target.x<u.x?-1:1
        this.repairWork(u,target,this.stats(target).max)
      }
    },
    entrances(){
      if(this.doorsteps)return this.doorsteps
      const result=this.doorsteps={paths:new Map(),tiles:new Set()}
      if(!this.settings.frontier||!this.roads?.size)return result
      const lots=new Set()
      for(const b of this.structures){
        if(b.hp<=0||buildings[b.type].track)continue
        const {u,v}=grid(b),n=buildings[b.type].tiles
        for(let i=.5;i<n;i++)for(let j=.5;j<n;j++)lots.add(tileAt(project(u-n/2+i,v-n/2+j)))
      }
      const free=p=>!this.terrain.wet(p.x,p.y,14)&&!lots.has(tileAt(p))&&
        !this.nodes.some(n=>n.amount>0&&!K.beast(n)&&Math.abs(n.x-p.x)<n.r+14&&dist2(n,p)<(n.r+14)**2)&&
        !this.posts.some(n=>dist2(n,p)<(n.r+14)**2)&&
        !this.decor.some(n=>n.solid&&dist2(n,p)<(n.w*.35+14)**2)
      // Prefer the two front facades when distances tie. At most two
      // additional ground tiles between the road and a doorway are covered.
      for(const b of this.structures){
        if(b.hp<=0||!b.done||!eligible(b))continue
        const {u,v}=grid(b),half=buildings[b.type].tiles/2
        let best
        for(const [du,dv] of directions){
          const door=project(u+du*half,v+dv*half)
          for(const offset of Number.isInteger(half)?[-.5,.5]:[0]){
            const steps=[]
            for(let k=0;k<=2;k++){
              const p=project(u+du*(half+.5+k)+dv*offset,v+dv*(half+.5+k)+du*offset)
              const key=tileAt(p),road=this.roads.get(key)
              if(lots.has(key))break
              if(!road){steps.push(key);continue}
              if(road.hp>0&&road.team===b.team&&road.done&&(!best||k<best.steps.length)&&steps.every(a=>free(tileCentre(a)))){
                best={door,road:road.id,end:{x:road.x,y:road.y},steps}
              }
              break
            }
          }
        }
        if(!best)continue
        result.paths.set(b.id,best)
        for(const key of best.steps)result.tiles.add(key)
      }
      return result
    }
  })
})(globalThis.KF)
