'use strict'
;((K)=>{
  const books=K.labels({
    crowns:{name:'Acht Reiche · In Ruhe aufbauen',pace:.3,ageCost:100,peace:20,abundance:150,housing:25,autoPace:true},
    relaxed:{name:'Entspannt aufbauen',pace:.4,ageCost:150,peace:20,abundance:150,housing:15},
    pilgrim:{name:'Reliquien entdecken',pace:.4,ageCost:100,peace:10,abundance:150,housing:15},
    classic:{name:'Klassische Partie',pace:.5,ageCost:100,peace:10,abundance:100,housing:5},
    quick:{name:'Schnelles Gefecht',pace:1,ageCost:75,peace:0,abundance:100,housing:25}
  })
  const key='templates40',escape=K.escapeText
  const saved=()=>{
    try{
      const list=JSON.parse(K.storage.get(key)||'[]')
      return Array.isArray(list)?list.filter(p=>p&&typeof p.name==='string'&&p.settings&&typeof p.settings==='object'&&
        Object.hasOwn(K.maps,p.map)&&Object.hasOwn(K.modes,p.mode)&&Object.hasOwn(K.levels,p.level)).slice(0,16):[]
    }catch{return []}
  }
  const recent='lastMatch90'
  function last(){
    try{
      const item=JSON.parse(K.storage.get(recent)||'null')
      if(!item?.settings||typeof item.settings!=='object'||!Object.hasOwn(K.maps,item.map)||
        !Object.hasOwn(K.modes,item.mode)||!Object.hasOwn(K.levels,item.level))return
      const {map,mode,level,maxAge,fog,pace,seed,settings}=item
      return {map,mode,level,fog:!!fog,maxAge:maxAge===4?4:5,seed:seed>>>0,pace:K.speeds.includes(pace)?pace:K.normalSpeed,
        settings:K.setupOptions({...settings,procedural:true,maxAge},mode)}
    }catch{return null}
  }
  function remember(h){
    const {map,mode,fog,level,maxAge}=h,seed=h.options.seed>>>0,pace=h.options.pace
    const settings=K.setupOptions({...h.options,maxAge,procedural:true},mode)
    return K.storage.set(recent,JSON.stringify({map,mode,fog,level,maxAge,seed,pace,settings}))
  }
  function bar(h){
    const opt=(id,name)=>'<option value="'+id+'">'+escape(name)+'</option>'
    const list=saved()
    return ('<div id="profiles"><div class="profileBar"><label class="pref"><span>'+K.t('Vorlage')+'</span><select id="presetChoice" aria-label="'+K.t('Spielvorlage')+'">')+
      opt('',K.t('Eigene Einstellungen'))+'<optgroup label="'+K.t('Spielweise')+'">'+Object.keys(books).map(k=>opt(k,books[k].name)).join('')+'</optgroup>'+
      (list.length?'<optgroup label="'+K.t('Meine Partien')+'">'+list.map((p,i)=>opt('own'+i,p.name)).join('')+'</optgroup>':'')+
      '</select></label><button type="button" class="btn savePreset" id="newPreset">'+K.img('book')+'<span>'+K.t('Vorlage speichern')+'</span></button></div>'+
      ('<div id="writePreset" hidden><input type="text" id="presetName" aria-label="'+K.t('Name der Vorlage')+'" maxlength="32" placeholder="'+K.t('Name der Vorlage')+'" autocomplete="off">')+
      ('<button type="button" class="btn primary" id="storePreset">'+K.t('Speichern')+'</button><button type="button" class="btn" id="forgetPreset">'+K.t('Abbrechen')+'</button></div>')+
      '<div id="presetNote" class="tiny" role="status">'+escape(h.presetNote||'')+'</div></div>'
  }
  function apply(h,k){
    const p=books[k],list=saved()
    if(p){
      const {name,...v}=p
      if(k==='crowns'){
        Object.assign(h,{mode:'quartets',map:'plains',level:'easy',fog:true,maxAge:5})
        h.options={...K.setupOptions({...v,procedural:true,startAge:1,stocks:'normal',size:'large',limit:200,
          victory:'standard',personas:['random','horse','steward','mason','pilot','merchant','prior','master']},'quartets'),seed:1538,pace:v.pace}
      }else if(k==='pilgrim'){
        Object.assign(h,{mode:'duel',map:'plains',level:'easy',fog:true,maxAge:5})
        h.options={...K.setupOptions({...v,procedural:true,startAge:3,stocks:'rich',size:'small',victory:'relics'},'duel'),seed:47,pace:v.pace}
      }else Object.assign(h.options,v,{autoPace:false})
      h.presetNote=k==='crowns'?K.t('Vier gegen vier · 20 Spielminuten Frieden · 25 Wohnplätze · Dynamisch ab 0,3×'):k==='pilgrim'?K.t('Öffne die Truhe «Gefunden» über der Minikarte. Auf «Gemütlich» suchen die anderen Heiler beim Klostersieg erst nach dem Frieden.'):name+' · '+K.speedLabel(v.pace)+' · '+K.phrase('{0} Aufstiegskosten ·',K.percent(v.ageCost))+' '+(v.peace?v.peace+' '+K.t('Min. Frieden'):K.t('ohne Friedenszeit'))+' · '+v.housing+' '+K.t('Wohnplätze')
    }else{
      const item=k==='last'?last():list[Number(k.slice(3))]
      if(!item)return
      const {mode,map,level,fog,maxAge,settings,seed,pace}=item
      Object.assign(h,{mode,map,level,fog:!!fog,maxAge:maxAge===4?4:5})
      h.options={...K.setupOptions({...settings,living:true,procedural:true,maxAge:h.maxAge},mode),seed:seed>>>0,
        pace:K.speeds.includes(pace)?pace:K.normalSpeed}
      h.presetNote=(k==='last'?K.t('Letzte Einstellungen geladen'):K.t('Geladen ·')+' '+item.name)+' '+K.t('· Karte')+' '+h.options.seed
    }
    h.presetKey=k==='last'?'':k;h.show('new')
  }
  function bind(h){
    const $=K.$,l=$('presetChoice'),box=$('writePreset'),field=$('presetName')
    const restore=document.querySelector('[data-last]')
    if(restore)restore.onclick=()=>{
      document.querySelector('[data-tab=match]').click()
      apply(h,'last')
      $('matchBody').scrollTop=0
      h.flash(K.t('Einstellungen der letzten Partie geladen.'),'book')
    }
    if(!l)return
    l.value=h.presetKey||''
    l.onchange=()=>{
      if(l.value)apply(h,l.value)
      else{h.presetKey='';$('presetNote').textContent=h.presetNote=''}
    }
    $('newPreset').onclick=()=>{
      box.hidden=false
      field.value=h.presetKey?.startsWith('own')?saved()[+h.presetKey.slice(3)]?.name||'':''
      field.focus();field.select()
    }
    const feedback=text=>{$('presetNote').textContent=h.presetNote=text}
    $('forgetPreset').onclick=()=>{box.hidden=true;feedback('')}
    const store=()=>{
      const name=field.value.trim()
      if(!name){feedback(K.t('Gib deiner Vorlage einen Namen.'));field.focus();return}
      const list=saved(),i=list.findIndex(v=>v.name.toLowerCase()===name.toLowerCase())
      if(i<0&&list.length>=16){feedback(K.t('Alle 16 Plätze sind belegt. Wähle eine eigene Vorlage zum Ersetzen.'));return}
      if(i>=0&&$('storePreset').dataset.confirm!==name){
        $('storePreset').dataset.confirm=name;$('storePreset').textContent=K.t('Ersetzen')
        feedback(K.t('Eine Vorlage mit diesem Namen ist schon gespeichert.'));return
      }
      if(!K.validSides(h.options.sides||K.modes[h.mode].sides,K.modes[h.mode].sides.length)){
        feedback(K.t('Wähle mindestens zwei unterschiedliche Teams.'));return
      }
      const {map,mode,fog,level,maxAge}=h,seed=h.options.seed>>>0,pace=h.options.pace
      const item={name,map,mode,fog,level,maxAge,seed,pace,settings:K.setupOptions({...h.options,maxAge,procedural:true},mode)}
      const pos=i<0?list.length:i
      list[pos]=item
      if(!K.storage.set(key,JSON.stringify(list))){feedback(K.t('Der Browser hat keinen freien Speicher für Vorlagen.'));return}
      h.presetKey='own'+pos;h.presetNote=K.t('Lokal gespeichert ·')+' '+name
      h.show('new')
    }
    $('storePreset').onclick=store
    field.oninput=()=>{$('storePreset').textContent=K.t('Speichern');delete $('storePreset').dataset.confirm}
    field.onkeydown=e=>{
      e.stopPropagation()
      if(e.key==='Enter'){e.preventDefault();store()}
      if(e.key==='Escape'){e.preventDefault();box.hidden=true;l.focus()}
    }
  }
  function edited(h){
    h.presetKey='';h.presetNote=''
    const list=K.$('presetChoice')
    if(list){list.value='';K.$('presetNote').textContent=''}
  }
  K.templates={bar,bind,edited,last,remember}
})(globalThis.KF)
