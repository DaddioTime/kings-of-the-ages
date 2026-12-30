'use strict'
// Preview the same paintings as the field without opening a game or save slot.
;((K)=>{
  const {icon,clamp}=K,tau=Math.PI*2,W=936,H=570
  const horses=['scout','rider','knight','paladin','courier','herald','mountain','trailrider','pathrider']
  const animals=['sheep','goat','cow','deer','boar'],ships=['fishing','ferry','galley','merchant','cutter','flagship','fireShip','blastShip','galleon']
  const carts=['trader','engine','ram','reinforced','onager','scorpion','bombard']
  const foot=['guard','veteran','archer','ranger','healer','king','spear','skirm','border','warden','woodland','harborGuard','envoy','nomarch','gunner']
  const newFoot=['levy','leather','mailguard','royalguard','imperialguard','fieldbow','chiefbow']
  const regional=['yeoman','yeomanElite','repeater','repeaterElite','elephant','elephantElite']
  const groups=K.labels([
    ['Im Dorf',['villager']],['Auf der Weide und im Wald',animals],['Zu Pferd',horses],
    ['Zu Fuss',foot],['Zeitalter',newFoot],['Völker',regional],
    ['Auf Rädern',carts],['Auf dem Wasser',ships]
  ])
  const names=K.labels({sheep:'Schaf',cow:'Kuh',goat:'Ziege',deer:'Hirsch',
    levy:'Dorfwache',leather:'Wache in Leder',mailguard:'Kettenrüstung',royalguard:'Königsgarde',
    imperialguard:'Reichsgardist',fieldbow:'Dorfschütze',chiefbow:'Meisterschütze',
    trailrider:'Kundschafter',pathrider:'Berittener Späher',yeomanElite:'Elite-Langbogenschütze',
    repeaterElite:'Elite-Salvenschütze',elephantElite:'Elite-Kriegselefant',
    boar:'Wildschwein',veteran:'Veteran',ranger:'Waldläufer',paladin:'Paladin',reinforced:'Verstärkter Rammbock'})
  const actions=K.labels({rest:'Umschauen',walk:'Gehen',Build:'Bauen',Repair:'Reparieren',Chop:'Holz schlagen',Mine:'Steine klopfen',
    Reap:'Ernten',Sow:'Säen',Pick:'Pflücken',Gather:'Zerlegen',wood:'Holz tragen',food:'Nahrung tragen',
    gold:'Gold tragen',stone:'Stein tragen',sit:'Ausruhen',alert:'Aufhorchen',action:'Angreifen',ready:'Aufgestellt'})
  function activity(who,k){
    if(animals.includes(who))return ({run:K.t('Rennen'),rest:who==='boar'?K.t('Wühlen'):K.t('Grasen')})[k]||actions[k]
    if(horses.includes(who)&&k==='walk')return K.t('Schritt')
    if(ships.includes(who)&&k!=='action')return k==='walk'?K.t('In Fahrt'):K.t('Vor Anker')
    if(carts.includes(who))return ({walk:K.t('Fahren'),rest:K.t('Halten')})[k]||actions[k]
    if(k==='action'&&who==='healer')return K.t('Heilen')
    return actions[k]
  }
  const compass=K.labels(['Ost','Südost','Süd','Südwest','West','Nordwest','Nord','Nordost'])
  const levelText=K.labels({
    auto:'Passt die Details an die Bildrate an.',
    full:'Zeigt Dorfleben, Wind, Spiegelungen und weiche Schatten.',
    light:'Reduziert Wolken, Wellen und kleine Details.',
    quiet:'Beruhigt Bewegungen und blendet Wetterpartikel aus.'
  })
  const variants={levy:'guard',leather:'guard',mailguard:'guard',royalguard:'guard',imperialguard:'guard',
    fieldbow:'archer',chiefbow:'archer',trailrider:'scout',pathrider:'scout',
    yeomanElite:'yeoman',repeaterElite:'repeater',elephantElite:'elephant',
    veteran:'guard',ranger:'archer',paladin:'knight',reinforced:'ram'}
  const options=()=>groups.map(([title,who])=>'<optgroup label="'+title+'">'+
    who.map(name=>'<option value="'+name+'">'+(names[name]||K.units[name].name)+'</option>').join('')+'</optgroup>').join('')
  const turn=(name,alt)=>'<button type="button" aria-label="'+alt+'" title="'+alt+'" class="galleryTurn '+name+'">'+icon(name)+'</button>'
  function markup(app){
    const fromStart=app.opening
    return '<div class="atelier"><section aria-label="'+K.t('Vorschau der Spielfiguren')+'">'+
      '<div class="galleryFields"><label>'+K.t('Figur')+'<select id="portrait">'+options()+'</select></label>'+
      '<label>'+K.t('Bewegung')+'<select id="gesture"></select></label></div>'+
      '<div class="galleryStage"><canvas width="'+W+'" height="'+H+'" aria-label="'+K.t('Animierte Spielfigur')+'"></canvas>'+
      turn('turnLeft',K.t('Nach links drehen'))+turn('turnRight',K.t('Nach rechts drehen'))+
      '<small class="bearing"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" stroke="#dfa944" fill="none"/>'+
      '<g><path d="M12 9 21 12 12 15Z" fill="#ffe3a7"/><path d="M12 9 3 12 12 15Z" fill="#7fa7cf"/></g></svg><span></span></small></div>'+
      '<div class="filmStrip"><button type="button" class="btn"></button>'+
      '<input type="range" aria-label="'+K.t('Einzelbild')+'" min="1" value="1" max="16" step="1"><output></output></div>'+
      '</section><section class="gallerySettings" aria-label="'+K.t('Grafik im Spiel')+'">'+
      '<h2 id="detailTitle">'+K.t('Detailstufe im Spiel')+'</h2>'+
      '<div class="galleryOptions" role="radiogroup" aria-labelledby="detailTitle">'+Object.entries(K.detailLevels).map(([id,title])=>
        '<label><input type="radio" name="fidelity" value="'+id+'"'+(app.view.detail===id?' checked':'')+'>'+
        '<span><b>'+title+'</b><small>'+levelText[id]+'</small></span></label>').join('')+'</div></section>'+
      '<div class="galleryBottom"><small role="status"></small>'+
      '<button type="button" data-do="menu" class="btn primary">'+icon('back')+(fromStart?K.t('Zur Spielauswahl'):K.t('Zum Menü'))+'</button></div></div>'
  }

  function background(images,water){
    const size=K.surface(1096,826),c=size.getContext('2d')
    const {width:w,height:h}=size,r=K.random(8357)
    if(water){
      const g=c.createLinearGradient(0,0,w,h)
      g.addColorStop(0,'#276a90');g.addColorStop(.5,'#225a76');g.addColorStop(1,'#418691')
      c.fillStyle=g;c.fillRect(0,0,w,h)
      for(let j=0;j<2130;j++){
        const x=r()*w,y=r()*h,a=r()*46
        c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+a*.48,y-3*r(),x+a,y)
        c.globalAlpha=r()*.285;c.lineWidth=1+r()*2.5;c.strokeStyle=r()>.71?'#aadfe3':'#142c61';c.stroke()
      }
    }else{
      for(let j=0;j<4;j++){
        c.save();c.translate(j%2*w,(j>>1)*h);c.scale(j%2?-1:1,j>>1?-1:1)
        c.drawImage(images.grass,0,0,w*.5,h*.5);c.restore()
      }
      c.fillStyle='#99815166';c.fillRect(0,0,w,h)
      for(let j=0;j<860;j++){
        const x=r()*w,y=r()*h,q=r()
        if(j%40===0){
          const width=36+r()*40
          if(x>width&&x<w-width&&y>width&&y<h-width)K.sprite(c,images.flowers,x,y,width,.61)
          continue
        }
        c.strokeStyle=q>.56?'#3e56286e':'#fcf2945d';c.lineWidth=1.07+r()*1.48
        c.beginPath()
        for(let n=-2;n<=2;n++){
          c.moveTo(x+n*3,y)
          c.lineTo(x+n*4+3,y-2-r()*11)
        }
        c.stroke()
      }
    }
    return size
  }

  // Keep a single scale and ground line for the whole painted action.
  // Flipping the painting also flips its projected shadow, never the terrain.
  function paintedClip(v,skin,act,dir){
    const animal=animals.includes(skin),unit=K.units[variants[skin]||skin]
    const sheets=K.paintSequence(skin,act,dir>4)
    const frames=sheets.map(key=>{
      const img=v.images[key+'_0']||v.images[key]
      const size=K.paintSize(skin,key)
      const h=animal?72*img.height/img.width:unit.h*(size?.scale??1)
      const w=h*img.width/img.height
      return {img,w,h,dx:-w/2,dy:-h*(animal?.94:unit.ship?.89:size?.anchor??.956)}
    })
    const height=animal?Math.max(...frames.map(c=>c.h)):unit.h
    const scale=Math.min((H-126)/Math.max(height*1.075,...frames.map(c=>-c.dy)),(W-242)/Math.max(...frames.map(c=>c.w)))
    const distance=act==='run'?54:act==='walk'?(animal?32:horses.includes(skin)?78:skin==='villager'?60:Math.max(34,height*.92)):K.resources.includes(act)?32:0
    return {frames,n:frames.length,height,distance,scale}
  }
  function draw(v,scene){
    const {canvas,plates,dir,idx,field,shade,water}=scene
    const {scale,frames,n,distance,height}=plates,cel=frames[idx]
    const flip=dir>2&&dir<6,step=scale*height*.56
    const c=canvas.getContext('2d',{alpha:false}),a=dir*tau/8
    const phase=scene.turns+idx/n
    const modulo=(x,w)=>x-w*Math.floor(x/w)
    const dx=modulo(phase*distance*scale*Math.cos(a),field.width)
    const dy=modulo(phase*distance*scale*.562*Math.sin(a),field.height)
    for(const sx of [-dx,field.width-dx])for(const sy of [-dy,field.height-dy])c.drawImage(field,sx,sy)
    c.fillStyle=shade;c.fillRect(0,0,W,H)
    const l=cel.dx*scale,t=cel.dy*scale,w=cel.w*scale,h=cel.h*scale
    const recoil=scene.act==='action'?K.recoil(scene.who,idx/n)*w:0
    const swell=water?Math.sin(tau*phase)*h*.014:0
    c.save();c.translate(W*.5+(flip?recoil:-recoil),H-75+swell)
    const radius=water?w*.53:scene.large?w*.48:step*.588
    c.drawImage(v.images.shadow,-radius,-radius*.35,2*radius,radius*.79)
    if(!water){
      c.save();c.globalAlpha=.49;c.transform(1,0,-.81,-.329,0,0)
      if(!cel.umbra){
        const s=cel.umbra=K.surface(Math.ceil(cel.w*.49),Math.ceil(cel.h*.49))
        const ctx=s.getContext('2d');ctx.drawImage(cel.img,0,0,s.width,s.height)
        ctx.globalCompositeOperation='source-in';ctx.fillStyle='#1e2d2f';ctx.fillRect(0,0,s.width,s.height)
      }
      if(flip)c.scale(-1,1)
      c.drawImage(cel.umbra,l,t,w,h)
      c.restore()
    }else{
      c.save();c.globalAlpha=.34;c.scale(flip?-1:1,-.397);c.drawImage(cel.img,l,t,w,h);c.restore()
    }
    if(flip)c.scale(-1,1)
    c.globalAlpha=1;c.drawImage(cel.img,l,t,w,h)
    c.restore()
  }

  let active=null
  function close(){
    if(!active)return
    const s=active
    active=null
    cancelAnimationFrame(s.request)
    for(const map of Object.values(s.maps))map.width=map.height=1
    s.canvas.width=s.canvas.height=1
  }
  function bind(app){
    const v=app.view,root=document.querySelector('#dialog .atelier')
    const el=key=>root.querySelector(key)
    const portrait=el('#portrait'),act=el('#gesture')
    const slider=el('input[type=range]'),label=el('output'),play=el('.filmStrip button')
    const canvas=el('canvas'),status=el('[role=status]'),ctx=canvas.getContext('2d',{alpha:false})
    const shade=ctx.createRadialGradient(W/2,H*.48,61,W/2,H*.51,W*.594)
    shade.addColorStop(0,'#ffeb9c14');shade.addColorStop(.53,'#31453131');shade.addColorStop(1,'#0b1d21c4')
    const s=active={canvas,shade,dir:3,idx:0,maps:{},turns:0,
      autoplay:!v.reducedMotion.matches&&v.detail!=='quiet'}
    const oldRate=v.quality.fps
    const report=(changed=false)=>{
      status.textContent=v.reducedMotion.matches?K.t('Dein System reduziert Bewegungen im Spiel.'):
        changed?K.t('Deine Auswahl gilt sofort für das Spiel.'):
        !app.opening&&oldRate?K.t('Zuletzt im Spiel ·')+' '+oldRate+' '+K.t('Bilder/s'):K.t('Ziehe über das Bild, um die Figur zu drehen.')
    }
    const render=()=>{
      if(active!==s||!s.plates)return
      slider.value=s.idx+1
      label.textContent=(s.idx+1)+' / '+slider.max
      draw(v,s)
    }
    const run=now=>{
      if(active!==s||!root.isConnected)return
      const n=Number(slider.max)
      if(s.autoplay&&!document.hidden&&n>=2){
        const span=1000*s.duration/n
        const delta=now-s.last
        if(delta>=span){
          const steps=clamp(Math.floor(delta/span),1,3)
          s.idx+=steps
          if(s.idx>=n){s.idx%=n;s.turns++}
          s.last+=Math.max(delta-2*span,steps*span)
          render()
        }
      }else s.last=now
      if(s.autoplay&&n>1)s.request=requestAnimationFrame(run)
    }
    const toggle=flag=>{
      s.autoplay=flag
      cancelAnimationFrame(s.request)
      const playing=s.autoplay&&Number(slider.max)>1
      play.innerHTML=icon(playing?'pause':'play')
      play.title=playing?K.t('Anhalten'):K.t('Abspielen')
      play.setAttribute('aria-label',play.title)
      s.last=performance.now()
      if(playing)s.request=requestAnimationFrame(run)
    }
    const load=()=>{
      const who=portrait.value,k=act.value
      s.dirs=who==='villager'&&k==='walk'?[1,3,5,7]:[0,4]
      if(!s.dirs.includes(s.dir)){
        const diff=d=>Math.min(Math.abs(d-s.dir),8-Math.abs(d-s.dir))
        s.dir=s.dirs.reduce((a,b)=>diff(b)<diff(a)?b:a)
      }
      const info=s.plates=paintedClip(v,who,k,s.dir)
      if(s.who!==who||s.act!==k){
        s.who=who;s.act=k;s.turns=0
        s.water=ships.includes(who);s.large=who.startsWith('elephant')||horses.includes(who)||carts.includes(who)||animals.includes(who)
        s.field=s.maps[+s.water]??=background(v.images,s.water)
        s.duration=k==='rest'||k==='sit'?3.66:k==='run'?.77:k==='walk'?1.29:k==='action'?(who==='gunner'?.32:.89):1.54
        if(info.distance&&k!=='run')s.duration=K.resources.includes(k)?1.08:who==='villager'?2.02:1.44
        s.idx=s.autoplay?0:Math.floor(info.n*.45)
        slider.max=info.n;slider.disabled=play.disabled=info.n===1
      }
      el('.bearing span').textContent=compass[s.dir]
      el('.bearing g').setAttribute('transform','rotate('+(s.dir*45)+' 12 12)')
      const caption=portrait.selectedOptions[0].textContent+' · '+act.selectedOptions[0].textContent+' · '+compass[s.dir]
      canvas.setAttribute('aria-label',caption)
      toggle(s.autoplay)
      render()
    }
    const choose=()=>{
      const who=portrait.value,prev=act.value
      const keys=K.paintActions(who)
      act.innerHTML=keys.map(k=>'<option value="'+k+'">'+activity(who,k)+'</option>').join('')
      act.value=keys.includes(prev)?prev:prev?(animals.includes(who)?'rest':'walk'):'food'
      return load()
    }
    portrait.onchange=choose;act.onchange=load
    const turnBy=d=>{s.dir=s.dirs[(s.dirs.indexOf(s.dir)+d+s.dirs.length)%s.dirs.length];return load()}
    el('.turnLeft').onclick=()=>turnBy(-1)
    el('.turnRight').onclick=()=>turnBy(1)
    canvas.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return
      canvas.setPointerCapture(e.pointerId)
      s.anchor=e.clientX;s.drag=e.pointerId
    }
    canvas.onpointermove=e=>{
      if(e.pointerId!==s.drag)return
      const delta=e.clientX-s.anchor
      if(Math.abs(delta)>Math.min(49,canvas.clientWidth*.119)){
        turnBy(Math.sign(delta));s.anchor=e.clientX
      }
    }
    canvas.onlostpointercapture=()=>s.drag=null
    slider.oninput=()=>{toggle(false);s.idx=Number(slider.value)-1;render()}
    play.onclick=()=>toggle(!s.autoplay)
    for(const input of root.querySelectorAll('[name=fidelity]')){
      input.onchange=()=>{
        if(!input.checked)return
        K.settings.detail(app,input.value)
        if(v.detail==='quiet')toggle(false)
        if(!app.opening)v.paint()
        report(true)
      }
    }
    report();choose()
  }
  K.gallery={markup,bind,close}
})(globalThis.KF)
