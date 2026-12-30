'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
function play(g,time){
  g.begin()
  for(let i=0;i<Math.round(time/K.STEP)&&!g.result;i++)g.step()
}
function game(options={}){
  const g=new K.Game({humans:[0,1],...options})
  for(const t of g.teams)for(const k of K.resources)t.resources[k]=8000
  return g
}
function revive(g){return new K.Game({snapshot:g.snapshot(),me:g.me})}
function spot(g,id,type,center=g.home(id)||g.homes[id]){
  for(let i=0;i<220;i++){
    const r=i*2.8
    const p=K.snap(type,{x:center.x+Math.cos(2.4*i)*r,y:center.y+Math.sin(2.4*i)*r*K.ASPECT})
    if(!g.canBuild(id,type,p))return p
  }
  assert.fail('Freie Baufläche für '+type+' fehlt. '+g.canBuild(id,type))
}
function place(g,type,id=0){return g.addBuilding(type,id,spot(g,id,type),true)}
function issue(g,action,options={},id=0){return K.issue(g,id,{action,...options})}

test('07 · Zwei Zentren bilden parallel aus. Nur ein Aufstieg wird berechnet',()=>{
  const g=game({victory:'conquest'}),a=g.home(),t=g.teams[0]
  assert.match(g.canBuild(0,'hall'),/Burgenzeit/)
  t.age=3
  const b=place(g,'hall');place(g,'market');place(g,'castle')
  g.rebuild()
  assert.equal(g.enqueue(a,'villager'),'')
  assert.equal(g.enqueue(b,'villager'),'')
  play(g,13)
  assert.equal(g.people(0,'villager').length,5)
  assert.equal(g.enqueue(b,'age'),'')
  const stock={...t.resources}
  assert.match(g.enqueue(a,'age'),/bereits/)
  assert.deepEqual(t.resources,stock)
  a.hp=0;g.cleanup()
  assert.equal(g.home(),b)
  const worker=g.people(0,'villager')[0]
  worker.cargo='stone';assert.equal(g.dropOff(worker),b);worker.cargo=''
  play(g,52)
  assert.equal(t.age,4);assert.equal(g.enqueue(b,'villager'),'')
  assert.equal(revive(g).home().id,b.id)
})
test('08 · Eroberung erlaubt Wiederaufbau durch den Computer und ignoriert Mauerreste',()=>{
  const g=game({victory:'conquest',humans:[0]}),old=g.home(1)
  old.hp=0;g.cleanup()
  assert.equal(g.result,null);assert.equal(g.home(1),undefined)
  const resumed=revive(g)
  play(resumed,72)
  assert.ok(resumed.home(1)?.done)
  assert.notEqual(resumed.home(1).id,old.id)
  for(const o of [...resumed.list(1),...resumed.people(1)])o.hp=0
  resumed.addBuilding('palisade',1,old,true)
  resumed.cleanup()
  assert.equal(resumed.result.winner,0)
  assert.equal(resumed.result.reason,'conquest')
  const fast=game()
  fast.teams[0].age=3;place(fast,'hall');fast.home().hp=0;fast.cleanup()
  assert.equal(fast.result.winner,1)
})
test('08 · Eine kostenlose Ersatzbaustelle liefert beim Abbruch keine Baustoffe',()=>{
  const g=game({victory:'conquest'}),t=g.teams[0]
  g.home().hp=0;g.cleanup()
  t.resources.wood=t.resources.stone=0
  const site=g.build(0,'hall',spot(g,0,'hall')).b
  assert.ok(site)
  assert.ok(g.canBuild(0,'hall'))
  assert.equal(g.cancelSites(0,[site.id]).count,1)
  assert.equal(t.resources.wood+t.resources.stone,0)
})
test('13 · Gebäudegrafiken wechseln gemeinsam, Grundfläche und Bauzustand bleiben erhalten',()=>{
  const g=game(),v=['house','mill','barracks'].map(k=>place(g,k))
  v[0].hp=210;v[1].done=false;v[1].progress=.6
  const before=JSON.stringify(v)
  for(let age=2;age<=5;age++){
    g.improve(0,()=>{g.teams[0].age=age})
    for(const b of v)assert.equal(g.art(b.type,0),'era'+b.type[0].toUpperCase()+b.type.slice(1)+age)
    assert.equal(JSON.stringify(v),before)
  }
})
test('24 · Sicht, Vorräte und Gelände beeinflussen die Ausbildung. Verborgene Truppen bleiben unbekannt',()=>{
  for(const [type,strategy] of [['knight','antiHorse'],['archer','antiBow']]){
    const g=game({fog:true})
    const foes=Array.from({length:6},()=>g.addUnit(type,0,g.local(0,120,0)))
    g.vision.update();K.observe(g,1)
    assert.equal(g.ai.style,'balanced')
    foes.forEach(u=>Object.assign(u,g.local(1,225,20)))
    g.vision.update();const mix=K.observe(g,1)
    assert.equal(g.ai.style,strategy)
    g.teams[1].resources.gold=0
    assert.ok(K.observe(g,1).knight<mix.knight)
    foes.forEach(u=>Object.assign(u,g.local(0,120,0)))
    g.vision.update();g.clock+=80;K.observe(g,1)
    assert.equal(g.ai.style,'balanced')
  }
  assert.notEqual(K.observe(game({map:'pass'}),0).archer,K.observe(game({map:'lakes'}),0).archer)
})
test('01 · Achtzehn Siedler, fünfzehn Plätze, Entwarnung nur für die Glockengruppe, auch nach dem Laden',()=>{
  let g=game(),h=g.home()
  for(let i=0;i<15;i++)g.addUnit('villager',0,g.local(0,-140,7))
  for(const u of g.people(0,'villager'))g.harvest(u,K.nearest(g.nodes,u,n=>K.goods[n.type]==='wood'))
  assert.deepEqual(issue(g,'bell',{target:h.id}),{saved:15,exposed:3})
  play(g,9)
  assert.equal(h.garrison.length,15);assert.equal(g.pop(0),19)
  g=revive(g);h=g.home()
  const jobs=h.garrison.map(u=>[u.id,u.previousJob.target])
  assert.ok(issue(g,'bell',{target:h.id}).clear)
  for(const [id,target] of jobs)assert.deepEqual([g.get(id).job,g.get(id).target],['gather',target])
  assert.equal(g.people(0,'villager').filter(u=>u.pref==='wood'&&['gather','deliver'].includes(u.job)).length,18)
  const reserved=g.people(0,'villager')[0]
  assert.equal(g.shelter([reserved],h),'');play(g,15)
  assert.equal(h.garrison.length,1)
  assert.equal(g.ringBell(0).saved,14);play(g,17)
  g.ringBell(0)
  assert.deepEqual(h.garrison.map(o=>o.id),[reserved.id])
})
test('10 · Lokale Ausbauten wirken einzeln, ein alter Werkzeugbonus wird einmal migriert',()=>{
  const g=game(),t=g.teams[0]
  t.age=2
  const lumber=place(g,'lumber'),before=K.resources.map(k=>g.gathering(0,k))
  assert.equal(g.enqueue(lumber,'sawmill'),'')
  play(g,17)
  K.resources.forEach((k,i)=>assert.equal(g.gathering(0,k),before[i]*(k==='wood'?1.25:1)))
  const s=g.snapshot();s.version=2;delete s.settings;delete s.homes
  s.teams[0].learned=['sawmill','tools']
  const old=new K.Game({snapshot:s})
  assert.equal(old.teams[0].learned.length,5)
  assert.equal(old.gathering(0,'wood'),1.06*1.25)
  assert.equal(revive(old).gathering(0,'wood'),old.gathering(0,'wood'))
})
test('14 · Tannberg kann blau sein, der Teambonus gilt nur für das eigene Bündnis',()=>{
  const g=game({mode:'teams',civilizations:[2,1,0,3]})
  assert.equal(g.realm(0),'Tannberg')
  assert.ok(g.gathering(0,'wood')>g.gathering(2,'wood'))
  assert.ok(g.priceFor('knight',0).cost.food>K.units.knight.cost.food)
  assert.equal(g.teamPerk(2,'carry'),true)
  assert.equal(g.teamPerk(1,'carry'),false)
  assert.equal(g.teamPerk(0,'sight'),true)
})
test('30 · Kartennummer bestimmt Ufer und Starts. Ein Weg verbindet jede Siedlung und ihre Vorräte',()=>{
  for(const size of ['small','medium','large'])for(const map of ['river','pass','lakes']){
    const opts={map,size,mode:'teams',procedural:true,seed:6523}
    const a=game(opts),b=game(opts),c=game({...opts,seed:6524})
    assert.deepEqual(a.snapshot(),b.snapshot())
    assert.notDeepEqual(a.homes,c.homes)
    assert.notEqual(a.terrain.riverX(427),c.terrain.riverX(427))
    for(const {id} of a.teams){
      const u=a.people(id)[0]
      assert.ok(a.nav.route(u,a.home((id+1)%4),115).length)
      for(const key of K.resources){
        const n=K.nearest(a.nodes,a.home(id),n=>K.goods[n.type]===key,510)
        assert.ok(n&&a.nav.route(u,n,n.r+18).length)
      }
    }
  }
})
test('05 · Ein leerer Acker wartet auf Holz, nach dem Laden wird einmal bezahlt',()=>{
  let g=game(),mill=place(g,'mill'),field=place(g,'farm'),u=g.people(0,'villager')[0]
  g.rebuild()
  g.teams[0].resources.wood=0
  assert.equal(g.teams[0].autoSeed,true)
  assert.ok(issue(g,'autoSeed',{target:mill.id}).error)
  field.amount=4
  assert.ok(g.harvest(u,field))
  play(g,26)
  assert.equal(field.amount,0)
  assert.equal(g.teams[0].resources.wood,0)
  assert.equal(u.job,'awaitSeed')
  g=revive(g);field=g.get(field.id)
  g.teams[0].resources.wood=100
  play(g,3)
  assert.equal(g.teams[0].resources.wood,55)
  assert.equal(g.get(u.id).job,'gather')
  assert.ok(field.amount>0)
  assert.ok(issue(g,'sow',{target:field.id}).error)
  assert.equal(g.teams[0].resources.wood,55)
})
test('06 · Rehe fliehen, Wildschweine verteidigen sich, Jagd und Vorrat überstehen das Laden',()=>{
  const g=game(),u=g.people(0,'villager')[0]
  const deer=g.fauna.find(n=>n.type==='deer'),boar=g.fauna.find(n=>n.type==='boar')
  const moveTo=(animal,dx)=>Object.assign(u,g.nav.closest({x:animal.x+dx,y:animal.y},u))
  moveTo(deer,59)
  const pos={x:deer.x,y:deer.y}
  play(g,.6);assert.ok(K.dist(pos,deer)>3)
  moveTo(boar,10)
  const hp=u.hp;play(g,.5);assert.ok(u.hp<hp)
  boar.amount=4;g.harvest(u,boar)
  const saved=revive(g)
  assert.deepEqual(saved.get(boar.id),boar)
  assert.equal(saved.get(u.id).target,boar.id)
  play(saved,3)
  assert.equal(saved.get(boar.id).amount,0)
  assert.equal(saved.harvest(saved.get(u.id),saved.get(boar.id)),false)
})
test('09 · Webstuhl verbessert verletzte, einquartierte und künftige Siedler',()=>{
  const g=game(),h=g.home(),[u,v]=g.people(0,'villager')
  u.hp/=2;g.shelter([v],h)
  assert.equal(g.enqueue(h,'loom'),'')
  assert.equal(g.enqueue(h,'villager'),'')
  play(g,15)
  assert.equal(h.queue[0].type,'villager')
  assert.equal(u.hp,34);assert.equal(g.stats(u).armor,1);assert.equal(h.garrison[0].hp,68)
  play(g,13);assert.equal(g.people(0,'villager').at(-1).hp,68)
})
test('11 · Alle Märkte sehen die Preisbewegung. Sofortige Rückkäufe kosten Gold',()=>{
  const g=game({mode:'teams'});g.teams[0].age=2;place(g,'market')
  const initial=g.teams[0].resources.gold
  for(let i=0;i<8;i++)assert.equal(g.trade(0,'stone',true),'')
  for(const {id} of g.teams)assert.equal(g.rates(id,'stone').base,36)
  assert.equal(g.rates(0,'food').base,60)
  const saved=revive(g);saved.teams[0].learned.push('freeTrade')
  for(let i=0;i<8;i++)saved.trade(0,'stone',false)
  assert.ok(saved.teams[0].resources.gold<initial)
  assert.equal(saved.rates(0,'stone').base,60)
})
test('12 · Zwei identische Werkstätten ersetzen kein Kloster. Alternative Wege sind spielbar',()=>{
  const g=game(),t=g.teams[0];t.age=2
  place(g,'range');place(g,'stable');assert.equal(g.ageNeeds(0),'')
  t.age=3;place(g,'workshop');place(g,'workshop')
  assert.match(g.ageNeeds(0),/Kloster/);place(g,'chapel')
  assert.equal(g.ageNeeds(0),'')
  t.age=4;assert.ok(g.ageNeeds(0));place(g,'university')
  assert.equal(g.ageNeeds(0),'')
})
test('17 · Universitätsforschung verbessert alte und künftige Bauten genau einmal',()=>{
  const g=game();g.teams[0].age=4
  const uni=place(g,'university'),tower=place(g,'tower'),old=g.stats(tower)
  g.rebuild()
  assert.equal(g.enqueue(uni,'keeps'),'');assert.equal(g.enqueue(uni,'masonry'),'')
  play(g,56)
  assert.equal(tower.hp,Math.round((old.max+280)*1.2))
  assert.deepEqual(g.stats(tower),g.stats(place(g,'tower')))
  assert.equal(g.stats(tower).range,old.range+40)
  assert.ok(!K.buildings.forge.research.includes('masonry'))
})
test('03 · Globaler Abbruch bleibt eindeutig bei gleichzeitigen Aufträgen und verzögertem Doppelklick',()=>{
  const g=game();g.teams[0].age=3
  const a=place(g,'barracks'),b=place(g,'barracks'),f=place(g,'forge')
  place(g,'house')
  for(const s of [a,b,a])assert.equal(g.enqueue(s,'guard'),'')
  assert.equal(g.enqueue(f,'steel'),'')
  const list=g.allOrders()
  assert.equal(list.length,4);assert.equal(list[3].left,24)
  const cmd={target:a.id,serial:list[0].q.serial},before=g.teams[0].resources.food
  assert.ok(!issue(g,'cancel',cmd).error)
  assert.ok(issue(g,'cancel',cmd).error)
  assert.equal(g.teams[0].resources.food,before+K.units.guard.cost.food)
  assert.equal(a.queue.length,1);assert.equal(g.allOrders().length,3)
  assert.equal(revive(g).nextOrder,g.nextOrder)
})
test('04 · Bekannte Gebäude bleiben im Nebel. Eine verbündete Sichtung korrigiert den letzten Stand',()=>{
  const g=game({mode:'teams',fog:true})
  assert.equal(g.enemy(0),null)
  const castle=g.addBuilding('castle',1,g.local(1,340,42),true)
  const scout=g.army(2)[0],origin={x:scout.x,y:scout.y}
  Object.assign(scout,g.local(1,280,42));g.vision.update()
  assert.equal(g.knownPosition(1,0).type,'hall')
  Object.assign(scout,origin);g.vision.update()
  castle.hp=0;g.cleanup();g.vision.update()
  const copy=revive(g)
  assert.ok(copy.vision.ghosts(0).find(b=>b.id===castle.id&&b.ghost))
  Object.assign(copy.get(scout.id),copy.local(1,280,42));copy.vision.update()
  assert.ok(!copy.vision.memory[0].has(castle.id))
})

