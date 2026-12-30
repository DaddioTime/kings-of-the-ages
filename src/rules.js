'use strict'
// Prices, prerequisites, timing and shared names for the simulation and UI.
globalThis.KF = (() => {
  const W=3584,H=2112,STEP=1/20,CELL=16,ASPECT=.69,VERSION=3
  const resources=['food','wood','gold','stone']
  const names={food:'Nahrung',wood:'Holz',gold:'Gold',stone:'Stein',people:'Bevölkerung',mixed:'Gold & Holz'}
  const colors=['#5297ff','#f05d47','#4ac689','#c589ff','#ffd457','#48d9e9','#ff83b6','#ff963e']
  const houses=['Falkenau','Rothenfels','Tannberg','Veilburg','Goldhain','Seeweiler','Lilienfels','Bernau']
  const colorNames=['Blau','Rot','Grün','Violett','Gold','Türkis','Rosa','Orange']
  const modes={
    duel:{name:'Duell',desc:'Ein Reich gegen ein anderes.',sides:[0,1]},
    teams:{name:'Bündnisse',desc:'Zwei gegen zwei, mit gemeinsamer Sicht und Handel.',sides:[0,1,0,1]},
    triple:{name:'Dreikampf',desc:'Drei unabhängige Reiche.',sides:[0,1,2]},
    free:{name:'Vier Reiche',desc:'Jedes Reich spielt für sich.',sides:[0,1,2,3]},
    five:{name:'Fünf Reiche',desc:'Freie Parteien. Im Abschnitt Völker und Teams kannst du Bündnisse bilden.',sides:[0,1,2,3,4]},
    trios:{name:'3 gegen 3',desc:'Drei Reiche am Westufer gegen drei am Ostufer. Die Teams sind frei einstellbar.',sides:[0,1,0,1,0,1]},
    seven:{name:'Sieben Reiche',desc:'Sieben unabhängige Parteien. Du kannst die Teamzuordnung frei wählen.',sides:[0,1,2,3,4,5,6]},
    quartets:{name:'4 gegen 4',desc:'Je vier Dörfer auf jeder Seite der Karte. Offene Teams erlauben neue Bündnisse in der Partie.',sides:[0,1,0,1,0,1,0,1]}
  }
  const roman=['','I','II','III','IV','V','VI','VII','VIII','IX','X']
  const ages=[null,
    {name:'Siedlerzeit',desc:'Baue gemeinsam mit den Siedlern dein Dorf auf. Holzmauern und Holztore stehen von Beginn an bereit.'},
    {name:'Gildenzeit',cost:{food:380},time:32,requires:['mill','mine','lumber','barracks'],count:2,
      desc:'Baue Markt, Schmiede, Stall und Schiessplatz. Ersetze Holzbefestigungen durch Steinmauern und Steintore.'},
    {name:'Burgenzeit',cost:{food:600,gold:265},time:40,requires:['forge'],paths:[['forge'],['range','stable']],
      desc:'Baue Burgen, Klöster und Werkstätten. Bilde Ritter, Heiler und Rammböcke aus.'},
    {name:'Königszeit',cost:{food:850,gold:450,stone:200},time:50,requires:['market'],paths:[['castle'],['chapel','workshop'],['market','forge']],
      desc:'Erforsche Paladin, Königsgarde und Doppelschuss. Mit Baumeister stärkst du alle Gebäude.'},
    {name:'Reichszeit',cost:{food:1200,gold:750,stone:400},time:62,requires:['castle'],paths:[['castle'],['university','chapel','workshop']],
      desc:'Dein Zentrum wird zum Ratspalast oder zur Zitadelle. Erforsche Reichsgardisten und Fernhandel.'}
  ]
  // Each decision is permanent for the rest of the match.
  const pathsByAge=[null,null,
    [{name:'Zunfthaus',icon:'lumber',desc:'Siedler sammeln dauerhaft 15 % schneller.'},
     {name:'Wachstube',icon:'barracks',desc:'Truppen werden 25 % schneller ausgebildet.'}],
    [{name:'Handelshof',icon:'market',desc:'Handelskarren bringen 35 % mehr Gold. Du erhältst sofort 160 Gold.'},
     {name:'Steinhof',icon:'tower',desc:'Mauern, Tore, Türme und Burgen erhalten 30 % mehr Lebenspunkte.'}],
    [{name:'Kornspeicher',icon:'field',desc:'Du erhältst jede Spielminute 180 Nahrung.'},
     {name:'Lazarett',icon:'healer0',desc:'Lebende Einheiten regenerieren ausserhalb des Kampfes 2 Lebenspunkte pro Sekunde.'}],
    [{name:'Ratspalast',icon:'hall5',desc:'Deine Lieferungen bringen die doppelte Menge. Eine Lieferung wird sofort verfügbar.'},
     {name:'Zitadelle',icon:'citadel',desc:'Dein Zentrum erhält 1 200 zusätzliche Lebenspunkte. Alle Truppen verursachen 20 % mehr Schaden.'}]
  ]
  const placesText=n=>n?'+'+n+(n===1?(' '+globalThis.KF.t('Wohnplatz')):(' '+globalThis.KF.t('Wohnplätze'))):globalThis.KF.t('Reserve')
  const speeds=[.15,.25,.3,.4,.5,.75,1,1.5,2],normalSpeed=.4
  const speedLabel=n=>String(n).replace('.',globalThis.KF?.language?.decimal||',')+'×'
  const buildings={
    hall:{name:'Dorfzentrum',age:3,cost:{wood:260,stone:100},time:56,hp:1800,armor:3,attack:17,range:236,period:1.45,cap:5,shelter:15,tiles:4,w:210,accept:resources,
      train:['villager'],research:['loom','basket'],desc:'Lager für alle Rohstoffe. Bildet Siedler aus und bietet 15 Einheiten Zuflucht. Löse mit der Dorfglocke den Rückzug aus.'},
    house:{name:'Wohnhaus',age:1,cost:{wood:25},time:10,hp:480,cap:5,tiles:2,w:108,research:['loft','storey'],
      desc:'Nach Fertigstellung fünf Wohnplätze. Ab der Gildenzeit kannst du jedes Haus einzeln auf acht, später auf zehn Plätze ausbauen.'},
    mill:{name:'Mühle',age:1,cost:{wood:85},time:14,hp:580,tiles:2,w:122,accept:['food'],research:['harvest'],
      desc:'Hier liefern Siedler Nahrung aus der Jagd, von Schafen, Beeren und Äckern ab. Ermöglicht den Ackerbau.'},
    lumber:{name:'Holzhütte',age:1,cost:{wood:80},time:14,hp:520,tiles:2,w:112,accept:['wood'],research:['sawmill'],
      desc:'Baue sie am Waldrand. Holzfäller liefern das Holz hier ab und sparen den Rückweg ins Dorf.'},
    mine:{name:'Berglager',age:1,cost:{wood:80},time:14,hp:550,tiles:2,w:110,accept:['stone','gold'],research:['shaft','quarry'],
      desc:'Annahmestelle für Gold und Stein. Kurze Wege erhöhen den Ertrag.'},
    farm:{name:'Acker',age:1,cost:{wood:60},time:12,hp:300,tiles:3,w:159,requires:'mill',walkable:true,
      desc:'Klicke auf Mühle oder Zentrum für einen Acker je Siedler. 420 Nahrung vor Forschung. Neue Saat kostet 45 Holz.'},
    barracks:{name:'Kaserne',age:1,cost:{wood:150},time:20,hp:900,armor:1,tiles:3,w:161,
      train:['guard','spear'],research:['blades','veterans','imperials'],desc:'Bildet Wachen und ab der Gildenzeit Speerträger aus. Aufwertungen gelten auch für bestehende Wachen.'},
    range:{name:'Schiessplatz',age:2,cost:{wood:145},time:18,hp:800,armor:1,tiles:3,w:154,
      train:['archer','skirm'],research:['longbow','rangers'],desc:'Bildet Schützen und Plänkler aus. Hier erhöhst du die Reichweite der Schützen.'},
    stable:{name:'Stall',age:2,cost:{wood:155},time:18,hp:890,armor:1,tiles:3,w:160,
      train:['scout','knight'],research:['riders','paladin'],desc:'Bildet Späher und später schwer gepanzerte Ritter aus.'},
    workshop:{name:'Werkstatt',age:3,cost:{wood:170,gold:45},time:21,hp:900,armor:1,tiles:3,w:156,
      train:['ram','engine'],research:['heavy'],desc:'Hier entstehen Rammböcke und ab der Königszeit Wurfwerke.'},
    chapel:{name:'Kloster',age:3,cost:{wood:150,stone:50},time:23,hp:920,tiles:3,w:158,
      train:['healer'],research:['medicine','faith'],desc:'Bildet Heiler aus und bewahrt Reliquien auf. Erforsche Überzeugung, um Gegner zu bekehren.'},
    tower:{name:'Wachturm',age:2,cost:{wood:65,stone:100},time:20,hp:950,armor:3,attack:24,range:268,period:1.55,shelter:4,tiles:1,w:67,fort:true,
      desc:'Verteidigt einen grossen Umkreis und greift automatisch an.'},
    castle:{name:'Burg',age:3,cost:{wood:135,stone:480},time:55,hp:2850,armor:5,attack:31,range:310,period:1.55,cap:10,shelter:12,tiles:4,w:227,fort:true,
      train:['guard','knight','border','warden','woodland','rider'],research:['royal','volley'],desc:'Verteidigt das Umland gegen zwei Ziele gleichzeitig. Schafft zehn Wohnplätze und öffnet einen der Wege in die Königszeit.'},
    palisade:{name:'Holzmauer',age:1,cost:{wood:4},time:3,hp:180,armor:1,tiles:1,w:56,fort:true,line:true,gateType:'woodGate',
      desc:'Ziehe eine Palisade oder tippe Anfang und Ende an. Über „Mit Tor“ planst du ein Holztor ein.'},
    woodGate:{name:'Holztor',age:1,cost:{wood:20},time:6,hp:210,armor:1,tiles:1,w:64,fort:true,gateFor:'palisade',
      desc:'Passe es in die Holzmauer ein oder plane beides zusammen. Öffnet automatisch für Freunde und lässt sich sperren.'},
    wall:{name:'Steinmauer',age:2,cost:{stone:7},time:4,hp:590,armor:4,tiles:1,w:56,fort:true,line:true,gateType:'gate',upgradeFrom:'palisade',
      desc:'Ziehe eine neue Mauer oder verstärke eine Holzmauer samt Tor. Über „Mit Tor“ planst du ein Steintor ein.'},
    gate:{name:'Steintor',age:2,cost:{wood:20,stone:25},time:10,hp:570,armor:3,tiles:1,w:57,fort:true,gateFor:'wall',upgradeFrom:'woodGate',
      desc:'Ersetzt ein fertiges Steinmauerstück oder ein Holztor. Du kannst es auch mit der Steinmauer zusammen planen.'},
    market:{name:'Markt',age:2,cost:{wood:145},time:20,hp:680,tiles:3,w:155,
      train:['trader'],research:['freeTrade','silk'],desc:'Bilde Handelskarren aus, tausche Waren und unterstütze deine Verbündeten.'},
    dock:{name:'Hafen',age:1,cost:{wood:135},time:24,hp:980,armor:2,tiles:3,w:184,train:['fishing','ferry','galley','merchant'],
      desc:'Baue direkt am Ufer eines schiffbaren Gewässers. Hier landen Fischer ihren Fang an und Schiffe laufen aus.'},
    wonder:{name:'Sternenpalast',age:5,cost:{wood:1000,gold:1000,stone:1000},time:168,hp:4800,armor:6,tiles:5,w:294,
      desc:'Ein weithin sichtbares Weltwunder. Im Wundermodus gewinnt dein Bündnis, wenn der fertige Palast bis zum Ende der gewählten Frist steht.'},
    university:{name:'Universität',age:3,cost:{wood:225,stone:100},time:34,hp:1300,tiles:4,w:212,research:['keeps','masonry'],desc:'Erforsche fortgeschrittene Baukunst und den Ausbau aller Wachtürme.'},
    road:{name:'Landstrasse',age:1,cost:{wood:2},time:1.25,hp:120,tiles:1,w:56,track:true,walkable:true,living:true,
      desc:'Ziehen, um Wege zu bauen. An Land 15 % schneller, mit einem Handelskarren 25 %.'},
    paving:{name:'Pflasterweg',age:2,cost:{stone:3,gold:1},time:1.8,hp:220,tiles:1,w:56,track:true,walkable:true,living:true,
      desc:'Auf freiem Gelände oder über einer eigenen Landstrasse bauen. 25 % schneller, mit Handelskarren 45 %.'},
    pasture:{name:'Schafweide',age:1,cost:{wood:90},time:18,hp:430,tiles:3,w:159,walkable:true,living:true,
      desc:'Zwei Schafe aus der Umgebung oder ein gekauftes Paar bringen alle 70 Sekunden ein Lamm zur Welt. Platz für sechs Tiere.'},
    trestle:{name:'Holzbrücke',age:2,cost:{wood:145,stone:45},time:28,hp:860,tiles:5,w:280,walkable:true,living:true,
      desc:'In Kronenfurt und an der Bernsteinküste über schmale Wasserläufe bauen. Grüne Linien zeigen mögliche Übergänge. Die Brücke ist für alle begehbar und kann zerstört werden.'},
    forge:{name:'Schmiede',age:2,cost:{wood:145,gold:55},time:20,hp:810,armor:1,tiles:3,w:139,
      research:['steel','mail'],desc:'Verbessert die Ausrüstung. Einer der Wege in die Burgenzeit.'}
  }
  for(const b of Object.values(buildings))b.r=b.tiles*28/Math.SQRT2
  const isGate=type=>!!buildings[type]?.gateFor
  const isBarrier=type=>isGate(type)||!!buildings[type]?.line
  const units={
    villager:{name:'Siedler',plural:'Siedler',age:1,cost:{food:50},time:12,hp:52,speed:74,attack:5,period:1.55,range:9,r:10,h:43,civil:true,
      desc:'Sammelt Rohstoffe, jagt, baut und repariert. Mit Rechtsklick weist du Arbeit zu.'},
    fishing:{name:'Fischerboot',plural:'Fischerboote',age:1,cost:{wood:70},time:17,hp:82,speed:92,r:17,h:49,civil:true,vehicle:true,ship:true,
      desc:'Fängt bis zu 28 Fische je Fahrt. Bringt den Fang in den nächsten eigenen Hafen am selben See.'},
    ferry:{name:'Fähre',plural:'Fähren',age:2,cost:{wood:125,gold:35},time:22,hp:225,armor:2,speed:104,r:22,h:61,civil:true,vehicle:true,ship:true,seats:8,
      desc:'Transportiert acht Personen. Wähle deine Leute und klicke mit rechts auf die Fähre. Wähle danach die Fähre und das Zielufer.'},
    galley:{name:'Galeere',plural:'Galeeren',age:2,cost:{wood:115,gold:55},time:22,hp:174,armor:2,speed:115,attack:17,period:1.52,range:183,r:22,h:72,ship:true,vehicle:true,
      desc:'Begleitet deine Flotte und verteidigt die Küste. Kann Ziele im Wasser und am Ufer erreichen.'},
    merchant:{name:'Handelsschiff',plural:'Handelsschiffe',age:2,cost:{wood:110,gold:50},time:22,hp:138,armor:1,speed:92,r:21,h:65,civil:true,vehicle:true,ship:true,
      desc:'Fährt zwischen deinem Hafen und einem verbündeten Hafen am selben See. Gold gibt es nach der Rückkehr.'},
    trader:{name:'Handelskarren',plural:'Handelskarren',age:2,cost:{wood:75,gold:40},time:18,hp:85,speed:83,r:15,h:48,civil:true,vehicle:true,
      desc:'Pendelt zum Markt eines Verbündeten oder einem freien Handelsposten. Lange Reisen bringen mehr Gold.'},
    scout:{name:'Späher',plural:'Späher',age:1,cost:{food:70},time:14,hp:78,armor:1,speed:131,attack:7,period:1.34,range:10,r:13,h:56,
      desc:'Flott und weitsichtig. Erkundet das Umland, ist im offenen Kampf aber verwundbar.'},
    guard:{name:'Wache',plural:'Wachen',age:1,cost:{food:60,wood:18},time:12,hp:109,armor:2,speed:73,attack:14,period:1.28,range:11,r:11,h:47,
      desc:'Standfeste Nahkämpfer. Vielseitig und besonders stark gegen Rammböcke.'},
    archer:{name:'Schütze',plural:'Schützen',age:2,cost:{wood:45,gold:32},time:14,hp:66,speed:75,attack:14,period:1.48,range:178,r:10,h:46,
      desc:'Fernkämpfer mit Bonus gegen Wachen. Hinter der eigenen Front halten.'},
    knight:{name:'Ritter',plural:'Ritter',age:3,cost:{food:95,gold:65},time:18,hp:185,armor:4,speed:112,attack:24,period:1.23,range:13,r:16,h:65,
      desc:'Schnelle Reiter, die Schützen und Siedler einholen.'},
    healer:{name:'Heiler',plural:'Heiler',age:3,cost:{gold:85,food:35},time:18,hp:64,speed:69,heal:11,period:1.1,range:145,r:10,h:47,
      desc:'Versorgt Verwundete in der Nähe und bringt Reliquien ins Kloster. Ein Rechtsklick auf Verbündete lässt den Heiler folgen.'},
    king:{name:'König',plural:'Könige',age:1,cost:{},time:0,hp:145,armor:2,speed:114,r:11,h:54,civil:true,
      desc:'Bewahre die Krone. Suche Schutz im Dorfzentrum, in einer Burg oder in einem Turm.'},
    spear:{name:'Speerträger',plural:'Speerträger',age:2,cost:{food:35,wood:25},time:11,hp:83,armor:1,speed:78,attack:9,period:1.28,range:18,r:11,h:51,
      desc:'Günstige Fusstruppe ohne Goldkosten. Stark gegen Reiter, verwundbar gegen Schützen.'},
    skirm:{name:'Plänkler',plural:'Plänkler',age:2,cost:{food:30,wood:35},time:12,hp:69,armor:1,speed:80,attack:8,period:1.6,range:166,r:10,h:46,
      desc:'Ohne Goldkosten. Kontert Schützen und hält deren Treffer gut aus. Schwach gegen schnelle Reiter.'},
    border:{name:'Grenzwache',plural:'Grenzwachen',age:3,nation:0,cost:{food:70,wood:25},time:14,hp:130,armor:2,speed:81,attack:17,period:1.23,range:11,r:11,h:51,
      desc:'Falkenau · Erhält im Umkreis von 240 Schritten um eigene fertige Gebäude vier zusätzliche Punkte Rüstung.'},
    warden:{name:'Felsvogt',plural:'Felsvögte',age:3,nation:1,cost:{food:80,gold:44},time:16,hp:179,armor:4,speed:64,attack:25,period:1.65,range:12,r:12,h:53,
      desc:'Rothenfels · Langsam und widerstandsfähig. Doppelte Wirkung gegen Gebäude.'},
    woodland:{name:'Forsthüter',plural:'Forsthüter',age:3,nation:2,cost:{wood:65,gold:50},time:15,hp:82,armor:1,speed:86,attack:19,period:1.38,range:201,r:11,h:49,
      desc:'Tannberg · Ein beweglicher Schütze mit 45 Schritten zusätzlicher Reichweite am Waldrand.'},
    rider:{name:'Kronbotin',plural:'Kronbotinnen',age:3,nation:3,cost:{food:85,gold:60},time:16,hp:149,armor:3,speed:139,attack:21,period:1.16,range:12,r:14,h:64,
      desc:'Veilburg · Eine schnelle Reiterin, die sich in der Nähe eines eigenen oder verbündeten Karrens erholt.'},
    engine:{name:'Wurfwerk',plural:'Wurfwerke',age:4,cost:{wood:280,gold:190},time:39,hp:245,armor:2,speed:35,attack:158,period:4.4,range:418,r:20,h:64,vehicle:true,
      desc:'Nur aufgestellt gegen Gebäude wirksam. Aufbau dauert sechs Sekunden, Abbau vier. Ein Marschbefehl löst den Abbau aus.'},
    ram:{name:'Rammbock',plural:'Rammböcke',age:3,cost:{wood:140,gold:75},time:23,hp:320,armor:3,speed:44,attack:112,period:2.2,range:12,r:20,h:64,vehicle:true,
      desc:'Gegen Gebäude besonders wirksam und vor Fernangriffen geschützt. Braucht Begleitschutz.'}
  }
  const techs={
    loft:{name:'Dachausbau',icon:'houseLoft2',age:2,cost:{wood:20},time:12,dwelling:1,places:8,
      desc:'Drei zusätzliche Wohnplätze in diesem Haus. Das Dachgeschoss erhöht die Kapazität von fünf auf acht.'},
    storey:{name:'Aufstockung',icon:'houseFloor3',age:3,cost:{wood:15,stone:10},time:15,dwelling:2,places:10,needs:'loft',
      desc:'Zwei weitere Wohnplätze in diesem Haus. Auf derselben Grundfläche wohnen jetzt zehn Menschen.'},
    faith:{name:'Überzeugung',age:3,cost:{food:120,gold:185},time:30,icon:'studyFaith',desc:'Heiler können einzelne Gegner in sechs ungestörten Sekunden bekehren. Danach ruhen sie 35 Sekunden.'},
    loom:{name:'Webstuhl',icon:'studyLoom',age:1,cost:{food:55},time:14,desc:'Siedler erhalten 16 Lebenspunkte und einen Punkt Rüstung.'},
    basket:{name:'Tragkörbe',icon:'studyBasket',age:2,cost:{food:90,wood:50},time:16,desc:'Siedler tragen 28 statt 20 Rohstoffeinheiten pro Weg.'},
    harvest:{name:'Fruchtwechsel',icon:'studyHarvest',age:2,cost:{wood:65,gold:30},time:16,desc:'Siedler sammeln Nahrung 25 % schneller.'},
    sawmill:{name:'Sägewerk',icon:'studySawmill',age:2,cost:{food:80,wood:45},time:16,desc:'Holzfäller sammeln 25 % schneller.'},
    shaft:{name:'Stollenbau',icon:'studyShaft',age:2,cost:{food:95,wood:45},time:18,desc:'Siedler fördern 25 % schneller Gold.'},
    quarry:{name:'Steinmetze',icon:'studyQuarry',age:2,cost:{food:75,wood:50},time:18,desc:'Siedler brechen 25 % schneller Stein.'},
    tools:{legacy:true,name:'Werkzeuge',icon:'hammer',age:2,cost:{wood:90,gold:70},time:17,desc:'Siedler tragen 40 % mehr und arbeiten 25 % schneller.'},
    steel:{name:'Feinstahl',icon:'studySteel',age:2,cost:{food:120,gold:110},time:20,desc:'Fusstruppen und Reiter verursachen 20 % mehr Schaden.'},
    mail:{name:'Kettenhemden',icon:'studyMail',age:3,cost:{food:220,gold:145},time:23,desc:'Fusstruppen und Reiter erhalten zwei zusätzliche Punkte Rüstung.'},
    volley:{name:'Doppelschuss',icon:'studyVolley',age:4,cost:{wood:180,gold:210},time:28,desc:'Türme, Burgen und das Dorfzentrum schiessen 50 % schneller.'},
    royal:{name:'Königsgarde',icon:'studyRoyal',age:4,cost:{food:320,gold:270},time:28,desc:'Wachen und Ritter erhalten 30 % mehr Lebenspunkte.'},
    keeps:{name:'Bergfried',icon:'studyKeeps',age:3,cost:{stone:140,gold:135},time:24,desc:'Wachtürme erhalten 280 Lebenspunkte, 40 Reichweite und 8 Angriff.'},
    masonry:{name:'Baumeister',icon:'studyMasonry',age:4,cost:{wood:265,stone:220},time:30,desc:'Gebäude erhalten 20 % mehr Lebenspunkte. Reparaturen dauern nur halb so lange.'},
    freeTrade:{name:'Freihandel',icon:'studyFreetrade',age:2,cost:{food:90,gold:90},time:16,desc:'Kein Zoll auf Hilfslieferungen. Der Markt bietet günstigere Kurse.'},
    silk:{name:'Fernhandel',icon:'studySilk',age:5,cost:{food:240,wood:185},time:26,desc:'Die Handelskarren bringen 60 % mehr Gold.'}
  }
  function upgrade(key,line,age,name,plural,icon,cost,bonus,desc,needs='',skin=''){
    techs[key]={line,age,name,plural,icon,cost,bonus,desc,needs,skin,time:12+age*3}
  }
  upgrade('blades','guard',2,'Schwertkämpfer','Schwertkämpfer','studyBlades',{food:115,gold:65},{hp:28,attack:4},'+28 Leben und +4 Angriff für alle Wachen.','','veteran')
  upgrade('veterans','guard',3,'Gardist','Gardisten','studyVeterans',{food:210,gold:130},{hp:35,attack:4,armor:1},'+35 Leben, +4 Angriff und +1 Rüstung.','blades')
  upgrade('imperials','guard',5,'Reichsgardist','Reichsgardisten','studyImperials',{food:350,gold:280},{hp:60,attack:6,armor:2},'+60 Leben, +6 Angriff und +2 Rüstung.','veterans')
  upgrade('longbow','archer',3,'Langbogner','Langbogner','studyLongbow',{wood:165,gold:125},{hp:15,attack:4,range:32},'+15 Leben, +4 Angriff und +32 Reichweite.','','ranger')
  upgrade('rangers','archer',4,'Waldläufer','Waldläufer','studyRangers',{food:240,gold:200},{hp:18,attack:4,range:28},'+18 Leben, +4 Angriff und +28 Reichweite.','longbow')
  upgrade('riders','scout',2,'Leichter Reiter','Leichte Reiter','studyRiders',{food:110,gold:60},{hp:39,attack:5,armor:1},'+39 Leben, +5 Angriff und +1 Rüstung.')
  upgrade('paladin','knight',4,'Paladin','Paladine','studyPaladin',{food:305,gold:230},{hp:66,attack:7,armor:2},'+66 Leben, +7 Angriff und +2 Rüstung.')
  upgrade('heavy','ram',4,'Schwere Ramme','Schwere Rammen','studyHeavy',{wood:230,gold:135},{hp:130,attack:56},'+130 Leben und +56 Gebäudeschaden.')
  upgrade('medicine','healer',4,'Ordensheiler','Ordensheiler','studyMedicine',{food:190,gold:170},{hp:18,heal:7,range:35},'+18 Leben, +7 Heilung und +35 Reichweite.')
  const levels={
    easy:{name:'Gemütlich',wave:435,interval:205,keep:2,workforce:12,planning:5.5,force:15,desc:'Langer Aufbau und kleine Angriffsgruppen.'},
    normal:{name:'Normal',wave:315,interval:156,keep:3,workforce:17,planning:3.5,force:24,desc:'Wachsende Dörfer und immer grössere Trupps.'},
    hard:{name:'Fordernd',wave:195,interval:96,keep:3,workforce:24,planning:2.25,force:39,desc:'Früher Druck und häufige Vorstösse.'}
  }
  const goods={fir:'wood',oak:'wood',pines:'wood',birch:'wood',berries:'food',sheep:'food',deer:'food',boar:'food',vein:'gold',rock:'stone',farm:'food'}
  const nodeNames={fir:'Tanne',oak:'Eiche',pines:'Fichten',birch:'Birke',berries:'Beerenstrauch',sheep:'Schaf',deer:'Reh',boar:'Wildschwein',vein:'Goldader',rock:'Steinbruch',post:'Freier Handelsposten'}
  const clamp=(v,a,b)=>Math.min(Math.max(v,a),b)
  const sq=v=>v*v
  const dist2=(a,b)=>sq(a.x-b.x)+sq((a.y-b.y)/ASPECT)
  const dist=(a,b)=>Math.sqrt(dist2(a,b))
  // V8 and WebKit use different approximations of transcendental functions.
  // Differences even smaller than a pixel eventually alter collision order.
  // Use one arithmetic sequence in the simulation, leaving canvas effects
  // on the platform's native trigonometry. The reduced range is [-π/2,π/2]
  // for sine and [-1.78,1.78] for the bend of the original river.
  const oddSeries=(x,z)=>{
    let v=1
    for(let i=21;i>2;i-=2)v=1+v*z/(i*(i-1))
    return x*v
  }
  const sin=value=>{
    const cycle=2*Math.PI
    let x=value-cycle*Math.round(value/cycle)
    if(x>Math.PI/2)x=Math.PI-x
    else if(x<-Math.PI/2)x=-Math.PI-x
    return oddSeries(x,-x*x)
  }
  const cos=x=>sin(x+Math.PI/2)
  const riverBend=x=>{
    const y=oddSeries(x,x*x)
    return y/Math.sqrt(1+y*y)
  }
  const direction=(a,b)=>{
    const x=b.x-a.x,y=(b.y-a.y)/ASPECT,len=Math.sqrt(x*x+y*y)
    return len?{dx:x/len,dy:y/len}:{dx:1,dy:0}
  }
  const random=seed=>()=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    return seed/4294967296
  }
  const nearest=(list,p,test=()=>true,max=Infinity)=>{
    let best=null,d=max*max
    for(const obj of list){
      const s=dist2(p,obj)
      if(s<d&&test(obj)){best=obj;d=s}
    }
    return best
  }
  const fmt=t=>{
    const n=Math.max(0,Math.floor(t))
    return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
  }
  const title=order=>order.type==='age'?ages[order.age].name:(units[order.type]||techs[order.type]||buildings[order.type]).name
  const artKey=(type,age=1)=>['hall','house','mill','barracks'].includes(type)&&age>1?type+age:type==='farm'?'field':
    units[type]&&!units[type].vehicle?type+'0':techs[type]?.icon||type
  const team=(id,side=id)=>({
    id,side,age:1,choices:{},resources:{food:130,wood:125,gold:0,stone:0},learned:[],home:0,out:false,
    renown:0,deliveries:0,shipment:null,stats:{kills:0,buildings:0,trained:0,gathered:0,traded:0,healed:0,ages:[0]}
  })
  // Headless hosts and preview workers use neutral source labels.
  const t=source=>source,labels=table=>table
  // Notices travel with their arguments. A headless server always sends
  // the original names and a readable fallback, never a player's locale.
  const msg=(key,...args)=>({key,args})
  // Values supplied by the UI are already localized and can include
  // user-defined names. Substitute them verbatim, in the language's order.
  const phrase=(key,...args)=>globalThis.KF.t(key).replace(/\{(\d+)\}/g,(_,i)=>args[i])
  const percent=value=>value+(globalThis.KF.language?.percentSign||' %')
  const format=value=>{
    const {t}=globalThis.KF
    if(typeof value==='string')return value.includes(' · ')?value.split(' · ').map(part=>t(part)).join(' · '):t(value)
    if(value==null||typeof value!=='object')return String(value)
    if(value.items){
      const separator=value.separator===', '?', ':' '+t(value.separator)+' '
      return value.items.map(format).join(separator)
    }
    return phrase(value.key,...value.args.map(format))
  }
  const list=(items,separator=', ')=>({items,separator})
  // Rule checks also run in AI decisions and previews, where callers need
  // a plain string. Keep its structured form only for the duration of one
  // synchronous order or action list, outside game state and replay data.
  let reasons
  const reason=(key,...args)=>{
    const message=msg(key,...args),text=format(message)
    reasons?.set(text,message)
    return text
  }
  const withReasons=run=>{
    const outer=reasons
    reasons=new Map()
    try{return {result:run(),messages:reasons}}
    finally{reasons=outer}
  }
  const shortage='Es fehlen {0}.'
  return {t,labels,msg,format,phrase,percent,list,reason,withReasons,shortage,W,H,STEP,CELL,ASPECT,VERSION,speeds,normalSpeed,speedLabel,placesText,sin,cos,riverBend,direction,resources,names,colors,houses,colorNames,modes,roman,ages,pathsByAge,buildings,isGate,isBarrier,units,
    techs,levels,goods,nodeNames,clamp,sq,dist2,dist,random,nearest,fmt,title,artKey,team}
})()
