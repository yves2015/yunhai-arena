// End-to-end on the generated standalone file. Accelerate only the animation
// clock, leaving the simulation, drawing, stats and victory rules untouched.
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  const dir=path.join(__dirname,'../test-results/offline');
  fs.mkdirSync(dir,{recursive:true});
  try {
    const page=await browser.newPage({viewport:{width:960,height:480},offline:true});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const standalone = pathToFileURL(path.resolve(__dirname,'../dist/云海争鸣.html')).href;
    page.on('request',request=>{
      const url=request.url();
      if(url!==standalone&&!/^(data|blob):/.test(url))errors.push(url.slice(0,150));
    });
    await page.addInitScript(()=>{
      const waiting=new Map();
      let id=0, time=100;
      window.requestAnimationFrame=fn=>{waiting.set(++id,fn);return id};
      window.cancelAnimationFrame=n=>waiting.delete(n);
      window.tickFrames=n=>{
        while(n-->0){
          const actions=[...waiting.values()];waiting.clear();time+=150;
          for(const fn of actions)fn(time);
        }
      };
    });
    await page.goto(standalone);
    const click=selector=>page.evaluate(s=>document.querySelector(s).click(),selector);
    await click('header [data-action=audio]');
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.locator('.portrait img').evaluateAll(imgs=>imgs.filter(i=>i.naturalWidth>0).length),10);
    for(const mode of [1,5]){
      await click(`[data-mode="${mode}"]`);
      if(mode===1){await click('#opponent');await click('[data-rival="8"]')}
      await click('#start');
      assert.ok(await page.locator('#draft').isVisible());
      await click('#confirm');
      await page.waitForFunction(()=>!document.getElementById('arena').hidden,null,{polling:50,timeout:7000});
      // Exercise both game modes through combat, respawn and settlement.
      await page.evaluate(()=>window.tickFrames(60));
      assert.ok((await page.locator('#timer').innerText())!=='00:00');
      if(mode===5){
        // Use only normal passive income. Upgrading 110 → 320 → 690 should
        // consume the preceding pair of shoes, never occupy extra slots.
        for(const [id,delta] of [[7,110],[1,210],[20,370]]){
          if(id===20)await page.evaluate(()=>window.tickFrames(345));
          await click('#coins');
          await click('[data-tab="移动"]');
          await click('[data-item="'+id+'"]');
          const before=Number(await page.locator('#balance').innerText());
          const buy='[data-buy="'+id+'"]';
          assert.equal(Number(await page.locator(buy+' strong').innerText()),delta);
          assert.ok(await page.locator(buy).isEnabled());
          await click(buy);
          assert.equal(Number(await page.locator('#balance').innerText()),before-delta);
          assert.equal(await page.locator('.forge-bag button').count(),1);
          assert.equal(await page.locator('.forge-bag button').getAttribute('data-view'),String(id));
          await click('.forge-controls [data-action="close"]');
        }
        console.log('Three-tier synthesis with passive income and component replacement passed');
      }
      let done=false;
      for(let n=0;n<40&&!done;n++){
        done=await page.evaluate(()=>{
          window.tickFrames(100);
          return document.querySelector('#dialog').classList.contains('result')&&!document.querySelector('#overlay').hidden;
        });
        if(errors.length)throw new Error(errors.join('\n'));
      }
      assert.ok(done,'No settlement after 600 seconds');
      const label=await page.locator('#dialogTitle').innerText();
      assert.ok(['胜利','落败'].includes(label));
      assert.equal(await page.locator('.team .history').count(),mode*2);
      assert.ok(await page.locator('#dialog .content').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Scoreboard overflow');
      await page.waitForTimeout(220);
      await page.screenshot({path:path.join(dir,mode+'v'+mode+'.jpg')});
      console.log('Offline',mode+'v'+mode,label,await page.locator('#timer').innerText());
      if(mode===1){
        await click('[data-action=again]');
        assert.ok(await page.locator('#draft').isVisible());
        await click('[data-hero="5"]');
        await click('#confirm');
        await page.waitForFunction(()=>!document.getElementById('arena').hidden,null,{polling:50});
        assert.ok(await page.locator('#powers').innerText().then(s=>s.includes('缠枝')));
        await page.evaluate(()=>window.tickFrames(3));
        assert.equal(await page.locator('#timer').innerText(),'00:00');
        await click('#pause');await click('[data-action=leave]');
      }
      await click('[data-action=lobby]');
    }
    await click('#journey');
    assert.equal(await page.locator('[data-chapter]').count(),3);
    assert.ok(await page.evaluate(async()=>{
      const img=new Image();
      img.src=window.BUNDLED_ART.expedition;
      await img.decode();
      return img.naturalWidth>900&&getComputedStyle(document.querySelector('.route-land')).backgroundImage.includes(img.src);
    }));
    await click('#embark');await click('[data-hero="2"]');await click('[data-path="frost"]');
    await click('#confirm');
    await page.waitForFunction(()=>!document.getElementById('arena').hidden,null,{polling:50});
    await page.evaluate(()=>window.tickFrames(5));
    await click('#pause');
    assert.match(await page.locator('#dialog').innerText(),/逐星远征[\s\S]*踏星渡[\s\S]*凝露/);
    await click('[data-action=leave]');await click('#dialog [data-action=map]');
    await page.reload();await click('#journey');
    assert.match(await page.locator('#chapter').innerText(),/凝露/);
    assert.match(await page.locator('#embark').innerText(),/继续远征/);
    console.log('Offline expedition art, path, checkpoint and resume passed');
    await click('[data-action=hall]');await click('header [data-action=history]');
    assert.equal(await page.locator('.records .history').count(),2);
    assert.deepEqual(errors,[]);
    console.log('Round trip, play again, persisted history and no external requests passed');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

