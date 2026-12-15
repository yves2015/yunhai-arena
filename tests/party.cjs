// Independent browser contexts, real HTTP/TCP on loopback only. No stubs,
// game-state writes or clock acceleration. Only observe completed draws.
'use strict';
const {chromium}=require('playwright');
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const out=path.join(__dirname,'../test-results/party');
fs.mkdirSync(out,{recursive:true});
const summary={loopback:true,checks:[],screens:{},errors:[]};
function note(step,details={}){
  summary.checks.push({step,...details});
  console.log(step,JSON.stringify(details));
}
const all=(group,fn)=>Promise.all(group.map(fn));
const at=(attribute,value)=>'[data-'+attribute+'="'+value+'"]';
const number=s=>s.replace(/\s/g,'');
const roomCode='#partyCode b';
const dismissedHint='房间已解散，请重新建房或加入';
async function player(browser,url,name,width,height,desktop=false){
  const page=await browser.newPage({viewport:{width,height},isMobile:!desktop,hasTouch:!desktop,reducedMotion:'reduce'});
  page.setDefaultTimeout(7000);
  const cdp=await page.context().newCDPSession(page);
  const send=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  page.on('pageerror',e=>summary.errors.push(name+' '+e.message));
  page.on('console',m=>{if(m.type()==='error')summary.errors.push(name+' '+m.text().replaceAll(url,'/').slice(0,180))});
  page.on('response',r=>{if(r.status()>=400)summary.errors.push(name+' HTTP '+r.status())});
  await page.route('**/*',route=>{
    if(route.request().url().startsWith(url))return route.continue();
    summary.errors.push(name+' unexpected request');
    return route.abort();
  });
  await page.goto(url);
  await page.evaluate(async()=>{
    await document.fonts.ready;
    const draw=Scene.prototype.draw;
    Scene.prototype.draw=function(game,...args){
      const result=draw.call(this,game,...args);
      const states={};
      for(const h of game.heroes)states[h.seat]={team:h.team,hero:h.hero,skin:h.skin,human:h.human,
        x:h.x,y:h.y,items:h.items.slice(),cd:h.cd.slice(),gold:h.gold,action:h.action?.seq||0};
      window.snapshot={seconds:game.time,seat:game.player.seat,mode:game.mode,online:!!game.online,states};
      return result;
    };
  });
  const el=s=>page.locator(s);
  const wait=s=>el(s).waitFor({state:'visible'});
  const text=s=>el(s).innerText();
  const tap=async s=>{if(desktop)await el(s).click();else await el(s).tap()};
  const until=(fn,arg)=>page.waitForFunction(fn,arg,{polling:35});
  const state=()=>page.evaluate(()=>window.snapshot);
  const shot=async id=>{
    await page.evaluate(async()=>Promise.all([...document.images].filter(i=>i.offsetWidth&&i.src).map(i=>i.decode())));
    await page.screenshot({path:path.join(out,id+'.jpg'),quality:94});
  };
  const audit=async(id,root='#party')=>{
    const data=await el(root).evaluate(screen=>{
      const blocked=[],clipped=[],overlap=[],buttons=[],brokenLabels=[];
      for(const b of screen.querySelectorAll('button')){
        if(!b.offsetHeight)continue;
        const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
        const label=b.id||b.getAttribute('aria-label')||b.textContent.trim();
        if(!b.disabled&&!b.contains(document.elementFromPoint(x,y)))blocked.push(label);
        if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)clipped.push(label);
        if(b.matches('#party .gold')){
          const line=b.querySelector('b'),rect=line.getBoundingClientRect();
          if(rect.left<r.left+r.width*.05||rect.right>r.right-r.width*.05||
             rect.height>parseFloat(getComputedStyle(line).fontSize)*1.45)brokenLabels.push(label);
        }
        for(const {box,other} of buttons){
          const dx=Math.min(box.right,r.right)-Math.max(box.left,r.left);
          const dy=Math.min(box.bottom,r.bottom)-Math.max(box.top,r.top);
          if(dx>2&&dy>2)overlap.push([other,label]);
        }
        buttons.push({box:r,other:label});
      }
      const height=selector=>screen.querySelector(selector)?.offsetHeight;
      return {size:[innerWidth,innerHeight],buttons:buttons.length,blocked,clipped,overlap,brokenLabels,
        keypadHeight:height('[data-digit="1"]'),skinHeight:height('#partySkin'),readyHeight:height('#battleReady')};
    });
    summary.screens[id]=data;
    assert.deepEqual(data.blocked,[],id+' blocked controls');
    assert.deepEqual(data.clipped,[],id+' clipped controls');
    assert.deepEqual(data.overlap,[],id+' overlapping controls');
    assert.deepEqual(data.brokenLabels,[],id+' action label wraps or clips');
  };
  const home=async()=>{
    await tap('#wifi');await wait('#createRoom');
    assert.ok(await el('#joinRoom').isDisabled());
  };
  const open=async mode=>{
    await tap(at('party-mode',mode));await tap('#createRoom');await wait(roomCode);
    const code=number(await text(roomCode));assert.match(code,/^\d{9}$/);
    assert.ok(await el('#battleReady').isDisabled());
    return code;
  };
  const join=async(code,keyboard=false)=>{
    await wait('#roomInput');
    if(keyboard){
      await page.keyboard.press('Delete');await page.keyboard.type(code);await page.keyboard.press('Enter');
    }else{
      await tap(at('digit','清空'));
      for(const digit of code)await tap(at('digit',digit));
      assert.equal(number(await text('#roomInput')),code);
      await tap('#joinRoom');
    }
  };
  const joined=async(code,seat)=>{
    await wait(at('seat',seat)+'.mine');
    assert.equal(number(await text(roomCode)),code);
  };
  const ready=async()=>{
    await tap('#battleReady');
    await wait('.mine span.set');
  };
  const pick=async n=>{
    await tap(at('room-hero',n));await wait(at('room-hero',n)+'[aria-pressed=true]');
    const before=await text('#partySkin');await tap('#partySkin');
    await until(v=>document.getElementById('partySkin')?.innerText!==v,before);
    return (await text('#partySkin')).trim();
  };
  const battle=async(mode,seat,humans)=>{
    await wait('#arena');
    await until(x=>window.snapshot?.online&&snapshot.mode===x&&snapshot.seconds>.18,mode);
    const s=await state();assert.equal(s.seat,seat);
    assert.equal(await el('#arena').getAttribute('data-camp'),String(seat%2));
    const marker=await page.evaluate(red=>getComputedStyle(document.getElementById(red?'red':'blue'),red?'::after':'::before').content,seat%2);
    assert.match(marker,/我方/);
    assert.equal(Object.keys(s.states).length,2*mode);
    assert.equal(Object.values(s.states).filter(u=>u.human).length,humans);
    return s;
  };
  const move=async(sign)=>{
    const box=await el('#joystick').boundingBox();
    const x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height/2);
    await send('touchStart',[{id:1,x,y}]);
    await send('touchMove',[{id:1,x:x+sign*42,y:y-sign*42}]);
  };
  const release=()=>send('touchEnd');
  const leave=async(host,shotID)=>{
    await tap('#pause');assert.match(await text('#dialog'),/战斗仍在继续/);
    await tap('#dialog [data-action=leave]');
    assert.match(await text('#dialog'),host?/所有人/:/电脑/);
    await shot(shotID);
    await tap('#dialog [data-action=wifiQuit]');await wait('#hall');
  };
  return {name,page,el,wait,until,text,tap,shot,audit,state,home,open,join,joined,ready,pick,battle,move,release,leave};
}
async function duel(h,g,x){
  await all([h,g,x],p=>p.home());
  for(const p of [h,g,x]){
    await p.shot('join-'+p.name);await p.audit('join-'+p.name);
  }
  const code=await h.open(1);
  await g.tap(at('digit','1'));await g.tap(at('digit','退格'));
  assert.match(await g.text('#roomInput'),/输入九位/);
  await g.join(code.slice(0,-1)+(Number(code[8])+1)%10);
  await g.wait('#wifiTip:has-text("有误")');await g.shot('wrong-code');
  assert.equal(await h.el('.occupied').count(),1);
  note('拒绝错误房号且保留房主',{hint:await g.text('#wifiTip')});
  await g.join(code);await g.joined(code,1);await h.wait('[data-seat="1"].occupied');
  await x.join(code,true);await x.wait('#wifiTip:has-text("已满")');
  note('1V1 满员后第三人无法加入',{hint:await x.text('#wifiTip')});
  await h.pick(2);await g.pick(8);
  await g.ready();await h.wait('#battleReady:enabled');
  await g.tap('#battleReady');await h.wait('#battleReady:disabled');
  await g.ready();await h.wait('#battleReady:enabled');
  await h.shot('duel-room');await h.audit('duel-room');
  await h.tap('#battleReady');
  const start=await all([h,g],(p,i)=>p.battle(1,i,2));
  for(const s of start)assert.deepEqual(Object.values(s.states).map(p=>[p.hero,p.skin]),[[2,1],[8,1]]);
  await all([h,g],p=>p.shot('duel-'+p.name));
  note('取消准备后不能开战，双方选人换肤同步',{seats:[[2,1],[8,1]]});
  // Only blue moves. The red client sees blue move while its own hero stays put.
  await h.move(1);
  await g.until(x=>snapshot.states[0].x>x+55,start[0].states[0].x);await h.release();
  const first=await g.state();
  assert.equal(first.states[1].x,start[1].states[1].x);
  await g.move(-1);
  await h.until(x=>snapshot.states[1].x<x-55,first.states[1].x);await g.release();
  await all([h,g],p=>p.tap('#strike'));
  await all([h,g],p=>p.until(()=>snapshot.states[0].action>0&&snapshot.states[1].action>0));
  await all([h,g],p=>p.tap('[data-cast="0"]'));
  await all([h,g],p=>p.until(()=>snapshot.states[0].cd[0]>0&&snapshot.states[1].cd[0]>0));
  const moved=await h.state();
  note('双向移动、普攻动作、两端一技能冷却均同步',{displacementX:[0,1].map(i=>Math.round(moved.states[i].x-start[i].states[i].x))});
  await h.tap('#coins');await h.tap('[data-tab="全部"]');await h.tap('[data-item="9"]');
  const before=await h.state();
  await h.tap('#dialog [data-buy="9"]');await h.wait('.forge-bag [data-view="9"]');
  await g.until(()=>snapshot.states[0].items.includes(9));
  await g.tap('#coins');await g.tap('[data-tab="移动"]');await g.tap('[data-item="7"]');
  await g.tap('#dialog [data-buy="7"]');await g.wait('.forge-bag [data-view="7"]');
  const bothOpen=(await h.state()).seconds;
  await all([h,g],p=>p.until(t=>snapshot.seconds>t+1.15&&snapshot.states[1].items.includes(7),bothOpen));
  const [end,red]=await all([h,g],p=>p.state());
  for(const s of [end,red])assert.deepEqual([s.states[0].items,s.states[1].items],[[9],[7]]);
  assert.ok(before.states[0].gold>end.states[0].gold&&before.states[1].gold>end.states[1].gold);
  await h.shot('duel-shop');
  note('双方商店打开仍推进，装备归属正确',{seconds:+(end.seconds-bothOpen).toFixed(2),items:[[9],[7]]});
  await all([h,g],p=>p.tap('#dialog .main'));
  await g.tap('#score');assert.match(await g.text('#dialog .team1 .tabline'),/我方/);
  await g.shot('red-score');await g.tap('#dialog .main');
  await g.leave(false,'guest-leave');
  await h.until(()=>!snapshot.states[1].human);
  const left=await h.state();await h.shot('duel-bot');
  await h.until(s=>snapshot.seconds>s.seconds+.6&&Math.abs(snapshot.states[1].x-s.states[1].x)>15,left);
  await h.leave(true,'host-leave');
  note('客人退出由电脑接管并继续移动');
  await x.tap('[data-action=wifiBack]');
}
async function teams(h,g,x){
  await all([h,g,x],p=>p.home());
  const code=await h.open(5);
  await g.join(code);await g.joined(code,1);
  await x.join(code,true);await x.joined(code,2);
  await h.pick(8);await g.wait('[data-room-hero="8"]:disabled');
  await g.pick(7);await x.pick(5);
  await g.ready();await x.ready();await h.wait('#battleReady:enabled');
  await g.tap('[data-seat="4"]');await g.joined(code,4);
  await h.wait('#battleReady:disabled');await g.shot('team-ally');
  await x.tap('[data-seat="3"]');await x.joined(code,3);
  await x.ready();await h.wait('#battleReady:disabled');
  await g.ready();await h.wait('#battleReady:enabled');
  await g.tap('[data-action=wifiBack]');await g.tap('#dialog .smallbtn[data-action=close]');
  await all([h,g,x],async p=>{await p.shot('team-room-'+p.name);await p.audit('team-room-'+p.name)});
  note('5V5 禁止重复英雄，换队撤销准备，取消退出留在房间');
  await h.tap('#battleReady');
  const group=[h,g,x],seats=[0,4,3];
  const states=await all(group,(p,i)=>p.battle(5,seats[i],3));
  for(const s of states){
    assert.equal(new Set(Object.values(s.states).map(u=>u.hero)).size,10);
    assert.deepEqual(seats.map(id=>[s.states[id].hero,s.states[id].team,s.states[id].skin]),[[8,0,1],[7,0,1],[5,1,1]]);
  }
  await x.shot('team-red');await h.shot('team-blue');
  await g.leave(false,'team-guest-leave');
  await all([h,x],p=>p.until(()=>!snapshot.states[4].human));
  await x.tap('#score');await x.wait('#dialog.score');assert.equal(await x.el('.history').count(),10);
  await x.shot('team-score');await x.tap('#dialog .main');
  note('三人联机，七名电脑补位，一人退出后两端均见接管',{localSeats:seats});
  await h.leave(true,'team-end');await x.wait('#wifiTip');await x.shot('room-closed');
  assert.equal(await x.text('#wifiTip'),dismissedHint);
  note('房主离开，剩余客人返回联机页面',{hint:await x.text('#wifiTip')});
  await x.tap('[data-action=wifiBack]');
  for(const p of group){
    await p.tap('#hall [data-action=history]');assert.equal(await p.el('#dialog .history').count(),0);
    await p.tap('#dialog .round');
  }
  await x.tap('#start');await x.tap('#confirm');await x.wait('#arena');
  await x.until(()=>!snapshot.online&&snapshot.seconds>.1);
  assert.equal(await x.el('#arena').getAttribute('data-camp'),null);
  await x.tap('#pause');const frozen=(await x.state()).seconds;
  await x.page.waitForTimeout(350);assert.equal((await x.state()).seconds,frozen);
  note('未完成场次不计战绩，退房可重开离线局且暂停有效');
}
async function desktopRoom(h,g){
  await all([h,g],async p=>{
    await p.home();await p.shot('join-'+p.name);await p.audit('join-'+p.name);
  });
  const code=await h.open(5);
  await g.join(code,true);await g.joined(code,1);await g.ready();await h.wait('#battleReady:enabled');
  await all([h,g],async p=>{
    await p.shot('team-room-'+p.name);await p.audit('team-room-'+p.name);
  });
  await g.page.keyboard.press('Escape');await g.tap('#dialog [data-action=wifiQuit]');
  await h.wait('#battleReady:disabled');await g.home();
  await g.join(code,true);await g.joined(code,1);
  await h.tap('[data-action=wifiBack]');await h.tap('#dialog [data-action=wifiQuit]');
  await g.wait('#wifiTip');await g.shot('desktop-dismissed');
  const dismissed=await g.text('#wifiTip');
  assert.equal(dismissed,dismissedHint);
  await h.home();
  const reopened=await h.open(1);await g.join(reopened,true);await g.joined(reopened,1);
  await h.page.close({runBeforeUnload:false});
  await g.wait('#wifiTip');await g.shot('desktop-interrupted');
  const interrupted=await g.text('#wifiTip');
  assert.match(interrupted,/连接中断/);
  note('桌面鼠标键盘建房、退出重进、解散与关闭房主页面',{dismissed,interrupted});
}
(async()=>{
  const srv=await require('../tools/lan-desktop.cjs').start({testLoopback:true});
  const pages=[];
  let browser;
  try{
    assert.equal(new URL(srv.url).hostname,'127.0.0.1');
    browser=await chromium.launch({channel:'chrome'});
    const add=async shape=>{
      const p=await player(browser,srv.url,...shape);pages.push(p);
      await p.shot('hall-'+p.name);await p.audit('hall-'+p.name,'#hall');
      return p;
    };
    for(const shape of [['host640',640,360],['guest900',900,405],['guest568',568,320]])await add(shape);
    await duel(...pages);
    await teams(...pages);
    const desk=await add(['desktop1440',1440,900,true]),tablet=await add(['tablet1024',1024,768]);
    await desktopRoom(desk,tablet);
    assert.deepEqual(summary.errors,[]);summary.pass=true;
  }catch(e){
    summary.pass=false;summary.failure=e.message.replaceAll(srv.url,'/').slice(0,600);
    await all(pages,p=>p.shot('failure-'+p.name).catch(()=>{}));
    throw e;
  }finally{
    fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify(summary,null,2));
    try{await browser?.close()}finally{await srv.close()}
  }
})().catch(e=>{console.error(e);process.exitCode=1});
