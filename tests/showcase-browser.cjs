'use strict'
// node tests/showcase-browser.cjs chromium <extracted web zip>
const assert=require('node:assert/strict'),http=require('node:http')
const {once}=require('node:events')
const {webFiles}=require('../tools/web-files.cjs')
const [engine='chromium',dir='KOTA-Web']=process.argv.slice(2)
async function check(){
  const serve=webFiles(dir),images=new Set(),external=[],errors=[]
  const server=http.createServer((req,res)=>{
    if(req.url.endsWith('.jpg'))images.add(req.url)
    if(!serve(req,res)){res.writeHead(404);res.end()}
  })
  const browser=await require('playwright')[engine].launch()
  try{
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    const origin='http://127.0.0.1:'+server.address().port
    const p=await browser.newPage({locale:'de-DE',viewport:{width:1280,height:720}})
    p.setDefaultTimeout(15000)
    p.on('pageerror',e=>errors.push(e.message))
    // Never contact an external provider from a test, even if a link changes.
    await p.route(/^https?:/,r=>{
      const url=new URL(r.request().url())
      if(url.origin===origin)return r.continue()
      external.push(url)
      return r.fulfill({status:200,contentType:'text/html',body:'<title>Player</title>'})
    })
    const click=id=>p.click('#dialog [data-do="'+id+'"]')
    const focus=async id=>assert.equal(await p.evaluate(()=>document.activeElement.dataset.do),id)
    const image=async index=>{
      const shot=p.locator('.shots[data-index="'+index+'"] img')
      await shot.evaluate(img=>img.decode())
      assert.ok(await shot.evaluate(img=>img.naturalWidth>=1600&&img.src===img.parentElement.href&&
        img.alt===document.querySelector('.shots strong').textContent))
    }
    await p.goto(origin)
    await p.waitForSelector('.frontCard')
    assert.equal(images.size,0)
    await click('screenshots')
    await image(0)
    assert.equal(images.size,1)
    await p.keyboard.press('ArrowLeft')
    await image(4)
    await p.keyboard.press('ArrowRight')
    await image(0)
    for(let i=1;i<=4;i++){await click('nextShot');await image(i)}
    await click('prevShot')
    await image(3)
    assert.equal(images.size,5)
    assert.deepEqual(external,[])
    await p.keyboard.press('Escape')
    await focus('screenshots')
    for(const language of ['de','en','fr','it','es']){
      await p.selectOption('.frontCard [data-language]',language)
      await click('trailer')
      const iframe=p.locator('.trailer iframe')
      await p.frameLocator('.trailer iframe').locator('body').waitFor({state:'attached'})
      const url=external.at(-1)
      assert.equal(url.origin+url.pathname,'https://www.youtube-nocookie.com/embed/YjniWQgNiJY')
      assert.equal(url.searchParams.get('hl'),language)
      assert.equal(await iframe.getAttribute('referrerpolicy'),'strict-origin-when-cross-origin')
      assert.equal(await p.getAttribute('.trailer a','href'),'https://youtu.be/YjniWQgNiJY')
      await p.click('#dialog .close')
      assert.equal(await p.locator('iframe').count(),0)
      await focus('trailer')
    }
    await require('./start.cjs')(p)
    assert.equal(external.length,5)
    assert.deepEqual(errors,[])
    console.log('Web gallery, player loading, keyboard, focus and match start OK',engine)
  }finally{
    await browser.close()
    server.close()
  }
}
check().catch(e=>{console.error(e);process.exitCode=1})