function meadow(options={}){
  const g=game({map:'pass',...options})
  for(const n of g.nodes)g.byId.delete(n.id)
  g.nodes=[];g.decor=[];g.fauna=[]
  g.nav=new K.Navigation(g)
  return g
}
test('15 · Jede Burg rekrutiert nur die eigene Spezialeinheit. Der Schutz wirkt ortsgebunden',()=>{
  for(const [index,n] of K.nations.entries()){
    const g=game({civilizations:[index,0]});g.teams[0].age=3
    const c=place(g,'castle')
    for(const other of K.nations)assert.equal(!g.canQueue(c,other.special),n===other)
    assert.equal(g.enqueue(c,n.special),'')
    play(g,K.units[n.special].time+2);assert.equal(g.people(0,n.special).length,1)
  }
  const g=meadow(),u=g.addUnit('border',0,g.local(0,142,28))
  assert.equal(g.stats(u).armor,6);Object.assign(u,g.local(0,-470,-211))
  assert.equal(g.stats(u).armor,2)
})
test('18 + 19 · Speere und Plänkler haben unterschiedliche Gegenrollen und keine Goldkosten',()=>{
  const g=meadow()
  const hit=(a,b)=>{
    const p=g.addUnit(a,0,{x:460,y:620}),q=g.addUnit(b,1,{x:480,y:620}),hp=q.hp
    g.damage(p,q);return hp-q.hp
  }
  assert.ok(!K.units.spear.cost.gold&&!K.units.skirm.cost.gold)
  assert.ok(hit('spear','knight')>hit('guard','knight')*2)
  assert.ok(hit('spear','guard')<hit('guard','guard'))
  assert.ok(hit('skirm','archer')>hit('archer','skirm')*3)
  assert.ok(hit('knight','skirm')>hit('knight','guard'))
})
test('20 · Wurfwerk kann während Aufbau, Abbau und Reise kein Gebäude beschädigen',()=>{
  const g=meadow(),u=g.addUnit('engine',0,{x:440,y:520}),b=g.addBuilding('tower',1,{x:808,y:520},true)
  g.rebuild()
  const hp=b.hp
  g.damage(u,b);assert.equal(b.hp,hp)
  assert.ok(!issue(g,'deploy',{ids:[u.id]}).error);play(g,5.9);assert.equal(b.hp,hp)
  const h=revive(g);play(h,1)
  assert.ok(h.get(b.id).hp<hp)
  const engine=h.get(u.id),x=engine.x
  h.send(engine,{x:220,y:520});play(h,3.8)
  assert.equal(engine.x,x);play(h,1);assert.ok(engine.x<x);assert.equal(engine.deployed,false)
})
test('21 · Zwanzig Einheiten ziehen durchs Tor, ordnen sich wieder und lassen Heiler hinten',()=>{
  const g=meadow(),c=K.snap('gate',{x:688,y:564})
  const path=i=>({x:c.x+i*K.half,y:c.y+i*K.rise})
  for(let i=-13;i<=13;i++)g.addBuilding(i?'wall':'gate',0,path(i),true)
  g.rebuild()
  const start={x:c.x-213,y:c.y+148},end={x:c.x+233,y:c.y-161}
  const troops=Array.from({length:20},(_,i)=>g.addUnit(i<2?'healer':i%2?'guard':'archer',0,{x:start.x+(i%5)*25-50,y:start.y+Math.floor(i/5)*24}))
  assert.ok(!issue(g,'formation',{ids:troops.map(u=>u.id),type:'line'}).error)
  g.moveGroup(troops,end,false)
  assert.ok(troops.every(u=>u.transit?.length))
  const goals=troops.map(u=>u.order)
  play(g,26)
  assert.ok(troops.every((u,i)=>K.dist(u,goals[i])<45))
  assert.ok(troops.every(u=>!u.transit&&u.formation==='line'))
  const forward=u=>u.x-u.y/K.ASPECT
  assert.ok(Math.max(...troops.slice(0,2).map(forward))<Math.min(...troops.filter(u=>u.type==='guard').map(forward)))
})
test('22 · Vier Haltungen unterscheiden Verfolgung, Rückkehr und freie Zielwahl',()=>{
  for(const stance of Object.keys(K.stances)){
    const g=meadow(),p={x:460,y:578},u=g.addUnit('guard',0,p),v=g.addUnit('scout',1,{x:557,y:578})
    assert.ok(!issue(g,'stance',{type:stance,ids:[u.id]}).error)
    g.changeStance([v],'passive')
    play(g,.65)
    if(['stand','passive'].includes(stance))assert.equal(u.x,p.x)
    else assert.ok(u.x>p.x)
    if(stance==='defensive'){
      Object.assign(v,{x:1160,y:554});play(g,2)
      assert.ok(K.dist(u,p)<28)
    }
    Object.assign(v,{x:u.x+25,y:u.y});play(g,1)
    assert.equal(v.hp<K.units.scout.hp,stance!=='passive')
    assert.equal(revive(g).get(u.id).stance,stance)
  }
})
test('23 · Wiederkehrende Patrouille, Geleitschutz und Stopp',()=>{
  const g=meadow(),u=g.addUnit('guard',0,{x:443,y:567}),cart=g.addUnit('trader',0,{x:739,y:620})
  const ids=[u.id];issue(g,'patrol',{ids,point:{x:753,y:565}})
  issue(g,'patrol',{ids,point:{x:625,y:645},append:true})
  play(g,22)
  assert.equal(u.duty.points.length,3);assert.ok(u.duty.laps>=2)
  issue(g,'escort',{ids,target:cart.id})
  g.send(cart,{x:1120,y:638});play(g,12)
  assert.equal(u.duty.target,cart.id);assert.ok(K.dist(u,cart)<110)
  issue(g,'halt',{ids});assert.equal(u.duty,undefined)
  const x=u.x;g.send(cart,{x:660,y:760});play(g,4)
  assert.equal(u.x,x)
})

