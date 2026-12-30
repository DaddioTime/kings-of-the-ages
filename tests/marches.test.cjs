'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
const make=opts=>new K.Game({map:'plains',seed:1552,procedural:true,humans:[0,1],size:'small',stocks:'rich',startAge:4,housing:25,victory:'conquest',...opts})
function play(g,secs){
  g.begin()
  for(let i=0;i<Math.round(secs/K.STEP);i++)g.step()
}
function plain(g){
  const h=g.home()
  g.nodes=g.nodes.filter(n=>K.dist(h,n)>930)
  g.nav.resources()
  const {u,v}=K.grid(h)
  return (x,y)=>K.project(Math.floor(u)+.5+x,Math.floor(v)+.5+y)
}
function tree(g,p,type='fir',w=90){
  const o=g.create({...p,kind:'node',type,r:Math.round(w*.16),w,amount:540,team:-1})
  g.nodes.push(o)
  return o
}
function line(g,p,q){
  for(const o of K.wallLine(p,q))g.addBuilding('wall',0,o,true)
}
function reaches(g,p,q,team=1){
  const start=g.nav.closest(p,p,team),end=g.nav.closest(q,q,team)
  const path=g.nav.route({...start,team,kind:'unit',type:'scout',job:'walk'},end)
  return K.dist(path.at(-1)||start,end)<7
}
test('Wall am Waldrand · Kronen im Abstand zweier Rasterfelder und beide Enden schliessen. Erst die Rodung öffnet einen Durchgang',()=>{
  for(const rotate of [false,true])for(const dx of [-4,0,4]){
    const g=make(),raw=plain(g),p=rotate?(x,y)=>raw(y,x):raw
    line(g,p(-7,-7),p(7,-7))
    for(const x of [-7,7])line(g,p(x,-6),p(x,7))
    const wood=[-5,-3,-1,1,3,5].map((x,i)=>{
      const at=p(x,7);at.x+=dx;at.y+=i%2?1:-1
      return tree(g,at,i%2?'oak':'fir')
    })
    g.nav.resources();g.rebuild()
    const a=p(-1,12),b=p(-1,4)
    assert.equal(reaches(g,a,b),false)
    const walkers=Array.from({length:8},(_,i)=>g.addUnit('scout',1,g.nav.closest(p(i-4,10+i%3))))
    K.issue(g,1,{action:'move',ids:walkers.map(u=>u.id),point:b})
    play(g,6)
    for(const u of walkers)assert.ok((rotate?K.grid(u).u:K.grid(u).v)>(rotate?K.grid(b).u:K.grid(b).v)+2,'Einheit schlüpfte durch das Gehölz')
    const loaded=new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
    assert.equal(reaches(loaded,a,b),false)
    wood[2].amount=0;g.nav.resources()
    assert.equal(reaches(g,a,b),true)
  }
})
test('Ein Baum am Ende eines Mauerzugs verbindet beide Hälften. Ein entfernter Baum und eine gerodete Stelle lassen den Weg frei',()=>{
  const g=make(),p=plain(g)
  line(g,p(-7,-7),p(7,-7))
  for(const x of [-7,7])line(g,p(x,-6),p(x,7))
  line(g,p(-6,7),p(-2,7));line(g,p(6,7),p(2,7))
  const treeAtTip=tree(g,p(0,7),'oak',97)
  g.nav.resources()
  assert.ok(!reaches(g,p(1,11),p(1,4)))
  treeAtTip.amount=0
  tree(g,p(0,11),'oak',97)
  g.nav.resources()
  assert.ok(reaches(g,p(-2,10),p(1,4)))
})
test('Tor am Waldrand · der Anschluss bleibt nach dem Umbau dicht. Verbündete passieren nur die freigegebene Öffnung',()=>{
  for(const swap of [false,true])for(const material of ['wall','palisade']){
    const g=make({fog:false,mode:'teams',humans:[0,1,2,3]}),raw=plain(g)
    const p=swap?(x,y)=>raw(y,x):raw
    line(g,p(-7,-7),p(7,-7))
    for(const x of [-7,7])line(g,p(x,-6),p(x,7))
    line(g,p(-6,7),p(-2,7));line(g,p(6,7),p(2,7))
    const trunk=tree(g,p(0,7),'oak',97)
    const wall=g.barrierAt(0,p(2,7))
    wall.type=material
    g.nav.resources()
    const gateType=K.buildings[material].gateType
    const point=p(2,7)
    assert.equal(g.gatePosition(0,gateType,point).error,undefined)
    wall.type=gateType;wall.locked=true
    g.rebuild()
    const friend=g.teams.find(t=>t.id!==0&&g.allied(t.id,0)).id
    const foe=g.teams.find(t=>g.hostile(t.id,0)).id
    const a=p(1,11),b=p(1,3)
    assert.ok(g.wallSurvey(0).contacts.some(c=>c.b===wall&&c.trunk===trunk))
    assert.ok(g.nav.contacts.get(wall.id)?.includes(trunk))
    for(const id of [0,friend,foe])assert.equal(reaches(g,a,b,id),false)
    g.toggleGate(wall)
    assert.ok(g.nav.free(wall.x,wall.y,friend))
    for(const id of [0,friend])assert.ok(reaches(g,a,b,id))
    assert.equal(reaches(g,a,b,foe),false)
    g.toggleGate(wall)
    assert.equal(reaches(g,a,b,0),false)
    trunk.amount=0;g.checkClearing(trunk)
    assert.ok(reaches(g,a,b,foe))
  }
})
test('Grosse Armee · 80 Einheiten teilen die Suche vor einer geschlossenen Stadtmauer',()=>{
  for(const action of ['march','attack']){
    const g=make({size:'giant'}),town=g.home(1)
    g.teams[1].resources.stone=5000
    const plan=g.wallPlan(1,'wall',town,town,true,true)
    assert.equal(plan.error,'')
    for(const p of plan.tiles)g.addBuilding(p.type,1,p,true)
    g.rebuild()
    const army=Array.from({length:80},(_,i)=>g.addUnit('knight',0,g.nav.closest(g.local(0,118+i%8*22,(Math.floor(i/8)-4)*23))))
    const r=K.issue(g,0,{action,point:{x:town.x,y:town.y},ids:army.map(u=>u.id),target:town.id})
    assert.ok(!r.error)
    let worst=0
    for(let j=0;j<30;j++){g.step();worst=Math.max(worst,g.nav.work)}
    assert.ok(worst<120000,'Zu viele einzeln berechnete Suchfelder je Schritt: '+worst)
    assert.ok(army.every(u=>u.breach&&K.isBarrier(g.get(u.breach).type)||u.walking||u.routeWait))
  }
})
test('Die Vorschau misst Umwege am Waldrand vor dem Bau. Sie verändert weder Spielstand noch Wege',()=>{
  const g=make({fog:false}),p=plain(g),from=p(-8,7),to=p(8,7)
  tree(g,from);tree(g,to)
  g.nav.resources();g.rebuild()
  const plan=g.wallPlan(0,'wall',from,to,true)
  assert.equal(plan.error,'')
  const work=g.nav.work,before=K.worldStamp(g.snapshot())
  const original=g.nav.cells.slice(),occupied=g.nav.occupant.slice()
  const {contacts,around}=g.wallSurvey(0,plan.tiles)
  assert.equal(contacts.length,2)
  const overlay=g.nav.projectWalls(0,plan.tiles)
  const orange=contacts.map(({b})=>overlay.bypass(b,around,0))
  for(const path of orange){
    assert.ok(path.length>6)
    for(const [i,p] of path.entries())if(i)assert.ok(overlay.clearLine(path[i-1],p,1))
  }
  assert.equal(g.nav.work,work)
  assert.equal(K.worldStamp(g.snapshot()),before)
  assert.deepEqual(g.nav.cells,original)
  assert.deepEqual(g.nav.occupant,occupied)
  const {error}=g.startSites(0,plan.tiles,plan.cost,g.people(0,'villager'),false)
  assert.ok(!error,error)
  assert.deepEqual(g.nav.cells,overlay.cells)
  for(const path of orange)for(const [i,p] of path.entries())if(i)assert.ok(g.nav.clearLine(path[i-1],p,1))
})
test('Mauerprobe zeichnet nur wirklich begehbare Umwege und berücksichtigt den Wald sowie einen gefällten Baum',()=>{
  const g=make({fog:false}),p=plain(g)
  line(g,p(-7,-7),p(7,-7))
  for(const x of [-7,7])line(g,p(x,-6),p(x,7))
  const wood=[-5,-3,-1,1,3,5].map(x=>tree(g,p(x,7)))
  g.nav.resources()
  const piece=g.barrierAt(0,p(-7,7)),survey=g.wallSurvey(0)
  assert.ok(survey.contacts.some(({b})=>b===piece))
  assert.deepEqual(g.nav.bypass(piece,survey.around),[])
  const work=g.nav.work
  wood[1].amount=0;g.checkClearing(wood[1])
  assert.ok(g.events.some(e=>JSON.stringify(e).includes('Neuer Durchgang am Waldrand')))
  assert.ok(g.wallSurvey(0).contacts.some(({b})=>b===piece))
  const [hole]=g.breaches()
  assert.ok(hole?.path?.length)
  const patch=g.sealQuote(0,hole)
  assert.ok(patch.tiles.length,'Das gefällte Holz lässt sich durch eine Mauer ersetzen')
  const seal=g.nav.projectWalls(0,patch.tiles)
  assert.deepEqual(seal.bypass(piece,survey.around),[])
  const detour=g.nav.bypass(piece,g.wallSurvey(0).around)
  assert.ok(detour.length>5)
  for(let i=0;i<detour.length;i++){
    const q=detour[i]
    assert.ok(g.nav.free(q.x,q.y,1))
    if(i)assert.ok(g.nav.clearLine(detour[i-1],q,1))
  }
  assert.equal(work,g.nav.work,'Die Anzeige darf das Budget der Wegsuche nicht verbrauchen')
  wood[0].amount=0;g.checkClearing(wood[0])
  assert.ok(g.wallSurvey(0).open.includes(piece))
  assert.ok(g.events.some(e=>JSON.stringify(e).includes('Mauerende freigelegt')))
})
test('Gerade, schräge und waagrechte Mauerzüge melden die jeweils fehlende Zelle, auch in der Vorschau',()=>{
  for(const [u,v] of [[1,0],[0,1],[1,-1],[1,1]]){
    const g=make({fog:false}),p=plain(g)
    const points=K.wallLine(p(-5*u,-5*v+7),p(5*u,5*v+7))
    const hole=Math.floor(points.length/2)
    for(const [i,at] of points.entries())if(i!==hole)g.addBuilding('wall',0,at,true).wallRun=212
    g.rebuild()
    const {gaps}=g.wallSurvey(0)
    assert.equal(gaps.length,1)
    assert.ok(K.dist(gaps[0],points[hole])<1)
    const preview=g.wallSurvey(0,[{...points[hole],type:'wall'}])
    assert.equal(preview.gaps.length,0)
    assert.equal(preview.open.length,2)
  }
})
test('Aufstieg II erhält Torzustand, Schadensanteil, Kosten und angefangene Holzbaustellen',()=>{
  const g=make({startAge:1}),p=plain(g)
  const wall=g.addBuilding('palisade',0,p(6,0),true)
  const gate=g.addBuilding('woodGate',0,p(6,1),true)
  const site=g.addBuilding('palisade',0,p(6,2))
  const other=g.addBuilding('palisade',1,p(6,3),true)
  gate.locked=true;wall.hp*=.6
  g.rebuild()
  const resources={...g.teams[0].resources}
  g.completeOrder(g.home(),{type:'age',age:2,choice:0})
  assert.equal(wall.type,'wall')
  assert.ok(Math.abs(wall.hp/g.stats(wall).max-.6)<.005)
  assert.equal(gate.type,'gate');assert.equal(gate.locked,true)
  assert.equal(other.type,'palisade');assert.equal(site.type,'palisade')
  assert.equal(site.ashlar,true);assert.deepEqual(g.teams[0].resources,resources)
  const loaded=new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
  const built=loaded.get(site.id)
  loaded.construct(loaded.people(0,'villager')[0],built)
  play(loaded,36)
  assert.ok(built.done)
  assert.equal(built.type,'wall');assert.ok(!built.ashlar)
  assert.ok(!loaded.nav.free(gate.x,gate.y,0))
})
test('Erkundete Fernbaustelle bleibt trotz fehlender Sicht erlaubt. Dunkles Gelände bleibt gesperrt',()=>{
  const g=make({fog:true,size:'large'}),h=g.home(),scout=g.people(0,'scout')[0]
  const a=K.snap('wall',{x:h.x+1500,y:h.y-150}),b=K.snap('wall',{x:a.x+1090,y:a.y+175})
  g.nodes=g.nodes.filter(n=>K.dist(a,n)>1640);g.nav.resources()
  assert.ok(!g.charted(a))
  assert.match(g.canBuild(0,'wall',a),/Erkunde/)
  const path=K.wallLine(a,b)
  for(const p of path){Object.assign(scout,p);g.vision.update()}
  Object.assign(scout,{x:h.x,y:h.y+155});g.vision.update()
  assert.ok(!g.visible(a)&&g.charted(a))
  const plan=g.wallPlan(0,'wall',a,b,true)
  assert.equal(plan.error,'');assert.ok(plan.tiles.length>32)
  assert.ok(plan.tiles.some(o=>o.type==='gate'))
  const r=K.issue(g,0,{action:'build',start:a,point:b,withGate:true,type:'wall',ids:[g.people(0,'villager')[0].id]})
  assert.ok(!r.error,r.error);assert.equal(r.sites.length,plan.tiles.length)
})
test('Nur eigene Entwürfe verschieben, keine zweite Buchung, Reihenfolge und Bautrupp bleiben erhalten',()=>{
  const g=make({fog:false}),p=plain(g),t=g.teams[0]
  const cmd=(action,rest={},id=0)=>K.issue(g,id,{action,...rest})
  const at=i=>K.snap('house',p(i,7))
  for(const i of [-5,0])assert.equal(cmd('sketch',{type:'house',point:at(i)}).n,1)
  const crew=[g.people(0,'villager')[1].id]
  assert.equal(cmd('planWork',{choice:1,ids:crew}).n,1)
  const before=JSON.stringify(t.layout),stock={...t.resources}
  for(const [point,target,id] of [[at(0),1,0],[at(5),3,0],[at(5),1,1],[g.home(),1,0]]){
    assert.ok(cmd('movePlan',{point,target},id).error)
    assert.equal(JSON.stringify(t.layout),before)
  }
  assert.equal(cmd('movePlan',{point:at(5),target:1}).n,1)
  const expected=JSON.parse(before)
  Object.assign(expected.items[0],at(5))
  assert.deepEqual(t.layout,expected);assert.deepEqual(t.resources,stock)
  const loaded=new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
  assert.deepEqual(loaded.teams[0].layout,expected)
  play(loaded,2)
  assert.ok(loaded.list(0,'house').some(b=>K.dist(b,at(5))<1&&b.planLot===1))
})
test('Alte Einzelpartie wechselt auf Wunsch ohne Kartenwechsel. Die Umstellung bleibt wiederholbar',()=>{
  const g=make({humans:[0],marches:false}),wall=g.addBuilding('palisade',0,g.local(0,200,140),true)
  g.rebuild()
  const oldSave=K.validateSnapshot(g.snapshot()),restored=new K.Game({snapshot:oldSave})
  assert.ok(!restored.settings.marches)
  const before=restored.nodes.map(({id,type,x,y,amount})=>({id,type,x,y,amount})),record=new K.Recorder(restored)
  assert.ok(K.canAdoptMarches(restored,0))
  assert.ok(!K.issue(restored,0,{action:'adoptMarches'}).error)
  assert.equal(restored.get(wall.id).type,'wall')
  // Keep every deposit and its stock. A roaming animal whose previous
  // position is now inside the thicket must be on the nearest free tile.
  assert.equal(restored.nodes.length,before.length)
  for(const old of before){
    const {id,type,x,y,amount}=restored.get(old.id)
    const ground=K.wild(old.type)&&old.amount>0?restored.nav.closest(old,old,0):old
    assert.deepEqual({id,type,x,y,amount},{...old,x:ground.x,y:ground.y})
  }
  assert.ok(!K.canAdoptMarches(restored,0))
  play(restored,2)
  const tape=record.export(restored),replay=new K.Replay(tape)
  replay.seek(tape.end)
  assert.ok(replay.verified)
  const copy=new K.Game({snapshot:K.validateSnapshot(restored.snapshot())})
  assert.equal(copy.settings.marches,true)
  assert.equal(copy.settings.weather,'clear')
  assert.equal(K.worldStamp(copy.snapshot()),K.worldStamp(restored.snapshot()))
  assert.ok(!K.canAdoptMarches(make({marches:false}),0))
})
test('Siedler entlassen gibt Platz frei, kein Verlust bei ungültiger Auswahl',()=>{
  const g=make(),king=g.addUnit('king',0,g.local(0,220,44))
  const u=g.people(0,'villager')[0],v=g.people(1,'villager')[0],pop=g.pop(0)
  const retire=ids=>K.issue(g,0,{action:'dismiss',ids})
  for(const ids of [[],[u.id,v.id],[u.id,king.id],[u.id,u.id],[u.id,333333]]){
    assert.ok(retire(ids).error);assert.equal(g.pop(0),pop)
  }
  const old=structuredClone(g.teams[0].stats)
  assert.ok(!retire([u.id]).error)
  assert.equal(g.pop(0),pop-1)
  assert.deepEqual(g.teams[0].stats,old)
})
test('Übertritt erklärt den Frieden, fehlende Forschung, Erholungszeit, Reliquie und vollen Wohnraum',()=>{
  const g=make({peace:20,housing:5}),u=g.addUnit('healer',0,g.local(0,130,23))
  const report=()=>g.conversionIssue(0,[u])
  g.clock=959;assert.match(report(),/04:01 Friedenszeit/)
  g.clock=1200;assert.match(report(),/Überzeugung/)
  g.teams[0].learned.push('faith');assert.match(report(),/Wohnplatz/)
  g.addBuilding('house',0,g.local(0,280,30),true)
  u.rest=g.clock+35;assert.match(report(),/35 s Erholung/)
  u.relic=g.relics[0].id;assert.match(report(),/Reliquie/)
  delete u.relic;g.clock+=35;assert.equal(report(),'')
})


