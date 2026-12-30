'use strict'
;((K)=>{
  // Draw from the authoritative shot rather than inventing a second timer.
  // The trail ends on the simulation tick which resolves the impact.
  K.drawFlights=(view,c)=>{
    const g=view.game
    c.save()
    for(const t of g.teams)for(const q of t.salvos||[]){
      const time=g.tick+K.clamp((view.partial||0)/K.STEP,0,.99)
      const p=K.clamp((time-q.tick)/(q.end-q.tick),0,1),dx=q.x-q.start.x,dy=q.y-q.start.y
      const x=q.start.x+dx*p,y=q.start.y+dy*p
      if(!view.inFrame({x,y},140)||!g.visible({x,y},g.me))continue
      const stone=q.type==='onager',bolt=q.type==='scorpion',ball=q.radius>0
      const h=K.buildings[q.type]?55:25,arc=stone?78:ball?28:bolt?7:17
      const z=h*(1-p)+4*arc*p*(1-p)+(q.ground?0:17*p)
      c.save();c.translate(x,y)
      if(ball)K.ellipse(c,0,0,6,3,'#25190f65')
      c.translate(0,-z);c.rotate(Math.atan2(dy+h-4*arc*(1-2*p),dx))
      if(ball){
        c.fillStyle='#271e1d';c.beginPath();c.arc(0,0,stone?6:4,0,Math.PI*2);c.fill()
        K.ellipse(c,0,-1,stone?4.8:3,stone?3.8:2.4,stone?'#978779':'#70727b')
        K.ellipse(c,1,-2.2,2,1,'#fce4c0')
        if(!stone)for(let i=0;i<5;i++)K.ellipse(c,-6-4*i,0,4+i*.8,1+i*.6,'rgba(247,193,101,'+(.54-i*.09)+')')
      }else{
        const length=bolt?29:q.type==='gunner'?10:17
        c.lineWidth=bolt?4:2.5;c.strokeStyle='#442d17'
        c.beginPath();c.moveTo(-length,0);c.lineTo(0,0);c.stroke()
        c.lineWidth=1.35;c.strokeStyle='#ffe296';c.stroke()
        c.fillStyle='#fff1c1';c.beginPath();c.moveTo(4,0);c.lineTo(-4,-2);c.lineTo(-4,2);c.fill()
      }
      c.restore()
    }
    c.restore()
  }
})(globalThis.KF)