test('25 · Bekehrung benötigt Forschung, Sicht, Wohnraum und sechs ungestörte Sekunden',()=>{
  const g=meadow(),u=g.addUnit('healer',0,{x:460,y:550}),v=g.addUnit('villager',1,{x:540,y:550})
  place(g,'house')
  const start=()=>issue(g,'convert',{ids:[u.id],target:v.id})
  assert.ok(start().error)
  g.teams[0].learned.push('faith')
  const before=g.teams.map(t=>g.pop(t.id))
  assert.equal(start().error,'')
  play(g,4);u.hit=.25;play(g,3);assert.equal(v.team,1);assert.equal(u.job,'idle')
  g.send(v,{x:543,y:553})
  v.after=[{action:'move',point:{x:557,y:558}}]
  assert.equal(start().error,'');play(g,6.1)
  assert.equal(v.team,0);assert.equal(v.job,'idle');assert.equal(v.after,undefined)
  assert.equal(g.pop(0),before[0]+1);assert.equal(g.pop(1),before[1]-1)
  assert.ok(g.events.find(e=>e.kind==='converted'&&e.from===1&&e.unit===v.id))
  const w=g.addUnit('villager',1,{x:535,y:565})
  assert.equal(g.canConvert(u,w),false);play(g,36);assert.equal(g.canConvert(u,w),true)
  assert.equal(g.canConvert(u,v),false)
})
test('26 · Reliquien werden eingeliefert, gesichert, freigegeben und neu geborgen',()=>{
  let g=meadow({victory:'relics',relicTime:2})
  g.teams[0].age=3
  const b=place(g,'chapel');g.rebuild()
  const u=g.addUnit('healer',0,g.nav.closest({x:b.x+160,y:b.y}))
  const ids=g.relics.map(r=>r.id)
  for(const r of g.relics){
    Object.assign(r,{x:u.x,y:u.y})
    assert.equal(issue(g,'relic',{ids:[u.id],target:r.id}).error,'');play(g,5)
    assert.equal(r.temple,b.id)
  }
  const gold=g.teams[0].resources.gold
  assert.equal(g.timers.length,1);play(g,6)
  assert.equal(g.teams[0].resources.gold,gold+9)
  g=revive(g);assert.equal(g.relicCount(0),3)
  assert.ok(!issue(g,'demolish',{target:b.id}).error)
  assert.deepEqual(g.relics.map(r=>r.id),ids)
  assert.ok(g.relics.every(r=>!r.temple&&!r.carrier&&g.nav.free(r.x,r.y)))
  assert.equal(g.timers.length,0);play(g,3);assert.equal(g.teams[0].resources.gold,gold+9)
  const c=place(g,'chapel')
  for(const r of g.relics)r.temple=c.id
  play(g,119);assert.equal(g.result,null)
  play(g,2);assert.equal(g.result.winner,0);assert.equal(g.result.reason,'relics')
})
test('26 · Tod des Trägers gibt genau dieselbe Reliquie frei',()=>{
  const g=meadow(),r=g.relics[0],u=g.addUnit('healer',0,r)
  assert.ok(!issue(g,'relic',{ids:[u.id],target:r.id}).error)
  play(g,.25);assert.equal(u.relic,r.id)
  u.hp=0;g.cleanup()
  assert.equal(r.carrier,0);assert.equal(g.get(r.id),r);assert.equal(g.relics.length,3)
})
test('27 · Sternenpalast ist erst in der letzten Epoche verfügbar, sichtbar und unterbrechbar',()=>{
  for(const maxAge of [4,5]){
    const g=game({victory:'wonder',fog:true,maxAge,wonderTime:3})
    g.teams[0].age=maxAge-1;assert.ok(g.canBuild(0,'wonder'))
    g.teams[0].age=maxAge;assert.equal(g.canBuild(0,'wonder'),'')
    const b=g.addBuilding('wonder',0,spot(g,0,'wonder'))
    play(g,1);assert.equal(g.timers.length,0)
    b.done=true;play(g,.4)
    assert.ok(g.visible(b,1));assert.equal(g.timers.length,1)
    b.hp=0;g.cleanup();assert.equal(g.timers.length,0)
    place(g,'wonder')
    g.tick+=2000;play(g,2);assert.equal(g.result,null)
    g.tick+=3562;play(g,.3);assert.equal(g.result.winner,0);assert.equal(g.result.reason,'wonder')
  }
})
test('28 · König überlebt den Sturz der Hauptstadt und verlässt zusammenbrechende Gebäude',()=>{
  let g=meadow({victory:'regicide'})
  const king=g.crown(),hall=g.home()
  assert.equal(issue(g,'shelter',{ids:[king.id],target:hall.id}).error,'')
  play(g,7);assert.equal(g.crown(),hall)
  g=revive(g);g.home().hp=0;g.cleanup()
  assert.equal(g.result,null);assert.equal(g.crown()?.id,king.id);assert.equal(g.get(king.id).inside,undefined)
  g.crown().hp=0;g.cleanup();assert.equal(g.result.winner,1)
})
test('29 · Offene Diplomatie ändert Torzugang, Sicht, Befehle und Handelswege erst mit Zustimmung',()=>{
  const g=meadow({mode:'triple',open:true,fog:true,humans:[0,1,2]})
  const pact=(id,target,type)=>issue(g,'diplomacy',{type,target},id).error
  const gate=g.addBuilding('gate',0,{x:640,y:480},true);g.rebuild()
  const a=g.people(0,'scout')[0],v=g.people(1,'scout')[0]
  g.teams[0].age=g.teams[1].age=2
  const m=place(g,'market'),n=place(g,'market',1)
  assert.ok(!g.visible(v,0));assert.equal(g.nav.free(gate.x,gate.y,1),false)
  assert.ok(pact(1,0,'accept'));assert.equal(pact(0,1,'offer'),'')
  assert.equal(g.allied(0,1),false);g.attack(a,v)
  assert.equal(pact(1,0,'accept'),'');assert.ok(g.visible(v,0));assert.equal(a.job,'idle')
  assert.equal(g.nav.free(gate.x,gate.y,1),true)
  const cart=g.addUnit('trader',0,{x:530,y:700})
  g.tradeRoute(cart,n,m);assert.equal(cart.target,n.id)
  assert.equal(pact(0,1,'neutral'),'');assert.ok(!g.hostile(0,1));assert.ok(!g.allied(1,0))
  assert.notEqual(cart.target,n.id);assert.ok(!g.visible(v,0));assert.equal(g.nav.free(gate.x,gate.y,1),false)
  assert.equal(pact(1,0,'enemy'),'');assert.ok(g.hostile(0,1))
  const fixed=game()
  assert.ok(issue(fixed,'diplomacy',{target:1,type:'offer'}).error)
})


