'use strict'
// Reuse the settled land and architecture on slow displays. Actors, work,
// effects, indicators, commands and fog keep their normal update frequency.
// This cache is local to one Game, one camera and one visibility set.
;((K)=>{
  const {clamp}=K
  // Opacity compounds for every overlapping silhouette. Keep at least half
  // of a rampart legible even at a very busy gate, in both render paths.
  function barrierAlpha(n){
    return .33/Math.max(Math.sqrt(n),n*.5)
  }
  function still(i){
    const o=i.o
    if(i.portal||i.damaged||i.cutLeft||i.cutRight||o.kind==='unit'||o.kind==='shoal'||K.beast(o)||i.fall||o.hit>0)return false
    return !i.construction&&o.kind!=='relic'&&!(o.kind==='building'&&(!o.done))
  }
  const intersects=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom
  function planes(v){
    // Walk the existing painter's order. Redraw only pieces of the still
    // layer that could cover live artwork. Mark additional occluders in the
    // same way, so a second row of trees stays in front of the first one.
    const bins=new Map()
    const occupied=(k,q,add)=>{
      let bucket=bins.get(k)
      if(add){if(!bucket)bins.set(k,bucket=[]);bucket.push(q);return false}
      if(bucket)for(const p of bucket)if(intersects(q,p))return true
      return false
    }
    for(const i of v.items){
      const {o,x,y,w,top,h}=i
      const left=x-w/2
      const q={left,right:left+w,top,bottom:top+h}
      let ahead=!i.static||i.cell||v.selected.has(o.id)||v.hover===o.id
      const first=Math.floor(left/119),last=Math.floor(q.right/119)
      if(!ahead){
        for(let k=first;k<=last;k++)if(occupied(k,q,false)){ahead=true;break}
      }
      if(ahead){
        i.live=true
        for(let k=first;k<=last;k++)occupied(k,q,true)
      }
    }
  }
  class Backdrop{
    constructor(){
      this.epoch=0;this.redraws=0;this.hits=0;this.mode=false
    }
    // On a busy screen, lift the occluded part of the population after
    // its nearest roof or tree. The original pixels remain interactive.
    // Sampling actual opacity avoids outlining figures under clear sky.
    reveal(v){
      this.reveals=0
      if(v.quality.level>1||v.z>=1.54||v.detail==='full'||v.items.length<55)return false
      for(const i of v.items){
        if(!i.behind)continue
        for(const u of i.behind){
          if(u.visitAlpha!=null&&u.visitAlpha<.9)continue
          const width=clamp(u.w*.194,2.5,10)
          const x=u.x,y=u.top+u.h*.48
          const covered=v.opaque(i,{x,y})||v.opaque(i,{x,y:y-u.h*.21})||
            v.opaque(i,{x,y:y+u.h*.331})||v.opaque(i,{x:x+width,y})||v.opaque(i,{x:x-width,y})
          if(covered){
            u.foreground=i
            ;(i.lift??=[]).push(u)
          }
        }
      }
      return true
    }
    silhouette(v,c,i){
      for(const u of i.lift){
        if(u.foreground!==i)continue
        this.reveals++
        const {x,y,w,img,flip}=u
        c.globalAlpha=K.isBarrier(i.o.type)?barrierAlpha(i.lift.length):v.selected.has(u.o.id)?.936:.777
        K.sprite(c,img,x,y,w,u.anchor,flip)
      }
      c.globalAlpha=1
    }
    dispose(){
      if(this.canvas)this.canvas.width=this.canvas.height=1
      if(this.veil)this.veil.width=this.veil.height=1
      this.canvas=this.veil=this.field=null
    }
    begin(v,c,ox,oy){
      const {z,dpr,game,sky:a}=v
      this.mode=false
      if(v.detail!=='auto'||v.quality.level>1||!a||a.full||v.reducedMotion.matches||v.placement||v.fieldPreview||
        v.ranges==='all'||v.showBars||v.drag||v.wallStart||v.items.length<62)return false
      const width=v.canvas.width,height=v.canvas.height
      const key=[width,height,z,dpr,ox,oy,game.me,game.fog,v.quality.level].join('/')
      // Wait for a stable camera. Panning must not allocate a surface per frame.
      if(this.last!==key){this.last=key;return false}
      let stamp=17,number=0
      for(const i of v.items){
        if(!(i.static=still(i)&&!(i.o.kind==='building'&&i.o.hp<v.maxHealth(i.o)*.36)))continue
        const o=i.o
        stamp=Math.imul(stamp^(o.id??0)^Math.round(i.w*5)^(o.ghost?1:0)^(o.team<<8),16777619)
        for(let j=0;j<i.key.length;j++)stamp=Math.imul(stamp^i.key.charCodeAt(j),16777619)
        number++
      }
      const refresh=key!==this.key||stamp!==this.stamp||number!==this.number||
        this.epoch>game.clock||game.clock-this.epoch>.67
      if(refresh){
        if(!this.canvas||this.canvas.width!==width||this.canvas.height!==height){
          this.dispose()
          this.canvas=K.surface(width,height)
        }
        this.epoch=game.clock;this.key=key;this.number=number;this.stamp=stamp
        const back=this.canvas.getContext('2d',{alpha:false})
        back.setTransform(z*dpr,0,0,z*dpr,-ox*z*dpr,-oy*z*dpr)
        back.imageSmoothingQuality='low'
        v.land.floor(v,back,ox,oy)
        if(game.valley)v.countryside(back)
        v.material.snowfield(back)
        v.material.puddles(back)
        const {top,bottom}=game.terrain.box
        v.margin(back,top,top-oy,-1);v.margin(back,bottom,oy+v.h/z-bottom,1)
        for(const i of v.items)if(i.static)v.under(back,i,true)
        for(const i of v.items)if(i.static){
          if(i.o.ghost)back.globalAlpha=.68
          else if(i.o.type==='farm'&&!i.o.amount&&!v.game.settings.heritage)back.globalAlpha=.42
          K.sprite(back,i.img,i.x,i.y,i.w,i.anchor,i.flip)
          back.globalAlpha=1
          if(i.rim)v.rimArt(back,i.o,i.rim,true,i)
          v.material.brush(back,i)
        }
        this.redraws++
      }else this.hits++
      c.save();c.setTransform(1,0,0,1,0,0);c.drawImage(this.canvas,0,0);c.restore()
      this.mode=true
      planes(v)
      return true
    }
    // With a stable view and no lights or weather particles between
    // the two passes, compose daylight underneath the fog at the original
    // fog cell centres. A fully concealed cell always keeps its alpha.
    wash(v,c,ox,oy){
      const {game:g,sky:a}=v
      if(!this.mode||!g.fog||g.result||v.weather.night||a.rain+a.snow>=.02)return false
      const field=g.vision,cell=20
      const x=Math.floor(ox/cell)-1,y=Math.floor(oy/cell)-1
      const w=v.w/v.z,h=v.h/v.z
      const cols=Math.ceil(w/cell)+3,rows=Math.ceil(h/cell)+3
      const stamp=[this.key,g.me,field.version,a.clear,a.cover,a.mist,a.snow,a.rain].join('/')
      let veil=this.veil
      if(!veil||this.veilStamp!==stamp||this.field!==field){
        if(!veil||veil.width!==cols||veil.height!==rows){
          if(veil)veil.width=veil.height=1
          this.veil=veil=K.surface(cols,rows)
        }
        const b=veil.getContext('2d')
        b.setTransform(1,0,0,1,0,0);b.clearRect(0,0,cols,rows)
        b.setTransform(1/cell,0,0,1/cell,-x,-y)
        v.washBase(b,a,ox,oy,w,h,cell*2)
        b.setTransform(1,0,0,1,0,0)
        b.drawImage(field.paint(),-x,-y)
        this.veilStamp=stamp;this.field=field
      }
      c.drawImage(veil,x*cell,y*cell,cols*cell,rows*cell)
      return true
    }
    decorate(v,c,i){
      const o=i.o
      if(o.ghost||o.kind!=='building')return
      if(v.game.valley)v.mechanics(c,i)
      if(i.home)v.village.draw(c,i)
    }
  }
  K.barrierAlpha=barrierAlpha
  K.Backdrop=Backdrop
})(globalThis.KF)
