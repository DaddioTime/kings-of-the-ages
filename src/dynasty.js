'use strict'
// Kronenfurt 5. Rules are attached to a match, never to a browser setting.
// A pre-5 save retains the original tech prerequisites and simulation.
;((K)=>{
  const {buildings:B,units:U,techs:T,nations:N}=K
  const defaults={autoPace:false,equalStart:false,fullTree:false,decay:false,hiddenNations:false,advanced:false,timeLimit:60}
  const dynastyOptions=(v,count)=>({
    dynasty:true, ...Object.fromEntries(Object.keys(defaults).map(key=>[key,key==='timeLimit'?
      ([15,30,45,60,90,120].includes(v[key])?v[key]:60):v[key]===true])),
    eraPace:[.3,.4,.5,.5,.5].map((base,i)=>K.speeds.includes(v.eraPace?.[i])?v.eraPace[i]:base),
    handicap:Array.from({length:count},(_,i)=>[75,90,100,110,125,150,200].includes(v.handicap?.[i])?v.handicap[i]:100)
  })
  K.eraRate=(settings,age,manual)=>settings.autoPace&&settings.eraPace?.[age-1]||manual||K.normalSpeed
  function register(site,key,name,age,cost,desc,needs='',extra={}){
    if(T[key]||U[key]||B[key])throw Error(K.t('Doppelter Schlüssel')+' '+key)
    T[key]={name,icon:'study'+key[0].toUpperCase()+key.slice(1),age,cost,needs,desc,site,time:12+age*3,dynasty:true,...extra}
    ;(B[site].research??=[]).push(key)
  }
  const rank=(site,key,line,age,name,plural,cost,bonus,needs='',extra={})=>{
    const stat={hp:K.t('Leben'),attack:K.t('Angriff'),range:K.t('Reichweite'),armor:K.t('Rüstung'),pierce:K.t('Fernschutz'),speed:K.t('Tempo'),heal:K.t('Heilung')}
    register(site,key,name,age,cost,Object.entries(bonus).map(([k,n])=>'+'+n+' '+stat[k]).join(' · ')+' '+K.t('für alle')+' '+U[line].plural+'.',needs,{line,plural,bonus,...extra})
  }
  rank('barracks','pikes','spear',3,'Pikenier','Pikeniere',{food:115,wood:75},{hp:20,attack:4,armor:1})
  rank('barracks','sentinels','spear',4,'Hellebardier','Hellebardiere',{food:195,wood:160},{hp:26,attack:4,pierce:1},'pikes')
  rank('barracks','captains','guard',4,'Hauptmann','Hauptleute',{food:200,gold:135},{hp:24,attack:3,armor:1},'veterans')
  rank('range','marksmen','skirm',3,'Eliteplänkler','Eliteplänkler',{food:90,wood:115},{hp:20,attack:3,range:20,pierce:2})
  rank('range','eagles','archer',5,'Adlerauge','Adleraugen',{wood:295,gold:225},{hp:17,attack:4,range:18},'rangers')
  rank('stable','coursers','scout',4,'Husar','Husaren',{food:260,gold:135},{hp:37,attack:5,speed:10},'riders')
  rank('stable','cavalier','knight',3,'Kavalier','Kavaliere',{food:165,gold:135},{hp:29,attack:3,pierce:1})
  rank('chapel','abbot','healer',5,'Abt','Äbte',{food:180,gold:235},{hp:23,heal:6,range:20},'medicine')
  rank('barracks','watchmen','spear',5,'Bannerwache','Bannerwachen',{food:240,wood:135,gold:105},{hp:19,attack:3,pierce:1},'sentinels')
  rank('range','falcons','skirm',4,'Falkner','Falkner',{food:155,wood:125},{attack:2,armor:1,hp:15},'marksmen')
  rank('range','skyguard','skirm',5,'Himmelswache','Himmelswachen',{wood:185,food:210,gold:85},{range:23,attack:2,pierce:1},'falcons')
  rank('stable','outriders','scout',5,'Kronenbote','Kronenboten',{food:270,gold:165},{hp:24,attack:3,armor:2},'coursers')
  rank('stable','royalRiders','knight',5,'Kronreiter','Kronreiter',{food:310,gold:275},{hp:32,attack:4,pierce:1},'paladin')
  T.imperials.successor='captains'
  T.paladin.successor='cavalier'
  register('hall','barrow','Schubkarre',3,{food:145,wood:95},'Siedler tragen 8 mehr und laufen 8 % schneller.','basket')
  register('hall','handcart','Handwagen',4,{food:240,wood:155},'Siedler tragen weitere 8 und laufen insgesamt 16 % schneller.','barrow')
  register('hall','watch','Stadtwache',2,{food:85},'Fertige Gebäude sehen 55 Schritte weiter.')
  register('hall','patrols','Stadtpatrouille',3,{food:145,gold:60},'Fertige Gebäude sehen insgesamt 110 Schritte weiter.','watch')
  register('mill','furrows','Tiefpflug',2,{food:80,wood:70},'Bei Bau oder neuer Saat liefert jeder Acker 150 Nahrung mehr.')
  register('mill','irrigation','Bewässerung',3,{food:145,wood:135},'Jede neue Saat ergibt weitere 200 Nahrung.','furrows')
  register('mill','terraces','Terrassenbau',4,{food:235,wood:190},'Neue Saat ergibt weitere 250 Nahrung.','irrigation')
  register('lumber','forest','Forstpflege',3,{food:140,wood:75},'Holzertrag pro Arbeitszeit +15 %. Pro vier Holz verbrauchen die Arbeiter nur drei Holz aus dem Wald.','sawmill')
  register('lumber','watermill','Wassersäge',4,{food:225,wood:115},'Holzertrag pro Arbeitszeit weitere +15 %. Holzfäller tragen acht Holz mehr.','forest')
  register('mine','winch','Förderwinde',3,{food:125,wood:90},'Goldertrag pro Arbeitszeit +20 %.','shaft')
  register('mine','gallery','Tiefstollen',4,{food:225,wood:125},'Goldertrag pro Arbeitszeit weitere +15 %.','winch')
  register('mine','crane','Steinkran',3,{food:110,wood:85},'Steinertrag pro Arbeitszeit +20 %.','quarry')
  register('mine','marble','Marmorbruch',4,{food:205,wood:125},'Steinertrag pro Arbeitszeit weitere +15 %.','crane')
  // Advancing along each branch reveals its next research in the same slot.
  const trees=[
    ['Flusstal', 'sentinels gallery coursers'],
    ['Steinmark', 'eagles terraces marksmen'],
    ['Waldland', 'paladin marble captains'],
    ['Kronland', 'sentinels watermill abbot'],
    ['Seeküste', 'paladin sentinels eagles'],
    ['Hochweide', 'marksmen marble abbot'],
    ['Hansestädte','captains terraces coursers'],
    ['Gärten','eagles gallery paladin'],
    ['Englisches Fachwerk','paladin marble coursers'],
    ['Höfe am Yangtse','paladin abbot terraces'],
    ['Bengalische Terrakotta','eagles captains gallery']
  ]
  function initTrees(){
    N.forEach((n,i)=>{n.style=trees[i][0];n.blocked=trees[i][1].split(' ')})
  }
  const chain=(key,g)=>g.settings.dynasty&&T[key]?.successor||T[key]?.needs||''
  const branches={food:[],gold:['winch','gallery'],stone:['crane','marble'],wood:['forest','watermill']}
  Object.assign(K.Game.prototype,{
    researchSpec(key){
      const tech=T[key]
      if(!tech||!this.settings.dynasty)return tech
      if(tech.successor)return {...tech,needs:tech.successor}
      if(tech.renewed)return {...tech,...tech.renewed}
      return tech
    },
    restricted(id,key){
      if(key==='heated'&&!this.sea)return K.t('Benötigt eine Karte mit schiffbarem Wasser.')
      if(key==='treasury'&&this.settings.relicMode==='off')return K.t('In dieser Partie gibt es keine Reliquien.')
      const n=this.nation(id),v=T[key]||B[key]||U[key]
      if(!v)return ''
      if(v.edition&&!(this.settings.edition>=v.edition))return K.t('Erst in einer neuen Partie verfügbar.')
      if((v.heritage||v.nation>=8)&&!this.settings.heritage)return K.t('Erst in einer neuen Partie verfügbar.')
      if(v.dynasty&&!this.settings.dynasty)return K.t('Erst in einer neuen Partie verfügbar.')
      if(v.nation!=null&&N[v.nation]!==n&&!this.allySpecial(id,key))return K.reason('Exklusiv für {0}.',N[v.nation].name)
      if(!this.settings.dynasty||this.settings.fullTree||!n)return ''
      if(v.peoples&&!v.peoples.includes(N.indexOf(n)))return K.reason('Gehört zu {0}.',K.list(v.peoples.map(i=>N[i].name)))
      for(let k=key;k;k=chain(k,this)){
        if(n.blocked.includes(k))return K.reason('{0} verfügt nicht über {1}.',n.name,(T[k]||U[k]).name)
      }
      return ''
    },
    studies(b,showAll=false,lines=false){
      if(this.settings.heritage&&b.type==='house')return []
      const v=this.settings.dynasty,seen=new Set(),list=[]
      const site=(B[b.type].research||[]).filter(k=>(v||!T[k].dynasty)&&T[k].age<=this.maxAge&&!this.restricted(b.team,k))
      if(v){
        for(const [k,after] of [['cavalier','paladin'],['captains','imperials']]){
          if(site.includes(k)&&site.includes(after))site.splice(site.indexOf(after),0,...site.splice(site.indexOf(k),1))
        }
      }
      for(const k of site){
        const spec=T[k]
        let slot=spec.line||k
        if(!spec.line)for(let p=spec.needs;p&&T[p];p=T[p].needs)slot=p
        if(lines){
          const existing=list.find(o=>o.slot===slot)
          if(existing)existing.stages.push(k)
          else list.push({k,slot,stages:[k]})
          continue
        }
        if(seen.has(slot)||!showAll&&this.learned(b.team,k)&&(spec.line||v))continue
        seen.add(slot)
        list.push({k,slot})
      }
      return list
    },
    yieldFactor(id,key){
      if(!this.settings.dynasty)return 1
      const list=branches[key]||[],has=k=>this.learned(id,k)
      let factor=this.settings.handicap[id]/100*(has('canals')?1.12:1)
      if(list.length&&has(list[0]))factor*=key==='wood'?1.15:1.2
      if(list.length&&has(list[1]))factor*=1.15
      if(key==='wood'&&has('grant2'))factor*=1.24
      if(key==='stone'&&has('grant1'))factor*=1.25
      return factor
    },
    carryLimit(id,key=''){
      return (key==='wood'&&this.learned(id,'watermill')?8:0)+(this.learned(id,'basket')?28:20)+(this.teamPerk(id,'carry')?2:0)+
        (this.learned(id,'barrow')?8:0)+(this.learned(id,'handcart')?8:0)
    },
    cropYield(id){
      return K.crop+(this.learned(id,'grant10')?240:0)+(this.teamPerk(id,'sowing')?60:0)+(this.learned(id,'charter0')?230:0)+(this.learned(id,'furrows')?150:0)+(this.learned(id,'irrigation')?200:0)+(this.learned(id,'terraces')?250:0)
    },
    watchBonus(id){return (this.learned(id,'observatory')?80:0)+(this.learned(id,'watch')?55:0)+(this.learned(id,'patrols')?55:0)},
    paceFactor(u){
      const a=this.teams[u.team]?.learned
      if(!a||!U[u.type])return 1
      if(u.type==='villager')return a.includes('handcart')?1.16:a.includes('barrow')?1.08:1
      if(u.type==='healer'&&a.includes('travellers'))return 1.22
      if(K.riders.has(u.type))return (a.includes('stud')?1.10:1)*(u.type==='scout'&&a.includes('coursers')?1+10/U.scout.speed:1)
      return this.folkSpeed(u)*(U[u.type].ship&&a.includes('sails')?1.15:1)
    },
    evolvedStats(o,base,stats){
      stats.pierce=stats.armor+(base.pierce||0)
      if(!B[o.type])stats.speed=Math.round(U[o.type].speed*this.paceFactor(o))
      return this.collegeBonus(o,base,this.folkBonus(o,base,stats))
    }
  })
  initTrees()
  Object.assign(K,{study:register,rank,dynastyOptions,initTrees})
})(globalThis.KF)
