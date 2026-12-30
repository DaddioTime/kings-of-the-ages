'use strict'
;((K)=>{
  const {ASPECT,clamp,STEP}=K,oct=Math.PI/4
  const turn=(a,b)=>((b-a+12)%8)-4
  const wrap=x=>x-Math.floor(x)
  const sector=angle=>(Math.round(angle)+8)&7
  const angle=(dx,dy)=>Math.atan2(dy/ASPECT,dx)/oct
  const isHorse=type=>K.riders.has(type)||type==='mountain'

  // Smooth the displayed trajectory only. A critically damped pursuit keeps
  // the pivot close to the true position even at a sharp stop. Teleports,
  // replay seeks and newly visible actors start with fresh tracks.
  function follow(v,o,t,beast){
    const now=v.motion.now
    if(t.sampled===now&&t.pose)return t.pose
    const first=t.sampled==null||t.sampled>now||now-t.sampled>.31
    const worker=o.type==='villager'
    const dt=first?0:clamp(now-t.sampled,0,worker?.31:.155)
    const mounted=isHorse(o.type),boat=K.units[o.type]?.ship
    let p=t.pose
    if(first){
      const west=beast?!!o.flip:o.facing<0
      const yaw=west?4:0
      p=t.pose={x:t.px,y:t.py,rawX:t.px,rawY:t.py,yaw,desired:yaw,dir:yaw,speed:0}
    }
    const target=(o.working||o.action>0)&&v.game.get(o.target)
    let desired=p.desired,tx=t.px,ty=t.py
    if(target&&v.game.visible(target)){
      const dx=target.x-o.x,dy=target.y-o.y
      desired=angle(dx,dy)
      if(o.working&&t.act==='Chop'){
        // The painted stroke reaches sideways. Plant both boots beside the
        // root and move into the stance at walking speed, even from behind.
        const x=target.x-o.facing*16.7-o.x
        const y=target.y+clamp((o.y-target.y)*.09,-1.5,1.5)-o.y
        const k=Math.min(1,17.5/Math.max(.01,Math.hypot(x,y/ASPECT)))
        tx+=x*k;ty+=y*k
      }
    }else if(!t.handover&&t.moving&&t.step>.045){
      desired=angle(t.x-t.fromX,t.y-t.fromY)
    }else if(first){
      if(beast)desired=sector(8*wrap(o.id*.618033989+(v.game.seed||0)*.02845))
      else desired+=(o.id*7+v.game.seed)%3-1
      if(!beast&&o.type==='villager')desired=(o.id%3)+1
    }
    p.desired=desired
    const delta=turn(p.yaw,desired)
    if(first||v.motion.quiet)p.yaw=desired
    else{
      const rate=boat?6.1:mounted?11.6:beast?13.2:18.6
      const target=clamp(delta*19,-rate,rate)
      p.spin=(p.spin||0)+(target-(p.spin||0))*(1-Math.exp(-dt*32))
      p.yaw+=Math.sign(p.spin)===Math.sign(delta)?Math.sign(delta)*Math.min(Math.abs(delta),Math.abs(p.spin)*dt):0
    }
    p.yaw=(p.yaw+8)%8
    if(first||v.motion.quiet||Math.abs(turn(p.dir,p.yaw))>.576)p.dir=sector(p.yaw)
    let dx=0,dy=0
    if(first||(v.motion.quiet&&!worker)){
      p.x=tx;p.y=ty;p.rawX=tx;p.rawY=ty
    }else if(dt){
      const mass=boat?.063:mounted?.037:worker?.041:.031
      // Quiet mode skips secondary motion, but still bounds travel speed.
      const ease=v.motion.quiet?1:1-Math.exp(-dt/mass)
      const x=p.x,y=p.y
      p.rawX+=(tx-p.rawX)*ease;p.rawY+=(ty-p.rawY)*ease
      p.x+=(p.rawX-p.x)*ease;p.y+=(p.rawY-p.y)*ease
      if(Math.abs(p.x-tx)+Math.abs(p.y-ty)<.035){p.x=tx;p.y=ty}
      if(worker){
        // Bound visual catch-up even after a missed frame or a tight turn.
        // Paving is the fastest surface. Never call groundFactor here, as
        // it also changes the simulation's trail map.
        const limit=K.units.villager.speed*(v.game.settings?.dynasty?v.game.paceFactor(o):1)*1.25*dt
        const d=Math.hypot(p.x-x,(p.y-y)/ASPECT)
        if(d>limit){p.x=x+(p.x-x)*limit/d;p.y=y+(p.y-y)*limit/d}
      }
      dx=p.x-x;dy=p.y-y
    }
    const moved=Math.hypot(dx,dy/ASPECT)
    if(dt)p.speed+=(moved/dt-p.speed)*(1-Math.exp(-dt*26))
    else if(first&&t.moving)p.speed=t.step/(t.interval||STEP)
    p.dx=dx;p.dy=dy;p.moved=moved
    p.travelling=!!(t.moving&&(beast||o.walking)||p.speed>(beast?1.3:5)&&moved>.001)
    t.sampled=now
    return p
  }
  function actor(v,i){
    const o=i.o,beast=o.kind==='node',t=v.motion.tracks.get(o.id)
    if(!t||beast&&o.claimed)return
    const p=follow(v,o,t,beast)
    p.now=v.motion.now
    p.act=beast?t.act:o.type==='engine'&&o.deployed?(o.action>0?'action':'ready'):
      t.act||t.handover?.key||o.cargo||(o.action>0?'action':p.travelling?'walk':'rest')
    // Preserve the painted frame's offset (a leap, recoil or swell) when
    // smoothing the ground position. Hit masks follow that same painting.
    i.track=p
    i.x+=p.x-t.px;i.y+=p.y-t.py
    i.top=i.y-i.h*i.anchor;i.depth+=i.y-o.y
    if(!beast&&o.type==='villager'){
      if(!v.motion.quiet&&['Chop','Mine','Build'].includes(t.act)){
        const impact=i.key.endsWith('3')
        if(impact&&p.impact!==t.act){
          const reach=t.act==='Chop'?.322:t.act==='Mine'?.363:.374
          const height=t.act==='Build'?.29:.068
          p.contact={x:i.x+(i.flip?-1:1)*i.w*reach,y:i.y-i.h*height,at:p.now,job:t.act}
        }
        p.impact=impact?t.act:null
        if(p.contact?.job===t.act)i.contact=p.contact
      }else{p.impact=null;p.contact=null}
    }
  }
  Object.assign(K.View.prototype,{
    pose(i){actor(this,i)},
    splinters(c,i){
      const e=i.contact
      if(!e)return
      const f=(this.motion.now-e.at)/.186
      if(f<0||f>=1)return
      const mineral=e.job==='Mine',n=mineral?6:4
      c.globalAlpha=1-f
      for(let j=0;j<n;j++){
        const phi=j*2.4+i.o.id
        const x=e.x+Math.cos(phi)*(6+j*2)*f
        const y=e.y-(6+j*2.1)*Math.sin(f*Math.PI)+f*5
        K.ellipse(c,x,y,mineral?1.32:1.94,.78,mineral?(j%2?'#fff6b6':'#ffc04f'):(j%2?'#facc83':'#ffe7ac'),phi+f*3)
      }
      c.globalAlpha=1
    }
  })
})(globalThis.KF)
