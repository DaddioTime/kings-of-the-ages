'use strict'
// The bindings shown by the deck, keyboard and help use one source of truth.
// Presets are stored separately so changing profiles never erases edits.
;((K)=>{
  const {storage,buildings,units}=K
  const globals=K.labels({worldMap:['Grosse Karte und Filter','O'],boxFilter:['Auswahlfilter wechseln','F2'],rangeMode:['Reichweiten wechseln','F9'],home:['Dorfzentren durchgehen','H'],army:['Heer wählen','F'],workers:['Siedler wählen','L'],target:['Entdecktes Ziel','End'],pause:['Pause','P'],sound:['Ton','M'],eras:['Zeitalter','U'],signal:['Kartensignal','J'],recruit:['Zur Kaserne','K'],build:['Baumenü','B'],speed:['Tempo','F4'],relicGuide:['Nächste Reliquie','F6'],ledger:['Wirtschaft und Verlauf','F7'],council:['Kronrat','F8'],help:['Anleitung','F1'],menu:['Menü','F10']})
  const labels=K.labels({global:'Allgemein',build:'Wirtschaft',military:'Wehrbau',special:'Weitere Gebäude',barter:'Waren tauschen',tactics:'Truppenbefehle',site:'Baustelle',wallPlan:'Mauer planen',gatePlan:'Tor planen',source:'Rohstoffe',shoal:'Fischschwarm',relic:'Reliquie',group:'Gemischte Truppe',walls:'Mauerzug',properties:'Gebäudeauswahl'})
  const allowed=[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ','Ä','Ö','Ü','F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','End','Entf']
  // Mutually exclusive commands share the same button. In particular,
  // learning the next tier must not reset a user's research shortcut.
  const token=a=>a.binding||(a.cat==='trade'?(a.sell?'sell_':'buy_')+a.id:
    K.techs[a.id]?.dwelling?'expandHouse':a.id==='enshrine'?'relic':a.id==='sow'?'farm':K.techs[a.id]?.line?'upgrade_'+K.techs[a.id].line:
    units[a.id]?.nation!=null?'specialUnit':a.id)
  function keyContext(app,list){
    if(K.isGate(app.mode?.plan))return 'gatePlan'
    if(buildings[app.mode?.plan]?.line)return 'wallPlan'
    if(app.tab)return app.tab
    const b=list[0]
    if(!b||b.team!==app.game.me)return b?.kind==='node'?'source':['shoal','relic'].includes(b?.kind)?b.kind:'global'
    if(list.length>1&&list.every(o=>K.isBarrier(o.type)))return 'walls'
    if(b.kind==='building'&&list.some(o=>o.type!==b.type))return 'properties'
    if(b.kind==='building'&&!b.done)return 'site'
    return list.some(v=>v.type!==b.type)?'group':b.type
  }
  function shortcuts(app){
    if(app.bindings)return app.bindings
    let data
    try{data=JSON.parse(storage.get('hotkeys')||'{}')}catch{}
    app.bindings=data&&typeof data==='object'&&!Array.isArray(data)?data:{}
    // Preserve a custom F6/F7 binding stored before the atlas and ledger.
    for(const scheme of ['classic','grid']){
      const prefix=scheme+'.global.'
      const used=new Set(Object.entries(globals).filter(([id])=>!['relicGuide','ledger'].includes(id)).map(([id,[,k]])=>app.bindings[prefix+id]||k))
      for(const id of ['relicGuide','ledger']){
        const key=app.bindings[prefix+id]||globals[id][1]
        if(used.has(key))app.bindings[prefix+id]=['F6','F7','F9','F2',...allowed].find(k=>!used.has(k))
        used.add(app.bindings[prefix+id]||key)
      }
    }
    return app.bindings
  }
  function getKey(app,context,id,original){
    const custom=shortcuts(app)[app.scheme+'.'+context+'.'+id]
    return allowed.includes(custom)?custom:original
  }
  function applyKeys(app,list,actions){
    const ctx=keyContext(app,list)
    const occupied=new Set()
    const set=(a,key)=>{
      if(key!==a.key){a.key=key;a.custom=true}
      occupied.add(key)
    }
    const requested=a=>getKey(app,ctx,token(a),a.key)
    // Honour the explicit command in this menu before applying defaults
    // from an alternate preset opened through a classic shortcut.
    for(const a of actions)if(requested(a)!==a.key&&!occupied.has(requested(a)))set(a,requested(a))
    for(const a of actions)if(!a.custom&&a.key){
      const id=a.id==='locate'?'home':a.id==='warriors'?'army':a.id
      const alternative=globals[id]&&getKey(app,'global',id,null)
      const key=alternative&&!actions.some(o=>o!==a&&o.key===alternative)?alternative:a.key
      set(a,occupied.has(key)?allowed.find(k=>!occupied.has(k)&&!actions.some(o=>o.key===k)):key)
    }
    return actions
  }
  const globalKeys=app=>Object.fromEntries(Object.entries(globals).map(([id,[,defaultKey]])=>[getKey(app,'global',id,defaultKey).toLowerCase(),id]))
  const contexts=()=>({...labels,...Object.fromEntries(Object.entries({...units,...buildings}).map(([key,s])=>[key,s.name]))})
  function menuKeys(app,ctx){
    const map=new Map()
    const add=(id,name,key)=>{if(allowed.includes(key))map.set(id,{id,name,defaultKey:key,key:getKey(app,ctx,id,key)})}
    if(ctx==='global'){
      for(const [id,[name,key]] of Object.entries(globals))add(id,name,key)
    }else{
      const isUnit=!!units[ctx]||['group','tactics'].includes(ctx),kind=isUnit?'unit':'building'
      const type=({site:'wall',barter:'market',group:'guard',properties:'house',walls:'palisade',tactics:'guard'})[ctx]||
        (buildings[ctx]||units[ctx]?ctx:'villager')
      const b={id:-1,kind,team:app.game.me,hp:1,type,done:ctx!=='site',queue:[],
        garrison:buildings[type]?.shelter?[{}]:[],passengers:type==='ferry'?[{}]:[],x:0,y:0}
      const list=ctx==='source'?[{...b,kind:'node',team:-1,type:'sheep'}]:ctx==='group'?[b,{...b,type:'healer'}]:
        ctx==='walls'?[b,{...b,type:'woodGate'}]:ctx==='properties'?[b,{...b,type:'mill'}]:
        ctx==='shoal'||ctx==='relic'?[{...b,team:-1,kind:ctx,type:ctx==='shoal'?'fish':'relic'}]:[b]
      const mock={scheme:app.scheme,view:app.view,mode:{plan:ctx==='wallPlan'?'wall':ctx==='gatePlan'?'gate':null},classicBuild:app.scheme==='classic',
        tab:K.buildKeys[ctx]||['barter','tactics'].includes(ctx)?ctx:''}
      for(const a of app.hud.actionList(list,mock)){
        const id=token(a)
        const label=id==='expandHouse'?K.t('Haus ausbauen'):id==='farm'?K.t('Ernten oder bestellen'):id==='relic'?K.t('Reliquie'):id==='specialUnit'?K.t('Burgeinheit'):
          id.startsWith('upgrade_')?K.phrase('{0} aufwerten',units[id.slice(8)].name):a.binding?K.techs[id].name.replace(/ I$/,''):a.name
        add(id,label,a.key)
      }
      if(K.isBarrier(ctx))add('selectWall',K.t('Mauerzug wählen'),'R')
      if((isUnit&&!units[type]?.vehicle)&&ctx!=='tactics')add('embark',K.t('Einsteigen'),'X')
      if(ctx==='hall'){
        add('age',K.t('Aufstieg'),'Z');add('loom',K.t('Webstuhl'),'D');add('basket',K.t('Tragkörbe'),'S')
      }
      if(ctx==='hall')add('technology',K.t('Letzte Epoche'),'U')
      if(ctx==='site')add('cancelRun',K.t('Mauerzug abbrechen'),'R')
    }
    return [...map.values()]
  }
  const fold=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase(K.language.region)
  function matches(app){
    const hud=app.hud,q=fold((hud.keyQuery||'').trim()),all=contexts()
    const ctx=hud.keyContext||'global'
    const exact=allowed.some(value=>fold(K.t(value))===q)
    const result=[]
    // Search all groups only on request. Keep local bindings distinct even
    // when the same action is available on two different unit types.
    for(const group of q?Object.keys(all):[ctx]){
      for(const k of menuKeys(app,group)){
        const topic=['strike','focusAttack','assault','raidVillage','shootGround'].includes(k.id)?K.t('Angriff'):''
        if(q&&(exact?fold(K.t(k.key))!==q:!fold(k.name+' '+all[group]+' '+K.t(k.key)+' '+topic).includes(q)))continue
        result.push({...k,group,contextName:q?all[group]:''})
      }
    }
    return result
  }
  function keyRows(app,expand=''){
    const rows=matches(app)
    if(!rows.length)return '<p class="tiny" role="status">'+K.t('Keine passenden Befehle.')+'</p>'
    const line=({group,contextName,id,name,defaultKey,key})=>{
      const label=K.t('Taste für')+' '+name+(contextName?' · '+contextName:'')
      return '<div class="keyLine"><label><span>'+name+(contextName?'<small>'+contextName+'</small>':'')+
        '</span><select data-context="'+group+'" aria-label="'+label+'" data-binding="'+id+'">'+
        allowed.map(v=>'<option value="'+v+'" '+(key===v?'selected':'')+'>'+K.t(v)+'</option>').join('')+
        '</select></label><button type="button" data-original="'+defaultKey+'" aria-label="'+
        K.phrase('{0} auf {1} zurücksetzen',name,K.t(defaultKey))+'" title="'+K.t('Zurücksetzen')+' · '+K.t(defaultKey)+'"'+
        (key===defaultKey?' disabled':'')+'>'+K.icon('reset')+'</button></div>'
    }
    const groups=new Map()
    for(const item of rows){
      if(!groups.has(item.name))groups.set(item.name,[])
      groups.get(item.name).push(item)
    }
    if(expand!=='')return groups.get(rows[Number(expand)]?.name)?.map(line).join('')||''
    return [...groups].map(([name,entries])=>{
      if(entries.length===1)return line(entries[0])
      // Repeated orders have separate shortcuts per unit. Expand just the
      // requested family instead of creating thousands of hidden options.
      const id=rows.indexOf(entries[0])
      const values=[...new Set(entries.map(x=>K.t(x.key)))]
      return '<details class="keyFamily" data-family="'+id+'"><summary>'+name+
        '<small>'+K.phrase('{0} Gruppen',entries.length)+'</small><kbd>'+values.join(' / ')+'</kbd></summary></details>'
    }).join('')
  }
  function keyEditor(app){
    const hud=app.hud,ctx=hud.keyContext||'global',preferences=hud.page==='settings'
    return '<section id="keyEditor"><div class="keyBar"><label class="keySearch">'+K.icon('search')+
      '<input type="search" id="keyQuery" autocomplete="off" placeholder="'+K.t('Befehl oder Taste suchen')+'" aria-label="'+
      K.t('Befehl oder Taste suchen')+'" value="'+K.escapeText(hud.keyQuery||'')+'"></label>'+
      K.selectField('keyContext',K.t('Befehle umbelegen'),contexts(),ctx)+
      (preferences?'<button type="button" class="btn" data-do="scheme" title="'+(app.scheme==='classic'?K.t('Raster verwenden'):K.t('Klassisch verwenden'))+'">'+
        K.t('Belegung ·')+' '+(app.scheme==='classic'?K.t('Klassisch'):K.t('Raster'))+'</button>':
        '<button class="btn" data-do="resetKeys">'+K.t('Vorlage wiederherstellen')+'</button>')+'</div>'+
      '<div id="keyMessage" role="status" class="tiny">'+(hud.keyNote||K.t('Die Tasten des ausgeklappten Menüs haben Vorrang vor allgemeinen Kürzeln.'))+'</div>'+
      '<div class="keyCells">'+keyRows(app)+'</div></section>'
  }
  function bindEditor(app,reload=false){
    const box=K.$('keyEditor')
    if(!box)return
    const hud=app.hud
    if(reload){
      const from=document.activeElement?.dataset?.do||hud.menuFrom
      hud.show(hud.page)
      K.menus.focus(K.$('dialog'),from)
      return
    }
    const query=K.$('keyQuery'),cells=box.querySelector('.keyCells'),notice=K.$('keyMessage')
    cells.addEventListener('toggle',e=>{
      const family=e.target
      if(family.matches('details.keyFamily')&&family.open&&family.childElementCount===1){
        family.insertAdjacentHTML('beforeend',keyRows(app,family.dataset.family))
      }
    },true)
    const redraw=()=>{
      cells.innerHTML=keyRows(app)
      notice.textContent=hud.keyNote
      cells.scrollTop=0
    }
    query.oninput=()=>{
      hud.keyQuery=query.value;hud.keyNote=query.value.trim()?K.t('Suche in allen Gruppen.'):''
      redraw()
    }
    const set=(field,next,restore=false)=>{
      const id=field.dataset.binding,ctx=field.dataset.context,keys=menuKeys(app,ctx)
      const current=keys.find(k=>k.id===id)
      if(!current||!allowed.includes(next))return
      const other=keys.find(k=>k.id!==id&&k.key===next)
      const prefix=app.scheme+'.'+ctx+'.'
      if(other&&ctx!=='global'){
        hud.keyNote=K.t('Die Taste')+' '+K.t(next)+' '+K.t('ist hier bereits für „')+other.name+K.t('“ belegt.')
        field.value=current.key;notice.textContent=hud.keyNote
        field.focus({preventScroll:true})
        return
      }
      const bindings=shortcuts(app)
      // The global modifiers swap so no command is left unreachable.
      if(other)bindings[prefix+other.id]=current.key
      if(restore||next===current.defaultKey)delete bindings[prefix+id]
      else bindings[prefix+id]=next
      const stored=storageSet(bindings)
      hud.keyNote=K.t(current.key)+' → '+K.t(next)+' · '+
        (stored?K.t('Belegung gespeichert.'):K.t('Die Belegung gilt nur bis zum Neuladen.'))
      if(other)hud.keyNote+=' '+K.t('Die Tasten wurden mit „')+other.name+K.t('“ getauscht.')
      notice.textContent=hud.keyNote
      for(const control of cells.querySelectorAll('select[data-binding]')){
        if(control.dataset.context!==ctx)continue
        if(control===field)control.value=next
        if(control.dataset.binding===other?.id)control.value=current.key
        const button=control.closest('.keyLine').querySelector('button')
        button.disabled=button.dataset.original===control.value
      }
      for(const family of cells.querySelectorAll('.keyFamily:has(select)')){
        family.querySelector('kbd').textContent=[...new Set(Array.from(family.querySelectorAll('select'),b=>K.t(b.value)))].join(' / ')
      }
      field.focus({preventScroll:true})
    }
    box.onchange=e=>{
      const field=e.target
      if(field.dataset.pref==='keyContext'){
        hud.keyContext=field.value;hud.keyNote='';hud.keyQuery=query.value=''
        redraw();return
      }
      if(field.dataset.binding)set(field,field.value)
    }
    box.onclick=e=>{
      const b=e.target.closest('[data-original]')
      if(b&&!b.disabled)set(b.closest('.keyLine').querySelector('select'),b.dataset.original,true)
    }
  }
  const storageSet=bindings=>storage.set('hotkeys',JSON.stringify(bindings))
  Object.assign(K,{getKey,applyKeys,globalKeys,keyEditor,bindEditor,menuKeys,keyContexts:contexts})
})(globalThis.KF)
