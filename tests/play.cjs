// Input regression tests against the actual bundled game sources.
// Only browser inputs drive gameplay. No engine or storage values are injected.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const source = pathToFileURL(path.resolve(__dirname, '../entry/src/main/resources/rawfile/game/index.html')).href;
const output = path.resolve(__dirname, '../test-results/inputs');
const errors = [];

async function open(browser, touch) {
  const viewport = touch ? {width:810, height:366} : {width:1366, height:768};
  const page = await browser.newPage({viewport, hasTouch:touch, isMobile:touch, offline:true, reducedMotion:'reduce'});
  page.setDefaultTimeout(7000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type()==='error') errors.push(m.text()); });
  page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) errors.push(r.url()); });
  page.on('requestfailed', r => errors.push(r.url()+' '+r.failure()?.errorText));
  await page.goto(source);
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.evaluate(() => navigator.onLine), false);
  return page;
}
const shot = (page, label) => page.screenshot({path:path.join(output, label+'.jpg'), quality:92});
const center = async (page, selector, id) => {
  const b = await page.locator(selector).boundingBox();
  assert.ok(b, selector+' must be visible');
  return {x:Math.round(b.x+b.width/2), y:Math.round(b.y+b.height/2), id};
};
const stick = page => page.locator('#joystick b').evaluate(el => {
  const m = new DOMMatrix(el.style.transform || undefined);
  return [m.e, m.f];
});

