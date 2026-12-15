'use strict';
// Two isolated browsers play opposing sides and then regroup as allies.
// Only requestAnimationFrame time is advanced faster. Real game, server,
// input, network framing and rendering are used on both sides.
const { chromium, webkit } = require('playwright');
const { start } = require('../tools/lan-desktop.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const out = path.join(__dirname, '../test-results/round');
fs.mkdirSync(out, {recursive:true});
async function play() {
  const srv = await start({testLoopback:true});
  const browsers = [], errors = [];
  async function open(type, width, height) {
    const b = await type.launch(type === chromium ? {channel:'chrome'} : {});
    browsers.push(b);
    const page = await b.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
    page.on('pageerror',e=>errors.push(String(e)));
    page.setDefaultTimeout(8500);
    await page.addInitScript(()=>{
      const raf=requestAnimationFrame.bind(window);
      let t=100;
      window.requestAnimationFrame=fn=>raf(()=>fn(t+=150));
    });
    await page.goto(srv.url);
    page.hit=s=>page.locator(s).tap();
    await page.hit('#wifi');
    return page;
  }
  try {
    const a=await open(chromium,926,428);
    const b=await open(process.env.WEBKIT_CORE ? require(process.env.WEBKIT_CORE).webkit :
      process.env.WEBKIT ? webkit : chromium,640,360);
    await a.hit('[data-party-mode="5"]');
    await a.hit('#createRoom');
    const code=(await a.locator('#partyCode b').innerText()).replace(/\D/g,'');
    for(const k of code)await b.hit('[data-digit="'+k+'"]');
    await b.hit('#joinRoom');
    await b.hit('[data-room-hero="2"]');
    await b.waitForSelector('[data-room-hero="2"][aria-pressed=true]');
    await b.hit('#partySkin');
    await b.hit('#battleReady');
    await a.hit('#battleReady');
    await a.waitForSelector('#world');await b.waitForSelector('#world');
    await b.hit('#coins');await b.waitForTimeout(400);await b.hit('#dialog .main');
    await a.waitForSelector('#dialog.result',{timeout:120000});
    await b.waitForSelector('#dialog.result');
    const pages=[a,b];
    const results=await Promise.all(pages.map(p=>p.evaluate(()=>
      ['dialogTitle','timer','blue','red'].map(id=>document.getElementById(id).textContent))));
    assert.notEqual(results[0][0],results[1][0]);
    assert.deepEqual(results[0].slice(1),results[1].slice(1));
    console.log('Opposing teams confirmed',results);
    await a.waitForTimeout(250);
    for(const [i,p] of pages.entries()){
      await p.screenshot({path:path.join(out,i?'red.jpg':'blue.jpg'),quality:93});
      await p.hit('[data-action=wifiAgain]');
    }
    await b.hit('[data-seat="2"]');
    await b.waitForSelector('[data-seat="2"].mine');
    await b.hit('#battleReady');await a.hit('#battleReady');
    for(const p of pages)await p.waitForSelector('#arena[data-camp="0"] #world');
    await b.hit('#pause');await b.hit('[data-action=leave]');
    await b.hit('#dialog [data-action=wifiQuit]');
    await b.waitForSelector('#wifi');
    await a.waitForFunction(()=>document.querySelector('#timer').innerText!=='00:00');
    assert.ok(await a.locator('#world').isVisible());
    assert.deepEqual(errors,[]);
    console.log('Team change, rematch and departure passed');
  } finally {
    await Promise.all(browsers.map(b=>b.close()));
    await srv.close();
  }
}
play().catch(error=>{console.error(error);process.exitCode=1});
