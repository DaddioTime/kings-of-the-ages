'use strict'
;((K)=>{
  // A seat identifies a person. A realm identifies what that person owns.
  // A shared realm is one side of the simulation, with two independent
  // cameras, message recipients and streams of input in the room.
  K.sharedRealm=g=>!!(g?.mission||g?.settings?.shared)
  Object.assign(K.Game.prototype,{
    // Only the basic troop can be trained. Neither research nor an elite
    // title passes to a partner. Paid orders can finish if diplomacy changes.
    allySpecial(id,key){
      if(!(this.settings.edition>=100)||K.units[key]?.nation==null||this.nation(id)?.special===key)return false
      return this.teams.some(t=>t.id!==id&&!t.out&&this.allied(t.id,id)&&this.allied(id,t.id)&&
        this.nation(t.id)?.special===key)
    },
    alliedTroops(id=this.me){
      return K.buildings.castle.train.filter(key=>this.allySpecial(id,key)&&!this.restricted(id,key))
    }
  })
  K.sceneObjects.building.push('outpost','cannonTower')
  K.sceneObjects.unit.push('onager','scorpion','bombard','gunner')
  const {dist2,nearest,ASPECT}=K
  const reach=115,seconds=300
  K.ruinRadius=reach
  K.ruinTime=seconds
  const accepts=(g,u)=>!u.inside&&u.hp>0&&!g.teams[u.team]?.out&&!K.units[u.type].vehicle&&!K.sailing(u)
  function mutual(g,a,b){return g.allied(a,b)&&g.allied(b,a)}
  function united(g,ids){return ids.every(i=>ids.every(j=>mutual(g,i,j)))}

  // The three public landmarks use reachable dry cells. Searching a
  // deterministic spiral avoids another random stream in replays. Use
  // the final painted surface for custom chapters as well as free maps.
  function locate(g){
    const sites=[],box=g.terrain.box,nav=g.nav
    const districts=new Set(g.teams.map(t=>nav.districtOf(g.people(t.id,'villager')[0],0)).filter(Boolean))
    const valid=(p,loose)=>{
      if(!g.terrain.inside(p.x,p.y,100)||!g.terrain.land(p.x,p.y)||!nav.free(p.x,p.y,0)||
        !districts.has(nav.districtOf(p,0))||nearest(sites,p,()=>true,loose?325:485)||
        nearest(g.homes,p,()=>true,loose?260:410)||nearest(g.structures,p,()=>true,175)||
        nearest(g.posts,p,()=>true,180)||nearest(g.relics,p,()=>true,105)||
        nearest(g.nodes,p,n=>n.amount>0,loose?43:87))return false
      if(!loose)for(let j=0;j<6;j++)if(!nav.free(p.x+K.cos(j*1.0472)*47,p.y+K.sin(j*1.0472)*47*ASPECT,0))return false
      return true
    }
    const direction=(g.seed&1)?1:-1
    for(const [i,k] of [.215,.5,.785].entries()){
      const x=box.left+box.width*(.5+direction*(i-1)*.089),y=box.top+box.height*k
      let found
      for(let j=0;j<4700;j++){
        const a=j*2.3999632+i*2,r=Math.sqrt(j%2350)*Math.max(35,box.width*.009)
        const p={x:Math.round(x+K.cos(a)*r),y:Math.round(y+K.sin(a)*r*ASPECT)}
        if(valid(p,j>=2350)){found=p;break}
      }
      if(!found)throw Error(K.t('Auf dieser Karte fehlt Platz für drei erreichbare Ruinen.'))
      sites.push({...found,owner:-1,contested:false})
    }
    return sites
  }
  Object.assign(K.Game.prototype,{
    placeRuins(){
      this.valley.sanctuaries=locate(this)
    },
    securedRuins(id=this.me){
      return (this.valley?.sanctuaries||[]).filter(p=>!p.contested&&p.owner>=0&&mutual(this,p.owner,id)).length
    },
    contestRuins(){
      const sites=this.valley.sanctuaries,timer=this.timers[0]
      for(const [i,p] of sites.entries()){
        const active=new Set()
        for(const u of this.units)if(dist2(p,u)<=reach**2&&accepts(this,u))active.add(u.team)
        const ids=[...active].sort((a,b)=>a-b)
        const before=p.owner
        if(this.teams[p.owner]?.out)p.owner=-1
        p.contested=!united(this,ids)
        if(!p.contested&&ids.length&&!ids.includes(p.owner))p.owner=ids[0]
        if(p.owner!==before&&p.owner>=0&&!mutual(this,p.owner,before))
          this.notice(K.msg('{0} kontrolliert Ruine {1}.',this.realm(p.owner),i+1),'abbeyRuin',p)
      }
      const owners=sites.map(p=>p.owner)
      if(sites.some(p=>p.contested||p.owner<0)||!united(this,owners)){
        if(timer){
          const p=sites.find(s=>s.contested||s.owner<0||!mutual(this,s.owner,timer.team))||sites[0]
          this.notice(K.t('Ruinensieg unterbrochen. Die Frist beginnt bei erneuter Kontrolle von vorn.'),'abbeyRuin',p)
        }
        this.timers=[]
        return
      }
      // Relief by an allied unit never restarts a friendly countdown.
      const lead=Math.min(...owners)
      if(!timer||this.teams[timer.team].out||!owners.every(id=>mutual(this,id,timer.team))){
        this.timers=[{key:'u'+lead,team:lead,until:this.clock+seconds}]
        this.notice(K.msg('{0} hält alle drei Ruinen. Noch fünf Minuten.',this.realm(lead)),'abbeyRuin',sites[1])
      }else if(this.clock+1e-7>=timer.until)this.finish(timer.team,'ruins')
    },
    ruinTarget(id,origin,filter=()=>true){
      const points=this.valley.sanctuaries
      const needed=p=>filter(p)&&(p.contested||!this.allied(id,p.owner))
      return nearest(points,origin,p=>needed(p)&&p.contested)||nearest(points,origin,needed)
    },
    guardRuins(id,available){
      const state=this.teams[id].ai
      if(this.clock<(state.nextHill||0))return
      state.nextHill=this.clock+12
      const sites=this.valley.sanctuaries
      const idle=available.filter(u=>u.job==='idle'&&!u.guard&&accepts(this,u)&&K.canFight(u))
      const borders=this.terrain.regions
      for(const p of [...sites].sort((a,b)=>Number(b.contested)-Number(a.contested)||Number(this.allied(id,a.owner))-Number(this.allied(id,b.owner)))){
        const held=idle.filter(u=>dist2(p,u)<=reach**2).length
        const need=(p.contested?4:this.allied(id,p.owner)?1:3)-held
        if(need<=0)continue
        const near=idle.filter(u=>(!borders||this.islandHere(p)===this.islandHere(u))&&
          !sites.some(site=>dist2(u,site)<=reach**2)).sort((a,b)=>dist2(a,p)-dist2(b,p))
        const group=near.slice(0,need)
        if(!group.length)continue
        this.moveGroup(group,p,true)
        for(const u of group)idle.splice(idle.indexOf(u),1)
      }
    }
  })
})(globalThis.KF)
