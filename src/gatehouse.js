'use strict'
// The gate is drawn in the same world coordinates as the curtains. Two
// masonry planes let a rider pass under the arch without fading the wall.
;((K)=>{
  const {clamp,ASPECT}=K
  const light=['#c2996e','#d7b787','#c4a27d','#cdb595','#c6a681','#d1b48c','#bca17f','#dbc29e']
  const shade=['#7e6b60','#867667','#806858','#947a68','#846c59','#74635c','#927a67','#988272']
  const cache=new Map(),wounds=new WeakMap(),movement=new WeakMap(),masks=new WeakMap()
  const flags=['#1e4393','#ab3021','#1b8357','#7337aa','#cb8217','#0f849b','#b93470','#cb581b']
  function line(c,x,y,x2,y2,col,width=.6){
    c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.strokeStyle=col;c.lineWidth=width;c.stroke()
  }
  function poly(c,pts,fill,edge,width=.5){
    c.beginPath();for(const p of pts)c.lineTo(...p);c.closePath()
    c.fillStyle=fill;c.fill()
    if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke()}
  }
  function rect(c,x,y,w,h,fill,edge){
    c.fillStyle=fill;c.fillRect(x,y,w,h)
    if(edge){c.strokeStyle=edge;c.lineWidth=.58;c.strokeRect(x,y,w,h)}
  }
  function badge(c,x,y,col){
    rect(c,x-6,y,13,18,'#27170569')
    poly(c,[[x-5,y],[x+5,y],[x+5,y+14],[x,y+18],[x-5,y+14]],col,'#ecc570',1)
    line(c,x-6,y,x+6,y,'#ffda85',1.6)
    poly(c,[[x-2.7,y+7],[x,y+2.7],[x+2.7,y+7],[x,y+11.5]],'#ffda79','#956537',.36)
  }
  function fracture(c,x,y,scale,dir){
    const points=[[0,0],[.9,3],[-1.1,5],[1.8,7.4],[.3,11],[2.6,15.3]]
    const stroke=(dx,col,w)=>{
      c.beginPath();for(const [u,v] of points)c.lineTo(x+dx+dir*u*scale,y+v*scale)
      c.moveTo(x+dx+dir*1.8*scale,y+7.4*scale);c.lineTo(x+dx+dir*4*scale,y+8*scale);c.lineTo(x+dx+dir*5*scale,y+11*scale)
      c.lineWidth=w*scale;c.strokeStyle=col;c.stroke()
    }
    stroke(.6,'#ffdb9bba',1.4);stroke(0,'#3c251a',1.15)
  }
  // Each damage step reuses the previous chips. Repair restores the exact
  // healthy silhouette, also on the small, staggered north-south segments.
  function brokenWall(image,stage,wood){
    let set=wounds.get(image)
    if(!set)wounds.set(image,set=[])
    if(set[stage])return set[stage]
    const canvas=K.surface(image.width,image.height),c=canvas.getContext('2d')
    c.drawImage(image,0,0)
    const w=canvas.width,h=canvas.height,raw=c.getImageData(0,0,w,h).data,scale=w/60
    const cols=[]
    for(let x=0;x<w;x++){
      let a=0,b=h-1
      while(a<h&&raw[(a*w+x)*4+3]<160)a++
      while(b>a&&raw[(b*w+x)*4+3]<160)b--
      if(b-a>scale*5)cols.push([x/scale,a/scale,b/scale])
    }
    c.scale(scale,scale)
    if(cols.length)for(let j=0;j<stage;j++){
      const [x,top,bottom]=cols[Math.floor(cols.length*[.35,.71,.54][j])]
      const cut=wood?4+j*3:3+j*2
      c.globalCompositeOperation='destination-out'
      poly(c,[[x-3,0],[x+3.6,0],[x+3.2,top+cut*.86],[x+1,top+cut*.62],[x-.9,top+cut],[x-3,top+cut*.42]],'#000')
      c.globalCompositeOperation='source-atop'
      const y=top+(bottom-top)*[.43,.24,.62][j]
      const wash=c.createRadialGradient(x,y,0,x,y,9+j*2)
      wash.addColorStop(0,'#372219ad');wash.addColorStop(1,'#48250d00')
      rect(c,x-14,y-14,28,28,wash)
      if(wood){
        line(c,x-2,top+cut,x-.6,bottom-1,'#2f1a10',1)
        line(c,x-.7,top+cut,x,bottom-3,'#fce498',.7)
      }else{
        fracture(c,x,y-3,.7+j*.18,j===1?-1:1)
        if(j)poly(c,[[x-3,y-4],[x+3.5,y-4],[x+3,y-.6],[x-1,y],[x-3,y-1]],'#513d2e','#dfc094')
      }
    }
    set[stage]=canvas
    return canvas
  }
  function geometry(orientation,wood){
    const k=orientation==='ew'?0:orientation==='ns'?1.42:Math.PI/4
    const a=Math.cos(k),b=Math.sin(k)
    const width=orientation==='ns'?76:112,base=orientation==='ew'?18:44
    const top=(wood?67:84)+base
    return {a,b,width,base,top,height:top+base,wood,orientation}
  }
  function paint(c,g,stage,color,back){
    const {a,b,wood}=g
    let seed=19503
    const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
    const map=(s,n,z)=>[a*s-b*n,ASPECT*(b*s+a*n)-z]
    function face(s,n,side,draw){
      const p=map(s,n,0)
      c.save()
      c.transform(side?-b:a,(side?a:b)*ASPECT,0,1,p[0],p[1])
      draw();c.restore()
    }
    function roof(x,y,w,d,z,col){
      poly(c,[map(x,y,z),map(x+w,y,z),map(x+w,y+d,z),map(x,y+d,z)],col,'#594330')
    }
    function courses(w,h,dark=false){
      const colors=dark?shade:light
      rect(c,0,-h,w,h,dark?'#554332':'#6b513c')
      for(let row=0;row<h/4;row++){
        for(let i=row%2?-4.66:0;i<w-.1;i+=9.32){
          const x=Math.max(0,i),y=-(row+1)*4,width=Math.min(i+9.32,w)-x
          rect(c,x,y,width,4,colors[Math.floor(rand()*8)],'#4b3829bd')
          line(c,x+.3,y+.41,x+width-.4,y+.41,dark?'#d5bd9970':'#ffedc9ba',.66)
          for(let j=0;j<9;j++)rect(c,x+.2+rand()*(width-.8),y+.3+rand()*3,.26+rand()*.49,.41,rand()<.5?'#40231335':'#ffebbc6d')
        }
      }
      const fade=c.createLinearGradient(0,-h,0,0)
      fade.addColorStop(0,'#3523109e');fade.addColorStop(.21,'#42231000')
      fade.addColorStop(.72,'#60472d00');fade.addColorStop(1,'#291e15b0')
      rect(c,0,-h,w,h,fade)
      for(const y of [-h,-3.4]){
        rect(c,-.2,y,w+.4,3.1,dark?'#7b6755':'#d0b384','#5f442b')
        line(c,0,y+.48,w,y+.48,dark?'#c6ad87':'#ffe4ac',.9)
      }
    }
    function block(x,n,z,w,d,broken=false){
      const h=broken?1.5:6.5
      if(b>.01)face(x+w,n,true,()=>rect(c,0,-z-h,d,h,'#8c745d','#533e30'))
      if(a>.01)face(x,n+d,false,()=>rect(c,0,-z-h,w,h,'#bea17f','#533e30'))
      roof(x-.3,n-.25,w+.6,d+.5,z+h,broken?'#9b8164':'#f2d8ac')
      if(!broken)line(c,...map(x,n+d,z+h),...map(x+w,n+d,z+h),'#ffedc9',.9)
    }
    function timber(w,h,side=false){
      const grain=c.createLinearGradient(0,0,w,0)
      for(const [f,col] of [[0,'#5a341d'],[.2,'#d89a53'],[.44,'#ad682f'],[1,'#4d2814']])grain.addColorStop(f,col)
      rect(c,0,-h,w,h,side?'#704225':grain,'#3a281d')
      for(let i=0;i<9;i++){
        const x=rand()*w,y=-rand()*h
        line(c,x,y,x+.44,Math.min(0,y+rand()*19),rand()<.5?'#f1cf834d':'#43281099',.43)
      }
      for(const y of [-h+6,-7]){
        rect(c,0,y,w,2.4,'#3b3027','#231b19')
        rect(c,w/2-.5,y+.43,1.1,.9,'#fee4a5')
      }
    }
    if(back){
      c.save();c.transform(a,b*ASPECT,-b,a*ASPECT,0,0)
      c.scale(wood?41:55,wood?21:27)
      const soft=c.createRadialGradient(0,0,.25,0,0,1)
      soft.addColorStop(0,'#291c0d80');soft.addColorStop(.66,'#2e1e0f63');soft.addColorStop(1,'#31230f00')
      rect(c,-1,-1,2,2,soft);c.restore()
    }
    const n=back?-10:10
    if(wood){
      for(const dir of [-1,1]){
        const x=dir<0?-33:21
        for(let k=0;k<2;k++){
          const h=56+(dir<0?1:0)-k*3-(stage>=2&&dir===1&&k?8:0)
          if(b>.01)face(x+k*6+6,n-7,true,()=>timber(7,h,true))
          face(x+k*6,n,false,()=>timber(6,h));roof(x+k*6,n-7,6,7,h,'#e4b780')
        }
      }
      if(!back){
        roof(-33,-10,66,14,54,'#83522e')
        for(let j=-31;j<=31;j+=5)roof(j,-9,4.4,13,54.1,'#ad7746')
      }
      face(-34,n,false,()=>{
        // A raised lintel and two braces leave room for a mounted rider.
        c.translate(0,-11)
        for(const x of [12,56]){
          const j=x===12?1:-1
          poly(c,[[x,-28],[x,-33],[x+j*6,-39],[x+j*11,-39]],'#a06b37','#442813')
          line(c,x,-29,x+j*9,-38,'#dfac6d',.88)
        }
        rect(c,0,-43,68,7,'#8b512b','#402410')
        for(let j=0;j<12;j++)line(c,rand()*32,-42+rand()*5,35+rand()*31,-42+rand()*5,'#dfac6d75',.39)
        for(const x of [6,62])rect(c,x-1,-42,2.3,5,'#483626','#2f2019')
        if(!back){
          badge(c,34,-43,color)
          if(stage)fracture(c,55,-43,.48,-1)
        }
      })
      roof(-34,n-6,68,6,54,'#d9a764')
      return
    }
    if(back&&b>.01){
      // Soffit of the arch, including the shaded stone faces seen from
      // oblique angles. Leave the centre clear all the way to the ground.
      for(let j=0;j<18;j++){
        const p=(t,d)=>map(20*Math.cos(t),d,32+20*Math.sin(t))
        const t=j*Math.PI/18,u=(j+1)*Math.PI/18
        poly(c,[p(t,-10),p(u,-10),p(u,10),p(t,10)],j%2?'#584530':'#635143','#3f3022')
      }
      face(-20,-10,true,()=>courses(20,32,true))
    }
    face(-25,n,false,()=>{
      c.save();c.beginPath();c.moveTo(0,0);c.lineTo(0,-60);c.lineTo(50,-60);c.lineTo(50,0)
      c.lineTo(45,0);c.lineTo(45,-32);c.arc(25,-32,20,0,Math.PI,true);c.lineTo(5,0);c.closePath();c.clip()
      courses(50,60,back)
      for(let j=0;j<13;j++){
        const p=(t,r)=>[25+Math.cos(t)*r,-32-Math.sin(t)*r]
        const t=j*Math.PI/13,u=(j+1)*Math.PI/13
        poly(c,[p(t,20),p(t,25),p(u,25),p(u,20)],j===6?'#ffdc8a':light[(j*3)%8],'#503922',.55)
        line(c,...p(t,24.6),...p(u,24.6),'#ffedca',.64)
      }
      c.restore()
    })
    if(back)roof(-23,-13,46,23,60,'#96805f')
    for(let j=0;j<4;j++)block(-19.5+j*11,n-4,60,6,4,stage>1&&j===1)
    for(const side of [-1,1]){
      const x=side<0?-44:20,base=back?-16:0
      if(b>.01)face(x+24,base,true,()=>{
        courses(16,68,true)
        rect(c,7,-52,2.5,11,'#211c19','#ac9679')
        if(!back&&a<.32)badge(c,8,-33,color)
        if(stage>1)fracture(c,9,-43,1.3,-1)
      })
      if(!back)face(x,16,false,()=>{
        courses(24,68)
        rect(c,10,-57,4,12,'#f1d6a9')
        rect(c,10,-57,3,11,'#38291e')
        badge(c,12,-39,color)
        if(stage&&side===1)fracture(c,5.3,-60,1.24,1)
        if(stage>1&&side===-1)fracture(c,18,-29,1.35,-1)
        if(stage===3){
          rect(c,5,-13,10,4,'#402d20','#897252')
          fracture(c,12,-19,.96,-1)
        }
      })
      roof(x,base,24,16,68,back?'#9c856d':'#a88e6f')
      for(let j=0;j<3;j++)block(x+j*9.33,back?-16:11,68,5.34,5,
        (stage>=2&&side===1&&j===1)||(stage===3&&side===-1&&j===0))
      for(const edge of [x,x+18.7])block(edge,back?-6:1,68,5.3,5,stage===3&&side===1)
    }
  }
  function door(c,g,lift,locked){
    const {a,b,wood}=g
    if(wood){
      const angle=lift*Math.PI*.48
      for(const sign of [-1,1]){
        c.save()
        const u=-sign*Math.cos(angle),v=-Math.sin(angle)
        c.transform(a*u-b*v,(b*u+a*v)*ASPECT,0,1,sign*21*a,sign*21*b*ASPECT)
        for(let i=0;i<6;i++){
          rect(c,i*3.5,-48,3.5,48,i%2?'#84512b':'#965b2c','#472611')
          line(c,i*3.5+.6,-47,i*3.5+.6,-1,'#d59751',.66)
        }
        for(const y of [-43,-8]){
          rect(c,0,y,20,2.8,'#372f2b','#221a17')
          for(let x=1;x<20;x+=5)rect(c,x,y+.8,1.2,1,'#caa577')
        }
        line(c,1,-5,19,-41,'#43250c',3.4);line(c,1,-5,19,-41,'#c18644',2)
        c.restore()
      }
    }else{
      c.save();c.transform(a,b*ASPECT,0,1,0,0)
      c.beginPath();c.rect(-21,-58,42,60);c.clip();c.translate(0,-48*lift)
      for(let x=-18;x<20;x+=6){
        rect(c,x-1.15,-58,2.3,54,'#30241f','#1d1916')
        line(c,x-.55,-56,x-.55,-4,'#aa8c6c',.78)
        poly(c,[[x-1.3,-5],[x+1.3,-5],[x,-.5]],'#514333','#221e1b')
      }
      for(let y=-47;y<=-4;y+=8){
        rect(c,-21,y,42,2,'#4b3424','#251b17')
        line(c,-21,y,21,y,'#977957',.74)
        for(let x=-18;x<=18;x+=6)rect(c,x-.58,y+.4,1.13,1,'#cfb084')
      }
      c.restore()
    }
    if(locked){
      c.strokeStyle='#f5c765';c.lineWidth=2;c.beginPath();c.arc(0,-21,3.9,Math.PI,0);c.stroke()
      rect(c,-5.5,-21,11,9,'#ebaf42','#382010');rect(c,-1,-18,2,4,'#4b321e')
    }
  }
  function template(orientation,wood,stage,team){
    const key=[orientation,wood,stage,team].join('/')
    if(cache.has(key))return cache.get(key)
    const g=geometry(orientation,wood)
    function layer(back){
      const canvas=K.surface(g.width*3,g.height*3),c=canvas.getContext('2d')
      c.scale(3,3);c.translate(g.width/2,g.top)
      paint(c,g,stage,flags[team]||flags[0],back)
      return canvas
    }
    g.back=layer(true);g.front=layer(false)
    if(cache.size>=32)cache.delete(cache.keys().next().value)
    cache.set(key,g)
    return g
  }
  function prepare(v,i,shape){
    const {o}=i
    const f=o.ghost?1:o.hp/v.maxHealth(o)
    const stage=f<.24?3:f<.48?2:f<.77?1:0
    if(!K.isGate(o.type)){
      if(stage){i.img=brokenWall(i.img,stage,o.type==='palisade');i.damaged=true}
      return
    }
    const g=template(shape.orientation,o.type==='woodGate',stage,o.team)
    const open=o.ghost?/Arch$/.test(i.key):o.open&&!o.locked
    const target=open?1:0,t=v.motion.now
    let state=movement.get(o)
    if(!state||v.motion.quiet||o.ghost||t<state.at)movement.set(o,state={at:t,lift:target})
    const step=(t-state.at)/(g.wood?.54:.42)
    state.lift+=clamp(target-state.lift,-step,step);state.at=t
    const lift=state.lift*state.lift*(3-2*state.lift)
    Object.assign(i,{portal:g,liftDoor:lift,locked:o.ghost?/Locked$/.test(i.key):!!o.locked,
      img:g.front,w:g.width,h:g.height,anchor:g.top/g.height,top:i.y-g.top,flip:!!shape.diagFlip,
      rearDepth:i.y-13,depth:i.y+13})
  }
  function arrange(v){
    const gates=v.items.filter(i=>i.portal)
    if(!gates.length)return gates
    const actors=v.items.filter(i=>i.o.kind==='unit')
    const curtains=v.items.filter(i=>!i.portal&&i.o.done&&K.isBarrier(i.o.type))
    for(const gate of gates){
      const {a,b,orientation}=gate.portal
      // Adjacent curtains need to meet the piers, not overlap the opening.
      for(const item of curtains){
        if(Math.abs(item.x-gate.x)>33||Math.abs(item.y-gate.y)>23)continue
        if(orientation==='ew'&&Math.abs(item.x-gate.x)===K.half&&Math.abs(item.y-gate.y)<1){
          if(item.x<gate.x)item.cutRight=gate.x-21
          else item.cutLeft=gate.x+21
        }
        if(orientation==='diag'&&item.depth>gate.y)item.depth=gate.depth-.5
      }
      for(const person of actors){
        const x=(person.x-gate.x)*(gate.flip?-1:1),y=(person.y-gate.y)/ASPECT
        if(Math.abs(x)>66||Math.abs(y)>66)continue
        const along=a*x+b*y,through=a*y-b*x
        if(Math.abs(along)>24||Math.abs(through)>42)continue
        person.depth=gate.y+through*.76+along*.012
        ;(gate.crossing??=[]).push(person)
      }
    }
    return gates.sort((x,y)=>x.rearDepth-y.rearDepth)
  }
  function draw(c,i,back){
    const g=i.portal
    c.save();c.translate(i.x,i.y)
    if(i.flip)c.scale(-1,1)
    if(i.o.ghost)c.globalAlpha*=.68
    if(!back)door(c,g,i.liftDoor,i.locked)
    c.drawImage(back?g.back:g.front,-g.width/2,-g.top,g.width,g.height)
    c.restore()
  }
  function preview(c,pos,shape,team){
    const i={portal:template(shape.orientation,pos.type==='woodGate',0,team),o:pos,flip:!!shape.diagFlip,
      x:pos.x+(shape.dx||0),y:pos.y+(shape.dy||0),liftDoor:0}
    draw(c,i,true);draw(c,i,false)
  }
  function opaque(i,u,v){
    const g=i.portal
    if(i.flip)u=1-u
    const x=(u-.5)*g.width,y=v*g.height-g.top
    if(Math.abs(x)<21*g.a+1&&y<g.b*ASPECT*x/g.a&&y>g.b*ASPECT*x/g.a-48&&i.liftDoor<.5)return true
    let mask=masks.get(g)
    if(!mask){
      const canvas=K.surface(g.width,g.height),c=canvas.getContext('2d')
      for(const image of [g.back,g.front])c.drawImage(image,0,0,g.width,g.height)
      masks.set(g,mask=c.getImageData(0,0,g.width,g.height).data)
    }
    return mask[4*(Math.floor(v*g.height)*g.width+Math.min(g.width-1,Math.floor(u*g.width)))+3]>50
  }
  // Use the very same masonry in a gate portrait, on a plan and on the map.
  // Generate only the material and lock states the player actually sees.
  const icons=new Map()
  function icon(key,team=0){
    if(!/^(?:era(?:Stone|Wood)(?:Doors|Arch|Locked)|(?:gate|woodGate)(?:Open|Locked)?)$/.test(key))return
    const wood=/wood/i.test(key),liftDoor=/(?:Open|Arch)$/.test(key)?1:0,locked=key.endsWith('Locked')
    const id=[wood,liftDoor,locked,team].join('/')
    if(!icons.has(id)){
      const canvas=K.surface(204,204),c=canvas.getContext('2d')
      c.scale(2,2)
      const item={x:51,y:wood?82:90,portal:template('ew',wood,0,team),liftDoor,locked,o:{}}
      draw(c,item,true);draw(c,item,false)
      icons.set(id,canvas.toDataURL('image/png'))
    }
    return icons.get(id)
  }
  K.gatehouse={prepare,arrange,draw,preview,opaque,icon}
})(globalThis.KF)