test('Königsforst · grosse zusammenhängende Bestände, Obst nur beim Dorf, drei bis fünf Felder je Vorkommen',()=>{
  for(const seed of [47,1552,780]){
    const g=make({map:'highwood',seed}),plain=make({seed})
    const wood=w=>w.nodes.filter(n=>K.goods[n.type]==='wood')
    const trees=wood(g)
    assert.ok(trees.length>wood(plain).length*1.6)
    assert.ok(trees.every(n=>n.amount>=540))
    assert.ok(trees.filter(n=>g.nav.understory.has(n.id)).length>trees.length*.68)
    assert.equal(g.nodes.filter(n=>n.type==='berries').length,6)
    for(const h of g.homes)assert.equal(g.nodes.filter(n=>n.type==='berries'&&K.dist(h,n)<370).length,3)
    for(const kind of ['rock','vein']){
      const ore=new Set(g.nodes.filter(n=>n.type===kind))
      assert.ok(ore.size>=6)
      while(ore.size){
        const group=[ore.values().next().value]
        ore.delete(group[0])
        for(const o of group)for(const n of ore)if(K.dist(o,n)<66){
          group.push(n);ore.delete(n)
        }
        assert.ok(group.length>=3&&group.length<=5,kind+' '+seed+' · '+group.length)
      }
    }
    assert.equal(g.settings.weather,'clear')
  }
})
test('Computer · baut nach dem Verlust der Hauptstadt beim neuen Dorf weiter',()=>{
  const g=make({humans:[0],size:'medium',housing:5,startAge:5,fog:true,peace:20})
  const t=g.teams[1],h=g.home(1),old={x:h.x,y:h.y}
  Object.assign(h,K.snap('hall',{x:g.W*.45,y:g.H*.72}))
  assert.ok(K.dist(old,h)>1350)
  t.ai.opened=true
  g.nodes=g.nodes.filter(n=>K.dist(n,h)>810)
  const settlers=g.people(1,'villager')
  while(settlers.length<5)settlers.push(g.addUnit('villager',1,h))
  for(const [i,u] of g.people(1).entries())Object.assign(u,{x:h.x+i*34-86,y:h.y+82})
  g.nav.resources();g.rebuild();g.vision.update()
  assert.ok(!g.visible(old,1)&&g.charted(old,1))
  assert.ok(g.pop(1)>=g.cap(1))
  K.plan(g,1)
  const site=g.list(1,'house')[0]
  assert.ok(site&&K.dist(site,h)<680&&K.dist(site,old)>1000)
  assert.ok(g.people(1,'villager').some(u=>u.job==='build'&&u.target===site.id))
  play(g,90)
  assert.ok(g.cap(1)>5&&g.pop(1)>6,'Die neue Siedlung muss wieder wachsen können')
})
function remnant(type,options={}){
  const g=make({humans:[0],peace:0,...options})
  const id=1
  const building=g.addBuilding(type,id,K.snap(type,g.local(id,230,55)),true)
  const house=g.addBuilding('house',id,K.snap('house',g.local(id,-230,-75)),true)
  g.home(id).hp=0
  for(const u of g.people(id))u.hp=0
  g.cleanup()
  return {g,building,house,id,t:g.teams[id]}
}
test('Computer · letzte Ausbildungsstätte nutzt nur vorhandenen Wohnraum und bezahlt die Ausbildung',()=>{
  for(const type of ['barracks','stable','range','castle','workshop']){
    const {g,id,t,building}=remnant(type)
    const res={...t.resources}
    assert.ok(!g.home(id)&&g.hasProduction(id)&&g.pop(id)===0)
    K.plan(g,id)
    const order=building.queue[0]
    assert.ok(order&&K.units[order.type].attack,type)
    for(const k of K.resources)assert.equal(t.resources[k],res[k]-(order.cost[k]||0))
    K.plan(g,id)
    assert.equal(g.reserved(id),1)
    play(g,order.time+1)
    assert.equal(g.pop(id),1)
    assert.ok(!t.out)
  }
  for(const reason of ['legacy','human','standard','housing','cost']){
    const {g,id,t,building,house}=remnant('barracks')
    if(reason==='legacy')g.settings.marches=false
    if(reason==='human')g.humans=[0,1]
    if(reason==='standard')g.settings.victory='standard'
    if(reason==='housing')house.hp=0
    if(reason==='cost')for(const k of K.resources)t.resources[k]=0
    K.plan(g,id)
    assert.equal(building.queue.length,0)
  }
})
test('Computer · Späher suchen auch an allen vier Kartenrändern, ohne versteckte Häuser zu orten',()=>{
  function orders(moved){
    const g=make({humans:[0],startAge:3,peace:0,fog:true,map:'highwood',size:'large'})
    const id=1,ai=g.teams[id].ai,h=g.home(id),home=g.home(0),box=g.terrain.box
    if(moved)Object.assign(home,K.snap('hall',g.local(0,220,450)))
    for(let j=0;j<10;j++)g.addUnit('scout',id,h)
    g.vision.update()
    assert.ok(!g.enemy(id))
    ai.round=4
    ai.opened=true
    const positions=[]
    const original=g.send.bind(g)
    g.send=(unit,p,march)=>{
      if(unit.type==='scout'&&march)positions.push([p.x,p.y])
      return original(unit,p,march)
    }
    for(let i=0;i<16;i++){
      g.clock=(121+i)*g.strategy(id).planning
      g.tick=Math.round(g.clock/K.STEP)
      ai.wave=g.clock+45
      for(const u of g.army(id))g.setJob(u,'idle')
      K.plan(g,id)
    }
    assert.ok(positions.length>=12,positions.length)
    for(const [x,y] of positions)assert.ok(x>=box.left&&x<=box.right&&y>=box.top&&y<=box.bottom)
    for(const side of ['left','right','top','bottom']){
      const axis=side==='top'||side==='bottom'?1:0
      assert.ok(positions.some(p=>Math.abs(p[axis]-box[side])<180),side)
    }
    return positions
  }
  assert.deepEqual(orders(false),orders(true))
})
test('Computer · reserviert einen Acker, sobald nahe Nahrung knapp wird, auch wenn weiter weg noch Tiere leben',()=>{
  for(const abundant of [true,false]){
    const g=make({humans:[0],startAge:2,peace:0})
    g.addBuilding('mill',1,K.snap('mill',g.local(1,-89,102)),true)
    for(let i=0;i<2;i++)g.addUnit('villager',1,g.local(1,130,15*i))
    if(!abundant)for(const n of g.nodes){
      if(K.goods[n.type]==='food'&&K.dist(n,g.home(1))<375)n.amount=0
    }
    g.nav.resources();g.rebuild()
    assert.ok(g.nodes.some(n=>K.goods[n.type]==='food'&&n.amount>0))
    const w=g.people(1,'villager')
    g.assess(g.teams[1],w,[],false)
    assert.equal(g.list(1,'farm').length,abundant?0:1)
    if(!abundant)assert.ok(w.some(u=>u.job==='build'))
  }
})
test('Computer · erkennt Langbögen und Elefanten, hält Heiler geschützt und marschiert im Wald enger',()=>{
  for(const map of ['plains','highwood']){
    const g=make({map,humans:[0],peace:0,fog:false})
    const t=g.teams[1]
    for(let i=0;i<3;i++)g.addUnit('yeoman',0,g.local(0,110,27*i))
    K.observe(g,1)
    assert.equal(t.ai.style,'antiBow')
    const group=Array.from({length:6},(_,i)=>g.addUnit('knight',1,g.local(1,120,20*i)))
    g.marchTogether(group,g.home(0))
    assert.ok(group.every(u=>u.formation===(map==='highwood'?'box':'wings')))
    group.push(g.addUnit('healer',1,g.local(1,140,41)))
    g.marchTogether(group,g.home(0))
    assert.ok(group.every(u=>u.formation==='box'))
    for(let i=0;i<6;i++)g.addUnit('elephant',0,g.local(0,150,22*i))
    K.observe(g,1)
    assert.equal(t.ai.style,'antiHorse')
  }
})

