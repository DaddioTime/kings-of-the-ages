'use strict'
;((K)=>{
  const {HUD,$,icon,img,costRow,levels,ages,roman,fmt,artKey}=K
  const sep='<div class="ornament"></div>'
  const row=(...items)=>'<div class="row">'+items.join('')+'</div>'
  const btn=(id,label,glyph='',cls='')=>'<button type="button" data-do="'+id+'" class="btn '+cls+'">'+(glyph?icon(glyph):'')+label+'</button>'
  function stamp(info){
    const d=new Date(info.saved)
    return d.toLocaleDateString(K.language.region)+' · '+d.toLocaleTimeString(K.language.region,{hour:'2-digit',minute:'2-digit'})
  }
  function fontNotices(){
    // Packed editions include the notices and also work from file URLs.
    const notices=document.getElementById('font-licenses')?.content.textContent
    const links='<a href="LICENSE" target="_blank" rel="noopener">MIT</a> · <a href="NOTICE" target="_blank" rel="noopener">NOTICE</a> · '+
      '<a href="assets/fonts/CINZEL-LICENSE.txt" target="_blank" rel="noopener">Cinzel</a> · '+
      '<a href="assets/fonts/SOURCE-LICENSE.txt" target="_blank" rel="noopener">Source Sans 3</a>'
    return '<details class="fontNotices"><summary>'+K.t('Lizenzen')+' · MIT, Cinzel &amp; Source Sans 3</summary>'+
      (notices?'<pre lang="en" tabindex="0">'+K.escapeText(notices)+'</pre>':links)+'</details>'
  }
  function helpPart(page,app){
    const bind=(ctx,id,fallback)=>K.t(K.getKey(app,ctx,id,fallback))
    const modern=!!app.game.settings.heritage,reigns=app.game.settings.reigns
    const hasRelics=app.game.relics.length>0
    const homeGrowth=K.t('Wohnhäuser wachsen beim Aufstieg automatisch. Sie bieten')+' '+K.homeSize.slice(1,app.game.maxAge+1).join(' / ')+' '+K.t('Plätze. Lilienfels hat je einen Platz mehr.')
    if(page==='keys'){
      const old=app.scheme==='classic'
      const econ=bind('villager','build',old?'B':'Q'),arms=bind('villager','military',old?'V':'W')
      const keys=[
        [K.t('Dorfzentrum'),bind('global','home','H')],[K.t('Siedler ausbilden'),bind('hall','villager',old?'C':'Q')],[K.t('Untätiger Siedler'),'.'],[K.t('Freie Truppe'),','],
        [K.t('Alle Untätigen'),K.t('Umschalt + . / ,')],[K.t('Zentrum der Auswahl'),K.t('Leertaste')],
        [K.t('Wirtschaft'),econ],[K.t('Wehrbau'),arms],
        [K.t('Bauplätze in Serie'),'1–9'],[K.t('Fünf Häuser'),econ+' → '+bind('build','house',old?'E':'Q')+' → 5'],
        [K.t('Äcker anlegen'),bind('mill','fields','E')+' → 1–9 → Enter'],
        ...Object.entries(K.buildKeys).flatMap(([tab,dict])=>Object.entries(dict).map(([k,pair])=>[K.buildings[k].name,(tab==='build'?econ:tab==='special'?econ+' → '+bind('build','moreBuild','X'):arms)+' → '+bind(tab,k,pair[+old])])),
        [K.t('Aufstieg im Zentrum'),bind('hall','age','Z')],[K.t('Dorfglocke'),bind('hall','bell','A')],[K.t('Kaserne wählen'),K.t('Strg + B')],[K.t('Markt wählen'),K.t('Strg + M')],
        [K.t('Heer wählen'),bind('global','army','F')],[K.t('Alle Siedler'),bind('global','workers','L')],[K.t('Vorrücken'),bind('group','assault','R')],
        ...(reigns?[
          [K.t('Ziel angreifen'),bind('group','focusAttack','Z')],[K.t('Gebiet sichern'),bind('group','secure','D')],
          ...(app.game.settings.strategy?[[K.t('Angreifen'),bind('group','strike','E')],[K.t('Dorf angreifen'),bind('group','raidVillage','N')],[K.t('Weitere Befehle'),bind('group','battleMore','Y')]]:[[K.t('Dorf angreifen'),bind('group','strike','E')]]),[K.t('Gemeinsam im Bündnis'),bind('group','planAttack','T')]
        ]:[]),
        [K.t('Stellung halten'),bind('group','stand','V')],
        [K.t('Stopp für die Gruppe'),bind('group','halt','G')],[K.t('Zuflucht für Siedler'),bind('villager','shelter','T')+' '+K.t('/ Alt + Rechtsklick')],
        modern?[K.t('Dorfwall planen'),bind('wallPlan','villageWall','R')]:[K.t('Wohnhaus ausbauen'),bind('house','expandHouse','Q')],[K.t('Zentrum räumen'),bind('hall','leave','G')],[K.t('Reparieren'),bind('villager','fix','E')],[K.t('Gruppe merken'),K.t('Strg + 0–9')],
        [K.t('Schutzkreis'),bind('group','tactics','A')+' → '+bind('tactics','circle','C')],
        [K.t('Tor mitplanen'),bind('wallPlan','includeGate','T')],[K.t('Steintor sperren'),bind('gate','gateLock','Q')],[K.t('Mauerzug wählen'),bind('wall','selectWall','R')+' '+K.t('/ Doppelklick')],
        [K.t('Holzmauer verstärken'),bind('palisade','reinforce','A')],[K.t('Offenen Mauerbau stoppen'),bind('site','cancelRun','R')],[K.t('Baustelle abbrechen'),bind('site','cancelSite','X')],
        [K.t('Wohnhaus abreissen'),bind('house','demolish','Entf')+' '+K.t('/ Rücktaste')],[K.t('Auftrag anhängen'),K.t('Umschalt + Rechtsklick')],[K.t('Gruppe wählen'),'0–9'],[K.t('Fünf ausbilden'),K.t('Umschalt + Klick')],
        [K.t('Beim Ziehen des Rahmens'),K.t('S · Siedler / M · Heer / A · alle')],[K.t('Nur im eigenen Viertel zur Arbeit'),K.t('Umschalt +')+' '+bind('hall','resumeShift','R')],
        [K.t('Patrouille'),bind('group','tactics','A')+' → '+bind('tactics','patrol','R')],[K.t('Geleitschutz'),bind('group','tactics','A')+' → '+bind('tactics','escort','T')],
        [K.t('Karte bewegen'),K.t('Pfeile')],[K.t('Gegner zeigen'),bind('global','target',K.t('Ende'))],[K.t('Kartensignal im Team'),bind('global','signal','J')],[K.t('Lebensbalken'),K.t('Alt halten')],
        [K.t('Pause'),bind('global','pause','P')],[K.t('Tempo'),bind('global','speed','F4')],[K.t('Ton'),bind('global','sound','M')],[K.t('Zeitalter'),bind('global','eras','U')],
        ...(hasRelics?[[K.t('Reliquien durchgehen'),bind('global','relicGuide','F6')]]:[]),[K.t('Wirtschaft und Verlauf'),bind('global','ledger','F7')],
        [K.t('Kronrat'),bind('global','council','F8')],[K.t('Abbrechen / Menü'),'Esc'],[K.t('Hilfe'),bind('global','help','F1')]
      ]
      return row('<b>'+K.t('Belegung ·')+' '+(old?K.t('Klassisch'):K.t('Raster'))+'</b>',btn('scheme',old?K.t('Raster verwenden'):K.t('Klassisch verwenden')))+
        K.keyEditor(app)+'<p class="tiny">'+K.t('Baufolgen gelten für ausgewählte Siedler. Wähle erst die Kategorie und dann den Bauplan. Auf dem Mac ist Strg die Control-Taste.')+'</p>'+
        '<div class="hotkeys">'+keys.map(([name,key])=>'<div>'+name+'<kbd>'+key+'</kbd></div>').join('')+'</div>'+
        '<p class="tiny">'+K.t('Umschalt erweitert deine Auswahl. Doppelte Gruppentaste zentriert die Karte. Manche Funktionstasten belegt der Browser oder das Betriebssystem.')+'</p>'
    }
    if(page==='forces'){
      const entries=[
        ['scout0',K.t('Späher'),K.t('Erkundet selbständig. Ein Rechtsklick auf ein Schaf führt die Herde zurück zum Dorf.')],
        ['guard0',K.t('Wache'),K.t('Vielseitige Fusstruppe aus der Kaserne. Besonders stark gegen Rammböcke.')],
        ['spear0',K.t('Speerträger'),K.t('Günstige Antwort auf Reiter. In der Kaserne ab der Gildenzeit.')],
        ['skirm0',K.t('Plänkler'),K.t('Braucht kein Gold. Wirksam gegen Schützen, anfällig gegen Reiter.')],
        ['archer0',K.t('Schütze'),K.t('Ab der Gildenzeit am Schiessplatz. Wirksam gegen Wachen.')],
        ['knight0',K.t('Ritter'),K.t('Ab der Burgenzeit im Stall. Schnell und stark gegen Schützen.')],
        ['healer0',K.t('Heiler'),K.t('Erforsche Überzeugung im Kloster. Wähle nach der Friedenszeit einen Heiler ohne Reliquie und klicke mit rechts auf einen Gegner. Du brauchst einen freien Wohnplatz und sechs ungestörte Sekunden.')],
        ['engine',K.t('Wurfwerk'),K.t('Aufstellen und Abbauen brauchen Zeit. Ein aufgestelltes Wurfwerk greift Gebäude auf grosse Entfernung an.')],
        ['spear0',K.t('Taktik'),K.t('Wähle Linie, Kolonne, lockere Aufstellung, Quadrat oder zwei Flügel. Wähle Patrouille, um einen Weg zu wiederholen, oder Bewachen für eine Eskorte.')],
        ['ram',K.t('Rammbock'),K.t('In der Werkstatt ab der Burgenzeit. Zerstört Gebäude und braucht Begleitschutz.')],
        ['castle',K.t('Burg'),K.t('Verteidigt das Umland und bildet Wachen, Ritter und die Spezialtruppe deines Volkes aus. Alt zeigt die Reichweite.')],
        ['tower',K.t('Zuflucht'),K.t('Wähle Siedler und drücke')+' '+bind('villager','shelter','T')+K.t('. Klicke dann auf Zentrum, Turm oder Burg. Für Truppen zu Fuss nutze Alt und Rechtsklick auf das Schutzgebäude. Mit')+' '+bind('hall','leave','G')+' '+K.t('holst du die Besatzung')+' '+(modern?K.t('aus dem Dorfzentrum. Am Turm gilt')+' '+bind('tower','leave','V')+K.t(', an der Burg')+' '+bind('castle','leave','V')+'.':K.t('heraus.'))],
        ['veteran0',K.t('Aufwertungen'),K.t('Verbessere Truppen in ihrer Ausbildungsstätte. Gemeinsame Ausrüstung gibt es in der Schmiede.')],
        ['woodGate',K.t('I · Holzmauer und Holztor'),K.t('Wähle im Wehrbau die Holzmauer. Mit')+' '+bind('wallPlan','includeGate','T')+' '+K.t('planst du ab drei Feldern ein Tor ein. Mit')+' '+bind('woodGate','gateLock','Q')+' '+K.t('verriegelst du das fertige Holztor.')],
        ...(app.game.settings.marches?[
          ['wall',K.t('II · Steinmauer und Steintor'),K.t('Beim Aufstieg wird Holz zu Stein. Mit')+' '+bind('wallPlan','swapMaterial','M')+' '+K.t('wechselst du beim Mauern wieder zu Holz. Mit')+' '+bind('wall','insertGate','T')+' '+K.t('ersetzt du ein Mauerstück durch ein Tor.')],
          ['palisade',K.t('Anschlüsse prüfen'),K.t('Ziehe bis zur Baumkrone oder zum Felsen. Der grüne Haken bestätigt die Verbindung an dieser Stelle. Orange Punkte zeigen schon vor dem Bau einen nahen Umweg. Wähle später ein Mauerstück, um erneut zu prüfen. Rot markiert eine Lücke, Gelb ein freies Ende.')],
          ...(app.game.settings.bankWalls?[['wall',K.t('Am Ufer bauen'),K.t('Ziehe die Mauer ein Stück ins Wasser. Sie endet an Land. Achte auf den grünen Haken und «Uferanschluss». Zusätzliche Stücke um einen Baum sind im Preis enthalten. Brücken bleiben frei.')]]:[])
        ]:[['wall',K.t('II · Steinmauer und Steintor'),K.t('Wähle die fertige Mauer per Doppelklick. Mit')+' '+bind('walls','reinforce','A')+' '+K.t('verstärkst du einen Holzmauerzug. Mit')+' '+bind('wall','insertGate','T')+' '+K.t('ersetzt du ein Steinmauerstück durch ein Tor.')]]),
        ['house',K.t('Abreissen'),K.t('Wähle eigene Gebäude mit Umschalt und Klick. Bei einem Wohnhaus öffnet')+' '+bind('house','demolish','Entf')+' '+K.t('die Bestätigung. Die Rücktaste funktioniert ebenfalls. Das Hauptzentrum ist geschützt.')],
        ['villager0',K.t('Entlassen'),K.t('Mit Entf oder der Rücktaste kannst du eigene Leute entlassen. Prüfe die Zahl und bestätige erst dann. Wohnraum wird sofort frei, mitgeführte Vorräte gehen verloren.')],
        ['site',K.t('Bau abbrechen'),bind('site','cancelSite','X')+' '+K.t('stoppt eine Baustelle,')+' '+bind('site','cancelRun','R')+' '+K.t('alle offenen Teile eines Mauerzugs. Du erhältst 90 % zurück. Bei Umbauten bleibt die alte Befestigung stehen.')],
        ...(modern?[
          ['forge',K.t('Schmiede'),K.t('Unter «Truppen» hat jede Truppengattung je eine Reihe für Stärke und Schutz. Nach der Forschung erscheint die nächste Stufe am selben Platz. Feinstahl und Kettenhemden stehen unter «Allgemein».')],
          ['university',K.t('Universität'),K.t('Wehrbau verbessert Türme, Mauern und Schutzplätze. Unter «Bauten» findest du Bauzeit, Haltbarkeit und Wohnraum. Unter «Stadt» verbesserst du Heilung, Sicht und Ertrag.')]
        ]:[['university',K.t('Universität'),K.t('Ab der Burgenzeit macht Bergfried die Türme stärker. In der Königszeit verbessert Baumeister alle Gebäude.')]]),
        ['dock',K.t('Hafen'),K.t('Auf schiffbaren Karten am Ufer bauen. Fischer liefern ihren Fang hier ab und können Fischzuchten anlegen. Handelsschiffe fahren zu verbündeten Häfen am selben See.')],
        ['ferry',K.t('Fähre'),K.t('Schicke mit Rechtsklick acht Personen an Bord, nach dem Ausbau zwölf. Bei grossen Gruppen helfen freie Fähren in der Nähe. Wähle sie aus und klicke rechts auf das Zielufer.')],
        ...(modern?[
          ['eraHouse1',K.t('Wohnraum'),homeGrowth+' '+K.t('In der Universität bringt das Stadtrecht zwei weitere Plätze.')],
          ['yeoman0',K.t('Briten'),K.t('In der Burg trainierst du Langbogenschützen. Ihre grosse Reichweite hilft besonders im Schutzkreis.')],
          ['era9Hall4',K.t('Chinesen'),K.t('Dein Team baut schneller. In der Burg kannst du Salvenschützen und ihre Elite ausbilden.')],
          ['elephant0',K.t('Bengalen'),K.t('Die Burg bildet Kriegselefanten aus. Die Ernte jeder neuen Saat fällt für das ganze Team grösser aus.')]
        ]:[
        ['house',K.t('Wohnraum'),K.t('Ein fertiges Haus bietet zunächst fünf Plätze, bei Lilienfels sechs. Wähle es an und baue mit')+' '+bind('house','expandHouse','Q')+' '+K.t('ab Zeitalter II das Dach aus (acht Plätze) und ab III die Etage (zehn). Ausbildungen reservieren Platz. Die Dorfglocke ruft Siedler in sichere Gebäude.')],
        ]),
        ['trader',K.t('Handelskarren'),K.t('Pendelt ab dem Markt zum Markt eines Verbündeten oder zum Handelsposten. Rechtsklick ändert die Route.')]
      ]
      return '<div class="guide">'+entries.map(([key,label,desc])=>'<div>'+img(key)+'<h2>'+label+'</h2><p>'+desc+'</p></div>').join('')+'</div>'
    }
    return '<div class="guide">'+[
      [K.t('1. Schafe nutzen'),K.t('Wähle zwei Siedler und klicke mit rechts auf ein Schaf. Schicke den dritten in den Wald. Späher bringen dir per Rechtsklick auf Schafe eine Herde ins Dorf.')],
      [K.t('2. Das Dorf erweitern'),modern?homeGrowth+' '+K.t('Die Punkttaste springt zum nächsten freien Siedler.'):K.t('Ein Wohnhaus bietet fünf Plätze, mit Ausbau ab II acht und ab III zehn. Lilienfels hat jeweils einen Platz mehr. Nach dem Bau helfen Siedler in der Nähe. Mit der Punkttaste findest du freie Siedler.')],
      [K.t('3. Wege verkürzen'),K.t('Baue eine Holzhütte am Wald, eine Mühle bei den Beeren und ein Berglager bei Gold und Stein. Für einen Acker brauchst du eine Mühle.')],
      [K.t('4. Aufsteigen'),K.t('Baue zwei verschiedene Gebäude aus Holzhütte, Mühle, Berglager und Kaserne. Sammle')+' '+app.game.epoch(2).cost.food+' '+K.t('Nahrung. Wähle mit der Krone beim Aufstieg einen dauerhaften Vorteil.')],
      [K.t('5. Verbündete'),K.t('Der Kronrat zeigt die Reiche und deine Lieferungen. Im Bündnis teilt ihr die Sicht. Hilf deinem Partner mit Rohstoffen oder bitte ihn um Beistand.')],
      [K.t('6. Gewinnen'),app.game.mission?K.episode(app.game.mission.chapter).objective:app.game.scenario?K.sceneGoals[app.game.scenario.plan.goal].desc:K.victoryRules[app.game.settings.victory].desc],
      ...(modern?[
        [K.t('Ausbilden und forschen'),K.t('Blau bildet Einheiten aus, Gold zeigt Forschungen. Die violette Krone führt ins nächste Zeitalter. Das Papierkorbsymbol öffnet die Bestätigung zum Abreissen.')],
        [K.t('Ein Wall ums Dorf'),K.t('Wähle eine Holzmauer oder Steinmauer und drücke')+' '+bind('wallPlan','villageWall','R')+K.t('. Über dem Dorfzentrum erscheint ein Ring. Weiter aussen änderst du die Grösse. Mit')+' '+bind('wallPlan','includeGate','T')+' '+K.t('fügst du ein Tor ein oder entfernst es. Ein Klick bestätigt den ganzen Plan.')],
        [K.t('Schutzkreis'),K.t('Markiere Heiler und Schützen zusammen. Wähle Taktik und dann Schutzkreis (')+bind('group','tactics','A')+' → '+bind('tactics','circle','C')+K.t('). Rechtsklick legt das Ziel fest. Die Heiler bleiben innen.')],
        [K.t('Jagd und Aussaat'),K.t('Verlassene Beute verschwindet nach 90 Spielsekunden. Solange eine Mühle steht, bestellen die Siedler abgeerntete Äcker automatisch für je 45 Holz.')]
      ]:[
      [K.t('Einheit oder Upgrade?'), K.t('Blaue Aufträge bilden eine Person oder ein Fahrzeug aus. Goldene Aufträge verbessern dein Reich. Grün steht für den Ausbau eines Hauses, Violett für den Aufstieg.')]
      ]),
      [K.t('Wo werde ich angegriffen?'),K.t('Klicke auf die rote Meldung oder das Ausrufezeichen auf der Karte. Die Kamera zoomt zum Angriff. Die Zahl wechselt zwischen bis zu fünf Orten. «Letzter Angriff» bleibt bis zum Schliessen mit × sichtbar.')],
      ...(app.game.map==='archipelago'||app.game.settings.strategy&&app.game.terrain.regions?[
        [K.t('Auf eine andere Insel'),app.game.settings.strategy?K.t('Wähle deine Truppen und klicke mit rechts auf eine andere Insel. Freie Fähren holen die Gruppe ab und fahren bei Bedarf mehrmals. Fahrzeuge und Reliquien bleiben an Land. Klicke direkt auf eine Fähre, um selbst zu steuern.'):K.t('Baue einen Hafen und bilde eine Fähre aus. Wähle deine Krieger und klicke mit rechts auf die Fähre. Sobald alle an Bord sind, wähle das Schiff und klicke mit rechts auf die Zielinsel. Für einen bestimmten Landeplatz klickst du direkt auf den Strand.')]
      ]:[]),
      ...(reigns?[
        [K.t('Welcher Angriff passt?'),app.game.settings.strategy?K.t('Mit «Angreifen» kämpft die Gruppe sofort in der Nähe. Ohne Feind markierst du einen Ort. Rechtsklick auf einen Gegner setzt das erste Ziel. «Halten» verteidigt am Platz, «Passiv» unterbindet Gegenangriffe.'):K.t('Rechtsklick auf einen Gegner oder «Ziel angreifen» gilt nur diesem Ziel. «Vorrücken» kämpft unterwegs. «Gebiet sichern» bekämpft sichtbare Gegner im markierten Kreis. «Dorf angreifen» sucht auch den grösseren Bereich der Siedlung ab.')],
        [K.t('Kartensignal im Team'),K.t('Wähle ein Signal mit 1–8 und markiere die Stelle auf der Karte oder Minikarte. Nur deine Verbündeten sehen das Signal und hören es in ihrer Sprache. Ein Klick auf die Meldung zeigt den Ort.')],
        [K.t('Gemeinsam angreifen'),K.t('Mit einem menschlichen Verbündeten kannst du nach dem Frieden «Gemeinsam» wählen und ein Ziel markieren. Dein Partner wählt eigene Truppen und klickt auf «Mitziehen». Nach 30 Spielsekunden brecht ihr gleichzeitig auf.')]
      ]:[]),
      ...(hasRelics?[
        [K.t('Reliquien suchen'),bind('global','relicGuide','F6')+' '+K.t('zeigt das nächste Suchgebiet. Über der Minikarte siehst du, wie viele Truhen entdeckt wurden. Öffne dort die Liste und schicke einen Späher oder ab der Burgenzeit einen Heiler los.')],
        [K.t('Gold im Kloster'),K.t('Jede Reliquie im eigenen Kloster bringt 30 Gold pro Spielminute, mit Klosterschatz 45.')+' '+
          (K.relicRule(app.game.settings)==='victory'?K.t('Für den Sieg zählen die Truhen des ganzen Bündnisses.'):K.t('Das Sammeln aller Truhen beendet diese Partie nicht.'))+' '+K.t('Für ein Weltwunder brauchst du keine Reliquie.')]
      ]:[]),
      ...(app.game.valley?[
        [K.t('Bauplätze in Serie'),K.t('Wähle ein Gebäude und drücke 1–9 für die Anzahl. Klicke die Bauplätze an oder ziehe eine Häuserreihe. Nach der Serie helfen die Siedler auf nahen Baustellen und kehren dann zur bisherigen Arbeit zurück. Mit Umschalt + Rechtsklick gibst du das nächste Ziel selbst vor.')],
        [K.t('Das erste Viertel planen'),K.t('Umschalt + B öffnet den Bauplan. Ziehe Häuser oder Äcker auf die Karte. Erst wenn du den Plan ausführst, brauchen die Siedler Material. Mit dem Hammer über der Minikarte findest du auch die Wirtschaftsberatung.')],
        ...(app.game.settings.edition>=101?[
          [K.t('Bauen und kopieren'),K.t('Umschalt + D kopiert das eigene Gebäude als neuen Bauplan. Türme setzt du nacheinander. Esc oder Rechtsklick beendet die Reihe. Mit Umschalt + B öffnest du die Stadtplanung.')],
          [K.t('Aufträge verschieben'),K.t('Ziehe Aufträge innerhalb eines Gebäudes an den gewünschten Platz. Mit der Tastatur verwendest du Alt und die linke oder rechte Pfeiltaste. Bereits geleistete Arbeit bleibt erhalten.')]
        ]:[]),
        [K.t('Äcker um die Mühle'),K.t('Wähle bei einer fertigen Mühle oder einem Dorfzentrum «Äcker». Stelle die Anzahl mit 1–9 ein und bestätige mit Enter. Jeder Siedler baut und bestellt einen eigenen Acker. Alternativ wählst du Siedler und den Acker im Baumenü. Umschalt + Klick auf die Mühle oder das Zentrum legt jeweils ein Feld an.')],
        [K.t('Wachtürme ausbauen'),modern?K.t('Wähle einen Wachturm. Mit')+' '+bind('tower','keeps','A')+' '+K.t('startest du «Bergfried» an der Universität ab Stufe III, mit')+' '+bind('tower','volley','G')+' '+K.t('«Doppelschuss» in der Burg ab Stufe IV. Jede Forschung gilt für alle eigenen Wachtürme.'):K.t('Erforsche ab der Burgenzeit an der Universität «Bergfried». Alle eigenen Wachtürme erhalten mehr Leben, Reichweite und Angriff. Ab der Königszeit erhöht «Doppelschuss» in der Burg die Schussfolge.')],
        [K.t('Beim Forschen'),K.t('Öffne den Technologiebaum und wähle eine Forschung. Im Vergleich siehst du die Wirkung und die betroffenen Einheiten. Was deinem Volk fehlt, siehst du dort ebenfalls.')],
        [K.t('Handelswege prüfen'),bind('global','ledger','F7')+' '+K.t('zeigt den Haushalt und die Erträge jeder Route. Klicke auf den Ausgangsort, um zum Markt oder Hafen zu springen.')],
        [K.t('Wege und Viertel'),K.t('Ziehe mit einem Siedler mehrere Häuser oder Äcker in einem Zug auf. Unter Wirtschaft und Weitere findest du Weiden, Strassen und Brücken. Strassen entstehen ebenfalls durch Ziehen. Für Pflaster kannst du bestehende Strassen überbauen.')],
        [K.t('Tiere und Handel'),K.t('Treibe zwei Schafe in eine Weide oder kaufe ein Paar. Alle 70 Spielsekunden kommt ein Lamm zur Welt. Freigelassene Schafe liefern Nahrung. Am Markt kannst du eine Handelsroute einrichten.')],
        [K.t('Dein Haushalt'),bind('global','ledger','F7')+' '+K.t('zeigt die Bilanz der letzten Spielminute. Wähle eine Kennzahl und ziehe über das Diagramm, um frühere Werte zu vergleichen.')],
        [K.t('Weitere Übergänge'),K.t('An schmalen Stellen in Kronenfurt und an der Bernsteinküste zeigen grüne Linien, wo mit einem Siedler eine Holzbrücke gebaut werden kann. Die fest eingezeichneten Übergänge bleiben erhalten.')]
      ]:[])
    ].map(([title,p])=>'<div><h2>'+title+'</h2><p>'+p+'</p></div>').join('')+'</div>'+
      '<div class="tiny">'+K.t('Rechtsklick gibt Aufträge, Linksklick wählt aus. Auf dem Touchscreen tippst du erst die Einheit, dann das Ziel an. Ein Finger bewegt die Karte, zwei zoomen. Langes Tippen auf eine Aktion zeigt die Kosten. Umschalt setzt mehrere Baupläne. Mit Umschalt und Rechtsklick hängst du weitere Aufträge an.')+'</div>'
  }
  Object.assign(HUD.prototype,{
    showBackdrop(launch){
      const screen=$('backdrop')
      screen.hidden=false
      K.dawn.show(launch,launch&&this.app.opening&&this.page==='welcome')
    },
    close(){
      K.gallery.close()
      this.trail=[]
      if(this.app.opening){K.menus.openStart(this.app);return}
      this.page=''
      K.dawn.show(false,false)
      $('backdrop').hidden=true
      $('world').focus({preventScroll:true})
      this.app.keys.clear()
      this.app.refresh()
    },
    show(page){
      K.gallery.close()
      const app=this.app,g=this.game,t=this.t
      this.hideTip()
      if(app.opening&&page==='menu')page='welcome'
      if(!this.returning)K.menus.visit(this,page)
      if(this.page==='new'&&page!=='new'){
        if(app.opening&&page==='welcome')K.matchPreview.suspend()
        else K.matchPreview.stop()
      }
      const previous=page==='new'&&this.page==='new'?$('dialog').querySelector('.matchBody'):null
      const y=previous?.scrollTop||0,focus=previous?.contains(document.activeElement)?document.activeElement.dataset.do:''
      if(page==='eras'&&this.page!==page){
        this.choice=0
        this.preview=Math.min(t.age+1,g.maxAge)
      }
      if(page!=='council'&&page!=='league'||!this.page)this.ack=''
      if(page!=='replace')app.pendingGame=null
      this.page=page
      this.liveKey=this.dialogState()
      app.keys.clear();app.view.showBars=false
      app.stopGesture()
      const menu=page==='menu',settings=page==='settings'
      const statline=g.mission?'<div class="center tiny">'+K.chapterTitle(g.mission.chapter)+' · '+fmt(g.clock)+'</div>':g.scenario?'<div class="center tiny">'+K.escapeText(g.scenario.plan.name)+' · '+fmt(g.clock)+'</div>':'<div class="center tiny">'+g.terrain.name+' · '+g.seed+' · '+K.victoryRules[g.settings.victory].name+' · '+levels[g.difficulty].name+' · '+fmt(g.clock)+'</div>'
      const back=btn('resume',K.t('Zurück'),'back')
      let title='',content='',symbol='',wide=false
      if(page==='fieldArmy'){
        title=K.t('Heeresübersicht');wide=true;content=K.commandPost.roster(app)
      }else if(page==='perimeter'){
        title=K.t('Dorfverteidigung');wide=true;content=K.commandPost.report(app)
      }else if(page==='muster'){
        title=K.t('Automatische Verstärkung');wide=true;content=K.commandPost.policy(app)
      }else if(page==='captainsInfo'){
        title=K.t('Neue Strategien aktivieren')
        content='<p>'+K.t('Ab jetzt gelten Formationsboni, lernende Gegner und geschützte Landungen. Die bisherigen Statistiken bleiben erhalten.')+'</p>'+row(back,btn('adoptCaptains',K.t('Umstellen'),'play','primary'))
      }else if(page==='commandersInfo'){
        title=K.t('Heeresführung aktivieren')
        content='<p>'+K.t('Diese Partie erhält die neuen Truppenbefehle. Automatische Verstärkung und Rückzug bleiben zunächst aus.')+'</p>'+row(back,btn('adoptCommanders',K.t('Umstellen'),'play','primary'))
      }else if(page==='graphics'){
        title=K.t('Grafik und Bewegung');wide=true
        content=K.gallery.markup(app)
      }else if(page==='ledger'){
        title=K.t('Wirtschaft und Verlauf');wide=true
        content=K.ledger.markup(app)+row(btn('resume',g.result?K.t('Zur Bilanz'):K.t('Zurück ins Spiel'),'play','primary'))
      }else if(page==='worldMap'){
        title=K.t('Landkarte');wide=true
        content=K.mapFilters.markup(app)
      }else if(page==='reliquary'){
        title=K.t('Reliquie entnehmen');symbol='shrine'
        const church=g.get(app.abbeyId),active=g.timers.some(t=>t.key[0]==='r')
        const items=g.relics.filter(r=>r.temple===church?.id&&church?.team===g.me&&(!app.chestId||r.id===app.chestId))
        content=items.length?'<p>'+K.t('Dieses Kloster liefert')+' '+g.storedGold(g.me,church).income+' '+K.t('Gold pro Spielminute. Jede entnommene Reliquie kostet dich vorübergehend')+' '+g.relicGoldPerMinute(g.me)+' '+K.t('Gold pro Minute. Ein Heiler kann sie vor dem Kloster wieder aufnehmen.')+'</p>'+
          (active?'<p class="warn">'+K.t('Dein Bündnis verliert die laufende Siegesfrist. Sobald alle Truhen wieder gesichert sind, beginnt sie von vorn.')+'</p>':'')+
          items.map(r=>row(btn('unsealNow-'+r.id,K.t('Nr.')+' '+(1+g.relics.indexOf(r))+' '+K.t('entnehmen'),'shrine',active?'danger':'primary'))).join(''):'<p>'+K.t('Hier ist keine eigene Reliquie mehr eingelagert.')+'</p>'
        content+=row(btn('resume',K.t('Zurück ins Spiel'),'play'))
      }else if(page==='matchRules'){
        title=K.t('Spielregeln');symbol='book';wide=true
        content=K.menus.matchRules(app)+row(btn('resume',K.t('Zurück'),'back','primary'))
      }else if(page==='relicBook'){
        title=g.relics.length&&g.guide().every(p=>p.owned)?K.t('Klöster schützen'):K.t('Reliquien finden')
        symbol='shrine';wide=true
        content=K.relicBook(app)+row(btn('resume',K.t('Zurück ins Spiel'),'play','primary'))
      }else if((page==='plans'||page==='advice')&&g.settings.dynasty){
        title=page==='plans'?K.t('Stadtplanung'):K.t('Wirtschaftsberatung')
        wide=true;content=K.steward.render(app,page)
      }else if(page==='welcome'){
        content=K.menus.welcome(this)
      }else if(app.opening&&K.showcase&&(page==='trailer'||page==='screenshots')){
        title=page==='trailer'?K.t('Gameplay-Trailer'):K.t('Screenshots')
        content=K.showcase.view(page)
      }else if(page==='moreModes'){
        title=K.t('Weitere Modi');content=K.menus.modes()
      }else if(menu){
        content=K.menus.menu(app)
      }else if(settings){
        content=K.settings.render(app)
      }else if(page==='helpMenu'){
        title=K.t('Hilfe &amp; Tasten')
        const legacy=
          (!app.net&&!app.playback&&K.canAdoptCaptains(g,g.me)?btn('captainsInfo',K.t('Neue Strategien aktivieren')):'')+
          (!app.net&&!app.playback&&K.canAdoptCommanders(g,g.me)?btn('commandersInfo',K.t('Heeresführung aktivieren')):'')+
          (!app.net&&!app.playback&&K.canAdoptStrategy(g,g.me)?btn('strategyInfo',K.t('Kampfregeln aus 9.3 aktivieren')):'')+
          (!app.net&&!app.playback&&K.canAdoptBanks(g,g.me)?btn('banksInfo',K.t('Uferanschlüsse aktivieren')):'')+
          (!app.net&&!app.playback&&K.canAdoptReigns(g,g.me)?btn('reignsInfo',K.t('Auf Version 9.0 umstellen')):'')+
          (!app.net&&K.canAdoptMarches(g,g.me)?btn('marchesInfo',K.t('Auf Version 8.1 umstellen')):'')+
          (!app.net&&K.canAdoptVillage(g,g.me)?btn('villageInfo',K.t('Neue Dorfregeln für diesen Spielstand')):'')
        content=K.menus.help(app,legacy)
      }else if(page==='endMenu'){
        title=app.net?K.t('Raum verlassen?'):K.t('Partie beenden?')
        content=K.menus.end(app)
      }else if(page==='strategyInfo'&&!app.net&&!app.playback&&K.canAdoptStrategy(g,g.me)){
        title=K.t('Kampfregeln aus 9.3 aktivieren')
        content='<p>'+K.t('Alle Reiche nutzen die neue Zielsuche, Gegenangriffe und automatische Überfahrten mit freien Fähren.')+'</p>'+
          '<p>'+K.t('Die Umstellung gilt für die laufende Partie. Deine bisherige Datei bleibt unverändert. Speichere unter einem neuen Namen, wenn du beide Fassungen behalten möchtest.')+'</p>'+
          row(back,btn('adoptStrategy',K.t('Umstellen'),'play','primary'))
      }else if(page==='banksInfo'&&!app.net&&!app.playback&&K.canAdoptBanks(g,g.me)){
        title=K.t('Uferanschlüsse aktivieren')
        content='<p>'+K.t('Kurze Lücken zwischen Mauerenden und Wasser schliessen sich in allen Reichen. Wer im Weg steht, rückt auf das nächste freie Feld. Brücken bleiben offen.')+'</p>'+
          '<p>'+K.t('Die Umstellung gilt für die laufende Partie. Deine bisherige Datei bleibt unverändert. Speichere unter einem neuen Namen, wenn du beide Fassungen behalten möchtest.')+'</p>'+
          row(back,btn('adoptBanks',K.t('Umstellen'),'play','primary'))
      }else if(page==='reignsInfo'&&!app.net&&!app.playback&&K.canAdoptReigns(g,g.me)){
        title=K.t('Spielstand auf 9.0 umstellen')
        content='<p>'+K.t('Du erhältst die neuen Angriffsbefehle, Tore und Bauwerke. Dorf, Rohstoffe, Tiere und Siegbedingungen bleiben erhalten. Die fünf Startschafe gibt es beim Erstellen einer neuen Karte.')+'</p>'+
          '<p>'+K.t('Die Umstellung gilt für die laufende Partie. Deine bisherige Datei bleibt unverändert. Speichere unter einem neuen Namen, wenn du beide Fassungen behalten möchtest.')+'</p>'+
          row(back,btn('adoptReigns',K.t('Umstellen'),'play','primary'))
      }else if(page==='marchesInfo'&&!app.net&&K.canAdoptMarches(g,g.me)){
        title=K.t('Spielstand auf 8.1 umstellen')
        content='<p>'+K.t('Dein Dorf und die Rohstoffe bleiben erhalten. Dichte Baumreihen schliessen an Mauern an. Wer dort steht, rückt auf das nächste freie Feld. Holzmauern und Holztore werden ab der Gildenzeit zu Stein. Du kannst auf erkundetem Gelände bauen.')+(g.settings.weather==='change'?' '+K.t('Das wechselhafte Wetter wird klar.'):'')+'</p><p>'+K.t('Diese Entscheidung gilt für die laufende Partie. Frühere Speicherstände bleiben unverändert, bis du sie überschreibst.')+'</p>'+row(back,btn('adoptMarches',K.t('Umstellen'),'play','primary'))
      }else if(page==='villageInfo'&&!app.net&&K.canAdoptVillage(g,g.me)){
        title=K.t('Neue Dorfregeln')
        content='<p>'+K.t('Du kannst in dieser Partie Wohnhäuser auf acht und später zehn Plätze erweitern. Deine Bauleute helfen auf benachbarten Baustellen. Jedes Dorfzentrum nimmt bis zu 15 Personen auf.')+'</p>'+
          '<p>'+K.t('Die Regeln gelten ab jetzt für alle Reiche. Deine Karte, die Vorräte und der bisherige Spielverlauf bleiben erhalten. Für eine grössere Karte brauchst du eine neue Partie.')+'</p>'+
          '<p class="tiny">'+K.t('Wenn du später mit den bisherigen Regeln weiterspielen möchtest, lege vor dem Wechsel einen eigenen Spielstand an.')+'</p>'+
          row(back,btn('adoptVillage',K.t('Jetzt aktivieren'),'play','primary'))
      }else if(page==='book'){
        title=K.t('Die Chronik von Kronenfurt');wide=true
        content=K.chronicle.book(g,this.practice)
      }else if(page==='mission'&&g.mission){
        title=K.chapterTitle(g.mission.chapter);wide=true
        content=K.chronicle.briefing(g,this.bookAck,app.net)
      }else if(page==='tales'){
        title=K.t('Eigene Kampagnen');wide=true
        content=K.library.library(app)
      }else if(page==='editor'){
        title=K.t('Szenarioeditor');wide=true
        content=app.editor.html()
      }else if(page==='sceneInfo'){
        const plan=g.scenario.plan,goal=K.sceneGoals[plan.goal]
        title=K.escapeText(plan.name);symbol=plan.goal==='capture'?'flag':'crest'
        content=(g.scenario.journey?K.library.caption(g.scenario.journey):'')+'<h2>'+goal.name+'</h2><p>'+goal.desc+'</p><p class="tiny center">'+g.realm()+' · '+K.colorNames[g.me]+' · '+g.terrain.name+'</p>'+
          K.cartography.logs(plan,g.scenario.fired,g.scenario.done)+(plan.goal==='capture'?row(btn('sceneFlag',K.t('Zum Banner'),'locate')):'')+
          row(g.scenario.journey?btn('tales-home',K.t('Eigene Kampagnen')):btn('sceneBack',K.t('Zurück zum Editor')),btn('sceneAgain',K.t('Neustart')),btn('resume',g.started?K.t('Weiterspielen'):K.t('Losspielen'),'play','primary'))
      }else if(page==='tapes'){
        title=K.t('Wiederholungen')
        const length=(g.tick-(g.recorder?.initial.tick||0))*K.STEP,count=g.recorder?.orders.length||0
        content='<p>'+K.t('Während der Wiedergabe ruht deine aktuelle Partie. Mit Esc kehrst du an dieselbe Stelle zurück.')+'</p>'+
          (g.started||g.result?'<div class="incoming"><h3>'+g.terrain.name+' · '+fmt(length)+'</h3><p class="tiny">'+K.gameTitle+' '+K.release+' · '+count+' '+K.t('bestätigte Befehle')+'</p>'+
          row(btn('watch',K.t('Ansehen'),'play','primary'),btn('exportTape',K.t('Datei speichern'),'save'))+'</div>':'')+
          '<p class="tiny">'+K.t('Öffne eine gespeicherte Aufzeichnung dieses Regelstands. Du kannst die Perspektive wechseln, vorspulen oder direkt zu einer Zeitmarke springen.')+'</p>'+
          '<input type="file" id="tapeFile" accept=".json,application/json" hidden><p id="tapeNote" class="tiny center" role="status"></p>'+
          row(btn(g.result?'result':'menu',K.t('Zurück')),btn('importTape',K.t('Datei öffnen'),'load'))
      }else if(page==='resetPair'&&app.net?.paired&&app.net.seat===0){
        title=K.t('Partie beenden?');symbol='treaty'
        content='<p>'+K.t('Ihr kehrt beide in den Spielraum zurück. Speichere die Partie vorher im Menü, wenn ihr später weiterspielen möchtet.')+'</p>'+
          row(btn('menu',K.t('Abbrechen')),btn('net:confirmReset',K.t('Partie beenden'),'','danger'))
      }else if(page==='network'){
        title=K.t('Mehrspieler');symbol='treaty'
        content=K.web?.hasRoom?'<p>'+K.t('Euer privater Spielraum öffnet sich in einem neuen Tab. Die laufende Einzelpartie bleibt hier.')+'</p>'+
          '<div class="row"><a class="btn primary" href="raum/" target="_blank" rel="noopener noreferrer">'+K.t('Spielraum öffnen')+'</a></div>'+row(back):
          '<p>'+K.t('Öffne eine Einladung direkt im Browser oder füge sie hier ein. Deine laufende Partie bleibt in diesem Tab.')+'</p>'+K.joinForm()+sep+
          '<h3>'+K.t('Freunde einladen')+'</h3><p>'+K.t('Öffne ein Terminal im entpackten Spielordner und starte')+' <code>node tools/room.cjs --lan</code>. '+
          K.t('Auf dem Mac öffnest du alternativ')+' <strong>KOTA-LAN.command</strong>'+K.t('. Im Spielraum klickst du auf')+' <strong>'+K.t('Einladung kopieren')+'</strong>'+K.t('. Über diesen Link erhalten deine Freunde automatisch einen freien Platz.')+'</p>'+
          '<p class="tiny">'+K.t('Nur der Gastgeber benötigt Node.js ab Version 22. Lass das Terminal während der Partie offen. Für ein Spiel über mehrere Netze kannst du einen privaten HTTPS-Spielraum nutzen.')+'</p>'+row(back)
      }else if(page==='new'){
        this.options??={...g.settings,seed:g.seed,procedural:true,expanse:true,living:true,dynasty:true,pace:app.speed}
        content=K.freeMatch(this)
      }else if(page==='dismiss'){
        const group=this.removeIds.map(id=>g.get(id)),n=group.length
        if(n&&group.every(u=>K.dismissable(u,g.me))){
          const one=n===1,name=one?g.level(group[0].type,g.me).name:n+' '+K.t('Einheiten')
          title=K.phrase('{0} entlassen?',name)
          content='<p>'+(one?K.t('Damit wird ein Wohnplatz frei.'):K.phrase('Damit werden {0} Wohnplätze frei.',n))+' '+K.t('Die Ausbildungskosten werden nicht erstattet.')+'</p>'+
            (group.some(u=>u.carry)?'<p class="warn">'+K.t('Getragene Vorräte gehen verloren.')+'</p>':'')+
            (group.some(u=>u.relic)?'<p class="warn">'+K.t('Getragene Reliquien bleiben am Boden.')+'</p>':'')+
            row(btn('resume',K.t('Behalten')),btn('confirmDismiss',one?K.t('Entlassen'):K.phrase('{0} entlassen',n),'','danger'))
        }else{
          title=K.t('Auswahl geändert')
          content=row(btn('resume',K.t('Zurück ins Spiel')))
        }
      }else if(page==='demolish'||page==='cancelBuild'){
        const cancel=page==='cancelBuild',ids=this.removeIds
        const b=g.get(ids[0]),spec=K.buildings[b?.type]
        const plan=cancel?g.cancellationPlan(g.me,ids):g.demolitionPlan(g.me,ids)
        if(plan.error){
          title=K.t('Auswahl geändert')
          content='<p class="center">'+K.t('Der bisherige Auftrag ist nicht mehr möglich.')+'</p>'+row(btn('resume',K.t('Zurück ins Spiel')))
        }else{
          const name=ids.length===1?spec.name:ids.length+' '+K.t('Gebäude',true)
          title=cancel?(ids.length===1?K.t('Bau abbrechen?'):K.phrase('{0} Baustellen abbrechen?',ids.length)):K.phrase('{0} abreissen?',name)
          symbol=g.art(b.type,b.team)
          if(cancel){
            content=ids.length>1?'<p class="center">'+K.t('Fertige Mauerstücke und Tore bleiben stehen.')+'</p>':'<p class="center">'+name+' '+K.t('im Bau')+'</p>'
            content+='<p class="center">'+K.t('Du erhältst 90 % der Baukosten zurück.')+'</p><div class="cost">'+costRow(plan.refund)+'</div>'
            if(plan.restored)content+='<p class="center">'+(ids.length===1?K.buildings[b.previous.type].name+' '+K.t('wird wiederhergestellt.'):K.t('Die vorherige Befestigung wird wiederhergestellt.'))+'</p>'
          }else{
            const groups=new Map()
            for(const o of plan.list)groups.set(o.type,(groups.get(o.type)||0)+1)
            content=ids.length>1?'<p class="center">'+Array.from(groups,([type,n])=>n+' × '+K.buildings[type].name).join(' · ')+'</p>'+sep:''
            content+='<p class="center">'+(ids.length===1?K.t('Der Bauplatz wird'):K.t('Die Bauplätze werden'))+' '+K.t('sofort frei. Die Baukosten erhältst du nicht zurück.')+'</p>'
            if(plan.capacity!==g.cap(g.me)){
              content+='<p class="center">'+K.t('Wohnplätze ·')+' '+g.cap(g.me)+' → <strong>'+plan.capacity+'</strong></p>'
              if(plan.occupied>plan.capacity)content+=('<p class="center warn">'+K.t('Deine Leute bleiben im Spiel. Für weitere Einheiten fehlt dann Wohnraum.')+'</p>')
            }
            if(plan.residents)content+='<p class="center">'+K.t('Einquartierte Personen kommen wieder heraus (')+plan.residents+').</p>'
            if(plan.orders)content+='<p class="center">'+K.t('Offene Aufträge werden abgebrochen. Du erhältst die Kosten zurück.')+'</p><div class="cost">'+costRow(plan.refund)+'</div>'
            if(groups.has('market')&&!g.list(g.me,'market',true).some(o=>!ids.includes(o.id)))content+=('<p class="warn center">'+K.t('Dein letzter Markt fällt weg. Wartende Karren fahren weiter, sobald du einen neuen Markt baust.')+'</p>')
          }
          content+=row(btn('resume',K.t('Behalten')),btn('confirmRemoval',cancel?(ids.length===1?K.t('Bau abbrechen'):K.t('Alle abbrechen')):K.t('Abreissen'),'','danger'))
        }
      }else if(page==='surrender'){
        title=K.t('Aufgeben?');symbol='flag'
        content='<p class="center">'+K.t('Dein Reich scheidet aus der Partie aus.')+'</p>'+
          row(back,btn('giveup',K.t('Aufgeben'),'','danger'))
      }else if(page==='load'||page==='save'){
        const write=page==='save'
        title=write?K.t('Spiel speichern'):K.t('Spiel laden')
        const keys=write?['slot1','slot2','slot3']:['auto','slot1','slot2','slot3']
        const labels={auto:K.t('Automatisch'),slot1:K.t('Spielstand 1'),slot2:K.t('Spielstand 2'),slot3:K.t('Spielstand 3')}
        content='<p class="tiny center">'+K.t('Die Speicherplätze gehören zu diesem Browser auf diesem Gerät.')+'</p><div class="stack">'+
          keys.map(key=>{
            const info=app.saved(key)
            return '<button class="btn slot" data-do="'+(write?'write-':'read-')+key+'" '+(!write&&!info?'disabled':'')+'>'+
              '<span><b>'+labels[key]+'</b><small>'+(info?stamp(info)+'<br>'+ages[info.game.teams[info.me||0].age].name+' · '+fmt(info.game.clock)+' · '+levels[info.game.difficulty].name:K.t('Leer'))+
              '</small></span>'+icon(write?'save':'load')+'</button>'
          }).join('')+btn(write?'exportSolo':'importSolo',write?K.t('Als Datei speichern'):K.t('Datei öffnen'),write?'save':'load')+
          (write?'':'<input type="file" id="soloFile" accept=".json,application/json" hidden>')+
          '<p id="soloNote" class="tiny center" role="status">'+K.t('Mit einer Datei kannst du auch in einem anderen Browser weiterspielen.')+'</p>'+back+'</div>'
      }else if(page==='overwrite'||page==='replace'){
        const write=page==='overwrite'
        title=write?K.t('Überschreiben?'):K.t('Partie ersetzen?')
        content='<p>'+(write?K.t('Der bisherige Spielstand an diesem Speicherplatz wird ersetzt.'):K.t('Ungespeicherter Fortschritt in der laufenden Partie geht beim Laden verloren.'))+'</p>'+
          row(btn(write?'save':'load',K.t('Abbrechen')),btn((write?'store-':'restore-')+this.slot,write?K.t('Überschreiben'):K.t('Laden'),'','primary'))
      }else if(page==='result'&&g.mission){
        title=g.result.winner===0?(K.episode(g.mission.chapter).marks?K.t('Übung bestanden'):K.t('Kapitel abgeschlossen')):K.t('Auftrag gescheitert');wide=true
        content=K.chronicle.ending(g,app.net)
      }else if(page==='result'){
        const win=g.allied(g.result?.winner,g.me)
        title=g.result?.winner===-1?K.t('Unentschieden'):win?K.t('Sieg in Kings of the Ages'):K.t('Niederlage')
        wide=g.teams.length>2;symbol=win?'crown':'helm'
        const what=g.scenario?(win?K.t('Szenario gewonnen.')+' ':K.t('Szenario beendet.')+' ')+K.escapeText(g.scenario.plan.name):g.result?.reason==='alliance'?K.t('Alle verbleibenden Reiche haben Frieden geschlossen.'):g.result?.reason==='giveup'?K.t('Du hast die Partie aufgegeben.'):g.result.winner===-1?K.t('Die Partie endet mit einem Gleichstand.'):(win?K.t('Dein Bündnis gewinnt durch')+' ':K.t('Das andere Bündnis gewinnt durch')+' ')+({fallen:K.t('das Ausscheiden der Spieler'),conquest:K.t('Eroberung'),breach:K.t('die Zerstörung des Sternenpalasts'),defend:K.t('die Verteidigung des Sternenpalasts'),relics:K.t('den Klostersieg'),wonder:K.t('das Weltwunder'),ruins:K.t('die Kontrolle der drei Ruinen'),hill:K.t('die Kontrolle des Sonnenhügels'),time:K.t('Punkte'),trade:K.t('den Handelssieg'),rush:K.t('den Wunderlauf'),regicide:K.t('Königsmord'),hall:K.t('die Zerstörung der Dorfzentren')}[g.result.reason]||K.victoryRules[g.settings.victory].name)+'.'
        content='<p class="center">'+what+'</p>'+statline+sep+'<div class="resultsScroll"><div class="results" style="grid-template-columns:1.6fr repeat('+g.teams.length+',minmax(67px,1fr))"><b>'+K.t('Bilanz')+'</b>'+
          g.teams.map(t=>'<span style="color:'+K.colors[t.id]+'">'+K.colorNames[t.id]+'</span>').join('')+
          [[K.t('Zeitalter'),s=>roman[s.age]],[K.t('Punkte'),s=>K.score(s)],[K.t('Ausgebildet'),s=>s.stats.trained],[K.t('Gesammelt'),s=>s.stats.gathered],[K.t('Handelsgold'),s=>s.stats.traded],[K.t('Geheilt'),s=>Math.round(s.stats.healed)],[K.t('Gebaut'),s=>s.stats.buildings],[K.t('Gegner besiegt'),s=>s.stats.kills]]
            .map(([key,fn])=>'<div>'+key+'</div>'+g.teams.map(s=>'<span>'+fn(s)+'</span>').join('')).join('')+'</div></div>'+sep+
          row(g.valley?btn('ledger',K.t('Wirtschaft und Verlauf')):'',
            g.tick&&(app.net?app.net.seat===0:g.recorder)?btn('highlights',K.t('Höhepunkte'),'play'):'')+
          (g.scenario?.journey?K.library.ending(g):g.scenario?row(btn('sceneBack',K.t('Zum Editor')),btn('sceneAgain',K.t('Noch einmal'),'play','primary')):'')+
          (app.net?(app.net.seat===0?row(btn('net:record',K.t('Wiederholung speichern'),'save'),g.mission?'':btn('net:rematch:same',K.t('Revanche auf gleicher Karte')),btn('net:rematch',K.t('Neue Runde vorbereiten'),'play','primary')):'<p class="center">'+K.t('Der Gastgeber kann eine neue Runde vorbereiten.')+'</p>'):row(btn('tapes',K.t('Wiederholung')),btn('load',K.t('Laden'),'load'),btn('new',K.t('Neue Partie'),'play','primary')))
      }else if(page==='tree'){
        wide=true;title=K.t('Technologiebaum')
        content=K.renderTree(this)+row(btn('eras',K.t('Zeitalter')),btn('resume',K.t('Zurück ins Spiel'),'play','primary'))
      }else if(page==='eras'){
        title=K.t('Aufstieg der Reiche');wide=true
        const hall=g.upgradeHall(g.me,app.first()),err=g.canQueue(hall,'age'),idx=this.preview,age=g.epoch(idx)
        const next=t.age+1===idx,order=hall?.queue.find(o=>o.type==='age'),fixed=t.choices[idx]??(next?order?.choice:undefined)
        const path=fixed??this.choice
        content='<div class="timeline">'+ages.slice(1,g.maxAge+1).map((a,k)=>{
          const i=k+1
          return '<button data-do="preview-'+i+'" class="btn '+(i===idx?'selected':'')+'">'+img(i===5&&t.choices[5]===1?'citadel':artKey('hall',i))+
            '<b>'+roman[i]+'</b><small>'+a.name+'</small></button>'
        }).join('')+'</div><div class="ageBody"><h2>'+age.name+(t.age===idx?' '+K.t('· Aktuell'):t.age>idx?' '+K.t('· Erreicht'):'')+'</h2>'+
          '<p>'+age.desc+'</p>'+
          (idx>t.age?'<div class="cost">'+costRow(age.cost,t)+'<span>'+icon('time')+age.time+' s</span></div>'+
          '<div class="needs">'+(age.count?K.t('Zwei davon')+' ':'')+(age.count?[age.requires]:g.routesFor(idx)).map(route=>route.map(key=>'<span class="'+(g.has(g.me,key)?'done':'')+'">'+img(key)+K.buildings[key].name+(g.has(g.me,key)?' ✓':'')+'</span>').join(age.count?'':' + ')).join((' '+K.t('oder')+' '))+'</div>':'')+
          (idx>1?'<h3>'+(fixed!==undefined?K.t('Deine Wahl'):next?K.t('Wähle einen dauerhaften Vorteil'):K.t('Mögliche Vorteile'))+'</h3><div class="options">'+K.pathsByAge[idx].map((v,n)=>
            '<button class="btn slot '+(path===n&&(next||fixed!==undefined)?'selected':'')+'" data-do="choice-'+n+'" '+(!next||fixed!==undefined?'disabled':'')+'>'+
            img(v.icon)+'<span><b>'+(next&&!order?(n?'W':'Q')+' · ':'')+v.name+'</b><small>'+v.desc+'</small></span></button>').join('')+'</div>':'')+'</div>'+
          (next&&err?'<div class="center warn">'+err+'</div>':'')+
          row(btn('resume',K.t('Zurück')),btn('tree',K.t('Technologiebaum')),next?(err?'':btn('advance',K.t('Aufstieg beginnen'),'advance','primary')):t.age<g.maxAge?btn('preview-'+(t.age+1),K.t('Nächster Aufstieg'),'advance','primary'):'')
      }else if(page==='council'||page==='league'){
        title=K.t('Kronrat');wide=true
        content='<div class="tabs">'+btn('council',K.t('Reiche und Handel'),'',page==='council'?'selected':'')+
          btn('league',K.t('Lieferungen ·')+' '+Math.floor(t.renown/K.supplyGoal),'',page==='league'?'selected':'')+'</div>'
        if(page==='league'){
          const total=K.supplyGoal,mult=t.choices[5]===0?2:1
          content+='<div class="supplyHero">'+img('shipment')+'<div><h2>'+K.phrase('{0} Ansehen',Math.floor(t.renown))+'</h2>'+
            '<p>'+K.phrase('Sammeln, Bauen, Handel und Ausbildung bringen Ansehen. Fordere für {0} Punkte eine Lieferung an. Du kannst bis zu zwei ansparen.',total)+'</p>'+
            '<div class="track"><span style="width:'+Math.min(100,t.renown/total*100)+'%"></span></div></div></div>'+
            '<div class="supplyList">'+Object.entries(K.supplies).map(([key,item])=>
              '<button class="btn" data-do="ship-'+key+'" '+(t.shipment||t.renown<total?'disabled':'')+'>'+img(item.icon)+'<b>'+item.name+'</b>'+
              '<small>'+Object.entries(item.goods).map(([k,n])=>n*mult+' '+K.names[k]).join('<br>')+'</small></button>').join('')+'</div>'+
            '<p class="tiny center">'+(t.shipment?K.supplies[t.shipment.key].name+' '+K.t('kommt in')+' '+Math.ceil(t.shipment.arrival-g.clock)+' '+K.t('Spielsekunden an.'):K.t('Eine Lieferung erreicht dich in 20 Spielsekunden.'))+'</p>'
        }else{
          const allies=g.allies(g.me)
          const rate=g.rates(g.me)
          const markets=g.list(g.me,'market',true)
          const market=markets.find(m=>app.view.selected.has(m.id))||markets.find(m=>m.id===app.first()?.origin)||markets[0]
          const partners=[...g.structures.filter(m=>g.partner(m,g.me)),...g.posts].filter(p=>!market||g.roadLink(market,p))
          const request=g.openRequest(g.me)
          if(request&&!t.out){
            const what=request.order
            const need=K.names[what]|| (what==='raid'?K.t('einen gemeinsamen Angriff'):K.t('Schutz für das Dorf'))
            const count=g.availableAid(g.me).length
            const reply=what==='commerce'?K.t('Märkte verbinden'):K.names[what]?K.phrase('{0} senden','100 '+need):K.phrase('{0} freie Truppen schicken',count)
            content+='<div class="incoming"><h3>'+g.realm(request.from)+(what==='commerce'?' '+K.t('schlägt eine gemeinsame Handelsroute vor'):request.joint?' '+K.t('schlägt einen gemeinsamen Angriff vor'):' '+K.t('bittet um')+' '+need)+'</h3>'+
              row(btn('reply',reply,'flag','primary'),btn('decline',K.t('Ablehnen')))+'</div>'
          }
          content+='<div class="realmCards">'+g.teams.map(o=>{
            const h=g.knownPosition(o.id),rel=o.out?K.t('Ausgeschieden'):g.me===o.id?K.t('Dein Reich'):g.allied(o.id,g.me)?K.t('Verbündet'):g.relations[o.id][g.me]==='enemy'?K.t('Gegner'):K.t('Neutral')
            return '<button class="realm btn" data-do="focus-'+(h?.id||0)+'" '+(o.out||!h||h.ghost?'disabled':'')+'><i style="background:'+K.colors[o.id]+'"></i><span><b>'+g.realm(o.id)+'</b>'+
              '<small>'+rel+(o.out?'':!h?' '+K.t('· Unerkundet'):h.ghost?' '+K.t('· Letzte Sichtung'):' · '+roman[o.age]+' · '+ages[o.age].name)+(g.valley&&!o.out&&!g.humans.includes(o.id)?' · '+(g.settings.captains?K.captainName(o.ai.persona):K.personas[o.ai.persona].name)+(g.settings.frontier&&g.settings.victory==='standard'?' · '+K.victoryRules[g.mandate(o.id).goal].name:''):'')+'</small></span>'+(!h?'':icon('locate'))+'</button>'
          }).join('')+'</div>'+sep+
          (g.settings.open&&!t.out?('<h2>'+K.t('Diplomatie')+'</h2><p class="tiny">'+K.t('Über Bündnisse entscheidet ihr gemeinsam. Neutralität beendet Kämpfe, ohne die Sicht zu teilen. Eine Kriegserklärung beendet alle Vereinbarungen mit diesem Reich.')+'</p>')+
            g.teams.filter(a=>!a.out&&a.id!==g.me).map(a=>{
              const rel=g.relations[g.me][a.id],incoming=g.offers.some(o=>o.to===g.me&&o.from===a.id),offered=g.offers.some(o=>o.from===g.me&&o.to===a.id)
              const pact=(order,label,style='')=>btn('pact-'+order+'-'+a.id,label,'',style)
              return '<div class="pact"><b>'+g.realm(a.id)+'</b><span>'+
                (incoming?pact('accept',K.t('Annehmen'),'primary')+pact('decline',K.t('Ablehnen')):offered?'<small>'+K.t('Angebot offen')+'</small>':rel!=='ally'?pact('offer',K.t('Bündnis anbieten')):'')+
                (rel!=='neutral'?pact('neutral',K.t('Neutral')):'')+(rel!=='enemy'?pact('enemy',K.t('Krieg erklären')):'')+'</span></div>'
            }).join('')+sep:'')+
          '<h2>'+K.t('Handelswege')+'</h2>'+
          (market?'<p class="tiny">'+K.t('Wähle das Ziel für')+' '+(markets.length>1?K.t('Markt')+' '+(markets.indexOf(market)+1):K.t('deinen Markt'))+
            K.t('. Die Auswahl gilt für seine fahrenden und neuen Karren. Bisher verdient ·')+' '+t.stats.traded+' '+K.t('Gold.')+'</p>'+
            '<div class="destinations">'+partners.map(p=>'<button class="btn '+(g.destination(market)===p?'selected':'')+'" data-do="link-'+market.id+'-'+p.id+'">'+
              img(p.kind==='post'?'post':'market')+'<span>'+g.routeName(p)+'<small>'+g.routeValue(g.me,market,p)+' '+K.t('Gold je Fahrt')+'</small></span></button>').join('')+'</div>':
            '<p class="tiny">'+K.t('Bilde am Markt Handelskarren aus. Sie pendeln zum Markt eines Verbündeten oder zu einem freien Handelsposten. Das Gold erhältst du bei der Rückkehr.')+'</p>'+
            row(...g.posts.filter(p=>!g.terrain.regions||g.roadLink(g.home(g.me)||g.homes[g.me],p)).map(p=>btn('focus-'+p.id,g.terrain.regions?g.routeName(p):K.t('Handelsposten')+' '+(p.x<g.W/2?K.t('West'):K.t('Ost')),'locate'))))
          if(g.sea&&!t.out){
            const docks=g.list(g.me,'dock',true)
            content+=sep+('<h2>'+K.t('Seehandel')+'</h2><p class="tiny">'+K.t('Ein Handelsschiff bringt das Gold bei seiner Rückkehr zu deinem Hafen. Es kann nur Häfen am selben See anlaufen.')+'</p>')
            if(!docks.length)content+=('<p class="tiny">'+K.t('Baue einen Hafen mit einem Siedler unter Wirtschaft › Weitere.')+'</p>')
            for(const [i,port] of docks.entries()){
              const partners=g.partnersAt(port)
              content+='<h3>'+(port.y<g.H/2?K.t('Nordsee'):K.t('Südsee'))+' '+K.t('· Hafen')+' '+(i+1)+'</h3>'+
                (partners.length?'<div class="destinations">'+partners.map(p=>'<button class="btn '+(g.seaDestination(port)===p?'selected':'')+'" data-do="seaway-'+port.id+'-'+p.id+'">'+img('merchant')+'<span>'+g.realm(p.team)+'<small>'+g.seaValue(g.me,port,p)+' '+K.t('Gold je Fahrt')+'</small></span></button>').join('')+'</div>':'<p class="tiny">'+K.t('Noch kein verbündeter Hafen erreichbar.')+'</p>')
            }
          }
          if(!t.out)for(const ally of allies){
            const goods=kind=>K.resources.map(k=>'<button class="btn" data-do="'+kind+'-'+k+'-'+ally.id+'">'+img(k)+K.names[k]+'</button>').join('')
            content+=sep+'<h2>'+K.phrase('{0} unterstützen',g.realm(ally.id))+'</h2>'+
              '<p class="tiny">'+(g.has(g.me,'market')?K.t('Sende 100 Einheiten.')+' '+(rate.tariff?K.t('Der Zoll beträgt 10 weitere Einheiten. Freihandel hebt ihn auf.'):K.t('Deine Lieferungen sind zollfrei.')):K.t('Baue einen Markt, um Rohstoffe zu senden.'))+'</p>'+
              (g.has(g.me,'market')?'<div class="gift">'+goods('tribute')+'</div>':'')+
              (g.mission?'':'<h3>'+K.t('Um Hilfe bitten')+'</h3><div class="gift">'+goods('request')+'</div>'+
              row(btn('request-assist-'+ally.id,K.t('Dorf schützen')),btn('request-raid-'+ally.id,K.t('Gemeinsam angreifen')),g.humans.includes(ally.id)?btn('signal',K.t('Ort zeigen · J'),'locate'):''))
          }
        }
        content+=(this.ack?'<div class="center tiny">'+this.ack+'</div>':'')+row(btn('resume',K.t('Zurück ins Spiel'),'play','primary'))
      }else if(['help','keys','forces'].includes(page)){
        wide=true;title=K.t('Spielanleitung')
        const tabs=[['help',K.t('Erste Schritte')],['forces',K.t('Truppen und Bauten')],['keys',K.t('Steuerung')]]
        content='<div class="tabs">'+tabs.map(([k,label])=>btn(k,label,'',page===k?'selected':'')).join('')+'</div>'+
          helpPart(page,app)+(page==='help'?fontNotices():'')+row(btn('resume',K.t('Zurück ins Spiel'),'play','primary'))
      }else return
      const el=$('dialog')
      if(page==='new'){
        if(!previous){el.dataset.setupTab='match';el.dataset.rulesPage='goal';el.dataset.activeSeat='0'}
        el.className='matchScreen'
        el.innerHTML=content
      }else if(page==='welcome'||menu||settings){
        el.className=menu?'panel royalMenu':settings?'panel preferences':'titleScene'
        el.innerHTML=content
      }else{
        el.className='panel'+(wide?' wide':'')+(page==='tree'?' techDialog':page==='editor'?' sceneDialog':page==='book'?' bookDialog':page==='mission'||page==='result'&&g.mission?' storyDialog':'')
        el.innerHTML='<i></i>'+(page==='result'?'':'<button class="close" data-do="resume" aria-label="'+K.t('Schliessen')+'">'+icon('cross')+'</button>')+
          (symbol?img(symbol,'medallion'):'')+'<h1 id="dialogTitle">'+title+'</h1>'+content
      }
      if(!['welcome','settings','new','moreModes'].includes(page)&&app.opening){
        for(const b of el.querySelectorAll('[data-do=resume]:not(.close)')){
          b.textContent=K.t('Zurück zur Auswahl')
        }
      }
      K.menus.attach(app)
      K.commandPost.bind(app,el,page)
      this.showBackdrop(app.opening)
      el.scrollTop=0
      if(page==='new')el.querySelector('.matchBody').scrollTop=y
      el.focus({preventScroll:true})
      if(focus)el.querySelector('[data-do="'+focus+'"]')?.focus({preventScroll:true})
      const previews=()=>{
        if(page==='new'){
          const opts=K.setupOptions(this.options,this.mode),elms=el.querySelector('[data-overview]')
          K.matchPreview.atlas(el.querySelector('.places'),{...opts,seed:this.options.seed>>>0,mode:this.mode,maxAge:this.maxAge,difficulty:this.level})
          elms.textContent=opts.sides.length+' '+K.t('Reiche ·')+' '+K.sizes[opts.size]+' · '+K.speedLabel(K.eraRate(opts,opts.startAge,this.options.pace))+(opts.autoPace?' '+K.t('· dynamisch'):'')
        }
      }
      if(page==='new'){
        const filter=key=>{
          for(const b of el.querySelectorAll('[data-region]'))b.hidden=key!=='all'&&b.dataset.region!==key
          for(const b of el.querySelectorAll('[data-atlas]'))b.setAttribute('aria-pressed',String(b.dataset.atlas===key))
          previews()
        }
        for(const b of el.querySelectorAll('[data-atlas]'))b.onclick=()=>filter(b.dataset.atlas)
        filter('all')
      }else previews()
      if(page==='tree'){
        const shelf=el.querySelector('.techScroll'),chosen=el.querySelector('.techScroll .chosen')
        if(chosen)shelf.scrollTop=chosen.getBoundingClientRect().top-shelf.getBoundingClientRect().top-shelf.clientHeight*.36
      }
      if(page==='graphics')K.gallery.bind(app)
      if(page==='worldMap')K.mapFilters.bind(app)
      if(page==='ledger')K.ledger.bind(app)
      if(page==='editor')app.editor.bind()
      if(page==='tales')K.library.bind(app)
      if(page==='load')$('soloFile').onchange=e=>app.importSolo(e.target)
      if(page==='tapes')$('tapeFile').onchange=e=>K.importTape(app,e.target)
      if(page==='keys')K.bindEditor(app)
      if(page==='new'){
        K.templates.bind(this)
        K.bindOptions(el,this.options,()=>{K.templates.edited(this);previews()},(key,value)=>{
          app.execute((key==='difficulty'?'level':key)+'-'+value)
          const selector=key==='mode'&&el.dataset.setupTab==='players'?'[data-roster-mode]':'[data-setup="'+key+'"]'
          el.querySelector(selector)?.focus({preventScroll:true})
        })
      }
      if(settings)K.settings.bind(app)
    },
    // In a network match the simulation keeps running while dialogs
    // are open. Refresh only when a meaningful value changed.
    dialogState(){
      const g=this.game,t=this.t
      if(this.page==='plans'||this.page==='advice')return [Math.floor(g.clock/2),t.layout?.priority,t.layout?.active,
        t.layout?.items.map(p=>[p.lot,p.x,p.y,p.type]),t.ruinedLots?.map(p=>p.lost),t.autoAssign].join('|')
      if(this.page==='mission'&&g.mission)return [g.started,Math.floor(g.clock),g.missionStatus().short].join('|')
      if(this.page==='fieldArmy')return [Math.floor(g.clock),t.guards?.map(p=>p.serial),t.escortSiege,g.partnerOrders?.size].join('|')
      if(this.page==='worldMap')return Math.floor(this.game.clock*2)
      if(this.page==='reliquary')return this.game.relics.map(r=>r.temple).join('.')+'-'+this.game.timers.some(t=>t.key[0]==='r')
      if(this.page==='matchRules')return Math.floor(g.clock)
      if(this.page==='relicBook')return K.relicBook(this.app)
      if(this.page==='ledger')return [Math.floor(g.clock),g.alliedMask(g.me),g.result?.winner].join('|')
      if(this.page==='demolish'||this.page==='cancelBuild')return [g.cap(g.me),g.pop(g.me),g.reserved(g.me),this.removeIds.map(id=>{
        const b=g.get(id)
        return b?[b.done,b.garrison?.length,b.queue.map(q=>q.type)]:null
      })].join('|')
      if(this.page==='eras'){
        const hub=g.upgradeHall(g.me,this.app.first())
        return [t.age,hub?.id,g.canQueue(hub,'age'),hub?.queue.some(o=>o.type==='age')].join('|')
      }
      if(this.page==='league')return [Math.floor(t.renown),t.shipment?.arrival,Math.ceil((t.shipment?.arrival||g.clock)-g.clock),t.age].join('|')
      if(this.page==='council')return [g.relations[g.me],JSON.stringify(g.offers),t.stats.traded,g.openRequest(g.me)?.expires,
        g.teams.map(o=>o.out?0:o.age),g.structures.filter(o=>o.type==='dock'&&o.done&&g.allied(o.team,g.me)).map(m=>[m.id,m.seaway]),g.structures.filter(o=>o.type==='market'&&o.done&&g.allied(o.team,g.me)).map(m=>[m.id,m.rally?.target]),
        t.learned.length,Math.floor(t.renown/K.supplyGoal)].join('|')
      return ''
    },
    syncDialog(){
      if(!this.page)return
      K.menus.sync(this.app)
      const current=this.dialogState()
      if(current===this.liveKey)return
      if(this.page==='worldMap'){
        this.liveKey=current
        K.mapFilters.paint(this.app)
        return
      }
      if(this.page==='ledger'){
        this.liveKey=current
        K.ledger.refresh(this.app)
        return
      }
      const el=$('dialog'),top=el.scrollTop,focus=document.activeElement?.dataset?.do
      this.show(this.page)
      if(focus)el.querySelector('[data-do="'+focus+'"]')?.focus({preventScroll:true})
      el.scrollTop=top
    }
  })
})(globalThis.KF)
