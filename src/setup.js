'use strict'
;((K)=>{
  const {nations,modes,colors,colorNames,victoryRules}=K
  // Ordered numeric choices must keep 1× and 2× between their neighbours.
  // Object entries would move integer keys before all fractional speeds.
  const optionTags=(values,selected)=>Array.from(values instanceof Map?values:Object.entries(values),
    ([id,title])=>'<option value="'+id+'"'+(String(id)===String(selected)?' selected':'')+'>'+title+'</option>').join('')
  const select=(key,name,values,selected,extra='')=>'<label class="pref">'+name+'<select data-pref="'+key+'" '+extra+'>'+
    optionTags(values,selected)+'</select></label>'
  const labels=items=>Object.fromEntries(Object.entries(items).map(([k,v])=>[k,v.name]))
  function pathFields(opts){
    const n=opts.startAge||1
    if(n<2)return ''
    return '<div class="prefRow">'+Array.from({length:n-1},(_,k)=>{
      const i=k+2,choices=K.pathsByAge[i]
      return select('advances-'+i,K.roman[i]+' · '+K.ages[i].name,labels(choices),opts.advances?.[i]||0)
    }).join('')+'</div><p class="tiny">'+K.t('Alle Reiche starten mit diesen dauerhaften Vorteilen. Die gewählten Vorräte gelten ohne einmalige Aufstiegsprämien.')+'</p>'
  }
  const sizes=K.sizes
  const openings=K.labels({5:'5 · Klassisch',15:'15 · Geräumig',25:'25 · Grosszügig'})
  const rates=()=>new Map(K.speeds.map(x=>[x,K.speedLabel(x)+({.15:(' '+K.t('· Zeitlupe')),.25:(' '+K.t('· Sehr ruhig')),.3:(' '+K.t('· Bedächtig')),.4:(' '+K.t('· Ruhig')),.5:(' '+K.t('· Gemächlich')),.75:(' '+K.t('· Zügig')),1:(' '+K.t('· Schnell')),1.5:(' '+K.t('· Sehr schnell')),2:(' '+K.t('· Doppelt'))}[x]||'')]))
  function projectedPeace(options){
    const n=options.peace||0
    if(options.autoPace)return K.t('Tempo je Zeitalter · F4 gilt bis zum nächsten Aufstieg.')
    if(!n)return K.t('Angriffe sind ab dem ersten Befehl möglich.')
    const pace=options.pace??K.normalSpeed
    return K.phrase('Bei {0} sind das rund {1} Minuten Frieden in Echtzeit.',K.speedLabel(pace),
      (n/pace).toLocaleString(K.language.region,{maximumFractionDigits:1}))
  }
  // The full objective, including all exceptions, stays in the review.
  const briefGoal=v=>({
    relics:K.t('Haltet alle Reliquien im Team oder erobert die Gegner.'),
    wonder:K.t('Schützt den Sternenpalast oder erobert die Gegner.'),
    regicide:K.t('Das letzte Bündnis mit einem lebenden König gewinnt.'),
    standard:K.t('Eroberung, alle Reliquien oder der Sternenpalast führen zum Sieg.'),
    ruins:K.t('Haltet gemeinsam alle drei Ruinen fünf Minuten lang.'),
    hill:K.t('Haltet den Sonnenhügel zwei Minuten ohne Gegner im Kreis.'),
    single:K.t('Haltet die einzige Reliquie in einem eurer Klöster.'),
    defend:K.t('Blau und seine Verbündeten verteidigen den Palast gegen alle anderen.'),
    time:K.t('Nach dem Frieden läuft die Zeit. Das Team mit den meisten Punkten gewinnt.'),
    trade:K.t('Bringe zuerst 3’000 Gold per Handelskarren oder Schiff nach Hause.'),
    conquest:K.t('Besiege alle gegnerischen Einheiten und Produktionsgebäude.')
  })[v]||victoryRules[v].desc
  const duration=()=>Object.fromEntries(K.periods.map(v=>[v,v+' '+K.t('Spielminuten')]))
  const relicLabels=K.labels({off:'Aus',gold:'Als Goldquelle',victory:'Als Siegbedingung'})
  const tabs=K.labels({match:'Partie',players:'Völker &amp; Teams',advanced:'Details'})
  const optionsFor=(id,name,values,value)=>select(id,name,labels(values),value).replace('data-pref','data-setup')
  const part=(id,body)=>'<div role="tabpanel" class="setupPane" id="setup-'+id+'" data-pane="'+id+'" '+(id==='match'?'':'hidden ')+
    (tabs[id]?'aria-labelledby="tab-'+id+'"':'aria-label="'+K.t('Partie prüfen')+'"')+'>'+body+'</div>'
  function setupNav(){
    return '<div class="setupTabs" role="tablist" aria-label="'+K.t('Partie einrichten')+'">'+Object.entries(tabs).map(([key,name])=>
      '<button type="button" role="tab" data-tab="'+key+'" id="tab-'+key+'" aria-controls="setup-'+key+'" aria-selected="'+(key==='match')+'" tabindex="'+(key==='match'?0:-1)+'">'+name+'</button>').join('')+'</div>'
  }
  const percentages=values=>Object.fromEntries(values.map(k=>[k,K.percent(k)]))
  function mainFields(opts,options,scene){
    const prominent=(key,name,icon,values)=>'<div class="keyRule">'+K.img(icon)+select(key,name,values,opts[key])+'</div>'
    const atlas=scene.solo?'<button type="button" data-browse title="'+K.t('Kartenatlas öffnen')+'">'+K.t('Atlas')+'</button>':''
    return '<div class="keyRules">'+prominent('peace',K.t('Friedenszeit'),'treaty',{0:K.t('Keine'),5:K.t('5 Min.'),10:K.t('10 Min.'),20:K.t('20 Min.'),30:K.t('30 Min.')})+
      prominent('ageCost',K.t('Aufstiegskosten'),'crown',percentages([75,100,150]))+
      prominent('abundance',K.t('Rohstoffmenge'),'wood',percentages([75,100,150,200]))+'</div>'+
      '<div class="matchNotes"><p class="peaceEstimate" data-peace>'+projectedPeace(options)+'</p>'+
      '<div class="ruleSummary"><button type="button" data-edit-rules></button></div></div>'+
      '<div class="setupColumns"><div class="previewBoard"><div class="chooseMap">'+optionsFor('map',K.t('Karte'),K.mapChoices(scene.map,true),scene.map)+atlas+'</div>'+
      ('<div class="previewFrame"><canvas id="chosenMap" width="440" height="232" role="img" aria-label="'+K.t('Kartenvorschau')+'"></canvas><span data-preview-note>'+K.t('Karte wird gezeichnet …')+'</span></div>')+
      ('<div class="chartLegend"><span>'+K.t('1 · Du')+'</span><span>'+K.t('Wald')+'</span><span>'+K.t('Gold')+'</span><span>'+K.t('Stein')+'</span><span>'+K.t('Beeren')+'</span></div>')+
      '<div class="prefRow">'+select('size',K.t('Kartengrösse'),sizes,opts.size)+
      '<label class="pref">'+K.t('Kartennummer')+'<span class="seed"><input data-pref="seed" type="number" min="0" max="4294967295" step="1" value="'+(options.seed>>>0)+('"><button type="button" data-dice title="'+K.t('Neue Kartennummer')+'" aria-label="'+K.t('Neue Kartennummer')+'">⚄</button></span></label></div>')+
      '<p class="tiny mapHint">'+K.maps[scene.map].desc+'</p></div>'+
      '<div class="gamePlan">'+optionsFor('mode',K.t('Reiche'),modes,scene.mode)+
      '<div class="prefRow">'+optionsFor('difficulty',K.t('Computergegner'),K.levels,scene.level)+select('pace',K.t('Spieltempo'),rates(),options.pace??K.normalSpeed)+'</div>'+
      '<button type="button" data-tempo hidden></button>'+
      select('victory',K.t('Siegbedingung'),{...labels(victoryRules),relics:victoryRules.relics.name+' · 3 / 5 / 7',single:victoryRules.single.name+' · 1'},opts.victory)+
      '<p data-objective class="tiny">'+briefGoal(opts.victory)+'</p>'+
      foundingPeople()+'</div></div>'+
      (scene.solo?scene.atlas:'')
  }
  function goalFields(opts){
    return '<h2>'+K.t('Sieg und Reliquien')+'</h2>'+
      select('goalChoice',K.t('Siegbedingung'),labels(victoryRules),opts.victory).replace('data-pref="goalChoice"','data-goal-choice')+
      '<p class="tiny" data-goal-copy></p><div class="goalFields">'+select('relicMode',K.t('Reliquien'),relicLabels,K.relicRule(opts))+
      select('relicTotal',K.t('Anzahl Reliquien'),{0:K.t('Nach Anzahl Reiche'),3:'3',5:'5',7:'7'},opts.relicTotal||0)+
      select('timeLimit',K.t('Spieldauer nach dem Frieden'),Object.fromEntries([15,30,45,60,90,120].map(k=>[k,k+' '+K.t('Minuten')])),opts.timeLimit)+
      select('relicTime',K.t('Reliquien halten'),duration(),opts.relicTime)+
      select('wonderTime',K.t('Weltwunder halten'),duration(),opts.wonderTime)+'</div>'+
      '<p data-relic-rule class="tiny"></p>'
  }
  function valleyFields(opts){
    const toggle=(k,title)=>select(k,title,{0:K.t('Aus'),1:K.t('An')},opts[k]?1:0)
    return '<h2>'+K.t('Landschaft und Spielregeln')+'</h2><div class="extraRules">'+toggle('dayCycle',K.t('Tag und Nacht'))+
      toggle('seasons',K.t('Jahreszeiten'))+select('weather',K.t('Wetter'),K.climates,opts.weather)+
      toggle('regrow',K.t('Wald wächst nach'))+toggle('discoveries',K.t('Ruinen und Siedlungen'))+toggle('decay',K.t('Zusätzlicher Fleischverderb'))+
      toggle('fullTree',K.t('Alle regulären Technologien'))+toggle('equalStart',K.t('Ohne Volksvorteil'))+toggle('advanced',K.t('Ausgebautes Startdorf'))+'</div>'+
      '<p class="tiny" data-opening-note></p>'
  }
  function tempoPlan(opts,maxAge){
    return '<div class="tempoChoice">'+select('autoPace',K.t('Tempowechsel'),{0:K.t('Festes Spieltempo'),1:K.t('Je Zeitalter')},+!!opts.autoPace)+
      '<div data-eras class="eraSpeeds" '+(opts.autoPace?'':'hidden')+'>'+
      (opts.eraPace||K.dynastyOptions(opts,opts.sides.length).eraPace).slice(0,maxAge).map((v,i)=>select('eraPace-'+i,K.roman[i+1],Object.fromEntries(K.speeds.map(n=>[n,K.speedLabel(n)])),v)).join('')+
      '</div></div>'
  }
  function roster(opts,sides,teams,mode){
    const people=labels(nations),headings=[K.t('Spieler'),K.t('Volk'),K.t('Bündnis'),K.t('Ertrag'),K.t('Computer')]
    const player=(i,key,values,value,heading,disabled=false)=>{
      const label=headings[heading]+' · '+colorNames[i]
      return select(key+'-'+i,'<span>'+headings[heading]+'</span>',values,value,
        'aria-label="'+label+'"'+(disabled?' disabled':''))
    }
    return '<div class="rosterTools">'+select('open',K.t('Diplomatie'),{0:K.t('Feste Teams'),1:K.t('Offene Teams und Bündnisangebote')},Number(opts.open))+
      select('hiddenNations',K.t('Völkerwahl'),{0:K.t('Freie Wahl'),1:K.t('Verdeckte Auslosung')},+!!opts.hiddenNations)+
      select('rosterMode',K.t('Reiche'),labels(modes),mode).replace('data-pref="rosterMode"','data-roster-mode')+'</div>'+
      '<div class="warn" role="alert" data-side-error '+(K.validSides(sides,sides.length)?'hidden':'')+'>'+K.t('Du brauchst mindestens zwei verschiedene Teams.')+'</div>'+
      '<div class="nationList"><div class="nationRow nationLabels" aria-hidden="true">'+headings.map(x=>'<span>'+x+'</span>').join('')+'</div>'+
      sides.map((side,i)=>{
        const id=opts.civilizations[i]>=0?opts.civilizations[i]:i%nations.length
        return '<div class="nationRow" data-nation="'+i+'"><button type="button" data-team-info="'+i+'" aria-controls="teamCard" aria-pressed="'+(i===0)+'">'+
          '<i style="background:'+colors[i]+'"></i><span>'+(i?colorNames[i]:K.t('Du'))+'</span></button>'+
          player(i,'civilizations',people,id,1,opts.hiddenNations)+player(i,'sides',teams,side,2)+
          player(i,'handicap',percentages([75,90,100,110,125,150,200]),opts.handicap?.[i]??100,3)+
          (i?player(i,'personas',{random:K.t('Überraschung'),...K.captainNames(opts.personas?.[i])},opts.personas?.[i]||'random',4):
            '<span class="localSeat">'+K.t('Du')+'</span>')+'</div>'
      }).join('')+'</div><section id="teamCard" aria-live="polite"><div class="nationPerk"></div>'+
      '<button type="button" data-perk-more aria-expanded="false" aria-controls="nationInfo">'+K.t('Details')+K.icon('next')+'</button>'+
      '<div id="nationInfo" hidden></div></section>'
  }
  function rules(fields){
    const names={goal:K.t('Sieg'),start:K.t('Start'),world:K.t('Welt')}
    return '<div class="ruleTabs" role="tablist" aria-label="'+K.t('Details')+'">'+Object.keys(fields).map(id=>
      '<button type="button" role="tab" id="rule-'+id+'" data-rule="'+id+'" aria-controls="rulePage-'+id+'">'+names[id]+'</button>'
    ).join('')+'</div>'+Object.entries(fields).map(([id,page])=>'<section role="tabpanel" class="rulePage" id="rulePage-'+id+
      '" aria-labelledby="rule-'+id+'" data-rule-page="'+id+'">'+page+'</section>').join('')
  }
  function gameOptions(options,mode,maxAge,hud=null){
    const opts=K.setupOptions({...options,maxAge},mode)
    const count=opts.sides.length
    const sides=Array.isArray(options.sides)&&options.sides.length===count?options.sides:opts.sides
    const teamLabels=Object.fromEntries(Array.from({length:8},(_,i)=>[i,K.t('Team')+' '+(i+1)]))
    const eraNames=Object.fromEntries(K.ages.slice(1,maxAge+1).map((v,i)=>[i+1,K.roman[i+1]+' · '+v.name]))
    const scene={mode,solo:!!hud,map:hud?.map||options.map,level:hud?.level||options.difficulty,atlas:hud?atlas(hud):''}
    const fog=hud?hud.fog:options.fog
    const commands='<div class="matchToggles">'+
      '<button class="btn '+(fog?'selected':'')+'" data-do="'+(hud?'fog':'net:fog')+'" aria-pressed="'+!!fog+'">'+K.icon(fog?'check':'locate')+
      '<span>'+(fog?K.t('Kriegsnebel an'):K.t('Ganze Karte sichtbar'))+'</span></button>'+
      '<button class="btn" data-do="'+(hud?'ageLimit':'net:age')+'">'+K.icon('advance')+'<span>'+K.phrase('{0} Zeitalter',maxAge)+'</span></button></div>'
    const teams=roster(opts,sides,teamLabels,mode)
    const start='<h2>'+K.t('Startbedingungen')+'</h2>'+commands+
      '<div class="extraRules">'+select('limit',K.t('Bevölkerungsgrenze'),{'50':K.t('50 pro Reich'),'80':K.t('80 pro Reich'),'120':K.t('120 pro Reich'),'200':K.t('200 pro Reich'),'300':K.t('300 pro Reich'),'500':K.t('500 · starke Geräte')},opts.limit)+
      select('startAge',K.t('Startzeitalter'),eraNames,opts.startAge)+select('stocks',K.t('Vorräte'),labels(K.opening),opts.stocks)+
      select('housing',K.t('Wohnplätze zu Beginn'),openings,opts.housing)+
      '<span class="paceSample">'+K.img('villager0')+'<span>'+K.t('Siedler ausbilden')+'<br><b data-seconds>'+seconds(options.pace??K.normalSpeed)+'</b></span></span></div>'+
      '<div class="startStock tiny">'+K.t('Pro Reich ·')+' <span data-stock>'+K.costText(K.opening[opts.stocks].resources)+'</span></div>'+
      '<div data-paths>'+pathFields(opts)+'</div><h2>'+K.t('Spieltempo')+'</h2>'+tempoPlan(opts,maxAge)
    const more=rules({goal:goalFields(opts),start,world:valleyFields(opts)})
    return setupNav()+'<div class="settings '+(hud?'matchBody':'roomSettings')+'" '+(hud?'id="matchBody" tabindex="0"':'')+
      ' data-mode="'+mode+'" data-max="'+maxAge+'" data-fog="'+!!fog+'">'+
      part('match',mainFields(opts,options,scene)+(hud?K.templates.bar(hud):''))+part('players',teams)+part('advanced',more)+part('review','')+
      (hud&&hud.game.started&&!hud.game.result?'<p class="warn">'+K.t('Beim Start ersetzt du die laufende Partie. Speichere sie vorher, wenn du später weiterspielen möchtest.')+'</p>':'')+
      '</div>'
  }
  const seconds=pace=>Math.round(K.units.villager.time/pace)+' '+K.t('Sek. in Echtzeit')
  function foundingPeople(){
    return '<div class="founder"><div class="founderArt" aria-hidden="true"></div>'+
      '<label class="pref" for="playerCulture">'+K.t('Dein Volk')+'<select id="playerCulture" aria-describedby="peopleBonus">'+
      nations.map((n,i)=>'<option value="'+i+'">'+n.name+'</option>').join('')+
      '<option value="lot" hidden>'+K.t('Auslosung')+'</option></select></label>'+
      '<div id="peopleBonus" aria-live="polite"></div></div>'
  }
  function atlas(hud){
    const subtitle={river:K.t('Vier Brücken'),plains:K.t('Freies Bauland'),highwood:K.t('Tiefe Wälder'),pass:K.t('Zwei Engpässe'),
      arena:K.t('Start hinter Mauern'),lakes:K.t('Fischerei und Handel'),islands:K.t('Landbrücken'),archipelago:K.t('Angriff per Fähre')}
    const group=id=>K.maps[id].naval?'sea':'land'
    const regions=Object.entries({all:K.t('Alle')+' '+K.landscapes.length,land:K.t('Land &amp; Fluss'),sea:K.t('Seen &amp; Inseln')}).map(([id,label])=>'<button type="button" data-atlas="'+id+'">'+label+'</button>').join('')
    const maps=Object.entries(K.mapChoices()).map(([id,v])=>'<button type="button" class="btn '+(hud.map===id?'selected':'')+'" data-do="map-'+id+'" aria-pressed="'+(hud.map===id)+'" data-region="'+group(id)+'" title="'+v.desc+'">'+
      '<canvas class="map-preview" data-map="'+id+'" width="440" height="232" aria-hidden="true"></canvas><span>'+v.name+'<small>'+subtitle[id]+'</small></span></button>').join('')
    return ('<section class="places" hidden><div class="atlasHead"><h2>'+K.t('Kartenatlas')+'</h2><button type="button" data-atlas-back>'+K.t('Zurück')+'</button></div>')+
      '<div class="atlasTabs" aria-label="'+K.t('Kartengruppen')+'">'+regions+'</div><div class="mapChoice">'+maps+'</div></section>'
  }
  function freeMatch(hud){
    const last=K.templates.last()
    return '<div class="matchPanel panel"><i></i><header>'+K.menus.back()+'<h1 id="dialogTitle">'+K.t('Neue Partie')+'</h1>'+
      (last?('<button type="button" data-last title="'+K.t('Letzte Einstellungen wiederherstellen')+'" aria-label="'+K.t('Letzte Einstellungen wiederherstellen')+'">')+K.icon('play')+'<span>'+K.t('Wie zuletzt')+'</span></button>':'')+
      K.menus.dismiss()+'</header>'+
      gameOptions(hud.options,hud.mode,hud.maxAge,hud)+
      '<footer><span data-overview></span><button type="button" class="btn" data-review>'+K.t('Partie prüfen')+'</button><button class="btn primary" data-do="start">'+K.icon('play')+' '+K.t('Partie starten')+'</button></footer></div>'
  }
  const nationInfo=(id,o={})=>o.hiddenNations?K.t('Das Los entscheidet beim Spielstart. Jedes Volk kommt höchstens einmal vor.'):nations[id].desc+' '+(o.equalStart?'':nations[id].opening)+' <b>'+K.buildings[nations[id].workplace].name+'</b> · '+K.buildings[nations[id].workplace].desc+' <b>'+K.t('Burg')+'</b> · '+[K.units[nations[id].special].name,...nations[id].patents.map(k=>K.techs[k].name)].join(', ')+' <b>'+K.t('Architektur')+'</b> · '+nations[id].style+(o.fullTree?' <b>'+K.t('Alle regulären Forschungen')+'</b>':' <b>'+K.t('Verzichtet auf')+'</b> · '+nations[id].blocked.map(k=>K.techs[k].name).join(', '))+' · '+' <b>'+K.t('Team')+'</b> · '+nations[id].team+' · '+K.pairText(nations[id].special)
  function review(options,scene){
    const {mode,map,difficulty,seed,maxAge,fog}=scene
    const o=K.setupOptions({...options,maxAge},mode),rule=K.relicRule(o)
    const pair=(title,text)=>'<div><dt>'+title+'</dt><dd>'+text+'</dd></div>'
    const timer=rule==='gold'&&o.victory==='hall'?relicCaption(o,K.relicQuantity(o,o.sides.length)):ruleSummary(o)
    return '<h2>'+K.t('Deine Partie')+'</h2><dl class="reviewGrid">'+
      pair(K.t('Karte'),K.maps[map].name+' · '+sizes[o.size]+' · '+(seed>>>0))+
      pair(K.t('Reiche'),modes[mode].name+' · '+K.levels[difficulty].name)+
      pair(K.t('Friedenszeit'),o.peace?o.peace+' '+K.t('Spielminuten'):K.t('Keine'))+
      pair(K.t('Aufstieg / Rohstoffe'),K.percent(o.ageCost)+' / '+K.percent(o.abundance))+
      pair(K.t('Start'),K.ages[o.startAge].name+' · '+K.opening[o.stocks].name+' · '+o.housing+' '+K.t('Wohnplätze'))+
      pair(K.t('Spieltempo'),K.speedLabel(K.eraRate(o,o.startAge,options.pace))+(o.autoPace?' '+K.t('· je Zeitalter'):''))+
      pair(K.t('Obergrenzen'),K.phrase('{0} Zeitalter · {1} Einheiten',maxAge,o.limit))+
      pair(K.t('Sicht'),fog?K.t('Kriegsnebel'):K.t('Ganze Karte'))+'</dl>'+
      '<h2>'+victoryRules[o.victory].name+'</h2><p>'+victoryRules[o.victory].desc+'</p><p class="reviewGoal">'+timer+'</p>'+
      '<h2>'+K.t('Völker und Teams')+'</h2><div class="reviewPlayers">'+o.sides.map((side,i)=>'<span><i style="background:'+colors[i]+'"></i>'+ (i?colorNames[i]:K.t('Du'))+' · '+(o.hiddenNations?K.t('Auslosung'):nations[o.civilizations[i]]?.name||K.t('Freie Wahl'))+' · '+K.t('Team')+' '+(side+1)+'</span>').join('')+'</div>'
  }
  function relicCaption(o,n){
    if(!n)return K.t('Ohne Reliquien')
    if(K.relicRule(o)==='victory')return n===1?K.phrase('Eine Reliquie für {0} Minuten halten.',o.relicTime):
      K.phrase('Haltet alle {0} Reliquien im Bündnis für {1} Minuten.',n,o.relicTime)
    if(o.victory==='hall')return K.phrase('{0} Reliquien bringen Gold. Für den Sieg zählen die Dorfzentren.',n)
    return K.phrase('{0} Reliquien bringen Gold.',n)
  }
  function ruleSummary(o){
    const rule=K.relicRule(o),parts=[]
    if(['defend','time'].includes(o.victory))parts.push(K.t('Dauer nach dem Frieden')+' '+o.timeLimit+' '+K.t('Min.'))
    if(['wonder','standard'].includes(o.victory))parts.push(K.t('Weltwunder')+' '+o.wonderTime+' '+K.t('Min.'))
    if(o.victory==='ruins')parts.push(K.t('Drei Ruinen · 5 Min.'))
    if(o.victory==='hill')parts.push(K.t('Hügel 2 Min.'))
    if(o.victory==='rush')parts.push(K.t('Sofort bei Fertigstellung'))
    if(o.victory==='trade')parts.push(K.t('3’000 Handelsgold'))
    const n=K.relicQuantity(o,o.sides?.length||K.modes[o.mode]?.sides.length||2)
    parts.push(rule==='off'?K.t('Ohne Reliquien'):rule==='gold'?K.phrase('{0} Reliquien als Goldquelle',n):
      (n===1?K.t('Eine Reliquie'):n+' '+K.t('Reliquien'))+' · '+o.relicTime+' '+K.t('Min.'))
    return parts.join(' · ')
  }
  function bindOptions(parent,options,changed,sceneChanged){
    const fields=parent.querySelector('.settings')
    if(!fields)return
    const mode=fields.dataset.mode,maxAge=+fields.dataset.max
    const get=key=>fields.querySelector('[data-pref="'+key+'"]')
    const scene=()=>({mode,maxAge,fog:fields.dataset.fog==='true',map:fields.querySelector('[data-setup=map]').value,
      difficulty:fields.querySelector('[data-setup=difficulty]').value,seed:options.seed>>>0})
    function preview(){
      const current=scene()
      K.matchPreview.preview(fields.querySelector('#chosenMap'),{...K.setupOptions({...options,maxAge},mode),...current})
    }
    // Keep the map canvas, atlas and input controls alive across rotation.
    // Small screens get a separate map tab instead of shrinking the text
    // until it is unreadable, or letting the footer cover the last fields.
    const solo=fields.classList.contains('matchBody')
    const columns=fields.querySelector('.setupColumns'),board=columns.querySelector('.previewBoard')
    const atlas=fields.querySelector('.places'),profiles=fields.querySelector('#profiles')
    const main=fields.querySelector('[data-pane=match]')
    let mapTab,mapPane,last='match'
    if(solo){
      mapTab=document.createElement('button')
      mapTab.type='button';mapTab.dataset.tab='board';mapTab.id='tab-board'
      mapTab.setAttribute('role','tab');mapTab.setAttribute('aria-controls','setup-board')
      mapTab.textContent=K.t('Karte');mapTab.hidden=true
      parent.querySelector('#tab-match').after(mapTab)
      main.insertAdjacentHTML('afterend',part('board',''))
      mapPane=fields.querySelector('#setup-board')
      mapPane.removeAttribute('aria-label');mapPane.setAttribute('aria-labelledby',mapTab.id)
    }
    const ruleTabs=Array.from(fields.querySelectorAll('[data-rule]'))
    const switchRule=current=>{
      if(!ruleTabs.some(b=>b.dataset.rule===current))current='goal'
      parent.dataset.rulesPage=current
      for(const b of ruleTabs){
        const on=b.dataset.rule===current
        b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1
      }
      for(const page of fields.querySelectorAll('[data-rule-page]'))page.hidden=page.dataset.rulePage!==current
    }
    switchRule(parent.dataset.rulesPage)
    for(const b of ruleTabs)b.onclick=()=>switchRule(b.dataset.rule)
    const tabList=[...parent.querySelectorAll('[data-tab]')]
    const show=(key,scroll=true)=>{
      if(atlas&&!atlas.hidden){
        atlas.hidden=true;K.matchPreview.closeAtlas()
        parent.querySelector('[data-browse]').setAttribute('aria-expanded','false')
      }
      if(!tabs[key]&&key!=='review'&&!(key==='board'&&mapTab&&!mapTab.hidden))key='match'
      if(key==='review')fields.querySelector('[data-pane=review]').innerHTML=review(options,scene())
      else last=key
      parent.dataset.setupTab=key
      for(const b of tabList){
        const active=b.dataset.tab===key
        b.setAttribute('aria-selected',String(active));b.tabIndex=active||key==='review'&&b.dataset.tab===last?0:-1
      }
      for(const p of fields.querySelectorAll('[data-pane]'))p.hidden=p.dataset.pane!==key
      const check=parent.querySelector('[data-review]')
      if(check){check.textContent=key==='review'?K.t('Zurück'):K.t('Partie prüfen');check.setAttribute('aria-expanded',String(key==='review'))}
      if(scroll)fields.scrollTop=0
      if(key==='match'||key==='board')preview()
    }
    if(solo){
      const fit=()=>{
        const separate=matchMedia('(max-width:720px),(max-height:540px)').matches
        const moveProfiles=separate&&matchMedia('(max-height:740px)').matches
        if(mapTab.hidden===separate){
          mapTab.hidden=!separate
          parent.classList.toggle('compactMap',separate)
          if(separate){
            mapPane.append(board)
            if(atlas)mapPane.append(atlas)
          }else{
            columns.prepend(board)
            if(atlas)columns.after(atlas)
            if(last==='board')last='match'
            if(parent.dataset.setupTab==='board')show('match')
          }
        }
        const dest=moveProfiles?mapPane:main
        if(profiles&&profiles.parentElement!==dest)dest.append(profiles)
      }
      fit()
      // Changing tabs inside the resize callback can trigger another layout
      // pass on WebKit. Only move nodes when a viewport breakpoint changes.
      let pending=false
      const observer=new ResizeObserver(()=>{
        if(!fields.isConnected){observer.disconnect();return}
        if(pending)return
        pending=true
        requestAnimationFrame(()=>{pending=false;if(fields.isConnected)fit()})
      })
      observer.observe(fields)
    }
    for(const list of [tabList,ruleTabs])for(const b of list){
      if(list===tabList)b.onclick=()=>show(b.dataset.tab)
      b.onkeydown=e=>{
        const active=list.filter(o=>!o.hidden),i=active.indexOf(b),n=active.length
        const next={ArrowRight:(i+1)%n,ArrowLeft:(i+n-1)%n,Home:0,End:n-1}[e.key]
        if(next!=null){e.preventDefault();active[next].focus();active[next].click()}
      }
    }
    const browse=parent.querySelector('[data-browse]')
    if(browse){
      const back=atlas.querySelector('[data-atlas-back]')
      browse.setAttribute('aria-expanded','false')
      browse.onclick=()=>{
        atlas.hidden=false;browse.setAttribute('aria-expanded','true')
        fields.scrollTop=0
        const filter=atlas.querySelector('[data-atlas][aria-pressed="true"]')
        filter?.click();filter?.focus({preventScroll:true})
      }
      back.onclick=()=>{
        atlas.hidden=true;K.matchPreview.closeAtlas()
        browse.setAttribute('aria-expanded','false');fields.scrollTop=0;browse.focus({preventScroll:true})
      }
      atlas.onkeydown=e=>{
        if(e.key==='Escape'){e.preventDefault();e.stopPropagation();back.click()}
      }
    }
    const check=parent.querySelector('[data-review]')
    if(check)check.onclick=()=>show(parent.dataset.setupTab==='review'?last:'review')
    for(const item of fields.querySelectorAll('[data-setup]'))item.onchange=()=>sceneChanged(item.dataset.setup,item.value)
    const edit=fields.querySelector('[data-edit-rules]')
    edit.onclick=()=>{show('advanced');switchRule('goal');get('relicMode').focus()}
    const goalChoice=fields.querySelector('[data-goal-choice]')
    goalChoice.onchange=()=>{
      get('victory').value=goalChoice.value
      get('victory').dispatchEvent(new Event('change',{bubbles:true}))
    }
    const realmCount=fields.querySelector('[data-roster-mode]')
    realmCount.onchange=()=>sceneChanged('mode',realmCount.value)
    const goalInfo=()=>{
      const o=K.setupOptions({...options,maxAge},mode),v=o.victory
      const modeKey=K.relicRule(o)
      get('victory').value=goalChoice.value=v
      fields.querySelector('[data-goal-copy]').textContent=victoryRules[v].desc
      get('relicMode').value=modeKey
      const count=K.relicQuantity(o,K.modes[mode].sides.length)
      get('relicTotal').closest('label').hidden=modeKey==='off'||v==='single'
      get('relicTotal').value=o.relicTotal||0
      get('relicTime').closest('label').hidden=modeKey!=='victory'
      get('wonderTime').closest('label').hidden=!['wonder','standard'].includes(v)
      get('timeLimit').closest('label').hidden=!['defend','time'].includes(v)
      fields.querySelector('[data-objective]').textContent=v==='relics'?
        K.phrase('Haltet alle {0} Reliquien im Bündnis für {1} Minuten.',count,o.relicTime):
        v==='single'?K.t('Nur eine Reliquie. Für mehrere wähle «Klostersieg».'):briefGoal(v)
      const text=modeKey==='off'?K.t('Keine Reliquien, kein Kompass und keine Schatzforschung.'):
        K.t('Jede Reliquie im eigenen Kloster bringt 30 Gold pro Spielminute, mit Klosterschatz 45.')+
        (modeKey==='gold'?' '+K.t('Es gibt keinen Klostersieg.'):' '+K.t('Alle im Bündnis halten, um nach der Frist zu gewinnen.'))
      fields.querySelector('[data-relic-rule]').textContent=(count?relicCaption(o,count)+' ':'')+text+
        (['wonder','standard','relics','single'].includes(v)?' '+K.t('Die Haltezeit läuft erst nach der Friedenszeit.'):'')+
        (['wonder','standard','rush'].includes(v)?' '+K.t('Für den Sternenpalast sind keine Reliquien nötig.'):'')
      edit.textContent=ruleSummary(o)+'  ›'
    }
    const paceInfo=()=>{
      const opts=K.setupOptions({...options,maxAge},mode)
      const rate=K.eraRate(opts,opts.startAge,options.pace)
      const tempo=fields.querySelector('[data-tempo]')
      tempo.hidden=!opts.autoPace
      tempo.textContent=K.t('Tempo je Zeitalter · Start mit')+' '+K.speedLabel(rate)+'  ›'
      tempo.onclick=()=>{show('advanced');switchRule('start');get('autoPace').focus()}
      get('pace').disabled=opts.autoPace
      if(opts.autoPace)get('pace').value=String(rate)
      else get('pace').value=String(options.pace??K.normalSpeed)
      fields.querySelector('[data-eras]').hidden=!opts.autoPace
      fields.querySelector('[data-seconds]').textContent=seconds(rate)
      fields.querySelector('[data-peace]').textContent=projectedPeace(options)
    }
    // The first seat and the short selector edit the same option, also
    // after switching modes or restoring a saved template.
    const people=parent.querySelector('#playerCulture')
    if(people)people.onchange=()=>{
      const seat=fields.querySelector('[data-pref="civilizations-0"]')
      if(seat.disabled||people.value==='lot')return
      seat.value=people.value
      seat.dispatchEvent(new Event('change',{bubbles:true}))
    }
    const rows=Array.from(fields.querySelectorAll('[data-nation]'))
    const card=fields.querySelector('#teamCard'),more=card.querySelector('[data-perk-more]')
    let active=Math.min(Number(parent.dataset.activeSeat)||0,rows.length-1)
    const house=id=>options.hiddenNations?'crest':id<8?'estate'+id:K.eraBuilding('hall',Math.max(2,Number(options.startAge)||1),id)
    const indicate=(index,refresh=false)=>{
      if(!refresh&&index===active)return
      active=index;parent.dataset.activeSeat=String(index)
      for(const [i,row] of rows.entries()){
        row.classList.toggle('active',i===index)
        row.querySelector('button').setAttribute('aria-pressed',String(i===index))
      }
      const id=Number(get('civilizations-'+index).value),n=nations[id]
      card.querySelector('.nationPerk').innerHTML=K.img(house(id))+(options.hiddenNations?
        '<b>'+K.t('Verdeckte Auslosung')+'</b><span>'+K.t('Das Los entscheidet beim Start.')+'</span>':
        '<b>'+n.name+'<small>'+K.units[n.special].name+'</small></b><span>'+n.team+'</span>')
      card.querySelector('#nationInfo').innerHTML=nationInfo(id,options)
      more.hidden=!!options.hiddenNations
      if(more.hidden)expand(false)
    }
    const expand=open=>{
      more.setAttribute('aria-expanded',String(open))
      more.firstChild.nodeValue=open?K.t('Zurück'):K.t('Details')
      card.querySelector('#nationInfo').hidden=!open
      fields.querySelector('[data-pane=players]').classList.toggle('showNation',open)
    }
    more.onclick=()=>expand(card.querySelector('#nationInfo').hidden)
    more.onkeydown=e=>{if(e.key==='Escape'&&more.getAttribute('aria-expanded')==='true'){
      e.preventDefault();e.stopPropagation();expand(false)
    }}
    for(const [i,row] of rows.entries()){
      row.onfocusin=()=>indicate(i)
      row.onclick=()=>indicate(i)
      row.onpointerenter=e=>{if(e.pointerType==='mouse'&&!fields.querySelector('.nationRow select:focus'))indicate(i)}
    }
    const reflect=()=>{
      const hidden=!!options.hiddenNations
      const fieldsCiv=[...fields.querySelectorAll('[data-pref^="civilizations-"]')]
      for(const entry of fieldsCiv)entry.disabled=hidden
      indicate(active,true)
      if(people){
        const id=Number(fieldsCiv[0].value),n=nations[id],card=people.closest('.founder')
        people.disabled=hidden
        people.value=hidden?'lot':String(id)
        card.querySelector('.founderArt').innerHTML=K.img(house(id))
        card.querySelector('#peopleBonus').innerHTML=hidden?('<b>'+K.t('Verdeckte Auslosung')+'</b>'+K.t('Das Los entscheidet beim Start.')):
          '<b>'+K.units[n.special].name+'</b>'+n.team
      }
      fields.querySelector('[data-opening-note]').textContent=options.advanced?K.t('Ab der Gildenzeit mit vier weiteren Siedlern, zwei Wohnhäusern, Mühle, Holzhütte und zwei Äckern. Im Nomadenland entsteht das Dorf nach der Gründung.'):''
      const age=fields.querySelector('[data-pref=startAge]')
      age.options[0].disabled=!!options.advanced
      if(options.advanced&&age.value==='1'){age.value='2';options.startAge=2;fields.querySelector('[data-paths]').innerHTML=pathFields(options)}
    }
    reflect();paceInfo();goalInfo();show(parent.dataset.setupTab,false)
    const seed=fields.querySelector('[data-pref=seed]')
    fields.querySelector('[data-dice]').onclick=()=>{
      seed.value=String(Math.floor(Math.random()*4294967296));seed.dispatchEvent(new Event('change',{bubbles:true}))
    }
    fields.addEventListener('change',e=>{
      const el=e.target
      if(!el.dataset.pref)return
      const [key,index]=el.dataset.pref.split('-')
      if(key==='seed')el.value=String(Number(el.value)>>>0)
      const value=['victory','size','stocks','personas','weather','relicMode'].includes(key)?el.value:['open','dayCycle','seasons','regrow','discoveries','fullTree','equalStart','decay','advanced','hiddenNations','autoPace'].includes(key)?el.value==='1':Number(el.value)
      if(index!=null){
        if(key==='personas')options.personas=Array.from({length:fields.querySelectorAll('[data-pref^="personas-"]').length+1},(_,i)=>fields.querySelector('[data-pref="personas-'+i+'"]')?.value||'random')
        if(key==='sides'||key==='civilizations'||key==='handicap'||key==='eraPace')options[key]=[...fields.querySelectorAll('[data-pref^="'+key+'-"]')].map(field=>Number(field.value))
        options[key]??={}
        options[key][Number(index)]=value
        if(key==='civilizations')indicate(Number(index),true)
      }else options[key]=value
      if(key==='startAge')fields.querySelector('[data-paths]').innerHTML=pathFields(options)
      if(key==='stocks')fields.querySelector('[data-stock]').textContent=K.costText(K.opening[value].resources)
      if(key==='sides')fields.querySelector('[data-side-error]').hidden=K.validSides(options.sides,options.sides.length)
      if(key==='relicMode'){
        const v=get('victory').value
        if(value==='victory'&&!['standard','single','relics'].includes(v))options.victory=v==='wonder'?'standard':'relics'
        if(value!=='victory'&&['standard','single','relics'].includes(v))options.victory=v==='standard'?'wonder':'conquest'
      }
      if(key==='victory'||key==='relicMode'){
        options.relicMode=K.relicRule(options)
        goalInfo()
      }
      if(['timeLimit','relicTime','relicTotal','wonderTime'].includes(key))goalInfo()
      if(['seed','size','abundance','victory','relicMode','relicTotal','advanced','discoveries'].includes(key))preview()
      if(['hiddenNations','fullTree','advanced','equalStart','civilizations','startAge'].includes(key))reflect()
      if(['peace','pace','eraPace','startAge','autoPace','advanced'].includes(key))paceInfo()
      changed(options,key)
    })
  }
  Object.assign(K,{optionTags,speedChoices:rates,gameOptions,freeMatch,bindOptions,ruleSummary,relicCaption,selectField:select})
})(globalThis.KF)
