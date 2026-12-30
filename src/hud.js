'use strict'
;((K)=>{
  const {buildings,units,ages,resources,names,techs,goods,nodeNames,roman,fmt,clamp}=K
  const $=id=>document.getElementById(id)
  const svgPaths={
    people:'<circle cx="9" cy="8" r="3.5"/><path d="M2 21v-3a5 5 0 015-5h4a5 5 0 015 5v3M16 5a3.5 3.5 0 010 6.5M18 14a5 5 0 014 5v2"/>',
    book:'<path d="M2 5c3-1.7 7-1.7 10 .7 3-2.4 7-2.4 10-.7v14c-3-1.7-7-1.7-10 .7-3-2.4-7-2.4-10-.7ZM12 6v13"/>',
    keys:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.3m3.5 0h.3m3.5 0h.3m3.5 0h.3M6 12h.3m3.5 0h.3m3.5 0h.3m3.5 0h.3M8 15h8"/>',
    exit:'<path d="M12 4H4v16h8M10 12h12m-5-5 5 5-5 5"/>',
    more:'<path stroke-width="3.3" d="M5 12h.1M12 12h.1M19 12h.1"/>',
    monitor:'<rect x="2" y="4" width="20" height="13" rx="1.5"/><path d="M12 17v4M7 21h10"/>',
    reset:'<path d="M3 5v6h6M3 11a9 9 0 1 1 2 7"/>',
    search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
    landscape:'<rect x="2.5" y="4" width="19" height="16" rx="2"/><path d="m3 17 5-6 3.5 4 3-3.5 6.5 7"/><circle cx="16.4" cy="8.5" r="1.66"/>',
    turnLeft:'<path d="m6.5 7-4 4 4 4M3 11h9.5a6 4.2 0 1 1 0 8.25H9"/>',
    turnRight:'<path d="m17.5 7 4 4-4 4M21 11h-9.5a6 4.2 0 1 0 0 8.25H15"/>',
    time:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
    play:'<path fill="currentColor" d="M6 4l14 8-14 8Z"/>',
    pause:'<g fill="currentColor" stroke="none"><rect x="5" y="4" rx="1.2" width="5" height="16"/><rect x="14" y="4" rx="1.2" width="5" height="16"/></g>',
    waveform:'<path d="M2 10v4m4-8v12m4-15v18m4-13v8m4-11v14m4-9v4" stroke-width="2.2"/>',
    sound:'<path fill="currentColor" d="M3 9h4l5-5v16l-5-5H3Z"/><path d="M15 8q4 4 0 8m3-11q7 7 0 14"/>',
    mute:'<path fill="currentColor" d="M3 9h4l5-5v16l-5-5H3Z"/><path d="M16 9l5 6m0-6-5 6"/>',
    help:'<circle cx="12" cy="12" r="9"/><path d="M9.3 9a2.8 2.8 0 115 1.6c-1.3 1.5-2.3 1.2-2.3 3.2m0 3v.25"/>',
    settings:'<path d="M9.4 4l.8-2h3.6l.8 2.2 2.1.9 2.2-.9 2.2 2.5-.9 2.1.8 2 1.6.7v2.4l-2 .9-.9 1.9.8 2-2.2 2.1-2.2-.9-2 .9-.8 1.6h-3l-.9-2.1-2-.8-2 .7L3.2 18l.8-2.3-1-2-1.6-.6v-3l2-.8.9-2-.8-2 2.4-2 1.9 1Z" fill="currentColor" stroke-width=".5"/><circle cx="12" cy="12" r="4.35" fill="#202d3c" stroke="none"/>',
    next:'<path d="M8 4l8 8-8 8" stroke-width="2.5"/>',back:'<path d="M20 12H4m8 8-8-8 8-8"/>',
    plus:'<path d="M12 4v16M4 12h16" stroke-width="2.3"/>',minus:'<path d="M4 12h16" stroke-width="2.3"/>',
    advance:'<path d="M5 12l7-7 7 7M5 19l7-7 7 7" stroke-width="2.5"/>',
    locate:'<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/>',
    compass:'<path d="M12 .1l1.8 8 5.3-3.3-3.2 5.5L24 12l-8 1.6 3.1 5.3-5.3-3.2L12 24l-1.8-8.3-5.4 3.2 3.3-5.3L0 12l8.1-1.8-3.3-5.5 5.4 3.4Z"/><path fill="#8e5d28" d="M12 1v11l-2-2Zm0 11h11l-8 2Zm0 0v11l2-8Zm0 0H1l8-2Z"/>',
    shield:'<path fill="#d8b466" d="M12 2C9 4 6 5 3.5 5c0 8 1.2 13 8.5 17 7.3-4 8.5-9 8.5-17C18 5 15 4 12 2Z"/><path fill="#825d32" d="M12 5v14c4.8-3.5 5.5-5 5.5-11.5Z" stroke="none"/>',
    dismiss:'<circle cx="8" cy="6" r="3.4"/><path d="M2 20v-3.5C2 13.7 4.5 12 8 12c1.2 0 2.3.2 3.1.6M13 9h9m-4-4 4 4-4 4M6 20h6"/>',
    rallyFlag:'<path d="M5 21V3M3 21h5M5 4c6-5 10 4 16 0l-2.6 4.2L21 13c-6 4-10-5-16 0Z" fill="#507ec6"/>',
    remove:'<path d="M3 6h18M9 6V3h6v3M5 6l1 14a1 1 0 001 1h10a1 1 0 001-1l1-14M10 10v7m4-7v7"/>',
    cross:'<path d="M5 5l14 14M5 19 19 5" stroke-width="2.2"/>',
    lock:'<rect x="5" y="10" width="14" height="11" rx="1.6"/><path d="M8 10V7a4 4 0 118 0v3m-4 4v3"/>',
    check:'<path d="M4 12l5 5L20 6" stroke-width="2.6"/>',
    save:'<path d="M4 3h13l4 4v14H3V3Zm3 0v6h9V3M7 21v-8h10v8"/>',
    load:'<path d="M2 18V6h8l2 2h8v4M2 20l4-8h16l-4 8Z"/>',
    full:'<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
    stop:'<rect x="5" y="5" width="14" height="14" rx="1" fill="currentColor"/>',
    home:'<path d="M2 11L12 3l10 8m-17-2v12h5v-7h4v7h5V9"/>',
    target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>'
  }
  const svg=key=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+svgPaths[key]+'</svg>'
  const icon=key=>'<span data-icon="'+key+'">'+svg(key)+'</span>'
  const img=(key,cls='')=>{
    const game=K.app?.game
    const src=game?.settings.reigns&&K.gatehouse.icon(key,game.me)||K.art[key]
    return '<img draggable="false" class="'+cls+'" alt="" src="'+src+'">'
  }
  const costRow=(cost,t)=>resources.filter(k=>cost?.[k]).map(k=>
    '<span class="'+(t&&t.resources[k]<cost[k]?'lack':'')+'">'+img(k)+' '+String(cost[k]).replace('.',K.language?.decimal||',')+'</span>').join('')
  const costText=cost=>resources.filter(k=>cost?.[k]).map(k=>cost[k]+' '+names[k]).join(', ')
  const hpBar=()=>'<div class="health" id="health"><span></span><b></b></div>'
  const stat=(symbol,v,title)=>'<span title="'+title+'">'+(svgPaths[symbol]?icon(symbol):img(symbol,'itemIcon'))+v+'</span>'
  const storage={
    get(key){try{return localStorage.getItem('kronenfurt.2.'+key)}catch{return null}},
    remove(key){try{localStorage.removeItem('kronenfurt.2.'+key)}catch{}},
    set(key,value){try{localStorage.setItem('kronenfurt.2.'+key,value);return true}catch{return false}}
  }
  // Keep word boundaries legible on the narrowest touch decks. The
  // accessible name and keyboard editor always retain the unsplit label.
  const buttonWords=Object.fromEntries([
    'Dorf-glocke','Treff-punkt','Auf-stieg','Zeit-alter','Web-stuhl','Trag-körbe','Stadt-patrouille','Drei-felder-wirtschaft',
    'Lang-bogen-schütze','Salven-schütze','Kriegs-elefant',
    'Wirt-schaft','Wehr-bau','Schiess-platz','Holz-hütte','Berg-lager','Sternen-palast',
    'Holz-mauer','Stein-mauer','Holz-tor','Stein-tor','Wach-turm','Werk-statt','Mauer-zug',
    'Fischer-boot','Handels-schiff','Fang-stelle','See-route','Speer-träger','Plänk-ler',
    'Schwert-kämpfer','Grenz-wache','Fels-vogt','Forst-hüter','Kron-botin','Reichs-garde',
    'Handels-weg','Frei-handel','Fern-handel','Bau-meister','Berg-fried','Doppel-schuss',
    'Frucht-wechsel','Stollen-bau','Stein-metze','Säge-werk','Wald-läufer','Heil-kunde',
    'Auf-werten','An-greifen','Vor-rücken','Ein-steigen','An-landen','Be-wachen','Zu-flucht',
    'Ab-reissen','Ab-brechen','Ver-stärken','Repa-rieren','Ent-warnung','Ein-quartieren',
    'Vil-lag-er','For-ti-fi-ca-tions','Watch-tow-er','Skir-mish-er','Spear-man','Dis-em-bark',
    'Re-in-force','Econ-o-my','Per-sua-sion','Con-struc-tion','Re-search','Gath-er','Ad-vance',
    'Ent-neh-men','Über-zeu-gung','Pil-ger-we-ge','Stand-haf-tig-keit','Klos-ter-schatz','Ge-mein-sam'
  ].map(word=>[word.replaceAll('-',''),word.replaceAll('-','&shy;')]))
  const orderKind=id=>isUnit(id)?K.t('Einheit'):id==='age'?K.t('Aufstieg'):techs[id]?.dwelling?K.t('Ausbau'):K.t('Upgrade')
  const purpose=id=>isUnit(id)?K.t('Eine neue Einheit ausbilden'):id==='age'?K.t('Das ganze Reich entwickelt sich weiter'):techs[id]?.dwelling?K.t('Dieses Haus erhält zusätzliche Wohnplätze'):K.t('Dauerhafte Verbesserung für dein Reich')
  const buildKeys={
    build:{house:['Q','E'],mill:['W','I'],mine:['E','G'],lumber:['R','Z'],farm:['A','F'],forge:['S','S'],market:['D','M'],chapel:['F','Y'],hall:['C','C']},
    special:{university:['Q','U'],dock:['W','H'],wonder:['E','P'],pasture:['R','S'],road:['A','R'],paving:['S','T'],trestle:['D','D']},
    military:{barracks:['Q','B'],range:['W','A'],stable:['E','L'],workshop:['R','K'],castle:['C','V'],
      palisade:['S','P'],woodGate:['X','X'],wall:['D','W'],gate:['Z','D'],tower:['F','T'],outpost:['A','O'],cannonTower:['G','G']}
  }
  const goKeys={b:'barracks',a:'range',l:'stable',k:'workshop',v:'castle',s:'forge',y:'chapel',m:'market',i:'mill',z:'lumber',g:'mine',h:'hall'}
  const commonTips=K.labels({
    relicGuide:['Zur nächsten Reliquie','Die Ansicht springt zum nächsten Suchgebiet oder Fundort. Deine Auswahl bleibt erhalten.','F6'],
    worldMap:['Grosse Karte und Filter','Vergrössere die Karte, blende Ebenen ein oder suche nach Reliquien.','O'],
    advice:['Stadtplanung und Beratung','Plane ganze Viertel und Wege. Prüfe Wohnraum, Engpässe und lange Arbeitswege.','Umschalt + B'],
    ledger:['Wirtschaft und Verlauf','Einnahmen, Verbrauch, Bevölkerung und Entwicklung deines Reichs.','F7'],
    netPen:['Fischzucht','Legt im freien Wasser beim Boot für 70 Holz eine Fischzucht mit 500 Nahrung an. Leere Zuchten in der Nähe für 40 Holz neu besetzen.','E'],
    freight:['Fracht ändern','Wechsle die nächste Fracht. Bei Gold und Holz fährt das Schiff je zur Hälfte beladen. Die aktuelle Ladung bleibt erhalten.','W'],
    seekRefuge:['Schutz suchen','Verteilt nur die ausgewählten Arbeitskräfte auf freie Gebäude und Fischerboote auf Häfen.','S'],
    resumeShift:['Alle zur Arbeit','Siedler und Fischer kehren an die Arbeit zurück. Mit Umschalt am Dorfzentrum nur im eigenen Viertel. Truppen bleiben im Gebäude.','R'],
    releaseRelic:['Ablegen','Legt die Reliquie beim Heiler ab. Jede Partei kann sie wieder aufnehmen.','D'],
    deliverNow:['Abliefern','Bringt auch eine kleine Ladung zum nächsten erreichbaren Lager. Anschliessend geht die Arbeit weiter.','D'],
    fish:['Fischen','Wähle einen Schwarm am selben See. Das Boot liefert selbstständig am nächsten Hafen ab.'],
    autoFish:['Fang beginnen','Das Boot sucht selbst einen bekannten Schwarm.'],
    seaRoute:['Seeroute','Wähle einen verbündeten Hafen am selben See. Der Kronrat zeigt den Ertrag je Fahrt.'],
    land:['Anlanden','Wähle ein freies Ufer. Auf Inselreiche kannst du auch direkt auf die Zielinsel klicken.'],
    embark:['Einsteigen','Wähle eine eigene Fähre. Sie holt die Gruppe am Ufer ab.'],
    passengers:['Passagiere','Acht Personen, mit grossen Laderäumen zwölf.  Wähle eine Gruppe an Land und klicke mit rechts auf die Fähre.'],
    findBoat:['Fischer rufen','Schickt ein eigenes Fischerboot zu diesem Schwarm.'],
    relic:['Reliquie bergen','Wähle eine Reliquie. Dein Heiler bringt sie zum nächsten eigenen Kloster.'],
    collectRelic:['Bergen','Schicke einen freien Heiler zu dieser Reliquie.'],
    enshrine:['Ins Kloster','Bringt die Reliquie zum nächsten eigenen Kloster.'],
    convert:['Bekehren','Sechs ungestörte Sekunden beim gegnerischen Ziel sind nötig.'],
    military:['Wehrbau','Kaserne, Burg, Mauern und Tore.','W'],
    flip:['Tor drehen','Ändere die Ausrichtung an einer Kreuzung. In einem Mauerstück passt sich das Tor automatisch an.','R'],
    villageWall:['Dorfwall','Bewege den Zeiger vom Zentrum weg, um den Ring zu vergrössern. Ein Klick baut alle markierten Felder. Mit T wählst du, ob ein Tor entsteht.','R'],
    swapMaterial:['Material wechseln','Ab der Gildenzeit planst du in Stein. Bei wenig Stein kannst du Holz wählen.','M'],
    includeGate:['Tor mitplanen','Bei mindestens drei Feldern sitzt ein passendes Tor in der Mitte der Mauer. Nochmals drücken, um ohne Tor zu bauen.','T'],
    wallWithGate:['Mauer mit Tor','Ziehe mindestens drei Felder. Das Tor entsteht direkt in der Mitte.','T'],
    gateLock:['Tor bedienen','Verriegelt sperrt das Tor den Durchgang auch für Verbündete. Gegner können nie passieren.','Q'],
    explore:['Erkunden','Der Späher erkundet das Tal selbständig. Jeder neue Auftrag beendet die Erkundung.','Q'],
    bell:['Dorfglocke','Siedler suchen den nächsten erreichbaren Schutzplatz. Bei Entwarnung nehmen sie ihre Arbeit wieder auf.','A'],
    dismiss:['Entlassen','Gibt den Wohnplatz nach Bestätigung frei. Getragene Waren und Ausbildungskosten gehen verloren.','Entf'],
    shelter:['Zuflucht','Klicke auf ein eigenes Dorfzentrum, einen Turm oder eine Burg. Mit Alt und Rechtsklick geht die Zuflucht vor Abliefern und Reparieren.','T'],
    leave:['Ausquartieren','Alle kommen heraus und Siedler nehmen ihre frühere Arbeit wieder auf.','G'],
    herd:['Herde holen','Klicke ein Schaf an. Der Späher führt die Tiere in der Nähe zurück zum Dorf.','W'],
    fetchSheep:['Zum Dorf führen','Ein freier Späher holt die Herde ins Dorf. Siedler können das Schaf auch gleich hier als Nahrung nutzen.','W'],
    heal:['Begleiten','Wähle einen Verwundeten oder eine Einheit zum Begleiten. Heiler helfen Verbündeten auch selbstständig.','W'],
    route:['Handelsweg','Wähle einen verbündeten Markt oder einen freien Handelsposten.','Q'],
    barter:['Tauschen','Kaufe oder verkaufe Waren gegen Gold.','W'],
    council:['Kronrat','Bündnisse, Handelswege und Lieferungen. Beim Sammeln, Bauen und Ausbilden erhältst du Ansehen.','F8'],
    upgrade:['Ausbau','Stärke alle bestehenden und künftigen Truppen dieses Typs.','A'],
    mission:['Auftrag','Öffne die Missionsziele, den aktuellen Fortschritt und verfügbare Aktionen.'],
    task:['Dorf gründen','Klicke für den nächsten Aufbauschritt. Die Krone zeigt den Weg ins nächste Zeitalter.'],
    idle:['Untätige Siedler','Wähle den nächsten untätigen Siedler aus. Umschalt und Punkt wählen alle untätigen Siedler.','.'],
    home:['Dorfzentrum','Wähle dein Dorfzentrum aus und zentriere die Karte.','H'],
    speed:['Spieltempo','Wechsle zwischen 0,15× und 2×. Standard ist 0,4×. Bei eingestellten Zeitaltertempi gilt die Änderung bis zum nächsten Aufstieg.','F4'],
    sound:['Ton','Schalte die Spielgeräusche ein oder aus. Musik und Lautstärke findest du im Menü.','M'],
    pause:['Pause','Zeit anhalten oder fortsetzen.','P'],
    help:['Spielanleitung','Lerne die ersten Schritte, Einheiten und Tastenkürzel kennen.','F1'],
    menu:['Spielmenü','Weiterspielen, Einstellungen, Hilfe und Partie beenden.','Esc'],
    workers:['Alle Siedler','Wähle alle Siedler aus. Umschalt und Punkt wählen alle untätigen Siedler.','L'],
    army:['Feldheer','Die Dorfwache, Verwundete auf dem Rückzug und Heiler mit Reliquienauftrag bleiben bei ihrer Aufgabe.','F'],
    zoomIn:['Heranzoomen','Du kannst auch das Mausrad benutzen.','+'],
    zoomOut:['Herauszoomen','Du kannst auch das Mausrad benutzen.','−'],
    reset:['Zurück ins Dorf','Stelle den ursprünglichen Kartenausschnitt wieder her.','Pos1'],
    rally:['Treffpunkt','Bestimme auf der Karte, wohin neue Einheiten gehen. Ein Rohstoff als Ziel beschäftigt neue Siedler sofort.','R'],
    build:['Bauen','Wähle ein Gebäude und dann einen freien Platz. Der nächste verfügbare Siedler übernimmt den Bau.','B'],
    back:['Zurück','Zurück zu den Befehlen der Auswahl.','Esc'],
    halt:['Stopp','Beende die laufenden Aufträge. Die Gruppe bleibt hier und verteidigt sich.','G'],
    stand:['Stellung halten','Greife nur Ziele in Reichweite an und bleibe am Ort.','V'],
    retreat:['Rückzug','Schicke die ausgewählten Einheiten zurück ins Dorf.','Z'],
    findBank:['Uferfischerei','Schickt einen freien Siedler mit einem Netz zum nächsten erreichbaren Uferplatz.','W'],
    fireBlast:['Sprengen','Sprengschiffe in Reichweite opfern. Nur Gegner im Umkreis von 105 Schritten werden getroffen.','Q'],
    groundShot:['Bodenschuss','Schiesst einmal auf die gewählte Stelle und fällt dort auch Bäume. Eigene Truppen bleiben verschont.','Q'],
    assault:['Vorrücken','Wähle den Zielpunkt auf der Karte. Dein Heer bekämpft Gegner auf dem Weg.','R'],
    strike:['Dorf angreifen','Greife das bekannte Feinddorf an. Die Truppen bekämpfen dort weitere sichtbare Gegner und Gebäude.','E'],
    secure:['Gebiet sichern','Markiere einen Bereich. Das Heer kämpft, bis dort keine erreichbaren Gegner mehr sichtbar sind.','D'],
    focusAttack:['Ziel angreifen','Klicke auf eine feindliche Einheit oder ein Gebäude. Weitere Ziele mit Umschalt + Rechtsklick anhängen.','Z'],
    planAttack:['Gemeinsam angreifen','Markiere einen Ort. Nach 30 Spielsekunden ziehen deine Auswahl und die angemeldeten Truppen deiner Verbündeten los.','T'],
    work:['Sammeln','Klicke auf ein Schaf, einen Baum, Beeren, einen Acker oder einen Felsen.','Q'],
    fix:['Reparieren','Klicke ein beschädigtes Gebäude, Schiff, Fahrzeug oder eine Baustelle an. Reparaturen kosten Holz.','E'],
    repair:['Reparieren','Ein Siedler repariert dieses Gebäude für etwas Holz.','Y'],
    further:['Weiterbauen','Schicke einen weiteren Siedler zu dieser Baustelle.','Q'],
    demolish:['Abreissen','Räumt den Bauplatz nach Bestätigung. Offene Aufträge werden erstattet, die Baukosten bleiben verbraucht.','Entf'],
    selectWall:['Mauerzug wählen','Wählt die fertigen Teile derselben Mauer mitsamt Tor aus. Das geht auch mit Doppelklick.','R'],
    cancelRun:['Offene Baustellen abbrechen','Bricht nach Bestätigung alle offenen Baustellen dieses Mauerzugs ab. Fertige Mauerstücke bleiben stehen.','R'],
    cancelSite:['Bau abbrechen','Erhalte 90 % der Baukosten zurück.','X'],
    care:['Automatische Reparatur','Erst die Ladung abgeben, dann eigene Gebäude in der Umgebung mit Holz reparieren. Wartet bei Angriffen kurz ab. Erneut wählen oder einen anderen Auftrag geben, um die Wartung zu beenden.','N'],
    automatic:['Arbeit suchen','Die Siedler suchen selbstständig nach passenden Rohstoffen.','Z'],
    unassign:['Abziehen','Hole einen Siedler von dieser Rohstoffart zurück ins Dorf.','X'],
    assign:['Zuweisen','Schicke einen Siedler zu dieser Quelle.','Q'],
    locate:['Zum Dorf','Wähle dein Dorfzentrum aus und zentriere die Ansicht.','H'],
    info:['Anleitung','So steuerst du dein Dorf.','F1'],
    technology:['Zeitalter','Kosten, Voraussetzungen und Vorteile aller Zeitalter.','U'],
    tactics:['Taktik','Formation, Verhalten, Patrouille und Geleitschutz festlegen.','A'],
    patrol:['Patrouille','Wähle ein Ziel für einen wiederkehrenden Rundgang. Halte Umschalt für weitere Stationen.','E'],
    escort:['Geleitschutz','Wähle eine eigene oder verbündete Einheit. Die Gruppe folgt ihr auch bei einem Zielwechsel.','R'],
    deploy:['Wurfwerk','Zwischen Reise und Einsatz wechseln. Aufbau sechs, Abbau vier Sekunden.','Q'],
    autoSeed:['Automatische Aussaat','Bestellt leere Äcker für jeweils 45 Holz. Ist zu wenig Holz da, wartet die Aussaat.','A'],
    moreBuild:['Weitere Gebäude','Baue Weiden, Strassen, Brücken, Universität, Hafen oder Weltwunder.','X'],
    sow:['Neu bestellen','45 Holz für eine weitere Ernte von 420 Nahrung.','Q'],
    farm:['Ernten','Schicke einen Siedler zur Getreideernte.','Q'],
    fields:['Äcker anlegen','Wähle die Anzahl. Jeder Siedler baut einen Acker und bewirtschaftet ihn anschliessend. Untätige Siedler kommen zuerst.','E'],
    warriors:['Heer wählen','Wähle das verfügbare Feldheer.','F'],
    recruit:['Zur Kaserne','Wähle die nächste Kaserne, um Truppen auszubilden.','K']
  })
  class HUD{
    constructor(app){
      this.app=app
      this.battles=new K.BattleAlerts(app,$('battleAlert'))
      this.actions=[];this.cache={};this.page='';this.tooltip=null;this.timer=null
      K.orderPanel.bind(this,$('actions'),$('queue'))
      document.querySelectorAll('img[data-img]').forEach(i=>{i.src=K.art[i.dataset.img];i.draggable=false})
      document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=svg(e.dataset.icon))
      $('stocks').innerHTML=[...resources,'people'].map(k=>'<button data-tip="res-'+k+'" data-do="res-'+k+'" class="stock" aria-label="'+names[k]+'"><span class="resourceArt">'+img(k)+(k==='people'?'':'<small class="gatherers" id="g-'+k+'"></small>')+'</span>'+(k==='gold'?'<span class="treasure"><b id="r-gold">0</b><span id="relicIncome" hidden></span></span>':'<b id="r-'+k+'">0</b>')+'</button>').join('')
      document.addEventListener('pointerover',e=>{
        if(e.pointerType==='touch')return
        const b=e.target.closest('[data-tip]')
        if(!b||this.page||b===this.tooltip)return
        this.hideTip()
        this.timer=setTimeout(()=>this.showTip(b),270)
      })
      document.addEventListener('pointerout',e=>{
        if(e.target.closest?.('[data-tip]')&&!e.target.contains(e.relatedTarget))this.hideTip()
      })
      document.addEventListener('pointerdown',()=>this.hideTip(),true)
      // A long press reveals the same costs and requirements as hover. Do
      // not issue the underlying order when the finger is lifted.
      let hold,pressed,ignoreTap
      document.addEventListener('pointerdown',e=>{
        ignoreTap=null;clearTimeout(hold)
        if(e.pointerType!=='touch'||this.page)return
        const b=e.target.closest('[data-tip]')
        if(!b)return
        pressed={x:e.clientX,y:e.clientY}
        hold=setTimeout(()=>{
          if(b.isConnected){this.showTip(b);ignoreTap=b}
        },480)
      })
      document.addEventListener('pointermove',e=>{
        if(pressed&&Math.hypot(pressed.x-e.clientX,pressed.y-e.clientY)>8)clearTimeout(hold)
      })
      for(const k of ['pointerup','pointercancel'])document.addEventListener(k,()=>{pressed=null;clearTimeout(hold)})
      document.addEventListener('click',e=>{
        if(ignoreTap?.contains(e.target)){e.preventDefault();e.stopImmediatePropagation()}
        ignoreTap=null
      },true)
    }
    get game(){return this.app.game}
    get t(){return this.game.teams[this.game.me]}
    set(id,text){
      if(this.cache[id]!==text){$(id).textContent=text;this.cache[id]=text}
    }
    reset(){
      this.drafting=false
      this.selectionKey='';this.queueKey='';this.modeKey='';this.lastPop=null;this.cache={}
      this.deckPane='';this.deckPanes=[]
      this.battles.reset()
      $('notices').replaceChildren();this.hideTip()
    }
    addNotice(el,ms){
      const area=$('notices')
      area.prepend(el)
      while(area.children.length>3)area.lastElementChild.remove()
      setTimeout(()=>el.remove(),ms)
    }
    suggest(action,key,title,hint,ms=6200){
      const el=document.createElement('button')
      el.className='toast adviceToast';el.dataset.do=action
      el.innerHTML=img(key)+'<span>'+K.escapeText(title)+'<small>'+K.escapeText(hint)+'</small></span>'
      this.addNotice(el,ms)
    }
    flash(text,key='flag',point=null,alarm=false,relicNo=0){
      const el=document.createElement(point?'button':'div')
      el.className='toast'+(alarm?' alarm':'')
      for(const old of Array.from($('notices').children))if(old.textContent===text)old.remove()
      if(relicNo){
        for(const old of $('notices').children)if(old.dataset.relic===String(relicNo))old.remove()
        el.dataset.relic=relicNo
      }
      if(K.art[key])el.innerHTML=img(key)
      const label=document.createElement('span');label.textContent=text;el.append(label)
      if(point)el.addEventListener('click',()=>{this.app.view.focus(point);el.remove()})
      this.addNotice(el,alarm?6200:3600)
    }
    shortages(cost){
      const t=this.t,profit=this.game.storedGold().income,badge=$('relicIncome')
      badge.hidden=!profit
      if(profit){
        const label='+'+profit+' '+K.t('Gold/min')
        if(badge.textContent!==label)badge.textContent=label
      }
      for(const key of resources){
        const stock=$('r-'+key).closest('.stock')
        const missing=Math.max(0,Math.ceil((cost?.[key]||0)-t.resources[key]-1e-6))
        const label=missing?'−'+missing:''
        if(stock.dataset.need!==label)stock.dataset.need=label
        const deficit=missing===1?K.t('1 fehlt'):missing?K.phrase('{0} fehlen',missing):''
        const title=names[key]+(deficit?' · '+deficit:'')+(key==='gold'&&profit?' '+K.t('· Klöster liefern')+' '+profit+' '+K.t('Gold pro Spielminute'):'')
        if(stock.getAttribute('aria-label')!==title)stock.setAttribute('aria-label',title)
      }
    }
    economyTip(key){
      const g=this.game
      if(key==='people'){
        const id=g.me,n=g.reserved(id),cap=g.cap(id),pop=g.pop(id)
        const pending=g.pendingHousing(id),forecast=g.forecast()
        return [K.t('Wohnraum'),pop+' '+K.t('belegt ·')+' '+n+' '+K.t('reserviert ·')+' '+Math.max(0,cap-n-pop)+' '+K.t('frei. Dein Reich hat höchstens')+' '+g.limit+' '+K.t('Plätze.')+' '+
          (cap===g.limit?K.t('Die Grenze ist erreicht. Mehr Häuser schaffen eine Reserve bei Verlusten.'):
            (pending?K.placesText(pending)+' '+K.t('in Arbeit.')+' ':'')+K.t('Ein fertiges Haus bringt')+' '+g.places({type:'house',team:id})+' '+K.t('Plätze.')+(g.settings.heritage?' '+K.t('Wächst mit jedem Zeitalter.'):g.settings.housing?' '+K.t('Ausbau ab Zeitalter II.'):''))+(forecast.level?' '+forecast.hint+' '+forecast.suggestion+'.':'')+' '+K.t('Klick öffnet das Baumenü.')]
      }
      const qty=g.people(g.me,'villager').filter(u=>u.pref===key&&['auto','deliver','gather'].includes(u.job)).length
      const src={food:K.t('Schafe, Wild, Beeren und Äcker'),wood:K.t('Bäume'),stone:K.t('Steinbrüche'),gold:K.t('Goldadern')}
      const relics=key==='gold'&&g.storedGold()
      const profit=relics?.count?' '+K.t('Deine Klöster liefern zusätzlich')+' '+relics.income+' '+K.t('Gold pro Spielminute.'):''
      return [names[key],src[key]+' · '+qty+' '+K.t('Siedler zugewiesen.')+profit+' '+K.t('Klicke, um die nächste Quelle zu finden.')]
    }
    describe(k){
      const g=this.game,b=this.app.first(),t=this.t
      if(k.startsWith('res-'))return this.economyTip(k.slice(4))
      if(k==='relicBook'){
        const items=g.guide(),found=items.filter(r=>r.state!=='unknown').length,stored=items.filter(r=>r.owned).length
        const title=stored===items.length?K.t('Klöster schützen'):K.t('Reliquien finden')
        return [title,found+' '+K.t('von')+' '+items.length+' '+K.t('entdeckt,')+' '+stored+' '+K.t('im Bündnis gesichert. Deine Klöster liefern')+' '+g.storedGold().income+' '+K.t('Gold pro Spielminute.')]
      }
      if(k.startsWith('queue-')){
        const q=b?.queue?.[Number(k.slice(6))]
        if(q)return [K.phrase('{0} · {1} abbrechen',orderKind(q.type),K.title(q)),K.t('Du erhältst die Kosten vollständig zurück.')]
      }
      if(k==='workers'||k==='army'){
        const {shelter,ferry}=this.app.passengers()[k]
        const [title,desc,hot]=commonTips[k]
        const partner=k==='army'&&this.app.net?.shared?' '+K.t('Die Aufträge deines Mitspielers bleiben bestehen.'):''
        if(shelter||ferry){
          const info=[shelter?shelter+' '+K.t('in Gebäuden'):'',ferry?ferry+' '+K.t('auf Fähren'):''].filter(Boolean).join(' · ')
          return [title,info+K.t('. Wählt die Personen im Freien. Sind alle drinnen, springst du zum Gebäude oder zur Fähre.')+partner,hot]
        }
        if(partner)return [title,desc+partner,hot]
      }
      if(k==='target'){
        const goal=K.victoryRules[g.settings.victory]
        return [goal.name,goal.desc+' '+K.t('Klicke, um zwischen bekannten Gegnern zu wechseln.'),K.t('Ende')]
      }
      if(k==='eras')return [roman[t.age]+' · '+ages[t.age].name,K.t('Zeige alle Zeitalter und ihre Voraussetzungen. Jeder Aufstieg stärkt das Dorfzentrum und beschleunigt die Rohstoffgewinnung.'),'U']
      if(k==='speed'&&g.settings.autoPace)return [K.t('Tempo je Zeitalter'),g.settings.eraPace.slice(0,g.maxAge).map((v,i)=>K.roman[i+1]+' · '+K.speedLabel(v)).join('   ')+K.t('. F4 gilt bis zum nächsten Aufstieg.'),'F4']
      if(k==='speed'&&!g.started)return [K.t('Das Tal wartet'),K.t('Der erste Befehl setzt die Partie in Gang. Mit einem Klick hier wechselst du das Spieltempo.'),'F4']
      if(k==='pause'&&(this.app.paused||!g.started))return [K.t('Spiel starten'),K.t('Lass die Spielzeit laufen.'),'P']
      if(k==='new')return [K.t('Neue Partie'),K.t('Lege Karte, Völker, Spielziel und Schwierigkeit fest.')]
      if(k==='circle')return [K.t('Schutzkreis'),K.t('Heiler bleiben in der Mitte. Schützen bilden einen Ring um sie, andere Truppen stehen aussen.')]
      if(K.formations[k])return [K.formations[k],K.t('Gruppe neu aufstellen. An Engstellen wechselt sie vorübergehend in eine Kolonne.')]
      if(k.startsWith('stance-'))return [K.stances[k.slice(7)],({aggressive:K.t('Verfolgt entdeckte Gegner.'),defensive:K.t('Verteidigt die Umgebung und kehrt zurück.'),passive:K.t('Greift nur auf Befehl an.'),stand:K.t('Verlässt den aktuellen Platz nicht.')})[k.slice(7)]]
      if(g.settings.strategy){
        if(k==='strike')return [K.t('Angreifen'),K.t('Greift den nächsten sichtbaren Feind oder ein Gebäude an. Ist niemand in der Nähe, wählst du das Ziel auf der Karte.')]
        if(k==='battleMore')return this.app.battleMore?[K.t('Zurück'),K.t('Zurück zu Angreifen, Vorrücken und Taktik.')]:
          [K.t('Weitere Befehle'),K.t('Einzelziel, Gebiet, Dorf und weitere Befehle.')]
        if(k==='raidVillage')return [K.t('Dorf angreifen'),K.t('Markiere das Dorf auf der Karte. Deine Truppen greifen sichtbare Feinde und Gebäude im ganzen Dorf an.')]
        if(k==='focusAttack')return [K.t('Ziel angreifen'),K.t('Deine Truppen greifen zuerst dieses Ziel an. Weitere Ziele mit Umschalt + Rechtsklick anhängen.')]
      }
      if(commonTips[k])return commonTips[k]
      return [k,'']
    }
    showTip(button){
      if(!button.isConnected||this.page)return
      const k=button.dataset.tip,g=this.game
      let name='',desc='',hot='',cost=null,time=0,error='',notice='',comparison=''
      if(k.startsWith('act-')){
        const a=this.actions[+k.slice(4)]
        if(!a)return
        hot=a.key||''
        if(a.spec){
          name=a.spec.name;desc=a.spec.desc;cost=a.spec.cost;time=g.orderTime(g.me,a.id,a.spec);error=a.error
          if(a.id==='age')name=K.t('Aufstieg zur')+' '+name
          if(a.cat==='queue'){name=orderKind(a.id)+' · '+name;notice=purpose(a.id);comparison=K.comparison(g,a.id,true)}
          if(a.id==='keeps')desc=K.t('Alle jetzigen und künftigen Wachtürme erhalten 280 Lebenspunkte, 40 Reichweite und 8 Grundangriff zusätzlich.')
          if(a.source)notice=K.t('Startet in der')+' '+buildings[a.source].name+' '+K.t('und gilt für dein ganzes Reich.')
          if(a.done){cost=null;time=0;error='';notice=K.t('Abgeschlossen · gilt für dein ganzes Reich.')}
          if(a.order){cost=null;time=0;error='';notice=K.t('In Auftrag ·')+' '+buildings[a.order.b.type].name+' '+K.t('· über die Auftragsleiste abbrechen.')}
          if(a.cat==='plan')notice=K.t('Bauzeit mit einem Siedler')
          if(a.id==='house'&&g.cap(g.me)===g.limit)notice=K.t('Grenze von')+' '+g.limit+' '+K.t('erreicht. Das Haus dient als Reserve.')
          if(isUnit(a.id))notice=K.t('Bildet eine neue Einheit aus. Umschalt + Klick für fünf Aufträge')
          if(a.spec.dwelling&&this.app.list().length>1)notice=K.t('Mit Umschalt für alle passenden Häuser')
          if(time&&this.app.speed!==1){
            const duration=K.t('Bei')+' '+K.speedLabel(this.app.speed)+' '+K.t('rund')+' '+Math.round(time/this.app.speed)+' '+K.t('s in Echtzeit')
            notice=notice?notice+'. '+duration:duration
          }
        }else if(a.cat==='flock'){
          name=a.name;desc=a.desc;error=a.error;cost=a.cost
        }else if(a.cat==='trade'){
          name=a.name;desc=a.desc;error=a.error
        }else{const v=this.describe(a.id);name=v[0]===a.id?a.name:v[0];desc=a.desc||v[1];error=a.error}
      }else{
        ;[name,desc,hot]=this.describe(k)
        if(hot)hot=K.getKey(this.app,'global',k,hot)
      }
      if(!name)return
      this.tooltip=button
      this.shortages(cost)
      const box=$('tooltip')
      box.innerHTML='<div class="tipHead"><b>'+name+'</b>'+(hot?'<kbd>'+K.t(hot)+'</kbd>':'')+'</div>'+
        (cost?'<div class="cost">'+costRow(cost,this.t)+'<span>'+icon('time')+Math.ceil(time)+' s</span></div>':'')+
        '<div>'+desc+'</div>'+comparison+(notice?'<small>'+notice+'</small>':'')+(error?'<div class="warn">'+error+'</div>':'')
      this.placeTip(button.getBoundingClientRect())
    }
    placeTip(rect){
      const box=$('tooltip');box.hidden=false
      const x=clamp(rect.left+(rect.width-box.offsetWidth)/2,9,innerWidth-box.offsetWidth-9)
      const y=rect.top>box.offsetHeight+28?rect.top-box.offsetHeight-14:rect.bottom+14
      box.style.left=x+'px';box.style.top=clamp(y,5,innerHeight-box.offsetHeight-8)+'px'
    }
    hideTip(){clearTimeout(this.timer);this.tooltip=null;$('tooltip').hidden=true}
    actionList(list,template=null){
      const {result, messages}=K.withReasons(()=>this.buildActions(list,template))
      for(const a of result)if(a.error){
        const reason=messages.get(a.error)
        a.shortage=reason?.key===K.shortage
        if(a.shortage)a.deficit=reason.args[0]
      }
      return result
    }
    buildActions(list,template){
      if(this.app.net?.watch)return []
      const g=this.game,t=this.t,b=list[0],actions=[],app=template||this.app,me=g.me
      const classic=app.scheme==='classic',tab=app.tab
      const append=a=>{actions.push(a);return a}
      const add=(id,name,image,key,special=false)=>append({id,name,image,key,special,cat:'basic'})
      const train=(id,key,name='',image='',special=false,producers=null)=>{
        const spec=isUnit(id)?g.adjustPrice(g.level(id,me),id,me):g.priceFor(id,me)
        if(spec?.dwelling)image=(spec.dwelling===1?'houseLoft':'houseFloor')+Math.max(t.age,spec.age)
        if(!spec)return
        const label={watch:K.t('Wache'),patrols:K.t('Patrouille'),barrow:K.t('Schubkarre'),longbow:K.t('Langbogen'),riders:K.t('Reiterei'),blades:K.t('Aufwerten'),imperials:K.t('Reichsgarde'),medicine:K.t('Heilkunde'),heavy:K.t('Verstärken'),mail:K.t('Rüstung'),royal:K.t('Garde'),volley:K.t('Doppelschuss')}
        const group=producers||list.filter(o=>o.team===me&&o.type===b.type&&o.done)
        const detail={}
        const error=group.some(o=>!g.canQueue(o,id))?'':g.canQueue(group[0]||b,id,false,detail)
        if(actions.some(a=>a.key===key))key=['D','X','J','K'].find(k=>!actions.some(a=>a.key===k))
        return append({id,name:name||label[id]||spec.name,image:image||g.art(id),key,special,spec,cat:'queue',error,...detail})
      }
      const home=()=>add('locate',K.t('Dorf'),'hall','H')
      const rally=()=>add('rally',K.t('Treffpunkt'),'rallyFlag',actions.some(a=>a.key==='T')?'R':'T')
      const build=()=>add('build',K.t('Wirtschaft'),'hammer',classic?'B':'Q')
      const military=()=>add('military',K.t('Wehrbau'),'castle',classic?'V':'W')
      const council=()=>add('council',K.t('Kronrat'),'treaty','F8')
      const stop=()=>add('halt',K.t('Stopp'),'stop','G')
      const remove=()=>add('demolish',K.t('Abreissen'),'remove','Entf')
      const placing=buildings[app.mode?.plan]
      const material=()=>{
        if(g.settings.marches&&t.age>=2){
          const stone=['gate','wall'].includes(app.mode.plan)
          add('swapMaterial',stone?K.t('Holz wählen'):K.t('Stein wählen'),stone?'wood':'stone','M')
        }
      }
      if(app.mode?.id==='quarter'){
        add('turnQuarter',K.t('Drehen'),'hammer','R')
        add('flexQuarter',K.t('Belegte auslassen'),'flag','T',!!app.view.quarter?.flex)
        add('plans',K.t('Bauplan'),'book','B')
        add('back',K.t('Zurück'),'back','Esc')
      }else if(app.view.sketching||['erasePlan','movePlan'].includes(app.mode?.id)){
        add('plans',K.t('Bauplan'),'hammer','B')
        add('advice',K.t('Beratung'),'book','W')
        add('back',K.t('Zurück'),'back','Esc')
      }else if(placing?.line){
        if(g.settings.heritage&&g.has(me,'hall')&&!app.view.sketching)add('villageWall',app.view.ring?K.t('Freie Linie'):K.t('Dorfwall'),'hall','R',app.view.ring)
        material()
        add('includeGate',app.view.withGate?K.t('Ohne Tor'):K.t('Mit Tor'),app.view.withGate?app.mode.plan:placing.gateType,'T',app.view.withGate)
        add('back',K.t('Zurück'),'back','Esc')
      }else if(placing?.gateFor){
        add('wallWithGate',K.t('Mit Mauer'),placing.gateFor,'T')
        material()
        add('flip',K.t('Drehen'),app.mode.plan,'R')
        add('back',K.t('Zurück'),'back','Esc')
      }else if(K.buildKeys[tab]){
        for(const [type,keys] of Object.entries(buildKeys[tab])){
          if(buildings[type].edition&&!(g.settings.edition>=buildings[type].edition))continue
          if(buildings[type].living&&!g.valley)continue
          const short={pasture:K.t('Weide'),trestle:K.t('Brücke'),road:K.t('Strasse'),paving:K.t('Pflaster'),house:K.t('Haus'),range:K.t('Schiessplatz'),barracks:K.t('Kaserne'),tower:K.t('Wachturm'),mine:K.t('Berglager')}
          actions.push({id:type,name:type==='hall'?K.t('Zentrum'):short[type]||buildings[type].name,image:g.art(type),
            key:keys[app.classicBuild?1:0],cat:'plan',spec:g.buildSpec(me,type),error:g.canBuild(me,type)})
        }
        if(tab==='build')add('moreBuild',K.t('Weitere'),'university','X')
        if(tab==='special'){
          const k=g.nation()?.workplace
          if(g.settings.dynasty&&k)actions.push({id:k,name:buildings[k].name,image:k,key:'F',cat:'plan',spec:g.buildSpec(me,k),error:g.canBuild(me,k)})
          add('build',K.t('Wirtschaft'),'hammer','B');add('military',K.t('Wehrbau'),'castle','V')
          add('back',K.t('Zurück'),'back','Esc')
        }
      }else if(tab==='tactics'&&b?.kind==='unit'){
        const modern=g.settings.edition>=101
        if(!modern||app.formationPage||template)for(const [i,id] of Object.keys(K.formations).entries())add(id,K.formations[id],['guard0','spear0','archer0','shield','rider0','healer0'][i],['Q','W','E','Y','X','C'][i],b.formation===id)
        if(!modern||!app.formationPage||template){
          for(const [i,id] of Object.keys(K.stances).entries())add('stance-'+id,K.stances[id],['swords','shield','tower','back'][i],['A','S','D','F'][i],(b.stance||'aggressive')===id)
          add('patrol',K.t('Patrouille'),'scout0','R')
          add('escort',K.t('Bewachen'),'trader','T')
          if(modern&&(template||list.some(u=>!u.guardPost&&K.musterTypes.includes(u.type)&&units[u.type].attack)))add('field-station',K.t('Dorfwache'),'tower','G')
          if(modern&&!template&&b.guardPost)add('field-take-'+b.guardPost,K.t('Wache mitnehmen'),'guard0','M')
        }
        if(modern)add('formations',app.formationPage?K.t('Taktik'):K.t('Formationen'),app.formationPage?'back':'helm','B')
        add('back',K.t('Zurück'),'back','Esc')
      }else if(tab==='barter'&&b?.type==='market'){
        for(const sell of [false,true])for(const [i,k] of ['food','wood','stone'].entries()){
          const rate=g.rates(me,k)
          const name=(sell?'−':' +')+names[k]+' · '+(sell?rate.sell:rate.buy)+' G'
          const desc=sell?K.t('Verkaufe 100')+' '+names[k]+' '+K.t('für')+' '+rate.sell+' '+K.t('Gold.'):K.t('Kaufe 100')+' '+names[k]+' '+K.t('für')+' '+rate.buy+' '+K.t('Gold.')
          actions.push({id:k,cat:'trade',key:(sell?['A','S','D']:['Q','W','E'])[i],sell,name,desc,image:k,
            error:g.paying(me,sell?{[k]:100}:{gold:rate.buy})})
        }
        add('back',K.t('Zurück'),'back','Esc')
      }else if(t.out&&!template){
        council();add('target',K.t('Ziele'),'swords','End')
      }else if(!b){
        home();build();military();council()
      }else if(g.hostile(me,b.team)){
        if(g.fieldArmy(me).some(o=>units[o.type].attack))add('strike',g.settings.reigns?K.t('Ziel angreifen'):K.t('Angreifen'),'swords','E')
      }else if(b.kind==='shoal'){
        if(g.sea)add('findBoat',K.t('Fischer rufen'),'fishing','Q')
        if(g.bankSpot(b))add('findBank',K.t('Uferfischerei'),'villager0','W')
        home()
      }else if(b.kind==='relic'){
        add('collectRelic',K.t('Bergen'),'healer0','Q');home()
      }else if(b.kind==='node'){
        const saved=t.savedTrees?.includes(b.id)
        if(g.settings.edition>=101&&K.goods[b.type]==='wood'&&(saved||g.treeLinks(me,b).length)){
          add('watch-tree-'+b.id,K.t('Waldanschluss prüfen'),'wall','E')
          add((saved?'watch-free-':'watch-protect-')+b.id,saved?K.t('Baum freigeben'):K.t('Baum schützen'),'shield','T',saved)
        }
        if(!b.leader&&!saved){
          add('assign',b.claimed?K.t('Sammeln'):K.beast(b)?K.t('Jagen'):K.t('Zuweisen'),'villager0','Q')
          if(b.type==='sheep'&&!b.claimed)add('fetchSheep',K.t('Herde holen'),'scout0','W')
          add('unassign',K.t('Abziehen'),'back','X')
        }
        home()
      }else if(b.team!==me){
        if(b.team>=0&&g.settings.open)council()
      }else if(b.kind==='unit'){
        if(list.every(K.sailing)){
          if(list.every(o=>o.type==='fishing')){add('autoFish',K.t('Fischen'),'fish','Q');add('fish',K.t('Fangstelle'),'fishing','W')
            if(g.settings.dynasty)add('netPen',K.t('Fischzucht'),'netFarm','E')
          }
          if(list.every(o=>o.type==='merchant')){add('seaRoute',K.t('Seeroute'),'dock','Q');council()
            if(g.settings.dynasty)add('freight',K.t('Laden ·')+' '+names[b.freight||'gold'],b.freight==='mixed'?'trader':b.freight||'gold','W')
          }
          if(list.every(o=>o.type==='ferry')){
            if(list.some(o=>o.passengers?.length))add('land',K.t('Anlanden'),'flag','Q',true)
            add('passengers',K.t('Passagiere'),'villager0','W')
          }
          if(list.every(o=>o.type==='blastShip'))add('fireBlast',K.t('Sprengen'),'blastShip','Q')
          if(list.every(o=>units[o.type].attack)){
            add('assault',K.t('Vorrücken'),'flag','R')
            if(g.settings.captains)add('escort',K.t('Geleitschutz'),'ferry','E')
            add('stand',K.t('Halten'),'shield','V')
          }
          stop()
        }else if(list.every(o=>o.type==='villager')){
          build();military();add('fix',K.t('Reparieren'),'house','E');add('automatic',K.t('Arbeiten'),'food','Z');stop()
          if(g.settings.frontier)add('care',list.every(u=>u.job==='care'||u.afterDeposit?.job==='care')?K.t('Wartung aus'):K.t('Wartung'),'hammer','N')
        }else if(list.every(o=>o.type==='king')){
          home();stop()
        }else if(list.every(o=>o.type==='trader')){
          add('route',K.t('Handelsweg'),'market','Q');council();stop()
        }else{
          if(list.every(o=>o.type==='scout')){
            add('explore',K.t('Erkunden'),'scout0','Q');add('herd',K.t('Herde holen'),'sheep','W')
          }
          if(list.every(o=>o.type==='onager'))add('groundShot',K.t('Bodenschuss'),'onager','Q')
          if(list.every(o=>o.type==='engine'))add('deploy',b.deployed?K.t('Abbauen'):K.t('Aufstellen'),b.deployed?'engine':'engineReady','Q')
          if(list.some(o=>o.type==='healer')&&(template||!g.settings.marches||list.every(o=>o.type==='healer')||list.some(o=>o.relic))){
            add('heal',K.t('Heilen'),'healer0','W')
            const holding=list.some(o=>o.relic)
            if(g.relics.length)add(holding?'enshrine':'relic',holding?K.t('Ins Kloster'):K.t('Bergen'),'relic','Q')
            if(g.settings.dynasty&&holding)add('releaseRelic',K.t('Ablegen'),'shrine','D')
            actions.push({id:'convert',name:K.t('Bekehren'),cat:'basic',image:'book',key:'C',
              error:g.conversionIssue(me,list),desc:K.t('Klicke auf einen feindlichen Siedler oder Soldaten. Der Heiler braucht sechs ungestörte Sekunden, gegen Standhaftigkeit neun.')})
          }
          if(list.some(o=>units[o.type].attack)){
            if(!g.settings.strategy)add('assault',K.t('Vorrücken'),'flag','R')
            const from=actions.length
            add('strike',g.settings.strategy?K.t('Angreifen'):g.settings.reigns?K.t('Dorf angreifen'):K.t('Angreifen'),'swords','E',true)
            if(g.settings.reigns){
              add('secure',K.t('Gebiet sichern'),'shield',actions.some(a=>a.key==='D')?'K':'D')
              add('focusAttack',K.t('Ziel angreifen'),g.settings.strategy?'target':'archer0','Z')
              if(g.settings.strategy)add('raidVillage',K.t('Dorf angreifen'),'hall','N')
              if(template||app.net&&!app.net.watch&&(K.sharedRealm(g)||g.allies(me).some(t=>g.humans.includes(t.id)))){
                const plan=add('planAttack',K.t('Gemeinsam'),'treaty','T')
                const issue=!template&&K.attackStanceIssue(list)
                if(issue)plan.error=K.t(issue)
              }
            }
            if(g.peaceLeft())for(const a of actions.slice(from))a.error=g.truceText()
            if(g.settings.strategy)add('assault',K.t('Vorrücken'),'flag','R')
          }
          add('tactics',K.t('Taktik'),'helm','A');add('stand',K.t('Halten'),'shield','V')
          if(actions.length<4)add('retreat',K.t('Rückzug'),'back','Z')
          stop()
        }
        if(g.settings.dynasty&&list.every(o=>o.type==='villager'||o.type==='fishing')){
          add('deliverNow',K.t('Abliefern'),'food','D')
          add('seekRefuge',K.t('Schutz suchen'),'tower','S')
          if(list.some(o=>o.job==='shelter'))add('resumeShift',K.t('Zur Arbeit'),'villager0','R')
        }
        if(list.some(K.canBoard)){
          if(list.every(u=>u.type==='villager'||u.type==='king'))add('shelter',K.t('Zuflucht'),'tower','T')
          if(g.sea&&actions.length<10&&g.people(me,'ferry').length)add('embark',K.t('Einsteigen'),'ferry','X')
        }
        if(list.every(o=>K.dismissable(o,me)))add('dismiss',K.t('Entlassen'),'dismiss','Entf')
      }else if(!b.done){
        add('further',K.t('Mitbauen'),'villager0','Q');add('cancelSite',K.t('Abbrechen'),'cross','X')
        if(b.wallRun&&g.wallRun(b).length>1)add('cancelRun',K.t('Rest stoppen'),b.type,'R')
      }else if(list.length>1&&list.every(o=>K.isBarrier(o.type))){
        if(list.every(o=>o.type==='palisade'||o.type==='woodGate')){
          const spec={name:K.t('Mauerzug verstärken'),desc:K.t('Die Auswahl wird aus Stein neu gebaut. Tore und ihre Verriegelung bleiben erhalten.'),...g.reinforcementCost(list)}
          const error=t.age<2?K.t('Verfügbar ab der Gildenzeit.'):g.paying(me,spec.cost)
          actions.push({id:'reinforce',name:K.t('Verstärken'),key:'A',image:'wall',spec,cat:'basic',error})
        }
        if(!g.settings.heritage){military();home()}
        remove()
      }else if(list.some(o=>o.type!==b.type)){
        build();military();home()
        if(!list.some(o=>o.type==='hall'))remove()
      }else if(K.commandDeck.canShow(g,b,list)){
        K.commandDeck.fill(g,b,{train,add,classic,template})
      }else{
        const spec=buildings[b.type]
        if(b.type==='hall'){
          train('villager',classic?'C':'Q')
          if(g.settings.dynasty&&(template||g.has(me,'mill')))add('fields',K.t('Äcker'),'field','E')
          add('build',K.t('Bauen'),'hammer','B')
          if(t.age<g.maxAge)train('age','Z',K.t('Aufstieg'),'crown',true)
          else add('technology',K.t('Zeitalter'),'crown','U')
          rally()
          add('bell',t.alarm?K.t('Entwarnung'):K.t('Dorfglocke'),'townBell','A',t.alarm)
          if(g.settings.dynasty&&(template||g.list(me).some(b=>b.garrison?.some(u=>u.type==='villager'||u.type==='fishing'))||g.people(me).some(u=>u.job==='shelter')))add('resumeShift',K.t('Alle zur Arbeit'),'villager0','R')
          if(!t.learned.includes('loom'))train('loom','D')
          if(t.age>=2&&!t.learned.includes('basket'))train('basket','S')
          if(g.settings.dynasty)for(const {k,slot} of g.studies(b,!!template)){
            if(!['loom','basket'].includes(k)&&techs[k].age<=t.age)train(k,slot==='basket'?'S':'W')
          }
        }else if(b.type==='house'){
          if(g.settings.housing&&!g.settings.heritage){
            const stages=list.filter(h=>h.done&&!h.queue.length).map(h=>g.houseStep(h))
            const next=stages.includes('loft')?'loft':stages.find(Boolean)||list.map(h=>g.houseStep(h)).find(Boolean)
            if(next){
              const gain=g.growth(me,next)
              train(next,'Q',(next==='loft'?K.t('Dach'):K.t('Etage'))+(gain?' +'+gain:''),'',true)
            }
          }
          if(!g.settings.heritage){add('build',K.t('Wirtschaft'),'hammer','B');military();home()}
        }else{
          const old={fishing:'F',ferry:'B',galley:'G',merchant:'M',spear:'P',skirm:'P',engine:'W',border:'E',warden:'E',woodland:'E',rider:'E',guard:'S',knight:'N',scout:'T',archer:'A',healer:'T',trader:'T',ram:'R'}
          for(const [i,k] of g.training(b).entries()){
            const obj=g.level(k,me)
            const label=k==='trader'?K.t('Karren'):obj.name.length>11?({merchant:K.t('Handel'),guard:K.t('Infanterie'),scout:K.t('Reiter'),healer:K.t('Heiler'),ram:K.t('Ramme')})[k]||obj.name:obj.name
            train(k,classic?(old[k]||'QWERXZ'[i]):'QWERXZ'[i],label)
          }
          if(g.settings.frontier&&b.type==='chapel'&&(template||g.relics.some(r=>r.temple===b.id)))add('reliquary',K.t('Entnehmen'),'shrine','W')
          if(b.type==='dock')council()
          if(b.type==='market'){add('barter',K.t('Tauschen'),'gold','W');council()}
          const keys=spec.train?'ASDFJXCVKL':'QWERASDFXCVJKL'
          if(g.settings.edition>=101)K.commandDeck.studies(g,b,keys,train)
          else for(const [i,{k}] of g.studies(b,!!template).entries()){
            train(k,keys[i],'','',!!techs[k].line)
          }
          if(spec.train&&b.type!=='market')rally()
          if(b.type==='farm'){
            if(b.amount>0)add('farm',K.t('Ernten'),'food','Q')
            else if(!g.settings.heritage)add('sow',K.t('Neue Saat'),'field','Q')
          }
          if(b.type==='pasture'){
            const flock=(id,name,image,key,desc,cost)=>actions.push({id,name,image,key,cat:'flock',desc,cost,error:template?'':g.breedError(b,id)})
            flock('collect',K.t('Eintreiben'),'sheep','Q',K.t('Hole freie Schafe in Sichtweite aus der Umgebung auf die Weide.'))
            flock('buy',K.t('Zuchtpaar'),'pasture','A',K.t('Kaufe zwei Schafe. Zwei oder mehr Tiere bekommen alle 70 Sekunden Nachwuchs.'),K.breedCost)
            flock('release',K.t('Freilassen'),'sheep','E',K.t('Ein Schaf verlässt die Weide. Ein Siedler kann es für bis zu 125 Nahrung ernten.'))
            flock('auto',b.autoBreed?K.t('Verkauf an'):K.t('Verkauf aus'),'foodCart','R',K.t('Verkaufe jedes neugeborene Lamm automatisch für 62 Nahrung. Die übrigen Tiere bleiben auf der Weide.'))
          }
          if(b.type==='mill'&&g.settings.dynasty)add('fields',K.t('Äcker'),'field','E')
          if(b.type==='mill'&&!g.settings.heritage)add('autoSeed',t.autoSeed?K.t('Saat an'):K.t('Saat aus'),'field','A',t.autoSeed)
          if(spec.gateFor)add('gateLock',b.locked?K.t('Freigeben'):K.t('Sperren'),b.type+(b.locked?'Open':'Locked'),'Q')
          if(list.length===1&&K.isBarrier(b.type)){
            const replace=(id,type,name,key)=>actions.push({id,name,key,image:g.art(type),spec:buildings[type],cat:'basic',error:g.canBuild(me,type,b)})
            if(b.wallRun&&g.wallRun(b).length>1)add('selectWall',K.t('Mauerzug'),spec.gateFor||b.type,'R')
            if(spec.line)replace('insertGate',spec.gateType,K.t('Tor einbauen'),'T')
            if(b.type==='palisade'||b.type==='woodGate')replace('reinforce',spec.line?'wall':'gate',K.t('Verstärken'),'A')
          }
          if(!spec.train&&!spec.research&&!g.settings.heritage){
            if(!actions.length)build()
            military();if(!K.isBarrier(b.type)||actions.length<4)home()
          }
        }
        if(b.garrison?.length)add('leave',K.t('Heraus'),'back',classic&&b.type==='dock'?'V':'G')
        if(b.hp<g.stats(b).max-.5)add('repair',K.t('Reparieren'),'hammer','Y')
        if(b.type!=='hall'||b.id!==t.home)remove()
      }
      if(g.settings.strategy&&b?.team===me&&b.kind==='unit'&&actions.some(a=>a.id==='strike')){
        // Keep advanced keys live without forcing an extra click for power
        // users. The same full set drives key preferences and the help.
        const tucked=['secure','focusAttack','raidVillage','dismiss','embark','releaseRelic','herd']
        if(g.settings.edition>=101)tucked.push('assault')
        const more=!!app.battleMore
        for(const a of actions)a.tucked=tucked.includes(a.id)!==more
        add('battleMore',more?K.t('Zurück'):K.t('Mehr'),more?'back':'book','Y')
      }
      return template?actions:K.applyKeys(app,list,actions)
    }
    houseGrowth(b){
      const g=this.game,t=this.t,bonus=g.places(b)-K.homeSize[t.age]
      const steps=K.homeSize.slice(1,g.maxAge+1).map((cap,i)=>
        '<span'+(i+1===t.age?' aria-current="step"':'')+'><i>'+roman[i+1]+'</i><b>'+(cap+bonus)+'</b></span>').join('')
      return '<div class="life"><strong>'+K.t('Wohnplätze je Zeitalter')+'</strong><div>'+steps+'</div></div>'
    }
    groupedOrders(actions,b){
      const growth=b.type==='house'?this.houseGrowth(b):''
      // Keep the original indices so clicks and bindings stay in sync.
      const groups={train:[],orders:[],study:[],advance:[],utilities:[],remove:[]}
      const hasRally=actions.some(a=>a.id==='rally')&&actions.some(a=>a.id==='demolish')
      const names={train:K.t('Ausbildung'),orders:K.t('Befehle'),study:K.t('Forschung'),advance:K.t('Zeitalter'),utilities:K.t('Gebäude',true),remove:K.t('Abriss')}
      actions.forEach((a,i)=>{
        const section=hasRally&&(a.id==='rally'||a.id==='demolish')?'utilities':a.id==='demolish'?'remove':a.id==='age'||a.id==='technology'?'advance':
          a.cat!=='queue'?'orders':isUnit(a.id)?'train':'study'
        groups[section].push(this.actionMarkup(a,i,true))
      })
      return growth+Object.entries(groups).map(([section,items])=>{
        const n=items.length
        if(!n)return ''
        const cols=section==='utilities'?n:Math.ceil(n/2),tall=n===1&&['train','advance'].includes(section)
        const weight=section==='utilities'?(n===2?1.22:.63):section==='remove'?.68:section==='orders'?cols:section==='advance'?1:cols*1.16
        return '<div class="commandBand '+section+(tall?' main':'')+(actions.length>8?' dense':'')+
          '" role="group" aria-label="'+names[section]+'" style="--columns:'+cols+';--weight:'+weight+
          ';--rows:'+(n>1&&section!=='utilities'?2:1)+'" data-count="'+n+'"><span class="bandName" aria-hidden="true">'+names[section]+'</span>'+items.join('')+'</div>'
      }).join('')
    }
    actionMarkup(a,i,grid=false){
      const blocked=a.error&&!a.shortage
      const key=a.key?'<span class="key'+(a.custom?' remapped':'')+'">'+K.t(a.key)+'</span>':''
      const art=svgPaths[a.image]?icon(a.image):img(a.image)
      const cls=(a.special?' special':'')+(['guard0','archer0','villager0'].includes(a.image)?' portraitTile':'')
      const kind=a.cat==='queue'?orderKind(a.id):''
      const tag=kind?'<small class="orderKind">'+kind+'</small>':''
      const desc=[kind&&purpose(a.id),a.hint].filter(Boolean).join(' · ')
      const attrib=kind?' data-kind="'+kind+'" aria-description="'+desc+'"':''
      const state=a.done?' learned':a.order?' pending':blocked?' blocked':a.error?' short':''
      const lock=blocked&&!a.order?'<span class="lock">'+icon(this.t.learned.includes(a.id)?'check':'lock')+'</span>':''
      const name=a.elite?units[a.id].name:a.name
      const label=a.id==='age'?K.t('Stufe')+' '+roman[this.t.age+1]:buttonWords[name]||name
      return '<button class="action'+(a.id==='strike'?' launchAttack':'')+(a.id==='demolish'?' removeBuilding':'')+state+'"'+attrib+' data-do="act-'+i+'" data-tip="act-'+i+'" aria-label="'+a.name+'">'+
        '<span class="tile'+cls+'">'+art+(grid?'':key)+lock+'</span><label>'+tag+
        (a.band?K.commandDeck.details(a,label):label)+'</label>'+(grid?key:'')+'</button>'
    }
    summary(list){
      const b=list[0],g=this.game,t=this.t
      if(this.app.tab==='build'||this.app.tab==='military'){
        const def=this.app.tab==='military'
        return {name:def?K.t('Wehrbau'):K.t('Wirtschaft'),image:def?'castle':'hammer',desc:def?K.t('Mauern mit der Maus ziehen.'):K.t('Wähle einen Bauplan.'),land:def}
      }
      if(!b)return {name:K.gameTitle,image:'crest',desc:K.t('Klicke ein Gebäude an oder umrahme Einheiten.')}
      const count=list.length
      if(b.kind==='shoal')return {name:b.pen?K.t('Fischzucht'):K.t('Fischschwarm'),image:b.pen?'netFarm':'fish',desc:g.bankSpot(b)?K.t('Uferfischerei · Rechtsklick mit einem Siedler.'):K.t('Weise ein Fischerboot zu.'),stats:stat('food',Math.ceil(b.amount)+' '+K.t('Nahrung'),K.t('Fang'))}
      if(b.kind==='relic')return {name:K.t('Reliquie'),image:'relic',desc:K.t('Ein Ordensheiler bringt sie ins Kloster. Dort liefert sie')+' '+g.relicGoldPerMinute(g.me)+' '+K.t('Gold je Minute.')}
      if(b.kind==='post'){
        const site=g.landmark(b)
        return {name:site?K.placesOfInterest[site.type].name:K.t('Handelsposten'),image:site?.type||'post',desc:K.t('Frei für alle Handelskarren.'),land:true}
      }
      if(b.kind==='node'){
        const k=goods[b.type],n=g.people(g.me,'villager').filter(u=>u.target===b.id).length
        if(g.settings.frontier&&b.claimed&&K.beast(b)){
          const busy=g.people(g.me,'villager').some(u=>u.working&&u.target===b.id)
          const left=K.meatTime(g,b)
          return {name:(b.breed?K.herds[b.breed].name:nodeNames[b.type])+' '+K.t('· Erlegt'),image:K.carcass(b),
            desc:(busy?K.t('Wird gesammelt'):K.t('Verschwindet in')+' '+K.fmt(left))+(g.settings.decay?' '+K.t('· −1 pro Sekunde'):''),
            stats:stat(k,Math.ceil(b.amount)+' '+names[k],K.t('Jagdbeute'))}
        }
        return {name:b.breed?K.herds[b.breed].name:nodeNames[b.type],image:b.breed?b.breed+'4':b.type,desc:b.leader?K.t('Folgt dem Späher'):(n===1?K.t('1 Siedler zugewiesen'):K.phrase('{0} Siedler zugewiesen',n))+(b.claimed&&g.settings.decay?' '+K.t('· −1 pro Sekunde'):''),stats:stat(k,Math.ceil(b.amount)+' '+names[k],names[k])}
      }
      const spec=buildings[b.type]||g.level(b.type,b.team),s=g.stats(b)
      let image=g.art(b.type,b.team,b),name=spec.name,desc='',stats=''
      if(count===1){
        if(b.kind==='building'&&!b.done){
          image='site'
          const hands=g.people(b.team,'villager').filter(u=>u.job==='build'&&u.target===b.id).length
          const stage=K.siteStage&&g.valley?K.siteStage(b):null
          const label=stage==null?'':K.isStroke(b.type)||['trestle','farm','pasture','dock'].includes(b.type)?K.phrase('Schritt {0}/10',stage+1)+' · ':K.siteSteps[stage]+' · '
          desc=label+(hands?hands+' '+K.t('am Bau'):K.t('Bau ruht'))+' · '+K.percent(Math.floor(b.progress*100))+(g.places(b)?' · '+K.placesText(g.growth(b.team,b.type)):'')
        }else{
          if(b.job==='shelter')desc=K.t('Sucht Zuflucht')
          else if(b.type==='villager'){
            const atWork={gather:(K.t('Sammelt')+' '),deliver:(K.t('Bringt')+' '),build:(K.t('Baut')+' '),repair:(K.t('Repariert')+' '),auto:K.t('Sucht Arbeit'),awaitSeed:K.t('Wartet auf Saat'),idle:K.t('Wartet auf Auftrag'),walk:K.t('Unterwegs'),attack:K.t('Im Kampf')}
            desc=atWork[b.job]||K.t('Unterwegs')
            if(b.job==='care')desc=g.get(b.target)?K.t('Wartung ·')+' '+buildings[g.get(b.target).type].name:g.teams[b.team].resources.wood<.11?K.t('Wartung · Holz fehlt'):K.t('Wartung · bereit')
            if(['gather','deliver'].includes(b.job))desc+=names[b.job==='deliver'?b.cargo:b.pref]
            if(b.job==='gather'&&g.get(b.target)?.kind==='shoal')desc=K.t('Uferfischerei')
            if(['build','repair'].includes(b.job))desc+=buildings[g.get(b.target)?.type]?.name||''
            if(b.job==='build'&&b.team===g.me){
              if(b.sites?.length)desc+=' · '+(b.sites.length+1)+' '+K.t('Baustellen')
              if(b.buildArea&&g.tending(b)&&!b.after?.length)desc+=' → '+K.t('Ernten')
              else if(b.buildReturn&&!b.after?.length)desc+=' → '+(b.buildReturn.job==='care'?K.t('Wartung'):names[b.pref]||K.t('Arbeiten'))
            }
           }else if(b.job==='hunt')desc=K.t('Auf der Jagd')
          else if(b.rescue)desc=b.focus?K.t('Leistet Beistand'):K.t('Zurück zum Posten')
          else if(b.type==='scout'&&b.job==='herd')desc=b.flock?K.t('Bringt')+' '+b.flock.length+' '+K.t('Schafe'):K.t('Sucht die Herde')
          else if(b.type==='dock'||b.type==='merchant'){
            const dock=b.type==='dock'?b:g.get(b.origin),other=b.type==='dock'?g.seaDestination(b):g.get(b.target)
            desc=b.waitingPort?K.t('Wartet auf Hafen')+(b.carry?' · '+b.carry+' '+names[b.cargo||'gold']:''):b.carry?K.t('Rückweg ·')+' '+b.carry+' '+names[b.cargo||'gold']:
              other&&dock?g.realm(other.team)+' · '+g.seaValue(b.team,dock,other)+' '+names[b.freight||'gold']:K.t('Kein Partner am See')
          }else if(b.type==='fishing')desc=(b.waitingPort?K.t('Wartet auf Hafen'):b.inbound?K.t('Liefert Fang'):b.job==='fish'?(b.target?K.t('Fischt'):K.t('Sucht Schwarm')):K.t('Wartet'))+' · '+b.carry+' / '+g.fishCapacity(b.team)
          else if(b.type==='ferry')desc=(b.job==='land'?K.t('Zur Landung'):b.job==='board'?K.t('Nimmt Gruppe auf'):K.t('An Bord'))+' · '+(b.passengers?.length||0)+' / '+g.boatSeats(b)
          else if(b.type==='trader'){
            const dest=g.get(b.target)
            desc=b.waitingForMarket?K.t('Wartet auf neuen Markt'):b.job==='trade'?(b.inbound?K.t('Rückweg mit')+' '+b.carry+' '+K.t('Gold'):g.routeName(dest)+' · '+(dest&&g.get(b.origin)?g.routeValue(g.me,g.get(b.origin),dest)+' '+K.t('Gold'):K.t('Unterwegs'))):K.t('Wartet auf Handelsweg')
          }else if(b.type==='healer')desc=b.waitingForChapel?K.t('Wartet aufs Kloster'):b.relic?K.t('Trägt eine Reliquie'):b.job==='pickup'?K.t('Bergung'):b.job==='convert'?K.t('Bekehrung ·')+' '+Math.ceil(g.conversionSeconds(g.get(b.target))-(b.channel||0))+' s':b.rest>g.clock?K.t('Erholt sich ·')+' '+Math.ceil(b.rest-g.clock)+' s':'+'+s.heal+' '+K.t('Heilung ·')+' '+(b.follow?K.t('Begleitet'):K.t('Automatisch'))
          else if(b.type==='pasture')desc=(b.sheep||0)+' '+K.t('/ 6 Schafe ·')+' '+(b.sheep>=6?K.t('Weide voll'):b.sheep>=2?K.t('Lamm in')+' '+(K.gestation-(b.birth||0))+' s':K.t('Zwei Tiere nötig'))
          else if(b.type==='chapel'){
            const {count,rate,income}=g.storedGold(b.team,b)
            const available=!g.restricted(b.team,'treasury')&&g.settings.dynasty
            const amount=count?count+(count===1?' '+K.t('Reliquie'):' '+K.t('Reliquien')):K.t('Je Reliquie')
            const benefit=available&&rate<45?K.t('Mit Klosterschatz')+' <b>+'+(count||1)*45+'</b>':rate===45?K.t('Klosterschatz aktiv'):''
            desc=g.relics.length?'<span class="shrineFlow"><span>'+amount+' · <b>+'+(count?income:rate)+' '+K.t('Gold/min')+'</b></span>'+
              (benefit?'<span>'+benefit+'</span>':'')+'</span>':K.t('Heilung und Bekehrung')
          }
          else if(b.type==='king')desc=K.t('Schütze deinen König')
          else if(b.type==='wonder')desc=['standard','wonder'].includes(g.settings.victory)?K.t('Verteidige den Palast'):K.t('Wahrzeichen deines Reichs')
          else if(spec.gateFor)desc=b.locked?K.t('Verriegelt'):K.t('Freunde passieren automatisch')
          else if(spec.line)desc=spec.gateType==='woodGate'?K.t('Palisade · Tor mit T'):K.t('Stein · Tor mit T')
          else if(b.type==='farm')desc=b.amount?Math.ceil(b.amount)+' '+K.t('Nahrung ·')+' '+(g.farmer(b)?K.t('In Ernte'):K.t('Siedler zuweisen')):g.settings.heritage?(g.has(b.team,'mill')?K.t('Wartet auf 45 Holz'):K.t('Mühle fehlt')):K.t('Leer · 45 Holz für Saat')
          else if(b.type==='mill'&&g.settings.heritage)desc=K.t('Automatische Saat · 45 Holz')
          else if(b.type==='house'&&g.settings.heritage)desc=g.places(b)+' '+K.t('Wohnplätze')+(t.age<g.maxAge?' '+K.t('· Wächst beim Aufstieg'):'')
          else if(spec.accept&&b.type!=='hall')desc=K.t('Lager für')+' '+spec.accept.map(k=>names[k]).join((' '+K.t('und')+' '))
          else if(b.type==='house')desc=g.places(b)+' '+K.t('Wohnplätze')+(b.floor===2?' '+K.t('· Voll ausgebaut'):b.floor===1?' '+K.t('· Dachausbau'):g.settings.housing&&t.age<2?' '+K.t('· Ausbau ab II'):'')
          else if(b.type==='forge'||(b.type==='university'&&g.settings.heritage)){
            const fields=spec.research.filter(k=>techs[k].age<=g.maxAge&&!g.restricted(b.team,k))
            desc=fields.filter(k=>g.learned(b.team,k)).length+' '+K.t('von')+' '+fields.length+' '+K.t('erforscht')
          }
          else if(b.type==='market'){
            const partner=g.destination(b)
            desc=partner?g.routeName(partner)+' · '+g.routeValue(b.team,b,partner)+' '+K.t('Gold'):K.t('Vorräte mit Gold handeln')
          }
          else if(spec.train&&!spec.attack)desc=b.queue.length?b.queue.length+' '+K.t('in Arbeit'):K.t('Einsatzbereit')
          else stats=stat('swords',s.attack,K.t('Angriff'))+stat('shield',s.pierce==null?s.armor:s.armor+' / '+s.pierce,K.t('Nah- / Fernschutz'))+(s.range>30?stat('target',Math.round(s.range),K.t('Reichweite')):'')
        }
        if(b.type==='engine')desc=b.changing?(b.unfold?K.t('Aufbau')+' ':K.t('Abbau')+' ')+Math.ceil(b.changing)+' s':b.deployed?K.t('Aufgestellt'):K.t('Reisemodus')
        if(g.settings.captains&&b.team===g.me&&K.formationPartner(b.type)&&g.nation(b.team)?.special===b.type)
          desc=(g.partnerNear(b)?'✓ ':'')+K.pairText(b.type,g,b.team)
        if(b.duty)desc=b.duty.kind==='escort'?K.t('Geleitschutz'):K.t('Patrouille ·')+' '+b.duty.points.length+' '+K.t('Stationen')
        if(b.team===g.me&&b.after?.length)desc='+'+b.after.length+' '+(b.after.length===1?K.t('Folgeauftrag'):K.t('Folgeaufträge'))
        if(b.team===g.me&&b.done&&spec.shelter)stats=stat('home',(b.garrison?.length||0)+' / '+g.shelterLimit(b),K.t('Zuflucht'))+stat('swords',s.attack,K.t('Angriff'))+stat('shield',s.pierce==null?s.armor:s.armor+' / '+s.pierce,K.t('Nah- / Fernschutz'))
        if(b.team===g.me&&b.done&&b.type==='hall'){
          const slots=g.shelterSpace(b),garrison=b.garrison?.length||0
          desc=garrison?K.t('Heraus mit')+' '+K.getKey(this.app,'hall','leave','G')+' · '+(slots===1?K.t('1 frei'):slots+' '+K.t('frei')):K.t('Zuflucht ·')+' '+(slots===1?K.t('1 frei'):slots+' '+K.t('frei'))
        }
        if(g.settings.frontier&&b.kind==='building'&&b.team===g.me&&g.entrances().paths.has(b.id))
          desc=(desc?desc+' · ':'')+K.t('Mit Hofweg')
        if(b.team!==g.me)desc=(g.allied(g.me,b.team)?K.t('Verbündet'):g.relations[g.me]?.[b.team]==='enemy'?(g.peaceLeft()?K.t('Gegner · Frieden')+' '+K.fmt(g.peaceLeft()):K.t('Gegner')):K.t('Neutral'))+' · '+g.realm(b.team)
      }else{
        const same=list.every(o=>o.type===b.type)
        const wall=list.every(o=>K.isBarrier(o.type))
        if(!same)image=wall?(spec.gateFor||b.type):b.kind==='building'?'house':'helm'
        name=wall?K.t('Mauerzug'):same?(spec.plural||spec.name):b.kind==='building'?K.t('Gebäude',true):K.t('Trupp')
        desc=count+' '+K.t('ausgewählt')
        if(same&&b.type==='house')desc=count+' '+K.t('Häuser ·')+' '+list.reduce((s,h)=>s+(h.done?g.places(h):0),0)+' '+K.t('Wohnplätze')
        if(wall&&t.age>=2&&list.every(o=>o.type==='palisade'||o.type==='woodGate'))desc+=' · '+costText(g.reinforcementCost(list).cost)
        if(b.formation)desc+=' · '+K.formations[b.formation]
        if(b.stance)desc+=' · '+K.stances[b.stance]
      }
      const task=K.forceStatus(g,list)
      if(task)desc=task
      if(g.settings.marches&&b.team===g.me&&b.done&&K.isBarrier(b.type)&&this.app.view.surveyOf(b).detours.length)
        desc=(K.isGate(b.type)?(b.locked?K.t('Verriegelt'):K.t('Offen'))+' · ':'')+K.t('Umweg möglich · siehe Punkte')
      return {image,name,desc,task,stats,hp:true,red:g.hostile(g.me,b.team),count,land:b.kind==='building',portrait:b.kind==='unit'&&image!=='helm'&&b.type!=='ram'&&b.type!=='knight'&&b.type!=='scout'&&b.type!=='trader'}
    }
    showFields(b){
      const {app,game:g}=this,m=app.mode,el=$('actions')
      if(b?.id!==m.anchor||b.team!==g.me||!b.done||b.hp<=0||app.net?.watch||g.result){
        app.cancel();return false
      }
      this.actions=[];this.otherMaterial=[]
      $('orderStatus').hidden=true
      this.showQueue(b)
      // Draw and confirm the same list, even on a busy multiplayer map.
      if(!app.view.fieldPreview||m.checked!==Math.floor(g.clock*2)||m.revision!==g.nextId){
        app.previewFields(b,m.count);m.checked=Math.floor(g.clock*2);m.revision=g.nextId
      }
      const {n,max,idle,wood,error}=app.view.fieldPreview
      const signature=['fields',b.id,n,max,idle,wood,error,K.t('Äcker')].join('|')
      if(this.actionKey===signature&&el.childNodes.length)return true
      this.actionKey=signature
      const focus=el.contains(document.activeElement)&&document.activeElement.dataset.do
      el.className='fieldOrder'
      const step=(key,imgKey,label,disabled)=>'<button data-do="'+key+'" aria-label="'+label+'"'+
        (disabled?' disabled':'')+'>'+icon(imgKey)+'</button>'
      el.innerHTML='<div class="fieldSummary" aria-live="polite"><div>'+img('field')+
        '<strong>'+K.t('Äcker')+'</strong><span>'+img('wood')+wood+' '+K.t('Holz')+'</span></div>'+
        '<div class="'+(error?'fieldError':'')+'">'+(error||K.phrase('{0} frei · {1} umgeteilt',idle,n-idle))+'</div></div>'+
        '<div class="fieldCount">'+step('fieldMinus','minus',K.t('Ein Acker weniger'),n<=1)+
        '<output><b>'+n+'</b> / '+max+'</output>'+step('fieldPlus','plus',K.t('Ein Acker mehr'),n>=max)+'</div>'+
        '<div class="fieldButtons"><button data-do="fieldConfirm"'+(n?'':' disabled')+'>'+K.t('Anlegen')+
        '</button><button data-do="back">'+K.t('Abbrechen')+'</button></div>'
      if(focus)el.querySelector('[data-do="'+focus+'"]')?.focus({preventScroll:true})
      return true
    }
    showDetails(list){
      const b=list[0],g=this.game
      const s=this.summary(list)
      const fieldLink=g.settings.commanders&&b?.team===g.me&&!this.app.net?.watch&&!this.app.playback&&!g.result&&
        (b.kind==='unit'&&K.musterTypes.includes(b.type)?'fieldArmy':b.done&&(b.type==='hall'||b.type==='tower'||K.isBarrier(b.type))?'perimeter':'')
      const keys=[s.name,s.image,s.red,s.count,s.stats,s.desc,this.app.tab,fieldLink]
      const key=keys.join('|')
      if(this.selectionKey!==key){
        this.selectionKey=key
        $('info').innerHTML='<div class="portrait'+(s.land?' land':s.portrait?' unit':'')+'">'+img(s.image)+(s.count>1?'<b>'+s.count+'</b>':'')+'</div>'+
          '<div class="details"><h2 style="--letters:'+Math.max(7,s.name.length)+'"><span>'+s.name+'</span></h2>'+
          (s.hp?hpBar():'')+
          (fieldLink?'<button class="subline fieldLink" data-do="'+fieldLink+'" title="'+(fieldLink==='perimeter'?K.t('Dorfverteidigung prüfen'):K.t('Heeresübersicht'))+'">'+
            (s.desc||K.t('Übersicht'))+'&#8239;›</button>':s.desc?'<div class="subline">'+s.desc+'</div>':'')+
          (s.stats&&(!s.red||!s.hp)?'<div class="statline">'+s.stats+'</div>':'')+'</div>'
      }
      if(s.hp){
        const hp=list.reduce((n,o)=>n+Math.ceil(o.hp),0),max=list.reduce((n,o)=>n+g.stats(o).max,0)
        const el=$('health')
        el.className='health'+(s.red?' enemy':hp/max<.35?' amber':'')
        el.firstChild.style.width=clamp(100*hp/max,0,100)+'%'
        const val=hp+' / '+max
        if(el.lastChild.textContent!==val)el.lastChild.textContent=val
      }
      if(this.app.mode?.id==='fields'&&this.showFields(b))return
      // Keep both bindings (including custom ones) for the two wall
      // materials. The command deck only displays the current default.
      const commands=this.actionList(list)
      const alternate=a=>g.settings.marches&&a.cat==='plan'&&K.isBarrier(a.id)&&
        ((this.t.age===1)!==['palisade','woodGate'].includes(a.id))
      this.otherMaterial=this.app.tab==='military'?commands.filter(alternate):[]
      const fixed=!!commands[0]?.band
      const actions=fixed?K.commandDeck.visible(this,b.type,commands):this.otherMaterial.length?commands.filter(a=>!alternate(a)):commands
      if(!fixed){this.deckPane='';this.deckPanes=[]}
      const grouped=b?.kind==='building'&&b.team===g.me&&b.done&&g.settings.heritage&&!this.app.tab&&!this.app.mode&&
        list.every(o=>o.type===b.type&&o.done)&&!this.app.net?.watch&&(b.type==='house'||actions.some(a=>a.cat==='queue'||a.id==='rally'))
      const compact=g.settings.edition>=101&&b?.team===g.me&&b.kind==='building'&&b.done&&
        !this.app.tab&&(!this.app.mode||['rally','signal','drawArrow','groundShot','route'].includes(this.app.mode.id))&&
        !this.app.net?.watch&&actions.length&&list.every(n=>n.type===b.type&&n.done&&n.team===g.me)
      const layout=fixed?[b.type,this.t.age,this.deckPane,...this.deckPanes]:grouped?[b.type,this.t.age,g.maxAge,g.places(b)]:[]
      const signature=(compact?'panel/'+b.id+'/':'')+layout.join('/')+'|'+actions.map(a=>[a.id,a.name,a.key,a.image,a.cat,a.sell,a.special,a.error?'locked':'ok',
        !!a.shortage,!!a.order,!!a.done,this.t.learned.includes(a.id),a.band?.title,a.hint,a.stages].join(':')).join('|')
      this.actions=actions
      if(this.actionKey!==signature||!$('actions').childNodes.length){
        this.actionKey=signature
        const combat=actions.some(a=>a.id==='battleMore')
        const shown=actions.filter(a=>!a.tucked)
        const many=combat||shown.length>=6||this.app.tab==='build'||(b?.kind==='node'&&shown[0]?.id.startsWith('watch-tree-'))
        if(compact){
          $('actions').className='orderPanel '+b.type
          $('actions').innerHTML=K.orderPanel.markup(this,b,actions)
        }else if(fixed){
          $('actions').className='fixedDeck '+b.type
          $('actions').innerHTML=K.commandDeck.markup(this,b.type,actions)
        }else if(grouped){
          $('actions').className='workbench'+(b.type==='house'?' homeGrowth':'')
          $('actions').innerHTML=this.groupedOrders(actions,b)
        }else{
          $('actions').className=(many?'grid':shown.length===5?'five':'')+(shown.length>8?' plans wide':'')+(shown.length>10?' crowded':'')+(combat?' battleDeck':'')
          $('actions').innerHTML=shown.map(a=>this.actionMarkup(a,actions.indexOf(a),many)).join('')
        }
        if(this.tooltip&&!this.tooltip.isConnected)this.hideTip()
      }
      if(compact)K.orderPanel.update(this,b,$('actions'))
      if(fixed||compact)K.commandDeck.progress($('actions'),actions)
      const status=$('orderStatus'),text=actions.length>8&&s.task&&(!g.settings.strategy||!actions.some(a=>a.id==='battleMore'))?s.task:''
      if(status.textContent!==text){status.textContent=text;status.hidden=!text}
      this.showQueue(list.every(o=>o.type===b?.type)?b:null)
    }
    showQueue(b){
      const q=b?.team===this.game.me&&b.queue?.length?b.queue:null
      const el=$('queue')
      if(!q){el.hidden=true;this.queueKey='';return}
      const sortable=this.game.settings.edition>=101&&q.length>1&&!this.app.net?.watch&&!this.app.playback
      const sig=b.id+'-'+sortable+'-'+q.map(i=>i.serial+'-'+i.type).join(',')
      el.hidden=false
      if(this.queueKey!==sig){
        this.queueKey=sig
        const tip=sortable?' · '+K.t('Ziehen oder Alt + Pfeiltaste zum Verschieben'):''
        el.innerHTML='<div class="queueItems">'+q.map((o,i)=>'<button data-queue="'+b.id+'" data-order="'+o.serial+'" '+(sortable?'draggable="true" aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight" ':'')+'data-kind="'+orderKind(o.type)+'" title="'+orderKind(o.type)+' · '+K.title(o)+tip+'" data-do="queue-'+i+'" data-tip="queue-'+i+'" aria-label="'+K.title(o)+' '+K.t('Abbrechen')+tip+'">'+img(o.type==='age'?'crown':this.game.art(o.type))+'<span>×</span></button>').join('')+
          '</div><div class="queueLabel"><div>'+orderKind(q[0].type)+' · '+K.title(q[0])+' <b id="remaining"></b></div><div class="track"><span></span></div></div>'
      }
      const time=Math.ceil(q[0].time-q[0].elapsed)
      $('remaining').textContent=time>0?time+' s':K.t('Wohnraum fehlt')
      el.querySelector('.track span').style.width=(100*q[0].elapsed/q[0].time)+'%'
    }
    orders(){
      const el=$('globalQueue'),g=this.game,list=g.allOrders()
      el.hidden=!list.length
      if(!list.length){this.orderSignature='';return}
      const sig=g.me+'|'+list.map(({q,b,index})=>[q.serial,b.id,q.type,index,g.art(q.type)].join('.')).join('|')
      if(sig!==this.orderSignature){
        this.orderSignature=sig
        el.innerHTML=list.map(({q,b,index})=>{
          const name=orderKind(q.type)+' · '+K.title(q)+' · '+buildings[b.type].name
          return '<div data-kind="'+orderKind(q.type)+'" class="ticket '+(index?'queued':'')+'"><button data-do="jump-'+b.id+'" aria-label="'+name+' anzeigen" title="'+name+'">'+img(q.type==='age'?'crown':g.art(q.type))+
            '<b></b><i></i></button><button data-do="undoOrder-'+b.id+'-'+q.serial+'" aria-label="'+name+' abbrechen" title="'+K.t('Abbrechen und Kosten zurückerhalten')+'">×</button></div>'
        }).join('')
      }
      for(const [i,{q,left}] of list.entries()){
        const elRow=el.children[i].firstChild
        const label=left>99?fmt(left):left+' s'
        if(elRow.children[1].textContent!==label)elRow.children[1].textContent=label
        elRow.lastChild.style.width=100*Math.min(1,q.elapsed/q.time)+'%'
      }
    }
    objective(){
      const el=$('objective'),{image,title,detail,running,ratio}=K.victoryProgress(this.game)
      el.hidden=!title
      if(!title)return
      const key=title+image+detail
      if(this.objectiveKey!==key){
        this.objectiveKey=key
        el.classList.toggle('running',running)
        $('matchRules').title=K.t('Spielregeln')
        el.title=detail||title
        el.setAttribute('aria-label',title+' · '+detail)
        el.querySelector('span').textContent=title
        el.querySelector('img').src=K.art[image]||K.art.flag
      }
      const amount=ratio==null?'':(ratio*100).toFixed(1)+'%'
      if(el.dataset.progress!==amount){
        el.dataset.progress=amount
        el.style.setProperty('--objective-progress',amount||'0%')
      }
    }
    update(){
      this.battles.update()
      K.wallWatch.update(this.app)
      this.orders()
      const app=this.app,g=this.game,t=this.t
      const hover=this.tooltip?.dataset.tip
      const offer=hover?.startsWith('act-')?this.actions[+hover.slice(4)]:null
      const lot=t.layout?.active&&t.layout.items[0]
      const cost=offer?.spec?.cost||offer?.cost||(app.mode?.plan?g.buildSpec(g.me,app.mode.plan)?.cost:
        lot?g.buildSpec(g.me,lot.type)?.cost:null)
      this.shortages(cost)
      const workers=g.people(g.me,'villager')
      for(const k of resources){
        this.set('r-'+k,Math.floor(t.resources[k]+1e-6))
        const n=workers.filter(u=>u.pref===k&&['auto','deliver','gather'].includes(u.job)).length
        this.set('g-'+k,n||'')
      }
      const idle=workers.filter(u=>u.job==='idle'&&!u.focus).length
      $('idle').hidden=!idle
      this.set('idleCount',idle)
      if($('idle').dataset.total!==String(idle)){
        $('idle').dataset.total=idle
        $('idle').setAttribute('aria-label',idle===1?K.t('1 untätiger Siedler. Auswählen'):K.phrase('{0} untätige Siedler. Nächsten wählen',idle))
      }
      const task=app.task()
      this.set('goalText',task.title)
      $('goal').dataset.do=task.cmd
      $('goal').dataset.tip=g.mission||g.scenario?'mission':['target','council','relicBook'].includes(task.cmd)?task.cmd:'task'
      if(this.taskIcon!==task.image){this.taskIcon=task.image;$('goal').querySelector('img').src=K.art[task.image]}
      $('council').classList.toggle('waiting',!!g.openRequest(g.me)||g.offers.some(o=>o.to===g.me))
      this.objective()
      K.fieldTools(this)
      K.steward.pulse(this)
      $('renown').style.width=Math.min(100,t.renown/K.supplyGoal*100)+'%'
      this.set('parcels',t.shipment?Math.max(1,Math.ceil(t.shipment.arrival-g.clock))+'s':Math.floor(t.renown/K.supplyGoal))
      $('council').classList.toggle('ready',!t.shipment&&t.renown>=K.supplyGoal)
      const n=g.pop(g.me),cap=g.cap(g.me),reserved=g.reserved(g.me),full=n+reserved>=cap
      const popKey=[n,cap,reserved,g.limit].join('/')
      if(this.lastPop!==popKey){
        const el=$('r-people'),button=el.parentElement
        const free=Math.max(0,cap-n-reserved)
        const label=reserved===1?K.t('1 reserviert'):reserved?reserved+' '+K.t('reserviert'):
          cap===g.limit&&full?K.t('Limit erreicht'):free===1?K.t('1 frei'):free+' '+K.t('frei')
        el.innerHTML=n+'<small> / '+cap+'</small>'
        el.dataset.space=label
        button.setAttribute('aria-label',K.t('Wohnraum ·')+' '+n+' '+K.t('von')+' '+cap+' '+K.t('belegt,')+' '+reserved+' '+K.t('reserviert,')+' '+free+' '+K.t('frei. Grenze')+' '+g.limit)
        button.classList.toggle('full',full)
        if(this.lastPop&&cap>Number(this.lastPop.split('/')[1])&&!app.view.reducedMotion.matches){
          button.animate?.([{backgroundColor:'#9adf7366'},{backgroundColor:'transparent'}],{duration:1900})
        }
        this.lastPop=popKey
        if(this.tooltip===button)this.showTip(button)
      }
      const inside=app.passengers()
      for(const [key,n] of [['workers',workers.length],['army',g.fieldArmy(g.me).length]]){
        const {shelter,ferry}=inside[key],count=shelter+ferry
        this.set(key+'Count',n+count)
        const b=$(key+'Count').parentElement,tag=count?String(count):''
        if(b.dataset.inside!==tag)b.dataset.inside=tag
        b.setAttribute('aria-label',(key==='workers'?K.t('Siedler',true):K.t('Feldheer'))+' · '+(n+count)+' '+K.t('insgesamt,')+' '+shelter+' '+K.t('in Gebäuden,')+' '+ferry+' '+K.t('auf Fähren'))
      }
      this.set('time',fmt(g.clock))
      this.set('rate',String(app.speed).replace('.',K.language?.decimal||',')+'×')
      const upgrade=g.upgradeHall()?.queue[0]
      this.set('ageName',upgrade?.type==='age'?ages[upgrade.age].name+' · '+Math.ceil(upgrade.time-upgrade.elapsed)+'s':ages[t.age].name)
      $('epoch').classList.toggle('rising',upgrade?.type==='age')
      const guest=!!app.net&&app.net.seat!==0
      const hub=[app.paused,t.age,g.maxAge,app.sound.on,g.started,guest,K.language.text].join(':')
      if(this.hub!==hub){
        this.hub=hub;$('numeral').firstElementChild.textContent=roman[t.age]
        const paused=app.paused||!g.started
        $('clock').disabled=$('pause').disabled=guest
        $('clock').setAttribute('aria-label',guest?K.t('Spieltempo'):K.t('Spieltempo ändern'))
        $('pause').innerHTML=icon(guest?paused?'pause':'time':paused?'play':'pause')
        $('pause').setAttribute('aria-label',guest?K.menus.state(app):paused?K.t('Spiel starten'):K.t('Pause'))
        for(const id of ['clock','pause']){
          const control=$(id)
          if(guest){
            delete control.dataset.tip
            control.title=K.menus.state(app)+' · '+K.t('Nur der Gastgeber kann die Zeit steuern.')
          }else{
            control.dataset.tip=id==='pause'?'pause':'speed'
            control.removeAttribute('title')
          }
        }
        $('audio').innerHTML=icon(app.sound.on?'sound':'mute')
        $('audio').setAttribute('aria-pressed',String(app.sound.on))
        $('epoch').querySelector('[data-icon]').innerHTML=svg(t.age<g.maxAge?'advance':'check')
      }
      const list=app.list()
      this.showDetails(list)
      K.showRaidPlan(app)
      app.net?.signals?.update()
      const m=app.mode
      const buildSpec=buildings[m?.plan]
      const hint=m?.id==='villageGuard'?K.t('Posten wählen · F lässt die Dorfwache zurück · Esc beendet'):
        m?.id==='quarter'?K.t('Viertel setzen · R dreht · Umschalt wiederholt · Esc beendet'):
        m?.id==='drawArrow'?K.t('Angriffspfeil · Start und Ziel wählen'):
        g.settings.edition>=101&&m?.plan==='tower'&&!app.view.batch&&!app.view.sketching?K.t('Türme nacheinander setzen · Esc oder Rechtsklick beendet'):
        app.view.movingLot?K.t('Neuen Bauplatz wählen · Esc bricht ab'):app.view.ring?K.t('Dorfwall · Abstand zum Zentrum bestimmt die Grösse · Klicken zum Bau'):m?.id==='erasePlan'?K.t('Entwurf anklicken · Esc beendet'):app.view.sketching?K.t('Entwurf ·')+' '+buildSpec.name+' '+K.t('· B zum Bauplan · Esc beendet'):buildSpec?.track||buildSpec?.line?buildSpec.name+(app.view.withGate?' '+K.t('mit Tor'):'')+(app.view.wallStart?' '+K.t('· Ende wählen'):' '+K.t('· Ziehen oder tippen')):
        buildSpec?.gateFor?buildSpec.name+' '+K.t('· Mauerstück wählen'):
        m?.id==='fields'?(app.view.w<=760?K.t('Äcker anlegen'):K.t('Äcker anlegen · 1–9 wählen · Enter bestätigt · Esc bricht ab')):
        buildSpec&&app.view.batch?K.phrase('{0} · Noch {1} platzieren · Esc beendet',buildSpec.name,app.view.batch):
        m?.plan==='farm'&&g.settings.dynasty?K.t('Acker · Auf Mühle oder Dorfzentrum klicken · Umschalt für einzelne Felder'):
        buildSpec&&g.valley&&K.isPlot(m.plan)?buildSpec.name+' '+K.t('· Klicken oder ziehen · 1–9 für Serie'):
        buildSpec?K.phrase('{0} platzieren',buildSpec.name)+(K.canBatch(m.plan)?' '+K.t('· 1–9 für Serie'):''):
        ({groundShot:K.t('Einschlag wählen · Auch Bäume werden gefällt'),fish:K.t('Fischschwarm wählen'),embark:K.t('Eigene Fähre wählen'),land:g.map==='archipelago'?K.t('Zielinsel oder Ufer wählen'):K.t('Freies Zielufer wählen'),seaRoute:K.t('Verbündeten Hafen wählen'),convert:K.t('Gegner für die Bekehrung wählen'),relic:K.t('Freie Reliquie wählen'),patrol:K.t('Patrouillenpunkt wählen · Umschalt für weitere'),escort:K.t('Einheit zum Bewachen wählen'),assault:K.t('Zielpunkt zum Vorrücken wählen'),engage:K.t('Gegner oder Zielpunkt wählen'),secure:K.t('Gebiet zum Sichern wählen'),focusAttack:K.t('Sichtbaren Gegner oder Gebäude wählen'),planVia:K.t('Wähle einen erkundeten Wegpunkt an Land.'),planAttack:K.t('Ziel markieren · Aufbruch in 30 Spielsekunden'),raidVillage:K.t('Zentrum des feindlichen Dorfs wählen'),rally:K.t('Sammelpunkt setzen'),work:K.t('Rohstoff auswählen'),fix:K.t('Gebäude auswählen'),heal:K.t('Verbündete Einheit wählen'),route:K.t('Handelsziel wählen'),shelter:K.t('Zentrum, Turm oder Burg wählen'),signal:app.net?.signals?.type?K.t(K.mapSignals[app.net.signals.type])+' · '+K.t('Ort für Verbündete markieren'):K.t('Ort für Verbündete markieren'),herd:K.t('Schaf für den Späher wählen')})[m?.id]||
        (app.tab==='military'&&t.age===1?(g.settings.marches?K.t('Mauern und Tore werden im zweiten Zeitalter zu Stein'):K.t('Holzmauer ab I · Steinmauer ab II')):app.tab==='build'||app.tab==='military'?K.t('Gebäude auswählen'):app.paused?K.t('Spiel pausiert'):'')
      if(this.modeKey!==hint){
        this.modeKey=hint
        $('mode').hidden=!hint
        if(hint)$('mode').innerHTML='<span>'+hint+'</span>'+(hint===K.t('Spiel pausiert')?
          '<button data-do="pause" aria-label="'+K.t('Weiterspielen')+'">'+icon('play')+'</button>':
          '<button data-do="back" aria-label="'+K.t('Abbrechen')+'">'+icon('cross')+'</button>')
      }
      if(this.tooltip&&this.tooltip.isConnected)this.showTip(this.tooltip)
    }
  }
  function isUnit(type){return !!units[type]}
  Object.assign(K,{HUD,$,img,icon,svg,costRow,costText,storage,buildKeys,goKeys})
})(globalThis.KF)
