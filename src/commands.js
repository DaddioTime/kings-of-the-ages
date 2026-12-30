'use strict'
// Human and network commands use identical deterministic reservation rules.
;((K)=>{
  const {dist2,dist,units}=K
  const filters={all:'Alle',army:'Nur Heer',civil:'Nur Wirtschaft',land:'Nur Land',fleet:'Nur Schiffe'}
  const ranges={auto:'Bei Auswahl',own:'Eigene',friends:'Mit Verbündeten',all:'Alle sichtbaren',off:'Aus'}
  function acceptsFilter(u,filter){
    const v=units[u.type]
    switch(filter){
      case 'workers':return u.type==='villager'
      case 'army':return !v.civil
      case 'civil':return !!v.civil
      case 'land':return !v.ship
      case 'fleet':return !!v.ship
      default:return true
    }
  }
  const remaining=b=>b.queue.reduce((sum,q)=>sum+Math.max(0,q.time-q.elapsed),0)
  Object.assign(K,{selectionFilters:filters,rangeModes:ranges,acceptsFilter,remaining})
  Object.assign(K.Game.prototype,{
    deliverNow(group){
      let n=0
      for(const u of group)if(u.carry>0){
        if(u.type==='villager'){
          const home=this.dropOff(u)
          if(!home)continue
          const previous=u.job==='gather'||u.job==='deliver'?u.target:0
          const resume=previous||u.job==='deliver'?null:{job:u.job,target:u.target,order:u.order,sites:u.sites,after:u.after,guard:u.guard}
          if(resume&&u.buildReturn)resume.buildReturn=u.buildReturn
          if(resume&&u.buildArea)resume.buildArea=u.buildArea
          this.setJob(u,'deliver',previous)
          if(resume)u.afterDeposit=resume
          u.drop=home.id;u.storeRevision=this.nav.revision
        }else if(u.type==='fishing'&&this.harbor(u)){
          if(u.job!=='fish')this.goFishing(u)
          u.inbound=true;u.stalledUntil=0
        }else continue
        n++
      }
      if(!n)return {error:K.t('Niemand hat eine Ladung mit erreichbarem Lager.')}
      this.begin()
      return {n}
    },
    seekRefuge(id,workers){
      const buildingsToUse=this.list(id,null,true).filter(b=>this.shelterLimit(b)>0)
      const choices=[],free=new Map()
      for(const b of buildingsToUse){
        const count=this.shelterSpace(b)
        if(!count)continue
        free.set(b,count)
        for(const u of workers)if(u.job!=='shelter'&&(b.type==='dock')===(u.type==='fishing'))
          choices.push({u,b,d:dist2(b,u)})
      }
      let saved=0
      for(const {u,b} of choices.sort((a,b)=>a.d-b.d)){
        if(!free.get(b)||u.job==='shelter')continue
        const r=b.r+(u.type==='fishing'?27:21)
        if(dist(u,b)>r&&!this.navFor(u).route(u,b,r).length)continue
        if(this.shelter([u],b))continue
        u.evacuated=true
        free.set(b,free.get(b)-1);saved++
      }
      if(!saved)return {error:K.t('Kein freier, erreichbarer Schutzplatz.')}
      const exposed=workers.length-saved
      this.tell(id,exposed?
        K.msg('{0} suchen Schutz. Noch {1} ohne freien Platz.',saved,exposed):
        K.msg('{0} suchen Schutz.',saved),'tower',workers[0])
      return {saved,exposed}
    },
    resumeShift(id,centre=null){
      let n=0
      const worker=u=>u.type==='villager'||u.type==='fishing'
      // Use the nearest centre to the shelter, even while a worker is on
      // the way there. A district recall must leave the other towns safe.
      const towns=centre&&this.list(id,'hall',true)
      const local=o=>!centre||K.nearest(towns,o)===centre
      for(const u of this.people(id))if(worker(u)&&u.job==='shelter'&&local(this.get(u.target)||u)){this.returnFromShelter(u);n++}
      for(const b of this.list(id,null,true))if(b.garrison?.some(worker)&&local(b)){
        n+=b.garrison.filter(worker).length
        this.leave(b,false,true)
      }
      if(!n)return {error:centre?K.t('In diesem Viertel ist niemand mehr in Deckung.'):K.t('Alle Arbeitskräfte sind bereits draussen.')}
      if(!centre||!this.list(id).some(b=>b.garrison?.some(worker))&&!this.people(id).some(u=>u.job==='shelter'&&worker(u)))this.teams[id].alarm=false
      this.event('bell',centre||this.home(id),{to:id,clear:true});this.begin()
      return {n}
    },
    releaseRelic(u){
      const r=this.get(u?.relic)
      if(!r||r.carrier!==u.id)return {error:K.t('Wähle einen Heiler mit Reliquie.')}
      this.dropRelic(r,u);delete u.after;this.setJob(u,'idle')
      this.refreshObjectives();this.begin()
      return {}
    }
  })
})(globalThis.KF)
