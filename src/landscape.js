'use strict'
;((K)=>{
  const {clamp,random,paths,goods}=K
  function surface(w,h){
    const canvas=document.createElement('canvas')
    canvas.width=w;canvas.height=h
    return canvas
  }
  function ellipse(ctx,x,y,rx,ry,color,angle=0){
    ctx.beginPath();ctx.ellipse(x,y,Math.max(.01,rx),Math.max(.01,ry),angle,0,Math.PI*2)
    ctx.fillStyle=color;ctx.fill()
  }
  function sprite(c,asset,x,y,width,anchor=.84,flip=false){
    const h=width*asset.height/asset.width
    if(flip){c.save();c.translate(x,y);c.scale(-1,1);x=0;y=0}
    c.drawImage(asset,-width/2+x,y-anchor*h,width,h)
    if(flip)c.restore()
  }
  function softShadow(){
    const tex=surface(200,100),c=tex.getContext('2d')
    c.scale(1,.5)
    const grad=c.createRadialGradient(100,100,0,100,100,100)
    grad.addColorStop(0,'rgba(20,21,6,.85)');grad.addColorStop(.58,'rgba(25,26,13,.55)')
    grad.addColorStop(1,'rgba(35,25,6,0)');c.fillStyle=grad;c.fillRect(0,0,200,200)
    return tex
  }
  // Static paint layers are generated only once per seed. Units and
  // harvestable objects are always independent, depth-sorted sprites.
  function roadMap(game,width,height){
    const {bridges,riverX,W,H}=game.terrain,local=(id,x,y)=>game.local(id,x,y)
    const mask=surface(width,height),c=mask.getContext('2d')
    c.scale(width/W,height/H)
    c.fillStyle='#000';c.fillRect(0,0,W,H)
    if(game.settings.heritage)return c.getImageData(0,0,width,height).data
    c.lineCap='round';c.lineJoin='round'
    function road(width,points){
      c.beginPath();c.moveTo(points[0].x,points[0].y)
      for(let i=1;i<points.length-1;i++){
        const p=points[i],q=points[i+1]
        c.quadraticCurveTo(p.x,p.y,(p.x+q.x)*.5,(p.y+q.y)*.5)
      }
      c.lineTo(points.at(-1).x,points.at(-1).y)
      for(let i=8;i>=0;i--){
        c.lineWidth=width*(.52+i*.124)
        c.strokeStyle='rgba(255,255,255,'+(.026+(8-i)*.058)+')'
        c.stroke()
      }
    }
    for(let id=0;id<game.teams.length;id++){
      const p=game.homes[id],sign=p.x<W/2?1:-1
      const pass=[...game.terrain.passes].sort((a,b)=>Math.abs(a-p.y)-Math.abs(b-p.y))[0]
      for(const [w,ps] of paths){
        if(w!==51){road(w,ps.map(([x,y])=>local(id,x,y)));continue}
        const x=bridges.length?riverX(pass):W/2
        road(w,[...ps.slice(0,-2).map(([x,y])=>local(id,x,y)),
          {x:x-sign*330,y:p.y+52},{x:x-sign*252,y:pass},{x:x+sign*90,y:pass}])
      }
      const post=game.posts[sign>0?0:1]
      road(22,[local(id,-25,60),local(id,-260,121),local(id,-458,63),{x:post.x+sign*156,y:post.y+Math.sign(p.y-H/2)*115},post])
      for(let i=11;i>=0;i--){
        const l=K.buildings.hall.r*(.94+i*.06)
        ellipse(c,p.x,p.y+4,l,l*.61,'rgba(255,255,255,'+(.034+(11-i)*.032)+')')
      }
    }
    for(const b of bridges){
      const x=riverX(b)
      road(44,[{x:x-190,y:b},{x:x+190,y:b}])
      if(b===bridges[0]||b===bridges[3]){
        for(const sign of [-1,1])road(24,[{x:x+175*sign,y:b},{x:x+333*sign,y:b},{x:x+520*sign,y:b+(b<H/2?190:-190)}])
      }
    }
    const pixels=c.getImageData(0,0,width,height).data
    mask.width=1;mask.height=1
    return pixels
  }
  function noiseField(rng){
    const values=new Float32Array(256*256)
    for(let i=0;i<values.length;i++)values[i]=rng()-.5
    return (x,y)=>{
      const i=x|0,j=y|0,ix=i&255,x2=(i+1)&255,iy=(j&255)<<8,y2=((j+1)&255)<<8
      const fx=x-i,fy=y-j
      return ((1-fx)*values[ix+iy]+fx*values[x2+iy])*(1-fy)+((1-fx)*values[ix+y2]+fx*values[x2+y2])*fy
    }
  }
  function texture(c,images,rng,game){
    const {riverX,waterRadius,W,H}=game.terrain,{width,height}=c.canvas
    // Alternate identical texture edges, avoiding a grid even at distant zoom.
    for(let x=0;x*952<W;x++)for(let y=0;y*708<H;y++){
      c.save();c.translate((x+x%2)*952,(y+y%2)*708);c.scale(x%2?-1:1,y%2?-1:1)
      c.drawImage(images.grass,0,0,952,708);c.restore()
    }
    const season=game.mission?.chapter
    const mask=roadMap(game,width,height),image=c.getImageData(0,0,width,height),pixels=image.data,noise=noiseField(rng)
    let index=0
    for(let row=0;row<height;row++){
      const y=row*H/height,mid=riverX(y),radius=waterRadius(y),isle=game.terrain.shore?.(y)
      for(let col=0;col<width;col++,index+=4){
        const x=col*W/width
        const large=noise(x*.006,y*.009),middle=noise(x*.024,y*.034),fine=noise(x*.089,y*.13)
        const grain=rng()-.5,light=large*42+middle*28+fine*12+grain*11
        const green=pixels[index+1]-134
        let r=110+(pixels[index]-89)*.69+light*1.2,
            g=151+green*.76+light*.89,
            b=63+pixels[index+2]*.72+light*.32
        const bank=game.terrain.bank?game.terrain.bank(x,y):isle?Math.max(Math.abs(x-mid)-radius,isle.radius-Math.abs(x-isle.x)):Math.abs(x-mid)-radius
        if(game.map==='pass'||game.map==='highlands'){
          const stone=clamp((197-Math.abs(x-mid))/173+middle*.6,.0,1)
          r+=stone*17-8;g-=stone*22+9;b+=stone*19+5
        }else if(game.map==='lakes'){
          r+=12;g+=6;b+=3
        }
        if(game.terrain.type==='oasis'){
          const sand=clamp((bank+middle*145-46)/210,0,1)
          r+=sand*100;g+=sand*21;b+=sand*15
        }
        if(game.terrain.type==='forest'||game.terrain.type==='highwood'){g-=12;r-=23;b-=5}
        if(game.terrain.type==='goldfields'||game.terrain.type==='meadow'){r+=22;g+=7}
        if(game.map==='plains'){r+=12;g+=5;b-=6}
        if(game.map==='coast'){r+=16;g+=8;b-=5}
        if(bank>=0&&game.terrain.shading){
          const shade=game.terrain.shading(x,y)
          r+=shade*1.06;g+=shade;b+=shade*.7
        }
        if(mask[index]>0||bank<20){
          const base=mask[index]/255
          const road=clamp(base*1.3-.08+(fine*.6+grain*.44+middle*.44)*Math.min(1,base*5),0,1)
          const sand=clamp(1-(bank+fine*5+grain*4+middle*9)/15,0,1)
          const f=Math.max(sand,road)
          if(f>0){
            const d=green*.57+large*25+middle*20+fine*15+grain*25
            const moss=sand>road?10:0
            r+=(204+d-moss-r)*f;g+=(170+d-moss*.5-g)*f;b+=(110+d-b)*f
          }
        }
        if(bank<0){
          const edge=clamp(-bank/25,0,1),deep=clamp((-bank-14+middle*24+large*32)/64,0,1)
          const n=noise(x*.056,y*.36)*11+noise(x*.023,y*.14)*9+fine*8+grain*7
          const froth=Math.max(0,1-Math.abs(bank+2+fine*3)*.53)*(62+55*grain)
          r=91-46*edge-24*deep+n+froth;g=183-26*edge-55*deep+n+froth;b=177-3*edge-29*deep+n+froth
        }
        if(season===2&&bank>=0){
          const trail=mask[index]/255
          const drift=light*.85+green*.33-(trail*51)
          r=177+drift+trail*23;g=199+drift;b=220+drift*.73-trail*35
        }else if(season===1&&bank>=0){
          r+=20;g-=12;b-=6
        }
        pixels[index]=r;pixels[index+1]=g;pixels[index+2]=b
      }
    }
    c.putImageData(image,0,0)
    return mask
  }
  function landscape(game,images){
    // A large world is 30 MP. Cap only the ground texture, keeping the
    // actual geometry, units and buildings at full size on all displays.
    const {riverX,waterRadius,bridges,wet,W,H,scale}=game.terrain
    const factor=Math.min(1,1.25/scale)
    const canvas=surface(W*factor,H*factor),c=canvas.getContext('2d',{alpha:false})
    c.scale(factor,factor)
    const rng=random(game.seed*137),mask=texture(c,images,rng,game)
    const shade=images.shadow
    c.imageSmoothingQuality='high'
    // Patches of wildflowers, blades, twigs, pebbles and bare soil.
    for(let i=0;i<(game.mission?.chapter===2?0:7400*scale);i++){
      const x=rng()*W,y=rng()*H
      if(wet(x,y,6))continue
      const worn=mask[((y*factor|0)*canvas.width+(x*factor|0))*4]
      if(worn>55){
        for(let p=0;p<7;p++){
          const xx=x+rng()*38-19,yy=y+rng()*26-13,r=rng()*2.9+.63
          ellipse(c,xx,yy,r,r*.5,'rgba(94,66,31,.41)')
          ellipse(c,xx-.5,yy-.8,r*.85,r*.4,'rgba(254,229,184,.6)')
        }
        continue
      }
      if(rng()<.086){
        const size=13+rng()*38
        c.globalAlpha=.55+rng()*.43
        sprite(c,images.flowers,x,y,size,.74,rng()>.5);c.globalAlpha=1
      }else{
        const tone=['#fff0ad','#ffc847','#f5ebde','#a4ccf0'][Math.floor(rng()*4)]
        const chance=rng()
        for(let j=0;j<11;j++){
          const xx=x+rng()*37-18,yy=y+rng()*23-11,s=rng()*2+.55
          c.strokeStyle=rng()>.46?'rgba(42,74,24,.35)':'rgba(232,232,127,.5)'
          c.lineWidth=.95;c.beginPath();c.moveTo(xx,yy);c.lineTo(xx+(rng()-.5)*4,yy-s*1.45);c.stroke()
          if(chance>.85&&rng()>.52)ellipse(c,xx,yy-s,s*.64,s*.49,tone)
        }
      }
    }
    for(let i=0;i<2300*scale;i++){
      const y=rng()*H,d=rng(),x=riverX(y)+(rng()>.5?-1:1)*(waterRadius(y)+d*29-16)
      if(waterRadius(y)<=0||bridges.some(by=>Math.abs(by-y)<21))continue
      const r=.58+rng()*4
      ellipse(c,x+1,y+1,r*1.08,r*.6,'rgba(30,46,41,.4)')
      ellipse(c,x,y,r,r*.6,d>.36?'rgba(184,175,143,.8)':'rgba(138,194,174,.63)')
      ellipse(c,x-r*.21,y-r*.3,r*.65,r*.21,'rgba(253,234,208,.57)')
    }
    for(let side of [-1,1]){
      for(let y=0;y<=H;y+=7+rng()*14){
        if(waterRadius(y)<=0||bridges.some(b=>Math.abs(y-b)<33))continue
        const x=riverX(y)+side*(waterRadius(y)+rng()*13-7)
        const type=rng()>.45?'shore':'reeds',w=type==='reeds'?14+rng()*27:19+rng()*54
        c.drawImage(shade,x-w*.6,y-w*.16,w*1.28,w*.43)
        sprite(c,images[type],x,y,w,.82,rng()>.5)
      }
    }
    for(const y of bridges){
      const x=riverX(y)
      c.globalAlpha=.6;c.drawImage(shade,x-178,y-42,369,152);c.globalAlpha=1
      sprite(c,images.bridge,x,y,316,.41)
    }
    for(const d of game.decor){
      if(d.solid)continue
      if(d.type==='field'){
        c.drawImage(shade,d.x-d.w*.64,d.y-d.w*.34,d.w*1.38,d.w*.74)
      }
      sprite(c,images[d.type],d.x,d.y,d.w,d.type==='field'?.5:.84,d.flip)
    }
    // Keep the woodland floor cool and darker than the open meadow.
    // The dense woods already have overlapping live canopy shadows.
    // Leave only a light ground tint so cleared land stays usable.
    c.globalAlpha=game.settings.marches?.105:.49
    for(const n of game.nodes){
      if(goods[n.type]!=='wood'||!n.amount)continue
      c.drawImage(shade,n.x-n.w*.93,n.y-n.w*.61,n.w*2.12,n.w*1.05)
    }
    c.globalAlpha=1
    return canvas
  }
  // Some of the older guild portraits include a light matte in the
  // antialiased outer margin. Suppress only neutral pixels connected to
  // that margin. Interior limestone, murals and windows remain opaque.
  function trimMatte(rgba,width,height){
    const n=width*height,queued=new Uint8Array(n),open=new Uint32Array(n)
    let count=0
    const push=j=>{
      if(!queued[j]){queued[j]=1;open[count++]=j}
    }
    for(let i=0;i<width;i++){push(i);push(n-width+i)}
    for(let i=0;i<n;i+=width){push(i);push(i+width-1)}
    for(let i=0;i<count;i++){
      const j=open[i],k=j*4
      if(rgba[k+3]>6){
        const r=rgba[k],g=rgba[k+1],b=rgba[k+2]
        const lo=Math.min(r,g,b),d=Math.max(r,g,b)-lo
        const whiteness=clamp((lo-167)*.025,0,1)*clamp((64-d)*.043,0,1)
        if(whiteness<.06)continue
        rgba[k+3]*=1-whiteness
        if(whiteness<.49)continue
      }
      if(j%width>0)push(j-1)
      if(j%width<width-1)push(j+1)
      if(j>=width)push(j-width)
      if(j<n-width)push(j+width)
    }
  }
  // Mount the realm pennant at the rear of the chassis. Drawing it into
  // the same layer keeps the hit mask, flip, shadow and tint in register.
  const standards={onager:[.52,.393,.42],scorpion:[.449,.346,.32],bombard:[.11,.452,.342]}
  function withStandard(key,img,flag){
    const [px,py,width]=standards[key],{width:w,height:h}=img
    const out=surface(w,h),ctx=out.getContext('2d')
    const size=width*w
    // The near side of the cannon carriage is in front of the barrel.
    if(key==='bombard')ctx.drawImage(img,0,0)
    ctx.drawImage(flag,0,0,flag.width,flag.height*.775,w*px-size*.14,h*py-size*.85,size,size*.85)
    if(key!=='bombard')ctx.drawImage(img,0,0)
    return out
  }
  async function loadArt(showLobby){
    const images={shadow:softShadow()},masks={}
    // Bound concurrent data-URL decodes. With all atlases submitted at
    // once WebKit can stall at startup even though every sprite is valid.
    async function decode([key,url]){
      let img=new Image()
      img.src=url
      await img.decode()
      if(standards[key]){
        await pennant
        img=withStandard(key,img,images.flag)
      }
      images[key]=img
      if(key==='grass'||key==='valley'||key.startsWith('saga'))return
      const {width:w,height:h}=img
      // Loading every era, colour and mask at once costs three full canvas
      // copies per sprite, even before the first game. Keep the original and
      // only paint the variants that actually appear on the current map.
      function sample(){
        const canvas=surface(w,h),ctx=canvas.getContext('2d',{willReadFrequently:true})
        ctx.drawImage(img,0,0)
        const pixels=ctx.getImageData(0,0,w,h)
        canvas.width=canvas.height=1
        return pixels
      }
      let matte
      const haze=/^(reinforced|paladin[01]|merchant|boar)$/.test(key)
      if(haze||/^guild[0-7]$/.test(key)){
        matte=sample()
        if(haze){
          // These older plates have a translucent rectangular backing.
          // Preserve opaque armour, including white trim and highlights.
          const threshold=key==='merchant'||key==='boar'?93:173
          for(let i=3;i<matte.data.length;i+=4){
            const a=matte.data[i]
            if(a<240)matte.data[i]=clamp((a-threshold)/(240-threshold),0,1)*a
          }
        }else trimMatte(matte.data,w,h)
        const clean=surface(w,h)
        clean.getContext('2d').putImageData(matte,0,0)
        images[key]=clean
      }
      Object.defineProperty(masks,key,{configurable:true,enumerable:true,get(){
        const data=(matte||sample()).data,mask=new Uint8Array(w*h)
        for(let i=0;i<mask.length;i++)mask[i]=data[i*4+3]
        Object.defineProperty(masks,key,{value:mask})
        return mask
      }})
      if(!/^(era|wall|watchman|levy|leather|mailguard|royalguard|imperialguard|fieldbow|chiefbow|trailrider|pathrider|elephant|yeoman|repeater|hall|house|barracks|mill|stable|forge|tower|market|villager|guard|archer|knight|ram|crest|flag|site|helm|chapel|castle|healer|scout|veteran|ranger|lumber|range|workshop|mine|gate|woodGate|trader|citadel|reinforced|paladin|university|wonder|dock|fishing|ferry|galley|merchant|king|spear|skirm|border|warden|woodland|rider|gunner|onager|scorpion|bombard|galleon|blastShip|fireShip|engine|apiary|croft|pasture|roofWorks|guild|estate|harborGuard|mountain|envoy|nomarch|herald|courier|cutter|flagship|caravel|trawler|netFarm)/.test(key))return
      for(let id=1;id<K.colors.length;id++){
        const name=key+'_'+id
        Object.defineProperty(images,name,{configurable:true,enumerable:id<4,get(){
          const variant=surface(w,h),ctx=variant.getContext('2d')
          const pixels=matte?ctx.createImageData(w,h):sample(),data=pixels.data
          if(matte)data.set(matte.data)
          const hue=id>=4&&K.colors[id].slice(1).match(/../g).map(v=>parseInt(v,16))
          for(let i=0;i<data.length;i+=4){
            const r=data[i],g=data[i+1],b=data[i+2]
            if(!data[i+3]||b-r<=10||b-g<=5)continue
            if(hue){
              const f=clamp((b-r-8)/34,0,1),light=clamp((b+.09*g)/211,.19,1.13)
              for(let n=0;n<3;n++)data[i+n]=data[i+n]*(1-f)+hue[n]*light*f
            }else if(b-r>11&&b-g>6&&b>r*1.1){
              const f=clamp((b-r-10)/34,0,1)
              data[i]=r*(1-f)+(id===1?b*1.1:id===2?r*.52+g*.29:r*.48+b*.59)*f
              data[i+1]=g*(1-f)+(id===1?r*.61+g*.29:id===2?b*.92:r*.83)*f
              data[i+2]=b*(1-f)+(id===1?r*.69+g*.23:id===2?g*.86+r*.14:b*1.01)*f
            }
          }
          ctx.putImageData(pixels,0,0)
          Object.defineProperty(images,name,{value:variant})
          return variant
        }})
      }
    }
    async function prepare(pending,count){
      async function next(){
        while(pending.length)await decode(pending.pop())
      }
      const results=await Promise.allSettled(Array.from({length:count},next))
      const failed=results.find(r=>r.status==='rejected')
      if(failed)throw failed.reason
    }
    const pennant=decode(['flag',K.art.flag])
    await Promise.all([pennant,prepare(Object.entries(K.art).filter(([name])=>name!=='flag'),24)])
    if(K.web){
      showLobby?.({images,masks})
      await K.web.load(entries=>prepare(entries,8))
    }
    return {images,masks}
  }
  Object.assign(K,{surface,ellipse,sprite,landscape,loadArt})
})(globalThis.KF)
