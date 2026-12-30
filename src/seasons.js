'use strict'
// Weather is local presentation. Calendar, seed and game time determine the
// transition, so resuming a replay never changes vision or a worker's pace.
;((K)=>{
  const {clamp,ellipse}=K,turn=Math.PI*2
  const ease=v=>{v=clamp(v,0,1);return v*v*(3-2*v)}
  const period=114,transition=19
  const patterns=['clear','rain','clear','mist','clear','rain','mist','clear','snow','clear']
  const mod=(v,m)=>(v%m+m)%m
  function forecast(g,time=g.clock){
    const opts=g.settings,chosen=opts.weather||'clear',slot=Math.floor(time/period)
    function pick(j){
      if(chosen!=='change')return chosen
      const season=Math.floor(j*period/300)%4
      let mode=patterns[mod(j+2*(g.seed%4),patterns.length)]
      if(j===0)mode='clear'
      else if(opts.seasons&&season===3&&mode==='rain')mode='snow'
      else if(opts.seasons&&season!==3&&mode==='snow')mode='mist'
      return mode
    }
    const q=ease((time%period-period+transition)/transition)
    const mode=pick(slot),next=pick(slot+1)
    const result={clear:0,rain:0,mist:0,snow:0,mode:q>.5?next:mode}
    result[mode]+=1-q;result[next]+=q
    return result
  }
  K.forecast=forecast
  K.detailLevels=K.labels({auto:'Automatisch',full:'Alle Effekte',light:'Weniger Effekte',quiet:'Ruhige Ansicht'})
  const wind=(a,x,y)=>K.windAt(a,x,y)
  const hash=(x,y)=>{
    let n=Math.imul(x,1597334677)^Math.imul(y,3812015801)
    n=Math.imul(n^(n>>>16),2246822519)
    return ((n^(n>>>13))>>>0)/4294967296
  }
  function cloudTexture(color){
    const img=K.surface(350,158),c=img.getContext('2d')
    c.scale(1,.46)
    for(let j=0;j<7;j++){
      const cx=86+j*29,cy=152+31*Math.sin(j*3.87),r=82+(j%3)*12
      const shade=c.createRadialGradient(cx,cy,0,cx,cy,r)
      shade.addColorStop(0,color+'.49)');shade.addColorStop(1,color+'0)')
      c.fillStyle=shade;c.fillRect(cx-r,cy-r,2*r,2*r)
    }
    return img
  }
  Object.assign(K.View.prototype,{
    skyFrame(){
      const g=this.game
      if(!Object.hasOwn(K.detailLevels,this.detail))this.detail='auto'
      const quiet=this.reducedMotion.matches||this.detail==='quiet'
      const time=quiet?0:this.time
      const weather=forecast(g),day=this.weather
      const full=!quiet&&(this.detail==='full'||this.detail==='auto'&&(this.quality.level>=2||this.z>1.62))
      const daylight=g.settings.dayCycle?clamp((day.hour-5.6)/13,0,1):.32+.13*Math.sin(g.clock/135)
      const sunAngle=daylight*Math.PI
      const windStrength=quiet?0:(1+weather.rain*.7)*(.9+.26*Math.sin(time*.44))
      const bearing=Math.tanh(2.401*Math.sin((time+(g.seed%101))*.051+.621))
      this.sky={...weather,time,quiet,full,bearing,wind:windStrength,
        shadowX:-Math.cos(sunAngle)*(.95-.35*Math.sin(sunAngle)),shadowY:.165+.16*Math.sin(sunAngle),
        shadowAlpha:(1-day.night*.81)*(.14+weather.clear*.15-weather.mist*.08)}
    },
    fields(c){this.grove.meadow(c)},
    leaves(c,i){this.grove.leaves(c,i)},
    grain(c,i){
      const {o,x,y}=i,a=this.sky
      if(!a.full||this.z<.55||!o.done||!o.amount)return
      const modern=this.game.settings.heritage
      if(modern&&i.key==='crop0')return
      const standing=clamp(o.amount/this.game.cropYield(o.team),0,1)
      const growth=o.sown!=null?ease((this.game.clock-o.sown)/9):1
      c.save();c.lineCap='round'
      for(let j=-4;j<=4;j++){
        const p=x+(modern?(j-.5)*8.12:j*7.25),q=y+(modern?(j-.5)*5.603:j*5.05)
        const breeze=wind(a,p,q)
        const cut=j>standing*10-5
        for(let k=-6;k<=6;k++){
          if(modern&&(cut||(j+k)%2===0))continue
          const px=p+k*5.2,py=q-k*3.6-1,height=modern?(8+hash(j,k)*3)*(.22+.78*growth):(cut?4:10+hash(j,k)*6)*(.4+.6*growth)
          const dx=breeze*height*.34+Math.sin(k)*.7
          c.lineWidth=1.35;c.strokeStyle=cut?'#926725b0':'#966720cc'
          c.beginPath();c.moveTo(px,py);c.quadraticCurveTo(px,py-height*.6,px+dx,py-height);c.stroke()
          if(!cut){
            const shade=modern&&i.key!=='cropFull'&&!i.key.startsWith('cropCut')?'#aec04c':growth<.54?'#adc255':(j+k)%2?'#ffda61':'#f5b849'
            ellipse(c,px+dx,py-height,modern?.84:1.32,modern?1.68:3.3,shade,dx*.085)
          }
        }
      }
      c.restore()
    },
    spriteShadow(c,i){
      const {o,img,x,y,w,h,flip,anchor,key}=i,a=this.sky
      if(!a.full||this.z<.53||o.ghost||o.inside||K.sailing(o)||!img||h<15||o.amount===0||o.type==='farm'||
        o.type==='pasture'||o.kind==='shoal'||K.isStroke(o.type)||o.type==='trestle')return
      if(o.kind==='node'&&K.goods[o.type]!=='wood'&&!K.beast(o))return
      this.silhouettes??=new Map()
      let picture=i.construction?i.construction.shade:this.silhouettes.get(key)
      if(!picture){
        const original=i.construction?i.img:this.images[key]
        if(!original)return
        const width=Math.min(Math.ceil(55*clamp(this.z,.67,1.5)),original.width)
        picture=K.surface(width,Math.max(2,Math.round(original.height/original.width*width)))
        const ink=picture.getContext('2d')
        ink.drawImage(original,0,0,picture.width,picture.height)
        ink.globalCompositeOperation='source-in'
        ink.fillStyle='#141925';ink.fillRect(0,0,picture.width,picture.height)
        if(i.construction)i.construction.shade=picture
        else this.silhouettes.set(key,picture)
      }
      c.save()
      c.globalAlpha=a.shadowAlpha*(o.kind==='building'?.94:.81)
      c.translate(x,y);c.transform(flip?-1:1,0,-a.shadowX,-a.shadowY,0,0)
      c.drawImage(picture,-w/2,-h*anchor,w,h)
      c.restore()
    },
    // Light and mist run under the fog-of-war pass. Neither pass has
    // access to the location of a hidden player or a hidden structure.
    washBase(c,a,left,top,w,h,pad){
      if(a.rain>0){c.fillStyle='rgba(20,56,95,'+.157*a.rain+')';c.fillRect(left-pad,top-pad,w+pad*2,h+pad*2)}
      if(a.snow>0||a.cover>0){c.fillStyle='rgba(204,225,244,'+(.11*a.snow+.137*a.cover)+')';c.fillRect(left-pad,top-pad,w+pad*2,h+pad*2)}
      if(a.mist>0){c.fillStyle='rgba(207,220,221,'+.173*a.mist+')';c.fillRect(left-pad,top-pad,w+pad*2,h+pad*2)}
      if(a.clear>.1&&this.weather.night<.65){
        const sun=c.createLinearGradient(left,top,left+w*.69,top+h)
        sun.addColorStop(0,'rgba(255,228,159,'+(.094*a.clear)+')');sun.addColorStop(.94,'rgba(252,209,95,0)')
        c.fillStyle=sun;c.fillRect(left-pad,top-pad,w+pad*2,h+pad*2)
      }
    },
    skyWash(screen){
      const a=this.sky,z=this.z,w=this.w/z,h=this.h/z
      const left=this.cx-w/2,top=this.cy-h/2
      if(w<=0||h<=0)return
      // Only the broad gradients and cloud shadows of this pass need
      // filtering. Keep the map, characters, weather particles and fog at
      // their own resolutions. One blend is enough for the whole sky.
      const cols=Math.max(1,Math.ceil(this.w/6)),rows=Math.max(1,Math.ceil(this.h/6))
      const layer=this.skyLayer??=K.surface(cols,rows)
      if(layer.width!==cols||layer.height!==rows){
        layer.width=cols;layer.height=rows
      }
      const c=layer.getContext('2d')
      c.setTransform(cols/w,0,0,rows/h,-left*cols/w,-top*rows/h)
      c.clearRect(left-1,top-1,w+2,h+2)
      c.save()
      this.washBase(c,a,left,top,w,h,0)
      if(a.full){
        const mist=a.mist>.05
        this.cloudArt??=[cloudTexture('rgba(18,37,62,'),cloudTexture('rgba(252,246,232,')]
        const width=mist?465:770,height=mist?140:395
        const travel=a.time*(mist?8:12)
        c.globalAlpha=mist?a.mist*.54:(.115+a.rain*.067)*(1-a.snow)
        for(let row=Math.floor((top-height)/height);row<=Math.floor((top+h+height)/height);row++){
          for(let j=Math.floor((left-travel)/width)-2;j<=(left+w-travel)/width+1;j++){
            const x=(j+hash(row,j)*.78)*width+travel,y=(row+.39*hash(row,3+j))*height
            c.drawImage(this.cloudArt[Number(mist)],x,y,width*1.4,height)
          }
        }
      }
      c.restore()
      screen.drawImage(layer,left,top,w,h)
    },
    precipitation(c){
      const a=this.sky,w=this.w,h=this.h,t=a.time
      if(a.quiet||a.rain+a.snow<.02)return
      const amount=Math.min(a.full?520:170,w*h/(a.full?2700:4700))
      c.save()
      if(a.rain>.01){
        c.lineCap='round'
        for(let layer=0;layer<2;layer++){
          c.beginPath()
          const speed=layer?528:361,wind=(layer?93:66)*a.bearing
          for(let j=0;j<amount*.68;j++){
            const y=mod(t*speed+j*83.23+layer*123,h+80)-32
            const x=mod(j*137.298+t*wind+layer*34.53,w+50)-25
            c.moveTo(x,y);c.lineTo(x+(layer?3:1.75)*a.bearing,y+(layer?16:10))
          }
          c.lineWidth=layer?1.11:.87;c.strokeStyle=layer?'#dbf1ff':'#bcd6e6'
          c.globalAlpha=(layer?.33:.22)*a.rain;c.stroke()
        }
        if(a.full){
          for(let j=0;j<amount*.14;j++){
            const time=t*2.7+j*1.61,step=Math.floor(time),phase=time-step
            const x=hash(step,j+1)*w,y=hash(j+17,step)*h
            c.globalAlpha=(1-phase)*.46*a.rain
            c.beginPath();c.ellipse(x,y,2+phase*4,1+phase,0,0,turn);c.stroke()
          }
        }
      }
      if(a.snow>.01){
        c.globalAlpha=a.snow*.86;c.fillStyle='#f8faff'
        for(let layer=0;layer<3;layer++){
          c.beginPath()
          for(let i=0;i<amount*.42;i++){
            const size=.78+layer*.59+.48*(i%3)/3
            const x=mod(i*97.29+layer*47+t*size*10+Math.sin(t*.96+i*.27)*8,w+16)-8
            const y=mod(i*139.19+layer*23+t*size*34,h+10)-5
            c.moveTo(x+size,y);c.arc(x,y,size,0,turn)
          }
          c.fill()
        }
      }
      c.restore()
    }
  })
})(globalThis.KF)
