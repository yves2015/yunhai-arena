'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
require('../entry/src/main/resources/rawfile/game/engine.js');
const {create,heroes}=globalThis.Engine;
const member=(seat,hero,skin=0)=>({seat,hero,skin});
const at=(g,seat)=>g.heroes.find(u=>u.seat===seat);
const mirrored=[member(0,0),member(1,0,1)];
const tick=1/60;

// Compare physical state without local effects, names, camera or personal totals.
function state(g) {
  const units=g.units.map(({name,target,credits,avoid,...u})=>({
    ...u,target:target?.id,avoid:avoid?.id,
    credits:credits && [...credits].map(([v,time])=>[v.id,time])
  }));
  return {time:g.time,winner:g.winner,score:g.score,units};
}
function peers(mode,players) {
  const left=create({mode,players,localSeat:players[0].seat});
  const right=create({mode,players:[...players].reverse(),localSeat:players[1].seat});
  const send=(...args)=>{
    const result=left.command(...args);
    assert.equal(right.command(...JSON.parse(JSON.stringify(args))),result);
    return result;
  };
  const advance=frames=>{
    for(let i=0;i<frames;i++) {
      left.step(tick);
      right.step(tick);
    }
    // Event consumption must not affect simulation.
    left.events.length=0;
  };
  const check=()=>assert.deepEqual(state(left),state(right));
  check();
  return {left,right,send,advance,check};
}

test('mirror duel binds commands, gold, equipment, stats and cooldowns to seats',()=>{
  const {left,right,send,advance,check}=peers(1,mirrored);
  assert.equal(left.player.team,0);
  assert.equal(right.player.team,1);
  assert.equal(left.player.skin,0);
  assert.equal(right.player.skin,1);
  assert.ok(send(1,'buy',6));
  assert.equal(left.player.gold,350);
  assert.equal(right.player.gold,210);
  assert.equal(left.quote(0).discount,0);
  assert.equal(right.quote(0).discount,140);
  assert.ok(!send(1,'buy',6));
  assert.ok(!send(0,'buy',16));
  assert.ok(send(0,'move',1,-1));
  advance(20);
  assert.ok(left.player.x>left.player.spawn.x);
  assert.equal(right.player.x,right.player.spawn.x);
  assert.ok(send(0,'recall'));
  assert.ok(send(1,'attack',true));
  assert.ok(send(1,'attack',false));
  assert.ok(right.player.action.preview);
  assert.equal(left.player.recall,3);
  assert.equal(right.player.recall,0);
  advance(181);
  assert.equal(left.player.x,left.player.spawn.x);
  for(const g of [left,right]){
    Object.assign(at(g,0),{x:1500,y:1500});
    Object.assign(at(g,1),{x:1560,y:1440});
  }
  assert.ok(send(1,'cast',0,-1,1));
  assert.ok(!send(1,'cast',0));
  assert.ok(right.player.cd[0]>0);
  assert.equal(left.player.cd[0],0);
  assert.ok(right.stats.heroDamage>0);
  assert.equal(left.stats.heroDamage,0);
  assert.ok(send(0,'heal'));
  assert.ok(left.stats.healing>0);
  assert.equal(right.stats.healing,0);
  assert.ok(send(0,'cast',1));
  advance(45);
  check();
});

test('5v5 fills both sides with unique heroes and balanced lanes for sparse and full lobbies',()=>{
  const rosters=[
    [member(0,0),member(2,6),member(4,3),member(6,9),member(8,8)],
    heroes.map((_,i)=>member(i,(i*3)%10,i%2))
  ];
  for(let a=0;a<10;a++) for(let b=0;b<10;b++) if(a!==b) {
    for(const s of [1,2]) rosters.push([member(0,a),member(s,b,1)]);
  }
  const random=Math.random;
  try {
    Math.random=()=>assert.fail('multiplayer may not use local randomness');
    for(const players of rosters) {
      const {left:g}=peers(5,players);
      assert.equal(new Set(g.heroes.map(u=>u.hero)).size,10);
      assert.equal(new Set(g.heroes.map(u=>u.seat)).size,10);
      assert.equal(g.heroes.filter(u=>u.human).length,players.length);
      for(const p of players) {
        const u=at(g,p.seat);
        assert.deepEqual([u.team,u.hero,u.skin,u.human],[p.seat%2,p.hero,p.skin,true]);
      }
      for(const team of [0,1]) {
        assert.deepEqual(g.heroes.filter(u=>u.team===team).map(u=>u.lane),[0,0,1,2,2]);
      }
    }
  } finally { Math.random=random; }
});

