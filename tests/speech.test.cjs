'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const K=require('../tools/runtime.cjs')
for(const name of ['audio','voices','dialects','speech'])require('../src/'+name+'.js')
// Internal role keys only. The game and tests use the finished recordings.
const actors=new Set(['hanna','danko','enno','helmut','emily','marek','sabine','jones','merle','sims','jonas','mia'])

function setup(){
  const villager={id:14,type:'villager',team:1,kind:'unit'}
  const scout={...villager,id:31,type:'scout',job:'herd',target:6}
  const other={...villager,id:11,team:0}
  const item={id:6,kind:'node',type:'sheep'}
  const objects=[villager,other,scout,item]
  const g={me:1,get:id=>objects.find(o=>o.id===id),people:(t,k)=>objects.filter(o=>o.team===t&&o.type===k),
    allied:(a,b)=>a===b,settings:{dynasty:true,civilizations:[3,1]}}
  const calls=[],s=new K.Sound()
  s.identity(g)
  s.audible=()=>true
  s.speak=(type,report=false,urgent=false,who={})=>calls.push([type,report,urgent,who])
  s.chime=()=>{}
  function reply(action,ids=[villager.id]){
    const before=calls.length
    s.reply(g,{action,target:item.id,ids})
    return calls.length>before?calls.at(-1)[0]:undefined
  }
  return {villager,other,scout,item,g,s,calls,reply}
}

test('Beim Abbau und bei der Arbeit am Hof passt die Antwort zum Ziel',()=>{
  const {s,reply,villager,other,item,calls}=setup()
  assert.equal(reply('move',[other.id]),undefined)
  for(const [type,expected] of Object.entries({sheep:'food',deer:'hunt',boar:'hunt',farm:'field',vein:'gold',rock:'stone',oak:'wood',berries:'food'})){
    item.type=type
    assert.equal(reply('harvest'),expected)
    assert.equal(calls.at(-1)[3].actor,K.workerVoices[0])
    assert.ok(K.voiceCues[expected].some(c=>c.actor===K.workerVoices[0]))
  }
  item.type='sheep';item.claimed=true
  assert.equal(reply('harvest'),'meat')
  item.type='house';item.done=false
  assert.equal(reply('construct'),'build')
  item.done=true
  assert.equal(reply('construct'),'repair')
  villager.afterDeposit={job:'care'}
  assert.equal(reply('care'),'care')
  delete villager.afterDeposit
  assert.equal(reply('care'),'order')
  assert.equal(s.realm,1)
})

test('Späher und Weide behalten ihre Stimme, die Reliquie erhält eine eigene Rolle',()=>{
  const {reply,scout,item,calls}=setup()
  for(const action of ['herd','hunt']){
    assert.equal(reply(action,action==='herd'?[]:[scout.id]),action==='herd'?'flock':'hunt')
    assert.equal(calls.at(-1)[3].actor,K.workerVoices[1])
  }
  item.type='pasture'
  assert.equal(reply('flock',[]),'flock')
  assert.equal(calls.at(-1)[3].actor,K.workerVoices[0])
  item.kind='relic'
  assert.equal(reply('pilgrimage',[scout.id]),'find')
  assert.equal(reply('relic'),'find')
  assert.equal(calls.at(-1)[3].actor,undefined)
  item.kind='building'
  assert.equal(reply('relic'),'carry')
  assert.equal(reply('unseal',[]),'unseal')
  assert.deepEqual(calls.at(-1).slice(1,3),[true,true])
})

test('Ereignisse unterscheiden eigene, fremde und dringende Meldungen',()=>{
  const {g,s,calls}=setup()
  s.report(g,{kind:'age',team:0})
  s.report(g,{kind:'built',type:'house',team:0})
  assert.equal(calls.length,0)
  s.report(g,{kind:'age',team:g.me})
  assert.deepEqual(calls.at(-1),['age',true,true,{group:true}])
  // A player's own scenario text must not trigger voice notifications.
  s.report(g,{kind:'notice',text:'Werkzeug erforscht'})
  s.report(g,{kind:'notice',cue:'enshrined',text:'One relic in the Monastery'})
  s.report(g,{kind:'notice',cue:'housing',text:'Kein Wohnraum frei.'})
  s.report(g,{kind:'notice',cue:'upgrade',text:'Tools researched'})
  s.report(g,{kind:'bell'});s.report(g,{kind:'bell',clear:true})
  s.report(g,{kind:'end',winner:1});s.report(g,{kind:'end',winner:0})
  assert.deepEqual(calls.map(c=>c[0]),['age','enshrined','housing','upgrade','alarm','safe','victory','loss'])
  assert.ok(calls.every(([type,report])=>report&&K.voiceCues[type]?.length))
})

test('Alle acht Reiche und vier Rollen haben vollständige, getrennte Sprachdateien',()=>{
  const found=new Set(),all=new Set()
  function check(c,bytes){
    assert.ok(actors.has(c.actor)&&c.text.length>1&&c.gain>0&&c.play>0)
    assert.ok(Buffer.from(bytes,'base64').length>500)
    found.add(c.actor);all.add(bytes)
  }
  for(const [type,list] of Object.entries(K.voiceCues))list.forEach((c,i)=>check(c,K.voices[type][i]))
  for(const [i,local] of K.dialectCues.entries()){
    assert.deepEqual(Object.keys(local).sort(),['age','build','move','order','ready'])
    for(const [type,c] of Object.entries(local))check(c,K.dialects[i][type])
  }
  assert.equal(K.dialects.length,8);assert.deepEqual(found,actors)
  assert.equal(found.size,12);assert.equal(all.size,115)
})

test('Kartensignale wählen pro Sprache die richtige Aufnahme und verwerfen alte Antworten',async()=>{
  const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path')
  const env=vm.createContext({KF:{},clearTimeout,document:{hidden:false}})
  for(const f of ['audio','speech','voices','dialects','voices-en','voices-fr','voices-it','voices-es']){
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/'+f+'.js'),'utf8'),env)
  }
  const L=env.KF,s=new L.Sound(),heard=[],decoded=[]
  const gain={setValueAtTime(){},linearRampToValueAtTime(){},cancelScheduledValues(){},setTargetAtTime(){}}
  s.ctx={currentTime:1,createGain:()=>({gain,connect(){}}),
    createBufferSource:()=>({connect(){},stop(){},start(){heard.push(this.buffer)}})}
  L.decodeClip=async(c,bytes)=>{decoded.push(bytes);return {duration:4,bytes}}
  L.language={spoken:'de'}
  const voices=['fr','it','es','en','de','it']
  const signals=['Attack','Defend','Help','Rally','Gold','Wait','Reply','Bridge']
  // The English response must never start after switching to French while decoding.
  L.language.spoken='en'
  s.speak('signalAttack',true,true)
  for(const id of voices){
    L.language.spoken=id
    const bank=id==='de'?L:L.voiceBanks[id]
    for(const kind of signals){
      const type='signal'+kind
      assert.ok(bank.voiceCues[type]?.[0].text)
      s.speak(type,true,true)
      await new Promise(setImmediate)
      assert.ok(heard.at(-1)?.bytes===bank.voices[type][0],id+' '+type)
    }
  }
  assert.equal(heard.length,voices.length*signals.length)
  assert.equal(decoded.length,5*signals.length)
  assert.equal(new Set(decoded).size,5*signals.length)
})
