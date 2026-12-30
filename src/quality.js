'use strict'
// Display policy. The clock and simulation step belong to App and Game.
// Only presentation is allowed to respond to a measured frame interval.
;((K)=>{
  const {ellipse}=K
  const hash=(a,b)=>K.hashLeaf(a,b)
  class Quality{
    constructor(){
      this.reset()
    }
    reset(population=0){
      this.level=population>120?1:3;this.frames=0;this.sample=[];this.last=0;this.spare=0
      this.drawing=0;this.fps=0;this.cost=0
      this.pressure=0;this.densityLevel=0
      this.deadline=null;this.period=0;this.shown=0
    }
    // On high-density screens a single world blit can cover 7.5 million
    // pixels. Reduce only supersampling, keeping the original safety cap.
    density(w,h,ratio,level){
      const area=Math.max(1,w*h)
      const budget=level===2?2000000:level===1?3200000:7500000
      return Math.min(ratio||1,2,Math.sqrt(Math.min(7500000,Math.max(area,budget))/area))
    }
    // Retain the fraction of a display interval left after presenting a
    // frame. A simple cutoff would cap a 75 Hz display at just 37.5 fps.
    // Skip elapsed deadlines after a stall, never queue catch-up draws.
    due(stamp,period,force){
      const next=this.deadline
      const native=period<=17&&stamp-this.shown>=15.45
      if(force||next==null||this.period!==period||stamp<next-period-1||stamp-next>2*period||native&&stamp+.63<next){
        this.shown=stamp
        this.period=period
        this.deadline=stamp+period
        return true
      }
      if(stamp+.63<next)return false
      this.shown=stamp
      this.deadline=next+Math.max(1,1+Math.floor((stamp+.63-next)/period))*period
      return true
    }
    frame(v,stamp,active){
      const dt=stamp-this.last
      this.last=stamp
      if(!active||dt>260||dt<4){
        this.frames=0;this.sample.length=0;this.pressure=0;return
      }
      this.sample.push(dt)
      if(++this.frames<(dt>32||this.cost>20?9:20))return
      const slice=this.sample.sort((a,b)=>a-b)
      const low=slice[Math.floor(slice.length*.35)],peak=slice[Math.floor(slice.length*.75)]
      this.fps=Math.round(1000*slice.length/slice.reduce((a,b)=>a+b,0))
      this.sample=[];this.frames=0
      if(v.detail!=='auto'||v.reducedMotion.matches)return
      const slow=peak>25||low>21||this.cost>16.7
      if(slow){
        this.spare=0
        if(this.level>1&&(this.cost>29||peak>47))this.level=1
        else if(this.level>0)this.level--
        else if(v.dpr>1&&this.densityLevel<2&&(v.game?.units.length>=300||v.items?.length>=170)){
          // Require sustained pressure at the lowest effects setting. A
          // single long frame, e.g. a camera jump, must not resize a canvas.
          // A whole window below ~22 fps warrants a single resize straight
          // to the lowest budget. Avoid reallocating two large surfaces.
          if(low>45&&peak>55){this.densityLevel=2;this.pressure=0}
          else if(++this.pressure>=2){this.densityLevel++;this.pressure=0}
        }else this.pressure=0
      }else{
        this.pressure=0
        if(peak>=18.4||this.cost>=10.5){this.spare=0;return}
        // Restore resolution first and allow several seconds of headroom
        // before each increase, to avoid oscillation during busy battles.
        const wait=this.densityLevel?24:this.level===1&&v.items?.length>=90?16:8
        if(++this.spare>wait){
          if(this.densityLevel)this.densityLevel--
          else this.level=Math.min(this.level+1,3)
          this.spare=0
        }
      }
    }
    start(v){
      this.drawing=performance.now()
      if(v.detail==='full')this.level=3
      if(v.detail==='light')this.level=1
      if(v.detail==='quiet'||v.reducedMotion.matches)this.level=0
    }
    end(){
      const dt=Math.min(80,performance.now()-this.drawing)
      this.cost+=(dt-this.cost)*.089
    }
  }

  // The whole-world colour map has a fixed memory budget. A camera-sized
  // surface keeps the draw cost proportional to the window, even on the
  // largest map. Scatter grass blades, seeds and grit at the native close
  // zoom density and in map coordinates; no dependency on the camera seed.
  function groundDetails(v,c,l,t,r,b){
    const {terrain}=v.game
    const stride=21
    for(let y=Math.floor(t/stride);y*stride<b;y++)for(let x=Math.floor(l/stride);x*stride<r;x++){
      const fx=(x+hash(x,27+y))*stride,fy=(y+hash(x+47,y))*stride
      const k=hash(x,y)
      if(k<.13||!terrain.inside(fx,fy,4)||terrain.wet(fx,fy,8))continue
      const grain=k<.284
      if(grain){
        ellipse(c,fx+.39,fy+.54,.89+k,.468,'#53402163',-.044)
        ellipse(c,fx,fy,.831+k,.426,'#ceb378a8',-.19)
      }else{
        c.beginPath()
        for(let j=0;j<4;j++){
          const dx=fx+hash(x*11+j,y)*6.5,dy=fy+j*.44
          c.moveTo(dx,dy)
          c.lineTo(dx+hash(y,j+71)*3.38-1.776,dy-1.21-hash(x+j,y)*2.84)
        }
        c.lineWidth=.477;c.strokeStyle=k<.641?'#4b5f2057':'#f2de774f';c.stroke()
        if(k>.983){
          for(let j=0;j<3;j++)ellipse(c,fx+hash(x+j,y)*6,fy+hash(y-j,x)*3,.678,.756,j===0?'#fcbe45ac':'#eff6d4ad')
        }
      }
    }
  }
  class Landscapes{
    constructor(){
      this.dirt=null;this.shadows=null;this.rebuilds=0
    }
    clear(){
      for(const layer of [this.dirt,this.shadows])if(layer)layer.width=layer.height=1
      this.dirt=null;this.shadows=null;this.signature=''
    }
    floor(v,c,ox,oy){
      const {z,w,h,dpr,game}=v,viewW=w/z,viewH=h/z
      const pitch=z*dpr
      const u=Math.ceil(w*dpr),q=Math.ceil(h*dpr)
      const stamp=[u,q,z,dpr,v.detail].join('/')
      let image=this.dirt
      if(!image||this.stamp!==stamp||this.map!==v.ground||ox<this.l||oy<this.t||ox+viewW>this.r||oy+viewH>this.b){
        this.stamp=stamp;this.map=v.ground
        const extra=u*q>3000000?32:87
        if(!image||image.width!==u+extra*2||image.height!==q+extra*2){
          if(image)image.width=image.height=1
          this.dirt=image=K.surface(u+extra*2,q+extra*2)
        }
        this.l=ox-extra/pitch;this.t=oy-extra/pitch;this.r=this.l+image.width/pitch;this.b=this.t+image.height/pitch
        const ctx=image.getContext('2d',{alpha:false})
        ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#293621';ctx.fillRect(0,0,image.width,image.height)
        const sx=v.ground.width/game.W,sy=v.ground.height/game.H
        ctx.drawImage(v.ground,this.l*sx,this.t*sy,image.width/pitch*sx,image.height/pitch*sy,
          0,0,image.width,image.height)
        if(z>=1.58&&v.detail!=='quiet'){
          ctx.setTransform(pitch,0,0,pitch,-this.l*pitch,-this.t*pitch)
          groundDetails(v,ctx,this.l,this.t,this.r,this.b)
        }
        this.rebuilds++
      }
      // Integer pixel blit at rest. During a fractional pan the sampler
      // shifts the cached patch by the same fraction as the world sprites.
      c.save();c.setTransform(1,0,0,1,0,0)
      c.drawImage(image,(this.l-ox)*pitch,(this.t-oy)*pitch);c.restore()
    }
    shade(v,c,ox,oy){
      const a=v.sky,z=v.z,d=v.quality.level
      if(!a||!a.full||z<.53)return
      // Static casters live on a separate low-frequency light plane. Its
      // filtering provides penumbra, the full-density contacts pin the base.
      let stamp=0,count=0
      for(const i of v.items){
        const o=i.o
        if(o.ghost||o.kind==='unit'||o.kind==='shoal'||K.beast(o)||!o.id||o.amount===0)continue
        if(o.kind==='node'&&K.goods[o.type]!=='wood'||o.type==='farm'||o.type==='pasture'||K.isStroke(o.type)||o.type==='trestle')continue
        i.caster=true
        stamp=Math.imul(stamp^o.id^Math.round(i.w*3)^Math.round(i.h)^((i.stage??-1)+1),16777619)
        count++
      }
      if(count){
        const w=Math.round(v.w*.518),h=Math.round(v.h*.518)
        const f=[w,h,z,ox,oy,stamp,Math.round(a.shadowX*91),Math.round(a.shadowY*90)].join('/')
        let image=this.shadows
        if(!image||this.signature!==f){
          if(!image||image.width!==w||image.height!==h){
            if(image)image.width=image.height=1
            this.shadows=image=K.surface(w,h)
          }
          this.signature=f
          const g=image.getContext('2d')
          g.clearRect(0,0,w,h)
          g.save()
          const sx=z*w/v.w,sy=z*h/v.h
          g.setTransform(sx,0,0,sy,-ox*sx,-oy*sy)
          for(const i of v.items)if(i.caster){
            g.save();g.translate(i.x,i.y)
            g.transform(i.flip?-1:1,0,-a.shadowX,-a.shadowY,0,0)
            g.drawImage(i.img,-i.w/2,-i.h*i.anchor,i.w,i.h)
            g.restore()
          }
          g.restore()
          g.globalCompositeOperation='source-in';g.fillStyle='#192234';g.fillRect(0,0,w,h)
          g.globalCompositeOperation='source-over'
        }
        c.save();c.globalAlpha=a.shadowAlpha*.851
        c.drawImage(image,ox,oy,v.w/z,v.h/z)
        c.restore()
      }
      if(d>=2)for(const i of v.items)if(i.o.kind==='unit'||K.beast(i.o))v.spriteShadow(c,i)
    }
  }
  Object.assign(K,{Quality,Landscapes})
})(globalThis.KF)
