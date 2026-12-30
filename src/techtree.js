'use strict'
;((K)=>{
  const {units,buildings,techs,ages,roman,img,costRow}=K
  // Resolve the catalogue from the active match, including the selected
  // people's unit, their prices and the final age chosen for this map.
  function catalogue(g){
    const me=g.me,entries=new Map()
    const add=(key,spec,kind,places=[])=>{
      if(key==='treasury'&&g.settings.relicMode==='off')return
      if(spec.dynasty&&!g.settings.dynasty||spec.nation!=null&&K.nations[spec.nation]!==g.nation(me)&&!g.allySpecial(me,key))return
      if(spec.edition&&!(g.settings.edition>=spec.edition))return
      if(spec.age>g.maxAge||spec.legacy||spec.living&&!g.valley)return
      const age=key==='hall'?1:spec.age
      const n=g.nation(me)?g.settings.civilizations[me]:-1
      const phase=Math.max(age,g.teams[me].age)
      const image=kind==='Epoche'?(g.settings.heritage?K.eraBuilding('hall',age,n):K.artKey('hall',age)):
        kind==='Gebäude'&&g.settings.heritage?(g.settings.reigns&&K.landmark(key,phase,n))||K.eraBuilding(key,phase,n)||g.art(key,me):g.art(key,me)
      entries.set(key,{key,age,spec,kind,places,reason:g.restricted(me,key),
        image,
        links:[],next:[]})
    }
    for(let i=1;i<=g.maxAge;i++)add('epoch'+i,{...g.epoch(i),age:i},'Epoche',i>1?['hall']:[])
    for(const key of Object.keys(buildings))add(key,g.buildSpec(me,key),'Gebäude')
    for(const [key,spec] of Object.entries(units)){
      if(spec.nation!=null&&key!==g.nation(me)?.special&&!g.allySpecial(me,key)||key==='king'&&g.settings.victory!=='regicide')continue
      add(key,g.priceFor(key,me),'Einheit',Object.keys(buildings).filter(k=>buildings[k].train?.includes(key)))
    }
    for(const [key,spec] of Object.entries(techs)){
      if(!spec.dwelling||g.settings.housing&&!g.settings.heritage)add(key,g.researchSpec(key),spec.dwelling?'Ausbau':'Forschung',Object.keys(buildings).filter(k=>buildings[k].research?.includes(key)))
    }
    for(const e of entries.values()){
      const {key,kind,age,spec}=e
      const connect=(id,relation)=>{
        if(!id||!entries.has(id)||id===key||e.links.some(l=>l.id===id))return
        e.links.push({id,relation})
        if(!id.startsWith('epoch'))entries.get(id).next.push(key)
      }
      if(kind==='Epoche'){
        if(age>1)connect('epoch'+(age-1),K.t('Vorgänger'))
      }else connect('epoch'+(key==='hall'?spec.age:age),key==='hall'?K.t('Weitere Zentren'):'Epoche')
      for(const place of e.places)connect(place,kind==='Einheit'?K.t('Ausbildung'):kind==='Ausbau'?K.t('Gebäude'):K.t('Forschungsort'))
      if(kind==='Gebäude'){
        connect(spec.requires,K.t('Voraussetzung'));connect(spec.gateFor,K.t('Einsetzen in'))
        connect(spec.upgradeFrom,K.t('Auch ausbaubar aus'))
      }
      connect(spec.needs,spec.dwelling?K.t('Zuerst ausbauen'):K.t('Vorher erforschen'))
      connect(spec.line,K.t('Einheitenreihe'))
    }
    return entries
  }
  function availability(g,e){
    const {key,age,kind,places,spec}=e,t=g.teams[g.me],me=g.me
    if(kind==='Epoche'){
      if(age<=t.age)return K.t('Erreicht')
      if(age>t.age+1)return K.phrase('Steige zuerst in die {0} auf.',ages[t.age+1].name)
      return g.canQueue(g.upgradeHall(),'age')||K.t('Aufstieg möglich')
    }
    if(e.reason)return e.reason
    if(key==='king')return g.crown()?K.t('Einmalige Startfigur'):K.t('König gefallen')
    if(key==='hall'&&t.age<spec.age&&g.has(me,key))return K.t('Startzentrum vorhanden. Weitere Zentren ab der')+' '+ages[spec.age].name+'.'
    if(kind==='Gebäude')return g.canBuild(me,key)||K.t('Bauplan verfügbar')
    if(g.learned(me,key))return K.t('Erforscht')
    if(age>t.age)return K.t('Erreiche die')+' '+ages[age].name+'.'
    if(units[key]?.ship&&!g.sea)return K.t('Benötigt eine Karte mit schiffbarem Wasser.')
    const sites=places.flatMap(type=>g.list(me,type,true))
    if(!sites.length)return K.t('Benötigtes Gebäude ·')+' '+places.map(k=>buildings[k].name).join((' '+K.t('oder')+' '))
    const messages=sites.map(b=>g.canQueue(b,key))
    return messages.includes('')?K.t('Verfügbar'):messages[0]
  }
  function renderTree(hud){
    const g=hud.game,me=g.me,t=g.teams[me],entries=catalogue(g)
    const e=entries.get(hud.treeKey)||entries.get('epoch'+t.age)
    hud.treeKey=e.key
    const link=key=>{
      const node=entries.get(key)
      if(!node)return ''
      return '<button class="techJump" data-do="tree-'+key+'">'+node.spec.name+'</button>'
    }
    const {spec,age,kind,key}=e
    const routes=kind==='Epoche'&&age>1?'<h3>'+(spec.count?K.t('Zwei Gebäude wählen'):K.t('Mögliche Wege'))+'</h3>'+
      (spec.count?[spec.requires]:g.routesFor(age)).map(path=>'<div>'+path.map(link).join(spec.count?' ':' + ')+'</div>').join(('<small>'+K.t('oder')+'</small>')):''
    const seconds=spec.time?Math.ceil(g.orderTime(me,key,spec)):0
    const detail='<aside class="branch"><div class="techHead">'+img(e.image)+'<div><small>'+K.t(kind)+' · '+roman[age]+'</small><h2>'+spec.name+'</h2></div></div>'+
      (g.allySpecial(me,key)?'<p>'+K.phrase('Im Bündnis mit {0}. Nur die Grundstufe ist verfügbar.',K.nations[K.units[key].nation].name)+'</p>':'')+
      '<p>'+spec.desc+'</p><div class="cost">'+costRow(spec.cost,t)+(seconds?'<span>'+K.icon('time')+seconds+' s</span>':'')+'</div>'+
      '<div class="techNeed">'+availability(g,e)+'</div>'+K.comparison(g,key)+
      e.links.map(v=>'<div class="techRef"><small>'+v.relation+'</small>'+link(v.id)+'</div>').join('')+routes+
      (e.next.length?'<h3>'+K.t('Führt zu')+'</h3>'+e.next.map(link).join(' '):'')+
      (kind==='Epoche'&&age>1?'<button class="btn" data-do="path-'+age+'">'+K.t('Aufstieg und Vorteile')+'</button>':'')+'</aside>'
    const card=n=>{
      const present=n.kind==='Gebäude'?g.has(me,n.key):n.kind==='Forschung'?g.learned(me,n.key):n.kind==='Ausbau'?g.list(me,'house',true).some(b=>b.floor>=n.spec.dwelling):g.people(me,n.key).length>0
      return '<button data-do="tree-'+n.key+'" class="techTile '+(n===e?'chosen ':'')+(n.reason?'unavailable':'')+'" aria-pressed="'+(n===e)+'">'+img(n.image)+
        '<span>'+n.spec.name+'</span>'+(n.reason?'<i>×</i>':present?'<i>✓</i>':'')+'</button>'
    }
    return '<div class="techIntro">'+g.realm()+' · '+ages[t.age].name+' '+K.t('· ✓ vorhanden oder erforscht · × für dein Volk gesperrt')+'</div>'+
      '<div class="branches"><section class="techScroll" tabindex="0">'+ages.slice(1,g.maxAge+1).map((a,i)=>{
        const epoch='epoch'+(i+1)
        return '<div class="techAge"><button class="techEra '+(key===epoch?'chosen':'')+'" data-do="tree-'+epoch+'">'+roman[i+1]+' · '+a.name+'</button>'+
          ['Gebäude','Einheit','Forschung','Ausbau'].map(kind=>{
            const group=[...entries.values()].filter(n=>n.kind===kind&&n.age===i+1)
            return !group.length?'':'<small>'+(kind==='Einheit'?K.t('Einheiten'):K.t(kind,true))+'</small><div class="techGrid">'+group.map(card).join('')+'</div>'
          }).join('')+'</div>'
      }).join('')+'</section>'+detail+'</div>'
  }
  Object.assign(K,{catalogue,renderTree})
})(globalThis.KF)
