'use strict'
// Doors are measured in the cropped artwork. The threshold (not the centre
// of the lot) is the anchor for visits, egress, lamps and swinging leaves.
;((K)=>{
  const {clamp,ellipse}=K,pi=Math.PI
  const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)}
  const mix=(a,b,f)=>a+(b-a)*f
  const door={
    hall:[-.216,.867,.116,.151],hall2:[-.118,.875,.11,.132],hall3:[-.184,.854,.155,.143],
    hall4:[-.098,.794,.1,.119],hall5:[.005,.81,.096,.157],citadel:[-.163,.893,.107,.107],
    tower:[-.12,.922,.166,.132],castle:[-.186,.855,.123,.134],
    house:[-.174,.828,.111,.193],house2:[-.172,.826,.116,.211],house3:[-.204,.812,.127,.225],
    house4:[-.258,.846,.073,.125],house5:[-.211,.884,.069,.121],
    croft1:[-.149,.763,.116,.212],croft2:[-.204,.815,.105,.208],croft3:[-.199,.799,.088,.182],
    apiary1:[.327,.731,.092,.19],apiary2:[.324,.748,.096,.176],apiary3:[.287,.783,.062,.142],
    millTower1:[-.099,.926,.179,.211],millTower2:[-.095,.909,.152,.225],
    millTower3:[-.144,.922,.13,.197],millTower4:[-.121,.909,.103,.179],millTower5:[-.131,.894,.097,.15],
    barracks:[-.137,.655,.123,.165],barracks2:[-.142,.687,.113,.154],barracks3:[-.095,.686,.139,.166],
    barracks4:[-.116,.697,.107,.166],barracks5:[-.08,.697,.098,.143],chapel:[-.328,.811,.083,.145],
    university:[-.191,.905,.076,.115],stable:[.11,.829,.114,.203],lumber:[-.255,.771,.136,.191],
    mine:[-.133,.784,.128,.196],market:[-.137,.785,.126,.188],workshop:[-.154,.809,.161,.237],
    forge:[.11,.784,.123,.183],range:[.117,.726,.115,.218]
  }
  // Thresholds are measured from the middle of each isometric footprint.
  // Zero-width entries mark open halls with no doors to swing.
  const doors={
    Hall1:[-.07,.92,0,.1],Hall2:[-.15,.89,0,.11],Hall3:[-.18,.92,.092,.12],
    Hall4:[-.18,.918,.102,.13],Hall5:[-.204,.905,.114,.143],
    House1:[-.184,.897,.12,.22],House1B:[-.075,.927,.109,.23],House1C:[.015,.95,.11,.2],
    House2:[-.055,.878,.105,.19],House2B:[-.2,.907,.134,.19],
    House3:[-.077,.906,.092,.145],House4:[-.207,.937,.095,.164],House5:[-.165,.937,.079,.15],
    Mill1:[-.17,.9,0,.14],Mill2:[-.102,.596,.125,.171],Mill3:[-.015,.963,.135,.13],
    Mill4:[.035,.96,.126,.143],Mill5:[-.005,.967,.117,.12],
    Lumber1:[-.062,.872,0,.117],Lumber2:[-.124,.846,0,.17],Lumber4:[-.179,.84,0,.14],
    Mine1:[-.112,.856,0,.12],Mine2:[-.146,.835,0,.153],Mine4:[-.059,.8,.13,.21],
    Barracks1:[-.211,.876,0,.14],Barracks2:[-.241,.843,.14,.161],
    Castle3:[-.236,.893,.104,.134],Castle4:[-.231,.898,.093,.155],Castle5:[-.225,.891,.094,.154],
    Chapel3:[-.228,.903,.072,.14],Chapel4:[-.238,.898,.072,.14],Chapel5:[-.241,.914,.071,.127]
  }
  for(const [j,fronts] of [
    [[-.105,.86],[.08,.84],[-.154,.9],[.02,.838],[.162,.878]],
    [[-.194,.817],[-.157,.804],[-.238,.81],[-.136,.8],[.161,.802]],
    [[-.087,.855],[-.071,.838],[-.211,.826],[-.126,.779],[-.142,.8]]
  ].entries())for(const [i,p] of fronts.entries()){
    doors[(8+j)+'Hall'+(i+1)]=[...p,0,.128]
    doors[(8+j)+'House'+(i+1)]=[[-.1,-.19,-.126][j],.864,0,.15]
  }
  for(const [n,x] of [[8,-.118],[9,-.164],[10,-.098]]){
    doors[n+'Castle']=[x,.85,.113,.135]
    doors[n+'Chapel']=[-.126,.86,0,.145]
  }
  for(const n of ['','8','10'])for(const age of [3,4,5])doors[n+'Barracks'+age]=[-.273,.896,.075,.175]
  doors['9Barracks']=[.078,.82,.084,.19]
  for(const [k,opening] of Object.entries(doors))door['era'+k]=opening
  const sides={
    estate:[[-.174,.847],[-.066,.874],[.034,.783],[-.169,.898],[-.156,.81],[.001,.901],[.02,.848],[.118,.836]],
    citadelStyle:[[-.041,.907],[-.064,.795],[-.121,.927],[-.155,.87],[.036,.753],[-.031,.854],[-.153,.911],[-.221,.894]],
    houseLoft:[null,null,[-.137,.818],[-.219,.79],[-.202,.843],[-.213,.881]],
    houseFloor:[null,null,[-.205,.892],[-.23,.882],[-.199,.912],[-.211,.878]]
  }
  for(const [group,entries] of Object.entries(sides))entries.forEach((p,j)=>{
    if(p)door[group+j]=[...p,group==='estate'?.112:.09,group==='estate'?.194:.14]
  })
  // Window centre and half-width. The two leaves swing around opposite jambs.
  const panes={
    eraHouse2:[[.247,.688,.049]],eraHouse2B:[[.256,.683,.052]],
    eraHouse3:[[-.181,.374,.051],[-.206,.816,.036]],
    eraHouse4:[[-.245,.576,.037],[.254,.789,.051]],
    eraHouse5:[[-.206,.311,.042],[.242,.79,.051]],
    era8House2:[[.132,.651,.025],[.332,.609,.022]],
    era8House3:[[-.086,.491,.051],[-.168,.761,.048],[.35,.727,.031]],
    era8House4:[[-.209,.49,.064],[.145,.481,.054]],
    era8House5:[[-.267,.506,.045],[.22,.5,.04]],
    era9House2:[[.226,.643,.042]],era9House3:[[-.354,.714,.028]],
    era9House4:[[-.285,.685,.043],[-.104,.754,.043]],
    era10House2:[[.273,.57,.035]],era10House3:[[-.258,.468,.031],[-.036,.823,.026]],
    era10House4:[[.193,.477,.027],[.327,.437,.029]],
    era10House5:[[.232,.474,.029],[.327,.439,.025]],
    house:[[-.17,.498,.038],[.178,.684,.041]],
    house2:[[-.173,.48,.044],[.162,.662,.043]],house3:[[-.204,.398,.034],[.211,.67,.031]],
    house4:[[-.253,.514,.026],[.074,.47,.025]],house5:[[-.15,.555,.026],[.154,.535,.026]],
    hall:[[-.26,.546,.028],[.258,.578,.027]],hall2:[[-.23,.645,.027],[.092,.687,.023]],
    croft1:[[.209,.592,.061]],croft2:[[-.127,.366,.039],[.222,.657,.036]],
    croft3:[[-.204,.402,.035]],apiary1:[[-.048,.686,.039]],apiary2:[[-.047,.685,.037]],
    apiary3:[[-.099,.431,.038]],estate0:[[-.169,.515,.04],[.19,.455,.036]],
    estate1:[[-.216,.595,.035]],estate2:[[.093,.564,.044]],estate3:[[.091,.439,.036]],
    estate4:[[-.107,.416,.046]],estate5:[[-.078,.441,.045]],estate6:[[-.095,.422,.047]],estate7:[[.225,.239,.038]]
  }
  K.chimney={
    eraHouse2B:[.176,.01],eraHouse3:[.204,.018],eraHouse4:[.19,.02],eraHouse5:[.128,.022],
    era8House3:[.235,.019],era8House4:[.233,.021],era8House5:[-.035,.024],
    eraForge2:[.127,.13],eraForge4:[.232,.029],eraLumber4:[.22,.038],eraBarracks4:[.17,.059],
    era8Barracks5:[-.049,.046],guild8:[-.122,.046],
    house:[.066,.104],house2:[.07,.106],house3:[.113,.083],croft1:[.115,.02],croft2:[.108,.021],croft3:[.114,.032],
    apiary1:[-.015,.095],apiary2:[.102,.039],apiary3:[.104,.074],houseLoft2:[.056,.098],houseLoft3:[.107,.081],
    estate0:[.173,.047],estate1:[.136,.02],estate2:[.157,.021],estate4:[-.034,.016],estate5:[.107,.026],
    hall:[.139,.367],forge:[-.177,.015],workshop:[-.179,.114],lumber:[-.144,.15]
  }
  K.houseStyle=(o,seed,age)=>{
    // Neighbouring lots often have consecutive IDs. Cycle the basic type
    // first. The yard is chosen independently and remains through upgrades.
    const count=age>=2?4:3
    return (o.id+Math.abs(seed%7919)+o.team*5)%count
  }
  function opening(c,x,y,w,h,f,shade){
    if(f<.017)return
    c.save();c.translate(x,y)
    c.transform(1,.074,0,1,0,0)
    c.beginPath();c.moveTo(-w*.5,0);c.lineTo(-w*.5,-h*.676)
    c.bezierCurveTo(-w*.5,-h*1.075,w*.5,-h*1.075,w*.5,-h*.676)
    c.lineTo(w*.5,0);c.closePath()
    c.clip()
    const g=c.createLinearGradient(0,-h,0,0)
    g.addColorStop(0,'#130e0a');g.addColorStop(.668,shade?'#543120':'#372314')
    g.addColorStop(1,shade?'#ffbf61':'#90623a')
    c.fillStyle=g;c.fillRect(-w*.52,-h,w*1.05,h)
    for(const sign of [-1,1]){
      const width=w*(.5-.477*f)
      c.save();c.translate(sign*w*.5,0);c.scale(-sign,1)
      c.fillStyle='#623319';c.fillRect(0,-h,width,h)
      c.fillStyle='#b36832';c.fillRect(.04*w,-h,width*.686,h)
      c.fillStyle='#4c311f'
      for(const row of [.28,.713])c.fillRect(0,-row*h,width,1.221)
      ellipse(c,width*.713,-h*.472,.861*(1-.699*f),.777,'#f8bc59')
      c.restore()
    }
    c.restore()
  }
  // Distant shutters often differ by much less than one screen pixel.
  // Cache the painted pair, never the time, wind or individual window.
  function pair(c,dx,dy,right,style,half,angle){
    const height=half*2.258
    c.save();c.translate(dx,dy)
    c.transform(1,right?-.185:.105,0,1,0,0)
    for(const s of [-1,1]){
      const projected=Math.cos(angle)*half
      c.save();c.translate(s*half,-height*.5)
      c.transform(-s*projected/half,.156*Math.sin(angle),0,1,0,0)
      c.fillStyle='#4a2919';c.fillRect(-.24,-.25,half+.46,height+.531)
      c.fillStyle=style===0?'#84462a':style===1?'#456340':'#935125'
      c.fillRect(.257,.112,half-.524,height-.285)
      c.fillStyle='#230f0e91';c.fillRect(half*.495,.101,.421,height)
      c.fillRect(0,height*.191,half,.683);c.fillRect(0,height*.78,half,.701)
      c.fillStyle='#efc570';c.fillRect(0,0,half,.376)
      c.restore()
    }
    c.restore()
  }
  function slats(c,i,night,time,gust,cache){
    const windows=panes[i.key]
    if(!windows)return
    const {x,top,w,h,home}=i
    for(const [j,[a,b,size]] of windows.entries()){
      const day=smooth(1-(night-.18)*1.52)
      const phase=(time*.047+i.o.id*.227+j*.291)%1
      const open=day*(1-.93*smooth((phase-.782)*23)*smooth((1-phase)*19))
      const half=w*size
      const dx=x+a*w,dy=top+b*h
      const angle=pi*(open*.897+.017*Math.cos(time*2+i.o.id*.5+j)*gust)
      const right=a>.05,style=home.style%3
      if(!cache||half>6){
        pair(c,dx,dy,right,style,half,angle)
        continue
      }
      // Quantise only below 1.58 device pixels per world unit. The
      // widest cached leaf moves less than a quarter pixel at the edge.
      const phaseKey=Math.round(angle*20),width=Math.round(half*64)
      const key=(((width*3+style)*2+Number(right))*128+phaseKey)
      let image=cache.get(key)
      if(!image){
        const radius=Math.ceil(width/32+1.25)
        image=K.surface(6*radius,6*radius)
        const g=image.getContext('2d')
        g.scale(3,3)
        pair(g,radius,radius,right,style,width/64,phaseKey/20)
        if(cache.size>=192)cache.delete(cache.keys().next().value)
        cache.set(key,image)
      }
      const r=image.width/6
      c.drawImage(image,dx-r,dy-r,2*r,2*r)
    }
  }
  function ornaments(c,style){
    if(style<2){
      for(let j=0;j<2;j++){
        const px=6*j,py=1.72*j
        ellipse(c,px+2,py,5.4,2.11,'#3b200d80')
        c.fillStyle='#8d4123';c.fillRect(px-2.56,py-5.1,5.22,4.1)
        ellipse(c,px,py-1.1,2.61,.97,'#833924')
        ellipse(c,px,py-5.07,3.42,1.221,'#d0823d')
        for(let k=0;k<7;k++){
          const ax=px+Math.sin(2.399*k)*2.714,ay=py-5.71-Math.cos(2.399*k)*1.72
          ellipse(c,ax,ay,1.4,2.5,k%2?'#37501b':'#799535',k*2.4)
          if(k%2)ellipse(c,ax-.58,ay-1,1.41,1.03,style?'#ffb637':'#ee6655')
        }
      }
    }else{
      for(let j=0;j<3;j++)for(let k=0;k<3-j;k++){
        const px=3.88*k+j*1.909,py=-j*3.012
        c.lineCap='round';c.beginPath();c.moveTo(px,py);c.lineTo(px+8,py-3.7)
        c.lineWidth=3.991;c.strokeStyle=j%2?'#5c331b':'#7d4420';c.stroke()
        ellipse(c,px,py,1.598,1.825,'#c28344')
        ellipse(c,px-.43,py-.057,.831,.977,'#f4be71')
      }
    }
  }
  function yard(c,i,cache){
    const {home,x,y,w}=i,style=home.style
    const scale=w/108,dx=x+w*(style%2?-.32:.258),dy=y+w*.048
    if(!cache){
      c.save();c.translate(dx,dy);c.scale(scale,scale)
      ornaments(c,style)
      c.restore()
      return
    }
    const index=Math.min(style,2)
    if(!cache[index]){
      const img=cache[index]=K.surface(112,84),g=img.getContext('2d')
      g.setTransform(4,0,0,4,32,56)
      ornaments(g,index)
    }
    c.drawImage(cache[index],dx-8*scale,dy-14*scale,28*scale,21*scale)
  }
  const onFoot=u=>u&&K.units[u.type]&&!K.units[u.type].vehicle&&!K.riders.has(u.type)&&u.type!=='mountain'
  const faceAt=(x,y)=>Math.round(Math.atan2(y/.562,x)*4/pi+8)%8
  class Facades{
    constructor(view){
      this.view=view
      this.lots=new Map()
      this.routes=new Map()
      this.active=new Map()
      this.drawn=new Map()
      this.serial=0
    }
    begin(){
      this.serial++
      this.drawn.clear()
      const v=this.view,now=v.motion.now
      for(const [id,r] of this.routes)if(now-r.at>r.span||r.at>now+.052)this.routes.delete(id)
      if(this.serial%182===0){
        for(const [id] of this.lots)if(!v.game.get(id))this.lots.delete(id)
      }
    }
    handle(o){
      let home=this.lots.get(o.id)
      if(!home){
        home={born:0,style:Math.abs(o.id*7919+this.view.game.seed)%5,occupants:new Map(),last:-5,visits:[]}
        this.lots.set(o.id,home)
      }
      return home
    }
    dates(){
      const data=[],g=this.view.game
      for(const [id,home] of this.lots){
        if(home.born>0&&g.clock-home.born<827&&g.get(id)?.done)data.push([id,home.born])
      }
      return data
    }
    restore(dates){
      const g=this.view.game
      if(!Array.isArray(dates)||dates.length>g.structures.length)return
      for(const entry of dates){
        if(!Array.isArray(entry)||entry.length!==2)continue
        const [id,time]=entry,b=g.get(id)
        if(b?.kind==='building'&&b.done&&Number.isFinite(time)&&time>0&&time<=g.clock)this.handle(b).born=time
      }
    }
    open(b,at,span){
      const home=this.handle(b)
      home.from=home.until>=at?home.from:at
      home.until=Math.max(home.until||0,at+span)
    }
    route(u,b,mode,at){
      const v=this.view
      if(!onFoot(u)||!b||!b.done||v.motion.quiet||!v.game.visible(b)||!v.inFrame(b,260))return
      const skin=v.game.level(u.type,u.team).skin,span=.466
      const near=K.paintSequence(skin,'walk',false)
      const far=skin==='villager'?K.paintSequence(skin,'walk',true):near
      this.routes.set(u.id,{type:u.type,team:u.team,mode,at,near,far,span,x:u.x,y:u.y,b:b.id})
      this.open(b,at,span)
    }
    notice(e){
      const v=this.view,g=v.game
      if(e.kind==='built'){
        const b=g.get(e.building)||g.structures.find(o=>o.x===e.x&&o.y===e.y&&o.type===e.type)
        if(b)this.handle(b).born=g.clock
      }
      if(!e.unit||!e.building)return
      const b=g.get(e.building)
      if(!b||!g.visible(b))return
      const u=e.kind==='sheltered'?b.garrison?.find(o=>o.id===e.unit):g.get(e.unit)
      if(e.kind==='sheltered')this.route(u,b,'enter',g.clock)
      if(e.kind==='spawn')this.route(u,b,'leave',g.clock)
      // Deposits happen at the actual drop point, on any side of the lot.
      // Only shelter and spawn may replace an actor's path with a door effect.
      if(e.kind==='deposit'&&u?.type==='villager'&&g.visible(u)&&!v.motion.quiet){
        v.motion.deposit(u,e,g.clock)
        this.routes.delete(u.id)
        const door=this.lots.get(b.id)?.entry
        if(door&&K.dist(door,e)<76)this.open(b,g.clock,.33)
      }
    }
    building(i){
      const v=this.view,{o,key,x,w,h,top}=i
      if(!v.game.settings.frontier||K.isStroke(o.type)||['farm','trestle','pasture'].includes(o.type))return
      const home=i.home=this.handle(o)
      home.visits.length=0
      this.drawn.set(o.id,i)
      if(home.last===this.serial-1&&home.occupants.size){
        for(const [id,u] of home.occupants){
          const outside=v.game.get(id)
          if(outside&&!outside.inside&&outside.hp>0&&v.game.visible(outside))this.route(outside,o,'leave',v.motion.now)
        }
      }
      home.occupants.clear()
      if(o.garrison)for(const u of o.garrison)if(onFoot(u))home.occupants.set(u.id,u)
      home.last=this.serial
      const p=door[key]
      home.entry=p?{x:x+p[0]*w,y:top+p[1]*h,width:p[2]*w,height:p[3]*h}:null
      home.wear=clamp((v.motion.now-home.born)/827,0,1)
      if(home.wear<.03&&o.hp>v.maxHealth(o)*.9)home.wear=0
    }
    passages(items){
      const v=this.view
      if(!this.routes.size||v.motion.quiet)return
      this.active.clear()
      for(const i of items)if(i.o.kind==='unit'&&this.routes.has(i.o.id))this.active.set(i.o.id,i)
      for(const [id,r] of this.routes){
        const i=this.drawn.get(r.b),exit=i?.home?.entry
        if(!exit)continue
        const person=this.active.get(id),entering=r.mode==='enter'
        if(!person&&!entering)continue
        const t=clamp((v.motion.now-r.at)/r.span,0,1)
        const f=entering?1-t:t
        const px=entering?r.x:person.x,py=entering?r.y:person.y
        const dx=px-exit.x,dy=py-exit.y,dist=Math.hypot(dx,dy/K.ASPECT)
        // If the door is on the far side, fade into the nearest façade
        // within one step instead of racing through the whole building.
        const reach=Math.min(1,29/Math.max(1,dist))
        const x=px-dx*reach*(1-f),y=py-dy*reach*(1-f)
        const direction=entering?faceAt(-dx,-dy):faceAt(dx,dy)
        const shrink=clamp(Math.min(exit.width/17,exit.height/38),.46,.93)
        const size=mix(reach<1?.94:shrink,1,smooth(f/.536))
        const alpha=smooth(f/(reach<1?.42:.187))
        const depth=reach<1?y+5:Math.max(i.depth+.1,y+3)
        const steps=direction>4?r.far:r.near
        const key=steps[Math.min(steps.length-1,Math.floor(t*steps.length))]
        const img=v.images[key+'_'+r.team]||v.images[key]
        if(!img)continue
        const metrics=K.paintSize(r.type,key)
        const h=K.units[r.type].h*(metrics?.scale??1)*size,w=h*img.width/img.height
        const flip=direction>2&&direction<6,anchor=metrics?.anchor??.956
        if(person)Object.assign(person,{key,x,y,w,h,top:y-h*anchor,anchor,img,flip,depth,visitAlpha:alpha})
        else i.home.visits.push({x,y,w,anchor,img,flip,alpha})
      }
    }
    draw(c,i){
      const v=this.view,h=i.home,s=v.sky
      if(!s||i.o.ghost||v.z<.57||i.cell&&!(h.until>=v.motion.now-.162))return
      const e=h.entry,clock=v.motion.now
      const distant=v.quality.level<=1&&v.z*v.dpr<1.58
      if(!i.cell&&i.o.type==='house'&&!v.game.settings.heritage&&v.z>.76)yard(c,i,distant&&(this.gardens??=[]))
      if(!i.cell&&v.z>.84&&panes[i.key])slats(c,i,v.weather.night,s.quiet?0:clock,K.windAt?.(s,i.x,i.y)??s.wind,distant&&(this.shutters??=new Map()))
      if(!e||s.quiet)return
      const cycle=(clock*.061+i.o.id*.2869)%1
      const idle=cycle>.864&&v.weather.night<.51
      const waiting=(h.until??-1)-clock
      const f=waiting>-.161?smooth((waiting+.161)*6.1)*smooth((clock-h.from)*11.2):idle?smooth((cycle-.864)*35)*smooth((1-cycle)*36)*.75:0
      h.openness=f
      if(f>0&&e.width)opening(c,e.x,e.y,e.width,e.height,f,v.weather.night>.23)
      for(const {x,y,alpha,img,w,anchor,flip} of h.visits){
        c.globalAlpha=alpha
        K.sprite(c,img,x,y,w,anchor,flip)
        c.globalAlpha=1
      }
    }
  }
  K.Facades=Facades
})(globalThis.KF)
