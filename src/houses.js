'use strict'
// The communities. Identity is tied to the player, never to the paint colour.
;((K)=>{
  const {nations:N,buildings:B,units:U,dist2}=K
  N.push(
    {name:'Seeweiler',good:'wood',focus:'Schifffahrt',special:'harborGuard',penalty:'knight',bonus:'nets',team:'Fischer arbeiten 12 % schneller.'},
    {name:'Lilienfels',good:'stone',focus:'Hochweiden',special:'mountain',penalty:'archer',bonus:'herd',team:'Hirten arbeiten 12 % schneller.'},
    {name:'Goldhain',good:'gold',focus:'Karawanen',special:'envoy',penalty:'spear',bonus:'roads',team:'Handelskarren fahren 10 % schneller.'},
    {name:'Sonnenau',good:'food',focus:'Obstgärten',special:'nomarch',penalty:'scout',bonus:'sowing',team:'Jede neue Saat enthält 60 zusätzliche Nahrung.'},
    {name:'Briten',good:'wood',focus:'Langbogenschützen',special:'yeoman',penalty:'knight',bonus:'herd',team:'Hirten arbeiten 12 % schneller.'},
    {name:'Chinesen',good:'stone',focus:'Handwerk',special:'repeater',penalty:'scout',bonus:'build',team:'Siedler bauen 8 % schneller.'},
    {name:'Bengalen',good:'food',focus:'Elefanten',special:'elephant',penalty:'skirm',bonus:'sowing',team:'Jede neue Saat enthält 60 zusätzliche Nahrung.'})
  const guilds=[
    ['Kornspeicher','food','gold',.05,'Bringt 1 Gold für je 20 Nahrung.'],
    ['Bauhütte','stone','wood',.20,'Bringt 4 Holz für je 20 Stein.'],
    ['Harzhof','wood','gold',.07,'Bringt 7 Gold für je 100 Holz.'],
    ['Münzhof','gold','stone',.20,'Bringt 4 Stein für je 20 Gold.'],
    ['Salzspeicher','food','wood',.15,'Bringt 3 Holz für je 20 Nahrung. Fisch zählt mit.'],
    ['Sennerei','food','stone',.08,'Bringt 2 Stein für je 25 Nahrung.'],
    ['Kontor','gold','food',.18,'Bringt 9 Nahrung für je 50 Gold. Handelsgold zählt mit.'],
    ['Fruchthof','wood','food',.25,'Bringt 5 Nahrung für je 20 Holz.'],
    ['Wollbörse','food','gold',.06,'Bringt 6 Gold für je 100 Nahrung.'],
    ['Seidenhof','stone','wood',.25,'Bringt 5 Holz für je 20 Stein.'],
    ['Reisspeicher','wood','food',.22,'Bringt 22 Nahrung für je 100 Holz.']
  ]
  const openings=[
    ['Reife Beeren am Startplatz.','berries',120],
    ['Zusätzlich 140 Stein im nächsten Steinbruch.','rock',140],
    ['Die nächste Baumgruppe hat mehr Holz.','wood',80],
    ['Die nächste Goldader enthält 120 Gold mehr.','vein',120],
    ['20 Holz für den ersten Hafen.','wood',20],
    ['30 Stein im Vorrat.','stone',30],
    ['25 Gold für den ersten Handel.','gold',25],
    ['Eine zusätzliche Siedlerin.','villager',1],
    ['35 Holz für den Dorfaufbau.','wood',35],
    ['40 Stein im Vorrat.','stone',40],
    ['40 Nahrung im Vorrat.','food',40]
  ]
  const unique=[
    ['Hafenwacht','Hafenwachen',{wood:65,gold:45},135,3,83,22,1.25,14,51,'Erhält 3 Fernschutz in der Nähe eines eigenen Hafens.'],
    ['Alpenvogt','Alpenvögte',{food:78,gold:42},165,3,76,22,1.42,13,52,'Erhält auf Anhöhen 4 Angriff.'],
    ['Gesandte','Gesandte',{food:75,gold:55},106,2,99,17,1.15,125,53,'Gewinnt 30 Reichweite in der Nähe eigener Märkte.'],
    ['Sonnengarde','Sonnengarden',{food:82,gold:46},151,3,87,20,1.24,14,52,'Erhält auf den eigenen Feldern 3 Rüstung.'],
    ['Langbogenschütze','Langbogenschützen',{wood:58,gold:56},76,0,72,17,1.68,248,52,'Besonders grosse Reichweite. Im Schutzkreis halten die Schützen Abstand zu den Heilern in der Mitte.'],
    ['Salvenschütze','Salvenschützen',{wood:52,gold:47},86,1,70,10,.95,171,49,'Gibt in kurzer Folge Schüsse ab. Bewegliche Truppen halten ihm den Weg frei.'],
    ['Kriegselefant','Kriegselefanten',{food:168,gold:88},368,4,52,34,2.38,22,82,'Langsam und sehr widerstandsfähig. Ist besonders stark gegen Gebäude und anfällig gegen Speerträger.']
  ]
  for(const [j,[name,plural,cost,hp,armor,speed,attack,period,range,h,desc]] of unique.entries()){
    const nation=j+4,n=N[nation]
    U[n.special]={name,plural,cost,hp,armor,speed,attack,period,range,h,nation,r:12,dynasty:true,age:3,time:16,desc:n.name+' · '+desc}
    if(n.special==='elephant')Object.assign(U.elephant,{r:22,time:28,pierce:2})
    if(nation>=8)U[n.special].heritage=true
    B.castle.train.push(n.special)
    n.desc=K.names[n.good]+' wird 18 % schneller gesammelt. '+U[n.penalty].plural+' kosten 15 % mehr.'
  }
  N[5].desc+=' Jedes Wohnhaus bietet auf jeder Ausbaustufe einen Platz mehr.'
  const patents=[
    ['Dreifelderwirtschaft','Neue Saat liefert 230 Nahrung mehr.','Landwehr','Wachen und Grenzwächter erhalten 25 % mehr Leben.'],
    ['Steinverband','Steinbauten und Wohnhäuser erhalten 18 % mehr Leben.','Bergrecht','Stein wird 25 % schneller gesammelt.'],
    ['Waldpfade','Fussschützen sind 16 % schneller.','Grüne Dächer','Holz wird 24 % schneller gesammelt.'],
    ['Königszoll','Handel zu Land und Wasser bringt 18 % mehr.','Hofgestüt','Alle Reiter erhalten 32 Leben.'],
    ['Lotsengilde','Schiffe fahren 18 % schneller.','Werftordnung','Häfen und Schiffe erhalten 24 % mehr Leben.'],
    ['Almrecht','Hirten arbeiten 30 % schneller.','Passwacht','Fusstruppen erhalten 2 Rüstung.'],
    ['Geleitbrief','Handelskarren und Handelsschiffe erhalten 70 Leben.','Wechselhaus','Handel zu Land und Wasser bringt 22 % mehr.'],
    ['Wassergärten','Bauern auf Äckern arbeiten 22 % schneller.','Sonnenorden','Heiler heilen 9 Leben mehr pro Einsatz.'],
    ['Freisassen','Langbogenschützen und Schützen erhalten 22 Reichweite.','Königliche Wache','Fusstruppen erhalten 2 Fernschutz.'],
    ['Papiergeld','Alle Händler erhalten 55 Leben.','Kaiserliche Werkstätten','Salvenschützen erhalten 4 Angriff und 12 Reichweite.'],
    ['Elefantenhof','Kriegselefanten erhalten 70 Leben.','Reisterrassen','Neue Saat enthält 240 zusätzliche Nahrung.']
  ]
  K.initTrees()
  for(const [i,n] of N.entries()){
    const [name,good,payout,ratio,desc]=guilds[i],k='guild'+i,line=n.special
    n.workplace=k;n.opening=openings[i][0]
    B[k]={name,age:2,cost:{wood:115,stone:45},hp:930,armor:1,time:20,tiles:3,r:84/Math.SQRT2,w:159,nation:i,dynasty:true,
      accept:[good],payout,ratio,desc:'Einmal pro Reich. Sammelstelle für '+K.names[good]+'. '+desc+' Gilt an allen Sammelstellen.'}
    const unit=U[line],a='charter'+i,b='grant'+i,elite='elite'+i,[nameA,descA,nameB,descB]=patents[i]
    n.patents=[a,b];n.elite=elite
    K.study('castle',a,nameA,3,{food:165,wood:90,gold:100},descA,'',{nation:i})
    K.study('castle',b,nameB,4,{food:235,gold:185},descB,'',{nation:i})
    K.rank('castle',elite,line,4,'Elite-'+unit.name,'Elite-'+unit.plural,{food:265,gold:190},
      unit.range>50?{hp:24,attack:4,range:23}:{hp:40,attack:5,armor:1},'',{nation:i})
  }
  const riders=new Set(['scout','knight','rider','courier','herald'])
  const bows=new Set(['archer','skirm','woodland','envoy','yeoman','repeater'])
  const foot=new Set(['border','guard','spear','warden','mountain','nomarch','harborGuard'])
  const trader=u=>u.type==='trader'||u.type==='merchant'
  Object.assign(K.Game.prototype,{
    foundingGifts(){
      for(const t of this.teams){
        const i=this.settings.civilizations[t.id],entry=openings[i],home=this.home(t.id)||this.people(t.id,'villager')[0]
        if(!entry||!home)continue
        const [,k,qty]=entry
        if(i<4){
          const local=this.nodes.filter(n=>k==='wood'?K.goods[n.type]==='wood':n.type===k)
            .sort((a,b)=>dist2(a,home)-dist2(b,home)).slice(0,k==='wood'?2:1)
          for(const n of local)if(dist2(home,n)<1200**2)n.amount+=qty
        }else if(k==='villager')this.addUnit(k,t.id,{x:home.x-80,y:home.y+49})
        else t.resources[k]+=qty
      }
    },
    guildPayment(t,resource,qty,trade=false){
      if(!this.settings.dynasty)return
      const key=this.nation(t.id)?.workplace,b=B[key]
      if(!b||trade&&key!=='guild6'||b.accept[0]!==resource||!this.has(t.id,key))return
      this.credit(t,b.payout,qty*b.ratio)
      return qty*b.ratio
    },
    folkSpeed(u){
      const a=this.teams[u.team].learned
      if(trader(u))return (u.type==='trader'&&this.teamPerk(u.team,'roads')?1.10:1)*(a.includes('caravan')?1.38:1)*(U[u.type].ship&&a.includes('charter4')?1.18:1)
      if(a.includes('charter2')&&bows.has(u.type))return 1.16
      if(a.includes('charter4')&&U[u.type].ship)return 1.18
      return 1
    },
    folkBonus(u,base,s){
      const {team:id,type:k}=u,a=this.teams[id].learned
      if(a.includes('grant0')&&(k==='guard'||k==='border'))s.max=Math.round(s.max*1.25)
      if(a.includes('charter1')&&B[k]&&(B[k].cost?.stone||k==='house'))s.max=Math.round(s.max*1.18)
      if(a.includes('grant3')&&riders.has(k))s.max+=32
      if(a.includes('grant4')&&(k==='dock'||base.ship))s.max=Math.round(s.max*1.24)
      if(a.includes('grant5')&&foot.has(k)){s.armor+=2;s.pierce+=2}
      if(a.includes('charter6')&&trader(u))s.max+=70
      if(a.includes('grant7')&&k==='healer')s.heal+=9
      if(a.includes('charter8')&&(k==='yeoman'||k==='archer'))s.range+=22
      if(a.includes('grant8')&&foot.has(k))s.pierce+=2
      if(a.includes('charter9')&&trader(u))s.max+=55
      if(a.includes('grant9')&&k==='repeater'){s.attack+=4;s.range+=12}
      if(a.includes('charter10')&&k==='elephant')s.max+=70
      return s
    },
    localBonus(u,s){
      const {type:k,team:id}=u
      if(this.borderBonus(u)){
        s.armor+=4
        if(this.settings.dynasty)s.pierce+=4
      }
      if(k==='woodland'){
        const close=n=>K.goods[n.type]==='wood'&&n.amount>0&&dist2(n,u)<115**2
        let woods=false
        if(this.stepStats&&this.nav?.thickets)this.nav.nearTrunks(u,n=>{if(close(n))woods=true})
        else woods=this.nodes.some(close)
        if(woods)s.range+=45
      }
      if(!this.settings.dynasty)return s
      if(k==='herald'&&this.traderNear(u,180)){s.armor+=4;s.pierce+=4}
      const near=(type,r)=>this.structures.some(b=>b.team===id&&b.type===type&&b.done&&b.hp>0&&dist2(u,b)<r*r)
      if(k==='harborGuard'&&near('dock',305))s.pierce+=3
      if(k==='mountain'&&this.terrain.elevation?.(u.x,u.y)>=18)s.attack+=4
      if(k==='envoy'&&near('market',280))s.range+=30
      if(k==='nomarch'&&near('farm',179)){s.armor+=3;s.pierce+=3}
      if(this.settings.captains&&U[k]?.nation!=null)this.formationPerk(u,s)
      return s
    },
    farmWork(id,target){
      if(target.type==='sheep')return 1.14*(this.teamPerk(id,'herd')?1.12:1)*(this.learned(id,'charter5')?1.3:1)
      return target.type==='farm'&&this.learned(id,'charter7')?1.22:1
    },
    tradeBonus(id){return this.learned(id,'grant6')?1.22:this.learned(id,'charter3')?1.18:1}
  })
  Object.assign(K,{riders,bows,foot})
})(globalThis.KF)
