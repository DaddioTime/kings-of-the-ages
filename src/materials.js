'use strict'
// A finite weather history makes the same roof look the same after seeking
// in a replay. Neither water nor snow is saved in the simulation.
;((K)=>{
  const {clamp}=K,pi=Math.PI,hash=(x,y)=>K.hashLeaf(x,y)
  const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)}
  K.deposits=(g,clock=g.clock)=>{
    let wet=0,snow=0,roof=0
    const first=Math.max(0,clock-360),size=3
    for(let t=first;t<clock;t+=size){
      const dt=Math.min(size,clock-t),air=K.forecast(g,t+dt*.5)
      // Sheltered roof valleys retain snow after open ground clears.
      // Exponential loss lets a replay reconstruct it from a bounded window.
      roof=1-(1-roof)*Math.exp(-dt*air.snow*.044)
      roof*=Math.exp(-dt*(.0068*air.clear+.034*air.rain+.004*air.mist))
      wet=clamp(wet+dt*(air.rain*.067-air.clear*.029-air.mist*.009-air.snow*.02),0,1)
      snow=clamp(snow+dt*(air.snow*.0189-air.rain*.024-air.clear*.009-air.mist*.002),0,1)
    }
    return {wet,cover:snow,roof}
  }
  // Sampling the untinted source preserves architectural features when e.g.
  // a blue roof becomes a red player's roof. Only the top edges of foliage,
  // shingles and sills catch snow. Windows, doors and trunk stay readable.
  function survey(img,tree){
    const scale=Math.min(1,(tree?178:296)/Math.max(img.width,img.height))
    const w=Math.round(img.width*scale),h=Math.round(img.height*scale)
    const buffer=K.surface(w,h),c=buffer.getContext('2d',{willReadFrequently:true})
    c.drawImage(img,0,0,w,h)
    const source=c.getImageData(0,0,w,h).data
    const lum=new Uint8Array(w*h),solid=new Uint8Array(w*h)
    for(let i=0,k=0;i<lum.length;i++,k+=4){
      lum[i]=(source[k]*3+source[k+1]*5+source[k+2]*2)>>3
      solid[i]=source[k+3]
    }
    const shape=new Uint8Array(w*h*4)
    const peaks=new Int16Array(w).fill(h)
    for(let y=0;y<h;y++){
      const fy=y/h
      for(let x=0;x<w;x++){
        const i=y*w+x,k=i*4
        if(solid[i]<79)continue
        const depth=y-(peaks[x]=Math.min(peaks[x],y))
        const top=i>=w?lum[i-w]:0,down=y<h-1?lum[i+w]:0,light=lum[i]
        const r=source[k],g=source[k+1],b=source[k+2]
        const edge=i<3*w||solid[i-w*3]<116
        const side=(x<w-2?lum[i+2]:0)-(x>1?lum[i-2]:0)
        const clear=depth<w*.018
        const gradient=light-.56*top-.44*down
        const grain=hash(x,y),mottle=hash(x>>2,y>>2)
        const blue=b-r>21&&b-g>11
        const tile=blue&&fy<.68||fy<.47&&r>b*1.45&&r-g>21&&r>106
        const horizontal=edge||gradient>26||light-down>46
        const fractal=(grain-.5)*.32+(mottle-.5)*.22
        let load
        if(tree){
          const clump=.41*Math.sin(x*.172+.9*Math.sin(y*.21))+.28*Math.cos(y*.25+x*.133)
          load=(.16+clump*.26+fractal+(edge?.496:0)+(light-80)/166)*clamp((.896-fy)*9,0,1)
          if(fy>.682&&r>g&&r-g>16)load*=.232
        }else{
          load=tile?.782+fractal+(light-98)/288+(horizontal?.16:0):
            clear?.856+fractal:edge?.7:horizontal&&fy<.883?.218+gradient/283:.0
        }
        const alpha=solid[i]/255
        shape[k]=clamp(load,0,1)*alpha*255
        // Lichens grow in patches around joists. Rain darkens the lowest
        // stones and leaves streaks directly under a sill, not on the sky.
        const field=.28*Math.sin(x*.091+y*.081)+.319*Math.cos(x*.064-y*.131)+.193*Math.sin(y*.307)+.25*hash(x>>1,19)
        const stain=clamp((fy-.439)*1.519,0,1)
        const dirt=field*.63+fractal+stain*.741+(.56-light/321)
        shape[k+1]=clamp((dirt-.519)*1.392,0,1)*alpha*(tile?148:231)
        shape[k+2]=clamp((gradient*.013+.191)*(tile?.97:.45)+(horizontal?.243:0),0,1)*alpha*245
        shape[k+3]=clamp(128+side*.679+((x/w)-.5)*125,1,255)*alpha
      }
    }
    buffer.width=buffer.height=1
    return {w,h,shape,solid,tree,layers:new Map(),bytes:w*h*5}
  }
  function overlay(s,kind){
    const {w,h,shape:mask,solid}=s
    const canvas=K.surface(w,h),c=canvas.getContext('2d')
    const pixels=c.createImageData(w,h),p=pixels.data
    for(let i=0,k=0;i<solid.length;i++,k+=4){
      if(!solid[i])continue
      const x=i%w,y=Math.floor(i/w),grain=hash(x,y),spot=hash(x>>3,y>>3)
      if(kind==='snow'){
        const m=mask[k]
        if(!m)continue
        const edge=!s.tree&&y<h-1&&m>=143&&mask[k+w*4]<86
        const clump=s.tree?0:hash(x>>3,y>>2)*12+hash(x>>1,y>>1)*7
        const glow=m*.165+grain*9+clump+(edge?19:0)
        p[k]=178+glow;p[k+1]=197+glow;p[k+2]=212+glow;p[k+3]=edge?Math.min(solid[i],m*1.18):m
      }else if(kind==='wear'){
        const m=mask[k+1],moss=spot*.55+grain*.25+hash(x>>2,y>>2)*.2>.467
        if(moss){
          p[k]=59+47*grain;p[k+1]=76+57*grain;p[k+2]=21+21*grain;p[k+3]=m*.789
        }else{
          p[k]=82;p[k+1]=49;p[k+2]=25;p[k+3]=m*.656
        }
        if(mask[k+1]>94&&grain>.958){p[k]=214;p[k+1]=177;p[k+2]=118;p[k+3]=119}
      }else if(kind==='rain'){
        const gleam=mask[k+2]
        if(gleam>60){
          p[k]=180;p[k+1]=224;p[k+2]=248;p[k+3]=gleam*(.32+grain*.212)
        }else{
          p[k]=20;p[k+1]=31;p[k+2]=52;p[k+3]=solid[i]*.204
        }
      }else{
        const left=kind==='west'
        const d=(left?1:-1)*(128-mask[k+3])
        if(d>0){p[k]=255;p[k+1]=205;p[k+2]=126}
        else{p[k]=35;p[k+1]=40;p[k+2]=69}
        p[k+3]=Math.abs(d)*.716*solid[i]/255
      }
    }
    c.putImageData(pixels,0,0)
    s.layers.set(kind,canvas)
    return canvas
  }
  function hollow(variant){
    const img=K.surface(168,76),c=img.getContext('2d'),rng=K.random(481+variant*67)
    const edge=new Path2D()
    const n=33
    for(let j=0;j<n;j++){
      const phi=j*2*pi/n,amp=.748+rng()*.134+.136*Math.cos(phi*3+variant)
      edge.lineTo(84+Math.cos(phi)*81*amp,36+Math.sin(phi)*35*amp)
    }
    edge.closePath()
    c.lineWidth=6;c.strokeStyle='#513c2c45';c.stroke(edge)
    c.save();c.translate(0,2.45);c.strokeStyle='#c2c0a185';c.lineWidth=3;c.stroke(edge);c.restore()
    c.lineWidth=1.69;c.strokeStyle='#48515d9f';c.stroke(edge)
    c.clip(edge)
    const g=c.createLinearGradient(0,0,0,73)
    g.addColorStop(0,'#293e4fc2');g.addColorStop(.467,'#647e89be');g.addColorStop(1,'#c2dde0ad')
    c.fillStyle=g;c.fillRect(0,0,168,76)
    for(let j=0;j<29;j++){
      c.fillStyle=j%4===0?'#2b493b86':'#d1e6ef74'
      c.fillRect(167*rng(),72*rng(),2+19*rng(),.61+1.387*rng())
    }
    return img
  }
  class Materials{
    constructor(view){
      this.v=view
      this.textures=new Map();this.hollows=[]
      this.stamp=null;this.bytes=0
    }
    begin(a){
      const v=this.v,g=v.game
      const sec=Math.floor(g.clock*2),key=sec+'.'+g.settings.weather
      if(key!==this.stamp){
        this.stamp=key;this.weather=K.deposits(g,sec*.5)
      }
      a.cover=clamp(this.weather.cover+.622*v.weather.winter,0,1)
      a.roofSnow=clamp(Math.max(a.cover,this.weather.roof+.421*v.weather.winter),0,1)
      a.wet=this.weather.wet
      this.snowed=this.polished=this.moss=this.pools=0
      this.allow=v.quality?.level<=1?1:3
    }
    paint(c,i,kind,intensity,tree){
      if(intensity<.028)return
      const v=this.v
      let s=this.textures.get(i.key)
      if(!s||!s.layers.has(kind)){
        if(this.allow--<=0)return
        if(!s){
          s=survey(v.images[i.key],tree);this.textures.set(i.key,s)
          this.bytes+=s.bytes
        }
        overlay(s,kind)
        const bytes=s.w*s.h*4;s.bytes+=bytes;this.bytes+=bytes
        if(this.bytes>32*1024*1024){
          for(const [k,f] of this.textures){
            if(k===i.key||f.used===v.game.tick)continue
            this.bytes-=f.bytes;this.textures.delete(k)
            if(this.bytes<24*1024*1024)break
          }
        }
      }
      s.used=v.game.tick
      c.globalAlpha=intensity
      if(i.flip){
        c.save();c.translate(i.x,0);c.scale(-1,1)
        c.drawImage(s.layers.get(kind),-i.w/2,i.top,i.w,i.h);c.restore()
      }else c.drawImage(s.layers.get(kind),i.x-i.w/2,i.top,i.w,i.h)
      c.globalAlpha=1
      if(kind==='snow')this.snowed++
      if(kind==='rain')this.polished++
      if(kind==='wear')this.moss++
    }
    brush(c,i,covered=false){
      const v=this.v,a=v.sky
      if(!a||(!covered&&i.cell)||i.o.ghost||v.z<.55)return
      const tree=i.o.kind==='node'&&K.goods[i.o.type]==='wood'&&i.o.amount>0
      if(!tree&&!i.home)return
      const full=a.full&&v.z>.715
      if(!tree&&i.home.wear&&v.z>.739)this.paint(c,i,'wear',ease(i.home.wear*1.191)*.821,false)
      const snow=tree?a.cover:a.roofSnow
      if(snow>.02){
        const heat=tree?0:i.o.hp/v.maxHealth(i.o)<.36?.68:i.o.type==='forge'&&i.o.queue?.length?.31:0
        this.paint(c,i,'snow',snow*(tree?.982:.968)*(1-heat),tree)
      }
      if(a.wet>.04&&(!tree||full))this.paint(c,i,'rain',a.wet*(tree?.43:.88),tree)
      if(full&&v.game.settings.dayCycle&&v.z>1.1){
        const shift=i.flip?-a.shadowX:a.shadowX
        this.paint(c,i,shift>0?'west':'east',Math.abs(shift)*.961*(1-v.weather.night),tree)
      }
    }
    snowfield(c){
      const v=this.v,a=v.sky
      if(!a||a.cover<.12)return
      const blend=ease((a.cover-.12)/.88)*(1-v.weather.winter*.689)
      const x0=v.cx-v.w/(v.z*2),y0=v.cy-v.h/(v.z*2)
      const coverage=v.game.sea||v.game.terrain.waterRadius(v.cy)>0?.178:.397
      c.fillStyle='rgba(232,243,255,'+(coverage*blend)+')'
      c.fillRect(x0,y0,v.w/v.z,v.h/v.z)
    }
    puddles(c){
      const v=this.v,a=v.sky
      if(!a||a.wet<.115||v.z<.48)return
      const amount=ease((a.wet-.085)*1.21)
      const stride=112
      const l=v.cx-v.w*.5/v.z,t=v.cy-v.h*.5/v.z
      const g=v.game
      const plot=(x,y,scale,k)=>{
        if(!g.terrain.inside(x,y,14)||g.terrain.wet(x,y,18))return
        const factor=scale*amount
        const img=this.hollows[k%4]??=hollow(k%4)
        c.globalAlpha=amount*(.348+hash(k,331)*.263)
        c.save();c.translate(x,y);c.rotate((hash(k,9)-.5)*.69)
        const width=(21+hash(k,924)*14)*factor
        c.drawImage(img,-width,-9*factor,width*2,18*factor)
        c.restore()
        this.pools++
        if(!a.full)return
        const dt=a.time*1.78+k*.436,phase=dt-Math.floor(dt)
        if(a.rain>.01){
          c.globalAlpha=(1-phase)*a.rain*.823
          c.beginPath()
          c.ellipse(x+Math.sin(k*11)*8*factor,y+Math.sin(k*7)*1.76,phase*9*factor+.26,phase*3*factor+.24,0,0,pi*2)
          c.lineWidth=.77;c.strokeStyle='#f0fffa';c.stroke()
        }
        c.globalAlpha=(.42+.168*Math.sin(dt))*amount
        c.fillStyle='#e5faff'
        const sx=x+Math.cos(dt*.84)*6*factor
        c.fillRect(sx-7*factor,y+2.531,14*factor,.69)
        c.fillRect(sx+9*factor,y+1.23,4*factor,.73)
      }
      c.save()
      for(let j=Math.floor(t/stride);j*stride<t+v.h/v.z;j++)for(let k=Math.floor(l/stride);k*stride<l+v.w/v.z;k++){
        const seed=hash(j,k)
        if(seed<.594||v.z<.84&&k%2)continue
        const x=(k+hash(k,93+j))*stride,y=(j+hash(j,k+12))*stride
        plot(x,y,.361+.899*hash(j+46,k),Math.abs(173*j+k))
      }
      for(const p of v.prints||[])if(p.alpha>.66&&p.seed%5===3&&v.inFrame(p,50)&&g.visible(p))
        plot(p.x,p.y,.523,p.seed)
      c.restore()
    }
  }
  K.Materials=Materials
})(globalThis.KF)
