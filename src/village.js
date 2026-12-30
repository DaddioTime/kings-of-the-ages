'use strict'
// The simulation supplies the clock, not the display refresh rate. All the
// decorative effects can be stopped without touching a saved game.
;((K)=>{
  const {clamp,buildings,ellipse,sprite}=K,tau=Math.PI*2
  const wheels=[]
  function millWheel(age){
    if(wheels[age])return wheels[age]
    const img=wheels[age]=K.surface(444,444),c=img.getContext('2d')
    c.translate(222,222);c.scale(3,3)
    const line=(a,b,x,y,col,w)=>{
      c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(a,b);c.lineTo(x,y);c.stroke()
    }
    for(let i=0;i<4;i++){
      c.rotate(Math.PI/2)
      const rim=age<=2?13:16
      line(.2,0,.2,-71,'#2c160b',4.2)
      line(-.45,0,-.45,-71,'#bd8450',1.84)
      line(-1.1,0,-1.1,-69,'#efd49c',.7)
      line(rim-1,-20,rim,-69,'#492917',2.1)
      line(rim-1.4,-20,rim-.5,-68,'#bd8752',.82)
      for(let j=18;j<=69;j+=5.5)line(-2,-j,rim+1,-j-.45,'#56331d',1.37)
      const weave=c.createLinearGradient(0,0,rim,-.6)
      weave.addColorStop(0,'#8a663d')
      weave.addColorStop(.17,age<=2?'#d1af77':'#e8d1a1')
      weave.addColorStop(.5,age<=2?'#f3dbac':'#fff3cc')
      weave.addColorStop(.94,'#caa678');weave.addColorStop(1,'#8c6843')
      c.beginPath();c.moveTo(2,-25);c.lineTo(2,-68);c.lineTo(rim,-68)
      c.quadraticCurveTo(rim-3,-49,rim-1,-25);c.closePath()
      c.fillStyle=weave;c.fill();c.lineWidth=.8;c.strokeStyle='#4a281b';c.stroke()
      for(let j=26;j<=67;j+=5.5){
        line(2,-j,rim-.7,-j-.5,'#5e391c7d',.9)
        line(2,-j-.78,rim-.6,-j-1.2,'#fff8cdad',.53)
      }
      if(age>=3)line(2.5,-62,rim-.7,-62.5,age>=5?'#263f72':'#955627',age>=5?3:1.7)
      line(-2,-11,2,-11,'#36291b',2.1)
      line(-2,-10.6,2,-10.6,'#ecbc75',.7)
    }
    ellipse(c,0,0,6.5,6.5,'#433125')
    ellipse(c,-.2,-.6,5.5,5.5,'#ddae65')
    ellipse(c,.1,.2,4.4,4.4,'#713e21')
    return img
  }
  const hubs=[[0,0],[.389,.404],[.389,.364],[.413,.346],[.434,.327],[.42,.375]]
  const chimneys={house:[.064,.18],house2:[.071,.13],house3:[.103,.081],croft1:[.12,.04],croft2:[.12,.04],croft3:[.1,.07],apiary1:[0,.1],apiary2:[.10,.05],apiary3:[.12,.05],hall:[.15,.34],forge:[.31,.1]}
  const lamps={hall:[[-.18,.63],[.13,.54],[.24,.67]],house:[[-.11,.65],[.18,.55]],mill:[[-.15,.5],[.11,.51]],
    tower:[[0,.31]],castle:[[.1,.47],[-.24,.41],[.21,.72]],chapel:[[0,.47]],market:[[.2,.62],[-.19,.59]],barracks:[[.14,.57]],forge:[[.14,.6]]}
  const windows={...lamps,
    // Positions are measured on the cropped artwork for each age. The
    // optional third value scales narrow slits or large pairs of panes.
    hall:[[-.265,.55,1.2],[.26,.58,1.2],[.07,.71],[.189,.81]],
    hall2:[[-.23,.65],[-.08,.647],[.102,.688],[.337,.841,.68]],
    hall3:[[-.41,.646,.65],[-.084,.379,.65],[.068,.411,.68],[.17,.364,.64],
      [.117,.748,.64],[.264,.774,.68],[.371,.714,.68]],
    hall4:[[-.314,.6,.65],[.034,.325,.8],[.18,.415,.66],[.26,.684],[.336,.651],[.077,.69,.72]],
    hall5:[[-.384,.735],[-.302,.76],[-.21,.782],[.302,.76],[.385,.735],[.001,.413,.75]],
    house:[[-.169,.49],[.196,.454],[.179,.686]],house2:[[-.172,.483],[.18,.45],[.16,.66]],
    house3:[[-.205,.403],[.036,.382,.74],[.116,.676],[.205,.676]],
    castle:[[-.39,.561,.62],[-.03,.345,.65],[.077,.342,.6],[.06,.723,.69],[.286,.657,.68]],
    chapel:[[-.083,.598,.64],[-.02,.566,.69],[.045,.544,.72],[.114,.512,.73],[.235,.404,.7]],wonder:[[-.17,.5],[0,.2],[.18,.5],[.095,.66],[-.08,.66]],
    market:[[-.235,.536],[.076,.395,.73],[.237,.366],[.346,.38]],tower:[[0,.29],[.092,.31]],
    stable:[[-.22,.48],[.15,.53]],lumber:[[.04,.53]],mine:[[.14,.47]],dock:[[-.15,.51],[.035,.48]],
    university:[[-.22,.63],[-.05,.4],[.15,.51],[.2,.51]],range:[[-.14,.53]],workshop:[[.11,.55]],
    wellVillage:[[-.28,.43],[-.10,.37],[.21,.41],[.27,.41]],neutralInn:[[-.06,.57],[.23,.55],[-.18,.49]]
  }
  const flags={hall4:[.25,.23,.89],hall5:[.224,.24,.83]}
  // Decorative lambs share the grazing cycle of the herd but have no game IDs.
  const seasons=K.labels(['Frühling','Sommer','Herbst','Winter'])
  function climate(g){
    const phase=g.clock/300
    const season=Math.floor(phase)%4
    const hour=(8+g.clock/20)%24
    const night=g.settings.dayCycle?clamp((Math.abs(hour-12)-5.6)/2.7,0,1):0
    const dusk=4*night*(1-night)
    const blend=i=>{
      // Start on green grass. Subsequent springs keep the thaw from the
      // preceding winter and the new colour fades in over 90 game seconds.
      if(!g.settings.seasons||i===3&&phase<1)return 0
      const d=Math.abs((phase%4)-(i+.5)),t=clamp((.65-Math.min(d,4-d))/.3,0,1)
      return t*t*(3-2*t)
    }
    return {night,dusk,hour,phase,season:g.settings.seasons?season:-1,seasonName:g.settings.seasons?seasons[season]:'',
      summer:blend(1),autumn:blend(2),winter:blend(3)}
  }
  K.climate=climate
  const trailFill=(ctx)=>{
    const s=K.surface(74,54),c=s.getContext('2d'),rng=K.random(20261214)
    const g=c.createRadialGradient(37,27,0,37,27,33)
    g.addColorStop(0,'#c3935a');g.addColorStop(.37,'#aa7d48db');g.addColorStop(.62,'#aa834d72');g.addColorStop(.9,'#644f3500')
    c.scale(1,.73);c.fillStyle=g;c.fillRect(0,0,74,74)
    for(let i=0;i<135;i++){
      let a=rng()*tau,r=Math.sqrt(rng())*24
      ellipse(c,37+Math.cos(a)*r,30+Math.sin(a)*r,.6+rng()*1.9,rng()+.5,i%4===1?'#ffe4a062':'#71512d40')
    }
    return s
  }
  function banner(c,x,y,scale,ink,phase,breeze=1){
    c.save();c.translate(x,y);c.scale(scale,scale)
    c.strokeStyle='#483020';c.lineWidth=2.1;c.beginPath();c.moveTo(0,2);c.lineTo(0,-21);c.stroke()
    c.strokeStyle='#d5af6c';c.lineWidth=.78;c.stroke()
    ellipse(c,0,-22,1.9,1.9,'#ffd780')
    const force=clamp(Math.abs(breeze),0,1.25)
    c.scale(clamp(breeze*7,-1,1)*(.775+.235*Math.min(1,force)),1)
    const wave=(j,h=0)=>[j*4.35,-20+h+j*(1.368-force*.961)+Math.sin(phase-j*.92)*Math.min(2.87,j*.68)*(.22+force*.832)]
    c.beginPath();c.moveTo(0,-20)
    for(let j=1;j<=6;j++)c.lineTo(...wave(j))
    c.lineTo(...wave(4,6))
    for(let j=6;j>=0;j--)c.lineTo(...wave(j,12))
    c.closePath()
    const cloth=c.createLinearGradient(0,0,27,0)
    const fold=.51+.17*Math.sin(phase)
    cloth.addColorStop(0,'#08163877');cloth.addColorStop(fold-.23,'#08163839')
    cloth.addColorStop(fold,'#07173593');cloth.addColorStop(1,'#08163853')
    c.fillStyle=ink;c.fill();c.fillStyle=cloth;c.fill()
    c.strokeStyle='#f4c767';c.lineWidth=.72;c.stroke()
    c.beginPath();c.moveTo(...wave(2,2));c.lineTo(...wave(2.7,6));c.lineTo(...wave(2,10));c.lineTo(...wave(1.3,6));c.fillStyle='#ffe6a2';c.fill()
    c.restore()
  }
  Object.assign(K.View.prototype,{
    buildingArt(o,age,key,w,anchor){
      // Use only the last seen age, team, art and ID, even when a house
      // changes hands or gains a floor in unexplored territory.
      if(o.type==='farm'&&this.game.settings.heritage){
        let crop='crop0'
        if(o.ghost)crop=key.startsWith('crop')?key:crop
        else if(o.done&&o.amount){
          const stage=o.sown==null?4:Math.floor((this.game.clock-o.sown)/3)
          const left=Math.ceil(5*o.amount/this.game.cropYield(o.team))*2
          crop=stage<4?'crop'+Math.max(0,stage):left>=10?'cropFull':'cropCut'+left
        }
        return {key:crop,w:168,anchor:70/128}
      }
      if(o.done&&key.startsWith('era')){
        const height=this.images[key].height/this.images[key].width
        if(o.type==='house')return {key,w:Math.min(99+age*2,125/height),anchor:.83}
        if(o.type==='hall')return {key,w:Math.min(184+age*10,222/height),anchor:.8}
        if(o.type==='mill')return {key,w:Math.min(95+age*4,158/height),anchor:.87}
        if(o.type==='chapel')return {key,w:Math.min(157,208/height),anchor:.86}
        if(o.type==='castle')return {key,w:Math.min(213+age*6,234/height),anchor:.82}
        if(o.type==='tower')return {key,w:this.game.settings.reigns?Math.min(80,166/height):80,anchor:.91}
        return {key,w,anchor:o.type==='dock'?.72:.79}
      }
      if(o.done&&this.game.settings.heritage&&o.type==='house')return {key,w:109,anchor:.81}
      if(o.ghost&&(!o.done||o.type!=='house'||!this.game.settings.frontier||key.startsWith('houseFloor')||key.startsWith('houseLoft')))return {key,w,anchor}
      const track=buildings[o.type].track
      if(track)return {key:o.type,w:57.6,anchor:.5}
      if(o.type==='trestle')return {key:o.type,w:o.span*2+29,anchor:.45}
      if(!o.done&&!K.isBarrier(o.type)&&o.type!=='farm'){
        const p=o.progress
        return {key:p<.27?'footings':p<.73?'frame':'roofWorks',w:Math.max(92,buildings[o.type].tiles*54),anchor:p<.27?.57:p<.73?.72:.75}
      }
      if(o.done&&o.type==='mill')return {key:'millTower'+age,w:102+age*2,anchor:.83}
      if(o.done&&o.type==='pasture')return {key,w:166,anchor:.61}
      if(o.done&&o.type==='house'&&!o.floor&&o.style==null&&this.game.settings.frontier){
        const variant=K.houseStyle(o,this.game.seed,age)
        if(variant===3&&this.game.settings.dynasty&&age>=2)
          return {key:'estate'+this.game.settings.civilizations[o.team],w:100+age*3,anchor:.8}
        if(variant===1||variant===2)return {key:(variant===1?'croft':'apiary')+Math.min(3,Math.ceil(age*.6)),w:112,anchor:.75}
        return {key:K.artKey('house',age),w,anchor}
      }
      if(o.done&&key.startsWith('estate'))return {key,w:100+age*3,anchor:.8}
      if(o.done&&o.type==='castle'&&this.game.settings.dynasty)return {key,w:225+(age-3)*9,anchor:.81}
      if(o.done&&o.type==='house'&&!o.floor){
        const style=(o.style??o.id)%3,variation=Math.min(3,Math.ceil(age*.6))
        if(style)return {key:(style===1?'croft':'apiary')+variation,w:112,anchor:.75}
      }
      return {key,w,anchor}
    },
    countryside(c){
      const g=this.game,v=g.valley,cl=this.weather=climate(g)
      const left=this.cx-this.w/this.z*.5,top=this.cy-this.h/this.z*.5,width=this.w/this.z,height=this.h/this.z
      c.save()
      if(cl.season>=0){
        if(cl.summer>0){
          c.fillStyle='rgba(242,195,63,'+cl.summer*.057+')'
          c.fillRect(left,top,width,height)
        }
        if(cl.autumn>0){
          c.fillStyle='rgba(211,109,33,'+cl.autumn*.122+')'
          c.fillRect(left,top,width,height)
        }
        if(cl.winter>0){
          c.fillStyle='rgba(230,239,248,'+cl.winter*.48+')'
          c.fillRect(left,top,width,height)
        }
      }
      if(!this.trailImage)this.trailImage=trailFill()
      if(this.lastPrints!==Math.floor(g.tick/12)||this.printSource!==v){
        this.printSource=v;this.lastPrints=Math.floor(g.tick/12)
        this.prints=[]
        for(const key in v.trails){
          const a=v.trails[key]
          if(a[0]<(g.settings.heritage?6:3)||g.roads.has(+key))continue
          const p=K.tileCentre(+key)
          const alpha=g.settings.heritage?Math.min(.54,(a[0]-5)*.039):Math.min(.95,(a[0]-2)*.11)
          this.prints.push({...p,alpha,seed:+key})
        }
      }
      if(g.settings.frontier)this.grove?.paths(c,this.prints)
      for(const p of this.prints){
        if(!this.inFrame(p,60)||!g.visible(p)||g.terrain.wet(p.x,p.y))continue
        c.globalAlpha=p.alpha
        const centre=p.ink||p
        c.drawImage(this.trailImage,centre.x-37+(p.seed%5),centre.y-24+(p.seed%3))
      }
      c.globalAlpha=1
      if(g.settings.frontier){
        for(const [id,path] of g.entrances().paths){
          const b=g.get(id)
          if(!b||!this.inFrame(b,240)||!g.visible(b)||!g.visible(path.end))continue
          c.save()
          c.lineCap='round';c.lineJoin='round'
          c.beginPath();c.moveTo(path.door.x,path.door.y)
          c.lineTo(path.end.x,path.end.y)
          for(const [width,colour] of [[26,'#4d351f28'],[22,'#9873449a'],[17,'#dfb877b8'],[11,'#e7c89172']]){
            c.lineWidth=width;c.strokeStyle=colour;c.stroke()
          }
          c.setLineDash([3,6]);c.strokeStyle='#81532f66';c.lineWidth=2;c.stroke()
          c.restore()
        }
      }
      for(const b of v.ruins){
        if(!this.inFrame(b)||!g.visible(b))continue
        c.globalAlpha=clamp((b.until-g.clock)/21,0,.88)
        const stone=buildings[b.type].armor||b.type==='chapel'
        sprite(c,this.images[stone?'stoneWreck':'wreck'],b.x,b.y,buildings[b.type].w*.94,.7)
      }
      c.restore()
    },
    forestArt(o,key,w){
      const cl=this.weather
      if(o.sprout>0&&o.sprout-this.game.clock<36)return {key:o.type,w:o.w*(.23+.25*(1-(o.sprout-this.game.clock)/36))}
      if(!o.amount)return {key,w}
      const evergreen=o.type==='fir'||o.type==='pines'
      if(o.germinated!=null)w*=Math.min(1,.5+(this.game.clock-o.germinated)/90)
      const tint=(o.id*17%79)/113+.09
      const grove=(Math.floor(o.x/297)+Math.floor(o.y/271))%4===0
      if(cl.winter>tint&&o.id%5)key='snowy'
      else if(!evergreen&&cl.autumn>tint)key='maple'
      else if(evergreen&&grove&&(cl.autumn>tint*.71||cl.season<0&&o.id%3===0))key='larch'
      return {key,w}
    },
    mechanics(c,i){
      const {o,x,y,w,h,top,key}=i
      if(!o.done||o.ghost||buildings[o.type].track)return
      const age=this.game.teams[o.team].age
      const clock=this.motion.quiet?0:this.motion.now
      const wind=this.sky?K.windAt(this.sky,x,y):1
      if(o.type==='mill'){
        const [u,v]=K.millHubs?.[key]||hubs[age],a=x+(u-.5)*w,b=top+v*h
        c.save();c.translate(a,b)
        if(K.millHubs?.[key]){
          // The shaft faces the street at an angle. Project the turning
          // wheel into the plane of the facade, around the measured hub.
          const phase=clock*(.82+.027*(o.id%5))+.24*Math.sin(clock*.49+o.id)+o.id*.74
          c.transform(.90,.115,0,1,0,0)
          c.rotate(phase)
          const size=Math.min(h*1.06,w*1.37)
          c.drawImage(millWheel(age),-size*.5,-size*.5,size,size)
        }else{
          c.rotate(clock*.62+(o.id%5)*.3)
          const r=w*1.08
          c.drawImage(this.images.sails,-r*.498,-r*.50,r,r*.978)
        }
        c.restore()
        ellipse(c,a,b,3.3,3.3,'#754011');ellipse(c,a-1,b-1,1.45,1.45,'#ffdb82')
      }
      if(o.type==='pasture'){
        const pens=[[.02,-.08],[-.18,-.04],[.18,.01],[-.27,.057],[-.066,.08],[.097,.124]]
        for(let j=0;j<(o.sheep||0);j++){
          const [u,v]=pens[j],a=clock*.69+j*5,px=x+u*w+Math.cos(a)*4,py=y+v*w+Math.sin(a)*2
          const lamb=j===o.sheep-1&&this.game.clock-o.lambAt<25
          ellipse(c,px,py,10,4,'#2b180954')
          const frame=this.motion.quiet?2:K.grazingFrame(this.motion.now,o.id+j)
          sprite(c,this.images['sheepRest'+frame],px,py,lamb?17:24,.84,Math.sin(a)>0)
        }
      }
      if(this.game.settings.dynasty&&!this.motion.quiet&&this.z>.59){
        // Work in the courtyard is visible only while orders are being made.
        const workshop=o.queue?.[0],colour=K.colors[o.team]
        if(workshop||o.type==='market'&&!this.sky?.full||o.type==='guild6'){
          const phase=(clock*.172+o.id*.161)%1
          const p=phase<.5?phase*2:2-phase*2
          const a=x+(p-.5)*.45*w,b=y+(.03+.056*(1-Math.abs(p-.5)*2))*w
          const frame=[0,1,0,2][Math.floor(clock*7)%4],skin='villager'+(workshop?'Step':'gold')+frame
          const actor=this.images[skin+'_'+o.team]||this.images[skin]
          if(actor){
            ellipse(c,a,b,8,3,'#24170c69')
            sprite(c,actor,a,b,16,.956,phase>.5)
          }
          if(workshop&&o.type==='forge'&&Math.sin(clock*5)>.5){
            c.fillStyle='#ffd977'
            for(let k=0;k<5;k++)c.fillRect(x+w*.2+Math.cos(k*2.34+clock)*7,b-24-(clock*23+k*4)%18,2,2)
          }
        }
        if(!i.poles&&!key.startsWith('era')&&!(buildings[o.type].nation>=8)&&(o.type==='castle'||key.startsWith('guild'))){
          banner(c,x-w*.24,top+h*.57,.69,colour,clock*4+o.id,wind)
          if(age>=4)banner(c,x+w*.24,top+h*.57,.69,colour,clock*4+o.id+.4,wind)
        }
        if(o.type==='house'&&key.startsWith('estate')&&age>=4){
          for(const d of [-1,1])sprite(c,this.images.flowers,x+d*w*.32,y+w*.087,21,.7)
        }
      }
      if((K.chimney?.[key]||chimneys[key])&&!this.motion.quiet){
        const [a,b]=K.chimney?.[key]||chimneys[key]
        const activity=o.team===this.game.me?(this.neighbours.activity||1):1
        if(!i.home||o.hp/this.maxHealth(o)>.42){
          this.smoke(c,x+a*w,top+b*h,o.id,.63+.072*activity+(o.queue?.length?.24:0)+(this.sky?.cover||0)*.14)
          this.neighbours.smokers++
        }
      }
      if(i.poles)K.streamers(c,i,this.sky)
      else if(flags[key]){
        const [a,b,scale]=flags[key]
        banner(c,x+w*a,top+h*b+scale*22,scale,K.colors[o.team],clock*3.8+o.id,wind)
      }
      if(o.type!=='farm'&&o.type!=='trestle'&&!K.isBarrier(o.type)){
        const loss=1-o.hp/this.game.stats(o).max
        if(i.home&&loss>.19)this.neighbours.damage(c,i,loss)
        else if(loss>.19){
          c.save()
          for(let j=0;j<Math.floor(loss*6);j++){
            const u=x+.27*w*Math.sin(o.id+j*303),v=top+h*(.42+(j%3)*.107)
            const grad=c.createRadialGradient(u,v,1,u,v,w*.105)
            grad.addColorStop(0,'#220f07bc');grad.addColorStop(1,'#220e0700')
            ellipse(c,u,v,w*.135,w*.11,grad)
            c.beginPath();c.moveTo(u-3,v-7);c.lineTo(u+2,v);c.lineTo(u-2,v+1);c.lineTo(u+1,v+7)
            c.lineWidth=1.8;c.strokeStyle='#322117';c.stroke()
          }
          c.restore()
        }
      }
    },
    twilight(c){
      const {night,dusk}=this.weather
      if(!night)return
      const w=this.w/this.z,h=this.h/this.z
      c.save()
      c.fillStyle='rgba(10,24,62,'+night*.53+')';c.fillRect(this.cx-w/2,this.cy-h/2,w,h)
      if(dusk){
        c.fillStyle='rgba(252,117,33,'+dusk*.14+')';c.fillRect(this.cx-w/2,this.cy-h/2,w,h)
      }
      c.globalAlpha=night
      for(const {o,x,top,w,h,key} of this.items){
        if(this.sky){
          const lights=windows[key]||windows[o.type]||(key.startsWith('guild')?windows.university:null)
          if(!lights||o.ghost||o.kind!=='post'&&(!o.done||o.hp<this.game.stats(o).max*.36))continue
          const time=this.sky.time
          for(const [j,[u,v,scale=1]] of lights.entries()){
            const phase=o.id*5.91+j*17.43,on=clamp(night*2.8-.5-.48*Math.sin(phase),0,1)
            if(!on)continue
            const a=x+w*u,b=top+h*v,r=clamp(w*.114,10,20)*scale
            const flame=.89+.06*Math.sin(phase+time*3)+.05*Math.sin(time*6.3+phase*.3)
            c.globalAlpha=on*flame
            const glow=c.createRadialGradient(a,b,0,a,b,r)
            glow.addColorStop(0,'#ffe5a5fa');glow.addColorStop(.2,'#ffb243a8');glow.addColorStop(1,'#ff9e2300')
            ellipse(c,a,b,r*1.08,r,glow)
            c.save();c.translate(a,b);c.scale(scale,scale);c.translate(-a,-b)
            c.fillStyle='#7d431d';c.fillRect(a-2.44,b-3.7,4.88,7.4)
            c.fillStyle='#ffdc82';c.fillRect(a-1.88,b-3,3.76,6)
            c.fillStyle='#fff4bd';c.fillRect(a-1.38,b-2,2.15,4)
            c.fillStyle='#9c572d';c.fillRect(a-.32,b-3,.64,6);c.fillRect(a-1.9,b-.74,3.8,.68)
            c.restore()
          }
          if(this.sky.full&&o.kind==='building'&&!['tower','lumber','mine'].includes(o.type)){
            const a=x+w*.023,b=top+h*.84,r=w*.33
            const pool=c.createRadialGradient(a,b,0,a,b,r)
            pool.addColorStop(0,'#ffbd536c');pool.addColorStop(1,'#ffa43e00')
            c.globalAlpha=night;c.save();c.translate(a,b);c.scale(1,.44);c.translate(-a,-b)
            ellipse(c,a,b,r,r,pool);c.restore()
          }
          continue
        }
        if(!o.done||o.ghost||!lamps[o.type]||o.hp<this.game.stats(o).max*.36)continue
        for(const [u,v] of lamps[o.type]){
          const a=x+w*u,b=top+h*v,r=clamp(w*.12,10,19)
          const glow=c.createRadialGradient(a,b,0,a,b,r)
          glow.addColorStop(0,'#ffe893e8');glow.addColorStop(.24,'#ffb8468b');glow.addColorStop(1,'#ff920b00')
          ellipse(c,a,b,r,r,glow)
          c.fillStyle='#fff4b8';c.fillRect(a-1.65,b-2.5,3.3,5)
        }
      }
      c.restore()
    }
  })
})(globalThis.KF)
