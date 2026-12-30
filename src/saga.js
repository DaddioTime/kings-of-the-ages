'use strict'
// All campaign milestones inspect the same state as an ordinary match.
// The storm is driven by game ticks, so pausing and saving are exact.
;((K)=>{
  const {enlist,estate,check,fmt,STEP}=K
  const story=(map,seed,nation,age,limit,reason,data)=>({
    mode:'duel',size:'small',map,seed,sides:[0,1],civilizations:[nation,(nation+3)%8],age,limit,reason,...data
  })
  K.chapters.push(
    story('atolls',27933,4,2,300,'catch',{
      title:'Die Netze von Seeweiler',cover:'fishing',kind:'Fischerei',
      story:'Das Eis gibt den Hafen frei. Mit dem ersten Boot bringt Runa Holz von der Furt. In Seeweiler warten die Familien auf den ersten Fang. Vor der Mole stehen nur noch die alten Pfähle.',
      objective:'Lege eine Fischzucht an, erforsche Treibnetze und bring 168 Nahrung aus dem Wasser in den Hafen.',
      hint:'Wähle das Fischerboot und lege im freien Wasser eine Fischzucht an. Das Boot liefert selbständig ab. Die Treibnetze findest du am Hafen.',
      end:'Sechs volle Körbe stehen auf der Mole. Ganz unten im letzten Netz glänzt eine kleine Scheibe aus Messing. Auf ihr ist der Weg zu einem alten Kloster eingeritzt.'}),
    story('meadow',38176,3,3,420,'abbey',{
      title:'Die Sonnenscheibe',cover:'shrine',kind:'Pilgerreise',
      story:'Die Äbtissin erkennt den Weg auf der Scheibe. Er führt durch die Auen zum verlassenen Heiligtum. Runa soll die Reliquie bergen, bevor der Fluss die alten Wege überspült.',
      objective:'Baue ein Kloster. Lass einen Heiler eine Reliquie finden und im Kloster niederlegen.',
      hint:'Ein Heiler wartet am Dorfzentrum. Öffne die Reliquienkarte und schicke ihn ins erste Suchgebiet. Mit einem fertigen Kloster bringt er den Fund nach Hause.',
      end:'Im Sockel der Reliquie steckt ein Siegel aus Rothenfels. Die Steinmetze haben den Pass wiedergefunden und laden Runa auf die Höhe ein.'}),
    story('mesa',61293,1,3,360,'archway',{
      title:'Das Tor zum Hochland',cover:'castle',kind:'Baukunst',
      story:'An der Passhöhe zeichnet der Baumeister mit einem Stock einen Torbogen in den Schnee. Der Stein ist da. Was fehlt, sind ein sicherer Aufgang und ein Dach für den Winter.',
      objective:'Erforsche Baugerüste an der Universität. Stelle eine Burg und ein Steintor fertig.',
      hint:'Du kannst mehrere Siedler gemeinsam bauen lassen. Setze das Steintor auf das mittlere Segment der vorhandenen Steinmauer neben dem Dorf.',
      end:'Als die Steinmetze das Gerüst abbauen, sehen sie zwischen den Bergen das Meer. Ein rotes Segel läuft in die Bucht ein.'}),
    story('atolls',94052,4,3,480,'farbank',{
      title:'Hinter der Brandung',cover:'ferry',kind:'Überfahrt',fog:false,
      story:'An Bord der Fähre sind Saatgut, Werkzeug und ein Bündel Briefe. Auf der Nachbarinsel gibt es Land für ein zweites Dorf. Runa hat den Familien eine gemeinsame Überfahrt versprochen.',
      objective:'Setze mindestens drei Siedler mit der Fähre über. Gründe auf der zweiten Insel ein weiteres Dorfzentrum und behalte dort drei Siedler.',
      hint:'Markiere Siedler und klicke rechts auf die Fähre. Wähle nach dem Einsteigen die Fähre, dann «Anlanden» und das gegenüberliegende Ufer. Für dieses Kapitel ist die Seekarte offen.',
      end:'Vom neuen Dorfzentrum sieht Runa bei klarer Sicht den Hafen von Seeweiler. Der erste Brief von der Insel geht an die Gärtner im Süden.'}),
    story('oasis',76416,7,3,420,'orchard',{
      title:'Der Garten im Sand',cover:'mill',kind:'Bewässerung',mode:'triple',sides:[0,0,1],civilizations:[7,6,2],
      story:'Die Gärtner von Sonnenau haben Wasser gefunden. Eine einzige Quelle muss für beide Dörfer reichen. Runa zieht mit den Kindern kleine Kanäle vom Brunnen bis zu den Feldern.',
      objective:'Baue drei Äcker, erforsche Bewässerung und schicke dem Nachbardorf insgesamt 300 Nahrung.',
      hint:'Die Mühle steht bereits. Erforsche dort zuerst Tiefpflug, danach Bewässerung. Lass Siedler auf den Äckern arbeiten. Die Lieferung kannst du hier oder im Kronrat auslösen.',
      end:'Als der erste Wagen den Hain erreicht, weht Staub über den Kamm. In den Bergen erlischt das Licht des Leuchtturms.'}),
    story('highlands',81829,5,3,180,'beacon',{
      title:'Das Licht am Kamm',cover:'tower',kind:'Unwetter',
      story:'Drei Gewitter ziehen über die Hochstrasse. So lange die Laterne oben auf dem Turm brennt, finden die Fuhrleute den Weg. Runa trägt Bretter hinauf und bleibt bei der Turmwache.',
      objective:'Halte den alten Wachturm drei Minuten lang instand. Nach der dritten Böe muss er wieder mindestens 90 % seiner Lebenspunkte haben.',
      hint:'Nach 00:25, 01:10 und 02:05 schlägt das Wetter zu. Schicke deine Siedler mit Rechtsklick zum beschädigten Turm. Für Reparaturen brauchen sie Holz.',
      end:'Bei Tagesanbruch stehen vor dem Turm acht Wagen aus acht Reichen. Jeder trägt einen anderen Stein für den Bau an der Furt.'}),
    story('river',104331,0,5,540,'festival',{
      title:'Die Nacht der acht Reiche',cover:'wonder',kind:'Abschluss',
      story:'Runa kehrt dorthin zurück, wo einmal nur das Zollhaus stand. Über dem Fluss schweben die Laternen der acht Reiche. Für das Fest fehlen noch das Dach des Saals und das Licht der Sonnenscheibe.',
      objective:'Erforsche Dreifelderwirtschaft in der Burg. Errichte den Sternenpalast und bewahre eine Reliquie im Kloster.',
      hint:'Die acht Wagen haben das Baumaterial gebracht. Lass mehrere Siedler am Sternenpalast arbeiten. Schicke den Heiler schon während des Baus auf die Suche.',
      end:'Vom Steg aus zählt Runa die acht Spiegelbilder im Wasser. Hinter ihr ruft ein Kind nach der Fähre. Sie löst das Tau. Morgen führt der Weg wieder ans andere Ufer.'})
  )
  const training=(title,kind,cover,objective,hint,marks,age=1)=>story('plains',50371+marks[0],0,age,marks[2],'medal',{
    title,kind,cover,objective,hint,marks,story:K.t('Übungsplatz · Die Zeit läuft ab dem ersten Auftrag. Du kannst jederzeit pausieren und deine nächsten Schritte planen.'),
    end:K.t('Übung abgeschlossen. Deine beste Zeit bleibt auf diesem Gerät gespeichert.')})
  K.lessons=[
    training('Ein Dach für alle','Baufolge','house','Stelle zwei Wohnhäuser und eine Holzhütte fertig.','Verteile die Bauaufträge auf deine drei Siedler. Kurze Laufwege sparen Zeit.',[27,52,110]),
    training('Ein Dorf wächst','Ausbildung','villager0','Erreiche acht Siedler.','Wähle das Dorfzentrum und stelle fünf Siedler in die Warteschlange. Du hast genug Nahrung und freie Plätze.',[65,100,180]),
    training('Drei grüne Felder','Landwirtschaft','mill','Stelle drei Äcker fertig und erforsche Tiefpflug.','Erteile den Forschungsauftrag in der Mühle und platziere mit mehreren Siedlern Äcker rundherum.',[34,69,145],2),
    training('Auf der Pilgerroute','Orientierung','shrine','Bringe eine Reliquie ins Kloster.','Dein Heiler und das Kloster warten am Dorfplatz. Öffne die Reliquienkarte und wähle das nächstgelegene Suchgebiet.',[45,95,200],3),
    training('Der erste Aufstieg','Zeitalter','hall2','Erreiche die Gildenzeit.','Baue eine Holzhütte und eine Mühle. Beginne den Aufstieg am Dorfzentrum. Der Vorrat reicht für den gesamten Weg.',[63,96,180]),
    {...training('Der erste Handel','Handel','trader','Verdiene mit Karren 120 Gold durch Handel.','Die Handelsroute steht. Schicke die zwei bereitstehenden Karren zum verbündeten Markt oder bilde weitere Händler aus.',[87,145,270],2),mode:'triple',sides:[0,0,1],civilizations:[0,6,3]}
  ]
  const threshold=K.chapters.length
  K.episode=i=>Number.isInteger(i)&&i>=0?(i<threshold?K.chapters[i]:K.lessons[i-threshold]):null
  K.medal=(c,ticks)=>[K.t('Gold'),K.t('Silber'),K.t('Bronze')][Math.max(0,c.marks.findIndex(sec=>ticks<=sec/STEP))]
  const storm=[25,70,125]
  const otherShore=(g,o)=>g.islandHere(o)?.team.includes(1)
  const sanctuary=g=>g.list(0,'chapel',true).some(b=>g.relics.some(r=>r.temple===b.id))
  function harbor(g){
    const p=g.harborSites(0,{x:g.W/2,y:g.H/2}).find(o=>!g.canBuild(0,'dock',o,false,true)&&g.nav.route(g.people(0,'villager')[0],o.land,25).length)
    if(!p)throw Error(K.t('Der Hafen fehlt.'))
    const dock=g.addBuilding('dock',0,p,true)
    g.rebuild()
    const ship=g.addUnit(g.mission.chapter===3?'fishing':'ferry',0,g.anchorage(dock))
    g.mission.pin=ship.id
  }
  K.startLater=index=>{
    const c=K.episode(index)
    check(c,K.t('Dieses Kapitel ist nicht verfügbar.'))
    const {mode,map,size,seed,sides,civilizations,age:startAge}=c
    const g=new K.Game({mode,map,size,seed,sides,civilizations,startAge,housing:25,stocks:'rich',open:false,
      humans:[0],me:0,difficulty:'normal',victory:'conquest',living:true,discoveries:false,expanse:true,procedural:true,fog:c.fog??true,equalStart:true})
    const m=g.mission={chapter:index,waves:0,pin:0,catch:0,gift:0}
    const build=(type,x,y)=>estate(g,0,type,g.local(0,x,y))
    const helpers=(...types)=>enlist(g,0,g.local(0,122,49),types)
    if(index===3||index===6)harbor(g)
    if(index===5){
      m.pin=build('university',183,70).id
      g.teams[0].resources.stone=750
      for(let i=0;i<200;i++){
        const a=i*2.4,d=218+i*.75
        const mid=K.grid(K.snap('wall',g.local(0,K.cos(a)*d,K.sin(a)*d*K.ASPECT)))
        const path=[-2,-1,0,1,2].map(k=>K.project(mid.u+k,mid.v))
        if(path.some(p=>g.canBuild(0,'wall',p)||g.units.some(u=>K.dist2(u,p)<45**2)))continue
        for(const p of path)g.addBuilding('wall',0,p,true)
        m.pin=g.list(0,'wall')[2].id
        break
      }
    }
    if(index===4||index===9||index===13){
      if(index!==4)build('chapel',-152,110)
      m.pin=helpers('healer')[0].id
    }
    if(index===7||index===12){
      m.pin=build('mill',-197,19).id
      if(index===7){
        build('market',205,85)
        g.teams[0].resources.food=260
        g.teams[0].learned.push('freeTrade')
        helpers('villager','villager')
      }
    }
    if(index===15){
      const a=build('market',246,-37),b=estate(g,1,'market',g.local(1,251,-42))
      g.rebuild();g.linkMarkets(0,a,b)
      const carts=helpers('trader','trader')
      m.pin=carts[0].id
    }
    if(index===8)m.pin=build('tower',248,-73).id
    if(index===9){
      Object.assign(g.teams[0].resources,{wood:1240,stone:1100,gold:1210})
      build('castle',220,-98)
      helpers('villager','villager','villager')
    }
    g.rebuild()
    g.started=false;g.events=[]
    return g
  }
  K.checkLater=(s,c)=>{
    const m=s.mission
    check(s.settings.dynasty&&s.settings.startAge===c.age&&s.settings.civilizations.join()===c.civilizations.join())
    check([m.pin,m.waves,m.catch,m.gift].every(x=>Number.isSafeInteger(x)&&x>=0&&x<=10000000))
    check(m.waves<=storm.length&&m.gift%100===0)
  }
  Object.assign(K.Game.prototype,{
    milestones(){
      const m=this.mission,i=m.chapter
      const b=(k,n=1)=>[K.buildings[k].name,this.list(0,k,true).length,n]
      const t=k=>[K.techs[k].name,+this.learned(0,k),1]
      const light=[K.t('Reliquie im Kloster'),+sanctuary(this),1]
      if(i===3)return [[K.t('Fischzucht'),this.fish.filter(f=>f.pen&&f.team===0).length,1],t('nets'),[K.t('Fang im Hafen'),m.catch,168]]
      if(i===4||i===13)return [b('chapel'),light]
      if(i===5)return [t('scaffold'),b('castle'),b('gate')]
      if(i===6)return [[K.t('Am anderen Ufer'),this.people(0,'villager').filter(o=>otherShore(this,o)).length,3],
        [K.t('Neues Zentrum'),this.list(0,'hall',true).filter(o=>otherShore(this,o)).length,1]]
      if(i===7)return [b('farm',3),t('irrigation'),[K.t('Geliefert'),m.gift,300]]
      if(i===8){
        const tower=this.get(m.pin)
        return [[K.t('Böen'),m.waves,3],[K.t('Turm in %'),tower?Math.floor(100*tower.hp/this.stats(tower).max):0,90],[K.t('Zeit in Sekunden'),Math.floor(this.clock),180]]
      }
      if(i===9)return [t('charter0'),b('wonder'),light]
      if(i===10)return [b('house',2),b('lumber')]
      if(i===14)return [[K.t('Gebäude für Aufstieg'),+this.has(0,'lumber')+ +this.has(0,'mill')+ +this.has(0,'mine')+ +this.has(0,'barracks'),2],[K.t('Zeitalter'),this.teams[0].age,2]]
      if(i===15)return [[K.t('Handelsgold'),this.teams[0].stats.traded,120]]
      if(i===11)return [[K.t('Siedler',true),this.people(0,'villager').length,8]]
      return [b('farm',3),t('furrows')]
    },
    storyStep(){
      const m=this.mission,c=K.episode(m.chapter),s=this.tick*STEP
      if(m.chapter===8){
        const b=this.get(m.pin)
        if(!b||b.hp<=0)return this.finish(-1,'storm')
        if(s===storm[m.waves]-8)this.tell(0,K.t('Die nächste Böe erreicht den Turm in 8 Sekunden.'),'tower',b)
        if(s>=storm[m.waves]){
          b.hp=Math.max(0,b.hp-this.stats(b).max*[.31,.39,.49][m.waves++])
          this.tell(0,K.msg('Böe {0} von 3. Repariere den Turm mit Siedlern.',m.waves),'tower',b)
          if(!b.hp)return this.finish(-1,'storm')
        }
      }
      if(this.milestones().every(([,value,goal])=>value>=goal))return this.finish(0,c.reason)
      if(s>=c.limit)return this.finish(-1,'late')
      if(s===c.limit-30)this.tell(0,K.t('Noch 30 Sekunden. Öffne den Auftrag für die verbleibenden Ziele.'),'flag',this.home(0))
    },
    storyStatus(){
      const c=K.episode(this.mission.chapter)
      const goals=this.milestones().filter(([,v,n])=>v<n)
      const [k,v,n]=goals[0]||[K.t('Ziele erreicht'),1,1]
      return {icon:c.cover,text:c.objective,short:fmt(Math.max(0,Math.ceil(c.limit-this.clock)))+' · '+(c.marks?K.t('Übung'):c.kind)+'\n'+k+' '+Math.floor(v)+'/'+n}
    }
  })
})(globalThis.KF)