function lakeGame(options={}){
  const g=meadow({map:'lakes',mode:'teams',humans:[0,1,2,3],size:'medium',...options})
  for(const t of g.teams)t.age=3
  return g
}
function portSite(g,id,lake=1,east=false,y=515){
  const p={x:east?2800:685,y:lake===1?y:K.H-y}
  const loc=g.harborSites(id,p).find(v=>g.lake(g.sea.closest(v))===lake&&!g.canBuild(id,'dock',v))
  assert.ok(loc,'Uferzugang für '+id)
  return loc
}
function port(g,id=0,lake=1,east=false,y){
  const b=g.addBuilding('dock',id,portSite(g,id,lake,east,y),true)
  g.rebuild()
  return b
}
function sailingFor(g,seconds,done=()=>false){
  g.begin()
  for(let i=0;i<seconds/K.STEP&&!done()&&!g.result;i++){
    g.step()
    for(const u of g.units)if(K.sailing(u)){
      assert.ok(g.sea.free(u.x,u.y,u.team));assert.ok(g.terrain.wet(u.x,u.y))
    }
  }
}
test('31 · Ein Hafen benötigt eine Küste, Fischerboote wechseln Schwarm und warten auf den richtigen See',()=>{
  const g=lakeGame()
  assert.equal(g.fish.length,14)
  assert.ok(g.canBuild(0,'dock',g.local(0,135,5)))
  assert.ok(game().canBuild(0,'dock'))
  const built=issue(g,'build',{type:'dock',point:portSite(g,0),ids:[g.people(0,'villager')[0].id]})
  assert.ok(!built.error,built.error)
  const b=built.b
  play(g,K.currentBuildings.dock.time+22)
  assert.ok(b.done)
  const south=port(g,0,2)
  assert.ok(!issue(g,'queue',{target:b.id,type:'fishing'}).error)
  sailingFor(g,18)
  const u=g.people(0,'fishing')[0],first=g.get(u.target)
  assert.ok(first);assert.ok(g.connected(u,b));assert.ok(!g.connected(u,south))
  first.amount=2
  const food=g.teams[0].resources.food
  sailingFor(g,30,()=>g.teams[0].resources.food>food)
  assert.equal(first.amount,0);assert.equal(g.teams[0].resources.food,food+2)
  sailingFor(g,20,()=>u.carry>9)
  assert.notEqual(u.target,first.id);assert.ok(u.carry>=9)
  b.hp=0;g.cleanup();sailingFor(g,30)
  assert.ok(u.waitingPort&&u.carry>0)
  assert.equal(g.harbor(u),null)
  assert.ok(issue(g,'move',{point:g.anchorage(south),ids:[u.id]}).error)
  const replacement=port(g,0)
  assert.equal(g.harbor(u),replacement)
  sailingFor(g,30,()=>!u.carry);assert.equal(u.carry,0)
})
test('32 · Eine Gruppe fährt mit der Fähre über den nördlichen See, inklusive Spielstand und Bevölkerung',()=>{
  let g=lakeGame({victory:'regicide'}),b=port(g)
  const u=g.addUnit('ferry',0,g.anchorage(b)),passengers=[...g.people(0,'villager'),g.crown()]
  const before=g.pop(0),ids=passengers.map(v=>v.id)
  assert.equal(issue(g,'embark',{ids,target:u.id}).error,'')
  sailingFor(g,34,()=>u.passengers.length===ids.length)
  assert.equal(u.passengers.length,ids.length)
  assert.equal(g.crown(),u);assert.equal(g.pop(0),before)
  assert.ok(ids.every(n=>!g.get(n)))
  assert.ok(issue(g,'land',{ids:[u.id],point:{x:1910,y:1743}}).error)
  const beach=g.landing(u,{x:2600,y:500})
  assert.ok(beach.land.x>1850)
  assert.equal(issue(g,'land',{ids:[u.id],point:beach.land}).error,'')
  sailingFor(g,2)
  g=revive(g)
  const ship=g.get(u.id)
  assert.equal(ship.passengers.length,ids.length);assert.equal(g.pop(0),before);assert.equal(g.crown(),ship)
  sailingFor(g,22,()=>!ship.passengers.length)
  assert.equal(ship.passengers.length,0)
  assert.equal(g.pop(0),before);assert.equal(g.crown().type,'king')
  for(const id of ids){
    const v=g.get(id)
    assert.ok(v&&!v.inside&&g.nav.free(v.x,v.y)&&K.dist(v,beach.land)<80&&g.terrain.land(v.x,v.y))
  }
})
test('32 · Galeeren erreichen ihr Ziel am Wasser und die KI nutzt Häfen und Fähren',()=>{
  const g=lakeGame(),b=port(g)
  const a=g.addUnit('galley',0,g.anchorage(b)),v=g.addUnit('fishing',1,g.fish[0])
  assert.ok(!issue(g,'attack',{ids:[a.id],target:v.id}).error)
  sailingFor(g,28);assert.ok(!g.get(v.id))
  for(let i=0;i<4;i++)g.addUnit('villager',0,g.local(0,190,i*28))
  for(let i=0;i<9;i++)g.addUnit('guard',0,g.local(0,215,i*28))
  g.addBuilding('castle',0,g.local(0,-355,-63),true)
  g.addBuilding('castle',0,g.local(0,-355,90),true)
  g.rebuild()
  const boat=g.addUnit('ferry',0,g.anchorage(b))
  for(let i=0;i<22;i++){g.fleetPlan(0,g.home(1));sailingFor(g,3)}
  assert.ok(g.people(0,'fishing').length)
  assert.ok(g.events.some(e=>e.kind==='landed'&&e.ship===boat.id))
})
test('33 · Seehandel zahlt einmal und behält die Ladung bei Verlust oder Wechsel des Partnerhafens',()=>{
  const g=lakeGame({open:true}),a=port(g),b=port(g,2,1,true),c=port(g,2,2,true)
  assert.deepEqual(g.partnersAt(a),[b])
  assert.ok(issue(g,'seaway',{target:a.id,dest:c.id}).error)
  assert.equal(issue(g,'seaway',{target:a.id,dest:b.id}).error,'')
  const u=g.addUnit('merchant',0,g.anchorage(a));g.launchShip(u,a)
  const earnings=g.seaValue(0,a,b),gold=g.teams[0].resources.gold
  sailingFor(g,20,()=>u.inbound)
  assert.equal(u.carry,earnings);assert.equal(g.teams[0].resources.gold,gold)
  b.hp=0;g.cleanup();sailingFor(g,12)
  assert.ok(u.waitingPort);assert.equal(u.carry,earnings)
  const alternate=port(g,2,1,true,615)
  assert.equal(u.target,alternate.id)
  sailingFor(g,20,()=>!u.carry)
  assert.equal(g.teams[0].resources.gold,gold+earnings)
  assert.equal(g.teams[0].stats.traded,earnings)
  assert.equal(issue(g,'diplomacy',{type:'neutral',target:2}).error,'')
  sailingFor(g,20)
  assert.ok(u.waitingPort);assert.equal(g.teams[0].resources.gold,gold+earnings)
})


