'use strict'
;((K)=>{
  const {fmt}=K
  // The progress indicator is a read-only view of the authoritative
  // simulation timers. The player can always tell who has to defend what.
  function progress(g){
    const {victory:mode}=g.settings,rule=K.victoryRules[mode],me=g.me,team=g.teams[me]
    const timers=g.timers.slice().sort((a,b)=>a.until-b.until)
    let image='flag',title='',detail=rule.desc,ratio=null
    const secured=g.relics.filter(r=>{
      const b=g.get(r.temple)
      return b?.done&&b.hp>0&&g.allied(b.team,me)
    }).length
    const target=mode==='relics'||mode==='single'||mode==='standard'
    const palace=mode==='wonder'||mode==='standard'||mode==='rush'
    const royal=g.list(me,'wonder').sort((a,b)=>b.progress-a.progress)[0]
    const goals=[]
    if(target){
      title=(mode==='standard'?K.t('Drei Wege ·')+' ':K.t('Im Kloster ·')+' ')+secured+' / '+g.relics.length+(mode==='standard'?' '+K.t('im Kloster'):'')
      ratio=secured/Math.max(1,g.relics.length)
      image='shrine'
      goals.push(K.t('Reliquien im Bündnis ·')+' '+secured+' / '+g.relics.length+' · '+K.lengthLabel(g))
    }
    if(palace){
      const step=!royal?K.t('Sternenpalast errichten'):royal.done?K.t('Sternenpalast bewachen'):K.t('Sternenpalast ·')+' '+K.percent(Math.floor(royal.progress*100))
      const goal=mode==='rush'?K.t('Als Erster fertigstellen'):K.phrase('{0} bewachen',K.lengthLabel(g,true))
      if(!target){image=g.art('wonder',me);title=step;ratio=royal?.progress||0}
      if(royal&&target)title+='\n'+step
      goals.push(K.t('Weltwunder ·')+' '+goal+K.t('. Keine Reliquien nötig.'))
    }
    if(mode==='hall'||mode==='conquest'){
      const rivals=g.teams.filter(t=>!g.allied(t.id,me)),fallen=rivals.filter(t=>t.out).length
      title=(mode==='hall'?K.t('Dorfzentren'):K.t('Eroberung'))+' · '+fallen+' / '+rivals.length
      ratio=fallen/Math.max(1,rivals.length);image='swords'
    }
    if(mode==='ruins'){
      image='abbeyRuin'
      const n=g.securedRuins()
      title=K.phrase('Ruinen · {0} / 3',n)
      ratio=n/3
      goals.push(rule.desc,K.t('Klicke hier, um zur nächsten Ruine zu springen.'))
      if(g.valley.sanctuaries.some(p=>p.contested))title+=' · '+K.t('Umkämpft')
    }
    if(mode==='hill'){image='sunShrine';title=K.t('Sonnenhügel · 2 Min. halten')}
    if(mode==='defend'||mode==='time'){
      const left=K.remainingTime(g)
      image=mode==='time'?'flag':'wonder'
      title=(mode==='time'?K.score(team)+' '+K.t('Punkte'):g.allied(0,me)?K.t('Palast halten'):K.t('Palast erobern'))+' · '+fmt(Math.min(left,g.settings.timeLimit*60))
      ratio=1-left/(g.settings.timeLimit*60)
    }
    if(mode==='trade'){image='gold';title=team.stats.traded+' / '+K.tradeGoal+' '+K.t('Handelsgold');ratio=team.stats.traded/K.tradeGoal}
    if(mode==='regicide'){image='crown';const k=g.crown();title=!k?K.t('König gefallen'):k.type==='king'?K.t('Zum König'):K.t('König in Sicherheit')}
    if(timers.length){
      const first=timers[0],type=first.key[0]
      const span=type==='u'?K.ruinTime:type==='h'?120:K.minutes(g,type==='w')*60
      ratio=1-(first.until-g.clock)/span
      image=type==='w'?g.art('wonder',first.team):type==='u'?'abbeyRuin':type==='h'?'sunShrine':'shrine'
      const format=v=>(v.key[0]==='u'?K.t('Drei Ruinen')+' · ':v.key[0]==='w'?K.t('Palast ·')+' ':v.key[0]==='h'?K.t('Hügel ·')+' ':K.t('Reliquien ·')+' ')+g.realm(v.team)+' · '+fmt(Math.ceil(Math.max(0,v.until-g.clock)))
      title=timers.slice(0,2).map(format).join('\n')
      if(timers.length>2)title+='\n+'+(timers.length-2)+' '+K.t('weitere')
      goals.push(...timers.map(format))
      if(type!=='u')goals.push(type==='w'?K.t('Bei Zerstörung des Palasts endet seine Frist.'):type==='h'?K.t('Ein Gegner im Kreis setzt die Frist zurück.'):K.t('Eine verlorene Reliquie setzt die Frist zurück.'))
    }else if(g.peaceLeft()&&(palace||target||['time','defend','hill','ruins'].includes(mode))){
      goals.push(K.t('Die Frist beginnt frühestens nach der Friedenszeit.'))
      if((target&&secured===g.relics.length||palace&&royal?.done)&&g.settings.reigns)
        title+='\n'+K.t('Frieden ·')+' '+fmt(Math.ceil(g.peaceLeft()))
    }
    if(goals.length)detail=goals.join(' ')+(target&&mode==='standard'?' '+K.t('Auch Eroberung führt zum Sieg.'):'')
    const mission=g.missionStatus?.()||g.sceneStatus()
    if(mission){title=mission.short;image=mission.icon;detail=mission.text;ratio=null}
    else if(g.scenario&&mode!=='ruins'){title=K.sceneGoals[g.scenario.plan.goal].name;image='flag';ratio=null}
    return {title,detail,image,running:!!timers.length,ratio:ratio==null?null:K.clamp(ratio,0,1)}
  }
  K.victoryProgress=progress
})(globalThis.KF)
