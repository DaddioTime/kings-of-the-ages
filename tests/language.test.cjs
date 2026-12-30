'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const host=require('../tools/runtime.cjs')
const modules=require('../tools/simulation.json')
const root=path.resolve(__dirname,'..')
const read=file=>fs.readFileSync(path.join(root,file),'utf8')
const scripts=[...modules,'english','french','italian','spanish','language'].map(name=>new vm.Script(read('src/'+name+'.js'),{filename:name+'.js'}))
const browser=(language='en-GB',localStorage)=>{
  const ctx=vm.createContext({navigator:{language},localStorage,structuredClone})
  for(const script of scripts)script.runInContext(ctx)
  return ctx.KF
}
const status=K=>[K.language.text,K.language.spoken]
const json=x=>JSON.stringify(x)
test('One local language controls the interface and every voice bank, including legacy profiles',()=>{
  let saved
  const prefs={setItem:(key,s)=>{saved=s},getItem:()=>saved}
  const K=browser('en-US',prefs)
  assert.deepEqual(status(K),['en','en'])
  saved=JSON.stringify({text:'it',voice:'de'})
  assert.deepEqual(status(browser('de-DE',prefs)),['it','it'])
  for(const id of ['fr','es','it','en','de']){
    K.language.change('text',id)
    assert.deepEqual(JSON.parse(saved),{text:id})
    assert.deepEqual(status(K),[id,id])
    assert.deepEqual(status(browser('de-DE',prefs)),[id,id])
  }
  K.language.change('text','constructor')
  K.language.change('voice','en')
  assert.deepEqual(status(browser('en-AU',prefs)),['de','de'])
  assert.deepEqual(status(browser('fr-BE',{getItem:()=>'{'})),['fr','fr'])
  const unavailable=browser('en-GB',{getItem(){throw Error()},setItem(){throw Error()}})
  unavailable.language.change('text','de')
  assert.deepEqual(status(unavailable),['de','de'])
})
test('UI labels, plurals and structured host messages switch back without changing player text',()=>{
  const K=browser()
  const message=host.msg('{0} erforscht','Webstuhl')
  for(let i=0;i<3;i++){
    assert.equal(K.format(message),'Research complete · Loom')
    assert.equal(K.phrase('An {0}','Siedler'),'To Siedler')
    assert.deepEqual([K.names.wood,K.buildings.hall.name,K.units.villager.name,K.units.villager.plural,K.techs.loom.name],['Wood','Town Center','Villager','Villagers','Loom'])
    K.language.change('text','de')
    assert.deepEqual([K.names.wood,K.buildings.hall.name,K.units.villager.name,K.units.villager.plural,K.techs.loom.name],['Holz','Dorfzentrum','Siedler','Siedler','Webstuhl'])
    assert.equal(K.format(message),'Webstuhl erforscht')
    K.language.change('text','en')
  }
  assert.equal(host.format(message),'Webstuhl erforscht')
})
test('Changing languages matches a fresh launch for rules, campaigns and lessons',()=>{
  const groups=[
    'names','colorNames','modes','ages','pathsByAge','buildings','currentBuildings','units','techs',
    'levels','nodeNames','maps','supplies','nations','victoryRules','opening','stances','formations',
    'sceneGoals','chapters','personas','provinces','intents','herds','selectionFilters','rangeModes',
    'lessons','ground','conditions','effects','sizes','climates','placesOfInterest'
  ]
  const snapshot=K=>JSON.parse(json(Object.fromEntries(groups.map(key=>[key,K[key]]))))
  const K=browser('de-DE'),de=snapshot(K),en=snapshot(browser('en-GB'))
  // Data-driven text is not always reached through a literal K.t call.
  const shared=new Set(['Kronenfurt','Normal','Onager','Paladin','Hospital','Falkenau','Rothenfels',
    'Tannberg','Veilburg','Seeweiler','Lilienfels','Goldhain','Sonnenau'])
  function inspect(source,translated,ref){
    if(!source||typeof source!=='object')return
    for(const [key,value] of Object.entries(source)){
      const label=ref+'.'+key
      if(typeof value==='string'&&['name','plural','desc','story','title','objective','hint','end'].includes(key)){
        assert.ok(translated[key]?.trim(),label)
        if(!shared.has(value))assert.notEqual(translated[key],value,label)
      }else inspect(value,translated[key],label)
    }
  }
  inspect(de,en,'KF')
  for(const [language,expected] of [['en',en],['it',snapshot(browser('it-IT'))],['es',snapshot(browser('es-MX'))],['fr',snapshot(browser('fr-CA'))],['de',de],['en',en]]){
    K.language.change('text',language)
    assert.deepEqual(snapshot(K),expected)
  }
})
test('Rejections from a shared room report exact costs in the local language',()=>{
  const K=browser()
  const g=new host.Game({seed:73,size:'small',map:'plains',humans:[0]})
  const {result,messages}=host.withReasons(()=>{
    const r=g.teams[0].resources
    const first=g.paying(0,{wood:r.wood+12,stone:r.stone+5})
    const second=g.paying(0,{food:r.food+8})
    return {first,second}
  })
  assert.equal(result.first,'Es fehlen 12 Holz und 5 Stein.')
  assert.equal(K.format(messages.get(result.first)),'Missing resources · 12 Wood and 5 Stone.')
  assert.equal(K.format(messages.get(result.second)),'Missing resources · 8 Food.')
  assert.equal(K.phrase('{0} Ansehen',105),'105 Renown')
  assert.equal(K.t('Ansehen'),'Watch')
  K.language.change('text','de')
  assert.equal(K.format(messages.get(result.first)),result.first)
  assert.equal(host.withReasons(()=>{}).messages.size,0)
})
test('Catalog covers explicit phrases, room responses and identical placeholder sets',()=>{
  const catalogs=browser().catalogs
  const {strings,plurals}=catalogs.en
  const slots=s=>[...s.matchAll(/\{(\d+)\}/g)].map(m=>m[1]).sort()
  assert.deepEqual(Object.keys(catalogs),['en','fr','it','es'])
  for(const [lang,pack] of Object.entries(catalogs)){
    assert.deepEqual(Object.keys(pack.strings).sort(),Object.keys(strings).sort(),lang)
    assert.deepEqual(Object.keys(pack.plurals).sort(),Object.keys(plurals).sort(),lang)
    for(const [key,text] of Object.entries(pack.strings)){
      assert.ok(text.trim()&&!/[\u00ad\ufffd]/.test(text),lang+' '+key)
      assert.deepEqual(slots(text),slots(key),lang+' '+key)
    }
    for(const [key,text] of Object.entries(pack.plurals))assert.ok(pack.strings[key]&&text,lang+' '+key)
  }
  const files=fs.readdirSync(path.join(root,'src')).filter(f=>f.endsWith('.js')&&f!=='english.js').map(f=>'src/'+f)
  files.push('tools/room.cjs','tools/social.cjs','tools/attack-plans.cjs')
  const missing=new Set()
  for(const file of files){
    if(fs.statSync(path.join(root,file)).size>700000)continue
    const pattern=file.startsWith('tools/')?/\berror:\s*'([^'\\]+)'/g:/\bK\.(?:msg|phrase|reason|t)\(\s*'([^'\\]+)'\s*[,)]/g
    const source=read(file)
    for(const [,key] of source.matchAll(pattern))if(!Object.hasOwn(strings,key))missing.add(file+' · '+key)
    if(['src/menus.js','src/settings.js','src/language.js'].includes(file))
      for(const [,key] of source.matchAll(/\bt\(\s*'([^'\\]+)'\s*[,)]/g))if(!Object.hasOwn(strings,key))missing.add(file+' · '+key)
  }
  assert.deepEqual([...missing],[])
})
test('Workers, heralds, healers and regional voices cover the same scenarios in five languages',()=>{
  const K=browser()
  const ctx=vm.createContext({KF:K})
  for(const f of ['voices','dialects','voices-en','voices-fr','voices-it','voices-es'])vm.runInContext(read('src/'+f+'.js'),ctx)
  const entries=bank=>[...Object.entries(bank.voiceCues).flatMap(([key,cues])=>cues.map(c=>[key,c.actor,c.text])),
    ...bank.dialectCues.flatMap((group,i)=>Object.entries(group).map(([key,c])=>[i+'/'+key,c.actor,c.text]))]
  const de=entries(K)
  assert.deepEqual(Object.keys(K.voiceBanks),['en','fr','it','es'])
  for(const bank of Object.values(K.voiceBanks)){
  const en=entries(bank)
  assert.equal(en.length,115)
  assert.equal(new Set(en.map(e=>e[1])).size,12)
  for(const [i,[cue,actor,text]] of en.entries()){
    assert.deepEqual([cue,actor],de[i].slice(0,2))
    assert.ok(text.trim()&&text!==de[i][2],cue+' '+text)
  }
  }
})
test('A 9.0 offline save retains its state in all five languages',()=>{
  const data=JSON.parse(read('tests/fixtures/gate-legacy.json'))
  data.ruleset='Kronenfurt 9.0'
  const de=browser('de-DE'),en=browser('en-AU')
  const imported=K=>K.readSolo(JSON.parse(json(data)))
  const before=imported(de),after=imported(en)
  for(const lang of ['it','fr','es'])assert.ok(json(before)===json(imported(browser(lang))),lang)
  assert.ok(json(before)===json(after))
  assert.equal(after.game.tick,data.game.tick)
  assert.deepEqual(after.selection,data.selection)
})
for(const map of ['plains','archipelago'])test('Host and multilingual players simulate the same match on '+map,()=>{
  const opts={map,size:'small',seed:73,procedural:true,humans:[0],stocks:'rich',housing:25,startAge:3,peace:0,victory:'hall'}
  const K=browser()
  const a=new host.Game({...opts}),b=new K.Game({...opts})
  const compare=()=>{
    const left=a.snapshot(),right=b.snapshot()
    assert.deepEqual(Object.keys(left).filter(k=>json(left[k])!==json(right[k])),[])
    assert.ok(json(left)===json(right))
  }
  compare()
  for(const [lib,g] of [[host,a],[K,b]]){
    g.begin()
    const r=lib.issue(g,0,{action:'queue',type:'villager',target:g.home(0).id})
    assert.equal(r.n,1,r.error)
  }
  for(let i=0;i<480;i++){
    if(i%110===0)K.language.change('text',['es','it','fr','de','en'][i/110])
    if(i%90===0)K.language.change('text',['fr','de','en','it','en','es'][i/90])
    a.step();b.step()
    if(i%100===0)compare()
  }
  compare()
})
test('Prerequisites and shortages respect word order and number after a language switch',()=>{
  const K=browser()
  for(const [locale,building,one,many] of [
    ['it','Manca · Fucina','Manca 1','Ne mancano 5'],
    ['es','Falta · Herrería','Falta 1','Faltan 5'],
    ['fr','Requis · Forge','Il en manque 1','Il en manque 5'],
    ['en','Blacksmith missing','1 missing','5 missing'],
    ['de','Schmiede fehlt','1 fehlt','5 fehlen']
  ]){
    K.language.change('text',locale)
    assert.equal(K.phrase('{0} fehlt',K.buildings.forge.name),building)
    assert.equal(K.t('1 fehlt'),one)
    assert.equal(K.phrase('{0} fehlen',5),many)
  }
})
