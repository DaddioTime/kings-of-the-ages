'use strict'
// A language is a preference of this player, never part of a match, save,
// command, room URL or replay. Headless hosts use the neutral source text.
;((K)=>{
  const packs=K.catalogs
  const known=value=>value==='de'||typeof value==='string'&&Object.hasOwn(packs,value)
  const browser=(typeof navigator!=='undefined'&&navigator.language||'de').toLowerCase().split('-')[0]
  const storageKey='kronenfurt.2.language'
  let saved
  try{saved=JSON.parse(localStorage.getItem(storageKey))}catch{}
  let text=known(saved?.text)?saved.text:known(browser)?browser:'de'
  // Keep the interface language of older profiles. Their separate voice
  // override is obsolete. Speech always reads the same preference as text.
  const pick=(table,key)=>table&&Object.hasOwn(table,key)?table[key]:undefined
  const t=(key,plural=false)=>{
    const pack=packs[text]
    if(!pack||typeof key!=='string')return key
    return (plural?pick(pack.plurals,key):undefined)??pick(pack.strings,key)??key
  }
  // Bind only authored tables, at registration time. Neither user-entered
  // strings nor the DOM of a running game are scanned for translations.
  const bindings=[],seen=new WeakSet()
  function labels(table){
    if(!table||typeof table!=='object'||seen.has(table))return table
    seen.add(table)
    for(const key of Object.keys(table)){
      const source=table[key]
      if(typeof source!=='string'){labels(source);continue}
      if(!Object.values(packs).some(p=>Object.hasOwn(p.strings,source)))continue
      const apply=()=>{table[key]=t(source,key==='plural')}
      bindings.push(apply);apply()
    }
    return table
  }
  K.t=t
  K.labels=labels
  const groups=[
    'names','colorNames','modes','ages','pathsByAge','buildings','currentBuildings','units','techs',
    'levels','nodeNames','maps','supplies','nations','victoryRules','opening','stances','formations',
    'sceneGoals','chapters','personas','provinces','intents','herds','selectionFilters','rangeModes',
    'lessons','ground','conditions','effects','sizes','climates','placesOfInterest'
  ]
  for(const key of groups)labels(K[key])

  function apply(){
    for(const refresh of bindings)refresh()
    if(typeof document==='undefined')return
    document.documentElement.lang=language.region
    // A web room can open while the first map is still loading. Keep the
    // initial labels local even before the first live HUD update.
    if(!K.app||K.app.game===K.app.lobby){
      document.getElementById('ageName').textContent=K.ages[1].name
      document.getElementById('goalText').textContent=t('Siedler zu den Schafen schicken')
      document.getElementById('rate').textContent=K.speedLabel(K.app?.speed??K.normalSpeed)
      document.getElementById('relicLabel').textContent=t('Gefunden')
    }
    const labels=document.querySelectorAll('#stocks [data-do^="res-"]')
    for(const b of labels)b.setAttribute('aria-label',K.names[b.dataset.do.slice(4)])
  }
  function change(field,value){
    if(field!=='text'||!known(value))return
    const app=K.app,previous=text
    text=value
    let persisted=true
    try{localStorage.setItem(storageKey,JSON.stringify({text}))}catch{persisted=false}
    if(previous!==text&&app){
      app.sound.silence()
      app.sound.lastSpoken={}
      app.sound.variants={}
    }
    apply()
    if(!app)return
    const hud=app.hud
    hud.selectionKey=hud.queueKey=hud.modeKey=hud.actionKey=hud.objectiveKey=''
    hud.lastPop=null;hud.cache={}
    hud.hideTip()
    hud.battles?.localize()
    app.net?.chat?.localize()
    app.net?.signals?.localize()
    if(app.net?.watch&&!app.net.waiting&&!app.playback)K.attachSpectator(app.net,app.net.spectatorDelay)
    app.refresh()
    if(hud.page==='room'&&app.net?.last)app.net.lobby(app.net.last)
    else if(['menu','new','welcome','settings'].includes(hud.page))hud.show(hud.page)
    const control=document.querySelector('[data-language="'+field+'"]')
    control?.focus({preventScroll:true})
    if(!persisted){
      const note=document.querySelector('.languageNote')
      if(note){note.hidden=false;note.textContent=t('Die Sprachwahl gilt nur für diese Sitzung.')}
    }
  }
  function controls(){
    const choice=(value,label,current)=>'<option value="'+value+'"'+(current===value?' selected':'')+'>'+label+'</option>'
    const options=value=>choice('de','Deutsch',value)+Object.entries(packs).map(([id,p])=>choice(id,p.name,value)).join('')
    return '<div class="languages">'+
      '<label><span class="localeFlag flag-'+text+'" aria-hidden="true"></span><span>'+t('Text und Stimmen')+'</span>'+
      '<select aria-label="'+t('Text und Stimmen')+'" data-language="text">'+options(text)+'</select></label>'+
      '<small hidden class="languageNote" role="status"></small></div>'
  }
  const language=K.language={
    get text(){return text},get spoken(){return text},
    get region(){return packs[text]?.locale||'de'},get decimal(){return packs[text]?.decimal||','},
    get percentSign(){return packs[text]?.percentSign||' %'},
    change,controls
  }
  if(typeof document==='undefined')return
  const bind=(element,attribute,plural=false)=>{
    const source=element.getAttribute(attribute)
    bindings.push(()=>element.setAttribute(attribute,t(source,plural)))
  }
  for(const el of document.querySelectorAll('#game [aria-label]'))bind(el,'aria-label')
  for(const el of document.querySelectorAll('title,#council strong,#idle b,[data-do="planJoin"],[data-do="planLeave"],.groupName,#loader small')){
    const original=el.matches('#loader small')?'Das Tal erwacht …':el.textContent
    bindings.push(()=>{el.textContent=t(original,el.closest('[data-do="workers"]')!=null)})
  }
  bind(document.querySelector('meta[name="description"]'),'content')
  document.addEventListener('change',e=>{
    const field=e.target.dataset?.language
    if(field)change(field,e.target.value)
  })
  apply()
})(globalThis.KF)
