'use strict'
// A complete playthrough with normal prices, public commands and no gifts
// from the test harness. The same function runs in Node and the two browsers.
function playMatch(g,K,limit=1700){
  const me=g.teams[0],hall=g.home(0)
  let last=-999,attacks=0
  const train=(type,unit,choice=0)=>{
    const b=g.list(0,type,true).find(o=>!o.queue.length)
    return b&&!g.enqueue(b,unit,choice)
  }
  function build(type,x,y){
    if(g.canBuild(0,type))return
    for(let i=0;i<225;i++){
      const loc=g.local(0,x+Math.round(Math.cos(i*2.399)*2.1*i),y+Math.round(Math.sin(i*2.399)*1.45*i))
      if(!g.canBuild(0,type,loc)&&g.build(0,type,loc).b)return
    }
  }
  const count=type=>g.list(0,type).length
  function orders(){
    const t=g.clock,army=g.army(0),workers=g.people(0,'villager')
    for(const u of workers)if(u.job==='idle')g.setJob(u,'auto')
    for(const b of g.list(0).filter(o=>!o.done)){
      if(workers.some(u=>u.target===b.id))continue
      const next=K.nearest(workers,b,u=>u.job!=='build')
      if(next)g.construct(next,b)
    }
    if(g.cap(0)-g.pop(0)-g.reserved(0)<3&&!g.list(0,'house').some(b=>!b.done))build('house',-231,149)
    if(me.age<g.maxAge&&workers.length>=7&&!hall.queue.length)train('hall','age',1)
    if(!hall.queue.length&&workers.length<22)train('hall','villager')
    if(me.renown>=K.supplyGoal&&!me.shipment)g.ship(0,me.resources.wood<320?'lumber':me.resources.food<400?'bread':'gold')
    const wants=[['lumber',-319,-75],['mill',22,155],['mine',-190,141],['barracks',234,123],
      ['tower',298,29],['forge',116,-151],['range',284,-68],['market',-135,-146],
      ['castle',403,65],['stable',117,240],['workshop',-261,304],['chapel',36,-203],['farm',120,298]]
    if(g.list(0).filter(b=>!b.done).length<3){
      for(const [type,x,y] of wants){
        if(count(type)<(type==='farm'&&g.settings.dynasty?3:1)&&K.buildings[type].age<=me.age&&!g.canBuild(0,type)){build(type,x,y);break}
      }
    }
    if(g.has(0,'market')&&g.people(0,'trader').length<2&&me.resources.wood>260)train('market','trader')
    if(army.length>12&&me.age<g.maxAge)return
    if(me.age>=2)for(const b of g.list(0,null,true))for(const k of K.buildings[b.type].research||[])if((!K.techs[k].dynasty||me.age===g.maxAge||k==='barrow')&&train(b.type,k))break
    for(const [b,k,limit] of [['workshop','ram',8],['chapel','healer',4],['range','archer',14],['stable','knight',18],['barracks','guard',13]]){
      if(g.people(0,k).length<limit)train(b,k)
    }
    if(me.age===g.maxAge&&army.length>=30&&g.people(0,'ram').length>=4&&t>last+64&&g.enemy(0)){
      g.moveGroup(army,g.enemy(0),true)
      last=t;attacks++
    }
  }
  for(const [i,u] of g.people(0,'villager').entries()){u.pref=i<2?'food':'wood';g.setJob(u,'auto')}
  g.begin()
  for(let i=0;i<20*limit&&!g.result;i++){
    if(i%40===0)orders()
    g.step()
    if(i%100===0&&!g.result)g.events.length=0
  }
  return {winner:g.result?.winner,reason:g.result?.reason,attacks,seconds:g.clock,ages:me.stats.ages}
}
module.exports={playMatch}
