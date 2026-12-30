'use strict'
;((K)=>{
  const {$,img,icon,storage,clone,escapeText,selectField,dist,nearest,colors}=K
  const fields=K.labels({name:'Name',map:'Landschaft',mode:'Reiche',size:'Grösse',startAge:'Startzeit',stocks:'Vorräte',difficulty:'Computer',goal:'Ziel'})
  const labels=dict=>Object.fromEntries(Object.entries(dict).map(([k,v])=>[k,v.name]))
  const tools=K.labels({home:['Dorf','hall'],node:['Rohstoff','wood'],unit:['Einheit','guard0'],building:['Gebäude','tower'],paint:['Gelände','wood'],event:['Ereignis','book'],flag:['Banner','flag'],erase:['Entfernen','remove']})
  const editButton=(cmd,label,selected=false,disabled=false)=>'<button type="button" class="btn '+(selected?'selected':'')+'" data-do="edit-'+cmd+'" '+(disabled?'disabled':'')+'>'+label+'</button>'
  const point=(x,y)=>({x:Math.round(x),y:Math.round(y)})
  const title=k=>K.nodeNames[k]||K.units[k]?.name||K.buildings[k]?.name||k
  const planKey='scenario.draft'
  class Editor{
    constructor(app,file){
      this.app=app;this.undo=[];this.redo=[]
      Object.assign(this,K.cartography.config,{draft:K.cartography.makeEvent(),editing:-1})
      this.team=0;this.player=0;this.tool='home';this.types={node:'vein',unit:'guard',building:'house'}
      this.note='';this.bad=false
      if(!file){
        try{file=JSON.parse(storage.get(planKey))}catch{}
      }
      try{
        this.plan=file?K.readDraft(file):K.createDraft()
        this.preview=K.createScenario(this.plan,0,true)
      }catch{this.plan=K.createDraft();this.preview=K.createScenario(this.plan,0,true)}
    }
    html(){
      const s=this.plan,realm=Object.fromEntries(s.homes.map((_,i)=>[i,K.colorNames[i]+' · '+(K.nations[i%K.nations.length].name)]))
      const type=this.tool,options=K.sceneObjects[type]
      const choose=(key,list,v=s[key])=>selectField(key,fields[key]||key,list,v)
      const how={
        paint:K.t('Ziehe den Pinsel über die Karte. Die rechte Maustaste entfernt ein Pinselfeld. Rückgängig entfernt den ganzen letzten Strich.'),
        event:K.t('Wähle Auslöser, Wirkung und Reich. Klicke dann auf die Karte, um das Ereignis einmalig an diesem Ort auszulösen.'),
        home:K.t('Klicke auf Land, um das Startdorf zu versetzen. Natürliche Vorkommen ordnen sich um die Dörfer neu.'),
        node:K.t('Klicke mehrmals auf freie Felder, um Vorkommen zu verteilen.'),
        unit:K.t('Verteile Starttruppen für das gewählte Reich. Weitere Einheiten brauchen später Wohnraum.'),
        building:K.t('Platziere ein fertiges Startgebäude. Die Prüfung berücksichtigt die ganze Grundfläche.'),
        flag:K.t('Setze das Banner für das Ziel „Banner halten“ auf eine freie Fläche.'),
        erase:K.t('Entferne ein gesetztes Objekt oder lichte natürliche Rohstoffvorkommen. Rechte Maustaste entfernt direkt.')
      }[type]
      return '<div class="editorForm"><div class="prefRow"><label class="pref">'+K.t('Szenarioname')+'<input id="sceneName" maxlength="52" value="'+escapeText(s.name)+'"></label>'+
        choose('map',labels(K.mapChoices(s.map)))+choose('mode',labels(K.modes))+choose('size',K.sizes)+
        '<label class="pref">'+K.t('Kartennummer')+'<input id="sceneSeed" type="number" min="0" max="4294967295" value="'+s.seed+'"></label></div>'+
        '<div class="canvasRow"><div><div class="mapBoard"><canvas id="editorMap" width="1440" height="846" aria-label="'+K.t('Szenariokarte zum Platzieren von Objekten')+'"></canvas><small id="editorXY"></small></div>'+
        '<div class="editorLine">'+editButton('undo',K.t('Rückgängig'),false,!this.undo.length)+editButton('redo',K.t('Wiederholen'),false,!this.redo.length)+
        '<span>'+s.placed.length+' '+K.t('Objekte ·')+' '+s.homes.length+' '+K.t('Reiche')+'</span></div>'+
        '<div class="editorNote '+(this.bad?'warn':'')+'" role="status" id="editorNote">'+escapeText(this.note||how)+'</div></div>'+
        '<aside class="sceneSide"><div class="brushes">'+Object.entries(tools).map(([k,[v,pic]])=>editButton('brush-'+k,(pic==='remove'?icon(pic):img(pic))+v,type===k)).join('')+'</div>'+
        (type==='paint'&&!K.buildings[this.soil]?.track?'':selectField('team',type==='event'?K.t('Betroffenes Reich'):K.t('Reich zum Bauen'),realm,this.team))+K.cartography.extra(this)+
        (options?selectField('item',tools[type][0],Object.fromEntries(options.map(k=>[k,title(k)])),this.types[type]):'')+
        choose('goal',labels(K.sceneGoals))+'<div class="tiny">'+K.sceneGoals[s.goal].desc+'</div>'+
        (s.goal==='capture'&&!s.flag?'<div class="warn tiny">'+K.t('Es fehlt noch ein Banner.')+'</div>':'')+'</aside></div>'+
        '<div class="prefRow">'+choose('startAge',labels(K.ages.slice(1).reduce((all,v,i)=>({...all,[i+1]:v}),{})))+
        choose('stocks',labels(K.opening))+choose('difficulty',labels(K.levels))+selectField('fog',K.t('Kriegsnebel'),{0:K.t('Aus'),1:K.t('An')},Number(s.fog))+
        selectField('player',K.t('Spielen als'),realm,this.player)+'</div>'+
        K.cartography.logs(s)+'<div class="row editorButtons">'+editButton('close',K.t('Zurück'))+editButton('new',K.t('Neu'))+editButton('save',K.t('Speichern'))+editButton('export',K.t('Exportieren'))+
        editButton('open',K.t('Datei öffnen'))+'<input id="scenarioFile" type="file" accept=".json,application/json" hidden>'+ '<button type="button" class="btn" data-do="tales-draft">'+K.t('Eigene Kampagnen')+'</button>'+editButton('test',K.t('Testen'),true)+'</div></div>'
    }
    refresh(){
      const y=$('dialog').scrollTop
      this.app.hud.show('editor')
      $('dialog').scrollTop=y
    }
    message(text,bad=false){
      this.note=text;this.bad=bad
      const v=$('editorNote')
      if(v){v.textContent=text;v.classList.toggle('warn',bad)}
    }
    apply(next,note='',record=true){
      try{
        const plan=K.readDraft(next),g=K.createScenario(plan,0,true)
        if(record){
          this.undo.push(this.plan)
          if(this.undo.length>90)this.undo.shift()
          this.redo=[]
        }
        this.note=note;this.bad=false;this.plan=plan;this.preview=g
        if(this.team>=plan.homes.length)this.team=0
        if(this.player>=plan.homes.length)this.player=0
        this.refresh();return true
      }catch(e){this.message(e.message,true);return false}
    }
    revise(key,value){
      this.note='';this.bad=false
      if(K.cartography.revise(this,key,value))return
      if(key==='team'||key==='player'){this[key]=Number(value);this.refresh();return}
      if(key==='item'){this.types[this.tool]=value;this.refresh();return}
      const next=clone(this.plan)
      if(key==='name'){
        const name=value.trim().replace(/[<>&"']/g,'').slice(0,52)
        if(!name){this.message(K.t('Gib dem Szenario einen Namen.'),true);return}
        if(name!==this.plan.name){
          this.undo.push(this.plan);this.redo=[]
          this.plan={...next,name}
          $('sceneName').value=name
          $('dialog').querySelector('[data-do="edit-undo"]').disabled=false
        }
        return
      }
      next[key]=key==='fog'?value==='1':['startAge','seed'].includes(key)?Number(value):value
      if(key==='goal'&&value==='capture')this.tool='flag'
      if(['seed','mode','map','size'].includes(key)){
        if(key==='seed')next.seed=Number(value)>>>0
        if(key==='map'&&this.plan.name===(this.plan.map==='river'?K.t('An den alten Brücken'):K.maps[this.plan.map].name))
          next.name=next.map==='river'?K.t('An den alten Brücken'):K.maps[next.map].name
        Object.assign(next,{ruleset:K.ruleset,shores:true,homes:K.createDraft(next).homes,placed:[],cleared:[],paint:[],events:[],flag:null})
        this.apply(next,K.t('Neue Grundkarte. Mit Rückgängig kehrst du zur vorherigen Karte zurück.'))
      }else this.apply(next)
    }
    mark(pos,remove=false){
      const next=clone(this.plan),kind=remove?'erase':this.tool
      if(kind==='event'||kind==='paint')return K.cartography.mark(this,next,pos)
      if(kind==='erase'){
        const field=next.paint.findLastIndex(p=>dist(p,pos)<=p.radius)
        const marker=next.events.findIndex(p=>dist(p,pos)<75)
        if(marker>=0&&this.tool!=='paint'){next.events.splice(marker,1);this.editing=-1;return this.apply(next)}
        if(field>=0&&this.tool==='paint'){next.paint.splice(field,1);return this.apply(next)}
        const q=nearest(next.placed,pos,()=>true,88)
        if(q)next.placed.splice(next.placed.indexOf(q),1)
        else if(next.flag&&dist(next.flag,pos)<90)next.flag=null
        else if(field>=0)next.paint.splice(field,1)
        else{
          const n=nearest(this.preview.nodes,pos,n=>!n.designed,70)
          if(!n){this.message(K.t('Wähle ein gesetztes Objekt oder ein Vorkommen.'),true);return}
          next.cleared.push(point(n.x,n.y))
        }
      }else if(kind==='home')next.homes[this.team]=K.snap('hall',pos)
      else if(kind==='flag'){next.goal='capture';next.flag=pos}
      else{
        const type=this.types[kind],team=kind==='node'?-1:this.team
        next.placed.push({kind,type,team,...(kind==='building'?K.snap(type,pos):pos)})
      }
      this.apply(next)
    }
    valid(){
      try{return K.createScenario(this.plan,this.player)}
      catch(e){this.message(e.message,true);return null}
    }
    action(cmd){
      if(K.cartography.command(this,cmd))return
      this.editing=-1
      if(cmd.startsWith('brush-')){
        this.tool=cmd.slice(6);this.note='';this.bad=false;this.refresh();return
      }
      if(cmd==='close')return this.app.hud.show('menu')
      if(cmd==='new')return this.apply(K.createDraft(),K.t('Neue Karte. Die vorige Karte lässt sich wiederherstellen.'))
      if(cmd==='undo'||cmd==='redo'){
        const source=this[cmd],to=this[cmd==='undo'?'redo':'undo']
        if(!source.length)return
        const next=source.pop()
        to.push(this.plan)
        this.apply(next,cmd==='undo'?K.t('Änderung zurückgenommen.'):K.t('Änderung wiederhergestellt.'),false)
        return
      }
      if(cmd==='open')return $('scenarioFile').click()
      if(cmd==='save'){
        const ok=storage.set(planKey,JSON.stringify(this.plan))
        return this.message(ok?K.t('Entwurf in diesem Browser gespeichert.'):K.t('Kein Speicherplatz. Exportiere die Karte als Datei.'),!ok)
      }
      const g=this.valid()
      if(!g)return
      if(cmd==='export'){K.downloadJSON(K.t('Szenario'),this.plan);this.message(K.t('Szenariodatei erstellt.'))}
      if(cmd==='test'){
        this.app.rememberSession()
        this.app.restart(g)
        this.app.hud.show('sceneInfo')
      }
    }
    bind(){
      const root=$('dialog').querySelector('.editorForm')
      for(const el of root.querySelectorAll('[data-pref]'))el.onchange=()=>this.revise(el.dataset.pref,el.value)
      $('sceneName').onchange=e=>this.revise('name',e.target.value)
      $('sceneSeed').onchange=e=>this.revise('seed',e.target.value)
      $('scenarioFile').onchange=async e=>{
        if(!e.target.files.length)return
        try{
          const file=K.readDraft(await K.loadJSON(e.target,1))
          K.createScenario(file,0)
          this.apply(file,K.t('Szenario geladen. Wähle eine Seite für den Test.'))
        }catch(e){this.message(K.t('Import fehlgeschlagen.')+' '+e.message,true)}
      }
      const canvas=$('editorMap'),box=this.preview.terrain.box
      const at=e=>{
        const bounds=canvas.getBoundingClientRect()
        return point(box.left+(e.clientX-bounds.left)/bounds.width*box.width,box.top+(e.clientY-bounds.top)/bounds.height*box.height)
      }
      canvas.onclick=e=>this.mark(at(e),false)
      canvas.oncontextmenu=e=>{e.preventDefault();this.mark(at(e),true)}
      canvas.onpointermove=e=>{
        const p=at(e),reason=this.preview.terrain.wet(p.x,p.y)?K.t('Wasser'):K.t('Land')
        $('editorXY').textContent=reason+' · '+p.x+' / '+p.y
      }
      this.paint(canvas)
      K.cartography.bind(this,canvas,at)
    }
    paint(canvas){
      const c=canvas.getContext('2d'),g=this.preview,s=this.plan,terrain=g.terrain,box=terrain.box
      const sx=canvas.width/box.width,sy=canvas.height/box.height
      const art=this.app.view.images
      const draw=(key,p,w)=>{if(art[key])K.sprite(c,art[key],p.x,p.y,w,.76)}
      c.save();c.scale(sx,sy);c.translate(-box.left,-box.top)
      c.drawImage(art.grass,box.left,box.top,box.width,box.height)
      c.fillStyle='#122a2930';c.fillRect(box.left,box.top,box.width,box.height)
      if(!terrain.bank)for(const [pad,col] of [[12,'#c1af77'],[0,'#447f96'],[-10,'#276f90']]){
        c.fillStyle=col
        for(let y=box.top;y<=box.bottom;y+=2){
          const r=terrain.waterRadius(y)+pad
          if(r>0)c.fillRect(terrain.riverX(y)-r,y,2*r,3)
        }
      }
      if(!terrain.bank&&terrain.shore)for(let y=box.top;y<box.bottom;y+=2){
        const a=terrain.shore(y)
        if(a){c.fillStyle='#91a957';c.fillRect(a.x-a.radius,y,a.radius*2,3)}
      }
      K.cartography.draw(c,g,s)
      for(const y of terrain.bridges){
        c.fillStyle='#755435';c.fillRect(terrain.riverX(y)-151,y-19,302,38)
        c.fillStyle='#cfad76';c.fillRect(terrain.riverX(y)-151,y-15,302,30)
      }
      for(const d of g.decor)if(d.solid)draw(d.style||d.type,d,d.w)
      const mark=(p,r,color)=>{
        c.strokeStyle='#172432';c.lineWidth=10;c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);c.stroke()
        c.lineWidth=5;c.strokeStyle=color;c.stroke()
      }
      for(const o of [...g.nodes,...g.posts,...g.fish,...g.relics]){
        if(o.designed)mark(o,46,'#fff1aa')
        draw(o.type,o,o.designed?Math.max(76,o.w):o.w)
      }
      for(const b of g.structures){
        if(K.buildings[b.type].track){
          c.fillStyle=b.type==='road'?'#c18751':'#cac6af'
          c.beginPath();for(const p of K.corners(b,1))c.lineTo(p.x,p.y)
          c.closePath();c.fill();continue
        }
        const w=b.type==='hall'?218:Math.min(154,buildingsWidth(b))
        mark(b,b.type==='hall'?91:48,colors[b.team])
        draw(g.art(b.type,b.team)+'_'+b.team in art?g.art(b.type,b.team)+'_'+b.team:g.art(b.type,b.team),b,w)
      }
      for(const u of g.units){
        K.ellipse(c,u.x,u.y,19,17,'#18212b')
        K.ellipse(c,u.x,u.y,14,12,colors[u.team])
        if(u.designed){
          const key=g.art(u.type,u.team)
          draw(art[key+'_'+u.team]?key+'_'+u.team:key,u,68)
        }
      }
      for(const [i,h] of g.homes.entries()){
        K.ellipse(c,h.x,h.y+39,36,33,'#0f1923');K.ellipse(c,h.x,h.y+39,32,29,colors[i])
        c.textAlign='center';c.fillStyle='#0f1923';c.font='bold 42px sans-serif';c.fillText(String(i+1),h.x,h.y+54)
      }
      if(s.goal==='ruins')for(const p of g.valley.sanctuaries){mark(p,K.ruinRadius,'#ffd957');draw('abbeyRuin',p,116)}
      if(s.goal==='capture'&&s.flag){mark(s.flag,100,'#ffd957');draw('flag',s.flag,134)}
      K.cartography.labels(c,s)
      c.restore()
    }
  }
  const buildingsWidth=b=>K.buildings[b.type].w
  Object.assign(K,{Editor})
})(globalThis.KF)
