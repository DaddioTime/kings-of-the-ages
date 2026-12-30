'use strict'
;((K)=>{
  const {study,buildings:B,units:U,foot,bows,riders}=K
  // The background group is determined by the original line even after promotion.
  for(const [line,title,gear] of [['foot','Infanterie','Fussvolk'],['bows','Schützen','Schützen'],['riders','Reiterei','Reiter']]){
    for(let i=1;i<=3;i++){
      const age=i+1,atk=line+'Power',def=line+'Vest',cost={food:35+55*i,gold:35*i}
      study('forge',atk+i,title+' · Stärke '+K.roman[i],age,cost,
        '+'+(line==='bows'?1:2)+' Angriff für '+gear+(line==='bows'?', dazu 12 Reichweite.':'.'),i===1?'':atk+(i-1))
      study('forge',def+i,title+' · Schutz '+K.roman[i],age,{food:35+45*i,gold:40*i},
        '+1 Nahschutz und +'+(i===3?2:1)+' Fernschutz für '+gear+'.',i===1?'':def+(i-1))
    }
  }
  study('stable','stud','Pferdezucht',2,{food:115,wood:80},'Reiter sind 10 % schneller.')
  study('stable','vitality','Ausdauer',3,{food:150,gold:80},'Alle Reiter erhalten 24 zusätzliche Lebenspunkte.')
  U.courier={name:'Bannerreiterin',plural:'Bannerreiterinnen',age:3,cost:{food:76,wood:35},time:16,hp:114,armor:2,speed:141,attack:14,period:1.24,range:13,r:15,h:65,
    desc:'Schnelle Aufklärerin mit grossem Sichtkreis. Braucht kein Gold.',dynasty:true,peoples:[0,1,2,5]}
  U.herald={name:'Karawanengarde',plural:'Karawanengarden',age:3,cost:{food:92,gold:38},time:17,hp:157,armor:3,speed:116,attack:18,period:1.3,range:13,r:15,h:65,
    desc:'Schützt Handelswege. Neben eigenen oder verbündeten Handelskarren erhält sie 4 Nah- und Fernschutz.',dynasty:true,peoples:[3,4,6,7]}
  B.stable.train.push('courier','herald')
  study('university','scaffold','Baugerüste',3,{food:120,wood:115},'Alle Neubauten entstehen 20 % schneller.')
  study('university','vault','Gewölbe',5,{wood:250,stone:175},'Gebäude erhalten 15 % mehr Leben und 2 Rüstung.','masonry')
  study('university','flagstone','Wehrgang',3,{stone:145,gold:80},'Alle Mauern und Tore erhalten 40 % mehr Leben.')
  study('university','belfry','Glockenstuhl',3,{food:105,wood:115},'Dorfzentren, Burgen und Türme haben vier Schutzplätze mehr.')
  study('university','hospice','Hospital',4,{food:165,gold:105},'Schutzsuchende erholen sich doppelt so schnell.')
  study('university','observatory','Sternwarte',4,{wood:165,stone:95},'Alle fertigen Gebäude sehen weitere 80 Schritte.')
  study('university','district','Stadtrecht',4,{food:205,gold:115},'Jedes Wohnhaus bietet zwei weitere Plätze.')
  study('university','canals','Kanäle',5,{wood:175,stone:145},'Siedler sammeln alle Rohstoffe 12 % schneller.')
  study('chapel','sanctuary','Zuflucht',3,{food:125,gold:100},'Heiler erhalten 28 Leben und 2 Fernschutz.')
  study('chapel','travellers','Pilgerwege',3,{food:135,wood:85},'Heiler gehen 22 % schneller, auch mit einer Reliquie.')
  study('chapel','devotion','Andacht',4,{gold:155,food:125},'Die Erholung nach einer Bekehrung dauert 20 statt 35 Sekunden.','faith')
  study('chapel','resolve','Standhaftigkeit',3,{food:155,wood:85},'Eine Bekehrung eigener Einheiten dauert neun statt sechs Sekunden.')
  study('chapel','treasury','Klosterschatz',4,{wood:195,gold:115},'Jede verwahrte Reliquie bringt 45 statt 30 Gold pro Minute.')
  function tiers(has,key){return (has(key+1)?1:0)+(has(key+2)?1:0)+(has(key+3)?1:0)}
  Object.assign(K.Game.prototype,{
    collegeBonus(o,base,s){
      const {type:k,team:id}=o,a=this.teams[id].learned,has=k=>a.includes(k)
      if(B[k]){
        if(has('vault')){s.max=Math.round(s.max*1.15);s.armor+=2;s.pierce+=2}
        if(K.isBarrier(k)&&has('flagstone'))s.max=Math.round(s.max*1.4)
      }else if(base.ship){
        if(has('hulls')){s.max=Math.round(s.max*1.2);s.pierce+=2}
        if(s.attack&&has('admiralty')){s.range+=30;s.attack+=5}
      }else if(k==='healer'){
        if(has('sanctuary')){s.max+=28;s.pierce+=2}
      }else{
        const group=foot.has(k)?'foot':bows.has(k)?'bows':riders.has(k)?'riders':''
        if(group&&a.length){
          const attack=tiers(has,group+'Power'),armor=tiers(has,group+'Vest')
          s.attack+=attack*(group==='bows'?1:2)
          if(group==='bows')s.range+=12*attack
          if(group==='riders'&&has('vitality'))s.max+=24
          s.armor+=armor;s.pierce+=armor+(armor===3?1:0)
        }
      }
      return s
    },
    buildPace(id){return (this.teamPerk(id,'build')?1.08:1)*(this.learned(id,'scaffold')?1.2:1)},
    mechanic(o,id){
      return !!(this.settings.dynasty&&o?.kind==='unit'&&o.team===id&&o.hp>0&&U[o.type].vehicle&&!o.inside)
    },
    serviceRadius(o){
      // Allow for the staggered edge of a straight run and the half
      // navigation cell between that edge and a builder's feet.
      if(this.settings.bankWalls&&!o.done&&K.isBarrier(o.type))return o.r+K.half+4
      return U[o.type]?.ship?o.r+67:o.r+21
    }
  })
})(globalThis.KF)
