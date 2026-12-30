'use strict'
// The first three connected stories. Each chapter uses ordinary buildings, commands,
// caravan cargo and stocks. The checkpoint contains only the script's counters.
;((K)=>{
  const {Game,fmt,dist,STEP,check,nearest}=K
  const chapters=[
    {title:'Die erste Furt',cover:'mill',kind:'Aufbau',mode:'duel',map:'river',seed:17423,size:'small',sides:[0,1],civilizations:[0,2],
      story:'Nach dem Hochwasser steht am Westufer nur noch das alte Zollhaus. Die Fährfrau Runa führt drei Familien zurück an die Furt. Am Abend kommt der nächste Treck aus Tannberg.',
      objective:'Errichte in neun Minuten zwei Wohnhäuser, eine Holzhütte und eine Mühle. Im Dorf müssen acht Siedler leben.',
      hint:'Schicke zwei Siedler zu den Schafen und einen an den Waldrand. Für die vier Gebäude brauchst du 215 Holz. Bilde im Zentrum laufend Siedler aus.',
      end:'Als das erste Mühlrad anläuft, legt Runa wieder am Westufer an. Aus Tannberg bringt sie eine Bitte mit. Die Salzvorräte reichen nur noch bis zum ersten Frost.'},
    {title:'Die Salzstrasse',cover:'trader',kind:'Geleitschutz',mode:'triple',map:'pass',seed:69124,size:'medium',sides:[0,0,1],civilizations:[0,2,1],
      story:'Der Fluss führt zu wenig Wasser für schwere Lasten. Runa belädt zwei Karren mit Korn. Drüben am Steinpass tauschen die Händler von Tannberg das Korn gegen Salz. Wegelagerer warten am Engpass.',
      objective:'Bring innerhalb von vier Minuten mindestens vier Salzladungen aus Tannberg zurück. Eine davon muss ab 02:30 eintreffen. Beide Zentren und der Markt von Tannberg müssen stehen bleiben.',
      hint:'Die Karren pendeln von selbst. Schicke Wachen und Schützen zum Pass oder lass sie die Karren begleiten. Ersatzkarren bildet dein Markt aus. Nur der Handel mit Tannberg zählt.',
      end:'Runa zählt die Säcke unter dem Vordach des Speichers. Das Salz ist trocken. In der Nacht frieren die Seen zu, und aus Veilburg kommt ein Bote über das Eis.'},
    {title:'Der letzte Winter',cover:'hall3',kind:'Versorgung',mode:'free',map:'lakes',seed:45819,size:'medium',sides:[0,0,0,1],civilizations:[0,2,3,1],
      story:'Unter der Schneedecke ist die Ernte verdorben. In Veilburg stehen die Speicher leer, Tannberg hat noch einen Sack Korn. Nun kann das Dorf an der Furt beiden Nachbarn helfen.',
      objective:'Die Nächte dauern je eine Minute. Jedes Dorf verbraucht am ersten Morgen 100 Nahrung, am zweiten 200 und am dritten 300. Die drei Zentren müssen erhalten bleiben.',
      hint:'Veilburg braucht die erste Lieferung sofort. Sammle Nahrung und schicke sie über das Missionsziel oder den Kronrat. Dank des freien Handels kommen alle 100 Einheiten an. Du kannst Vorräte im Voraus liefern.',
      end:'Am Morgen der dritten Nacht tropft es von Runas Dach. In Tannberg und Veilburg brennen wieder die Backöfen. An der Furt wird das erste Boot zu Wasser gelassen.'}
  ]
  const cold=60,passes=3
  const rations=m=>100*Math.min(passes,m.frost+1)
  const waves=[35,87,138]
  const title=i=>K.episode(i).title
  function estate(g,id,type,p){
    // Find a free tile around a preferred address in the hand-authored map.
    for(let i=0;i<256;i++){
      const rad=Math.sqrt(i)*22,theta=i*2.4
      const q=K.snap(type,{x:p.x+K.cos(theta)*rad,y:p.y+K.sin(theta)*rad*K.ASPECT})
      if(g.canBuild(id,type,q))continue
      if(g.units.some(u=>K.edge({...q,r:K.buildings[type].r},u)<20))continue
      return g.addBuilding(type,id,q,true)
    }
    throw Error(K.t('Kein Bauplatz für')+' '+type)
  }
  function enlist(g,id,around,types){
    return types.map((type,i)=>{
      const p=g.nav.closest({x:around.x+K.cos(i*2.4)*36,y:around.y+K.sin(i*2.4)*27},around)
      return g.addUnit(type,id,p)
    })
  }
  function startChapter(index){
    if(index>=3)return K.startLater(index)
    check(Number.isInteger(index)&&!!chapters[index],K.t('Dieses Kapitel ist nicht verfügbar.'))
    const {mode,map,size,seed,sides,civilizations}=chapters[index]
    const g=new Game({mode,map,size,seed,sides,civilizations,expanse:false,living:false,procedural:true,startAge:index+1,stocks:index?'rich':'normal',
      humans:[0],me:0,difficulty:'normal',open:false})
    g.mission={chapter:index,waves:0,loads:0,last:0,frost:0}
    // The settlement on the far bank is a peaceful trading neighbour.
    if(index===0)g.relations[0][1]=g.relations[1][0]='neutral'
    if(index){
      const allies=index===1?[0,1]:[0,1,2]
      for(const id of allies){
        for(const [x,y] of [[-127,-110],[6,123]])estate(g,id,'house',g.local(id,x,y))
        estate(g,id,'market',g.local(id,288,-25))
        if(index===2)estate(g,id,'mill',g.local(id,-171,145))
      }
      if(index===1){
        estate(g,0,'barracks',g.local(0,98,-197))
        estate(g,0,'range',g.local(0,-205,40))
      }
      g.rebuild()
      const market=g.list(0,'market')[0],partner=g.list(1,'market')[0]
      g.linkMarkets(0,market,partner)
      if(index===1){
        const carts=enlist(g,0,{x:market.x-28,y:market.y+90},['trader','trader'])
        for(const cart of carts)g.tradeRoute(cart,partner,market)
        enlist(g,0,{x:market.x+145,y:market.y+30},['guard','archer','guard','archer','spear'])
        g.teams[0].resources={food:290,wood:330,gold:200,stone:90}
      }else{
        g.teams[0].learned.push('freeTrade')
        g.teams[0].resources={food:120,wood:260,gold:90,stone:60}
        g.teams[1].resources.food=100;g.teams[2].resources.food=0
        for(const id of allies)enlist(g,id,g.local(id,-118,65),['villager','villager'])
      }
    }
    g.started=false
    g.events=[]
    return g
  }
  function checkMission(s){
    const m=s.mission,c=K.episode(m.chapter)
    check(!s.scenario&&Number.isInteger(m.chapter)&&c&&s.mode===c.mode&&s.map===c.map&&s.seed===c.seed)
    check(!s.settings.open&&s.settings.sides.join()===c.sides.join()&&s.humans.length===1&&s.humans[0]===0)
    if(m.chapter>=3)return K.checkLater(s,c)
    check([m.waves,m.loads,m.last,m.frost].every(n=>Number.isSafeInteger(n)&&n>=0))
    check(m.waves<=waves.length&&m.frost<=passes&&m.last<=s.tick&&m.loads<=20000)
  }
  Object.assign(Game.prototype,{
    missionLoss(id){
      if(id===0||this.allied(0,id))this.finish(-1,id===0?'village':'friend')
      else this.notice(K.msg('{0} zieht sich zurück. Dein Auftrag bleibt bestehen.',this.realm(id)),'flag')
    },
    saltPass(){
      const y=this.terrain.passes[0]
      return this.nav.closest({x:this.terrain.riverX(y),y})
    },
    saltDelivery(u){
      const m=this.mission
      m.loads++;m.last=this.tick
      this.tell(0,K.msg('Salzlieferung {0} aus Tannberg eingetroffen.',m.loads),'trader',u)
    },
    bandits(){
      const m=this.mission,t=this.teams[2]
      if(t.out)return
      const pass=this.saltPass()
      const pos=this.nav.closest({x:pass.x+(m.waves%2?-182:206),y:pass.y+220})
      const gang=enlist(this,2,pos,m.waves===1?['guard','guard']:m.waves===2?['scout','guard','archer']:['guard','guard','archer','spear'])
      this.tell(0,K.t('Wegelagerer am Steinpass!'),'swords',pass)
      for(const u of gang){
        u.bandit=true
        this.send(u,pass,true)
      }
    },
    missionStep(){
      const m=this.mission,seconds=this.tick*STEP
      if(this.tick%10!==0)return
      if(m.chapter>=3)return this.storyStep()
      if(m.chapter===0){
        if(K.settlement(this,0).join()==='2,1,1,8')return this.finish(0,'settled')
        if(seconds===480)this.tell(0,K.t('Noch eine Minute bis zur Ankunft des Trecks.'),'house',this.home(0))
        if(seconds>=540)this.finish(-1,'dusk')
      }else if(m.chapter===1){
        if(!this.has(1,'market'))return this.finish(-1,'market')
        if(m.waves<waves.length&&seconds>=waves[m.waves]){m.waves++;this.bandits()}
        if(m.waves&&this.tick%60===0){
          const pass=this.saltPass()
          for(const u of this.units)if(u.bandit&&u.team===2&&u.job==='idle'&&!u.focus){
            const cart=nearest(this.people(0,'trader'),u,()=>true,360)
            if(cart)this.attack(u,cart)
            else if(dist(pass,u)>70)this.send(u,pass,true)
          }
        }
        if(m.loads>=4&&m.last*STEP>=150)return this.finish(0,'salt')
        if(seconds===150)this.tell(0,K.t('Die letzte Salzlieferung kann jetzt eintreffen.'),'trader',this.home(0))
        if(seconds>=240)this.finish(-1,'route')
      }else{
        const next=cold*(m.frost+1),need=rations(m)
        if(seconds===next-15){
          for(const id of [1,2])if(this.teams[id].resources.food<need)
            this.tell(0,K.msg('{0} braucht in 15 Sekunden {1} Nahrung.',this.realm(id),need),'food',this.home(id))
        }
        if(seconds>=next){
          for(const id of [1,2])if(this.teams[id].resources.food<need)return this.finish(-1,id===1?'pine':'veil')
          for(const id of [1,2])this.teams[id].resources.food-=need
          if(++m.frost===passes)return this.finish(0,'spring')
          this.tell(0,K.msg('Nacht {0} überstanden. Beide Dörfer sind versorgt.',m.frost),'food',this.home(0))
        }
      }
    },
    missionStatus(){
      const m=this.mission
      if(!m)return
      if(m.chapter>=3)return this.storyStatus()
      const {objective:text,cover:icon}=chapters[m.chapter],left=t=>fmt(Math.ceil(t-this.clock))
      if(!m.chapter){
        const [h,l,f,w]=K.settlement(this,0)
        return {icon,text,short:left(540)+' '+K.t('· Häuser')+' '+h+K.t('/2 · Siedler')+' '+w+K.t('/8\nHolzhütte')+' '+(l?'✓':'–')+'  '+K.t('Mühle')+' '+(f?'✓':'–')}
      }
      if(m.chapter===1){
        const last=m.last*STEP>=150?K.t('Spätfahrt ✓'):this.clock>=150?K.t('Spätfahrt offen'):K.t('Spätfahrt ab 02:30')
        return {icon,text,short:left(240)+' '+K.t('· Salz')+' '+Math.min(4,m.loads)+'/4\n'+last}
      }
      const food=id=>Math.floor(this.teams[id].resources.food)
      return {icon:'food',text,short:K.t('Je')+' '+rations(m)+' '+K.t('Nahrung ·')+' '+left((m.frost+1)*cold)+'\nTannberg '+food(1)+' · Veilburg '+food(2)}
    }
  })
  Object.assign(K,{estate,enlist,chapters,startChapter,checkMission,chapterTitle:title,rations})
})(globalThis.KF)