test('Am Waldtor · 96 Personen bleiben draussen und passieren die freigegebene Engstelle in Etappen',()=>{
  const data=require('../tools/waldtor.cjs').create(),g=new K.Game({snapshot:data.game})
  const gate=g.get(data.groups[2][0]),h=g.home(),army=data.groups[1].map(i=>g.get(i))
  const move=()=>assert.ok(!K.issue(g,0,{action:'move',ids:data.groups[1],point:{x:h.x,y:h.y+157}}).error)
  const inside=()=>army.filter(u=>u.y<gate.y).length
  move()
  play(g,20)
  assert.equal(inside(),0)
  assert.equal(gate.locked,true)
  assert.ok(!K.issue(g,0,{action:'gate',target:gate.id}).error)
  move()
  let peak=0,resumed
  const entered=new Set()
  for(let i=0;i<650;i++){
    const prev=army.map(u=>u.y)
    g.step()
    if(i===80)resumed=new K.Game({snapshot:K.validateSnapshot(structuredClone(g.snapshot()))})
    else if(resumed)resumed.step()
    for(const [j,u] of army.entries())if(prev[j]>=gate.y&&u.y<gate.y){
      assert.ok(Math.abs(u.x-gate.x)<27,'Nur das Tor darf durchquert werden')
      entered.add(u.id)
    }
    peak=Math.max(peak,army.filter(u=>K.dist(u,gate)<28).length)
    if(i===120)assert.ok(inside()>0&&inside()<70)
  }
  assert.equal(entered.size,96)
  assert.equal(inside(),96)
  assert.ok(peak<=10,'Gedränge im Torbogen · '+peak)
  assert.equal(K.worldStamp(resumed.snapshot()),K.worldStamp(g.snapshot()))
})

