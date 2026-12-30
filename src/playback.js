'use strict'
;((K)=>{
  const {$,fmt,icon,STEP,clamp}=K
  const rates=[.5,1,2,4,8]
  const btn=(act,label,picture='')=>'<button class="btn" data-do="film-'+act+'" aria-label="'+label+'">'+(picture?icon(picture):label)+'</button>'
  const timelineLabel=t=>fmt(t*STEP)
  // Build an index from recorded commands only. Neither seeking nor the
  // camera needs to simulate the entire movie to find a battle.
  function chapters(file){
    const labels={engage:K.t('Angriff'),attack:K.t('Angriff'),secure:K.t('Vorrücken'),raidVillage:K.t('Angriff'),
      land:K.t('Anlanden'),embark:K.t('Einsteigen'),muster:K.t('Verstärkung'),age:K.t('Aufstieg'),
      groundShot:K.t('Belagerung'),villageGuard:K.t('Dorfwache'),relic:K.t('Reliquie'),restoreDistrict:K.t('Viertel wiederaufbauen')}
    const last=new Map(),events=new Map()
    for(const e of file.orders){
      const c=e.cmd,k=c.action==='queue'&&c.type==='age'?'age':c.action
      if(!Object.hasOwn(labels,k))continue
      const tag=e.actor+':'+k
      if(e.tick-(last.get(tag)??-Infinity)<(k==='muster'?3:10)/STEP)continue
      last.set(tag,e.tick)
      const list=events.get(k)||[]
      list.push({label:labels[k],e});events.set(k,list)
    }
    // Keep long sessions usable and retain their first and last events.
    return [...events].map(([k,list])=>{
      const items=list.length<=60?list:Array.from({length:60},(_,i)=>list[Math.round(i*(list.length-1)/59)])
      return {label:labels[k],items}
    })
  }
  function highlights(file){
    const list=(file.moments||[]).slice().sort((a,b)=>b.weight-a.weight||a.tick-b.tick)
    const clips=[]
    for(const m of list){
      if(clips.some(c=>Math.abs(m.tick-c.tick)<240))continue
      clips.push({tick:m.tick,actor:m.actor,cmd:{point:{x:m.x,y:m.y}}})
      if(clips.length===3)break
    }
    // Older recordings and games with no casualties still have orders.
    if(!clips.length){
      for(const {items} of chapters(file)){
        const e=items.at(-1)?.e
        if(e&&!clips.some(c=>Math.abs(c.tick-e.tick)<240))clips.push(e)
        if(clips.length===3)break
      }
    }
    if(!clips.length)clips.push({tick:file.end,actor:file.initial.humans[0]||0,cmd:{}})
    return clips.sort((a,b)=>a.tick-b.tick).map(e=>{
      const stop=Math.min(file.end,e.tick+90)
      return {...e,start:Math.max(file.initial.tick,stop-200),stop}
    })
  }
  class Playback{
    constructor(app,file){
      const v=app.view
      this.tape=new K.Replay(file)
      this.saved={game:app.game,paused:app.paused,speed:app.speed,groups:app.groups,selection:[...v.selected],
        camera:{x:v.cx,y:v.cy,zoom:v.zoomFactor}}
      this.app=app;this.seekId=0;this.pending=false
      app.playback=this
      app.keys.clear();app.cancel();app.groups={};app.elapsed=0;app.paused=true;app.speed=1
      $('game').classList.add('watching')
      this.install(true)
      this.render()
      app.hud.close()
    }
    install(reset=false){
      const a=this.app
      a.game=this.tape.game
      a.view.setGame(a.game)
      if(reset)a.view.home()
      a.hud.reset();a.refresh()
      a.game.events.length=0
    }
    render(){
      const {game:g,start,end,file}=this.tape
      const points=new Map([[start,K.t('Beginn')],[end,K.t('Endstand')]])
      for(let t=start+1200;t<end;t+=1200)points.set(t,timelineLabel(t))
      for(const e of file.orders){
        if(e.cmd.action==='queue'&&e.cmd.type==='age'&&e.tick>start&&e.tick<end)
          points.set(e.tick,timelineLabel(e.tick)+' '+K.t('· Aufstieg'))
      }
      const marks=[...points].sort((a,b)=>a[0]-b[0])
      const moments=[]
      const groups=chapters(file).map(({label,items})=>'<optgroup label="'+label+'">'+items.map(({e})=>{
        const index=moments.push(e)-1
        return '<option value="e'+index+'">'+timelineLabel(e.tick)+' · '+K.colorNames[e.actor]+' · '+label+'</option>'
      }).join('')+'</optgroup>').join('')
      const reel=file.end>start?'<option value="reel">▶ '+K.t('Höhepunkte')+'</option>':''
      const el=$('film')
      el.innerHTML='<i></i><div class="filmHead"><b>'+K.t('Wiederholung')+'</b><span id="filmClock"></span><span id="filmState" aria-live="polite"></span>'+
        btn('exit',this.app.net?.watch?K.t('Zur Übertragung'):K.t('Zurück zum Spiel'))+'</div>'+
        '<input id="filmSeek" aria-label="'+K.t('Zeitposition')+'" type="range" step="1" min="'+start+'" max="'+end+'" value="'+g.tick+'" list="filmMarkers">'+
        '<datalist id="filmMarkers">'+marks.map(([t])=>'<option value="'+t+'"></option>').join('')+'</datalist>'+
        '<div class="filmControls">'+btn('back','−15 s')+btn('toggle',K.t('Wiedergabe oder Pause'),'play')+btn('forward','+15 s')+
        '<select id="filmRate" aria-label="'+K.t('Wiedergabetempo')+'">'+rates.map(x=>'<option value="'+x+'" '+(x===1?'selected':'')+'>'+String(x).replace('.',K.language?.decimal||',')+'×</option>').join('')+'</select>'+
        '<select id="filmSeat" aria-label="'+K.t('Perspektive')+'">'+g.teams.map(t=>'<option value="'+t.id+'" '+(g.me===t.id?'selected':'')+'>'+K.colorNames[t.id]+' · '+(g.nation(t.id)?.name||g.realm(t.id))+'</option>').join('')+'</select>'+
        ('<select id="filmJump" aria-label="'+K.t('Zeitmarken')+'"><option value="">'+K.t('Zeitmarken')+'</option>')+reel+marks.map(([t,name])=>'<option value="'+t+'">'+name+'</option>').join('')+groups+'</select></div>'
      el.hidden=false
      $('filmRate').onchange=e=>{this.app.speed=Number(e.target.value);this.update()}
      $('filmSeat').onchange=e=>{
        this.tape.perspective(Number(e.target.value));this.app.view.home()
        this.app.select(this.app.game.position(),{quiet:true})
        this.app.view.lastMap=-1
      }
      $('filmJump').onchange=e=>{
        const key=e.target.value
        if(key==='reel')this.playReel()
        else if(key.startsWith('e')){
          const entry=moments[Number(key.slice(1))]
          if(entry)this.seek(entry.tick,entry)
        }else if(key!=='')this.seek(Number(key))
        e.target.value=''
      }
      $('filmSeek').oninput=e=>{this.dragging=true;$('filmClock').textContent=timelineLabel(Number(e.target.value))+' / '+timelineLabel(end)}
      $('filmSeek').onchange=e=>{this.dragging=false;this.seek(Number(e.target.value))}
      this.update()
    }
    update(){
      const {game:g,end}=this.tape
      if(!this.dragging){
        $('filmSeek').value=String(g.tick)
        $('filmClock').textContent=fmt(g.clock)+' / '+timelineLabel(end)
      }
      const result=g.result
      const finish=result?(result.winner<0?K.t('Unentschieden'):K.t('Sieg ·')+' '+g.realm(result.winner)):K.t('Ende der Aufnahme')
      const scene=this.clip?K.t('Höhepunkte')+' · '+(this.clip.index+1)+' / '+this.clip.items.length:''
      const message=this.problem|| (this.pending?K.t('Spule …'):scene|| (g.tick===end?finish:this.app.paused?K.t('Pause'):''))
      if($('filmState').textContent!==message)$('filmState').textContent=message
      if(this.wasPaused!==this.app.paused){
        this.wasPaused=this.app.paused
        $('film').querySelector('[data-do="film-toggle"]').innerHTML=icon(this.app.paused?'play':'pause')
      }
    }
    async playReel(index=0,items=highlights(this.tape.file)){
      const event=items[index]
      if(!event){this.exit();return}
      const clip=this.clip={index,items,event}
      if(!index){this.app.speed=1;$('filmRate').value='1'}
      await this.seek(event.start,event)
      if(this.app.playback!==this||this.clip!==clip||this.problem)return
      this.app.paused=false;this.update()
    }
    async seek(value,event=null){
      if(this.clip?.event!==event)this.clip=null
      const {app:a,tape:r}=this,version=++this.seekId,target=clamp(Math.round(value),r.start,r.end)
      a.paused=true;a.elapsed=0;this.pending=true;this.problem=''
      try{
        const mark=r.file.frames.filter(v=>v.state.tick<=target).at(-1)?.state.tick||r.start
        if(target<r.game.tick||mark>r.game.tick)r.reset(target)
        while(r.game.tick<target){
          const next=performance.now()+12
          while(r.game.tick<target&&performance.now()<next){r.step();r.game.events.length=0}
          this.update()
          if(r.game.tick<target)await new Promise(resolve=>setTimeout(resolve,0))
          if(this.seekId!==version||a.playback!==this)return
        }
        if(event)r.perspective(event.actor)
        this.install()
        if(event){
          const g=r.game,c=event.cmd
          $('filmSeat').value=String(g.me)
          const location=c.point||g.get(c.target)||g.get(c.ids?.[0])||g.get(c.muster?.links[0])||g.position()
          if(location&&Number.isFinite(location.x)&&Number.isFinite(location.y)){
            a.view.focus(location)
            if(g.charted(location,g.me))a.pointFx(location)
          }
          a.view.lastMap=-1
        }
      }catch(e){this.problem=e.message}
      this.pending=false;a.last=performance.now();this.update()
    }
    command(key){
      const a=this.app,g=a.game
      if(key==='exit'||key==='menu'){this.exit();return}
      if(key==='back'||key==='forward'){this.seek(this.tape.game.tick+(key==='back'?-300:300));return}
      if(key==='speed'){
        a.speed=rates[(rates.indexOf(a.speed)+1)%rates.length];$('filmRate').value=String(a.speed)
      }
      if((key==='toggle'||key==='pause')&&!this.pending&&!this.problem){
        if(g.tick>=this.tape.end){this.clip=null;this.tape.reset(this.tape.start);this.install(true);a.paused=false}
        else a.paused=!a.paused
        a.elapsed=0
      }
      this.update();a.refresh()
    }
    frame(dt){
      const a=this.app,g=a.game
      if(this.pending||a.paused||document.hidden)return
      a.elapsed=Math.min(.64,a.elapsed+dt*a.speed)
      const deadline=performance.now()+18
      try{
        while(a.elapsed>=STEP&&performance.now()<deadline){
          if(!this.tape.step()){a.paused=true;break}
          a.elapsed-=STEP
        }
        if(this.clip&&g.tick>=this.clip.event.stop){
          this.playReel(this.clip.index+1,this.clip.items)
          return
        }
        if(g.tick>=this.tape.end)a.paused=true
        // The match result stays in the player. Opening the ordinary result
        // page would unlock missions and expose live-game actions.
        g.events=g.events.filter(e=>e.kind!=='end')
        a.events()
      }catch(e){this.problem=e.message;a.paused=true}
      this.update()
    }
    exit(){
      const a=this.app
      this.seekId++
      a.playback=null
      $('game').classList.remove('watching')
      $('film').hidden=true;$('film').replaceChildren()
      a.restart(this.saved.game,this.saved)
      if(a.net?.watch&&$('spectate'))$('spectate').hidden=false
      if(a.game.result)a.hud.show('result')
    }
  }
  function watch(app,file){
    try{
      if(!file)throw Error(K.t('Es liegt noch keine Aufzeichnung vor.'))
      return new Playback(app,file)
    }catch(e){
      if(app.playback)app.playback.exit()
      if($('tapeNote'))$('tapeNote').textContent=K.t('Wiedergabe fehlgeschlagen.')+' '+e.message
      else app.warn(K.t('Diese Wiederholung konnte nicht geladen werden.'))
    }
  }
  async function importTape(app,input){
    if(!input.files?.length)return
    try{watch(app,await K.loadJSON(input,48))}
    catch(e){if($('tapeNote'))$('tapeNote').textContent=e.message}
  }
  async function watchHighlights(app){
    const g=app.game
    if(app.playback||!g.result||app.loadingReel)return
    app.loadingReel=true
    try{
      const file=app.net?(await app.net.post({kind:'record'})).archive:g.recorder?.export(g)
      if(app.game===g&&app.hud.page==='result'&&file)watch(app,file)?.playReel()
    }catch(e){app.warn(e.message)}
    finally{app.loadingReel=false}
  }
  Object.assign(K,{Playback,watch,importTape,watchHighlights,highlights})
})(globalThis.KF)
