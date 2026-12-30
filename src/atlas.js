'use strict'
// Landscape rules shared by the map picker, the editor and the simulation.
;((K)=>{
  const {maps,random,snap,grid,project,ASPECT}=K
  const provinces={
    archipelago:['Inselreiche','Jedes Reich hat eine Insel. Baue einen Hafen, schiffe deine Truppen ein und lande am fremden Ufer.',true],
    atolls:['Teaminseln','Jedes Bündnis besiedelt eine eigene Insel. Für den Weg zum Nachbarn brauchst du eine Fähre.',true],
    arena:['Königsarena','Ein geschlossener Steinring mit vier Toren schützt jedes Startdorf.'],
    highwood:['Königsforst','Dichte, weitläufige Mischwälder. Breite Schneisen verbinden die Startlichtungen und bieten Platz für Mauern.'],
    forest:['Düsterwald','Waldkämme mit engen Schneisen trennen die Lichtungen.'],
    goldfields:['Goldene Mitte','Die Goldadern zu Hause sind klein. In der Kartenmitte warten reiche Gruben.'],
    ponds:['Vier Seen','Vier getrennte Fischgründe. Jeder See braucht einen eigenen Hafen.',true],
    mesa:['Bergfestung','Hochflächen mit steilen Hängen und drei Zugängen.'],
    nomad:['Nomadenland','Drei verstreute Siedler gründen ihr erstes Zentrum kostenlos. Suche den besten Standort.'],
    oasis:['Wüstenoase','Dürre Täler, Palmenhaine und wenige fruchtbare Ufer.',true],
    unknown:['Unbekannte Welt','Die Kartennummer bestimmt eine der acht Landschaften. Sie bleibt bis zum Start geheim.',true],
    meadow:['Kornkammer','Offene Wiesen mit reichen Obstgärten und grossen Herden für einen entspannten Aufbau.'],
    reef:['Kratersee','Ein grosser Binnensee trennt die Ufer. An den beiden Kappen bleiben Landwege.',true],
    divide:['Zwillingspforte','Zwei steinige Bergrücken umschliessen ein grünes Tal mit versetzten Pässen.'],
    moors:['Sumpfland','Viele flache Tümpel verengen die Wege. Nur die grösseren eignen sich zum Fischen.',true]
  }
  for(const [key,[name,desc,naval]] of Object.entries(provinces))
    maps[key]={name,desc,naval:!!naval,bridges:[],riverX:()=>K.W/2,waterRadius:()=>-1000}
  // The full registry also decodes former maps, campaign chapters and custom
  // files. Only distinct ways to play belong in the new game and editor.
  const landscapes=['river','plains','highwood','pass','arena','lakes','islands','archipelago']
  function mapChoices(selected,randomChoice=false){
    const choices=Object.fromEntries(landscapes.map(k=>[k,maps[k]]))
    if(randomChoice)choices.unknown={...maps.unknown,name:K.t('Zufall · verdeckt')}
    if(selected&&Object.hasOwn(maps,selected)&&!Object.hasOwn(choices,selected))
      choices[selected]={...maps[selected],name:maps[selected].name+' '+K.t('· Archiv')}
    return choices
  }
  const drawLandscape=seed=>{
    const rng=random(seed^0xae781c)
    rng()
    return landscapes[Math.floor(rng()*landscapes.length)]
  }
  const kind=(key,seed)=>key==='archipelago'?'atolls':key==='unknown'?['atolls','ponds','divide','moors','reef','forest','mesa','oasis'][Math.floor(random(seed^0x65520)()*8)]:key
  // Cut the world into rectangles proportional to the size of each team.
  // The same partition is used a second time to reserve land for each capital.
  function partition(rect,groups,deliver){
    if(groups.length===1)return deliver(rect,groups[0])
    const all=groups.reduce((n,g)=>n+g.length,0)
    let a=0,i=0
    while(i<groups.length-1&&(!i||Math.abs(a+groups[i].length-all/2)<Math.abs(a-all/2)))a+=groups[i++].length
    const horizontal=rect.w>=rect.h/ASPECT,key=horizontal?'w':'h',pos=horizontal?'x':'y',s=rect[key]*a/all
    partition({...rect,[key]:s},groups.slice(0,i),deliver)
    partition({...rect,[key]:rect[key]-s,[pos]:rect[pos]+s},groups.slice(i),deliver)
  }
  function islands(opts,separate=false){
    const {W,H}=K.dimensions(opts),regions=[],starts=[]
    const groups=separate?opts.sides.map((_,i)=>[i]):[...new Set(opts.sides)].map(s=>opts.sides.flatMap((t,i)=>s===t?[i]:[]))
    partition({x:0,y:0,w:W,h:H},groups,(r,team)=>{
      const size=Math.min(r.w,r.h/ASPECT)
      const pad=separate?Math.min(size*.14,Math.max(132,size*.085)):Math.min(118,size*.125)
      const rx=r.w/2-pad,ry=r.h/2-pad*ASPECT
      const x=r.x+r.w/2,y=r.y+r.h/2
      regions.push({x,y,rx,ry,team,sd:Math.min(rx,ry/ASPECT)})
      partition(r,team.map(i=>[i]),(s,[id])=>{
        starts[id]=snap('hall',{x:x+(s.x+s.w/2-x)*.87,y:y+(s.y+s.h/2-y)*.87})
      })
    })
    return {regions,starts}
  }
  function mapStarts(map,mode,opts,seed){
    if(kind(map,seed)==='atolls')return islands(opts,map==='archipelago').starts
    if(map==='arena'){
      const {W,H}=K.dimensions(opts),n=opts.sides.length,rows=Math.ceil(n/2)
      return opts.sides.map((_,i)=>snap('hall',{x:W*(i%2?.76:.24),y:H*(Math.floor(i/2)+.5)/(i%2?Math.floor(n/2):rows)}))
    }
    return K.starts(mode,opts,seed)
  }
  function expandTerrain(t,key,opts,seed){
    if(!provinces[key])return
    const {W,H}=t,rand=random(seed^0x917403),type=t.type=kind(key,seed),phase=rand()*6
    t.riverX=y=>W/2+32*K.sin(y*.01+phase)
    t.passes=[.19,.5,.81].map(n=>n*H)
    const ponds=[]
    if(type==='atolls'){
      t.regions=islands(opts,key==='archipelago').regions
      // Bend the shore inside its own region. Keep open water between all
      // neighbouring islands and a sheltered, buildable heart for each realm.
      if(key==='archipelago')t.bank=(x,y)=>{
        let best=-1e4
        for(const r of t.regions){
          const a=(x-r.x)/r.rx,b=(y-r.y)/r.ry
          if(Math.abs(a)>1.25||Math.abs(b)>1.25)continue
          const q=phase+r.team[0]*2.4
          const a2=a*a,b2=b*b
          const curve=.57*(a2+b2)+.43*(a2*a2+b2*b2)
          const bite=.19*K.sin(5*b+q)*K.cos(4*a-q)+.095*K.cos(10*a+6*b+q)+.06*K.sin(16*b-7*a)
          const coast=.94-curve+bite*Math.min(curve,1)
          const edge=Math.min((1-Math.abs(a))*r.rx,(1-Math.abs(b))*r.ry/ASPECT)
          best=Math.max(best,Math.min(edge,(coast*r.sd*.32)+7*K.sin(x*.021+q)*K.cos(y*.033)))
        }
        return best
      }
      else t.bank=(x,y)=>{
        let best=-1e4
        for(const o of t.regions){
          const a=(x-o.x)/o.rx,b=(y-o.y)/o.ry
          const v=a*a*a*a+b*b*b*b
          best=Math.max(best,(1-v)*o.sd*.25)
        }
        return best+7*K.sin(.022*x+phase)*K.cos(.041*y)+9*K.cos(.013*y+phase)
      }
    }else if(type==='ponds'){
      for(const x of [.405,.595])for(const y of [.245,.755])ponds.push([x,y,.073,.149])
    }else if(type==='reef')ponds.push([.50,.50,.148,.375])
    else if(type==='oasis')ponds.push([.50,.5,.08,.21],[.45,.16,.054,.075],[.55,.84,.054,.075])
    else if(type==='moors'){
      for(let i=0;i<30;i++)ponds.push([.35+rand()*.3,.05+rand()*.9,.016+rand()*.032,.018+rand()*.038])
    }
    if(ponds.length){
      const o=ponds.map(([x,y,a,b])=>({x:x*W,y:y*H,a:1/(a*W),b:1/(b*H),r:Math.min(a*W,b*H/ASPECT)}))
      t.ponds=o
      t.bank=(x,y)=>{
        let d=1e5
        for(const p of o){
          const a=(x-p.x)*p.a,b=(y-p.y)*p.b
          d=Math.min(d,(a*a+b*b-1)*p.r*.5)
        }
        return d+7*K.sin(.028*x+phase)*K.cos(.019*y)+4*K.cos(.038*y+phase)
      }
    }
    if(t.bank)t.wet=(x,y,pad=0)=>t.bank(x,y)<pad
    if(key==='unknown')t.naval=!!t.bank
    if(type==='mesa')t.plateaux=mapStarts('mesa',Object.keys(K.modes).find(k=>K.modes[k].sides.length===opts.sides.length),opts,seed)
  }
  // Before decoration, reserve a coherent footprint for walls and gates.
  const ringSize=g=>Math.max(5,Math.min(13,Math.floor((g.H/Math.ceil(g.teams.length/2)-52)/(4*K.rise))))
  function furnish(g,add,landscape,forest,clear){
    const {W,H}=g,type=g.terrain.type,rng=random(g.seed^0xb3e122)
    if(!type)return
    if(type==='nomad'){
      for(const t of g.teams){
        g.byId.delete(t.home);t.home=0;t.founding=true
        const people=g.people(t.id,'villager')
        people.forEach((u,i)=>{
          const p=g.local(t.id,...[[-206,-120],[242,79],[-82,168]][i])
          if(g.terrain.inside(p.x,p.y,36))Object.assign(u,p)
        })
      }
      g.structures=g.structures.filter(b=>b.type!=='hall')
      return
    }
    if(type==='arena'){
      for(const t of g.teams){
        const h=g.home(t.id),{u,v}=grid(h),r=ringSize(g),run=g.nextId
        for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){
          if(Math.max(Math.abs(a),Math.abs(b))!==r)continue
          const p=project(Math.round(u)+a+.5,Math.round(v)+b+.5),gate=!a||!b
          const part=g.addBuilding(gate?'gate':'wall',t.id,p,true)
          part.axis=Math.abs(a)===r?1:0;part.wallRun=run
        }
      }
    }
    if(type==='forest'){
      for(const f of [.372,.5,.628]){
        const pass=H*(f===.5?.32:.67)
        for(let y=12;y<H;y+=47){
          if(Math.abs(y-pass)<126||Math.abs(y-(H-pass))<72)continue
          const cx=f*W+K.sin(y*.008)*29
          for(let j=-2;j<=2;j++){
            const p={x:cx+j*41+(rng()-.5)*12,y:y+(rng()-.5)*12}
            if(clear(p,18))add(j%2?'fir':'pines',p.x,p.y,94,270,j<0)
          }
        }
      }
    }
    if(!g.settings.marches&&(type==='goldfields'||type==='meadow'||type==='oasis')){
      const gold=type==='goldfields'
      if(gold)for(const n of g.nodes)if(n.type==='vein')n.amount=g.settings.heritage?425:130
      const centers=type==='oasis'?g.terrain.ponds.map(p=>[p.x+1/p.a+88,p.y]):[[W/2,H/2],[W/2,H*.3],[W/2,H*.7]]
      for(const [x,y] of centers){
        if(type==='oasis')forest(x-530,y,152,112,33)
        for(let j=0;j<(gold&&g.settings.heritage?22:100);j++){
          const p={x:x+(rng()-.5)*470,y:y+(rng()-.5)*245}
          if(clear(p,gold&&g.settings.heritage?40:29))add(gold?'vein':'berries',p.x,p.y,gold?(g.settings.heritage?99:72):46,gold?(g.settings.heritage?4600:1800):470,rng()>.5)
        }
      }
    }
    if(type==='divide'){
      for(const f of [.39,.61])for(let y=0;y<H+20;y+=60){
        const gaps=f<.5?[.16,.6]:[.4,.84]
        if(gaps.some(p=>Math.abs(y-p*H)<135))continue
        const x=W*f+K.sin(y*.01)*31
        landscape('crag',x,y,170,rng()>.5,true)
        g.decor.at(-1).style='peak'
      }
    }
    if(type==='mesa'){
      for(const h of g.homes){
        const r=Math.min(535,H/(Math.ceil(g.teams.length/2)*1.6)),ry=r*ASPECT
        for(let i=0;i<25;i++){
          if(i%8<3)continue
          const x=h.x+r*K.cos(i*.25133),y=h.y+ry*K.sin(i*.25133),p={x,y}
          if(g.terrain.inside(x,y,35)&&clear(p,35))landscape('crag',x,y,129,false,true)
        }
      }
    }
  }
  // Reserve a usable neutral market for every island, including odd numbers
  // of teams. Local deposits and trees are placed around its approach.
  function atollPosts(g){
    for(const r of g.terrain.regions){
      const homes=r.team.map(id=>g.homes[id])
      let best=null,score=-Infinity
      for(let u=-9;u<=9;u++)for(let v=-9;v<=9;v++){
        const p={x:r.x+r.rx*u/10,y:r.y+r.ry*v/10}
        if(g.terrain.wet(p.x,p.y,Math.min(92,r.sd*.17))||!g.terrain.inside(p.x,p.y,100))continue
        if([[-60,0],[60,0],[0,-42],[0,42]].some(([dx,dy])=>g.terrain.wet(p.x+dx,p.y+dy,18)))continue
        const ds=homes.map(h=>K.dist(p,h)),near=Math.min(...ds),far=Math.max(...ds)
        const quality=Math.min(740,near)-.32*far
        if(quality>score){best=p;score=quality}
      }
      if(best)g.posts.push(g.create({...best,kind:'post',type:'post',w:145,r:56,team:-1}))
    }
  }
  Object.assign(K,{provinces,landscapes,mapChoices,drawLandscape,mapStarts,expandTerrain,furnish,atollPosts})
})(globalThis.KF)
