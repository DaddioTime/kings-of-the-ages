'use strict'
;((K)=>{
  const {techs:T,units:U,buildings:B}=K
  const labels={max:'Leben',attack:'Angriff',armor:'Nahschutz',pierce:'Fernschutz',heal:'Heilung',speed:'Tempo',range:'Reichweite',period:'Abstand in s'}
  // Shadow only the researched set. The live town, production queues and
  // market prices are never changed to calculate a comparison.
  function preview(g,id,key,enable){
    const p=Object.create(g)
    p.teams=g.teams.slice()
    const t=g.teams[id],learned=t.learned.filter(k=>k!==key)
    const prior=[]
    for(let k=g.researchSpec(key)?.needs;k&&T[k];k=g.researchSpec(k)?.needs){
      if(!learned.includes(k))prior.unshift(k)
    }
    learned.push(...prior)
    if(enable)learned.push(key)
    p.teams[id]={...t,learned}
    return p
  }
  function compare(g,key,id=g.me){
    const q=g.researchSpec(key)
    if(!q||q.legacy)return null
    const before=preview(g,id,key,false),after=preview(g,id,key,true)
    const sites=g.list(id),units=g.people(id)
    const sheltered=sites.flatMap(b=>b.garrison||[]),sailing=units.flatMap(u=>u.passengers||[])
    const all=[...units,...sheltered,...sailing,...sites]
    const kinds=new Map()
    for(const o of all){
      if(!kinds.has(o.type))kinds.set(o.type,{count:0,first:o})
      kinds.get(o.type).count++
    }
    const affected=new Set(),details=[]
    let count,unitName=K.t('Einheiten')
    const round=n=>typeof n==='number'?Math.round(n*100)/100:n
    const delta=(label,x,y,group='')=>{
      const left=round(x),right=round(y)
      if(left!==right)details.push({label,left,right,group})
    }
    const row=(label,get,group='')=>delta(label,get(before),get(after),group)
    const applies=type=>affected.add(type)
    const each=filter=>Object.keys(U).filter(filter).forEach(applies)
    const works=filter=>{
      unitName=K.t('Gebäude',true)
      Object.keys(B).filter(k=>!B[k].track&&(!filter||filter(k))).forEach(applies)
    }
    const a=q.needs&&!g.learned(id,q.needs)?T[q.needs]?.name:''
    const econ={harvest:'food',sawmill:'wood',forest:'wood',watermill:'wood',grant2:'wood',
      shaft:'gold',winch:'gold',gallery:'gold',quarry:'stone',crane:'stone',marble:'stone',grant1:'stone'}
    const rate=k=>row(K.names[k]+' '+K.t('in %'),h=>100*h.gathering(id,k))
    if(key==='heated'){
      delta(K.t('Schaden gegen Schiffe')+' '+K.t('in %'),100,200)
      works(k=>K.coastGuns.includes(k))
    }else if(key==='ballistics'){
      delta(K.t('Vorhalt bei gleichbleibendem Kurs')+' '+K.t('in %'),0,100)
      each(k=>U[k].range>45&&k!=='engine'&&!!U[k].attack)
      works(k=>B[k].range>45&&!!B[k].attack)
    }else if(key==='powder'){
      const weapons=['gunner','bombard','cannonTower',...(g.settings.edition>=99&&g.sea?['galleon']:[])]
      delta(K.t('Neue Waffen'),0,weapons.length)
      works(k=>['workshop','range'].includes(k)||weapons.includes('galleon')&&k==='dock')
    }else if(key==='torsion'){
      delta(K.t('Trefferradius'),62,77,U.onager.name)
      delta(K.t('Ziele pro Bolzen'),4,6,U.scorpion.name)
      applies('onager');applies('scorpion')
    }else if(q.dwelling){
      const b={type:'house',team:id,floor:q.dwelling-1}
      delta(K.t('Plätze je Haus'),g.places(b),g.places({...b,floor:q.dwelling}))
      count=sites.filter(o=>o.done&&o.type==='house'&&g.houseStep(o)===key).length
      unitName=K.t('ausbaubare Häuser')
    }else if(econ[key]||key==='canals'){
      applies('villager')
      for(const k of key==='canals'?K.resources:[econ[key]])rate(k)
      if(key==='canals')applies('fishing')
      if(key==='forest')delta(K.t('Verbrauch je 4 Holz'),4,3)
      if(key==='watermill')row(K.t('Tragkraft für Holz'),h=>h.carryLimit(id,'wood'))
    }else if(['furrows','irrigation','terraces','charter0','grant10'].includes(key)){
      row(K.t('Nahrung je Saat'),h=>h.cropYield(id))
      count=0;unitName=K.t('bestehende Äcker · ab Neusaat')
    }else if(key==='district'){
      row(K.t('Plätze je Haus'),h=>h.places({type:'house',team:id}))
      row(K.t('Wohnraum gesamt'),h=>h.capacity(id))
      works(k=>k==='house')
    }else if(key==='guilds'){
      works(k=>k==='market')
      row(K.t('Kursänderung je Tausch'),h=>h.quoteStep(id))
    }else if(['mint','freeTrade','bills'].includes(key)){
      works(k=>k==='market')
      row(K.t('Zoll je 100'),h=>h.rates(id).tariff)
      for(const k of ['food','wood','stone'])row(K.t('Gebühr')+' '+K.names[k],h=>{const r=h.rates(id,k);return r.buy-r.base})
      if(!details.length)details.push({label:K.t('Zoll je 100'),left:before.rates(id).tariff,right:after.rates(id).tariff})
    }else if(['silk','charter3','grant6'].includes(key)){
      applies('trader');applies('merchant')
      row(K.t('Ladung in %'),h=>100*h.tradeBonus(id)*(h.learned(id,'silk')?1.6:1))
    }else if(['watch','patrols','observatory'].includes(key)){
      works();row(K.t('Zusatzsicht'),h=>h.watchBonus(id))
    }else if(key==='belfry'){
      for(const k of ['hall','castle','tower'])row(B[k].name,h=>h.shelterLimit({team:id,type:k}))
      works(k=>['hall','castle','tower'].includes(k))
    }else if(key==='hospice'){
      delta(K.t('Heilung je Sekunde'),2.5,5)
      count=sheltered.length;unitName=K.t('Schutzsuchende')
    }else if(key==='scaffold'){
      row(K.t('Bautempo in %'),h=>100*h.buildPace(id))
      row(K.t('Hausbau in s'),h=>h.buildSpec(id,'house').time/h.buildPace(id))
      applies('villager')
    }else if(key==='nets'){
      applies('fishing')
      row(K.t('Fangtempo in %'),h=>100*h.yieldFactor(id,'food')*(h.teamPerk(id,'nets')?1.12:1)*(h.learned(id,key)?1.25:1))
    }else if(key==='holds'){
      applies('ferry');applies('merchant')
      row(K.t('Fährplätze'),h=>h.boatSeats({team:id}))
      delta(K.t('Seehandel in %'),100,120)
    }else if(key==='baskets'){
      applies('fishing');row(K.t('Fang je Boot'),h=>h.fishCapacity(id));delta(K.t('Neue Zucht'),500,750)
    }else if(key==='charter5'||key==='charter7'){
      applies('villager')
      row(key==='charter5'?K.t('Hirten in %'):K.t('Feldarbeit in %'),h=>100*h.farmWork(id,{type:key==='charter5'?'sheep':'farm'}))
    }else if(key==='treasury'){
      row(K.t('Gold je Minute'),h=>h.relicGoldPerMinute(id))
      count=sites.reduce((n,b)=>n+g.relics.filter(r=>r.temple===b.id).length,0)
      unitName=K.t('verwahrte Reliquien')
    }else if(key==='resolve'){
      delta(K.t('Bekehrung in s'),6,9)
      each(k=>!U[k].vehicle&&k!=='king')
    }else if(key==='devotion'||key==='faith'){
      applies('healer')
      if(key==='faith')delta(K.t('Bekehrung'),K.t('Gesperrt'),'6 s')
      else delta(K.t('Erholung in s'),35,20)
    }else{
      if(['basket','barrow','handcart'].includes(key)){applies('villager');row(K.t('Tragkraft'),h=>h.carryLimit(id))}
      if(key==='masonry')delta(K.t('Reparatur je s'),25,50)
      if(key!=='basket'){
        const allKinds=q.line?[q.line]:[...Object.keys(U),...Object.keys(B)]
        allKinds.sort((a,b)=>(kinds.get(b)?.count||0)-(kinds.get(a)?.count||0))
        for(const type of allKinds){
          const base=U[type]||B[type]
          if(B[type]?.track||!q.line&&base.nation!=null&&base.nation!==q.nation&&g.nation(id)!==K.nations[base.nation])continue
          if(!q.line&&!kinds.has(type)&&g.restricted(id,type)&&!(q.nation!=null&&q.nation===base.nation))continue
          const specimen=kinds.get(type)?.first||{type,team:id,x:g.homes[id].x,y:g.homes[id].y,hp:base.hp,done:true,kind:U[type]?'unit':'building'}
          const x=before.stats(specimen),y=after.stats(specimen),from=details.length
          for(const k in labels)delta(K.t(labels[k]),x[k],y[k],base.name)
          if(from!==details.length){
            applies(type)
            if(B[type])unitName=K.t('Gebäude',true)
          }
        }
      }
    }
    if(count==null)count=[...affected].reduce((n,k)=>n+(kinds.get(k)?.count||0),0)
    if(affected.size&&[...affected].some(k=>B[k])&&[...affected].some(k=>U[k]))unitName=K.t('Gebäude und Einheiten')
    return {key,details,count,unitName,needs:a,learned:g.learned(id,key)}
  }
  K.compare=compare
  K.comparison=(g,key,compact=false)=>{
    if(!g.settings.dynasty||!T[key])return ''
    const change=compare(g,key)
    if(!change?.details.length)return ''
    const val=v=>String(v).replace('.',K.language?.decimal||',')
    let last=''
    const rows=change.details.map(r=>{
      let group=''
      if(r.group&&r.group!==last){group='<b>'+r.group+'</b>';last=r.group}
      return group+'<div><span>'+r.label+'</span><span>'+val(r.left)+'</span><strong>'+val(r.right)+'</strong></div>'
    })
    const title=('<div><span>'+K.t('Wirkung')+'</span><span>'+K.t('Vorher')+'</span><span>'+K.t('Nachher')+'</span></div>')
    return '<div class="comparison">'+(change.needs?'<small>'+K.t('Nach')+' '+change.needs+'</small>':'')+title+rows.slice(0,compact?3:5).join('')+
      (compact&&rows.length>3?'<small>'+K.t('Alle Werte im Technologiebaum')+'</small>':!compact&&rows.length>5?'<details><summary>'+K.t('Weitere Werte')+'</summary>'+rows.slice(5).join('')+'</details>':'')+
      '<small>'+change.count+' '+change.unitName+' '+K.t('im Reich')+'</small></div>'
  }
})(globalThis.KF)