async function mobile(browser) {
  const page = await open(browser,true);
  const tap = s => page.locator(s).tap();
  const visible = s => page.locator(s).isVisible();
  const label = s => page.locator(s).innerText();
  assert.equal(await page.locator('#roster [data-pick]').count(),10);
  await tap('header [data-action=audio]');
  const portraits = new Set();
  for (let n=0;n<10;n++) {
    await tap('[data-pick="'+n+'"]');
    assert.equal(await page.locator('#abilities button').count(),3);
    const base = await label('#skinName');
    for(const key of ['hero','alt']){
      if (key==='alt') await tap('#skin');
      const pic = page.locator('#panorama img:last-child[src$="/'+key+n+'.webp"]');
      await pic.waitFor();
      await pic.evaluate(img=>img.decode());
      portraits.add(await pic.getAttribute('src'));
    }
    assert.notEqual(await label('#skinName'),base);
  }
  assert.equal(portraits.size,20);
  await tap('[data-pick="0"]');
  const skin = await label('#skinName');
  await tap('[data-info="1"]');
  assert.equal(await page.locator('#dialog .detail').count(),3);
  assert.equal(await label('#dialog .accent b'),await label('[data-info="1"]'));
  await tap('#dialog .main');
  await tap('[data-mode="1"]');
  const arrow = await page.locator('#opponent svg').boundingBox();
  assert.ok(arrow.height<=(await page.locator('#opponent').boundingBox()).height);
  await tap('#opponent');
  assert.equal(await page.locator('[data-rival]').count(),10);
  await tap('[data-rival="2"]');
  const opponent = await label('[data-pick="2"] span');
  assert.equal(await label('#opponent span'),opponent);
  await page.reload();
  assert.equal(await label('#skinName'),skin);
  assert.equal(await label('#opponent span'),opponent);
  assert.equal(await page.locator('header [data-action=audio]').getAttribute('aria-pressed'),'false');
  await shot(page,'selection');
  await tap('#start');
  assert.ok(await visible('#draft') && !(await visible('#arena')));
  assert.equal(await label('#draftRival span'),opponent);
  assert.equal(await page.locator('#candidates [data-hero]:visible').count(),10);
  await shot(page,'draft');
  const uniques=new Set();
  for(const [role,count] of Object.entries({战士:2,坦克:2,刺客:1,法师:2,射手:2,辅助:1})){
    await tap('[data-role="'+role+'"]');
    const options=page.locator('#candidates [data-hero]:visible');
    assert.equal(await options.count(),count);
    for(const button of await options.all()){
      await button.tap();
      assert.equal(await button.getAttribute('aria-pressed'),'true');
      assert.equal(await label('#draftRole'),role);
      assert.equal(await label('#draftName'),await button.innerText());
      assert.ok((await label('#heroTip')).length>12);
    }
    uniques.add(await label('#draftGear button:first-child'));
  }
  assert.equal(uniques.size,6);
  await tap('[data-role="全部"]');
  await tap('[data-hero="0"]');
  await tap('#draftSkin');
  assert.notEqual(await label('#draftSkin b'),skin);
  await tap('#draftSkin');
  assert.equal(await label('#draftSkin b'),skin);
  await tap('#draftAbilities [data-info="2"]');
  assert.equal(await label('#dialog .accent b'),'万剑归墟');
  await tap('#dialog .main');
  await tap('#draftGear button:first-child');
  assert.equal(await page.locator('#dialog .detail').count(),6);
  assert.equal(await label('#dialog .accent b'),'断霞刃');
  await tap('#dialog .main');
  await tap('#confirm');
  await page.locator('#world').waitFor();
  assert.match(await page.locator('#vitals img').getAttribute('src'),/costume0\.webp$/);
  // Tapping the battlefield or minimap must not interrupt a recall channel.
  await tap('#recall');
  await page.locator('#recall i').waitFor();
  await page.touchscreen.tap(370,172);
  const radar=await center(page,'#mini',1);
  await page.touchscreen.tap(radar.x,radar.y);
  assert.ok(await visible('#recall i'));
  await tap('#joystick');
  assert.ok(await visible('#recall i'),'a neutral stick tap stays in the dead zone');
  await tap('#recall');
  await tap('#coins');
  const initial = Number(await label('#balance'));
  const price = Number(await label('#dialog [data-buy="6"] strong'));
  assert.equal(price,140);
  await tap('#dialog [data-buy="6"]');
  assert.equal(await label('#dialog [data-buy="6"] strong'),'已装备');
  assert.equal(Number(await label('#balance')), initial-price);
  assert.ok(await page.locator('#dialog [data-buy="6"]').isDisabled());
  await tap('[data-item="14"]');
  assert.equal(await label('[data-buy="14"] strong'),'1050');
  assert.ok(await page.locator('[data-buy="14"]').isDisabled());
  assert.equal(await page.locator('.forge-bag .consumed').count(),1);
  await shot(page,'shop');
  await tap('.forge-path [data-view="0"]');
  assert.equal(await label('[data-buy="0"] strong'),'310');
  await tap('[data-tab="全部"]');
  assert.equal(await page.locator('[data-item="15"]').count(),0);
  assert.equal(await page.locator('[data-item="14"]').count(),1);
  await tap('#dialog .main');
  await tap('#score');
  assert.equal(await page.locator('.team .history').count(),2);
  assert.equal(await label('.team1 .history b'),opponent);
  assert.equal(await page.locator('.team .mine .gear .gear-icon').count(),1);
  await tap('#dialog .main');

  // CDP sends two independent, trusted touchscreen contacts. Hold the joystick
  // while moving and lifting only the second contact to cast a directed skill.
  const cdp = await page.context().newCDPSession(page);
  const dispatch = (type,...touchPoints) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const joy = await center(page,'#joystick',1);
  const moved = {...joy,x:joy.x+30,y:joy.y-30};
  const ability = await center(page,'[data-cast="0"]',2);
  const aimed = {...ability,x:ability.x-45,y:ability.y-55};
  await dispatch('touchStart',joy);
  await dispatch('touchMove',moved);
  // A second finger on the map cannot hijack the stick or cause pathfinding.
  const accidental={x:415,y:175,id:2};
  const steady=await stick(page);
  await dispatch('touchStart',moved,accidental);
  await dispatch('touchEnd',accidental);
  assert.deepEqual(await stick(page),steady);
  await dispatch('touchStart',moved,ability);
  await dispatch('touchMove',moved,aimed);
  await page.locator('#joystick.held').waitFor();
  await page.locator('[data-cast="0"].held').waitFor();
  assert.ok(await visible('#cancel:not(.hot)'));
  const [dx,dy] = await stick(page);
  assert.ok(dx>10 && dy< -10);
  await shot(page,'dual-input');
  await dispatch('touchEnd',aimed);
  await page.locator('[data-cast="0"] i').waitFor();
  assert.ok(await visible('#joystick.held'));
  await dispatch('touchEnd');
  await page.locator('#joystick.held').waitFor({state:'hidden'});
  assert.deepEqual(await stick(page),[0,0]);
  assert.equal(await visible('#cancel'),false);

  const ult = await center(page,'[data-cast="2"]',3);
  await dispatch('touchStart',ult);
  const cancel = await center(page,'#cancel',3);
  await dispatch('touchMove',cancel);
  await page.locator('#cancel.hot').waitFor();
  await dispatch('touchEnd');
  await page.locator('#cancel').waitFor({state:'hidden'});
  assert.equal(await visible('[data-cast="2"] i'),false);
  await tap('[data-cast="2"]');
  assert.ok(await visible('[data-cast="2"] i'));
  await tap('#pause');
  assert.ok(await visible('#dialog.pause'));
  await tap('#dialog .main');
  assert.equal(await visible('#overlay'), false);
  await tap('#pause');
  await tap('[data-action="leave"]');
  await tap('[data-action="lobby"]');
  assert.ok(await visible('#lobby'));
  await page.close();
  console.log('Offline touch: 20 portraits, 6 classes, draft, opponent, discounts, no tap movement, dual input, cancel and pause passed');
}

