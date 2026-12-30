'use strict'
;((K)=>{
  // Estimates end at the centre of the PUBLIC search area. Never query the
  // true position of a hidden target, an enemy carrier or an unknown route.
  function journey(g,p,offered=null){
    const mine=g.people(g.me)
    const responsible=mine.find(u=>u.relic===p.id)||mine.find(u=>u.type==='healer'&&(u.searchFor===p.id||u.job==='pickup'&&u.target===p.id))||
        mine.find(u=>u.type==='scout'&&u.searchFor===p.id)
    const u=responsible||offered
    if(!u||p.state==='temple'||!responsible&&p.state==='carrier')return {line:p.label}
    const back=u.relic===p.id,temple=back&&u.job==='consecrate'&&g.get(u.target)
    const dest=temple||p,arrival=temple?temple.r+21:33
    const who=u.type==='healer'?K.t('Heiler'):K.t('Späher')
    const stage=back?(temple?K.t('Zum Kloster'):K.t('Trägt die Reliquie')):responsible?u.job==='pickup'?K.t('Zur Reliquie'):K.t('Auf der Suche'):p.radius?K.t('Zum Suchgebiet'):K.t('Zum Fundort')
    if(back&&!temple)return {u,stage,line:who+' · '+stage+' '+K.t('· Ziel wählen')}
    if(g.terrain.regions&&g.islandHere(u)!==g.islandHere(dest))return {u,stage,line:who+' '+K.t('· Überfahrt nötig')}
    const speed=K.units[u.type].speed*(g.settings.dynasty?g.paceFactor(u):1)
    let distance=0,current=u
    if(responsible&&u.path?.length){
      for(const step of u.path){distance+=K.dist(current,step);current=step}
    }
    distance+=Math.max(0,K.dist(current,dest)-arrival)
    const seconds=Math.ceil(distance/Math.max(1,speed))
    return {u,stage,seconds,line:who+' · '+stage+' '+K.t('· ca.')+' '+K.fmt(seconds)}
  }
  function arrow(view){
    const badge=K.$('pilgrimArrow')
    if(!badge)return
    const g=view.game
    if(!view.followRelic||!g.valley||g.result){badge.hidden=true;return}
    const guide=g.guide()
    if(guide.every(item=>item.owned)){view.followRelic=null;badge.hidden=true;return}
    const p=guide.find(item=>item.id===view.followRelic.id)
    if(!p){badge.hidden=true;return}
    const q=view.screen(p),w=view.w,h=view.h
    // Keep the clickable compass between the top controls and the map.
    // Only read the layout on resize or when a victory indicator changes.
    const goal=K.$('objective')
    const key=w+':'+h+':'+goal.hidden+':'+goal.textContent.length
    if(view.bearingZone?.key!==key){
      const lower=Math.min(...['selection','fieldTools','daylight'].map(id=>K.$(id).getBoundingClientRect().top||h))
      const upper=Math.max(h<=520?99:154,...['council','objective'].map(id=>K.$(id).getBoundingClientRect().bottom))
      const top=Math.min(h-60,Math.ceil(upper)+24)
      view.bearingZone={key,top,bottom:Math.max(top+18,Math.floor(lower)-24)}
    }
    const {top,bottom}=view.bearingZone
    const left=Math.min(w*.38,w<600?88:110),right=w-left
    if(q.x>=18&&q.x<w-18&&q.y>=top-10&&q.y<=bottom+33){badge.hidden=true;return}
    const x=w*.5,y=(top+bottom)*.5,dx=q.x-x,dy=q.y-y
    const f=Math.min((right-x)/Math.max(1,Math.abs(dx)),(y-top)/Math.max(1,Math.abs(dy)))
    const pos=Math.round(x+dx*f)+'px,'+Math.round(y+dy*f)+'px'
    badge.style.transform='translate('+pos+') translate(-50%,-50%)'
    badge.hidden=false
    const jump=badge.firstElementChild
    jump.dataset.do='findRelic-'+p.n
    jump.firstElementChild.style.transform='rotate('+Math.atan2(dy,dx)+'rad)'
    const info=journey(g,p),text=K.t('Nr.')+' '+p.n+' · '+(info.seconds!=null?'≈ '+K.fmt(info.seconds):p.label)
    if(jump.lastElementChild.textContent!==text)jump.lastElementChild.textContent=text
    badge.title=K.t('Reliquie')+' '+p.n+' · '+info.line
  }
  K.journey=journey;K.bearing=arrow
})(globalThis.KF)