test('malformed lobbies and actions are rejected, LAN never inherits an expedition',()=>{
  for(const players of [null,[],[member(0,99)],[member(0,1),member(0,2)],
    [member(10,0)],[member(1,1)],mirrored]) {
    assert.throws(()=>create({mode:5,players}),RangeError);
  }
  const g=create({mode:5,stage:3,blessings:['coin','wings'],players:[member(0,0),member(1,1)]});
  assert.equal(g.stage,0);
  assert.deepEqual(g.blessings,[]);
  assert.equal(g.player.gold,350);
  const before=structuredClone(state(g));
  for(const args of [[-1,'heal'],['0','heal'],[0,'constructor'],[0,'step',99],
    [0,'move',NaN,1],[0,'move',0,Infinity],[0,'attack',1],[0,'cast',-1],
    [1,'cast',1,1,null],[1,'buy','0'],[2,'buy',6],[2,'bot']]) {
    assert.equal(g.command(...args),false);
  }
  assert.deepEqual(state(g),before);
});

test('ten simultaneous player inputs own separate joysticks and can release independently',()=>{
  const players=heroes.map((_,i)=>member(i,i));
  const {left,send,advance,check}=peers(5,players);
  for(const p of players) {
    const d=p.seat%2===0?1:-1;
    assert.ok(send(p.seat,'move',d,-d));
    assert.ok(send(p.seat,'buy',7));
  }
  advance(10);
  for(const p of players) {
    const u=at(left,p.seat);
    assert.notEqual(u.x,u.spawn.x);
    assert.deepEqual(u.items,[7]);
    if(u.team) assert.ok(send(p.seat,'move',0,0));
    else assert.ok(send(p.seat,'attack',true));
  }
  advance(1);
  for(const u of left.heroes) {
    assert.equal(u.team===1,u.vx===0 && u.vy===0);
    assert.equal(u.control.attack,u.team===0);
    assert.ok(send(u.seat,'cast',0));
  }
  advance(60);
  check();
});

test('dropped guest yields to AI, including during recall, while the other side stays human',()=>{
  const {left,right,send,advance,check}=peers(5,[member(0,2),member(1,7),member(8,4)]);
  assert.ok(send(1,'recall'));
  assert.ok(send(1,'bot'));
  assert.equal(send(1,'bot'),false);
  assert.equal(send(1,'move',1,-1),false);
  assert.equal(send(1,'attack',true),false);
  assert.equal(right.player.recall,0);
  assert.equal(right.player.human,false);
  assert.equal(left.player.human,true);
  advance(60);
  assert.ok(right.player.items.length>0);
  assert.ok(right.player.x<right.player.spawn.x);
  assert.equal(left.player.x,left.player.spawn.x);
  for(let i=0;i<100;i++) {
    for(const seat of [0,8]) {
      send(seat,'move',1,-1);
      send(seat,'attack',true);
      send(seat,'cast',i%3);
    }
    advance(15);
    if(i%10===0)check();
  }
  check();
});

test('same 60 Hz input stream finishes the entire duel on both clients with red winning',()=>{
  const {left,right,send,advance,check}=peers(1,[member(0,0),member(1,8)]);
  for(let i=0;i<1200 && left.winner===null;i++) {
    const p=right.player;
    const target=right.towers[0].hp?right.towers[0]:right.bases[0];
    const distance=Math.hypot(p.x-target.x,p.y-target.y);
    if(distance>p.range+target.r-2) {
      send(1,'move',(target.x-p.x)/distance,(target.y-p.y)/distance);
    } else send(1,'move',0,0);
    send(1,'attack',true);
    send(1,'cast',i%3);
    if(p.hp<p.maxHp*.6) send(1,'heal');
    const purchase=right.recommend();
    if(purchase!==-1)send(1,'buy',purchase);
    advance(15);
    if(i%50===0) check();
  }
  check();
  assert.equal(right.winner,1);
  assert.equal(left.bases[0].hp,0);
  assert.ok(right.stats.towerDamage>0);
  assert.equal(left.stats.towerDamage,0);
  assert.equal(send(1,'move',1,1),false);
});
