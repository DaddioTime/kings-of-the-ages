'use strict'
;((K)=>{
  const {sin,cos,clamp}=K
  function configureMap(t,key,seed){
    const {W,H,box}=t,phase=K.random(seed^0xbb535)()*6.283
    const width=box.width,height=box.height,mid=W/2
    const at=y=>(y-box.top)/height
    if(key==='coast'){
      // A sheltered inlet fed from the north ends in a shallow, narrow
      // estuary. Armies can go around the cape even without a shipyard.
      t.riverX=y=>mid+width*(.036*sin(at(y)*6.3+phase)+.012*sin(at(y)*16+phase))
      t.waterRadius=y=>{
        const f=at(y)
        if(f>.77)return -1000
        return (.5-.5*cos((.77-f)*4.08))*width*.115+55+22*sin(f*22+phase)+11*cos(y*.021+phase)
      }
      t.passes=[box.top+height*.84]
    }
    if(key==='islands'){
      const passages=[.317,.683].map(f=>Math.floor(box.top+f*height))
      t.bridges=passages;t.passes=passages
      t.riverX=y=>mid+32*sin(y*.006+phase)+16*sin(y*.017)
      const size=Math.min(2,width/3584)
      t.waterRadius=y=>{
        const d=Math.min(Math.abs(y-passages[0]),Math.abs(y-passages[1]))
        const q=clamp((d-38)/(height*.086),0,1)
        const r=width*.101+17*sin(.027*y+phase)+23*cos(.014*y)
        return 87+(r-87)*q*q*(3-2*q)
      }
      t.islets=[.134,.5,.866].map((f,i)=>{
        const y=Math.round(box.top+height*f),x=t.riverX(y)+(i%2?1:-1)*24*size
        return {x,y,rx:(i===1?158:132)*size,ry:(i===1?133:106)*size}
      })
      // Horizontal chords are shared by shoreline painting and navigation.
      t.shore=y=>{
        const k=at(y),o=t.islets[k<.317?0:k<.683?1:2]
        const dy=(y-o.y)/o.ry
        if(Math.abs(dy)>=1)return null
        return {x:o.x+9*sin(y*.022+phase),radius:o.rx*Math.sqrt(1-dy*dy)*(1+.06*cos(y*.037+phase))}
      }
    }
    if(key==='highlands'){
      t.riverX=y=>mid+width*.047*sin(at(y)*10.2+phase)+37*sin(y*.015+phase)
      t.passes=[.18,.5,.82].map(f=>Math.round(box.top+height*f))
    }
    if(key==='plains'){
      t.riverX=y=>mid+45*cos(y*.007+phase)
      t.passes=[.25,.5,.75].map(f=>Math.round(box.top+height*f))
    }
  }
  function elevation(t,key,seed){
    const {W,H}=t,step=32,nx=Math.ceil(W/step)+1,ny=Math.ceil(H/step)+1
    const arr=new Float32Array(nx*ny),light=new Float32Array(nx*ny)
    const phase=K.random(seed^0x553727)()*6.28
    const amplitude={highlands:39,pass:26,plains:7,islands:16,river:14,lakes:15,coast:25}[key]||13
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const x=i*step,y=j*step
      const hill=.26*sin(x*.009+phase+cos(y*.008))+.29*cos(y*.011+sin(x*.01)+phase)+.17*cos(y*.019+x*.014)+.09*sin(y*.022-x*.017+phase)
      const near=t.waterRadius(y),dy=Math.abs(t.riverX(y)-x)
      let value=amplitude*(.85+hill)
      if(key==='pass'||key==='highlands'){
        const saddle=clamp(Math.min(...t.passes.map(p=>Math.abs(y-p)))/213,0,1)
        value+=Math.max(0,1-dy/370)**2*saddle*106
      }
      if(t.plateaux)for(const p of t.plateaux){
        const r=Math.min(535,H/(Math.ceil(t.plateaux.length/2)*1.6))
        value+=clamp((r+75-Math.sqrt((x-p.x)**2+((y-p.y)/K.ASPECT)**2))/144,0,1)*83
      }
      if(near>0&&!t.shore?.(y))value*=clamp((dy-near)/130,0,1)
      if(t.paintHeight)value=t.paintHeight(x,y,value)
      if(t.wet(x,y))value=0
      arr[j*nx+i]=value
    }
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const k=j*nx+i
      const slope=.48*(arr[k+(i<nx-1?1:0)]-arr[k-(i>0?1:0)])+.61*(arr[k+(j<ny-1?nx:0)]-arr[k-(j>0?nx:0)])
      light[k]=clamp(slope*1.54+arr[k]*.055,-41,41)
    }
    const sampler=field=>(x,y)=>{
      const a=clamp(x/step,0,nx-1.001),b=clamp(y/step,0,ny-1.001),u=a|0,v=b|0
      const f=a-u,h=b-v,k=u+v*nx
      return (field[k]*(1-f)+field[k+1]*f)*(1-h)+(field[k+nx]*(1-f)+field[k+nx+1]*f)*h
    }
    t.elevation=sampler(arr)
    t.shading=sampler(light)
  }
  Object.assign(K,{configureMap,elevation,waterMap:key=>!!K.maps[key]?.naval})
})(globalThis.KF)
