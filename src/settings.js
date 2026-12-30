'use strict'
// Only the host's tempo belongs to the shared game. All other preferences
// live on this device, outside snapshots, replay data and network commands.
;((K)=>{
  const {$,icon,img,t,storage,menus}=K
  const tabs=K.labels({game:'Spiel',graphics:'Grafik',sound:'Ton &amp; Sprache',keys:'Tasten'})
  const glyphs={game:'rallyFlag',graphics:'monitor',sound:'sound',keys:'keys'}
  const hint=(label,extra)=>'<span>'+label+(extra?'<small>'+extra+'</small>':'')+'</span>'
  const note=(message,glyph='lock')=>'<div class="settingNote">'+icon(glyph)+'<span>'+message+'</span></div>'
  const select=(id,label,entries,value,extra='',disabled=false)=>
    '<label class="settingRow">'+hint(label,extra)+'<select aria-label="'+label+'" data-setting="'+id+'"'+(disabled?' disabled':'')+'>'+
      K.optionTags(entries,value)+'</select></label>'
  const toggle=(id,label,pressed,extra='')=>'<button type="button" class="settingRow switch" data-toggle="'+id+
    '" aria-pressed="'+!!pressed+'">'+hint(label,extra)+'<i aria-hidden="true">'+icon('check')+'</i></button>'
  const soundButton=(id,name,enabled)=>'<button type="button" data-do="'+id+'" aria-label="'+name+
    '" class="channel" aria-pressed="'+!!enabled+'">'+icon(enabled?'sound':'mute')+'<span>'+name+'</span></button>'
  const slider=(id,label,value,before='',range='min="0" max="100"')=>{
    const level=id==='speechVolume'?'voiceLevel':id==='musicVolume'?'musicLevel':id+'Level'
    return '<div class="settingRow valueRow">'+(before||'<label for="'+id+'">'+label+'</label>')+
      '<input aria-label="'+label+'" id="'+id+'" type="range" '+range+' value="'+value+'">'+
      '<output id="'+level+'" for="'+id+'">'+K.percent(value)+'</output></div>'
  }
  function game(app){
    const {net,opening,view}=app,guest=net&&net.seat!==0
    return select('pace',t('Spieltempo'),K.speedChoices(),app.speed,
      guest?t('Vom Gastgeber festgelegt'):net?t('Für alle im Raum'):opening?t('Für neue Partien'):
      app.game.settings.autoPace?t('Tempo je Zeitalter · F4 gilt bis zum nächsten Aufstieg.'):t('Für diese Partie'),guest)+
      select('boxFilter',t('Auswahlrahmen'),K.selectionFilters,app.filter,t('Welche Einheiten du mit der Maus umrahmst.'))+
      select('rangeMode',t('Reichweite'),K.rangeModes,view.ranges,t('Wessen Reichweite auf der Karte erscheint.'))+
      toggle('pinAttacks',t('Angriffsmeldungen anheften'),app.pinAttacks,t('Ein Klick führt zum angegriffenen Ort.'))+
      (opening?note(t('Siegziel, Friedenszeit und Startvorräte legst du vor der Partie fest.')):
        menus.action('matchRules',t('Spielregeln'),'book','showRules'))
  }
  function graphics(app){
    const v=app.view
    return select('details',t('Grafik'),K.detailLevels,v.detail,t('Für grosse Schlachten eignet sich «Automatisch».'))+
      slider('textSize',t('Schrift im Spiel'),app.textSize,'','min="90" max="130" step="10"')+
      '<div class="settingPair">'+toggle('contrast',t('Hoher Kontrast'),app.contrast)+toggle('reduceEffects',t('Weniger Bewegung'),v.reduceEffects)+'</div>'+
      '<div id="printSample">'+img('villager0')+'<span>'+t('Drei Siedler ohne Auftrag')+'</span><kbd>.</kbd></div>'+
      '<div class="settingPair graphLinks">'+menus.action('details',t('Grafik und Bewegung'),'landscape')+
      (document.fullscreenEnabled?menus.action('full',document.fullscreenElement?t('Fenster'):t('Vollbild'),'full'):'')+'</div>'
  }
  function sound(app){
    const s=app.sound
    const mix=(id,label,channel)=>slider(id,label,Math.round(s[id]*100),soundButton(channel,label,s[channel==='sound'?'on':channel]))
    return K.language.controls()+
      mix('volume',t('Gesamt'),'sound')+mix('musicVolume',t('Musik'),'music')+
      slider('speechVolume',t('Stimmen'),Math.round(s.speechVolume*100))+
      '<details id="soundMore"'+(app.hud.soundMore?' open':'')+'><summary>'+t('Weitere Tonoptionen')+'</summary>'+
      '<div class="soundToggles">'+[['voices',t('Siedler',true)],['reports',t('Meldungen')],['ambience',t('Umgebung')]].map(([id,label])=>
        soundButton(id,label,s[id])).join('')+'</div>'+
      '<label class="settingRow">'+hint(t('Musikstück abspielen'))+'<select id="trackPicker">'+
      '<option value="-1"'+(s.musicChoice===-1?' selected':'')+'>'+t('Nach Volk')+'</option>'+
      K.tracks.map((track,i)=>'<option value="'+i+'"'+(s.musicChoice===i?' selected':'')+'>'+t(track.name)+'</option>').join('')+
      '</select></label></details>'+
      '<div class="settingNote" id="mutedHint" role="status"></div>'
  }
  const sections={game,graphics,sound,keys:app=>K.keyEditor(app)}
  function initialize(app){
    const x=Number(storage.get('textSize'))
    app.textSize=[90,100,110,120,130].includes(x)?x:100
    app.pinAttacks=storage.get('pinAttacks')!=='off'
    app.contrast=storage.get('contrast')==='on'
    applyAppearance(app)
  }
  function applyAppearance(app){
    const root=document.documentElement
    root.style.setProperty('--reading',String(app.textSize/100))
    root.classList.toggle('highContrast',app.contrast)
    root.classList.toggle('reduceEffects',app.view.reduceEffects)
  }
  function detail(app,key){
    if(!Object.hasOwn(K.detailLevels,key))return
    const v=app.view
    v.detail=key;storage.set('details',key)
    v.quality.reset(app.game.units.length)
    v.lastMap=-1
    K.dawn.preferences()
  }
  function switchValue(app,key,on){
    if(key==='reduceEffects'){
      app.view.reduceEffects=on
      app.view.quality.reset(app.game.units.length)
    }else app[key]=on
    storage.set(key,on?'on':'off')
    if(key==='pinAttacks')app.hud.battles.update()
    else{
      applyAppearance(app)
      if(key==='reduceEffects')K.dawn.preferences()
    }
  }
  function choice(app,key,value){
    if(key==='pace')return app.setSpeed(Number(value))
    if(key==='details')return detail(app,value)
    if(key==='rangeMode')app.view.ranges=value
    if(key==='boxFilter')app.filter=value
    storage.set(key,value)
    app.view.lastMap=-1
  }
  function reset(app){
    const {hud,net,sound:s}=app
    switch(hud.settingTab){
      case 'game':
        choice(app,'boxFilter','all');choice(app,'rangeMode','auto')
        switchValue(app,'pinAttacks',true)
        if(!net)app.setSpeed(K.normalSpeed)
        break
      case 'graphics':
        detail(app,'auto');switchValue(app,'contrast',false);switchValue(app,'reduceEffects',false)
        app.textSize=100;storage.remove('textSize');applyAppearance(app)
        break
      case 'sound':
        s.pauseTrack?.();s.previewMusic=false;s.index=null;s.position=0
        s.set(K.soundDefaults)
        break
      case 'keys':app.execute('resetKeys');return
    }
    hud.show('settings')
    $('settingReset').focus({preventScroll:true})
  }
  function render(app){
    const {hud}=app,key=hud.settingTab||'game'
    const navigation=Object.keys(tabs).map(k=>'<button type="button" id="pref-'+k+'" data-section="'+k+
      '" role="tab" aria-controls="settingsBody" tabindex="'+(key===k?0:-1)+'" aria-selected="'+(key===k)+'">'+icon(glyphs[k])+
      '<span>'+tabs[k]+'</span></button>').join('')
    const destination=app.opening?t('Zum Startbildschirm'):hud.trail?.at(-1)?.page==='helpMenu'?t('Zurück'):t('Zum Spielmenü')
    return '<i></i><header class="settingsHead">'+menus.back()+'<h1 id="dialogTitle">'+t('Einstellungen')+'</h1>'+
      menus.status(app)+menus.dismiss()+'</header>'+
      '<div class="prefTabs" role="tablist" aria-label="'+t('Einstellungen')+'">'+navigation+'</div>'+
      '<div id="settingsBody" tabindex="0" role="tabpanel" data-options="'+key+'" aria-labelledby="pref-'+key+'">'+sections[key](app)+'</div>'+
      '<footer class="settingsFoot"><button type="button" id="settingReset"'+(key==='keys'?' data-do="resetKeys"':'')+'>'+icon('reset')+
      '<span>'+(key==='sound'?t('Ton zurücksetzen'):key==='keys'?t('Vorlage wiederherstellen'):
        key==='game'&&app.net?t('Lokale Optionen zurücksetzen'):t('Diesen Reiter zurücksetzen'))+'</span></button>'+
      menus.action('resume',destination,'','primary')+'</footer>'
  }
  // Update live controls without replacing the focused button or interrupting a drag.
  function sync(app){
    const {sound:s}=app,body=$('settingsBody')
    if(!body)return
    for(const b of body.querySelectorAll('.channel')){
      const key=b.dataset.do,on=!!s[key==='sound'?'on':key]
      b.setAttribute('aria-pressed',String(on))
      b.title=on?t('Stummschalten'):t('Einschalten')
      b.firstElementChild.outerHTML=icon(on?'sound':'mute')
    }
    for(const b of body.querySelectorAll('[data-toggle]')){
      const key=b.dataset.toggle
      b.setAttribute('aria-pressed',String(key==='reduceEffects'?app.view.reduceEffects:app[key]))
    }
    for(const input of body.querySelectorAll('input[type=range]')){
      const percent=K.percent(+input.value)
      input.nextElementSibling.value=percent
      input.setAttribute('aria-valuetext',percent)
    }
    const msg=$('mutedHint')
    if(msg){
      msg.textContent=!s.on||!s.volume?t('Ton aus'):!s.speechVolume||!s.voices&&!s.reports?t('Stimmen sind ausgeschaltet.'):''
      msg.hidden=!msg.textContent
    }
    const full=body.querySelector('[data-do=full] span:last-child')
    if(full)full.textContent=document.fullscreenElement?t('Fenster'):t('Vollbild')
  }
  function bind(app){
    const hud=app.hud,body=$('settingsBody'),bar=$('dialog').querySelector('.prefTabs')
    const controls=Array.from(bar.children)
    function open(button){
      hud.settingTab=button.dataset.section
      hud.show('settings')
      $(button.id).focus({preventScroll:true})
    }
    for(const button of controls)button.onclick=()=>open(button)
    bar.onkeydown=e=>{
      const i=controls.indexOf(e.target)
      if(i<0)return
      const next={ArrowLeft:(i+3)%4,ArrowRight:(i+1)%4,Home:0,End:3}[e.key]
      if(next!=null){e.preventDefault();open(controls[next])}
    }
    if(hud.settingTab==='keys'){K.bindEditor(app);return}
    $('settingReset').onclick=()=>reset(app)
    for(const field of body.querySelectorAll('[data-setting]'))field.onchange=()=>choice(app,field.dataset.setting,field.value)
    for(const b of body.querySelectorAll('[data-toggle]'))b.onclick=()=>{
      switchValue(app,b.dataset.toggle,b.getAttribute('aria-pressed')!=='true')
      sync(app)
    }
    for(const field of body.querySelectorAll('input[type=range]'))field.oninput=()=>{
      if(field.id==='textSize'){
        app.textSize=+field.value;storage.set('textSize',field.value)
        applyAppearance(app)
      }else{
        if(field.id==='musicVolume')app.sound.previewMusic=true
        app.sound.set({[field.id]:field.value/100})
      }
      sync(app)
    }
    if($('soundMore'))$('soundMore').ontoggle=e=>{hud.soundMore=e.currentTarget.open}
    if($('trackPicker'))$('trackPicker').onchange=e=>{app.sound.selectTrack(e.target.value);sync(app)}
    sync(app)
  }
  K.settings={initialize,render,bind,sync,detail}
})(globalThis.KF)
