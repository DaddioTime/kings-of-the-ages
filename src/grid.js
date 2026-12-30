'use strict'
;((K)=>{
  const {ASPECT,W,H,buildings,dist}=K
  // u and v are perpendicular axes on the ground, projected as two diagonals.
  // Odd-sized lots sit on a tile centre. Even lots straddle an intersection.
  const half=28, rise=half*ASPECT, tile=half*Math.SQRT2
  function grid(p){
    const x=(p.x-W*.5)/half,y=(p.y-H*.5)/rise
    return {u:(x+y)*.5,v:(y-x)*.5}
  }
  const project=(u,v)=>({x:W*.5+(u-v)*half,y:H*.5+(u+v)*rise})
  function snap(type,p){
    const {u,v}=grid(p),o=buildings[type].tiles%2*.5
    return project(Math.round(u-o)+o,Math.round(v-o)+o)
  }
  function overlaps(type,p,b){
    const du=Math.abs(p.x-b.x),dv=Math.abs((p.y-b.y)/ASPECT)
    return du+dv<half*(buildings[type].tiles+buildings[b.type].tiles)-1e-5
  }
  // Exact distance from a point to the nearest point on a square. Also
  // used to test contact at corners and when placing a building by a tree.
  function edge(b,p){
    const x=(p.x-b.x)*Math.SQRT1_2,y=(p.y-b.y)*Math.SQRT1_2/ASPECT
    const du=Math.max(0,Math.abs(x+y)-b.r),dv=Math.max(0,Math.abs(y-x)-b.r)
    return Math.sqrt(du*du+dv*dv)
  }
  const distance=(a,b)=>b.kind==='building'?edge(b,a)+b.r:dist(a,b)
  const corners=(p,n)=>[{x:p.x,y:p.y-n*rise},{x:p.x+n*half,y:p.y},{x:p.x,y:p.y+n*rise},{x:p.x-n*half,y:p.y}]
  // Supercover walk in tile space. A horizontal or vertical drag fills the
  // intervening steps too, so even a diagonal stretch cannot leak units.
  function wallLine(a,b,limit=64){
    let {u,v}=grid(snap('wall',a))
    const end=grid(snap('wall',b))
    const du=Math.round(end.u-u),dv=Math.round(end.v-v)
    const nu=Math.abs(du),nv=Math.abs(dv)
    let i=0,j=0
    const out=[project(u,v)]
    while((i<nu||j<nv)&&out.length<=limit){
      if(j===nv||i<nu&&(i+.5)*nv<=(j+.5)*nu){u+=Math.sign(du);i++}
      else{v+=Math.sign(dv);j++}
      out.push(project(u,v))
    }
    return out
  }
  Object.assign(K,{half,rise,tile,grid,project,snap,edge,distance,overlaps,corners,wallLine})
})(globalThis.KF)
