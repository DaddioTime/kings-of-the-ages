'use strict'
// Local, short-lived information attached to the team's existing signal menu.
// Nothing here changes selection, sends orders, or follows a partner's camera.
;((K)=>{
  class WarTable{
    constructor(signals){
      this.signals=signals;this.app=signals.app;this.net=signals.net
      this.reset()
    }
    reset(){
      this.sharing=false;this.sent=0;this.points=[];this.forces=new Map();this.last=null;this.cameras=new Map()
      this.controls()
    }
    controls(){
      const box=this.signals.choices
      if(!box)return
      const tools=box.querySelector('.warTools')||document.createElement('div')
      tools.className='warTools'
      const action=(key,label,extra='')=>'<button type="button" data-table="'+key+'" '+extra+'>'+label+'</button>'
      const markup=action('arrow',K.img('swords')+K.t('Angriffspfeil'))+
        action('share',K.t('Kamera teilen')+' · '+(this.sharing?K.t('Ein'):K.t('Aus')),'aria-pressed="'+this.sharing+'"')+
        (this.cameras.size?action('view',K.icon('locate')+K.t('Zur Partnerkamera')):'')+
        (this.last?action('last',K.icon('locate')+K.escapeText(this.label(this.last))):'')
      if(this.markup!==markup||!tools.firstChild){tools.innerHTML=markup;this.markup=markup}
      if(!tools.parentNode)box.append(tools)
    }
    press(key){
      if(!key)return
      const a=this.app
      if(key==='share'){
        this.sharing=!this.sharing;this.sent=0
        if(!this.sharing)this.net.control('warTable',{type:'private'})
        this.controls();return
      }
      a.cancel()
      if(key==='arrow'){
        a.modeFor('drawArrow');a.hud.flash(K.t('Wähle Anfang und Ziel des Angriffspfeils.'),'swords')
      }else{
        const dest=key==='view'?[...this.cameras.values()].at(-1):this.last
        if(dest?.point){a.view.focus(dest.point);a.pointFx(dest.point)}
      }
    }
    claimFor(p){return this.points.find(q=>q.type==='claim'&&K.dist2(q.point,p)<285**2)}
    label(m){
      const ally=K.sharedRealm(this.app.game)?K.t('Dein Mitspieler'):this.app.game.realm(m.team)
      const name=m.type==='claim'?K.t('Übernimmt die Verteidigung'):m.type==='arrow'?K.t('Angriffspfeil'):
        m.type==='study'?K.t('Forschung')+' · '+K.techs[m.key]?.name:K.t('Bauen')+' · '+K.buildings[m.key]?.name
      return ally+' · '+name
    }
    describeOrders(units){
      if(!units.length||!this.forces.size||!this.signals.hasTeam())return
      const now=performance.now()
      let latest,count=0
      for(const u of units){
        const m=this.forces.get(u.id)
        if(!m||m.team!==u.team||m.until<=now||!this.allied(m))continue
        if(!latest||m.until>latest.until){latest=m;count=0}
        if(latest===m)count++
      }
      if(!latest)return
      const actions={attack:'Angriff',march:'Vorrücken',move:'Bewegen',raidVillage:'Dorfangriff',
        secure:'Gebiet sichern',engage:'Angriff',patrol:'Patrouille',villageGuard:'Dorfwache',stand:'Halten',halt:'Stopp'}
      const text=actions[latest.key]
      if(text)this.app.hud.flash(K.phrase('Mitspieler · {0} · {1} von {2}',K.t(text),count,units.length),'swords')
    }
    allied(m){
      const g=this.app.game
      return this.signals.hasTeam()&&g.teams[m.team]&&!g.teams[m.team].out&&g.allied(g.me,m.team)
    }
    receive(m){
      if(!this.allied(m))return
      const now=performance.now()
      if(m.type==='private')this.cameras.delete(m.from)
      else if(m.type==='camera')this.cameras.set(m.from,{...m,until:now+4000})
      else if(m.type==='force'){
        const command={team:m.team,key:m.key,until:now+12000}
        for(const k of m.ids)this.forces.set(k,command)
      }else{
        if(m.type==='claim')this.points=this.points.filter(q=>q.type!=='claim'||K.dist2(q.point,m.point)>285**2)
        m.until=now+(m.type==='claim'?30000:m.type==='arrow'?18000:13000)
        this.points.unshift(m);this.points.length=Math.min(this.points.length,18)
        if(m.from!==this.net.seat){
          this.last=m
          if(!this.toastAt||now>this.toastAt||m.type==='claim'){
            this.app.hud.flash(this.label(m),m.type==='build'?'hammer':m.type==='study'?'book':m.type==='claim'?'tower':'swords')
            this.toastAt=now+2400
          }
        }
      }
      this.app.view.lastMap=-1
      if(!this.signals.choices.hidden)this.controls()
    }
    update(hidden){
      const v=this.app.view
      v.table=this
      if(hidden){
        if(this.sharing||this.points.length||this.forces.size||this.cameras.size)this.reset()
        return
      }
      const now=performance.now()
      if(this.sharing&&now>=this.sent&&!this.net.frozen){
        this.sent=now+1150
        this.net.control('warTable',{type:'camera',point:{x:K.clamp(v.cx,0,this.app.game.W),y:K.clamp(v.cy,0,this.app.game.H)}})
      }
      for(const map of [this.cameras,this.forces])for(const [k,m] of map)if(m.until<=now||!this.allied(m))map.delete(k)
      this.points=this.points.filter(m=>m.until>now&&this.allied(m))
      if(this.last&&!this.points.includes(this.last))this.last=null
      if(!this.signals.choices.hidden)this.controls()
    }
    paint(c,s,d){
      if(!this.signals.hasTeam())return
      const a=this.app,v=a.view,g=a.game,scale=s?1:1/v.z
      const project=p=>s?{x:p.x*s,y:p.y*d}:p
      const arrow=(from,to)=>{
        if(!from||!to)return
        const p=project(from),q=project(to),angle=Math.atan2(q.y-p.y,q.x-p.x),r=(s?7:15)*scale
        c.beginPath();c.moveTo(p.x,p.y);c.lineTo(q.x,q.y)
        for(const turn of [-.52,.52]){c.moveTo(q.x,q.y);c.lineTo(q.x-r*Math.cos(angle+turn),q.y-r*Math.sin(angle+turn))}
        c.lineCap='round';c.lineWidth=(s?3.4:6)*scale;c.strokeStyle='#092831';c.stroke()
        c.lineWidth=(s?1.8:3.3)*scale;c.strokeStyle='#72f4d3';c.stroke()
      }
      c.save()
      for(const m of this.points)if(m.type==='arrow')arrow(m.start,m.point)
      else{
        const p=project(m.point),r=(s?4:m.type==='claim'?45:24)*scale
        c.strokeStyle='#72f4d3';c.lineWidth=2*scale
        c.beginPath();c.ellipse(p.x,p.y,r,r*.7,0,0,2*Math.PI);c.stroke()
      }
      if(s){
        c.lineWidth=1.8;c.strokeStyle='#72f4d3'
        for(const m of this.cameras.values()){
          const p=project(m.point)
          c.strokeRect(p.x-5,p.y-4,10,8)
        }
      }else{
        if(a.mode?.id==='drawArrow'&&a.mode.origin)arrow(a.mode.origin,v.cursor)
        c.lineWidth=1.9*scale;c.strokeStyle='#65fad5'
        for(const [key,m] of this.forces){
          const u=g.get(key)
          if(!u||u.inside||u.team!==m.team||u.hp<=0||!g.visible(u,g.me))continue
          c.beginPath();c.ellipse(u.x,u.y,u.r+5,(u.r+5)*.57,0,0,Math.PI*2);c.stroke()
        }
      }
      c.restore()
    }
  }
  K.WarTable=WarTable
})(globalThis.KF)
