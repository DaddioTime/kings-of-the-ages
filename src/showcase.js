'use strict'
// Only the public web edition includes this module. A gallery view requests
// one local image. Creating the trailer page is the first contact with YouTube.
;((K)=>{
  const video='YjniWQgNiJY'
  const shots=[
    ['founding','Die ersten Häuser planen'],
    ['harvest','Getreide an der Mühle ernten'],
    ['fleet','Galeeren vor dem Hafen'],
    ['gatewatch','Die Stadtwache am Steintor'],
    ['attack','Reiter im Kampf vor der Mauer']
  ]
  function controls(){
    const {action}=K.menus
    return '<div class="menuPair showcaseLinks">'+action('trailer',K.t('Trailer ansehen'),'play')+
      action('screenshots',K.t('Screenshots'),'landscape')+'</div>'
  }
  function trailer(){
    return '<div class="showcase trailer">'+
      '<iframe title="'+K.gameTitle+' · '+K.t('Gameplay-Trailer')+'" tabindex="0" '+
      'src="https://www.youtube-nocookie.com/embed/'+video+'?autoplay=1&amp;playsinline=1&amp;rel=0&amp;hl='+K.language.text+'" '+
      'referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>'+
      '<a class="btn" href="https://youtu.be/'+video+'" target="_blank" rel="noopener noreferrer">'+
      K.t('Auf YouTube ansehen')+K.icon('next')+'</a></div>'
  }
  function caption(i){
    return '<strong>'+K.t(shots[i][1])+'</strong><small>'+K.phrase('Bild {0} von {1}',i+1,shots.length)+'</small>'
  }
  function gallery(){
    const arrow=(id,text)=>'<button type="button" class="btn" data-do="'+id+'" aria-label="'+text+'" title="'+text+'">'+K.icon('next')+'</button>'
    const src=K.webShots[shots[0][0]],zoom=K.t('Bild in Originalgrösse öffnen')
    return '<figure class="showcase shots" data-index="0">'+
      '<a href="'+src+'" target="_blank" rel="noopener" title="'+zoom+'" aria-label="'+zoom+'">'+
      '<img src="'+src+'" alt="'+K.t(shots[0][1])+'">'+K.icon('full')+'</a>'+
      '<figcaption>'+arrow('prevShot',K.t('Vorheriges Bild'))+
      '<span role="status" aria-atomic="true">'+caption(0)+'</span>'+arrow('nextShot',K.t('Nächstes Bild'))+'</figcaption></figure>'
  }
  function step(delta){
    const figure=K.$('dialog').querySelector('.shots')
    const i=(Number(figure.dataset.index)+delta+shots.length)%shots.length
    const [name,description]=shots[i],img=figure.querySelector('img')
    figure.dataset.index=i
    img.alt=K.t(description)
    img.src=figure.querySelector('a').href=K.webShots[name]
    figure.querySelector('[role=status]').innerHTML=caption(i)
  }
  function command(app,id){
    if(app.hud.page==='welcome'&&(id==='trailer'||id==='screenshots')){
      if(id==='trailer'){app.sound.silence();app.sound.score(false)}
      app.hud.show(id)
      return true
    }
    if(app.hud.page==='screenshots'&&(id==='prevShot'||id==='nextShot')){
      step(id==='prevShot'?-1:1)
      return true
    }
    return false
  }
  K.showcase={controls,command,view:page=>page==='trailer'?trailer():gallery()}
})(globalThis.KF)
