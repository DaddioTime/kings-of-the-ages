'use strict'
;((K)=>{
  const {resources,names,colors,fmt,img}=K
  const metrics=K.labels(['Bevölkerung','Siedler im Freien','Zeitalter','Gesammelt','Handelsgold',...resources.map(k=>names[k])])
  const num=v=>Math.round(v).toLocaleString(K.language?.region||'de')
  const signed=v=>(v>0?'+':'')+num(v)
  const cell=(value,cls='')=>'<td class="'+cls+'">'+value+'</td>'
  function routes(g){
    if(!g.settings.dynasty)return ''
    const rows=g.tradeReport()
    const header='<div class="ledgerHead"><h2>'+K.t('Handelsrouten')+'</h2><span>'+rows.length+(rows.length===1?' '+K.t('Strecke'):' '+K.t('Strecken'))+'</span></div>'
    if(!rows.length)return header+'<p class="tiny">'+K.t('Ein Handelskarren am Markt oder ein Handelsschiff im Hafen eröffnet die erste Route.')+'</p>'
    const total=rows.reduce((sum,r)=>sum+r.net,0)
    const format=n=>n.toLocaleString(K.language?.region||'de',{maximumFractionDigits:1})
    const duration=n=>n==null?'–':fmt(Math.round(n))
    const row=r=>{
      const to=r.owner?g.realm(r.owner-1):g.routeName(g.get(r.to))
      const cargo=resources.filter(k=>k!=='gold'&&r[k]).map(k=>format(r[k])+' '+names[k]).join(' · ')
      const roi=r.roi==null?K.t('Ohne Kaufkosten'):K.percent(format(r.roi))
      const port=g.get(r.from),kind=r.ship?K.t('Hafen'):K.t('Markt')
      const nr=port?g.list(g.me,port.type,true).indexOf(port)+1:0
      const origin=nr?'<button class="origin" data-do="tradeHome-'+r.from+'" title="'+K.t('Zum Ausgangsort der Route')+'">'+kind+' '+nr+' ↗</button>':kind+' '+K.t('verloren')
      return '<tr><th>'+img(r.ship?'merchant':'trader')+to+
        '<small>'+origin+' · '+r.moving+' '+K.t('unterwegs')+'</small></th>'+
        cell(format(r.rate)+'<small>'+num(r.gold)+' '+K.t('Gold')+'</small>')+
        cell(duration(r.average)+'<small>'+r.trips+(r.trips===1?' '+K.t('Fahrt'):' '+K.t('Fahrten'))+'</small>')+
        cell(num(r.lost)+'<small>'+format(r.cargo/100)+' '+K.t('Frachtwert')+'</small>',r.lost?'negative':'')+
        cell(format(r.income/100)+'<small>− '+format(r.expense/100)+' '+K.t('Kauf')+'</small>')+
        cell(format(r.net)+'<small>'+roi+'</small>',r.net<0?'negative':'positive')+
        '</tr>'+(cargo?'<tr><td colspan="6">'+K.t('Zusätzlich geliefert ·')+' '+cargo+'</td></tr>':'')
    }
    return header+('<div class="tableView"><table class="ledgerTable routeLedger"><thead><tr><th>'+K.t('Handelspartner')+'</th><th>'+K.t('Gold / Min.')+'</th><th>'+K.t('Ø Rundfahrt')+'</th><th>'+K.t('Verloren')+'</th><th>'+K.t('Ertrag')+'</th><th>'+K.t('Netto')+'</th></tr></thead><tbody>')+
      rows.map(row).join('')+'</tbody></table></div><p class="tiny"><b>'+K.t('Netto insgesamt ·')+' '+format(total)+(' '+K.t('Goldwert.')+'</b> '+K.t('Gold pro aktiver Spielminute, auch bei mehreren Fahrzeugen. Waren zählen zum Verkaufskurs bei Lieferung, Fahrzeugkosten zum Kurs beim Kauf auf der ersten Route. Verlorene Ladung fehlt bereits im Ertrag. Der Prozentsatz entspricht dem Nettoertrag im Verhältnis zum Kaufpreis.')+'</p>')
  }
  function scores(g){
    if(g.settings.victory==='trade'){
      const members=g.teams.filter(t=>g.result||g.allied(t.id,g.me))
      return ('<div class="ledgerHead"><h2>'+K.t('Handelssieg')+'</h2><span>'+K.t('Je Reich ·')+' ')+num(K.tradeGoal)+' '+K.t('Gold')+'</span></div>'+
        members.map(t=>'<p class="standing">'+g.realm(t.id)+'<b>'+num(t.stats.traded)+' / '+num(K.tradeGoal)+'</b></p>').join('')+
        '<p class="tiny">'+K.t('Sobald ein Reich das Ziel erreicht, gewinnt sein Bündnis. Es zählt ausschliesslich das nach Hause gebrachte Handelsgold.')+'</p>'
    }
    if(g.settings.victory!=='time')return ''
    const groups=g.teamScores().filter(row=>g.result||row.ids.includes(g.me))
    return '<div class="ledgerHead"><h2>'+K.t('Punktesieg')+'</h2><span>'+(g.result?K.t('Endstand'):K.t('Noch')+' '+fmt(K.remainingTime(g)))+'</span></div>'+
      groups.map(row=>'<p class="standing">'+row.ids.map(id=>g.realm(id)+' ('+num(K.score(g.teams[id]))+')').join(' · ')+'<b>'+num(row.points)+' '+K.t('Punkte')+'</b></p>').join('')+
      '<p class="tiny">'+K.t('Je 10 gesammelte Rohstoffe oder Handelsgold gibt es einen Punkt. Gebäude und besiegte Gegner zählen je 12, Ausbildung 5, Forschung 16, Aufstiege 90. Je 25 Heilpunkte kommt ein Punkt hinzu.')+'</p>'
  }
  function record(g){
    if(!g.settings.captains)return ''
    const info=g.outlook(),teams=g.teams.filter(t=>g.result||g.allied(t.id,g.me))
    const fields=[
      ['defeated',K.t('Besiegt')],['casualties',K.t('Gefallen')],['razed',K.t('Gebäude zerstört')],['ruins',K.t('Gebäude verloren')],
      ['replaced',K.t('Verstärkung')],...(g.sea?[['landed',K.t('Angelandet')],['convoys',K.t('Eskortierte Fähren')]]:[])
    ]
    const debt=resources.filter(k=>info.owed[k]).map(k=>'<span>'+img(k)+' '+num(info.owed[k])+'</span>').join('')
    const notes=info.goods.filter(f=>f.soon).map(f=>'<p class="tiny">'+names[f.k]+' · '+
      (f.buffer<f.secondsLeft?K.phrase('Reserve in etwa {0} erreicht.',fmt(f.buffer)):K.phrase('Noch etwa {0} bis zum Verbrauch.',fmt(f.secondsLeft)))+'</p>').join('')
    return (g.result?'':notes+(debt?'<p class="standing fieldDebt">'+K.t('Kosten für ausstehende Verstärkung')+'<b>'+debt+'</b></p>':''))+
      '<div class="ledgerHead"><h2>'+K.t('Feldbericht')+'</h2></div>'+
      '<div class="tableView"><table class="ledgerTable" id="fieldReport"><thead><tr><th>'+K.t('Spieler')+'</th>'+
      fields.map(([,name])=>'<th>'+name+'</th>').join('')+'</tr></thead><tbody>'+
      teams.map(t=>'<tr><th scope="row">'+g.realm(t.id)+'</th>'+fields.map(([k])=>cell(num(t.stats[k]||0))).join('')+'</tr>').join('')+
      '</tbody></table></div>'+ (g.result?teams.filter(t=>!g.humans.includes(t.id)).map(t=>'<p class="tiny">'+g.realm(t.id)+' · '+
      K.captainName(t.ai.persona)+' · '+K.phrase('Feldzüge erfolgreich {0} · gescheitert {1} · neue Wege {2}',t.stats.successful||0,t.stats.repelled||0,t.stats.rerouted||0)+'</p>').join(''):'')
  }
  function summary(g){
    const me=g.me,workers=g.people(me,'villager'),flows=g.flow(me),span=Math.floor(flows[0].seconds)
    const row=f=>{
      const chosen=workers.filter(u=>u.pref===f.k&&['gather','deliver','auto'].includes(u.job))
      return '<tr><th scope="row">'+img(f.k)+'<span>'+names[f.k]+'</span></th>'+
        cell(num(g.teams[me].resources[f.k]))+cell(chosen.length)+
        cell(span?num(f.earned):'–','in')+cell(span?num(f.spent):'–','out')+
        cell(span?signed(f.net):'–',f.net<0?'negative':f.net>0?'positive':'')+'</tr>'
    }
    return ('<div class="ledgerHead"><h2>'+K.t('Dein Haushalt')+'</h2><span>'+K.t('Spielzeit')+' ')+fmt(g.clock)+'</span></div>'+
      ('<div class="tableView"><table class="ledgerTable stockLedger"><thead><tr><th>'+K.t('Vorräte')+'</th><th>'+K.t('Bestand')+'</th><th>'+K.t('Siedler',true)+'</th><th>'+K.t('Ein / Min.')+'</th><th>'+K.t('Aus / Min.')+'</th><th>'+K.t('Saldo / Min.')+'</th></tr></thead>')+
      '<tbody>'+flows.map(row).join('')+'</tbody></table></div>'+
      '<p class="tiny">'+(span?(span===60?K.t('Letzte Spielminute'):K.t('Auf eine Spielminute hochgerechnet aus')+' '+span+' '+K.t('Sekunden'))+K.t(', einschliesslich Handel, Lieferungen und Erstattungen.'):K.t('Mit dem ersten Befehl beginnt die Aufzeichnung. Die Bilanz bezieht sich auf eine Spielminute.'))+'</p>'+record(g)+scores(g)+routes(g)
  }
  function markup(app){
    const g=app.game
    if(!g.valley)return '<p>'+K.t('Für diese Partie wurde kein Zeitverlauf aufgezeichnet. Neue freie Partien zeichnen ab dem ersten Befehl auf.')+'</p>'
    return '<div class="ledger"><div id="liveStock">'+summary(g)+'</div>'+
      ('<div class="ledgerHead"><h2>'+K.t('Entwicklung')+'</h2><select id="measure" aria-label="'+K.t('Kennzahl im Verlauf')+'">')+metrics.map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('')+'</select></div>'+
      '<div class="timelineChart"><svg role="img" aria-label="'+K.t('Verlauf der Partie')+'" viewBox="0 0 720 205" id="chart"></svg><output id="tickInfo"></output></div>'+
      '<input type="range" id="inspectYear" min="0" step="1" aria-label="'+K.t('Zeitpunkt im Verlauf')+'">'+
      '<div id="legend"></div><p class="tiny">'+(g.result?K.t('Die Kurven zeigen alle Reiche.'):K.t('Während der Partie siehst du nur dein Reich und deine Verbündeten. Nach Spielende kannst du alle Reiche vergleichen.'))+
      ' '+K.t('Verschiebe den Regler oder tippe auf die Kurve.')+'</p></div>'
  }
  const spacing=n=>{
    const unit=Math.pow(10,Math.floor(Math.log10(Math.max(1,n/4))))
    return ([1,2,2.5,5,10].find(v=>unit*v>=n/4)||10)*unit
  }
  function bind(app){
    const g=app.game,v=g.valley
    if(!v)return
    const chart=K.$('chart'),legend=K.$('legend'),text=K.$('tickInfo'),slider=K.$('inspectYear'),select=K.$('measure')
    // Redraw the curves without replacing the controls. Keep a selected
    // historical sample while the live edge moves in a network session.
    const pin=slider.dataset.time!=null&&+slider.value<+slider.max?Number(slider.dataset.time):null
    const series=v.history.filter(row=>row[0]<g.clock).concat([g.historyPoint()])
    const replays=series.length-1
    const teams=g.teams.filter(t=>g.result||g.allied(t.id,g.me))
    const end=Math.max(30,g.clock),x=t=>56+t*641/end
    let col=0,top=1,y=n=>173-154*n/top
    const value=(p,id)=>p[id*9+1+col]
    const pickTime=time=>series.reduce((best,row,i)=>Math.abs(row[0]-time)<Math.abs(series[best][0]-time)?i:best,0)
    slider.max=String(replays);slider.value=String(pin==null?replays:pickTime(pin));slider.disabled=!replays
    function inspect(i){
      const p=series[i],h=x(p[0])
      slider.value=i;slider.dataset.time=p[0]
      text.textContent=fmt(p[0])
      const cursor=chart.querySelector('.cursorLine')
      cursor.setAttribute('x1',h);cursor.setAttribute('x2',h)
      for(const t of teams){
        const q=chart.querySelector('[data-spot="'+t.id+'"]')
        q.setAttribute('cx',h);q.setAttribute('cy',y(value(p,t.id)))
      }
      legend.innerHTML=teams.map(t=>{
        const v=value(p,t.id),mine=t.id===g.me
        return '<span><i style="background:'+colors[t.id]+'"></i>'+g.realm(t.id)+(mine?' '+K.t('· Du'):'')+' <b>'+(col===2?K.roman[v]:num(v))+'</b></span>'
      }).join('')
    }
    function draw(){
      col=+select.value
      const peak=Math.max(1,...teams.map(t=>Math.max(...series.map(p=>value(p,t.id)))))
      const interval=col===2?1:Math.max(1,spacing(peak))
      top=col===2?g.maxAge:Math.max(4,Math.ceil(peak/interval)*interval)
      let html=''
      for(let v=0;v<=top;v+=interval){
        const py=y(v)
        html+='<path d="M56 '+py+'H697" stroke="#506373" stroke-width=".75"/><text x="46" y="'+(py+4)+'" text-anchor="end">'+num(v)+'</text>'
      }
      for(let i=0;i<=4;i++){
        const u=i*end/4
        html+='<text x="'+x(u)+'" y="196" text-anchor="middle">'+fmt(Math.floor(u))+'</text>'
      }
      for(const t of [...teams].reverse()){
        const line=series.map((p,i)=>(i?(col===2?'H':'L'):'M')+x(p[0]).toFixed(1)+(i&&col===2?'V':' ')+y(value(p,t.id)).toFixed(2)).join(' ')
        if(teams.length===1)html+='<path d="'+line+' L'+x(g.clock)+' 173 H56Z" fill="'+colors[t.id]+'" opacity=".14"/>'
        html+='<path d="'+line+'" fill="none" stroke="'+colors[t.id]+'" stroke-width="'+(t.id===g.me?3.4:2.2)+'" stroke-linecap="round" stroke-linejoin="round"/>'
      }
      chart.innerHTML=html+'<line class="cursorLine" y1="12" y2="173" stroke="#efdab0" stroke-width="1.3" stroke-dasharray="4 4"/>'+
        teams.map(t=>'<circle r="4.8" fill="'+colors[t.id]+'" stroke="#fff0cd" stroke-width="1.5" data-spot="'+t.id+'"/>').join('')
      chart.setAttribute('aria-label',metrics[col]+' '+K.t('von 0 bis')+' '+num(top))
      inspect(+slider.value)
    }
    const pick=e=>{
      const box=chart.getBoundingClientRect(),time=K.clamp(((e.clientX-box.left)*720/box.width-56)/641,0,1)*end
      inspect(pickTime(time))
    }
    chart.onpointerdown=e=>{chart.setPointerCapture(e.pointerId);pick(e)}
    chart.onpointermove=e=>{if(e.pointerType==='mouse'||e.buttons)pick(e)}
    slider.oninput=()=>inspect(+slider.value)
    select.onchange=draw
    draw()
  }
  function refresh(app){
    const el=K.$('liveStock')
    if(!el||!app.game.valley)return
    const left=Array.from(el.querySelectorAll('.tableView'),item=>item.scrollLeft)
    el.innerHTML=summary(app.game)
    el.querySelectorAll('.tableView').forEach((item,i)=>item.scrollLeft=left[i]||0)
    bind(app)
  }
  K.ledger={markup,bind,refresh}
})(globalThis.KF)
