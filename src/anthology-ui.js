'use strict'
;((K)=>{
  const {anthology:A,storage,escapeText:esc,icon,img,$}=K,key='campaigns.1'
  let shelf=[],saved,blocked=false,selected=0,editing=false,returnPage='book',message='',pending='',target=null,draftTitle=''
  const button=(cmd,text,style='',disabled=false)=>'<button class="btn '+style+'" type="button" data-do="tales-'+cmd+'"'+(disabled?' disabled':'')+'>'+text+'</button>'
  const tool=(cmd,mark,description,disabled=false)=>'<button type="button" class="btn" data-do="tales-'+cmd+'" title="'+esc(description)+'" aria-label="'+esc(description)+'"'+(disabled?' disabled':'')+'>'+mark+'</button>'
  const row=(...items)=>'<div class="row storyActions">'+items.join('')+'</div>'
  const warning=()=>blocked?'<p role="alert" class="warn">'+K.t('Speichern im Browser fehlgeschlagen. Exportiere deine Kampagne vor dem Schliessen.')+'</p>':''
  const status=()=>'<div id="talesNote" class="tiny" role="status">'+esc(message)+'</div>'
  function restore(){
    if(saved!==undefined)return
    saved=storage.get(key)
    if(!saved)return
    try{
      const data=JSON.parse(saved)
      K.check(Array.isArray(data)&&data.length<=50)
      shelf=data.map(({book,won})=>{
        book=A.read(book,false)
        return {book,won:A.victories(book,won)}
      })
    }catch{blocked=true;saved='invalid'}
  }
  function remember(){
    // Never overwrite a newer library from another tab, or corrupt data.
    const text=JSON.stringify(shelf)
    blocked=saved!==storage.get(key)||!storage.set(key,text)
    if(!blocked)saved=text
  }
  const find=j=>{
    restore()
    const exact=shelf.findIndex(c=>c.book.name===j.name&&A.matches(c.book,j))
    if(exact>=0)return exact
    const possible=shelf.filter(c=>A.matches(c.book,j))
    return possible.length===1?shelf.indexOf(possible[0]):-1
  }
  function complete(app){
    const g=app.game,j=g.scenario?.journey
    if(!j||app.net||app.playback)return
    const found=find(j),entry=shelf[found]
    if(!entry)return
    const won=A.award(entry.book,entry.won,g)
    selected=found
    if(won.length>entry.won.length){entry.won=won;remember()}
  }
  const caption=j=>'<p class="center tiny">'+esc(j.name)+' · '+K.phrase('Kapitel {0} von {1}',j.index+1,j.route.length)+'</p>'
  function ending(g){
    const j=g.scenario.journey,i=find(j),entry=shelf[i],win=g.result.winner>=0&&g.allied(g.result.winner,g.me)
    const advance=win&&entry&&entry.won.length>j.index&&j.index+1<entry.book.chapters.length
    const show=advance?'<h2 class="center">'+K.t('Freigeschaltet ·')+' '+esc(entry.book.chapters[j.index+1].plan.name)+'</h2>':
      win&&entry&&entry.won.length===entry.book.chapters.length?'<h2 class="center">'+K.t('Kampagne abgeschlossen')+'</h2>':''
    return caption(j)+show+warning()+(!entry?'<p class="warn">'+K.t('Öffne die passende Kampagnendatei in der Bibliothek, um weiterzuspielen.')+'</p>':'')+
      row(button('home',K.t('Eigene Kampagnen')),button('retry',K.t('Noch einmal'),advance?'':'primary'),
        advance?button('next',icon('play')+K.t('Weiter zu Kapitel')+' '+(j.index+2),'primary'):'')
  }
  function freshName(base){
    let name=base,i=2
    while(shelf.some(c=>c.book.name===name)){const end=' · '+i++;name=base.slice(0,52-end.length)+end}
    return name
  }
  function setBook(book,previous){
    K.check(!shelf.some((e,i)=>i!==previous&&e.book.name===book.name),K.t('Dieser Name ist bereits vergeben.'))
    if(!shelf[previous]){
      K.check(shelf.length<50,K.t('Die Bibliothek ist voll. Exportiere und entferne eine Kampagne.'))
      previous=shelf.length
    }
    const won=A.victories(book,shelf[previous]?.won)
    shelf[previous]={book,won}
    selected=previous
    draftTitle='';target=null
    remember()
  }
  function display(app,note='',index){
    message=note;pending=''
    app.hud.show('tales')
    if(index!==undefined)$('dialog').querySelector('[data-chapter="'+index+'"]')?.scrollIntoView({block:'nearest'})
  }
  function failure(e){
    message=e.message
    const p=$('talesNote')
    if(p){p.textContent=message;p.classList.add('warn');p.scrollIntoView({block:'nearest'})}
  }
  const pictures={hall:'hall',conquest:'guard0',capture:'flag',ruins:'abbeyRuin',regicide:'crown',wonder:'wonder',rush:'wonder',defend:'wonder',trade:'trader',commerce:'trader',economy:'house',relics:'relic',single:'relic'}
  function list({book,won}){
    return '<ol class="volumeList">'+book.chapters.map(({plan,seat},i)=>{
      const lock=won.length<i,done=i<won.length
      const actions=editing?'<div class="volumeTools">'+
        tool('up-'+i,'↑',K.t('Nach oben'),i===0)+tool('down-'+i,'↓',K.t('Nach unten'),i+1===book.chapters.length)+
        tool('edit-'+i,img('hammer'),K.t('Im Editor bearbeiten'))+tool('drop-'+i,icon('remove'),K.t('Kapitel entfernen'))+'</div>':
        button('play-'+i,lock?icon('lock')+' '+K.t('Nach Kapitel')+' '+i:done?icon('check')+' '+K.t('Noch einmal'):icon('play')+' '+K.t('Kapitel beginnen'),lock||done?'':'primary',lock)
      return '<li data-chapter="'+i+'" class="'+(done?'finished':lock?'later':'current')+'"><span class="num">'+(i+1)+'</span>'+
        img(pictures[plan.goal]||'book','volumeArt')+'<span class="volumeLabel"><strong>'+esc(plan.name)+'</strong>'+
        '<small>'+K.maps[plan.map].name+' · '+K.sceneGoals[plan.goal].name+' · '+K.colorNames[seat]+'</small></span>'+actions+'</li>'
    }).join('')+'</ol>'
  }
  function library(app){
    restore()
    const e=shelf[selected],book=e?.book,draft=app.editor,active=editing||!book
    const picker=shelf.length?'<label class="pref">'+K.t('Bibliothek')+'<select id="talesSelect">'+
      (!book?'<option value="-1">'+K.t('Neue Kampagne')+'</option>':'')+
      shelf.map(({book:b},i)=>'<option value="'+i+'" '+(i===selected?'selected':'')+'>'+esc(b.name)+'</option>').join('')+'</select></label>':''
    const editor=active?'<div class="volumeTitle"><label class="pref">'+K.t('Kampagnenname')+'<input id="talesTitle" maxlength="52" value="'+esc(book?.name||draftTitle||freshName(K.t('Meine Kampagne')))+'"></label>'+
      (book?button('rename',K.t('Umbenennen')):'')+'</div>':''
    const current=draft&&target&&target.book===book&&target.chapter===book?.chapters[target.index]
    const add=active?'<div class="volumeSource"><div>'+img('book','volumeArt')+'<span class="volumeLabel"><small>'+K.t('Szenarioeditor')+'</small><strong>'+
      (draft?esc(draft.plan.name):K.t('Entwirf ein Kapitel oder öffne eine Datei.'))+'</strong></span></div>'+
      button('editor',draft?K.t('Zum Editor'):K.t('Szenarioeditor'))+
      (current?button('replace-'+target.index,K.phrase('Kapitel {0} ersetzen',target.index+1),'primary'):'')+
      (draft?button('append',icon('plus')+K.t('Kapitel hinzufügen'),current?'':'primary',book?.chapters.length>=A.limit):'')+'</div>':''
    const head='<div class="prefRow volumeTop">'+picker+button('new',icon('plus')+K.t('Neue Kampagne'))+
      button('open',icon('load')+K.t('Datei öffnen'))+'<input id="talesFile" type="file" hidden accept=".json,application/json">'+
      (book?button('export',icon('save')+K.t('Exportieren')):'')+'</div>'
    const info=book?'<div class="volumeProgress"><span>'+e.won.length+' '+K.t('von')+' '+book.chapters.length+' '+K.t('Kapiteln abgeschlossen')+'</span>'+
      '<progress value="'+e.won.length+'" max="'+book.chapters.length+'"></progress></div>':''
    const foot=row(button('back',K.t('Zurück')),book&&active?button('erase',K.t('Kampagne entfernen')):'',
      book?button('toggle',active?K.t('Fertig'):K.t('Bearbeiten'),active?'primary':''):'')
    if(pending){
      const [cmd,n]=pending.split('-')
      const query=cmd==='erase'?K.t('Diese Kampagne mit ihrem Fortschritt aus der Bibliothek entfernen?'):cmd==='drop'?K.t('Dieses Kapitel aus der Kampagne entfernen?'):
        cmd==='play'?K.t('Die laufende Mission durch dieses Kapitel ersetzen?'):K.t('Die Änderung setzt den Fortschritt ab diesem Kapitel zurück.')
      const what=n!==undefined?book.chapters[n].plan.name:book.name
      return '<div class="center"><h2>'+esc(what)+'</h2><p>'+query+'</p>'+status()+
        row(button('cancel',K.t('Abbrechen')),button('confirm',K.t('Bestätigen'),cmd==='play'?'primary':'danger'))+'</div>'
    }
    return '<div class="volumes">'+head+editor+info+warning()+status()+(book?list(e):'<p class="center tiny">'+K.t('Verbinde bis zu zwölf Szenarien. Jeder Sieg öffnet das nächste Kapitel. Die Datei enthält die Karten und Spielseiten. Dein Fortschritt bleibt hier.')+'</p>')+add+foot+'</div>'
  }
  function start(app,entry,n){
    const g=A.play(entry.book,n,entry.won)
    if(!app.game.scenario?.journey)app.rememberSession()
    app.restart(g);app.hud.show('sceneInfo')
  }
  function update(app,cmd,force){
    const [op,x]=cmd.split('-'),i=Number(x),entry=shelf[selected],book=entry?.book,chapters=book?.chapters.slice()||[]
    const confirm=()=>{pending=cmd;app.hud.show('tales')}
    if(op==='play'){
      if(!force&&(app.game.scenario||app.game.mission)&&app.game.started&&!app.game.result)return confirm()
      return start(app,entry,i)
    }
    if(op==='erase'){
      if(!force)return confirm()
      shelf.splice(selected,1);selected=Math.max(0,selected-1)
      remember();editing=false;target=null
      return display(app)
    }
    if(op==='edit'){
      const {plan,seat}=chapters[i]
      app.editor??=new K.Editor(app,plan)
      app.editor.player=seat
      app.editor.team=seat
      target={index:i,book,chapter:chapters[i]}
      app.editor.apply(plan,K.t('Kehre über «Eigene Kampagnen» zurück, um das Kapitel zu ersetzen.'))
      return
    }
    let pos=i
    if(op==='append'||op==='replace'){
      const c=A.chapter({plan:app.editor.plan,seat:app.editor.player})
      if(op==='append'){pos=chapters.length;chapters.push(c)}else chapters[i]=c
    }else if(op==='up'||op==='down'){
      pos=op==='up'?i-1:i+1
      K.check(chapters[i]&&chapters[pos])
      ;[chapters[i],chapters[pos]]=[chapters[pos],chapters[i]]
    }else if(op==='drop'){
      if(chapters.length===1)return update(app,'erase',force)
      if(!force)return confirm()
      chapters.splice(i,1);pos=Math.min(pos,chapters.length-1)
    }else return
    const name=$('talesTitle')?.value??book?.name
    const next=A.read({format:A.format,name,chapters,ruleset:K.ruleset},false)
    if(!force&&entry&&A.victories(next,entry.won).length<entry.won.length)return confirm()
    setBook(next,selected)
    display(app,K.t('Kampagne aktualisiert.'),pos)
  }
  function command(app,cmd){
    if(app.net||app.playback)return
    const hud=app.hud,g=app.game,j=g.scenario?.journey
    restore()
    try{
      if(cmd==='list'||cmd==='draft'||cmd==='home'){
        if(j&&cmd==='home'){
          const i=find(j)
          if(i>=0)selected=i
          if(g.result||!g.started)app.restoreSession()
        }
        editing=cmd==='draft'
        returnPage=editing?'editor':cmd==='home'&&g===app.game?'sceneInfo':'book'
        if(editing&&target&&shelf.some(e=>e.book===target.book))selected=shelf.findIndex(e=>e.book===target.book)
        return display(app)
      }
      if(cmd==='retry'&&j){
        const retry=K.createScenario(g.scenario.plan,g.me)
        retry.scenario.journey=K.clone(j)
        app.restart(retry);return hud.show('sceneInfo')
      }
      if(cmd==='next'&&j&&g.result){
        const entry=shelf[find(j)]
        if(entry)return start(app,entry,j.index+1)
        return
      }
      if(hud.page!=='tales')return
      if(cmd==='back')return hud.show(returnPage)
      if(cmd==='editor'){app.editor??=new K.Editor(app);return hud.show('editor')}
      if(cmd==='toggle'){editing=!editing;return display(app)}
      if(cmd==='new'){draftTitle='';selected=-1;editing=true;target=null;display(app);$('talesTitle').select();return}
      if(cmd==='open')return $('talesFile').click()
      if(cmd==='export')return K.downloadJSON(K.t('Kampagne'),shelf[selected].book)
      if(cmd==='rename'){
        const name=A.label($('talesTitle').value)
        setBook({...shelf[selected].book,name},selected)
        return display(app,K.t('Kampagne aktualisiert.'))
      }
      if(cmd==='cancel')return display(app)
      if(cmd==='confirm')return update(app,pending,true)
      update(app,cmd,false)
    }catch(e){failure(e)}
  }
  function bind(app){
    const file=$('talesFile'),picker=$('talesSelect'),title=$('talesTitle')
    if(title&&!shelf[selected])title.oninput=()=>{draftTitle=title.value}
    if(picker)picker.onchange=()=>{selected=Number(picker.value);target=null;display(app)}
    if(file)file.onchange=async()=>{
      if(!file.files.length)return
      try{
        const data=await K.loadJSON(file,4)
        if(!file.isConnected)return
        if(data?.format==='kronenfurt.scenario'){
          const c=A.chapter({plan:data,seat:0}),book=shelf[selected]?.book
          const name=$('talesTitle')?.value??book?.name
          setBook(A.read({format:A.format,name,chapters:[...book?.chapters||[],c],ruleset:K.ruleset},false),selected)
          editing=true
        }else{
          const book=A.read(data)
          const existing=shelf.findIndex(e=>JSON.stringify(e.book)===JSON.stringify(book))
          if(existing<0)setBook({...book,name:freshName(book.name)},-1)
          else selected=existing
          editing=false
        }
        display(app,K.t('Kampagne geladen.'))
      }catch(e){file.value='';failure(e)}
    }
  }
  K.library={library,bind,command,complete,ending,caption}
})(globalThis.KF)
