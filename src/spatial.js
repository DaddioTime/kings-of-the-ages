'use strict'
;((K)=>{
  const {dist2,dist,ASPECT}=K
  // Rebuild buckets once per step. The extra margin covers movement since
  // indexing and keeps neighbouring buckets reachable at cell boundaries.
  const stride=128,cell=112,dy=cell*ASPECT
  class Vicinity{
    constructor(){
      this.rows=[]
      this.used=[]
    }
    reset(units){
      for(const i of this.used)this.rows[i].length=0
      this.used.length=0
      this.converted=false
      this.units=units
      for(let i=0;i<units.length;i++){
        const p=units[i],index=Math.floor(p.y/dy)*stride+Math.floor(p.x/cell)
        const bucket=this.rows[index]??=[]
        if(!bucket.length){this.used.push(index);bucket.team=p.team}
        else if(bucket.team!==p.team)bucket.team=-1
        bucket.push(i)
      }
    }
    each(p,range,fn,after=-1,exclude=null){
      const r=range+16
      const x0=Math.max(0,Math.floor((p.x-r)/cell)),x1=Math.floor((p.x+r)/cell)
      const y0=Math.max(0,Math.floor((p.y-r*ASPECT)/dy)),y1=Math.floor((p.y+r*ASPECT)/dy)
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const bucket=this.rows[y*stride+x]
        // Most buckets behind the front line contain only our own units.
        // Keep the original index order for target ties and collision pairs.
        if(!bucket?.length||bucket[bucket.length-1]<=after||bucket.team===exclude&&!this.converted)continue
        for(let j=0;j<bucket.length;j++){
          const i=bucket[j]
          if(i>after)fn(this.units[i])
        }
      }
    }
  }
  Object.assign(K.Game.prototype,{
    prepareTraffic(){
      const large=this.units.length>=(this.settings.marches?64:135)
      if(large){
        this.localUnits??=new Vicinity()
        this.localUnits.reset(this.units)
        this.localStructures??=new Vicinity()
        this.localStructures.reset(this.structures)
        this.guides=this.teams.map(()=>[])
        this.nav.work=0
        this.oldest=0
        for(const u of this.units){
          this.oldest=Math.max(this.oldest,u.routeWait||0)
          if(!u.order||u.shortLeg||u.path.length<2||u.revision!==this.nav.revision||K.sailing(u))continue
          const guides=this.guides[u.team]
          if(guides.length>=32||guides.some(v=>dist2(u,v.from)<80**2))continue
          guides.push({from:u,goal:u.order,points:u.path.slice(0,-1),revision:u.revision})
        }
      }else{
        this.guides=null
        this.localUnits=null
        this.localStructures=null
      }
      this.gatePace=this.settings.marches&&this.units.length>=28?this.gateTraffic():null
    },
    // Leave room for the front of a company to clear the arch. Compute
    // priority from the positions at the start of this tick, not from
    // frame timing or the order in which actors happen to advance.
    gateTraffic(){
      const pace=this.gatePace||new Map(),near=[]
      pace.clear()
      for(const gate of this.structures){
        if(!gate.done||gate.hp<=0||gate.locked||!K.isGate(gate.type))continue
        near.length=0
        const collect=u=>{
          if(!u.order||!this.allied(u.team,gate.team)||K.sailing(u))return
          const d=dist2(u,gate)
          if(d<114*114)near.push({u,d})
        }
        if(this.localUnits)this.localUnits.each(gate,114,collect)
        else this.units.forEach(collect)
        if(near.length<5)continue
        near.sort((a,b)=>a.d-b.d||a.u.id-b.u.id)
        let ahead=0
        for(const {u,d} of near){
          if(d<=22*22){ahead++;continue}
          const dest=u.convoy||u.order
          // Ignore traffic on this side and people already leaving the gate.
          if((dest.x-gate.x)*(u.x-gate.x)+(dest.y-gate.y)*(u.y-gate.y)/(ASPECT*ASPECT)>=0)continue
          const room=Math.sqrt(d)-22-ahead*2.2
          if(ahead>=3&&room<24)pace.set(u,Math.min(pace.get(u)??1,Math.max(.12,room/24)))
          ahead++
        }
      }
      return pace
    },
    // Nearby travellers with similar destinations can share the first
    // *visible* leg. The exact destination, final path and order stay their
    // own. Never bypass a closed gate or use a different team's route.
    planJourney(u,target,reach){
      const nav=this.navFor(u)
      delete u.shortLeg
      const remaining=K.travelReach(reach)
      if(!this.guides||nav!==this.nav)return nav.route(u,target,remaining)
      // A work unit is an expanded grid cell. Counting them (instead of
      // milliseconds) keeps all replays deterministic across machines.
      const budget=()=>nav.work<26000||nav.work<39000&&(u.routeWait||0)>=Math.max(this.oldest,2)
      const wait=()=>{u.routeWait=(u.routeWait||0)+1;return null}
      const assault=this.settings.marches&&u.convoy&&reach>5&&target.kind==='building'&&u.job==='attack'
      if(assault||u.convoy&&reach<=5&&(target===u.order||target===u.transit?.[0])){
        const anchor=target===u.order?u.convoy:target
        if(dist2(u,anchor)>325**2&&dist2(u,target)>250**2){
          if(!assault&&nav.free(target.x,target.y,u.team)&&nav.clearLine(u,target)){
            delete u.routeWait
            return [{x:target.x,y:target.y}]
          }
          const leg=nav.convoyLeg(u,anchor)
          if(leg){
            delete u.routeWait;u.shortLeg=true
            return [leg]
          }
        }
      }
      if(reach>5||target!==u.order||dist2(u,target)<320**2){
        if(nav.work>=39000&&!budget())return wait()
        delete u.routeWait
        return nav.route(u,target,remaining)
      }
      const guides=this.guides[u.team]
      if(nav.free(target.x,target.y,u.team)&&nav.clearLine(u,target))return [{x:target.x,y:target.y}]
      const d=dist(u,target)
      for(const g of guides){
        if(g.revision!==nav.revision||dist2(target,g.goal)>430**2||dist2(u,g.from)>480**2)continue
        for(let i=g.points.length-1;i>=0;i--){
          const p=g.points[i]
          if(dist2(u,p)<75**2||dist(p,target)>d-48||!nav.clearLine(u,p))continue
          delete u.routeWait;u.shortLeg=true
          const dx=(u.id%7-3)*5,dy=(u.id%5-2)*4,q={x:p.x+dx,y:p.y+dy}
          return [nav.free(q.x,q.y,u.team)&&nav.clearLine(u,q)?q:p]
        }
      }
      if(!budget())return wait()
      delete u.routeWait
      const path=nav.route(u,target)
      if(path.length){
        const points=path.filter(p=>dist2(p,target)>160**2)
        if(points.length&&guides.length<54)guides.push({revision:nav.revision,goal:target,from:{x:u.x,y:u.y},points})
      }
      return path
    }
  })
})(globalThis.KF)
