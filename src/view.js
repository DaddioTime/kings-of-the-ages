'use strict'
;((K)=>{
  const {clamp,sprite,ellipse,buildings,units,goods}=K
  const tau=2*Math.PI
  const tree = n=>goods[n.type]==='wood'
  function ring(c,x,y,w,h,color,width,dash=null){
    c.beginPath();c.ellipse(x,y,w,h,0,0,tau)
    c.lineWidth=width;c.strokeStyle=color
    if(dash)c.setLineDash(dash)
    c.stroke()
    if(dash)c.setLineDash([])
  }
  const barrier=K.isBarrier
  const wallKey=(x,y)=>Math.round(y)*32768+Math.round(x)
  const directions=[[-1,-1],[1,-1],[1,1],[-1,1]]
  function wallShape(pos,team,walls,gateArt,aligned=false){
    let mask=0
    for(const [i,[x,y]] of directions.entries()){
      if(walls.get(wallKey(pos.x+x*K.half,pos.y+y*K.rise))===team)mask|=1<<i
    }
    const at=(x,y)=>walls.get(wallKey(pos.x+x*K.half,pos.y+y*K.rise))===team
    // At an exposed end the first neighbour alone cannot distinguish a
    // diagonal from the alternating cells of a horizontal or vertical run.
    let endX=0,endY=0
    if(aligned&&mask&&!(mask&(mask-1))){
      const [sx,sy]=directions[Math.log2(mask)]
      if(!at(sx*2,sy*2)){
        if(at(sx*2,0)&&!at(0,sy*2))endX=sx
        if(at(0,sy*2)&&!at(sx*2,0))endY=sy
      }
    }
    const east=endX||(mask===3||mask===12)&&(at(-2,0)||at(2,0))
    const north=endY||(mask===6||mask===9)&&(at(0,-2)||at(0,2))
    if(east||north){
      const dx=north?(mask&6?1:-1)*K.half*.5:0
      const dy=east?(mask&12?1:-1)*K.rise*.5:0
      if(gateArt)return {key:gateArt,flip:!!pos.axis,orientation:east?'ew':'ns',dx,dy}
      const n=pos.type!=='wall'?0:endY<0?1:east?Math.abs(Math.round(pos.x/K.half))%7:0
      return {key:pos.type+(east?'EW':'NS')+(n<4?n:0),flip:false,dx,dy}
    }
    if(gateArt)return {key:gateArt,flip:!!pos.axis,orientation:'diag',diagFlip:mask===10||mask!==5&&!!pos.axis}
    if(pos.type==='wall'){
      const p=K.grid(pos),flag=(mask===5||mask===10)&&(Math.round(p.u+p.v)%5===0)
      return {key:'wall'+mask+(flag?'Flag':''),flip:false}
    }
    if(K.art['palisade'+mask])return {key:'palisade'+mask,flip:false}
    return {key:'palisade',flip:mask?!!(mask&10):!!pos.axis}
  }
  const barrierWidth=(type,era)=>type==='gate'?(era?152:80):type==='woodGate'?(era?123:74):60
  const barrierAnchor=(type,era)=>era&&K.isGate(type)?.835:type==='gate'?.846:type==='woodGate'?1-23/104:1-21/(type==='wall'?96:82)
  function diamond(c,p,n,fill,stroke,width=1.5){
    c.beginPath()
    for(const q of K.corners(p,n))c.lineTo(q.x,q.y)
    c.closePath()
    if(fill){c.fillStyle=fill;c.fill()}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
  }
  const lifeColor=(v,red)=>red?'#fa6456':v>.55?'#87df53':v>.28?'#ffc951':'#ff6054'
  function health(c,x,y,w,v,red,full){
    const height=full?7:5
    c.fillStyle='rgba(15,20,16,.87)';c.fillRect(x-w*.5-1,y-1,w+2,height+2)
    c.fillStyle='#391d13';c.fillRect(x-w*.5,y,w,height)
    c.fillStyle=lifeColor(v,red);c.fillRect(x-w*.5,y,w*v,height)
    c.fillStyle='rgba(254,255,235,.42)';c.fillRect(x-w*.5,y,w*v,1.3)
    if(full){
      c.strokeStyle='#f5d07c';c.lineWidth=1;c.strokeRect(x-w*.5-1.5,y-1.5,w+3,height+3)
    }
  }
  function shadow(c,images,x,y,w,h,alpha){
    c.globalAlpha=alpha
    c.drawImage(images.shadow,x-w*.5,y-h*.5,w,h)
    c.globalAlpha=1
  }
  function selection(c,x,y,width,selected,color){
    ellipse(c,x,y,width,width*.5,selected?'#fdcc521f':'#fdf9c81f')
    ring(c,x,y,width,width*.5,'#2118058a',selected?3.7:2.8)
    ring(c,x,y,width,width*.5,color,selected?2:1.45)
  }
  class View {
    constructor(canvas,mini,art,game,defer=false){
      this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false})
      this.mini=mini;this.mc=mini.getContext('2d',{alpha:false})
      this.images=art.images;this.masks=art.masks
      const media=matchMedia('(prefers-reduced-motion: reduce)'),view=this
      this.reduceEffects=K.storage.get('reduceEffects')==='on'
      this.reducedMotion={get matches(){return view.reduceEffects||media.matches}}
      this.quality=new K.Quality()
      this.land=new K.Landscapes()
      this.detail=K.storage.get('details')||'auto'
      // Retire only the old artwork preference. Other preferences and saves are independent.
      K.storage.remove('figures')
      this.fx=[];this.items=[];this.time=0;this.lastMap=-1
      this.selected=new Set();this.hover=0;this.cursor=null;this.placement=null
      this.setGame(game,defer)
      this.resize()
      this.home()
    }
    setGame(game,defer=false){
      const {W,H}=game
      const changed=this.game?.settings.living!==game.settings.living||this.game?.settings.expanse!==game.settings.expanse||this.game?.mission?.chapter!==game.mission?.chapter||JSON.stringify(this.game?.scenario?.plan)!==JSON.stringify(game.scenario?.plan)||this.game?.seed!==game.seed||this.game?.map!==game.map||this.game?.mode!==game.mode||this.game?.settings.size!==game.settings.size||this.game?.settings.procedural!==game.settings.procedural||JSON.stringify(this.game?.homes)!==JSON.stringify(game.homes)
      this.lastRelic=0;this.followRelic=null
      if(K.$?.('pilgrimArrow'))K.$('pilgrimArrow').hidden=true
      this.quality.reset(game.units.length);this.land.clear()
      this.backdrop?.dispose();this.backdrop=new K.Backdrop()
      this.game=game;this.motion=new K.Motion();this.partial=0;this.waterState=null
      this.sites=null;this.village=K.Facades?new K.Facades(this):null
      this.grove=K.Woodland?new K.Woodland(this):null
      this.material=new K.Materials(this)
      this.neighbours=new K.Neighbours(this)
      if(defer&&this.ground){this.ground.width=1;this.ground.height=1;this.ground=null}
      if(!defer&&(!this.ground||changed)){
        if(this.ground){this.ground.width=1;this.ground.height=1}
        this.ground=K.landscape(game,this.images)
        this.mapBase=K.surface(610,360)
        const mc=this.mapBase.getContext('2d')
        mc.imageSmoothingQuality='high'
        mc.drawImage(this.ground,0,0,610,360)
        mc.fillStyle='rgba(22,30,16,.15)';mc.fillRect(0,0,610,360)
        this.openGround=K.surface(610,360)
        this.openGround.getContext('2d').drawImage(this.mapBase,0,0)
        for(const n of game.nodes){
          const x=n.x*610/W,y=n.y*360/H
          if(tree(n)){
            const scale=game.terrain.scale
            ellipse(mc,x+2/scale,y,7/scale,5/scale,'#2b452c')
            ellipse(mc,x,y-2/scale,5.4/scale,4/scale,'#326338')
            ellipse(mc,x-1/scale,y-3/scale,3.7/scale,2.9/scale,'#57813e')
          }
        }
      }
      this.fx=[];this.items=[];this.lastMap=-1;this.selected=new Set([game.position()?.id].filter(Boolean));this.inspectedPath=null
      if(this.w)this.resize()
    }
    // Pixel density changes only the world buffer. The HUD, minimap,
    // camera and hit tests keep their original CSS coordinates.
    fitCanvas(level){
      this.densityLevel=level
      this.dpr=this.quality.density(this.w,this.h,devicePixelRatio,level)
      const width=Math.round(this.w*this.dpr),height=Math.round(this.h*this.dpr)
      if(this.canvas.width!==width)this.canvas.width=width
      if(this.canvas.height!==height)this.canvas.height=height
    }
    resize(){
      const rect=this.canvas.getBoundingClientRect()
      this.w=rect.width;this.h=rect.height
      this.fitCanvas(this.detail==='auto'?this.quality.densityLevel:0)
      const small=this.w<=760
      this.baseZoom=small ? clamp(Math.min(this.w/646,this.h/584),.63,1.04) :
        clamp(Math.min(this.w/1310,(this.h-100)/649),.68,1.5)
      this.minZoom=Math.max(this.game.settings.expanse?.24:.38,this.w/this.game.terrain.box.width,this.h/this.game.terrain.box.height)
      this.maxZoom=Math.max(2.15,this.baseZoom*2.1)
      this.z=clamp(this.zoomFactor*this.baseZoom||this.baseZoom,this.minZoom,this.maxZoom)
      if(this.cx!==undefined)this.pan(this.cx,this.cy)
      this.lastMap=-1
    }
    home(){
      const p=this.game.position()||this.game.homes[this.game.me]
      this.zoomFactor=1
      this.z=clamp(this.baseZoom,this.minZoom,this.maxZoom)
      this.pan(p.x+(this.w>760?24:0),p.y+(this.w>760?-4:0))
    }
    focus(p){
      const shift=this.w<=760&&this.h>520?32/this.z:p.kind==='building'?-8:-58/this.z
      this.pan(p.x,p.y+shift)
    }
    pan(x,y){
      const a=this.w/(this.z*2),b=this.h/(this.z*2)
      const box=this.game.terrain.box
      // The HUD obscures a strip at both ends, especially in portrait.
      // Allow those edges under the HUD so every village stays reachable.
      const portrait=this.w<=760&&this.h>520,wide=this.h<=520
      const head=(portrait?154:wide?72:118)/this.z
      const foot=(portrait?Math.min(this.h*.36,265):wide?98:178)/this.z
      this.cx=clamp(x,box.left+a,box.right-a);this.cy=clamp(y,box.top+b-head,box.bottom-b+foot)
    }
    margin(c,edge,span,dir){
      // Fade a reflected strip of ground into the frame. Everything outside
      // the playable rectangle remains decorative, with no reflected units.
      if(span<=0)return
      const {W,H}=this.game,ry=this.ground.height/H
      c.save();c.translate(0,edge);c.scale(1,dir)
      c.fillStyle='#0f1a27';c.fillRect(0,-.5,W,span+2)
      c.save();c.scale(1,-dir)
      c.globalAlpha=.52
      c.drawImage(this.ground,0,(dir===1?edge-span:edge)*ry,this.ground.width,span*ry,0,dir===1?-span:0,W,span)
      c.restore()
      const fade=c.createLinearGradient(0,0,0,span)
      fade.addColorStop(0,'#101c2c77');fade.addColorStop(.76,'#0e1728ed');fade.addColorStop(1,'#0b1421')
      c.fillStyle=fade;c.fillRect(0,-1,W,span+2)
      c.fillStyle='#c8a7767a';c.fillRect(0,0,W,1.4/this.z)
      c.restore()
    }
    ringOverview(show){
      const pointer=this.cursor&&this.screen(this.cursor)
      if(!show){
        const frame=this.ringFrame
        if(!frame)return
        this.ringFrame=null
        // A deliberate pan or wheel zoom during planning wins.
        if(this.cx!==frame.cx||this.cy!==frame.cy||this.z!==frame.z)return
        const {cx,cy,factor}=frame.back
        this.zoomFactor=factor
        this.z=clamp(this.baseZoom*factor,this.minZoom,this.maxZoom)
        this.pan(cx,cy)
      }else{
        const h=K.nearest(this.game.list(this.game.me,'hall',true),this.cursor||{x:this.cx,y:this.cy})
        if(!h)return
        const back={cx:this.cx,cy:this.cy,factor:this.z/this.baseZoom}
        const narrow=this.w<=760,low=this.h<530
        const top=low?88:narrow?162:155
        const foot=low?105:narrow?Math.min(this.h*.36,265):178
        const height=Math.max(188,this.h-top-foot)
        this.z=clamp(Math.min(this.z,(this.w-34)/(44*K.half+48),height/(44*K.rise+80)),this.minZoom,this.maxZoom)
        this.zoomFactor=this.z/this.baseZoom
        this.pan(h.x,h.y+(foot-top)/(2*this.z)-19)
        this.ringFrame={cx:this.cx,cy:this.cy,z:this.z,back,h}
      }
      this.cursor=pointer?this.point(pointer.x,pointer.y):null
      this.lastMap=-1
    }
    zoom(s,x=this.w/2,y=this.h/2){
      const pt=this.point(x,y)
      this.z=clamp(this.z*s,this.minZoom,this.maxZoom)
      this.zoomFactor=this.z/this.baseZoom
      this.pan(pt.x-(x-this.w/2)/this.z,pt.y-(y-this.h/2)/this.z)
      this.lastMap=-1
    }
    point(x,y){return {x:this.cx+(x-this.w/2)/this.z,y:this.cy+(y-this.h/2)/this.z}}
    screen(p){return {x:(p.x-this.cx)*this.z+this.w/2,y:(p.y-this.cy)*this.z+this.h/2}}
    inFrame(o,pad=160){
      return Math.abs(o.x-this.cx)<this.w/this.z*.5+pad&&Math.abs(o.y-this.cy)<this.h/this.z*.5+pad
    }
    opaque(i,p){
      const {key,x,w,h,flip,top}=i
      const u=(p.x-(x-w*.5))/w,v=(p.y-top)/h
      if(u<0||u>=1||v<0||v>=1)return false
      if(p.x<i.cutLeft||p.x>i.cutRight)return false
      if(i.portal)return K.gatehouse.opaque(i,u,v)
      if(i.construction){
        const s=i.construction,{width,height}=s.img
        if(!s.mask){
          const raw=s.img.getContext('2d').getImageData(0,0,width,height).data
          s.mask=new Uint8Array(width*height)
          for(let j=3;j<raw.length;j+=4)s.mask[j>>2]=raw[j]
        }
        return s.mask[Math.floor(v*height)*width+Math.floor(u*width)]>54
      }
      const {width,height}=this.images[key]
      const col=Math.min(width-1,Math.floor((flip?1-u:u)*width))
      return this.masks[key][Math.floor(v*height)*width+col]>54
    }
    hit(p,touch=false,preferUnit=false){
      if(preferUnit){
        // In a crowd, aim at the visible body or feet of an opposing
        // person even when a roof, friendly rider or marker covers it.
        let selected=null,best=Infinity
        for(const {o,x,y,top,h,w} of this.items){
          if(o.kind!=='unit'||o.ghost||o.hp<=0||this.game.relations[this.game.me]?.[o.team]!=='enemy'||!this.game.visible(o))continue
          const dx=Math.abs(p.x-x),dy=Math.max(0,top+h*.17-p.y,p.y-y)
          if(dx>Math.min(25,w*.41)+(touch?9:3)||dy>(touch?14:6))continue
          const d=dx*dx+dy*dy+.05*(p.y-y+h*.33)**2
          if(d<best){best=d;selected=o}
        }
        if(selected)return selected
      }
      for(const r of this.game.relics)if(!r.carrier&&!r.temple&&this.game.visible(r)&&
        (Math.hypot((p.x-r.x)*this.z,(p.y-r.y)*this.z+this.relicRise(r))<(touch?26:21)||Math.abs(p.x-r.x)<23&&p.y>r.y-31&&p.y<r.y+5))return r
      let arch=null,close=null,min=touch?24/this.z:Math.min(18,9/this.z)
      for(let i=this.items.length-1;i>=0;i--){
        const item=this.items[i],{o,x,y,w,h,top}=item
        if(!o.id||o.ghost||o.hp<=0||(o.kind==='node'||o.kind==='shoal')&&o.amount<=0)continue
        if(this.opaque(item,p)){
          if(item.behind?.some(u=>this.opaque(u,p))||item.crossing?.some(u=>this.opaque(u,p)))continue
          return o
        }
        // The clear arch is part of the gate control. Still prefer a person
        // seen through it, even if the pointer lands between two pixels.
        if(!arch&&o.done&&K.isGate(o.type)&&Math.abs(p.x-x)<w*.15&&p.y>top+h*.5&&p.y<=y)arch=o
        const d=Math.hypot(Math.max(0,Math.abs(p.x-x)-w*.27),Math.max(0,Math.abs(p.y-top-h*.56)-h*.32))
        if(d<min&&o.kind!=='building'){min=d;close=o}
      }
      return close||arch
    }
    effect(e){
      if(e.kind!=='ping'&&!this.inFrame(e,365))return
      if(e.kind==='herdStep')return this.motion.stepAside(this.game.get(e.animal),e,this.game.clock)
      if(this.grove?.event(e))return
      if(this.sky&&e.kind==='gather'&&['wood','stone','gold'].includes(e.key))return
      const durations={spawn:.66,hit:.48,impact:.62,fallen:.65,collapse:1.2,age:1.6,built:.98,housing:2.4,empty:.55,
        gather:.33,deposit:.9,move:.68,command:.74,attack:.7,ping:5.2,heal:.96}
      if(!durations[e.kind])return
      if((e.kind==='deposit'||e.kind==='housing')&&e.team!==this.game.me)return
      if(this.fx.length>145)this.fx.shift()
      // Construction feedback must fade even while planning in pause.
      const realTime=e.kind==='ping'||e.kind==='collapse'||e.kind==='built'||e.kind==='housing'
      const duration=realTime&&K.isBarrier(e.type)?.52:durations[e.kind]
      this.fx.push({...e,at:realTime?performance.now()*.001:this.time,duration,realTime})
    }
    water(c){
      if(this.game.map==='pass'||this.game.map==='highlands'||this.game.map==='plains')return
      const {riverX,waterRadius,bridges,H,scale}=this.game.terrain
      const t=this.time
      const lo=Math.max(0,this.cy-this.h/(2*this.z)-26),hi=Math.min(H,this.cy+this.h/(2*this.z)+25)
      c.lineCap='round'
      for(let i=0;i<1080*scale;i++){
        const y=(i*918.42+t*(3+i%9*.62))%H
        if(y<lo||y>hi||waterRadius(y)<9||bridges.some(by=>Math.abs(by-y)<40))continue
        const x=riverX(y)+Math.sin(i*82.36)*(waterRadius(y)-7)
        if(Math.abs(x-this.cx)>this.w/this.z*.5+16||!this.game.terrain.wet(x,y,-6))continue
        const pulse=.5+.5*Math.sin(i*42+t*(1.4+i%3))
        c.globalAlpha=pulse**2*.64
        c.strokeStyle=i%4?'#bbf6ed':'#fffedf'
        c.lineWidth=(i%3===1?1.4:.86)
        const w=(1+i%8)*(.3+pulse)
        c.beginPath()
        c.moveTo(x-w,y);c.quadraticCurveTo(x-w*.4,y+1.5,x,y);c.lineTo(x+w,y-.8);c.stroke()
        if(i%11===0)ellipse(c,x,y,1,3*pulse,'#fffde3')
      }
      c.globalAlpha=1
    }
    item(o){
      let key=o.type,w=o.w,anchor=.9,flip=o.flip||false,x=o.x,y=o.y,wall
      if(o.style&&o.solid){
        key=o.style
        // Vary exposed peaks without changing the underlying impassable ridge.
        const slope=Math.sin(o.y*.017+this.game.seed*.003)
        if(key==='peak'&&slope<-.43)key='bluff'
        else if(key!=='peak'&&slope<-.3)key='crag'
        w*=1+.11*slope
      }
      if(o.kind==='shoal'){
        if(o.pen){key='netFarm';w=94}
        anchor=.56;y+=Math.sin(this.time*2.2+o.id)*1.7
      }else if(o.kind==='node'){
        if(o.amount<=0){if(!tree(o))return;w=o.w*.32;key='stump'}
        anchor=tree(o)?.935:.78
        if(this.game.valley&&tree(o))({w,key}=this.forestArt(o,key,w))
        if(this.game.terrain.type==='oasis'&&o.amount&&tree(o))key='palm'
        if(this.game.terrain.type==='meadow'&&o.amount&&o.type==='berries'){key='appleTree';w=76}
        if(K.wild(key)||key==='sheep')({x,y,flip,key,w,anchor}=this.motion.animal(o))
      }else if(o.kind==='building'){
        const age=o.age||this.game.teams[o.team].age
        w=buildings[o.type].w
        if(o.type==='hall')w+=[0,0,5,20,29,33][age]
        key=o.art||(o.done?this.game.art(o.type,o.team,o):'site')
        if(!o.done)w=barrier(o.type)?51:Math.max(w*.85,92)
        anchor=o.done?(key==='tower'?.91:o.type==='mill'?.867:key==='field'?.56:o.type==='barracks'?.723:.802):.69
        if(this.game.valley)({key,w,anchor}=this.buildingArt(o,age,key,w,anchor))
        if(o.done&&key.startsWith('houseFloor'))anchor=.86
        if(o.done&&barrier(o.type)){
          if(K.isGate(o.type)&&!this.game.settings.heritage)key=o.type+(o.locked?'Locked':o.open?'Open':'')
          flip=!!o.axis;w=barrierWidth(o.type,this.game.settings.heritage);anchor=barrierAnchor(o.type,this.game.settings.heritage)
          const shape=wallShape(o,o.team,this.walls,K.isGate(o.type)?key:null,this.game.settings.reigns)
          key=shape.key;flip=shape.flip;x+=shape.dx||0;y+=shape.dy||0
          if(this.game.settings.reigns)wall=shape
        }
      }else if(o.kind==='unit'){
        const track=this.motion.sample(o)
        x=track.px;y=track.py
        const frame=o.action>0?3:o.walking?[1,0,2,0][Math.floor(track.phase/7)%4]:0
        key=o.type==='villager'?this.motion.worker(o,track,this.game):units[o.type].vehicle?o.type:
          this.motion.walkFrame(o,track,(this.frameStats[o.team].skin[o.type]??=this.game.level(o.type,o.team).skin),frame)
        if(o.type==='engine')key=K.engineFrame(o)
        if(o.type==='knight'&&this.game.learned(o.team,'paladin'))
          key=this.motion.walkFrame(o,track,'paladin',frame===3||o.walking&&frame!==0?1:0)
        if(o.type==='trader'&&this.motion.newMotion)
          key='traderStride'+(o.walking&&!this.motion.quiet?Math.floor(track.phase/7.6)%8:0)
        if(o.type==='ram'&&this.game.learned(o.team,'heavy'))key='reinforced'
        const image=this.images[key]
        const size=K.paintSize(o.type,key)
        const height=units[o.type].h*(size?.scale??1)
        w=height*image.width/image.height
        flip=track.handover?track.handover.left:o.facing<0;anchor=size?.anchor??.956
        if(o.action>0&&units[o.type].vehicle&&!this.motion.quiet)
          x+=(flip?1:-1)*w*K.recoil(o.type,1-(o.action-this.motion.now+this.game.clock)/.32)
        if(K.sailing(o)){
          anchor=.89
          if(!this.motion.quiet)y+=Math.sin(this.motion.now*1.85+o.id)*1.14
        }
      }
      if(o.kind==='landmark'||o.kind==='post'){
        const site=o.kind==='post'?this.game.landmark(o):o
        if(site){key=site.type;w=K.placesOfInterest[key].w*(site.compact?.64:1);anchor=.77}
      }
      if(o.kind==='relic'){key='shrine';w=60;anchor=.81}
      const img=this.images[key+'_'+o.team]||this.images[key]
      const h=w*img.height/img.width
      const item={o,x,y,key,w,h,top:y-h*anchor,anchor,flip,img,depth:buildings[o.type]?.track?-3:o.type==='trestle'?-2:o.type==='farm'||o.type==='pasture'?-1:(barrier(o.type)?y:o.y)+(K.isGate(o.type)?24:0)+(o.kind==='building'?o.r*.35:o.kind==='unit'?5:0)}
      if(wall)K.gatehouse.prepare(this,item,wall)
      if(o.kind==='unit'||o.kind==='node'&&K.beast(o))this.pose(item)
      if(o.kind==='building'&&!o.ghost){
        if(!o.done&&this.worksite&&this.game.valley)this.worksite(item,this.game.teams[o.team].age)
        if(o.done){
          if(K.fortTile(this.game,o))item.rim=this.game.nav.rim?.get(o.id)
          this.village?.building(item)
          if(this.sky&&!this.sky.quiet)K.flagBase(item)
        }
      }
      this.items.push(item)
    }
    collect(){
      this.items.length=0
      this.frameStats=this.game.teams.map(()=>({skin:Object.create(null),health:Object.create(null)}))
      this.motion.frame(this)
      this.village?.begin()
      const game=this.game
      this.walls??=new Map()
      this.walls.clear()
      for(const b of game.structures)if(K.fortTile(game,b)&&game.visible(b))this.walls.set(wallKey(b.x,b.y),b.team)
      for(const n of game.nodes)if(this.inFrame(n)&&game.visible(n))this.item(n)
      for(const d of game.decor)if(d.solid&&this.inFrame(d))this.item(d)
      if(game.fog&&!game.result)for(const b of game.vision.ghosts())if(this.inFrame(b,295))this.item(b)
      for(const b of game.structures)if(this.inFrame(b,295)&&game.visible(b))this.item(b)
      for(const p of game.posts)if(this.inFrame(p)&&game.visible(p))this.item(p)
      for(const p of game.mappedPlaces())if(!p.post&&this.inFrame(p,190)&&
        !game.structures.some(b=>game.visible(b)&&K.edge(b,p)<62))this.item(p)
      for(const f of game.fish)if((f.amount>0||f.pen)&&game.visible(f)&&this.inFrame(f))this.item(f)
      for(const r of game.relics)if(!r.carrier&&!r.temple&&game.visible(r)&&this.inFrame(r))this.item(r)
      for(const u of game.units)if(this.inFrame(u)&&game.visible(u))this.item(u)
      this.village?.passages(this.items)
      this.portals=game.settings.reigns?K.gatehouse.arrange(this):[]
      this.items.sort((a,b)=>a.depth-b.depth)
      this.findCover()
    }
    // Store only actors already behind the current sprite in depth order.
    // Local buckets keep this independent of the total number of trees.
    findCover(){
      const columns=new Map()
      for(const i of this.items){
        const {o,x,y,w,top}=i
        if(o.kind==='unit'){
          if(o.team!==this.game.me||K.sailing(o)||this.z<.58&&!this.selected.has(o.id))continue
          const column=Math.floor(x/96)
          if(!columns.has(column))columns.set(column,[])
          columns.get(column).push(i)
          continue
        }
        if(!columns.size||i.portal||o.ghost||!(tree(o)&&o.amount>0||o.solid||o.kind==='building'&&o.type!=='farm'||o.type==='vein'||o.type==='rock'))continue
        const edge=w/2+24,last=Math.floor((x+edge)/96)
        for(let j=Math.floor((x-edge)/96);j<=last;j++){
          const bucket=columns.get(j)
          if(bucket)for(const u of bucket){
            if(u.y<top-10||u.top>y+15||Math.abs(x-u.x)>edge)continue
            ;(i.behind??=[]).push(u)
          }
        }
      }
    }
    // Build each occluder once before compositing the scene. Overwriting a
    // canvas between individual drawImage calls forces browsers to copy or
    // flush it for every tree. The atlas is read-only during the depth pass.
    prepareCover(){
      const objects=this.items.filter(i=>i.behind)
      if(!objects.length)return
      if(!this.feather){
        const disc=this.feather=K.surface(128,128),g=disc.getContext('2d')
        const brush=g.createRadialGradient(64,64,0,64,64,64)
        brush.addColorStop(0,'rgba(0,0,0,.93)')
        brush.addColorStop(.43,'rgba(0,0,0,.86)')
        brush.addColorStop(1,'rgba(0,0,0,0)')
        g.fillStyle=brush;g.fillRect(0,0,128,128)
      }
      // Use native pixels at high zoom and supersample distant objects. Pack
      // tallest first, leaving a clear gutter for filtered sprite edges.
      const pixels=this.z*this.dpr*(objects.length>=16?1.17:1.5)
      for(const i of objects)i.scale=Math.min(pixels,i.img.width/i.w)
      objects.sort((a,b)=>b.h*b.scale-a.h*a.scale)
      let edge=512,density=1,used=0
      for(;;){
        let x=1,y=1,row=0
        for(const i of objects){
          const a=Math.max(1,Math.ceil(i.w*i.scale*density))
          const b=Math.max(1,Math.ceil(i.h*i.scale*density))
          if(x+a>=edge){x=1;y+=row+2;row=0}
          if(x+a>=edge||y+b>=edge){y=edge;break}
          i.cell={x,y,a,b}
          row=Math.max(row,b);x+=a+2
        }
        if(y<edge){used=y+row+1;break}
        if(edge<2048)edge*=2
        else if(density>1/128)density*=.8
        else{
          // Even an unexpectedly dense custom scene must not block a frame.
          for(const i of objects)delete i.cell
          return
        }
      }
      // Size the occlusion atlas to occupied rows. A single dense street
      // must not force every subsequent frame to clear a 2048² texture.
      if(!this.cover||this.cover.width<edge||this.cover.height<used){
        if(this.cover){this.cover.width=1;this.cover.height=1}
        this.cover=K.surface(edge,Math.min(edge,Math.ceil(used/256)*256))
      }
      const mask=this.cover.getContext('2d')
      mask.clearRect(0,0,edge,used)
      for(const i of objects){
        const {x,y,a,b}=i.cell
        mask.save()
        mask.translate(x,y)
        mask.beginPath();mask.rect(0,0,a,b);mask.clip()
        if(i.flip){mask.translate(a,0);mask.scale(-1,1)}
        mask.drawImage(i.img,0,0,a,b)
        if(this.sky&&this.material){
          mask.setTransform(a/i.w,0,0,b/i.h,x-a*(i.x-i.w/2)/i.w,y-b*i.top/i.h)
          this.material.brush(mask,i,true)
        }
        mask.setTransform(a/i.w,0,0,b/i.h,x,y)
        mask.globalCompositeOperation='destination-out'
        // A crowd behind the battlements used to erase the whole arch.
        // Keep the outline of the barrier, including over a column of riders.
        if(barrier(i.o.type))mask.globalAlpha=K.barrierAlpha(i.behind.length)
        for(const u of i.behind){
          const r=Math.min(54,u.h*.83)
          mask.drawImage(this.feather,u.x-i.x+i.w/2-r,u.top+u.h*.48-i.top-r,r*2,r*2)
        }
        mask.restore()
      }
    }
    // Large batches share a supersampled ring and shadow for each sprite size.
    groupMarker(c,x,y,w,radius){
      // The stance width changes on every cel. Bind the selection and
      // contact shadow to collision size, avoiding a new texture per step.
      w=Math.round(clamp(w,radius*1.48,radius*2.4)/6)*6
      const cache=this.markers??=new Map(),key=radius+':'+w
      let mark=cache.get(key)
      if(!mark){
        const a=Math.ceil(Math.max(w*.77,radius+2)+2)
        const b=Math.ceil(Math.max(w*.26+1,radius*.5+2)+2)
        const image=K.surface(a*6,b*6),ctx=image.getContext('2d')
        ctx.scale(3,3)
        shadow(ctx,this.images,a+w*.09,b+1,w*1.35,w*.52,.72)
        selection(ctx,a,b,radius,true,'#ffdf82')
        mark={image,a,b}
        if(cache.size>=128)cache.clear()
        cache.set(key,mark)
      }
      const {image,a,b}=mark
      c.drawImage(image,x-a,y-b,a*2,b*2)
    }
    fullHealth(c,x,y,width){
      if(this.healthWidth!==width){
        const w=Math.ceil(width)+4
        const image=K.surface(w*3,27),ctx=image.getContext('2d')
        ctx.scale(3,3)
        health(ctx,w/2,2,width,1,false,false)
        this.healthWidth=width
        this.healthBar=image
      }
      const w=this.healthBar.width/3
      c.drawImage(this.healthBar,x-w/2,y-2,w,9)
    }
    // Continue the real parapet to the edge of the board. These short
    // pieces are part of their host and vanish immediately with it.
    rimArt(c,b,links,front=false,art=b){
      if(!links?.length)return
      const type=b.type==='palisade'||b.type==='woodGate'?'palisade':'wall'
      const {left,top,width,height}=this.game.terrain.box
      c.save();c.beginPath();c.rect(left,top-120,width,height+120);c.clip()
      for(const p of links){
        if((p.y>b.y)!==front)continue
        // The bank may meet a diagonal face. Use the same curtain, angle
        // and material as a built wall, stopping at the surveyed waterline.
        if(p.bank&&p.x!==b.x&&p.y!==b.y){
          const d=K.dist(p,b),flip=(p.x-b.x)*(p.y-b.y)<0
          const name=type==='wall'?(flip?'wall10':'wall5'):type
          const im=this.images[name+'_'+b.team]||this.images[name]
          if(!im||d<=K.tile/2)continue
          const count=Math.ceil((d-K.tile/2)/K.tile)
          for(let i=0;i<count;i++){
            const f=(front?i+1:count-i)/count*(1-K.tile/(2*d))
            sprite(c,im,b.x+(p.x-b.x)*f,b.y+(p.y-b.y)*f,60,barrierAnchor(type,true),type==='palisade'&&flip)
          }
          continue
        }
        const side=p.x!==b.x,span=side?K.half:K.rise
        const len=Math.abs(side?p.x-b.x:p.y-b.y),n=Math.ceil(len/span)
        if(p.bank&&len<=span/2)continue
        for(let i=0;i<n;i++){
          // At the near edge the battlements must cover the wall face,
          // not disappear underneath it. Only the last tile has a facade.
          const name=type+(side?'EW0':type==='wall'&&front&&i===n-1?'NS1':'NS0')
          const im=this.images[name+'_'+b.team]||this.images[name]
          if(!im)continue
          const t=(front?i+1:n-i)/n*(1-span/(2*len))
          sprite(c,im,side?b.x+(p.x-b.x)*t:art.x,side?art.y:b.y+(p.y-b.y)*t,60,barrierAnchor(type,true))
        }
      }
      c.restore()
    }
    under(c,i,background=false){
      const {o,x,y,h}=i,im=this.images
      const w=o.type==='villager'?28:K.wild(o.type)||o.type==='sheep'?o.w:i.w
      const selected=!background&&this.selected.has(o.id),hover=!background&&this.hover===o.id
      if(i.rim)this.rimArt(c,o,i.rim,false,i)
      if(this.grove&&this.game.settings.marches&&!o.ghost){
        const nav=this.game.nav
        if(K.fortTile(this.game,o))this.grove.fringe(c,o,nav.contacts.get(o.id),true)
        else if(tree(o))this.grove.fringe(c,o,nav.understory.get(o.id))
      }
      if(selected&&this.selected.size>=18&&o.kind==='unit'&&!this.game.hostile(this.game.me,o.team)){
        return this.groupMarker(c,x,y,w,o.r+7)
      }
      if(buildings[o.type]?.track||o.type==='trestle'){
        if(!selected&&!hover)return
      }else if(o.kind==='building'){
        if(barrier(o.type)){
          shadow(c,im,x+4,y+4,w*1.37,w*.48,.63)
          shadow(c,im,x+1,y+5,w,w*.32,.64)
        }else{
          shadow(c,im,x+w*.1,y+5,w*1.58,h*.53,this.sky?.full?.46:.75)
          shadow(c,im,x+5,y,w*1.36,w*.57,.9)
        }
      }else if(o.kind==='node'&&tree(o)&&o.amount>0){
        shadow(c,im,x+w*.26,y,w*1.23,w*.59,this.sky?.full?.31:.67)
        shadow(c,im,x,y,w*.57,w*.23,.8)
      }else{
        shadow(c,im,x+w*.09,y+1,w*1.35,w*.52,K.sailing(o)?.29:o.kind==='unit'&&this.sky?.full?.48:.72)
      }
      if(!selected&&!hover)return
      const building=o.kind==='building'
      const width=o.kind==='unit'?o.r+7:w*.56
      const color=selected?(this.game.hostile(this.game.me,o.team)?'#ff8a62':'#ffdf82'):'#fffadc'
      if(building){
        const tiles=buildings[o.type].tiles
        diamond(c,o,tiles,'#fccc5026','#211805ab',selected?4.2:2.7)
        diamond(c,o,tiles,null,color,selected?2.3:1.5)
        if(selected){
          c.setLineDash([6,4]);diamond(c,o,tiles-.13,null,'#fff5c5d7',1);c.setLineDash([])
          for(const p of K.corners(o,tiles)){
            c.save();c.translate(p.x,p.y);c.rotate(Math.PI*.25)
            c.fillStyle='#ffdc7a';c.fillRect(-3,-3,6,6);c.restore()
          }
        }
        return
      }
      selection(c,x,y,width,selected,color)
    }
    drawItem(c,i){
      const {o,img,x,y,key,w,anchor,top,h,flip}=i,t=this.time
      if(i.portal){
        K.gatehouse.draw(c,i,false)
        if(i.rim)this.rimArt(c,o,i.rim,true,i)
        return
      }
      if(o.ghost){c.save();c.globalAlpha=.68;sprite(c,img,x,y,w,anchor,flip);c.restore();return}
      if(!this.game.valley&&o.kind==='building'&&o.done){
        const smoke={house:[.064,.18],hall:[.19,.38],mill:[.318,.52],forge:[.31,.1]}[key]
        if(smoke)this.smoke(c,x+smoke[0]*w,top+h*smoke[1],o.id,1)
      }
      if(K.sailing(o)&&!this.sky){
        c.save()
        const waterLine=y-h*.023
        for(let j=0;j<3;j++){
          const t=(this.time*.47+j/3)%1
          c.globalAlpha=(1-t)*.5
          ring(c,x-(o.walking?o.facing*w*.48*t:0),waterLine,w*(.4+t*.17),5+t*7,'#ccf3e6',1.35)
        }
        c.restore()
      }
      if(!o.done&&!i.construction&&(buildings[o.type]?.track||o.type==='trestle'))c.globalAlpha=.35+.65*o.progress
      if(o.type==='farm'&&!o.amount&&o.done&&!this.game.settings.heritage)c.globalAlpha=.42
      if(o.hit>.14)c.globalAlpha=.78
      if(i.visitAlpha!=null)c.globalAlpha*=i.visitAlpha
      if(i.cutLeft||i.cutRight){
        c.save();c.beginPath()
        const x1=i.cutLeft??x-w/2,x2=i.cutRight??x+w/2
        c.rect(x1,top,x2-x1,h);c.clip()
      }
      if(i.cell){
        const r=i.cell
        c.drawImage(this.cover,r.x,r.y,r.a,r.b,x-w/2,top,w,h)
      }else sprite(c,img,x,y,w,anchor,flip)
      if(i.cutLeft||i.cutRight)c.restore()
      c.globalAlpha=1
      if(i.rim)this.rimArt(c,o,i.rim,true,i)
      if(this.sky)this.material.brush(c,i)
      if(i.fall)this.grove.topple(c,i.fall)
      if(this.sky&&o.kind==='node'&&o.amount>0&&tree(o))this.leaves(c,i)
      if(o.type==='farm'&&o.done){
        if(this.sky&&o.amount)this.grain(c,i)
        if(!o.amount&&!this.game.settings.heritage){
          diamond(c,o,2.94,'#694126c4','#b18353',1)
          c.save()
          c.strokeStyle='#b48755';c.lineWidth=2.4
          for(let i=-5;i<=5;i++){const a=K.grid(o),p=K.project(a.u-1.32,a.v+i*.24),q=K.project(a.u+1.32,a.v+i*.24);c.beginPath();c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);c.stroke()}
          c.restore()
        }
      }
      if(o.kind==='building'){
        if(this.game.valley)this.mechanics(c,i)
        if(i.home)this.village.draw(c,i)
        if(o.hp<this.maxHealth(o)*.36&&o.done&&!buildings[o.type].track&&!i.damaged&&!i.home){
          this.smoke(c,x+w*.1,y-h*.61,o.id,1.5,true)
          for(let j=0;j<4;j++){
            const xx=x+w*(Math.sin(j*77+o.id)*.35),yy=y-h*(.15+(j%3)*.14)
            const size=7+Math.sin(t*19+j)*3
            ellipse(c,xx,yy,5,size,'rgba(255,89,17,.85)',Math.sin(t*12+j)*.24)
            ellipse(c,xx,yy+2,2,size*.67,'#ffdf48')
          }
        }
        if(this.selected.has(o.id)&&o.rally){
          const p=o.rally
          c.beginPath();c.moveTo(o.x,o.y);c.lineTo(p.x,p.y)
          c.lineWidth=1.6;c.strokeStyle='#ffe6a4';c.setLineDash([8,6]);c.stroke();c.setLineDash([])
          sprite(c,this.images.flag,p.x+13,p.y,45,.96)
        }
      }
      if(i.contact)this.splinters(c,i)
      // The villager's in-hand load is part of the new carrying animation.
      if(o.kind==='unit'&&o.type!=='villager'&&o.carry>0&&(o.job==='deliver'||o.inbound)&&this.images[o.cargo]){
        sprite(c,this.images[o.cargo],x-o.facing*10,y-22,15,.55)
      }
    }
    smoke(c,x,y,id,scale,dark=false){
      if(this.motion.quiet)return
      const count=this.sky?.full?11:6
      for(let j=0;j<count;j++){
        const p=(this.time*.34+j/count+id*.43)%1
        const r=(1.63+p*6.38)*scale
        const a=this.sky,flow=a?(K.windAt(a,x,y,p*2.49)+K.windAt(a,x,y,p*1.09))*.5:1
        const drift=p*p*37*flow+Math.sin(p*9+id)*p*5.4
        c.globalAlpha=(1-p)**1.197*(dark?.52:.286)
        ellipse(c,x+drift,y-p*55*scale+r*.08,r,r*1.34,dark?'#3f382f':'#f7ead2',flow*.439)
      }
      c.globalAlpha=1
    }
    maxHealth(o){
      // Health ceilings do not depend on nearby units or garrison size.
      // Clear on every paint so age changes and research show immediately.
      return this.frameStats[o.team].health[o.type]??=this.game.stats(o).max
    }
    overhead(c,i){
      const {o,x,w,top}=i
      if(o.ghost){
        if(!barrier(o.type)){
          c.save();c.fillStyle='#0b1523cc';c.beginPath();c.arc(x,top+3,10/this.z,0,tau);c.fill()
          c.fillStyle='#efdbb6';c.font='bold '+13/this.z+'px sans-serif';c.textAlign='center';c.fillText('?',x,top+3+5/this.z);c.restore()
        }
        return
      }
      if(K.beast(o)&&o.claimed&&o.amount>0){
        const size=30/this.z
        const left=this.game.settings.frontier?K.meatTime(this.game,o):Infinity
        if(left<=15){
          c.save();c.translate(x,top-17/this.z);c.scale(1/this.z,1/this.z)
          c.fillStyle='#281405ea';c.fillRect(-17,-9,34,16)
          c.fillStyle='#ffd894';c.font='bold 12px "Source Sans",sans-serif';c.textAlign='center'
          c.fillText(left+' s',0,3);c.restore()
        }
        c.fillStyle='#271908cc';c.fillRect(x-size/2-1,top-7/this.z,size+2,5/this.z)
        c.fillStyle=left<=15?'#ff934b':'#ffcd76';c.fillRect(x-size/2,top-6/this.z,size*o.amount/(K.herds[o.breed]?.amount||(o.type==='boar'?325:o.type==='deer'?175:125)),3/this.z)
      }
      if(o.hp===undefined||o.hp<=0)return
      const s=this.selected.has(o.id),hover=this.hover===o.id
      const full=o.kind==='building',max=this.maxHealth(o)
      // A large company already has foot rings and a group health total.
      // Keep the passage visible, including as people bunch up at a gate.
      const compact=s&&!full&&this.selected.size>=18&&o.team===this.game.me&&o.hp>=max
      if(s&&!compact||hover||o.hit>0||o.hp<max-.5&&(o.kind==='unit'||o.done)||this.showBars){
        const width=full?clamp(w*.62,55,108):Math.max(29,30/this.z)
        const enemy=this.game.hostile(this.game.me,o.team)
        if(compact)this.fullHealth(c,x,top-9,width)
        else health(c,x,top-(full?18:9),width,clamp(o.hp/max,0,1),enemy,full&&s)
      }
      const crown=o.type==='king'||this.game.allied(o.team,this.game.me)&&(o.garrison?.some(v=>v.type==='king')||o.passengers?.some(v=>v.type==='king'))
      const treasure=o.relic||o.type==='chapel'&&this.game.relics.some(r=>r.temple===o.id)
      if(crown||treasure){
        const size=25/this.z,cx=x+(o.garrison?.length?26/this.z:0),cy=top-(full?37:24)/this.z
        c.save();c.fillStyle='#142030e8';c.strokeStyle='#f1c575';c.lineWidth=1.3/this.z
        c.beginPath();c.arc(cx,cy,size*.57,0,tau);c.fill();c.stroke()
        c.drawImage(this.images[crown?'crown':'relic'],cx-size/2,cy-size/2,size,size);c.restore()
      }
      if(o.changing||o.channel){
        const ratio=o.changing?1-o.changing/(o.unfold?6:4):o.channel/this.game.conversionSeconds(this.game.get(o.target))
        c.fillStyle='#101323';c.fillRect(x-23,top-3,46,5);c.fillStyle='#f6d883';c.fillRect(x-22,top-2,44*ratio,3)
      }
      if(full&&o.garrison?.length&&o.team===this.game.me){
        const w=27/this.z,y=top-36/this.z
        c.fillStyle='#152944';c.strokeStyle='#e4bc69';c.lineWidth=1.4/this.z
        c.beginPath();c.arc(x,y,w*.47,0,tau);c.fill();c.stroke()
        c.textAlign='center';c.fillStyle='#ffecbd';c.font='700 '+15/this.z+'px "Source Sans",sans-serif'
        c.fillText(String(o.garrison.length),x,y+5/this.z);c.textAlign='start'
      }
      if(full&&(!o.done||o.queue.length&&o.team===this.game.me)){
        const q=o.queue[0],f=!o.done?o.progress:q.elapsed/q.time
        const y=o.done?top-6:top+i.h+4
        const width=o.done?88:clamp(w*.77,36,94)
        c.fillStyle='#121b2a';c.fillRect(x-width*.5,y,width,6)
        c.fillStyle='#ffca5f';c.fillRect(x-width*.5+1,y+1,(width-2)*f,4)
      }
      if(o.kind==='unit'&&o.type==='villager'&&o.job==='idle'&&!o.focus&&o.team===this.game.me&&!this.watch){
        // Screen-size marker stays legible over roofs and health bars.
        c.save()
        const lift=this.reducedMotion.matches?0:1.35*Math.sin(this.time*2.8)
        c.translate(x,top-10-(10+lift)/this.z)
        c.scale(1/this.z,1/this.z)
        c.fillStyle='#1c130a';c.strokeStyle='#241609';c.lineWidth=2
        c.beginPath();c.moveTo(0,11);c.lineTo(-5,4);c.lineTo(5,4);c.closePath();c.fill()
        c.beginPath();c.arc(0,-1,8,0,tau);c.fillStyle='#ffdc78';c.stroke();c.fill()
        c.fillStyle='#39210c';c.fillRect(-1.35,-6,2.7,6.5);c.fillRect(-1.35,2,2.7,2.5)
        c.restore()
      }
    }
    effects(c){
      const im=this.images
      const now=performance.now()*.001
      const elapsed=e=>(e.realTime?now:this.time)-e.at
      this.fx=this.fx.filter(e=>elapsed(e)<e.duration)
      for(const e of this.fx){
        const p=elapsed(e)/e.duration
        let {x,y}=e
        c.globalAlpha=1-p*p
        if(e.kind==='ping'){
          const radius=(32+65*((p*5)%1))/this.z
          ring(c,x,y,radius,radius*.64,'#fff9c0',3/this.z)
          sprite(c,im['flag_'+e.team]||im.flag,x,y,57/this.z,.93)
        }else if(['move','attack','command','built','spawn','age'].includes(e.kind)){
          const small=e.kind==='built'&&K.isBarrier(e.type)
          const r=small?29:e.kind==='age'||e.kind==='built'?110:e.kind==='spawn'?35:48
          const color=e.kind==='attack'?'#ff6546':e.kind==='move'?'#efffe0':'#ffdd79'
          ring(c,x,y,r*(.3+p),r*(.3+p)*.55,color,2.3)
          if(!small&&(e.kind==='age'||e.kind==='built')){
            for(let j=0;j<24;j++)ellipse(c,x+Math.cos(2.7*j)*r*.8,y-142*p*(1+j%4*.27),1.7,3,color)
          }
        }else if(e.kind==='heal'){
          x+=Math.sin(p*Math.PI*2)*2;y-=45+p*24
          c.shadowColor='#59ff7a';c.shadowBlur=6
          c.fillStyle='#9aff8b';c.fillRect(x-2.3,y-7,4.6,14);c.fillRect(x-7,y-2.3,14,4.6)
          c.shadowBlur=0
        }else if(e.kind==='housing'){
          const text=K.placesText(e.amount),z=this.z
          c.save();c.translate(x,y-96-(this.reducedMotion.matches?21:18+p*24)/z);c.scale(1/z,1/z)
          c.font='bold 16px "Source Sans",sans-serif'
          const width=c.measureText(text).width+48
          c.fillStyle='#121e28ed';c.strokeStyle='#e1b66f';c.lineWidth=1
          c.beginPath();c.roundRect(-width/2,-18,width,32,5);c.fill();c.stroke()
          sprite(c,im.people,-width/2+18,-2,22,.5)
          c.fillStyle='#ffe6a6';c.textAlign='left';c.fillText(text,-width/2+35,3)
          c.restore()
        }else if(e.kind==='deposit'){
          const size=19/this.z
          // The number should float above the carrier even at close zoom.
          y-=Math.max(47/this.z,46+12/this.z)+p*30/this.z
          c.font='bold '+(15/this.z)+'px "Source Sans",sans-serif'
          c.lineWidth=3/this.z;c.strokeStyle='#1c1b10';c.fillStyle='#ffefc9'
          c.strokeText('+'+e.amount,x-size,y);c.fillText('+'+e.amount,x-size,y)
          sprite(c,im[e.key],x+size,y-size*.22,size,.5)
        }else if(e.kind==='impact'){
          const r=e.radius*Math.sqrt(p)
          c.beginPath();c.ellipse(x,y,r,r*K.ASPECT,0,0,Math.PI*2)
          c.strokeStyle='rgba(255,207,126,'+(1-p)+')';c.lineWidth=2.4;c.stroke()
          for(let j=0;j<13;j++){
            const a=j*2.4,f=(j%4+2)/6
            ellipse(c,x+Math.sin(a)*r*f,y+Math.cos(a)*r*f*K.ASPECT-p*17,3+5*p,3+4*p,
              'rgba('+(j%2?'132,105,80':'222,194,153')+','+(.72*(1-p))+')',j)
          }
        }else if(e.kind==='hit'){
          if(e.type==='fireShip'&&!this.reducedMotion.matches){
            for(let j=0;j<18;j++){
              const f=((j/19+p)*1.08)%1
              const h=(5+f*8)*(1-p*.35)
              const r=3+f*3,spread=Math.sin(j*4.1)*r*f
              ellipse(c,x+(e.tx-x)*f+spread,y+(e.ty-y)*f-16-h*Math.sin(f*3.14),r,h,
                j%3===0?'#ffdc52d9':j%3===1?'#ea4317b3':'#ff8a1bce',.35*Math.cos(j))
            }
          }
          const q=e.projectile?Math.min(1,p*1.6):1
          const sy=y-(e.type==='tower'||e.type==='hall'||e.type==='castle'?98:24),ty=e.ty-20
          if(q<1){
            const at=f=>[x+(e.tx-x)*f,sy+(ty-sy)*f-136*f*(1-f)]
            const a=at(Math.max(q-.074,0)),b=at(q)
            c.lineWidth=2.3;c.strokeStyle='#493732';c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke()
            c.lineWidth=1.1;c.strokeStyle='#ffedb4';c.stroke()
          }else{
            for(let j=0;j<7;j++){
              const f=e.projectile?(p-.6)*2.45:p
              ellipse(c,e.tx+Math.sin(j*66)*f*15,ty+Math.cos(j*66)*f*15,1.4,3,j%2?'#fff4ba':'#ff9f4a',j)
            }
          }
        }else if(['collapse','fallen','empty','gather'].includes(e.kind)){
          const scale=e.kind==='collapse'?(K.isBarrier(e.type)?1.35:3.5):e.kind==='gather'?.45:1
          for(let j=0;j<9;j++){
            ellipse(c,x+Math.sin(j*66)*p*13*scale,y-7-p*(19+Math.cos(j*3)*9)*scale,
              scale*(2+p*4),scale*(3+p*4),'rgba(224,198,149,.64)')
          }
        }
      }
      c.globalAlpha=1
    }
    wallAnchor(type,p){
      if(!this.game.settings.marches||!buildings[type]?.line||this.ring)return null
      // An overhanging crown must not steal a drag aimed into the river.
      if(this.game.settings.bankWalls&&this.game.terrain.wet(p.x,p.y))return null
      // The painted crown may be several tiles above its stem. Use the
      // same base for a drag, two separate taps and the construction preview.
      const n=this.hit(p)
      if(this.game.settings.shores&&n?.type==='tower'&&n.team===this.game.me)return n
      if(this.game.settings.bankWalls&&n?.team===this.game.me&&K.isBarrier(n.type))return n
      return n?.kind==='node'&&n.amount>0&&(tree(n)||n.type==='rock'||n.type==='vein')?n:null
    }
    buildPoint(type,p,landmark=this.wallAnchor(type,p)){
      const pos=this.game.siteAt(type,landmark||p)
      // A wall occupies exactly one tile. If the pointer lands on that
      // tile, preview a touching lot on the crew's side of the wall.
      // A click on open ground is never moved to another lot.
      if(type==='tower'&&this.game.settings.edition>=101&&this.game.barrierAt(this.game.me,pos)){
        const g=this.game,id=g.me,a=K.grid(pos)
        const workers=[...this.selected].map(i=>g.get(i)).filter(o=>o?.team===id&&o.type==='villager'&&!o.inside)
        const near=K.nearest(workers,pos,()=>true)||g.home(id)||p
        const options=[[1,0],[-1,0],[0,1],[0,-1]].map(([u,v])=>K.project(a.u+u,a.v+v))
          .filter(q=>!g.canBuild(id,type,q,false,false,this.sketching))
          .sort((a,b)=>K.dist2(a,near)-K.dist2(b,near)||K.dist2(a,p)-K.dist2(b,p))
        if(this.sketching)return options[0]||pos
        return options.find(q=>!g.buildingCrew(id,[{...q,type}],workers).error)||options[0]||pos
      }
      if(!K.isGate(type))return pos
      // Walls extend above their ground tile. A click on the parapet
      // should address that segment, including when it is seen side-on.
      const g=this.game
      if(g.barrierAt(g.me,pos)||!g.gatePosition(g.me,type,pos).error)return pos
      const hit=this.hit(p)
      return hit?.team===g.me&&K.isBarrier(hit.type)?{x:hit.x,y:hit.y}:pos
    }
    drawCrossings(c){
      const {game:g,cy,z}=this,revision=g.nav.revision,stamp=Math.floor(g.tick/10)
      let hint=this.crossings
      const range=this.h/(2*z)
      if(!hint||hint.world!==g||hint.revision!==revision||hint.stamp!==stamp||hint.top>cy-range||hint.bottom<cy+range){
        const top=cy-range-120,bottom=cy+range+120
        hint=this.crossings={world:g,revision,stamp,top,bottom,sites:g.crossingSites(g.me,top,bottom)}
      }
      c.save()
      for(const site of hint.sites){
        const {x,y,span}=site
        if(!this.inFrame(site,span))continue
        const a=x-span,b=x+span
        c.beginPath();c.moveTo(a,y);c.lineTo(b,y)
        c.lineWidth=5/z;c.strokeStyle='#172a2bbf';c.stroke()
        c.lineWidth=2.3/z;c.strokeStyle='#bbff9d';c.setLineDash([8/z,5/z]);c.stroke();c.setLineDash([])
        for(const side of [a,b]){
          c.fillStyle='#183727';c.beginPath();c.arc(side,y,5/z,0,tau);c.fill();c.stroke()
        }
      }
      c.restore()
    }
    drawRelocation(c){
      const g=this.game,grab=this.dragLot,lot=grab?.lot||this.movingLot
      if(!lot||!this.cursor)return
      const p={x:this.cursor.x+(grab?.x||0),y:this.cursor.y+(grab?.y||0)}
      const {from,to,error}=g.movePreview(g.me,lot,p)
      if(!from)return
      const color=error?'#ff9772':'#a7f8d1',spec=buildings[from.type]
      c.save()
      c.beginPath();c.moveTo(from.x,from.y);c.lineTo(to.x,to.y)
      c.setLineDash([5/this.z,4/this.z]);c.strokeStyle=color;c.lineWidth=2/this.z;c.stroke()
      c.setLineDash([])
      diamond(c,from,spec.tiles,'#18354893','#8fdcff',1.9/this.z)
      diamond(c,to,spec.tiles,error?'#ca3b357a':'#3daf796c',color,2.2/this.z)
      const img=this.images[g.art(from.type)]
      if(img){
        c.globalAlpha=error?.44:.78
        sprite(c,img,to.x,to.y,spec.w,spec.track?.5:from.type==='farm'?.58:.8)
      }
      c.globalAlpha=1
      c.translate(to.x,to.y+spec.tiles*K.rise+19/this.z);c.scale(1/this.z,1/this.z)
      c.font='600 15px "Source Sans",sans-serif';c.textAlign='center'
      const text=error||K.phrase('{0} verschieben',spec.name),w=c.measureText(text).width+20
      c.fillStyle='#0d1b2cf5';c.strokeStyle=color;c.lineWidth=1
      c.beginPath();c.roundRect(-w/2,-14,w,28,4);c.fill();c.stroke()
      c.fillStyle=color;c.fillText(text,0,5);c.restore()
    }
    surveyOf(b,tiles=[]){
      const g=this.game,planned=tiles.length>0
      const memo=this.lastSurvey,scan=g.fog?Math.floor(g.tick/20):0
      const key=planned?tiles.map(p=>p.type+K.tileAt(p)).join(','):[...this.selected].join(',')
      if(memo?.game===g&&memo.piece===b&&memo.key===key&&memo.rev===g.nav.revision&&memo.scan===scan)return memo
      const survey=g.wallSurvey(g.me,tiles),{around}=survey
      const selected=new Set(tiles)
      if(!planned)for(const id of this.selected){
        const part=g.get(id)
        if(part?.team===g.me&&K.fortTile(g,part))selected.add(part)
      }
      // Include the connected perimeter, even if each side was ordered
      // separately. Keep advice about distant villages off the screen.
      const runs=new Set([...selected].map(o=>o.wallRun).filter(Boolean))
      if(runs.size)for(const part of around.keys())if(runs.has(part.wallRun))selected.add(part)
      for(const part of selected)for(const next of around.get(part)||[])selected.add(next)
      // A solid join to one tree does not prove that a path around that
      // tree is sealed. Check both ends, even on a very long drag.
      const tips=[...selected].filter(part=>around.get(part)?.length===1)
      const detours=[]
      if(tips.length){
        const grid=planned?g.nav.projectWalls(g.me,tiles):g.nav
        for(const tip of tips.slice(0,6)){
          const path=grid.bypass(tip,around,g.me)
          if(path.length)detours.push(path)
        }
      }
      if(!detours.length&&b?.done&&!tips.includes(b)){
        const path=g.nav.bypass(b,around,g.me)
        if(path.length)detours.push(path)
      }
      return this.lastSurvey={...survey,selected,detours,game:g,piece:b,rev:g.nav.revision,scan,key}
    }
    drawSurvey(c,tiles=[]){
      const {game:g,z}=this
      if(!g.settings.marches||this.watch)return ''
      let piece
      if(!tiles.length){
        for(const id of this.selected){
          const part=g.get(id)
          if(part?.team===g.me&&K.fortTile(g,part)){piece=part;break}
        }
        if(!piece)return ''
      }
      const {contacts,open,gaps,selected,detours}=this.surveyOf(piece,tiles)
      let linked=0,loose=0,holes=0,banks=0
      const badge=(p,dy,sign,col)=>{
        c.save();c.translate(p.x,p.y+dy);c.scale(1/z,1/z)
        c.strokeStyle='#171b20';c.lineWidth=3.6
        c.fillStyle='#122032f7';c.beginPath();c.arc(0,0,9,0,tau);c.fill();c.stroke()
        c.strokeStyle=col;c.lineWidth=1.65;c.stroke()
        c.fillStyle=col;c.font='bold 14px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(sign,0,.35)
        c.restore()
      }
      c.save()
      // These dots are a real route through charted cells. A green
      // connection marks only its trunk, never promises a closed village.
      for(const bypass of detours){
        c.save();c.lineCap='round';c.lineJoin='round'
        c.beginPath()
        for(const p of bypass)c.lineTo(p.x,p.y)
        c.strokeStyle='#3b1c0eb5';c.lineWidth=4.4/z;c.stroke()
        c.strokeStyle='#ffb751';c.lineWidth=2.8/z;c.setLineDash([1/z,6/z]);c.stroke()
        c.restore()
        for(const p of [bypass[0],bypass.at(-1)]){
          ring(c,p.x,p.y,5/z,3.6/z,'#2f1608',4/z)
          ring(c,p.x,p.y,5/z,3.6/z,'#ffbc61',2/z)
        }
      }
      for(const {b,trunk,border} of contacts)if(selected.has(b)){
        // Count new joins in the price label. Existing joins on the
        // connected perimeter keep their checkmarks on the map.
        if(trunk.bank){if(!tiles.length||!b.id)banks++}
        else linked++
        if(!this.inFrame(b))continue
        for(const [color,width] of [['#0b2119',3.5],['#99f7b1',1.8]]){
          c.beginPath();c.moveTo(b.x,b.y-12);c.lineTo(trunk.x,trunk.y-2)
          c.lineWidth=width/z;c.strokeStyle=color;c.stroke()
        }
        ring(c,trunk.x,trunk.y,14,10,'#99f7b1',2/z)
        if(border){
          const p={x:trunk.x+(b.x-trunk.x)*.42,y:trunk.y+(b.y-trunk.y)*.48}
          badge(p,0,'✓','#99f7b1')
        }else badge(trunk,-17/z,'✓','#99f7b1')
      }
      for(const b of open)if(selected.has(b)){
        loose++
        if(this.inFrame(b))badge(b,b.type==='wall'?-62:-51,'•','#ffd27a')
      }
      for(const p of gaps)if(selected.has(p.b)||selected.has(p.other)){
        holes++
        if(!this.inFrame(p))continue
        diamond(c,p,1,'#f052308a','#291a13',5/z)
        diamond(c,p,1,null,'#ff7659',2/z)
        badge(p,-24,'!','#ff9673')
      }
      c.restore()
      return [holes?holes+(holes===1?' '+K.t('Lücke'):' '+K.t('Lücken')):'',loose?loose+(loose===1?' '+K.t('freies Ende'):' '+K.t('freie Enden')):'',
        banks===1?K.t('Uferanschluss'):banks?banks+' '+K.t('Uferanschlüsse'):'',
        linked?linked+(linked===1?' '+K.t('Anschluss'):' '+K.t('Anschlüsse')):'',detours.length?K.t('Umweg möglich'):''].filter(Boolean).join(' · ')
    }
    // Both the original placement and a repair quote use the orientation,
    // scale and gatehouse graphics of a finished wall.
    drawBlueprint(c,pos,walls,edges,alpha){
      const game=this.game,part=pos.type,b=buildings[part]
      const shape=barrier(part)?wallShape(pos,game.me,walls,K.isGate(part)?game.art(part):null,game.settings.reigns):{key:game.art(part),flip:false}
      const {key,flip,dx=0,dy=0}=shape
      const im=this.images[key+'_'+game.me]||this.images[key]
      c.globalAlpha=alpha
      const edge=front=>this.rimArt(c,{...pos,team:game.me},edges,front,{x:pos.x+dx,y:pos.y+dy})
      if(edges?.length)edge(false)
      if(game.settings.reigns&&K.isGate(part)){
        K.gatehouse.preview(c,pos,shape,game.me)
        if(edges?.length)edge(true)
        c.globalAlpha=1;return
      }
      const era=game.settings.heritage,age=game.teams[game.me].age
      const size=era&&key.startsWith('era')?this.buildingArt({type:part,team:game.me,done:true},age,key,b.w,.8):null
      const w=barrier(part)?barrierWidth(part,era):part==='trestle'?pos.span*2+29:size?.w??b.w
      const anchor=barrier(part)?barrierAnchor(part,era):part==='trestle'?.45:b.track?.5:part==='farm'||part==='pasture'?.58:size?.anchor??.8
      sprite(c,im,pos.x+dx,pos.y+dy,w,anchor,flip)
      if(edges?.length)edge(true)
      c.globalAlpha=1
    }
    drawSeal(c,tiles){
      const walls=new Map(this.walls)
      for(const p of tiles){
        walls.set(wallKey(p.x,p.y),this.game.me)
        diamond(c,p,1,'#9cd8ff80','#e0f4ff',1.7/this.z)
      }
      const depth=p=>p.y+(K.isGate(p.type)?22:0)
      for(const p of tiles.slice().sort((a,b)=>depth(a)-depth(b)))
        this.drawBlueprint(c,p,walls,K.rimLinks(this.game,p),.68)
    }
    drawQuarter(c){
      const {game:g,z,quarter:q,cursor:p}=this
      const base=K.grid(p),key=[Math.round(base.u),Math.round(base.v),q.turn,g.nav.revision,g.nextId,
        g.teams[g.me].age,g.teams[g.me].layout?.next,Math.floor(g.tick/10)].join('/')
      if(q.key!==key){
        q.preview=g.quarterPreview(g.me,q.lots,p,q.turn)
        q.key=key
      }
      const {tiles,skipped,error,cost}=q.preview,walls=new Map(this.walls)
      const bad=error||skipped.length&&!q.flex
      c.save()
      for(const pos of tiles){
        if(K.isBarrier(pos.type))walls.set(wallKey(pos.x,pos.y),g.me)
        diamond(c,pos,buildings[pos.type].tiles,'#68c6ef55','#d4faff',1.5/z)
      }
      for(const pos of tiles.slice().sort((a,b)=>a.y-b.y))if(!buildings[pos.type].track)
        this.drawBlueprint(c,pos,walls,null,.68)
      for(const pos of skipped)diamond(c,pos,buildings[pos.type].tiles,'#ad3d2d78','#ffbc94',2/z)
      const text=error||tiles.length+' / '+q.lots.length+' · '+K.costText(cost)+
        (skipped.length?' · '+skipped.length+' '+K.t('belegt')+(q.flex?'':' · T'):'')
      const s=this.screen(p)
      c.scale(1/z,1/z);c.font='600 15px "Source Sans",sans-serif'
      const width=Math.min(this.w-16,c.measureText(text).width+28)
      const x=p.x*z-s.x+clamp(s.x-width/2,8,this.w-width-8)
      const y=p.y*z+(s.y+98>this.h-176?-108:64)
      c.fillStyle='#111d2bf2';c.strokeStyle=bad?'#ff966a':'#ecc484';c.lineWidth=1
      c.beginPath();c.roundRect(x,y,width,30,5);c.fill();c.stroke()
      c.fillStyle=bad?'#ffb69a':'#fff1cc';c.textAlign='center'
      c.fillText(text,x+width/2,y+20,width-14);c.restore()
    }
    drawFields(c,markers=false){
      c.save()
      const {tiles}=this.fieldPreview,z=this.z
      if(!markers){
        for(const pos of tiles){
          this.drawBlueprint(c,pos,this.walls,null,.74)
          diamond(c,pos,buildings.farm.tiles,'#6cbd4b32','#d8ffa5',1.7/z)
        }
        c.restore();return
      }
      const r=clamp(z*12,8,14)/z
      c.font='700 '+(r*1.24)+'px "Source Sans",sans-serif'
      c.textAlign='center';c.textBaseline='middle'
      tiles.forEach(({x,y},i)=>{
        c.beginPath();c.arc(x,y,r,0,Math.PI*2)
        c.fillStyle='#17263af5';c.fill()
        c.strokeStyle='#ffd587';c.lineWidth=1.5/z;c.stroke()
        c.fillStyle='#fff0bf';c.fillText(i+1,x,y+.05*r)
      })
      c.restore()
    }
    drawPlan(c){
      const {game,placement:type,wallStart:start,z}=this
      const cursor=this.cursor||this.ringFrame?.h
      const landmark=this.wallAnchor(type,cursor||start),anchoring=landmark&&!start
      const spec=game.buildSpec(game.me,type),p=this.buildPoint(type,cursor||start,landmark)
      const axis=spec.gateFor?game.gatePosition(game.me,type,p,this.axis).axis:this.axis
      const anchor=type==='farm'&&!start&&game.farmAnchor(game.me,cursor,cursor&&this.hit(cursor))
      const plan=this.sketching?game.sketch(game.me,type,p,start):
        type==='farm'&&game.settings.dynasty?game.fieldPlan(game.me,{anchor,start,point:cursor||p,batch:this.batch,
          workers:[...this.selected].map(id=>game.get(id)).filter(u=>u?.type==='villager'&&u.team===game.me),
          append:this.shift||this.fieldChain}):
        K.isStroke(type)?game.wallPlan(game.me,type,start||p,this.ring?cursor||p:p,(!!start||this.ring)&&this.withGate,this.ring):
        start&&game.valley&&K.isPlot(type)?game.plotPlan(game.me,type,start,p,this.batch):
        {tiles:[{...p,type,axis}],error:game.canBuild(game.me,type,type==='trestle'?(cursor||start):p),cost:spec.cost}
      if(!this.sketching&&!plan.error&&plan.tiles.length&&game.checksBuildingCrew(type)){
        const crew=[...this.selected].map(id=>game.get(id)).filter(u=>u?.type==='villager'&&u.team===game.me)
        plan.error=game.buildingCrew(game.me,plan.tiles,crew).error||''
      }
      const bridge=type==='trestle',far=bridge&&(Math.abs(p.x-cursor.x)>Math.min(p.span,165)+28||p.span<57||p.span>165||!game.charted(p))
      // A distant cursor must get an explanation next to it, even if the
      // river and the snapped deck are outside the current camera.
      if(far){p.x=cursor.x;p.y=cursor.y}
      const bad=!anchoring&&!!plan.error,color=bad?'#ff8a66':this.sketching?'#90efff':'#bdffa1'
      const axes=K.grid(p),u=Math.floor(axes.u),v=Math.floor(axes.v)
      c.save()
      c.lineWidth=.85/z;c.strokeStyle=bridge?'transparent':'#fffede57'
      c.beginPath()
      for(let i=-6;i<=6;i++){
        for(const [a,b] of [[K.project(u+i,v-6),K.project(u+i,v+6)],[K.project(u-6,v+i),K.project(u+6,v+i)]]){
          c.moveTo(a.x,a.y);c.lineTo(b.x,b.y)
        }
      }
      c.stroke()
      for(const b of game.structures)if(game.visible(b)&&this.inFrame(b))diamond(c,b,buildings[b.type].tiles,'#2b1a1a2a','#fff6c564',1)
      for(const pos of plan.skipped||[])diamond(c,pos,spec.tiles,'#d64c3d68','#ffaa87',1/z)
      const counts={}
      const wall=type==='palisade'||type==='wall'
      const tiles=anchoring?[]:plan.tiles.length?plan.tiles:[{...p,type}]
      if(landmark){
        ring(c,landmark.x,landmark.y,18,12,'#192221',4/z)
        ring(c,landmark.x,landmark.y,18,12,'#ffdf89',2/z)
      }
      if(wall){
        // Paint foundations before any masonry, then sort as in the
        // completed village. A later diamond must not cut the gate in half.
        for(const pos of tiles){
          this.walls.set(wallKey(pos.x,pos.y),game.me)
          diamond(c,pos,1,bad?'#f72c216e':'#8ae24472',color,1.45/z)
        }
      }
      const depth=p=>p.y+(K.isGate(p.type)?22:0)
      const rims=wall&&!bad&&tiles.length&&game.settings.bankWalls?this.surveyOf(undefined,tiles).rims:null
      for(const pos of wall?tiles.slice().sort((a,b)=>depth(a)-depth(b)):tiles){
        const part=pos.type,b=buildings[part]
        counts[part]=(counts[part]||0)+1
        if(far)continue
        if(bridge){
          c.fillStyle=bad?'#f72c216e':'#8ae24472';c.strokeStyle=color;c.lineWidth=2/z
          c.fillRect(pos.x-pos.span,pos.y-18,2*pos.span,36);c.strokeRect(pos.x-pos.span,pos.y-18,2*pos.span,36)
        }else if(!wall)diamond(c,pos,b.tiles,bad?'#f72c216e':'#8ae24472',color,2/z)
        if(b.range)ring(c,pos.x,pos.y,b.range,b.range*K.ASPECT,color,1.5,[7,4])
        const edges=!bad&&wall?(rims?rims.get(K.tileAt(pos)):K.rimLinks(game,pos)):null
        this.drawBlueprint(c,pos,this.walls,edges,bad?.54:.83)
      }
      c.restore()
      const report=wall&&!bad&&(start||this.ring)?this.drawSurvey(c,tiles):''
      const parts=Object.entries(counts).map(([key,n])=>(n>1?n+' × ':'')+buildings[key].name).join(' + ')
      const cost=Object.entries(plan.cost).map(([k,n])=>n+' '+K.names[k]).join('  ')
      const places=spec.cap?'  ·  '+K.placesText(game.growth(game.me,type)*plan.tiles.length):''
      const origin=()=>landmark.type==='tower'?K.t('Am Turm beginnen'):
        K.isBarrier(landmark.type)?K.t('An der Mauer beginnen'):tree(landmark)?K.t('Am Baum beginnen'):K.t('Am Felsen beginnen')
      const label=anchoring?origin():K.isStroke(type)&&!start&&!this.ring?(this.withGate?K.t('Mit Tor · Mindestens drei Felder'):K.t('Startpunkt wählen')):plan.error||(this.ring?(plan.adjusted?K.t('Dorfwall angepasst ·')+' ':K.t('Dorfwall ·')+' '):plan.adjusted?K.t('Hindernis umgangen ·')+' ':this.sketching?K.t('Entwurf ·')+' ':anchor?K.t('Automatisch ·')+' ':'')+parts+'  ·  '+cost+places+(report?'  ·  '+report:'')+(plan.skipped?.length?'  ·  '+plan.skipped.length+' '+K.t('belegt'):'')
      c.save()
      const screen=this.screen(p)
      c.scale(1/z,1/z);c.font='600 15px "Source Sans",sans-serif'
      const width=Math.min(this.w-12,c.measureText(label).width+28)
      const x=p.x*z-width/2
      const xx=clamp(x,p.x*z-screen.x+6,p.x*z+this.w-screen.x-width-6)
      // Leave both ends of an orange detour visible below the tree.
      const routes=wall&&report&&this.lastSurvey?.detours.length
      let below=routes?Math.max(55*z,50)+16:spec.tiles*19*z+13
      // After turning around a tree the actual tip can be below the
      // cursor. Keep the price clear of the shore circle and checkmark.
      if(rims?.size)for(const {b,trunk} of this.lastSurvey.contacts){
        if(b.id||!trunk.bank||Math.max(b.x,trunk.x)*z+18<xx||Math.min(b.x,trunk.x)*z-18>xx+width)continue
        const top=(Math.min(b.y,trunk.y)-p.y)*z-18
        const bottom=(Math.max(b.y,trunk.y)-p.y)*z+Math.max(12*z,14)+7
        if(top<below+29&&bottom>below)below=bottom
      }
      const y=p.y*z+(screen.y+below>this.h-192?(routes?-97*z-36:-93):below)
      c.fillStyle='#111d2bf2';c.strokeStyle=bad?'#f08165':'#e2bd76';c.lineWidth=1
      c.beginPath();c.roundRect(xx,y,width,29,5);c.fill();c.stroke()
      c.fillStyle=bad?'#ffa490':'#ffefc8';c.textAlign='center'
      c.fillText(label,xx+width/2,y+19,width-14);c.restore()
    }
    paint(){
      if(!this.ground)return
      this.quality.start(this)
      const level=this.detail==='auto'?this.quality.densityLevel:0
      if(this.densityLevel!==level)this.fitCanvas(level)
      const c=this.ctx,{w,h,z,dpr,game}=this,ox=this.cx-w/(2*z),oy=this.cy-h/(2*z)
      c.setTransform(z*dpr,0,0,z*dpr,-ox*z*dpr,-oy*z*dpr)
      c.imageSmoothingEnabled=true;c.imageSmoothingQuality='low'
      if(game.valley)this.weather=K.climate(game)
      if(game.settings.frontier)this.skyFrame()
      else this.sky=null
      this.collect()
      this.grove?.step()
      if(this.sky)this.material.begin(this.sky)
      this.neighbours.plan()
      const cached=this.backdrop.begin(this,c,ox,oy)
      if(!cached){
        this.land.floor(this,c,ox,oy)
        if(game.valley)this.countryside(c)
        if(this.sky){
          this.material.snowfield(c)
          this.material.puddles(c)
          this.fields(c)
        }
        const {top,bottom}=game.terrain.box
        this.margin(c,top,top-oy,-1);this.margin(c,bottom,oy+h/z-bottom,1)
      }
      if(!this.sky)this.water(c)
      if(!this.backdrop.reveal(this))this.prepareCover()
      if(this.sky)this.waterLight(c)
      if(this.fieldPreview)this.drawFields(c)
      if(this.ranges!=='off'){
        for(const b of game.structures){
          if(!b.done||!buildings[b.type].attack||!this.inFrame(b,445))continue
          const ally=game.allied(game.me,b.team)
          if(!ally&&!(this.ranges==='all'&&game.visible(b)))continue
          if(!this.showBars&&!this.placement&&!this.selected.has(b.id)&&!(this.ranges==='all'||this.ranges==='friends'||this.ranges==='own'&&b.team===game.me))continue
          const radius=game.stats(b).range
          ring(c,b.x,b.y,radius,radius*K.ASPECT,ally?'rgba(255,235,174,.68)':'rgba(255,112,93,.77)',1.5,[6,5])
        }
      }
      for(const id of this.selected){
        const u=game.get(id)
        if(u?.team!==game.me||!u.duty)continue
        const points=u.duty.kind==='patrol'?u.duty.points:[u,game.get(u.duty.target)]
        if(!points.at(-1))continue
        c.save();c.beginPath();c.moveTo(points[0].x,points[0].y)
        for(const p of points.slice(1))c.lineTo(p.x,p.y)
        if(points.length>2)c.closePath()
        c.setLineDash([6,6]);c.lineWidth=1.5/z;c.strokeStyle='#ffe9a7b0';c.stroke();c.restore()
      }
      if(this.sky)this.land.shade(this,c,ox,oy)
      for(const i of this.items)if(!cached||!i.static||this.selected.has(i.o.id)||this.hover===i.o.id)this.under(c,i)
      let back=0
      for(const i of this.items){
        while(back<this.portals.length&&this.portals[back].rearDepth<=i.depth)K.gatehouse.draw(c,this.portals[back++],true)
        if(this.neighbours.crowd.length)this.neighbours.paint(c,i.depth)
        if(!cached||i.live)this.drawItem(c,i)
        else this.backdrop.decorate(this,c,i)
        if(i.lift)this.backdrop.silhouette(this,c,i)
      }
      if(this.neighbours.crowd.length)this.neighbours.paint(c,Infinity)
      const washed=cached&&this.backdrop.wash(this,c,ox,oy)
      if(this.sky&&!washed)this.skyWash(c)
      if(game.valley)this.twilight(c)
      if(this.sky){
        c.save();c.setTransform(dpr,0,0,dpr,0,0)
        this.precipitation(c)
        c.restore()
      }
      if(!washed&&game.fog&&!game.result){
        c.drawImage(game.vision.paint(),0,0,game.vision.w*20,game.vision.h*20)
      }
      if(game.mission?.chapter===1){
        const p=game.saltPass()
        ring(c,p.x,p.y,58,58*K.ASPECT,'#f6e3a5ce',2/z,[7/z,6/z])
        sprite(c,this.images.flag,p.x,p.y-29,50,.85)
      }
      if(game.valley?.sanctuaries){
        c.save()
        for(const [i,p] of game.valley.sanctuaries.entries()){
          if(!this.inFrame(p,210))continue
          const color=p.contested?'#ff8759':K.colors[p.owner]||'#ffe5a9'
          const radius=K.ruinRadius
          ring(c,p.x,p.y,radius,radius*K.ASPECT,'#241b15cc',5/z)
          ring(c,p.x,p.y,radius,radius*K.ASPECT,color,2.7/z,p.contested||p.owner<0?[10/z,5/z]:null)
          sprite(c,this.images.abbeyRuin,p.x,p.y,105,.78)
          const flag=p.y-76
          ellipse(c,p.x,flag,15/z,15/z,'#111f31')
          ring(c,p.x,flag,14/z,14/z,color,2.5/z)
          c.fillStyle='#ffefcc';c.font='bold '+15/z+'px Georgia';c.textAlign='center'
          c.fillText(p.contested?'!':K.roman[i+1],p.x,flag+5/z)
        }
        c.restore()
      }
      if(game.valley?.hill){
        const p=game.valley.hill,color=K.colors[game.timers[0]?.team]||'#ffe18c'
        ring(c,p.x,p.y,150,150*K.ASPECT,'#251d0eaa',5/z)
        ring(c,p.x,p.y,150,150*K.ASPECT,color,2.6/z,[9/z,5/z])
        sprite(c,this.images.sunShrine,p.x,p.y,125,.78)
      }
      if(game.scenario?.plan.goal==='capture'){
        const s=game.scenario,p=s.plan.flag
        if(p){
          const color=K.colors[s.owner]||'#ffe18c'
          ring(c,p.x,p.y,105,105*K.ASPECT,'#1c1611ac',5/z)
          ring(c,p.x,p.y,105,105*K.ASPECT,color,2.7/z,[9/z,5/z])
          sprite(c,this.images['flag_'+s.owner]||this.images.flag,p.x,p.y,89,.95)
        }
      }
      this.drawRelicGuide(c)
      K.bearing(this)
      for(const i of this.items)this.overhead(c,i)
      this.effects(c)
      const layout=game.teams[game.me].layout
      if(layout?.items.length&&(!this.watch||game.result)){
        c.save();c.setLineDash([6/this.z,3/this.z])
        for(const lot of layout.items){
          if(!this.inFrame(lot))continue
          const spec=buildings[lot.type]
          diamond(c,lot,spec.tiles,'#3278c754','#b6f7ff',1.55/this.z)
          if(!spec.track){
            const im=this.images[game.art(lot.type,game.me)]
            c.globalAlpha=.44
            if(im)sprite(c,im,lot.x,lot.y,spec.w,lot.type==='farm'?.58:.8)
            c.globalAlpha=1
          }
        }
        c.restore()
      }
      const losses=game.teams[game.me].ruinedLots
      if(losses?.length&&!this.watch){
        c.save();c.setLineDash([6/this.z,4/this.z])
        for(const lot of losses)if(lot.until>game.tick&&this.inFrame(lot))
          diamond(c,lot,buildings[lot.type].tiles,'#dc652525','#ffb575bb',1.6/this.z)
        c.restore()
      }
      if(this.quarter&&this.cursor)this.drawQuarter(c)
      if(this.movingLot||this.dragLot)this.drawRelocation(c)
      else if(!this.placement)this.drawSurvey(c)
      if(this.selected.size===1){
        const hull=this.game.get(this.selected.values().next().value)
        if(hull?.team===this.game.me&&(hull.type==='blastShip'||hull.type==='galleon')){
          const r=hull.type==='blastShip'?105:130+hull.r
          c.save();c.setLineDash([6,5]);ring(c,hull.x,hull.y,r,r*K.ASPECT,'#ffbf84b3',1.8/this.z);c.restore()
        }
      }
      if(this.zone==='groundShot'&&this.cursor)K.raidMarker(c,this.cursor,this.game.learned(this.game.me,'torsion')?77:62,1,K.ASPECT,true)
      else if(this.zone&&this.cursor)K.raidMarker(c,this.cursor,K.operationRadius[this.zone],1,K.ASPECT,true)
      K.commandPost.draw(this,c)
      K.wallWatch.draw(this,c)
      this.table?.paint(c)
      if(this.game.settings.edition>=98)K.drawFlights(this,c)
      K.drawApproaches(this,c)
      if(this.raidPoint)K.raidMarker(c,this.raidPoint,K.operationRadius.secure,1,K.ASPECT,false)
      if(this.placement==='trestle')this.drawCrossings(c)
      if(this.fieldPreview)this.drawFields(c,true)
      if(this.placement&&(this.cursor||this.wallStart||this.ringFrame))this.drawPlan(c)
      this.battles?.highlight(c)
      c.setTransform(dpr,0,0,dpr,0,0)
      if(!this.sky&&(game.mission?.chapter===2||game.valley&&this.weather.winter>.04)){
        c.save()
        if(game.valley)c.globalAlpha=clamp(this.weather.winter*1.5,0,1)
        const strength=game.valley?this.weather.winter*.42:.5-.5*Math.cos((game.clock-44)*Math.PI/30)
        c.fillStyle='rgba(54,84,157,'+(.05+.13*strength)+')';c.fillRect(0,0,w,h)
        c.fillStyle='rgba(248,253,255,.79)'
        if(!this.reducedMotion.matches){
          c.beginPath()
          for(let i=0;i<Math.min(370,w*h/5100);i++){
            const size=1+(i%5)*.31,fall=this.time*size*22
            const x=(i*117.31+fall*.34+6*Math.sin(i*.8+this.time))%(w+12)
            const y=(i*73.7+fall)%(h+4)
            c.moveTo(x+size,y);c.arc(x,y,size,0,tau)
          }
          c.fill()
        }
        c.restore()
      }
      if(this.dragBox){
        const {x,y,x2,y2}=this.dragBox
        c.fillStyle='#ffe39b27';c.fillRect(x,y,x2-x,y2-y)
        c.lineWidth=1.4;c.strokeStyle='#fff3cb';c.strokeRect(x,y,x2-x,y2-y)
        if(game.settings.dynasty){
          const filter=this.dragBox.filter||'all'
          const title=filter==='workers'?K.t('Nur Siedler'):K.selectionFilters[filter]||K.t('Alle')
          const note=this.w>680?title+'   '+K.t('·   S Siedler   M Heer   A Alle'):title
          c.save();c.font='600 14px "Source Sans",sans-serif';c.textAlign='left';c.textBaseline='middle'
          const size=c.measureText(note).width+23,x0=clamp(x2+14,9,this.w-size-9),y0=clamp(y2-34,57,this.h-36)
          c.fillStyle='#111e32ed';c.fillRect(x0,y0,size,26)
          c.fillStyle='#ffe3a1';c.fillText(note,x0+11,y0+13);c.restore()
        }
      }
      if(this.time-this.lastMap>.112||this.lastMap<0||this.mapX!==this.cx||this.mapY!==this.cy)this.miniMap()
      this.quality.end()
    }
    miniMap(canvas=this.mini){
      const large=canvas!==this.mini,game=this.game,layers=this.layers??=K.mapFilters.read()
      const w=large?748:544,h=large?440:320,c=large?canvas.getContext('2d'):this.mc
      const bounds=game.terrain.box,s=w/bounds.width,d=h/bounds.height
      c.save();c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0)
      c.translate(-bounds.left*s,-bounds.top*d)
      c.imageSmoothingQuality='high'
      c.drawImage(layers.woods?this.mapBase:this.openGround,0,0,game.W*s,game.H*d)
      if(game.fog&&!game.result)c.drawImage(game.vision.paint(),0,0,game.vision.w*20*s,game.vision.h*20*d)
      if(layers.goods)for(const n of game.nodes){
        if(tree(n)||n.amount<=0||!game.visible(n))continue
        c.fillStyle=n.type==='berries'?'#df5a32':n.type==='vein'?'#ffdf59':n.type==='sheep'?'#fffddd':'#b4bac4';c.fillRect(n.x*s-2,n.y*d-2,4,4)
      }
      if(layers.goods)for(const f of game.fish)if(f.amount>0&&game.visible(f)){
        c.fillStyle='#93fcfb';c.fillRect(f.x*s-3,f.y*d-2,6,4)
      }
      if(layers.goals&&game.settings.victory==='regicide'){
        const king=game.crown()
        if(king)ring(c,king.x*s,king.y*d,15,15,'#ffdb68',3)
      }
      const marker=game.mission?.chapter===1?game.saltPass():game.scenario?.plan.goal==='capture'?game.scenario.plan.flag:null
      if(layers.goals&&marker){
        ring(c,marker.x*s,marker.y*d,13,13,'#4a2615',6)
        ring(c,marker.x*s,marker.y*d,13,13,'#ffdb68',3)
      }
      const current=game.get(this.selected.values().next().value)
      if(layers.trade&&large)K.mapFilters.routes(this,c,s,d)
      if(layers.trade&&current?.team===game.me&&(current.type==='market'&&current.done||current.type==='trader'&&current.job==='trade'||current.type==='dock'&&current.done||current.job==='sailTrade')){
        const market=['market','dock'].includes(current.type)?current:game.get(current.origin)
        const partner=current.type==='market'?game.destination(market):current.type==='dock'?game.seaDestination(market):game.get(current.target)
        if(partner&&market){
          c.save()
          c.beginPath();c.moveTo(market.x*s,market.y*d);c.lineTo(partner.x*s,partner.y*d)
          c.strokeStyle='#3b2417';c.lineWidth=5;c.stroke()
          c.strokeStyle='#ffdf81';c.lineWidth=3;c.setLineDash([8,5]);c.lineDashOffset=-this.time*15;c.stroke();c.restore()
          ring(c,partner.x*s,partner.y*d,11,11,'#fff4b1',3)
        }
      }
      if(layers.trade)for(const p of game.posts)if(game.visible(p)){
        c.fillStyle='#ffe58d';c.fillRect(p.x*s-5,p.y*d-5,10,10)
        c.strokeStyle='#462607';c.strokeRect(p.x*s-5,p.y*d-5,10,10)
      }
      if(layers.towns&&game.fog&&!game.result)for(const b of game.vision.ghosts()){
        c.strokeStyle='#dcc8a5';c.lineWidth=1.8;c.strokeRect(b.x*s-4,b.y*d-4,8,8)
      }
      if(layers.sites)K.mapFilters.places(this,c,s,d,large)
      for(const o of [...game.structures,...game.units]){
        if(!layers[K.mapFilters.layer(o)]||!game.visible(o)||buildings[o.type]?.track)continue
        const x=o.x*s,y=o.y*d
        const r=o.type==='hall'?9:barrier(o.type)?2.85:o.kind==='building'?5.6:2.8
        c.strokeStyle=o.team===this.game.me?'#10214b':'#471309';c.lineWidth=1.7
        c.fillStyle=K.colors[o.team]
        if(o.type==='hall'){
          c.save();c.translate(x,y);c.rotate(Math.PI/4)
          c.strokeStyle='#fff0ad';c.lineWidth=2;c.fillRect(-r,-r,2*r,2*r);c.strokeRect(-r,-r,2*r,2*r);c.restore()
        }else if(o.kind==='building'){
          c.fillRect(x-r,y-r,r*2,r*2);c.strokeRect(x-r,y-r,r*2,r*2)
        }else{
          c.beginPath();c.arc(x,y,r,0,tau);c.fill();c.stroke()
        }
        if(o.hit>0)ring(c,x,y,13,13,'#fff67f',3)
      }
      if(layers.goals&&game.valley?.sanctuaries){
        c.save()
        for(const [i,p] of game.valley.sanctuaries.entries()){
          const x=p.x*s,y=p.y*d,color=p.contested?'#ff8759':K.colors[p.owner]||'#ffe5a9'
          ellipse(c,x,y,10,10,'#101e33');ring(c,x,y,9,9,color,2.6)
          c.fillStyle='#ffefcc';c.font='bold 11px sans-serif';c.textAlign='center'
          c.fillText(p.contested?'!':String(i+1),x,y+4)
        }
        c.restore()
      }
      if(layers.goals&&(game.valley?.hill||game.valley?.protected)){
        const p=game.valley.hill||game.get(game.valley.protected)
        if(p){
          ring(c,p.x*s,p.y*d,12,12,'#ffdf83',2)
          c.drawImage(game.valley.hill?this.images.sunShrine:this.images.wonder,p.x*s-11,p.y*d-15,22,22)
        }
      }
      if(layers.goals&&game.scenario?.plan.goal==='capture'&&game.scenario.plan.flag){
        const p=game.scenario.plan.flag
        ring(c,p.x*s,p.y*d,17,17,'#ffe49c',3)
        c.drawImage(this.images.flag,p.x*s-11,p.y*d-24,22,25)
      }
      K.drawApproaches(this,c,s,d,true)
      if(this.raidPoint)K.raidMarker(c,this.raidPoint,K.operationRadius.secure,s,d*K.ASPECT,false,true)
      if(layers.goals)for(const e of this.fx)if(e.kind==='ping'){
        const size=13+(((e.realTime?performance.now()*.001:this.time)-e.at)%1)*29
        ring(c,e.x*s,e.y*d,size,size,'#fff4ac',4.5)
        ring(c,e.x*s,e.y*d,size-3,size-3,K.colors[e.team],3)
      }
      const top=Math.max(bounds.top,this.cy-this.h/this.z*.5),bottom=Math.min(bounds.bottom,this.cy+this.h/this.z*.5)
      const box=[s*(this.cx-this.w/this.z*.5),d*top,s*this.w/this.z,d*(bottom-top)]
      c.lineWidth=4;c.strokeStyle='#10170d9e';c.strokeRect(...box)
      c.lineWidth=2.4;c.strokeStyle='#fff7de';c.strokeRect(...box)
      if(layers.relics)this.drawRelicGuide(c,true,s,d)
      this.battles?.draw(c,s,d,large)
      K.wallWatch.mini(this,c,s,d,large)
      this.table?.paint(c,s,d)
      c.restore()
      if(!large){this.lastMap=this.time;this.mapX=this.cx;this.mapY=this.cy}
    }
  }
  K.View=View
})(globalThis.KF)
