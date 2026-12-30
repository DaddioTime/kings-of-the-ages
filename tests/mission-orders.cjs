'use strict'
// Play through with the same commands a human can issue. The browser suite
// also uses this function with its own live simulation.
module.exports=function leadVillage(K,g,until=600){
  const m=g.mission,id=0,t=g.teams[id],workers=()=>g.people(id,'villager')
  const ids=people=>people.map(u=>u.id)
  const send=(action,data)=>{
    const r=K.issue(g,id,{action,...data})
    if(r.error)throw Error(action+' '+r.error)
  }
  const site=(type,base=null)=>{
    for(let i=0;i<230;i++){
      const x=i*2.75*Math.cos(i*2.4),y=i*1.95*Math.sin(i*2.4)
      const p=K.snap(type,base?{x:base.x+x,y:base.y+y}:g.local(0,x,y))
      if(base&&m.chapter===6&&!g.islandHere(p)?.team.includes(1))continue
      if(!g.canBuild(0,type,p))return p
    }
    throw Error('Keine Stelle für '+type)
  }
  const gather=(group,key)=>{
    const target=K.nearest(g.nodes,g.home(0),n=>K.goods[n.type]===key&&n.amount&&(key!=='food'||n.type==='sheep'))
    if(target&&group.length)send('harvest',{ids:ids(group),target:target.id})
  }
  const build=(type,group=workers(),base=null)=>send('build',{type,point:site(type,base),ids:ids(group)})
  const tech=(b,type)=>send('queue',{target:g.list(0,b,true)[0].id,type})
  const pin=()=>g.get(m.pin)
  if(g.tick===0){
    if(m.chapter===14){build('mill',workers().slice(0,2));build('lumber',workers().slice(2))}
    if(m.chapter===15)send('route',{ids:ids(g.people(0,'trader')),target:g.list(1,'market')[0].id})
    if(m.chapter===3){send('netPen',{ids:[m.pin]});tech('dock','nets')}
    if(m.chapter===4)build('chapel')
    if([4,9,13].includes(m.chapter))send('pilgrimage',{ids:[m.pin],target:g.relics[0].id})
    if(m.chapter===5){tech('university','scaffold');build('castle',workers().slice(0,2));send('build',{type:'gate',ids:ids(workers().slice(2)),point:{x:pin().x,y:pin().y}})}
    if(m.chapter===6)send('embark',{target:m.pin,ids:ids(workers())})
    if([7,12].includes(m.chapter)){
      tech('mill','furrows')
      for(const u of workers().slice(0,3))build('farm',[u])
      if(m.chapter===7)gather(workers().slice(3),'food')
    }
    if(m.chapter===8)send('move',{ids:ids(workers()),point:{x:pin().x+80,y:pin().y}})
    if(m.chapter===9){tech('castle','charter0');build('wonder')}
    if(m.chapter===10)for(const [i,k] of ['house','house','lumber'].entries())build(k,[workers()[i]])
    if(m.chapter===11)for(let i=0;i<5;i++)tech('hall','villager')
    if(m.chapter===0){gather(workers().slice(0,2),'food');gather(workers().slice(2),'wood')}
    if(m.chapter===1)send('march',{ids:ids(g.army(0)),point:g.saltPass()})
    if(m.chapter===2)gather(workers(),'food')
  }
  for(;g.clock<until&&!g.result;){
    if(g.tick%40===0&&m.chapter===0){
      const w=workers(),hall=g.home()
      if(w.length<8&&!g.canQueue(hall,'villager'))send('queue',{target:hall.id,type:'villager'})
      const type=['house','lumber','mill','house'].find((k,i)=>g.list(0,k).length<((i===3)?2:1))
      if(type&&!g.canBuild(0,type)&&!g.list(0).some(b=>!b.done)){
        send('build',{type,point:site(type),ids:[w[0].id]})
      }
      const idle=w.filter(u=>u.job==='idle')
      if(idle.length)gather(idle,t.resources.food<80?'food':'wood')
    }
    if(g.tick%40===0&&m.chapter===2){
      for(const target of [2,1])if(g.teams[target].resources.food<K.rations(m)&&t.resources.food>=100)send('tribute',{type:'food',target})
    }
    if(g.tick%20===0&&m.chapter>=3){
      if(m.chapter===14&&t.age===1&&!g.canQueue(g.home(0),'age'))tech('hall','age')
      if(m.chapter===6){
        if(pin().passengers?.length===3&&pin().job!=='land')send('land',{ids:[m.pin],point:g.landing(pin(),g.home(1)).land})
        const group=workers().filter(u=>g.islandHere(u)?.team.includes(1))
        if(group.length>=3&&g.list(0,'hall').length===1)build('hall',group,group[0])
      }
      if(m.chapter===7){
        if(!g.learned(0,'irrigation')&&!g.canQueue(pin(),'irrigation'))tech('mill','irrigation')
        if(g.learned(0,'irrigation')&&m.gift<300&&t.resources.food>=100)send('tribute',{type:'food',target:1})
      }
      if(m.chapter===8&&pin()?.hp<g.stats(pin()).max&&!workers().some(u=>u.job==='repair'))send('construct',{ids:ids(workers()),target:m.pin})
    }
    const tick=g.tick
    g.step()
    if(tick===g.tick)throw Error('Aufträge haben das Spiel nicht gestartet')
    if(g.events.length>160)g.events.length=0
  }
  return g.result
}
