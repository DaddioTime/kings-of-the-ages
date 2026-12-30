'use strict'
;((K)=>{
  const {W,H,random,dist,sq,goods} = K
  // Keep the outer pastures and game beyond the initial line of sight,
  // including the extra view from an elevated village and its scout.
  K.pastureEdge=870
  const homes=[K.project(-8,20),K.project(8,-20)].map(p=>K.snap('hall',p))
  // Geometry is a property of a match. Replays, editor previews and active
  // games with different dimensions can coexist in the same browser tab.
  function dimensions(settings={}){
    const scale=settings.expanse?({small:1,medium:1.5,large:2,vast:2.5,giant:3}[settings.size]||1):1
    return {W:W*scale,H:H*scale,scale}
  }
  function bounds(settings){
    const {W,H}=dimensions(settings),size=settings.size
    if(settings.expanse)return {left:0,right:W,top:0,bottom:H,width:W,height:H}
    const mx={small:436,medium:225,large:0}[size]||0,my=mx*.57
    return {left:mx,right:W-mx,top:my,bottom:H-my,width:W-2*mx,height:H-2*my}
  }
  function starts(mode,settings={},seed=1){
    if(settings.procedural){
      const {W,H}=dimensions(settings),box=bounds(settings),rng=random(seed^8345629),points=[]
      const n=settings.sides.length,rows=Math.ceil(n/2)
      if(n===3){
        const west=box.left+box.width*.221+(rng()-.5)*88
        const gap=box.height*(.258+rng()*.046)
        return [[west,H/2],[W-west,H/2-gap],[W-west,H/2+gap]].map(([x,y])=>K.snap('hall',{x,y}))
      }
      for(let row=0;row<rows;row++){
        const band=box.height/rows
        const offset=rows>=3?((row%2?1:-1)*148):0
        const x=box.left+box.width*.215+offset+(rng()-.5)*122
        const y=box.top+band*(row+.5)+(rng()-.5)*Math.min(125,band*.13)
        for(let k=0;k<2&&points.length<n;k++){
          const yy=rows===1?(k?H-y-118:y+118):y
          const xx=k?W-x:x
          points.push(K.snap('hall',{x:xx,y:yy}))
        }
      }
      return points
    }
    if(mode==='duel')return homes
    const corners=[K.project(-5,30),K.project(5,-30),K.project(-30,5),K.project(30,-5)]
    return mode==='triple'?[K.project(-18,18),corners[1],corners[3]]:corners
  }
  const maps={
    river:{
      name:'Kronenfurt',desc:'Ein gewundener Fluss mit vier Brücken.',
      bridges:[284,800,1312,H-284],
      riverX:y=>W/2-247*K.riverBend(1.78*K.sin((y-H/2)*Math.PI/512)),
      waterRadius:y=>86+9*K.cos(y*.014)+6*K.sin(y*.033)+3*K.sin(y*.132)+2*K.cos(y*.318)
    },
    pass:{
      name:'Steinpass',desc:'Zwei enge Pässe im Fels. Gut zu verteidigen.',
      bridges:[],
      riverX:y=>W/2+105*K.sin((y-H/2)*.009)+29*K.cos(y*.019),
      waterRadius:()=>-1000
    },
    lakes:{
      naval:true,name:'Seeland',desc:'Zwei Seen mit Fischerei, Fähren und Seehandel.',
      bridges:[],
      riverX:y=>W/2+150*K.sin((y-H/2)*.005)+16*K.sin(y*.033),
      waterRadius:y=>{
        const t=(Math.min(y,H-y)-436)/309
        if(Math.abs(t)>=1)return -1000
        return (360+36*K.cos(y*.022)+15*K.sin(y*.044))*Math.sqrt(1-t*t)+4*K.sin(y*.219)
      }
    },
    islands:{name:'Inselkranz',desc:'Drei Rohstoffinseln, zwei Landbrücken und ein durchgehender Seeweg.',naval:true,bridges:[670,1443],riverX:()=>W/2,waterRadius:()=>320},
    coast:{name:'Bernsteinküste',desc:'Eine tiefe Bucht mit Fischgründen, einem schmalen Mündungsarm und einem Weg ums Kap.',naval:true,bridges:[],riverX:()=>W/2,waterRadius:y=>y<.77*H?65+310*(.77-y/H):-1000},
    highlands:{name:'Hochgrat',desc:'Eine steile Gebirgskette mit drei Tälern und erhöhten Aussichtspunkten.',bridges:[],riverX:()=>W/2,waterRadius:()=>-1000},
    plains:{name:'Weites Land',desc:'Sanfte Hügel und grosse freie Flächen für Dörfer, Weiden und Handelswege.',bridges:[],riverX:()=>W/2,waterRadius:()=>-1000}
  }
  for(const terrain of Object.values(maps)){
    const {bridges,riverX,waterRadius}=terrain
    terrain.onBridge=(x,y)=>bridges.some(by=>Math.abs(y-by)<22&&Math.abs(x-riverX(by))<160)
    terrain.wet=(x,y,pad=0)=>Math.abs(x-riverX(y))<waterRadius(y)+pad
    terrain.land=(x,y)=>x>10&&x<W-10&&y>8&&y<H-8&&(!terrain.wet(x,y,6)||terrain.onBridge(x,y))
  }
  function makeTerrain(key,settings,seed){
    const source=maps[key],rng=random(seed^506893),box=bounds(settings)
    const {W,H,scale}=dimensions(settings)
    const terrain={...source,box,W,H,scale}
    const phase=rng()*6.28,amplitude=122+rng()*88
    if(settings.procedural){
      const jitter=()=>(rng()-.5)*90
      const cuts=[.12,.38,.62,.88].map(f=>Math.round(box.top+f*box.height+jitter()))
      if(key==='river'){
        terrain.bridges=cuts
        terrain.riverX=y=>W/2+amplitude*K.sin(y*6.3/box.height*1.65+phase)+32*K.sin(y*.014+phase)
        const width=67+rng()*18
        terrain.waterRadius=y=>width+8*K.cos(y*.023+phase)+4*K.sin(y*.044)+2*K.cos(y*.28)
      }else if(key==='lakes'){
        const rx=box.width*(.093+rng()*.018),ry=box.height*(.143+rng()*.02)
        const ponds=[box.top+box.height*.235+jitter(),box.bottom-box.height*.235+jitter()]
        terrain.riverX=y=>W/2+66*K.sin(y*.005+phase)+14*K.sin(y*.023)
        terrain.waterRadius=y=>{
          const dy=Math.min(...ponds.map(c=>Math.abs(c-y)))/ry
          return dy>=1?-1000:rx*Math.sqrt(1-dy*dy)*(1+.087*K.sin(y*.032+phase))
        }
        terrain.passes=[H/2]
      }else{
        terrain.riverX=y=>W/2+115*K.sin(y*.006+phase)+16*K.cos(y*.021)
        terrain.passes=cuts.slice(1,3)
      }
    }
    K.configureMap(terrain,key,seed)
    // Land and water navigation query the same integer scan lines once
    // per column. Cache the profile without rounding fractional positions.
    const profile=fn=>{
      const table=new Float64Array(H+1)
      table.fill(NaN)
      return y=>{
        if(!Number.isInteger(y)||y<0||y>H)return fn(y)
        const value=table[y]
        return value===value?value:(table[y]=fn(y))
      }
    }
    terrain.riverX=profile(terrain.riverX)
    terrain.waterRadius=profile(terrain.waterRadius)
    const {bridges,riverX,waterRadius}=terrain
    terrain.passes??=bridges.length?bridges:[800,1312]
    terrain.inside=(x,y,pad=0)=>x>=box.left+pad&&x<=box.right-pad&&y>=box.top+pad&&y<=box.bottom-pad
    terrain.onBridge=(x,y)=>bridges.some(by=>Math.abs(y-by)<22&&Math.abs(x-riverX(by))<160)
    terrain.wet=(x,y,pad=0)=>Math.abs(x-riverX(y))<waterRadius(y)+pad
    if(terrain.shore){
      const islands=terrain.islets
      terrain.wet=(x,y,pad=0)=>{
        if(Math.abs(x-riverX(y))>=waterRadius(y)+pad)return false
        const s=terrain.shore(y)
        if(s&&Math.abs(x-s.x)<s.radius-pad)return false
        if(pad<0)for(const o of islands)if(((x-o.x)/(o.rx-pad+9))**2+((y-o.y)/(o.ry-pad))**2<1)return false
        return true
      }
    }
    K.expandTerrain(terrain,key,settings,seed)
    if(settings.shores)terrain.type??=key
    terrain.land=(x,y)=>terrain.inside(x,y,9)&&(!terrain.wet(x,y,6)||terrain.onBridge(x,y))
    if(settings.living)K.elevation(terrain,key,seed)
    return terrain
  }
  const plaza=[
    ['well',-195,66,60],['cart',-312,87,68],
    ['fence',-398,16,58],['fence',-353,43,60,true],['fence',210,-181,61],
    ['fence',249,-158,65,true],['flowers',-166,76,42],['flowers',-309,33,37],
    ['flowers',219,-24,42],['flowers',-295,-127,37],['flowers',123,177,34]
  ]
  // Coordinates for roads are relative to each town. The first route goes
  // through the nearest crossing, so the visible path is also navigable.
  const paths=[
    [51,[[-810,268],[-595,220],[-463,139],[-307,151],[-205,135],[-88,77],[-23,62],[117,61],[225,29],[380,32],[625,32]]],
    [28,[[-65,67],[-135,4],[-216,-11],[-254,-76],[-245,-145],[-182,-280],[-215,-438]]],
    [21,[[-340,20],[-278,57],[-206,61],[-128,91]]],
    [27,[[135,55],[150,-32],[193,-56],[393,-42]]],
    [32,[[76,66],[53,164],[-33,236],[-81,375],[-37,573]]],
    [26,[[176,46],[162,129],[172,202],[344,278],[540,407]]],
    [32,[[16,0],[-10,69]]]
  ]
  const local=(team,dx,dy,points=homes,width=W)=>({x:points[team].x+(points[team].x>width/2?-dx:dx),y:points[team].y+dy})
  function createWorld(game) {
    const {wet,bridges,riverX,passes,inside,box,W,H,scale}=game.terrain
    const open=game.settings.expanse,heritage=game.settings.heritage,marches=game.settings.marches
    // Leave two complete buildable rings in tile space, including the
    // corners of the wall where a circular clearing used to fall short.
    const belt=(p,r)=>heritage&&game.homes.some(h=>{
      const d=(Math.abs(h.x-p.x)+Math.abs(h.y-p.y)/K.ASPECT)*Math.SQRT1_2
      return d+r>7.5*K.tile&&d-r<10.5*K.tile
    })
    const homes=game.homes,local=(id,x,y)=>game.local(id,x,y)
    const rng=random(game.seed),pick=a=>a[Math.floor(rng()*a.length)]
    const objects=game.nodes, decor=game.decor
    // Bulk generation queries just the local cells. The same exact distance
    // test is used inside a bucket, preserving previous maps for old saves.
    const clusters=new Map()
    const sector=(x,y)=>Math.floor(x/144)+128*Math.floor(y/144)
    function blocked(p,r){
      const index=sector(p.x,p.y)
      for(let dy=-128;dy<=128;dy+=128)for(let dx=-1;dx<=1;dx++){
        const nodes=clusters.get(index+dy+dx)
        if(nodes)for(const n of nodes)if(sq(n.x-p.x)+sq((n.y-p.y)*1.32)<sq(n.r+r))return true
      }
      return false
    }
    function add(type,x,y,size,amount,flip=false) {
      if(heritage&&goods[type]==='wood')amount*=marches?3:2
      const r=type==='sheep'?12:goods[type]==='wood'?Math.round(size*.16):Math.round(size*.39)
      const n=game.create({kind:'node',type,x,y,w:size,r,amount,flip,team:-1})
      const cell=sector(x,y)
      if(!clusters.has(cell))clusters.set(cell,[])
      clusters.get(cell).push(n)
      objects.push(n)
      return n
    }
    function landscape(type,x,y,w,flip=false,solid=false){
      decor.push({type,x,y,w,flip,solid})
    }
    if(game.terrain.regions)K.atollPosts(game)
    else for(const x of [box.left+148,box.right-148].map(x=>game.settings.procedural?x:x<W/2?235:W-235)){
      game.posts.push(game.create({kind:'post',type:'post',x,y:H/2,w:145,r:56,team:-1}))
    }
    for(let id=0;id<homes.length;id++){
      const t=game.teams[id]
      t.home=game.addBuilding('hall',id,homes[id],true).id
      for(const [type,dx,dy,w,flip=false] of plaza){
        if(heritage&&type!=='flowers')continue
        const p=local(id,dx,dy)
        if(!inside(p.x,p.y,30)||wet(p.x,p.y,45))continue
        landscape(type,p.x,p.y,w,!!flip!==(homes[id].x>W/2),['well','cart'].includes(type))
      }
      // Each start has the same nearby food, ore and livestock, independently
      // of procedural placement. A second vein is just beyond the first wood.
      const stores=heritage?[
        ['vein',-187,72,97],['rock',-119,-128,96],
        ['berries',-64,188,57],['berries',-121,179,49],['berries',-17,209,47],
        ['sheep',139,56,40],['sheep',185,41,37],['sheep',153,88,40],['sheep',211,74,38],
        ['sheep',-327,83,36],['sheep',-288,69,40],['sheep',170,-125,39],['sheep',206,-102,37],
        ['vein',-619,135,97],['rock',-644,-189,97],
        ['berries',380,205,53],['berries',407,173,48],['berries',436,207,47]
      ]:[
        ['vein',-319,204,85],['vein',-250,219,67],['vein',-284,246,75],['vein',-363,236,71],
        ['rock',-112,-217,79],['rock',-55,-247,87],['rock',-165,-246,66],['rock',-28,-208,61],
        ['berries',-64,188,57],['berries',-121,212,52],['berries',-57,234,45],['berries',-17,206,47],
        ['berries',305,162,53],['berries',332,132,48],['berries',351,167,47],
        ['sheep',139,56,40],['sheep',185,41,37],['sheep',153,88,40],['sheep',211,74,38],
        ['sheep',-351,-52,36],['sheep',-308,-41,40],['sheep',170,-125,39],['sheep',206,-102,37],
        ['vein',-619,135,84],['vein',-675,160,78],['rock',-683,-190,71],['rock',-634,-220,78]
      ]
      if(game.settings.reigns){
        // Keep the starter flock within sight, in the same clearing as the
        // hall. Leave a lane between the animals and the scout's start.
        const first=stores.findIndex(s=>s[0]==='sheep')
        stores.splice(first,8,['sheep',139,53,34],['sheep',183,41,32],['sheep',155,85,34],
          ['sheep',207,73,33],['sheep',221,31,31])
      }
      for(const [type,dx,dy,w] of stores){
        if(marches&&(type==='vein'||type==='rock'||type==='berries'&&dx>0))continue
        let p=local(id,dx,dy)
        if(game.settings.procedural||heritage){
          const valid=q=>(!heritage||type==='sheep'||!belt(q,w*.4+6))&&inside(q.x,q.y,44)&&!wet(q.x,q.y,w*.52)&&
            !game.posts.some(o=>dist(q,o)<o.r+w*.5)&&
            !homes.some((h,j)=>j!==id&&dist(q,h)<238)&&
            !objects.some(o=>dist(q,o)<o.r+w*.23)&&!decor.some(o=>o.solid&&dist(q,o)<o.w*.38+w*.28)
          for(let i=1;i<=64&&!valid(p);i++){
            const a=i*2.39996+id,rad=Math.min(heritage?630:440,dist(homes[id],local(id,dx,dy)))+(i%6-2)*9
            p=local(id,K.cos(a)*rad,K.sin(a)*rad*K.ASPECT)
          }
          if(game.settings.reigns&&type==='sheep'&&!valid(p)){
            for(let k=0;k<144&&!valid(p);k++){
              const a=k*2.39996+id,r=142+k%9*13
              p=local(id,K.cos(a)*r,K.sin(a)*r*K.ASPECT)
            }
          }
          if(!valid(p))continue
        }
        add(type,p.x,p.y,w,type==='sheep'?125:type==='berries'?370:heritage?4650:1350,rng()>.5)
      }
      for(const pos of [[-132,17],[-89,78],[-42,97]])game.addUnit('villager',id,local(id,...pos))
      game.addUnit('scout',id,local(id,124,-34))
    }
    if(game.terrain.islets&&!marches){
      for(const o of game.terrain.islets){
        for(const [dx,dy,type,w,amount] of [[-40,-19,'vein',67,2100],[35,8,'vein',60,1500],[71,-32,'fir',80,210],[-77,26,'oak',81,200],[5,-56,'berries',49,570]]){
          if(!wet(o.x+dx,o.y+dy,24))add(type,o.x+dx,o.y+dy,w,amount,dx<0)
        }
      }
    }
    if(game.map==='pass'||game.map==='highlands'){
      const peaks=random(game.seed+894)
      for(let y=0;y<H+30;y+=32){
        if(passes.some(pass=>Math.abs(y-pass)<(game.map==='highlands'?150:102)))continue
        const x=riverX(y),w=134+peaks()*56
        landscape('crag',x,y,w,peaks()>.5,true)
        if(game.map==='highlands'){
          const b=decor.at(-1)
          b.style=y%128===0?'peak':y%64===0?'bluff':'headland'
          b.w*=b.style==='peak'?1.42:1.08
        }
        if(peaks()>.28)landscape('crag',x+peaks()*164-82,y+peaks()*16,69+peaks()*68,peaks()>.5,true)
      }
    }
    const clear = (p,r) => {
      if(belt(p,r+13)||wet(p.x,p.y,r+18)||!inside(p.x,p.y))return false
      if(bridges.some(y=>Math.abs(p.y-y)<58&&Math.abs(p.x-riverX(y))<212))return false
      if(!bridges.length&&passes.some(y=>Math.abs(p.y-y)<68&&Math.abs(p.x-W/2)<340))return false
      if(game.posts.some(o=>dist(p,o)<r+150))return false
      if(game.structures.some(s=>dist(p,s)<s.r+r+18))return false
      if(blocked(p,r))return false
      if(decor.some(d=>(d.solid||d.type==='field')&&dist(d,p)<d.w*.48+r))return false
      return true
    }
    // Leave a broad construction apron on the river side of each capital
    // and two passages to the wood. Local supplies remain within one trip.
    // On large maps the additional ground should also be available in
    // sight of the hall. The Königsforst deliberately keeps a close tree line.
    const apron=marches&&game.terrain.type!=='highwood'?Math.sqrt(Math.max(0,scale-1.5))*350:0
    const meadow=p=>heritage?homes.some(h=>Math.abs(h.x-p.x)+Math.abs(h.y-p.y)/K.ASPECT<565+apron):open&&homes.some(h=>{
      const x=(p.x-h.x)*(h.x<W/2?1:-1),y=p.y-h.y
      return x>-265&&x<638&&y>-343&&y<344
    })
    // Small, irregular mixed forests. Trunks obstruct movement at ground level.
    function forest(cx,cy,rx,ry,count,wilderness=false){
      const forestType=pick([0,0,1,2])
      for(let i=0;i<count*4&&count>0;i++){
        const a=rng()*2*Math.PI,rad=Math.sqrt(rng()),p={x:cx+K.cos(a)*rx*rad,y:cy+K.sin(a)*ry*rad}
        const kind=pick([['pines','fir','fir','birch','oak','oak','fir'],['oak','oak','birch','fir'],['fir','pines','pines','birch']][forestType])
        const w=Math.round((kind==='oak'?112:kind==='birch'?81:kind==='pines'?93:77)*(.69+rng()*.51))
        if(wilderness&&game.settings.living&&rx>106&&ry>74&&rad<.37)continue
        if(meadow(p)||!clear(p,w*.28+3))continue
        add(kind,p.x,p.y,w,kind==='pines'?240:180,rng()>.5)
        count--
      }
    }
    if(marches){
      K.furnish(game,add,landscape,forest,clear)
      K.seedLands(game,add,clear,meadow,apron)
      return
    }
    for(let id=0;id<homes.length;id++){
      const treelines=heritage?[
        [-533,-63,85,132,28],[-312,-288,131,81,20],[380,-272,122,91,17],
        [-231,339,145,79,19],[526,244,116,92,15]
      ]:[
        [-508,-85,112,193,39],[-321,-198,131,71,21],[-376,146,55,44,5],[-113,-370,332,95,40],
        [255,-286,168,80,23],[539,-230,93,91,10],
        [-505,298,133,112,19],[-198,400,168,72,17],[159,375,116,83,12],[494,301,96,111,13]
      ]
      // A modest stand behind the centre gives a short first lumber run.
      if(heritage)for(const [dx,dy] of [[-240,-33],[-270,0],[-265,-62],[-301,-35],[-302,21],[-340,-9],[-336,27],[-372,2]]){
        const p=local(id,dx,dy)
        if(clear(p,20))add(pick(['fir','oak','birch']),p.x,p.y,88,200,rng()>.5)
      }
      for(const [dx,dy,rx,ry,n] of (game.terrain.type==='oasis'?treelines.slice(0,2):treelines)){
        const p=local(id,dx,dy)
        forest(p.x,p.y,rx,ry,n)
      }
    }
    // Stratified deposits prevent large empty districts on any seed.
    for(let gy=100;gy<H;gy+=280)for(let gx=110;gx<W;gx+=310){
      if(homes.some(h=>Math.abs(gx-h.x)<485&&Math.abs(gy-h.y)<315))continue
      const type=['berries','rock','vein','sheep'][((gx-110)/310+2*(gy-100)/280)%4]
      const ore=['rock','vein'].includes(type)
      if(heritage&&ore&&rng()<.26)continue
      for(let j=0;j<(heritage?(ore?2:4):5);j++){
        const p={x:gx+rng()*128-64,y:gy+rng()*94-47}
        if(meadow(p)||!clear(p,heritage&&ore?41:27))continue
        add(type,p.x,p.y,type==='sheep'?37:type==='berries'?48:heritage?97:68,type==='sheep'?125:type==='berries'?390:heritage?4250:1350,rng()>.5)
      }
    }
    for(let i=0;i<106*scale;i++){
      const p={x:W*rng(),y:H*rng()}
      if(homes.some(h=>Math.abs(p.x-h.x)<651&&Math.abs(p.y-h.y)<470))continue
      const kind=pick(['rock','berries','berries','vein'])
      for(let j=0;j<3;j++){
        const pt={x:p.x+rng()*108-54,y:p.y+rng()*75-36}
        if(heritage&&kind!=='berries'&&j>0)break
        if(!clear(pt,heritage&&kind!=='berries'?41:30))continue
        if(kind==='rock'&&rng()<.33)landscape('crag',pt.x,pt.y,80+rng()*70,rng()>.5,true)
        else add(kind,pt.x,pt.y,(kind==='berries'?46:heritage?92:66)+rng()*25,kind==='berries'?400:heritage?4650:1450,rng()>.5)
      }
    }
    for(let i=0;i<(game.terrain.type==='oasis'?7:game.map==='plains'||game.terrain.type==='meadow'?41:heritage?71:125)*scale;i++){
      const x=W*rng(), y=H*rng()
      if(homes.some(h=>Math.abs(x-h.x)<733&&Math.abs(y-h.y)<547))continue
      forest(x,y,75+rng()*111,57+rng()*75,7+Math.floor(rng()*18),true)
    }
    for(let x=box.left;x<=box.right;x+=180){
      forest(x,box.top+5,145,89,11);forest(x,box.bottom-5,147,75,12)
    }
    for(let y=box.top;y<=box.bottom;y+=167){
      forest(box.left+16,y,90,134,13);forest(box.right-10,y,86,136,13)
    }
    K.furnish(game,add,landscape,forest,clear)
  }
  Object.assign(K,{dimensions,homes,starts,maps,makeTerrain,local,paths,createWorld})
})(globalThis.KF)
