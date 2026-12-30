'use strict'
// A gust travels across the map. A sample is always a function of the
// ground position, never of the camera. Old air parcels can be sampled
// separately by the smoke, a falling leaf or a wave crest.
;((K)=>{
  const {ellipse,clamp}=K,pi=Math.PI
  const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)}
  const hash=(a,b)=>{
    let n=Math.imul(a,19349663)^Math.imul(b,83492791)
    n=Math.imul(n^(n>>>16),0x7feb352d)
    return ((n^(n>>>15))>>>0)/4294967296
  }
  K.hashLeaf=hash
  K.windAt=(a,x,y,lag=0)=>{
    if(!a||a.quiet)return 0
    const t=a.time-lag,dir=a.bearing??1
    const swell=.73+.386*Math.sin(x*.0092*dir-y*.0041-t*1.55)+.153*Math.sin(x*.029*dir+y*.012-t*2.408)
    return dir*a.wind*swell
  }
  // The crown guides are in local image space. Group portraits may have
  // two or three trunks. Sample a separate attachment for each branch.
  const colour={
    oak:['#1f2d0f','#405020','#667024','#8b9837','#a59d2b','#c9be41','#f0d873'],
    birch:['#443f14','#555819','#6d7024','#868f2c','#b6ac35','#dbc849','#f1e081'],
    maple:['#5e2514','#962d0f','#c44414','#e26319','#ee8b1e','#fcab26','#ffce49'],
    scarlet:['#641818','#871619','#ab2417','#da3220','#f55227','#fd792b','#ffbd57'],
    pine:['#0e1e14','#1a321b','#314417','#505f1e','#7b8324','#a2a22a','#c6bb44'],
    cedar:['#11211d','#192c28','#264136','#3f5642','#496749','#758158','#9a9b60'],
    golden:['#603413','#7b430a','#ab5810','#c97614','#e18b16','#eeac19','#ffca26'],
    frosted:['#344750','#445955','#748482','#b3bbb2','#c4caba','#d6dccd','#fffef6'],
    palm:['#394418','#535714','#68721d','#8e9118','#a9a927','#d2bd42','#f7e57a']
  }
  function sprig(kind,n){
    const tones=colour[kind],fir=['pine','cedar','golden','frosted','palm'].includes(kind)
    const palm=kind==='palm',birch=kind==='birch'
    const rng=K.random(7671+kind.length*111+n*13879),img=K.surface(160,120),c=img.getContext('2d')
    c.scale(3.2,3.2);c.translate(3,14)
    c.lineCap='round'
    function line(x,y,x1,y1,x2,y2,r,colour){
      c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x1,y1,x2,y2)
      c.strokeStyle=colour;c.lineWidth=r;c.stroke()
    }
    function leaf(x,y,length,span,angle,fill){
      const ax=Math.cos(angle),ay=Math.sin(angle)
      c.beginPath();c.moveTo(x,y)
      c.quadraticCurveTo(x+ax*length*.51-ay*span,y+ay*length*.51+ax*span,x+length*ax,y+length*ay)
      c.quadraticCurveTo(x+ax*length*.57+ay*span*.73,y+ay*length*.57-ax*span*.73,x,y)
      c.fillStyle=fill;c.fill()
    }
    if(fir){
      const droop=palm?10:3+rng()*6,arch=palm?-13:4.7+rng()*8
      const curve=t=>2*arch*t*(1-t)+droop*t*t
      line(0,0,17,arch,39,droop,.81,tones[0])
      for(let s=0;s<3;s++){
        for(let i=0;i<27;i++){
          const t=(i+rng())/28,spread=Math.sin(pi*t*.85+.22)
          const x=t*36,y=curve(t)+1.52-s*1.48
          const angle=Math.atan2(curve(t+.058)-curve(t),2.09)
          const sign=s===1?-1:1
          const u=angle+sign*(.15+.838*rng()),length=(2.66+rng()*7.35)*(.47+.63*spread)
          const rim=Math.round(2*rng())
          const col=Math.min(6,s+rim+(s&&t>.4?1:0))
          const tipx=x+length*Math.cos(u),tipy=y+length*Math.sin(u)
          const q=palm?1.8:1.1
          leaf(x,y,length,1.72*q,u,tones[col])
          if(!palm)for(let j=0;j<4;j++){
            const t2=rng()*.84,a=u+.74*(rng()-.5)
            leaf(x+(tipx-x)*t2,y+(tipy-y)*t2,1.43+2.42*rng(),.836,a,tones[clamp(col+(rng()>.66?1:-1),0,6)])
          }
          if(palm||s===2)line(x,y-.2,(x+tipx)*.5,(y+tipy)*.5-.57,tipx,tipy,.32,tones[palm?5:col+1])
        }
      }
    }else{
      const offset=birch?14:rng()*7-3
      line(0,1,13,-5,35,offset,1.52,'#38230f');line(0,0,15,-5,35,offset,.531,'#886337')
      for(let j=0;j<8;j++){
        const q=j/8,x=3+q*31,y=offset*q*q-10*q*(1-q)
        const x1=x+5+rng()*5,y1=birch?y+4+rng()*5:y+(j%2===0?5:-4)*rng()
        line(x,y,x+5,y-2,x1,y1,.86,'#513d1d')
        for(let k=0;k<32;k++){
          const a=(rng()-.5)*4.5,t=rng()
          const scale=.51+rng()*.81
          const dx=x+(x1-x)*t+Math.sin(a)*3.61
          const dy=y+(y1-y)*t+(rng()-.5)*5.42
          const theta=birch?.93+rng()*.786:a
          const length=scale*(birch?3.19:4.42),span=scale*(birch?1.58:2.43)
          const tint=clamp(Math.floor((k/32)*4+rng()*3),0,6)
          leaf(dx+.45,dy+.676,length*1.13,span*1.098,theta,tones[Math.max(0,tint-3)])
          leaf(dx,dy,length,span,theta,tones[tint])
          if(tint>2&&rng()<.382)leaf(dx-.21,dy-.21,length*.84,span*.382,theta,tones[Math.min(tint+1,6)])
        }
      }
    }
    return img
  }
  function crown(key,k,side,q){
    const s=side,n=Math.sin(k*4.816+s)*.019
    if(key==='palm')return [k>1?.708:.359,(k>1?.38:.22)+k%2*.031,.292,.35*k-.738,'palm']
    if(key==='larch'){
      const centre=k===3?(s===1?.738:.231):.498
      return [centre+s*(.031+k*.011),k===3?.622+n:.151+k*.147+n,k===3?.176:.181+k*.022,.211-k*.038,'golden']
    }
    if(key==='pines'||key==='snowy'){
      const main=k<3
      return [(main?.369:.728)+s*(.047+(main?k:0)*.037),
        main?.176+k*.166+n:.641+n,main?.226+k*.029:.166,.322-q*.278,
        key==='snowy'?'frosted':main?'cedar':'pine']
    }
    if(key==='fir')return [.498+s*(.047+.038*k),.167+k*.149+n,.218+k*.05,.273-.334*q,'pine']
    if(key==='birch')return [.51+s*(.13+.024*k),.17+k*.139+n,.25+q*.056,.229*q-.123,'birch']
    return [.5+s*(k===0?.143:.253+q*.048),.165+k*.118+n,.229+q*.092,.509*q-.285,
      key==='maple'?(s===1?'scarlet':'maple'):'oak']
  }

  function blade(key){
    const img=K.surface(78,43),c=img.getContext('2d')
    const bend=key%21-10,pressed=Math.floor(key/21)%3,snow=key>=63
    c.scale(2.2,2.2);c.translate(15,15)
    const rng=K.random(702)
    for(let j=0;j<14;j++){
      const x=rng()*15-7,y=rng()*5-3
      const h=(4.6+6.372*rng())*(1-pressed*.295)*(snow?.57:1)
      const lean=bend*.707+(j%5-2)*1.5
      c.beginPath();c.moveTo(x-1,y)
      c.quadraticCurveTo(x+lean*.363,y-h*.72,x+lean,y-h)
      c.quadraticCurveTo(x+lean*.482,y-h*.551,x+.57,y)
      c.fillStyle=snow?['#66745d9b','#f5fcffc7','#cacdbecc'][j%3]:['#435e1b8d','#809721bf','#e1e56294','#cbd46898'][j%4]
      c.fill()
    }
    return img
  }
  function stretch(c,p,q,weight,seed){
    const width=8+21*weight
    c.globalAlpha=clamp(weight*.91,0,1)
    const mx=(p.x+q.x)*.5+(hash(seed,17)-.5)*5,my=(p.y+q.y)*.5+(hash(seed,27)-.5)*4
    c.beginPath();c.moveTo(p.x,p.y);c.quadraticCurveTo(mx,my,q.x,q.y)
    for(const [k,col] of [[1.33,'#47331c34'],[1,'#7b502d72'],[.857,'#c1925db0'],[.654,'#e3b47583']]){
      c.lineWidth=width*k;c.strokeStyle=col;c.stroke()
    }
    if(weight>.429){
      // Two shallow wheel ruts and a broken grassy centre line.
      const dx=q.x-p.x,dy=q.y-p.y,scale=width*.221/Math.max(1,Math.hypot(dx,dy))
      for(const s of [-1,1]){
        const sx=-dy*scale*s,sy=dx*scale*s
        c.lineWidth=1.98;c.strokeStyle='#73482065';c.beginPath()
        c.moveTo(p.x+sx,p.y+sy);c.quadraticCurveTo(mx+sx,my+sy,q.x+sx,q.y+sy);c.stroke()
      }
    }
    c.globalAlpha=1
  }
  class Woodland{
    constructor(view){
      this.v=view
      this.branches=new Map()
      this.pressure=new Map()
      this.grass=new Map()
      this.down=new Map()
      this.leafCount=this.knocked=this.trailLinks=0
    }
    // Low clusters at the foot of the trees make the collision strip
    // visible even with a sparse canopy. Each clump is painted only once.
    fringe(c,o,links,wall=false){
      if(!links)return
      const v=this.v,g=v.game
      for(const n of links){
        const d=K.dist(o,n)
        if(d<(wall?41:58)||!g.visible(n))continue
        const stone=K.goods[n.type]!=='wood'
        const count=Math.min(4,Math.max(1,Math.ceil((d-24)/19)))
        for(let j=0;j<count;j++){
          const f=(j+1)/(count+1),u=hash(o.id,n.id*7+j)
          const x=o.x+(n.x-o.x)*f+(u-.5)*6,y=o.y+(n.y-o.y)*f+u*2
          const key=stone?'stone':v.sky?.cover>.4?'frosted':u<.4?'pine':'oak'
          let image=this.branches.get('rim'+key)
          if(!image){
            image=K.surface(136,104)
            const ctx=image.getContext('2d')
            ctx.scale(4,4)
            for(let i=0;i<6;i++)ellipse(ctx,17,20,17-i,5-i*.6,'#17160926')
            if(stone){
              for(let i=0;i<6;i++){
                const a=i*7%19+6,b=13+i*3%7,r=3+i*11%4
                ellipse(ctx,a,b,r*1.1,r,'#584932',i)
                ellipse(ctx,a,b-.75,r,r*.92,'#a3967b',i)
                ellipse(ctx,a-.6,b-r*.52,r*.66,r*.3,'#d0bf99',.2)
              }
            }else for(let i=0;i<6;i++){
              ctx.save();ctx.translate(17,17+i%3);ctx.rotate((i/2-1)*.53-.76)
              ctx.scale(i%2?-1:1,1)
              ctx.drawImage(sprig(key,i),-.1,-6,16,11);ctx.restore()
            }
            this.branches.set('rim'+key,image)
          }
          const size=(wall?38:34)*(u*.26+.91)
          c.drawImage(image,x-size*.5,y-size*.58,size,size*.765)
        }
      }
    }
    paths(c,prints){
      const v=this.v
      this.trailLinks=0
      if(!prints.length||v.z<.52)return
      // The isometric grid alternates left/right even for a perfectly
      // straight walk. Soften only the interior of a two-way footpath.
      // Keep junctions, bridges, roads and the actual speed tiles intact.
      if(this.trailPrints!==prints){
        this.trailPrints=prints
        this.trackPoints=new Map(prints.map(p=>[p.seed,p]))
        for(const p of prints){
          const links=[]
          for(const d of [-1,1,-1024,1024]){
            const next=this.trackPoints.get(p.seed+d)
            if(next)links.push(next)
          }
          if(links.length!==2)continue
          const [a,b]=links
          const x=.52*p.x+.24*(a.x+b.x),y=.52*p.y+.24*(a.y+b.y)
          if(!v.game.terrain.wet(x,y))p.bend={x,y,a,b}
        }
      }
      for(const p of prints){
        const b=p.bend
        p.ink=b&&v.game.visible(b.a)&&v.game.visible(b.b)&&v.game.visible(b)?b:null
      }
      c.save();c.lineCap='round';c.lineJoin='round'
      for(const p of prints){
        if(!v.inFrame(p,64)||!v.game.visible(p)||v.game.terrain.wet(p.x,p.y))continue
        for(const delta of [1,1024,1023,1025]){
          const k=p.seed+delta
          const count=v.game.valley.trails[k]?.[0]
          if(!count||count<(v.game.settings.heritage?6:3)||v.game.roads.has(k))continue
          if(delta===1023||delta===1025){
            if(v.game.valley.trails[p.seed+1024]?.[0]>=3||v.game.valley.trails[k-1024]?.[0]>=3)continue
          }
          const q=this.trackPoints.get(k)
          if(!q||!v.game.visible(q)||v.game.terrain.wet(q.x,q.y))continue
          const a=p.ink||p,b=q.ink||q
          if(v.game.terrain.wet((a.x+b.x)/2,(a.y+b.y)/2))continue
          stretch(c,a,b,Math.min(p.alpha,q.alpha),p.seed)
          this.trailLinks++
        }
      }
      c.restore()
    }
    event(e){
      if(e.kind!=='empty'||K.goods[e.type]!=='wood')return false
      const v=this.v
      if(!v.sky||v.motion.quiet||!v.game.visible(e)||!v.inFrame(e,237))return true
      // Keep the last visible crown as the tree top. A harvested resource
      // is already a stump on the current simulation tick.
      const i=v.items.find(i=>i.o.kind==='node'&&i.o.type===e.type&&Math.abs(i.x-e.x)+Math.abs(i.y-e.y)<1)
      if(!i||i.key==='stump')return true
      const worker=v.items.find(u=>u.track?.act==='Chop'&&u.o.target===i.o.id)
      const d=worker&&Math.abs(worker.x-i.x)>6?Math.sign(i.x-worker.x):K.windAt(v.sky,i.x,i.y)<0?-1:1
      this.down.set(i.o.id,{x:i.x,y:i.y,w:i.w,h:i.h,top:i.top,flip:i.flip,img:i.img,at:v.game.clock,dir:d,id:i.o.id})
      this.knocked++
      return true
    }
    step(){
      const v=this.v,a=v.sky,now=v.motion.now
      this.leafCount=0
      for(const [id,tree] of this.down)if(now-tree.at>1.69||now<tree.at-.06||!v.game.visible(tree))this.down.delete(id)
      for(const [k,p] of this.pressure)if(now-p.at>.66||now<p.at-.04)this.pressure.delete(k)
      if(!a||a.quiet)return
      for(const i of v.items){
        if(this.down.has(i.o.id))i.fall=this.down.get(i.o.id)
        if(!a.full||v.z<.699||!i.track?.travelling||K.sailing(i.o)||i.o.inside)continue
        if(!i.track.moved&&i.track.speed<1)continue
        // Store pressure in world cells that spring back after a few steps.
        // Both grass dots under the feet and nearby taller clumps respond.
        const gx=Math.round(i.x/18),gy=Math.round(i.y/14)
        const side=i.track.dx<-.003?-1:1
        const k=gx+gy*2048
        this.pressure.set(k,{x:gx*18,y:gy*14,at:now,side,force:K.beast(i.o)?.7:1})
      }
    }
    meadow(c){
      const v=this.v,a=v.sky
      if(!a.full||v.z<.55)return
      const snow=(a.cover??0)>.34,now=v.motion.now
      const stride=v.z<.881?77:54,rows=stride*.721
      const l=v.cx-v.w/(2*v.z),t=v.cy-v.h/(2*v.z)
      const blades=(x,y,seed,p)=>{
        const force=p?p.force*(1-ease((now-p.at)/.645)):0
        const sw=K.windAt(a,x,y)*(3.62+seed)+force*(p?.side||1)*6.6
        const key=clamp(Math.round(sw),-10,10)+10+Math.round(force*2)*21+(snow?63:0)
        let img=this.grass.get(key)
        if(!img){img=blade(key);this.grass.set(key,img)}
        c.drawImage(img,x-15,y-15,35.45,19.54)
      }
      const g=v.game
      for(let j=Math.floor(t/rows);j*rows<t+v.h/v.z+7;j++)for(let k=Math.floor(l/stride);k*stride<l+v.w/v.z+9;k++){
        const seed=hash(k,j)
        if(seed<.32)continue
        const x=k*stride+hash(k+33,j)*stride,y=j*rows+seed*rows
        if(!g.terrain.inside(x,y,7)||g.terrain.wet(x,y,4))continue
        const tile=K.tileAt({x,y})
        if(g.roads.has(tile)||g.valley?.trails[tile]?.[0]>9)continue
        const p=this.pressure.get(Math.round(x/18)+Math.round(y/14)*2048)
        blades(x,y,seed,p)
      }
      c.save()
      for(const [k,p] of this.pressure){
        if(!v.inFrame(p,28)||!v.game.visible(p))continue
        if(g.roads.has(K.tileAt(p))||g.terrain.wet(p.x,p.y,4))continue
        c.globalAlpha=1-ease((now-p.at-.376)/.271)
        blades(p.x,p.y,hash(k,29),p)
      }
      c.restore()
    }

    leaves(c,i){
      const v=this.v,a=v.sky
      if(!a.full||v.z<.67||i.cell||i.h<32)return
      const {x,top,h,w,o}=i
      const fir=['palm','fir','larch','snowy','pines'].includes(i.key)
      const autumn=i.key==='maple'||i.key==='larch'||v.weather.autumn>.64
      const snow=i.key==='snowy'||a.cover>.74
      const mask=v.masks[i.key],width=i.img.width,height=i.img.height
      const clock=a.time,wind=K.windAt(a,x,i.y)
      for(let n=0;n<(v.z>1.45?8:4);n++){
        const sign=n%2===0?1:-1,side=i.flip?-sign:sign,k=n>>1,q=hash(o.id,n+8)
        let [u,fy,portion,pitch,kind]=crown(i.key,k,sign,q)
        const row=Math.floor(fy*height)*width
        let count=0
        while(count++<6&&mask[row+Math.floor(u*width)]<100)u-=sign*.018
        if(mask[row+Math.floor(u*width)]<90)continue
        const px=x+((i.flip?1-u:u)-.5)*w,y=top+fy*h,size=portion*w*(.91+.152*q)
        if(snow)kind='frosted'
        const variant=(o.id+k+n)%3,pattern=kind+variant
        let branch=this.branches.get(pattern)
        if(!branch){branch=sprig(kind,variant);this.branches.set(pattern,branch)}
        c.save();c.translate(px,y);c.scale(side,1)
        c.rotate(pitch+side*wind*(1-fy)*.148+.05*Math.sin(3.25*clock-q*9))
        c.globalAlpha=.79
        c.drawImage(branch,-size*.06,-size*.28,size,size*.75)
        c.restore()
        if(n>=3||fir||snow||n>0&&q>(autumn?.949:.317))continue
        const period=autumn?4.721:9.733
        const f1=((clock+q*18.716+o.id*.13)%period)/period
        const p=f1*(autumn?1.53:2.88)
        if(p>=1)continue
        const phi=clock*5.436+q*7,rx=(1+Math.abs(Math.cos(phi))*2.592)*w*.00945
        const dx=(K.windAt(a,x,i.y,1.7*p)+wind)*.5*p*39+Math.sin(phi*.53)*p*9
        const fx=px+side*size*.67+dx
        const fy2=y+size*.042+(i.y+6-y)*ease(p*1.252)+Math.sin(phi)*1.651
        c.globalAlpha=1-ease((p-.731)/.269)
        ellipse(c,fx,fy2,rx,1.17,autumn?(n%2?'#ef8528':'#ffd661'):'#bec255',phi*.453)
        c.globalAlpha=1
        this.leafCount++
      }
    }
    topple(c,f){
      const v=this.v
      if(!f||v.motion.quiet)return
      const t=Math.max(0,v.motion.now-f.at)
      if(t>1.685)return
      // A rigid trunk pivots at the cut. Acceleration increases on the
      // way down. Branches catch the crown before it rebounds and settles.
      const u=clamp(t/.738,0,1),after=Math.max(0,t-.738)
      const theta=1.381*(.141*u+.859*u*u)-.123*Math.exp(-after*8)*Math.abs(Math.sin(27*after))
      const dx=f.dir*Math.sin(theta)*f.h*.665,dy=-Math.cos(theta)*f.h*.665
      const alpha=1-ease((t-1.047)/.618)
      c.save()
      c.globalAlpha=alpha
      const w=f.w*(.51+u*.593)
      c.drawImage(v.images.shadow,f.x+dx-w*.71,f.y-6-w*.241,w*1.5,w*.498)
      c.save();c.translate(f.x,f.y-3)
      c.rotate(f.dir*theta)
      c.scale(f.flip?-1:1,1)
      c.drawImage(f.img,-f.w/2,-f.h*.928,f.w,f.h)
      c.restore()
      if(after>0&&after<.556){
        const p=after/.556
        for(let j=0;j<18;j++){
          const q=hash(j,f.id)
          const x=f.x+dx+Math.cos(j*2.399)*(11+q*41)*(.421+p)
          const y=f.y+dy*.328-5-Math.sin(pi*p)*(4+q*25)+p*8*Math.sin(j)
          c.globalAlpha=(1-p)*.86
          if(j<7)ellipse(c,x,y+3,7+8*p,5+4*p,'#dbbb8572')
          else ellipse(c,x,y,1.33+q*2,1.42,j%2?'#779529':'#cdb95e',q+11*p)
        }
      }
      c.restore()
    }
  }
  K.Woodland=Woodland
})(globalThis.KF)
