'use strict'
;((K)=>{
  const {clamp,goods,dist2}=K
  const tau=Math.PI*2
  // A tile stores coastline and ripple seeds only. The heights, brightness,
  // direction of travel and wakes are sampled anew at presentation time.
  const tileW=222,tileH=148,grid=18.5
  function survey(terrain,column,row){
    const l=tileW*column,top=tileH*row,r=l+tileW,b=top+tileH
    const {wet,onBridge}=terrain,waves=[],coast=[]
    const seed=K.hashLeaf(column+192,row-107)
    for(let j=0;j<38;j++){
      const k=K.hashLeaf(row*53+j,column+43),q=K.hashLeaf(column*97-j,row-74)
      const x=l+tileW*k,y=top+tileH*q
      if(!wet(x,y,-10)||onBridge(x,y))continue
      waves.push({x,y,q:K.hashLeaf(j+11,column*47+row),p:(seed+k*2+q)*tau,
        len:3+10*K.hashLeaf(j+41,column+row*634)})
    }
    // A contour at water depth 3. The shallow edge is different on rivers,
    // ponds and hand-painted maps. All three use the same terrain query.
    const sample=(x,y)=>wet(x,y,-3)
    const crossing=(x,y,dx,dy,from)=>{
      let lo=0,hi=1
      for(let j=0;j<5;j++){
        const mid=(lo+hi)*.5
        if(sample(x+mid*dx,y+mid*dy)===from)lo=mid
        else hi=mid
      }
      return [x+dx*(lo+hi)*.5,y+dy*(lo+hi)*.5]
    }
    let previous=[]
    for(let y=top;y<=b;y+=grid){
      const line=[]
      for(let x=l;x<=r;x+=grid)line.push(sample(x,y))
      if(previous.length)for(let j=1;j<line.length;j++){
        const a=previous[j-1],d=previous[j],e=line[j],f=line[j-1]
        if(a===d&&d===e&&e===f)continue
        const x=l+(j-1)*grid,points=[]
        if(a!==d)points.push(crossing(x,y-grid,grid,0,a))
        if(d!==e)points.push(crossing(x+grid,y-grid,0,grid,d))
        if(e!==f)points.push(crossing(x,y,grid,0,f))
        if(f!==a)points.push(crossing(x,y-grid,0,grid,a))
        for(let k=0;k<points.length;k+=2){
          const [ax,ay]=points[k],[bx,by]=points[k+1]
          const mx=(ax+bx)*.5,my=(ay+by)*.5
          const dx=bx-ax,dy=by-ay,size=Math.hypot(dx,dy)
          if(size<1.1||onBridge(mx,my))continue
          const inv=(sample(mx-3*dy/size,my+3*dx/size)?1:-1)/size
          coast.push({ax,ay,bx,by,x:mx,y:my,nx:-dy*inv,ny:dx*inv,phase:mx*.019+my*.029})
        }
      }
      previous=line
    }
    return {waves,coast}
  }
  function surf(v,c,state,sky){
    const t=sky.time,wide=sky.full&&v.z>.62,close=wide&&v.z>1.06
    const w=.5*v.w/v.z,h=.5*v.h/v.z
    const l=v.cx-w-20,r=v.cx+w+20,top=v.cy-h-15,bottom=v.cy+h+15
    const {terrain}=v.game
    c.lineCap='round'
    state.crests=state.foam=0
    const glare=.55+.41*Math.cos(sky.shadowX*3.21)
    for(let row=Math.floor(top/tileH);row*tileH<bottom;row++){
      for(let col=Math.floor(l/tileW);col*tileW<r;col++){
        const key=col+row*4096
        let tile=state.tiles.get(key)
        if(!tile){
          if(state.tiles.size>520)state.tiles.delete(state.tiles.keys().next().value)
          tile=survey(terrain,col,row)
          state.tiles.set(key,tile)
        }
        for(const p of tile.coast){
          if(!wide||p.x<l||p.x>r||p.y<top||p.y>bottom)continue
          const swell=.5+.5*Math.sin(2.03*t-p.phase)
          const foam=Math.sin(p.phase*2.17+t)*.35+.65
          const offset=1.2+swell*5,dx=p.nx*offset,dy=p.ny*offset
          const x=p.x+dx,y=p.y+dy
          if(!terrain.wet(x,y,-1))continue
          c.beginPath();c.moveTo(p.ax+dx,p.ay+dy)
          c.quadraticCurveTo(x+p.nx*1.53,y+p.ny*1.41,p.bx+dx,p.by+dy)
          c.globalAlpha=foam*(.085+.21*(1-swell))
          c.strokeStyle='#86dfd0';c.lineWidth=3.18+swell*2;c.stroke()
          c.globalAlpha=foam*(.249+.215*(1-swell))
          c.strokeStyle='#edffec';c.lineWidth=.921;c.stroke()
          state.foam++
        }
        for(const p of tile.waves){
          if(p.x<l||p.x>r||p.y<top||p.y>bottom||(!wide&&p.q>.25)||(!close&&p.q>.8))continue
          const breath=K.windAt(sky,p.x,p.y,.21)
          const wave=.5+.5*Math.cos(1.74*t+p.p+.026*p.x*sky.bearing-.047*p.y)
          const flow=.5+.5*Math.sin(2.63*t+p.p*2.89+p.y*.075)
          const lit=wave*wave*(.31+.69*flow)
          const x=p.x+breath*(2+wave)*1.84+Math.sin(t+p.p)*1.55
          const y=p.y+2.36*Math.sin(p.p+.665*t)+wave
          if(lit>.103){
            const length=p.len*(.503+wave*.467),curl=breath*.86+Math.sin(p.p+.56*t)
            c.beginPath();c.moveTo(x-length,y+curl*.38)
            c.bezierCurveTo(x-length*.21,y-1.96*curl,x+length*.27,y+.93*curl,x+length,y-.31*curl)
            c.lineWidth=.75+p.q*.92
            c.strokeStyle=p.q>.283?'#befafa':'#176184'
            c.globalAlpha=(.096+glare*.31)*lit*(1-sky.mist*.7)
            c.stroke();state.crests++
            if(lit>.58&&wide&&p.q>.42){
              c.globalAlpha=(lit-.58)*1.74*(.65+.33*sky.clear)
              c.fillStyle='#fffce3'
              c.fillRect(x-length*.47,y-.56*curl-.37,length*.576,1)
              if(lit>.734)c.fillRect(x-length*.23,y-1.83-.56*curl,.81,3.8)
            }
          }
          if(sky.rain>.1&&p.q<.66){
            const f=(t*(1.423+p.q)+p.p)%1
            c.globalAlpha=(1-f)*sky.rain*.53
            c.lineWidth=.941;c.strokeStyle='#bfeaff'
            c.beginPath();c.ellipse(p.x,p.y,1+f*7,.6+f*3.57,.05,0,tau);c.stroke()
          }
        }
      }
    }
    c.globalAlpha=1
  }
  function reflection(c,item,sky,wet,strength){
    const {img,x,y,w,h,anchor,flip}=item,t=sky.time
    const left=-w*.5
    const ratio=clamp(anchor+(1-anchor)*.36,.25,.9999)
    const line=y+h*(ratio-anchor),span=h*ratio
    const depth=span*.51,rows=clamp(Math.ceil(depth/1.92),8,38)
    const wind=K.windAt(sky,x,line),side=flip?-1:1
    c.save();c.translate(x,line);c.scale(side,-1)
    let reflected=false
    for(let j=0;j<rows;j++){
      const f=j/rows,py=line+depth*f
      const chop=Math.sin(t*3.11-py*.32+x*.081)
      const ripple=(Math.sin(t*2.36+py*.162-x*.13)+.58*chop)*(.47+2.75*f)+wind*4.41*f
      let l=0,r=1
      const submerged=k=>wet(x+side*(left+k*w+ripple),py,-2)
      while(l<1&&!submerged(l))l+=.0625
      while(r>l&&!submerged(r))r-=.0625
      if(r<=l||!submerged((l+r)*.5))continue
      const sy=Math.max(0,1-(j+1)/rows)
      c.globalAlpha=strength*(1-f*.931)*(.831+.169*chop)
      c.drawImage(img,l*img.width,img.height*ratio*sy,img.width*(r-l),img.height*ratio/rows,
        left+w*l+ripple,-depth*(j+1)/rows,w*(r-l),depth/rows+.49)
      reflected=true
    }
    c.restore()
    return reflected
  }
  function hull(i){
    const {o,x,y}=i,a=(i.track?.yaw??(o.facing<0?4:0))*Math.PI/4
    // The wake follows the course, scaled to the painted hull.
    const length=i.w*.52
    const width=i.w*.32*(['flagship','galleon'].includes(o.type)?.651:['galley','cutter','fireShip'].includes(o.type)?.445:.584)
    const dx=Math.cos(a),dy=Math.sin(a)
    return {dx,dy,nx:-dy,ny:dx*.562,width,length,x:x-length*dx*.57,y:y-length*dy*.321}
  }
  function bow(c,item,b,t,wet){
    const {dx,dy,width,length,nx,ny}=b,run=item.o.walking
    const x=item.x+dx*length*.838,y=item.y+dy*length*.47
    if(!wet(x,y,-2))return
    c.strokeStyle='#dbfaf2'
    c.lineWidth=1.26
    for(let j=0;j<2;j++){
      const f=(t*.893+.5*j+item.o.id*.2521)%1
      const l=f*(run?.52:.19),widthAt=width*(.73+f*.7)
      c.globalAlpha=(1-f)*(run?.82:.385)
      for(const s of [-1,1]){
        const endX=x+s*nx*widthAt-dx*length*(.43+l)
        const endY=y+s*ny*widthAt-dy*length*(.242+.562*l)
        if(!wet(endX,endY,-3))continue
        c.beginPath();c.moveTo(x+dx*4*f,y+dy*2.24*f)
        c.quadraticCurveTo(x+s*nx*widthAt,y+s*ny*widthAt,endX,endY)
        c.stroke()
      }
    }
    c.globalAlpha=1
  }
  // The previous centre of the hull is a more reliable indication of the
  // current than a quantised sprite direction. At a turn, let the old foam
  // drift away instead of dragging its tail round with the stern.
  function sample(trail,i,b,at){
    const p=trail.at(-1),m=i.track
    if(p&&at-p.at<.081)return
    const x=m?.x??i.x,y=m?.y??i.y
    if(p&&(x-p.cx)**2+(y-p.cy)**2<.49)return
    const dx=p?x-p.cx:m?.dx||0,dy=(p?y-p.cy:m?.dy||0)/.562
    const len=Math.hypot(dx,dy)
    if(len<.021)return
    const nx=-dy/len,ny=dx/len
    const merge=p&&at-p.at<.36&&p.nx*nx+p.ny*ny>.57&&len<28
    const u=merge?p.nx*.624+nx*.376:nx,v=merge?p.ny*.624+ny*.376:ny
    const k=1/Math.hypot(u,v),ahead=b.length*.376*k
    trail.push({cx:x,cy:y,x:x-v*ahead,y:y+u*.562*ahead,nx:u*k,ny:v*k,at,
      width:b.width*.72,seed:at*11.143+i.o.id*7.123,link:!!merge})
  }
  function wake(c,trail,now,wet,sky){
    if(trail.length<2)return
    c.lineCap='round'
    const t=sky.time
    for(let j=1;j<trail.length;j++){
      const p=trail[j],q=trail[j-1]
      const a=(now-p.at)/2.6,b=(now-q.at)/2.6
      if(a>=1||!p.link||dist2(p,q)>30**2)continue
      const w=p.width+a*(31-7*a),v=q.width+b*(31-7*b)
      const fade=(1-a)*(1-a),gust=K.windAt(sky,p.x,p.y,.21)
      const dx=gust*a*6,dy=Math.sin(t*2.8+p.y*.216)*a*1.27
      for(let sign=-1;sign<=1;sign+=2){
        const f=t*2.8+sign*5.68
        const radius=w+Math.sin(p.seed+f)*(1+a*1.6)
        const prev=v+Math.sin(q.seed+f)*(1+b*1.6)
        const x=p.x+dx+sign*p.nx*radius,y=p.y+dy+sign*p.ny*.562*radius
        const x0=q.x+dx+sign*q.nx*prev,y0=q.y+dy+sign*q.ny*.562*prev
        if(!wet(x,y,-3)||!wet(x0,y0,-3))continue
        const glint=.5+.5*Math.sin(p.seed*.91+sign*1.1+t*4)
        c.beginPath();c.moveTo(x0,y0);c.quadraticCurveTo((x+x0)*.5+p.nx*1.31,(y+y0)*.5+p.ny*.64,x,y)
        c.globalAlpha=fade*(.103+.193*glint)
        c.lineWidth=3.46+glint*2.53+a*3;c.strokeStyle='#8ae4d9';c.stroke()
        c.globalAlpha=fade*(.137+.63*glint)
        c.lineWidth=.82+glint*.76;c.strokeStyle='#eafffb';c.stroke()
        const swash=Math.cos(p.seed*2+f)
        c.globalAlpha=(1-a)*(.4+.27*swash)
        c.fillStyle='#ecfff1'
        c.beginPath()
        c.ellipse(x+2.67*swash,y+glint*3-1.43,1.05+glint*1.4,.53+glint*.39,-.27*swash,0,tau)
        c.fill()
      }
      const k=Math.sin(p.seed*1.37-t*1.713)*.617
      const x=p.x+p.nx*w*k+dx,y=p.y+p.ny*w*k*.562+dy
      if(!wet(x,y,-3))continue
      // Broken patches of aerated water between the two arms.
      c.globalAlpha=fade*.112
      c.fillStyle='#76decf'
      c.beginPath();c.ellipse(x,y,w*.556,w*.262,.216*k,0,tau);c.fill()
      c.globalAlpha=fade*(.24+.1*Math.cos(t*2.31+p.seed))
      c.fillStyle='#d8fff0'
      c.beginPath();c.ellipse(x,y,2.03+k*1.732,.771,.43*k,0,tau);c.fill()
    }
  }
  Object.assign(K.View.prototype,{
    waterLight(c){
      const sky=this.sky
      if(!sky||!this.game.sea&&!this.game.terrain.waterRadius(this.cy)&&!this.game.terrain.bank)return
      const {terrain}=this.game,{wet}=terrain,t=sky.time,now=this.motion.now
      if(!this.waterState||this.waterState.game!==this.game||now<this.waterState.at){
        this.waterState={game:this.game,ships:new Map(),banks:new Map(),tiles:new Map()}
      }
      const state=this.waterState
      state.at=now
      const visible=new Set()
      c.save()
      state.reflections=state.crests=state.foam=0
      if(!sky.quiet)surf(this,c,state,sky)
      c.globalAlpha=1
      for(const i of this.items){
        const {x,y,o,w,h}=i
        if(o.ghost||!o.id||i.cell)continue
        const boat=K.sailing(o)
        if(!boat){
          if(!sky.full||this.z<.55||!(o.kind==='building'&&o.done&&!K.isStroke(o.type)||o.kind==='node'&&goods[o.type]==='wood'&&o.amount))continue
          if(!state.banks.has(o.id))state.banks.set(o.id,[.06,.18,.32,.44].some(f=>wet(x,y+h*f)))
          if(state.banks.get(o.id)&&reflection(c,i,sky,wet,.278))state.reflections++
          continue
        }
        if(sky.full&&reflection(c,i,sky,wet,.51))state.reflections++
        if(sky.quiet)continue
        visible.add(o.id)
        const trail=state.ships.get(o.id)||[]
        state.ships.set(o.id,trail)
        while(trail.length&&now-trail[0].at>2.6)trail.shift()
        const b=hull(i)
        if(o.walking)sample(trail,i,b,now)
        bow(c,i,b,t,wet)
        wake(c,trail,now,wet,sky)
        c.globalAlpha=1
      }
      for(const id of state.ships.keys())if(!visible.has(id))state.ships.delete(id)
      c.restore()
    }
  })
})(globalThis.KF)
