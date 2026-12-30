'use strict'
// The countdown, chosen approach and estimates belong to the room only.
// Actual departures use ordinary recorded orders at their own game ticks.
const K=require('./runtime.cjs')
const xy=({x,y})=>({x,y})
const valid=(g,p)=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.y>=0&&p.x<=g.W&&p.y<=g.H
function estimate(g,units,point,via){
  // Sample the slowest column. A private estimate must never probe hidden
  // terrain or expose a newly built enemy wall through a changing timer.
  const travel=u=>(K.dist(u,via||point)+(via?K.dist(via,point):0))/Math.max(1,g.stats(u).speed)
  const rear=units.reduce((a,b)=>travel(a)>=travel(b)?a:b)
  const lead=units.reduce((a,b)=>travel(a)<=travel(b)?a:b)
  const team=rear.team,nav=g.fog?g.nav.chartedGrid(team,true):g.nav
  let from={...rear,job:'march'},seconds=0
  for(const to of via?[via,point]:[point]){
    if(g.terrain.regions&&g.charted(from,team)&&g.charted(to,team)&&g.islandHere(from)!==g.islandHere(to))return null
    const path=nav.route(from,to)
    if(!path.length||K.dist(path.at(-1),to)>160)return null
    for(const pos of path){
      const ground=g.valley&&(!g.fog||g.visible(xy(from),team)&&g.visible(pos,team))?g.groundFactor(from,pos):1
      // Secure considers the approach complete when entering the 82-unit
      // objective circle. An engine and a rider differ by seconds over it.
      const last=to===point&&pos===path.at(-1)
      const distance=K.dist(from,pos)
      const remaining=last?Math.max(0,82-K.dist(pos,point)):0
      seconds+=Math.max(0,distance-remaining)/Math.max(1,K.units[rear.type].speed*g.paceFactor(rear)*ground)
      Object.assign(from,xy(pos))
    }
  }
  return {ticks:Math.ceil(seconds/K.STEP),origin:xy(lead)}
}
module.exports=function attackPlans(seats,actor,issue=(g,p,c)=>K.issue(g,actor(p),c)){
  let game,serial=0
  const plans=new Map()
  const eligible=u=>u?.kind==='unit'&&u.hp>0&&!u.inside&&(K.canJoinAttack(u)||u.type==='healer'&&!u.relic&&!['passive','stand'].includes(u.stance))
  function sync(g){
    if(game!==g||g?.result){plans.clear();game=g}
    for(const [id,plan] of plans){
      const origin=seats()[plan.owner]
      if(!origin||actor(origin)!==plan.from||g.teams[plan.from]?.out){plans.delete(id);continue}
      for(const [seat,m] of plan.members){
        const peer=seats()[seat]
        if(!peer||!g.allied(plan.from,actor(peer))||g.teams[actor(peer)]?.out){plan.members.delete(seat);continue}
        if(m.sent)continue
        for(const uid of m.ids){
          const u=g.get(uid)
          if(!eligible(u)||u.team!==actor(peer))m.ids.delete(uid)
        }
        if(!m.ids.size)plan.members.delete(seat)
      }
    }
  }
  const forPlayer=p=>!p.watch&&Array.from(plans.values()).find(plan=>plan.audience.has(p.id)&&game.allied(plan.from,actor(p)))
  function schedule(plan){
    const max=Math.max(0,...Array.from(plan.members.values(),v=>v.travel?.ticks||0))
    for(const m of plan.members.values()){
      m.depart=plan.until+(plan.sync?max-(m.travel?.ticks||0):0)
    }
  }
  function packet(g,p){
    sync(g)
    const plan=forPlayer(p)
    if(!plan||!g||g.teams[actor(p)]?.out)return null
    const {serial,point,until,from,locked}=plan,member=plan.members.get(p.id)
    const routes=[]
    if(g.settings.commanders)for(const [seat,m] of plan.members){
      routes.push({team:actor(seats()[seat]),origin:m.travel?.origin||m.origin,via:m.via,depart:m.depart,eta:m.travel?m.depart+m.travel.ticks:null})
    }
    return {serial,point,until,from,owner:plan.owner===p.id,ready:plan.members.size,committed:member?.ids.size||0,
      sync:plan.sync,locked,depart:member?.depart,sent:member?.sent,via:member?.via,routes,
      eta:member?.travel?member.depart+member.travel.ticks:null}
  }
  function command(g,p,value){
    sync(g)
    if(!g?.settings.reigns||g.result||p.watch||!p.stream||!value||g.teams[actor(p)]?.out)return {error:'Kein laufendes Bündnisspiel.'}
    const plan=forPlayer(p)
    if(value.action!=='propose'&&(!plan||value.serial!==plan.serial))return {error:'Dieser Angriff ist bereits beendet.'}
    if(value.action==='leave'){
      if(plan.owner===p.id)plans.delete(plan.serial)
      else{plan.members.delete(p.id);if(!plan.locked)schedule(plan)}
      return {}
    }
    if(plan?.locked)return {error:'Dieser Angriff ist bereits beendet.'}
    if(g.peaceLeft())return {error:g.truceText()}
    if(g.settings.commanders&&value.action==='timing'&&plan.owner===p.id){
      if(!plan.members.has(p.id))return {error:'Wähle eigene Truppen für den Angriff.'}
      if(!plan.sync&&!plan.members.get(p.id).travel)return {error:'Der gemeinsame Anmarsch braucht einen Landweg.'}
      plan.sync=!plan.sync
      // Changed terms require renewed consent, never auto-enrol a partner.
      for(const k of plan.members.keys())if(k!==p.id)plan.members.delete(k)
      plan.until=g.tick+Math.round(30/K.STEP)
      schedule(plan)
      return {}
    }
    if(g.settings.commanders&&value.action==='via'){
      const m=plan.members.get(p.id),q=value.point
      if(!m||q!==null&&(!valid(g,q)||!g.charted(q,actor(p))||!g.terrain.land(q.x,q.y)))return {error:'Wähle einen erkundeten Wegpunkt an Land.'}
      const travel=estimate(g,[...m.ids].map(id=>g.get(id)),plan.point,q)
      if(!travel)return {error:'Der gemeinsame Anmarsch braucht einen Landweg.'}
      m.via=q&&xy(q);m.travel=travel;schedule(plan);return {}
    }
    if(!Array.isArray(value.ids)||value.ids.length>K.selectionMax)return {error:'Wähle deine Truppen.'}
    const own=[...new Set(value.ids.filter(Number.isSafeInteger))].map(id=>g.get(id)).filter(u=>u?.kind==='unit'&&u.team===actor(p))
    const group=own.filter(eligible)
    if(!group.some(K.canJoinAttack))return {error:K.attackStanceIssue(own)||'Wähle einsatzbereite Landtruppen.'}
    const member={ids:new Set(group.map(u=>u.id)),origin:xy(group[0]),via:null,sent:false}
    if(value.action==='join'){
      if(g.settings.commanders)member.travel=estimate(g,group,plan.point,null)
      if(plan.sync&&!member.travel)return {error:'Der gemeinsame Anmarsch braucht einen Landweg.'}
      if(plan.sync||g.settings.shared)for(const [k,m] of plan.members)if(k!==p.id&&actor(seats()[k])===actor(p)&&group.some(u=>m.ids.has(u.id)))
        return {error:'Diese Truppen sind schon eingeplant.'}
      plan.members.set(p.id,member);schedule(plan)
      return {}
    }
    if(value.action!=='propose'||plan)return {error:'Ein gemeinsamer Angriff ist bereits geplant.'}
    const pt=value.point
    if(!valid(g,pt))return {error:'Wähle ein gültiges Ziel.'}
    const audience=new Set(seats().filter(q=>q?.stream&&!q.watch&&g.allied(actor(q),actor(p))&&!g.teams[actor(q)].out&&!forPlayer(q)).map(q=>q.id))
    if(audience.size<2)return {error:'Kein verbündeter Mitspieler ist verbunden.'}
    const syncArrival=!!g.settings.commanders&&value.timing==='arrival'
    if(g.settings.commanders)member.travel=estimate(g,group,pt,null)
    if(syncArrival&&!member.travel)return {error:'Der gemeinsame Anmarsch braucht einen Landweg.'}
    const id=++serial
    const proposal={serial:id,owner:p.id,from:actor(p),audience,point:xy(pt),until:g.tick+Math.round(30/K.STEP),
      members:new Map([[p.id,member]]),sync:syncArrival,locked:false}
    schedule(proposal)
    plans.set(id,proposal);g.begin();return {}
  }
  // The troops are still idle while their partner waits for the countdown.
  // Keep them out of implicit orders until the actual departure takes over.
  function reserved(g,p){
    if(!plans.size||p.watch||!K.sharedRealm(g))return []
    sync(g)
    const plan=forPlayer(p),ids=[]
    if(plan)for(const [seat,m] of plan.members){
      const peer=seats()[seat]
      if(seat!==p.id&&!m.sent&&peer?.stream&&actor(peer)===actor(p))ids.push(...m.ids)
    }
    return ids
  }
  function override(g,p,c){
    if(!plans.size||!Array.isArray(c.ids))return
    sync(g)
    // Formation and stance are preferences, not new destinations.
    // sync already removed anyone deliberately switched to stand/passive.
    if(g.revisedOrders&&(c.action==='formation'||c.action==='stance'))return
    for(const plan of plans.values())for(const [seat,m] of plan.members){
      if(actor(seats()[seat])!==actor(p)||m.sent)continue
      for(const id of c.ids)m.ids.delete(id)
      if(!m.ids.size)plan.members.delete(seat)
    }
  }
  function step(g){
    if(!plans.size)return
    sync(g)
    for(const [id,plan] of plans){
      if(g.tick<plan.until)continue
      if(!plan.locked){
        for(const [seat,m] of plan.members){
          const units=[...m.ids].map(k=>g.get(k))
          if(!seats()[seat]?.stream||!units.some(K.canJoinAttack)){plan.members.delete(seat);continue}
          if(plan.sync)m.travel=estimate(g,units,plan.point,m.via)
        }
        if(plan.sync&&(!plan.members.has(plan.owner)||plan.members.size<2||[...plan.members.values()].some(m=>!m.travel))){
          for(const team of new Set([...plan.audience].map(k=>seats()[k]).filter(q=>q&&g.allied(plan.from,actor(q))).map(actor)))
            g.tell(team,'Kein gemeinsamer Aufbruch. Bestätigung oder Landweg fehlt.','swords',plan.point)
          plans.delete(id);continue
        }
        plan.locked=true;schedule(plan)
      }
      const used=new Set()
      for(const [seat,m] of plan.members){
        if(m.sent||g.tick<m.depart)continue
        m.sent=true
        const p=seats()[seat]
        if(!p?.stream)continue
        const me=actor(p),ids=[...m.ids].filter(uid=>!used.has(uid))
        if(!ids.length)continue
        ids.forEach(uid=>used.add(uid))
        const arrival=plan.sync&&m.travel?.ticks?m.depart+m.travel.ticks:null
        const response=issue(g,p,{action:'secure',ids,point:plan.point,...(m.via?{start:m.via}:{}),...(arrival?{arrival}:{})})
        g.tell(me,response.error||'Gemeinsamer Angriff beginnt.', 'swords',plan.point)
      }
      if([...plan.members.values()].every(m=>m.sent))plans.delete(id)
    }
  }
  return {command,packet,step,override,reserved}
}
