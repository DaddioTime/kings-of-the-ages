'use strict'
// One persistent backdrop. Setup redraws (language, map, tabs, presets) never
// restart the river, trigger an extra download or touch the simulation clock.
;((K)=>{
  const { $,t,icon,storage }=K
  const screen=$('backdrop'),valley=$('valley'),art=valley.querySelector('.scenery')
  const movie=art.querySelector('video'),pool=art.querySelector('.reflections')
  const motion=matchMedia('(prefers-reduced-motion: reduce)')
  const supported=CSS.supports('mask-image','url("x")')||CSS.supports('-webkit-mask-image','url("x")')
  let opened=false,active=false,wide=false,playing=false,away=false,manual=false
  let close=false,drag=null,pan=null
  let stopped=storage.get('dawn')==='off',prepared=false,draw=0,last=0,lastX=0,lastY=0
  const control=key=>$('dialog').querySelector('[data-vista="'+key+'"]')
  const quiet=()=>K.app?.view?.reduceEffects||storage.get('reduceEffects')==='on'||motion.matches||navigator.connection?.saveData||K.app?.view?.detail==='quiet'||(!K.app&&storage.get('details')==='quiet')
  const enabled=()=>supported&&!stopped&&(manual||!quiet())
  function controls(){
    return '<div class="vistaButtons">'+
      '<button type="button" data-vista="motion"'+(supported?'':' hidden')+'></button>'+
      '<button type="button" data-vista="detail" hidden></button>'+
      '<button type="button" data-vista="panorama"></button></div>'
  }
  function label(button,name,glyph,caption){
    if(!button)return
    button.title=name
    button.setAttribute('aria-label',name)
    button.innerHTML=icon(glyph)+(caption?'<span>'+caption+'</span>':'')
  }
  function refresh(){
    const more=control('panorama')
    label(more,wide?t('Zurück zur Partieauswahl'):t('Panorama anzeigen'),wide?'back':'full',
      wide?t('Menü einblenden'):t('Panorama'))
    if(more)more.setAttribute('aria-expanded',String(wide))
    const detail=control('detail')
    if(detail){
      detail.hidden=!wide
      label(detail,close?t('Ganzes Tal anzeigen'):t('Schafweide vergrössern'),close?'minus':'plus')
    }
    label(control('motion'),enabled()?t('Animation anhalten'):t('Animation abspielen'),enabled()?'pause':'play')
  }
  // A close look only changes the camera. Film time, moving layers and
  // setup state stay intact. Touch uses native scrolling at both scales.
  function focus(on,point){
    if(!wide||on===close)return
    pan?.cancel()
    const before=art.getBoundingClientRect()
    const u=point?(point.clientX-before.left)/before.width:.657
    const v=point?(point.clientY-before.top)/before.height:.71
    close=on
    valley.classList.toggle('closer',close)
    valley.scrollLeft=close?art.offsetWidth*u-valley.clientWidth/2:(art.offsetWidth-valley.clientWidth)*.15
    valley.scrollTop=close?art.offsetHeight*v-valley.clientHeight/2:0
    const after=art.getBoundingClientRect()
    if(enabled()&&art.animate){
      const shift='translate('+(before.x-after.x)+'px,'+(before.y-after.y)+'px) scale('+(before.width/after.width)+')'
      pan=art.animate([{transform:shift},{transform:'none'}],{duration:430,easing:'cubic-bezier(.2,.75,.27,1)'})
    }
    refresh()
  }
  function navigate(key){
    if(key==='+'||key==='=')focus(true)
    else if(key==='-')focus(false)
    else if(key==='arrowleft')valley.scrollLeft-=65
    else if(key==='arrowright')valley.scrollLeft+=65
    else if(key==='arrowup')valley.scrollTop-=65
    else if(key==='arrowdown')valley.scrollTop+=65
    else return false
    return true
  }
  function panorama(on){
    pan?.cancel()
    pan=drag=null
    close=false
    valley.classList.remove('closer','dragging')
    wide=active&&on
    screen.classList.toggle('panorama',wide)
    valley.scrollTop=0
    valley.scrollLeft=wide?(art.offsetWidth-valley.clientWidth)*.15:0
    const dialog=$('dialog')
    if(!dialog.classList.contains('titleScene'))return
    for(const el of dialog.querySelectorAll('.frontCard'))el.inert=wide
    if(wide){
      dialog.removeAttribute('aria-labelledby')
      dialog.setAttribute('aria-label',K.gameTitle)
    }else{
      dialog.setAttribute('aria-labelledby','dialogTitle')
      dialog.removeAttribute('aria-label')
    }
    refresh()
    control('panorama')?.focus({preventScroll:true})
  }
  function prepare(){
    if(prepared)return
    for(const key of ['stream','sky','leaves','movement','clouds'])art.style.setProperty('--'+key,'url("'+new URL(K.dawnMedia[key],document.baseURI).href+'")')
    const sky=art.querySelector('.skyline')
    // The three isolated banks on the transparent strip travel at their
    // own altitude and speed. Each wraps only while completely off screen.
    for(const [left,right,top,height,opacity,seconds,phase] of [
      [27,35,12,54,.66,232,-124],[2,75,26,47,.79,142,-32],[69,4,17,47,.57,191,-68]
    ]){
      const cloud=document.createElement('span')
      cloud.style.cssText='--from:'+left+'%;--to:'+right+'%;top:'+top+'%;height:'+height+'%;opacity:'+opacity+
        ';animation-duration:'+seconds+'s;animation-delay:'+phase+'s'
      sky.append(cloud)
    }
    for(const [x,y,size,tempo] of [[0,0,1,1.1],[19,-9,.8,.86],[34,-13,.75,.95],[18,11,.9,1.2],[45,16,.68,.91]]){
      const bird=document.createElement('i')
      bird.style.cssText='margin:'+y+'px 0 0 '+x+'px;scale:'+size+';--wing:'+tempo+'s'
      sky.append(bird)
    }
    prepared=true
  }
  function play(){
    // A browser may require a first gesture even for a muted video. An
    // unsupported codec leaves the original picture and the ripple layer.
    if(!playing||!movie.paused||movie.error)return
    movie.play()?.catch(()=>{})
  }
  function sync(){
    refresh()
    const run=active&&enabled()&&!document.hidden&&!away
    if(playing!==run){
      playing=run
      valley.classList.toggle('running',run)
      if(run){
        prepare()
        if(!movie.hasAttribute('src')){
          movie.muted=true
          movie.src=K.dawnMedia.current
        }
        play()
      }else{
        pan?.cancel()
        movie.pause()
        if(draw)cancelAnimationFrame(draw)
        draw=0
        pool.replaceChildren()
      }
    }
    if(!opened&&movie.hasAttribute('src')){
      movie.classList.remove('flowing')
      movie.removeAttribute('src')
      movie.load()
    }
  }
  function show(launch,main){
    opened=!!launch
    active=!!main
    if(wide)panorama(false)
    if(opened&&valley.hidden)valley.style.setProperty('--vista','url("'+new URL(K.art.valley,document.baseURI).href+'")')
    if(!opened)valley.style.removeProperty('--vista')
    screen.classList.toggle('launch',opened)
    screen.classList.toggle('atTitle',active)
    valley.hidden=!opened
    sync()
  }
  function preferences(){
    manual=false
    if(opened)sync()
  }
  function disturb(e,tap){
    if(!playing||e.target.closest('button,nav,.matchPanel')||(!tap&&(draw||e.pointerType==='touch')))return
    const x=e.clientX,y=e.clientY,now=performance.now()
    if(!tap&&(now-last<145||Math.hypot(x-lastX,y-lastY)<18))return
    if(tap)play()
    const paint=()=>{
      draw=0
      if(!playing)return
      const r=art.getBoundingClientRect(),u=(x-r.left)/r.width,v=(y-r.top)/r.height
      lastX=x;lastY=y;last=now
      if(wide){
        art.style.setProperty('--light-x',((u-.65)/.35*100)+'%')
        art.style.setProperty('--light-y',(v*150)+'%')
      }
      // The alpha of the actual river cuts the wake off at rocks and banks.
      if(u<0||u>.36||v<.73||v>1)return
      if(pool.childElementCount>=10)pool.firstElementChild.remove()
      const wave=document.createElement('i')
      wave.style.left=u*250+'%'
      wave.style.top=v*100+'%'
      wave.style.width=(tap?25:11)*(.38+2.6*(v-.73))+'%'
      if(tap)wave.className='splash'
      pool.append(wave)
    }
    if(tap){
      if(draw)cancelAnimationFrame(draw)
      paint()
    }else draw=requestAnimationFrame(paint)
  }
  pool.addEventListener('animationend',e=>{if(e.target.parentElement===pool&&!e.pseudoElement)e.target.remove()})
  movie.addEventListener('playing',()=>{if(playing)movie.classList.add('flowing')})
  movie.addEventListener('error',()=>movie.classList.remove('flowing'))
  screen.addEventListener('click',e=>{
    const id=e.target.closest('[data-vista]')?.dataset.vista
    if(!active||!id)return
    if(id==='panorama')panorama(!wide)
    if(id==='detail')focus(!close)
    if(id==='motion'){
      stopped=enabled()
      manual=!stopped
      storage.set('dawn',stopped?'off':'on')
      sync()
    }
  })
  valley.addEventListener('dblclick',e=>{if(wide)focus(!close,e)})
  screen.addEventListener('pointerdown',e=>{
    if(e.button!==0)return
    if(wide&&e.pointerType==='mouse'&&valley.contains(e.target)&&valley.scrollWidth>valley.clientWidth){
      pan?.cancel()
      drag={id:e.pointerId,x:e.clientX+valley.scrollLeft,y:e.clientY+valley.scrollTop}
      valley.setPointerCapture(e.pointerId)
      valley.classList.add('dragging')
    }
    disturb(e,true)
  },{passive:true})
  screen.addEventListener('pointermove',e=>{
    if(drag&&drag.id===e.pointerId){
      valley.scrollLeft=drag.x-e.clientX
      valley.scrollTop=drag.y-e.clientY
    }else disturb(e,false)
  },{passive:true})
  valley.addEventListener('lostpointercapture',()=>{drag=null;valley.classList.remove('dragging')})
  motion.addEventListener('change',preferences)
  document.addEventListener('visibilitychange',()=>{if(opened)sync()})
  window.addEventListener('pagehide',()=>{away=true;if(opened)sync()})
  window.addEventListener('pageshow',()=>{away=false;if(opened)sync()})
  K.dawn={controls,show,preferences,navigate,get panorama(){return wide},restore:()=>panorama(false)}
})(globalThis.KF)
