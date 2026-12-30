'use strict'
// A voyage belongs to the two endpoints where it was started. Changing a
// rally point while a load is on its way home must never re-price that load.
// Values are in hundredths of gold. Rounding happens once per transaction.
;((K)=>{
  const {check,resources}=K
  const fields=['from','to','owner','first','opened','moving','elapsed','trips','seconds','last','lost','cargo','income','expense','craft',...resources]
  const maxRoutes=1024
  const traders=u=>u.type==='trader'||u.type==='merchant'
  const amount=x=>Number.isFinite(x)&&x>=0&&x<=1e12
  const cost=(g,id,items)=>Math.round(resources.reduce((n,k)=>n+(items[k]||0)*(k==='gold'?100:g.rates(id,k).sell),0))
  function checkRoutes(s,t){
    if(t.routes==null)return
    check(s.settings.dynasty&&Array.isArray(t.routes)&&t.routes.length<=maxRoutes)
    const keys=new Set()
    for(const r of t.routes){
      check(r&&fields.every(k=>amount(r[k]))&&typeof r.ship==='boolean')
      check(r.first<=s.clock&&r.opened<=s.clock&&r.owner<=s.teams.length)
      check(['from','to','owner','moving','trips','lost','craft'].every(k=>Number.isSafeInteger(r[k])))
      check(r.from&&r.to&&r.from!==r.to&&!keys.has(r.from+'-'+r.to))
      keys.add(r.from+'-'+r.to)
    }
  }
  function checkJourney(s,u){
    if(u.invoice!=null)check(s.settings.dynasty&&traders(u)&&amount(u.invoice))
    if(u.trip==null)return
    const {route,start}=u.trip
    check(s.settings.dynasty&&traders(u)&&Number.isSafeInteger(route)&&amount(start)&&start<=s.clock&&
      s.teams[u.team].routes?.[route]?.ship===(u.type==='merchant'))
  }
  function clear(g,u,lost){
    const r=g.teams[u.team].routes[u.trip.route]
    if(lost){
      r.lost++
      if(u.carry)r.cargo+=cost(g,u.team,K.divideCargo(u.cargo,u.carry))
    }
    if(r.moving>0&&--r.moving===0)r.elapsed+=g.clock-r.opened
    delete u.trip
  }
  Object.assign(K.Game.prototype,{
    prepareTrade(u,goods){
      if(this.settings.dynasty&&traders(u))u.invoice=cost(this,u.team,goods||{})
    },
    depart(u,home,partner){
      if(!this.settings.dynasty||!home||!partner)return
      const t=this.teams[u.team],rows=t.routes??=[]
      if(u.trip){
        const r=rows[u.trip.route]
        if(u.carry||r.from===home.id&&r.to===partner.id)return
        clear(this,u,false)
      }
      let route=rows.findIndex(r=>r.from===home.id&&r.to===partner.id)
      if(route===-1){
        // A limit on historical entries, independent of the simulation's
        // population limit. Never evict an entry referenced by a live cart.
        route=rows.length<maxRoutes?rows.length:rows.findIndex(r=>!r.moving)
        if(route<0)return
        rows[route]={...Object.fromEntries(fields.map(k=>[k,0])),ship:u.type==='merchant',
          from:home.id,to:partner.id,owner:partner.kind==='post'?0:partner.team+1,first:this.clock}
      }
      const r=rows[route]
      if(r.moving++===0)r.opened=this.clock
      if(u.invoice!=null){r.expense+=u.invoice;r.craft++;delete u.invoice}
      u.trip={route,start:this.clock}
    },
    interruptTrade(u,lost=false){
      if(u.trip&&(lost||!u.carry))clear(this,u,lost)
    },
    bankTrade(u,load,bonus=0){
      if(!u.trip)return
      const r=this.teams[u.team].routes[u.trip.route]
      const items={...load,food:(load.food||0)+bonus}
      for(const k of resources)r[k]+=items[k]||0
      r.income+=cost(this,u.team,items)
      r.trips++
      r.seconds+=r.last=this.clock-u.trip.start
      clear(this,u,false)
    },
    tradeReport(id=this.me){
      return (this.teams[id].routes||[]).map(r=>{
        // Overlapping journeys only count once towards route uptime.
        const seconds=r.elapsed+(r.moving?this.clock-r.opened:0)
        const net=(r.income-r.expense)/100
        return {...r,secondsOpen:seconds,net,average:r.trips?r.seconds/r.trips:null,
          rate:seconds>0?r.gold*60/seconds:0,roi:r.expense?net*10000/r.expense:null}
      })
    }
  })
  Object.assign(K,{checkRoutes,checkJourney})
})(globalThis.KF)
