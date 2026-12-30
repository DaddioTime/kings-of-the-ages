'use strict'
// Local information only. This panel is independent of the chat, the short
// notifications and the simulation's audio cooldown. It never changes orders.
;((K)=>{
  const quiet=12, radius=285, capacity=5
  function sector(box,p){
    const x=Math.floor(K.clamp((p.x-box.left)*3/box.width,0,2))
    const y=Math.floor(K.clamp((p.y-box.top)*3/box.height,0,2))
    return [K.t('Nordwesten'),K.t('Norden'),K.t('Nordosten'),K.t('Westen'),K.t('Mitte'),K.t('Osten'),K.t('Südwesten'),K.t('Süden'),K.t('Südosten')][y*3+x]
  }
  class BattleAlerts{
    constructor(app,el){
      this.app=app;this.el=el
      this.focus=el.querySelector('[data-battle-focus]')
      this.next=el.querySelector('[data-battle-next]')
      this.title=el.querySelector('strong')
      this.detail=el.querySelector('small')
      this.claim=document.createElement('button')
      this.claim.type='button';this.claim.hidden=true;this.claim.className='battleClaim'
      this.claim.onclick=()=>{
        const p=this.current
        if(!p||!this.app.net?.signals?.hasTeam())return
        this.app.net.control('warTable',{type:'claim',point:{x:p.x,y:p.y}})
        this.jump(p)
      }
      this.focus.after(this.claim)
      this.focus.onclick=()=>this.jump(this.current)
      this.next.onclick=()=>{
        const open=this.open()
        if(open.length)this.jump(open[(open.indexOf(this.current)+1)%open.length])
      }
      el.querySelector('[data-battle-close]').onclick=()=>{
        if(this.current)this.current.dismissed=true
        this.current=null
        this.app.view.lastMap=-1
        this.update()
      }
      this.reset()
    }
    reset(){
      this.app.view.battles=this
      this.game=this.app.game;this.me=this.game.me
      this.list=[];this.current=null;this.lastActive=null;this.el.hidden=true
      this.signature=''
    }
    jump(p){
      if(!p||p.dismissed||this.game!==this.app.game||this.me!==this.game.me)return
      if(this.app.net&&this.app.hud.page&&this.app.hud.page!=='room')this.app.hud.close()
      this.current=p
      const v=this.app.view
      v.zoom(Math.max(1,1.3*v.baseZoom/v.z))
      v.focus(p)
      p.highlight=v.time
      this.update()
    }
    at(point,rect,touch,large=false){
      const box=this.game.terrain.box
      let best,nearest=Infinity
      for(const p of this.list){
        if(p.dismissed)continue
        // At the edge the drawn marker is inset. Use its displayed centre
        // for picking but retain the real position for the camera.
        const mark=(large?p.expanded:p.mini)||p
        const d=Math.hypot((point.x-mark.x)*rect.width/box.width,(point.y-mark.y)*rect.height/box.height)
        if(d<nearest&&d<Math.max(touch?18:10,(mark.r||0)*rect.width/box.width+2)){best=p;nearest=d}
      }
      return best
    }
    open(){return this.list.filter(p=>!p.dismissed)}
    report(x,y,type){
      if(this.game!==this.app.game||this.me!==this.game.me)this.reset()
      const now=this.game.clock
      let p=this.list.find(p=>K.dist2(p,{x,y})<radius*radius)
      const priority=K.buildings[type]?2:type==='villager'?1:0
      if(!p||now-p.at>=quiet){
        if(p)this.list.splice(this.list.indexOf(p),1)
        p={x,y,priority,type,at:now,highlight:this.app.view.time}
        this.list.unshift(p)
        this.current=p
        if(this.list.length>capacity){
          const old=this.list.find(q=>q.dismissed)||this.list.slice(1).sort((a,b)=>a.at-b.at)[0]
          this.list.splice(this.list.indexOf(old),1)
        }
        this.app.view.lastMap=-1
      }
      // Anchor each front on the threatened building or worker. The click
      // destination remains valid even if the unit dies or enters a ferry.
      if(priority>=p.priority||now-p.targetAt>=3)Object.assign(p,{x,y,type,priority,targetAt:now})
      p.at=now
    }
    localize(){
      this.signature=''
      this.update()
    }
    update(){
      if(this.game!==this.app.game||this.me!==this.game.me)this.reset()
      if(!this.list.length)return
      const live=q=>this.game.clock-q.at<quiet
      if(this.app.pinAttacks===false){
        for(const p of this.list)if(!live(p))p.dismissed=true
        if(this.current?.dismissed)this.current=null
      }
      const open=this.open()
      // When a fight ends, surface another ongoing attack without moving
      // the camera. An explicit click can still revisit any quiet front.
      if(!this.current||this.current===this.lastActive&&!live(this.current))
        this.current=open.find(live)||this.current||open[0]
      const p=this.current
      this.el.hidden=!p
      if(!p)return
      const table=this.app.net?.signals?.table
      const taken=table?.claimFor(p)
      this.claim.hidden=!table?.signals.hasTeam()
      this.claim.disabled=!!taken
      this.claim.textContent=taken?(taken.from===this.app.net.seat?K.t('Bei mir'):K.t('Übernommen')):K.t('Ich übernehme')
      const active=live(p)
      this.lastActive=active?p:null
      const title=(active?K.t('Angriff'):K.t('Letzter Angriff'))+' · '+(K.buildings[p.type]||K.units[p.type]).name
      const detail=sector(this.game.terrain.box,p)+' · '+K.fmt(p.at)+' '+K.t('· Hinzoomen')
      const count=(open.indexOf(p)+1)+'/'+open.length
      const sig=[title,detail,count].join('/')
      if(this.signature===sig)return
      this.signature=sig
      this.el.classList.toggle('quiet',!active)
      if(this.title.textContent!==title)this.title.textContent=title
      this.detail.textContent=detail
      this.next.hidden=open.length<2
      this.next.textContent=count+' ›'
      this.next.title=K.t('Nächsten Angriff anzeigen')
      this.app.view.lastMap=-1
    }
    highlight(c){
      const v=this.app.view,p=this.current
      if(!p||p.dismissed||this.game!==this.app.game||this.me!==this.game.me)return
      const age=v.time-p.highlight
      if(age<0||age>3.5)return
      const r=(K.buildings[p.type]?.r||14)*v.z+23+4*Math.cos(age*6)
      c.save();c.translate(p.x,p.y);c.scale(1/v.z,1/v.z)
      c.globalAlpha=Math.min(1,3.5-age)
      for(let i=0;i<4;i++){
        const a=i*Math.PI/2
        c.beginPath();c.arc(0,0,r,a-.44,a+.44)
        c.strokeStyle='#550f0d';c.lineWidth=6;c.stroke()
        c.strokeStyle='#ff9e64';c.lineWidth=3;c.stroke()
      }
      c.restore()
    }
    draw(c,s,d,large){
      if(this.game!==this.app.game||this.me!==this.game.me)return
      for(const p of this.list){
        if(p.dismissed)continue
        const active=this.game.clock-p.at<quiet
        const r=(large?9:11)*(this.current===p?1:.8)
        const {left,right,top,bottom}=this.game.terrain.box
        const x=K.clamp(p.x*s,left*s+r,right*s-r),y=K.clamp(p.y*d,top*d+r,bottom*d-r)
        p[large?'expanded':'mini']={x:x/s,y:y/d,r:r/s}
        c.save();c.translate(x,y)
        c.strokeStyle='#ffead0'
        if(active){
          const phase=this.app.view.time%1
          c.globalAlpha=1-phase
          c.beginPath();c.arc(0,0,r+phase*16,0,2*Math.PI)
          c.lineWidth=4;c.stroke()
          c.globalAlpha=1
        }
        c.beginPath();c.arc(0,0,r,0,2*Math.PI)
        c.lineWidth=2.5;c.fillStyle=active?'#c72818':'#803123';c.fill();c.stroke()
        c.fillStyle='#fff7e4';c.fillRect(-1.8,-.65*r,3.6,.78*r);c.fillRect(-1.8,.29*r,3.6,.32*r)
        c.restore()
      }
    }
  }
  K.BattleAlerts=BattleAlerts
})(globalThis.KF)
