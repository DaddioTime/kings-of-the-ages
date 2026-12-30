'use strict'
// Everything in this file belongs to the painter. No residents in the unit
// list, no player colours, path requests, hit targets, commands or RNG draws.
;((K)=>{
  const {clamp,ellipse}=K,pi=Math.PI
  const ease=v=>{const t=clamp(v,0,1);return t*t*(3-2*t)}
  function line(c,color,width,...p){
    c.lineWidth=width;c.strokeStyle=color;c.beginPath();c.moveTo(p[0],p[1])
    for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
    c.stroke()
  }
  function cloth(c,color,...p){
    c.fillStyle=color;c.beginPath();c.moveTo(p[0],p[1])
    for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
    c.closePath();c.fill()
    c.lineWidth=.59;c.strokeStyle='#321b14bf';c.stroke()
  }
  function shade(c,x,y,a,b){
    const g=c.createLinearGradient(x,0,y,0)
    g.addColorStop(0,a);g.addColorStop(.69,b);g.addColorStop(1,a)
    return g
  }
  function circle(c,x,y,r,color){ellipse(c,x,y,r,r,color)}
  // The foreground plates are drawn at triple resolution. Bevel the small
  // shapes and give the cloth a fixed woven grain. Bake this into the pose
  // once, so even in motion the lights stay on the same side of the seam.
  function finishPlate(c){
    const {width:w,height:h}=c.canvas,frame=c.getImageData(0,0,w,h),data=frame.data
    const rnd=K.random(509),level=new Int16Array(w*h)
    for(let i=0,k=0;i<level.length;i++,k+=4){
      if(data[k+3]<13)continue
      level[i]=(82+data[k]*.24+data[k+1]*.43+data[k+2]*.13)*data[k+3]/255
    }
    for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
      const i=y*w+x,k=i*4
      if(!level[i])continue
      const nz=(level[i-1]-level[i+1])*.079+(level[i-w]-level[i+w])*.136
      const rise=(level[i-3]-level[i+3])*.068+(level[i-3*w]-level[i+3*w])*.158
      const relief=4*level[i]-level[i-2]-level[i+2]-level[i-2*w]-level[i+2*w]
      const grain=(rnd()-.51)*36+(rnd()-.5)*14+(x%2?2:-4)
      const light=clamp(nz+rise+relief*.036+grain,-68,83)
      const r=data[k],g=data[k+1],b=data[k+2]
      const m=(r+g+b)*.33,ambient=.76+.16*(1-y/h)
      data[k]=(m*.17+r*.83)*ambient+light+10
      data[k+1]=(m*.17+g*.83)*ambient+light*.93+5
      data[k+2]=(m*.17+b*.83)*ambient+light*.75+4
    }
    c.putImageData(frame,0,0)
  }
  function groundShadow(c,x,y,w,h){
    c.save();c.translate(x+.053*w,y+.23);c.scale(w,h)
    const shadow=c.createRadialGradient(0,0,.17,0,0,1.42)
    shadow.addColorStop(0,'#170f08a6');shadow.addColorStop(.53,'#2f211460');shadow.addColorStop(1,'#38190500')
    c.fillStyle=shadow;c.fillRect(-1.5,-1.5,3,3);c.restore()
  }
  function child(c,raised,girl){
    const d=(1-raised)*1.3
    for(const s of [-1,1]){
      line(c,'#533624',2.45,s*1.5,-9+d,s*2.85,-1.45)
      line(c,'#ceb488',1.48,s*2.3,-5,s*2.8,-2)
      ellipse(c,s*2.88+.65,-1.03,2.15,1.1,'#412418')
    }
    c.save();c.translate(0,d)
    const coat=girl?shade(c,-4,4,'#733417','#e59837'):shade(c,-4,4,'#314032','#88a854')
    line(c,'#6d301d',2.2,1,-15,3.7,-12-raised*4,6.55,-11.3-raised*7)
    cloth(c,coat,-3,-15.6,2.9,-15.7,3.6,-10,4.6,girl?-6.6:-8.4,-4.7,girl?-6.6:-8.4,-3.1,-12.4)
    for(const x of [-2.71,-1.02,1.42])line(c,'#ffe0a369',.54,x,-13.82,x*1.29,-8.81)
    line(c,'#5d351f',1.2,-3.3,-11.5,3.2,-11.25)
    line(c,'#f7ceb4',1.8,-1,-16.4,1,-16.1)
    ellipse(c,.3,-19.3,3.46,3.86,'#532b1c')
    ellipse(c,1.39,-18.79,2.76,3.14,'#d28c5a')
    ellipse(c,2.6,-19.4,1.49,2.08,'#ffd99d')
    circle(c,2.98,-19.42,.43,'#311c12')
    line(c,'#f6dda3',.83,3.43,-19.18,4.23,-18.44)
    ellipse(c,-.03,-21.42,3.59,2.26,girl?'#7b3615':'#512914',-.19)
    for(let k=0;k<3;k++)ellipse(c,-2.24+k*1.34,-20.5-k*.56,.8,2.1,girl?'#b1602d':'#855023',.62)
    if(girl){
      line(c,'#542512',2.91,-2.37,-19,-4.26,-15.9,-4.16,-14)
      circle(c,-4.1,-14.7,.93,'#f8da97')
      cloth(c,'#f5e6c1',-3.88,-20.83,-1.39,-24.2,2.86,-23.47,3.6,-22.15,.9,-22.6,-2.8,-18.1)
      cloth(c,'#f4d6a3',-.1,-11.1,2.94,-11.2,4.43,-7.36,.5,-7.45)
    }else{
      ellipse(c,-.1,-22.7,3.68,1.83,'#773222',-.17)
      line(c,'#e69e52',.93,-3.19,-21.27,3.33,-22.11)
    }
    line(c,'#ead9b2',1.08,-2.65,-16.37,.5,-15.18,2.39,-16.03)
    line(c,'#6f441b',.89,-1.22,-15.9,.31,-14.07,1.46,-15.72)
    const y=-10.38-raised*7.9
    line(c,'#4c3522',3.04,-2.41,-14.8,-.55,-11.32-raised*3,5.65,y)
    line(c,'#f0d5a5',2.14,-2.52,-14.84,-.41,-11.58-raised*3,4.76,y)
    circle(c,5.74,y,1.21,'#d48e5c')
    c.restore()
  }
  function hound(c,phase,run){
    const beat=Math.sin(phase),height=-7.6-1.17*Math.abs(beat)*run
    for(const s of [-1,1])for(const side of [-1,1]){
      const stride=Math.sin(phase+s*.55)*side*run
      const x=s*5.14+side*1.21,dx=x+stride*3.5
      const y=-1.05-2*Math.max(0,Math.cos(phase+s*.55)*side)*run
      line(c,side<0?'#503329':'#996031',2.02,x,height,dx+s*.86,height*.51,dx,y)
      ellipse(c,dx+.79,y,1.47,.89,side<0?'#6b5341':'#efdaaf')
    }
    c.translate(0,height)
    c.beginPath();c.moveTo(-5.2,-.63);c.quadraticCurveTo(-11.94,1.12,-12.11+beat*1.43,-5.22+beat*1.87)
    c.strokeStyle='#693d21';c.lineWidth=2.49;c.stroke()
    circle(c,-12.11+beat*1.43,-5.22+beat*1.87,1.24,'#e6cca3')
    ellipse(c,0,-.03,7.88,3.54,shade(c,-7,6,'#723b17','#e3a35a'))
    ellipse(c,-1,-1.5,5.58,2.28,'#4c3328',-.09)
    ellipse(c,5.7,-1,2.7,3.9,'#edd7aa',.1)
    line(c,'#573025',1.33,4.46,-3.77,7.29,-1.16)
    circle(c,6.66,-1.41,.65,'#eea936')
    const tilt=Math.cos(phase)*.44
    ellipse(c,7.21,-4.14+tilt,3.67,3.24,'#a85921')
    ellipse(c,10,-3+tilt,2.36,1.53,'#ffe4b8')
    circle(c,11.74,-3.67+tilt,.86,'#201816')
    circle(c,8.88,-4.85+tilt,.59,'#1a1210')
    line(c,'#d39545',.69,7.31,-6+tilt,9.07,-6.1+tilt)
    ellipse(c,5.14,-4.25+tilt,1.78,2.88,'#492515',.32+beat*.23)
  }
  function handcart(c,phase,pace){
    const step=Math.sin(phase)*pace
    for(const s of [-1,1]){
      line(c,'#4f3221',3,-13,-13,-12.77+s*step*2.6,-6.43,-13.57+s*step*5,-1.46)
      ellipse(c,-12.6+s*step*5,-1.24,2.47,1.12,'#3a2016')
    }
    c.save();c.translate(-13,-10+Math.abs(step))
    cloth(c,shade(c,-6,6,'#512719','#aa5330'),-3.46,-12.4,2.7,-12.6,4.68,-.29,-5.09,.51)
    for(const u of [-3.1,-1.05,2.01])line(c,'#f6bc738e',.74,u,-11,u*1.4,-.65)
    line(c,'#47281b',1.8,-3.77,-4.54,3.65,-4.83)
    ellipse(c,.64,-16.29,3.92,4.32,'#38221b')
    ellipse(c,1.65,-15.56,3.04,3.27,'#df9d62')
    ellipse(c,2.51,-13.12,2.46,2.75,'#744633')
    circle(c,3.21,-15.73,.47,'#181515')
    ellipse(c,.13,-18.55,4.08,3.18,'#b87e35',-.16)
    ellipse(c,.69,-17.28,6.04,1.13,'#e9ba67',-.08)
    line(c,'#734622',4.28,-2,-11,.83,-6.82,7.35,-4.44)
    line(c,'#fcdfa8',2.63,-2,-11.35,.83,-7.47,7.51,-4.84)
    c.restore()
    line(c,'#ecd391',.61,-14.7,-30.2,-10.92,-30.67)
    line(c,'#613f23',1.89,-7,-14.25,15,-10.24)
    cloth(c,'#794124',-.3,-18.44,18,-17.87,16.31,-8.72,2.2,-8.3)
    for(let j=0;j<9;j++)circle(c,1.34+j*1.72,-18.05+Math.cos(j*41)*1.84,2.62,['#e0a329','#933616','#ae5424','#93a94a'][j%4])
    for(let j=0;j<9;j++)circle(c,1.87+j*1.72,-18.78+Math.cos(j*41)*1.84,.87,'#fece7397')
    for(let j=0;j<3;j++)line(c,j===0?'#e8b974':'#ad713b',1.88,1+j*.37,-16.47+2.47*j,17.04-j*.46,-16.16+2.38*j)
    c.save();c.translate(9,-6.47);c.rotate(phase*.5)
    for(let s=0;s<4;s++){c.rotate(pi/4);line(c,'#d9a15c',.96,-5.66,0,5.66,0)}
    c.beginPath();c.arc(0,0,5.9,0,pi*2);c.lineWidth=1.88;c.strokeStyle='#492719';c.stroke()
    c.lineWidth=.76;c.strokeStyle='#d99756';c.stroke();circle(c,0,0,1.68,'#4b301d');circle(c,0,-.13,.87,'#efc474')
    c.restore()
  }

  // Find a small, continuous strip of land in front of the house. Test the
  // width of the lane as well as the centre so a wheel can't clip a gate.
  function lane(nav,i,market){
    const {o,w}=i,reach=market?23:8
    for(const [dx,dy,slope] of [[0,.30,.08],[.13,.38,-.11],[-.23,.38,.12],[.37,.24,-.25],[-.42,.25,.25],[0,.51,-.07]]){
      const x=i.x+w*dx,y=i.y+w*dy
      for(const len of market?[106,73,46]:[81,59,41]){
        const l=len/2+reach
        let free=true
        for(const offset of [0,5,-5]){
          const start={x:x-l,y:y-l*slope+offset},end={x:x+l,y:y+l*slope+offset}
          if(!nav.free(start.x,start.y,o.team)||!nav.free(end.x,end.y,o.team)||!nav.clearLine(start,end,o.team)){
            free=false;break
          }
        }
        if(free)return {x,y,slope,len}
      }
    }
    return null
  }
  const isHome=o=>o.type==='house'||o.type==='hall'
  function prosperity(g){
    const t=g.teams[g.me]
    if(!t)return 0
    let homes=0,workers=0,stalls=0
    for(const b of g.structures){
      if(b.team!==g.me||!b.done||b.hp<=0)continue
      if(b.type==='house')homes++
      if(b.type==='market')stalls++
    }
    for(const u of g.units)if(u.team===g.me&&u.type==='villager'&&u.hp>0)workers++
    const {food,gold}=t.resources
    return Math.min(5,1+Math.floor((homes+stalls*2)/3)+Math.floor(workers/10)+Number(homes>=1&&food>=350&&gold>=150))
  }
  class Neighbours{
    constructor(view){
      this.v=view;this.paths=new Map();this.plates=new Map();this.crowd=[]
    }
    plan(){
      const v=this.v,g=v.game,crowd=this.crowd
      crowd.length=0;this.index=0;this.smokers=0;this.fires=0
      if(!v.sky||v.motion.quiet||!g.teams[g.me])return
      if(this.epoch!==Math.floor(g.clock)||this.realm!==g.teams[g.me]){
        this.realm=g.teams[g.me];this.epoch=Math.floor(g.clock);this.activity=prosperity(g)
      }
      if(v.z<.74||v.placement||v.detail==='light'||!v.sky.full)return
      const day=(1-ease((v.weather.night-.29)*1.8))*(1-ease((v.sky.rain+v.sky.snow-.36)*2.1))
      if(day<.02)return
      if(this.nav!==g.nav||this.revision!==g.nav.revision){
        this.nav=g.nav;this.revision=g.nav.revision;this.paths.clear()
      }
      const homes=[],merchants=[],danger=[]
      for(const i of v.items){
        const b=i.o
        if(b.kind==='unit'&&!g.allied(b.team,g.me)&&!K.units[b.type].civil){danger.push(b);continue}
        if(b.team!==g.me||b.ghost||b.kind!=='building'||!b.done)continue
        const fraction=b.hp/v.maxHealth(b)
        if(fraction<.34||b.hit>0){danger.push(b);continue}
        if(fraction<.68)continue
        if(isHome(b))homes.push(i)
        else if(b.type==='market')merchants.push(i)
      }
      const chosen=[]
      let play=0,pets=0
      const add=(who,x,y,flip,action,alpha=1,pace=0)=>{
        crowd.push({who,x,y,depth:y+2.1,flip,action,alpha:day*alpha,pace})
      }
      const visit=(i,cart)=>{
        const b=i.o
        if(danger.some(d=>K.dist2(b,d)<265*265))return false
        if(!this.paths.has(b.id))this.paths.set(b.id,lane(g.nav,i,cart))
        const street=this.paths.get(b.id)
        if(!street||chosen.some(d=>K.dist2(d,street)<152*152))return false
        const dog=!cart&&(b.type==='hall'||play>pets)
        if(!cart&&(dog?pets:play)&&this.activity<4)return false
        chosen.push(street)
        const {x,y,slope,len}=street,clock=v.motion.now+b.id*1.893
        if(cart){
          const t=(clock*.073)%1,going=t<.5,m=(t%.5)*2
          const distance=len*ease((m-.05)/.79),s=going?1:-1,dx=s*(distance-len/2)
          const rolling=ease((m-.05)*10)*(1-ease((m-.76)*12))
          // Turn around behind a stall, do not mirror a full cart in view.
          const fade=.15+.85*ease(Math.min(m,1-m)*12)
          add('cart',x+dx,y+slope*dx,!going,distance/3.44,fade,rolling)
        }else{
          if(dog){
            pets++
            const s=Math.sin(clock*.95),dx=len*s*.5,p=Math.cos(clock*.95)
            add('dog',x+dx,y+dx*slope,p<0,clock*12.1,1,Math.abs(p))
          }else{
            play++
            const t=(clock*.28)%1,m=(t%.5)*2,s=t<.5?1:-1
            const p=clamp((m-.13)/.69,0,1),dx=len*.5
            const l=m<.45?(s===1):s<0
            const toss=ease(m*11)*(1-ease((m-.13)*4.1))
            const reach=ease((m-.59)*4)*(1-ease((m-.82)*5.55)),lift=Math.max(toss,reach)
            add('boy',x-dx,y-dx*slope,false,l?lift:0)
            add('girl',x+dx,y+dx*slope,true,l?0:lift)
            const delta=(2*p-1)*s*(dx-5.76),hand=p===0||p===1?10.4+lift*6.69:17
            add('ball',x+delta,y+delta*slope,false,hand+(len*.245+9)*4*p*(1-p))
          }
        }
        return true
      }
      for(const i of merchants)if(visit(i,true)&&chosen.length>=Math.min(this.activity,2))break
      // A hall keeps one dog even in the opening village. Homes gain
      // neighbours as the settlement grows, with a cap on visible crowds.
      homes.sort((a,b)=>Number(a.o.type==='hall')-Number(b.o.type==='hall')||a.o.id-b.o.id)
      let groups=0
      for(const i of homes)if(visit(i,false)&&++groups>=this.activity)break
      crowd.sort((a,b)=>a.depth-b.depth)
    }
    plate(resident){
      // Reuse small high-resolution poses across houses and frames. The
      // cart cycle spans two turns of the legs for one turn of the wheel.
      const {who,action,pace}=resident
      const step=who==='cart'?Math.round(action*5/pi)%20:who==='dog'?Math.round(action*8/pi)%16:Math.round(action*7)
      const speed=who==='cart'||who==='dog'?Math.round(pace*3):0
      const key=who+':'+step+':'+speed
      if(this.plates.has(key))return this.plates.get(key)
      const canvas=K.surface(44*3,38*3),ink=canvas.getContext('2d',{willReadFrequently:true})
      ink.scale(3,3);ink.translate(22,35);ink.lineCap='round';ink.lineJoin='round'
      if(who==='dog')hound(ink,step*pi/8,speed/3)
      else if(who==='cart')handcart(ink,step*pi/5,speed/3)
      else child(ink,step/7,who==='girl')
      finishPlate(ink)
      this.plates.set(key,canvas)
      return canvas
    }
    damage(c,i,loss){
      // Keep masonry cracks on the facade, even on narrow belfries. Seeking
      // in a replay or repairing the building simply swaps damage tiers.
      const v=this.v,{x,y,w,top,h,o}=i
      const tier=loss>.64?3:loss>.38?2:1,sign=o.id%3
      const cache=this.scars??=new Map(),key=i.key+':'+tier+':'+sign
      let sheet=cache.get(key)
      if(!sheet){
        const surface=K.surface(216,Math.round(216*h/w)),ink=surface.getContext('2d')
        const rnd=K.random(914+sign*933)
        ink.lineCap='round';ink.lineJoin='round'
        const sites=[]
        for(let j=0;j<=tier;j++){
          const a=108+(j%2?-1:1)*(7+37*rnd()),b=surface.height*(.46+.27*rnd())
          const g=ink.createRadialGradient(a,b,0,a,b,29)
          g.addColorStop(0,'#180d08df');g.addColorStop(.48,'#43231987');g.addColorStop(1,'#271b0c00')
          ellipse(ink,a,b,30,28,g)
          sites.push({u:a/216-.5,v:b/surface.height})
          let mx=a-8,my=b-14
          for(let k=0;k<7;k++){
            const nx=mx+15*rnd()-5.5,ny=my+1.42+5.2*rnd()
            line(ink,'#ffdb927d',1.48,mx+1.16,my+1.13,nx+1.16,ny+1.13)
            line(ink,'#28160f',2.7-k*.24,mx,my,nx,ny)
            if(k===3||k===5)line(ink,'#37170dc9',1.31,mx,my,mx-5.2,my+3,mx-4,my+5.9,mx-9.7,my+6.3)
            mx=nx;my=ny
          }
        }
        ink.globalCompositeOperation='destination-in'
        ink.drawImage(v.images[i.key],0,0,surface.width,surface.height)
        sheet={surface,sites}
        if(cache.size>=28)cache.delete(cache.keys().next().value)
        cache.set(key,sheet)
      }
      c.save();c.globalAlpha=i.cell?.4:clamp(.31+loss,0,1)
      c.drawImage(sheet.surface,x-w/2,top,w,h);c.restore()
      if(tier<3)return
      this.fires++
      const clock=v.motion.quiet?0:v.motion.now
      const weather=v.sky,wind=weather?K.windAt(weather,x,y):0
      for(let j=0;j<(loss>.83?3:2);j++){
        const {u,v:base}=sheet.sites[j],a=x+w*u,b=top+h*base,phase=clock*12+j*17+o.id
        const size=clamp(w*.121,11,27)*(1-.29*(weather?.rain||0))
        if(j<1||weather?.full)v.smoke(c,a,b-size*.69,o.id+j*11,size*.073,true)
        c.save();c.translate(a,b);c.scale(size,size)
        if(i.cell)c.globalAlpha=.45
        const glow=c.createRadialGradient(0,-.36,0,0,-.36,1.11)
        glow.addColorStop(0,'#ffc13da0');glow.addColorStop(.44,'#ff540483');glow.addColorStop(1,'#ff310000')
        ellipse(c,0,-.36,1.13,1.13,glow)
        for(let k=-1;k<=1;k++){
          const dx=k*.22,len=(1.04-.31*Math.abs(k))*(1+.18*Math.sin(phase+7*k)+.07*Math.cos(phase*2))
          const bend=.16*wind+.14*Math.cos(phase*.68+3*k)
          for(const [hue,f] of [['#e7400d',1],['#ff940e',.77],['#ffe260',.55],['#ffffcb',.23]]){
            const radius=.214*Math.sqrt(f),height=len*f
            c.fillStyle=hue;c.beginPath();c.moveTo(dx,-.01)
            c.bezierCurveTo(dx-radius*1.86,-height*.12,dx-radius,-height*.45,dx+bend*f,-height)
            c.bezierCurveTo(dx+radius*.69,-height*.51,dx+radius*1.84,-height*.17,dx,-.01);c.fill()
          }
        }
        if(weather?.full)for(let k=0;k<7;k++){
          const p=(clock*.87+j*.25+k*.17)%1
          c.globalAlpha=1-p
          circle(c,.39*Math.sin(k*327+p*4)+wind*p*.69,-.63-p*1.38,.047,'#ffca59')
        }
        c.restore()
      }
    }
    paint(c,depth){
      while(this.index<this.crowd.length&&this.crowd[this.index].depth<=depth){
        const i=this.crowd[this.index++],{x,y,action,who}=i
        c.save();c.globalAlpha=i.alpha
        if(who==='ball'){
          ellipse(c,x,y,2.94,1.5,'#341d0e52')
          circle(c,x,y-action,2.38,'#602f18');circle(c,x+.16,y-action-.19,1.91,'#d5782d')
          circle(c,x+.45,y-action-1.1,.8,'#f8d395')
        }else{
          const width=who==='cart'?23.5:who==='dog'?9.87:6.95
          groundShadow(c,x,y,width,who==='cart'?5.2:3.72)
          c.translate(x,y);if(i.flip)c.scale(-1,1)
          if(who==='cart')c.scale(1.16,1.16)
          c.drawImage(this.plate(i),-22,-35,44,38)
        }
        c.restore()
      }
    }
  }
  K.Neighbours=Neighbours
})(globalThis.KF)
