'use strict'
;((K)=>{
  const {$}=K,tau=Math.PI*2
  const look=(g,spot)=>{
    const x=spot.x/g.W,y=spot.y/g.H
    const areas=[['Nordwesten','Norden','Nordosten'],['Im Westen','Kartenmitte','Im Osten'],['Südwesten','Süden','Südosten']]
    return K.t(areas[y<.35?0:y>.65?2:1][x<.41?0:x>.59?2:1])
  }
  const freeForRelic=u=>u.job==='idle'&&!u.follow&&!u.focus&&!u.after?.length
  const travelling=u=>['walk','march','explore'].includes(u.job)&&!u.searchFor&&!u.focus&&!u.follow&&!u.after?.length&&!u.duty&&!u.transit
  const finder=(app,spot,type)=>{
    const g=app.game
    const ok=u=>u.team===g.me&&u.hp>0&&u.type===type&&!u.relic&&!u.inside
    const pool=g.people(g.me,type).filter(ok)
    // A fresh recruit walks towards the village on leaving the monastery.
    // Offer explicit redirection without interrupting a rescue or escort.
    return app.chosen().find(u=>ok(u)&&!u.searchFor&&u.job!=='pickup')||
      K.nearest(pool,spot,freeForRelic)||K.nearest(pool,spot,travelling)
  }
  function dispatchFinder(app,n,type,selected=null){
    const g=app.game,p=g.guide()[n-1]
    if(!p)return
    const u=selected||finder(app,p,type)
    if(app.hud.page)app.hud.close()
    if(!u)return app.warn(K.t('Wähle zuerst einen freien')+' '+(type==='healer'?K.t('Heiler.'):K.t('Späher.')),'shrine')
    const result=app.issue('pilgrimage',{target:p.id,ids:[u.id]})
    if(result.error)return app.warn(result.error,'shrine')
    app.select(u,{quiet:true})
    visitRelic(app,n,true)
    app.sound.sfx('order')
  }
  function visitRelic(app,n,ordered=false){
    const g=app.game,all=g.guide()
    if(!all.length)return app.warn(K.t('In dieser Partie gibt es keine Reliquien.'),'shrine')
    if(app.hud.page)app.hud.close()
    const v=app.view
    const next=n?all[n-1]:all.slice(v.lastRelic||0).concat(all.slice(0,v.lastRelic||0)).find(p=>!p.owned)
    if(!n&&!next){v.followRelic=null;return app.hud.show('relicBook')}
    if(!next)return
    v.lastRelic=next.n;v.followRelic={id:next.id,until:v.time+6}
    v.focus(next)
    const msg=ordered?K.t('Auftrag erteilt'):next.state==='unknown'?K.t('Schicke einen Späher in den goldenen Kreis'):next.state==='memory'?K.t('Zuletzt hier gesehen'):next.state==='ground'?K.t('Mit einem Heiler bergen'):next.label
    $('notices').querySelector('.relicHint')?.remove()
    app.hud.flash(K.t('Reliquie')+' '+next.n+' · '+msg,'shrine',next,false,next.n)
    $('notices').firstElementChild?.classList.add('relicHint')
  }
  // Guide the player from the first rumour to safe delivery using only
  // the current player's sightings. The same list stays one click away.
  function relicGoal(g){
    const goal=(title,image='shrine')=>({title,image,cmd:'relicBook'})
    if(!g.valley)return goal(K.t('Reliquien finden'))
    const spots=g.guide()
    if(!spots.length)return goal(K.t('Reliquien finden'))
    if(spots.every(p=>p.owned))return goal(K.t('Klöster schützen'),'chapel')
    const mine=g.people(g.me,'healer')
    if(mine.some(u=>u.relic&&u.job==='consecrate'))return goal(K.t('Heiler auf dem Rückweg'),'healer0')
    if(mine.some(u=>u.job==='pickup'||u.searchFor))return goal(K.t('Heiler unterwegs'),'healer0')
    if(!spots.some(p=>['ground','memory'].includes(p.state))&&!mine.some(u=>u.relic)){
      if(g.people(g.me,'scout').some(u=>u.searchFor))return goal(K.t('Späher unterwegs'),'scout0')
      const unknown=spots.filter(p=>['unknown','missing'].includes(p.state))
      return goal(unknown.length?K.t('Suchgebiet erkunden'):K.t('Reliquien prüfen'))
    }
    if(g.teams[g.me].age<3)return goal(K.t('Burgenzeit erreichen'),'crown')
    const chapels=g.list(g.me,'chapel')
    if(!chapels.length)return goal(K.t('Kloster bauen'),'chapel')
    if(!chapels.some(b=>b.done))return goal(K.t('Kloster im Bau'),'hammer')
    if(mine.some(u=>u.relic))return goal(K.t('Reliquie heimbringen'))
    if(!mine.length)return goal(chapels.some(b=>b.queue.some(q=>q.type==='healer'))?K.t('Heiler in Ausbildung'):K.t('Heiler ausbilden'),'healer0')
    return goal(K.t('Reliquie bergen'))
  }
  function relicBook(app){
    const g=app.game,spots=g.guide()
    const button=(key,label,cls='')=>'<button class="btn '+cls+'" data-do="'+key+'">'+label+'</button>'
    const team=g.teams[g.me],church=g.list(g.me,'chapel').sort((a,b)=>Number(b.done)-Number(a.done))[0]
    const pilgrims=g.people(g.me,'healer')
    const secured=spots.length>0&&spots.every(p=>p.owned),race=['relics','single','standard'].includes(g.settings.victory)
    const goal=race?(g.peaceLeft()?K.phrase('Die Frist von {0} beginnt erst nach der Friedenszeit.',K.lengthLabel(g)):
      K.phrase('Haltet alle Reliquien {0} lang. Oben rechts siehst du die verbleibende Zeit.',K.lengthLabel(g))):''
    const {count,rate,income}=g.storedGold()
    const profit=(count?'<strong>'+count+' × '+rate+' '+K.t('Gold')+' = '+income+' '+K.t('Gold pro Spielminute.')+'</strong> ':'')+
      (g.settings.dynasty&&!g.restricted(g.me,'treasury')&&rate===30?K.t('Mit Klosterschatz ab der Königszeit erhältst du')+' '+(count?count*45+' '+K.t('Gold pro Spielminute.')+' ':K.t('45 Gold pro Reliquie und Spielminute.')+' '):'')+
      (race?'':K.t('Die Truhen sind eine Goldquelle. Alle zu sammeln löst hier keinen Sieg aus.')+' ')+
      (['wonder','rush','standard'].includes(g.settings.victory)?K.t('Der Sternenpalast braucht keine Reliquien.')+' ':'')
    const intro=secured?'<strong>'+K.t('Alle Reliquien gesichert.')+'</strong> '+goal+' '+K.t('Wird ein Kloster zerstört, liegen seine Reliquien wieder frei.'):
      ('<strong>'+K.t('Goldene Kreise zeigen das Suchgebiet.')+'</strong> '+K.t('Ein Späher deckt die Fundstelle auf. Ein Heiler ab Zeitalter III kann auch selbst suchen und die Truhe zum eigenen Kloster tragen. Jede gesicherte Reliquie bringt')+' ')+g.relicGoldPerMinute(g.me)+' '+K.t('Gold pro Spielminute.')
    const nudge=()=>{
      if(!g.valley||team.out||g.result)return ''
      const note=(txt,action,label)=>'<div class="pilgrimStep"><span>'+txt+'</span>'+button(action,label)+'</div>'
      if(secured){
        if(!g.people(g.me,'villager').length)return ''
        return note(K.t('Schütze die Klöster deines Bündnisses. Unter Wehrbau findest du zum Beispiel den Stall und den Wachturm.'),'guardChapels',K.t('Zum Wehrbau'))
      }
      if(team.age<3)return note(K.t('Dein Späher kann die Truhen bereits finden. Für den Heiler brauchst du die Burgenzeit.'),'eras',K.t('Zum Aufstieg'))
      const cost=g.buildSpec(g.me,'chapel').cost
      if(!church)return note(K.t('Ein Kloster kostet')+' '+cost.wood+' '+K.t('Holz und')+' '+cost.stone+' '+K.t('Stein. Dort gibst du die Truhen ab.'),'planChapel',K.t('Kloster bauen'))
      if(!church.done)return note(K.t('Dein Kloster ist noch im Bau.'),'focusChapel',K.t('Zur Baustelle'))
      if(!pilgrims.length)return note(church.queue.some(q=>q.type==='healer')?K.t('Dein Heiler wird ausgebildet.'):K.t('Bilde im Kloster einen Heiler aus.'),'focusChapel',K.t('Zum Kloster'))
      const carrier=pilgrims.find(u=>u.relic&&u.job!=='consecrate')
      if(carrier)return note(K.t('Ein Heiler trägt eine Reliquie. Bringe sie in dein Kloster.'),'returnRelic-'+carrier.relic,K.t('Ins Kloster'))
      if(pilgrims.every(u=>u.job==='consecrate'))return note(K.t('Deine Reliquie ist auf dem Weg ins Kloster.'),'focusPilgrim',K.t('Heiler zeigen'))
      if(!pilgrims.some(u=>!u.relic&&(freeForRelic(u)||travelling(u))))return note(K.t('Deine Heiler sind beschäftigt. Du kannst einen auswählen und neu beauftragen.'),'focusPilgrim',K.t('Heiler zeigen'))
      return ''
    }
    const item=p=>{
      const travellingTo=g.units.filter(u=>u.team===g.me&&(u.searchFor===p.id||u.job==='pickup'&&u.target===p.id))
      const order=type=>{
        const unit=finder(app,p,type),text=type==='healer'?K.t('Heiler'):K.t('Späher')
        if(!g.valley||team.out||g.result||['carrier','temple'].includes(p.state))return ''
        if(travellingTo.some(u=>u.type===type))return '<span class="noFinder">'+text+' '+K.t('unterwegs')+'</span>'
        if(!unit)return ''
        return button('seekRelic-'+p.n+'-'+type,K.phrase(freeForRelic(unit)?'{0} schicken':'{0} umleiten',text),type==='healer'&&p.state==='ground'?'primary':'')
      }
      const status=p.owner>=0?' · '+g.realm(p.owner):''
      const trip=K.journey(g,p,finder(app,p,'healer')||finder(app,p,'scout'))
      return '<div class="relicRow '+p.state+(p.id===app.view.followRelic?.id?' focusRelic':'')+'"><span class="relicIndex">'+p.n+'</span><div><strong>'+p.label+
        '</strong><small>'+look(g,p)+status+'</small>'+(trip.u?'<small class="pilgrimage">'+trip.line+'</small>':'')+'</div><div>'+button('findRelic-'+p.n,K.t('Anzeigen'))+
        (g.settings.frontier&&p.state==='temple'&&p.owner===g.me&&!g.result?button('unsealPick-'+p.id,K.t('Entnehmen')):p.state==='ground'?order('healer'):order('scout')+order('healer'))+'</div></div>'
    }
    const hint=secured?K.t('Mit «Anzeigen» springst du zum Kloster der jeweiligen Reliquie.'):
      (race?K.phrase('Für den Sieg muss dein Bündnis alle Reliquien {0} sichern.',K.lengthLabel(g))+' ':'')+
      K.t('Klicke auf der Minikarte auf ein Fragezeichen oder springe mit')+' '+K.getKey(app,'global','relicGuide','F6')+' '+K.t('zur nächsten Markierung. Eine gestrichelte Raute zeigt den letzten bekannten Ort.')
    return '<div class="relicIntro"><p>'+profit+intro+'</p></div>'+nudge()+
      '<div class="relicList">'+spots.map(item).join('')+'</div><p class="tiny center">'+hint+' '+K.t('Der Kompass zeigt die gewählte Reliquie am Bildschirmrand. Die Reisezeit in Spielminuten ist geschätzt, bei unbekannten Orten bis zur Kreismitte.')+'</p>'+(app.view.followRelic?'<div class="row">'+button('clearRelic',K.t('Kompass ausblenden'))+'</div>':'')
  }
  function fieldTools(hud){
    const g=hud.game,spots=g.guide(),n=spots.filter(p=>p.state!=='unknown').length
    const key=K.getKey(hud.app,'global','relicGuide','F6')
    const q=$('relicCount'),label=n+' / '+spots.length
    $('ledgerItem').hidden=!g.valley
    const stored=spots.filter(p=>p.owned).length,complete=spots.length>0&&stored===spots.length
    const name=complete?K.t('Gesichert'):K.t('Gefunden')
    if($('relicLabel').textContent!==name)$('relicLabel').textContent=name
    $('bookItem').hidden=!spots.length
    $('findItem').hidden=!spots.length||complete
    if(!spots.length||complete){hud.app.view.followRelic=null;$('pilgrimArrow').hidden=true}
    if(q.textContent!==label)q.textContent=label
    if($('fieldHot').textContent!==key)$('fieldHot').textContent=key
    $('bookItem').setAttribute('aria-label',complete?K.t('Alle Reliquien gesichert. Klöster und Ertrag anzeigen.'):K.t('Reliquien suchen.')+' '+n+' '+K.t('von')+' '+spots.length+' '+K.t('entdeckt,')+' '+stored+' '+K.t('im Kloster.'))
    const c=K.climate(g),p=g.peaceLeft()
    const text=[p>0?K.t('Frieden')+' '+K.fmt(Math.ceil(p)):'',g.settings.frontier&&K.forecast(g).mode!=='clear'?K.climates[K.forecast(g).mode]:'',c.seasonName,g.settings.dayCycle?K.phrase('{0} Uhr',String(Math.floor(c.hour)).padStart(2,'0')):''].filter(Boolean).join(' · ')
    const strip=$('daylight')
    strip.hidden=!text
    if(strip.textContent!==text)strip.textContent=text
  }
  const diamond=(c,x,y,r,fill)=>{
    c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r*.88,y);c.lineTo(x,y+r);c.lineTo(x-r*.88,y);c.closePath()
    c.fillStyle=fill;c.fill();c.stroke()
  }
  Object.assign(K.View.prototype,{
    markVisible(p){
      const active=this.followRelic?.id===p.id&&this.followRelic.until>this.time
      return active||p.state==='ground'||p.state==='memory'||(p.radius>0&&this.game.settings.victory==='relics')
    },
    relicRise(p){
      // Leave enough space for the chest even when zoomed all the way in.
      if(p.kind==='relic'||p.state==='ground'){
        const s=this.images.shrine
        return Math.max(66,58*.81*this.z*s.height/s.width+23)
      }
      return p.radius?0:66
    },
    // Markers are overlays. Use display pixels for the hit area so zoom
    // never turns a small emblem into an invisible obstacle to selection.
    markAt(point,mini=null,touch=false){
      const box=this.game.terrain.box,s=mini?mini.width/box.width:this.z,d=mini?mini.height/box.height:this.z
      let best=null,radius=mini?(touch?12:8):(touch?23:17)
      for(const r of this.game.guide()){
        if(!mini&&(!this.markVisible(r)||!['unknown','missing','memory'].includes(r.state)))continue
        const dist=Math.hypot((point.x-r.x)*s,(point.y-r.y)*d+(!mini?this.relicRise(r):0))
        if(dist<radius){best=r;radius=dist}
      }
      return best
    },
    drawRelicGuide(c,mini=false,s=1,d=1){
      const g=this.game,all=g.guide()
      if(!all.length)return
      const z=mini?1:this.z
      const pulse=this.reducedMotion.matches?.5:.5+.5*Math.sin(this.time*2.4)
      c.save()
      for(const p of all){
        if(!mini&&!this.inFrame(p,240))continue
        const active=this.followRelic?.id===p.id&&this.followRelic.until>this.time
        const isArea=p.radius>0
        if(!mini&&!this.markVisible(p))continue
        const x=p.x*s,y=p.y*d,color=p.owned?'#9eeda6':p.danger?'#ff956a':'#ffdb6e'
        c.save()
        if(isArea||active&&mini){
          const w=mini?Math.max(19,p.radius*s):p.radius
          const h=mini?Math.max(15,p.radius*d*K.ASPECT):p.radius*K.ASPECT
          c.beginPath();c.ellipse(x,y,w,h,0,0,tau)
          c.fillStyle='rgba(240,184,64,'+(mini?.2:.06)+')';c.fill()
          c.strokeStyle='#211400b5';c.lineWidth=(mini?5:3)/z;c.stroke()
          c.setLineDash([7/z,4/z]);c.strokeStyle=color;c.lineWidth=(mini?3:1.65)/z;c.stroke();c.setLineDash([])
        }
        if(!mini&&p.state==='ground'){
          const radius=(37+pulse*5)/z
          const beam=c.createLinearGradient(x,y+8,x,y-94/z)
          beam.addColorStop(0,'#ffb2171e');beam.addColorStop(.3,'#ffe0808e');beam.addColorStop(1,'#fff5b600')
          c.fillStyle=beam;c.beginPath();c.moveTo(x-radius*.37,y);c.lineTo(x-radius*.65,y-96/z);c.lineTo(x+radius*.65,y-96/z);c.lineTo(x+radius*.37,y);c.fill()
          c.strokeStyle='#ffe27c';c.lineWidth=2/z;c.beginPath();c.ellipse(x,y,radius,radius*.54,0,0,tau);c.stroke()
          spriteTop(c,this.images.shrine,x,y,58)
          if(!this.reducedMotion.matches)for(let j=0;j<8;j++){
            const a=(this.time*.38+j/8)%1,xx=x+Math.sin(j*19+a*3)*26/z
            c.globalAlpha=Math.sin(a*Math.PI);c.fillStyle='#fff7ad';c.fillRect(xx,y-(18+68*a)/z,2.6/z,3/z)
          }
          c.globalAlpha=1
        }
        // Healers and monasteries already display their own crest and
        // health bar above them. Place the pinned name below the sprite.
        const held=!mini&&['carrier','temple'].includes(p.state)
        const item=held?this.items.find(i=>i.o.relic===p.id||i.o.id===g.get(p.id)?.temple):null
        const bottom=item?Math.max(y+30/z,item.top+item.h+26/z):y+33/z
        const y0=mini?y:held?bottom:y-this.relicRise(p)/z,sz=mini?(active?18:14):(active?18:14)/z
        c.strokeStyle='#23180d';c.lineWidth=(mini?4:3)/z
        diamond(c,x,y0,sz+1/z,'#251c13')
        if(p.state==='memory')c.setLineDash([4/z,3/z])
        c.strokeStyle=color;c.lineWidth=(mini?3:1.8)/z
        diamond(c,x,y0,sz,mini&&!isArea&&p.state!=='memory'?color:'#2b241c')
        c.setLineDash([])
        c.font='bold '+(mini?18:14)/z+'px "Source Sans",sans-serif';c.textAlign='center';c.textBaseline='middle'
        c.fillStyle=mini&&!isArea&&p.state!=='memory'?'#231507':'#fff1b4';c.fillText(mini&&isArea?'?':p.n,x,y0+.6/z)
        if(!mini&&active){
          const name=p.label+' · '+p.n
          const width=c.measureText(name).width+20/z
          const tagY=y0+(held?39:-39)/z
          c.beginPath();c.roundRect(x-width*.5,tagY-12/z,width,24/z,4/z)
          c.fillStyle='#101a2aed';c.fill();c.strokeStyle=color;c.lineWidth=1/z;c.stroke()
          c.fillStyle='#fff0b3';c.fillText(name,x,tagY+.5/z)
        }
        c.restore()
      }
      c.restore()
    }
  })
  function spriteTop(c,img,x,y,w){K.sprite(c,img,x,y,w,.81)}
  Object.assign(K,{fieldTools,visitRelic,dispatchFinder,relicGoal,relicBook})
})(globalThis.KF)