test('Doppeltanne am Mauerende · bei lockerer Baumreihe bleiben acht Schützen auf ihrer Seite, bis die Lichtung frei ist',()=>{
  const woodline=require('../tools/woodline.cjs')
  // With the old rule the same command crossed the stand in both directions.
  for(const enter of [true,false]){
    const old=woodline(K,{current:false,enter})
    assert.ok(!old.move().error)
    play(old.g,12)
    assert.ok(old.crew.every(u=>old.inside(u)===enter))
  }
  for(const direction of [1,-1])for(const zoom of [2.16,2.2,2.23])for(const enter of [false,true]){
    const {g,trees,tip,crew,inside,move}=woodline(K,{enter,direction,zoom})
    const connected=g.wallSurvey(0)
    assert.ok(connected.contacts.some(c=>c.b===tip&&c.trunk===trees[1]))
    assert.equal(g.nav.bypass(tip,connected.around).length,0)
    const go=closed=>{
      assert.ok(!move().error)
      for(let step=0;step<255;step++){
        const from=crew.map(({x,y})=>({x,y}))
        g.step()
        for(const [i,u] of crew.entries()){
          assert.ok(g.nav.free(u.x,u.y,u.team)&&g.nav.clearLine(from[i],u,u.team))
          if(closed)assert.notEqual(inside(u),enter)
        }
      }
    }
    go(true)
    trees[2].amount=0
    g.checkClearing(trees[2])
    assert.ok(g.nav.bypass(tip,connected.around).length)
    go(false)
    assert.ok(crew.every(u=>inside(u)===enter))
  }
  // A real exit outside the last oak must still be traversable.
  const open=woodline(K,{closed:false})
  assert.ok(open.g.nav.bypass(open.tip,open.g.wallSurvey(0).around).length)
  assert.ok(!open.move().error)
  play(open.g,12)
  assert.ok(open.crew.every(open.inside))
})
test('Angriff auf den Waldhof · Einlass erst durch ein zerstörtes Mauerstück',()=>{
  const woodline=require('../tools/woodline.cjs')
  for(const direction of [1,-1])for(const fog of [true,false])for(const action of ['attack','march']){
    const {g,inside,target,at,crew,tip}=woodline(K,{direction,fog})
    g.settings.peace=0
    for(const u of crew)u.hp=0
    g.cleanup()
    const p=g.nav.closest(target),resident=g.addUnit('villager',0,p)
    resident.stance='passive'
    assert.ok(inside(resident))
    const walls=g.structures.filter(b=>b.type==='wall'&&K.dist(b,tip)<500)
    const group=Array.from({length:64},(_,i)=>{
      const q=at(375+54*(i%8),-60-50*Math.floor(i/8))
      return g.addUnit(i%3===0?'knight':'guard',1,g.nav.closest(q,q,1))
    })
    assert.ok(!group.some(inside))
    g.vision?.update()
    const ids=group.map(u=>u.id)
    const destination=action==='attack'?{target:resident.id}:{point:{x:p.x,y:p.y}}
    assert.ok(!K.issue(g,1,{action,ids,...destination}).error)
    let first
    for(let i=0;i<900&&!first;i++){
      const previous=group.map(({x,y})=>({x,y}))
      g.step()
      for(const [j,u] of group.entries())assert.ok(g.nav.clearLine(previous[j],u,1))
      first=group.find(inside)
    }
    assert.ok(first,'Der Angriff bleibt dauerhaft vor der Mauer stehen.')
    assert.ok(walls.some(b=>b.hp<=0&&K.dist(first,b)<K.tile),'Die erste Einheit muss durch eine echte Bresche kommen.')
  }
})
test('Sumpfland · wenn alle regulären Fundorte in dichten Beständen liegen, bleibt jede Reliquie erreichbar',()=>{
  const g=make({mode:'teams',map:'moors',size:'giant',seed:1538,fog:true,humans:[0,1,2,3]})
  assert.equal(g.relics.length,5)
  for(const r of g.relics){
    assert.ok(g.nav.free(r.x,r.y))
    for(const t of g.teams)assert.ok(g.nav.route(g.people(t.id,'villager')[0],r,33).length)
  }
})

