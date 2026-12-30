'use strict'
// The preview and the authoritative builder share one deterministic plan.
// A crooked wall may bend around a boulder. It must never skip a tile.
;((K)=>{
  const {grid,project,edge,dist2,buildings:B}=K
  const dirs=[[1,0],[0,1],[-1,0],[0,-1]]
  const xy=p=>{const {u,v}=grid(p);return [Math.round(u-.5),Math.round(v-.5)]}
  const point=(x,y)=>project(x+.5,y+.5)
  const key=(x,y)=>x+y*2048
  const square=(h,r)=>{
    const {u,v}=grid(h),a=Math.round(u)-r,b=Math.round(v)-r
    const steps=[]
    let x=a,y=b
    for(const [dx,dy] of dirs)for(let i=1;i<2*r;i++){
      steps.push(point(x,y));x+=dx;y+=dy
    }
    // End at the middle of the rear side. The automatic gate then falls
    // halfway along the front, rather than on an unusable corner.
    return steps.slice(r-1).concat(steps.slice(0,r-1))
  }
  // Prefer a straight segment near the middle. Diagonal zigzags still
  // accept a gate at the elbow just like ordinary fence runs.
  const gateIndex=path=>{
    const mid=Math.floor(path.length/2)
    for(let d=0;d<=3;d++)for(const i of [mid+d,mid-d]){
      const a=path[i-1],p=path[i],b=path[i+1]
      if(a&&b&&Math.abs(a.x+b.x-2*p.x)<.01&&Math.abs(a.y+b.y-2*p.y)<.01)return i
    }
    return mid
  }
  function detour(line,free,limit=64){
    const [sx,sy]=xy(line[0]),[ex,ey]=xy(line.at(-1))
    const range=(x,y)=>Math.abs(ex-x)+Math.abs(ey-y)
    const open=[{x:sx,y:sy,steps:1,g:0,f:0}],best=new Map([[key(sx,sy),0]])
    // The corridor is only four tiles on either side. A large obstacle
    // prompts a different stroke instead of silently pricing half a town.
    const width=Math.max(Math.abs(ex-sx),Math.abs(ey-sy))
    for(let count=0;open.length&&count<(limit>64?1920:480);count++){
      let i=0
      for(let j=1;j<open.length;j++)if(open[j].f<open[i].f)i=j
      const n=open.splice(i,1)[0]
      if(n.g!==best.get(key(n.x,n.y)))continue
      if(n.x===ex&&n.y===ey){
        const out=[]
        for(let p=n;p;p=p.prior)out.push(point(p.x,p.y))
        return out.reverse()
      }
      for(const [dx,dy] of dirs){
        const x=n.x+dx,y=n.y+dy,h=range(x,y)
        if(n.steps+1+h>Math.min(line.length+10,limit))continue
        const lateral=Math.abs((ex-sx)*(y-sy)-(ey-sy)*(x-sx))
        if(lateral>4*width)continue
        const k=key(x,y),g=n.g+100+Math.floor(lateral*12/width)
        if(g>=(best.get(k)??Infinity)||!free(x,y))continue
        best.set(k,g);open.push({x,y,g,f:g+h*100,steps:n.steps+1,prior:n})
      }
    }
    return null
  }
  // Cut the closed ring at a surviving tile, then replace each blocked
  // stretch including a one-tile shoulder. Don't intersect an earlier leg
  // or take a shortcut through the town centre. The last edge must close.
  function mend(path,h,fits,free,r){
    const start=path.findIndex((p,i)=>fits(p)&&fits(path.at(i-1))&&fits(path[(i+1)%path.length]))
    if(start<0)return
    const loop=path.slice(start).concat(path.slice(0,start+1))
    const reserved=new Set(path.map(p=>key(...xy(p))))
    const pivot=grid(h)
    const out=[loop[0]]
    let last=0,added=0
    while(last<loop.length-1){
      if(fits(loop[last+1])){out.push(loop[++last]);continue}
      let end=last+2
      while(end<loop.length&&!fits(loop[end]))end++
      if(end>=loop.length||end-last>16)return
      const destination=key(...xy(loop[end]))
      const around=detour(loop.slice(last,end+1),(x,y)=>{
        if(key(x,y)===destination)return true
        const d=Math.max(Math.abs(x+.5-pivot.u),Math.abs(y+.5-pivot.v))
        return d>=Math.max(3,r-4)&&d<=r+2&&!reserved.has(key(x,y))&&free(x,y)
      })
      if(!around)return
      for(const tile of around.slice(1)){
        out.push(tile);reserved.add(key(...xy(tile)))
      }
      added+=Math.max(0,around.length-1-end+last)
      if(added>14)return
      last=end
    }
    out.pop()
    return out
  }
  // One adjacency map serves construction, the renderer and the breach
  // indicators. Never infer a connection from two overlapping sprites.
  function ramparts(walls,owner){
    const cells=new Map()
    for(const b of walls)cells.set(key(...xy(b)),b)
    const around=new Map()
    for(const b of cells.values()){
      const [x,y]=xy(b)
      around.set(b,dirs.map(([dx,dy])=>cells.get(key(x+dx,y+dy))).filter(o=>o&&(o.team??owner)===(b.team??owner)))
    }
    // Two touching tips need a strip of solid raster cells. This only
    // concerns towers. Ordinary turns in a wall retain their breach when
    // the elbow is destroyed. Never bridge over a real gate in either lot.
    const corners=[]
    for(const b of cells.values()){
      if(b.type!=='tower')continue
      const [x,y]=xy(b)
      for(const dx of [-1,1])for(const dy of [-1,1]){
        const other=cells.get(key(x+dx,y+dy))
        if(!other||(b.team??owner)!==(other.team??owner)||K.isGate(other.type))continue
        if(other.type==='tower'&&dx<0)continue
        if(cells.has(key(x+dx,y))||cells.has(key(x,y+dy)))continue
        corners.push([b,other])
        around.get(b).push(other);around.get(other).push(b)
      }
    }
    return {cells,around,corners}
  }
  K.ramparts=ramparts
  // A one-tile tower can carry a curtain, but it must never become
  // convertible to a gate or get charged as a fresh piece of wall.
  K.fortTile=(g,b)=>K.isBarrier(b.type)||g.settings.shores&&b.type==='tower'
  // A wall has a much smaller footing than a tower or gate. Its outer
  // corners may touch the shallows. The centre must still stand on land,
  // and the entire diamond must keep the usual bridge clearance.
  const bridgeHead=(t,x,y)=>t.bridges.some(by=>Math.abs(y-by)<35&&Math.abs(x-t.riverX(by))<158)
  K.wallFooting=(t,p,corners=K.corners(p,1))=>{
    let water=t.wet(p.x,p.y,12)
    for(let i=0;i<4;i++){
      const a=corners[i],b=corners[(i+1)%4]
      const x=(a.x+b.x)/2,y=(a.y+b.y)/2
      if(bridgeHead(t,a.x,a.y)||bridgeHead(t,x,y))return 'bridge'
      if(t.wet(x,y))water=true
    }
    return water?'water':''
  }
  // Sample the actual coastline, including painted water. Stop at the
  // first bank, never at a tree, rock, ship or the far side of a bridge.
  // The solid link spans at most one horizontal lot, plus one sample.
  const rays=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]
  function bankLink(g,b,near,spans,limit=2*K.half+4){
    const t=g.terrain
    if(!t.naval&&!t.bridges.length&&!t.bank)return
    if(t.wet(b.x,b.y)||bridgeHead(t,b.x,b.y))return
    let end,best=Infinity
    for(const [dx,dy] of rays){
      // Do not double back across a neighbouring wall or gate.
      if(near&&dx*(near.x-b.x)+dy*(near.y-b.y)/K.ASPECT>1e-6)continue
      const step=dx&&dy?Math.SQRT1_2:1
      for(let d=4;d<=limit&&d<best;d+=4){
        const x=b.x+dx*d*step,y=b.y+dy*d*step*K.ASPECT
        if(!t.inside(x,y)||bridgeHead(t,x,y)||spans.some(s=>Math.abs(x-s.x)<s.span+6&&Math.abs(y-s.y)<32))break
        if(!t.wet(x,y))continue
        end={x,y,bank:true};best=d
        break
      }
    }
    return end
  }
  K.bankGap=(g,b,near,spans)=>bankLink(g,b,near,spans,4*K.half)
  // A tree just inland can consume the last legal tile while leaving a
  // path behind it. Find a short, paid continuation ON LAND. Do not turn
  // the forest into a dam or accept an unconnected end as a bank join.
  function finishBank(g,id,path,aim,free,limit,spans){
    const t=g.terrain
    // A nearer lot across a bridge would enclose its entrance and
    // leave the route into the courtyard open via the other bank.
    const sameReach=p=>!t.bridges.some(y=>(y-aim.y)*(y-p.y)<0&&Math.abs(aim.x-t.riverX(y))<320)&&
      !spans.some(s=>(s.y-aim.y)*(s.y-p.y)<0&&Math.abs(aim.x-s.x)<s.span+160)
    // Keep the stroke itself out of the search, but allow an existing
    // bend to serve as its continuation. Repeating a drag must not buy
    // a second, parallel run around the very same tree.
    const seen=new Set(path.map(K.tileAt)),occupied=new Set(seen)
    for(const b of g.structures)if(b.hp>0&&b.team===id&&K.fortTile(g,b))occupied.add(K.tileAt(b))
    const tip=path.at(-1),[x,y]=xy(tip)
    const queue=[{x,y,lot:tip,extra:[]}]
    let best,distance=Infinity
    for(let i=0;i<queue.length;i++){
      const item=queue[i],{lot,extra}=item
      if(best&&extra.length>best.length)break
      const adjacent=dirs.map(([dx,dy])=>point(item.x+dx,item.y+dy))
      const links=adjacent.filter(q=>occupied.has(K.tileAt(q))||extra.some(o=>K.tileAt(o)===K.tileAt(q)))
      if(links.length<2){
        const join=bankLink(g,lot,links[0],spans)
        if(join&&sameReach(join)&&g.charted(join,id)&&dist2(aim,join)<distance){
          best=extra;distance=dist2(aim,join)
        }
      }
      if(best||extra.length>=6||path.length+extra.length>=limit)continue
      for(const q of adjacent){
        const k=K.tileAt(q)
        if(seen.has(k))continue
        seen.add(k)
        const [x,y]=xy(q)
        if(free(x,y))queue.push({x,y,lot:q,extra:extra.concat(q)})
      }
    }
    return best
  }
  // A square ends in a point. Extend to the map boundary only if a
  // further row of complete tiles would violate the building setback.
  // Use identical points for the preview, collision raster and artwork.
  K.rimLinks=(g,b,neighbours=[],spans=[])=>{
    const out=[]
    if(!g.settings.shores||!K.fortTile(g,b))return out
    const {left,right,top,bottom}=g.terrain.box
    const {x,y}=b
    if(x-left<2*K.half+12)out.push({x:left,y})
    if(right-x<2*K.half+12)out.push({x:right,y})
    if(y-top<2*K.rise+12)out.push({x,y:top})
    if(bottom-y<2*K.rise+12)out.push({x,y:bottom})
    if(g.settings.bankWalls){
      // A tower touching a corner closes that corner, but leaves the
      // seaward face free. Count only shared sides, just as finishBank
      // does, even when the tower was added after the wall was built.
      const [u,v]=xy(b)
      let near
      for(const other of neighbours){
        const [i,j]=xy(other)
        if(Math.abs(i-u)+Math.abs(j-v)!==1)continue
        if(near)return out
        near=other
      }
      const bank=bankLink(g,b,near,spans)
      if(bank)out.push(bank)
    }
    return out
  }
  Object.assign(K.Game.prototype,{
    stonework(id){
      let changed=0
      for(const b of this.structures){
        if(b.hp<=0||b.team!==id||!['palisade','woodGate'].includes(b.type))continue
        // Do not turn a paid wooden site into a refundable stone site.
        // Its builders finish the original job at the original pace.
        if(!b.done)b.ashlar=true
        else b.type=b.type==='palisade'?'wall':'gate'
        changed++
      }
      if(changed){
        this.nav.rebuild()
        this.tell(id,K.t('Holzmauern und Holztore werden zu Stein.'),'wall',this.home(id))
      }
    },
    wallSurvey(id,tiles=[]){
      const built=this.structures.filter(o=>o.hp>0&&o.team===id&&K.fortTile(this,o))
      const {cells,around}=ramparts(built.concat(tiles),id)
      const contacts=[],open=[],holes=new Map(),ends=new Map(),rims=new Map()
      const spans=this.structures.filter(o=>o.hp>0&&o.type==='trestle')
      for(const [b,links] of around){
        const rim=K.rimLinks(this,b,links,spans)
        if(rim.length)rims.set(K.tileAt(b),rim)
        for(const p of rim)if(!p.bank||this.charted(p,id))contacts.push({b,trunk:p,border:true})
        if(links.length>=2)continue
        const near=links[0],wall=b.r?b:{...b,r:B[b.type].r}
        let trunk,score=Infinity
        this.nav.nearTrunks(b,n=>{
          if(n.amount<=0||!this.visible(n,id)||!K.forestContact(wall,n,near))return
          const d=dist2(b,n)
          if(d<score){score=d;trunk=n}
        })
        if(trunk)contacts.push({b,trunk})
        else if(!rim.length&&(b.type!=='tower'||near))ends.set(b,near)
      }
      // Check both aligned gaps and a missing elbow on a horizontal
      // stroke. Two sides of an intact corner are never a breach.
      const paired=new Set()
      for(const [b,near] of ends){
        const [x,y]=xy(b)
        for(const [dx,dy] of dirs){
          const k=key(x+dx,y+dy)
          if(cells.has(k))continue
          for(const [ex,ey] of dirs){
            const other=cells.get(key(x+dx+ex,y+dy+ey))
            if(!other||other===b||!ends.has(other))continue
            const elbow=dx!==ex||dy!==ey
            if(elbow){
              if(cells.has(key(x+ex,y+ey)))continue
              if(!b.wallRun||b.wallRun!==other.wallRun)continue
              // A horizontal (or vertical) stroke alternates direction.
              // Keep the missing piece on the same row as the last bend.
              if(near&&dist2(near,point(x+dx,y+dy))>3*K.tile*K.tile)continue
              if(paired.has(b)&&paired.has(other))continue
            }
            const p=point(x+dx,y+dy)
            if(!this.charted(p,id))continue
            if(!holes.has(k))holes.set(k,{...p,b,other})
            paired.add(b);paired.add(other)
          }
        }
      }
      for(const b of ends.keys())if(!paired.has(b))open.push(b)
      return {contacts,open,gaps:[...holes.values()],around,rims}
    },
    checkClearing(n){
      // A clearing farther down the wood line can open a route while the
      // first trunk still touches the wall. Compare the two actual grids.
      const checks=new Map()
      for(const [key,trees] of this.nav.contacts){
        const b=this.get(key)
        if(!b||!this.humans.includes(b.team)||dist2(b,n)>320**2||!this.visible(n,b.team))continue
        if(!checks.has(b.team))checks.set(b.team,{around:this.wallSurvey(b.team).around,direct:[],closed:[]})
        const check=checks.get(b.team)
        if(trees.includes(n))check.direct.push(b)
        if(!this.nav.bypass(b,check.around).length)check.closed.push(b)
      }
      this.nav.resources()
      for(const [id,{around,direct,closed}] of checks){
        const exposed=direct.find(b=>!this.nav.contacts.has(b.id))
        const at=exposed||closed.find(b=>this.nav.bypass(b,around).length)
        if(this.settings.edition>=97)for(const b of new Set([...direct,...closed]))if(this.nav.bypass(b,around).length)this.noteBreach(b,n)
        if(at)this.tell(id,exposed?K.t('Mauerende freigelegt · Anschluss prüfen'):K.t('Neuer Durchgang am Waldrand · Mauer prüfen'),'wall',{x:at.x,y:at.y})
      }
    },
    fortLine(id,type,start,end,ring){
      const memo=new Map()
      const towers=new Set()
      if(this.settings.shores)for(const t of this.structures){
        if(t.type==='tower'&&t.hp>0&&t.team===id)towers.add(key(...xy(t)))
      }
      const free=(x,y)=>{
        const k=key(x,y)
        if(!memo.has(k)){
          const p=point(x,y)
          memo.set(k,towers.has(k)||!!this.barrierAt(id,p)||!this.canBuild(id,type,p,true))
        }
        return memo.get(k)
      }
      const fits=p=>free(...xy(p))
      if(ring){
        const h=K.nearest(this.list(id,'hall',true),end)
        if(!h)return {path:[],error:K.t('Ein Dorfwall braucht ein fertiges Zentrum.')}
        const {u,v}=grid(h),p=grid(end),d=Math.max(Math.abs(u-p.u),Math.abs(v-p.v))
        const requested=d<3?9:K.clamp(Math.round(d+.5),5,13)
        const variants=[]
        for(const delta of [0,1,-1,2,-2]){
          const r=requested+delta
          if(r<5||r>13)continue
          const path=square(h,r)
          if(path.every(fits))return {path,ring:true,adjusted:!!delta}
          variants.push({path,r})
        }
        for(const variant of variants){
          const path=mend(variant.path,h,fits,free,variant.r)
          if(path)return {path,ring:true,adjusted:true}
        }
        return {path:variants[0].path,ring:true}
      }
      const limit=this.settings.marches?192:64
      // Resolve ties in the stepped line from land towards the water,
      // even when the player begins the stroke in the river.
      const water=p=>this.charted(p,id)&&K.wallFooting(this.terrain,K.snap(type,p))==='water'
      const fromBank=this.settings.bankWalls&&water(start)&&!water(end)
      const path=fromBank?K.wallLine(end,start,limit).reverse():K.wallLine(start,end,limit)
      if(path.length<2||path.length>limit||path.every(fits))return {path}
      // A drag against the map frame often snaps beyond the last lot.
      // Trim that overhang. Every remaining lot still has to be charted.
      const natural=p=>{
        if(this.settings.shores&&K.corners(p,1).some(q=>!this.terrain.inside(q.x,q.y,12)))return true
        if(!this.charted(p,id))return false
        if(this.settings.bankWalls&&K.wallFooting(this.terrain,p)==='water')return true
        return this.nodes.some(n=>n.amount>0&&!K.beast(n)&&
          Math.abs(n.x-p.x)<99&&edge({...p,r:B[type].r},n)<n.r+4)
      }
      let attached=false
      const banks=new Map()
      const spans=this.settings.bankWalls?this.structures.filter(o=>o.hp>0&&o.type==='trestle'):[]
      for(const first of [true,false]){
        while(path.length>1){
          const p=first?path[0]:path.at(-1)
          if(fits(p)||!natural(p))break
          if(this.settings.bankWalls){
            if(K.wallFooting(this.terrain,p)==='water'){
              banks.set(first,{aim:p,required:true})
            }else if(!banks.has(first)&&this.terrain.inside(p.x,p.y,12)){
              // A player may aim at the last tree instead of the water
              // behind it. Try to reach the bank with ordinary paid lots,
              // retaining the forest join if there is no legal way around.
              const shore=bankLink(this,p,null,spans,4*K.half)
              if(shore&&this.charted(shore,id))banks.set(first,{aim:shore,required:false})
            }
          }
          first?path.shift():path.pop()
          attached=true
        }
      }
      if(!fits(path[0])||!fits(path.at(-1)))return {path,attached}
      let result=path.every(fits)?path:detour(path,free,limit)
      // A small pocket on the far side of a trunk can hold a wall but
      // have no legal neighbour on the land side. Start the final bend
      // before the trunk instead of forcing a visit to that isolated lot.
      if(!result&&banks.size){
        const leg=path.slice()
        for(const first of banks.keys()){
          if(first)leg.reverse()
          let trim=0
          for(let i=1;i<leg.length&&i<=5;i++)if(!fits(leg.at(-i))){
            if(!natural(leg.at(-i)))break
            trim=i
          }
          leg.length-=trim
          if(first)leg.reverse()
        }
        if(leg.every(fits))result=leg
      }
      if(!result)return {path,attached}
      let adjusted=result!==path
      for(const [first,{aim,required}] of banks){
        if(first)result.reverse()
        // At a tight bend the last free tile can be a dead end. Try
        // turning up to two lots earlier, keeping the original anchor.
        let extra
        for(let back=0;back<=2&&back<result.length;back++){
          const leg=back?result.slice(0,-back):result
          extra=finishBank(this,id,leg,aim,free,limit,spans)
          if(!extra)continue
          if(back||extra.length){result=leg.concat(extra);adjusted=true}
          break
        }
        if(first)result.reverse()
        if(!extra&&required)return {path:result,error:K.t('Kein Platz bis zum Ufer. Versetze das Mauerende oder räume den Weg frei.')}
      }
      return {path:result,adjusted,attached}
    },
    // Grazing animals do not reserve a building plot. Move their home too,
    // otherwise they repeatedly try to walk back inside the foundation.
    clearHerd(sites){
      const solids=sites.filter(b=>!B[b.type].walkable)
      if(!solids.length)return
      for(const n of this.nodes){
        if(!K.beast(n)||n.amount<=0||!solids.some(b=>edge(b,n)<n.r+4))continue
        let best,score=Infinity
        for(let r=22;r<=242&&!best;r+=12)for(let i=0;i<16;i++){
          const a=(n.id+i)*Math.PI/8
          const p={x:n.x+K.cos(a)*r,y:n.y+K.sin(a)*r*K.ASPECT}
          if(!this.nav.free(p.x,p.y)||this.structures.some(b=>b.hp>0&&!B[b.type].walkable&&edge(b,p)<n.r+6))continue
          let cost=dist2(p,n.meadow||n.den||n)
          if(this.nodes.some(o=>o!==n&&o.amount>0&&Math.abs(o.x-p.x)<78&&dist2(p,o)<(o.r+n.r+2)**2))cost+=50000
          if(cost<score){best=p;score=cost}
        }
        best??=this.nav.closest(n,n,0)
        if(!best)continue
        if(!n.claimed)this.event('herdStep',n,{animal:n.id})
        n.flip=best.x<n.x;n.x=best.x;n.y=best.y
        if(n.type==='sheep')n.meadow=best
        else n.den=best
      }
    }
  })
  K.gateIndex=gateIndex
})(globalThis.KF)
