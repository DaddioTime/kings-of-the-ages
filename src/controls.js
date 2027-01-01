'use strict'
;((K)=>{
  const {Game,View,HUD,Sound,$,storage,buildings,units,ages,goods,nearest,clamp,STEP}=K
  const now=()=>performance.now()
  const focusable=o=>o&&o.hp!==0&&(!['node','shoal'].includes(o.kind)||o.amount!==0)&&(o.kind!=='relic'||(!o.carrier&&!o.temple))
  class App{
    constructor(art){
      // Use an unstarted, obscured lobby until the player chooses a game.
      // It never receives simulation time or overwrites the last save.
      this.game=new Game({mode:'teams',fog:true})
      this.lobby=this.game
      this.scheme=storage.get('scheme')==='classic'?'classic':'grid'
      this.view=new View($('world'),$('mini'),art,this.game,true)
      this.sound=new Sound()
      K.settings.initialize(this)
      this.filter=Object.hasOwn(K.selectionFilters,storage.get('boxFilter'))?storage.get('boxFilter'):'all'
      this.view.ranges=Object.hasOwn(K.rangeModes,storage.get('rangeMode'))?storage.get('rangeMode'):'auto'
      this.speeds=K.speeds;this.speed=this.defaultSpeed();this.paused=false;this.tab='';this.mode=null
      this.keys=new Set();this.groups={};this.touches=new Map()
      this.elapsed=0;this.last=0;this.lastHud=0;this.lastSave=0
      this.hud=new HUD(this)
      this.hud.level=this.game.difficulty
      this.input()
      this.refresh()
      K.joinRoom(this)
      if(!this.net)K.menus.openStart(this)
      $('loader').hidden=true
      this.frame=stamp=>this.update(stamp)
      requestAnimationFrame(this.frame)
    }
    get opening(){return this.game===this.lobby&&!this.net}
    defaultSpeed(){
      const v=Number(storage.get('pace31'))
      return this.speeds.includes(v)?v:K.normalSpeed
    }
    setSpeed(speed){
      if(!this.speeds.includes(speed))return
      if(this.net&&this.net.seat!==0)return this.warn(K.t('Nur der Gastgeber kann das Tempo ändern.'))
      this.speed=speed
      if(this.opening&&this.hud.drafting)this.hud.options.pace=speed
      if(this.net)this.net.control('speed',speed)
      else storage.set('pace31',String(speed))
      if(this.hud.page==='settings'||this.hud.page==='menu')K.menus.sync(this)
      else this.hud.flash(K.t('Spieltempo')+' '+String(speed).replace('.',K.language?.decimal||',')+'×','flag')
      this.sound.sfx('select')
    }
    issue(action,params={}){
      if(this.playback)return {error:K.t('Während der Wiedergabe sind Befehle deaktiviert.')}
      if(this.net?.watch)return {error:K.t('Du schaust zu.')}
      if(this.net&&this.net.seat!==0&&this.game.settings.shared&&action==='giveup')return {error:K.t('Nur der Gastgeber kann das gemeinsame Reich aufgeben.')}
      if(this.net&&this.net.seat!==0&&this.game.mission&&action==='giveup')return {error:K.t('Nur der Gastgeber beendet das Kapitel.')}
      if(this.net?.frozen)return {error:K.t('Verbindung unterbrochen.')}
      const cmd={action,...params}
      if(action==='build'||action==='construct'){
        cmd.resumeWork=true
        cmd.assist=true
      }
      if(action==='planWork'&&cmd.choice===1)cmd.assist=true
      const response=K.issue(this.game,this.game.me,cmd)
      // Send the predicted crew as well as the site. The room must not pick
      // a different idle worker while the first click is in transit.
      if(this.net&&cmd.resumeWork&&response.builders){
        cmd.ids=response.builders
        // Never expand a partial farm order with new hands in transit.
        if(cmd.type==='farm'&&cmd.batch)cmd.batch=Math.min(cmd.batch,response.builders.length)
      }
      if(!response.error)this.sound.reply(this.game,cmd)
      if(this.net&&(!response.error||response.n)){
        const field=this.fieldSelection===this.view.selected&&cmd.ids?.length&&cmd.ids.every(id=>this.fieldSelection.has(id))
        this.net.order(cmd,!!field)
      }
      return response
    }
    task(){
      const g=this.game,id=g.me,t=g.teams[id]
      if(g.mission)return {title:K.chapterTitle(g.mission.chapter),image:K.episode(g.mission.chapter).cover,cmd:'mission'}
      if(g.scenario)return {title:K.sceneGoals[g.scenario.plan.goal].name,image:'flag',cmd:'sceneInfo'}
      const pending=g.list(id).find(b=>!b.done&&!g.units.some(u=>u.team===id&&u.job==='build'&&(u.target===b.id||u.sites?.includes(b.id))))
      if(pending)return {title:K.phrase('{0} weiterbauen',buildings[pending.type].name),image:'hammer',cmd:'unfinished',site:pending}
      if(t.out)return {title:K.t('Ausgeschieden · Zuschauen'),image:'flag',cmd:'council'}
      if(g.resettling(id)&&g.people(id,'villager').length)return {title:t.founding?K.t('Erstes Dorfzentrum gründen'):K.t('Dorfzentrum wieder aufbauen'),image:'hall',cmd:'resettle'}
      if(t.age===1&&g.clock<275){
        if(!t.stats.gathered&&!g.people(id,'villager').some(u=>['gather','deliver'].includes(u.job)))
          return {title:K.t('Schafe als Nahrung nutzen'),image:'sheep',cmd:'firstFood'}
        if(!g.list(id,'house').length)return {title:K.t('Erstes Wohnhaus bauen'),image:'house',cmd:'firstHouse'}
        if(!g.list(id,'lumber').length)return {title:K.t('Holzhütte am Wald bauen'),image:'lumber',cmd:'firstLumber'}
        if(g.ageNeeds(id))return {title:K.t('Zweites Gebäude für den Aufstieg'),image:'mill',cmd:'eras'}
        return {title:K.t('In die Gildenzeit aufsteigen'),image:'crown',cmd:'eras'}
      }
      if(g.settings.victory==='relics')return K.relicGoal(g)
      if(g.peaceLeft())return {title:K.t('Handel und Bündnisse'),image:'treaty',cmd:'council'}
      const enemies=g.enemies()
      return {title:enemies.length===1?K.phrase('{0} besiegen',g.realm(enemies[0].id)):enemies.length+' '+K.t('Gegner übrig'),image:'swords',cmd:'target'}
    }
    list(){
      // The partner may have acted, or a unit started retreating, since F
      // was pressed. Never change a direct selection or add new arrivals.
      if(this.fieldSelection===this.view.selected){
        for(const id of this.fieldSelection){
          const u=this.game.get(id)
          if(!u||u.team!==this.game.me||u.hp<=0||u.inside||this.game.fieldReserve(u))this.fieldSelection.delete(id)
        }
      }
      return Array.from(this.view.selected).map(id=>this.game.get(id)).filter(o=>focusable(o)&&this.game.visible(o))
    }
    first(){return this.list()[0]}
    chosen(){return this.list().filter(o=>o.kind==='unit'&&o.team===this.game.me)}
    ready(){return !this.opening&&this.game.started&&!this.game.result&&!this.paused&&!this.hud.page&&!document.hidden}
    refresh(){
      // The obscured lobby has no active game or commands. Some artwork
      // for the in-game controls is still streaming in the web edition.
      if(K.web?.loading&&this.opening)return
      this.hud.update()
      this.view.lastMap=-1
    }
    cancel(all=true){
      this.net?.signals?.dismiss()
      if(this.view.ringFrame)this.view.ringOverview(false)
      this.view.movingLot=null;this.view.dragLot=null;this.view.quarter=null
      this.view.fieldPreview=null;this.view.fieldChain=false
      this.view.batch=undefined
      if(this.drag)delete this.drag.plot
      this.mode=null;this.view.zone=null;this.view.placement=null;this.view.sketching=false;this.view.wallStart=null;this.view.withGate=false;this.view.ring=false;this.view.axis=0;this.view.canvas.className=''
      if(all){this.tab='';this.battleMore=false;this.formationPage=false}
      this.hud.hideTip()
    }
    select(inputs,{append=false,focus=false,quiet=false,field=false}={}){
      const list=Array.isArray(inputs)?inputs:[inputs]
      this.cancel()
      const choices=list.filter(focusable)
      const addingBuildings=choices.length&&choices.every(o=>o.kind==='building'&&o.team===this.game.me&&o.done)
      const previous=addingBuildings?this.list().filter(o=>o.kind==='building'&&o.team===this.game.me&&o.done):this.chosen()
      if(append&&(addingBuildings||choices.every(o=>o.kind==='unit'&&o.team===this.game.me))){
        const ids=new Set(previous.map(o=>o.id))
        choices.forEach(o=>{
          if(ids.has(o.id)&&choices.length===1)ids.delete(o.id)
          else ids.add(o.id)
        })
        this.view.selected=ids
      }else this.view.selected=new Set(choices.map(o=>o.id))
      this.fieldSelection=field?this.view.selected:null
      if(focus&&choices.length)this.view.focus(choices[0])
      if(choices.length&&!quiet)this.sound.sfx('select')
      if(!quiet)this.sound.selection(this.chosen())
      if(!quiet)this.net?.signals?.table?.describeOrders(this.chosen())
      else if(!this.view.selected.size)this.sound.cancelReady()
      this.refresh()
    }
    passengers(){
      const report=()=>({shelter:0,ferry:0,first:null})
      const groups={workers:report(),army:report()}
      const count=(u,holder,key)=>{
        if(u.hp<=0||g.fieldReserve(u))return
        const group=u.type==='villager'?groups.workers:!units[u.type].civil&&!units[u.type].ship?groups.army:null
        if(group){group[key]++;group.first??=holder}
      }
      const g=this.game
      for(const b of g.structures)if(b.team===g.me&&b.hp>0&&b.garrison?.length)for(const u of b.garrison)count(u,b,'shelter')
      for(const ship of g.units)if(ship.team===g.me&&ship.hp>0&&ship.passengers?.length)for(const u of ship.passengers)count(u,ship,'ferry')
      return groups
    }
    locatePassengers(key){
      const {first}=this.passengers()[key]
      if(!first)return false
      this.select(first,{focus:true})
      this.hud.flash(first.type==='ferry'?K.t('An Bord der Fähre. Wähle «Anlanden».'):K.t('In Sicherheit. Wähle «Heraus» zum Ausquartieren.'),first.type==='ferry'?'ferry':'hall')
      return true
    }
    chooseTroops(){
      const army=this.game.fieldArmy()
      if(!army.length&&(this.game.teams[this.game.me].guards?.length||this.game.army(this.game.me).some(u=>!u.inside)))return this.execute('fieldArmy')
      if(!army.length&&this.locatePassengers('army'))return
      if(!army.length)return this.warn(K.t('Bilde zuerst Truppen in einer Kaserne aus.'),'barracks')
      const same=this.chosen().length===army.length&&army.every(u=>this.view.selected.has(u.id))
      this.select(army,{focus:same,field:true})
    }
    chooseWorkers(onlyIdle=false){
      const workers=this.game.people(this.game.me,'villager').filter(o=>!onlyIdle||o.job==='idle')
      if(!workers.length&&!onlyIdle&&this.locatePassengers('workers'))return
      if(!workers.length)return this.warn(onlyIdle?K.t('Alle Siedler sind beschäftigt.'):K.t('Bilde zuerst Siedler aus.'),'villager0')
      const same=this.chosen().length===workers.length&&workers.every(o=>this.view.selected.has(o.id))
      this.select(workers,{focus:onlyIdle||same})
    }
    warn(msg,key='flag',cue){
      if(cue)this.sound.speak(cue,true)
      this.sound.sfx('deny');this.hud.flash(msg,key)
    }
    modeFor(id,plan=null){
      this.mode={id,plan}
      this.view.batch=undefined
      if(id==='place'){
        const crew=this.chosen().filter(u=>u.type==='villager').map(u=>u.id)
        if(crew.length)this.mode.crew=crew
      }
      this.view.zone=id==='groundShot'?id:id==='planAttack'?'secure':K.operationRadius[id]?id:null
      this.view.placement=plan
      this.view.cursor=null
      this.view.canvas.className='target'
      this.sound.sfx('select')
      this.refresh()
    }
    pointFx(p,kind='command'){
      this.view.effect({kind,x:p.x,y:p.y})
      this.sound.sfx('order')
    }
    nearestWorker(p){
      if(!p)return
      const g=this.game,workers=g.people(g.me,'villager')
      if(g.revisedOrders){
        const work=p.kind==='building'||p.kind==='unit'
        const reach=work&&p.type!=='farm'?K.travelReach(g.serviceRadius(p)):p.r+17
        return g.automaticWorker(g.me,p,u=>!Number.isFinite(reach)||g.nav.canWork(u,p,reach),workers)
      }
      return nearest(workers,p,u=>u.job==='idle'||u.job==='build'&&this.game.get(u.target)?.done&&!u.sites?.length&&!u.after?.length)||nearest(workers,p,u=>u.target!==p.id&&!['repair','build'].includes(u.job))
    }
    resource(key){
      if(key==='people'){this.execute('build');return}
      const g=this.game,o=nearest(g.nodes,g.home()||g.homes[g.me],n=>goods[n.type]===key&&n.amount>0&&g.visible(n))
      if(o)this.select(o,{focus:true})
      else this.warn(K.t('Keine Quelle mehr vorhanden.'),key)
    }
    action(a,multi=false){
      if(!a||this.playback)return
      const g=this.game,b=this.first()
      if(a.id==='age'&&a.cat==='queue'){this.hud.show('eras');return}
      // A shortfall should not lock players out of the material switch.
      const preview=g.settings.marches&&a.cat==='plan'&&K.isBarrier(a.id)&&a.shortage
      if(a.error&&!preview)return this.warn(a.error,a.image,a.cue)
      if(a.cat==='flock'){
        const result=this.issue('flock',{target:b.id,type:a.id})
        if(result.error)return this.warn(result.error,a.image)
        this.sound.sfx('order');this.refresh();return
      }
      if(a.cat==='queue'){
        // A tower is a shortcut to the normal university or castle queue.
        // The same simulation command selects the shortest eligible queue.
        const sites=a.source?g.list(g.me,a.source,true).map(o=>o.id):[...this.view.selected]
        if(a.source&&!sites.length)return this.warn(buildings[a.source].name+' '+K.t('fehlt.'),a.image)
        const res=this.issue('queue',{target:a.source?sites[0]:b.id,type:a.id,multi,ids:sites})
        if(res.n)this.sound.sfx('queue')
        if(res.error)this.warn(res.error,a.image,res.cue)
      }else if(a.cat==='plan'){
        this.tab=''
        const {gateFor,upgradeFrom}=buildings[a.id]
        const draw=gateFor&&!g.has(g.me,gateFor)&&!(upgradeFrom&&g.has(g.me,upgradeFrom))
        if(this.view.ringFrame)this.view.ringOverview(false)
        this.view.ring=false
        this.view.withGate=!!draw
        this.modeFor('place',draw?gateFor:a.id)
      }else if(a.cat==='trade'){
        const {error}=this.issue('trade',{type:a.id,sell:a.sell})
        if(error)this.warn(error,'gold')
        else this.sound.sfx('queue')
      }else this.execute(a.id,multi)
    }
    choiceIdle(civil,all){
      const g=this.game
      const list=(civil?g.people(g.me,'villager'):g.fieldArmy(g.me)).filter(u=>u.job==='idle'&&!u.focus)
      if(!list.length)return this.warn(civil?K.t('Alle Siedler sind beschäftigt.'):K.t('Keine freien Truppen.'),civil?'villager0':'helm')
      const n=list.findIndex(u=>u.id===this.first()?.id)
      this.select(all?list:list[(n+1)%list.length],{focus:true})
    }
    cycle(type,all=false){
      const g=this.game,options=g.list(g.me,type,true)
      if(!options.length)return this.warn(K.t('Noch nicht gebaut –')+' '+buildings[type].name+'.',g.art(type))
      const n=options.findIndex(b=>b.id===this.first()?.id)
      this.select(all?options:options[(n+1)%options.length],{focus:!all})
    }
    openBuild(tab,classic=this.scheme==='classic'){
      if(!this.game.people(this.game.me,'villager').length)return this.warn(K.t('Bilde zuerst einen Siedler aus.'),'villager0')
      this.cancel()
      this.classicBuild=classic;this.tab=tab
      this.sound.sfx('select');this.refresh()
    }
    // Keep the preview local. Only the confirmed order is recorded and
    // sent to the room, with the exact villagers shown in the preview.
    previewFields(anchor,count){
      const g=this.game,m=this.mode
      const plan=g.fieldPlan(g.me,{anchor,quick:true,keep:this.view.fieldPreview?.ids})
      const max=plan.tiles.length
      const available=plan.workers.filter(u=>u.job==='idle').length
      const n=Math.min(max,Math.max(1,count??Math.min(4,available)))
      m.count=n
      const workers=plan.workers.slice(0,n),tiles=plan.tiles.slice(0,n)
      const idle=workers.filter(u=>u.job==='idle').length
      const wood=n*g.buildSpec(g.me,'farm').cost.wood
      return this.view.fieldPreview={tiles,ids:workers.map(u=>u.id),idle,wood,max,n,error:plan.error}
    }
    placeFields(){
      const g=this.game,m=this.mode,b=this.first(),seen=this.view.fieldPreview
      if(m?.id!=='fields'||!seen||b?.id!==m.anchor)return
      const plan=this.previewFields(b,m.count)
      if(plan.error)return this.warn(plan.error,'field')
      if(plan.n!==seen.n||plan.idle!==seen.idle||plan.ids.some((id,i)=>id!==seen.ids[i]||
        plan.tiles[i].x!==seen.tiles[i].x||plan.tiles[i].y!==seen.tiles[i].y)){
        return this.warn(K.t('Die Vorschau hat sich geändert. Prüfe die Äcker nochmals.'),'field')
      }
      const res=this.issue('build',{type:'farm',point:{x:b.x,y:b.y},target:b.id,ids:plan.ids,batch:plan.n})
      if(res.error)return this.warn(res.error,'field')
      this.cancel()
      this.sound.sfx('build')
      this.refresh()
    }
    execute(id,multi=false){
      if(this.opening&&K.showcase?.command(this,id))return
      if(id==='network'&&K.web?.hasRoom&&this.opening){location.assign('raum/');return}
      if(K.web?.loading&&this.opening&&!/^(new$|map-|mode-|level-|ageLimit$|fog$|network$|enterRoom$|enterWithCode$|resume$|moreModes$|settings$|full$|scheme$|resetKeys$|sound$|music$|voices$|reports$|ambience$)/.test(id)){
        K.web.wait(()=>this.execute(id,multi));return
      }
      if(this.playback&&!['sound','zoomIn','zoomOut','reset','home','locate'].includes(id)){
        this.playback.command(id.replace(/^film-/,''));return
      }
      if(this.hud.page!=='room'&&K.menus.command(this,id))return
      if(K.wallWatch.command(this,id)||K.commandPost.command(this,id))return
      if(id==='turnQuarter'||id==='flexQuarter'){
        const q=this.view.quarter
        if(!q)return
        if(id==='turnQuarter')q.turn=(q.turn+1)%4
        else q.flex=!q.flex
        this.refresh();return
      }
      if(id==='plans'||id==='advice'||id.startsWith('plan-')||id.startsWith('advice-'))return K.steward.command(this,id)
      if(id==='book'||id==='mission'||id.startsWith('book-'))return K.chronicle.command(this,id)
      if(id.startsWith('tales-'))return K.library.command(this,id.slice(6))
      if(id.startsWith('edit-')){this.editor?.action(id.slice(5));return}
      if(id==='enterRoom'||id==='enterWithCode'){K.enterRoom(id==='enterWithCode');return}
      if(id.startsWith('net:')){this.net?.activate(id.slice(4));return}
      if(this.hud.page==='room')return
      const g=this.game,b=this.first(),chosen=this.chosen(),view=this.view
      const hud=this.hud
      if(id==='new'&&!hud.drafting||hud.page==='new'&&/^(map-|level-|mode-|ageLimit|fog)/.test(id))K.templates.edited(hud)
      if(id==='clearRelic'){
        this.view.followRelic=null;$('pilgrimArrow').hidden=true
        if(hud.page==='relicBook')hud.show('relicBook')
        return
      }
      if(id.startsWith('tradeHome-')){
        const origin=g.get(+id.split('-')[1])
        hud.close()
        if(!origin||origin.team!==g.me||!['market','dock'].includes(origin.type)||!origin.done)return this.warn(K.t('Dieser Ausgangsort ist nicht mehr verfügbar.'))
        this.select(origin,{focus:true,quiet:true});this.pointFx(origin)
        return
      }
      if(id==='reliquary'||id.startsWith('unsealPick-')){
        const r=id==='reliquary'?null:g.get(Number(id.split('-')[1]))
        this.abbeyId=r?r.temple:b?.id;this.chestId=r?.id||0
        hud.show('reliquary');return
      }
      if(id.startsWith('unsealNow-')&&hud.page==='reliquary'){
        const dest=Number(id.split('-')[1]),r=g.get(dest),target=this.abbeyId
        const {error}=this.issue('unseal',{target,dest})
        hud.close()
        if(error)return this.warn(error,'shrine')
        if(!this.net&&r){this.select(r,{focus:true,quiet:true});this.pointFx(r)}
        return
      }
      if(id.startsWith('findRelic-'))return K.visitRelic(this,+id.split('-')[1])
      if(id.startsWith('returnRelic-')){
        const unit=g.people(g.me,'healer').find(u=>u.relic===Number(id.split('-')[1]))
        hud.close()
        if(!unit)return this.warn(K.t('Die Reliquie wurde inzwischen abgegeben oder verloren.'),'shrine')
        this.select(unit,{focus:true,quiet:true})
        return this.execute('enshrine')
      }
      if(id.startsWith('seekRelic-'))return K.dispatchFinder(this,+id.split('-')[1],id.split('-')[2])
      if(id.startsWith('stance-')||Object.hasOwn(K.formations,id)){
        const isFormation=Object.hasOwn(K.formations,id)
        const result=this.issue(isFormation?'formation':'stance',{type:isFormation?id:id.slice(7),ids:chosen.map(o=>o.id)})
        if(result.error)this.warn(result.error)
        else this.sound.sfx('order')
        return
      }
      switch(id){
        case 'editor':
          this.editor??=new K.Editor(this,g.scenario?.plan)
          hud.show('editor');break
        case 'sceneInfo':hud.show('sceneInfo');break
        case 'sceneFlag':{
          const point=g.scenario?.plan.flag
          hud.close();if(point){view.focus(point);this.pointFx(point)}break
        }
        case 'sceneBack':
          this.editor??=new K.Editor(this,g.scenario?.plan)
          this.restoreSession();hud.show('editor');break
        case 'sceneAgain':
          if(g.scenario?.journey)return K.library.command(this,'retry')
          if(g.scenario){this.restart(K.createScenario(g.scenario.plan,g.me));hud.show('sceneInfo')}
          break
        case 'relicGuide':return K.visitRelic(this)
        case 'details':return hud.show('graphics')
        case 'worldMap':return hud.show('worldMap')
        case 'relicBook':return g.relics.length?hud.show('relicBook'):this.warn(K.t('Diese Partie wird ohne Reliquien gespielt.'))
        case 'guardChapels':{
          const church=g.list(g.me,'chapel',true).find(b=>g.relics.some(r=>r.temple===b.id))
          const centre=church||g.position(),u=this.nearestWorker(centre)
          hud.close()
          if(!u)return this.warn(K.t('Alle Siedler sind beschäftigt.'),'hammer')
          this.select(u,{quiet:true})
          view.focus(centre)
          this.openBuild('military')
          break
        }
        case 'planChapel':{
          hud.close()
          const problem=g.canBuild(g.me,'chapel')
          if(problem)return this.warn(problem,'chapel')
          const u=this.nearestWorker(g.position())
          if(!u)return this.warn(K.t('Alle Siedler sind beschäftigt.'),'hammer')
          this.select(u,{focus:true,quiet:true});this.modeFor('place','chapel');break
        }
        case 'focusChapel':case 'focusPilgrim':{
          const subject=id==='focusChapel'?g.list(g.me,'chapel',true)[0]||g.list(g.me,'chapel')[0]:g.people(g.me,'healer')[0]
          hud.close();if(subject)this.select(subject,{focus:true})
          break
        }
        case 'ledger':return hud.show('ledger')
        case 'objective':{
          if(g.valley?.sanctuaries){
            const sites=g.valley.sanctuaries
            this.ruinIndex=((this.ruinIndex??-1)+1)%sites.length
            const p=sites[this.ruinIndex]
            view.focus(p);this.pointFx(p)
            hud.flash(K.phrase('Ruine {0} · {1}',this.ruinIndex+1,p.contested?K.t('Umkämpft'):p.owner<0?K.t('Unbesetzt'):g.realm(p.owner)),'abbeyRuin')
            return
          }
          if(g.scenario)return hud.show('sceneInfo')
          if(g.missionStatus?.())return hud.show('mission')
          const mode=g.settings.victory
          if(mode==='hall'||mode==='conquest')return this.execute('target')
          if(mode==='relics'||mode==='single')return hud.show('relicBook')
          if(mode==='time'||mode==='trade')return hud.show('ledger')
          if(mode==='hill'){view.focus(g.valley.hill);this.pointFx(g.valley.hill);return}
          if(mode==='defend'){
            const b=g.get(g.valley.protected)
            if(b){view.focus(b);this.pointFx(b)}
            return
          }
          const timer=g.timers.slice().sort((a,b)=>a.until-b.until)[0]
          if(mode==='standard'&&timer?.key[0]!=='w')return hud.show('relicBook')
          const target=mode==='regicide'?g.crown():['wonder','standard','rush'].includes(mode)?(timer?g.get(+timer.key.slice(1)):g.list(g.me,'wonder')[0]):
            g.relics.find(r=>!r.temple&&!r.carrier&&g.visible(r))||g.list(g.me,'chapel',true)[0]
          if(target&&g.visible(target))this.select(target,{focus:true})
          else hud.show('eras')
          break
        }
        case 'collectRelic':case 'enshrine':{
          const send=id==='collectRelic'
          const ready=send?g.people(g.me,'healer').filter(u=>!u.relic&&u.job==='idle'&&!g.fieldReserve(u)):[]
          const unit=send?K.nearest(ready,b,u=>!g.revisedOrders||g.nav.canWork(u,b,K.travelReach(33))):chosen.find(u=>u.relic)
          if(!unit&&ready.length)return this.warn(K.t('Kein Weg zur Reliquie.'),'relic')
          if(!unit)return this.warn(K.t('Du brauchst einen freien Ordensheiler.'),'healer0')
          const dest=send?b:g.relicDestination(unit)
          if(!dest)return this.warn(g.has(g.me,'chapel')?K.t('Kein Weg zum Kloster. Prüfe die Tore.'):K.t('Baue zuerst ein Kloster.'),'chapel')
          const {error}=this.issue('relic',{target:dest.id,ids:[unit.id]})
          if(error)this.warn(error)
          else{this.select(unit);this.pointFx(dest)}
          break
        }
        case 'bell':this.issue('bell',{target:b.id});break
        case 'resettle':this.select(g.people(g.me,'villager')[0],{focus:true});this.modeFor('place','hall');break
        case 'home':case 'locate':
          if(g.home())this.cycle('hall')
          else if(g.position())this.select(g.position(),{focus:true})
          break
        case 'reset':this.view.home();this.select(g.position());break
        case 'target':{
          if(g.peaceLeft())return this.warn(g.truceText(),'swords')
          const list=g.enemies().map(t=>g.knownPosition(t.id)).filter(Boolean)
          if(!list.length)return this.warn(K.t('Noch kein Ziel entdeckt. Schicke den Späher los.'),'scout0')
          const enemy=list[(this.foeIndex||0)%list.length]
          this.foeIndex=(this.foeIndex||0)+1
          if(enemy){view.focus(enemy);this.pointFx(enemy,'attack')}break
        }
        case 'idle':this.choiceIdle(true,multi);break
        case 'unfinished':{
          const {site}=this.task()
          if(site){this.select(site,{focus:true});this.execute('further')}
          break
        }
        case 'firstFood':{
          const target=nearest(g.nodes,g.position(),n=>n.type==='sheep'&&!n.leader&&n.amount>0&&g.visible(n))
          if(target){
            const workers=g.people(g.me,'villager').filter(u=>u.job==='idle').slice(0,2)
            if(!workers.length){this.select(target,{focus:true});break}
            this.select(workers)
            this.order(target,target,{right:true})
            this.hud.flash(K.t('Zwei Siedler können sich ein Schaf teilen.'),'sheep',target)
          }
          break
        }
        case 'firstHouse':case 'firstLumber':{
          const type=id==='firstHouse'?'house':'lumber',error=g.canBuild(g.me,type)
          if(error)return this.warn(error,type)
          const u=this.nearestWorker(g.position())
          if(!u)return this.warn(K.t('Alle Siedler bauen bereits.'))
          this.select(u)
          this.modeFor('place',type);break
        }
        case 'workers':this.chooseWorkers();break
        case 'army':case 'warriors':this.chooseTroops();break
        case 'zoomIn':view.zoom(1.16);break
        case 'zoomOut':view.zoom(1/1.16);break
        case 'speed':
          this.setSpeed(this.speeds[(this.speeds.indexOf(this.speed)+1)%this.speeds.length])
          break
        case 'pause':
          if(this.net){this.net.control('pause');break}
          if(!g.started){g.begin();this.paused=false}
          else this.paused=!this.paused
          this.sound.sfx('select');break
        case 'voices':case 'reports':case 'ambience':
          this.sound.set({[id]:!this.sound[id]})
          if(hud.page==='settings')K.settings.sync(this)
          break
        case 'rangeMode':case 'boxFilter':{
          const filter=id==='boxFilter',values=filter?K.selectionFilters:K.rangeModes,keys=Object.keys(values)
          const next=keys[(1+keys.indexOf(filter?this.filter:this.view.ranges))%keys.length]
          if(filter)this.filter=next
          else this.view.ranges=next
          storage.set(id,next)
          if(hud.page==='settings')K.settings.sync(this)
          else hud.flash((filter?K.t('Auswahlrahmen ·')+' ':K.t('Reichweiten ·')+' ')+values[next],filter?'flag':'tower')
          break
        }
        case 'sound':case 'music':
          if(id==='music')this.sound.previewMusic=!this.sound.music
          this.sound.set(id==='sound'?{on:!this.sound.on}:{music:!this.sound.music,on:true})
          this.sound.sfx('select')
          if(hud.page==='settings')K.settings.sync(this)
          break
        case 'moreBuild':this.openBuild('special');break
        case 'fields':{
          if(!g.settings.dynasty||!b||!g.farmAnchor(g.me,b,b)||this.net?.watch)return
          this.cancel()
          this.mode={id:'fields',anchor:b.id}
          view.focus(b)
          this.previewFields(b)
          this.sound.sfx('select')
          break
        }
        case 'fieldMinus':case 'fieldPlus':
          if(this.mode?.id==='fields'&&b?.id===this.mode.anchor)
            this.previewFields(b,this.mode.count+(id==='fieldPlus'?1:-1))
          break
        case 'fieldConfirm':return this.placeFields()
        case 'autoSeed':case 'sow':{
          const {error}=this.issue(id,{target:b?.id})
          if(error)this.warn(error,'field')
          break
        }
        case 'build':case 'military':
          if(this.tab===id)this.cancel()
          else this.openBuild(id)
          break
        case 'planFocus':{
          const p=this.net?.attackPlan?.point
          if(p)view.pan(p.x,p.y)
          break
        }
        case 'planTiming':case 'planVia':{
          const plan=this.net?.attackPlan
          if(!plan||plan.locked)break
          if(id==='planVia'&&!plan.via){this.cancel();this.modeFor('planVia');this.mode.serial=plan.serial}
          else this.net.control('planAttack',{action:id==='planTiming'?'timing':'via',serial:plan.serial,point:null})
          break
        }
        case 'planLeave':case 'planJoin':{
          const plan=this.net?.attackPlan
          if(plan)this.net.control('planAttack',{action:id==='planJoin'?'join':'leave',serial:plan.serial,ids:chosen.map(u=>u.id)})
          break
        }
        case 'focusAttack':case 'secure':case 'planAttack':case 'raidVillage':
          if(g.peaceLeft())return this.warn(g.truceText(),'treaty')
          this.cancel();this.modeFor(id);break
        case 'signal':
          if(!this.net?.signals?.hasTeam())return this.warn(K.t('Ein Kartensignal braucht einen menschlichen Verbündeten.'))
          if(hud.page)hud.close()
          this.cancel();this.net.signals.open();break
        case 'reply':case 'decline':{
          const r=this.issue('reply',{decline:id==='decline'})
          hud.ack=r.error||(id==='reply'?K.t('Du hast die Bitte erfüllt.'):K.t('Bitte abgelehnt.'))
          hud.show('council');break
        }
        case 'gateLock':
          this.issue('gate',{target:b.id});this.sound.sfx('order');break
        case 'villageWall':
          view.ring=!view.ring;view.wallStart=null
          view.ringOverview(view.ring)
          if(view.ring)view.withGate=true
          this.sound.sfx('select');break
        case 'swapMaterial':{
          const next={palisade:'wall',wall:'palisade',gate:'woodGate',woodGate:'gate'}[this.mode?.plan]
          if(!next||g.teams[g.me].age<2||!g.settings.marches)return
          this.mode.plan=next;view.placement=next
          this.refresh();break
        }
        case 'includeGate':
          view.withGate=!view.withGate
          this.sound.sfx('select');break
        case 'wallWithGate':
          view.withGate=true;this.modeFor('place',buildings[this.mode.plan].gateFor);break
        case 'selectWall':
          this.select(g.wallRun(b));break
        case 'insertGate':case 'reinforce':{
          const gate=id==='insertGate',type=gate?buildings[b.type].gateType:'wall'
          const result=gate?this.issue('build',{type,point:{x:b.x,y:b.y}}):
            this.issue('reinforce',{target:b.id,ids:this.list().map(o=>o.id)})
          if(result.error)return this.warn(result.error,type)
          this.select(result.b,{quiet:true});this.sound.sfx('build');break
        }
        case 'flip':view.axis=1-view.axis;break
        case 'barter':this.tab='barter';break
        case 'back':this.cancel();break
        case 'fetchSheep':{
          const {error}=this.issue('herd',{target:b.id})
          if(error)this.warn(error,'sheep')
          else this.pointFx(b)
          break
        }
        case 'netPen':case 'freight':{
          const item=K.freight[(K.freight.indexOf(b.freight||'gold')+1)%K.freight.length]
          const result=this.issue(id,{ids:chosen.map(u=>u.id),type:item})
          if(result.error)this.warn(result.error)
          else if(id==='freight')hud.flash(K.t('Nächste Fracht ·')+' '+K.names[item],item)
          break
        }
        case 'seekRefuge':case 'deliverNow':case 'releaseRelic':case 'resumeShift':{
          const district=id==='resumeShift'&&multi&&b?.type==='hall'
          const r=this.issue(id,district?{target:b.id}:{ids:chosen.map(u=>u.id)})
          if(r.error)this.warn(r.error)
          else this.sound.sfx('order')
          break
        }
        case 'leave':{
          const {error}=this.issue('leave',{target:b.id})
          if(error)this.warn(error)
          else this.sound.sfx('order')
          break
        }
        case 'battleMore':this.battleMore=!this.battleMore;hud.hideTip();break
        case 'tactics':this.battleMore=false;this.formationPage=false;this.tab='tactics';break
        case 'formations':this.formationPage=!this.formationPage;break
        case 'deploy':{
          const result=this.issue('deploy',{ids:chosen.map(o=>o.id)})
          if(result.error)this.warn(result.error)
          break
        }
        case 'fireBlast':{
          const {error}=this.issue('fireBlast',{ids:chosen.map(u=>u.id)})
          if(error)this.warn(error,'blastShip')
          break
        }
        case 'findBank':{
          const worker=nearest(g.people(g.me,'villager'),b,u=>u.job==='idle'&&!u.carry&&!!g.bankSpot(b,g.me,u))
          if(!worker)return this.warn(K.t('Kein freier Siedler erreicht dieses Ufer.'),'villager0')
          const {error}=this.issue('fish',{ids:[worker.id],target:b.id})
          if(error)this.warn(error,'fish')
          else this.select(worker)
          break
        }
        case 'autoFish':case 'findBoat':{
          const ask=id==='findBoat'
          const boat=ask?nearest(g.people(g.me,'fishing'),b,u=>g.connected(u,b)):null
          if(ask&&!boat)return this.warn(K.t('Bilde ein Fischerboot an diesem See aus.'),'fishing')
          const {error}=this.issue('fish',{ids:ask?[boat.id]:chosen.map(u=>u.id),target:ask?b.id:0})
          if(error)this.warn(error)
          else if(boat)this.select(boat)
          break
        }
        case 'passengers':{
          const text=b.passengers?.length?b.passengers.map(u=>g.level(u.type,u.team).name).join(' · '):K.t('Wähle eine Gruppe an Land und klicke mit rechts auf die Fähre.')
          hud.flash(text,'ferry');break
        }
        case 'seaRoute':case 'fish':case 'embark':case 'land':
        case 'groundShot':case 'convert':case 'relic':case 'patrol':case 'escort':case 'shelter':case 'herd':case 'rally':case 'assault':case 'fix':case 'work':case 'heal':case 'route':this.modeFor(id);break
        case 'recruit':{
          const k=nearest(g.list(g.me,'barracks',true),g.homes[g.me])
          if(k)this.select(k,{focus:true})
          else this.warn(K.t('Baue zuerst eine Kaserne.'),'barracks')
          break
        }
        case 'further':case 'repair':case 'farm':case 'assign':{
          const u=this.nearestWorker(b)
          if(!u)return this.warn(K.t('Kein weiterer Siedler verfügbar.'),'villager0')
          const r=this.issue(id==='assign'||id==='farm'?'harvest':'construct',{target:b.id,ids:[u.id]})
          if(r.error)return this.warn(r.error)
          this.pointFx(b);break
        }
        case 'unassign':{
          const {error}=this.issue('unassign',{target:b.id})
          if(error)return this.warn(error)
          this.sound.sfx('order');break
        }
        case 'strategyInfo':
          if(!this.net&&!this.playback&&K.canAdoptStrategy(g,g.me))hud.show('strategyInfo')
          break
        case 'adoptStrategy':
          if(!this.net&&!this.playback&&hud.page==='strategyInfo'&&!this.issue('adoptStrategy').error){
            hud.close();hud.flash(K.t('Die neuen Kampfregeln sind aktiv.'),'swords')
          }
          break
        case 'bankHint':
        case 'banksInfo':
          if(!this.net&&!this.playback&&K.canAdoptBanks(g,g.me)){
            $('notices').querySelector('[data-do="bankHint"]')?.remove()
            hud.show('banksInfo')
          }
          break
        case 'adoptBanks':
          if(!this.net&&!this.playback&&hud.page==='banksInfo'&&!this.issue('adoptBanks').error){
            hud.close();hud.flash(K.t('Uferanschlüsse sind aktiv.'),'wall')
          }
          break
        case 'reignsInfo':
          if(!this.net&&!this.playback&&K.canAdoptReigns(g,g.me))hud.show('reignsInfo')
          break
        case 'adoptReigns':
          if(!this.net&&!this.playback&&hud.page==='reignsInfo'&&!this.issue('adoptReigns').error){
            hud.close();hud.flash(K.t('Version 9.0 ist aktiv. Dein Dorf bleibt erhalten.'),'crest')
          }
          break
        case 'marchesInfo':
          if(!this.net&&K.canAdoptMarches(g,g.me)){
            $('notices').querySelector('[data-do="marchesInfo"]')?.remove()
            hud.show('marchesInfo')
          }
          break
        case 'adoptMarches':
          if(!this.net&&hud.page==='marchesInfo'&&!this.issue('adoptMarches').error){
            hud.close();hud.flash(K.t('Version 8.1 ist aktiv. Dein Dorf bleibt erhalten.'),'crest')
          }
          break
        case 'dismiss':{
          if(!chosen.length||!chosen.every(u=>K.dismissable(u,g.me)))return this.warn(K.t('Wähle eigene Einheiten ohne König oder beladene Fähre.'))
          hud.removeIds=chosen.map(u=>u.id)
          hud.show('dismiss');break
        }
        case 'confirmDismiss':{
          if(hud.page!=='dismiss')return
          const ids=hud.removeIds
          const {error}=this.issue('dismiss',{ids})
          hud.close()
          if(error)return this.warn(error)
          this.select([],{quiet:true})
          if(!this.net)this.events()
          hud.flash(ids.length===1?K.t('Eine Einheit entlassen.'):ids.length+' '+K.t('Einheiten entlassen.'),'house')
          view.paint()
          break
        }
        case 'cancelRun':case 'cancelSite':case 'demolish':{
          if(!b||b.kind!=='building'||b.team!==g.me)return this.warn(K.t('Wähle ein eigenes Gebäude.'),'hammer')
          const ids=(id==='cancelRun'?g.wallRun(b,false):this.list()).map(o=>o.id)
          const {error}=b.done?g.demolitionPlan(g.me,ids):g.cancellationPlan(g.me,ids)
          if(error)return this.warn(error,'hammer')
          hud.removeIds=ids
          hud.show(b.done?'demolish':'cancelBuild')
          break
        }
        case 'confirmRemoval':{
          if(!['demolish','cancelBuild'].includes(hud.page))return
          const ids=hud.removeIds
          const cancel=hud.page==='cancelBuild'
          const {error}=this.issue(cancel?'cancelSite':'demolish',{target:ids[0],ids})
          hud.close()
          if(error)return this.warn(error,'hammer')
          this.select([],{quiet:true})
          if(!this.net)this.events()
          if(cancel){
            hud.flash(ids.length>1?ids.length+' '+K.t('Baustellen abgebrochen.'):K.t('Bau abgebrochen.'),'hammer')
            this.sound.sfx('order')
          }
          view.paint()
          break
        }
        case 'care':case 'automatic':case 'stand':case 'halt':case 'retreat':case 'strike':case 'explore':{
          if(id==='strike'){
            if(g.peaceLeft())return this.warn(g.truceText(),'treaty')
            const fighters=chosen.length?chosen:g.fieldArmy(g.me)
            if(!fighters.length)return this.warn(g.army(g.me).length?K.t('Zurzeit sind keine Truppen frei.'):K.t('Bilde zuerst Truppen aus.'),'barracks')
            if(!chosen.length)this.select(fighters,{field:true})
            if(g.settings.reigns&&g.hostile(g.me,b?.team)){
              const {error}=this.issue('attack',{ids:fighters.map(u=>u.id),target:b.id})
              if(error)return this.warn(error)
              this.pointFx(b,'attack')
              break
            }
            if(g.settings.strategy){
              this.cancel()
              const point=g.strikePoint(fighters)
              if(!point){
                this.modeFor('engage')
                hud.flash(K.t('Kein Gegner in der Nähe. Klicke auf ein Ziel oder einen Ort.'),'flag')
                return
              }
              const result=this.issue('engage',{ids:fighters.map(u=>u.id),point})
              if(result.error)return this.warn(result.error)
              this.pointFx(point,'attack')
              break
            }
            const target=g.hostile(g.me,b?.team)?b:g.enemy()
            if(!target){
              if(!g.enemies().length)return this.warn(K.t('Kein gegnerisches Reich. Prüfe deine Bündnisse.'),'treaty')
              this.modeFor(g.settings.reigns?'raidVillage':'assault')
              hud.flash(K.t('Kein Gegner entdeckt. Markiere ein Ziel auf der Karte.'),'scout0')
              return
            }
            const {error}=this.issue(g.settings.reigns?'raidVillage':'march',{ids:fighters.map(u=>u.id),point:{x:target.x,y:target.y}})
            if(error)return this.warn(error)
            this.pointFx(target,'attack')
            hud.flash(K.t('Dein Heer marschiert nach')+' '+g.realm(target.team)+'.','swords',target)
          }else if(id==='retreat'){
            const ref=g.position()||g.homes[g.me],p={x:ref.x+45,y:ref.y+105}
            this.issue('move',{ids:chosen.map(o=>o.id),point:p});this.pointFx(p)
          }else{
            this.issue(id,{ids:chosen.map(o=>o.id)})
            this.sound.sfx('order')
          }
          this.cancel();break
        }
        case 'advance':{
          const hub=g.upgradeHall(g.me,b)
          const {error}=this.issue('queue',{target:hub?.id,type:'age',choice:hud.choice})
          if(error){hud.close();return this.warn(error,'crown')}
          hud.close();this.select(hub,{focus:true});this.sound.sfx('queue')
          break
        }
        case 'exportSolo':{
          if(this.net||this.playback||g.result)break
          const note=$('soloNote')
          try{
            const archive=this.checkpoint()
            K.readSolo(archive)
            K.downloadJSON(K.t('Spielstand'),archive)
            note.textContent=K.t('Spielstand als Datei erstellt.')
          }catch{note.textContent=K.t('Die Datei konnte nicht erstellt werden. Versuche einen Speicherplatz.')}
          break
        }
        case 'importSolo':$('soloFile')?.click();break
        case 'tapes':hud.show('tapes');break
        case 'highlights':K.watchHighlights(this);break
        case 'watch':if(!this.net&&g.recorder)K.watch(this,g.recorder.export(g));break
        case 'exportTape':if(!this.net&&g.recorder){
          K.downloadJSON(K.t('Wiederholung'),g.recorder.export(g))
          if($('tapeNote'))$('tapeNote').textContent=K.t('Wiederholung erstellt.')
        }break
        case 'importTape':$('tapeFile')?.click();break
        case 'tree':hud.treeKey='epoch'+(hud.page==='eras'?hud.preview:g.teams[g.me].age);hud.show('tree');break
        case 'eras':case 'technology':hud.show('eras');break
        case 'help':case 'info':hud.keyQuery='';hud.keyNote='';hud.show('help');break
        case 'resetKeys':{
          for(const key of Object.keys(this.bindings||{}))if(key.startsWith(this.scheme+'.'))delete this.bindings[key]
          storage.set('hotkeys',JSON.stringify(this.bindings||{}));hud.keyNote=K.t('Vorlage wiederhergestellt.');K.bindEditor(this,true);break
        }
        case 'scheme':hud.keyNote='';this.scheme=this.scheme==='classic'?'grid':'classic';storage.set('scheme',this.scheme);K.bindEditor(this,true);break
        case 'network':case 'council':case 'league':case 'keys':case 'forces':case 'save':case 'load':case 'menu':case 'surrender':case 'result':hud.show(id);break
        case 'new':
          // A trip back to the title (for example, to change language)
          // keeps the pending match, including the seed and team choices.
          if(this.opening&&hud.drafting){hud.show('new');break}
          hud.drafting=this.opening
          hud.options={...structuredClone(g.settings),seed:Math.floor(Math.random()*4294967296),procedural:true,expanse:true,pace:this.speed}
          hud.level=g.difficulty;hud.map=g.map;hud.fog=true;hud.mode=g.mode;hud.maxAge=g.maxAge
          hud.show('new');break
        case 'villageInfo':
          if(!this.net&&!this.playback&&K.canAdoptVillage(g,g.me))hud.show('villageInfo')
          break
        case 'adoptVillage':
          if(!this.net&&!this.playback&&hud.page==='villageInfo'&&!this.issue('adoptVillage').error){
            hud.close();hud.flash(K.t('Hausausbau, Bauhilfe und 15 Schutzplätze im Dorfzentrum aktiviert.'),'hammer')
          }
          break
        case 'fog':hud.fog=!hud.fog;hud.show('new');break
        case 'ageLimit':hud.maxAge=hud.maxAge===4?5:4;hud.options.startAge=Math.min(hud.options.startAge||1,hud.maxAge);hud.show('new');break
        case 'giveup':if(this.net){this.issue('giveup');hud.close()}else{this.issue('resign');this.events()}break
        case 'resume':if(hud.page==='editor'){hud.show('menu');break}if(g.result)hud.show('result');else hud.close();break
        case 'start':
          if(hud.options.sides&&!K.validSides(hud.options.sides,K.modes[hud.mode].sides.length)){
            $('dialog').querySelector('[data-tab=players]').click()
            $('dialog').querySelector('[data-side-error]').scrollIntoView({block:'center'})
            break
          }
          if(this.speeds.includes(hud.options.pace))storage.set('pace31',String(hud.options.pace))
          K.matchPreview.stop()
          K.templates.remember(hud)
          this.restart(new Game({...hud.options,difficulty:hud.level,mode:hud.mode,maxAge:hud.maxAge,map:hud.map,fog:hud.fog}))
          this.speed=K.eraRate(this.game.settings,this.game.teams[this.game.me].age,hud.options.pace)
          this.refresh()
          break
        case 'full':
          if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
          else document.documentElement.requestFullscreen().catch(()=>this.warn(K.t('Vollbild nicht verfügbar.')))
          break
        default:
          if(id.startsWith('jump-')){
            const site=g.get(+id.slice(5))
            if(site?.team===g.me)this.select(site,{focus:true})
          }else if(id.startsWith('undoOrder-')){
            const [,target,serial]=id.split('-')
            const result=this.issue('cancel',{target:Number(target),serial:Number(serial)})
            if(result.error)this.warn(result.error)
            else this.sound.sfx('select')
          }else if(id.startsWith('res-'))this.resource(id.slice(4))
          else if(id.startsWith('queue-')&&b?.team===g.me){this.issue('cancel',{target:b.id,serial:b.queue[Number(id.slice(6))]?.serial});this.sound.sfx('select')}
          else if(id.startsWith('speed-'))this.setSpeed(Number(id.slice(6)))
          else if(id.startsWith('mode-')){hud.mode=id.slice(5);hud.options.sides=K.modes[hud.mode].sides.slice();hud.show('new')}
          else if(id.startsWith('tree-')){hud.treeKey=id.slice(5);hud.show('tree')}
          else if(id.startsWith('path-')){hud.show('eras');hud.preview=Number(id.slice(5));hud.show('eras')}
          else if(id.startsWith('preview-')){hud.preview=+id.slice(8);hud.show('eras')}
          else if(id.startsWith('choice-')){hud.choice=+id.slice(7);hud.show('eras')}
          else if(id.startsWith('focus-')){const o=g.get(+id.slice(6));if(o&&g.visible(o)){hud.close();view.focus(o);this.pointFx(o)}}
          else if(id.startsWith('pact-')){
            const [,type,n]=id.split('-'),{error}=this.issue('diplomacy',{target:Number(n),type})
            hud.ack=error||({offer:K.t('Angebot gesendet.'),accept:K.t('Bündnis geschlossen.'),decline:K.t('Angebot abgelehnt.'),enemy:K.t('Krieg erklärt.'),neutral:K.t('Beziehung auf neutral gesetzt.')})[type]
            if(g.result)this.events()
            else hud.show('council')
          }
          else if(id.startsWith('seaway-')){
            const [,origin,dest]=id.split('-')
            const {error}=this.issue('seaway',{target:Number(origin),dest:Number(dest)})
            hud.ack=error||K.t('Seeroute gewählt.')
            hud.show('council')
          }
          else if(id.startsWith('link-')){
            const [_,origin,dest]=id.split('-')
            const {error}=this.issue('link',{target:Number(origin),dest:Number(dest)})
            hud.ack=error||K.t('Route nach')+' '+g.routeName(g.get(+dest))+' '+K.t('gewählt.')
            hud.show('council')
          }
          else if(/^(request|ship|tribute)-/.test(id)){
            const [action,type,to]=id.split('-'),r=this.issue(action,{type,target:Number(to)})
            if(r.error){hud.close();this.warn(r.error)}
            else{hud.ack=action==='request'?K.t('Bitte gesendet.'):action==='tribute'?'100 '+K.names[type]+' '+K.t('gesendet.'):K.t('Lieferung unterwegs.');hud.show(hud.page)}
          }
          else if(id.startsWith('level-')){hud.level=id.slice(6);hud.show('new')}
          else if(id.startsWith('map-')){hud.map=id.slice(4);hud.show('new')}
          else if(id.includes('-'))this.slotCommand(...id.split('-'))
      }
    }
    dispatch(id,multi=false){
      if(!id)return
      this.sound.enable()
      if(id.startsWith('deck-')&&this.hud.deckPanes?.includes(id.slice(5)))this.hud.deckPane=id.slice(5)
      else if(id.startsWith('act-'))this.action(this.hud.actions[+id.slice(4)],multi)
      else{
        this.hud.menuFrom=id
        try{this.execute(id,multi)}finally{this.hud.menuFrom=''}
      }
      this.refresh()
    }
    saved(key){
      if(key==='auto')this.pendingSave?.flush()
      try{
        const data=JSON.parse(K.unpackLocal(storage.get(key)))
        if(!data?.game||![2,K.VERSION].includes(data.game.version)||!ages[data.game.teams[0].age]||!K.levels[data.game.difficulty])return null
        return data
      }catch{return null}
    }
    checkpoint(game=this.game.snapshot()){
      const camera={x:this.view.cx,y:this.view.cy,zoom:this.view.zoomFactor}
      return {format:'kronenfurt.solo',ruleset:K.ruleset,saved:Date.now(),me:this.game.me,game,speed:this.speed,
        paused:this.paused,camera,buildingDates:this.view.village?.dates(),groups:this.groups,selection:[...this.view.selected],tape:this.game.recorder?.export(this.game,true)}
    }
    async importSolo(input){
      if(this.net||this.playback||!input.files.length)return
      const note=$('soloNote')
      try{
        const item=K.readSolo(await K.loadJSON(input))
        if(!input.isConnected||this.hud.page!=='load')return
        this.pendingGame=item
        this.slotCommand('read','file')
      }catch(e){
        note.textContent=e.message?.startsWith(K.t('Wähle'))||e.message?.startsWith(K.t('Die Datei'))?e.message:K.t('Der Spielstand ist unvollständig oder beschädigt.')
      }finally{input.value=''}
    }
    save(key='auto',background=false){
      if(this.opening||this.game.result||this.net||this.playback)return false
      if(key==='auto'){
        // A pagehide or newer checkpoint must win over an older worker.
        this.pendingSave?.cancel()
        this.pendingSave=null
      }
      const raw=JSON.stringify(this.checkpoint(this.game.snapshotData()))
      this.lastSave=this.game.clock
      if(background&&key==='auto'&&this.game.units.length>=300){
        this.pendingSave=K.packLater(raw,packed=>{
          this.pendingSave=null
          this.writeSave(key,raw,packed)
        })
        if(this.pendingSave)return
      }
      return this.writeSave(key,raw,K.packLocal(raw))
    }
    writeSave(key,raw,packed){
      if(storage.set(key,packed))return true
      // Retry the same frozen checkpoint without the order log if the
      // browser's storage quota does not fit a complete replay.
      const item=JSON.parse(raw)
      delete item.tape
      const ok=storage.set(key,K.packLocal(JSON.stringify(item)))
      if(!ok&&key==='auto'&&!this.storageWarning){
        this.storageWarning=true
        this.hud.flash(K.t('Kein Platz im Browser. Im Menü kannst du als Datei speichern.'),'book')
      }
      return ok
    }
    slotCommand(action,key){
      const hud=this.hud
      hud.slot=key
      if(action==='write'&&this.saved(key)){hud.show('overwrite');return}
      if(action==='read'&&this.game.started&&!this.game.result){hud.show('replace');return}
      if(action==='store'||action==='write'){
        const ok=this.save(key)
        if(ok){hud.close();hud.flash(K.t('Spielstand gespeichert.'),'book')}
        else{hud.show('save');$('soloNote').textContent=K.t('Der Browser konnte den Spielstand nicht speichern. Nutze «Als Datei speichern».')}
      }else if(action==='restore'||action==='read'){
        const data=key==='file'?this.pendingGame:this.saved(key)
        this.pendingGame=null
        try{
          if(!data)throw Error()
          const next=new Game({snapshot:data.game,me:data.me||0})
          if((next.scenario||next.mission)&&!this.game.mission&&!this.game.scenario&&!this.game.result)this.rememberSession()
          this.restart(next,data)
          if(this.game.scenario)this.editor=new K.Editor(this,this.game.scenario.plan)
          if(this.game.mission)hud.show('mission')
          if(K.canAdoptMarches(next,next.me))hud.suggest('marchesInfo','wall',K.t('Regeln aus 8.0 aktiv'),K.t('Neue Waldanschlüsse · Auf 8.1 umstellen ›'),14000)
          else if(K.canAdoptBanks(next,next.me)&&(next.terrain.naval||next.terrain.bridges.length))
            hud.suggest('bankHint','wall',K.t('Ältere Partie geladen'),K.t('Uferanschlüsse aktivieren')+' ›',14000)
          else hud.flash(K.canAdoptVillage(next,next.me)?K.t('Ältere Partie geladen. Im Menü kannst du die neuen Dorfregeln aktivieren.'):K.t('Spiel geladen.'),'book')
        }catch{hud.close();this.warn(K.t('Der Spielstand konnte nicht geladen werden.'))}
      }
    }
    rememberSession(){
      const v=this.view
      this.previousSession??={game:this.game,paused:this.paused,speed:this.speed,buildingDates:v.village?.dates(),groups:this.groups,selection:[...v.selected],
        camera:{x:v.cx,y:v.cy,zoom:v.zoomFactor}}
    }
    restoreSession(){
      const saved=this.previousSession
      this.previousSession=null
      if(saved)this.restart(saved.game,saved)
      else this.restart(this.lobby)
    }
    restart(game,data=null){
      this.pendingSave?.flush()
      this.cancel()
      if(!game.scenario&&!game.mission&&!this.playback&&game!==this.previousSession?.game)this.previousSession=null
      if(game!==this.lobby&&!this.net&&!game.recorder){
        try{new K.Recorder(game,data?.tape)}catch{new K.Recorder(game)}
      }
      this.ruinIndex=-1
      this.game=game;this.sound.identity(game);this.view.setGame(game,this.opening)
      this.view.home()
      if(data){
        this.view.village?.restore(data.buildingDates)
        this.view.zoom(data.camera.zoom)
        this.view.pan(data.camera.x,data.camera.y)
        const ids=data.selection.filter(id=>focusable(game.get(id)))
        if(ids.length)this.view.selected=new Set(ids)
      }
      this.groups=data?.groups||{};this.keys.clear();this.elapsed=0
      this.hud.reset();this.speed=data?.speed||this.defaultSpeed();this.paused=!!data?.paused;this.lastSave=game.clock
      if(!this.opening)this.hud.level=game.difficulty
      this.hud.close()
      this.last=now()
    }
    order(p,o,{repeat=false,right=false,alt=false}={}){
      if(this.playback||this.net?.watch)return
      const g=this.game,b=this.first(),mode=this.mode?.id,group=this.chosen(),me=g.me
      if(mode==='fields'){
        if(this.view.fieldPreview?.tiles.some(t=>K.edge({...t,r:buildings.farm.r},p)<.01))return this.placeFields()
        this.select(o||[],{quiet:true})
        return
      }
      const workers=group.filter(u=>u.type==='villager'),ids=group.map(u=>u.id)
      const point={x:p.x,y:p.y}
      const apply=(action,kind='command')=>{
        const {error}=this.issue(action,{target:o?.id,point,ids,append:repeat})
        if(error)return this.warn(error)
        this.cancel();this.pointFx(p,kind)
      }
      if(mode==='villageGuard'){
        const r=this.issue('villageGuard',{ids,point,choice:1})
        if(r.error)return this.warn(r.error)
        this.cancel()
        this.pointFx(point)
        this.refresh()
        return
      }
      if(mode==='quarter'){
        const q=this.view.quarter
        if(!q)return this.cancel()
        const r=this.issue('quarter',{lots:q.lots,point,choice:q.turn,append:!!q.flex})
        if(r.error)return this.warn(r.error)
        this.pointFx(p)
        if(!repeat)this.cancel()
        this.hud.flash(r.n+' '+K.t('eingeplant · Umschalt + B öffnet den Bauplan.'),'hammer')
        this.refresh();return
      }
      if(mode==='movePlan'){
        const r=this.issue('movePlan',{target:this.view.movingLot,point})
        if(!r.error||!g.teams[me].layout?.items.some(b=>b.lot===this.view.movingLot))this.cancel()
        if(r.error)this.warn(r.error)
        else this.pointFx(point)
        this.refresh();return
      }
      if(mode==='erasePlan'){
        const r=this.issue('erasePlan',{point})
        if(r.error)this.warn(r.error)
        else this.refresh()
        return
      }
      if(mode==='planVia'&&this.net){
        this.net.control('planAttack',{action:'via',serial:this.mode.serial,point})
        this.cancel();this.pointFx(p,'attack');return
      }
      if(mode==='planAttack'&&this.net){
        this.net.control('planAttack',{action:'propose',ids,point})
        this.cancel();this.pointFx(p,'attack');return
      }
      if(mode==='engage'){
        if(g.peaceLeft())return this.warn(g.truceText(),'treaty')
        if(o&&g.hostile(me,o.team)&&g.visible(o)){
          if(K.isBarrier(o.type)||K.sailing(o))return apply('attack','attack')
          point.x=o.x;point.y=o.y
        }
        return apply('engage','attack')
      }
      if(mode==='secure'||mode==='raidVillage')return apply(mode,'attack')
      if(mode==='focusAttack'){
        if(!o||!g.hostile(me,o.team)||!g.visible(o))return this.warn(K.t('Wähle einen sichtbaren Gegner.'))
        return apply('attack','attack')
      }
      if(mode==='drawArrow'){
        if(!this.mode.origin){this.mode.origin={x:point.x,y:point.y};this.hud.flash(K.t('Wähle die Pfeilspitze.'),'flag');return}
        if(K.dist2(this.mode.origin,point)<24**2)return this.warn(K.t('Wähle die Pfeilspitze.'))
        this.net?.control('warTable',{type:'arrow',start:this.mode.origin,point})
        this.cancel()
        return
      }
      if(mode==='signal'){
        this.net?.signals?.send(point)
        this.cancel()
        return
      }
      if(mode==='place'){
        const type=this.mode.plan
        if(K.isStroke(type)&&!this.view.wallStart&&!this.view.ring){
          this.view.wallStart=this.view.buildPoint(type,p);this.view.cursor=p
          this.sound.sfx('select');return
        }
        const location=(type==='tower'||K.isBarrier(type))&&!this.view.ring?this.view.buildPoint(type,p):point
        if(this.view.sketching){
          const result=this.issue('sketch',{type,point:location,start:this.view.wallStart})
          if(result.error)return this.warn(result.error)
          this.view.wallStart=null
          this.hud.flash(result.n+' '+K.t('eingeplant · Umschalt + B öffnet den Bauplan.'),'hammer');this.refresh();return
        }
        const batch=this.view.batch
        const towers=g.settings.edition>=101&&type==='tower'
        const append=repeat||!!this.mode.chain||!!((batch||towers)&&this.mode.crew?.some(id=>g.get(id)?.job==='build'))
        const res=this.issue('build',{type,point:location,target:type==='farm'?o?.id:undefined,start:this.view.wallStart,
          withGate:this.view.withGate,ring:this.view.ring||undefined,ids:this.mode.crew||[],choice:this.view.axis,
          append,batch})
        if(K.isPlot(type))this.view.wallStart=null
        if(res.error)return this.warn(res.error,K.artKey(type))
        this.sound.sfx('build')
        this.view.wallStart=null
        if(batch)this.view.batch-=res.sites.length
        if(type==='farm'&&g.settings.dynasty){
          // A plot belongs to one villager. Keep the original pool, never
          // turn the farmer just assigned into the crew for the next plot.
          if((batch?this.view.batch>0:repeat)&&!g.canBuild(me,type)){
            this.mode.chain=true;this.view.fieldChain=true
          }else this.select(res.b,{quiet:true})
        }else if(batch?this.view.batch>0:towers||repeat&&!g.canBuild(me,type)){
          this.mode.chain=true
          this.mode.crew=res.builders
          this.view.selected=new Set(res.builders)
          this.refresh()
        }else this.select(batch?res.builders.map(id=>g.get(id)):res.b,{quiet:true})
        return
      }
      if(mode==='rally'||(right&&b?.team===me&&b.kind==='building'&&b.done&&buildings[b.type].train)){
        if(!b||b.team!==me){this.cancel();return}
        const {error}=this.issue('rally',{point,target:b.id,dest:o?.id})
        if(error)return this.warn(error)
        this.cancel();this.pointFx(p);return
      }
      if(!group.length){if(right||mode)this.cancel();return}
      const enemy=o?.team>=0&&g.relations[me]?.[o.team]==='enemy'
      if(mode==='convert'||!mode&&enemy&&group.every(u=>u.type==='healer'))return apply('convert')
      if((!mode||mode==='assault')&&enemy&&g.peaceLeft()&&group.some(u=>units[u.type].attack))
        return this.warn(g.truceText(),'treaty')
      if(mode==='embark'||o?.type==='ferry'&&o.team===me&&group.some(K.canBoard))return apply('embark')
      if(mode==='land'||group.every(u=>u.type==='ferry')&&group.some(u=>u.passengers?.length)&&!g.terrain.wet(p.x,p.y))return apply('land')
      if(mode==='fish'||o?.kind==='shoal'&&group.some(u=>u.type==='fishing'||g.settings.edition>=99&&u.type==='villager'))return apply('fish')
      if(o?.type==='dock'&&o.team===me&&group.some(u=>u.type==='fishing')&&g.settings.dynasty)return apply('shelter')
      if(mode==='seaRoute'||o?.type==='dock'&&g.allied(o.team,me)&&o.team!==me&&group.some(u=>u.type==='merchant'))return apply('seaRoute')
      if(mode==='shelter'||alt&&o?.team===me&&buildings[o.type]?.shelter){
        if(o?.team!==me||!buildings[o.type]?.shelter)return this.warn(K.t('Wähle ein eigenes Dorfzentrum, eine Burg oder einen Wachturm.'))
        return apply('shelter')
      }
      if(mode==='groundShot')return apply('groundShot','attack')
      if(mode==='patrol'){
        const result=this.issue('patrol',{ids,point,append:repeat||!!this.mode.chain})
        if(result.error)return this.warn(result.error)
        if(repeat)this.mode.chain=true
        else this.cancel()
        this.pointFx(p);return
      }
      if(mode==='escort')return apply('escort')
      if(mode==='assault')return apply('march','attack')
      if(!mode&&g.settings.frontier&&!workers.length&&o?.kind==='node'&&K.wild(o.type)&&!o.claimed&&group.some(u=>units[u.type].attack))return apply('hunt')
      if(mode==='herd'||o?.type==='sheep'&&group.every(u=>u.type==='scout'))return apply('herd')
      if(mode==='work'&&!g.source(o,me))return this.warn(K.t('Wähle einen Baum, ein Schaf, Beeren, einen Acker oder Felsen.'),'wood')
      if(mode==='fix'&&(o?.team!==me||o.kind!=='building'&&!g.mechanic(o,me)))return this.warn(K.t('Wähle ein eigenes Gebäude, Schiff oder Fahrzeug.'),'hammer')
      if(workers.length&&g.mechanic(o,me)&&o.hp<g.stats(o).max-.5)return apply('construct')
      if(mode==='relic'||o?.kind==='relic'&&group.some(u=>u.type==='healer')||o?.type==='chapel'&&o.team===me&&group.some(u=>u.relic))return apply('relic')
      if(mode==='heal'||group.some(u=>u.type==='healer')&&o?.kind==='unit'&&g.allied(me,o.team))return apply('heal')
      if(mode==='route'||group.some(u=>u.type==='trader')&&g.partner(o,me))return apply('route')
      if(g.hostile(me,o?.team))return apply('attack','attack')
      if(o?.team===me&&o.kind==='building'&&workers.length&&
        (!o.done||o.hp<g.stats(o).max-.5)&&mode!=='work')return apply('construct')
      if(mode==='fix')return this.warn(K.t('Hier ist keine Reparatur nötig.'),'hammer')
      if(g.source(o,me)&&workers.length)return apply('harvest')
      if(workers.some(u=>u.carry&&g.accepts(o,u.cargo,me)))return apply('deliver')
      // Prefer construction and delivery. On secure buildings a plain
      // right click orders a retreat, even with a mixed group on foot.
      if(right&&!mode&&!repeat&&o?.team===me&&o.done&&buildings[o.type]?.shelter&&
        group.every(u=>!units[u.type].vehicle&&!u.relic))return apply('shelter')
      return apply('move','move')
    }
    markerAction(marker,command=false){
      if(command){
        if(!this.game.valley||['carrier','temple'].includes(marker.state))return false
        const unit=this.chosen().find(u=>['scout','healer'].includes(u.type)&&!u.relic)
        if(!unit)return false
        K.dispatchFinder(this,marker.n,unit.type,unit)
      }else{
        this.view.followRelic={id:marker.id,until:this.view.time+6}
        this.hud.show('relicBook')
        const row=document.querySelector('.relicRow.focusRelic')
        if(row)row.scrollIntoView({block:'nearest'})
      }
      return true
    }
    click(p,right,add,touch,alt=false){
      const preferUnit=this.mode?.id==='convert'||(right&&!this.mode&&this.first()?.type==='healer')
      const o=this.view.hit(p,touch,preferUnit)
      if(this.playback){if(!right)this.select(o||[],{quiet:true});return}
      if(!this.mode&&!this.tab&&!add){
        const marker=this.view.markAt(p,null,touch)
        if(marker&&this.markerAction(marker,right||touch&&this.chosen().some(u=>['scout','healer'].includes(u.type))))return
      }
      if(right&&(this.mode||this.tab)&&!['groundShot','escort','patrol','convert','shelter','assault','rally','engage','secure','raidVillage','planAttack','focusAttack'].includes(this.mode?.id)){
        const follow=add&&this.mode?.chain
        this.cancel()
        if(!follow)return
      }
      if(right&&add&&this.first()?.kind==='building'&&!this.first().done&&this.first().team===this.game.me){
        const site=this.first()
        const builders=this.game.people(this.game.me,'villager').filter(u=>u.job==='build'&&(u.target===site.id||u.sites?.includes(site.id)))
        if(builders.length)this.select(builders,{quiet:true})
      }
      if(right||this.mode){this.order(p,o,{repeat:add,right,alt});return}
      const chosen=this.chosen(),workers=chosen.some(u=>u.type==='villager')
      const assign=workers&&o&&(this.game.source(o,this.game.me)||o.kind==='building'&&o.team===this.game.me&&!o.done)
      if(touch&&o&&chosen.some(u=>o.type==='ferry'&&K.canBoard(u)&&u.team===o.team||o.kind==='shoal'&&(u.type==='fishing'||this.game.settings.edition>=99&&u.type==='villager')||o.type==='dock'&&u.type==='merchant')){this.order(p,o);return}
      // A finger near a tree or ore patch often hits the outcrop instead
      // of open ground. Keep troops selected and approach the free edge.
      if(touch&&chosen.length&&!workers&&o?.kind==='node'){this.order(p,o);return}
      if(touch&&o&&chosen.some(u=>u.type==='healer'&&(o.kind==='relic'||u.relic&&o.type==='chapel'||this.game.healable(u,o))||u.type==='trader'&&this.game.partner(o,u.team))){
        this.order(p,o);return
      }
      if((touch&&chosen.length&&(!o||this.game.hostile(this.game.me,o.team)))||assign){
        this.order(p,o);return
      }
      if(o){
        const twice=now()-this.lastClick<340&&o.id===this.clickId
        this.clickId=o.id;this.lastClick=now()
        if(twice&&o.team===this.game.me&&o.kind==='unit'){
          const same=this.game.people(this.game.me,o.type).filter(u=>this.view.inFrame(u,0))
          this.select(same,{append:add})
        }else if(twice&&!add&&o.team===this.game.me&&o.done&&K.isBarrier(o.type)){
          this.select(this.game.wallRun(o))
        }else this.select(o,{append:add})
      }else{
        this.select([],{quiet:true})
      }
    }
    boxSelect(rect,add,filter=this.filter){
      const a=this.view.point(Math.min(rect.x,rect.x2),Math.min(rect.y,rect.y2))
      const b=this.view.point(Math.max(rect.x,rect.x2),Math.max(rect.y,rect.y2))
      const inside=this.game.units.filter(u=>K.acceptsFilter(u,filter)&&u.team===this.game.me&&u.x+10>=a.x&&u.x-10<=b.x&&u.y>=a.y&&u.y-units[u.type].h<=b.y)
      this.select(inside,{append:add})
    }
    stopGesture(){
      this.drag=null;this.pinch=null;this.touches.clear();this.view.dragBox=null;this.view.dragLot=null
      this.view.canvas.className=this.mode?'target':''
    }
    worldInput(){
      const v=this.view,el=v.canvas
      el.addEventListener('contextmenu',e=>e.preventDefault())
      el.addEventListener('wheel',e=>{
        e.preventDefault()
        if(this.hud.page)return
        v.zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1)*(e.ctrlKey?.008:.0016),-.45,.45)),e.clientX,e.clientY)
        v.cursor=v.point(e.clientX,e.clientY)
      },{passive:false})
      el.addEventListener('pointerdown',e=>{
        this.sound.enable()
        if(this.hud.page)return
        e.preventDefault()
        el.focus({preventScroll:true})
        el.setPointerCapture(e.pointerId)
        const touch=e.pointerType==='touch'
        const x=e.clientX,y=e.clientY
        if(touch){
          this.touches.set(e.pointerId,{x,y})
          if(this.touches.size>=2){
            const [a,b]=[...this.touches.values()]
            this.pinch={length:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),zoom:v.z}
            this.drag=null;v.dragBox=null;v.dragLot=null;return
          }
        }
        this.drag={x,y,touch,pointer:e.pointerId,moved:false,cx:v.cx,cy:v.cy,
          pan:(touch&&!K.isStroke(this.mode?.plan)&&!(this.game.valley&&K.isPlot(this.mode?.plan)))||e.button===1||e.altKey,right:e.button===2||(e.ctrlKey&&e.button===0)}
        if(this.game.settings.marches&&!this.mode&&!this.tab&&!this.playback&&!this.net?.watch&&e.button===0&&!e.altKey&&!this.drag.right){
          const p=v.point(x,y),plot=this.game.draftAt(this.game.me,p)
          if(plot&&v.hit(p)?.kind!=='unit'){
            this.drag.plot={lot:plot.lot,x:plot.x-p.x,y:plot.y-p.y}
            this.drag.pan=false
          }
        }
        if(e.button===1)el.className='pan'
      })
      el.addEventListener('pointermove',e=>{
        if(this.hud.page)return
        const x=e.clientX,y=e.clientY,touch=e.pointerType==='touch'
        v.shift=e.shiftKey
        v.cursor=v.point(x,y)
        if(touch&&this.touches.has(e.pointerId)){
          this.touches.set(e.pointerId,{x,y})
          if(this.pinch&&this.touches.size>=2){
            const [a,b]=[...this.touches.values()]
            v.zoom((this.pinch.zoom/v.z)*Math.hypot(a.x-b.x,a.y-b.y)/this.pinch.length,(a.x+b.x)*.5,(a.y+b.y)*.5)
            return
          }
        }
        const drag=this.drag
        if(drag&&e.pointerId===drag.pointer){
          if(!drag.moved&&Math.hypot(x-drag.x,y-drag.y)>(touch?8:5))drag.moved=true
          if(drag.moved){
            if(drag.plot){
              v.dragLot=drag.plot;el.className='movingLot'
            }else if(drag.pan){
              v.pan(drag.cx+(drag.x-x)/v.z,drag.cy+(drag.y-y)/v.z);el.className='pan'
            }else if(!drag.right&&(K.isStroke(this.mode?.plan)||this.game.valley&&K.isPlot(this.mode?.plan))){
              if(!v.wallStart)v.wallStart=v.buildPoint(this.mode.plan,v.point(drag.x,drag.y))
              drag.wall=true
            }else if(!drag.right&&!this.mode)v.dragBox={x:drag.x,y:drag.y,x2:x,y2:y,filter:drag.filter||this.filter}
          }
        }else if(!touch){
          v.hover=this.mode?0:v.hit(v.cursor)?.id||0
          const canDrag=!this.playback&&!this.net?.watch&&this.game.settings.marches&&!this.tab&&this.game.draftAt(this.game.me,v.cursor)
          el.className=this.mode?'target':v.hover?'point':canDrag?'draggableLot':''
        }
      })
      el.addEventListener('pointerleave',()=>{v.hover=0;if(!this.drag)v.cursor=null})
      el.addEventListener('pointercancel',()=>this.stopGesture())
      el.addEventListener('pointerup',e=>{
        this.touches.delete(e.pointerId)
        if(this.pinch){
          if(!this.touches.size)this.stopGesture()
          return
        }
        const d=this.drag
        if(!d||this.hud.page||d.pointer!==e.pointerId)return
        const p=v.point(e.clientX,e.clientY)
        if(d.moved&&d.plot){
          const point={x:p.x+d.plot.x,y:p.y+d.plot.y}
          const r=this.issue('movePlan',{point,target:d.plot.lot})
          if(r.error)this.warn(r.error)
          else this.pointFx(point)
        }else if(d.moved&&v.dragBox)this.boxSelect(v.dragBox,e.shiftKey,d.filter||this.filter)
        else if(d.wall)this.order(p,null,{repeat:e.shiftKey})
        else if(!d.moved||d.right)this.click(p,d.right,e.shiftKey,d.touch,e.altKey&&d.right)
        this.stopGesture()
        if(d.touch){v.cursor=null;v.hover=0}
        this.refresh()
      })
      const mini=v.mini
      const miniPoint=e=>{
        const rect=mini.getBoundingClientRect()
        const box=this.game.terrain.box
        return {x:box.left+clamp((e.clientX-rect.left)/rect.width,0,1)*box.width,y:box.top+clamp((e.clientY-rect.top)/rect.height,0,1)*box.height}
      }
      mini.addEventListener('contextmenu',e=>e.preventDefault())
      mini.addEventListener('pointerdown',e=>{
        e.preventDefault()
        this.sound.enable()
        if(this.hud.page)return
        const p=miniPoint(e)
        if(!this.mode&&!this.playback){
          const left=e.button===0&&!e.ctrlKey,r=mini.getBoundingClientRect(),touch=e.pointerType==='touch'
          const attack=left&&v.battles?.at(p,r,touch)
          if(left&&K.wallWatch.hit(this,p,r,touch,false,attack))return
          if(attack){v.battles.jump(attack);this.refresh();return}
          const marker=v.layers?.relics!==false&&v.markAt(p,mini.getBoundingClientRect(),e.pointerType==='touch')
          if(marker){
            if(e.button!==2&&!e.ctrlKey){K.visitRelic(this,marker.n);this.refresh();return}
            if(this.markerAction(marker,true)){this.refresh();return}
          }
        }
        if(e.button===2||e.ctrlKey||this.mode&&!this.mode.plan){
          const target=nearest(this.game.structures,p,b=>v.layers?.[K.mapFilters.layer(b)]!==false&&this.game.hostile(this.game.me,b.team)&&this.game.visible(b),110)
          if(this.mode?.id==='focusAttack')this.order(p,target)
          else if(!['rally','signal','drawArrow','villageGuard','planAttack','planVia','engage','secure','raidVillage'].includes(this.mode?.id)){
            const group=this.chosen()
            if(group.length){
              const result=this.issue('march',{ids:group.map(o=>o.id),point:target?{x:target.x,y:target.y}:p})
              if(result.error)this.warn(result.error)
              else{this.pointFx(p,'attack');this.cancel()}
            }
          }else this.order(p,null)
        }else{mini.setPointerCapture(e.pointerId);v.pan(p.x,p.y)}
        this.refresh()
      })
      mini.addEventListener('pointermove',e=>{
        if(!mini.hasPointerCapture(e.pointerId))return
        const p=miniPoint(e);v.pan(p.x,p.y)
      })
    }
    keyboard(e){
      const key=e.key.toLowerCase(),a=this.hud,ctrl=e.ctrlKey||e.metaKey
      this.view.shift=e.shiftKey
      if(key==='enter'&&a.page==='network'&&['roomLink','roomAddress','roomCode'].includes(e.target.id)){
        e.preventDefault()
        if(!e.repeat)K.enterRoom(e.target.id!=='roomLink')
        return
      }
      if(!$('loader').hidden){
        if(key==='tab'){e.preventDefault();$('loader').querySelector('button')?.focus()}
        return
      }
      if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)&&key!=='escape'&&!(a.page&&key==='tab'))return
      const groupKey=e.code?.startsWith('Digit')?e.code.slice(5):key
      if(a.page==='room')return
      if(!a.page&&!ctrl&&!e.altKey&&this.mode?.id==='fields'){
        if(/^[1-9]$/.test(groupKey)){
          e.preventDefault()
          if(!e.repeat&&this.first()?.id===this.mode.anchor){
            this.previewFields(this.first(),Number(groupKey));this.refresh()
          }
          return
        }
        if(key==='enter'&&e.target.closest?.('#actions [data-do="back"]:focus-visible'))return
        const action={'+':'fieldPlus','=':'fieldPlus','-':'fieldMinus',enter:'fieldConfirm'}[key]
        if(action){e.preventDefault();if(!e.repeat)this.dispatch(action);return}
        if(key==='backspace'||key==='delete'){e.preventDefault();return}
      }
      if(!a.page&&!ctrl&&!e.altKey&&this.mode?.id==='signal'&&this.net?.signals?.number(Number(groupKey))){
        e.preventDefault();return
      }
      if(this.playback){
        if(key==='escape'){e.preventDefault();this.playback.exit();return}
        if([' ','p','f3','f4'].includes(key)){e.preventDefault();if(!e.repeat)this.playback.command(key==='f4'?'speed':'toggle');return}
        if(key.startsWith('arrow')){e.preventDefault();this.keys.add(key)}
        return
      }
      if(key==='escape'&&this.drag?.plot){
        e.preventDefault();this.stopGesture();this.refresh();return
      }
      if(this.drag&&this.view.dragBox&&!ctrl&&!e.altKey&&['s','m','a'].includes(key)){
        e.preventDefault()
        this.view.dragBox.filter=this.drag.filter={s:'workers',m:'army',a:'all'}[key]
        return
      }
      if(!ctrl&&!e.altKey&&(key==='delete'||key==='backspace')){
        e.preventDefault()
        if(e.repeat||a.page)return
        const slot=a.actions.findIndex(v=>v.key==='Entf')
        if(slot>=0&&key==='delete'){this.dispatch('act-'+slot,e.shiftKey);return}
        if(key==='delete'&&K.globalKeys(this).entf){this.dispatch(K.globalKeys(this).entf);return}
        if(!this.mode&&!this.tab&&key==='backspace'&&a.actions.some(v=>v.id==='dismiss')){this.dispatch('dismiss');return}
        if(!this.mode&&!this.tab&&this.first()?.kind==='building'&&(key==='backspace'||!a.actions.some(v=>v.id==='demolish'&&v.custom)))this.dispatch('demolish')
        return
      }
      if(a.page){
        if(a.page==='welcome'&&K.dawn.panorama){
          if(key==='escape'){e.preventDefault();K.dawn.restore()}
          else if(!ctrl&&!e.altKey&&K.dawn.navigate(key))e.preventDefault()
          return
        }
        if(key==='escape'){e.preventDefault();if(!e.repeat)this.execute('resume');return}
        if(a.page==='screenshots'&&!ctrl&&!e.altKey&&(key==='arrowleft'||key==='arrowright')){
          e.preventDefault();this.execute(key==='arrowleft'?'prevShot':'nextShot');return
        }
        if(key==='enter'&&a.page==='new'&&e.target===$('dialog')&&!e.repeat){e.preventDefault();this.execute('start')}
        const hub=a.page==='eras'?this.game.upgradeHall(this.game.me,this.first()):null
        if(hub&&!ctrl&&a.preview===a.t.age+1&&!hub.queue.some(q=>q.type==='age')){
          if(key==='q'||key==='w'){e.preventDefault();this.dispatch('choice-'+(key==='q'?0:1))}
          if((key==='z'||!['q','w'].includes(key)&&key===K.getKey(this,'hall','age','Z').toLowerCase())&&!e.repeat&&!this.game.canQueue(hub,'age')){e.preventDefault();this.dispatch('advance')}
        }
        if(key==='tab'){
          const nodes=Array.from($('dialog').querySelectorAll('input,select,a[href],summary,button,[tabindex]'))
            .filter(el=>el.tabIndex>=0&&!el.disabled&&!el.closest('[inert]')&&el.getClientRects().length)
          const end=e.shiftKey?0:nodes.length-1
          if(nodes[end]===document.activeElement||!nodes.includes(document.activeElement)){
            e.preventDefault();nodes[e.shiftKey?nodes.length-1:0]?.focus()
          }
        }
        return
      }
      if((key===' '||key==='enter')&&document.activeElement?.tagName==='BUTTON'&&document.activeElement.matches(':focus-visible'))return
      if(!ctrl&&!e.altKey&&key==='d'&&e.shiftKey&&this.game.settings.edition>=101&&!this.mode&&!this.tab&&!this.net?.watch&&!this.playback&&!this.game.result){
        const b=this.first(),g=this.game
        if(b?.kind==='building'&&b.team===g.me){
          e.preventDefault()
          if(e.repeat)return
          const type=b.type
          const inBook=Object.values(K.buildKeys).some(page=>Object.hasOwn(page,type))||type===g.nation()?.workplace
          if(!inBook)return this.warn(K.t('Kein Bauplan verfügbar.'))
          const error=g.canBuild(g.me,type)
          if(error)return this.warn(error,type)
          this.cancel();this.modeFor('place',type)
          return
        }
      }
      if(!ctrl&&key==='b'&&e.shiftKey&&this.game.settings.dynasty){
        e.preventDefault();if(!e.repeat)this.execute('plans');return
      }
      if(/^[0-9]$/.test(groupKey)&&!e.altKey){
        e.preventDefault()
        if(!ctrl&&!e.shiftKey&&groupKey!=='0'&&this.mode?.id==='place'&&!this.view.sketching&&K.canBatch(this.mode.plan)){
          if(!e.repeat){this.view.batch=Number(groupKey);this.refresh()}
          return
        }
        if(ctrl){
          this.groups[groupKey]=this.list().filter(o=>o.team===this.game.me).map(u=>u.id)
          if(this.groups[groupKey].length)a.flash(K.t('Gruppe')+' '+groupKey+' '+K.t('gemerkt.'),'flag')
        }else{
          const list=(this.groups[groupKey]||[]).map(id=>this.game.get(id)).filter(o=>o?.team===this.game.me)
          if(list.length)this.select(list,{focus:this.lastGroup===groupKey&&now()-this.groupTime<500,append:e.shiftKey})
          this.lastGroup=groupKey;this.groupTime=now()
        }
        return
      }
      if(ctrl){
        if(!e.metaKey&&K.goKeys[key]){
          e.preventDefault();this.cycle(K.goKeys[key],e.shiftKey)
        }
        return
      }
      if(['arrowup','arrowdown','arrowleft','arrowright','alt'].includes(key)){
        e.preventDefault();this.keys.add(key);this.view.showBars=this.keys.has('alt');return
      }
      if(e.repeat)return
      if(key==='escape'){
        if(this.mode||this.tab||this.battleMore)this.cancel()
        else a.show('menu')
        this.refresh();return
      }
      if(key===' '){e.preventDefault();if(this.first())this.view.focus(this.first());return}
      if(this.tab==='military'&&!this.mode){
        const material=a.otherMaterial?.find(v=>v.key?.toLowerCase()===key)
        if(material){e.preventDefault();this.action(material,e.shiftKey);this.refresh();return}
      }
      const local=a.actions.findIndex(v=>v.key?.toLowerCase()===key)
      if(local>=0&&(a.actions[local].custom||this.mode?.id==='quarter'||this.mode&&K.isBarrier(this.mode.plan))){
        e.preventDefault();this.dispatch('act-'+local,e.shiftKey);return
      }
      const globalKeys=K.globalKeys(this)
      if(this.mode){
        const command=globalKeys[key]||(['pause','f3'].includes(key)?'pause':'')
        if(['pause','speed','help','menu'].includes(command)){
          e.preventDefault()
          this.dispatch(command)
        }
        return
      }
      if(['period','comma'].includes(e.code?.toLowerCase())||['.',','].includes(key)){
        e.preventDefault();this.choiceIdle(e.code==='Period'||key==='.',e.shiftKey);return
      }
      if(key==='tab'&&K.buildKeys[this.tab]){
        e.preventDefault();this.openBuild(this.tab==='build'?'military':'build',this.classicBuild);return
      }
      if(!this.tab&&this.first()?.team===this.game.me){
        if(['b','v'].includes(key)&&['villager','hall'].includes(this.first()?.type)&&!a.actions.some(v=>v.custom&&v.id===(key==='b'?'build':'military'))){
          e.preventDefault();this.openBuild(key==='b'?'build':'military',true);return
        }
        if(this.first().type==='hall'&&['q','c'].includes(key)&&!a.actions.some(v=>v.custom&&v.id==='villager')){
          e.preventDefault();this.action(a.actions.find(v=>v.id==='villager'),e.shiftKey);this.refresh();return
        }
      }
      if(this.tab==='build'&&this.classicBuild&&key==='t'){
        this.openBuild('military',true)
      }
      const actions={'+':'zoomIn','=':'zoomIn','-':'zoomOut',home:'reset',pause:'pause',f3:'pause',f5:'eras',...globalKeys}
      const idx=a.actions.findIndex(v=>v.key?.toLowerCase()===key)
      if(idx<0&&key==='i'&&!actions[key]){this.chooseWorkers(true);return}
      const cmd=idx!==-1?'act-'+idx:actions[key]
      if(cmd){e.preventDefault();this.dispatch(cmd,e.shiftKey)}
    }
    input(){
      this.worldInput()
      document.addEventListener('click',event=>{
        const el=event.target.closest('[data-do]')
        if(!el||el.disabled)return
        if(this.hud.page&&!el.closest('#dialog'))return
        // A queue may advance between painting a slot and clicking it.
        // Address precisely the order that the player saw.
        const code=el.dataset.do
        if(code.startsWith('queue-')&&el.dataset.order&&this.game?.settings.edition>=101){
          this.dispatch('undoOrder-'+el.dataset.queue+'-'+el.dataset.order,event.shiftKey)
        }else this.dispatch(code,event.shiftKey)
        if(event.detail&&el.isConnected&&!this.hud.page)el.blur()
      })
      $('backdrop').addEventListener('click',e=>{if(e.target===$('backdrop'))this.execute('resume')})
      document.addEventListener('keydown',e=>this.keyboard(e))
      document.addEventListener('keyup',e=>{this.view.shift=e.shiftKey;this.keys.delete(e.key.toLowerCase());this.view.showBars=this.keys.has('alt')})
      document.addEventListener('fullscreenchange',()=>{if(this.hud.page==='settings')K.settings.sync(this)})
      window.addEventListener('resize',()=>{this.view.resize();this.hud.hideTip()})
      window.addEventListener('blur',()=>{this.keys.clear();this.view.shift=false;this.view.showBars=false;this.stopGesture()})
      document.addEventListener('visibilitychange',()=>{
        this.last=now()
        if(document.hidden){this.sound.silence();this.sound.score(false)}
        if(document.hidden&&!this.net&&this.game.started&&!this.game.result){
          this.save()
          if(!this.hud.page)this.paused=true
          this.refresh()
        }
      })
      window.addEventListener('pagehide',()=>{if(this.game.started&&!this.game.result)this.save()})
    }
    panKeys(dt){
      const v=this.view,k=this.keys
      const dx=+k.has('arrowright')-k.has('arrowleft'),dy=+k.has('arrowdown')-k.has('arrowup')
      if(dx||dy){
        const speed=dt*690/v.z,prevX=v.cx,prevY=v.cy
        v.pan(prevX+dx*speed,prevY+dy*speed)
        if(v.cursor){v.cursor.x+=v.cx-prevX;v.cursor.y+=v.cy-prevY}
      }
    }
    events(){
      const g=this.game
      for(const e of g.events){
        if(e.kind==='converted'&&e.from===g.me){
          this.view.selected.delete(e.unit)
          for(const key in this.groups)this.groups[key]=this.groups[key].filter(n=>n!==e.unit)
        }
        if(e.to!=null&&e.to!==g.me)continue
        // Our casualty is known even when the attacker is beyond vision.
        // Use only the impact point. Never expose the shooter's position.
        if(e.kind==='hit'&&e.victimTeam===g.me)this.hud.battles.report(e.tx,e.ty,e.victimType)
        if(e.kind==='notice'&&e.battle){this.hud.battles.report(e.x,e.y,e.battle);continue}
        if(g.fog&&Number.isFinite(e.x)&&!g.allied(g.me,e.team)&&!g.visible(e)&&e.kind!=='ping'&&e.to!==g.me)continue
        this.view.village?.notice(e)
        this.sound.report(g,e)
        if(e.kind==='notice')this.hud.flash(e.text,e.icon,e.x!=null?{x:e.x,y:e.y}:null,e.icon==='swords',e.relicNo)
        else if(e.kind==='bell')this.sound.chime(e.clear?[330,440,554]:[494,494,494],.33)
        else if(e.kind==='landed'){
          if(e.team===g.me&&this.view.selected.has(e.ship))this.select(e.ids.map(id=>g.get(id)),{quiet:true})
        }
        else if(e.kind==='sheltered'){
          if(this.view.selected.has(e.unit)&&!this.list().length)this.select(g.get(e.building),{quiet:true})
        }else if(e.kind==='end'){
          if(g.mission)K.chronicle.complete(this)
          if(g.scenario?.journey)K.library.complete(this)
          this.sound.sfx(g.allied(e.winner,g.me)?'win':'loss')
          this.cancel();this.hud.show('result')
        }else{
          this.view.effect(e)
          if(e.kind==='ping')this.sound.sfx('select')
          if(e.kind==='alarm'||(e.kind==='age'&&g.allied(e.team,g.me))||(this.view.inFrame(e,10)&&
            (['hit','impact','collapse'].includes(e.kind)||e.team===this.game.me)))this.sound.sfx(e.kind)
        }
      }
      g.events.length=0
      if(this.list().length!==this.view.selected.size)this.select(this.list(),{quiet:true})
    }
    update(stamp){
      const dt=clamp((stamp-(this.last||stamp))/1000,0,.25)
      this.last=stamp
      const active=this.ready()
      this.sound.landscape(this.view,active)
      if(this.hud.page!=='settings'||this.hud.settingTab!=='sound')this.sound.previewMusic=false
      this.sound.score(active||this.sound.previewMusic||!!(this.playback&&!this.playback.paused&&!this.hud.page))
      if(!this.hud.page){
        this.panKeys(dt)
        if(!this.paused)this.view.time+=dt
      }
      if(this.playback)this.playback.frame(dt)
      else if(this.ready()&&!this.net){
        const earlier=this.game.teams[this.game.me].age
        this.elapsed+=dt*this.speed
        while(this.elapsed>=STEP&&!this.game.result){
          this.game.step();this.elapsed-=STEP
        }
        const age=this.game.teams[this.game.me].age
        if(this.game.settings.autoPace&&age!==earlier){
          this.speed=K.eraRate(this.game.settings,age,this.speed)
          this.hud.flash(K.ages[age].name+' · '+K.speedLabel(this.speed),'flag')
        }
        this.events()
        if(this.game.clock-this.lastSave>=30)this.save('auto',true)
      }
      if(stamp-this.lastHud>=145&&!this.hud.page){this.hud.update();this.lastHud=stamp}
      // Conserve GPU time while inspecting a menu or waiting to start.
      const interval=this.hud.page?450:this.paused&&!this.drag&&!this.mode&&!this.keys.size?65:!this.game.started&&!this.drag&&!this.mode&&!this.keys.size?32:1000/60
      if(this.game!==this.lobby&&this.view.quality.due(stamp,interval,this.view.lastMap<0)){
        this.view.partial=this.elapsed;this.view.network=!!this.net;this.view.rate=this.speed
        this.view.quality.frame(this.view,stamp,!this.paused&&!this.hud.page&&this.game.started&&!document.hidden)
        this.view.paint()
      }
      requestAnimationFrame(this.frame)
    }
  }
  K.App=App
  function boot(){
    return K.loadArt(art=>{
      if(!K.app&&!location.hash&&!K.web?.inRoom)K.app=new App(art)
    }).then(art=>{
      K.app??=new App(art)
      K.web?.ready()
    }).catch(err=>{
      console.error(err)
      if(K.web)return K.web.failure().then(boot)
      $('loader').textContent=K.t('Kings of the Ages konnte nicht geladen werden. Öffne die vollständige Spiel-Datei in einem aktuellen Browser.')
    })
  }
  boot()
})(globalThis.KF)
