'use strict'
// Coordinates on each building's own 300 by 300 reference grid. The pin is
// fixed to the existing mast. Only the cloth moves. Static art is retained
// for portraits, the fog-of-war memory and reduced motion.
;((K)=>{
  const {clamp}=K
  // Pole x, upper attachment, right extent of cloth, lower extent, optional
  // left inset and top clearance. The roof itself stays on the static layer.
  const poles={
    eraHall1:[[140,19,263,93,1,4]],eraHall2:[[153,18,249,53]],
    eraHall3:[[156,9,222,30]],eraHall4:[[156,8,221,31]],eraHall5:[[157,11,215,33]],
    era8Hall1:[[37,24,122,65,1,5]],era8Hall2:[[165,10,242,56]],era8Hall3:[[157,11,228,51]],
    era8Hall4:[[161,11,227,41]],era8Hall5:[[153,7,244,41]],
    era9Hall2:[[157,11,223,48]],era9Hall3:[[157,12,223,49]],era9Hall4:[[155,9,219,38]],
    era10Hall2:[[164,12,237,55]],era10Hall3:[[160,10,235,43]],era10Hall4:[[159,7,228,34]],
    era8Barracks4:[[75,13,130,36]],
    hall:[[69.4,88,104,101],[228.6,93,262,107]],
    hall2:[[36.5,99,85,117],[245.6,123,299,139]],
    hall3:[[167.8,11,229,38]],
    citadel:[[65.3,72,104,88],[250.4,72,292,88]],
    tower:[[155,9,253,27,5]],
    castle:[[156.2,9,210,27],[49.5,60,93,76],[251.1,64,297,79]],
    wonder:[[158.4,8,187,20],[93.1,66,110,75],[225.3,66,241,74]],
    market:[[87.3,32,129,47],[174.7,13,213,27]],
    barracks:[[234,7,270,23],[74.8,42,100,54]],
    barracks2:[[237,9,278,23],[84.5,43,119,56,3]],
    barracks3:[[225.6,7,264,21],[76,42,106,53]],
    barracks4:[[241.4,8,279,24],[90.1,34,126,48]],
    barracks5:[[233.2,7,264,18],[161.3,35,189,45]],
    citadelStyle0:[[158.8,5,196,17],[100.3,34,131,46],[222.1,48,254,61]],
    citadelStyle1:[[174.4,4,210,16],[68.4,59,102,71],[241.5,62,270,75]],
    citadelStyle2:[[206.1,5,241,17],[113.4,36,149,48]],
    citadelStyle3:[[151.2,4,192,16]],
    citadelStyle4:[[138.3,3,171,15],[228.2,61,263,74]],
    citadelStyle5:[[162.5,5,216,21],[237.6,124,266,135]],
    citadelStyle6:[[68,63,99,75]],
    citadelStyle7:[[180.4,4,215,16],[59.5,75,85,84]],
    guild0:[[162.5,20,220,41,4,7]],guild2:[[156.5,21,202,39,4,7]],
    guild4:[[100.6,11,166,32,5,7]],guild6:[[158.8,10,199,24,3,6]],
    chapel:[[247.4,32,286,47]],lumber:[[201.7,12,252,28]]
  }
  const layers=new WeakMap()
  function flagBase(i){
    const anchors=poles[i.key]
    if(!anchors)return
    let copy=layers.get(i.img)
    if(!copy){
      const {width,height}=i.img
      copy=K.surface(width,height)
      const c=copy.getContext('2d')
      c.drawImage(i.img,0,0)
      for(const [x,y,r,b,k=1.71,up=1.6] of anchors){
        const left=Math.round((x+k)*width/300),top=Math.floor((y-up)*height/300)
        c.clearRect(left,top,Math.ceil(r*width/300)-left,Math.ceil(b*height/300)-top)
      }
      layers.set(i.img,copy)
    }
    i.img=copy;i.poles=anchors
  }
  function streamers(c,i,sky){
    const {o,w,h,x,top}=i
    const colour=K.colors[o.team]
    for(let k=0;k<i.poles.length;k++){
      const [px,py,right,bottom]=i.poles[k]
      const a=x+(px/300-.5)*w,y=top+py/300*h
      const air=K.windAt(sky,a,y,.11)
      const force=Math.min(Math.abs(air)*1.11,1)
      const phase=sky.time*4.68-a*.067+y*.011
      const reach=clamp(air*7,-1,1)
      const length=clamp((right-px)/300*w,5,38)
      const height=Math.max((bottom-py)*.003*h,length*.319)
      if(Math.abs(reach)<.03)continue
      c.save()
      c.translate(a,y);c.scale(reach,1)
      const at=(u,v=0)=>{
        const s=phase-u*5.4
        return [u*length*(.57+force*.406+.056*Math.cos(s)),
          height*(v+u*((1-force)*1.09+.286*Math.sin(s)+.115*Math.sin(s*1.93)))]
      }
      c.beginPath();c.moveTo(0,0)
      for(let j=1;j<=7;j++)c.lineTo(...at(j/7))
      if(k===0&&length>=20)c.lineTo(...at(.714,.5))
      for(let j=7;j>=0;j--)c.lineTo(...at(j/7,1))
      c.closePath()
      c.fillStyle=colour;c.fill()
      const grad=c.createLinearGradient(0,0,length,0)
      grad.addColorStop(0,'#0d19374a')
      grad.addColorStop(.24+.133*Math.sin(phase),'#fcf4d432')
      grad.addColorStop(.51+.111*Math.sin(phase),'#040f2f9a')
      grad.addColorStop(.86,'#06133026')
      grad.addColorStop(1,'#020a1873')
      c.fillStyle=grad;c.fill()
      c.lineWidth=.57;c.strokeStyle='#f9c060e1';c.stroke()
      if(length>16&&height>6.5){
        c.beginPath();c.moveTo(...at(.32,.14));c.lineTo(...at(.436,.5))
        c.lineTo(...at(.32,.863));c.lineTo(...at(.21,.5))
        c.fillStyle='#ffe499';c.fill()
      }
      c.restore()
    }
  }
  Object.assign(K,{flagBase,streamers})
})(globalThis.KF)