test('Nachwachsender Wald schliesst keinen Durchgang über einer Einheit oder einer Reliquie',()=>{
  const {g,trees,crew}=require('../tools/woodline.cjs')(K)
  g.settings.regrow=true
  const [a,b]=trees.slice(1,3),u=crew[0],relic=g.relics[0]
  b.amount=0;b.sprout=1
  g.nav.resources()
  const p={x:(a.x+b.x)/2,y:(a.y+b.y)/2}
  const back={x:relic.x,y:relic.y},home=g.home(1)
  for(const o of crew)Object.assign(o,g.nav.closest(g.local(1,135,75),home,1))
  Object.assign(u,p)
  assert.ok(g.nav.free(u.x,u.y,1))
  g.clock=b.sprout;g.regrowTrees()
  assert.equal(b.amount,0)
  assert.ok(g.nav.free(u.x,u.y,1))
  Object.assign(u,g.nav.closest(g.local(1,138,67),home,1))
  Object.assign(relic,p)
  g.clock=b.sprout;g.regrowTrees()
  assert.equal(b.amount,0)
  Object.assign(relic,back)
  g.clock=b.sprout;g.regrowTrees()
  assert.ok(b.amount>0)
  assert.equal(g.nav.free(p.x,p.y,1),false)
})

test('Umstellen am Waldrand · bereits berechnete Wege aus 8.0 führen nach dem Laden nicht durch den Wald',()=>{
  for(const enter of [true,false]){
    const {g,crew,move,inside}=require('../tools/woodline.cjs')(K,{current:false,enter})
    assert.ok(!move().error)
    play(g,.8)
    // Save this as a solo game while the opposite side is still moving.
    // No new movement order is issued after the player opts in.
    g.humans=[0]
    const next=new K.Game({snapshot:K.validateSnapshot(g.snapshot())})
    const walkers=crew.map(u=>next.get(u.id))
    const tape=new K.Recorder(next)
    assert.ok(!K.issue(next,0,{action:'adoptMarches'}).error)
    for(let i=0;i<200;i++){
      const from=walkers.map(({x,y})=>({x,y}))
      next.step()
      for(const [j,u] of walkers.entries()){
        assert.notEqual(inside(u),enter)
        assert.ok(next.nav.clearLine(from[j],u,u.team))
      }
    }
    const data=tape.export(next),replay=new K.Replay(data)
    replay.seek(data.end)
    assert.ok(replay.verified)
  }
})

