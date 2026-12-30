'use strict'
const K=require('../tools/runtime.cjs')
function makeCrowd(K,mode,limit=200){
const count=K.modes[mode].sides.length
const g=new K.Game({mode,map:'river',humans:Array.from({length:count},(_,i)=>i),procedural:true,seed:94353,limit,fog:true,victory:'conquest'})
const rng=K.random(8528)
// By the time housing reaches the maximum, the inner ring of trees, ore and
// berries is normally harvested. Every house still passes normal siting.
for(const n of g.nodes)if(g.homes.some(h=>K.dist(h,n)<(limit>300?701:525)))n.amount=0
g.nav=new K.Navigation(g)
for(const {id} of g.teams){
  for(const k of K.resources)g.teams[id].resources[k]=50000
  for(let i=0;i<5000&&g.cap(id)<limit;i++){
    const angle=rng()*2*Math.PI,radius=187+(limit>300?625:465)*rng()
    const point=K.snap('house',g.local(id,Math.cos(angle)*radius,Math.sin(angle)*radius*K.ASPECT))
    if(!g.canBuild(id,'house',point))g.addBuilding('house',id,point,true)
  }
  const n=limit-g.pop(id)
  for(let i=0;i<n;i++)g.addUnit(['guard','archer','scout','spear','knight'][i%5],id,g.local(id,rng()*800-350,(rng()-.5)*412))
  if(g.cap(id)!==limit||g.pop(id)!==limit)throw Error('Ungenügender Wohnraum im Testdorf '+id)
}
g.rebuild()
return g
}
module.exports={makeCrowd}
if(require.main!==module)return
const assert=require('node:assert/strict'),starts=[]
const limit=Number(process.argv[3])||200
const g=makeCrowd(K,process.argv[2]||'teams',limit),count=g.teams.length
let timing=[]
const steps=n=>{g.begin();for(let j=0;j<n;j++){const start=performance.now();g.step();timing.push(performance.now()-start);g.events.length=0}}
steps(10)
timing=[]
const cost=performance.now()
for(const {id} of g.teams){
  const us=g.people(id);starts.push(us.map(u=>[u.id,u.x,u.y]))
  const dest=g.home(id^1)
  const reply=K.issue(g,id,{action:'march',point:{x:dest.x,y:dest.y},ids:us.map(u=>u.id)})
  assert.ok(!reply.error);assert.equal(us.at(-1).job,'march');assert.equal(us.length,limit);assert.equal(us.filter(v=>v.order).length,limit)
}
const orders=performance.now()-cost
steps(120)
const moved=starts.map(list=>list.filter(([id,x,y])=>{let u=g.get(id);return !u||K.dist(u,{x,y})>100}).length)
assert.ok(moved.every(n=>n>=limit*.525),'The army should make progress')
for(const u of g.units)assert.ok(g.nav.free(u.x,u.y,u.team))
const sorted=timing.slice().sort((a,b)=>a-b)
const snapshot=g.snapshot(),size=Buffer.byteLength(JSON.stringify(snapshot))
assert.equal(K.worldStamp(new K.Game({snapshot:K.validateSnapshot(snapshot)}).snapshot()),K.worldStamp(snapshot))
console.log(JSON.stringify({count,limit,size,ordersMs:Math.round(orders*10)/10,firstStep:Math.round(timing[0]),p95:Math.round(sorted[114]*10)/10,mean:Math.round(timing.reduce((a,b)=>a+b,0)*10/120)/10,maxStep:Math.round(sorted.at(-1)),moved}))
