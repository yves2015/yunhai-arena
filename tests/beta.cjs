// Independent task-based walkthroughs. Each profile gets an empty, offline
// Chromium context. No game settings, saves or outcomes are injected.
'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const run=process.argv[2]||'candidate';
if(!/^[a-z0-9_-]+$/i.test(run))throw Error('Run label must be a simple directory name');
const dest=path.resolve(__dirname,'../test-results/beta',run);
const source=pathToFileURL(path.resolve(process.argv[3]||path.resolve(__dirname,'../entry/src/main/resources/rawfile/game/index.html'))).href;
const classic=run==='baseline';
const checks=[];
fs.mkdirSync(dest,{recursive:true});

async function session(browser,[id,profile,width,height,scenario]){
  if(id==='first'&&process.env.BETA_SMALL==='1'){width=568;height=320}
  const issues=[],row={id,profile,viewport:[width,height],issues};checks.push(row);
  const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,offline:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(4500);
  page.on('pageerror',e=>issues.push(e.message));
  page.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,130))});
  page.on('request',r=>{if(!/^(data|file|blob):/.test(r.url()))issues.push('unexpected network request')});
  page.on('requestfailed',r=>issues.push('failed '+r.url().slice(0,80)));
  const locate=s=>page.locator(s);
  const visible=s=>locate(s).isVisible();
  const text=s=>locate(s).innerText();
  const wait=s=>locate(s).waitFor({state:'visible'});
  const point=async(s,id=1)=>{
    const box=await locate(s).boundingBox();
    assert.ok(box,s+' absent');
    const {x,y,width:w,height:h}=box;
    return {id,x:Math.round(x+w*.5),y:Math.round(y+h*.5)};
  };
  const tap=async s=>{
    await wait(s);
    const p=await point(s);
    assert.ok(await locate(s).evaluate((el,p)=>el.contains(document.elementFromPoint(p.x,p.y)),p),'Overlapped '+s);
    await page.touchscreen.tap(p.x,p.y);
  };
  const shot=async label=>{
    await page.evaluate(()=>document.fonts.ready);
    if(await visible('.route-land'))await page.evaluate(async()=>{
      const el=document.querySelector('.route-land');
      const img=new Image();img.src=getComputedStyle(el).backgroundImage.slice(5,-2);
      await img.decode();
      await Promise.all(el.getAnimations().filter(a=>a.animationName==='map-reveal').map(a=>a.finished));
    });
    await page.screenshot({path:path.join(dest,id+'-'+label+'.jpg'),quality:94});
  };
  const audit=async root=>{
    const data=await locate(root).evaluate(el=>{
      const buttons=[...el.querySelectorAll('button,#joystick')].filter(v=>v.offsetHeight&&!v.disabled);
      const blocked=[],clipped=[];
      for(const b of buttons){
        const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
        const label=b.id||b.getAttribute('aria-label')||b.textContent.trim();
        if(!b.contains(document.elementFromPoint(x,y)))blocked.push(label);
        if(r.x<-.5||r.y<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)clipped.push(label);
      }
      return {total:buttons.length,blocked,clipped};
    });
    assert.deepEqual(data.blocked,[],root+' obscured controls: '+data.blocked.join(','));
    assert.deepEqual(data.clipped,[],root+' clipped controls: '+data.clipped.join(','));
    return data.total;
  };
  const metric=s=>locate(s).evaluate(el=>[el.offsetWidth,el.offsetHeight,Math.round(parseFloat(getComputedStyle(el).fontSize)*10)/10]);
  // Drive only the frame clock. Rendering and combat still run, including
  // cooldowns, income, AI, respawn and settlement. Observe the rendered
  // player's position and action; no methods of the engine are called.
  await page.addInitScript(()=>{
    let n=100;const pending=new Map();let next=0;
    window.requestAnimationFrame=fn=>{pending.set(++next,fn);return next};
    window.cancelAnimationFrame=id=>pending.delete(id);
    window.simulate=count=>{
      for(let i=0;i<count;i++){
        const fns=[...pending.values()];pending.clear();n+=150;
        for(const fn of fns)fn(n);
      }
    };
    window.addEventListener('DOMContentLoaded',()=>{
      const draw=Scene.prototype.draw;
      Scene.prototype.draw=function(g,...args){
        const p=g.player;
        const result=draw.call(this,g,...args);
        window.observe={time:g.time,x:p.x,y:p.y,hero:p.hero,skin:p.skin,action:p.action?.seq||0,
          hits:p.kills,hp:Math.round(p.hp),deaths:p.deaths,captures:g.stats?.captures,
          stage:g.stage,path:g.path,mode:g.mode,opponent:g.heroes[1].hero,blessings:g.blessings?.slice(),star:g.shrine && {x:g.shrine.x,y:g.shrine.y,r:g.shrine.r,progress:g.shrine.progress,team:g.shrine.team,active:g.shrine.active}};
        // For the optional campaign run, observe distances and cooldowns
        // after each frame to choose the next touch. Never write into g.
        if(window.playRoute){
          const dist=(a,b=p)=>Math.hypot(a.x-b.x,a.y-b.y);
          const enemy=g.units.filter(v=>v.team===1&&v.hp>0&&!v.locked&&dist(v)<410).sort((a,b)=>dist(a)-dist(b))[0];
          const tower=g.towers.find(t=>t.team===1&&t.lane===1&&t.hp>0)||g.bases[1];
          const target=enemy||tower;
          const cover=g.units.some(v=>v.kind==='minion'&&v.team===0&&v.hp>0&&dist(v,tower)<=tower.range);
          let dir=[0,0];
          if(g.shrine.active&&!g.stats.captures&&g.time<60){
            if(dist(g.shrine)>120)dir=[g.shrine.x-p.x,g.shrine.y-p.y];
          }else if(!cover&&g.time<100&&dist(tower)<tower.range+80)dir=[-1,1];
          else if(dist(target)>p.range+target.r-3)dir=[target.x-p.x,target.y-p.y];
          const attacks=[];
          if(p.hp>0&&enemy&&['hero','minion'].includes(enemy.kind)){
            if(!p.cd[2]&&g.heroes.some(v=>v.team===1&&v.hp>0&&dist(v)<350))attacks.push(2);
            if(!p.cd[0])attacks.push(0);
            if(!p.cd[1])attacks.push(1);
          }
          if(p.hp>0&&p.hp<.6*p.maxHp&&!p.healCd)attacks.push(3);
          Object.assign(window.observe,{dir,attacks,won:g.winner,buy:!!document.querySelector('#quick button')});
        }
        return result;
      };
    });
  });
  const tick=count=>page.evaluate(count=>{window.simulate(count);return window.observe},count);
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  const input=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const ready=async()=>{await wait('#arena');await wait('#strike');return tick(2)};
  const first=async()=>{await tap('#start');await tap('#confirm');return ready()};
  const exit=async()=>{await tap('#pause');await tap('[data-action=leave]');await tap('[data-action=lobby]');await wait('#hall')};
  try{
    await page.goto(source);await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
    await scenario({page,locate,tap,point,wait,visible,text,tick,input,shot,metric,audit,ready,first,exit,row});
    assert.deepEqual(issues,[]);
    row.pass=true;
  }catch(err){
    row.pass=false;row.failed=err.message.slice(0,190);
    console.error(id,err.stack.slice(0,380));
    await shot('failure').catch(()=>{});
  }finally{
    console.log(JSON.stringify(row));
    fs.writeFileSync(path.join(dest,'checks.json'),JSON.stringify(checks,null,2));
    await page.context().close();
  }
}
const xy=u=>[u.x,u.y];
const scenarios=[
['first','9 岁儿童 · 初玩与误触',640,360,async({row,tap,metric,audit,shot,tick,first,point,page,text,input,visible,locate})=>{
  row.hallButtons=await audit('#hall');
  row.help=await metric('#hall [data-action=help]');
  row.skin=await metric('#skin');
  row.nameLabel=await metric('#roster button:first-child span');
  await shot('home');
  const start=await first();row.quickStart=2;
  row.firstPrompt=(await text('#arena')).split('\n').filter(t=>/移动|摇杆|拖动|推塔|破核/.test(t)).join(' ');
  if(!classic)assert.match(row.firstPrompt,/拖动|摇杆|移动/);
  row.pause=await metric('#pause');
  row.ability=await metric('[data-cast="0"] small');
  row.controls=await audit('#arena');
  await shot('spawn');
  const radar=await point('#mini');
  await page.touchscreen.tap(radar.x,radar.y);
  await page.touchscreen.tap(321,180);
  await tap('#strike');
  const idle=await tick(4);
  assert.deepEqual(xy(idle),xy(start));
  assert.ok(idle.action>start.action);
  const stick=await point('#joystick'),move={...stick,y:stick.y-45};
  await input('touchStart',stick);await input('touchMove',move);
  const active=await tick(4);assert.ok(active.y<idle.y-50);
  await input('touchEnd');const released=await tick(3);
  assert.deepEqual(xy(released),xy(active));
  await tap('#recall');await page.touchscreen.tap(radar.x,radar.y);await tick(3);
  assert.ok(await visible('#recall i'));
  await tap('#pause');const paused=await tick(3);
  assert.equal(paused.time,(await tick(14)).time);
  await shot('pause');
  if(classic)return;
  row.classicPause=await text('#dialog.pause .summary');
  assert.match(row.classicPause,/^5V5 · 云阙谷/);
  assert.ok([row.help,row.skin,row.pause].every(m=>Math.min(m[0],m[1])>=32));
  assert.ok(row.nameLabel[2]>=10&&row.ability[2]>=10);
  await page.reload();
  await tap('#journey');await audit('#travel');await shot('map');
  await tap('[data-chapter="3"]');await audit('#dialog');await shot('guide');
  assert.equal(await visible('#dialog [data-action=embark]'),false);
  await tap('#dialog .main');await tap('#honors');await audit('#dialog');await shot('honors');
  assert.equal(await locate('[data-wear]:disabled').count(),7);
  assert.match(await text('#dialog.honor p'),/最快用时仅计三场胜局/);
  await tap('#dialog .main');await tap('#embark');
  const seen=new Set();
  for(const role of ['战士','射手','坦克','法师','辅助','刺客']){
    await tap('[data-role="'+role+'"]');
    const opts=await locate('#paths [data-path]').evaluateAll(bs=>bs.map(b=>b.dataset.path));
    assert.equal(opts.length,2);
    for(const id of opts){
      await tap('[data-path="'+id+'"]');
      await audit('#draft');
      assert.equal(await locate('#paths [aria-pressed=true]').getAttribute('data-path'),id);
      const desc=await text('#paths p');assert.ok(desc&&!seen.has(desc));seen.add(desc);
    }
  }
  row.pathDescriptions=seen.size;await shot('paths');
  const back=locate('#draft [data-action=back]');
  row.expeditionBack=await back.getAttribute('aria-label');
  assert.equal(row.expeditionBack,'返回星图');
  await tap('#draft [data-action=back]');await tap('#travel [data-action=hall]');
  await tap('#start');assert.equal(await visible('#paths'),false);
  row.classicBack=await back.getAttribute('aria-label');
  assert.equal(row.classicBack,'返回大厅');
  await tap('#draft [data-action=back]');assert.ok(await visible('#hall'));
}],
['gallery','14 岁男生 · 英雄外观收藏',810,366,async({row,tap,shot,locate,text,page,audit})=>{
  const looks=new Set();
  for(let i=0;i<10;i++){
    await tap('[data-pick="'+i+'"]');
    for(let n=0;n<2;n++){
      if(n)await tap('#skin');
      const skin=await text('#skinName'),name=await text('#name');
      await page.waitForFunction(([skin,name])=>{
        const pic=document.querySelector('#panorama img:last-child');
        return pic?.alt===name+' · '+skin&&pic.complete&&pic.naturalWidth>0;
      },[skin,name],{polling:30});
      looks.add(name+skin);
    }
  }
  row.looks=looks.size;assert.equal(looks.size,20);
  await tap('#hall [data-action=audio]');await tap('#start');
  await tap('[data-role="法师"]');await tap('[data-hero="7"]');
  await tap('#draftSkin');const saved=await text('#draftSkin b');
  row.draftButtons=await audit('#draft');
  await shot('filter');
  await page.reload();
  assert.equal(await text('#skinName'),saved);
  assert.equal(await text('#name'),'澜歌');
  assert.equal(await locate('#hall [data-action=audio]').getAttribute('aria-pressed'),'false');
  row.restored=saved;
}],
['build','16 岁女生 · 职业搭配与合成',720,400,async({row,tap,shot,locate,text,tick,audit,ready})=>{
  await tap('#start');
  const choices=new Set();
  for(const role of ['战士','坦克','射手','刺客','辅助','法师']){
    await tap('[data-role="'+role+'"]');
    choices.add(await text('#draftGear button:first-child'));
    await audit('#draft');
  }
  row.roleItems=[...choices];assert.equal(choices.size,6);
  await tap('#draftGear button:first-child');assert.equal(await locate('.build-items .detail').count(),6);
  await tap('#dialog .main');await tap('#confirm');await ready();
  await tap('#coins');await tap('[data-tab="全部"]');row.products=await audit('#dialog');
  assert.equal(await locate('[data-item="14"]').count(),0);
  await tap('[data-item="9"]');const before=Number(await text('#balance'));
  await tap('#dialog [data-buy="9"]');assert.equal(Number(await text('#balance')),before-150);
  await tap('[data-item="16"]');
  assert.equal(await text('#dialog [data-buy] strong'),'1080');
  await shot('recipe');
  await tap('#dialog .main');
  const steps=[];
  for(const [id,cost] of [[7,110],[1,210],[20,370]]){
    for(let k=0;k<20&&Number(await text('#balance'))<cost;k++)await tick(30);
    await tap('#coins');await tap('[data-tab="移动"]');await tap('[data-item="'+id+'"]');
    const from=Number(await text('#balance'));await tap('#dialog [data-buy="'+id+'"]');
    steps.push(from-Number(await text('#balance')));
    assert.equal(await locate('.forge-bag button').count(),2);
    if(id===20)await shot('owned');
    await tap('#dialog .main');
  }
  row.shoes=steps;assert.deepEqual(steps,[110,210,370]);
}],
['duel','23 岁男玩家 · 双指作战与重开',960,430,async({row,tap,shot,tick,input,point,ready,visible,locate,text,page})=>{
  await tap('[data-mode="1"]');await tap('#opponent');await tap('[data-rival="9"]');
  await tap('#start');await tap('[data-hero="8"]');await tap('#confirm');await ready();
  const joy=await point('#joystick'),push={...joy,x:joy.x+46,y:joy.y-46},strike=await point('#strike',2);
  await input('touchStart',joy);await input('touchMove',push);
  await input('touchStart',push,strike);const u=await tick(36);
  assert.ok(u.action>1&&u.x>850);row.firstSwings=u.action;
  const a=await point('[data-cast="0"]',3);
  await input('touchStart',push,strike,a);await input('touchEnd',a);await tick(3);
  assert.ok(await visible('[data-cast="0"] i'));
  await shot('advance');
  await tick(18);await input('touchEnd');
  assert.equal(await locate('#arena .held').count(),0);
  for(let n=0;n<100 && !await visible('#overlay');n++){
    if(await visible('#quick button'))await tap('#quick button');
    if(n%2===0)await tap('#strike');
    if(n%3===0)await tap('[data-cast="1"]');
    if(n%4===0)await tap('[data-cast="0"]');
    if(n%8===0)await tap('[data-cast="2"]');
    if(n%12===0)await tap('#heal');
    await tick(23);
  }
  assert.ok(await visible('#dialog.result'));
  row.outcome=await text('#dialogTitle');row.time=await text('#timer');await shot('result');
  await tap('[data-action="again"]');
  assert.ok(await visible('#draft'));await tap('[data-hero="3"]');await tap('#confirm');
  const repeat=await ready();assert.ok(repeat.time<1&&repeat.hero===3);
  await page.reload();await tap('#hall [data-action=history]');
  row.records=await locate('#dialog .history').count();assert.equal(row.records,1);
}],
['tablet','24 岁女玩家 · 平板团战与旋转',1024,768,async({row,tap,shot,tick,first,page,audit,visible,locate,wait})=>{
  row.hallButtons=await audit('#hall');await shot('wide-hall');
  await first();await tick(5);await shot('spawn');await tap('#score');
  row.fighters=await locate('#dialog .history').count();assert.equal(row.fighters,10);
  row.overflow=await locate('#dialog .content').evaluate(el=>el.scrollWidth-el.clientWidth);
  assert.ok(row.overflow<2);await shot('teams');
  await tap('#dialog .main');await page.setViewportSize({width:768,height:1024});
  await wait('#rotate');await wait('#dialog.pause');
  const time=(await tick(4)).time;assert.equal(time,(await tick(12)).time);
  await page.setViewportSize({width:1024,height:768});
  await wait('#dialog.pause');await tap('#dialog .main');assert.ok((await tick(8)).time>time);
  assert.ok(!await visible('#overlay'));
}],
['return','37 岁通勤玩家 · 离线中断与回访',900,405,async({row,tap,visible,page,first,tick,shot,exit,point,input,audit,ready})=>{
  await first();await tick(7);await exit();
  await tap('#hall [data-action=history]');await shot('records');
  row.completed=await page.locator('#dialog .history').count();assert.equal(row.completed,0);
  await tap('#dialog .round');
  row.journey=await visible('#journey');
  if(!classic)assert.ok(row.journey,'expedition entrance missing');
  if(row.journey)await journey({row,tap,visible,page,tick,shot,point,input,audit,ready,exit});
}]
];
async function journey({row,tap,visible,page,tick,shot,point,input,audit,ready,exit}){
  await tap('#journey');assert.ok(await visible('#travel'));await shot('journey');
  row.routeButtons=await audit('#travel');
  await tap('#embark');assert.ok(await visible('#draft'));
  const paths=page.locator('#paths [data-path]:visible');row.paths=await paths.count();
  assert.equal(row.paths,2);
  await tap('[data-hero="8"]');await tap('#draftSkin');await audit('#draft');
  const pathId=await paths.last().getAttribute('data-path');
  await tap('#paths [data-path="'+pathId+'"]');await shot('paths');
  await tap('#confirm');const start=await ready();
  assert.equal(start.stage,1);assert.equal(start.hero,8);assert.equal(String(start.path),pathId);
  await shot('start');
  // The old centre-line route got stuck at the friendly tower. Drag from
  // the joystick at exactly 45° to test the obvious lane-following gesture.
  const joy=await point('#joystick');
  await input('touchStart',joy);await input('touchMove',{...joy,x:joy.x+50,y:joy.y-50});
  const u=await tick(46);await input('touchEnd');await shot('inside');
  row.distanceToStar=Math.round(Math.hypot(u.x-u.star.x,u.y-u.star.y));
  assert.ok(row.distanceToStar<=u.star.r,'Blocked before the star at '+row.distanceToStar);
  const strike=await point('#strike');
  await input('touchStart',strike);const captured=await tick(20);await input('touchEnd');
  row.personalCaptures=captured.captures;
  assert.ok(captured.captures>0,'Star was not captured after stopping');
  row.timeInside=Number(u.time.toFixed(2));row.captureCheckedAt=Number(captured.time.toFixed(2));
  await shot('claim');
  await page.reload();await tap('#journey');assert.ok(await visible('#travel'));await shot('resume');
  const snapshot=s=>[s.stage,s.mode,s.hero,s.skin,s.opponent,s.path,s.blessings,s.captures];
  const verify=s=>{assert.deepEqual(snapshot(s),snapshot(start));assert.ok(s.time<1)};
  await tap('[data-action=resetRun]');await tap('#dialog .round');await tap('#embark');
  verify(await ready());await tap('#pause');await audit('#dialog');await shot('pause');
  row.expeditionPause=await page.locator('#dialog.pause .summary').innerText();
  assert.match(row.expeditionPause,/^1V1 · 逐星远征/);
  await tap('[data-action=leave]');await tap('#dialog [data-action=map]');
  await tap('#travel [data-action=hall]');await tap('[data-mode="1"]');
  await tap('#start');assert.equal(await visible('#paths'),false);
  await tap('[data-hero="3"]');await tap('#confirm');
  const other=await ready();
  row.classic=[other.mode,other.hero,other.stage,other.path,other.star,other.blessings];
  assert.deepEqual(row.classic,[1,3,0,null,null,[]]);
  await tap('#pause');
  row.classicPause=await page.locator('#dialog.pause .summary').innerText();
  assert.match(row.classicPause,/^1V1 · 飞花台/);
  await shot('classic-pause');await tap('#dialog .main');
  await exit();await page.reload();await tap('#journey');await tap('#embark');
  const restored=await ready();verify(restored);
  row.restored=snapshot(restored);
  for(let n=0;n<24&&!await visible('#dialog.result');n++)await tick(100);
  assert.equal(await visible('#dialog.result'),true);
  await shot('defeat');await tap('[data-action=retry]');verify(await ready());
  await page.reload();await tap('#hall [data-action=history]');
  row.retryRecords=await page.locator('#dialog .history').count();assert.equal(row.retryRecords,1);
  await tap('#dialog .round');await tap('#journey');
  await tap('[data-action=resetRun]');await tap('[data-action=resetYes]');await page.reload();
  await tap('#journey');await tap('#embark');assert.ok(await visible('#draft'));
  if(process.env.BETA_FULL)await fullCampaign({row,tap,visible,page,tick,shot,point,input,audit,ready});
}
// Extra regression run for the reward and stage-completion screens. Uses
// touch alone with read-only targeting and real, random opponents and offers.
async function fullCampaign({row,tap,visible,page,tick,shot,point,input,audit,ready}){
  await tap('[data-hero="2"]');await tap('[data-path="thunder"]');
  await tap('#confirm');
  const clock=seconds=>[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
  row.fights=[];row.choices=[];row.stagePauses=[];
  for(let stage=1;stage<=3;stage++){
    // Intentionally sit out the first attempt to check that the best time
    // excludes an actual failed attempt in this same expedition.
    const limit=stage===1?5:4;
    for(let round=1;round<=limit;round++){
      await page.evaluate(()=>{window.playRoute=true});
      let u=await ready();assert.deepEqual([u.hero,u.stage,u.mode,u.path,u.blessings],[2,stage,stage===1?1:5,'thunder',row.choices]);
      if(round===1){
        await tap('#pause');
        const title=await page.locator('#dialog.pause .summary').innerText();
        row.stagePauses.push(title);
        assert.ok(title.startsWith((stage===1?'1V1':'5V5')+' · 逐星远征'));
        assert.equal((await tick(9)).time,u.time);
        await shot('stage'+stage+'-pause');await tap('#dialog .main');
      }
      const idle=stage===1&&round===1;
      if(idle){
        for(let i=0;u.won===null&&i<24;i++)u=await tick(100);
        assert.equal(u.won,1);
      }
      const joy=await point('#joystick'),strike=await point('#strike',2);
      const keys=await Promise.all(['[data-cast="0"]','[data-cast="1"]','[data-cast="2"]','#heal'].map(s=>point(s,3)));
      let prev,down=false;
      for(let i=0;u.won===null&&i<1000;i++){
        if(u.buy){
          if(down)await input('touchEnd');
          await tap('#quick button');down=false;
        }
        const [dx,dy]=u.dir,k=53/(Math.hypot(dx,dy)||1);
        const stick={id:1,x:Math.round(joy.x+k*dx),y:Math.round(joy.y+k*dy)};
        if(u.hp<=0){if(down)await input('touchEnd');down=false;u=await tick(6);continue}
        if(!down){
          await input('touchStart',joy);await input('touchStart',joy,strike);
          prev=joy;down=true;
        }
        if(prev.x!==stick.x||prev.y!==stick.y){
          await input('touchMove',stick,strike);prev=stick;
        }
        for(const j of u.attacks){
          await input('touchStart',prev,strike,keys[j]);await input('touchEnd',keys[j]);
        }
        u=await tick(3);
        if(i===29&&round===1)await shot('stage'+stage);
      }
      if(down)await input('touchEnd');
      const fight={stage,round,idle,win:u.won===0,time:Math.floor(u.time),kills:u.hits,deaths:u.deaths,captures:u.captures};
      row.fights.push(fight);console.log(JSON.stringify(fight));
      assert.ok(await visible('#dialog.result'));await audit('#dialog');
      assert.equal(await page.locator('#timer').innerText(),clock(fight.time));
      assert.ok((await page.locator('#dialog.result .summary').last().innerText()).includes(clock(fight.time)));
      await shot('stage'+stage+(fight.win?'-result':'-loss'+round));
      if(fight.win)break;
      assert.ok(round<limit,'Repeated defeat in stage '+stage);await tap('[data-action=retry]');
    }
    if(stage===3)break;
    await tap('[data-action=reward]');
    const offers=()=>page.locator('[data-boon]').evaluateAll(bs=>bs.map(b=>b.dataset.boon));
    const pool=await offers();assert.equal(new Set(pool).size,3);
    assert.ok(await page.locator('[data-action=acceptBoon]').isDisabled());
    await tap('[data-boon="'+pool[0]+'"]');await page.reload();
    await tap('#journey');await tap('#embark');assert.deepEqual(await offers(),pool);
    const choice=['moon','banner','coin','sun','jade','wings'].find(k=>pool.includes(k));
    await tap('[data-boon="'+choice+'"]');await audit('#dialog');await shot('boon'+stage);
    await tap('[data-action=acceptBoon]');row.choices.push(choice);
    await page.reload();await tap('#journey');await audit('#travel');await shot('stage'+(stage+1)+'-map');
    await tap('#embark');
  }
  const wins=row.fights.filter(f=>f.win);
  assert.equal(wins.length,3);
  row.expectedTime=clock(wins.reduce((sum,f)=>sum+f.time,0));
  row.endSummary=await page.locator('#dialog.result .summary').first().innerText();
  assert.match(row.endSummary,/三关胜局用时/);
  assert.ok(row.endSummary.includes(row.expectedTime));
  await tap('[data-action=medals]');
  assert.match(await page.locator('#dialog.honor p').innerText(),/最快用时仅计三场胜局/);
  const mage=page.locator('[data-wear="法师"]');
  assert.equal(await mage.getAttribute('aria-pressed'),'true');
  await tap('[data-wear="法师"]');
  assert.equal(await mage.getAttribute('aria-pressed'),'false');
  await tap('[data-wear="法师"]');await shot('medals');
  row.starbook=await page.locator('#dialog .summary').innerText();
  assert.ok(row.starbook.endsWith(row.expectedTime));
  await page.reload();await tap('#journey');await tap('#honors');
  assert.equal(await page.locator('[data-wear="法师"]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#dialog .summary').innerText(),row.starbook);
  await tap('#dialog .main');await tap('#travel [data-action=hall]');
  await tap('#hall [data-action=history]');await shot('route-records');
  assert.equal(await page.locator('#dialog .history').count(),Math.min(row.fights.length+1,12));
  row.historyWins=await page.locator('#dialog .history:has(.positive) span:last-of-type').allInnerTexts();
  assert.deepEqual(row.historyWins,wins.map(f=>clock(f.time)).reverse());
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const runList=scenarios.filter(s=>!process.env.BETA_ONLY||process.env.BETA_ONLY===s[0]);
    assert.ok(runList.length,'Unknown BETA_ONLY scenario');
    for(const s of runList)await session(browser,s);
  }finally{await browser.close()}
  if(checks.some(r=>!r.pass))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