test('Holzfäller am Mauerende · die letzte Ladung öffnet den Weg und warnt den Spieler genau einmal',()=>{
  for(const direction of [1,-1])for(const fog of [true,false]){
    const {g,crew,at,trees,inside,move,tip}=require('../tools/woodline.cjs')(K,{direction,fog})
    const worker=g.addUnit('villager',0,g.nav.closest(at(782,388))),pine=trees[2]
    pine.amount=12
    worker.stance='passive'
    g.vision?.update()
    assert.ok(inside(worker))
    assert.ok(!move().error)
    play(g,4.75)
    assert.equal(crew.filter(inside).length,0)
    const bypass=()=>g.nav.bypass(tip,g.wallSurvey(0).around)
    assert.equal(bypass().length,0)
    assert.ok(!K.issue(g,0,{action:'harvest',ids:[worker.id],target:pine.id}).error)
    for(let i=0;i<480&&pine.amount>0;i++){
      assert.equal(crew.filter(inside).length,0)
      g.step()
    }
    assert.equal(pine.amount,0)
    assert.equal(worker.carry,12)
    assert.equal(g.events.filter(e=>JSON.stringify(e).includes('Neuer Durchgang am Waldrand')).length,1)
    assert.ok(bypass().length)
    assert.ok(!move().error)
    play(g,13)
    assert.ok(crew.every(inside))
  }
})

