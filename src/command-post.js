'use strict'
// All inputs are local until the player confirms a policy. The room host
// and replay reader validate the very same order as the offline game.
;((K)=>{
  const {$,img}=K
  const button=(key,text,cls='',extra='')=>'<button type="button" class="btn '+cls+'" data-do="'+key+'" '+extra+'>'+text+'</button>'
  const check=(name,label,on)=>'<label class="fieldCheck"><input type="checkbox" name="'+name+'" '+(on?'checked':'')+'>'+label+'</label>'
  const number=(name,n,limit,title)=>'<input name="'+name+'" type="number" step="1" min="0" max="'+limit+'" value="'+n+'" aria-label="'+title+'" required>'
  const row=(...buttons)=>'<div class="row">'+buttons.join('')+'</div>'
  const back=()=>button('resume',K.t('Zurück ins Spiel'),'primary')
  const candidates=app=>app.chosen().filter(u=>u.kind==='unit'&&u.team===app.game.me&&u.hp>0&&!u.inside&&K.musterTypes.includes(u.type))
  const army=app=>app.game.fieldArmy(app.game.me)
  function rosterGroups(g){
    const groups={all:[],whole:[],post:[],partner:[],relic:[],retreat:[]}
    for(const u of g.army(g.me)){
      if(u.inside)continue
      const reason=g.fieldReserve(u)
      groups[reason||'all'].push(u)
      if(!reason||reason==='post')groups.whole.push(u)
    }
    return groups
  }
  function status(g,u){
    if(u.lastAction?.key==='blocked'&&u.lastAction.until>g.clock)return 'block'
    if(g.retreating(u)&&(u.job==='walk'||u.job==='march'))return 'retreat'
    if(u.waitBoat||u.job==='embark')return 'boat'
    if(u.focus||u.counter||u.working&&u.job==='attack'||u.breach)return 'fight'
    if(u.guard||u.duty||u.stance==='stand')return 'defend'
    if(u.rejoining||u.transit||u.order||u.operation||['march','attack'].includes(u.job))return 'march'
    if(u.follow||u.rearguard||u.job!=='idle')return 'aid'
    return 'idle'
  }
  const eligible=u=>!u.guardPost&&!u.relic&&K.units[u.type]?.attack
  function guardPosts(app){
    const g=app.game,t=g.teams[g.me]
    if(!(g.settings.edition>=101))return ''
    const {living,queued}=g.guardRoster(g.me)
    const assigned=k=>living.filter(u=>u.guardPost===k)
    const own=candidates(app).filter(eligible)
    const entries=(t.guards||[]).map(p=>{
      const n=assigned(p.serial).length,training=queued.filter(o=>o.guardPost===p.serial).length
      const target=Object.values(p.counts).reduce((a,b)=>a+b,0)
      const title=K.t('Posten')+' '+p.serial+' · '+n+' / '+target+(training?' (+'+training+')':'')
      return '<div>'+button('field-post-'+p.serial,img('tower')+title)+button('field-take-'+p.serial,K.t('Wache mitnehmen'))+'</div>'
    }).join('')
    return '<section class="postRoster"><div class="fieldIntro"><b>'+K.t('Dorfwache')+' · '+living.length+'</b>'+
      (own.length?button('field-station',K.phrase('Posten setzen · {0}',own.length)):'')+
      button('field-train',K.t('Belagerung begleiten')+' · '+(t.escortSiege?K.t('An'):K.t('Aus')),t.escortSiege?'selected':'')+'</div>'+
      '<p class="tiny">'+K.t('F lässt die Wache am Posten. Ersatz kostet den normalen Preis und beachtet deine Reserve.')+'</p>'+
      (entries?'<div class="villagePosts">'+entries+'</div>':'')+'</section>'
  }
  function adviseRoute(app,apply=false){
    const g=app.game,hud=app.hud,v=app.view,selected=candidates(app)
    const prev=apply?v.inspectedPath:null
    const troops=(selected.length?selected:army(app)).filter(u=>status(g,u)==='block'&&u.lastAction?.point&&!u.guardPost)
    const lead=prev?troops.find(u=>u.id===prev.lead):troops[0]
    const stale=apply&&(!prev||prev.until<performance.now()||!lead||prev.revision!==g.nav.revision)
    const suggestion=!stale&&lead&&(apply?prev:g.nav.detour(lead,lead.lastAction.point))
    if(hud.page)hud.close()
    if(!suggestion)return app.warn(K.t('Kein bekannter Umweg. Erkunde die Flanke.'),'flag')
    const group=troops.filter(u=>K.dist2(u,lead)<480**2&&K.dist2(u.lastAction.point,lead.lastAction.point)<190**2&&
      (!apply||prev.ids.includes(u.id)))
    const ids=group.map(u=>u.id)
    if(apply){
      v.inspectedPath=null
      const target=suggestion.wall&&g.get(suggestion.wall)
      if(suggestion.wall&&(!target||!g.hostile(g.me,target.team)||!g.visible(target)))return app.warn(K.t('Ziel ausser Sicht'))
      const result=target?app.issue('attack',{ids,target:target.id}):app.issue('engage',{ids,point:suggestion.point})
      if(result.error)app.warn(result.error)
      else app.pointFx(target||suggestion.point,'attack')
      return
    }
    app.select(group,{quiet:true})
    v.inspectedPath={...suggestion,ids,lead:lead.id,revision:g.nav.revision,until:performance.now()+12000}
    v.focus(suggestion.point)
    const label=suggestion.wall?K.t('Mauer angreifen'):suggestion.kind==='stage'?K.t('Zur Flanke vorrücken'):K.t('Umweg nehmen')
    hud.suggest('field-acceptRoute','flag',label+' · '+ids.length,K.t('Klicken, um den Befehl zu geben.'),11500)
  }
  function roster(app){
    const g=app.game,m=g.teams[g.me].muster,sel=candidates(app),groups=rosterGroups(g)
    const {all,whole}=groups,list=sel.length?sel:all
    const labels={partner:K.t('Dein Mitspieler'),retreat:K.t('Rückzug'),relic:K.t('Reliquien')}
    const other=Object.keys(labels).filter(k=>groups[k].length).map(k=>
      button('field-reserve-'+k,'<strong>'+groups[k].length+'</strong>'+labels[k],'state '+k)).join('')
    const states={fight:K.t('Im Kampf'),march:K.t('Unterwegs'),defend:K.t('Verteidigen'),block:K.t('Weg blockiert'),
      retreat:K.t('Rückzug'),boat:K.t('Zum Ufer'),aid:K.t('Unterstützen'),idle:K.t('Ohne Auftrag')}
    const bins=(items,by,labels,cls)=>items.map(k=>{
      const n=list.filter(u=>by(u)===k).length
      return n?button('field-'+cls+'-'+k,'<strong>'+n+'</strong>'+labels(k),cls+' '+k):''
    }).join('')
    return '<div class="fieldPane"><div class="fieldIntro"><b>'+(sel.length?K.t('Auswahl'):K.t('Heer'))+' · '+list.length+'</b>'+
      button('field-all',K.t(other||whole.length>all.length?'Feldheer':'Ganzes Heer')+' · '+all.length,'',all.length?'':'disabled')+
      (whole.length>all.length?button('field-whole',K.t('Heer mit Dorfwache')+' · '+whole.length,'',
        'title="'+K.t('Nach dem Einsatz kehren die Wachen an ihren Posten zurück.')+'"'):'')+'</div>'+
      (list.length?'<div class="fieldStats">'+bins(Object.keys(states),u=>status(g,u),k=>states[k],'state')+'</div>'+
      '<div class="fieldTypes">'+bins([...new Set(list.map(u=>u.type))],u=>u.type,k=>img(g.art(k))+g.level(k,g.me).name,'kind')+'</div>'+
      '<p class="tiny">'+K.t('Gruppe anklicken, um sie auszuwählen und zu zeigen. Alt zeigt die Wege der Auswahl.')+'</p>':
      g.teams[g.me].guards?.length||other?'':'<p>'+K.t('Bilde zuerst Truppen in einer Kaserne aus.')+'</p>')+
      (other?'<div class="fieldStats">'+other+'</div>':'')+
      (g.settings.edition>=101&&list.some(u=>status(g,u)==='block'&&u.lastAction?.point&&!u.guardPost)?
        row(button('field-route',K.t('Umweg anzeigen'),'selected')):'')+
      guardPosts(app)+row(button('muster',K.t('Verstärkung')+' · '+(m?.active?K.t('Aktiv'):K.t('Aus')),'selected'),
        button('perimeter',K.t('Dorfverteidigung prüfen')),back())+'</div>'
  }
  function policy(app){
    const g=app.game,id=g.me,t=g.teams[id],m=t.muster||K.newMuster(),totals=g.musterCounts(id),sel=candidates(app)
    const cap=g.limit
    const unit=k=>{
      const title=g.level(k,id).name
      return '<label>'+img(g.art(k))+'<span>'+title+'<small>'+K.costRow(g.priceFor(k,id).cost,t)+'</small></span>'+
        '<b>'+(totals.live[k]||0)+(totals.queued[k]?' + '+totals.queued[k]:'')+'</b>'+number('goal-'+k,m.counts[k]||0,cap,title)+'</label>'
    }
    return '<form class="fieldPane" id="reinforce">'+
      '<div class="fieldIntro">'+check('active',K.t('Verluste automatisch ersetzen'),m.active)+
      button('field-copy',K.t('Auswahl übernehmen'),'',''+(sel.length?'':'disabled'))+'</div>'+
      '<div class="fieldCaption"><span>'+K.t('Bestand + Ausbildung → Soll im ganzen Reich')+'</span><output id="fieldTotal"></output></div>'+
      '<div class="fieldGoals">'+g.musterOptions(id).map(unit).join('')+'</div>'+
      '<div class="fieldReserve"><b>'+K.t('Vorräte zurückhalten')+'</b>'+K.resources.map(k=>'<label>'+img(k)+number('keep-'+k,m.reserve[k],99999,K.names[k])+'</label>').join('')+'</div>'+
      '<div class="fieldChecks">'+check('link',sel.length?K.t('Zur Auswahl nachrücken')+' · '+sel.length:K.t('Bisherigem Trupp folgen'),!!m.links.length)+
      check('retreat',K.t('Verwundete ab 25 % Restleben zurückziehen'),m.retreat)+'</div>'+
      '<p class="tiny">'+K.t('Nur freie Gebäude bilden aus. Abbrechen einer Verstärkung pausiert den Ersatz.')+'</p>'+
      '<div role="alert" id="fieldError"></div>'+row(button('fieldArmy',K.t('Zurück')),button('field-pause',K.t('Ersatz pausieren'),'',m.active?'':'hidden'),button('field-apply',K.t('Übernehmen'),'primary'))+'</form>'
  }
  function bindPolicy(app,el){
    const g=app.game,m=g.teams[g.me].muster,form=el.querySelector('#reinforce'),inputs=form.elements
    const goals=[...form.querySelectorAll('[name^=goal-]')]
    const update=()=>{
      const n=goals.reduce((total,inpt)=>total+Number(inpt.value),0)
      $('fieldTotal').textContent=n+' / '+g.limit
      $('fieldError').textContent=n>g.limit?K.t('Die Sollstärke überschreitet das Bevölkerungslimit.'):
        !n&&inputs.active.checked?K.t('Lege zuerst die gewünschte Truppenstärke fest.'):''
      form.querySelector('[data-do="field-apply"]').disabled=!!$('fieldError').textContent
    }
    inputs.link.disabled=!candidates(app).length&&!m?.links.length
    form.oninput=update
    form.onsubmit=e=>{e.preventDefault();app.execute('field-apply')}
    update()
  }
  function savePolicy(app,pause){
    const g=app.game,m=g.teams[g.me].muster,form=$('reinforce')
    if(!form)return
    const fields=form.elements,sel=candidates(app)
    const draft=m?K.copyMuster(m):K.newMuster()
    if(pause)draft.active=false
    else{
      if(!form.reportValidity()||$('fieldError').textContent)return
      draft.active=fields.active.checked
      draft.retreat=fields.retreat.checked
      draft.counts={}
      for(const input of form.querySelectorAll('[name^=goal-]'))if(input.valueAsNumber)draft.counts[input.name.slice(5)]=input.valueAsNumber
      for(const k of K.resources)draft.reserve[k]=fields['keep-'+k].valueAsNumber
      if(!fields.link.checked){draft.links=[];draft.point=null}
      else if(sel.length){
        draft.links=sel.map(u=>u.id)
        draft.point={x:sel[0].x,y:sel[0].y}
      }
    }
    const {error}=app.issue('muster',{muster:draft})
    if(error){$('fieldError').textContent=error;return}
    app.hud.close()
    app.hud.flash(draft.active?K.t('Automatische Verstärkung aktiv.'):K.t('Automatische Verstärkung aus.'),'helm')
  }
  const palette={detour:'#77f5c4',breach:'#ff936f',stage:'#ffcf65',open:'#ff816b',wood:'#ffc058',sea:'#61ccff',fog:'#dbd8f0'}
  function report(app){
    const g=app.game,id=g.me,hud=app.hud,halls=g.list(id,'hall',true)
    const hall=halls.find(b=>b.id===hud.inspectId)||K.nearest(halls,{x:app.view.cx,y:app.view.cy})
    const v=hud.inspection=hall&&g.nav.inspectVillage(hall)
    if(!v)return '<p>'+K.t('Baue zuerst ein Dorfzentrum.')+'</p>'+row(back())
    const labels={open:K.t('Offener Landweg'),wood:K.t('Waldanschluss'),sea:K.t('Landestelle'),fog:K.t('Sichtgrenze')}
    const directions=[K.t('Osten'),K.t('Südosten'),K.t('Süden'),K.t('Südwesten'),K.t('Westen'),K.t('Nordwesten'),K.t('Norden'),K.t('Nordosten')]
    const switcher=halls.length<2?'':'<div class="fieldHalls">'+halls.map((b,i)=>button('field-hall-'+b.id,'#'+(i+1),hall===b?'selected':'')).join('')+'</div>'
    const safe=v.closed,breach=v.approaches.some(a=>a.kind==='open'||a.kind==='sea')
    const result=safe?K.t('Zugänge geschlossen'):breach?K.t('Zugang möglich'):K.t('Prüfung unvollständig')
    return '<div class="fieldPane">'+switcher+'<div class="fieldSurvey"><canvas width="800" height="590" aria-label="'+K.t('Dorfverteidigung')+'"></canvas>'+
      '<div><b style="color:'+(safe?'#ade5be':breach?'#ffad92':'#ffdc8c')+'">'+result+'</b>'+
      '<div class="fieldWays">'+v.approaches.map((a,i)=>button('field-way-'+i,'<i style="background:'+palette[a.kind]+'">'+(i+1)+'</i>'+labels[a.kind]+' · '+directions[a.direction])).join('')+'</div></div></div>'+
      '<p class="tiny">'+K.t('Wege zum Dorfzentrum im erkundeten Umkreis. Holzschlag kann einen Waldanschluss öffnen. Wähle einen Weg, um ihn zu sehen.')+'</p>'+
      (g.settings.edition>=97?K.wallWatch.summary(app):'')+
      row(button('fieldArmy',K.t('Heeresübersicht')),button('field-hall-'+hall.id,K.t('Erneut prüfen')),back())+'</div>'
  }
  function paintReport(app,canvas){
    const {game:g,hud:{inspection:v}}=app,ctx=canvas.getContext('2d')
    const {width:w,height:h}=canvas,zoom=Math.min(w,h/K.ASPECT)/(2*v.reach+180)
    const x0=v.hall.x-w/(2*zoom),y0=v.hall.y-h/(2*zoom)
    ctx.fillStyle='#0e1a29';ctx.fillRect(0,0,w,h)
    ctx.save();ctx.scale(zoom,zoom);ctx.translate(-x0,-y0)
    for(let y=y0;y<y0+h/zoom;y+=12)for(let x=x0;x<x0+w/zoom;x+=16){
      if(x<0||x>=g.W||y<0||y>=g.H||!g.charted({x,y}))continue
      ctx.fillStyle=g.terrain.land(x,y)?'#41593e':'#234f70'
      ctx.fillRect(x,y,17,13)
    }
    for(const p of v.nodes)if(p.amount>0){
      ctx.fillStyle=K.goods[p.type]==='wood'?'#203e32':K.goods[p.type]==='gold'?'#dab461':'#819188'
      ctx.beginPath();ctx.arc(p.x,p.y,p.r||10,0,Math.PI*2);ctx.fill()
    }
    for(const b of v.structures){
      const r=b.r
      ctx.fillStyle=b===v.hall?'#ffe69f':K.isBarrier(b.type)?(v.closed?'#98ecaf':'#f4dbb2'):K.colors[b.team]||'#88786b'
      ctx.beginPath();ctx.moveTo(b.x-r*1.42,b.y);ctx.lineTo(b.x,b.y-r)
      ctx.lineTo(b.x+r*1.42,b.y);ctx.lineTo(b.x,b.y+r);ctx.closePath();ctx.fill()
    }
    ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=3.8/zoom
    for(const a of v.approaches){
      ctx.beginPath()
      for(const p of a.path)ctx.lineTo(p.x,p.y)
      ctx.strokeStyle=ctx.fillStyle=palette[a.kind];ctx.stroke()
    }
    ctx.font='bold '+(18/zoom)+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
    for(const [i,a] of v.approaches.entries()){
      ctx.fillStyle=palette[a.kind];ctx.strokeStyle='#102136';ctx.lineWidth=2/zoom
      ctx.beginPath();ctx.arc(a.point.x,a.point.y,15/zoom,0,Math.PI*2);ctx.fill();ctx.stroke()
      ctx.fillStyle='#111d2a';ctx.fillText(i+1,a.point.x,a.point.y+1/zoom)
    }
    const home=app.view.images[g.art('hall',g.me,v.hall)]
    if(home?.width){
      const k=74/zoom
      ctx.drawImage(home,v.hall.x-k/2,v.hall.y-k*.65,k,k*home.height/home.width)
    }
    ctx.restore()
    canvas.onclick=e=>{
      const b=canvas.getBoundingClientRect()
      const p={x:x0+(e.clientX-b.left)*w/b.width/zoom,y:y0+(e.clientY-b.top)*h/b.height/zoom}
      const hit=K.nearest(v.approaches.map((a,i)=>({...a.point,i})),p,()=>true,40/zoom)
      if(hit)app.execute('field-way-'+hit.i)
      else if(g.charted(p)&&p.x>=0&&p.x<g.W&&p.y>=0&&p.y<g.H){app.hud.close();app.view.focus(p);app.pointFx(p)}
    }
  }
  function command(app,id){
    if(!['fieldArmy','perimeter','muster','commandersInfo','adoptCommanders','captainsInfo','adoptCaptains'].includes(id)&&!id.startsWith('field-'))return false
    const {game:g,hud,view}=app
    if(app.net?.watch||app.playback||g.result)return true
    if(!app.net&&K.canAdoptCaptains(g,g.me)){
      if(id==='captainsInfo'){hud.show(id);return true}
      if(id==='adoptCaptains'&&hud.page==='captainsInfo'&&!app.issue(id).error){hud.close();return true}
    }
    if(!g.settings.commanders){
      if(!app.net&&K.canAdoptCommanders(g,g.me)){
        if(id==='commandersInfo')hud.show(id)
        if(id==='adoptCommanders'&&hud.page==='commandersInfo'&&!app.issue(id).error)hud.show('fieldArmy')
      }
      return true
    }
    if(id==='field-route'||id==='field-acceptRoute'){
      if(g.settings.edition>=101&&!app.net?.watch&&!app.playback)adviseRoute(app,id==='field-acceptRoute')
      return true
    }
    if(id==='field-station'){
      const units=candidates(app).filter(eligible)
      if(!units.length)return true
      if(hud.page)hud.close()
      app.select(units,{quiet:true})
      app.modeFor('villageGuard')
      return true
    }
    if(id==='field-train'){
      const r=app.issue('escortSiege',{choice:g.teams[g.me].escortSiege?0:1})
      if(r.error)app.warn(r.error)
      hud.show('fieldArmy')
      return true
    }
    if(id.startsWith('field-post-')||id.startsWith('field-take-')){
      const target=Number(id.split('-')[2]),post=g.teams[g.me].guards?.find(p=>p.serial===target)
      const squad=g.army(g.me).filter(u=>u.guardPost===target)
      if(!post)return true
      const take=id.startsWith('field-take-')
      if(take){
        const r=app.issue('villageGuard',{choice:0,target})
        if(r.error){app.warn(r.error);return true}
      }
      if(hud.page)hud.close()
      app.select(take?[...new Set([...app.chosen(),...squad])]:squad,{quiet:true})
      if(!take||!squad.length){view.focus(post);app.pointFx(post)}
      return true
    }
    if(id==='fieldArmy'||id==='muster'||id==='perimeter'){
      if(id==='perimeter')hud.inspectId=app.first()?.team===g.me&&app.first()?.type==='hall'?app.first().id:0
      hud.show(id)
    }else if(hud.page==='muster'){
      if(id==='field-copy'){
        const sel=candidates(app),form=$('reinforce')
        for(const input of form.querySelectorAll('[name^=goal-]'))input.value=sel.filter(u=>u.type===input.name.slice(5)).length
        form.elements.link.checked=!!sel.length;form.oninput()
      }else if(id==='field-apply'||id==='field-pause')savePolicy(app,id==='field-pause')
    }else if(hud.page==='fieldArmy'){
      const [,cls,k]=id.split('-'),sel=candidates(app),groups=rosterGroups(g)
      const list=cls==='reserve'?(groups[k]||[]):id==='field-whole'?groups.whole:id==='field-all'?groups.all:
        (sel.length?sel:groups.all).filter(u=>cls==='kind'?u.type===k:status(g,u)===k)
      if(list.length){
        hud.close();app.select(list,{focus:true,field:id==='field-all'})
        if(id==='field-whole')hud.flash(K.t('Nach dem Einsatz kehren die Wachen an ihren Posten zurück.'),'tower')
      }
    }else if(hud.page==='perimeter'){
      const [,cls,key]=id.split('-')
      if(cls==='hall'){hud.inspectId=Number(key);hud.show('perimeter')}
      if(cls==='way'){
        const a=hud.inspection?.approaches[Number(key)]
        if(a){hud.close();view.focus(a.point);app.pointFx(a.point);view.inspectedPath={...a,until:performance.now()+10000}}
      }
    }
    return true
  }
  function draw(view,c){
    const g=view.game
    const drawLine=(points,color,thickness)=>{
      if(points.length<2)return
      c.strokeStyle=color;c.lineWidth=thickness/view.z
      c.beginPath()
      for(const p of points)c.lineTo(p.x,p.y)
      c.stroke()
    }
    if(view.inspectedPath){
      const a=view.inspectedPath
      if(a.until<performance.now()||a.ids&&(!view.selected.has(a.lead)||a.revision!==g.nav.revision))view.inspectedPath=null
      else{
        c.save();c.shadowColor='#181219';c.shadowBlur=4
        drawLine(a.path,palette[a.kind],4)
        c.strokeStyle=palette[a.kind];c.lineWidth=3/view.z
        c.beginPath();c.ellipse(a.point.x,a.point.y,30,21,0,0,Math.PI*2);c.stroke();c.restore()
      }
    }
    if(!view.showBars||!g.settings.commanders||!view.selected.size)return
    c.save();c.setLineDash([7/view.z,5/view.z]);c.lineJoin='round'
    c.shadowColor='#050c23';c.shadowBlur=3
    for(const id of view.selected){
      const u=g.get(id)
      if(!u||u.team!==g.me||u.kind!=='unit')continue
      const target=g.get(u.focus||u.target)
      const dest=target&&g.visible(target)?target:u.order||u.operation
      const pts=[u,...(u.path||[]),...(u.transit||[]),dest].filter(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y))
      drawLine(pts,g.retreating(u)?'#97e5bc':u.operation||u.focus?'#ffaf80':'#a9e3ff',1.7)
    }
    c.restore()
  }
  K.commandPost={command,draw,roster,policy,report,bind(app,el,page){
    if(page==='muster')bindPolicy(app,el)
    if(page==='perimeter'&&app.hud.inspection)paintReport(app,el.querySelector('canvas'))
  }}
})(globalThis.KF)
