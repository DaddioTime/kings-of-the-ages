'use strict'
// Stable command slots. The simulation still owns requirements, prices,
// queues and completion. A slot only decides which order to present next.
;((K)=>{
  const {techs,buildings,roman}=K
  const panes=K.labels({
    castle:{court:'Burg',allies:'Verbündete'},
    dock:{shipping:'Schifffahrt',fleet:'Kriegsflotte',craft:'Forschung'},
    forge:{troops:'Truppen',general:'Allgemein'},
    university:{fort:'Wehrbau',build:'Bauten',city:'Stadt',ordnance:'Geschütze'}
  })
  const types=new Set(['hall','castle','forge','university','tower'])
  const troopRows=K.labels([
    ['Infanterie','foot','Q','A'],['Schützen','bows','W','S'],['Reiterei','riders','E','D']
  ])
  const school=K.labels({
    fort:[['Türme','keeps','A','Alle Wachtürme'],['Mauern und Tore','flagstone','S'],['Schutzplätze','belfry','D']],
    build:[['Haltbarkeit',['masonry','vault'],'F'],['Bauzeit','scaffold','G'],['Wohnraum','district','H']],
    ordnance:[['Ballistik','ballistics','Q'],['Schwarzpulver','powder','W'],['Küstenwache','heated','E']],
    city:[['Heilung','hospice','Y'],['Sicht','observatory','X'],['Ertrag','canals','C']]
  })
  const canShow=(g,b,list)=>g.settings.heritage&&(types.has(b.type)||b.type==='workshop'&&g.settings.edition>=98||b.type==='dock'&&g.settings.edition>=99)&&
    list.every(o=>o.kind==='building'&&o.team===g.me&&o.done&&o.type===b.type)
  function eraHint(g,t){
    const next=t.age+1
    const missing=g.missingRoutes(g.me,next)
    if(!missing.length||missing.some(r=>!r.length))return ''
    if(next===2)return (K.ages[next].count-Math.min(...missing.map(r=>r.length)))+' / '+K.ages[next].count+' '+K.t('Gebäude',true)
    const single=missing.find(r=>r.length===1)
    return single?K.phrase('{0} fehlt',buildings[single[0]].name):K.t('Gebäude fehlen')
  }
  function fill(g,b,{train,add,classic,template}){
    const t=g.teams[g.me],type=b.type,nation=g.nation()
    const orders=new Map(g.allOrders().map(o=>[o.q.type,o]))
    const allied=type==='castle'?g.alliedTroops(b.team):[]
    let band
    function group(title,kind='study',pane=allied.length&&kind!=='tools'?'court':''){
      band={title,kind,pane}
    }
    function place(a){
      if(a)a.band=band
      return a
    }
    const command=(...args)=>place(add(...args))
    function study(ids,key,caption='',hint='',source=type){
      const stages=(Array.isArray(ids)?ids:[ids]).filter(k=>buildings[source].research.includes(k)&&
        techs[k].age<=g.maxAge&&!g.restricted(g.me,k))
      if(!stages.length)return
      const learned=k=>g.learned(g.me,k)
      const id=stages.find(k=>!learned(k))||stages.at(-1)
      const linked=source!==type,producers=linked?g.list(g.me,source,true):null
      const a=place(train(id,key,techs[id].name,'',!!techs[id].line,producers))
      a.done=learned(id)
      a.order=orders.get(id)
      a.hint=hint
      if(stages.length>1){
        a.binding=stages[0]
        a.stages=stages.map(k=>learned(k)?'done':k===id?'next':'later')
        if(caption)a.caption=caption+' '+roman[stages.indexOf(id)+1]
      }
      if(linked){
        // Resolve again on dispatch. In a network game a building may
        // disappear between drawing a command and receiving the click.
        a.source=source
        a.hint=buildings[source].name+' · '+roman[techs[id].age]
        if(!producers.length&&!a.done){
          a.hint=K.phrase('{0} fehlt',buildings[source].name)
          a.error=K.phrase('Baue zuerst {0} ab Stufe {1}.',source==='university'?K.t('eine Universität'):K.t('eine Burg'),roman[buildings[source].age])
        }
      }else if(!a.hint&&techs[id].age>t.age)a.hint=K.t('Ab Stufe')+' '+roman[techs[id].age]
      if(a.done){a.error=K.t('Schon erforscht.');a.hint=K.t('Abgeschlossen')}
      if(a.order)a.hint=a.order.index?K.t('Wartet'):K.t('In Arbeit')
    }
    if(type==='forge'){
      for(const [title,unit,power,vest] of troopRows){
        group(title,'study','troops')
        study([1,2,3].map(n=>unit+'Power'+n),power,K.t('Stärke'))
        study([1,2,3].map(n=>unit+'Vest'+n),vest,K.t('Schutz'))
      }
      group(K.t('Angriff'),'study','general');study('steel','F')
      group(K.t('Rüstung'),'study','general');study('mail','G')
    }else if(type==='university'){
      for(const [page,fields] of Object.entries(school)){
        for(const [title,ids,key,hint] of fields){
          group(title,'study',page)
          study(ids,key,'',hint)
        }
      }
    }else if(type==='dock'){
      const available=g.training(b)
      const boat=(id,key)=>{if(available.includes(id))place(train(id,key))}
      group(K.t('Fischfang'),'train','shipping');boat('fishing',classic?'F':'Q')
      group(K.t('Transport'),'train','shipping');boat('ferry',classic?'B':'W')
      group(K.t('Handel'),'train','shipping');boat('merchant',classic?'M':'E')
      group(K.t('Geleitschutz'),'train','fleet')
      boat('cutter','A');boat('galley',classic?'G':'S');boat('flagship','D')
      group(K.t('Nahkampf'),'train','fleet');boat('fireShip',classic?'S':'F');boat('blastShip','X')
      group(K.t('Belagerung'),'train','fleet');boat('galleon','H')
      group(K.t('Fischfang'),'study','craft');study('nets','J');study('baskets','K')
      group(K.t('Schiffbau'),'study','craft');study('sails','L');study('holds','N')
      group(K.t('Kriegsflotte'),'study','craft');study('hulls','C');study('admiralty','U')
    }else if(type==='workshop'){
      const available=g.training(b)
      group(K.t('Belagerung'),'train')
      if(available.includes('ram'))place(train('ram',classic?'R':'Q'))
      if(available.includes('engine'))place(train('engine','W'))
      group(K.t('Geschütze'),'train')
      for(const [id,key] of [['onager','E'],['scorpion',classic?'Q':'R'],['bombard','X']])if(available.includes(id))place(train(id,key))
      group(K.t('Forschung'));study('heavy','A');study('torsion','S')
    }else if(type==='tower'){
      group(K.t('Ausbau'));study('keeps','A','','','university')
      group(K.t('Schussfolge'));study('volley','G','','','castle')
    }else if(type==='castle'){
      group(K.t('Ausbildung'),'train')
      for(const id of g.training(b)){
        if(allied.includes(id))continue
        const key=id==='guard'?(classic?'S':'Q'):id==='knight'?(classic?'N':'W'):'E'
        const unit=place(train(id,key))
        // The adjacent research slot already spells out the elite rank.
        // Keep the training label stable, even on the narrowest screen.
        if(id===nation?.special&&g.learned(g.me,nation.elite))unit.elite=true
      }
      if(nation){
        const n=g.settings.civilizations[g.me]
        group(nation.name,'national')
        study('elite'+n,'A');study('charter'+n,classic?'W':'S');study('grant'+n,'D')
      }
      group(K.t('Burg'));study('royal','F');study('volley','G')
      for(const [i,id] of allied.entries()){
        const n=K.nations[K.units[id].nation]
        if(allied.length<=4)group(n.name,'train','allies')
        else if(i%2===0)group(K.t('Spezialeinheiten'),'train','allies')
        const a=place(train(id,'XJKLUIO'[i]))
        if(allied.length>4)a.hint=n.name
      }
    }else if(type==='hall'){
      group(K.t('Ausbildung'),'train')
      place(train('villager',classic?'C':'Q'))
      if(g.settings.dynasty&&(template||g.has(g.me,'mill')))command('fields',K.t('Äcker'),'field','E')
      group(K.t('Befehle'),'orders')
      command('build',K.t('Bauen'),'hammer','B')
      command('rally',K.t('Treffpunkt'),'rallyFlag','T')
      command('bell',t.alarm?K.t('Entwarnung'):K.t('Dorfglocke'),'townBell','A',t.alarm)
      group(K.t('Forschung'))
      study('loom','D')
      if(template||t.age>=2||g.settings.edition>=101){
        study(['basket','barrow','handcart'],'S')
        study(['watch','patrols'],'W')
      }
      group(K.t('Zeitalter'),'advance')
      if(t.age<g.maxAge){
        const a=place(train('age','Z',K.t('Aufstieg'),'crown',true))
        a.order=orders.get('age')
        a.hint=a.order?K.t('In Arbeit'):eraHint(g,t)
      }else command('technology',K.t('Zeitalter'),'crown','U')
    }
    // Secondary orders stay apart from research, including on both tabs
    // of a damaged forge and when the garrison needs to be released.
    group(K.t('Befehle'),(type==='castle'?allied.length:panes[type]||type==='hall')?'tools':'orders')
    if(type==='dock')command('council',K.t('Kronrat'),'treaty','F8')
    if(type==='castle'||type==='workshop'||type==='dock')command('rally',K.t('Treffpunkt'),'rallyFlag','T')
    if(type==='hall'&&g.settings.dynasty&&(template||g.list(g.me).some(o=>o.garrison?.some(u=>u.type==='villager'||u.type==='fishing'))||
      g.people(g.me).some(u=>u.job==='shelter')))command('resumeShift',K.t('Alle zur Arbeit'),'villager0','R')
    if(b.garrison?.length)command('leave',K.t('Heraus'),'back',type==='hall'?'G':'V')
    if(b.hp<g.stats(b).max-.5)command('repair',K.t('Reparieren'),'hammer',type==='university'?'R':'Y')
    if(type!=='hall'||b.id!==t.home)command('demolish',K.t('Abreissen'),'remove','Entf')
  }
  // Bind all slots before filtering. Only commands on the visible page
  // are dispatched. In particular a hidden F must not buy Feinstahl.
  function visible(hud,type,actions){
    if(hud.game.settings.edition>=101&&['forge','university'].includes(type)){
      hud.deckPanes=[];hud.deckPane=''
      return actions
    }
    const available=Object.keys(panes[type]||{}).filter(id=>actions.some(a=>a.band.pane===id))
    hud.deckPanes=available
    if(!available.includes(hud.deckPane))hud.deckPane=available[0]||''
    return available.length?actions.filter(a=>!a.band.pane||a.band.pane===hud.deckPane):actions
  }
  function markup(hud,type,actions){
    const groups=new Map(),tools=[]
    actions.forEach((a,i)=>{
      const band=a.band,button=hud.actionMarkup(a,i,true)
      if(band.kind==='tools'){tools.push(button);return}
      if(!groups.has(band))groups.set(band,[])
      groups.get(band).push(button)
    })
    const nav=hud.deckPanes.map(id=>'<button data-do="deck-'+id+'" aria-pressed="'+(hud.deckPane===id)+'">'+panes[type][id]+'</button>').join('')
    const tray=tools.length?'<div class="deckTools" role="group" aria-label="'+K.t('Weitere Befehle')+'" data-count="'+tools.length+'">'+tools.join('')+'</div>':''
    const tabs=nav?'<div class="deckTabs" role="group" aria-label="'+K.t('Forschungsbereich')+'">'+nav+tray+'</div>':''
    const bands=Array.from(groups,([{title,kind},items])=>
      '<div class="commandBand '+kind+'" role="group" aria-label="'+title+'" data-count="'+items.length+'" style="--rows:'+items.length+'">'+
        '<span class="bandName" aria-hidden="true">'+title+'</span>'+items.join('')+'</div>').join('')
    return tabs+'<div class="deckGroups">'+bands+(nav?'':tray)+'</div>'
  }
  function details(a,label){
    const steps=a.stages?'<span class="ranks" aria-hidden="true">'+a.stages.map(state=>'<i class="'+state+'"></i>').join('')+'</span>':''
    const note=a.hint?'<span class="deckHint">'+a.hint+'</span>':''
    const clock=a.order?'<span class="deckTime"></span>':''
    const compact=['fr','it','es'].includes(K.language.text)
    if(compact&&a.id==='rally')label=K.t('Sammelpunkt')
    if(compact&&a.id==='bell'&&label===K.t('Dorfglocke'))label=K.t('Glocke')
    return '<span class="deckName'+(a.elite?' elite':'')+'">'+(a.caption||label)+'</span>'+steps+note+clock
  }
  // Refresh countdowns in place so an order finishing in another queue
  // never tears a hovered or pressed command out from under the pointer.
  function progress(root,actions){
    for(const el of root.querySelectorAll('.deckTime')){
      const button=el.closest('button')
      const order=actions[+button.dataset.do.slice(4)].order
      const label=order.left+' s'
      if(el.textContent!==label)el.textContent=label
      button.style.setProperty('--progress',Math.min(100,100*order.q.elapsed/order.q.time).toFixed(1)+'%')
    }
  }
  function studies(g,b,keys,train){
    const orders=new Map(g.allOrders().map(o=>[o.q.type,o]))
    for(const [i,{stages}] of g.studies(b,true,true).entries()){
      const id=stages.find(k=>!g.learned(b.team,k))||stages.at(-1)
      const a=train(id,keys[i],techs[id].name,'',!!techs[id].line)
      if(!a)continue
      a.done=g.learned(b.team,id)
      a.order=orders.get(id)
      if(stages.length>1){
        if(!techs[id].line)a.binding=stages[0]
        a.stages=stages.map(k=>g.learned(b.team,k)?'done':k===id?'next':'later')
      }
      if(a.done){a.error=K.t('Schon erforscht.');a.hint=K.t('Abgeschlossen')}
      else if(a.order)a.hint=a.order.index?K.t('Wartet'):K.t('In Arbeit')
      else if(techs[id].age>g.teams[b.team].age)a.hint=K.t('Ab Stufe')+' '+roman[techs[id].age]
    }
  }
  K.commandDeck={panes,canShow,fill,visible,markup,details,progress,studies}
})(globalThis.KF)
