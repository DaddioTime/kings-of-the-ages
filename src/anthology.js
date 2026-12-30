'use strict'
;((K)=>{
  // The shareable book consists of scenarios and playing sides only.
  // Progress is a separate, local list of victories in chapter order.
  const {check,worldStamp}=K,format='kronenfurt.campaign',limit=12
  const validName=name=>typeof name==='string'&&name.trim().length>0&&name.length<=52&&!/[<>&"'\x00-\x1f]/.test(name)
  const label=name=>{
    check(validName(name),K.t('Gib der Kampagne einen Namen mit höchstens 52 Zeichen.'))
    return name.trim()
  }
  function chapter(source,verify=true){
    const plan=K.readDraft(source?.plan),seat=source.seat
    check(Number.isInteger(seat)&&seat>=0&&seat<plan.homes.length,K.t('Wähle eine gültige Spielseite.'))
    if(verify)K.createScenario(plan,seat)
    return {plan,seat}
  }
  function read(file,verify=true){
    check(file?.format===format&&K.compatible(file.ruleset),K.t('Wähle eine Kampagne oder ein Szenario für Kings of the Ages.'))
    check(Array.isArray(file.chapters)&&file.chapters.length>=1&&file.chapters.length<=limit,K.t('Eine Kampagne umfasst 1 bis 12 Kapitel.'))
    K.checkPlain(file)
    const name=label(file.name),chapters=file.chapters.map((c,i)=>{
      try{return chapter(c,verify)}
      catch(e){throw Error(K.phrase('Kapitel {0} · {1}',i+1,e.message))}
    })
    const clean={format,ruleset:K.ruleset,name,chapters}
    check(JSON.stringify(clean).length<=1024*1024,K.t('Die Kampagne ist zu gross. Teile sie in zwei Bände auf.'))
    return clean
  }
  // A book may grow or receive a new title. Preserve the completed prefix
  // only: editing an earlier scenario never grants a skip past it.
  const stamps=book=>book.chapters.map(ch=>worldStamp({plan:ch.plan,seat:ch.seat}))
  function victories(book,history){
    const list=stamps(book)
    let n=0
    while(n<list.length&&history?.[n]===list[n])n++
    return list.slice(0,n)
  }
  function play(book,index,history){
    check(Number.isInteger(index)&&index>=0&&index<book.chapters.length&&index<=victories(book,history).length,K.t('Schliesse zuerst das vorige Kapitel ab.'))
    const {plan,seat}=book.chapters[index],g=K.createScenario(plan,seat)
    g.scenario.journey={name:book.name,index,route:stamps(book)}
    return g
  }
  function validateLink(s){
    const {journey:j,plan}=s.scenario
    check(j&&validName(j.name)&&!s.mission&&Array.isArray(j.route)&&j.route.length<=limit&&j.route.length>0&&
      j.route.every(x=>typeof x==='string'&&/^[a-z0-9]{1,7}$/.test(x))&&Number.isInteger(j.index)&&j.index>=0&&j.index<j.route.length&&
      Array.isArray(s.humans)&&s.humans.length===1&&Number.isInteger(s.humans[0])&&s.humans[0]>=0&&s.humans[0]<plan.homes.length&&
      j.route[j.index]===worldStamp({plan:K.readDraft(plan),seat:s.humans[0]}))
  }
  function matches(book,j){
    return !!j&&book.chapters.length>j.index&&stamps(book).slice(0,j.index+1).every((s,i)=>s===j.route[i])
  }
  function award(book,history,g){
    const j=g.scenario?.journey,past=victories(book,history)
    if(!g.result||g.result.winner<0||!matches(book,j)||!g.allied(g.result.winner,g.me)||j.index>past.length)return past
    if(j.index===past.length)past.push(j.route[j.index])
    return past
  }
  K.anthology={format,limit,chapter,read,label,stamps,play,validateLink,matches,victories,award}
})(globalThis.KF)
