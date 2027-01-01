'use strict'
// Navigation belongs to the local player. A dialog freezes the solo
// simulation without changing the manual pause flag or any room command.
;((K)=>{
  const {$,t,icon,img}=K
  const action=(id,text,glyph='',cls='')=>'<button type="button" data-do="'+id+'" class="btn '+cls+'">'+(glyph?icon(glyph):'')+'<span>'+text+'</span></button>'
  const more=(id,text,glyph)=>action(id,text,glyph,'menuLink').replace('</button>',icon('next')+'</button>')
  const split=(...items)=>'<div class="menuPair">'+items.join('')+'</div>'
  const dismiss=()=>'<button type="button" class="close" data-do="resume" aria-label="'+t('Schliessen')+'">'+icon('cross')+'</button>'
  const back=()=>'<button type="button" class="menuBack" data-do="resume" aria-label="'+t('Zurück')+'">'+icon('back')+'</button>'
  const state=app=>{
    if(!app.net)return t('Spiel pausiert')
    if(app.net.frozen)return t('Verbindung unterbrochen.')
    if(!app.game.started&&!app.paused)return t('Warten auf den ersten Befehl')
    if(app.paused)return app.net.seat===0?t('Für alle pausiert'):t('Gastgeber hat pausiert')
    return t('Partie läuft weiter')
  }
  function status(app){
    if(app.opening||app.game.result)return ''
    const live=!!app.net&&!app.net.frozen&&!app.paused&&app.game.started
    return '<span class="menuState'+(live?' running':'')+'" data-menu-state role="status">'+icon(live?'time':'pause')+'<span>'+state(app)+'</span></span>'
  }
  function welcome(hud){
    const prior=hud.continuation
    const resume=prior?action('read-'+prior.key,t('Fortsetzen')+'<small>'+
      (K.maps[prior.map]?.name||t('Einzelspieler'))+' · '+K.fmt(prior.clock)+'</small>','play','primary'):''
    return '<div class="frontCard panel"><i></i><div class="titleSign">'+img('crest')+
      '<h1 id="dialogTitle" lang="en">Kings <em>of the</em> Ages</h1><div class="edition">'+K.phrase('Version {0}',K.release)+'</div></div>'+
      '<nav class="menuStack" aria-label="'+t('Spielauswahl')+'">'+resume+
      action('new',t('Neue Partie'),'rallyFlag',prior?'':'primary')+action('network',t('Mehrspieler'),'people')+
      action('book-lessons',t('Spielen lernen'),'book')+
      split(action('moreModes',t('Weitere Modi'),'more'),action('settings',t('Einstellungen'),'settings'))+
      (K.showcase?.controls()||'')+
      '</nav>'+K.language.controls()+'</div>'+K.dawn.controls()
  }
  function openStart(app){
    const hud=app.hud
    hud.continuation=null
    // Only keep a label, never a second copy of a large saved world.
    for(const key of ['auto','slot1','slot2','slot3']){
      const item=app.saved(key)
      // An explicit save before the first order is resumable at 00:00.
      if(!item||item.game.result)continue
      const when=Number(item.saved)||0
      if(!hud.continuation||when>hud.continuation.when)
        hud.continuation={key,when,clock:item.game.clock,map:item.game.map}
    }
    hud.show('welcome')
  }
  function menu(app){
    const {game:g,net}=app
    const title=g.mission?K.chapterTitle(g.mission.chapter):g.scenario?K.escapeText(g.scenario.plan.name):
      (K.maps[g.map]?.name||g.terrain.name)+' · '+K.victoryRules[g.settings.victory].name
    return '<i></i>'+dismiss()+img('crest','menuCrest')+'<h1 id="dialogTitle" lang="en">'+K.gameTitle+'</h1>'+
      '<div class="menuDivider">'+status(app)+'</div>'+
      '<div class="menuMatch">'+title+' · <span data-menu-tempo>'+K.speedLabel(app.speed)+'</span></div>'+
      '<div class="menuStack">'+action('continue',net?t('Zurück zum Spiel'):t('Weiterspielen'),'play','primary')+
      (!net?split(action('save',t('Speichern'),'save'),action('load',t('Laden'),'load')):
        net.seat===0?split(action('net:save',t('Raum speichern'),'save'),action('net:record',t('Wiederholung'),'play'))+
        (net.checkpoint?'<small class="roomStatus" id="roomBackup">'+net.checkpointLabel()+'</small>':'')+
        '<small class="roomStatus" id="roomExport" role="status"></small>':'')+
      more('settings',t('Einstellungen'),'settings')+more('helpMenu',t('Hilfe &amp; Tasten'),'book')+
      '</div><div class="menuEnd">'+action('endMenu',net?t('Raum verlassen …'):t('Partie beenden …'),'exit','quietBtn')+'</div>'
  }
  function modes(){
    return '<div class="menuStack">'+action('load',t('Spiel laden'),'load')+
      action('book',t('Kampagne'),'shield')+action('tapes',t('Wiederholungen'),'play')+
      action('editor',t('Szenarioeditor'),'rallyFlag')+action('tales-home',t('Eigene Kampagnen'),'book')+
      action('help',t('Anleitung'),'help')+action('resume',t('Zurück'),'back','quietBtn')+'</div>'
  }
  function help(app,classic){
    const {game:g,net}=app
    return '<div class="menuStack">'+split(action('help',t('Anleitung'),'book'),action('settings-keys',t('Tasten'),'keys'))+
      (g.settings.commanders&&!net?.watch?split(action('fieldArmy',t('Heeresübersicht')),action('perimeter',t('Dorfverteidigung'))):'')+
      (g.settings.dynasty&&!net?.watch?split(action('plans',t('Stadtplanung')),action('advice',t('Wirtschaftsberatung'))):'')+
      (g.settings.frontier?split(action('ledger',t('Wirtschaft und Verlauf')),action('worldMap',t('Landkarte'))):'')+
      split(action('council',t('Kronrat')),action('tree',t('Technologiebaum')))+
      (g.mission?action('mission',t('Auftrag')):g.scenario?action('sceneInfo',t('Spielziel')):'')+
      (!net?split(action('moreModes',t('Weitere Modi')),action('network',t('Mehrspieler'))):'')+
      classic+action('resume',t('Zurück'),'back','quietBtn')+'</div>'
  }
  function end(app){
    const {game:g,net}=app
    const allowed=g.started&&!g.result&&!g.teams[g.me].out&&!net?.watch&&(!net||net.seat===0||!net.shared&&!g.mission)
    return '<p class="center">'+(!net?t('Kehre zum Startbildschirm zurück. Du kannst die Partie vorher speichern.'):
      net.paired?t('Beim Verlassen pausiert die Partie für beide. Du kannst später wieder beitreten.'):
      t('Du verlässt den Spielraum. Das Reich bleibt in der Partie.'))+'</p>'+
      '<div class="menuStack">'+(!net?action('saveExit',t('Speichern und beenden'),'save','primary')+
        action('exitSolo',t('Ohne Speichern beenden'),'exit','danger')+
        action('new',t('Neue Partie'),'rallyFlag'):
        (net.seat===0&&net.paired?action('net:reset',t('Partie für beide beenden …'),'stop','danger'):'')+
        action('exitRoom',t('Raum verlassen'),'exit'))+
      (allowed?action('surrender',t('Reich aufgeben …'),'rallyFlag','quietBtn'):'')+
      action('resume',t('Abbrechen'),'back')+'</div><p id="exitNote" class="tiny center" role="alert"></p>'
  }
  // Remember the actual trigger. A programmatic re-render of the same
  // page (for example after changing language) is never a navigation.
  const parents=new Set(['welcome','moreModes','new','menu','settings','helpMenu','endMenu','save','load','help','keys','forces','book'])
  const trigger=el=>el?.dataset?.do||''
  function visit(hud,page){
    const current=hud.page
    const trail=hud.trail??=[]
    if(page==='welcome'||page==='menu'||page==='result'||!current||current==='room'){
      trail.length=0
      return
    }
    if(page===current)return
    const found=trail.findIndex(x=>x.page===page)
    if(found>=0){trail.length=found;return}
    if(parents.has(current)&&!(['help','keys','forces'].includes(current)&&['help','keys','forces'].includes(page))){
      trail.push({page:current,from:trigger(document.activeElement)||hud.menuFrom||'',top:$('dialog').scrollTop})
    }
  }
  function focus(el,id){
    if(id)Array.from(el.querySelectorAll('[data-do]')).find(b=>b.dataset.do===id&&!b.disabled)?.focus({preventScroll:true})
  }
  function previous(app){
    const hud=app.hud,entry=hud.trail?.pop()
    if(!entry)return false
    // Don't push the child onto its own return path.
    hud.returning=true
    try{hud.show(entry.page)}finally{hud.returning=false}
    $('dialog').scrollTop=entry.top
    focus($('dialog'),entry.from)
    return true
  }
  function matchRules(app){
    const g=app.game,o=g.settings,goal=K.victoryProgress(g)
    const custom=g.mission||g.scenario
    const row=(name,value)=>'<div><dt>'+name+'</dt><dd>'+value+'</dd></div>'
    const gold=g.storedGold(g.me).income
    const relics=g.relics.length
    return '<section class="ruleReport"><h2>'+K.escapeText(goal.title||K.victoryRules[o.victory].name)+'</h2>'+
      '<p>'+K.escapeText(goal.detail||'')+'</p>'+
      (!custom?'<p class="relicLine">'+K.relicCaption(o,relics)+(relics?' '+
        K.phrase('Je Reliquie im Kloster +{0} Gold pro Spielminute. Dein Ertrag beträgt +{1}.',g.relicGoldPerMinute(g.me),gold):'')+'</p>':'')+
      '<dl class="reviewGrid">'+
      row(t('Karte'),(K.maps[g.map]?.name||t('Karte'))+' · '+(g.seed>>>0))+
      row(t('Friedenszeit'),o.peace?o.peace+' '+t('Spielminuten'):t('Keine'))+
      row(t('Startzeitalter'),K.ages[o.startAge].name)+row(t('Vorräte'),K.opening[o.stocks].name+' · '+K.costText(K.opening[o.stocks].resources))+
      row(t('Aufstiegskosten'),K.percent(o.ageCost))+row(t('Rohstoffmenge'),K.percent(o.abundance))+
      row(t('Bevölkerungsgrenze'),o.limit)+row(t('Sicht'),g.fog?t('Kriegsnebel'):t('Ganze Karte'))+
      '</dl></section>'
  }
  function command(app,id){
    const {hud,net,game:g}=app
    switch(id){
      case 'matchRules':if(!app.opening)hud.show('matchRules');return true
      case 'settings':case 'settings-keys':
        hud.settingTab=id==='settings-keys'?'keys':'game'
        hud.soundMore=false;hud.keyQuery='';hud.keyNote=''
        hud.show('settings')
        return true
      case 'helpMenu':case 'endMenu':case 'moreModes':hud.show(id);return true
      case 'continue':
        if(!net)app.paused=false
        hud.close()
        return true
      case 'saveExit':case 'exitSolo':
        if(net||hud.page!=='endMenu')return true
        if(id==='saveExit'&&!app.save()){
          $('exitNote').textContent=t('Der Browser konnte den Spielstand nicht speichern. Nutze «Als Datei speichern».')
          return true
        }
        app.restart(app.lobby)
        return true
      case 'exitRoom':
        if(!net||hud.page!=='endMenu')return true
        net.stream?.close()
        if(net.paired)location.replace(new URL('./',document.baseURI))
        else{history.replaceState(null,'',location.pathname+location.search);location.reload()}
        return true
      case 'resume':
        if(g.result||hud.page==='room')return false
        if(previous(app))return true
        if(app.opening){
          if(hud.page!=='welcome')openStart(app)
          return true
        }
        return false
      case 'menu':
        if(hud.page&&hud.page!=='menu'&&hud.trail?.length)return previous(app)
        if(app.opening){openStart(app);return true}
        return false
      default:return false
    }
  }
  function sync(app){
    const el=$('dialog'),{hud,net}=app
    if(!el||!hud.page||hud.page==='room')return
    const label=el.querySelector('[data-menu-state]')
    if(label&&label.lastElementChild.textContent!==state(app))label.outerHTML=status(app)
    const tempo=el.querySelector('[data-menu-tempo]')
    if(tempo&&tempo.textContent!==K.speedLabel(app.speed))tempo.textContent=K.speedLabel(app.speed)
    const pace=el.querySelector('[data-setting=pace]')
    if(pace&&Number(pace.value)!==app.speed)pace.value=String(app.speed)
    if(!net)return
    hud.battles.update()
    const jump=el.querySelector('[data-menu-battle]'),battle=hud.battles
    if(!jump)return
    jump.hidden=battle.el.hidden
    if(jump.hidden)return
    const text=battle.title.textContent+' · '+battle.detail.textContent
    if(jump.lastElementChild.textContent!==text)jump.lastElementChild.textContent=text
  }
  function attach(app){
    const el=$('dialog'),{net,game:g}=app
    if(!net||g.result||net.waiting||app.hud.page==='room')return
    if(!el.querySelector('[data-menu-state]')){
      const title=el.querySelector('#dialogTitle')
      title?.insertAdjacentHTML('afterend','<div class="menuDivider">'+status(app)+'</div>')
    }
    const jump=document.createElement('button')
    jump.type='button';jump.hidden=true
    jump.setAttribute('data-menu-battle','')
    jump.innerHTML=icon('target')+'<span aria-live="polite"></span>'
    jump.onclick=()=>app.hud.battles.jump(app.hud.battles.current)
    el.append(jump)
    sync(app)
  }
  K.menus={action,matchRules,dismiss,back,state,status,welcome,openStart,menu,modes,help,end,visit,command,sync,attach,focus}
})(globalThis.KF)
