'use strict'
// The small and expanded maps use the same camera, shroud and personal
// visibility choices. No filter can query an opponent's hidden location.
;((K)=>{
  const {$,img,storage}=K
  const options={
    woods:['Wald','fir'],goods:['Rohstoffe','food'],workers:['Arbeiter','villager0'],
    towns:['Gebäude','house'],army:['Truppen','helm'],trade:['Handel','market'],
    sites:['Fundorte','abbeyRuin'],relics:['Reliquien','shrine'],goals:['Spielziele','flag']
  }
  const presets=K.labels({
    all:['Alle',Object.keys(options)],village:['Wirtschaft',['woods','goods','workers','towns','trade']],
    routes:['Handelswege',['trade','sites']],army:['Heer',['army','towns','goals']],
    relics:['Nur Reliquien',['relics']],none:['Alles aus',[]]
  })
  function read(){
    let values
    try{values=JSON.parse(storage.get('layers'))}catch{}
    return Object.fromEntries(Object.keys(options).map(k=>[k,values?.[k]!==false]))
  }
  function layer(o){
    if(o.kind==='building')return 'towns'
    return ['trader','merchant'].includes(o.type)?'trade':K.units[o.type].civil?'workers':'army'
  }
  function routes(view,c,s,d){
    const g=view.game,links=new Set()
    c.save();c.setLineDash([7,4]);c.lineWidth=2.25
    for(const from of [...g.structures,...g.units]){
      if(from.team!==g.me||from.hp<=0)continue
      const ship=from.type==='dock'||from.job==='sailTrade'
      const market=from.kind==='building'?from:g.get(from.origin)
      if(!market?.done)continue
      let to
      if(from.job==='trade'||from.job==='sailTrade')to=g.get(from.target)
      else if(from.type==='market')to=g.destination(from)
      else if(from.type==='dock')to=g.seaDestination(from)
      const key=market.id+'-'+to?.id
      if(!to||links.has(key)||!g.visible(to))continue
      links.add(key)
      c.strokeStyle=ship?'#a6edff':'#fce09a'
      c.beginPath();c.moveTo(market.x*s,market.y*d);c.lineTo(to.x*s,to.y*d);c.stroke()
    }
    c.restore()
  }
  function places(view,c,s,d,large){
    const g=view.game,size=large?9:7
    for(const p of g.mappedPlaces()){
      const x=p.x*s,y=p.y*d
      c.fillStyle=p.post?'#80462b':'#3e2f42';c.lineWidth=1.55
      c.strokeStyle=K.hasVisited(p,g.me)?'#b4e3c1':'#fdd57a'
      c.beginPath();c.arc(x,y,size,0,Math.PI*2);c.fill();c.stroke()
      c.drawImage(view.images[p.type],x-size+1,y-size+1,size*2-2,size*2-2)
    }
  }
  function markup(app){
    const g=app.game
    const visible=([key])=>key!=='relics'||g.relics.length
    const preset=Object.entries(presets).filter(visible).map(([id,[label]])=>'<button type="button" data-group="'+id+'">'+label+'</button>').join('')
    const switches=Object.entries(options).filter(visible).map(([id,[label,image]])=>'<button type="button" data-layer="'+id+'">'+img(image)+K.t(label,true)+'<b aria-hidden="true">✓</b></button>').join('')
    return '<div class="mapSheet"><div class="mapModes" role="group" aria-label="'+K.t('Kartenansicht')+'">'+preset+'</div>'+
      '<div class="mapColumns"><div class="mapCanvas"><canvas id="expandedMap" width="1496" height="880" aria-label="'+K.t('Kartenausschnitt wählen')+'"></canvas>'+
      '<div class="mapContext"><b>'+g.terrain.name+' · '+K.sizes[g.settings.size]+'</b><span>'+K.t('Klicke auf die Karte, um dorthin zu springen.')+'</span></div></div>'+
      '<aside class="mapLayers" aria-label="'+K.t('Einzelne Ebenen')+'">'+switches+'</aside></div>'+
      '<div id="mapNotes"></div><div class="mapBottom"><span>'+K.t('Die Filter gelten auch für die Minikarte.')+'</span>'+
      (g.relics.length?'<button class="btn" data-do="relicBook">'+K.t('Reliquien finden')+'</button>':'')+
      '<button class="btn primary" data-do="resume">'+K.t('Zurück ins Spiel')+'</button></div></div>'
  }
  function paint(app){
    const canvas=$('expandedMap')
    if(!canvas)return
    const g=app.game,v=app.view,el=$('dialog'),layers=v.layers??=read()
    v.miniMap(canvas)
    for(const b of el.querySelectorAll('[data-layer]'))b.setAttribute('aria-pressed',String(layers[b.dataset.layer]))
    for(const b of el.querySelectorAll('[data-group]')){
      const show=presets[b.dataset.group][1]
      b.setAttribute('aria-pressed',String(Object.keys(options).every(k=>layers[k]===show.includes(k))))
    }
    const notes=$('mapNotes')
    const fragments=[]
    if(layers.relics&&g.relics.length){
      const rows=g.guide().map(p=>'<button type="button" data-map-relic="'+p.n+'" class="'+(p.owned?'safe':p.danger?'lost':'')+'"><b>'+p.n+'</b> '+K.escapeText(p.label)+'</button>')
      fragments.push('<div class="mapIndex"><strong>'+K.t('Reliquien')+'</strong>'+rows.join('')+'</div>')
    }
    if(layers.sites&&g.settings.discoveries){
      const rows=[]
      for(const [i,p] of g.valley.landmarks.entries()){
        if(!K.hasVisited(p,g.me)&&!g.visible(p))continue
        const spec=K.placesOfInterest[p.type],seen=K.hasVisited(p,g.me)
        const tip=spec.story+' '+(seen?K.t('Bereits besucht.'):K.t('Beim Besuch erhältst du')+' '+spec.amount+' '+K.names[spec.key]+'.')
        rows.push('<button data-map-place="'+i+'" title="'+tip+'" class="'+(seen?'safe':'')+'">'+(seen?'✓ ':'')+spec.name+'</button>')
      }
      fragments.push('<div class="mapIndex"><strong>'+K.t('Fundorte')+'</strong>'+(rows.join('')||('<span>'+K.t('Erkunde die Umgebung deines Dorfes.')+'</span>'))+'</div>')
    }
    const content=fragments.join('')
    if(notes.source!==content){notes.innerHTML=content;notes.source=content}
  }
  function bind(app){
    const v=app.view,el=$('dialog'),g=app.game
    el.classList.add('mapDialog')
    paint(app)
    const sheet=el.querySelector('.mapSheet')
    sheet.addEventListener('click',e=>{
      const b=e.target.closest('button')
      if(!b)return
      const {mapRelic,mapPlace,layer,group}=b.dataset
      if(mapRelic){K.visitRelic(app,Number(mapRelic));app.refresh();return}
      if(mapPlace){
        const p=g.valley.landmarks[+mapPlace]
        if(!p||!K.hasVisited(p,g.me)&&!g.visible(p))return
        app.hud.close();v.focus(p);app.hud.flash(K.placesOfInterest[p.type].story,p.type,p);return
      }
      if(layer)v.layers[layer]=!v.layers[layer]
      else if(group)for(const k of Object.keys(options))v.layers[k]=presets[group][1].includes(k)
      else return
      storage.set('layers',JSON.stringify(v.layers))
      v.lastMap=-1;v.miniMap();paint(app)
    })
    const canvas=$('expandedMap')
    canvas.addEventListener('click',e=>{
      const r=canvas.getBoundingClientRect(),box=g.terrain.box
      const point={x:box.left+(e.clientX-r.left)/r.width*box.width,y:box.top+(e.clientY-r.top)/r.height*box.height}
      const attack=v.battles?.at(point,r,e.pointerType==='touch',true)
      if(K.wallWatch.hit(app,point,r,e.pointerType==='touch',true,attack))return
      if(attack){app.hud.close();v.battles.jump(attack);app.refresh();return}
      const target=v.layers.relics&&v.markAt(point,r,e.pointerType==='touch')
      if(target){K.visitRelic(app,target.n);app.refresh();return}
      app.hud.close();v.pan(point.x,point.y);app.refresh()
    })
  }
  K.mapFilters={read,layer,places,routes,markup,bind,paint}
})(globalThis.KF)
