'use strict'
;((K)=>{
  const {CELL,ASPECT,clamp,dist,dist2,distance}=K
  // Work positions must fit the same one-step margin as the final route.
  K.travelReach=reach=>reach>5?reach-1:0
  const layouts=new Map()
  const tree=n=>K.goods[n.type]==='wood'
  // Connect the visible edges of neighbouring crowns. Only the trunks
  // and their understory count, never an entire rectangular forest.
  // Even the narrowest birches must seal the same two-tile interval
  // as full-size pines. They share an undergrowth footprint on the grid.
  const crown=n=>Math.min(49,Math.max(K.tile+1,n.r+18,(n.w||76)*.47))
  const span=(a,b)=>{
    if(tree(a)&&tree(b)){
      // A painted group of two pines has one resource centre. Its outer
      // trunks can nearly meet a fir, even with the centres 2½ tiles apart.
      // Reserve one footpath between the two silhouettes before allowing
      // a crossing. Clear glades and deliberately felled trees stay open.
      const canopy=((a.w||76)+(b.w||76))*.5+CELL
      return Math.max(Math.min(94,crown(a)+crown(b)+3),Math.min(K.tile*2.65,canopy))
    }
    if(tree(a)||tree(b))return tree(a)?crown(a)+b.r+8:crown(b)+a.r+8
    return a.r+b.r+16
  }
  // Only an outward-facing tip can extend the barrier. Joining across
  // the side of the wall can seal the entrance of the neighbouring gate.
  const touch=(wall,n,near)=>K.edge(wall,n)<=(tree(n)?crown(n)+23:n.r+35)&&
    // Allow a right-angle turn at an irregular forest edge, including
    // a quarter tile of lateral scatter. Never extend back over a gate.
    (!near||dist2(near,n)>=dist2(wall,n)+K.tile*K.tile*.5)
  K.treeSpan=span
  K.forestContact=touch
  // All indexing arithmetic belongs to a particular world size. Reuse the
  // same class for that geometry, while keeping every buffer per instance.
  function layout(W,H){
    const DX=CELL,DY=12,NX=W/DX,NY=H/DY, SIZE=NX*NY
    const coord=i=>({x:(i%NX+.5)*DX,y:(Math.floor(i/NX)+.5)*DY})
    const index=(x,y)=>clamp(Math.floor(y/DY),0,NY-1)*NX+clamp(Math.floor(x/DX),0,NX-1)
    const offsets=[-1,1,-NX,NX,-NX+1,-NX-1,NX+1,NX-1]
    class Navigation {
      constructor(game,sea=false){
        this.sea=sea
        this.game=game
        this.base=new Uint8Array(SIZE)
        this.cells=new Uint8Array(SIZE)
        this.occupant=new Uint32Array(SIZE)
        this.g=new Float32Array(SIZE)
        this.parents=new Int32Array(SIZE)
        this.seen=new Int32Array(SIZE)
        this.closed=new Int32Array(SIZE)
        this.tag=0;this.work=0
        for(let i=0;i<SIZE;i++){
          const {x,y}=coord(i)
          // Clip the entire water cell. A straight segment between two
          // navigable cells must never skim a sharp bend in the shore.
          this.base[i]=(sea?game.terrain.inside(x,y,12)&&[-6,-3,0,3,6].every(d=>game.terrain.wet(x,y+d,-18)):
            game.terrain.land(x,y)&&(!game.terrain.naval||game.terrain.onBridge(x,y)||[-6,-3,0,3,6].every(d=>!game.terrain.wet(x,y+d,15))))?0:255
        }
        if(sea){
          this.rebuild()
          return
        }
        for(const o of game.decor)if(o.solid)this.block(o,o.w*.35,this.base)
        for(const p of game.posts)this.block(p,p.r,this.base)
        this.ground=this.base.slice()
        this.resources()
      }
      // A tree, vein or berry patch only changes its own footprint and the
      // short contacts in the surrounding buckets. Keep the cells painted
      // by each node (overlaps included), never a copy of the gate mask.
      // Full refresh on map edits, different node order or a charted preview.
      resourceChanges(){
        const nodes=this.game.nodes
        const prior=this.stamps
        let reset=!prior||prior.length!==nodes.length
        const dirty=new Set()
        if(!reset)for(let i=0;i<nodes.length;i++){
          const n=nodes[i],p=prior[i]
          if(n.type==='sheep'||K.wild(n.type)){if(!p)continue;reset=true;break}
          if(!p||p.n!==n||p.id!==n.id||p.type!==n.type||p.x!==n.x||p.y!==n.y||p.w!==n.w||p.r!==n.r){
            reset=true;break
          }
          if(p.live===(n.amount>0))continue
          p.live=n.amount>0
          if(!p.live)p.cells.length=p.links.length=0
          // Both ends of a link are in adjacent buckets. Any stump
          // within 20 of the midpoint also touches that neighbourhood.
          for(let y=-128;y<=128;y+=128)for(let x=-1;x<=1;x++)dirty.add(p.bucket+x+y)
        }
        if(reset){
          this.stamps=nodes.map(n=>n.type==='sheep'||K.wild(n.type)?null:{
            n,id:n.id,type:n.type,x:n.x,y:n.y,w:n.w,r:n.r,live:n.amount>0,bucket:this.bucket(n),cells:[],links:[]
          })
          return null
        }
        return dirty
      }
      fringe(n,o){
        const root=tree(n)?n:o,other=root===n?o:n
        if(!this.understory.has(root.id))this.understory.set(root.id,[])
        this.understory.get(root.id).push(other)
      }
      resources(remember=true){
        const dense=this.game.settings.marches
        const cache=remember&&dense&&this.game.settings.heritage&&this.game.nodes.length>=128
        const dirty=cache?this.resourceChanges():null
        if(!cache)this.stamps=null
        if(dirty&&!dirty.size)return this.rebuild()
        this.base.set(this.ground)
        if(this.game.settings.heritage)this.thickets=new Map()
        if(dense){
          this.understory=new Map()
          this.stumps=new Map()
          for(const p of this.game.nodes)if(tree(p)&&p.amount<=0){
            const tile=this.bucket(p)
            if(!this.stumps.has(tile))this.stumps.set(tile,[])
            this.stumps.get(tile).push(p)
          }
        }
        for(let i=0;i<this.game.nodes.length;i++){
          const n=this.game.nodes[i]
          if(!(n.amount>0)||n.type==='sheep'||K.wild(n.type))continue
          const stamp=this.stamps?.[i]
          if(stamp&&dirty&&!dirty.has(stamp.bucket)){
            for(const k of stamp.cells)this.base[k]=255
            if(n.type!=='berries'){
              for(const o of stamp.links)this.fringe(n,o)
              if(!this.thickets.has(stamp.bucket))this.thickets.set(stamp.bucket,[])
              this.thickets.get(stamp.bucket).push(n)
            }
            continue
          }
          if(stamp)stamp.cells.length=stamp.links.length=0
          this.block(n,n.r+(dense&&tree(n)?8:2),this.base,null,null,stamp)
          if(!this.thickets||n.type==='berries')continue
          const cell=this.nearTrunks(n,o=>{
            const gap=dense?span(n,o):tree(n)&&tree(o)?n.r+o.r+23:0
            if(!gap||dist2(n,o)>gap*gap)return
            if(dense&&(tree(n)||tree(o))){
              // A felled trunk must open a real passage through a
              // one-tree-deep belt, even between two wide remaining crowns.
              if(this.stumps.size){
                const mid={x:(n.x+o.x)*.5,y:(n.y+o.y)*.5}
                let cleared=false
                this.nearTrunks(mid,p=>{if(dist2(p,mid)<20**2)cleared=true},this.stumps)
                if(cleared)return
              }
              this.fringe(n,o)
              if(stamp)stamp.links.push(o)
            }
            this.join(n,o,this.base,dense?16:12,stamp)
          })
          if(!this.thickets.has(cell))this.thickets.set(cell,[])
          this.thickets.get(cell).push(n)
        }
        this.rebuild()
      }
      // Map generation only. Keep large woods intact wherever there is
      // already a way through. Join disconnected clearings by finding the
      // shortest missing section between their actual walkable districts.
      // Search the same land mask with trees omitted. Never cut a route
      // through water, cliffs, mines or the walls of an arena.
      connectClearings(){
        const game=this.game,t=game.terrain
        const groups=t.regions||[{team:game.teams.map(o=>o.id)}]
        const cut=new Set(),labels=this.district(0)
        let bare
        for(const region of groups){
          const places=region.team.map(id=>game.people(id,'villager')[0])
          if(t.type==='arena'){
            places.push({x:game.W/2,y:game.H/2})
            // The outside of each ring is neutral ground. Every individual
            // gate must keep its real ownership and lock on the live map.
            for(const [i,id] of region.team.entries()){
              const h=game.homes[id],gate=game.list(id,'gate')[0]
              if(!gate)continue
              const d=K.direction(h,gate)
              places[i]={x:gate.x+d.dx*68,y:gate.y+d.dy*68*ASPECT}
            }
          }
          for(const p of game.posts)if(!t.regions||game.islandHere(p)===region)places.push(p)
          for(const y of t.bridges)places.push({x:t.riverX(y),y})
          const areas=new Set()
          for(const p of places){
            if(!p)continue
            const pos=this.closest(p,p,0)
            if(pos)areas.add(labels[index(pos.x,pos.y)])
          }
          if(areas.size<2)continue
          if(!bare){
            const model=Object.create(game)
            model.nodes=game.nodes.filter(n=>!tree(n))
            bare=new Navigation(model)
          }
          const linked=new Set([areas.values().next().value])
          const queue=this.queue,parents=this.parents
          while(linked.size<areas.size){
            let tail=0,hit=-1
            parents.fill(-1)
            for(let i=0;i<SIZE;i++)if(labels[i]&&linked.has(labels[i])){
              parents[i]=i;queue[tail++]=i
            }
            for(let head=0;head<tail&&hit<0;head++){
              const at=queue[head]
              for(let i=0;i<4;i++){
                const k=at+offsets[i]
                if(parents[k]!==-1||bare.cells[k]||
                  (!i&&at%NX===0)||(i===1&&at%NX===NX-1))continue
                parents[k]=at
                if(areas.has(labels[k])&&!linked.has(labels[k])){hit=k;break}
                queue[tail++]=k
              }
            }
            if(hit<0)break
            linked.add(labels[hit])
            for(let k=hit;parents[k]!==k;k=parents[k]){
              const p=coord(k)
              this.nearTrunks(p,n=>{if(tree(n)&&dist2(n,p)<105*105)cut.add(n)})
            }
          }
        }
        if(cut.size){
          game.nodes=game.nodes.filter(n=>!cut.has(n))
          for(const n of cut)game.byId.delete(n.id)
          this.resources()
        }
      }
      bucket(p){return Math.floor(p.x/144)+128*Math.floor(p.y/112)}
      nearTrunks(p,visit,table=this.thickets){
        const cell=this.bucket(p)
        for(let i=-128;i<=128;i+=128)for(let j=-1;j<=1;j++){
          const row=table.get(cell+i+j)
          if(row)for(const n of row)visit(n)
        }
        return cell
      }
      join(a,b,cells,r=12,stamp){
        // A closed chain of raster cells across the short contact zone.
        // Recomputed when a trunk falls or a wall piece is removed.
        // A gate can replace the wall's last tile. Seal the ground
        // outside it, leaving the gate's own access mask in charge inside.
        const door=K.isGate(a.type)?a:null
        const steps=Math.ceil(dist(a,b)/8)
        for(let i=1;i<steps;i++){
          const t=i/steps
          this.block({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t},r,cells,null,door,stamp)
        }
      }
      wallCorners(structures){
        const walls=structures.filter(b=>b.hp>0&&K.fortTile(this.game,b))
        const at=new Map(walls.map(b=>[index(b.x,b.y),b]))
        const cuts=new Map()
        // At a bend two flanking squares touch at a single corner. Check
        // the tiles on both sides of that corner, including the back row
        // of a double wall. A missing piece in a run leaves a real breach.
        for(const a of walls){
          if(K.isGate(a.type))continue
          for(const horizontal of [true,false]){
            const dx=horizontal?K.half:0,dy=horizontal?0:K.rise
            const b=at.get(index(a.x+2*dx,a.y+2*dy))
            if(b?.team!==a.team||K.isGate(b.type))continue
            const x=a.x+dx,y=a.y+dy
            const ax=horizontal?0:K.half,ay=horizontal?K.rise:0
            const between=[at.get(index(x-ax,y-ay)),at.get(index(x+ax,y+ay))].filter(Boolean)
            if(between.length){
              if(!between.every(o=>o.team===a.team&&K.isGate(o.type)&&o.done&&!o.locked))continue
            }else if(!a.wallRun||a.wallRun!==b.wallRun)continue
            const mask=between.length?255&~this.game.alliedMask(a.team):0
            for(const wall of [a,b]){
              if(!cuts.has(wall))cuts.set(wall,[])
              cuts.get(wall).push({x,y,mask})
            }
          }
        }
        return cuts
      }
      block(o,r,cells=this.cells,corners,door,stamp){
        for(let y=Math.max(0,Math.floor((o.y-r*ASPECT)/DY));y<=Math.min(NY-1,Math.floor((o.y+r*ASPECT)/DY));y++){
          for(let x=Math.max(0,Math.floor((o.x-r)/DX));x<=Math.min(NX-1,Math.floor((o.x+r)/DX));x++){
            const i=x+y*NX
            const p=coord(i)
            if(o.kind==='building'){
              if(K.edge(o,p)>4)continue
              this.occupant[i]=o.id
              // Each bit represents one player's blocked cells. A completed
              // unlocked gate leaves both allied colours a continuous path.
              let mask=K.isGate(o.type)&&o.done&&!o.locked?255&~this.game.alliedMask(o.team):255
              if(corners)for(const c of corners)if(Math.abs(p.x-c.x)<=DX&&Math.abs(p.y-c.y)<=DY)mask&=c.mask
              // Clip only this wall. Other buildings and terrain keep their bits.
              cells[i]|=mask
            }else if(dist2(o,p)<r*r&&(!door||K.edge(door,p)>4)){
              cells[i]=255
              if(stamp)stamp.cells.push(i)
            }
          }
        }
      }
      // Use the actual collision raster for a preview, keeping its working
      // buffers and revision separate. Project only the planned replacements.
      // Cut a single trunk on a detached resource raster. Keeping the stump
      // matters because it breaks crown links in the same way as real felling.
      projectClearing(node){
        const scenario=Object.assign(Object.create(this.game),{
          nodes:this.game.nodes.map(n=>n===node?{...n,amount:0}:n)
        })
        const overlay=Object.assign(Object.create(this),{
          game:scenario,base:new Uint8Array(SIZE),cells:new Uint8Array(SIZE),
          occupant:new Uint32Array(SIZE),previewGrid:null,stamps:null
        })
        scenario.nav=overlay
        overlay.resources(false)
        return overlay
      }
      projectWalls(team,tiles){
        const g=this.game,replace=new Set(tiles.map(K.tileAt))
        const structures=g.structures.filter(b=>b.team!==team||!K.isBarrier(b.type)||!replace.has(K.tileAt(b)))
        for(const [i,p] of tiles.entries()){
          structures.push({...p,id:g.nextId+i,team,kind:'building',r:K.buildings[p.type].r,
            wallRun:p.wallRun||g.nextId,hp:1,done:true,locked:true})
        }
        const overlay=this.previewGrid??=Object.assign(Object.create(this),{
          cells:new Uint8Array(SIZE),occupant:new Uint32Array(SIZE)
        })
        overlay.rebuild(structures)
        return overlay
      }
      rebuild(structures=this.game.structures){
        this.fields=new Map()
        this.districts=new Map()
        this.cells.set(this.base);this.occupant.fill(0)
        if(this.sea){
          this.revision=(this.revision||0)+1
          for(const o of structures)if(o.hp>0&&o.type==='dock')this.block(o,o.r*Math.SQRT2+6)
          this.chart()
          return
        }
        // Only the deck is walkable. The original water mask is immutable,
        // so collapse immediately removes the route without affecting ships.
        for(const b of structures)if(b.type==='trestle'&&b.done&&b.hp>0){
          const x0=Math.floor((b.x-b.span)/DX),x1=Math.floor((b.x+b.span)/DX)
          for(let y=Math.floor((b.y-18)/DY);y<=Math.floor((b.y+18)/DY);y++){
            for(let x=x0;x<=x1;x++)this.cells[y*NX+x]=0
          }
        }
        const cuts=this.wallCorners(structures)
        this.contacts=new Map()
        this.rim=new Map()
        const perimeter=this.game.settings.marches?K.ramparts(structures.filter(o=>o.hp>0&&K.fortTile(this.game,o))):null
        const adjacent=perimeter?.around
        if(this.game.settings.bankWalls){
          this.wallNeighbours=adjacent
          this.workFaces=new Map()
        }
        const spans=structures.filter(o=>o.hp>0&&o.type==='trestle')
        for(const [a,b] of perimeter?.corners||[])this.join(a,b,this.cells,13)
        for(const o of structures)if(o.hp>0&&!K.buildings[o.type].walkable){
          this.block(o,o.r*Math.SQRT2+6,this.cells,cuts.get(o))
          const neighbours=adjacent?.get(o)
          if(neighbours&&this.game.settings.shores){
            const rim=K.rimLinks(this.game,o,neighbours,spans)
            if(rim.length)this.rim.set(o.id,rim)
            for(const p of rim)this.join(o,p,this.cells,16)
          }
          if(neighbours?.length>=2)continue
          if(this.thickets&&(adjacent?adjacent.has(o):K.buildings[o.type].line))this.nearTrunks(o,n=>{
            if(n.amount<=0||!(adjacent?touch(o,n,neighbours?.[0]):K.edge(o,n)<=n.r+35))return
            if(this.game.settings.marches){
              if(!this.contacts.has(o.id))this.contacts.set(o.id,[])
              this.contacts.get(o.id).push(n)
            }
            this.join(o,n,this.cells,this.game.settings.marches?16:12)
          })
        }
        this.revision=(this.revision||0)+1
      }
      // Separate tactical queries from the live route buffers. The village
      // report stops at the edge of the chart. A joint march may also
      // project into unknown territory, assuming level, unobstructed ground.
      chartedGrid(id,march=false){
        const g=this.game
        const structures=g.structures.filter(b=>b.hp>0&&(b.team===id||g.visible(b,id)))
        const data=Object.assign(Object.create(g),{structures,nodes:g.nodes.filter(n=>g.visible(n,id))})
        const grid=Object.assign(Object.create(this),{game:data,base:new Uint8Array(SIZE),
          cells:new Uint8Array(SIZE),occupant:new Uint32Array(SIZE)})
        if(march){
          grid.ground=this.ground.slice()
          for(let i=0;i<SIZE;i++)if(grid.ground[i]&&!g.charted(coord(i),id))grid.ground[i]=0
          grid.g=new Float32Array(SIZE);grid.parents=new Int32Array(SIZE)
          grid.seen=new Int32Array(SIZE);grid.closed=new Int32Array(SIZE)
          grid.tag=0;grid.work=0
        }
        grid.resources(false)
        return grid
      }
      // Read-only route advice. A march estimate can assume open, unknown
      // ground. A recommendation has to stay on the player's own chart.
      detour(u,goal){
        const id=u.team,g=this.game
        if(!goal||!g.charted(u,id)||K.sailing(u))return
        const grid=this.chartedGrid(id,true)
        if(g.fog)for(let i=0;i<SIZE;i++)if(!g.charted(coord(i),id))grid.cells[i]=255
        const labels=grid.district(id),area=labels[index(u.x,u.y)]
        if(!area)return
        const start={...u,job:'walk'}
        const guide=(point,kind)=>{
          if(!point||dist2(point,u)<36**2)return
          const path=grid.route(start,point)
          if(!path.length||dist2(path.at(-1),point)>28**2)return
          return {path:[{x:u.x,y:u.y},...path],point,kind}
        }
        const bank=grid.bank(labels,area,goal,u)
        if(!bank)return
        if(dist2(bank,goal)<=55**2)return guide(bank,'detour')
        // A closed barrier has no route through it. Look for another
        // reachable face, prioritising visible gates over solid masonry.
        const wall=grid.breachTarget({...start,job:'march'},bank,goal)
        if(wall){
          const p=grid.bank(labels,area,wall,u,wall.r+g.stats(u).range+u.r-1)
          const via=guide(p,'breach')
          if(via)return {...via,wall:wall.id}
        }
        // Never draw a line through a blocked bank or hidden territory.
        const via=guide(bank,'stage')
        if(via)return via
        for(const sign of [1,-1]){
          const {dx,dy}=K.direction(u,goal)
          const flank={x:u.x+dx*95-dy*260*sign,y:u.y+(dy*95+dx*260*sign)*ASPECT}
          const path=guide(grid.bank(labels,area,flank,u,168),'stage')
          if(path)return path
        }
      }
      // Walk backwards from every usable face of the keep on the *enemy*
      // collision grid. A path is evidence, an unexplored cell never is.
      inspectVillage(hall,id=this.game.me){
        const g=this.game
        if(!hall||hall.type!=='hall'||hall.team!==id||!hall.done||hall.hp<=0)return null
        const known=o=>g.charted(o,id)
        const enemy=g.teams.find(t=>g.relations[id][t.id]==='enemy')?.id
        const mask=enemy==null?255:1<<enemy
        const grid=this.chartedGrid(id),data=grid.game,structures=data.structures
        const parent=new Int32Array(SIZE).fill(-1),queue=new Uint32Array(SIZE)
        const paths=new Map(),unknown=new Map(),landings=new Map(),forest=[]
        const sector=p=>(Math.round(Math.atan2((p.y-hall.y)/ASPECT,p.x-hall.x)*4/Math.PI)+8)%8
        const trace=(i,kind)=>{
          const path=[]
          for(let k=i;;k=parent[k]){
            path.push(coord(k))
            if(k===parent[k])break
          }
          return {kind,path,point:path[0],direction:sector(path[0])}
        }
        const record=(table,i,kind)=>{
          const d=sector(coord(i))
          if(!table.has(d))table.set(d,trace(i,kind))
        }
        let n=0
        const origin=index(hall.x,hall.y),r=Math.ceil((hall.r*1.5+40)/DX)
        for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){
          const i=origin+y*NX+x,p=coord(i)
          if(i<0||i>=SIZE||!known(p)||grid.cells[i]&mask||K.edge(hall,p)>28)continue
          queue[n++]=i;parent[i]=i
        }
        // The border and outer approach to the settlement are both useful
        // origins, including on islands with no connection to a map edge.
        const defences=structures.filter(b=>b.team===id&&(K.isBarrier(b.type)||b.type==='tower'||b.type==='castle'))
        let reach=720
        for(const b of defences){
          const d=dist(b,hall)
          if(d<1500)reach=Math.max(reach,d+96)
          for(const p of grid.contacts?.get(b.id)||[])if(tree(p)&&known(p)&&d<1500&&!forest.some(a=>dist2(a.point,p)<85**2))
            forest.push({kind:'wood',point:{x:p.x,y:p.y},direction:sector(p),path:[]})
        }
        for(let j=0;j<n;j++){
          const i=queue[j],p=coord(i),x=i%NX
          if(!x||x===NX-1||i<NX||i>=SIZE-NX||dist2(p,hall)>=reach*reach){
            record(paths,i,'open')
            continue
          }
          for(let h=0;h<4;h++){
            const k=i+offsets[h]
            if(parent[k]!==-1)continue
            if(!known(coord(k))){record(unknown,i,'fog');continue}
            if(grid.cells[k]&mask)continue
            parent[k]=i;queue[n++]=k
          }
        }
        if(g.sea){
          // The shipping raster has its own harbour blockers. Exclude
          // unseen docks, just as we do for land buildings.
          const sea=Object.assign(Object.create(g.sea),{game:data,cells:new Uint8Array(SIZE),occupant:new Uint32Array(SIZE)})
          sea.rebuild(structures)
          for(const p of sea.rim){
            if(sea.areas[p.basin]<=50||dist2(hall,p)>(reach+68)**2||!known(p))continue
            const shore=grid.closest(p,p,enemy??id)
            if(!shore||!known(shore)||dist2(p,shore)>=68**2||!g.terrain.land(shore.x,shore.y))continue
            const i=index(shore.x,shore.y)
            if(parent[i]===-1||structures.some(b=>!K.buildings[b.type].walkable&&K.edge(b,shore)<5))continue
            const d=sector(shore),old=landings.get(d)
            if(!old||dist2(old.point,hall)>dist2(shore,hall))landings.set(d,trace(i,'sea'))
          }
        }
        // A single hole in the wall can be reached from several directions.
        // Make the hole itself the jump target and merge those approaches.
        const open=[],entries=[...paths.values(),...landings.values(),...forest,...[...unknown.values()].filter(a=>!paths.has(a.direction))]
        if(g.fog)for(let i=0;i<SIZE;i++)if(!known(coord(i)))grid.cells[i]=255
        for(const a of entries){
          if(a.kind==='open'&&defences.length){
            let gap=null,low=80**2
            for(const p of a.path)for(const b of defences){
              const d=dist2(b,p)
              if(d<low){gap=p;low=d}
            }
            if(gap){
              if(open.some(b=>b.kind==='open'&&dist2(gap,b.point)<68**2))continue
              a.point=gap;a.direction=sector(gap)
            }
          }
          // Retain the marked point, simplifying both sides only where the
          // collision raster allows a direct step without cutting a corner.
          if(a.path.length&&enemy!=null){
            const simple=[],mark=a.path.indexOf(a.point)
            for(let i=0;i<a.path.length;){
              simple.push(a.path[i])
              let j=i<mark?mark:a.path.length-1
              while(j>i+1&&!grid.clearLine(a.path[i],a.path[j],enemy))j--
              i=Math.max(i+1,j)
            }
            a.path=simple
          }
          open.push(a)
        }
        return {hall,reach,structures,nodes:data.nodes,closed:n>0&&!paths.size&&!unknown.size&&!landings.size,
          approaches:open,examined:n}
      }
      // Flood fill labels connected waters and records coast cells that
      // ferries can reach without ever carrying land units through water.
      chart(){
        const parts=this.parts=new Uint16Array(SIZE),rim=this.rim=[],areas=this.areas=[0]
        const queue=new Uint32Array(SIZE)
        for(let first=0;first<SIZE;first++){
          if(this.cells[first]||parts[first])continue
          const label=areas.length
          parts[first]=label
          let n=1;queue[0]=first
          for(let i=0;i<n;i++){
            const at=queue[i]
            let shore=false
            for(let d=0;d<4;d++){
              const k=at+offsets[d]
              if(this.base[k])shore=true
              if(this.cells[k]||parts[k])continue
              parts[k]=label;queue[n++]=k
            }
            if(shore)rim.push({...coord(at),basin:label})
          }
          areas.push(n)
        }
      }
      basin(p){return p?this.parts[index(p.x,p.y)]:0}
      free(x,y,team=0){
        return x>5&&y>5&&x<W-5&&y<H-5&&!(this.cells[index(x,y)]&(1<<team))
      }
      closest(point,from=point,team=from.team??0){
        if(this.free(point.x,point.y,team))return {x:point.x,y:point.y}
        const ix=clamp(Math.floor(point.x/DX),0,NX-1),iy=clamp(Math.floor(point.y/DY),0,NY-1)
        let best=null,lowest=Infinity
        for(let r=1;r<=Math.max(NX,NY);r++){
          for(let y=Math.max(iy-r,0);y<=Math.min(iy+r,NY-1);y++){
            for(let x=Math.max(ix-r,0);x<=Math.min(ix+r,NX-1);x++){
              if(Math.abs(x-ix)!==r&&Math.abs(y-iy)!==r)continue
              const i=y*NX+x
              if(this.cells[i]&(1<<team))continue
              const p=coord(i),s=dist(p,point)+.15*dist(p,from)
              if(s<lowest){best=p;lowest=s}
            }
          }
          if(best)return best
        }
        return null
      }
      canStep(a,x,y){
        if(!this.free(x,y,a.team))return false
        return !this.game.settings.marches||Math.floor(a.x/DX)===Math.floor(x/DX)&&Math.floor(a.y/DY)===Math.floor(y/DY)||
          this.clearLine(a,{x,y},a.team)
      }
      clearLine(a,b,team=a.team??0){
        const mask=1<<team
        // Walk every grid boundary. Sampling at fixed intervals missed tiny
        // corners, leaving a unit repeatedly trying the same blocked shortcut.
        let x=Math.floor(a.x/DX),y=Math.floor(a.y/DY)
        const bx=Math.floor(b.x/DX),by=Math.floor(b.y/DY)
        const sx=Math.sign(bx-x),sy=Math.sign(by-y)
        const tx=sx?DX/Math.abs(b.x-a.x):Infinity,ty=sy?DY/Math.abs(b.y-a.y):Infinity
        let nextX=sx?Math.abs((x+(sx>0?1:0))*DX-a.x)/DX*tx:Infinity
        let nextY=sy?Math.abs((y+(sy>0?1:0))*DY-a.y)/DY*ty:Infinity
        while(x!==bx||y!==by){
          if(x!==bx&&y!==by&&Math.abs(nextX-nextY)<1e-8){
            if((this.cells[y*NX+x+sx]|this.cells[(y+sy)*NX+x])&mask)return false
            x+=sx;y+=sy;nextX+=tx;nextY+=ty
          }else if(y===by||x!==bx&&nextX<nextY){
            x+=sx;nextX+=tx
          }else{
            y+=sy;nextY+=ty
          }
          if(this.cells[y*NX+x]&mask)return false
        }
        return true
      }
      // A legal diagonal always has two open adjacent squares, so a
      // four-neighbour fill gives the same connected areas as A*. Share
      // labels only for identical walkable cells. Rebuilding the grid (also
      // on gate and alliance changes) always discards these labels.
      district(team){
        if(this.districts.has(team))return this.districts.get(team)
        const cells=this.cells,labels=new Int32Array(SIZE),mask=1<<team
        const q=this.queue??=new Int32Array(SIZE)
        let label=0,same=255
        for(let i=0;i<SIZE;i++){
          // Compare actual gate bits while scanning, not just team relations.
          if(cells[i]&&cells[i]!==255)same&=(cells[i]&mask)?cells[i]:~cells[i]
          if(labels[i]||cells[i]&mask)continue
          labels[i]=++label;q[0]=i
          let count=1
          for(let j=0;j<count;j++){
            const at=q[j]
            if(at>=NX&&!labels[at-NX]&&!(cells[at-NX]&mask)){labels[at-NX]=label;q[count++]=at-NX}
            if(at+NX<SIZE&&!labels[at+NX]&&!(cells[at+NX]&mask)){labels[at+NX]=label;q[count++]=at+NX}
            if(at%NX&&!labels[at-1]&&!(cells[at-1]&mask)){labels[at-1]=label;q[count++]=at-1}
            if(at%NX!==NX-1&&!labels[at+1]&&!(cells[at+1]&mask)){labels[at+1]=label;q[count++]=at+1}
          }
        }
        for(let id=0;id<8;id++)if(same&(1<<id))this.districts.set(id,labels)
        return labels
      }
      districtOf(p,team){
        return p?this.district(team)[index(p.x,p.y)]:0
      }
      // The inside of a bend can have no free standing cell, especially
      // after the last foundation seals a courtyard. Work from the nearest
      // connected stretch of the same scaffold, never across a gap, a gate
      // or another owner's wall. The walking grid remains fully blocked.
      workFace(u,b){
        if(!this.wallNeighbours||b.done||!b.wallRun||!K.isBarrier(b.type))return b
        const labels=this.district(u.team),area=labels[index(u.x,u.y)]
        if(!area)return b
        const key=b.id+':'+area
        if(this.workFaces.has(key))return this.workFaces.get(key)
        const reach=K.travelReach(this.game.serviceRadius(b))
        let level=[b],face=b
        const seen=new Set(level)
        for(let i=0;i<=4&&level.length;i++){
          const reachable=level.find(o=>this.bank(labels,area,o,u,reach))
          if(reachable){face=reachable;break}
          const next=[]
          for(const part of level)for(const n of this.wallNeighbours.get(part)||[]){
            if(seen.has(n)||n.wallRun!==b.wallRun||n.team!==u.team||K.isGate(n.type))continue
            seen.add(n);next.push(n)
          }
          level=next
        }
        this.workFaces.set(key,face)
        return face
      }
      // Resource centres are blocked by design. A villager only needs
      // one reachable working position near the edge, never a path through
      // the trunk. Reuse component labels until a gate or a tree changes.
      canWork(worker,node,r=node.r+17){
        const team=worker.team
        if(distance(worker,node)<=r)return true
        const labels=this.district(team),area=labels[index(worker.x,worker.y)]
        if(!area)return false
        if(labels[index(node.x,node.y)]===area)return true
        return !!this.bank(labels,area,node,worker,r)
      }
      // Trace the shortest local way *around* the selected piece for an
      // outsider. Use the very same cells and corner rule as movement. All
      // gates count as closed. Never light up unexplored parts of the map.
      // This small read-only search is deliberately outside the simulation's
      // A* budget, otherwise selecting a wall could change a replay.
      bypass(piece,around,id=piece.team,cut=null){
        const neighbours=around.get(piece)
        if(!neighbours?.length)return []
        // Straddle the middle of a solid edge. At the tip a nearby
        // tree can bend the line, putting both samples outside the ring.
        const b=neighbours[0]
        const dx=b.x-piece.x,dy=(b.y-piece.y)/ASPECT,len=Math.hypot(dx,dy)
        if(!len)return []
        const nx=-dy/len,ny=dx/len
        const mx=cut?.x??(piece.x+b.x)*.5,my=cut?.y??(piece.y+b.y)*.5
        const g=this.game,r=36,w=r*2+1
        const cx=Math.floor(piece.x/DX)-r,cy=Math.floor(piece.y/DY)-r
        const inode=k=>cx+k%w+(cy+Math.floor(k/w))*NX
        const state=new Int8Array(w*w)
        const clear=k=>{
          if(state[k])return state[k]>0
          const x=cx+k%w,y=cy+Math.floor(k/w),i=x+y*NX
          let ok=x>=0&&x<NX&&y>=0&&y<NY&&!this.cells[i]&&g.charted(coord(i),id)
          // A short standalone wall can be walked around. Its far end
          // must not be mistaken for a crossing through this missing lot.
          if(ok&&cut){
            const p=coord(i)
            ok=Math.abs((p.x-mx)*ny-(p.y-my)*nx/ASPECT)<K.tile*.55
          }
          state[k]=ok?1:-1
          return ok
        }
        const flank=side=>{
          for(const depth of [37,50,63])for(const offset of [0,-9,9]){
            const x=mx+nx*depth*side+ny*offset
            const y=my+(ny*depth*side-nx*offset)*ASPECT
            const k=Math.floor(x/DX)-cx+(Math.floor(y/DY)-cy)*w
            if(clear(k))return k
          }
        }
        const start=flank(-1),goal=flank(1)
        if(start==null||goal==null)return []
        const from=new Uint16Array(w*w),q=new Uint16Array(w*w)
        const steps=[-w,1,w,-1,-w-1,-w+1,w-1,w+1]
        let n=1
        q[0]=start;from[start]=start
        for(let j=0;j<n;j++){
          const k=q[j],col=k%w
          if(k===goal){
            const path=[]
            for(let i=goal;i!==start;i=from[i])path.push(coord(inode(i)))
            path.push(coord(inode(start)))
            return path
          }
          if(k<w||k>=w*(w-1)||col===0||col===w-1)continue
          for(let m=0;m<8;m++){
            const i=k+steps[m]
            if(!i||from[i]||!clear(i))continue
            if(m>=4){
              const h=i%w-col
              if(!clear(k+h)||!clear(i-h))continue
            }
            from[i]=k;q[n++]=i
          }
        }
        return []
      }
      // During placement an empty tile in an isolated pocket is no use.
      // Search only the connected ground that the traveller starts on.
      reachableSite(start,near,accept){
        const labels=this.district(start.team),area=labels[index(start.x,start.y)]
        if(!area)return null
        return this.bank(labels,area,near,start,Infinity,accept)
      }
      // Choose a usable approach on the traveller's own side of a wall.
      // Inspect the perimeter only. Do not make a villager walk towards
      // an inaccessible resource or into the middle of a dense stand.
      bank(labels,area,dest,start,limit=Infinity,accept){
        const cx=clamp(Math.floor(dest.x/DX),0,NX-1),cy=clamp(Math.floor(dest.y/DY),0,NY-1)
        const radius=Math.min(Math.max(NX,NY),Math.ceil((limit+(dest.r||0))/DX)+2)
        let best,cost=Infinity
        const sample=(x,y)=>{
          if(labels[y*NX+x]!==area)return
          const p={x:(x+.5)*DX,y:(y+.5)*DY}
          const d=distance(p,dest)
          if(d>limit||accept&&!accept(p))return
          const score=d+dist(p,start)*.14
          if(score<cost){best=p;cost=score}
        }
        for(let r=0;r<=radius;r++){
          const left=Math.max(0,cx-r),right=Math.min(NX-1,cx+r)
          for(let x=left;x<=right;x++){
            if(cy>=r)sample(x,cy-r)
            if(r&&cy+r<NY)sample(x,cy+r)
          }
          for(let y=Math.max(0,cy-r+1);y<=Math.min(NY-1,cy+r-1);y++){
            if(cx>=r)sample(cx-r,y)
            if(cx+r<NX)sample(cx+r,y)
          }
          if(best&&(!Number.isFinite(limit)||r*DX>limit+(dest.r||0)))break
        }
        return best
      }
      // Prefer a nearby gate on the actual boundary. Hidden structures
      // cannot become targets. After the breach the original order resumes.
      boundary(start,landing,target){
        if(!['march','attack'].includes(start.job)||!K.units[start.type]?.attack||K.units[start.type].civil)return
        if(this.game.settings.edition>=101){
          this.obstacle=this.breachTarget(start,landing,target)
          return
        }
        let score=Infinity
        for(const b of this.game.structures){
          if(b===target||b.hp<=0||!K.isBarrier(b.type)||!this.game.hostile(start.team,b.team))continue
          const d=dist2(landing,b)
          if(d>126**2||!this.game.visible(b,start.team))continue
          const next=Math.sqrt(d)+dist(start,b)*.8-(K.isGate(b.type)?54:0)
          if(next<score){score=next;this.obstacle=b}
        }
      }
      // A forest can put the closest reachable bank well beyond a wall tip.
      // Score actual attack faces in the soldier's own component. Restrict
      // candidates to the blocked front, and never consult hidden defenders.
      breachTarget(start,landing,target,ignore=0){
        const g=this.game,id=start.team,unit=K.units[start.type]
        if(!unit?.attack||unit.civil||unit.ship||this.sea||g.peaceLeft()||
          !['march','attack'].includes(start.job)||!target||!landing)return
        const labels=this.district(id),area=labels[index(start.x,start.y)]
        if(!area)return
        const radius=g.stats(start).range+start.r-1
        const reach=dist(landing,target),engine=['ram','engine'].includes(start.type)
        let score=Infinity,choice
        for(const b of g.structures){
          if(b.team===id||b===target||b.id===ignore||b.hp<=0||!K.isBarrier(b.type)||
             !g.hostile(id,b.team)||dist2(b,landing)>620**2||!g.visible(b,id))continue
          const direct=dist(b,target)
          if(direct>reach+465)continue
          const next=dist(start,b)+direct*.87+dist(b,landing)*.46-
            (K.isGate(b.type)?engine?238:112:0)+Math.min(65,b.hp*.03)
          if(next>=score)continue
          const contact=this.bank(labels,area,b,start,radius+b.r)
          if(!contact)continue
          score=next;choice=b
        }
        return choice
      }
      // Large groups share a reverse breadth-first search through the current
      // team's open cells. Never cache a route across a change to gates, teams,
      // trees or buildings. The cache only affects cost, never game state.
      convoyLeg(start,anchor){
        const team=start.team,mask=1<<team,key=team*SIZE+index(anchor.x,anchor.y)
        let field=this.fields.get(key)
        if(!field){
          const goal=this.closest(coord(key%SIZE),coord(key%SIZE),team)
          if(!goal)return null
          const root=index(goal.x,goal.y),next=new Int32Array(SIZE).fill(-1)
          next[root]=root
          if(this.fields.size>=16)this.fields.delete(this.fields.keys().next().value)
          this.fields.set(key,field={root,next,frontier:Int32Array.of(root)})
        }
        const {root,next}=field,cells=this.cells
        let cell=index(start.x,start.y)
        if(cell===root||cells[cell]&mask)return null
        // A unit only needs the chain back to the goal. Finish the current
        // neighbour list, then keep just the pending FIFO so another soldier
        // can extend the same search in exactly the original tie order.
        if(next[cell]<0&&field.frontier){
          const labels=this.districts.get(team)
          if(labels&&labels[cell]!==labels[root])return null
          const queue=this.queue??=new Int32Array(SIZE)
          let head=0,length=field.frontier.length
          queue.set(field.frontier)
          while(head<length&&next[cell]<0){
            const a=queue[head++],x=a%NX
            for(let d=0;d<8;d++){
              const b=a+offsets[d]
              if(b<0||b>=SIZE||next[b]!==-1||cells[b]&mask)continue
              const dx=b%NX-x
              if(Math.abs(dx)>1||d>=4&&(cells[a+dx]|cells[b-dx])&mask)continue
              next[b]=a;queue[length++]=b
            }
          }
          field.frontier=head<length?queue.slice(head,length):null
        }
        if(next[cell]<0)return null
        // Short, visible segments prevent cutting a corner even when a unit
        // has been nudged away from the centre of the cell by its neighbours.
        let last=null
        for(let i=0;i<24&&cell!==root;i++){
          cell=next[cell]
          const point=coord(cell)
          if(!this.clearLine(start,point,team))break
          last=point
        }
        return last
      }
      // A* searches for a reachable point in range instead of targeting the
      // blocked centre of a building. Reuse the scratch arrays between orders.
      route(start,target,reach=0){
        this.obstacle=null
        const team=start.team??0,mask=1<<team
        const effective=reach>0 ? reach : 13
        const d=dist(start,target)
        let goal=reach>0 ? {
          x:target.x+(start.x-target.x)*Math.min(1,(reach-2)/Math.max(d,.01)),
          y:target.y+(start.y-target.y)*Math.min(1,(reach-2)/Math.max(d,.01))
        } : this.closest(target,start)
        if(!goal)return []
        const byStreet=!this.sea&&this.game.valley&&(start.type==='villager'||start.type==='trader')
        if((!reach||distance(goal,target)<=effective)&&this.free(goal.x,goal.y,team)&&this.clearLine(start,goal,team))return byStreet?this.game.streetRoute(start,[goal]):[goal]
        let dest=reach>0?target:goal
        if(this.game.settings?.marches&&!this.sea&&start.kind==='unit'){
          const labels=this.district(team),area=labels[index(start.x,start.y)]
          if(area&&labels[index(goal.x,goal.y)]!==area&&(!reach||!this.bank(labels,area,target,start,effective))){
            if(reach&&!['attack','march'].includes(start.job))return []
            const bank=this.bank(labels,area,dest,start)
            if(!bank)return []
            this.boundary(start,bank,target)
            if(this.obstacle||reach)return []
            if(start.job==='march'&&!this.game.visible(bank,team))start.checkBarrier=true
            goal=dest=bank
          }
        }
        const {parents,g,seen,closed,cells}=this
        const tag=++this.tag
        const heap=[],weights=[]
        function push(id,v){
          let p=heap.length
          while(p>0){
            const parent=(p-1)>>1
            if(weights[parent]<=v)break
            heap[p]=heap[parent];weights[p]=weights[parent];p=parent
          }
          heap[p]=id;weights[p]=v
        }
        function pop(){
          const first=heap[0],val=heap.pop(),w=weights.pop()
          if(heap.length){
            let p=0
            while(true){
              let c=2*p+1
              if(c>=heap.length)break
              if(c+1<heap.length&&weights[c+1]<weights[c])c++
              if(weights[c]>=w)break
              heap[p]=heap[c];weights[p]=weights[c];p=c
            }
            heap[p]=val;weights[p]=w
          }
          return first
        }
        const initial=index(start.x,start.y)
        let last=initial,smallest=Infinity,found=false,obstacle=null,barrierCost=Infinity
        g[initial]=0;parents[initial]=-1;seen[initial]=tag;push(initial,0)
        while(heap.length){
          const i=pop()
          if(closed[i]===tag)continue
          closed[i]=tag;this.work++
          const p=coord(i),dd=distance(p,dest)**2
          if(dd<smallest){last=i;smallest=dd}
          if(dd<=effective*effective){found=true;break}
          for(let k=0;k<8;k++){
            const j=i+offsets[k]
            if(j<0||j>=SIZE||closed[j]===tag)continue
            if(cells[j]&mask){
              if(this.occupant[j]&&start.kind==='unit'&&K.units[start.type].attack&&!K.units[start.type].civil){
                const b=this.game.get(this.occupant[j])
                if(b&&this.game.hostile(team,b.team)){
                  const cost=g[i]+dist(b,dest)*1.04+(K.isGate(b.type)?0:K.buildings[b.type].line?35:90)
                  if(cost<barrierCost){barrierCost=cost;obstacle=b}
                }
              }
              continue
            }
            const dx=j%NX-i%NX
            if(Math.abs(dx)>1)continue
            if(k>=4&&((cells[i+dx]|cells[j-dx])&mask))continue
            const cost=g[i]+(k>=4?23.65:k<2?16:17.4)
            if(seen[j]===tag&&g[j]<=cost)continue
            seen[j]=tag;g[j]=cost;parents[j]=i
            push(j,cost+dist(coord(j),dest)*1.025)
          }
        }
        if(!found){
          // An isolated destination between two resource deposits may still
          // have a walkable centre cell. Stop on its closest reachable bank.
          // Only breach obstacles that actually border the obstructed route.
          if(obstacle&&dist(obstacle,coord(last))<obstacle.r+134)this.obstacle=obstacle
          if(reach>0)return []
          if(this.obstacle&&start.job==='march'){
            if(this.game.visible(this.obstacle,team))return []
            start.checkBarrier=true
          }
        }
        const raw=[]
        // The centre of the start cell can already be in range while the
        // traveller stands just outside it, especially at a gate. The last
        // few pixels still form a real path. Keep older replay rules intact.
        if(this.game.settings?.dynasty&&reach&&found&&last===initial&&
           distance(start,target)>reach&&!(cells[initial]&mask))raw.push(coord(initial))
        if(!reach&&found&&this.clearLine(coord(last),goal,team))raw.push(goal)
        for(let i=last;i!==initial;i=parents[i])raw.push(coord(i))
        const path=[]
        let prev=start
        for(let i=raw.length-1;i>=0;){
          let j=i
          while(j>0&&this.clearLine(prev,raw[j-1],team))j--
          path.push(raw[j]);prev=raw[j];i=j-1
        }
        return byStreet?this.game.streetRoute(start,path):path
      }
    }
    return Navigation
  }
  K.Navigation=function(game,...args){
    const {W=K.W,H=K.H}=game,key=W+'x'+H
    if(!layouts.has(key))layouts.set(key,layout(W,H))
    const Grid=layouts.get(key)
    return new Grid(game,...args)
  }
})(globalThis.KF)
