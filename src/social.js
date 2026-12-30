'use strict'
;((K)=>{
  const {$}=K
  const person=(net,i)=>net.shared?(i?K.t('Mitspieler'):K.t('Gastgeber')):K.colorNames[i]+' '+K.t('· Platz')+' '+(i+1)
  const names=K.labels({all:'Alle',team:'Team'})
  function address(site,pass=''){
    let url
    try{url=new URL(site.trim())}catch{throw Error(K.t('Füge den vollständigen Einladungslink ein.'))}
    const local=/^(?:localhost|127\.0\.0\.1|(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3})$/.test(url.hostname)
    if((url.protocol!=='https:'&&!(url.protocol==='http:'&&local))||url.username||url.password||
      url.search||!/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(url.pathname))
      throw Error(K.t('Verwende eine HTTPS-Adresse oder im Heimnetz eine lokale HTTP-Adresse. Ein Projektpfad endet mit /.'))
    if(url.hash){
      if(!/^#(?:(?:room|watch)=[a-f0-9]{40}|code=[a-f0-9]{18})$/.test(url.hash))
        throw Error(K.t('Der Link ist unvollständig. Kopiere die ganze Einladung aus dem Spielraum.'))
      return url.href
    }
    const code=pass.replace(/[\s-]/g,'').toLowerCase()
    if(!/^[0-9a-f]{18}$/.test(code))throw Error(K.t('Dem Link fehlt die Einladung. Alternativ kannst du den Raumcode eingeben.'))
    url.hash='code='+code
    return url.href
  }
  K.roomAddress=address
  K.enterRoom=(manual=false)=>{
    try{
      const dest=manual?address($('roomAddress').value,$('roomCode').value):address($('roomLink').value)
      // Preserve the offline game and keep invitations out of game saves.
      const a=document.createElement('a')
      a.target='_blank';a.rel='noopener noreferrer';a.href=dest;a.click()
      $('joinError').textContent=K.t('Die Einladung öffnet sich in einem neuen Tab.')
    }catch(e){$('joinError').textContent=e.message}
  }
  K.joinForm=()=>('<div class="joinForm directLink"><label>'+K.t('Einladungslink')+'<input type="url" id="roomLink" spellcheck="false" autocomplete="off" placeholder="'+K.t('Link des Gastgebers einfügen')+'"></label>')+
    '<button class="btn primary" data-do="enterRoom">'+K.t('Beitreten')+'</button></div>'+
    '<details class="manualJoin"><summary>'+K.t('Mit Adresse und Raumcode beitreten')+'</summary>'+
    '<div class="joinForm"><label>'+K.t('Adresse des Gastgebers')+'<input type="url" id="roomAddress" autocomplete="off" placeholder="https://kota.example.org/"></label>'+
    '<label>'+K.t('Raumcode')+'<input id="roomCode" spellcheck="false" autocomplete="off" placeholder="xxxxxx-xxxxxx-xxxxxx" maxlength="26"></label>'+
    '<button class="btn" data-do="enterWithCode">'+K.t('Beitreten')+'</button></div></details><p class="tiny center" id="joinError" role="status"></p>'
  class RoomChat {
    constructor(net){
      this.net=net
      this.root=document.createElement('aside')
      this.root.id='whispers'
      this.root.innerHTML='<button class="btn" aria-expanded="false" aria-controls="chatWindow" id="chatToggle"></button>'+
        '<section id="chatWindow" hidden><div><label><span></span> <select id="chatTo"></select></label>'+
        '<button id="chatClose">Esc ×</button></div><ol role="log" aria-live="polite" id="chatLog"></ol>'+
        '<form><input id="chatText" type="text" autocomplete="off" maxlength="240">'+
        '<button class="btn" type="submit"></button></form></section>'
      document.body.append(this.root)
      this.toggle=$('chatToggle');this.box=$('chatWindow');this.text=$('chatText')
      this.unread=0
      this.messages=new WeakMap()
      this.localize()
      // The objective may grow by a line when several clocks run. Only
      // measure on a size change, never during a simulation tick.
      const place=()=>{
        if(this.net.waiting)return
        const edge=Math.max(...['council','objective'].map(id=>$(id).getBoundingClientRect().bottom))
        this.root.style.setProperty('--chat-top',Math.round(edge+8)+'px')
      }
      this.place=place
      this.observer=new ResizeObserver(place)
      for(const id of ['council','objective','game'])this.observer.observe($(id))
      this.toggle.onclick=()=>this.open(this.box.hidden)
      $('chatClose').onclick=()=>this.open(false)
      this.root.querySelector('form').onsubmit=e=>{
        e.preventDefault()
        const target=$('chatTo').value,body=this.text.value.trim()
        if(!body||net.frozen)return
        net.control('chat',{text:body,to:names[target]?target:Number(target)})
        this.text.value='';this.text.focus()
      }
      window.addEventListener('keydown',e=>{
        if(this.root.hidden||e.isComposing)return
        if(this.root.contains(e.target)&&e.key!=='Escape'&&!e.target.closest('#teamSignals')){e.stopPropagation();return}
        if(e.key==='Escape'&&!this.box.hidden){e.preventDefault();e.stopPropagation();this.open(false)}
        else if(e.key==='Enter'&&net.app.mode?.id!=='fields'&&!['BUTTON','SELECT','INPUT','TEXTAREA'].includes(e.target.tagName)&&!e.metaKey&&!e.ctrlKey){
          e.preventDefault();e.stopPropagation();this.open(true)
        }
      },true)
    }
    caption(){
      this.toggle.textContent=K.t('Chat')+' · '+(this.unread?this.unread+' '+K.t('neu'):K.t('Enter'))
    }
    localize(){
      this.caption()
      this.root.querySelector('label span').textContent=K.phrase('An {0}','').trim()
      $('chatTo').setAttribute('aria-label',K.t('Empfänger'))
      $('chatClose').setAttribute('aria-label',K.t('Schliessen'))
      $('chatLog').setAttribute('aria-label',K.t('Gespräch'))
      this.text.setAttribute('aria-label',K.t('Nachricht'))
      this.text.placeholder=K.t('Schreib eine Nachricht …')
      this.root.querySelector('form button').textContent=K.t('Senden')
      if(this.members)this.set(this.members)
      for(const li of $('chatLog').children){
        const m=this.messages.get(li)
        li.firstChild.textContent=this.author(m)
        if(m.kind==='mapSignal')li.lastChild.textContent=K.t(K.mapSignals[m.type])
      }
    }
    set(members){
      this.members=members
      const select=$('chatTo'),old=select.value
      this.root.hidden=this.net.seat<0
      this.root.classList.toggle('chatLobby',this.net.waiting)
      if(!this.net.waiting)requestAnimationFrame(this.place)
      select.replaceChildren(new Option(K.t('Alle'),'all'),new Option(K.t('Mein Team'),'team'))
      members.forEach((on,i)=>{if(on&&i!==this.net.seat)select.add(new Option(person(this.net,i),String(i)))})
      if(Array.from(select.options).some(o=>o.value===old))select.value=old
      else if(old)select.value='team'
    }
    open(on){
      if(on&&this.net.app.mode?.id==='signal'){this.net.app.cancel();this.net.app.refresh()}
      this.box.hidden=!on
      this.toggle.hidden=on;this.toggle.setAttribute('aria-expanded',String(on))
      this.net.app.keys.clear()
      if(on){
        this.unread=0;this.caption();this.text.focus()
        $('chatLog').scrollTop=$('chatLog').scrollHeight
      }else document.activeElement?.blur()
    }
    author(m){
      const receiver=m.kind==='mapSignal'?K.t('Kartensignal'):names[m.to]||(m.from===this.net.seat?K.phrase('An {0}',person(this.net,m.to)):K.t('Privat'))
      return m.error?K.t('Hinweis'):(m.clock!=null?K.fmt(m.clock)+' · ':'')+(m.from===this.net.seat?K.t('Du'):person(this.net,m.from))+' · '+receiver
    }
    add(m){
      const log=$('chatLog'),li=document.createElement('li'),author=document.createElement('strong')
      this.messages.set(li,m)
      author.textContent=this.author(m)
      const signal=m.kind==='mapSignal'
      const body=document.createElement(signal?'button':'span')
      if(signal){
        body.type='button'
        body.textContent=K.t(K.mapSignals[m.type])
        body.onclick=()=>this.net.signals?.focus(m)
      }else body.textContent=m.error||m.text
      li.append(author,body);log.append(li)
      if(log.childNodes.length>40)log.firstChild.remove()
      log.scrollTop=log.scrollHeight
      if(!signal&&this.box.hidden){this.unread++;this.caption()}
    }
  }
  K.RoomChat=RoomChat
  K.attachSpectator=(room,delay)=>{
    const g=room.app.game,bar=$('spectate')||document.createElement('aside')
    bar.id='spectate';bar.replaceChildren();room.spectatorDelay=delay
    const tag=document.createElement('span')
    tag.textContent=K.t('Zuschauer ·')+' '+(delay?delay+' '+K.t('s versetzt'):'live')
    const sel=document.createElement('select')
    sel.setAttribute('aria-label',K.t('Blick auf das Reich'))
    g.teams.forEach((_,i)=>sel.add(new Option(g.realm(i),String(i))))
    sel.value=String(g.me)
    sel.onchange=()=>{
      g.me=Number(sel.value)
      room.app.view.selected.clear();room.app.view.home();room.app.hud.reset();room.app.refresh()
    }
    const watch=document.createElement('button')
    watch.type='button';watch.id='rewindMatch';watch.textContent=K.t('Ab Beginn')
    watch.disabled=!room.history||room.history.end<=room.history.initial.tick
    watch.title=K.t('Die bisher übertragene Partie ab dem ersten Befehl anschauen')
    watch.onclick=()=>{
      if(room.app.playback||!room.history||room.waiting)return
      K.watch(room.app,{...room.history,orders:room.history.orders.slice()})
      if(room.app.playback){
        bar.hidden=true
        room.app.paused=false
      }
    }
    bar.append(tag,sel,watch);document.body.append(bar)
  }
})(globalThis.KF)
