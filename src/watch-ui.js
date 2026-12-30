'use strict'
;((K)=>{
  const {img,$,costText}=K
  const colors={forest:'#f0c574',open:'#ff7864',damage:'#ffcd65',sealed:'#89e3ad',site:'#8fd2ff'}
  const label=kind=>kind==='forest'?K.t('Holzschlag öffnet die Mauer'):kind==='open'?K.t('Mauer offen'):kind==='damage'?K.t('Wehrbau beschädigt'):kind==='site'?K.t('Lücke im Bau'):K.t('Durchgang geschlossen')
  const button=(id,text,cls='',disabled=false)=>'<button type="button" data-do="watch-'+id+'" class="'+cls+'"'+(disabled?' disabled':'')+'>'+text+'</button>'
  const state=app=>{
    const v=app.view,g=app.game
    if(v.fortIncidents?.game!==g||v.fortIncidents.id!==g.me)v.fortIncidents={game:g,id:g.me,rows:[],revision:-1}
    return v.fortIncidents
  }
  const same=(a,b)=>a&&b&&a.owner===b.owner&&K.dist2(a,b)<1
  const focus=(app,p)=>{
    if(!p)return
    if(app.hud.page)app.hud.close()
    const w=state(app),v=app.view
    w.selected=p;w.quote=null
    v.zoom(Math.max(1,1.3*v.baseZoom/v.z));v.focus(p);app.pointFx(p)
    if(p.kind==='forest'){
      w.quote=app.game.forestRisk(p.owner,app.game.get(p.tree))
      if(w.quote)v.inspectedPath={kind:'open',path:w.quote.cut.path,point:p,until:performance.now()+8500}
    }
    if(p.kind==='open'){
      v.inspectedPath={kind:'open',path:p.path,point:p,until:performance.now()+8500}
      if(p.owner===app.game.me)w.quote=app.game.sealQuote(p.owner,p)
    }
    update(app)
  }
  function forestWatch(g,w){
    if(!(g.settings.edition>=101)||!g.nav.contacts.size)return []
    const id=g.me,t=g.teams[id],targets=new Set()
    if(w.tree)targets.add(w.tree)
    for(const u of g.people(id,'villager'))if(u.job==='gather'&&u.target&&!t.savedTrees?.includes(u.target))
      targets.add(u.target)
    // A route simulation is much more expensive than checking the list
    // of connected trees. Cache it until the walkable map changes and
    // inspect at most one new contact per pass.
    if(w.forestRev!==g.nav.revision||w.forestTick>g.tick){
      w.forestRev=g.nav.revision;w.risks=new Map()
    }
    const rows=[]
    let checked=false
    for(const key of targets){
      const n=g.get(key)
      if(!n||n.amount<=0||K.goods[n.type]!=='wood')continue
      if(!w.risks.has(key)){
        if(checked||!g.treeLinks(id,n).length)continue
        w.risks.set(key,g.forestRisk(id,n)?.cut.path||null)
        checked=true
      }
      const path=w.risks.get(key)
      if(path)rows.push({kind:'forest',owner:id,x:n.x,y:n.y,tree:key,path})
    }
    w.forestTick=g.tick
    return rows
  }
  function review(app,w){
    const g=app.game,id=g.me
    const active=g.teams.filter(t=>!t.out&&(id===t.id||g.allied(id,t.id)&&g.humans.includes(t.id))).map(t=>t.id)
    const rev=g.nav.revision+'/'+active.join('-')
    const rescan=w.revision!==rev||g.tick<w.tick||g.tick-w.scan>=60
    if(rescan){
      w.revision=rev;w.scan=g.tick
      w.open=active.flatMap(owner=>g.breaches(owner).filter(p=>owner===id||g.charted(p,id)).map(p=>({...p,owner})))
    }
    if(!rescan&&w.tick===g.tick)return
    w.tick=g.tick
    const hurt=active.flatMap(owner=>g.wallDamage(owner).filter(p=>owner===id||g.visible(p,id)).map(b=>({x:b.x,y:b.y,key:b.id,kind:'damage',owner})))
    if(rescan||w.forestScan==null||g.tick-w.forestScan>=8){
      w.forest=forestWatch(g,w);w.forestScan=g.tick
    }
    const live=[...w.open,...w.forest,...hurt].sort((a,b)=>(a.kind!=='open')-(b.kind!=='open')||(a.owner!==id)-(b.owner!==id))
    for(const p of w.rows){
      if(p.kind==='forest'||live.some(b=>same(b,p))||!active.includes(p.owner)||p.kind==='damage'&&!g.get(p.key))continue
      const sites=(p.lots||[p]).map(lot=>g.barrierAt(p.owner,lot)).filter(b=>b&&!b.done)
      if(p.siteIds)for(const key of p.siteIds){const b=g.get(key);if(b&&!b.done)sites.push(b)}
      if(sites.length)live.push({...p,kind:'site',siteIds:[...new Set(sites.map(b=>b.id))]})
      else if(p.kind!=='sealed'||p.until>g.clock)live.push({...p,kind:'sealed',until:p.until||g.clock+6})
    }
    w.rows=live
    if(w.selected){
      const item=live.find(p=>same(p,w.selected))
      if(!item||item.kind!==w.selected.kind){w.quote=null;w.selected=null}
      else if(w.quote&&(rescan||g.tick%20===0))w.quote=item.kind==='forest'?g.forestRisk(id,g.get(item.tree)):g.sealQuote(id,item)
    }
  }
  function update(app){
    const g=app.game,box=$('wallWatch'),w=state(app)
    if(!(g.settings.edition>=97)||g.result||app.opening||app.net?.watch||!g.teams[g.me]){
      box.hidden=true;w.rows=[];w.revision=-1;return
    }
    review(app,w)
    const p=w.rows.find(r=>same(r,w.selected))||w.rows[0]
    box.hidden=!p
    if(!p)return
    const own=p.owner===g.me,icon=p.kind==='forest'?'wood':p.kind==='sealed'?'tower':p.kind==='damage'||p.kind==='site'?'hammer':'wall'
    const title=label(p.kind)+(own?'':' · '+K.t('Verbündete')+' '+(p.owner+1))
    const list=w.rows.filter(r=>r.kind!=='sealed')
    const suffix=list.length>1?button('next',(list.indexOf(p)+1)+' / '+list.length+' ›','step'):''
    let html='<div>'+button('show',img(icon)+'<b>'+title+'</b>','lead')+suffix+
      button('panel',K.icon('target')+'<span class="watchReader">'+K.t('Dorfverteidigung')+'</span>','watchPanel')+'</div>'
    const q=w.quote
    if(q&&own&&p.kind==='forest'){
      const saved=g.teams[g.me].savedTrees?.includes(p.tree)
      html+='<aside><strong>'+K.t('Baum stehen lassen oder Mauer verlängern')+'</strong>'+
        '<small>'+(costText(q.cost)||'')+(q.error?' '+q.error:'')+'</small><div>'+
        button((saved?'free-':'protect-')+p.tree,saved?K.t('Baum freigeben'):K.t('Baum schützen'),'primary',!!app.playback)+
        (q.tiles?.length?button('extend',K.t('Verlängern'),'',!!q.error||!!app.playback):'')+
        button('back',K.t('Zurück'))+'</div></aside>'
    }
    if(q&&own&&p.kind==='open'){
      const price=costText(q.cost)||'',workers=q.workers?.length||0
      html+='<aside>'+(price?'<strong>'+price+' · '+K.phrase('{0} freie Siedler',workers)+'</strong>':'')+
        (q.error?'<small>'+q.error+'</small>':'')+'<div>'+button(q.error?'show':'seal',q.error?K.t('Erneut prüfen'):K.t('Lücke schliessen'),'primary',!!app.playback)+
        button('back',K.t('Zurück'))+'</div></aside>'
    }
    box.style.setProperty('--signal',colors[p.kind])
    if(w.html!==html||!box.firstChild){box.innerHTML=html;w.html=html}
  }
  function command(app,id){
    if(!id.startsWith('watch-'))return false
    const w=state(app),g=app.game
    if(id.startsWith('watch-tree-')){
      const key=Number(id.slice(11)),n=g.get(key)
      w.tree=key;w.forestScan=null;w.tick=-1
      review(app,w)
      const tree=w.rows.find(p=>p.tree===key&&p.kind==='forest')
      if(tree)focus(app,tree)
      else{
        w.tree=null
        if(n)app.hud.flash(K.t('Kein neuer Durchgang an diesem Baum.'),'wood')
      }
      return true
    }
    if(id.startsWith('watch-free-')||id.startsWith('watch-protect-')||id==='watch-extend'){
      const choice=id==='watch-extend'?2:id.startsWith('watch-free-')?0:1
      const target=choice===2?w.selected?.tree:Number(id.split('-')[2])
      const r=app.issue('protectTree',{choice,target,...(choice===2?{serial:w.quote?.serial}:{})})
      if(r.error){app.warn(r.error);return true}
      w.tree=w.selected=w.quote=app.view.inspectedPath=null
      w.revision=-1;app.refresh()
      app.hud.flash(choice===0?K.t('Baum freigegeben.'):K.t('Dieser Baum bleibt stehen.'),'wood')
      return true
    }
    if(id==='watch-panel'){app.execute('perimeter');return true}
    if(id==='watch-policy'){
      const result=app.issue('mendPolicy',{choice:g.teams[g.me].autoMend?0:1})
      if(result.error)app.warn(result.error)
      app.hud.show('perimeter')
      return true
    }
    if(id==='watch-seal'&&w.quote?.cut){
      const q=w.quote,p=q.cut
      const r=app.issue('sealCut',{serial:q.serial,point:{x:p.x,y:p.y}})
      if(r.error){app.warn(r.error);w.quote=g.sealQuote(g.me,p)}
      else{
        const old=w.rows.find(b=>same(b,w.selected))
        if(old)old.siteIds=r.sites.map(b=>b.id)
        w.selected=w.quote=null;w.revision=-1
      }
    }else if(id==='watch-back'){w.tree=w.selected=w.quote=null;w.revision=-1;app.view.inspectedPath=null}
    else{
      const list=w.rows.filter(r=>r.kind!=='sealed')
      const index=Math.max(0,list.findIndex(p=>same(p,w.selected)))
      focus(app,id==='watch-next'?list[(index+1)%list.length]:list[index]||w.rows[0])
    }
    update(app);return true
  }
  function summary(app){
    const t=app.game.teams[app.game.me],w=state(app)
    review(app,w)
    const n=w.rows.filter(p=>p.kind==='open').length
    return '<div class="watchPolicy">'+(n?button('show',K.t('Mauer offen')+' · '+n,'btn'):'')+
      button('policy',K.t('Mauerpflege')+' · '+(t.autoMend?K.t('Aktiv'):K.t('Aus')),'btn'+(t.autoMend?' selected':''),!!app.playback||!!app.net?.watch)+
      '<small>'+K.t('Ein freier Siedler repariert nahe Wehrbauten bei Ruhe. Zehn Holz bleiben als Reserve.')+'</small></div>'
  }
  function draw(v,c){
    const w=v.fortIncidents
    if(!w||w.game!==v.game)return
    const saved=v.game.teams[v.game.me]?.savedTrees
    if(saved?.length&&!v.watch)for(const key of saved){
      const n=v.game.get(key)
      if(!n||!v.inFrame(n)||!n.amount)continue
      c.save();c.beginPath();c.ellipse(n.x,n.y,20,12,0,0,Math.PI*2)
      c.lineWidth=2/v.z;c.strokeStyle='#a1e8b6';c.stroke();c.restore()
    }
    if(!w.rows.length)return
    c.save()
    for(const p of w.rows){
      if(p.kind==='damage'&&!same(p,w.selected)&&!v.showBars)continue
      c.lineWidth=2.6/v.z;c.strokeStyle=colors[p.kind]
      c.beginPath();c.ellipse(p.x,p.y,29,18,0,0,Math.PI*2);c.stroke()
    }
    if(w.quote?.tiles?.length&&!v.placement)v.drawSeal(c,w.quote.tiles)
    c.restore()
  }
  function mini(v,c,s,d,large){
    const w=v.fortIncidents
    if(!w||v.game!==w.game)return
    const box=v.game.terrain.box
    c.save()
    // Buildings outside the wall system also need a repair marker.
    if(v.game.settings.edition>=101&&!v.watch&&v.game.teams[v.game.me])for(const b of v.game.structures){
      if(!b.done||b.hp<=0||b.team!==v.game.me||K.isBarrier(b.type)||b.hp>=v.game.stats(b).max-.01)continue
      const r=large?4:3,x=b.x*s,y=b.y*d
      c.fillStyle='#4c2016';c.fillRect(x-r-1,y-r-1,2*r+2,2*r+2)
      c.fillStyle='#ffbf6b';c.fillRect(x-r,y-1,2*r,2);c.fillRect(x-1,y-r,2,2*r)
    }
    for(let i=w.rows.length-1;i>=0;i--){
      const p=w.rows[i],r=p.kind==='open'?8:5,x=K.clamp(p.x*s,box.left*s+r,box.right*s-r),y=K.clamp(p.y*d,box.top*d+r,box.bottom*d-r)
      p[large?'big':'mini']={x:x/s,y:y/d}
      c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r,y);c.lineTo(x,y+r);c.lineTo(x-r,y);c.closePath()
      c.fillStyle=colors[p.kind];c.strokeStyle='#24171a';c.lineWidth=2;c.fill();c.stroke()
      if(p.kind==='open'){c.font='bold 12px sans-serif';c.textAlign='center';c.fillStyle='#211317';c.fillText('!',x,y+4)}
    }
    c.restore()
  }
  function hit(app,point,rect,touch,large=false,attack=null){
    const box=app.game.terrain.box
    let nearest=touch?16:9,chosen
    for(const p of state(app).rows){
      const m=p[large?'big':'mini']||p
      const d=Math.hypot((point.x-m.x)*rect.width/box.width,(point.y-m.y)*rect.height/box.height)
      if(d<nearest){chosen=p;nearest=d}
    }
    // Active combat wins over a coincident damage marker. An open
    // entrance remains directly reachable during a siege.
    if(!chosen||attack&&chosen.kind!=='open')return false
    focus(app,chosen);return true
  }
  K.wallWatch={update,command,summary,draw,mini,hit}
})(globalThis.KF)
