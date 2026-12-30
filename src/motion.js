'use strict'
;((K)=>{
  const {clamp,STEP,dist,goods}=K
  const idle=[0,0,1,2,2,2,3,2,2,1]
  const work={
    Build:[0,0,1,1,1,2,3,3,3,2],
    Chop:[0,0,1,1,1,2,3,3,3,3],
    Mine:[0,0,1,1,1,2,3,3,3,2],
    Pick:[0,1,1,2,2,2,1,3,3,3],
    Sow:[0,0,1,1,2,2,3,3,2,1],
    Reap:[0,0,1,1,2,2,3,3,3,0],
    Gather:[0,0,1,1,2,2,2,1,3,3],
    Repair:[0,0,1,1,2,2,2,1,3,3]
  }
  // The original work plates (Chop, Build, Mine and Pick) are padded to
  // one common baseline. Their bend is already in the drawing. Only the
  // later, tightly cropped plates need individual scale compensation.
  const cropped={
    Sow:[.92,.92,.92,.92],Reap:[.92,.731,.796,.904],
    Gather:[.88,.754,.71,.916],Repair:[.917,.778,.696,.909],Stride:[.92,.92,.92,.92]
  }
  K.workerSize=key=>{
    if(key==='villager0'||key==='villager3')return {scale:key==='villager3'?.88:1,anchor:.956}
    const job=cropped[key.slice(8,-1)]
    return {scale:1.075*(job?.[+key.at(-1)]??1),anchor:job?.996:.962}
  }
  const stride=['Stride0',1,'Stride1',0,'Stride2',2,'Stride3',0]
  // These suits have different travel clothing or carry a pennant. Keep
  // the pennant and horse tack consistent from one traveling pose to the next.
  const travelSuits=new Set(['guard','paladin','spear','envoy','king','mountain','skirm','healer'])
  const cycles=['Walk','Step','Away','Back']
  // Stagger individual pauses. Feet stay planted while the worker looks
  // down, rests a hand on the belt or glances out across the meadow.
  const gestures=[
    ['Rest',[0,0,1,1,1,0,0,2,2,3,3,3,2,2,0]],
    ['Look',[0,1,2,3,3,3,3,3,3,2,1,0]],
    ['Wait',[0,0,1,2,2,3,3,3,3,2,2,2,1,0]]
  ]
  function resting(seconds,id){
    const t=seconds+id*3.71
    const [gesture,steps]=gestures[Math.floor(t/7)%gestures.length]
    const pose=Math.floor(t%7*5.4)
    if(pose<steps.length)return 'villager'+gesture+steps[pose]
    return 'villagerRest'+(Math.sin(t*2)>.6?1:0)
  }
  const paintedStep=(step,away)=>'villager'+cycles[(away?2:0)+(step>>2)]+step%4
  const paintSuit=(skin,index)=>travelSuits.has(skin)?skin+'Stride'+(index>>1):skin+stride[index]
  const animalTypes=new Set(['sheep','deer','boar','goat','cow'])
  const weaponTypes=new Set(['scorpion','onager','bombard','galleon'])
  const duty=['rest','walk','action']
  const jobs=[...duty,...Object.keys(work),...K.resources]
  const herd=['rest','walk','run','sit','alert']
  const siege=['rest','walk','ready','action']
  const cart=['rest','walk']
  const animalFrame=(skin,act,frame)=>{
    if(act==='sit')return 'sit'+skin.charAt(0).toUpperCase()+skin.slice(1)
    if(skin==='cow'||skin==='goat')return skin+(frame+(act==='rest'||act==='alert'?4:0))
    return skin+(act==='run'?'Run':act==='walk'?'Walk':'Rest')+frame
  }
  const running=[0,3,1,2]
  K.grazingFrame=(now,id)=>idle[Math.floor(((now+id*1.397)/(5.6+(id%6)*.527))%1*idle.length)]
  K.paintActions=skin=>{
    if(skin==='villager')return jobs
    if(animalTypes.has(skin))return herd
    if(skin==='engine')return siege
    if(skin==='reinforced'||K.units[skin]?.vehicle&&!weaponTypes.has(skin))return cart
    return duty
  }
  const engine={rest:'engine',walk:'engineRun',ready:'engineReady',action:'engineFire'}
  // The kick follows the same 320 ms firing window as the salvo.
  K.recoil=(type,p)=>weaponTypes.has(type)&&p>=0&&p<1?Math.sin(Math.sqrt(p)*Math.PI)*(1-p)*(type==='galleon'?.024:.061):0
  K.engineFrame=o=>engine[o.deployed?(o.action>0?'action':'ready'):(o.walking?'walk':'rest')]
  K.paintSize=(type,key)=>type==='villager'?K.workerSize(key):type==='gunner'?K.gunnerSize:
    type==='engine'&&(key==='engineReady'||key==='engineFire')?deployed:null
  const deployed={scale:1.52,anchor:.956}
  K.gunnerSize={scale:1.13,anchor:.92}
  const gunner={rest:['gunner6'],walk:['gunner1','gunner4','gunner2','gunner4'],action:['gunner3','gunner5','gunner5','gunner6']}
  // The preview uses the same plates, order and relative hold times as play.
  K.paintSequence=(skin,act,away)=>{
    if(animalTypes.has(skin)){
      const sequence=act==='rest'?idle:act==='run'?running:act==='walk'?[0,1,2,3]:[0]
      return sequence.map(n=>animalFrame(skin,act,n))
    }
    if(skin==='trader')return Array.from({length:act==='walk'?8:1},(_,n)=>'traderStride'+n)
    if(skin==='engine'&&act==='action')return ['engineReady','engineFire','engineFire','engineReady']
    if(skin==='reinforced'||K.units[skin]?.vehicle){
      // A single hull travels with the water. Timber and wheels share one
      // silhouette through the recoil, independent of the weapon's projectile.
      const n=act==='walk'||act==='action'||K.units[skin]?.ship?12:1
      return Array(n).fill(skin==='engine'?engine[act]:skin)
    }
    if(skin==='gunner')return gunner[act]
    if(skin==='villager'){
      if(act==='walk')return Array.from({length:8},(_,i)=>paintedStep(i,away))
      if(act==='rest')return gestures[0][1].map(j=>'villagerRest'+j)
      if(act==='action')return ['villagerRest0','villager3','villager3','villagerRest0']
      return (work[act]||[0,1,2,3]).map(j=>'villager'+act+j)
    }
    if(act==='rest')return [skin+'0']
    if(act==='walk'){
      if(!K.art[skin+'Stride0'])return [1,0,2,0].map(n=>skin+n)
      return Array.from({length:8},(_,i)=>paintSuit(skin,i))
    }
    const hit=skin==='paladin'?1:3
    return [0,0,hit,hit,hit,0].map(j=>skin+j)
  }
  // Render-only trajectories. Never store a partial movement in the game:
  // save checkpoints, collision checks and replays all run on fixed steps.
  class Motion{
    constructor(){
      this.tracks=new Map()
      this.tick=-1
    }
    frame(view){
      const g=view.game
      if(g.tick!==this.tick){this.tick=g.tick;this.received=view.time}
      const partial=view.network?(view.time-this.received)*view.rate:view.partial
      this.now=g.clock+clamp(partial||0,0,STEP)
      this.newMotion=g.settings?.frontier===true
      this.quiet=view.reducedMotion.matches||view.detail==='quiet'
      if(this.tick%100===0&&this.purge!==this.tick){
        this.purge=this.tick
        if(this.scatter)for(const [id,t] of this.scatter)if(this.now>t.at+t.span||t.at>this.now)this.scatter.delete(id)
        for(const [id,t] of this.tracks)if(this.now-t.seen>6||t.seen>this.now)this.tracks.delete(id)
      }
      this.still=!!g.result
    }
    // Resources are credited at the near edge of the building. Finish the
    // last loaded step there, using the simulation clock even in replays.
    deposit(o,event,now){
      const t=this.tracks.get(o.id)
      if(!t||this.quiet||now-t.seen>.22)return
      t.handover={at:now,key:event.key,left:t.loadedFacing??(o.facing<0)}
    }
    sample(o,interval=STEP){
      const now=this.now,at=this.tick*STEP
      let t=this.tracks.get(o.id)
      if(!t||t.seen>now||now-t.seen>.55||Math.abs(o.x-t.x)>62||Math.abs(o.y-t.y)>46){
        t={x:o.x,y:o.y,fromX:o.x,fromY:o.y,at:at-interval,seen:now,stride:o.stride||0,previous:o.stride||0,
          away:false,moving:false,reverse:o.flip,step:0}
        this.tracks.set(o.id,t)
      }
      // When the display missed several simulation ticks, interpolate only
      // the last tick of the journey. Compressing the whole gap into the
      // next 50 ms also makes the feet take several steps in one frame.
      const ticks=o.type==='villager'?Math.max(1,this.tick-(t.lastTick??this.tick)):1
      t.lastTick=this.tick;t.seen=now;t.interval=interval
      if(t.x!==o.x||t.y!==o.y){
        const dx=o.x-t.x,dy=o.y-t.y,len=dist(t,o)
        t.fromX=t.x;t.fromY=t.y;t.x=o.x;t.y=o.y;t.at=at
        t.previous=t.stride;t.stride=o.stride??(t.previous+len)
        if(ticks>1){
          t.fromX=t.x-dx/ticks;t.fromY=t.y-dy/ticks
          t.previous=t.stride-(t.stride-t.previous)/ticks
        }
        t.step=len/ticks
        if(Math.abs(dy)>.16)t.away=dy<-Math.abs(dx)*.32
        if(Math.abs(dx)>.12)t.reverse=dx<0
      }
      const f=this.still?1:clamp((now-t.at)/interval,0,1)
      t.px=t.fromX+(t.x-t.fromX)*f
      t.py=t.fromY+(t.y-t.fromY)*f
      t.phase=t.previous+(t.stride-t.previous)*f
      t.moving=now-t.at<interval-1e-6&&t.step>.02
      return t
    }
    walkFrame(o,t,skin,fallback){
      if(skin==='gunner'){
        if(o.action>0)return this.quiet?'gunner6':gunner.action[clamp(Math.floor((.32-o.action)/.08),0,3)]
        return o.walking&&!this.quiet?gunner.walk[Math.floor(t.phase/10)%4]:gunner.rest[0]
      }
      if(!this.newMotion||!o.walking||o.action>0||this.quiet||!K.art[skin+'Stride0'])return skin+fallback
      const mounted=K.riders.has(o.type)||o.type==='mountain'
      const length=mounted?78:Math.max(34,K.units[o.type].h*.92)
      const index=Math.floor(t.phase/length*8)%8
      return paintSuit(skin,index)
    }
    worker(o,t,game){
      t.act=null
      t.loadedFacing=o.carry&&!o.working?o.facing<0:null
      const step=Math.floor(t.phase/7.5)%8
      if(t.handover){
        const elapsed=this.now-t.handover.at
        if(elapsed<0||elapsed>=.1||this.quiet||o.working||o.action>0||o.carry)t.handover=null
        else return 'villager'+t.handover.key+1
      }
      if(o.action>0)return 'villager3'
      if(o.working){
        const build=o.job==='build'||o.job==='repair'||o.job==='care'
        const target=game.get(o.target),source=target?.type
        if(!target)return 'villagerRest0'
        let job=build?'Build':goods[source]==='wood'?'Chop':['rock','vein'].includes(source)?'Mine':'Pick'
        if(this.newMotion){
          if(o.job==='repair'||o.job==='care')job='Repair'
          else if(source==='farm')job=build||target.sown!=null&&this.now-target.sown<2.8?'Sow':'Reap'
          else if(K.beast(target))job='Gather'
        }
        const phase=build?this.now*(job==='Build'?1.65:.82)+o.id*.391:
          (o.timer+Math.max(0,this.now-game.clock)*game.gathering(o.team,source==='fish'?'food':goods[source])*game.farmWork(o.team,target))*
          (job==='Mine'||job==='Chop'?2:1)/1.12
        t.act=job
        const pose=this.quiet?2:work[job][Math.floor((phase%1)*10)]
        return 'villager'+job+pose
      }
      if(o.carry&&o.cargo)return 'villager'+o.cargo+(o.walking?Math.floor(t.phase/8)%4:1)
      if(!o.walking)return this.quiet?'villagerRest0':resting(this.now,o.id)
      if(this.newMotion&&t.away&&t.step>0&&K.art.villagerStride0&&Math.abs(t.y-t.fromY)>Math.abs(t.x-t.fromX)*.94)
        return 'villagerStride'+step%4
      return paintedStep(step,t.away)
    }
    stepAside(o,e,now){
      if(!o||o.claimed||this.quiet)return
      const t=this.tracks.get(o.id)
      const start=t&&now-t.seen<.4?{x:t.px,y:t.py}:e
      const distance=dist(o,start)
      if(!distance||distance>280)return
      this.scatter??=new Map()
      this.scatter.set(o.id,{x:start.x,y:start.y,phase:t?.phase||0,at:now,span:distance/82+.09})
    }
    animal(o){
      const flock=o.type==='sheep',interval=flock&&(!this.newMotion||o.leader)?STEP:5*STEP
      const t=this.sample(o,interval)
      const dodge=this.scatter?.get(o.id)
      if(dodge){
        const f=(this.now-dodge.at)/dodge.span
        if(f<0||f>=1||o.claimed||this.quiet)this.scatter.delete(o.id)
        else{
          const s=f*(.8+f*(1.4-1.2*f))
          t.px=dodge.x+(o.x-dodge.x)*s;t.py=dodge.y+(o.y-dodge.y)*s
          t.moving=true;t.reverse=o.x<dodge.x;t.step=82*interval
          t.phase=dodge.phase+dist(dodge,o)*s
        }
      }
      const name=K.beastKey(o)
      let x=t.px,y=t.py,flip=t.reverse,pose='rest',frame=0
      t.act='rest'
      const width=o.w*(flock?1.33:o.type==='deer'?1.45:1.24)
      if(o.claimed&&o.fellAt!=null)return {x:o.x,y:o.y,flip:o.flip,key:K.carcass(o),w:width*1.06,anchor:.75}
      if(this.newMotion&&!o.claimed&&!o.leader&&!t.moving){
        if(K.restingAnimal(o,this.now)){
          t.act='sit'
          return {x,y,flip,key:animalFrame(name,'sit',0),w:width*.92,anchor:.93}
        }
        if(o.breed&&!this.quiet&&((this.now*.42+o.id*.21)%4)<2.1&&!(o.awareUntil>this.now||o.alert>this.now))
          return {x,y,flip,key:name==='cow'?'grazeCow':'grazeGoat',w:width,anchor:.94}
      }
      if(o.claimed){frame=2}
      else if(t.moving){
        const run=t.step/interval>32||o.runUntil>this.now
        pose=run?'run':'walk'
        const cycle=(t.phase/(run?o.w*.97:o.w*.58))%1
        const step=Math.floor(cycle*4)
        frame=this.quiet?0:run?running[step]:step
        if(run&&!this.quiet)y-=Math.sin(cycle*Math.PI)**2*(o.type==='deer'?4:1.4)
      }else if(o.leader||o.alert>this.now||o.awareUntil>this.now)pose='alert'
      else if(!this.quiet){
        // Grazing takes place within the original selection radius. Sheep
        // take a few short steps, pause, then face the other way to feed.
        const phase=(this.now*(flock?.94:1.08)+o.id*1.723)%14
        if(flock&&!o.leader&&!this.newMotion){
          const half=phase%7,progress=clamp((half-5.4)/1.6,0,1)
          flip=phase>=7
          const offset=(progress-.5)*(flip?-1:1)
          x+=offset*11;y+=offset*2.3
          if(half>=5.4){pose='walk';frame=Math.min(3,Math.floor(progress*4))}
          else frame=idle[Math.min(9,Math.floor(half/5.4*10))]
        }else frame=K.grazingFrame(this.now,o.id)
      }else frame=flock?2:0
      t.act=pose
      const key=animalFrame(name,pose,frame)
      return {x,y,flip,key,w:width,anchor:flock?.941:o.type==='deer'?.948:.944}
    }
  }
  K.Motion=Motion
})(globalThis.KF)
