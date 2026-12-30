'use strict'
// Reconstruct the loose tree line in the reported view. The small fir to
// the left and the broad, double pine to its right differ in both width
// and depth. No picture data or private game state is needed.
function woodline(K,{current=true,reigns=true,zoom=2.2,direction=1,enter=true,closed=true,fog=false,owner=1}={}){
  const g=new K.Game({size:'small',humans:owner?[0,1]:[0],seed:1552,mode:'duel',map:'plains',procedural:true,fog,
    peace:20,weather:'clear',startAge:3,limit:200,housing:25,marches:current,reigns,discoveries:!reigns})
  // Use a green grove in both editions so the double pine is visible.
  const place=K.snap('wall',{x:g.W/2+K.half*4,y:g.H/2})
  const at=(x,y)=>({x:place.x+(x-424)/zoom*direction,y:place.y+(y-345)/zoom})
  const mark=(u,v)=>at(424+K.half*zoom*(u-v),345+K.rise*zoom*(u+v))
  for(const key of ['nodes','decor','fauna'])g[key]=g[key].filter(n=>K.dist(n,place)>720)
  const items=[
    [210,136,'fir',63],[346,252,'pines',107,1],[553,212,'fir',72],[660,185,'birch',91,1],[877,222,'oak',106],
    [35,239,'oak',84],[161,366,'rock',108],[0,357,'vein',79],[59,56,'rock',84],[331,103,'pines',78],
    [650,265,'sheep',37],[575,300,'sheep',37]
  ]
  const trees=items.map(([x,y,type,w,flip])=>{
    const food=type==='sheep'
    const n=g.create({kind:'node',type,team:-1,w,r:food?12:Math.round(w*(K.goods[type]==='wood'?.16:.39)),
      ...at(x,y),amount:food?120:400,flip:!!flip})
    g.nodes.push(n)
    return n
  }).slice(0,5)
  const wall=(a,b)=>K.wallLine(a,b).map(p=>g.addBuilding('wall',0,p,true))
  const [tip]=wall(place,mark(9,0))
  if(closed){wall(mark(9,-1),mark(9,-5));wall(mark(8,-5),mark(4,-5))}
  g.nav.resources();g.rebuild()
  const crew=Array.from({length:8},(_,i)=>{
    const p=enter?at(394+54*(i%4),-60-51*Math.floor(i/4)):at(636+43*(i%4),376+48*Math.floor(i/4))
    const u=g.addUnit('archer',owner,p)
    u.stance='passive';u.facing=-1
    return u
  })
  const target=enter?at(713,378):at(465,68)
  // Count crossings against the geometric outline, independently of
  // the pathfinder's own labels and of the on-screen unit images.
  const outline=[tip,...trees.slice(1),mark(4,-5),mark(9,-5),mark(9,0)]
  const inside=p=>{
    let within=false
    for(const [i,a] of outline.entries()){
      const b=outline.at(i-1)
      if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)within=!within
    }
    return within
  }
  const move=()=>K.issue(g,owner,{action:'move',point:target,ids:crew.map(u=>u.id)})
  g.begin();g.events=[]
  return {g,at,trees,crew,tip,target,move,inside}
}
module.exports=woodline

// A playable version of the comparison. Both the archers and the cutter
// belong to Blue. A right click on the nearly exhausted fir opens the lane
// without requiring the player to spend minutes on timber deliveries.
function checkpoint(){
  const K=require('./runtime.cjs'),assert=require('node:assert/strict')
  const {g,at,trees,crew,tip,move,inside}=woodline(K,{owner:0,reigns:false})
  trees[2].amount=12
  const hand=g.addUnit('villager',0,g.nav.closest(at(820,420)))
  assert.ok(inside(hand)&&!crew.some(inside)&&g.pop(0)<=g.cap(0))
  const link=g.wallSurvey(0)
  assert.ok(link.contacts.some(c=>c.b===tip&&c.trunk===trees[1]))
  assert.equal(g.nav.bypass(tip,link.around).length,0)
  assert.ok(!move().error)
  const game=g.snapshot()
  const save=K.readSolo({format:'kronenfurt.solo',ruleset:'Kronenfurt 8.1',saved:Date.UTC(2026,11,16,22),me:0,
    game,speed:1,paused:true,camera:{...at(618,243),zoom:1},
    groups:{1:crew.map(u=>u.id),2:[hand.id],3:[tip.id]},selection:[tip.id]})
  return save
}
if(require.main===module){
  const file=require('node:path').join(__dirname,'../Kronenfurt-Waldrand.json')
  const fs=require('node:fs'),data=JSON.stringify(checkpoint())+'\n'
  if(process.argv.includes('--check'))require('node:assert/strict').ok(fs.readFileSync(file,'utf8')===data,'Spielstand am Waldrand prüfen')
  else fs.writeFileSync(file,data)
}
module.exports.checkpoint=checkpoint
