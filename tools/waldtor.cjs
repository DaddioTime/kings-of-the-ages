'use strict'
// A small playable example of the two forest ends. It goes through the
// regular save reader and uses the same gate, movement and housing rules.
const K=require('./runtime.cjs'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const file=path.join(__dirname,'../Kronenfurt-Waldtor.json')
function create(){
  const g=new K.Game({reigns:false,discoveries:true,map:'highwood',size:'medium',seed:523,stocks:'rich',startAge:3,humans:[0],
    fog:false,peace:20,limit:200,housing:25,difficulty:'easy',civilizations:[8,9],victory:'conquest'})
  const h=g.home(),p=(x,y)=>({x:h.x+x,y:h.y+y}),rng=K.random(51560)
  const tile=(x,y)=>p(x*K.half,y*K.rise)
  // The rest of the map is an ordinary Königsforst. Keep an open rally
  // field on both sides of the wall, with timber and ore within walking range.
  g.nodes=g.nodes.filter(o=>Math.abs(o.x-h.x)>765||o.y<h.y-422||o.y>h.y+565)
  g.decor=g.decor.filter(o=>K.dist(h,o)>766)
  const plant=(type,o,w,amount,r)=>g.nodes.push(g.create({...o,kind:'node',type,w,
    r:r||Math.round(w*.16),amount,flip:rng()<.5,team:-1}))
  for(const side of [-1,1]){
    for(let j=-8;j<=11;j++){
      const rows=Math.floor(4+1.8*Math.sin(j*.72+side)+rng()*2)
      for(let i=0;i<rows;i++){
        const kind=['oak','fir','pines','birch','fir','oak'][Math.floor(rng()*6)]
        const w={fir:83,oak:108,pines:103,birch:84}[kind]+Math.round(rng()*10)-5
        const x=398+i*51+Math.abs(j%2)*18+7*rng()+(j>=9?(j-8)*30:0)
        const y=j*37+8*rng()
        plant(kind,p(x*side,y),w,kind==='pines'?720:540)
      }
    }
    for(const [x,y] of [[0,0],[54,0],[25,38],[80,38]])plant(side>0?'rock':'vein',p(side*(430+x),486+y),65,1700,25)
  }
  for(const [x,y] of [[-310,53],[-285,89],[-324,107]])plant('berries',p(x,y),53,370,20)
  g.nav.resources()
  const fence=(y,door)=>{
    const plan=g.wallPlan(0,'wall',tile(-12,y),tile(12,y),door)
    assert.equal(plan.error,'')
    const wallRun=g.nextId
    return plan.tiles.map(o=>{
      const b=g.addBuilding(o.type,0,o,true)
      Object.assign(b,{wallRun,axis:o.axis})
      if(K.isGate(b.type))b.locked=true
      return b
    })
  }
  fence(-11,false)
  const front=fence(15,true),gate=front.find(o=>K.isGate(o.type))
  assert.ok(gate)
  const build=(type,x,y)=>{
    const at=K.snap(type,tile(x,y))
    const problem=g.canBuild(0,type,at,false,true)
    assert.ok(!problem,[type,x,y,problem].join(' '))
    return g.addBuilding(type,0,at,true)
  }
  for(const side of [-1,1])for(const [x,y] of [[10,-6],[7,-7],[4,-6],[10,-2],[7,-3]])build('house',side*x,y)
  build('mill',10,2)
  const farm=build('farm',9,6)
  g.rebuild()
  assert.equal(g.wallSurvey(0).contacts.length,4)
  const troops=[]
  const types=['yeoman','guard','yeoman','archer','knight','spear','guard','knight']
  for(let j=0;j<6;j++)for(let i=0;i<16;i++){
    const row=i<8?i:15-i
    const unit=g.addUnit(types[(row+(j%2)*2)%types.length],0,p((i-7.5)*40+(j%2)*9,373+j*23))
    unit.facing=unit.x<h.x?1:-1
    troops.push(unit)
  }
  assert.ok(g.pop(0)<=g.cap(0))
  const hands=g.people(0,'villager')
  g.harvest(hands[0],K.nearest(g.nodes,hands[0],n=>n.type==='berries'))
  g.harvest(hands[1],farm)
  g.harvest(hands[2],K.nearest(g.nodes,hands[2],n=>K.goods[n.type]==='wood'&&K.dist(n,h)>450&&n.y<h.y-55))
  g.rebuild();g.begin()
  return K.readSolo(JSON.parse(JSON.stringify({
    format:'kronenfurt.solo',ruleset:'Kronenfurt 8.1',saved:Date.UTC(2026,11,16,20),me:0,game:g.snapshot(),
    speed:.75,paused:true,camera:{...p(0,150),zoom:.643},
    groups:{1:troops.map(u=>u.id),2:[gate.id],3:troops.filter(u=>u.type==='knight').map(u=>u.id),
      4:[front[0].id],5:[front.at(-1).id]},selection:[front[0].id]
  })))
}
if(require.main===module){
  const data=JSON.stringify(create())+'\n'
  if(process.argv.includes('--check'))assert.ok(fs.readFileSync(file,'utf8')===data,'Spielstand am Waldtor prüfen')
  else fs.writeFileSync(file,data)
}
module.exports={create}
