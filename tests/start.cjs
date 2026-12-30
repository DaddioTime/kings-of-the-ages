'use strict'
// Always enter via the public form, with a reproducible layout for clicks.
// Skip this helper for tests of other paths from the start screen.
const assert=require('node:assert/strict')
async function start(p,{seed=1538,fog=true,size='large'}={}){
  if(await p.isVisible('#dialog.titleScene'))await p.click('#dialog [data-do=new]')
  assert.equal(await p.evaluate(()=>KF.app.opening&&KF.app.hud.page==='new'&&!KF.app.game.started),true)
  await p.click('[data-tab=match]')
  if(await p.isVisible('#tab-board'))await p.click('#tab-board')
  await p.fill('[data-pref=seed]',String(seed))
  await p.keyboard.press('Tab')
  await p.selectOption('[data-pref=size]',size)
  if(!fog){await p.click('[data-tab=advanced]');await p.click('[data-rule=start]');await p.click('[data-do=fog]')}
  await p.click('[data-do=start]')
  await p.waitForFunction(()=>!KF.app.opening&&!KF.app.hud.page&&KF.app.view.items.length)
  assert.deepEqual(await p.evaluate(()=>[KF.app.game.fog,KF.app.game.seed,KF.app.game.settings.size]),[fog,seed,size])
}
module.exports=start
