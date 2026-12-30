'use strict'
// Keep the original action indices for clicks, remapped shortcuts
// and context help. The inspector changes without replacing any button.
;((K)=>{
  const utility=new Set(['rally','demolish','leave','repair','resumeShift','council','cancelRun'])
  const token=a=>a.binding||K.techs[a.id]?.line&&'upgrade_'+K.techs[a.id].line||a.id
  // A missing technology must leave its column free, even in a restricted
  // tech tree. Use the actual actions so that the hotkeys and indices match.
  function forgeRows(main,render){
    const groups=new Map()
    for(const entry of main){
      const key=entry.band.pane==='general'?K.t('Zusätze'):entry.band.title
      if(!groups.has(key))groups.set(key,['',''])
      groups.get(key)[entry.right?1:0]=render(entry)
    }
    return '<div class="forgeRows">'+[...groups].map(([name,columns])=>
      '<div class="forgePair" role="group" aria-label="'+K.escapeText(name)+'">'+
      '<span class="troopName">'+K.escapeText(name)+'</span>'+columns.map(x=>x||'<span></span>').join('')+'</div>').join('')+'</div>'
  }
  function markup(hud,b,actions){
    const main=[],edge=[]
    for(const [i,a] of actions.entries()){
      const side=utility.has(a.id)
      const kind=side?'tools':a.id==='age'||a.id==='technology'?'advance':K.units[a.id]?'train':K.techs[a.id]?'study':'orders'
      // The forge has two parallel ranks per troop family.
      const band=a.band||{kind,title:a.name}
      const right=/Vest\d$/.test(a.id)||a.id==='mail'
      const caption=b.type==='forge'&&band.pane==='troops'?
        (right?K.t('Schutz'):K.t('Angriff'))+' '+K.roman[+a.id.slice(-1)]:a.caption
      const slot=hud.actionMarkup({...a,band,caption},i,true)
      const group=side?edge:main
      group.push({kind,slot,band,right})
    }
    const tabs=hud.deckPanes.map(id=>'<button data-do="deck-'+id+'" aria-pressed="'+(hud.deckPane===id)+'">'+K.commandDeck.panes[b.type][id]+'</button>').join('')
    const render=({kind,slot})=>'<div class="panelSlot '+kind+'">'+slot+'</div>'
    const n=main.length,cols=n>6?Math.ceil(n/3):Math.max(2,Math.ceil(n/2))
    const rows=Math.max(1,Math.ceil(n/cols))
    const growth=!n&&b.type==='house'&&hud.game.settings.heritage?hud.houseGrowth(b):''
    return '<div class="mainOrders" data-count="'+n+'" data-rows="'+rows+'" data-columns="'+cols+'" style="--cols:'+cols+';--rows:'+rows+'">'+
      (tabs?'<div class="panelTabs" role="group" aria-label="'+K.t('Forschungsbereich')+'">'+tabs+'</div>':'')+
      (n&&b.type==='forge'?forgeRows(main,render):n?'<div class="orderTiles">'+main.map(render).join('')+'</div>':growth)+'</div>'+
      '<section id="orderInspector" class="orderInspector" aria-label="'+K.t('Details')+'"></section>'+
      (edge.length?'<div class="edgeOrders" data-n="'+edge.length+'" role="group" aria-label="'+K.t('Weitere Befehle')+'">'+edge.map(render).join('')+'</div>':'')
  }
  function unitHint(id,desc){
    if(id==='guard')return K.t('Stark gegen Rammböcke')
    if(id==='spear')return K.t('Stark gegen Reiter')
    if(id==='archer')return K.t('Stark gegen Speerträger')
    if(id==='knight'||id==='skirm')return K.t('Stark gegen Schützen')
    if(id==='ram'||id==='engine'||id==='elephant'||id==='warden')return K.t('Stark gegen Gebäude')
    if(id==='gunner')return K.t('Stark gegen Infanterie')
    if(id==='scout'||K.riders.has(id))return K.t('Stark gegen Plänkler')
    if(id==='fireShip')return K.t('Stark gegen Schiffe')
    return desc||''
  }
  const val=n=>typeof n==='number'?String(Math.round(n*100)/100).replace('.',K.language.decimal||','):n
  const stat=(label,value,detail='')=>'<span'+(detail?' title="'+K.escapeText(detail)+'"':'')+'><small>'+K.escapeText(label)+'</small><b>'+val(value)+'</b></span>'
  function duration(gameSeconds,speed){
    const real=Math.round(gameSeconds/speed)
    const label=speed===1?K.t('Dauer'):K.t('Echtzeit')
    return stat(label,(speed===1?'':'≈ ')+real+' s')
  }
  function panel(hud,b,a){
    const g=hud.game,id=g.me,t=hud.t,s=a.spec
    const unit=K.units[a.id],tech=K.techs[a.id]
    const title=a.id==='age'?a.name+' '+K.roman[t.age+1]:s?.name||a.name
    const cost=s?.cost||a.cost
    const speed=hud.app.speed||1
    const seconds=s&&!a.done&&Math.ceil(g.orderTime(id,a.id,s))
    const time=seconds?duration(seconds,speed):''
    let description=s?.desc||a.desc||hud.describe(a.id)?.[1]||''
    let values='',tip=''
    if(unit&&s){
      // Use the same rank, nation, research, age and local aura as a new
      // unit at this production site. Never add a temporary unit to play.
      const v=g.stats({kind:'unit',type:a.id,team:id,hp:s.hp,x:b.x,y:b.y})
      const defence=v.pierce!=null&&v.pierce!==v.armor?v.armor+' / '+v.pierce:v.armor
      values=stat(v.heal?K.t('Heilung'):v.attack?K.t('Angriff'):K.t('Tempo'),v.heal||v.attack||v.speed)+
        stat(K.t('Rüstung'),defence,typeof defence==='string'?K.t('Nah- / Fernschutz'):'')+stat(K.t('Leben'),v.max)+time
      tip=unitHint(a.id,description)
      if(v.range>50)tip=K.t('Reichweite')+' '+val(v.range)+(tip?' · '+tip:'')
    }else if(tech){
      const change=K.compare(g,a.id,id)
      const rows=change?.details||[]
      const grouped=rows.length>1&&rows[0].label===rows[1].label&&rows[0].group&&rows[1].group
      const changes=rows.slice(0,2).map(o=>stat(grouped?o.group:o.label,val(o.left)+' → '+val(o.right),o.group?o.group+' · '+o.label:o.label))
      values=changes.join('')+time
      if(a.id==='steel')description=K.t('+20 % Schaden für Fussvolk und Reiter')
      if(a.id==='mail')description=K.t('+2 Rüstung für Fussvolk und Reiter')
      tip=a.source?K.buildings[a.source].name+' · '+description:description
    }else{
      values=time
      tip=description||a.hint||''
    }
    // Reuse the exact deficit computed by the order validator. Leave the
    // full sentence on the command tooltip and keep the inspector compact.
    const missing=a.deficit?K.phrase('Fehlt noch · {0}',K.format(a.deficit.items?K.list(a.deficit.items):a.deficit)):a.error
    const status=a.done?K.t('Abgeschlossen'):a.order?(a.order.index?K.t('Wartet'):K.t('In Arbeit'))+' · '+a.order.left+' s':missing||''
    const clock=seconds&&speed!==1?'<span class="orderTime" title="'+K.speedLabel(speed)+'">'+K.icon('time')+
      K.phrase('{0} Spielsek.',seconds)+'</span>':''
    const bill=cost&&!a.done&&!a.order?K.resources.filter(k=>cost[k]).map(k=>'<span'+
      (cost[k]>t.resources[k]+.00001?' class="insufficient"':'')+'>'+K.img(k)+'<b>'+cost[k]+'</b><span>'+K.names[k]+'</span></span>').join(''):''
    return '<div class="orderTitle">'+K.escapeText(title)+'</div>'+
      (tip?'<div class="orderNote" title="'+K.escapeText(tip)+'">'+K.escapeText(tip)+'</div>':'')+
      (values?'<div class="orderValues">'+values+'</div>':'')+
      (bill||clock?'<div class="orderBill">'+bill+clock+'</div>':'')+
      (status?'<div class="orderState'+(a.done?' success':a.error&&!a.order?' missing':'')+'">'+K.escapeText(status)+'</div>':'')
  }
  function overview(hud,b){
    const g=hud.game,stats=g.stats(b),spec=K.buildings[b.type]
    const slots=g.places(b),housing=b.type==='house'&&g.settings.heritage
    const values=(slots?stat(K.t('Wohnraum'),'+'+slots):'')+
      (stats.attack?stat(K.t('Angriff'),stats.attack):'')+
      stat(K.t('Rüstung'),stats.armor||0)+stat(K.t('Leben'),stats.max)
    const note=housing?K.t('Wächst mit jedem Zeitalter.'):spec.desc||''
    return '<div class="orderTitle">'+K.escapeText(spec.name)+'</div><div class="orderValues">'+values+
      '</div><div class="orderNote" title="'+K.escapeText(note)+'">'+K.escapeText(note)+'</div>'
  }
  function update(hud,b,el){
    const target=el.querySelector('.orderInspector')
    if(!target||b?.kind!=='building'||b.team!==hud.game.me)return
    const list=hud.actions
    const fallback=list.find(a=>a.cat==='queue'&&!a.done)||list.find(a=>!utility.has(a.id))
    const a=b.id===hud.inspectSite&&list.find(o=>token(o)===hud.inspectCommand)||fallback
    const index=list.indexOf(a),t=hud.t
    const key=[index,a?.id,a?.error,a?.done,a?.order?.left,a?.order?.index,t.age,t.learned.length,K.language.text,hud.app.speed,
      a?.spec?.cost&&Object.keys(a.spec.cost).map(k=>Math.floor(t.resources[k])<a.spec.cost[k]),
      K.units[a?.id]?Math.floor(hud.game.tick/20):''].join('|')
    if(target.dataset.state===key)return
    target.dataset.state=key
    target.innerHTML=a?panel(hud,b,a):overview(hud,b)
    const button=el.querySelector('[data-do="act-'+index+'"]')
    for(const previous of el.querySelectorAll('.inspecting')){
      previous.classList.remove('inspecting');previous.removeAttribute('aria-describedby')
    }
    if(button){button.classList.add('inspecting');button.setAttribute('aria-describedby',target.id)}
  }
  function bind(hud,el,queue){
    const inspect=e=>{
      const slot=e.target.closest('.orderPanel [data-do^="act-"]')
      if(!slot||hud.page)return
      const a=hud.actions[+slot.dataset.do.slice(4)],b=hud.app.first()
      if(!a||!b)return
      hud.inspectSite=b.id;hud.inspectCommand=token(a)
      update(hud,b,el)
    }
    for(const k of ['pointerover','focusin','pointerdown'])el.addEventListener(k,inspect)
    // Never leave the destructive tool marked as the default command
    // after moving the mouse away from a passive building.
    const leave=e=>{
      if(!e.target.closest('.orderPanel .edgeOrders')||e.relatedTarget?.closest?.('.orderPanel .edgeOrders'))return
      hud.inspectSite=null
      update(hud,hud.app.first(),el)
    }
    for(const k of ['pointerout','focusout'])el.addEventListener(k,leave)
    // Dragging is deliberately local to one building. Commands carry both
    // serials, so a concurrent completion can never cancel the next unit.
    let drag=null
    const item=e=>e.target.closest('[data-order][draggable="true"]')
    const end=()=>{
      drag=null
      for(const node of queue.querySelectorAll('.dragOrder,.dropOrder'))node.classList.remove('dragOrder','dropOrder')
    }
    const reorder=(source,dest,focus=false)=>{
      if(!source||!dest||source===dest||source.dataset.queue!==dest.dataset.queue)return
      const serial=+source.dataset.order
      const r=hud.app.issue('queueMove',{target:+source.dataset.queue,serial,dest:+dest.dataset.order})
      if(r.error)hud.app.warn(r.error)
      else{hud.app.refresh();if(focus)queue.querySelector('[data-order="'+serial+'"]')?.focus({preventScroll:true})}
    }
    queue.addEventListener('dragstart',e=>{
      const node=item(e)
      if(!node)return
      drag=node;hud.hideTip()
      e.dataTransfer.setData('text/plain',node.dataset.order)
      e.dataTransfer.effectAllowed='move'
      node.classList.add('dragOrder')
    })
    queue.addEventListener('dragover',e=>{
      const node=item(e)
      if(!drag||!node)return
      e.preventDefault()
      queue.querySelector('.dropOrder')?.classList.remove('dropOrder')
      if(node!==drag)node.classList.add('dropOrder')
    })
    queue.addEventListener('drop',e=>{if(drag){e.preventDefault();reorder(drag,item(e));end()}})
    queue.addEventListener('dragend',end)
    queue.addEventListener('keydown',e=>{
      const node=item(e)
      if(!node||!e.altKey||!['ArrowLeft','ArrowRight'].includes(e.key))return
      e.preventDefault();e.stopPropagation()
      reorder(node,e.key==='ArrowLeft'?node.previousElementSibling:node.nextElementSibling,true)
    })
  }
  K.orderPanel={bind,markup,update}
})(globalThis.KF)
