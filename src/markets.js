'use strict'
;((K)=>{
  const herds={cow:{name:'Kuh',amount:235,w:61},goat:{name:'Ziege',amount:105,w:36}}
  K.herds=herds
  K.study('market','caravan','Karawanen',3,{food:155,wood:85},'Handelskarren und Handelsschiffe reisen 38 % schneller.')
  K.study('market','mint','Münzprägung',2,{food:70,wood:60},'Senkt den Zoll für eine Hilfslieferung von 10 auf 5. Freihandel hebt ihn ganz auf.')
  K.study('market','bills','Bankwesen',4,{food:215,gold:165},'Geringere Handelsspanne auf alle Kurse. Der Mindestaufschlag sinkt von 3 auf 1 Gold.','freeTrade')
  K.study('market','guilds','Handelsgilden',4,{wood:145,gold:155},'Eine eigene Marktorder verändert den Grundkurs um 1 statt 3 Gold. Das hilft bei mehreren Käufen oder Verkäufen derselben Ware.','bills')
  Object.assign(K.Game.prototype,{
    graze(){
      // Outside the building clearing. Each community can scout both species.
      const type=this.terrain.type||this.map
      const herd=['oasis','mesa','pass','highlands','divide'].includes(type)?['cow','goat','goat','goat']:
        ['meadow','moors'].includes(type)?['cow','goat','cow','cow']:['cow','goat','goat']
      for(const h of this.homes)for(const [i,breed] of herd.entries()){
        const {w,amount}=herds[breed]
        for(let pass=0;pass<(this.settings.reigns?320:96);pass++){
          const a=this.settings.reigns?2.04+i*.073+pass*.29:i===0?2.04+pass*.29:4.05+i*.095+pass*.29
          const r=this.settings.reigns?K.pastureEdge+50+i*14+(pass%6)*35+Math.floor(pass/96)*104:385+i*16+(pass%5)*13
          const p={x:h.x+K.cos(a)*r,y:h.y+K.sin(a)*r*K.ASPECT}
          if(this.settings.reigns&&this.homes.some(other=>K.dist2(other,p)<K.pastureEdge**2))continue
          if(!this.terrain.inside(p.x,p.y,52)||!this.nav.free(p.x,p.y)||this.nodes.some(n=>K.dist2(p,n)<(n.r+w*.48)**2))continue
          this.nodes.push(this.create({...p,kind:'node',team:-1,type:'sheep',breed,w,amount,flip:!!(i%2),r:breed==='cow'?17:11}))
          break
        }
      }
    },
    spoilage(){
      for(const n of this.nodes){
        if(!n.claimed||n.amount<=0||n.leader||!(K.wild(n.type)||n.type==='sheep'))continue
        n.amount=Math.max(0,n.amount-1)
        if(n.amount===0)this.event('empty',n,{type:n.type})
      }
    }
  })
})(globalThis.KF)