async function desktop(browser){
  const page = await open(browser,false);
  const click = s => page.locator(s).click();
  const key = k => page.keyboard.press(k);
  await click('[data-pick="8"]');
  await click('[data-mode="5"]');
  assert.ok(await page.locator('#opponent').isHidden());
  await click('#start');
  await key('Escape');
  assert.ok(await page.locator('#hall').isVisible());
  await click('#start');
  assert.ok(await page.locator('#draftRival').isHidden());
  await click('[data-role="射手"]');
  await click('[data-hero="8"]');
  await click('#confirm');
  await page.locator('#world').waitFor();
  assert.match(await page.locator('#vitals img').getAttribute('src'),/face8\.webp$/);
  await key('Tab');
  assert.equal(await page.locator('.team0 .history').count(),5);
  assert.equal(await page.locator('.team1 .history').count(),5);
  assert.equal(new Set(await page.locator('.team img').evaluateAll(images=>images.map(i=>i.src))).size,10);
  await key('Escape');
  await page.keyboard.down('w');
  await page.keyboard.down('d');
  assert.deepEqual(await stick(page),[0,0],'only the joystick moves the hero');
  await page.keyboard.up('w');
  await page.keyboard.up('d');
  assert.deepEqual(await stick(page),[0,0]);
  for(const [i,k] of ['q','e','r'].entries()){
    await key(k);
    assert.ok(await page.locator('[data-cast="'+i+'"] i').isVisible());
  }
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await key('b');
  await page.locator('#recall i').waitFor();
  await page.mouse.click(680,390);
  const radar=await center(page,'#mini',1);
  await page.mouse.click(radar.x,radar.y);
  assert.ok(await page.locator('#recall i').isVisible());
  const joy=await center(page,'#joystick',1);
  await page.mouse.move(joy.x,joy.y);
  await page.mouse.down();
  await page.mouse.move(joy.x+60,joy.y-60);
  await page.locator('#recall i').waitFor({state:'hidden'});
  const [dx,dy]=await stick(page);
  assert.ok(dx>10&&dy< -10);
  await page.mouse.up();
  assert.deepEqual(await stick(page),[0,0]);
  await key('p');
  assert.ok(await page.locator('#dialog.shop').isVisible());
  await click('[data-tab="全部"]');
  assert.equal(await page.locator('[data-item="15"]').count(),1);
  assert.equal(await page.locator('[data-item="14"]').count(),0);
  await key('p');
  assert.ok(await page.locator('#overlay').isHidden());
  await key('Escape');
  assert.ok(await page.locator('#dialog.pause').isVisible());
  await click('#dialog .main');
  await shot(page,'desktop-5v5');
  await page.close();
  console.log('Offline desktop: full 5v5 roster, keyboard, mouse, recall, movement and spell cooldowns passed');
}
(async()=>{
  fs.mkdirSync(output,{recursive:true});
  const browser = await chromium.launch({channel:'chrome'});
  try {
    await mobile(browser);
    await desktop(browser);
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
