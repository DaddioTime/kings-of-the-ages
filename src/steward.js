'use strict'
;((K)=>{
  const {img,$,names,fmt,buildings:B,nearest,storage}=K
  const button=(id,label,primary=false)=>'<button class="btn'+(primary?' primary':'')+'" data-do="'+id+'">'+label+'</button>'
  const short=(g,id,p)=>B[p.type].name+' · '+K.costText(g.buildSpec(id,p.type).cost)
  // Only own units, known workplaces and observed cash flows. No hidden
  // resource queries and no automatic reassignment of active villagers.
  function advice(g){
    if(!g.settings.dynasty)return []
    const id=g.me,t=g.teams[id],rows=[],workers=g.people(id,'villager')
    if(t.out)return []
    const add=(image,title,desc,action,label,point,hot=false)=>rows.push({image,title,desc,action,label,point,hot})
    const f=g.forecast()
    if(f.level>0){
      add('house',f.hint,(f.held?(f.held===1?K.t('1 Platz reserviert.'):K.phrase('{0} Plätze reserviert.',f.held))+' ':'')+
        (f.pending?K.phrase('Noch {0} Plätze im Bau.',f.pending)+' ':'')+f.suggestion+'.',
        f.expand?'advice-focus-'+f.expand:'advice-build-house',f.expand?K.t('Zum Ausbau'):K.t('Haus setzen'),g.get(f.expand)||g.home(),true)
    }
    if(g.settings.captains){
      const info=g.outlook(id)
      if(info.homes>0&&!f.level){
        const limit=g.cap(id)+g.pendingHousing(id)>=g.limit
        add('house',K.t('Verstärkung braucht Platz'),K.phrase('Für die Sollstärke fehlen {0} Plätze.',info.homes),
          limit?'muster':'advice-build-house',limit?K.t('Soll anpassen'):K.t('Haus setzen'),g.home(),true)
      }
      if(info.missing.length){
        const type=info.missing[0],site=g.list(id,type).find(b=>!b.done)
        add(g.art(type,id),K.t('Verstärkung wartet'),K.phrase('Für die Ausbildung fehlt ein fertiges Gebäude · {0}',B[type].name),
          site?'advice-focus-'+site.id:'advice-place-'+type,site?K.t('Baustelle zeigen'):K.phrase('{0} planen',B[type].name),site||g.home(),true)
      }
      if(info.locked.length){
        const row=info.locked[0]
        add('crown',K.t('Verstärkung wartet'),g.level(row.type,id).name+' · '+K.ages[row.age].name,'muster',K.t('Soll anpassen'),null)
      }
      for(const row of info.goods){
        const {k,soon,buffer,secondsLeft,spent,earned}=row
        const due=info.unpaid.find(x=>x.k===k)
        if(due){
          add(k,K.t('Verstärkung wartet')+' · '+names[k],
            K.phrase('{1} braucht noch {0} über die Reserve hinaus.',due.more,g.level(due.type,id).name),
            'muster',K.t('Reserve prüfen'),null,true)
        }else if(soon){
          const hold=buffer<secondsLeft,s=hold?buffer:secondsLeft
          const when=hold?K.phrase('Reserve in etwa {0} erreicht.',fmt(s)):s?K.phrase('Noch etwa {0} bis zum Verbrauch.',fmt(s)):K.t('Der Vorrat ist aufgebraucht.')
          add(k,names[k]+' '+K.t('wird knapp'),when+' '+K.phrase('Pro Minute kommen {0} dazu und {1} gehen ab.',earned,spent),
            'advice-find-'+k,K.t('Quelle zeigen'),null,true)
        }
      }
    }
    const active=t.layout?.items
    if(active?.length){
      const p=g.sortPlans(t.layout)[0],blocked=g.lotStatus(id,p)
      const available=workers.some(u=>u.job==='idle'&&(!t.layout.crew.length||t.layout.crew.includes(u.id)))
      add('hammer',active.length+' '+K.t('Grundstücke im Bauplan'),!t.layout.active?K.t('Die Ausführung ist angehalten.'):blocked?
        B[p.type].name+' · '+blocked:available?K.t('Der nächste freie Siedler übernimmt den Bau.'):K.t('Der Plan wartet auf freie Siedler.'),'plans',K.t('Plan ansehen'),p)
    }
    const idle=workers.filter(u=>u.job==='idle')
    if(idle.length)add('villager0',idle.length+(idle.length===1?' '+K.t('freier Siedler'):' '+K.t('freie Siedler')),K.t('Weise ihnen eine Aufgabe zu oder teile sie für einen Bauplan ein.'),
      'advice-idle',K.t('Auswählen'),idle[0])
    const halls=g.list(id,'hall',true).filter(b=>!b.queue.length)
    if(halls.length&&f.free>0&&!g.canQueue(halls[0],'villager'))add('hall',halls.length===1?K.t('Das Dorfzentrum steht still'):halls.length+' '+K.t('freie Dorfzentren'),
      K.t('Für weitere Siedler sind Nahrung und Wohnraum vorhanden.'),'advice-focus-'+halls[0].id,K.t('Zum Zentrum'),halls[0])
    const routes={}
    for(const u of workers){
      if(!['gather','deliver'].includes(u.job)||!u.pref)continue
      const node=g.get(u.target)
      if(!node||!g.source(node,id)||!g.visible(node,id))continue
      const store=nearest(g.structures,node,b=>g.accepts(b,u.pref,id)),span=store?Math.max(0,K.edge(store,node)):Infinity
      if(span<253)continue
      const key=u.pref
      if(!routes[key]||routes[key].span<span)routes[key]={node,store,span}
    }
    for(const [res,v] of Object.entries(routes)){
      const type=res==='wood'?'lumber':res==='food'?'mill':'mine'
      add(type,names[res]+' · '+(v.store?K.t('Langer Arbeitsweg'):K.t('Lager fehlt')),
        (v.store?K.t('Mindestens')+' '+Math.round(v.span)+' '+K.t('Schritte bis zum Lager.')+' ':'')+K.t('Ein Bau direkt beim Vorkommen spart Wege.'),
        'advice-near-'+type+'-'+v.node.id,K.phrase('{0} planen',B[type].name),v.node)
    }
    if(!g.settings.captains)for(const f of g.flow(id))if(f.seconds>=18&&f.net<0&&t.resources[f.k]/-f.net<1.25){
      const s=Math.ceil(60*t.resources[f.k]/-f.net)
      add(f.k,names[f.k]+' '+K.t('wird knapp'),s?K.t('Bei gleichem Verbrauch reicht der Vorrat noch etwa')+' '+fmt(s)+' '+K.t('Spielzeit.'):K.t('Der Vorrat ist aufgebraucht.'),
        'advice-find-'+f.k,K.t('Quelle zeigen'),null,true)
    }
    if(!rows.length)add('flag',K.t('Die Versorgung ist stabil'),K.t('Im Moment ist kein Engpass erkennbar. Im Bericht siehst du die Entwicklung deines Reichs.'),'ledger',K.t('Bericht öffnen'))
    return rows
  }
  const planningCrew=app=>app.chosen().filter(u=>u.type==='villager'&&!u.inside&&
    (u.job==='idle'||app.game.settings.edition>=101&&!app.game.tending(u)&&['auto','gather','deliver','build'].includes(u.job)))
  function kept(){
    try{
      const raw=JSON.parse(storage.get('quarters')||'[]')
      return Array.isArray(raw)?raw.filter(K.validQuarter).slice(0,6):[]
    }catch{return []}
  }
  function quartersHtml(app,layout){
    const g=app.game,id=g.me,bank=K.quarterSets(g,id),saved=kept()
    const labels=[K.t('Wohnviertel'),K.t('Mühlenhof'),K.t('Heerlager'),K.t('Grenztor'),K.t('Handelshof')]
    const block=(key,name,items,index)=>'<div class="lotTemplate">'+
      '<button data-do="plan-district-'+key+'" class="planCell">'+img(g.art(items[0].type,id))+
      '<span>'+name+'</span><small>'+K.costText(K.layoutCost(g,id,items))+'</small></button>'+
      (index!=null?'<button class="removeQuarter" aria-label="'+K.t('Entfernen')+' · '+name+'" data-do="plan-forget-'+index+'">×</button>':'')+'</div>'
    return '<div class="planGrid planQuarters">'+K.districtTypes.map((key,i)=>block(key,labels[i],bank[key])).join('')+
      saved.map((lots,i)=>block(i,K.phrase('Eigener Plan {0}',i+1),lots,i)).join('')+'</div>'+
      '<div class="row planControl">'+(layout.items.length&&saved.length<6?button('plan-keep',K.t('Entwurf lokal sichern')):'')+
      '<span class="tiny">'+K.t('R dreht das Viertel. Belegte Plätze werden nur mit deiner Zustimmung ausgelassen.')+'</span></div>'
  }
  function rebuilding(app){
    const g=app.game,t=g.teams[g.me],lost=t.ruinedLots||[]
    if(!lost.length)return ''
    const seen=new Set(),sections=[]
    for(const p of lost){
      if(seen.has(p.lost)||p.until<=g.tick)continue
      const q=g.rebuildQuote(t.id,p.lost)
      for(const lot of q.nearby)seen.add(lot.lost)
      const price=K.costText(q.cost),selected=app.restorePlan?.target===p.lost&&app.restorePlan.serial===g.districtSerial(q)
      const message=q.error||g.paying(t.id,q.cost)
      sections.push('<section>'+img(g.art(p.type,t.id))+'<div><strong>'+K.t('Wiederaufbau')+' · '+q.tiles.length+' / '+q.nearby.length+'</strong>'+
        '<span>'+price+(q.skipped.length?' · '+q.skipped.length+' '+K.t('belegt'):'')+
        (message?' · '+message:'')+' · '+K.fmt(Math.ceil((p.until-g.tick)*K.STEP))+'</span></div>'+
        button('plan-site-'+p.lost,K.t('Auf der Karte'))+
        (message?'':button('plan-restore-'+p.lost,selected?K.t('Kosten bestätigen'):K.t('Wiederaufbau prüfen'),selected))+'</section>')
    }
    return sections.length?'<div class="adviceList recoverLots">'+sections.join('')+'</div>':''
  }
  function priorities(app,layout,budget){
    const g=app.game,id=g.me,priority=layout.priority||'order'
    const amount=k=>'<span>'+img(g.art(k,id))+B[k].name+' <b>'+(budget.ready[k]||0)+' / '+((budget.ready[k]||0)+(budget.waiting[k]||0))+'</b></span>'
    const status=['house','farm'].filter(k=>budget.ready[k]||budget.waiting[k])
    return '<div class="row planControl priority"><strong>'+K.t('Vorrang')+'</strong>'+
      button('plan-priority-order',K.t('Reihenfolge'),priority==='order')+
      button('plan-priority-house',K.t('Häuser'),priority==='house')+
      button('plan-priority-farm',K.t('Äcker'),priority==='farm')+
      (status.length?'<div class="enough"><span>'+K.t('Finanzierbar')+'</span>'+status.map(amount).join('')+'</div>':'')+'</div>'
  }
  const layoutHtml=app=>{
    const g=app.game,id=g.me,layout=g.teams[id].layout||{items:[]},crew=planningCrew(app),modern=g.settings.edition>=101
    const choices=K.layoutTypes(g,id).filter(k=>(k!=='dock'||g.sea)&&!g.restricted(id,k))
    const cells=choices.map(type=>{
      const s=g.buildSpec(id,type)
      return '<button data-do="plan-pick-'+type+'" class="planCell">'+img(g.art(type,id))+'<span>'+s.name+'</span><small>'+K.roman[s.age||1]+' · '+K.costText(s.cost)+'</small></button>'
    }).join('')
    const n=layout.items.length,library=app.planLibrary==='district'?'district':n&&app.planLibrary!=='build'?'queue':'build'
    const budget=modern?g.plannedBudget(id):null
    const total=budget?.cost||K.layoutCost(g,id,layout.items)
    const missing=K.resources.filter(k=>total[k]>g.teams[id].resources[k]).map(k=>Math.ceil(total[k]-g.teams[id].resources[k])+' '+names[k])
    const list=n&&(!modern||library==='queue')?'<div class="planQueue">'+g.sortPlans(layout).map((p,i)=>{
      const msg=g.lotStatus(id,p)||(budget?.unfunded.has(p.lot)?K.t('Wartet auf Rohstoffe'):'')
      return '<div'+(msg?' class="unavailable"':'')+'><button data-do="plan-focus-'+p.lot+'">'+img(g.art(p.type,id))+'<span>'+(i+1)+'. '+short(g,id,p)+'<small>'+(msg||K.t('Bau möglich'))+'</small></span></button>'+
        (g.settings.marches?'<button class="moveLot" data-do="plan-move-'+p.lot+'" aria-label="'+K.t('Grundstück')+' '+(i+1)+' verschieben">'+K.t('Verschieben')+'</button>':'')+
        '<button data-do="plan-erase-'+p.lot+'" aria-label="'+K.t('Grundstück')+' '+(i+1)+' entfernen">×</button></div>'
    }).join('')+'</div>':''
    return (modern?rebuilding(app)+priorities(app,layout,budget):'<p class="tiny center">'+K.t('Ziehe Wohnhäuser, Äcker und Wege über mehrere Felder. Die blauen Entwürfe reservieren keine Rohstoffe. Beim Bau überspringen freie Siedler vorerst fehlende Voraussetzungen.')+'</p>')+
      '<div class="planTotals"><b>'+n+' '+K.t('/ 120 Grundstücke')+'</b><span>'+(n?K.costText(total):K.t('Wähle unten ein Gebäude.'))+'</span></div>'+
      (missing.length?'<p class="tiny center lack">'+K.t('Für den ganzen Bauplan fehlen noch')+' '+missing.join(' · ')+'.</p>':'')+
      (n?'<div class="row planControl">'+(layout.active?button('plan-stop',K.t('Bau anhalten'),true):
        button('plan-work',crew.length?modern?K.phrase('Bauteam starten · {0}',crew.length):crew.length===1?K.t('Mit einem freien Siedler starten'):K.phrase('Mit {0} freien Siedlern starten',crew.length):K.t('Mit freien Siedlern bauen'),true))+
        button('plan-undo',K.t('Letzten Zug entfernen'))+button('plan-rubber',K.t('Radieren'))+
        (app.eraseAll?button('plan-clear',K.t('Alle Entwürfe löschen?'),true):button('plan-confirm',K.t('Plan leeren')))+'</div>'+
        (layout.active?'<p class="tiny center">'+K.t('Bau läuft ·')+' '+(layout.crew.length?layout.crew.length===1?K.t('Mit einem ausgewählten Siedler'):K.phrase('Mit {0} ausgewählten Siedlern',layout.crew.length):K.t('Freie Siedler helfen mit'))+'</p>':''):'')+
      (g.settings.marches&&n?'<p class="tiny center">'+K.t('Ziehe die blaue Grundfläche auf der Karte an den neuen Platz. Die Reihenfolge bleibt erhalten.')+'</p>':'')+
      (modern?'<div class="row planControl library">'+(n?button('plan-library-queue',K.t('Baufolge')+' · '+n,library==='queue'):'')+
        button('plan-library-build',K.t('Gebäude'),library==='build')+button('plan-library-district',K.t('Viertel'),library==='district')+'</div>':'')+
      (modern&&library==='district'?quartersHtml(app,layout):modern&&library==='queue'?'':'<div class="planGrid">'+cells+'</div>')+list
  }
  const render=(app,page)=>{
    const editing=page==='plans',a=storage.get('adviser')!=='off'
    const tabs='<div class="tabs">'+button('advice',K.t('Beratung'),!editing)+button('plans',K.t('Stadtplanung'),editing)+button('ledger',K.t('Wirtschaft'))+'</div>'
    return tabs+(editing?layoutHtml(app):'<div class="adviceList">'+advice(app.game).map(r=>
      '<section>'+img(r.image)+'<div><strong>'+r.title+'</strong><span>'+r.desc+'</span></div>'+button(r.action,r.label,r.hot)+'</section>').join('')+
      '</div><div class="row">'+(app.game.settings.edition>=101?button('advice-auto',K.t('Freie Siedler einteilen')+' · '+(app.game.teams[app.game.me].autoAssign?K.t('An'):K.t('Aus'))):'')+button('advice-switch',K.t('Hinweise im Spiel ·')+' '+(a?K.t('An'):K.t('Aus')))+'</div>')+
      (app.planNote?'<p class="tiny center" role="status">'+K.escapeText(app.planNote)+'</p>':'')+'<div class="row">'+button('resume',K.t('Weiterspielen'))+'</div>'
  }
  function command(app,cmd){
    const g=app.game,hud=app.hud,t=g.teams[g.me]
    if(!g.settings.dynasty||app.net?.watch)return
    const [kind,action,arg,obj]=cmd.split('-')
    app.planNote=''
    if(action!=='restore')app.restorePlan=null
    if(action==='auto'){
      const r=app.issue('autoAssign',{choice:t.autoAssign?0:1})
      app.planNote=r.error||K.t('Freie Siedler sammeln zuerst, was für Bau und Verstärkung fehlt.')
      return hud.show('advice')
    }
    if(!action){app.cancel();app.eraseAll=false;return hud.show(kind)}
    if(kind==='plan'){
      const crew=planningCrew(app).map(u=>u.id)
      if(action==='library'){app.planLibrary=arg;return hud.show('plans')}
      if(action==='keep'||action==='forget'){
        const saved=kept()
        if(action==='keep'){
          const items=K.savedQuarter(t.layout?.items)
          if(!K.validQuarter(items)||saved.length>=6)app.planNote=K.t('Ungültiger Entwurf.')
          else saved.push(items)
        }else if(saved[+arg])saved.splice(+arg,1)
        if(!storage.set('quarters',JSON.stringify(saved)))app.planNote=K.t('Speichern nicht möglich.')
        return hud.show('plans')
      }
      if(action==='site'){
        const p=t.ruinedLots?.find(l=>l.lost===+arg)
        if(p){hud.close();app.view.focus(p);app.pointFx(p)}
        return
      }
      if(action==='restore'){
        const q=g.rebuildQuote(t.id,+arg),serial=g.districtSerial(q)
        if(q.error)app.planNote=q.error
        else if(app.restorePlan?.serial!==serial||app.restorePlan.target!==+arg){
          app.restorePlan={target:+arg,serial}
          app.planNote=K.t('Nur die angezeigten freien Plätze werden zum normalen Preis bebaut.')
        }else{
          app.restorePlan=null
          const result=app.issue('restoreDistrict',{target:+arg,serial,ids:crew})
          if(!result.error){hud.close();app.view.focus(q.at);app.pointFx(q.at);return}
          app.planNote=result.error
        }
        return hud.show('plans')
      }
      if(action==='district'){
        const lots=K.quarterSets(g,t.id)[arg]||kept()[+arg]
        if(!K.validQuarter(lots))return
        app.cancel();hud.close();app.view.quarter={lots,turn:0}
        app.modeFor('quarter')
        return
      }
      if(action==='pick'||action==='rubber'){
        app.cancel();hud.close()
        if(action==='pick'){app.view.sketching=true;app.modeFor('place',arg)}
        else app.modeFor('erasePlan')
        return
      }
      if(action==='move'){
        const p=t.layout?.items.find(o=>o.lot===+arg)
        if(!p)return hud.show('plans')
        app.cancel();hud.close();app.view.focus(p)
        app.view.movingLot=p.lot;app.modeFor('movePlan');return
      }
      if(action==='focus'){
        const p=t.layout.items.find(o=>o.lot===+arg)
        hud.close();if(p){app.view.focus(p);app.pointFx(p)}return
      }
      let r
      if(action==='priority')r=app.issue('planPriority',{type:arg})
      if(action==='work'||action==='stop')r=app.issue('planWork',{choice:+(action==='work'),ids:crew})
      if(action==='erase')r=app.issue('erasePlan',{target:+arg})
      if(action==='undo')r=app.issue('erasePlan',{type:'last'})
      if(action==='clear'&&app.eraseAll)r=app.issue('erasePlan',{type:'all'})
      app.eraseAll=action==='confirm'
      app.planNote=r?.error||''
      if(action==='work'&&!r.error){hud.close();return}
      return hud.show('plans')
    }
    if(action==='switch'){
      storage.set('adviser',storage.get('adviser')==='off'?'on':'off')
      app.adviceEnabled=storage.get('adviser')!=='off'
      return hud.show('advice')
    }
    hud.close()
    if(action==='focus'){
      const u=g.get(+arg)
      if(u&&u.team===g.me)app.select(u,{focus:true})
    }
    if(action==='idle'){
      const idle=g.people(g.me,'villager').filter(u=>u.job==='idle')
      if(idle.length)app.select(idle,{focus:true})
    }
    if(action==='place'&&B[arg]){app.view.sketching=true;app.modeFor('place',arg)}
    if(action==='find')app.resource(arg)
    if(action==='build')app.execute('firstHouse')
    if(action==='near'){
      const p=g.get(+obj)
      if(p&&g.visible(p,g.me)){app.view.focus(p);app.view.sketching=true;app.modeFor('place',arg)}
    }
  }
  function pulse(hud){
    const a=hud.app,g=hud.game,btn=$('planItem')
    btn.hidden=!g.settings.dynasty||a.net?.watch||a.playback||!!g.result
    if(btn.hidden)return
    const state=hud.steward
    if(state?.game!==g)hud.steward={game:g,time:-20,lastShown:-50,level:0}
    const s=hud.steward
    const active=g.teams[g.me].layout?.items.length||0
    btn.classList.toggle('hasLots',!!active)
    if(s.time>g.clock-1.5)return
    const t=g.teams[g.me],last=t.ruinedLots?.at(-1)
    if(!hud.page&&last&&last.lost!==s.loss&&g.clock>=(s.nextLoss||0)){
      s.loss=last.lost;s.nextLoss=g.clock+20
      hud.suggest('plans',g.art(last.type,g.me),K.t('Wiederaufbau prüfen'),K.t('Freie Plätze und Kosten anzeigen'),10000)
    }
    if(!hud.page&&g.settings.edition>=101&&g.clock>=(s.nextWay||0)){
      const stuck=a.chosen().find(u=>!u.guardPost&&u.lastAction?.point&&u.lastAction.until>g.clock)
      if(stuck&&s.blockedUntil!==stuck.lastAction.until){
        s.blockedUntil=stuck.lastAction.until;s.nextWay=g.clock+12
        hud.suggest('field-route','flag',K.t('Weg blockiert'),K.t('Umweg anzeigen'),10000)
      }
    }
    s.time=g.clock
    const f=g.forecast()
    $('r-people').parentElement.classList.toggle('nearLimit',f.level>0)
    a.adviceEnabled??=storage.get('adviser')!=='off'
    const forecast=g.settings.captains&&a.adviceEnabled&&g.started?g.outlook():null
    const issues=forecast?[...forecast.missing,...forecast.unpaid.map(x=>x.k),...forecast.goods.filter(x=>x.soon).map(x=>x.k),
      ...(forecast.homes?['house']:[])].join(','):''
    btn.classList.toggle('alertHousing',!!(f.level||issues)&&a.adviceEnabled)
    if(a.adviceEnabled&&g.started&&!hud.page){
      const urgent=(f.level>s.level||issues&&issues!==s.lastIssues)&&g.clock-s.lastShown>=12
      const routine=g.clock>=40&&g.clock-s.lastShown>=75
      if(urgent||routine){
        s.lastIssues=issues
        const rows=advice(g)
        const r=rows.find(row=>row.hot&&row.title!==s.previous)||rows.find(row=>row.title!==s.previous&&row.action!=='ledger'&&row.action!=='plans')
        if(r){
          hud.suggest('advice',r.image,r.title,r.label+' '+K.t('· Beratung'))
          s.previous=r.title;s.lastShown=g.clock
        }
      }
      if(!issues)s.lastIssues=''
      s.level=f.level
    }
  }
  K.steward={command,render,pulse,advice}
})(globalThis.KF)
