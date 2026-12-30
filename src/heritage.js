'use strict'
// A match records the building rules it started with. Loading a pre-8
// snapshot or replay never changes its queue, housing or construction rate.
;((K)=>{
  K.homeSize=[0,5,6,8,9,10]
  const duration={
    farm:9,house:11,lumber:15,mine:17,mill:21,pasture:19,range:26,
    barracks:31,stable:35,forge:32,market:29,workshop:44,dock:39,
    tower:38,chapel:48,university:69,hall:78,castle:165,wonder:600,
    palisade:2.5,woodGate:8,wall:4,gate:14
  }
  K.currentBuildings=Object.fromEntries(Object.entries(K.buildings).map(([type,b])=>
    [type,{...b,time:duration[type]??b.time}]))
  Object.assign(K.currentBuildings.house,{
    research:[],desc:'Wächst mit dem Zeitalter. Ein fertiges Haus bietet von der Siedlerzeit bis zur Reichszeit 5, 6, 8, 9 und 10 Plätze.'
  })
  K.currentBuildings.mill.desc='Siedler liefern hier Nahrung ab. Die Mühle bestellt leere Äcker automatisch für je 45 Holz, sobald Holz bereitliegt.'
  for(const type of ['wonder','castle']){
    const b=K.currentBuildings[type]
    b.desc+=' Jeder weitere Siedler hilft mit halber Bauleistung.'
  }
  // Keep art selection deterministic in the simulation. Fog memories store
  // the last visible key and never inspect a rival's current age or nation.
  const title=s=>s[0].toUpperCase()+s.slice(1)
  const early=new Set(['lumber','mine','barracks'])
  const timber=new Set(['tower','stable','range','market','forge'])
  const trades=new Set(['lumber','mine','forge'])
  const cultures=['house','hall','castle','chapel','market']
  const landmarks=new Set(['university','workshop','tower','wonder'])
  K.landmark=(type,age,n)=>{
    if(!landmarks.has(type)||type==='tower'&&age<=2)return
    return 'era'+(n>=8&&n<=10?n:0)+title(type)
  }
  K.eraBuilding=(type,age,n,o,legacyMemory=false)=>{
    if(type==='woodGate')return o?.locked?'eraWoodLocked':o?.open?'eraWoodArch':'eraWoodDoors'
    if(type==='gate')return o?.locked?'eraStoneLocked':o?.open?'eraStoneArch':'eraStoneDoors'
    if(n>=8&&(cultures.includes(type)&&!(type==='market'&&age<2)
        ||n===8&&type==='range'||n===9&&type==='barracks'&&age>=2||n===10&&type==='stable')){
      return 'era'+n+title(type)+(['hall','house'].includes(type)?age:'')
    }
    if(type==='barracks'&&age>=3)return (n===8||n===10?'era'+n:'era')+'Barracks'+age
    if(type==='farm')return 'cropFull'
    // Version 8 wrote house variants to the fog archive. Only the old
    // checksum format needs these keys. The visible village is uniform.
    if(type==='house'&&legacyMemory){
      const style=o?.style??o?.id??0
      if(age===1)return ['eraHouse1','eraHouse1B','eraHouse1C'][style%3]
      if(age===2)return style%2?'eraHouse2B':'eraHouse2'
      if(n>=0&&n<8&&style%4===2)return 'estate'+n
      if(n>=0&&n<8&&style%4===1)return 'era8House'+age
    }
    if(type==='house')return 'eraHouse'+age
    if(type==='mill'||type==='hall')return 'era'+title(type)+age
    if(type==='chapel'||type==='castle')return 'era'+title(type)+Math.max(3,age)
    if(early.has(type)&&age<=2)return 'era'+title(type)+age
    if(timber.has(type)&&age<=2)return 'era'+title(type)+2
    if(trades.has(type)&&age>=3)return 'era'+title(type)+4
    if(['tower','range','stable'].includes(type)&&age>=4)return 'era'+title(type)+5
    if(type==='dock'&&age===1)return 'eraDock1'
  }
  K.eraSoldier=(type,age,rank)=>{
    if(type==='guard'){
      if(rank>=4||rank>=3&&age===5)return 'imperialguard'
      if(rank>=3||rank>=2&&age>=4)return 'royalguard'
      if(rank>=2)return 'veteran'
      if(rank||age>=3)return 'mailguard'
      return age===1?'levy':'leather'
    }
    if(type==='scout')return age<3?'trailrider':'pathrider'
    if(type==='archer'){
      if(rank>=2)return 'chiefbow'
      if(!rank&&age<3)return 'fieldbow'
    }
    if(['elephant','yeoman','repeater'].includes(type))return type+(rank?'Elite':'')
  }
  Object.assign(K.Game.prototype,{
    // Count builders at work, never helpers who are still crossing the map.
    // Everyone on a large job receives the same share in this tick.
    sitePace(b){
      const pace=this.buildPace(b.team)
      if(!this.settings.heritage||!['castle','wonder'].includes(b.type))return pace
      if(this.crewTick!==this.tick){
        this.crewTick=this.tick
        const counts=this.crews=new Map()
        for(const u of this.units)if(u.job==='build'&&u.hp>0){
          const site=this.get(u.target)
          if(site?.kind==='building'&&!site.done&&K.edge(site,u)<=21)
            counts.set(site.id,(counts.get(site.id)||0)+1)
        }
      }
      const n=this.crews.get(b.id)||1
      return pace*(n+1)/(2*n)
    }
  })
})(globalThis.KF)
