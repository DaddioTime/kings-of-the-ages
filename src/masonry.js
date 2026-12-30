'use strict'
;((K)=>{
  // Modular battlements are cut to the exact dimensions of a projected tile.
  // The same images back the build palette, placement mask and map.
  function tileArt(kind,joins=5,banner=false){
    const wood=kind==='palisade'
    const gate=kind.startsWith('woodGate')
    const width=gate?74:60,height=gate?104:wood?82:96
    const canvas=K.surface(width*4,height*4),c=canvas.getContext('2d')
    c.scale(4,4);c.translate(width*.5,height-(gate?23:21))
    const rng=K.random(379)
    const proj=(x,y,z=0)=>[(x-y)*K.half,(x+y)*K.rise-z]
    const poly=(points,fill,stroke='',line=.48)=>{
      c.beginPath()
      for(const [x,y] of points)c.lineTo(x,y)
      c.closePath();c.fillStyle=fill;c.fill()
      if(stroke){c.lineWidth=line;c.strokeStyle=stroke;c.stroke()}
    }
    const ray=(a,b,col,w=.6)=>{
      c.beginPath();c.moveTo(...a);c.lineTo(...b);c.strokeStyle=col;c.lineWidth=w;c.stroke()
    }
    const block=(x,y,z,u,v,h,palette)=>{
      const p=(i,j,k)=>proj(x+i*u,y+j*v,z+k*h)
      poly([p(0,1,0),p(1,1,0),p(1,1,1),p(0,1,1)],palette[1],'#533823ab')
      poly([p(1,0,0),p(1,1,0),p(1,1,1),p(1,0,1)],palette[2],'#372a20a8')
      poly([p(0,0,1),p(0,1,1),p(1,1,1),p(1,0,1)],palette[0],'#72512a94')
      ray(p(0,1,1),p(1,1,1),'#ffedc992',.76)
    }
    const slab=['#f2dbb7','#c5aa87','#937657']
    if(gate){
      const timber=['#ffd299','#aa5d29','#53301d'],oak=['#c98140','#814120','#4d2718']
      const iron=['#9ba4a1','#454951','#26242c'],blue=['#7496ed','#26428c','#142346']
      const open=kind==='woodGateOpen',locked=kind==='woodGateLocked'
      const face=(u,z)=>proj(u,.143,z)
      block(-.66,-.2,0,1.32,.42,2.1,oak)
      // Two plank leaves fold back behind the jambs. The opening has no
      // opaque background, so passing units remain visible between posts.
      if(!open){
        for(let k=0;k<8;k++)block(-.48+.12*k,-.045,2,.116,.17,37,
          ['#f7cd87',['#985329','#bd7030','#af5c26','#cd7c34'][k%4],'#512d1a'])
        for(const side of [-1,1]){
          const start=side<0?-.485:.016
          const a=face(start,6),b=face(start+.47,30)
          ray(a,b,'#412619',3.4);ray(a,b,'#f2aa5c',2)
          for(const z of [5,30]){
            block(start,.14,z,.47,.059,2.8,iron)
            for(const du of [.066,.39])K.ellipse(c,...proj(start+du,.21,z+1.5),.55,.62,'#f8d475')
          }
          const [x,y]=face(.105*side,18)
          c.beginPath();c.arc(x,y,1.9,0,Math.PI*2);c.strokeStyle='#3a2218';c.lineWidth=1.95;c.stroke()
          c.strokeStyle='#ffca54';c.lineWidth=.83;c.stroke()
        }
      }
      for(const side of [-1,1]){
        const x=.58*side
        block(x-.106,-.19,0,.212,.405,45,timber)
        for(let k=0;k<4;k++)ray(proj(x-.09+.05*k,.22,6),proj(x-.08+.05*k,.22,40),k%2?'#7c422a':'#d8944a',.58)
        for(const z of [1,34,41])block(x-.13,-.211,z,.26,.45,3,iron)
      }
      block(-.76,-.22,37,1.52,.46,6,timber)
      for(let j=0;j<3;j++){
        block(-.8,-.32+j*.11,46-j*1.5,1.6,.32,2,blue)
        block(-.8,j*.11,47-j*1.5,1.6,.12,2.6,blue)
      }
      block(-.83,-.04,49,1.66,.085,1.8,['#ffd173','#d19640','#78522a'])
      const [x,y]=proj(0,.35,42)
      poly([[x-5,y-6],[x+5,y-2],[x+4,y+6],[x,y+8],[x-4,y+3]],'#203e8d','#ffdb68',1)
      poly([[x,y-2],[x+2.3,y+1.4],[x,y+4],[x-2.3,y]],'#ffdc6c')
      ray([0,-48],[0,-75],'#35281e',2.6);ray([0,-48],[0,-75],'#dab05a',1.2)
      poly([[0,-73],[9,-75],[21,-71],[16,-67],[20,-63],[8,-66],[0,-63]],'#2148bb','#ffdc6e',.85)
      ray([3,-71],[9,-72],'#729cf3',1.5)
      K.ellipse(c,0,-76,2,2,'#ffd675')
      if(locked){
        block(-.59,.226,16,1.18,.095,4,iron)
        const [x,y]=proj(0,.27,18)
        c.beginPath();c.arc(x,y-3,3.5,Math.PI,Math.PI*2)
        c.strokeStyle='#ffe78b';c.lineWidth=2.2;c.stroke()
        c.fillStyle='#4a2612';c.fillRect(x-6,y-3,12,10)
        c.fillStyle='#ffc94d';c.fillRect(x-5,y-2,10,8)
        K.ellipse(c,x,y+1,1.6,1.8,'#47231a')
        c.fillStyle='#47231a';c.fillRect(x-.8,y+1,1.6,3)
      }
    }else if(wood){
      // Connect half-length runs at the centre post. The four bits point
      // towards the middle of each projected tile edge, starting at NW.
      const stakes=[],rails=[]
      for(let side=0;side<4;side++){
        if(!(joins&(1<<side)))continue
        const sign=side<2?-1:1,low=sign<0?-.52:-.02
        const along=(d,e)=>side%2?[e,d]:[d,e]
        for(const row of [-.14,.13])for(let i=0;i<3;i++){
          const pos=along((i+.5)*sign/6,row)
          stakes.push([...proj(...pos),29+Math.floor(rng()*6),3.35])
        }
        rails.push({start:along(low,.21),size:along(.54,.08)})
      }
      if(joins!==5)stakes.push([0,1.5,36,4.6])
      stakes.sort((a,b)=>a[1]-b[1])
      for(const [a,b,h,w] of stakes){
        const shade=c.createLinearGradient(a-w,b,a+w,b)
        ;['#623219','#dd9344','#bd793a','#562e1a'].forEach((col,j)=>shade.addColorStop(j/3,col))
        poly([[a-w,b],[a-w,b-h],[a+w,b-h],[a+w,b],[a,b+2]],shade,'#5b3d25')
        poly([[a-w,b-h],[a,b-h-7],[a+w,b-h],[a,b-h+2]],'#efbd74','#713d24')
        poly([[a,b-h+2],[a,b-h-7],[a+w,b-h]],'#995926')
        for(let j=0;j<8;j++){
          const x=a+(rng()-.5)*1.62*w,z=b-2-rng()*(h-6)
          ray([x,z],[x+.37,Math.max(z-3-rng()*7,b-h+1)],j%3?'#3b241557':'#fff0c653',.4)
        }
        for(const offset of [8,24]){
          K.ellipse(c,a,b-offset,1,.85,'#4a3422')
          K.ellipse(c,a-.27,b-offset-.36,.52,.35,'#faf0c1')
        }
      }
      for(const {start,size} of rails)for(const z of [6,21])block(...start,z,...size,3.5,['#d5934d','#844c23','#4f2b17'])
    }else{
      // The footprint is continuous up to the centre of the next joint.
      // A pier widens where the curtain wall changes direction or ends.
      const across=joins===5,down=joins===10,straight=across||down
      const a=straight?.283:.406,z=straight?32:41
      const x=joins&1?-.514:-a,y=joins&2?-.514:-a
      const w=(joins&4?.514:a)-x,d=(joins&8?.514:a)-y
      const chalk=['#f7e2b7','#d6be95','#917d6a'],smoke=['#9b8979','#715947','#473e3a']
      const light=['#c79c70','#d5b389','#c6a885','#ccb290','#d3b795','#dcc3a0','#c7ad91','#baa086']
      const dark=['#7e6b60','#867667','#806858','#947a68','#846c59','#74635c','#927a67','#988272']
      block(x,y,-.5,w,d,z+.5,smoke)
      for(const side of [0,1]){
        const at=(s,h)=>side?proj(x+w,y+s,h):proj(x+s,y+d,h)
        const width=side?d:w
        for(let row=0;row<z/4;row++){
          const rise=row*4
          for(let i=row%2?-.115:0;i<width;i+=.253){
            const l=Math.max(i,0),r=Math.min(i+.253,width),high=rise+3.82
            if(r-l<.01)continue
            const shade=(side?dark:light)[Math.floor(rng()*8)]
            const pts=[at(l,rise+.1),at(l,high-.36),at(l+.013,high),at(r,high),at(r,rise+.3)]
            poly(pts,shade,'#39291999',.46)
            ray(at(l+.016,high-.42),at(r,high-.42),side?'#f4d29a57':'#fff3d2af',.63)
            if(r-l>.09)for(let n=0;n<9;n++){
              const p=at(l+rng()*(r-l),rise+rng()*3.5)
              c.fillStyle=n<4?'#573e2734':'#fff0cf44';c.fillRect(...p,rng()*.87+.21,.52)
            }
          }
        }
        // Damp lower courses and pale lichen on the high stones.
        const foot=at(0,0),lintel=at(0,13),wash=c.createLinearGradient(...foot,...lintel)
        wash.addColorStop(0,'#33342173');wash.addColorStop(1,'#553b2100')
        poly([at(0,0),at(0,11),at(width,11),at(width,0)],wash)
        if(straight&&(side?down:across)||!straight){
          const mid=width*.5
          ray(at(mid,z*.45),at(mid,z*.73),'#f9dfaaab',2.8)
          ray(at(mid-.017,z*.45+.77),at(mid-.017,z*.73+.62),'#312522',1.68)
        }
      }
      const mould=(extra,h,t,col)=>block(x-extra,y-extra,h,w+extra*2,d+extra*2,t,col)
      for(const side of [0,1]){
        const half=(t,h)=>side?proj(x+w+.006,y+d*t,h):proj(x+w*t,y+d+.006,h)
        poly([half(0,0),half(1,0),half(1,2.6),half(0,2.6)],side?'#635041':'#947953','#422f2280')
        ray(half(0,2.53),half(1,2.53),'#d8bd93ac',.8)
      }
      mould(.02,z-2,2,smoke);mould(.044,z,2.18,chalk)
      mould(.015,z+2.18,1.9,['#83756b','#aa8c68','#7d634c'])
      function merlon(x,y,w,d){
        block(x,y,z+4,w,d,5.55,slab)
        block(x-.011,y-.011,z+9.41,w+.022,d+.022,1.24,chalk)
      }
      if(straight){
        for(const offset of [-.285,.117])for(const center of [-.34,0,.34]){
          if(across)merlon(center-.096,offset,.192,.168)
          else merlon(offset,center-.096,.168,.192)
        }
      }else{
        for(let i=0;i<=2;i++)for(let j=0;j<=2;j++){
          if(i!==1||j!==1)merlon(x+.01+i*(w-.214)*.5,y+.01+j*(d-.214)*.5,.194,.194)
        }
      }
      if(!straight||banner){
        const side=down||(!straight&&(joins&4)===0)
        const p=(u,h)=>side?proj(x+w+.027,y+d*.5+u,z-h):proj(x+w*.5+u,y+d+.027,z-h)
        poly([p(-.178,1),p(.178,1),p(.178,16),p(0,21),p(-.178,16)],'#37231f90')
        poly([p(-.145,1),p(.145,1),p(.145,15),p(0,19),p(-.145,15)],'#193476','#ffda77',.81)
        poly([p(-.117,1),p(.02,1),p(.02,17),p(-.117,14)],'#365ba0')
        poly([p(0,5),p(.076,9.5),p(0,14),p(-.076,9.5)],'#ffdb7c')
        ray(p(-.19,1),p(.19,1),'#f3c478',1.53)
      }
    }
    return canvas.toDataURL()
  }
  // A staircase of touching diamonds is one straight rampart in screen
  // space. Both rows meet at the midpoint of the shared edge. Keep the
  // same sheet size as tileArt so silhouettes also serve hit testing.
  function curtain(wood,vertical,variation){
    const height=wood?82:96,canvas=K.surface(240,height*4),c=canvas.getContext('2d')
    const rand=K.random(78907+variation*137+(vertical?32:0))
    c.scale(4,4);c.translate(30,height-21)
    const rect=(x,y,w,h,fill,stroke='')=>{
      c.fillStyle=fill;c.fillRect(x,y,w,h)
      if(stroke){c.lineWidth=.48;c.strokeStyle=stroke;c.strokeRect(x,y,w,h)}
    }
    const line=(x,y,u,v,color,w=.52)=>{
      c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineWidth=w;c.strokeStyle=color;c.stroke()
    }
    const grain=(x,y,w,h,n)=>{
      for(let i=0;i<n;i++)rect(x+rand()*w,y+rand()*h,.3+rand()*.49,.42,rand()<.5?'#4229123e':'#fff4c05b')
    }
    const wash=(x,y,w,h,dark)=>{
      const fade=c.createLinearGradient(x,y,x,y+h)
      fade.addColorStop(0,'#43331c99');fade.addColorStop(.13,'#45311d00')
      fade.addColorStop(.65,'#5c473000');fade.addColorStop(1,dark)
      rect(x,y,w,h,fade)
    }
    if(wood){
      const post=(x,bottom,r)=>{
        const z=bottom-27-rand()*4
        const grad=c.createLinearGradient(x-r,0,x+r,0)
        for(const [f,col] of [[0,'#704326'],[.21,'#d69a56'],[.54,'#b87639'],[1,'#472816']])grad.addColorStop(f,col)
        rect(x-r,z,2*r,bottom-z,grad,'#43301e')
        for(let j=0;j<4;j++){const u=x+(rand()-.5)*1.5*r;line(u,z+1+13*rand(),u+.2,bottom-rand()*7,'#41251080')}
        c.beginPath();c.moveTo(x-r,z);c.lineTo(x-.6,z-6.4);c.lineTo(x+r,z);c.closePath()
        c.fillStyle='#eac286';c.fill();c.strokeStyle='#6a4228';c.stroke()
        line(x-.4,z-5,x+r*.44,z,'#ad6934',1)
      }
      if(vertical){
        for(let j=0;j<4;j++)post(-4+(j%2)*8,(j+1)*K.rise/4-K.rise/2,4.65)
      }else{
        for(let j=0;j<5;j++)post(-11.2+j*5.6,4.5,3.1)
        for(const y of [-19,-4]){
          rect(-14.25,y,28.5,3.4,'#744124','#412410')
          line(-14.25,y,14.25,y,'#d39752',.94)
          for(const x of [-11,11])rect(x,y+.8,1.25,1.4,'#c4aa79','#433221')
        }
      }
    }else{
      const ashlar=['#c2996e','#d7b787','#c4a27d','#cdb595','#c6a681','#d1b48c','#bca17f','#dbc29e']
      const merlon=(x,y,w,h)=>{
        rect(x,y+1,w,h+5.5,'#b49a72','#533e30')
        rect(x+w-1,y+1,1,h+5.4,'#786046')
        rect(x,y+h+1,w,1.1,'#70543d')
        rect(x-.35,y-.45,w+.7,h+1,'#f0d7a9','#836344')
        line(x,y+h,x+w,y+h,'#ffefc6',.84)
        grain(x+.4,y+.4,w-1,h-1,11)
      }
      // The near parapet and rear parapet have separate shadows.
      if(vertical){
        const l=-32-K.rise/2-.32,m=K.rise+.64
        if(variation===1){
          // Front face at the near end of a north-south curtain.
          const base=l+m+32
          for(let j=0;j<8;j++){
            const y=base-4*(j+1)
            for(let x=j%2?-4:0;x<25;x+=8.4){
              const start=Math.max(0,x),w=Math.min(25,x+8.4)-start
              rect(start-12.5,y,w,4,ashlar[Math.floor(rand()*8)],'#543724b3')
              line(start-12.4,y+.43,start+w-12.8,y+.43,'#ffedc995',.6)
            }
          }
          wash(-12.5,base-32,25,32,'#3b311eb8')
          rect(-12.5,base-3,25,2.6,'#765c42','#543724')
          rect(-12.5,base-3,25,1,'#d0b384')
          rect(-1,base-24,2,9,'#362521','#f0c88e')
        }
        rect(-12.5,l,25,m,'#614a37')
        for(let j=0;j<3;j++)rect(-6,l+j*K.rise/3,12,K.rise/3,ashlar[Math.floor(rand()*8)],'#5d4b3e')
        for(const side of [-12,6]){
          rect(side,l,6,m,'#b6a27c','#71543a')
          for(let j=0;j<2;j++)merlon(side,l+1+j*K.rise*.5,5.6,4.8)
        }
      }else{
        rect(-14.37,-26,28.74,34,'#634b34')
        for(let j=0;j<8;j++){
          const y=3.8-j*4.03
          for(let k=j%2?-4.67:0;k<27.9;k+=28/3){
            const x=-14.27+Math.max(0,k),w=Math.min(28.54,k+9.32)-Math.max(0,k)+(k>17?.4:0)
            rect(x,y,w,3.98,ashlar[Math.floor(rand()*8)],'#543724b3')
            line(x+.22,y+.43,x+w-.34,y+.43,'#ffedc995',.68)
            grain(x+.22,y+.18,w-.95,3.4,13)
          }
        }
        wash(-14.3,-24,28.6,32,'#3b311ea9')
        for(const [y,h,col] of [[6,2.5,'#69543e'],[4.9,1.1,'#d0b384'],[-29,5,'#674f35'],[-28,2.7,'#dec397'],[-43,15,'#806c54']])rect(-14.33,y,28.66,h,col)
        for(let j=0;j<3;j++)rect(-14.3+j*9.45,-40,9.55,8.5,'#ad9675','#544639')
        for(const y of [-44,-33]){
          rect(-14.25,y-1,28.5,4,'#d5bb92')
          line(-14,y-1,14,y-1,'#fae6ba',.96)
          for(const x of [-11,3])merlon(x,y-5.9,7.8,4.3)
        }
        if(variation===1){
          // Royal-blue heraldry is recoloured with the owner's livery.
          for(const [x,y,w,h,col] of [[-5,-24,10,16,'#54382c96'],[-4.6,-24,9.2,14,'#e9bf68'],[-3.9,-23,7.8,12.6,'#1e4393']])rect(x,y,w,h,col)
          c.save();c.translate(0,-17);c.scale(.76,1.46);c.rotate(Math.PI/4);rect(-1.6,-1.6,3.2,3.2,'#fed36a');c.restore()
          line(-6,-24,6,-24,'#ffda85',1.6)
        }else if(variation===2){
          rect(-1.2,-19,2.7,8,'#f7e0b2')
          rect(-1.2,-19,1.95,7.6,'#382e26')
        }
      }
    }
    return canvas.toDataURL()
  }
  for(const wood of [true,false])for(const vertical of [true,false])for(let j=0;j<(wood||vertical?1:4);j++){
    K.art[(wood?'palisade':'wall')+(vertical?'NS':'EW')+j]=curtain(wood,vertical,j)
  }
  K.art.wallNS1=curtain(false,true,1)
  // The planted ridges meet at the edge of a three-tile footprint. Keep
  // standing grain in the cached image too, even at strategic zoom.
  function plot(stage,standing){
    const img=K.surface(336,256),c=img.getContext('2d')
    const rng=K.random(7341),rand=d=>(rng()-.5)*d
    c.scale(2,2);c.translate(84,70)
    const p=(u,v)=>[(u-v)*K.half,(u+v)*K.rise]
    c.beginPath()
    for(const [x,y] of [[-1.49,-1.49],[1.49,-1.49],[1.49,1.49],[-1.49,1.49]])c.lineTo(...p(x,y))
    c.closePath();c.fillStyle='#a66a37';c.fill()
    c.save();c.clip()
    const loam=['#8d5124','#d79954','#b87844','#cb9554','#a06338']
    for(let j=0;j<2500;j++){
      const [x,y]=p(rand(3),rand(3))
      c.fillStyle=loam[Math.floor(rng()*loam.length)]
      c.fillRect(x,y,rng()*3+.6,rng()*1.7+.4)
    }
    const line=(x,y,u,v,ink,size)=>{
      c.strokeStyle=ink;c.lineWidth=size;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
    }
    for(let j=0;j<10;j++){
      const u=(j-4.5)*.29
      for(const [offset,col,width] of [[.03,'#60321785',4.9],[-.10,'#efad65cc',3],[-.12,'#ffde8a9c',1]]){
        line(...p(u+offset,-1.42),...p(u+offset,1.42),col,width)
      }
    }
    for(let j=0;j<2030;j++){
      const [x,y]=p(rand(3),rand(3))
      c.fillStyle=j%2?'#502f184f':'#ffef9470'
      c.fillRect(x,y,.7+rng()*1.66,rng()+.4)
    }
    c.restore()
    for(let j=0;j<10;j++)for(let k=0;k<74;k++){
      const [x,y]=p((j-4.5)*.29+rand(.115),k*.037-1.34+rand(.05))
      const cut=j>=standing,h=(cut?2:[0,2.8,5.2,7,9][stage])*(.76+rng()*.46)
      if(!h)continue
      const green=stage<4
      line(x,y,x+h*.34,y+1,'#46301661',1.6)
      for(let n=-1;n<=1;n++){
        const u=x+n*h*.27+rand(.98),v=y-h*(n?.68:1)
        line(x,y,u,v,cut?'#dfab54':green?n?'#48601e':'#72852a':n?'#957128':'#b99b36',1.3)
        if(!cut)line(u,v,u-.55,v+Math.max(1,h*.23),green?n?'#89a33a':'#c2cf47':n?'#ffe189':'#ffca4f',.99)
      }
    }
    return img.toDataURL()
  }
  for(let i=0;i<=3;i++)K.art['crop'+i]=plot(i,10)
  K.art.cropFull=plot(4,10)
  for(let n=2;n<=8;n+=2)K.art['cropCut'+n]=plot(4,n)
  for(const mask of [3,6,7,9,11,12,13,14,15])K.art['palisade'+mask]=tileArt('palisade',mask)
  for(let mask=0;mask<16;mask++)K.art['wall'+mask]=tileArt('wall',mask)
  for(const mask of [5,10])K.art['wall'+mask+'Flag']=tileArt('wall',mask,true)
  for(const kind of ['palisade','wall','woodGate','woodGateOpen','woodGateLocked'])K.art[kind]=tileArt(kind)
})(globalThis.KF)