test('34 · 50, 80, 120, 200, 300 und 500 Plätze zählen Gäste, laufende Aufträge und die aktive Gruppe',()=>{
  for(const limit of [50,80,120,200,300,500]){
    const g=meadow({limit}),b=g.home(),u=g.people(0,'villager')[0]
    for(let i=0;i<Math.ceil(limit/10)+2;i++)g.addBuilding('castle',0,{x:240+135*(i%10),y:135+145*Math.floor(i/10)},true)
    assert.equal(g.cap(0),limit);assert.ok(K.selectionMax>limit)
    assert.ok(!issue(g,'shelter',{ids:[u.id],target:b.id}).error);play(g,4)
    assert.equal(b.garrison.length,1)
    while(g.pop(0)<limit-1)g.addUnit('guard',0,g.local(0,165,94))
    assert.equal(g.enqueue(b,'villager'),'');assert.equal(g.reserved(0),1)
    assert.match(g.enqueue(b,'villager'),/Bevölkerungsgrenze/)
    const troops=g.people(0)
    assert.ok(!issue(g,'move',{ids:troops.map(v=>v.id),point:g.local(0,245,-100)}).error)
    assert.equal(troops.filter(v=>!!v.order).length,limit-2)
    g.leave(b)
    assert.equal(g.pop(0)+g.reserved(0),limit)
  }
})
test('35 · Gleiche Vorräte bei unabhängigem Startalter, frühere Vorteile und kein vorgebautes Heer',()=>{
  for(const stocks of Object.keys(K.opening)){
    const g=new K.Game({mode:'trios',equalStart:true,stocks,startAge:5,maxAge:4,advances:{2:1,3:0,4:1,5:1}})
    for(const t of g.teams){
      assert.deepEqual(t.resources,K.opening[stocks].resources);assert.equal(t.age,4)
      assert.deepEqual(t.choices,{2:1,3:0,4:1})
      assert.deepEqual(g.list(t.id).map(o=>o.type),['hall'])
      assert.equal(g.home(t.id).hp,g.stats(g.home(t.id)).max)
    }
    assert.deepEqual(revive(g).settings,g.settings)
  }
  const g=new K.Game()
  assert.deepEqual(g.teams[0].resources,{food:130,wood:125,gold:0,stone:0})
  assert.equal(g.teams[0].age,1)
})
test('36 · Acht Perspektiven haben unabhängige Farben, Sicht und Torrechte in frei gewählten Bündnissen',()=>{
  const sides=[7,6,0,7,6,0,7,0]
  const g=meadow({mode:'quartets',sides,fog:true,seed:351175,humans:sides.map((_,id)=>id)})
  assert.equal(new Set(K.colors).size,8);assert.equal(new Set(K.colorNames).size,8)
  assert.deepEqual(g.settings.sides,sides)
  const gate=g.addBuilding('gate',7,{x:1100,y:935},true)
  g.rebuild()
  for(let i=0;i<8;i++){
    const view=new K.Game({snapshot:g.snapshot(),me:i})
    for(let j=0;j<8;j++){
      assert.equal(view.allied(i,j),sides[i]===sides[j])
      assert.equal(view.vision.groups[i].includes(j),sides[i]===sides[j])
    }
    assert.equal(view.nav.free(gate.x,gate.y,i),sides[i]===sides[7])
    assert.equal(view.vision.sees(view.home(7),i)||sides[i]===sides[7],view.visible(view.home(7),i))
    assert.equal(view.get(gate.id).team,7)
  }
  g.toggleGate(gate)
  for(let i=0;i<8;i++)assert.equal(g.nav.free(gate.x,gate.y,i),false)
  assert.ok(!K.validSides([0,0],2));assert.ok(!K.validSides([0,8],2))
})


