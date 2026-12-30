'use strict'
;((K)=>{
  const {check,clone,dist,dist2,STEP,units,buildings,colorNames}=K
  const sceneSize=260
  const goals={
    ...K.victoryRules,
    capture:{name:'Banner halten',desc:'Halte den markierten Ort 45 Sekunden mit mindestens einer Person. Kommt ein Gegner in den Kreis, beginnt die Frist von vorn.'},
    economy:{name:'Dorf aufbauen',desc:'Baue zwei Wohnhäuser, eine Mühle und eine Holzhütte. Bilde insgesamt acht Siedler aus.'},
    commerce:{name:'Handelswettlauf',desc:'Erwirb mit Handelsreisen 350 Gold. Marktverkäufe und Bergbau zählen nicht.'}
  }
  const objects={
    node:['fir','oak','berries','vein','rock','sheep','deer','boar'],
    building:['house','mill','lumber','mine','barracks','range','stable','tower','castle','forge','chapel','market','workshop','university','farm','wall','palisade'],
    unit:Object.keys(units).filter(k=>k!=='king'&&!units[k].ship)
  }
  const types={fir:[74,180],oak:[86,185],berries:[47,390],vein:[71,1350],rock:[73,1350],sheep:[40,125],deer:[48,175],boar:[59,325]}
  const createDraft=(opts={})=>{
    const mode=opts.mode||'duel',size=opts.size||'large',seed=opts.seed??44070
    const homes=K.mapStarts(opts.map||'river',mode,K.setupOptions({size,procedural:true},mode),seed)
    return {format:'kronenfurt.scenario',ruleset:K.ruleset,shores:true,name:K.t('An den alten Brücken'),map:opts.map||'river',mode,size,seed,
      difficulty:'normal',stocks:'normal',startAge:1,fog:true,goal:'hall',flag:null,homes,placed:[],cleared:[],paint:[],events:[]}
  }
  function readDraft(file){
    check(file?.format==='kronenfurt.scenario'&&K.compatible(file.ruleset),K.t('Wähle eine Szenariodatei für diese Version von Kings of the Ages.'))
    K.checkPlain(file)
    check(typeof file.name==='string'&&file.name.trim()&&file.name.length<=52,K.t('Gib dem Szenario einen Namen mit höchstens 52 Zeichen.'))
    for(const [key,dict] of Object.entries({mode:K.modes,map:K.maps,difficulty:K.levels,goal:goals,stocks:K.opening}))
      check(typeof file[key]==='string'&&Object.hasOwn(dict,file[key]),K.t('Unbekannte Szenarioeinstellung.'))
    check(Object.hasOwn(K.sizes,file.size)&&Number.isInteger(file.startAge)&&file.startAge>=1&&file.startAge<=5&&typeof file.fog==='boolean')
    check(Number.isInteger(file.seed)&&file.seed>=0&&file.seed<=4294967295)
    const {W,H}=K.dimensions({size:file.size,expanse:file.ruleset!=='Kronenfurt 3.0'})
    const coordinates=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.y>=0&&p.x<=W&&p.y<=H
    check(Array.isArray(file.homes)&&file.homes.length===K.modes[file.mode].sides.length&&file.homes.every(coordinates),K.t('Ein Dorf liegt ausserhalb der Karte.'))
    check(file.flag==null||coordinates(file.flag),K.t('Das Banner liegt ausserhalb der Karte.'))
    check(Array.isArray(file.placed)&&file.placed.length<=sceneSize&&Array.isArray(file.cleared)&&file.cleared.length<=sceneSize,K.t('Zu viele Objekte im Szenario.'))
    for(const item of file.placed){
      check(coordinates(item)&&Object.hasOwn(objects,item.kind)&&objects[item.kind].includes(item.type),K.t('Unbekanntes Objekt oder ungültige Position.'))
      check(item.kind==='node'?item.team===-1:Number.isInteger(item.team)&&!!file.homes[item.team],K.t('Wähle ein vorhandenes Reich.'))
    }
    check(file.cleared.every(coordinates))
    K.checkLandscape(file,coordinates)
    file={paint:[],events:[],...file}
    const fields=Object.keys(createDraft())
    return clone(Object.fromEntries(fields.map(k=>[k,file[k]])))
  }
  function siteError(g,p,id){
    const name=K.t('Startplatz')+' '+colorNames[id]+' · ',terrain=g.terrain
    if(!terrain.inside(p.x,p.y,151))return name+K.t('zu nah am Kartenrand.')
    if(K.corners(p,5).concat([p]).some(q=>!terrain.land(q.x,q.y)||terrain.wet(q.x,q.y,38)))return name+K.t('das Zentrum braucht festes Land.')
    if(g.homes.some((a,i)=>i!==id&&dist(p,a)<370))return name+K.t('zu nah an einem anderen Dorf.')
    if(g.posts.some(n=>dist(n,p)<210)||g.decor.some(n=>n.type==='crag'&&n.solid&&dist(n,p)<n.w*.35+135))
      return name+K.t('der Bauplatz liegt in einem Felsen oder Handelsposten.')
    for(const u of g.people(id))if(dist(u,p)>295)return name+K.t('die Startgruppe hat keinen Platz.')
    return ''
  }
  function placeItem(g,item){
    const {kind,type,team}=item
    const p=kind==='building'?K.snap(type,item):{x:item.x,y:item.y}
    const spec=kind==='unit'?units[type]:kind==='building'?buildings[type]:null
    const title=spec?.name||K.nodeNames[type],r=spec?.r||(type==='sheep'?12:K.wild(type)?15:Math.round(types[type][0]*(K.goods[type]==='wood'?.16:.39)))
    const body={...p,r}
    const ground=kind==='building'?K.corners(p,spec.tiles).concat([p]):[p]
    check(ground.every(q=>g.terrain.inside(q.x,q.y,14)&&!g.terrain.wet(q.x,q.y,r*.5+7)),title+' '+K.t('braucht freies Land.'))
    const free=o=>kind==='building'?K.edge(body,o)>(o.r||o.w*.35)+4:dist(o,p)>r+(o.r||o.w*.35)+2
    const fits=b=>kind==='building'?!K.overlaps(type,p,b):K.edge(b,p)>r+4
    check(g.structures.every(fits)&&g.nodes.filter(n=>n.amount).every(free)&&g.decor.filter(d=>d.solid).every(free)&&g.units.every(free)&&
      g.posts.every(free)&&g.relics.every(free),title+' '+K.t('passt hier nicht hin. Der Platz ist bereits belegt.'))
    let out
    if(kind==='building')out=g.addBuilding(type,team,p,true)
    if(kind==='unit')out=g.addUnit(type,team,p)
    if(kind==='node'){
      const [w,amount]=types[type]
      out=g.create({kind,type,r,team:-1,w,amount,...p,flip:false})
      if(K.wild(type))Object.assign(out,{den:{...p},alert:0,claimed:false})
      g.nodes.push(out)
    }
    out.designed=true
    return out
  }
  function createScenario(file,seat=0,preview=false){
    const plan=readDraft(file)
    check(Number.isInteger(seat)&&!!plan.homes[seat],K.t('Wähle eine gültige Spielseite.'))
    const {mode,seed,map,difficulty,stocks,startAge,size,fog,goal}=plan
    const homes=plan.homes.map(p=>K.snap('hall',p))
    const modern=/^Kronenfurt (?:[89]\.|10\.)/.test(plan.ruleset)
    const g=new K.Game({mode,seed,map,difficulty,stocks,startAge,size,fog,expanse:plan.ruleset!=='Kronenfurt 3.0',living:plan.ruleset!=='Kronenfurt 3.0',dynasty:modern||['Kronenfurt 6.0','Kronenfurt 5.0'].includes(plan.ruleset),frontier:modern||plan.ruleset==='Kronenfurt 6.0',heritage:modern,shores:plan.shores===true||goal==='ruins',discoveries:false,paint:plan.paint,customStarts:homes,procedural:true,me:seat,humans:[seat],
      victory:Object.hasOwn(K.victoryRules,goal)?goal:'hall'})
    homes.forEach((p,id)=>{const err=siteError(g,p,id);check(!err,err)})
    if(plan.paint.length){
      check(!g.terrain.bridges.some(y=>plan.paint.some(p=>['water','land'].includes(p.type)&&Math.abs(p.y-y)<p.radius*K.ASPECT+37&&Math.abs(p.x-g.terrain.riverX(y))<p.radius+167)),K.t('Halte natürliche Brücken frei.'))
      K.plantLandscape(g,plan.paint)
    }
    if(plan.cleared.length)g.nodes=g.nodes.filter(n=>{
      if(!plan.cleared.some(p=>dist2(n,p)<50**2))return true
      g.byId.delete(n.id);return false
    })
    for(const item of plan.placed)placeItem(g,item)
    g.fauna=g.nodes.filter(n=>K.wild(n.type))
    g.nav=new K.Navigation(g)
    if(goal==='ruins'){
      check(g.settings.victory==='ruins',K.t('Erst in einer neuen Partie verfügbar.'))
      g.placeRuins()
    }
    for(const u of g.units)check(g.nav.free(u.x,u.y,u.team),colorNames[u.team]+' '+K.t('· Eine Einheit steht auf einem Hindernis.'))
    if(goal==='capture'){
      const f=plan.flag
      check(preview&&!f||f&&g.nav.free(f.x,f.y)&&g.terrain.land(f.x,f.y),K.t('Setze das Banner auf frei begehbares Land.'))
    }
    for(const [i,e] of plan.events.entries())if(e.what==='unit'||e.when==='area'){
      check(g.nav.free(e.x,e.y,e.team)&&g.terrain.land(e.x,e.y),K.t('Ereignis')+' '+(i+1)+' '+K.t('braucht einen freien Ort.'))
    }
    if(!preview){
      const coasts=new Map()
      const ports=id=>{
        if(!coasts.has(id))coasts.set(id,K.reachableCoasts(g,id))
        return coasts.get(id)
      }
      // Test a real route, not only straight-line distances on the preview.
      for(const {id} of g.teams){
        const u=g.people(id,'villager')[0],next=(id+1)%homes.length,other=g.home(next)||g.people(next,'villager')[0]
        const byLand=g.terrain.type==='arena'?g.list(next,'gate',true).some(b=>g.nav.route(u,b,109).length):g.nav.route(u,other,other.r+25).length
        check(byLand||g.sea&&[...ports(id)].some(n=>ports(next).has(n)),K.t('Startplatz')+' '+colorNames[id]+' '+K.t('hat keinen Weg zum nächsten Dorf.'))
        if(goal==='capture')check(dist(u,plan.flag)<100||g.nav.route(u,plan.flag,100).length||g.sea&&
          g.harborSites(id,plan.flag).some(p=>ports(id).has(g.lake(g.sea.closest(p)))&&g.nav.route(p.land,plan.flag,100).length),K.phrase('Das Banner ist für {0} nicht erreichbar.',colorNames[id]))
      }
    }
    g.scenario={plan,owner:-1,since:0,fired:plan.events.map(()=>0),baseline:plan.events.map(()=>0),done:plan.events.map(()=>0)}
    if(g.fog)g.vision=new K.Vision(g)
    return g
  }
  function settlement(g,id){
    return [Math.min(2,g.list(id,'house',true).length),Number(g.has(id,'lumber')),Number(g.has(id,'mill')),
      Math.min(8,g.people(id,'villager').length+g.list(id).reduce((n,b)=>n+(b.garrison||[]).filter(u=>u.type==='villager').length,0))]
  }
  Object.assign(K.Game.prototype,{
    scenePlan(id){
      const {plan}=this.scenario
      if(plan.goal==='capture'&&this.clock>55){
        const available=this.army(id).filter(u=>u.job==='idle'&&!u.raiding&&dist2(u,plan.flag)>80**2&&u.type!=='healer')
        if(available.length)this.moveGroup(available.slice(0,4),plan.flag,true)
      }
    },
    sceneStep(){
      K.runEvents(this)
      if(this.result)return
      const s=this.scenario,{goal,flag}=s.plan
      if(goal==='capture'){
        const claim=this.units.filter(u=>u.hp>0&&!K.sailing(u)&&dist2(u,flag)<=105**2).map(u=>u.team)
        const team=claim.length&&claim.every(id=>this.allied(id,claim[0]))?Math.min(...claim):-1
        if(team!==s.owner){
          if(team<0||s.owner<0||!this.allied(team,s.owner))s.since=this.tick
          s.owner=team
          if(team>=0)this.notice(K.msg('{0} hält das Banner.',this.realm(team)),'flag',flag)
        }
        if(team>=0&&(this.tick-s.since)*STEP>=45)this.finish(team,'capture')
      }else if(this.tick%10===0&&(goal==='economy'||goal==='commerce')){
        for(const t of this.teams)if(!t.out&&(goal==='economy'?settlement(this,t.id).reduce((n,v)=>n+v,0)===12:t.stats.traded>=350)){
          this.finish(t.id,goal);break
        }
      }
    },
    sceneStatus(){
      const s=this.scenario
      if(!s)return
      const {plan}=s,id=this.me,t=this.teams[id],goal=plan.goal,text=goals[goal].desc
      const pending=plan.events?.findIndex((e,i)=>e.team===id&&e.what==='task'&&s.fired[i]&&!s.done[i])
      if(pending>=0){
        const e=plan.events[pending]
        return {icon:'flag',text:e.text||K.eventSummary(e),short:K.t('Zusatzauftrag · 100 Gold')+'\n'+K.buildings[e.building].name+' '+Math.max(0,this.list(id,e.building,true).length-s.baseline[pending])+'/'+e.amount}
      }
      if(goal==='capture')return {icon:'flag',text,short:s.owner<0?K.t('Banner halten · 45 s'):this.realm(s.owner)+' · '+Math.ceil(45-(this.tick-s.since)*STEP)+' s'}
      if(goal==='economy'){
        const [houses,lumber,mill,workers]=settlement(this,id)
        return {icon:'house',text,short:K.t('Häuser')+' '+houses+K.t('/2 · Siedler')+' '+workers+K.t('/8\nHolzhütte')+' '+(lumber?'✓':'–')+'  '+K.t('Mühle')+' '+(mill?'✓':'–')}
      }
      if(goal==='commerce')return {icon:'trader',text,short:K.t('Handel ·')+' '+t.stats.traded+' '+K.t('/ 350 Gold')}
    }
  })
  Object.assign(K,{createDraft,readDraft,createScenario,sceneObjects:objects,sceneGoals:goals,settlement})
})(globalThis.KF)
