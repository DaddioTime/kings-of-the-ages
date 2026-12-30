'use strict'
;((K)=>{
  const {chapters,storage,fmt,roman,img,icon}=K
  const fail=K.labels({
    late:'Die Zeit ist abgelaufen. Noch fehlt ein Teil des Auftrags.',
    storm:'Das Licht am Kamm ist erloschen. Nach jeder Böe braucht der Turm eine Reparatur.',
    dusk:'Der Treck hat die Furt erreicht. Im Dorf fehlt noch ein Teil der Versorgung.',
    route:'Die Salzstrasse ist unterbrochen. Für den Winter fehlt eine Lieferung aus Tannberg.',
    market:'Der Markt von Tannberg ist gefallen.',
    pine:'Am Morgen reichte das Korn in Tannberg nicht mehr.',
    veil:'Am Morgen reichte das Korn in Veilburg nicht mehr.',
    village:'Das Zollhaus an der Furt ist gefallen.',
    friend:'Ein verbündetes Dorf ist gefallen.',
    giveup:'Du hast den Auftrag aufgegeben.'
  })
  const key='chronicle.runa'
  let completed=0,blocked=false
  const results=new Map()
  const best=i=>{
    const stored=Number(storage.get(key+'.best.'+i)),c=K.episode(i)
    const score=Number.isSafeInteger(stored)&&stored>=1&&stored<=c.limit/K.STEP?stored:Infinity
    return Math.min(results.get(i)||Infinity,score)
  }
  const record=i=>{
    const v=best(i),c=K.episode(i)
    return Number.isFinite(v)?K.medal(c,v)+' · '+fmt(Math.ceil(v*K.STEP)):K.t('Noch keine Medaille')
  }
  const marks=c=>'<div class="thresholds">'+c.marks.map((n,i)=>'<span>'+[K.t('Gold'),K.t('Silber'),K.t('Bronze')][i]+' · '+fmt(n)+'</span>').join('')+'</div>'
  const progress=()=>{
    const n=Number(storage.get(key))
    if(Number.isInteger(n)&&n>=0&&n<=chapters.length)completed=Math.max(completed,n)
    return completed
  }
  function complete(app){
    const g=app.game
    if(!g.mission||app.playback||app.net?.watch||g.me!==0||g.result?.winner!==0)return
    const i=g.mission.chapter
    if(K.episode(i).marks){
      if(g.tick>0&&g.tick<best(i)){
        results.set(i,g.tick)
        blocked=!storage.set(key+'.best.'+i,String(g.tick))
      }
      return
    }
    if(i!==progress())return
    completed=i+1
    blocked=!storage.set(key,String(completed))
  }
  const warning=()=>blocked?'<p role="status" class="warn">'+K.t('Dieser Browser blockiert den Speicher. Deine Freischaltungen gelten bis zum Schliessen der Seite.')+'</p>':''
  const portrait=i=>img(i>=chapters.length?'medals':'saga'+(i+1),'sagaPainting')
  const header=(i,caption)=>'<div class="taleHeader">'+portrait(i)+'<span>'+(roman[i+1]||K.t('Übung'))+' · '+caption+'</span></div>'
  const row=(...items)=>'<div class="row storyActions">'+items.join('')+'</div>'
  const button=(id,label,primary=false,disabled=false)=>'<button class="btn'+(primary?' primary':'')+'" data-do="'+id+'"'+(disabled?' disabled':'')+'>'+label+'</button>'
  const back=()=>button('book-close',K.t('Zurück zur Partie'))
  function book(g,practice=false){
    const nav='<div class="tabs">'+button('book-story',K.t('Runas Chronik'),!practice)+button('book-lessons',K.t('Übungsplatz'),practice)+button('tales-list',K.t('Eigene Kampagnen'))+'</div>'
    const links=row(g.mission?back():button(g.result?'result':'menu',K.t('Zurück')),g.mission&&!g.result?button('mission',K.t('Aktuelle Mission'),true):'')
    const warn=g.mission&&!g.result&&g.started?'<p class="warn">'+K.t('Ein neuer Auftrag ersetzt die laufende Mission. Du kannst sie vorher im Spielmenü speichern.')+'</p>':''
    if(practice)return nav+'<div class="practice">'+K.lessons.map((c,j)=>{
      const i=j+chapters.length
      return '<button data-do="book-'+i+'" class="lesson">'+img(c.cover)+'<span><small>'+c.kind+'</small><strong>'+c.title+'</strong><span>'+c.objective+'</span>'+
        marks(c)+'<b>'+record(i)+'</b></span></button>'
    }).join('')+'</div>'+warning()+warn+links
    const n=progress()
    const pages=chapters.map((c,i)=>{
      const lock=i>n,done=i<n
      const state=lock?K.t('Nach Kapitel')+' '+roman[i]:done?K.t('Abgeschlossen ✓'):K.t('Kapitel beginnen')
      return '<button data-do="book-'+i+'" class="episode '+(done?'won':lock?'locked':'next')+'" '+(lock?'disabled':'')+'>'+
        portrait(i)+'<span><small>'+roman[i+1]+' · '+c.kind+'</small><strong>'+c.title+'</strong><em>'+state+'</em></span></button>'
    })
    return nav+'<p class="center tiny">'+K.t('Die Chronik der Fährfrau Runa ·')+' '+n+' '+K.t('von')+' '+chapters.length+' '+K.t('Kapiteln abgeschlossen')+'</p>'+
      '<div class="chronicle">'+pages.join('')+'</div>'+warning()+
      warn+links
  }
  function boxes(steps){
    return '<div class="milestones">'+steps.map(([label,now,total])=>
      '<span class="'+(now>=total?'met':'')+'"><b>'+label+'</b><span>'+Math.floor(now)+' / '+total+(now>=total?' ✓':'')+'</span></span>').join('')+'</div>'
  }
  function briefing(g,ack='',net=null){
    const m=g.mission,i=m.chapter,c=K.episode(i)
    let extra='',state='',label=''
    if(!i){
      const [h,l,f,w]=K.settlement(g,0)
      label=fmt(Math.ceil(540-g.clock))+' '+K.t('bis zur Ankunft')
      state=boxes([[K.t('Häuser'),h,2],[K.t('Holzhütte'),l,1],[K.t('Mühle'),f,1],[K.t('Siedler',true),w,8]])
    }else if(i===1){
      label=fmt(Math.ceil(240-g.clock))+' '+K.t('bis zum Winter')
      state=boxes([[K.t('Ladungen'),m.loads,4],[K.t('Ab 02:30'),+(m.last*K.STEP>=150),1]])
      extra=row(button('book-pass',icon('locate')+' '+K.t('Zum Steinpass')),button('book-carts',img('trader')+' '+K.t('Karren zeigen')))
    }else if(i>=3){
      label=fmt(Math.max(0,Math.ceil(c.limit-g.clock)))+' '+K.t('verbleibend')
      state=boxes(g.milestones())+(c.marks?marks(c)+'<p class="tiny center">'+K.t('Bestzeit ·')+' '+record(i)+'</p>':'')
      const pin=g.get(m.pin),captions={3:K.t('Fischerboot'),4:K.t('Heiler'),5:K.t('Torstelle'),6:K.t('Fähre'),7:K.t('Mühle'),8:K.t('Alter Turm'),9:K.t('Heiler'),12:K.t('Mühle'),13:K.t('Heiler'),15:K.t('Handelskarren')}
      extra=row(pin?button('book-pin',icon('locate')+' '+captions[i]):'',
        i===15?button('book-carts',K.t('Beide Karren')):'',
        i===6?button('book-shore',icon('locate')+' '+K.t('Zweites Ufer')):'',
        i===7?button('book-food-1',img('food')+K.t('100 an')+' '+g.realm(1),true,g.teams[0].resources.food<100||!g.has(0,'market')):'',
        [4,9,13].includes(i)?button('book-relics',K.t('Reliquienkarte')):'')+
        '<div class="center tiny taleNote" role="status">'+ack+'</div>'
    }else{
      label=K.t('Nacht')+' '+(m.frost+1)+' · '+fmt(Math.ceil((m.frost+1)*60-g.clock))+' '+K.t('bis zum Morgen')
      const food=id=>Math.floor(g.teams[id].resources.food),need=K.rations(m)
      state=boxes([['Tannberg',food(1),need],['Veilburg',food(2),need]])
      const enough=g.has(0,'market')&&food(0)>=100
      extra='<p class="tiny center">'+K.t('Dein Vorrat ·')+' '+food(0)+' '+K.t('Nahrung')+(!g.has(0,'market')?' '+K.t('· Baue einen Markt.'):'')+'</p>'+
        row(...[1,2].map(id=>button('book-food-'+id,img('food')+K.t('100 an')+' '+g.realm(id),enough&&food(id)<need,!enough)))+
        '<div class="center tiny taleNote" role="status">'+ack+'</div>'
    }
    return header(i,label)+'<p>'+c.story+'</p><h2>'+K.t('Dein Auftrag')+'</h2><p>'+c.objective+'</p>'+state+
      '<p class="tiny">'+c.hint+'</p>'+extra+row(net?'':c.marks?button('book-lessons',K.t('Übungsplatz')):button('book',K.t('Alle Kapitel')),button('book-play',g.started?K.t('Weiterspielen'):net&&net.seat!==0?K.t('Dorf ansehen'):K.t('Losspielen'),true))
  }
  function ending(g,net=null){
    const m=g.mission,i=m.chapter,c=K.episode(i),win=g.result.winner===0
    if(c.marks)return header(i,c.title+' · '+fmt(Math.ceil(g.clock)))+
      (win?'<h2 class="center">'+K.medal(c,g.tick)+' · '+fmt(Math.ceil(g.tick*K.STEP))+'</h2><p class="center">'+K.t('Bestzeit ·')+' '+record(i)+'</p>':'<p>'+c.hint+'</p>')+
      marks(c)+warning()+row(button('book-lessons',K.t('Übungsplatz')),button('book-'+i,K.t('Noch einmal'),true),back())
    if(net)return header(i,c.title+' · '+fmt(g.clock))+'<p>'+(win?c.end:fail[g.result.reason]||K.t('Der Auftrag ist gescheitert.'))+'</p>'+
        (net.seat===0?row(button('net:record',K.t('Wiederholung speichern')),button('net:rematch',win&&i+1<chapters.length?K.t('Nächstes Kapitel vorbereiten'):K.t('Zurück zum Spielraum'),true)):'<p class="tiny center">'+K.t('Der Gastgeber kann die nächste Runde vorbereiten.')+'</p>')
    const next=i+1,goOn=win&&next<chapters.length&&next<=progress()
    return header(i,c.title+' · '+fmt(g.clock))+'<p>'+(win?c.end:fail[g.result.reason]||K.t('Deine Mission ist gescheitert.'))+'</p>'+
      (win?'<h2 class="center">'+(goOn?K.t('Freigeschaltet ·')+' '+chapters[next].title:K.t('Die Chronik ist vollständig.'))+'</h2>':'<p class="tiny">'+c.hint+'</p>')+
      warning()+row(button('book',K.t('Alle Kapitel')),button('tapes',K.t('Wiederholung')),button('book-'+i,K.t('Noch einmal'),!win))+
      row(back(),goOn?button('book-'+next,K.t('Weiter zu Kapitel')+' '+roman[next+1],true):button('new',K.t('Neue Partie'),win))
  }
  function command(app,part){
    if(app.playback||app.net&&!/^(?:mission|book-(?:play|pass|carts|pin|shore|relics|food-[12]))$/.test(part))return
    const g=app.game,hud=app.hud
    if(['book','book-story','book-lessons'].includes(part)){
      hud.practice=part==='book-lessons';hud.show('book');return
    }
    if(part==='mission'&&g.mission){
      hud.bookAck=''
      hud.show(part)
      return
    }
    if(/^book-\d{1,2}$/.test(part)){
      const i=Number(part.slice(5))
      if(!K.episode(i)||i>progress()&&!K.episode(i).marks)return
      if(!g.mission)app.rememberSession()
      app.restart(K.startChapter(i));hud.bookAck='';hud.show('mission')
      app.sound.chime([261,392,493,523],.25)
      return
    }
    if(!g.mission)return
    if(part==='book-close'){
      app.restoreSession()
      if(app.game.result)hud.show('result')
      return
    }
    if(g.result)return
    if(part==='book-play'){
      if(app.net){if(!g.started&&app.net.seat===0)app.net.control('pause')}
      else{g.begin();app.paused=false}
      hud.close();app.last=performance.now()
    }
    if(part==='book-pass'&&g.mission.chapter===1){
      const p=g.saltPass()
      hud.close();app.view.focus(p);app.pointFx(p)
    }
    if(part==='book-carts'&&[1,15].includes(g.mission.chapter)){
      const carts=g.people(0,'trader')
      hud.close()
      if(carts.length)app.select(carts,{focus:true})
      else{app.cycle('market');app.warn(K.t('Bilde Ersatzkarren im Markt aus.'),'trader')}
    }
    if(part==='book-pin'||part==='book-shore'){
      const obj=g.get(g.mission.pin)
      let p=obj
      if(part==='book-shore'&&g.mission.chapter===6){
        const ferry=obj||g.people(0,'ferry')[0],coast=g.home(1)||g.homes[1]
        p=(ferry&&g.landing(ferry,coast)?.land)||coast
      }
      if(p){
        hud.close();app.view.focus(p);app.pointFx(p)
        if(p===obj&&p.team===g.me)app.select(p,{focus:true})
      }
    }
    if(part==='book-relics')hud.show('relicBook')
    if(/^book-food-[12]$/.test(part)&&(g.mission.chapter===2||g.mission.chapter===7&&part==='book-food-1')){
      const target=Number(part.slice(-1)),r=app.issue('tribute',{type:'food',target})
      hud.bookAck=r.error||K.t('100 Nahrung in')+' '+g.realm(target)+' '+K.t('angekommen.')
      hud.show('mission')
    }
  }
  K.chronicle={complete,progress,best,record,book,briefing,ending,command}
})(globalThis.KF)
