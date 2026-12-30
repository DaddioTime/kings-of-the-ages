'use strict'
// A spoken call belongs to a seat, not a realm. Two players can control the
// same realm in the campaign. All private messages stay outside the replay.
;((K)=>{
  const codes=Object.keys(K.mapSignals)
  const pictures=['swords','tower','healer0','flag','gold','treaty','knight0','bridge']
  const caption=code=>K.t(K.mapSignals[code])
  class TeamSignals{
    constructor(net){
      this.net=net;this.app=net.app;this.round=0
      const root=net.chat.root
      this.el=document.createElement('div')
      this.el.id='teamSignals'
      this.el.innerHTML='<button type="button" id="signalToggle" class="btn" aria-controls="signalChoices"></button>'+
        '<div id="signalChoices" hidden role="group"></div><div id="signalInbox" hidden aria-live="polite"></div>'
      root.prepend(this.el)
      this.toggle=K.$('signalToggle');this.choices=K.$('signalChoices');this.inbox=K.$('signalInbox')
      this.table=new K.WarTable(this)
      this.toggle.onclick=()=>{
        this.toggle.blur()
        if(this.app.mode?.id==='signal'){this.app.cancel();this.app.refresh()}
        else this.app.dispatch('signal')
      }
      this.choices.onclick=e=>{
        const b=e.target.closest('[data-call]')
        if(b)this.pick(b.dataset.call)
        else this.table.press(e.target.closest('[data-table]')?.dataset.table)
      }
      this.localize()
    }
    reset(){
      this.table.reset()
      clearTimeout(this.timer);this.round++
      this.last=null;this.inbox.hidden=true;this.el.hidden=true;this.dismiss()
    }
    localize(){
      this.key=K.getKey(this.app,'global','signal','J')
      this.toggle.innerHTML=K.icon('locate')+'<span>'+K.t('Kartensignal')+'</span> <kbd>'+this.key+'</kbd>'
      this.toggle.title=K.t('Kartensignal im Team')+' · '+this.key
      this.toggle.setAttribute('aria-label',this.toggle.title)
      this.choices.setAttribute('aria-label',K.t('Kartensignal im Team'))
      this.choices.innerHTML='<p>'+K.t('Signal wählen, dann auf die Karte klicken.')+'</p>'+
        codes.map((type,i)=>'<button type="button" data-call="'+type+'">'+K.img(pictures[i])+'<span>'+caption(type)+'</span><kbd>'+(i+1)+'</kbd></button>').join('')
      this.table.controls()
      if(this.last)this.showMessage()
    }
    hasTeam(){
      const g=this.app.game,n=this.net
      return !n.waiting&&!n.watch&&!g.result&&!g.teams[g.me]?.out&&
        (K.sharedRealm(g)||g.humans.some(id=>id!==g.me&&g.allied(id,g.me)&&!g.teams[id].out))
    }
    update(){
      const hidden=!this.hasTeam()
      this.table.update(hidden)
      if(this.el.hidden!==hidden)this.el.hidden=hidden
      if(this.key!==K.getKey(this.app,'global','signal','J'))this.localize()
    }
    dismiss(){
      this.choices.hidden=true
      this.toggle.setAttribute('aria-expanded','false')
      this.type=null
    }
    open(){
      this.net.chat.open(false)
      this.app.modeFor('signal')
      this.type='signalRally'
      this.table.controls()
      this.choices.hidden=false
      this.toggle.setAttribute('aria-expanded','true')
      for(const b of this.choices.querySelectorAll('[data-call]'))b.setAttribute('aria-pressed',String(b.dataset.call===this.type))
    }
    pick(code){
      if(this.app.mode?.id!=='signal'||!Object.hasOwn(K.mapSignals,code))return
      this.type=code
      this.choices.hidden=true;this.toggle.setAttribute('aria-expanded','false')
      document.activeElement?.blur()
      this.app.sound.sfx('select')
      this.app.refresh()
    }
    number(n){
      if(this.app.mode?.id!=='signal'||!codes[n-1])return false
      this.pick(codes[n-1])
      return true
    }
    send(point){
      if(this.net.frozen)return this.app.warn(K.t('Verbindung unterbrochen.'))
      this.net.control('mapSignal',{type:this.type||'signalRally',point})
    }
    mark(m){
      this.app.view.effect({kind:'ping',team:m.team,...m.point,signal:m.type})
      this.app.view.lastMap=-1
    }
    focus(m){
      if(this.net.waiting||m.round!==this.round)return
      const v=this.app.view
      this.net.chat.open(false)
      v.zoom(Math.max(1,1.3*v.baseZoom/v.z))
      v.focus(m.point);this.mark(m)
    }
    receive(m){
      if(!this.hasTeam()||!Object.hasOwn(K.mapSignals,m.type))return
      this.mark(m)
      const a=this.app,mine=m.from===this.net.seat
      if(mine){
        a.sound.sfx('order')
        if(m.reply===this.last?.id&&m.reply!=null){
          this.last.answered=true;this.showMessage()
        }else a.hud.flash(K.t('Signal gesendet')+' · '+caption(m.type),'flag')
        return
      }
      a.sound.sfx('select')
      a.sound.speak(m.type,true,true)
      this.last=m
      // Keep the signal history, without retaining any old game state.
      m.round=this.round
      this.net.chat.add(m)
      this.showMessage()
      clearTimeout(this.timer)
      this.timer=setTimeout(()=>this.close(),30000)
    }
    close(){
      this.inbox.hidden=true;this.last=null
    }
    showMessage(){
      const m=this.last,g=this.app.game
      if(!m||this.round!==m.round)return this.close()
      const pic=K.img(pictures[codes.indexOf(m.type)])
      const ally=K.sharedRealm(g)?K.t('Dein Mitspieler'):g.realm(m.team)
      const canSend=m.type==='signalGold'&&!K.sharedRealm(g)&&g.has(g.me,'market')
      const acknowledge=m.type!=='signalReply'&&!m.answered
      this.inbox.style.setProperty('--ally',K.colors[m.team])
      this.inbox.innerHTML='<button data-jump title="'+K.t('Zum Signal springen')+'">'+pic+
        '<span><small>'+K.escapeText(ally)+' · '+K.fmt(m.clock)+'</small><strong>'+caption(m.type)+'</strong></span>'+K.icon('locate')+'</button>'+
        '<button data-dismiss aria-label="'+K.t('Signal ausblenden')+'">'+K.icon('cross')+'</button>'+
        (canSend&&!m.sent?'<button data-gift>'+K.img('gold')+K.phrase('100 Gold senden · Kosten {0}',100+g.rates(g.me).tariff)+'</button>':'')+
        (acknowledge?'<button data-answer title="'+K.t('Signal bestätigen')+'">'+K.icon('advance')+caption('signalReply')+'</button>':'')+
        (m.answered?'<small>'+K.t('Antwort gesendet')+'</small>':'')
      this.inbox.hidden=false
      this.inbox.querySelector('[data-jump]').onclick=()=>this.focus(m)
      this.inbox.querySelector('[data-dismiss]').onclick=()=>this.close()
      if(acknowledge)this.inbox.querySelector('[data-answer]').onclick=()=>{
        if(!this.net.frozen)this.net.control('mapSignal',{type:'signalReply',reply:m.id})
      }
      const gift=this.inbox.querySelector('[data-gift]')
      if(gift)gift.onclick=()=>{
        if(m.sent||this.round!==m.round)return
        const r=this.app.issue('tribute',{target:m.team,type:'gold'})
        if(r.error)return this.app.warn(r.error,'gold')
        m.sent=true;this.showMessage()
      }
    }
  }
  K.TeamSignals=TeamSignals
})(globalThis.KF)
