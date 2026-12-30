'use strict'
;((K)=>{
  const {$,selectField:select,escapeText:esc,clone}=K
  const choices=(keys,dict)=>Object.fromEntries(keys.map(k=>[k,dict[k]?.name||dict[k]]))
  const brief=e=>K.eventSummary(e)
  const makeEvent=()=>({when:'time',what:'stock',value:30,amount:150,text:'',unit:'villager',building:'mill',resource:'wood'})
  function extra(editor){
    if(editor.tool==='paint')return select('soil',K.t('Gelände'),K.ground,editor.soil)+
      (K.buildings[editor.soil]?.track?'<div class="tiny">'+K.t('Ziehe über freies Land. Belegte Felder werden ausgelassen.')+'</div>':select('radius',K.t('Pinselgrösse'),{64:K.t('Fein'),110:K.t('Mittel'),170:K.t('Breit'),250:K.t('Sehr breit')},editor.radius))
    if(editor.tool!=='event')return ''
    const e=editor.draft
    const label={area:K.t('Radius'),time:K.t('Nach Sekunden'),people:K.t('Siedler',true),age:K.t('Zeitalter'),stock:K.t('Vorrat'),built:K.t('Anzahl')}
    const field=(k,name,limit)=>'<label class="pref">'+name+'<input type="number" id="trigger-'+k+'" min="1" max="'+limit+'" value="'+e[k]+'"></label>'
    return '<div class="triggerGrid">'+select('when',K.t('Auslöser'),K.conditions,e.when)+
      field('value',label[e.when],{area:600,time:86400,people:200,age:5,stock:100000,built:100}[e.when])+
      (e.when==='built'||e.what==='task'?select('building',K.t('Gebäude'),choices(K.sceneObjects.building,K.buildings),e.building):'')+
      select('what',K.t('Ereignis'),K.effects,e.what)+
      (e.what==='stock'||e.what==='unit'||e.what==='task'?field('amount',K.t('Menge'),e.what==='unit'?12:e.what==='task'?100:5000):'')+
      (e.when==='stock'||e.what==='stock'?select('resource',K.t('Rohstoff'),choices(K.resources,K.names),e.resource):'')+
      (e.what==='unit'?select('unit',K.t('Einheit'),choices(K.sceneObjects.unit,K.units),e.unit):'')+'</div>'+
      '<label class="pref">'+K.t('Nachricht')+(e.what==='note'?'':' (optional)')+'<input id="trigger-text" maxlength="150" value="'+esc(e.text)+'" placeholder="'+K.t('Die Wagen sind da.')+'"></label>'+
      (editor.editing>=0?'<button class="btn" data-do="edit-replace">'+K.phrase('Ereignis {0} aktualisieren',editor.editing+1)+'</button>':'')
  }
  function logs(plan,fired,done){
    if(!plan.events?.length)return ''
    return '<div class="sceneLog">'+plan.events.map((e,i)=>'<div><b>'+(i+1)+'</b><span>'+esc(brief(e))+'</span>'+
      (fired?'<em>'+(done?.[i]?K.t('✓ Erledigt'):fired[i]?(e.what==='task'?K.t('Auftrag aktiv'):'✓ '+K.fmt(fired[i]*K.STEP)):K.t('offen'))+'</em>':
      '<button data-do="edit-change-'+i+'">'+K.t('Ändern')+'</button><button data-do="edit-delete-'+i+'" aria-label="'+K.t('Ereignis')+' '+(i+1)+' entfernen">×</button>')+
      '</div>').join('')+'</div>'
  }
  function mark(editor,next,pos){
    if(editor.tool==='event'){
      const item={...editor.draft,team:editor.team,x:pos.x,y:pos.y}
      if(editor.editing>=0)next.events[editor.editing]=item
      else next.events.push(item)
      const n=editor.editing
      editor.editing=-1
      if(!editor.apply(next,K.t('Ereignis gespeichert. Es löst pro Partie einmal aus.')))editor.editing=n
    }else if(editor.tool==='paint'){
      const type=editor.soil,radius=K.buildings[type]?.track?64:editor.radius
      if(K.buildings[type]?.track){
        const points=Array.isArray(pos)?pos:[pos],used=new Set(next.paint.filter(v=>K.buildings[v.type]?.track).map(K.tileAt))
        const first=next.paint.length
        for(const [j,p] of points.entries()){
          for(const cell of K.wallLine(points[j-1]||p,p)){
            const key=K.tileAt(cell)
            if(used.has(key)||editor.preview.canBuild(editor.team,type,cell,true,true))continue
            used.add(key);next.paint.push({...cell,radius,type,team:editor.team})
          }
        }
        if(next.paint.length===first)return editor.message(K.t('Zeichne den Weg auf freiem Land.'),true)
        return editor.apply(next,K.ground[type]+' · '+(next.paint.length-first)+' '+K.t('Felder eingezeichnet.'))
      }
      next.paint.push(...(Array.isArray(pos)?pos:[pos]).map(p=>({...p,type,radius})))
      editor.apply(next,K.ground[type]+' · '+next.paint.length+' '+K.t('von 192 Pinselfeldern'))
    }
  }
  const config={soil:'water',radius:110}
  function revise(ed,k,v){
    if(k in config){ed[k]=k==='radius'?Number(v):v;ed.refresh();return true}
    if(!Object.hasOwn(ed.draft,k))return false
    ed.draft[k]=v
    if(k==='when')ed.draft.value={time:30,area:145,stock:500,built:1,people:10,age:2}[v]
    if(k==='what')ed.draft.amount=v==='unit'?3:v==='task'?1:150
    ed.refresh();return true
  }
  function command(ed,cmd){
    if(cmd==='replace'){
      if(ed.plan.events[ed.editing])mark(ed,clone(ed.plan),ed.plan.events[ed.editing])
      return true
    }
    const m=/^(change|delete)-(\d+)$/.exec(cmd)
    if(!m)return false
    const i=Number(m[2]),next=clone(ed.plan)
    ed.editing=-1
    if(m[1]==='delete'){
      next.events.splice(i,1);ed.apply(next,K.t('Ereignis entfernt.'))
    }else{
      const {x,y,team,...rest}=next.events[i]
      ed.tool='event';ed.team=team;ed.draft=rest;ed.editing=i
      ed.note=K.t('Neuen Ort anklicken oder am alten Ort aktualisieren.');ed.refresh()
    }
    return true
  }
  function bind(ed,canvas,at){
    for(const k of ['value','amount','text']){
      const v=$('trigger-'+k)
      if(v)v.oninput=()=>{ed.draft[k]=k==='text'?v.value.replace(/[<>&"']/g,''):Number(v.value)}
    }
    if(ed.tool!=='paint')return
    let line=[],copy
    canvas.style.touchAction='none'
    const box=ed.preview.terrain.box,sx=canvas.width/box.width,sy=canvas.height/box.height
    const c=canvas.getContext('2d')
    const stamp=p=>{
      if(p.x<box.left||p.x>box.right||p.y<box.top||p.y>box.bottom)return
      const old=line.at(-1)
      if(old&&K.dist(old,p)<ed.radius*.48||line.length+ed.plan.paint.length>=192)return
      line.push(p)
      c.beginPath()
      c.ellipse((p.x-box.left)*sx,(p.y-box.top)*sy,(K.buildings[ed.soil]?.track?21:ed.radius)*sx,(K.buildings[ed.soil]?.track?21:ed.radius)*sy*K.ASPECT,0,0,Math.PI*2)
      c.fillStyle=({water:'#55c8ff',land:'#cfad64',mountain:'#dbd5bf',road:'#bc8241',paving:'#ebdcc8',hill:'#dfc091',valley:'#bbd866',glade:'#a6ce62',forest:'#17422c'})[ed.soil]+'72'
      c.fill();c.lineWidth=2;c.strokeStyle='#fff1b7';c.stroke()
    }
    canvas.onclick=null
    canvas.onpointerdown=e=>{
      if(e.button||!e.isPrimary)return
      e.preventDefault()
      if(ed.plan.paint.length>=192)return ed.message(K.t('Alle 192 Pinselfelder sind belegt. Entferne einige mit der rechten Maustaste.'),true)
      canvas.setPointerCapture(e.pointerId)
      copy=c.getImageData(0,0,canvas.width,canvas.height)
      stamp(at(e))
    }
    canvas.addEventListener('pointermove',e=>{
      if(!line.length||!canvas.hasPointerCapture(e.pointerId))return
      const a=line.at(-1),b=at(e),n=Math.max(1,Math.ceil(K.dist(a,b)/(.55*ed.radius)))
      for(let j=1;j<=n;j++)stamp({x:Math.round(a.x+(b.x-a.x)*j/n),y:Math.round(a.y+(b.y-a.y)*j/n)})
    })
    canvas.onpointercancel=()=>{if(copy)c.putImageData(copy,0,0);line=[];copy=null}
    canvas.onpointerup=e=>{
      if(!line.length||!canvas.hasPointerCapture(e.pointerId))return
      const all=line
      canvas.onpointercancel()
      mark(ed,clone(ed.plan),all)
    }
  }
  function draw(c,g,s){
    const t=g.terrain,box=t.box
    if(t.bank){
      const layer=document.createElement('canvas')
      layer.width=620;layer.height=364
      const l=layer.getContext('2d'),mask=l.createImageData(layer.width,layer.height)
      for(let j=0;j<layer.height;j++)for(let i=0;i<layer.width;i++){
        const x=box.left+i*box.width/layer.width,y=box.top+j*box.height/layer.height,d=t.bank(x,y)
        if(d>9)continue
        const off=(j*layer.width+i)*4
        mask.data.set(d>=0?[204,183,122,255]:d>=-18?[70,144,157,255]:[41,110,141,255],off)
      }
      l.putImageData(mask,0,0)
      c.drawImage(layer,box.left,box.top,box.width,box.height)
    }
    for(const p of s.paint)if(p.type==='hill'||p.type==='valley'){
      const brush=c.createRadialGradient(p.x,p.y-p.radius*.13,0,p.x,p.y,p.radius)
      brush.addColorStop(0,p.type==='hill'?'#fce7a5ba':'#1b4d4899')
      brush.addColorStop(1,'#83663300')
      K.ellipse(c,p.x,p.y,p.radius,p.radius*K.ASPECT,brush)
    }
  }
  function labels(c,s){
    for(const [i,e] of s.events.entries()){
      if(e.when==='area'){
        c.strokeStyle=K.colors[e.team];c.lineWidth=5;c.beginPath()
        c.ellipse(e.x,e.y,e.value,e.value*K.ASPECT,0,0,Math.PI*2);c.stroke()
      }
      K.ellipse(c,e.x,e.y,38,34,'#161a27');K.ellipse(c,e.x,e.y,33,29,'#efcb79')
      c.textAlign='center';c.fillStyle='#1c2335';c.font='bold 37px sans-serif';c.fillText(String(i+1),e.x,e.y+13)
    }
  }
  K.cartography={config,makeEvent,extra,logs,mark,revise,command,bind,draw,labels}
})(globalThis.KF)
