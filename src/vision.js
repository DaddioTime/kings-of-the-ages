'use strict'
;((K)=>{
  const {ASPECT,clamp}=K
  const layouts=new Map()
  // All indexing arithmetic belongs to a particular world size. Reuse the
  // same class for that geometry, while keeping every buffer per instance.
  function layout(W,H){
    const cell=20,cols=Math.ceil(W/cell),rows=Math.ceil(H/cell)
    const ix=x=>clamp(Math.floor(x/cell),0,cols-1)
    const iy=y=>clamp(Math.floor(y/cell),0,rows-1)
    // Encode the same 0/1 text used by saves and room packets in one pass.
    // Avoid converting every map cell to a separate string on large maps.
    const decoder=typeof TextDecoder==='function'?new TextDecoder():null
    const bytes=decoder&&new Uint8Array(cols*rows)
    function exploredText(known){
      if(!decoder)return known.join('')
      for(let i=0;i<known.length;i++)bytes[i]=48+known[i]
      return decoder.decode(bytes)
    }
    // Current sight and the explored map are separate. A local simulation
    // scans on a fixed tick. A room client applies its own server scan.
    class Vision{
      constructor(game,explored,memory,sight){
        this.game=game;this.w=cols;this.h=rows;this.version=0
        this.sight=game.teams.map(()=>new Uint8Array(cols*rows))
        this.known=game.teams.map(()=>new Uint8Array(cols*rows))
        if(explored){
          for(const {id} of game.teams){
            for(let i=0;i<cols*rows;i++)this.known[id][i]=explored[id][i]==='1'?1:0
          }
        }
        this.memory=game.teams.map(t=>new Map((memory?.[t.id]||[]).map(b=>[b.id,b])))
        this.connect()
        if(sight){
          for(const {id} of game.teams){
            if(this.shared[id]===id)this.decode(id,sight[id])
          }
          this.version++
        }else this.update()
      }
      // Preserve the exact visibility between two five-tick scans, including
      // the soft transition. Each shared field is only encoded once.
      encode(id){
        const a=this.sight[id],out=[]
        let start=0
        for(let i=1;i<=a.length;i++)if(a[i]!==a[start]){
          out.push(a[start],i-start);start=i
        }
        return out
      }
      capture(){return this.sight.map((_,id)=>this.shared[id]===id?this.encode(id):[])}
      packet(id){
        return {sight:this.encode(id),known:exploredText(this.known[id]),memory:[...this.memory[id].values()]}
      }
      apply(id,data){
        if(data.sight)this.decode(id,data.sight)
        if(data.known!=null){
          const local=this.known[id]
          for(let j=0;j<local.length;j++)local[j]=data.known[j]==='1'?1:0
        }
        if(data.memory)this.memory[id]=new Map(data.memory.map(b=>[b.id,b]))
        this.version++
      }
      decode(id,a){
        const out=this.sight[id]
        let k=0
        for(let i=0;i<a.length;i+=2){out.fill(a[i],k,k+a[i+1]);k+=a[i+1]}
      }
      connect(){
        // Each team has its own history. Current sight can be shared without
        // permanent aliasing when a treaty ends.
        this.groups=this.game.teams.map(t=>this.game.teams.filter(other=>this.game.allied(t.id,other.id)).map(o=>o.id))
        this.sight=this.game.teams.map(()=>new Uint8Array(cols*rows))
        this.shared=this.groups.map((group,i)=>this.groups.findIndex(a=>a.join(',')===group.join(',')))
        for(const t of this.game.teams)this.sight[t.id]=this.sight[this.shared[t.id]]
        this.targets=this.groups.map(group=>[...new Set(group.map(id=>this.sight[id]))])
      }
      history(){return this.memory.map(entries=>[...entries.values()])}
      ghosts(team=this.game.me){
        return [...this.memory[team].values()].filter(entry=>!this.sees(entry,team))
      }
      observe(){
        const g=this.game
        for(const t of g.teams){
          const id=t.id,memory=this.memory[id]
          if(t.out)continue
          for(const [k,b] of memory)if(this.sees(b,id)&&(!g.get(k)||g.allied(b.team,id)))memory.delete(k)
          for(const b of g.structures){
            if(b.team===id||g.allied(id,b.team)||!this.sees(b,id))continue
            const old=memory.get(b.id)
            const art=!b.done?'site':g.settings.heritage&&!g.settings.marches&&b.type==='house'?
              K.eraBuilding('house',g.teams[b.team].age,g.settings.civilizations[b.team],b,true):g.art(b.type,b.team,b)
            if(old?.art===art&&old.type===b.type&&old.team===b.team)continue
            const {x,y,team,type,r,axis}=b
            memory.set(b.id,{x,y,team,type,r,axis,id:b.id,done:b.done,kind:'building',age:g.teams[team].age,ghost:true,art})
          }
        }
      }
      // Automatic exploration uses only the scout's shared chart, never
      // enemy positions. Stagger the sample grid to cover small gaps too.
      frontier(u,step){
        const game=this.game,known=this.known[u.team],home=game.homes[u.team]
        const rng=K.random(game.seed+step*701+u.id*227)
        const startX=5+Math.floor(9*rng()),startY=4+Math.floor(6*rng())
        let best=Infinity,goal
        for(let j=startY;j<rows-4;j+=6)for(let i=startX;i<cols-5;i+=9){
          if(known[j*cols+i])continue
          const p={x:(i+.5)*cell,y:(j+.5)*cell}
          if(!game.terrain.land(p.x,p.y))continue
          const d=K.dist(u,p)
          if(d<170)continue
          const score=d*(.8+rng()*.4)-K.dist(home,p)*.25
          if(score<best){best=score;goal=p}
        }
        return goal
      }
      save(){return this.known.map(exploredText)}
      radius(o,r){
        const terrain=this.game.terrain
        if(terrain.elevation&&!K.units[o.type]?.ship)r+=Math.min(95,Math.max(0,Math.round(terrain.elevation(o.x,o.y)-14)))
        return r
      }
      reveal(o,r){
        this.paintRadius(o,this.radius(o,r))
      }
      paintRadius(o,r){
        const team=o.team,targets=this.targets[team]
        const start=ix(o.x-r),end=ix(o.x+r),bottom=iy(o.y+r*ASPECT)
        const only=targets.length===1?targets[0]:null
        for(let y=iy(o.y-r*ASPECT);y<=bottom;y++){
          // Crowds overlap heavily. Trim saturated edges of this row, but
          // keep every gap and soft edge. Different allied sight buffers
          // can have different gaps and need the full scan.
          const row=y*cols
          let left=start,right=end
          if(only){
            while(left<=right&&only[row+left]===255)left++
            if(left>right)continue
            while(only[row+right]===255)right--
          }
          const deltaY=((y+.5)*cell-o.y)/ASPECT
          for(let x=left;x<=right;x++){
            const idx=row+x
            if(only&&only[idx]===255)continue
            const dx=(x+.5)*cell-o.x
            const d2=dx*dx+deltaY*deltaY
            if(d2>=r*r)continue
            const strength=clamp(Math.floor((r-Math.sqrt(d2))*4),0,255)
            if(strength>80)for(const member of this.groups[team])this.known[member][idx]=1
            for(const sight of targets)if(strength>sight[idx])sight[idx]=strength
          }
        }
      }
      update(){
        const g=this.game
        for(const sight of new Set(this.sight))sight.fill(0)
        // A smaller vision circle fully inside a larger one contributes no new
        // explored cells or strength, even along the feathered edge. Keep the
        // comparison within a single owner for overlapping alliances.
        const watchers=g.units.length<135?null:g.teams.map(()=>[])
        const add=(o,r)=>{
          if(watchers)watchers[o.team].push({o,r:this.radius(o,r)})
          else this.reveal(o,r)
        }
        for(const o of g.structures){
          if(o.hp>0&&!K.buildings[o.type].track)add(o,!o.done?190:g.watchBonus(o.team)+(o.type==='hall'?733:o.type==='castle'?620:o.type==='outpost'?840:o.type==='cannonTower'?540:o.type==='tower'?530:K.buildings[o.type].line?105:297))
        }
        for(const u of g.units)if(u.hp>0)add(u,u.type==='scout'?585+(g.teamPerk(u.team,'sight')?55:0):u.type==='cutter'?735:u.type==='courier'?685:u.type==='knight'?456:u.type==='villager'?284:346)
        if(watchers)for(const list of watchers){
          list.sort((a,b)=>b.r-a.r)
          let kept=0
          outer:for(const eye of list){
            for(let i=0;i<kept;i++){
              const radius=list[i].r-eye.r
              if(radius<=0)break
              if(K.dist2(list[i].o,eye.o)<radius*radius)continue outer
            }
            this.paintRadius(eye.o,eye.r)
            list[kept++]=eye
          }
        }
        this.observe()
        this.version++
      }
      charted(o,team=this.game.me){return !!this.known[team][ix(o.x)+iy(o.y)*cols]}
      sees(o,team=this.game.me){
        if(this.game.allied(o.team,team)||o.kind==='post'&&!this.game.settings.expanse||o.type==='wonder'&&o.done)return true
        const i=ix(o.x)+iy(o.y)*cols
        return o.kind==='post'||o.kind==='landmark'||o.kind==='node'&&!K.wild(o.type)&&o.type!=='sheep'?!!this.known[team][i]:this.sight[team][i]>80
      }
      paint(){
        if(this.rendered===this.version&&this.perspective===this.game.me)return this.canvas
        this.perspective=this.game.me
        if(!this.canvas){
          this.canvas=K.surface(cols,rows)
          this.ctx=this.canvas.getContext('2d')
          this.pixels=this.ctx.createImageData(cols,rows)
        }
        const p=this.pixels.data
        for(let i=0;i<cols*rows;i++){
          const val=1-this.sight[this.game.me][i]/255
          const alpha=this.known[this.game.me][i]?58:255
          p[i*4]=6;p[i*4+1]=12;p[i*4+2]=21;p[i*4+3]=alpha*val
        }
        this.ctx.putImageData(this.pixels,0,0)
        this.rendered=this.version
        return this.canvas
      }
    }
    return Vision
  }
  K.Vision=function(game,...args){
    const {W=K.W,H=K.H}=game,key=W+'x'+H
    if(!layouts.has(key))layouts.set(key,layout(W,H))
    const Grid=layouts.get(key)
    return new Grid(game,...args)
  }
})(globalThis.KF)
