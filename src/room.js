'use strict'
;((K)=>{
  // The standalone file never connects. A LAN invitation uses a private
  // fragment. Only a paired web deployment can join by account instead.
  const {$,modes,maps,levels,colors,houses}=K
  const btn=(id,text,on=false)=>'<button data-do="net:'+id+'" class="btn '+(on?'selected':'')+'">'+text+'</button>'
  // A setup is local to the host browser. No room key, invite, identity,
  // recorded orders, save or chat history ever enters this preference.
  const lineupKey='lastPairSetup'
  const normalizeLineup=o=>{
    if(!o||typeof o!=='object'||o.coop!=null||!Object.hasOwn(modes,o.mode)||!Object.hasOwn(maps,o.map)||
       !Object.hasOwn(levels,o.difficulty)||!K.validSides(o.sides,modes[o.mode].sides.length)||!Number.isSafeInteger(o.seed))return null
    const {mode,map,difficulty,seed}=o,maxAge=o.maxAge===4?4:5
    const settings=K.setupOptions({...o,maxAge,procedural:true},mode)
    return {...settings,mode,map,difficulty,maxAge,seed:seed>>>0,shared:!!o.shared,coop:null,fog:o.fog!==false,
      pace:K.speeds.includes(o.pace)?o.pace:K.normalSpeed,relicTotal:settings.relicTotal||0}
  }
  const priorLineup=()=>{
    try{return normalizeLineup(JSON.parse(K.storage.get(lineupKey)))}catch{return null}
  }
  class Room{
    constructor(app,key){
      this.app=app;this.key=key;this.seq=0;this.tail=Promise.resolve()
      this.frozen=true;this.waiting=true;this.paired=!!K.web?.inRoom
      app.net=this
      this.join()
    }
    async post(data){
      const res=await fetch('input',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,token:this.token})})
      const reply=await res.json()
      if(reply.error)throw Error(reply.message?K.format(reply.message):K.t(reply.error))
      if(!res.ok)throw Error(K.t('Spielraum nicht erreichbar.'))
      return reply
    }
    async join(){
      this.screen(K.t('Verbindung zum Spielraum …'),false)
      try{
        if(!this.paired)try{this.token=sessionStorage.getItem('room.'+this.key)}catch{}
        const changes=this.paired&&!this.fullOnly?1:undefined
        const {token,watch,ruleset}=await this.post({kind:'join',key:this.key,ruleset:K.ruleset,changes,patchSight:changes,motion:changes})
        if(ruleset!==K.ruleset)throw Error(K.t('Spiel und Raum haben verschiedene Versionen. Aktualisiere das Browserfenster.'))
        this.token=token;this.watch=!!watch
        if(!this.paired)try{sessionStorage.setItem('room.'+this.key,token)}catch{}
        this.stream=new EventSource('events/'+token)
        this.stream.onmessage=e=>this.message(JSON.parse(e.data))
        this.stream.onerror=()=>{
          this.frozen=true
          if(this.paired&&this.stream.readyState===EventSource.CLOSED){
            this.screen(K.t('Die Sitzung ist abgelaufen. Öffne den Spielraum erneut, um deinen Platz zu übernehmen.'))
          }else this.screen(K.t('Verbindung unterbrochen. Die Verbindung wird wiederhergestellt …'))
        }
      }catch(e){this.screen(e.message)}
    }
    screen(text,retry=true){
      this.app.hud.page='room'
      this.app.hud.showBackdrop(this.app.game===this.app.lobby)
      $('dialog').className='panel'
      $('dialog').innerHTML=('<h1 id="dialogTitle">'+K.t('Spielraum')+'</h1><p class="center"></p>')
      $('dialog').querySelector('p').textContent=K.t(text)
      if(this.paired&&retry&&(!this.stream||this.stream.readyState===EventSource.CLOSED)){
        const row=document.createElement('div')
        row.className='row'
        row.innerHTML=('<a class="btn" href="./">'+K.t('Einzelspieler')+'</a><a class="btn selected" href="raum/">'+K.t('Spielraum öffnen')+'</a>')
        $('dialog').append(row)
      }
    }
    control(kind,value,cmd){
      if(this.frozen||this.watch)return
      if((kind==='speed'||kind==='pause')&&this.seat!==0){
        this.app.warn(K.t('Nur der Gastgeber kann die Zeit steuern.'))
        return
      }
      const data={kind,value,cmd,seq:++this.seq}
      if(kind==='config'||kind==='chat')Object.assign(data,value)
      if(kind==='seat')data.seat=value
      this.tail=this.tail.then(()=>this.post(data)).catch(e=>{
        if(kind==='chat'){this.chat?.add({error:e.message});return}
        if(this.waiting&&this.last)this.lobby(this.last,e.message)
        else if(this.app.hud.page==='council'){
          this.app.hud.ack=e.message;this.app.hud.show('council')
        }else this.app.warn(e.message)
      })
    }
    order(cmd,field=false){
      // If a predicted order changed the grid, compare to the authoritative
      // world again, even when two concurrent orders share a revision number.
      if(['build','cancelSite','gate','reinforce','demolish','diplomacy','sealCut','protectTree'].includes(cmd.action))this.dirtyGrid=this.seq+1
      this.control('order',field&&this.shared?'field':null,cmd)
    }
    async download(what){
      try{
        await this.tail
        const {archive}=await this.post({kind:what})
        K.downloadJSON(what==='save'?K.t('Netzwerk'):K.t('Wiederholung'),archive)
        const output=$('roomExport')
        if(output)output.textContent=what==='save'?K.t('Spielstand erstellt. Zum Fortsetzen in einem neuen Spielraum laden.'):K.t('Wiederholung erstellt.')
      }catch(e){const output=$('roomExport');if(output)output.textContent=e.message}
    }
    async restore(input){
      try{
        const archive=await K.loadJSON(input)
        if(archive?.format!=='kronenfurt.room')throw Error(K.t('Wähle eine Netzwerkdatei für Kings of the Ages.'))
        const res=await fetch('restore',{method:'POST',headers:{'Content-Type':'application/json','X-Kronenfurt':this.token},body:JSON.stringify(archive)})
        const result=await res.json()
        if(!res.ok||result.error)throw Error(K.t(result.error)||K.t('Der Spielstand konnte nicht geladen werden.'))
      }catch(e){this.lobby(this.last,e.message)}
    }
    focusLesson(){
      const a=this.app,{game:g,view:v}=a
      if(g.settings.shared){
        const lead=this.seat===0
        const group=g.people(g.me).filter(u=>lead?u.type==='villager':!K.units[u.type].civil)
        a.select(group,{quiet:true})
        const gate=g.breaches()[0]
        if(gate)v.focus(gate)
        a.refresh()
        a.hud.flash(lead?K.t('Klicke auf die offene Mauer und bestätige den Torbau. Mit P geht es weiter.'):
          K.t('Deine Truppe ist ausgewählt. Erkunde die Brücke und sichere die Ruinen nach dem Frieden.'),lead?'wall':'swords')
        return
      }
      const soldiers=(g.teams[g.me].muster?.links||[]).map(id=>g.get(id)).filter(u=>u&&u.team===g.me)
      if(!soldiers.length)return
      this.app.select(soldiers,{quiet:true})
      const [north,south]=g.terrain.bridges.slice(1,3)
      const span=south-north
      const zoom=Math.min((v.w-100)/1380,(v.h-Math.min(350,v.h*.37))/(span+365),1.18)
      v.z=K.clamp(zoom,v.minZoom,v.maxZoom)
      v.zoomFactor=v.z/v.baseZoom
      v.pan((g.terrain.riverX(north)+g.terrain.riverX(south))*.5-58,(north+south)*.5+56/v.z)
      this.app.hud.flash(this.seat===0?K.t('T drücken, roten Turm am Ostufer wählen und «Gemeinsame Ankunft» aktivieren.'):
        K.t('Warte auf Blau. Bestätige mit «Mitziehen» und wähle die südliche Brücke als Wegpunkt.'),'swords')
    }
    activate(command){
      const [what,key]=command.split(':')
      const config=this.last?.config
      if(what==='save'||what==='record')this.download(what)
      if(what==='restore')$('roomImport')?.click()
      if(what==='ready'||what==='discard'||what==='recover')this.control(what)
      if(this.paired&&this.seat===0){
        if(what==='reset')this.app.hud.show('resetPair')
        if(what==='confirmReset')this.control('resetPair')
      }
      if(what==='rematch')this.control('rematch',key)
      if(what==='prepared')this.control('prepared',this.last.revision)
      if(what==='lineup'&&this.paired&&this.seat===0&&this.waiting&&!this.last?.resume&&this.last?.config?.coop==null){
        const saved=priorLineup()
        if(saved)this.control('config',saved)
      }
      if(what==='start')this.control('start')
      if(what==='seat')this.control('seat',Number(key))
      if(['mode','map','difficulty'].includes(what))this.control('config',{[what]:key})
      if(what==='fog')this.control('config',{fog:!config.fog})
      if(what==='age')this.control('config',{maxAge:config.maxAge===5?4:5})
      if(what==='copy'){
        const field=$(key==='watch'?'watchInvite':key==='code'?'passcode':'invite')
        field.focus();field.select()
        if(navigator.clipboard?.writeText){
          navigator.clipboard.writeText(field.value).then(()=>this.lobby(this.last,K.t('Einladung kopiert.'))).catch(()=>field.select())
        }else{
          try{if(document.execCommand('copy'))this.lobby(this.last,K.t('Einladung kopiert.'))}catch{}
        }
      }
    }
    lobby(data,note=''){
      const {config,seat,occupied,invite,resume,recovery}=data
      const backup=recovery?.info
      const recover=backup?'<div class="row roomRecovery">'+btn('recover',K.phrase('Raumsicherung laden · {0} · {1}',K.maps[backup.map]?.name||K.gameTitle,K.fmt(backup.tick*K.STEP)))+'</div>':''
      const incomplete=recovery?.failed?'<p class="tiny center">'+(backup?K.t('Die letzte Sicherung ist beschädigt. Eine ältere ist verfügbar.'):K.t('Die Raumsicherung konnte nicht geladen werden.'))+'</p>':''
      const panel=$('dialog')
      // Room updates redraw both columns, including on a local language
      // change. Keep each scrolling list in place when the tab survives.
      const previous=this.app.hud.page==='room'?panel.scrollTop:0
      const settings=panel.querySelector('.roomSettings')
      const optionsTop=settings?.scrollTop||0,partyTop=panel.querySelector('.roomParty')?.scrollTop||0
      if(!settings)panel.dataset.setupTab='match'
      const openTickets=$('tickets')?.open
      const chapter=K.chapters[config.coop],shared=config.shared===true
      this.shared=shared||!!chapter
      this.last=data;this.waiting=true
      this.chat??=new K.RoomChat(this)
      this.chat.set(occupied.map(x=>x==='human'))
      const host=seat===0
      const waiting=(this.paired||shared||!!chapter)&&occupied.filter(v=>v==='human').length<2
      const together=chapter||config.sides[0]===config.sides[occupied.findIndex((v,i)=>i>0&&v==='human')]
      const status=waiting?(host?K.t('Warte auf deinen Mitspieler.'):K.t('Warte auf den Gastgeber.')):
        this.shared?K.t('Ihr führt ein Reich gemeinsam.'):together&&occupied.length===4&&new Set(config.sides).size===2&&config.sides.filter(s=>s===config.sides[0]).length===2?K.t('Ihr spielt zusammen gegen zwei Computerreiche.'):
        together?K.t('Ihr spielt im selben Team.'):occupied.length===2?K.t('Ihr spielt gegeneinander.'):K.t('Ihr spielt in verschiedenen Teams.')
      const ready=resume&&resume.places.every(id=>resume.confirmed[id])
      const preset=K.clone(config)
      const label=i=>this.shared?(i?K.t('Mitspieler'):K.t('Gastgeber'))+' '+K.t('· Gemeinsam'):(config.hiddenNations?K.t('Verdeckt'):K.nations[config.civilizations[i]]?.name||houses[i])+' · '+K.colorNames[i]
      const details=chapter?K.t('Gemeinsame Chronik ·')+' '+chapter.title+' '+K.t('· Ihr führt zusammen ein Reich.'):maps[config.map].name+' · '+config.seed+' · '+levels[config.difficulty].name+' · '+K.victoryRules[config.victory].name+' · '+K.phrase('{0} Zeitalter · {1} Plätze · {2} zu Beginn · Nebel {3}',config.maxAge,config.limit,config.housing||5,config.fog?K.t('an'):K.t('aus'))+' · '+K.speedLabel(K.eraRate(config,config.startAge,config.pace))+(config.autoPace?' '+K.t('· nach Zeitalter'):'')
      const gateLesson=!!(resume?.practice&&shared)
      const drillTitle=gateLesson?K.t('Übung · Die Torlücke'):K.t('Übung · Brückenschlag')
      const hint=gateLesson?K.t('Bestätigt beide eure Plätze. Gemeinsam baut ihr das Tor wieder auf und erobert die drei Ruinen.'):resume?.practice?K.t('Bestätigt beide eure Plätze. Blau und Grün greifen von zwei Brücken aus an. Verstärkung ist aktiv.'):resume?(seat<0?K.t('Wähle deinen bisherigen Platz und bestätige ihn.'):K.t('Jede Person bestätigt ihren bisherigen Platz. Die Partie wird pausiert geladen.')):
        this.paired||shared?(host?K.t('Du bist Gastgeber.')+' ':K.t('Du bist Mitspieler.')+' ')+status+(!host&&!waiting?' '+K.t('Der Gastgeber startet die Partie.'):''):
        host?K.t('Du bist Gastgeber. Teile die Einladung nur mit deinen Mitspielern.'):K.t('Du spielst auf Platz')+' '+(seat+1)+K.t('. Du kannst den Platz wechseln. Der Gastgeber startet die Partie.')
      this.app.hud.page='room'
      this.app.hud.showBackdrop(this.app.game===this.app.lobby)
      const setup=host&&!resume&&!chapter
      const previousMatch=this.paired&&setup&&priorLineup()
      panel.className='panel wide lobby'+(setup?' roomSetup':'')
      panel.innerHTML='<i></i>'+(setup?'<div class="roomParty">':'')+'<h1 id="dialogTitle">'+(resume?.practice?drillTitle:resume?K.t('Partie fortsetzen ·')+' '+K.fmt(resume.tick*K.STEP):this.paired?K.t('Gemeinsam spielen'):K.t('Kings of the Ages · Netzwerk'))+'</h1>'+
        K.language.controls()+'<p class="tiny center">'+hint+'</p>'+
        (host?'<div class="row invite"><input id="invite" readonly aria-label="'+K.t('Einladungslink')+'">'+btn('copy',K.t('Einladung kopieren'),true)+'</div>':'')+
        (host&&!this.paired?'<details id="tickets" '+(openTickets?'open':'')+'><summary>'+K.t('Raumcode und Zuschauer ·')+' '+(config.delay?config.delay+' '+K.t('s versetzt'):'live')+'</summary>'+
          '<div class="row invite"><label for="passcode">'+K.t('Raumcode')+'</label><input id="passcode" readonly>'+btn('copy:code',K.t('Kopieren'))+'</div>'+
          '<p class="tiny center">'+K.t('Zum Beitreten den Code zusammen mit der Raumadresse teilen. Zuschauer sehen die gesamte Karte ohne Chat.')+'</p>'+
          '<div class="row invite"><input id="watchInvite" readonly aria-label="'+K.t('Zuschauerlink')+'">'+btn('copy:watch',K.t('Zuschauerlink kopieren'))+'</div>'+
          '<label class="roomSelect">'+K.t('Verzögerung')+'<select id="roomDelay" '+(resume?'disabled':'')+'>'+[0,15,30,60,120].map(n=>'<option value="'+n+'" '+(n===config.delay?'selected':'')+'>'+(n?n+' '+K.t('Sekunden'):'Live')+'</option>').join('')+'</select></label></details>':'')+
        (host&&!resume?('<label class="roomSelect">'+K.t('Spielart')+'<select id="roomChapter"><option value="-1">'+K.t('Freie Partie')+'</option>')+
          '<option value="shared" '+(shared?'selected':'')+'>'+K.t('Gemeinsames Reich')+'</option>'+
          (data.canDrillGate?'<option value="gate">'+K.t('Übung · Die Torlücke')+'</option>':'')+
          (data.canPractise?'<option value="practice">'+drillTitle+'</option>':'')+
          K.chapters.map((c,i)=>'<option value="'+i+'" '+(c===chapter?'selected':'')+'>'+K.t('Koop ·')+' '+(i+1)+' · '+c.title+'</option>').join('')+'</select></label>':'')+
        (previousMatch?'<div class="row lastLineup">'+btn('lineup',K.t('Letzte Aufstellung')+' · '+maps[previousMatch.map].name+' · '+previousMatch.sides.length)+'</div>':'')+
        (shared?'<p class="sharedNote">'+K.t('Ihr steuert beide Blau. Vorräte, Gebäude und Truppen gehören euch gemeinsam. Die übrigen Reiche führt der Computer.')+'</p>':'')+
        (note?'<p class="tiny center" id="netNote"></p>':'')+
        '<div class="realmCards">'+occupied.map((status,i)=>{
          const canChoose=!this.paired&&!host&&(resume?status==='reserved':status==='ai')&&i>0
          const title=!resume&&data.prepared?.[i]?'✓ '+K.t('Bereit'):resume?.confirmed[i]?K.t('Bestätigt'):i===seat?K.t('Dein Platz'):status==='human'?(i===0?K.t('Gastgeber'):K.t('Mitspieler')):status==='absent'?K.t('Verbindung unterbrochen'):status==='reserved'?K.t('Reserviert'):status==='expected'?(host?K.t('Mitspieler erwartet'):K.t('Gastgeber erwartet')):canChoose?K.t('Platz übernehmen'):K.t('Computer')
          return '<button class="realm btn '+(i===seat?'selected':'')+'" '+(canChoose?'data-do="net:seat:'+i+'"':'disabled')+'>'+
            '<i style="background:'+colors[this.shared?0:i]+'"></i><span><b>'+label(i)+'</b><small>'+title+(chapter?' '+K.t('· Chronik'):shared?' · '+K.colorNames[0]:' · '+K.t('Team')+' '+(config.sides[i]+1))+'</small></span></button>'
        }).join('')+'</div>'+
        (resume?'<p class="tiny center">'+details+'</p><div class="row">'+
            (seat>=0?btn('ready',resume.confirmed[seat]?K.t('Bestätigung aufheben'):K.t('Platz bestätigen'),!resume.confirmed[seat]):'')+
            (host?'<button class="btn primary" data-do="net:start" '+(ready?'':'disabled')+'>'+(resume.practice?K.t('Übung starten'):K.t('Fortsetzen'))+'</button>':'')+'</div>'+
            (host&&(this.paired||occupied.filter(v=>['human','absent'].includes(v)).length===1)?'<div class="row">'+btn('discard',K.t('Zurück zur Spielauswahl'))+'</div>':''):
          host?incomplete+recover+'<div class="row roomGo">'+btn('restore',K.t('Spielstand laden'))+'<input type="file" id="roomImport" accept=".json,application/json" hidden>'+(waiting?'<button class="btn" data-do="net:start" disabled>'+K.t('Partie starten')+'</button>':btn('start',K.t('Partie starten'),true))+'</div>'+
            (chapter?'<p class="center">'+details+'</p><p>'+chapter.story+'</p>':'</div><div class="roomOptions">'+K.gameOptions(preset,config.mode,config.maxAge)+
            '<div class="row"><button type="button" class="btn" data-review>'+K.t('Partie prüfen')+'</button></div></div>'):chapter?'<p class="center">'+details+'</p><p>'+chapter.story+'</p>':
            '<p class="tiny center">'+details+'</p><p class="tiny center">'+K.ruleSummary(config)+' · '+K.phrase('{0} Min. Frieden · {1} Aufstieg · {2} Rohstoffe',config.peace,K.percent(config.ageCost),K.percent(config.abundance))+'</p><p class="tiny center">'+K.ages[config.startAge].name+' '+K.t('· Vorräte')+' '+K.opening[config.stocks].name+' · '+(config.open?K.t('Offene Teams'):K.t('Feste Teams'))+'</p>')
      if(!host&&!resume&&seat>0){
        const marked=data.prepared?.[seat]
        panel.insertAdjacentHTML('beforeend','<div class="row">'+btn('prepared',marked?'✓ '+K.t('Bereit · zurücknehmen'):K.t('Ich bin bereit'),marked)+'</div>')
      }
      if(this.paired)(setup?panel.querySelector('.roomParty'):panel).insertAdjacentHTML('beforeend',('<div class="row"><a class="btn" href="./">'+K.t('Zur Spielauswahl')+'</a></div>'))
      if(host){
        $('invite').value=invite
        if(!this.paired){
          $('watchInvite').value=data.watchInvite
          $('passcode').value=data.code
          $('roomDelay').onchange=e=>this.control('config',{delay:Number(e.target.value)})
        }
        if($('roomChapter'))$('roomChapter').onchange=e=>{
          if(e.target.value==='gate'){this.control('practice','gate');return}
          if(e.target.value==='practice'){this.control('practice');return}
          if(e.target.value==='shared'){this.control('config',{shared:true,coop:null});return}
          const n=Number(e.target.value)
          this.control('config',{shared:false,coop:n<0?null:n})
        }
        if(!resume){
          $('roomImport').onchange=e=>{if(e.target.files?.length)this.restore(e.target)}
          if(!chapter)K.bindOptions(panel,preset,(_,key)=>this.control('config',
            ['victory','relicMode'].includes(key)?{victory:preset.victory,relicMode:preset.relicMode}:{[key]:preset[key]}),
            (key,value)=>this.control('config',{[key]:value}))
        }
      }
      if(note)$('netNote').textContent=note
      panel.scrollTop=previous
      if(setup&&optionsTop)panel.querySelector('.roomSettings').scrollTop=optionsTop
      if(setup&&partyTop)panel.querySelector('.roomParty').scrollTop=partyTop
    }
    checkpointLabel(){
      const c=this.checkpoint
      return !c?'':c.failed?K.t('Die letzte Raumsicherung ist nicht verfügbar. Speichere die Partie als Datei.'):
        c.tick!=null?K.phrase('Letzte Raumsicherung · {0}',K.fmt(c.tick*K.STEP)):K.t('Automatische Raumsicherung alle 45 Sekunden')
    }
    // Rebuild complete, ordered lists for the normal state handler. The
    // baseline is kept separate because local orders predict changes to the
    // game (including nested queues) before the server confirms them.
    expandRoster(data){
      if(data.frame==null){this.roster=null;return true}
      const old=this.roster,next={number:data.frame}
      if(data.base!=null&&old?.number!==data.base)return false
      for(const name of ['units','structures','teams']){
        const rows=data[name],index=new Map()
        for(let i=0;i<rows.length;i++){
          const change=rows[i]
          let row=change
          if(typeof change==='number')row=old?.[name].get(change)
          else if(Array.isArray(change)){
            const motion=typeof change[1]==='number'
            const fields=change[motion?3:1],removed=change[motion?4:2]
            row=old?.[name].get(change[0])
            if(!row)return false
            if(motion){
              if(name!=='units'||!Number.isSafeInteger(change[1])||!Number.isSafeInteger(change[2]))return false
              if(change[1])row.x+=change[1]/2**46
              if(change[2])row.y+=change[2]/2**46
            }
            if(fields)Object.assign(row,fields)
            if(removed)for(const key of removed)delete row[key]
          }
          if(!row)return false
          index.set(row.id,row)
          rows[i]=row
        }
        next[name]=index
        data[name]=JSON.parse(JSON.stringify(rows))
      }
      this.roster=next
      return true
    }
    message(data){
      const a=this.app
      if(a.playback&&!this.watch){
        if(['lobby','start','replaced'].includes(data.kind))a.playback.exit()
        else if(data.kind==='state')return
      }
      if(data.kind==='lobby'||data.kind==='start')this.roster=null
      if(data.kind==='presence'&&this.paired){
        this.chat?.set(data.members)
        const name=this.seat===0?K.t('Dein Mitspieler'):K.t('Der Gastgeber')
        const status=data.online?(this.seat===0?' '+K.t('ist zurück. Mit P weiterspielen.'):' '+K.t('ist zurück.')):' '+K.t('ist offline. Die Partie pausiert.')
        a.hud.flash(name+status,'treaty')
        return
      }
      if(data.kind==='replaced'){
        this.stream.close();this.frozen=true
        this.screen(K.t('Du hast deinen Platz in einem anderen Tab übernommen.'))
        return
      }
      if(data.kind==='warTable'){this.signals?.table?.receive(data);return}
      if(data.kind==='mapSignal'){this.signals?.receive(data);return}
      if(data.kind==='chat'){this.chat?.add(data);return}
      this.frozen=false
      if(data.kind==='watch'){
        this.watch=true;this.seat=-2;this.waiting=true
        $('spectate')?.remove()
        this.screen(data.waiting?K.t('Zuschauerplatz bereit. Die Partie beginnt in Kürze.'):K.t('Zuschauerplatz ·')+' '+(data.delay?K.t('Die Übertragung beginnt in')+' '+data.delay+' '+K.t('Sekunden.'):K.t('Die Karte wird geladen.')))
        return
      }
      if(data.kind==='lobby'){
        this.signals?.reset()
        if(this.paired&&!this.waiting){this.chat?.open(false);a.restart(a.lobby)}
        this.seat=data.seat;this.lobby(data);return
      }
      if(data.kind==='start'){
        if(this.paired&&data.seat===0&&this.waiting&&this.last&&!this.last.resume&&!data.practice&&
           !data.watch&&!data.state?.mission&&data.state?.tick===0){
          const lineup=normalizeLineup(this.last.config)
          if(lineup)K.storage.set(lineupKey,JSON.stringify(lineup))
        }
        this.checkpoint=data.checkpoint
        if(a.playback&&data.watch)a.playback.exit()
        this.shared=!!(data.state?.mission||data.state?.settings?.shared)
        this.seat=data.watch?-2:data.seat;this.waiting=false;this.dirtyGrid=0
        this.history=data.watch?data.tape:null
        if(!data.watch){
          this.chat??=new K.RoomChat(this)
          this.chat.set(data.members||[])
          this.signals??=new K.TeamSignals(this)
          this.signals.reset()
          this.chat.open(false)
        }
        this.seq=Math.max(this.seq,data.seq||0)
        this.attackPlan=data.attackPlan||null
        const world=new K.Game({snapshot:data.state,me:data.player??data.seat})
        if(this.shared&&!data.watch)world.partnerOrders=new Set(data.partnerOrders)
        a.restart(world)
        a.speed=data.speed;a.paused=data.paused
        a.refresh()
        if(data.watch)K.attachSpectator(this,data.delay)
        if(a.game.result)a.hud.show('result')
        else if(data.practice&&!data.watch)this.focusLesson()
        else if(this.paired&&data.paused)a.hud.flash(this.seat===0?K.t('Partie pausiert. Mit P geht es weiter.'):K.t('Die Partie pausiert. Der Gastgeber kann sie fortsetzen.'),'treaty')
        else if(data.watch)a.hud.flash(K.t('Die gesamte Karte ist sichtbar.'),'flag')
        else if(a.game.mission&&!a.game.started)a.hud.show('mission')
        else a.hud.flash(K.t('Du spielst')+' '+a.game.realm(a.game.me)+' · '+K.colorNames[a.game.me]+'.','flag')
        return
      }
      if(data.kind!=='state'||this.waiting)return
      if(!this.expandRoster(data)){
        this.roster=null;this.frozen=true;this.fullOnly=true
        this.stream.close();this.join();return
      }
      if(data.checkpoint&&(data.checkpoint.tick!==this.checkpoint?.tick||data.checkpoint.failed!==this.checkpoint?.failed)){
        this.checkpoint=data.checkpoint
        if($('roomBackup'))$('roomBackup').textContent=this.checkpointLabel()
        if(data.checkpoint.failed&&this.seat===0)a.hud.flash(this.checkpointLabel(),'flag')
      }
      // Keep the delayed stream advancing behind a spectator's private
      // replay. Its commands cannot reach the shared simulation.
      const saved=this.watch&&a.playback?.saved
      const g=saved?saved.game:a.game
      if(this.shared&&!this.watch)g.partnerOrders=new Set(data.partnerOrders)
      if(this.history){
        const h=this.history
        if(data.moves){
          const overlap=h.orders.length-data.offset
          if(overlap<0){this.stream.close();this.join();return}
          for(let i=overlap;i<data.moves.length;i++)h.orders.push(data.moves[i])
        }
        h.end=data.tick;h.result=data.result;h.started=data.started
        const btn=$('rewindMatch')
        if(btn)btn.disabled=h.end<=h.initial.tick
      }
      for(const [id,amount,claimed,x,y,leader,flip,bred,sprout,germinated,fellAt,carvedAt,awareUntil] of data.nodes){
        let node=g.get(id)
        if(!node&&bred){
          node={kind:'node',type:'sheep',w:37,r:12,team:-1,id,bred:true}
          g.nodes.push(node);g.byId.set(id,node)
        }
        if(node){
          node.amount=amount;node.claimed=claimed
          if(x!=null)Object.assign(node,{x,y,leader,flip})
          if(awareUntil)node.awareUntil=awareUntil
          if(fellAt!=null){node.fellAt=fellAt;node.carvedAt=carvedAt||fellAt}
          else if(!claimed){delete node.fellAt;delete node.carvedAt}
          if(sprout!=null){node.sprout=sprout;node.germinated=germinated||undefined}
        }
      }
      const present=new Set()
      for(const o of [...data.units,...data.structures]){
        if(o.kind==='unit'){o.path=[];o.sites=o.sites||[]}
        present.add(o.id)
        g.byId.set(o.id,o)
      }
      for(const o of [...g.units,...g.structures])if(!present.has(o.id))g.byId.delete(o.id)
      const changed=JSON.stringify(g.relations)!==JSON.stringify(data.relations)
      for(const r of [...data.relics,...data.fish])g.byId.set(r.id,r)
      for(const k of ['tick','nextId','nextOrder','clock','teams','started','result','prices','relations','offers','relics','fish','timers','units','structures'])g[k]=data[k]
      if(data.mission)g.mission=data.mission
      if(data.rural&&g.valley){Object.assign(g.valley,data.rural);g.indexRoads()}
      const owner=saved||a
      owner.speed=data.speed;owner.paused=data.paused
      if(changed)g.vision?.connect()
      if(changed||this.dirtyGrid||g.nav.revision!==data.revision){
        g.nav.resources()
        g.nav.revision=data.revision
        if(data.seq>=this.dirtyGrid)this.dirtyGrid=0
      }
      if(g.sea)g.updateWater()
      if(data.vision)g.vision.apply(g.me,data.vision)
      this.attackPlan=data.attackPlan||null
      g.events=data.events.map(event=>{
        if(event.kind!=='notice')return event
        const scenario=g.scenario?.plan.events?.[event.scenarioEvent]
        const text=scenario?scenario.text||K.eventSummary(scenario):
          event.message?K.format(event.message):K.t(event.text)
        return {...event,text}
      })
      if(saved)return
      a.events()
      if(!a.hud.page)a.hud.update()
      if(g.result&&a.hud.page!=='result')a.hud.show('result')
      else if(a.hud.page)a.hud.syncDialog()
    }
  }
  K.joinRoom=app=>{
    if(K.web?.hasRoom){
      if(K.web.inRoom)new Room(app)
      return
    }
    const match=/^#(?:room|watch|code)=([a-f0-9]{40}|[a-f0-9]{18})$/.exec(location.hash)
    if(match&&/^https?:$/.test(location.protocol))new Room(app,match[1])
  }
})(globalThis.KF)
