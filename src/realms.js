'use strict'
// Empire-wide rules. World coordinates, colours and cultures are independent.
;((K)=>{
  const {dist2,distance,buildings,units}=K
  const economies={food:'harvest',wood:'sawmill',gold:'shaft',stone:'quarry'}
  const nations=[
    {name:'Falkenau',good:'food',focus:'Ackerbau',special:'border',penalty:'archer',bonus:'sight',team:'Späher sehen 55 Schritte weiter.'},
    {name:'Rothenfels',good:'stone',focus:'Steinmetze',special:'warden',penalty:'trader',bonus:'build',team:'Siedler bauen 8 % schneller.'},
    {name:'Tannberg',good:'wood',focus:'Forstwirtschaft',special:'woodland',penalty:'knight',bonus:'carry',team:'Siedler tragen zwei Rohstoffe mehr.'},
    {name:'Veilburg',good:'gold',focus:'Bergbau',special:'rider',penalty:'guard',bonus:'trade',team:'Handelsreisen bringen 8 % mehr Gold.'}
  ]
  for(const n of nations)n.desc=K.names[n.good]+' wird 18 % schneller gesammelt. '+units[n.penalty].plural+' kosten 15 % mehr.'
  const victoryRules={
    hall:{name:'Schneller Sieg',desc:'Zerstöre das ursprüngliche Dorfzentrum jedes Gegners.'},
    relics:{name:'Klostersieg',desc:'Bewahrt alle Reliquien während der gewählten Frist gemeinsam in euren Klöstern oder erobert die gegnerischen Reiche.'},
    wonder:{name:'Weltwunder',desc:'Errichtet in der letzten Epoche den Sternenpalast und schützt ihn während der gewählten Frist. Eroberung bleibt möglich.'},
    regicide:{name:'Königsmord',desc:'Schütze deinen König. Der letzte König oder das letzte Bündnis mit überlebenden Königen gewinnt.'},
    standard:{name:'Drei Wege zum Sieg',desc:'Gewinne durch Eroberung, alle Reliquien oder den Sternenpalast. Die Haltezeiten wählst du unter «Details».'},
    ruins:{name:'Drei Ruinen',desc:'Nehmt nach der Friedenszeit alle drei Ruinen mit Landeinheiten ein. Sie bleiben in eurem Besitz. Hält euer Bündnis alle drei fünf Minuten lang, gewinnt ihr. Ein umkämpfter oder verlorener Ort setzt die Frist zurück.'},
    hill:{name:'König des Hügels',desc:'Besetze den Sonnenhügel zwei Minuten allein oder mit Verbündeten. Verlässt dein Team den Kreis oder kommt ein Gegner hinzu, beginnt die Frist von vorn.'},
    single:{name:'Die letzte Reliquie',desc:'Verwahre die einzige Reliquie für die gewählte Frist in einem Kloster deines Bündnisses.'},
    rush:{name:'Wunderlauf',desc:'Wer den ersten Sternenpalast fertigstellt, gewinnt sofort.'},
    defend:{name:'Palastwache',desc:'Blau und seine Verbündeten schützen den Palast ab Ende der Friedenszeit. Alle anderen Reiche versuchen, ihn vor Ablauf der Frist zu zerstören.'},
    time:{name:'Punktesieg',desc:'Am Ende gewinnt das Bündnis mit den meisten Punkten aus Wirtschaft, Forschung und Truppen. Die Uhr beginnt nach der Friedenszeit.'},
    trade:{name:'Handelssieg',desc:'Bringe als erstes Reich 3’000 Handelsgold per Karren oder Schiff nach Hause. Dein Bündnis gewinnt mit dir. Verkäufe, Geschenke und Bergbau zählen dabei nicht.'},
    conquest:{name:'Eroberung',desc:'Besiege alle gegnerischen Einheiten und Produktionsgebäude. Einzelne Häuser, Türme und Mauern zählen nicht.'}
  }
  const opening={
    lean:{name:'Knapp',resources:{food:60,wood:50,gold:0,stone:0}},
    normal:{name:'Normal',resources:{food:130,wood:125,gold:0,stone:0}},
    rich:{name:'Reich',resources:{food:900,wood:900,gold:600,stone:450}}
  }
  const validSides=(sides,n)=>Array.isArray(sides)&&sides.length===n&&
    sides.every(v=>Number.isInteger(v)&&v>=0&&v<8)&&new Set(sides).size>=2
  const setupOptions=(input,mode,legacy=false,restoring=false)=>{
    const defaults=K.modes[mode].sides
    const age=K.clamp(Number.isInteger(input.startAge)?input.startAge:1,input.advanced&&(!restoring||input.dynasty)?2:1,input.maxAge===4?4:5)
    const frontier=restoring?input.frontier===true:!legacy&&input.living!==false&&input.dynasty!==false&&input.frontier!==false
    const reigns=frontier&&(restoring?input.reigns===true:input.heritage!==false&&input.marches!==false&&input.reigns!==false)
    const shores=reigns&&(restoring?input.shores===true:input.shores!==false)
    const bankWalls=shores&&(restoring?input.bankWalls===true:input.bankWalls!==false)
    const strategy=bankWalls&&(restoring?input.strategy===true:input.strategy!==false)
    const commanders=strategy&&(restoring?input.commanders===true:input.commanders!==false)
    const procedural=!!input.procedural||frontier&&['vast','giant'].includes(input.size)||input.size==='small'||input.size==='medium'||defaults.length>4
    // Old snapshots and their replay checkpoints retain their original geometry,
    // shelter rules and job scheduling. New matches always record their rules.
    const village=!restoring||Object.hasOwn(input,'housing')
    return {
      ...(village?{housing:[5,15,25].includes(input.housing)?input.housing:5,expanse:procedural&&input.expanse!==false}:{}),
      ...((restoring?input.living===true:!legacy&&input.living!==false)?K.valleyOptions(input,defaults.length):{}),
      ...((restoring?input.dynasty===true:!legacy&&input.living!==false&&input.dynasty!==false)?K.dynastyOptions(input,defaults.length):{}),
      ...(frontier?K.frontierOptions(input):{}),
      ...(frontier&&!restoring&&input.marches!==false&&!Object.hasOwn(K.climates,input.weather)?{weather:'clear'}:{}),
      ...(frontier&&(restoring?input.heritage===true:input.heritage!==false)?{heritage:true}:{}),
      ...(frontier&&(restoring?input.marches===true:input.heritage!==false&&input.marches!==false)?{marches:true}:{}),
      ...(reigns?{reigns:true,relicMode:K.relicRule(input)}:{}),
      ...(commanders&&input.captains!==false&&(!restoring||input.edition>=101)&&[3,5,7].includes(input.relicTotal)?
        {relicTotal:input.relicTotal}:{}),
      ...(shores?{shores:true}:{}),
      ...(bankWalls?{bankWalls:true}:{}),
      ...(strategy?{strategy:true}:{}),
      ...(commanders?{commanders:true}:{}),
      ...(commanders&&(restoring?input.captains===true:input.captains!==false)?{captains:true}:{}),
      ...(commanders&&input.captains!==false&&(!restoring||input.edition)?{edition:restoring?input.edition:K.edition}:{}),
      ...(commanders&&input.captains!==false&&input.shared===true&&(!restoring||input.edition>=100)?{shared:true}:{}),
      victory:Object.hasOwn(victoryRules,input.victory)&&(input.victory!=='ruins'||commanders&&input.captains!==false)?input.victory:'hall',
      size:(frontier?Object.hasOwn(K.sizes,input.size):['small','medium','large'].includes(input.size))?input.size:'large',
      procedural,
      civilizations:defaults.map((_,i)=>legacy||input.civilizations?.[i]===-1?-1:Number.isInteger(input.civilizations?.[i])&&nations[input.civilizations[i]]?input.civilizations[i]:i%(restoring&&!input.dynasty?4:nations.length)),
      open:!!input.open,
      limit:[50,80,120,200,300,500].includes(input.limit)?input.limit:80,
      startAge:age,
      stocks:Object.hasOwn(opening,input.stocks)?input.stocks:'normal',
      advances:Object.fromEntries([2,3,4,5].filter(i=>i<=age).map(i=>[i,input.advances?.[i]===1?1:0])),
      sides:validSides(input.sides,defaults.length)?input.sides.slice():defaults.slice()
    }
  }
  Object.assign(K.Game.prototype,{
    nation(id=this.me){return nations[this.settings.civilizations[id]]},
    realm(id=this.me){
      const name=this.nation(id)?.name||K.houses[id]
      return this.settings.civilizations.filter(n=>n===this.settings.civilizations[id]&&n>=0).length>1?name+' · '+K.colorNames[id]:name
    },
    teamPerk(id,perk){
      return this.teams.some(t=>!t.out&&this.allied(id,t.id)&&this.nation(t.id)?.bonus===perk)
    },
    gathering(id,key){
      const t=this.teams[id]
      return (t.learned.includes(economies[key])?1.25:1)*(this.nation(id)?.good===key?1.18:1)*
        this.yieldFactor(id,key)*(1+.06*(t.age-1))*(t.choices[2]===0?1.15:1)
    },
    adjustPrice(spec,type,id){
      if(type===this.nation(id)?.penalty)return {...spec,cost:Object.fromEntries(Object.entries(spec.cost).map(([k,v])=>[k,Math.ceil(v*1.15)]))}
      return spec
    },
    upgradeHall(id=this.me,selected){
      const halls=this.list(id,'hall',true)
      return halls.find(b=>b.queue.some(q=>q.type==='age'))||
        halls.find(b=>b.id===selected?.id)||halls.find(b=>!b.queue.length)||this.home(id)
    },
    position(id=this.me){
      const t=this.teams[id]
      if(!t||t.out)return
      return this.home(id)||this.list(id).find(b=>buildings[b.type].train)||this.people(id,'villager')[0]||this.people(id)[0]
    },
    // A displaced village can rebuild its last centre without an impossible
    // deposit prerequisite. A second one always costs the normal full price.
    resettling(id){
      return (this.teams[id].founding||this.settings.victory!=='hall')&&!this.list(id,'hall').length
    },
    buildSpec(id,type){
      const spec=this.settings.heritage?K.currentBuildings[type]:buildings[type]
      if(type==='wonder')return {...spec,age:this.maxAge}
      return type==='hall'&&this.resettling(id)?{...spec,age:1,cost:{},desc:this.teams[id].founding?K.t('Gründe dein erstes Dorfzentrum kostenlos.'):K.t('Wiederaufbau ohne Kosten. Ein Siedler muss die Baustelle vollenden.')}:spec
    },
    refreshCapital(id){
      const t=this.teams[id]
      if(t.out||this.get(t.home)?.hp>0)return
      const b=this.list(id,'hall',true)[0]
      t.home=b?.id||0
      if(b)this.tell(id,K.t('Neues Hauptdorf eingerichtet. Klicke hier, um es zu sehen.'),'hall',b)
      else if(!this.list(id,'hall').length&&this.people(id,'villager').length)
        this.tell(id,K.t('Zentrum verloren. Ein Siedler kann es kostenlos wieder aufbauen.'),'hall',this.position(id))
    },
    hasProduction(id){
      return this.structures.some(b=>b.team===id&&b.hp>0&&(b.garrison?.length||b.done&&buildings[b.type].train))
    },
    checkRealms(){
      for(const t of this.teams){
        if(t.out)continue
        const id=t.id
        if(this.settings.victory==='regicide'){
          if(!this.crown(id))this.eliminate(id)
          else if(t.home&&!(this.get(t.home)?.hp>0))this.refreshCapital(id)
          continue
        }
        if(this.settings.victory==='hall'&&!t.founding){
          if(!(this.get(t.home)?.hp>0))this.eliminate(id)
          continue
        }
        if(t.home&&!(this.get(t.home)?.hp>0))this.refreshCapital(id)
        if(!this.hasProduction(id)&&!this.units.some(u=>u.team===id&&u.hp>0))this.eliminate(id)
      }
    },
    returnFromShelter(u){
      const prev=u.previousJob||{}
      delete u.previousJob;delete u.alarm;delete u.inside
      this.setJob(u,'idle')
      if(prev.after)u.after=prev.after
      if(u.type==='villager'){
        const target=this.get(prev.target)
        if(prev.job==='deliver'&&u.carry)this.setJob(u,'deliver',prev.target)
        else if(prev.job==='care'&&this.settings.frontier&&prev.order)this.scheduleCare(u,prev.order)
        else if(prev.job==='gather'&&this.harvest(u,target))u.timer=prev.timer||0
        else if(prev.job==='build'&&prev.buildArea){
          this.setJob(u,'build',prev.target)
          u.buildArea=prev.buildArea
          if(prev.buildReturn)u.buildReturn=prev.buildReturn
          u.sites=prev.sites||[]
          if(!target||target.hp<=0||target.team!==u.team||target.done)this.nextSite(u,target)
        }else if(prev.job==='build'&&prev.buildReturn){
          u.buildReturn=prev.buildReturn
          if(target?.hp>0&&!target.done){this.construct(u,target);u.sites=prev.sites||[]}
          else{u.sites=prev.sites||[];this.nextSite(u)}
        }else if(prev.job==='repair'&&prev.buildReturn){
          u.buildReturn=prev.buildReturn
          if(target?.hp>0&&target.team===u.team&&(target.kind==='building'||this.mechanic(target,u.team))){
            this.construct(u,target)
          }else this.nextSite(u)
        }else if(['build','repair'].includes(prev.job)&&target?.hp>0&&!target.done){
          this.construct(u,target);u.sites=prev.sites||[]
        }else if(prev.job==='repair'&&target?.hp>0)this.construct(u,target)
        else if(['walk','march'].includes(prev.job)&&prev.order)this.send(u,prev.order,prev.job==='march')
        else if(!['idle','inside'].includes(prev.job))this.setJob(u,u.carry?'deliver':'auto')
      }
      if(u.type==='fishing'&&prev.job==='fish')this.goFishing(u,this.get(prev.target))||this.goFishing(u)
      if(prev.guard)u.guard=true
    },
    ringBell(id){
      const t=this.teams[id],refuges=this.list(id,null,true).filter(b=>b.type!=='dock'&&buildings[b.type].shelter)
      if(t.alarm){
        t.alarm=false
        for(const u of this.people(id,'villager'))if(u.alarm&&u.job==='shelter')this.returnFromShelter(u)
        for(const b of refuges)if(b.garrison?.some(u=>u.alarm))this.leave(b,true)
        this.tell(id,K.t('Entwarnung. Die Siedler nehmen ihre Arbeit wieder auf.'),'hall',this.home(id))
        this.event('bell',this.home(id),{to:id,clear:true})
        this.begin();return {clear:true}
      }
      const workers=this.people(id,'villager').filter(u=>u.job!=='shelter')
      const free=new Map(refuges.map(b=>[b,this.shelterSpace(b)]))
      const options=[]
      for(const u of workers)for(const b of refuges)if(free.get(b))options.push({u,b,d:dist2(u,b)})
      let saved=0
      for(const {u,b} of options.sort((a,b)=>a.d-b.d)){
        if(!free.get(b)||u.job==='shelter')continue
        if(distance(u,b)>b.r+21&&!this.nav.route(u,b,b.r+21).length)continue
        if(this.shelter([u],b))continue
        u.alarm=true;saved++;free.set(b,free.get(b)-1)
      }
      const exposed=workers.length-saved
      t.alarm=saved>0
      this.tell(id,exposed?
        K.msg('Dorfglocke · {0} suchen Zuflucht. {1} ohne Schutz.',saved,exposed):
        K.msg('Dorfglocke · {0} suchen Zuflucht. Alle sind versorgt.',saved),'tower',this.home(id))
      this.event('bell',this.home(id),{to:id,clear:false})
      this.begin();return {saved,exposed}
    }
  })
  Object.assign(K,{nations,economies,victoryRules,setupOptions,opening,validSides})
})(globalThis.KF)
