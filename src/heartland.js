'use strict'
// Version 8.1. Generation happens only for a fresh map. Saves and
// replays keep the exact resources and clearing history of their author.
;((K)=>{
  const {ASPECT,dist2,cos,sin,random}=K
  // Deposits use compact staggered rows. Test all outcrops before
  // creating the first one, including on narrow shores.
  // Give each landscape a different relief for the same map number.
  const localSeed=g=>g.settings.shores&&K.landscapes.includes(g.map)?
    [...g.map].reduce((n,c)=>Math.imul(n^c.charCodeAt(0),16777619),g.seed):g.seed
  const lane=(g,p)=>{
    // The two passages through the three ridges stay open end to end.
    const x=p.x/g.W,t=g.terrain.type
    if(g.posts.some(o=>Math.abs(o.x-p.x)<61&&Math.abs(o.y-p.y)<441))return true
    if(g.terrain.bridges.some(y=>Math.abs(y-p.y)<102&&Math.abs(p.x-g.terrain.riverX(y))<517))return true
    if(t==='arena'&&g.settings.shores&&dist2(p,{x:g.W/2,y:g.H/2})<280**2)return true
    if(x>.23&&x<.77){
      if(t==='forest'&&[.325,.675].some(f=>Math.abs(p.y-f*g.H)<68))return true
      if(t==='divide'&&(x<.5?[.16,.6]:[.4,.84]).some(f=>Math.abs(p.y-f*g.H)<109))return true
    }
    return g.homes.some(h=>{
      const x=Math.abs(p.x-h.x),y=Math.abs(p.y-h.y)/ASPECT
      // Keep the exits of both the initial ring and the large arena clear.
      return Math.abs(x-y)<157&&x+y>417&&x+y<1260
    })
  }
  const lodes=[[-.5,-.44],[.5,-.44],[0,.44],[-1,.44],[1,.44]]
  function patch(g,add,clear){
    const rng=random(g.seed^0x8937713)
    const deposits=[]
    const fits=(p,r)=>clear(p,r)&&!g.units.some(u=>dist2(p,u)<(u.r+r+12)**2)
    return (kind,center,n,amount,start=false)=>{
      if(deposits.some(d=>d.kind===kind&&dist2(d.center,center)<242**2))return false
      const step=start?52:58,size=start?59:68
      const angle=rng()*6.283
      for(let j=0;j<(start?16:5);j++){
        const a=angle+j*2.39996,c=cos(a),s=sin(a)
        const cluster=lodes.slice(0,n).map(([x,y])=>({
          x:center.x+(x*c-y*s)*step,y:center.y+(x*s+y*c)*step*ASPECT
        }))
        if(cluster.some(p=>!fits(p,size*.39+1)||start&&g.homes.some(h=>K.dist(h,p)<146)||!start&&lane(g,p)))continue
        for(const {x,y} of cluster)add(kind,x,y,size-3+Math.round(rng()*5),amount,rng()>.5)
        deposits.push({center,kind})
        return true
      }
      return false
    }
  }
  // Every realm gets both kinds of ore on its own side of the wall,
  // even if a coastline or an arena occupies the preferred position.
  function firstMine(g,id,mine,kind){
    const gold=kind==='vein'
    const amount=gold&&g.terrain.type==='goldfields'?235:gold?1850:1700
    for(let j=0;j<130;j++){
      const a=j*2.39996+(gold?2.64:4.08)
      const d=j<44?218+(j%4)*8:j<88?185+(j%3)*7:486+j%4*15
      const h=g.local(id,cos(a)*d,sin(a)*d*ASPECT)
      if(mine(kind,h,gold&&j<40?4:3,amount,true))return
    }
  }
  function fields(g,add,clear,meadow,mine,rng){
    const {box,type,islets,ponds}=g.terrain,{left,top,width,height}=box
    for(const o of islets||[]){
      // Keep the centre usable as a landing destination.
      for(const dx of [-1,1])if(mine('vein',{x:o.x+dx*o.rx*.37,y:o.y},3,1420))break
    }
    if(type==='goldfields'){
      for(const y of [.3,.5,.7])for(const dx of [-152,132]){
        for(let i=0;i<10;i++){
          if(mine('vein',{x:g.W/2+dx+(rng()-.5)*130,y:g.H*y+(rng()-.5)*158},5,4600))break
        }
      }
    }
    const nx=Math.max(3,Math.round(width/722)),ny=Math.max(2,Math.round(height/524))
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const kind=(i+j)%2?'rock':'vein'
      const n=3+Math.floor(rng()*3)
      for(let k=0;k<12;k++){
        const p={x:left+width*(i+.18+.64*rng())/nx,y:top+height*(j+.19+.62*rng())/ny}
        if(meadow(p)||g.homes.some(h=>dist2(h,p)<645**2))continue
        if(mine(kind,p,n,kind==='vein'&&type==='goldfields'?155:kind==='rock'?3500:3900))break
      }
    }
    // The meadow and oasis have a few intentional orchards. No random
    // fruit carpet across the ordinary countryside. Sheep start in herds.
    if(type==='meadow'||type==='oasis'){
      const targets=type==='meadow'?[.28,.5,.72].map(y=>({x:g.W/2,y:g.H*y})):
        ponds.map(o=>({x:o.x+1/o.a+91,y:o.y}))
      for(const center of targets)for(let j=0;j<4;j++){
        const p={x:center.x+j%2*49,y:center.y+(j>>1)*37}
        if(!meadow(p)&&clear(p,23))add('berries',p.x,p.y,48,435,j%2===0)
      }
    }
    const extra=Math.round(width*height/(type==='meadow'?980000:2450000))
    for(let i=0;i<extra;i++){
      const x=left+width*(i+.5)/extra,y=top+height*(.15+rng()*.7)
      for(let j=0;j<3;j++){
        const p={x:x+j*34,y:y+j%2*18}
        if(!meadow(p)&&clear(p,16)&&(!g.settings.reigns||g.homes.every(h=>dist2(p,h)>K.pastureEdge**2)))
          add('sheep',p.x,p.y,g.settings.reigns?33:37,125,j%2===0)
      }
    }
  }
  const woods=[['fir','pines','fir','oak','birch'],['oak','oak','birch','fir'],['fir','fir','pines','birch']]
  const sizes={fir:83,pines:94,oak:109,birch:81}
  // A continuous, folded field determines the outline of each wood. The
  // planting lattice is only the distance between trunks, never a grid of
  // forest centres. Sorting the field by height keeps the timber budget
  // steady across seeds without cutting a forest off along the last row.
  function woodland(g,tree,meadow,budget){
    const {box,scale,type}=g.terrain,dense=type==='highwood',plain=g.map==='plains'||type==='meadow'
    const dry=type==='oasis',sea=!!g.terrain.regions
    const seed=localSeed(g),randomField=random(seed^0x931aad),jitter=random(seed^0x51da03)
    const samples=Float32Array.from({length:4096},()=>randomField()*2-1)
    const at=(i,j)=>samples[(i&63)+((j&63)<<6)]
    function noise(x,y){
      const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j
      const a=u*u*(3-2*u),b=v*v*(3-2*v)
      return (at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b
    }
    const spacing=dense?Math.min(55,43+6*(scale-1)):48,dy=spacing*.66
    const length=(dense?820:plain?555:665)*Math.sqrt(scale)
    const {top,left,right,bottom,width,height}=box
    const bins=Array.from({length:256},()=>[])
    let sites=0
    // Protect the natural approaches to crossings, and give each island
    // more than one clear stretch of coast for a port or a landing.
    const channels=sea?g.terrain.regions.map(r=>({...r,phase:randomField()*6.28})):[]
    for(let row=0,y=top+24;y<bottom-12;y+=dy,row++){
      for(let x=left+19+row%2*spacing*.5;x<right-12;x+=spacing){
        const p={x:x+(jitter()-.5)*13,y:y+(jitter()-.5)*9}
        if(meadow(p)||!g.terrain.inside(p.x,p.y,22)||g.terrain.wet(p.x,p.y,35))continue
        const u=(p.x-left)/length,v=(p.y-top)/(length*ASPECT)
        const a=u+.49*noise(u*1.25+27,v*1.2+17)+.13*noise(u*3.3,v*3.4+44)
        const b=v+.48*noise(u*1.1+34,v*1.4)+.12*noise(u*3.7+29,v*3.1)
        let value=.83*noise(a+7,b+5)+.47*noise(1.85*a-1.1*b,1.1*a+1.85*b+23)+
          .23*noise(a*4.4+21,b*4.4)+.095*noise(u*11,v*11+55)
        if(plain)value+=.63*Math.abs((p.y-top)/height-.5)-.32*(1-Math.abs((p.x-left)/width-.5)*2)
        if(dense){
          const path=top+height*.5+noise(u*.74,52)*height*.084
          if(Math.abs(p.y-path)<99)continue
        }
        if(channels.some(r=>Math.abs(p.x-r.x)<r.rx+20&&Math.abs(p.y-r.y)<r.ry+15&&
          (Math.abs(p.y-r.y-.14*r.ry*sin((p.x-r.x)/r.rx*3+r.phase))<96||
           Math.abs(p.x-r.x-.14*r.rx*cos((p.y-r.y)/r.ry*4+r.phase))<110)))continue
        const mix=noise(u*1.32+17,v*1.48+40)
        p.kinds=woods[mix<-.16?1:mix>.36?2:0]
        bins[K.clamp(Math.floor(120+value*73),0,255)].push(p)
        sites++
      }
    }
    const coverage=dense?.53:dry?.09:plain?.14:sea?.265:.225
    const end=Math.min(budget,g.nodes.length+Math.round(sites*coverage))
    for(let i=bins.length-1;i>=0;i--)for(const p of bins[i]){
      if(g.nodes.length>=end)return
      tree(p,p.kinds)
    }
  }
  function groves(g,add,clear,meadow,rng,apron){
    const {type,box,scale}=g.terrain,dense=type==='highwood'
    const plain=type==='meadow'||g.map==='plains',dry=type==='oasis'
    const gates=g.structures.filter(b=>K.isGate(b.type))
    const tree=(p,kinds)=>{
      if(lane(g,p)||gates.some(b=>dist2(b,p)<142**2))return
      if(g.terrain.islets?.some(o=>Math.abs(o.x-p.x)<o.rx+30&&Math.abs(o.y-p.y)<o.ry+30))return
      const kind=kinds[Math.floor(rng()*kinds.length)]
      const w=Math.round(sizes[kind]*(.87+rng()*.26))
      if(clear(p,Math.ceil(w*.16)+3))add(kind,p.x,p.y,w,kind==='pines'?240:180,rng()>.5)
    }
    for(const {id} of g.teams){
      for(const [x,y] of [[-240,-33],[-270,0],[-265,-62],[-301,-35],[-302,21],[-340,-9],[-336,27],[-372,2]]){
        const p=g.local(id,x,y)
        if(!gates.some(b=>dist2(b,p)<108**2)&&clear(p,19))add(rng()<.5?'oak':'fir',p.x,p.y,88,200,rng()>.5)
      }
      if(gates.length){
        for(const dx of [-503,503])for(const y of [-38,0,38]){
          const p=g.local(id,dx,y)
          if(clear(p,18))add('fir',p.x,p.y,80,200,dx<0)
        }
      }
      if(gates.length&&!g.nodes.some(n=>K.goods[n.type]==='wood'&&dist2(n,g.homes[id])<535**2)){
        for(const [x,y] of [[-30,-100],[15,-104],[58,-94],[-211,-39],[-218,3]]){
          const p=g.local(id,x,y)
          if(clear(p,16)&&!g.units.some(u=>dist2(u,p)<40**2))add('fir',p.x,p.y,74,200,x>0)
        }
      }
      // Keep both woodlots just outside the new building strip. The
      // starting bundle by the lumber camp stays at its original distance.
      for(const [x,y] of [[-555-apron*.85,-83],[230,-390-apron*.55]]){
        for(let row=-3;row<=3;row++)for(let col=-3;col<=3;col++){
          if(row*row+col*col>10+rng()*4)continue
          const p=g.local(id,x+col*46+(row%2)*19+rng()*9,y+row*31+rng()*9)
          if(!meadow(p))tree(p,woods[0])
        }
      }
    }
    const budget=g.settings.expanse?Math.max(9100,2020*scale*scale):5140
    if(g.settings.shores&&K.landscapes.includes(g.map))return woodland(g,tree,meadow,budget)
    // Older scenario files address trees by position. Retain the former
    // generator only when opening one of those authored maps.
    // Irregular forest edges with a staggered interior lattice. Bending
    // the whole lattice also bends the glades, without sealing the lanes.
    const nx=Math.max(3,Math.round(box.width/(dense?924:828)))
    const ny=Math.max(3,Math.round(box.height/(dense?670:595)))
    const dx=box.width/nx,dy=box.height/ny
    const broad=dense?.437:dry?.14:plain?.232:.281
    const phase=rng()*6.28
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const kinds=woods[Math.floor(rng()*woods.length)]
      const cx=box.left+dx*(i+.5),cy=box.top+dy*(j+.5)
      const rx=broad*dx*(.78+.25*rng()),ry=broad*dy*(.8+.24*rng())
      const spacing=dense?Math.min(56,44+10*(scale-1)):50
      for(let v=-ry*1.12,row=0;v<=ry*1.12;v+=spacing*.65,row++)for(let u=-rx*1.1;u<=rx*1.1;u+=spacing){
        const a=u/rx,b=v/ry
        if(a*a+b*b>.92+.14*sin(b*6+phase)+.12*cos(a*7+j)+rng()*.17)continue
        const x=u+cx+(row%2-.5)*spacing*.5,y=v+cy
        const p={
          x:x+sin(y*.005+phase)*dx*.102+(rng()-.5)*11,
          y:y+sin(x*.006+phase*.36)*dy*.085+(rng()-.5)*8
        }
        if(!meadow(p)&&g.terrain.inside(p.x,p.y,25))tree(p,kinds)
        if(g.nodes.length>=budget)return
      }
    }
  }
  K.seedLands=(g,add,clear,meadow,apron)=>{
    const mine=patch(g,add,clear)
    for(const team of g.teams)for(const kind of ['vein','rock'])firstMine(g,team.id,mine,kind)
    fields(g,add,clear,meadow,mine,random(localSeed(g)^0x31a07))
    groves(g,add,clear,meadow,random(localSeed(g)^0x311be),apron)
  }
})(globalThis.KF)
