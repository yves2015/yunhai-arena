'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const net=require('node:net');
const {once}=require('node:events');
const {chromium}=require('playwright');
const {start,sameNetwork}=require('../tools/lan-desktop.cjs');

test('desktop Wi-Fi validation only accepts other unicast hosts on the private subnet',()=>{
  const iface={address:'192.168.20.9',netmask:'255.255.254.0'};
  assert.equal(sameNetwork(iface,'192.168.21.53'),true);
  for(const ip of ['192.168.20.9','192.168.20.0','192.168.21.255','192.168.22.1','192.168.021.02',
    '127.0.0.1','0.0.0.0','10.0.0.1','255.255.255.255','::1','localhost','192.168.20.1:80',null,{}])
    assert.equal(sameNetwork(iface,ip),false);
  assert.equal(sameNetwork({...iface,address:'172.32.1.5'},'172.32.1.6'),false);
});

test('desktop HTTP is local, capability-scoped, same-origin and static game files only',async t=>{
  const srv=await start({testLoopback:true});
  t.after(()=>srv.close());
  const {origin,hostname}=new URL(srv.url);
  assert.equal(hostname,'127.0.0.1');
  const index=await fetch(srv.url);
  const src=await index.text();
  assert.ok(src.indexOf('lan-bridge.js')>0&&src.indexOf('lan-bridge.js')<src.indexOf('engine.js'));
  assert.match(index.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  assert.equal((await fetch(origin+'/')).status,403);
  assert.equal((await fetch(srv.url+'..%2ftools%2flan-desktop.cjs')).status,404);
  assert.equal((await fetch(srv.url+'lan-desktop.cjs')).status,404);
  assert.equal((await fetch(srv.url,{headers:{origin:'https://example.invalid'}})).status,403);
  const stream=srv.url+'stream/'+'a'.repeat(32);
  const opts={method:'POST',body:'["open"]',headers:{'Content-Type':'application/json'}};
  assert.equal((await fetch(stream,opts)).status,403);
  assert.equal((await fetch(stream,{...opts,headers:{...opts.headers,origin:'https://example.invalid'}})).status,403);
  assert.equal(srv.tcpPort,0);
});

async function setup(t) {
  const srv=await start({testLoopback:true});
  const browser=await chromium.launch({channel:'chrome'});
  t.after(async()=>{await browser.close();await srv.close()});
  async function page(){
    const p=await browser.newPage();
    p.setDefaultTimeout(4000);
    await p.goto(srv.url);
    await p.evaluate(()=>{window.calls=[];window.lanEvent=(...args)=>calls.push(args)});
    return {
      run:fn=>p.evaluate(fn),
      next:async()=>{
        await p.waitForFunction(()=>calls.length>0);
        return p.evaluate(()=>calls.shift());
      }
    };
  }
  const host=await page();
  await host.run(()=>YunhaiLAN.open());
  assert.deepEqual(await host.next(),['host',0,'127.0.0.1']);
  return {host,page,srv};
}

test('desktop stream preserves ordered TCP frames, rejects overlong input and releases stale peers',async t=>{
  const {host,srv}=await setup(t);
  const raw=net.connect(srv.tcpPort,'127.0.0.1');
  t.after(()=>raw.destroy());
  await once(raw,'connect');
  assert.deepEqual(await host.next(),['peer',1,'']);
  raw.write('["hi"');
  await new Promise(resolve=>setTimeout(resolve,30));
  raw.write(']\n[1]\n[2]\n');
  for(const msg of ['["hi"]','[1]','[2]'])assert.deepEqual(await host.next(),['message',1,msg]);
  const max=JSON.stringify('x'.repeat(16382));
  raw.write(max+'\n');
  assert.deepEqual(await host.next(),['message',1,max]);
  raw.write('x'.repeat(16385));
  assert.deepEqual(await host.next(),['left',1,'']);
  await host.run(()=>{YunhaiLAN.close();YunhaiLAN.open()});
  assert.deepEqual(await host.next(),['host',0,'127.0.0.1']);
});

test('desktop tabs join by suffix or IP, can drop one peer and deliver a final message on close',async t=>{
  const {host,page}=await setup(t);
  const [a,b]=await Promise.all([page(),page()]);
  await a.run(()=>YunhaiLAN.join('~1.1'));
  assert.equal((await a.next())[0],'error');
  await a.run(()=>YunhaiLAN.join('~0.1'));
  assert.deepEqual(await a.next(),['peer',0,'']);
  assert.deepEqual(await host.next(),['peer',1,'']);
  await b.run(()=>YunhaiLAN.join('127.0.0.1'));
  assert.deepEqual(await b.next(),['peer',0,'']);
  assert.deepEqual(await host.next(),['peer',2,'']);
  await a.run(()=>{
    YunhaiLAN.send(0,'[1]\n[2]');
    YunhaiLAN.send(0,' '.repeat(16385));
    for(let n=0;n<64;n++)YunhaiLAN.send(0,JSON.stringify([n]));
  });
  for(let n=0;n<64;n++)assert.deepEqual(await host.next(),['message',1,JSON.stringify([n])]);
  await host.run(()=>{YunhaiLAN.send(1,'["full"]');YunhaiLAN.drop(1)});
  assert.deepEqual(await a.next(),['message',0,'["full"]']);
  assert.deepEqual(await a.next(),['left',0,'']);
  await b.run(()=>YunhaiLAN.send(0,'["ready"]'));
  assert.deepEqual(await host.next(),['message',2,'["ready"]']);
  await host.run(()=>{YunhaiLAN.send(2,'["end"]');YunhaiLAN.close()});
  assert.deepEqual(await b.next(),['message',0,'["end"]']);
  assert.deepEqual(await b.next(),['left',0,'']);
});

test('ten independent Chrome contexts agree on a 5v5 room before and after a bot takes over',async t=>{
  const srv=await start({testLoopback:true});
  const browser=await chromium.launch({channel:'chrome'});
  t.after(async()=>{await browser.close();await srv.close()});
  const errors=[];
  // Isolate the actual bridge, room and engine. No rendering or scripted
  // outcome, and no LAN listener: all ten use the ephemeral test TCP port.
  async function participant(){
    const p=await browser.newPage();
    p.setDefaultTimeout(12000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.route(srv.url,r=>r.fulfill({contentType:'text/html',body:
      '<script src="lan-bridge.js"></script><script src="engine.js"></script><script src="lan.js"></script>'}));
    await p.goto(srv.url);
    await p.evaluate(()=>{
      window.until=180;
      window.room=new WifiRoom.Room(YunhaiLAN,(type,data)=>{
        if(type==='load')room.loaded(Engine.create(data));
        if(type==='go') {
          const dir=room.seat%2===0?1:-1;
          room.input('move',dir*.707,-dir*.707);
          room.input('attack',true);
          room.input('buy',room.battle.recommend());
          setInterval(()=>{if(room.ticks<until)room.frame(1)},16);
        }
        if(type==='end')throw new Error(data);
      });
      window.lanEvent=(...args)=>room.receive(...args);
    });
    return p;
  }
  const pages=await Promise.all(Array.from({length:10},participant));
  const host=pages[0];
  await host.evaluate(()=>room.connect(5,0,1));
  await host.waitForFunction(()=>room.state==='room');
  const code=await host.evaluate(()=>room.code);
  await Promise.all(pages.slice(1).map((p,i)=>p.evaluate(([n,c])=>room.connect(5,n,n%2,c),[i+1,code])));
  await Promise.all(pages.map(p=>p.waitForFunction(()=>room.members.length===10)));
  await Promise.all(pages.slice(1).map(p=>p.evaluate(()=>room.request('ready',true))));
  await host.waitForFunction(()=>room.canStart);
  await host.evaluate(()=>room.start());
  async function synced(tick) {
    await Promise.all(pages.map(p=>p.waitForFunction(n=>room.ticks===n,tick)));
    const snapshots=await Promise.all(pages.map(p=>p.evaluate(()=>({
      hash:WifiRoom.digest(room.battle),
      humans:room.battle.heroes.filter(h=>h.human).length
    }))));
    assert.equal(new Set(snapshots.map(s=>s.hash)).size,1);
    assert.ok(snapshots.every(s=>s.humans===pages.length));
    assert.deepEqual(errors,[]);
  }
  await synced(180);
  await pages.pop().close();
  await host.waitForFunction(()=>room.members.length===9);
  await Promise.all(pages.map(p=>p.evaluate(()=>{room.input('cast',0);window.until=300})));
  await synced(300);
});