test('Bau am Doppeltannenrand · drei Siedler schliessen die Reihe in beiden Zugrichtungen auf demselben Feld',()=>{
  for(const direction of [1,-1])for(const reverse of [true,false]){
    const {g,at,tip,trees,move,crew,inside}=require('../tools/woodline.cjs')(K,{direction,fog:true})
    const prior=g.list(0,'wall').slice(0,10)
    const ends=[prior.at(-1),K.snap('wall',trees[1])]
    g.structures=g.structures.filter(b=>!prior.includes(b))
    const ids=[520,584,648].map(x=>g.addUnit('villager',0,g.nav.closest(at(x,526))).id)
    g.teams[0].resources.stone=70
    g.rebuild()
    g.vision.update()
    const [start,point]=reverse?ends.reverse():ends
    const preview=g.wallPlan(0,'wall',start,point)
    assert.ok(!preview.error&&preview.attached)
    const order=K.issue(g,0,{action:'build',point,start,ids,type:'wall'})
    assert.ok(!order.error,order.error)
    assert.equal(order.sites.length,10)
    assert.equal(g.teams[0].resources.stone,0)
    play(g,30)
    assert.ok(order.sites.every(b=>b.done))
    const first=order.sites.find(b=>K.dist2(b,tip)<1)
    const survey=g.wallSurvey(0)
    assert.ok(first&&survey.contacts.some(c=>c.b===first&&c.trunk===trees[1]))
    assert.equal(g.nav.bypass(first,survey.around).length,0)
    assert.ok(!move().error)
    play(g,16)
    assert.ok(!crew.some(inside))
  }
})
