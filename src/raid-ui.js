'use strict'
;((K)=>{
  K.raidMarker=(c,pt,radius,sx,sy,preview,mini=false)=>{
    const x=pt.x*sx,y=pt.y*sy/K.ASPECT
    c.save()
    c.translate(x,y)
    c.fillStyle=preview?'rgba(254,206,108,.09)':'rgba(240,78,43,.11)'
    c.strokeStyle=preview?'#ffdd88':'#ffb581'
    c.lineWidth=mini?3:2.2
    c.shadowColor='#401607';c.shadowBlur=mini?3:5
    c.beginPath();c.ellipse(0,0,Math.max(mini?12:0,radius*sx),Math.max(mini?12:0,radius*sy),0,0,Math.PI*2)
    if(!mini)c.setLineDash([11,6])
    c.fill();c.stroke();c.setLineDash([])
    c.beginPath();c.arc(0,0,mini?5:14,0,Math.PI*2);c.stroke()
    for(let i=0;i<4;i++){
      c.rotate(Math.PI/2);c.beginPath();c.moveTo(mini?4:9,0);c.lineTo(mini?16:25,0);c.stroke()
    }
    c.restore()
  }
  K.drawApproaches=(view,c,sx=1,sy=1,mini=false)=>{
    if(!view.raidRoutes?.length||!view.raidPoint)return
    c.save()
    for(const r of view.raidRoutes){
      const pts=[r.origin,r.via,view.raidPoint].filter(Boolean)
      const tail=pts.at(-2),head=pts.at(-1),angle=Math.atan2((head.y-tail.y)*sy,(head.x-tail.x)*sx)
      c.strokeStyle=K.colors[r.team];c.lineWidth=mini?2:4;c.lineJoin='round'
      c.shadowColor='#101831';c.shadowBlur=3
      c.beginPath()
      for(const p of pts)c.lineTo(p.x*sx,p.y*sy)
      c.setLineDash(mini?[4,2]:[15,7]);c.stroke();c.setLineDash([])
      if(r.via){c.beginPath();c.arc(r.via.x*sx,r.via.y*sy,mini?4:10,0,Math.PI*2);c.stroke()}
      c.save();c.translate(head.x*sx,head.y*sy);c.rotate(angle)
      const size=mini?4:12
      c.beginPath();c.moveTo(-size*3,-size);c.lineTo(-size,0);c.lineTo(-size*3,size);c.stroke();c.restore()
    }
    c.restore()
  }
  K.showRaidPlan=app=>{
    const bar=K.$('raidClock'),p=app.net?.attackPlan,g=app.game
    if(!p||app.net.watch||g.result||app.playback||app.net.waiting){
      bar.hidden=true;app.view.raidPoint=null;app.view.raidRoutes=null;return
    }
    const left=t=>Math.max(0,Math.ceil((t-g.tick)*K.STEP))
    const seconds=left(p.depart??p.until),eta=p.eta?left(p.eta):0
    app.view.raidRoutes=p.routes
    const stamp=[p.serial,seconds,p.committed,p.ready,p.owner,app.paused,K.language.text,p.sync,p.locked,p.sent,!!p.via,eta].join('.')
    app.view.raidPoint=p.point
    if(!bar.hidden&&bar.dataset.stamp===stamp)return
    bar.dataset.stamp=stamp;bar.hidden=false
    const [focus,join,leave,timing,via]=bar.querySelectorAll('button')
    focus.querySelector('span').textContent=(app.paused?K.t('Pause')+' · '+seconds+' s':K.t('Aufbruch in')+' '+seconds+' s')+' · '+p.ready+' '+K.t('bereit')
    focus.querySelector('b').textContent=p.committed===1?K.t('1 eigene Einheit'):p.committed?p.committed+' '+K.t('eigene Einheiten'):K.t('Ziel zeigen')
    timing.hidden=!g.settings.commanders||!p.owner||p.locked||!p.committed
    timing.textContent=K.t('Gemeinsame Ankunft')
    timing.setAttribute('aria-pressed',String(p.sync))
    timing.title=K.t('Ändern startet die 30 Sekunden neu. Verbündete bestätigen erneut.')
    via.hidden=!g.settings.commanders||!p.committed||p.locked
    via.textContent=p.via?K.t('Direkt'):K.t('Wegpunkt')
    if(g.settings.commanders){
      const state=p.sent?K.t('Unterwegs'):p.sync&&!p.locked?K.t('Gemeinsame Ankunft')+' · '+left(p.until)+' s':K.t('Aufbruch in')+' '+seconds+' s'
      focus.querySelector('span').textContent=(app.paused?K.t('Pause')+' · ':'')+state+' · '+p.ready+' '+K.t('bereit')
      if(p.committed&&p.eta){
        const prefix=p.sync&&!p.locked?K.t('Aufbruch in')+' '+seconds+' s':focus.querySelector('b').textContent
        focus.querySelector('b').textContent=prefix+' · '+K.t('Am Ziel in ca.')+' '+eta+' s'
      }
    }
    join.hidden=!!p.committed||p.locked
    leave.hidden=!p.owner&&!p.committed||p.sent&&!p.owner
    leave.textContent=p.owner?K.t('Absagen'):K.t('Austreten')
  }
})(globalThis.KF)
