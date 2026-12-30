'use strict'
;((K)=>{
  const {ASPECT,check,dist2,STEP}=K
  const ground={water:'Wasser',land:'Land aufschütten',hill:'Hügel',mountain:'Berg',road:'Landstrasse',paving:'Pflasterweg',valley:'Senke',forest:'Wald',glade:'Lichtung'}
  const conditions={time:'Zeit in Sekunden',area:'Einheit am Ort',age:'Zeitalter erreicht',people:'Siedler vorhanden',stock:'Vorrat erreicht',built:'Gebäude fertig'}
  const effects={note:'Nachricht',stock:'Rohstoff liefern',unit:'Verstärkung',task:'Neuer Bauauftrag',win:'Szenario gewinnen'}
  const widths=[64,110,170,250]
  K.checkLandscape=(plan,point)=>{
    const paint=plan.paint??[],events=plan.events??[]
    check(Array.isArray(paint)&&paint.length<=192,K.t('Höchstens 192 Geländefelder pro Karte.'))
    for(const p of paint)check(point(p)&&widths.includes(p.radius)&&Object.hasOwn(ground,p.type),K.t('Ungültiger Geländepinsel.'))
    for(const p of paint)if(K.buildings[p.type]?.track)check(Number.isInteger(p.team)&&plan.homes[p.team],K.t('Wähle ein Reich für die Strasse.'))
    check(Array.isArray(events)&&events.length<=32,K.t('Höchstens 32 Ereignisse pro Szenario.'))
    for(const p of events){
      check(point(p)&&Object.hasOwn(conditions,p.when)&&Object.hasOwn(effects,p.what)&&Number.isInteger(p.team)&&plan.homes[p.team],K.t('Ungültiges Ereignis oder Reich.'))
      check(Number.isInteger(p.value)&&p.value>=1&&p.value<=({age:5,time:86400,people:200,built:100,area:600,stock:100000}[p.when]),K.t('Prüfe den Auslöser und dessen Wert.'))
      check(Number.isInteger(p.amount)&&p.amount>=1&&p.amount<=(p.what==='unit'?12:p.what==='task'?100:5000),K.t('Erlaube höchstens 12 Einheiten oder 5000 Rohstoffe.'))
      check(typeof p.text==='string'&&p.text.length<=150&&(p.what!=='note'||p.text.trim()),K.t('Gib einen Text mit höchstens 150 Zeichen ein.'))
      check(K.resources.includes(p.resource)&&K.sceneObjects.unit.includes(p.unit)&&K.sceneObjects.building.includes(p.building),K.t('Unbekanntes Objekt im Ereignis.'))
    }
  }
  // The same coastline function is used by pathfinding, rendering, docks
  // and save restoration. Index brush footprints for large maps.
  K.paintTerrain=(t,strokes,key,seed)=>{
    if(!strokes?.length)return
    const banks=[],relief=[],cell=(x,y)=>(Math.floor(y/256)+4)*512+Math.floor(x/256)+4
    let water=false
    for(const p of strokes){
      const {x,y,radius:r,type}=p
      if(type==='forest'||type==='glade'||K.buildings[type]?.track)continue
      const index=(type==='water'||type==='land')?banks:relief
      if(type==='water')water=true
      for(let j=Math.floor((y-r-150)/256);j<=Math.floor((y+r+150)/256);j++)
        for(let i=Math.floor((x-r-150)/256);i<=Math.floor((x+r+150)/256);i++)(index[(j+4)*512+i+4]??=[]).push(p)
    }
    if(banks.length){
      const original=t.bank,wet=t.wet,shore=t.shore
      t.bank=(x,y)=>{
        let d
        if(original)d=original(x,y)
        else{
          d=Math.abs(t.riverX(y)-x)-t.waterRadius(y)
          const side=shore?.(y)
          if(side)d=Math.max(d,side.radius-Math.abs(x-side.x))
        }
        const list=banks[cell(x,y)]
        if(list)for(const p of list){
          const delta=Math.sqrt((x-p.x)**2+((y-p.y)/ASPECT)**2)-p.radius
          if(delta<150)d=p.type==='water'?Math.min(d,delta):Math.max(d,-delta)
        }
        return d
      }
      t.wet=(x,y,pad=0)=>banks[cell(x,y)]?t.bank(x,y)<pad:wet(x,y,pad)
      t.naval=t.naval||water
    }
    if(relief.length)t.paintHeight=(x,y,h)=>{
      const list=relief[cell(x,y)]
      if(list)for(const p of list){
        const d=((x-p.x)**2+((y-p.y)/ASPECT)**2)/(p.radius*p.radius)
        if(d<1)h+=((p.type==='hill'?88:p.type==='mountain'?165:0)-h)*(1-d)**2
      }
      return h
    }
    if((relief.length||banks.length)&&t.elevation)K.elevation(t,key,seed)
  }
  K.plantLandscape=(g,strokes)=>{
    if(!strokes?.length)return
    let total=0
    for(const [i,p] of strokes.entries()){
      if(K.buildings[p.type]?.track){
        if(!g.canBuild(p.team,p.type,p,true,true))g.addBuilding(p.type,p.team,p,true)
        continue
      }
      if(p.type==='mountain'){
        const w=Math.round(p.radius*1.25)
        check(g.decor.length<3550&&g.terrain.land(p.x,p.y)&&!g.terrain.onBridge(p.x,p.y)&&
          !g.structures.some(b=>K.edge(b,p)<w*.4+20)&&!g.units.some(u=>dist2(u,p)<(w*.42+26)**2)&&
          !g.relics.some(u=>dist2(u,p)<(w*.4+36)**2)&&!g.posts.some(u=>dist2(u,p)<(w*.45+80)**2),
          K.t('Halte bei Bergen Abstand zu Wasser, Siedlungen und Reliquien.'))
        g.nodes=g.nodes.filter(n=>{
          if(dist2(n,p)>(w*.41+n.r)**2)return true
          g.byId.delete(n.id);return false
        })
        g.decor.push({type:'crag',style:'peak',x:p.x,y:p.y,w,solid:true})
        continue
      }
      if(!['forest','glade'].includes(p.type))continue
      const r=p.radius
      if(p.type==='glade'){
        g.nodes=g.nodes.filter(n=>{
          if(K.goods[n.type]!=='wood'||dist2(n,p)>r*r)return true
          g.byId.delete(n.id);return false
        })
        continue
      }
      const rnd=K.random(g.seed^Math.imul(17+i,0x724a351))
      const n=Math.round(r*r/640)
      for(let j=0;j<n;j++){
        const a=rnd()*6.283185,d=Math.sqrt(rnd())*r,point={x:p.x+d*K.cos(a),y:p.y+d*K.sin(a)*ASPECT}
        if(!g.terrain.inside(point.x,point.y,24)||g.terrain.wet(point.x,point.y,24)||g.terrain.onBridge(point.x,point.y))continue
        if(g.structures.some(b=>K.edge(b,point)<52)||g.units.some(u=>dist2(u,point)<48**2)||
          g.relics.some(u=>dist2(u,point)<75**2)||g.posts.some(u=>dist2(u,point)<105**2)||
          g.nodes.some(u=>dist2(u,point)<(u.r+19)**2)||g.decor.some(u=>u.solid&&dist2(u,point)<(u.w*.36+18)**2))continue
        check(++total<=2300&&g.nodes.length<12450,K.t('Der Wald ist zu gross. Entferne einige Pinselfelder.'))
        const fir=rnd()<.6
        g.nodes.push(g.create({kind:'node',type:fir?'fir':'oak',x:point.x,y:point.y,r:13,team:-1,w:fir?74:82,amount:180,flip:rnd()>.5}))
      }
    }
  }
  // Every designed event is declarative. Neither the editor nor the game
  // evaluates JavaScript from a file. Fired ticks are part of the checkpoint.
  function triggered(g,e){
    const t=g.teams[e.team]
    if(t.out)return false
    switch(e.when){
      case 'time':return g.tick*STEP>=e.value
      case 'area':return g.units.some(u=>u.team===e.team&&u.hp>0&&dist2(u,e)<=e.value**2)
      case 'age':return t.age>=e.value
      case 'people':return g.people(e.team,'villager').length>=e.value
      case 'built':return g.list(e.team,e.building,true).length>=e.value
      case 'stock':return t.resources[e.resource]>=e.value
    }
    return false
  }
  K.eventSummary=e=>{
    const stock=K.names[e.resource]
    const test={time:K.fmt(e.value),area:K.t('Einheit im Umkreis')+' '+e.value,age:K.t('Zeitalter')+' '+K.roman[e.value],people:e.value+' '+K.t('Siedler',e.value!==1),
      built:e.value+' × '+K.buildings[e.building].name,stock:e.value+' '+stock}[e.when]
    const effect={note:e.text,task:K.phrase('{0} × {1} errichten',e.amount,K.buildings[e.building].name),stock:'+'+e.amount+' '+stock,unit:'+'+e.amount+' × '+K.units[e.unit].name,win:K.t('Sieg')}[e.what]
    return K.colorNames[e.team]+' · '+test+' → '+effect
  }
  K.runEvents=g=>{
    const s=g.scenario
    if(!s.plan.events?.length||g.tick%10!==0)return
    for(const [i,e] of s.plan.events.entries()){
      if(s.fired[i]&&e.what==='task'&&!s.done?.[i]){
        const n=g.list(e.team,e.building,true).length
        if(n>=s.baseline[i]+e.amount){
          s.done[i]=g.tick
          g.tell(e.team,K.msg('Auftrag abgeschlossen. {0} · +100 Gold',K.buildings[e.building].name),'gold',e)
          g.credit(g.teams[e.team],'gold',100)
        }
      }
      if(s.fired[i]||!triggered(g,e))continue
      const id=e.team,t=g.teams[id]
      if(e.what==='task')s.baseline[i]=g.list(id,e.building,true).length
      if(e.what==='stock')g.credit(t,e.resource,e.amount)
      if(e.what==='unit'){
        if(g.pop(id)+g.reserved(id)+e.amount>g.limit)continue
        const points=[]
        for(let j=0;j<285&&points.length<e.amount;j++){
          const d=11*Math.sqrt(j),a=j*2.4
          const p={x:e.x+d*K.cos(a),y:e.y+d*K.sin(a)*ASPECT}
          if(g.nav.free(p.x,p.y,id)&&g.terrain.land(p.x,p.y)&&!points.some(q=>dist2(p,q)<29**2)&&!g.units.some(q=>dist2(p,q)<24**2))points.push(p)
        }
        if(points.length<e.amount)continue
        for(const p of points)g.addUnit(e.unit,id,p)
      }
      s.fired[i]=g.tick
      if(g.humans.includes(id))g.event('notice',e,{to:id,scenarioEvent:i,
        text:e.text||K.eventSummary(e),icon:e.what==='stock'?e.resource:'flag'})
      if(e.what==='win'){g.finish(id,'event');return}
    }
  }
  K.reachableCoasts=(g,id)=>{
    const unit=g.people(id,'villager')[0],out=new Set()
    if(!g.sea||!unit)return out
    for(const p of g.harborSites(id,{x:g.W*.5,y:g.H*.5})){
      const lake=g.lake(g.sea.closest(p))
      if(lake&&!out.has(lake)&&!g.canBuild(id,'dock',p,false,true)&&g.nav.route(unit,p.land,21).length)out.add(lake)
    }
    return out
  }
  Object.assign(K,{ground,conditions,effects,widths})
})(globalThis.KF)
