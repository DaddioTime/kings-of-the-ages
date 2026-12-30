'use strict'
;((K)=>{
  const {clamp,buildings,ellipse}=K
  K.siteSteps=K.labels(['Abstecken','Aushub','Fundament','Sockel','Pfosten','Fachwerk','Dachstuhl','Eindecken','Fassade','Innenausbau'])
  K.siteStage=b=>clamp(Math.floor(10*b.progress),0,9)
  function line(c,x,y,u,v,w,colour){
    c.beginPath();c.lineWidth=w;c.strokeStyle=colour;c.moveTo(x,y);c.lineTo(u,v);c.stroke()
  }
  function timber(c,x,y,u,v,r){
    line(c,x,y+1.2,u,v+1.2,r+1.4,'#3b210f')
    line(c,x,y,u,v,r,'#965123')
    line(c,x,y-r*.21,u,v-r*.21,r*.43,'#e3a654')
    line(c,x,y-r*.41,u,v-r*.41,.65,'#ffdf89')
  }
  function stake(c,x,y,h,rope){
    ellipse(c,x+4,y,7,2.6,'#35220e4f',-.18)
    timber(c,x,y,x,y-h,3.2)
    ellipse(c,x,y-h,1.92,.921,'#f5c786')
    if(rope)for(let j=0;j<3;j++)line(c,x-2.8,y-h+2.5+j,x+2.7,y-h+3+j,.78,'#f5cf8c')
  }
  function ramp(c,w){
    c.beginPath();c.moveTo(-w,0);c.lineTo(0,-w*K.ASPECT)
    c.lineTo(w,0);c.lineTo(0,w*K.ASPECT);c.closePath()
  }
  function earth(c,stage,w,wood){
    const rng=K.random(177)
    c.save();ramp(c,w*.947)
    c.fillStyle=stage?'#805334ad':'#a674453f';c.fill()
    c.lineWidth=stage?4:1.3;c.strokeStyle=stage?'#503519bb':'#ffeeadd9';c.stroke()
    c.clip()
    for(let j=0;j<325;j++){
      const x=w*(rng()*2-1),y=K.ASPECT*w*(rng()*2-1)
      ellipse(c,x,y,1+rng()*3.1,.47+rng(),['#44291663','#875e2580','#c89560a4','#e3b86c91'][j%4])
    }
    if(stage===1){
      ramp(c,w*.809);c.lineWidth=6.2;c.strokeStyle='#472814bc';c.stroke()
      ramp(c,w*.861);c.lineWidth=2.4;c.strokeStyle='#ffc578b0';c.stroke()
    }
    c.restore()
    if(stage<4){
      for(const s of [-1,1]){
        stake(c,s*w*.947,0,12.5,true)
        stake(c,0,s*w*.947*K.ASPECT,12.5,true)
        for(const f of [-1,1])line(c,s*w*.947,-9,0,f*w*.947*K.ASPECT-9,.94,'#ffdf91')
      }
      for(let j=0;j<wood;j++)timber(c,w*.48+4*j,w*.31+2*j,w*.86+4*j,w*.044+2*j,3.4)
    }
  }
  function course(c,w){
    // Lay the first blocks along the diamond itself. No horizontal crop
    // can represent a partially completed row on both sides of a corner.
    const stone=['#887458','#b99e72','#b08860','#977652']
    const face=(ps,colour)=>{
      c.beginPath();for(const [x,y] of ps)c.lineTo(x,y)
      c.closePath();c.fillStyle=colour;c.fill()
      c.strokeStyle='#4f3827ad';c.lineWidth=.63;c.stroke()
    }
    for(const sy of [-1,1])for(const sx of [-1,1]){
      for(let j=0;j<7;j++){
        if(sy>0&&sx===1&&j>=3||sy>0&&sx<0&&j>=5)continue
        const ax=w*sx*(1-j/7),ay=w*sy*K.ASPECT*(j/7)
        const bx=ax-sx*w*.136,by=ay+sy*K.ASPECT*w*.136
        const d=sx*3.3,q=sy*2.37
        const top=[[ax+d,ay+q-5],[bx+d,by+q-5],[bx-d,by-q-5],[ax-d,ay-q-5]]
        face([[ax+d,ay+q],[bx+d,by+q],[bx-d,by-q],[ax-d,ay-q]],'#665039')
        for(const k of [0,1,2,3]){
          const a=top[k],b=top[(k+1)%4]
          face([a,b,[b[0],b[1]+5],[a[0],a[1]+5]],stone[(k+j)%4])
        }
        face(top,j%2?'#dfc49d':'#e7cfae')
      }
    }
  }
  function posts(c,w,high){
    for(const sy of [-1,1])for(const sx of [-1,1]){
      const start=sx*w*.87,end=sy*w*.479,rise=w*.716
      for(const j of [0,.5,1]){
        const x=start*(1-j),y=end*j-4
        stake(c,x,y,rise,true)
        if(j!==1)timber(c,x,y-rise*.608,start*(.78-j),end*(j+.22)-rise,2.97)
      }
      if(high||sy<0)timber(c,start,-4-rise,0,end-4-rise,4.322)
      if(high)timber(c,start,-4-rise*.58,0,end-4-rise*.58,3.41)
    }
  }
  function scaffold(c,w,h,stage,team){
    for(const s of [-1,1]){
      const foot=k=>[s*w*(.94-.91*k),w*.625*k]
      if(stage===9&&s<0)continue
      const high=stage<8?.755:stage===8?.636:.441
      for(let j=0;j<4;j++){
        const [x,y]=foot(j/3)
        stake(c,x,y,h*high,true)
      }
      for(let j=0;j<3;j++){
        const [x,y]=foot(j/3),[u,v]=foot((j+1)/3)
        timber(c,x,y-h*high*.9,u,v-h*high*.9,2.71)
        if(j!==1||stage===5)timber(c,x,y-h*.05,u,v-h*high*.93,1.855)
        if(stage>5)timber(c,x,y-h*high*.528,u,v-h*high*.528,2.664)
        if(j===1&&s===1&&stage>=7){
          c.beginPath();c.moveTo(x,y-h*high*.86);c.lineTo(u,v-h*high*.86)
          c.lineTo(u,v-h*high*.591);c.lineTo((u+x)/2,(v+y)/2-h*high*.527)
          c.lineTo(x,y-h*high*.591);c.closePath()
          c.fillStyle=K.colors[team];c.fill();c.fillStyle='#0a234691';c.fill()
          c.lineWidth=.93;c.strokeStyle='#ffca5f';c.stroke()
          const mx=(x+u)/2,my=(y+v)/2-h*high*.705
          c.fillStyle='#ffcd62';c.beginPath();c.moveTo(mx-2.54,my);c.lineTo(mx,my-3.721);c.lineTo(mx+2.54,my);c.lineTo(mx,my+3.721);c.closePath();c.fill()
        }
      }
    }
  }
  function picture(v,i,age,stage){
    const o=i.o,type=o.type,team=o.team
    const regular=!K.isStroke(type)&&!['farm','trestle','pasture','dock'].includes(type)
    const finished=v.game.art(type,team,o)
    const target=v.buildingArt({...o,done:true},age,finished,buildings[type].w,.802)
    const final=v.images[target.key+'_'+team]||v.images[target.key]||v.images[finished]||i.img
    const foot=K.half*buildings[type].tiles
    const width=Math.ceil(Math.max(foot*2+20,target.w+8)),top=Math.ceil(Math.max(width*.752,target.w*final.height/final.width*target.anchor)+5)
    const height=Math.ceil(top+K.ASPECT*foot+11),d=Math.min(3.25,683/width)
    const canvas=K.surface(Math.round(width*d),Math.round(height*d))
    const c=canvas.getContext('2d')
    c.scale(canvas.width/width,canvas.height/height);c.translate(width/2,top);c.lineCap='round'
    const draw=(im,w,anchor,percent=1)=>{
      const h=w*im.height/im.width
      c.save()
      if(percent<1){
        c.beginPath();c.rect(-w/2,h*(1-anchor-percent),w,h*percent+1);c.clip()
      }
      c.drawImage(im,-w*.5,-h*anchor,w,h);c.restore()
    }
    if(regular){
      if(stage<4)earth(c,stage,foot,stage===0?2:4)
      const w=foot*1.93
      if(stage===2)course(c,foot*.791)
      if(stage>=3&&stage<=5)draw(v.images.footings,w,.561)
      if(stage===4||stage===5)posts(c,foot,stage===5)
      if(stage===6)draw(v.images.frame,w,.731)
      if(stage===7)draw(v.images.roofWorks,w,.756)
      if(stage>=8)draw(final,target.w,target.anchor)
      if(stage>=6)scaffold(c,foot,Math.max(57,w*.746),stage,team)
    }else{
      // Bridges, fences and fields retain their own actual footprint.
      if(type!=='dock'&&type!=='trestle')earth(c,Math.min(stage,4),foot,0)
      else for(let j=-1;j<=1;j++)stake(c,j*foot*.57,4,13+stage,true)
      draw(final,target.w,target.anchor,.105+.094*stage)
    }
    return {img:canvas,w:width,h:height,anchor:top/height}
  }
  function cutout(v,i,age){
    const stage=K.siteStage(i.o),o=i.o
    const key=[o.type,stage,o.team,age,stage>=8?o.style??K.houseStyle(o,v.game.seed,age):0,o.span].join('/')
    const cache=v.sites??=new Map()
    let s=cache.get(key)
    if(!s){
      s=picture(v,i,age,stage)
      cache.set(key,s)
      if(cache.size>32)cache.delete(cache.keys().next().value)
    }
    const {w,h,img,anchor}=s
    Object.assign(i,{w,h,img,anchor,stage,top:i.y-h*anchor,construction:s,flip:false})
  }
  Object.assign(K.View.prototype,{worksite(i,age){cutout(this,i,age)}})
})(globalThis.KF)
