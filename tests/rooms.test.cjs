'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../entry/src/main/resources/rawfile/game/engine.js');
require('../entry/src/main/resources/rawfile/game/lan.js');
const {Room,destination,digest,validCommand}=globalThis.WifiRoom;
function connection(t){
  // Deliver on demand so two final frames arriving in the same TCP read
  // can be tested separately from the browser rendering clock.
  const pending=[];
  const events=[[],[]],rooms=[0,1].map(i=>new Room({
    open(){pending.push(()=>rooms[0].receive('host',0,'192.168.3.41'))},
    join(addr){
      assert.equal(addr,'~3.41');
      pending.push(()=>rooms[0].receive('peer',23),()=>rooms[1].receive('peer',0));
    },
    send(id,wire){
      assert.equal(id,i===0?23:0);
      assert.ok(wire.length<=16384&&!/[^\x20-\x7e]/.test(wire));
      pending.push(()=>rooms[1-i].receive('message',i===0?0:23,wire));
    },
    close(){},drop(){}
  },(event,data)=>{
    events[i].push([event,data]);
    if(event==='load')rooms[i].loaded(Engine.create(data));
  }));
  t.after(()=>rooms.forEach(room=>room.stop()));
  const [host,guest]=rooms;
  const flush=()=>{while(pending.length)pending.shift()()};
  host.connect(5,0,1);flush();
  assert.equal(host.code.slice(0,5),'00809');
  guest.connect(1,0,0,host.code);flush();
  return {host,guest,events,flush,start(){
    guest.request('ready',true);flush();host.start();flush();
    assert.equal(host.state,'playing');assert.equal(guest.state,'playing');
  }};
}
test('room numbers require nine digits and a valid pair of network octets',()=>{
  assert.equal(destination('000889999'),'~0.88');
  assert.equal(destination('655350000'),'~255.255');
  for(const input of ['655360000','00000123','123a45678',0,'http://example.com','900000000'])assert.equal(destination(input),'');
});
test('5v5 resolves conflicting picks, requires consent and releases readiness after an edit',t=>{
  const {host,guest,flush,start}=connection(t);
  assert.equal(guest.mode,5);
  assert.notEqual(guest.me.hero,host.me.hero);
  guest.request('pick',0,1);flush();
  assert.notEqual(guest.me.hero,host.me.hero);
  guest.request('ready',true);flush();
  assert.ok(host.canStart);
  guest.request('swap',2);flush();
  assert.equal(guest.seat,2);assert.ok(!host.canStart);
  host.start();assert.equal(host.state,'room');
  guest.request('pick',7,1);flush();
  start();
  assert.equal(guest.battle.player.hero,7);
  assert.equal(guest.battle.player.skin,1);
  assert.equal(guest.battle.player.team,0);
  assert.equal(guest.battle.heroes.length,10);
});
test('only approved player commands reach the host and a missing step stops the session',t=>{
  const {host,guest,start,events,flush}=connection(t);start();
  for(const command of [['bot'],['move',NaN,1],['cast',3],['move',-10,10],['__proto__'],['buy',-1],['attack',1]])assert.equal(validCommand(command),false);
  host.receive('message',23,JSON.stringify(['input',[['bot'],['attack',1],['move',30,90]]]));
  assert.equal(host.buffer.size,0);
  guest.input('move',-.7,.7);guest.frame(0);flush();
  host.frame(5);flush();guest.frame(0);
  assert.equal(digest(host.battle),digest(guest.battle));
  guest.receive('message',0,JSON.stringify(['f',40,3,[],null,null]));
  assert.equal(guest.state,'idle');assert.match(events[1].at(-1)[1],/不同步/);
});
test('disconnect during loading cancels the ready barrier, never starting with an absent player',t=>{
  const {host,guest,flush}=connection(t);
  guest.request('ready',true);flush();
  host.start();host.lost(23);
  assert.equal(host.state,'room');assert.equal(host.members.length,1);
  assert.ok(!host.canStart);
  assert.equal(host.battle,null);
});
test('the last authoritative batch survives a coalesced roster update and immediate dismissal',async t=>{
  const {host,guest,start,events,flush}=connection(t);start();
  const results=[host.battle,guest.battle];
  // Emulate an end-of-game step, keeping the actual transport sequencing.
  for(const g of results)g.step=()=>{g.winner=1};
  host.frame(3);
  host.broadcast(['reject','closed']);flush();
  guest.receive('left',0);
  assert.equal(guest.state,'playing');
  guest.frame(0);
  assert.equal(guest.state,'room');
  assert.equal(results[1].winner,1);
  assert.equal(guest.me.ready,false);
  await Promise.resolve();
  assert.equal(guest.state,'idle');assert.match(events[1].at(-1)[1],/房间已解散/);
});