test('37 · Der Spielraum speichert keine Zugangsdaten und lehnt ungültige Zuordnungen und Einheiten ab',()=>{
  const g=game({mode:'trios',humans:[0,2,5],map:'lakes',open:true,fog:true})
  new K.Recorder(g)
  assert.ok(!issue(g,'queue',{target:g.home(2).id,type:'villager'},2).error)
  play(g,3.1)
  const file=K.roomSave(g,1.5,false)
  assert.deepEqual(K.readRoom(file).game.snapshot(),g.snapshot())
  for(const tamper of [f=>f.state.units[0].type='unklar',f=>f.places=[0],f=>f.state.teams[0].age=99,
    f=>f.state.units[0].x=1e12,f=>f.state.teams[0].ai.name='<tag>',f=>f.state.sight.splice(0,1),f=>f.state.token='secret']){
    const changed=K.clone(file)
    tamper(changed)
    assert.throws(()=>K.readRoom(changed))
  }
})
test('38 · Bestätigte Aufträge, Zwischenstände, zweimaliges Spulen und Endstand stimmen überein',()=>{
  const g=game({mode:'teams',map:'lakes',fog:true,seed:8112,humans:[0],procedural:true})
  g.teams[0].age=3
  const b=place(g,'market'),u=g.addUnit('trader',0,g.nav.closest(g.local(0,-140,45)))
  g.rebuild();g.vision.update()
  const log=new K.Recorder(g)
  assert.ok(issue(g,'queue',{target:g.home(1).id,type:'villager'}).error)
  assert.equal(log.orders.length,0)
  assert.equal(g.visible(g.posts[0],0),false)
  assert.ok(!issue(g,'route',{ids:[u.id],target:g.posts[0].id}).error)
  assert.equal(g.visible(g.posts[0],0),false)
  const house=spot(g,0,'house')
  issue(g,'build',{type:'house',point:house,ids:[g.people(0,'villager')[0].id]})
  play(g,2.35)
  issue(g,'queue',{target:g.home().id,type:'villager'})
  const first=g.snapshot()
  play(g,63.35)
  issue(g,'queue',{target:b.id,type:'trader'})
  play(g,15)
  const middle=g.snapshot()
  assert.ok(g.teams[0].stats.traded>0)
  play(g,48)
  issue(g,'resign')
  const file=K.clone(log.export(g))
  assert.equal(file.frames.length,2)
  const r=new K.Replay(file)
  assert.deepEqual(r.seek(first.tick).snapshot(),first)
  r.perspective(2)
  assert.deepEqual(r.seek(middle.tick).snapshot(),middle)
  assert.equal(r.game.me,2)
  assert.deepEqual(r.seek(first.tick).snapshot(),first)
  assert.deepEqual(r.seek(middle.tick).snapshot(),middle)
  assert.deepEqual(r.seek(g.tick).snapshot(),g.snapshot())
  assert.ok(r.verified)
  const linear=new K.Replay({...file,frames:[]})
  assert.deepEqual(linear.seek(g.tick).snapshot(),g.snapshot())
  assert.throws(()=>new K.Replay({...file,ruleset:'andere Version'}))
})
test('38 · Wiederaufnahme mit verschiedenen menschlichen Perspektiven und Kalender ohne manuelle Befehle',()=>{
  const g=new K.Game({mode:'triple',humans:[0,1,2],fog:true,open:true})
  new K.Recorder(g)
  play(g,1.35)
  issue(g,'diplomacy',{target:1,type:'offer'})
  issue(g,'diplomacy',{target:0,type:'accept'},1)
  issue(g,'queue',{target:g.home(2).id,type:'villager'},2)
  play(g,10.8)
  const h=K.readRoom(K.clone(K.roomSave(g,.75,true))).game
  play(h,15);issue(h,'giveup',{},2)
  const r=new K.Replay(h.recorder.export(h),2)
  assert.deepEqual(r.seek(h.tick).snapshot(),h.snapshot())
})


test('30 und 36 · Kein Doppeldorf im Dreikampf oder bei fünf bis acht Reichen',()=>{
  for(let seed=0;seed<150;seed++)for(const mode of Object.keys(K.modes))for(const size of ['small','medium','large']){
    const homes=K.starts(mode,K.setupOptions({procedural:true,size},mode),seed*9427)
    assert.equal(homes.length,K.modes[mode].sides.length)
    homes.forEach((h,i)=>homes.slice(i+1).forEach(p=>assert.ok(K.dist(h,p)>485)))
  }
})
test('39 · Dorf, Vorkommen, Einheiten und Ziel überstehen den Szenarioexport von beiden Seiten',()=>{
  const d=K.createDraft()
  d.name='Streit um Auenhain'
  d.homes[0]=K.snap('hall',{x:1035,y:1268})
  const first=K.createScenario(d)
  const near=first.local(0,252,0)
  d.placed.push({...near,type:'vein',kind:'node',team:-1})
  d.placed.push({...first.local(0,100,103),type:'spear',kind:'unit',team:0})
  d.goal='capture';d.flag={x:near.x-54,y:near.y}
  const a=K.createScenario(K.clone(d),0),b=K.createScenario(K.readDraft(d),1)
  assert.deepEqual(a.homes,b.homes);assert.equal(b.me,1)
  assert.deepEqual(a.nodes,b.nodes);assert.equal(a.nodes.filter(n=>n.designed).length,1)
  assert.equal(a.people(0,'spear').length,1)
  const u=a.people(0,'spear')[0],v=a.people(1,'scout')[0]
  a.humans=[0,1];u.stance=v.stance='passive'
  a.send(u,d.flag);play(a,20)
  assert.equal(a.scenario.owner,0)
  Object.assign(v,d.flag);play(a,2);assert.equal(a.scenario.owner,-1)
  Object.assign(v,a.local(1,-184,70));play(a,28)
  assert.equal(a.result,null)
  const saved=revive(a)
  play(saved,19);assert.equal(saved.result.reason,'capture');assert.equal(saved.result.winner,0)
  const invalid=K.clone(d)
  invalid.homes[1]=invalid.homes[0];assert.throws(()=>K.createScenario(invalid),/Startplatz/)
  invalid.homes[1]={x:0,y:0};assert.throws(()=>K.createScenario(invalid),/Kartenrand/)
  invalid.homes[1]=d.homes[1];invalid.name='<mark>';assert.throws(()=>K.readDraft(invalid))
})
