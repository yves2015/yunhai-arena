'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../entry/src/main/resources/rawfile/game/engine.js');
const {create,heroes,items,builds,categories}=globalThis.Engine;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

// Reproducible drafts for the integration runs. No battle state is modified
// in those runs: inputs use only the same methods as the UI.
function draft(options) {
  const choose=Math.random;
  try {Math.random=()=>.61;return create(options);}
  finally {Math.random=choose;}
}

test('10 unique heroes, 30 unique skills, mirrored teams and lane assignments',()=>{
  assert.equal(heroes.length,10);
  assert.equal(new Set(heroes.flatMap(h=>h.skills.map(s=>s.name))).size,30);
  heroes.forEach((h,i)=>{
    const g=draft({mode:5,hero:i,skin:1});
    assert.equal(g.player.hero,i);
    assert.equal(g.player.skin,1);
    assert.equal(g.heroes.filter(u=>u.skin).length,1);
    assert.equal(new Set(g.heroes.map(u=>u.hero)).size,10);
    assert.equal(h.skills.length,3);
    assert.equal(g.lanes.length,3);
    assert.equal(g.towers.length,6);
    for(const team of [0,1]) {
      const lanes=g.heroes.filter(u=>u.team===team).map(u=>u.lane);
      assert.deepEqual(lanes,[0,0,1,2,2]);
    }
    g.step(.2);
    assert.equal(g.units.filter(u=>u.kind==='minion').length,18);
  });
  const d=create({mode:1,hero:1,opponent:8});
  assert.deepEqual(d.heroes.map(u=>u.hero),[1,8]);
  assert.equal(d.lanes.length,1);
  assert.equal(d.towers.length,2);
  assert.deepEqual(d.bases.map(b=>b.locked),[true,true]);
});

test('skin palettes change spell effects, preserving stats and cooldowns',()=>{
  const colors=['#ff783f','#93ecff','#ffbd44','#64baff','#ffe499',
    '#ff99be','#76e7ff','#e29aff','#b88dff','#ff9c35'];
  heroes.forEach((h,i)=>{
    const base=create({mode:1,hero:i,opponent:3});
    const skin=create({mode:1,hero:i,skin:1,opponent:3});
    assert.equal(base.player.color,h.color);
    assert.equal(skin.player.color,colors[i]);
    for(const key of ['hp','damage','range','period','speed','gold'])
      assert.equal(base.player[key],skin.player[key]);
    assert.ok(base.cast(0) && skin.cast(0));
    assert.ok(base.fx.some(effect=>effect.color===h.color));
    assert.ok(skin.fx.some(effect=>effect.color===colors[i]));
    assert.deepEqual(base.player.cd,skin.player.cd);
  });
});

test('all 30 casts produce damage, healing, shields or timed buffs and respect cooldowns',()=>{
  for(let i=0;i<heroes.length;i++) {
    for(let slot=0;slot<3;slot++) {
      const g=create({mode:1,hero:i,opponent:3});
      const [u,v]=g.heroes,s=heroes[i].skills[slot];
      // Put a stationary target on the bridge. Channeled skills have time
      // to land before the first wave arrives.
      Object.assign(u,{x:1490,y:1510,hp:u.maxHp*.7,lastHurt:0});
      Object.assign(v,{x:1600,y:1400,stun:3});
      const before={hp:u.hp,period:u.period,damage:u.damage};
      assert.ok(g.cast(slot),s.name);
      assert.equal(g.cast(slot),false,s.name);
      assert.equal(u.action.skill,slot);
      assert.ok(Number.isFinite(u.action.angle));
      assert.ok(u.cd[slot]>0 && u.cd[slot]<=s.cd,s.name);
      assert.ok(g.events.some(e=>e.type==='cast' && e.source===u && e.index===slot));
      g.step(.8);
      assert.ok(v.hp<v.maxHp || u.hp>before.hp || u.period<before.period ||
                u.damage>before.damage || u.shield>0,s.name);
      assert.ok(Number.isFinite(u.hp) && Number.isFinite(v.hp));
      assert.ok(u.cd[slot]<s.cd);
    }
  }
});

test('directional cast can miss, auto aim finds heroes, skills cannot damage structures',()=>{
  const g=create({mode:1,hero:0,opponent:3});
  const [u,v]=g.heroes;
  Object.assign(u,{x:1500,y:1500});
  Object.assign(v,{x:1640,y:1360,stun:8});
  g.cast(0,-1,1);
  assert.equal(v.hp,v.maxHp);
  g.step(4.3);
  g.cast(0);
  assert.ok(v.hp<v.maxHp && v.slow>0);
  assert.equal(g.towers[1].hp,g.towers[1].maxHp);
  assert.equal(g.bases[1].hp,g.bases[1].maxHp);
});

test('walking, moving joystick, recall interrupt, healing, buying and tower aggro',()=>{
  const g=create({mode:1,hero:0,opponent:7});
  const p=g.player;
  assert.equal(g.buy(0),false);
  assert.equal(g.buy(1),true);
  assert.equal(g.buy(1),false);
  assert.equal(p.gold,350-items[1].cost);
  assert.equal(p.speed,heroes[0].speed+36);
  g.move(1,-1);
  g.step(.5);
  assert.ok(p.x>p.spawn.x+40 && p.y<p.spawn.y-40);
  assert.ok(g.recall());
  g.move(1,-1);
  assert.equal(p.recall,0);
  g.step(.5);
  g.move(0,0);
  assert.ok(g.recall());
  g.step(3.1);
  assert.equal(p.recall,0);
  assert.ok(distance(p,p.spawn)<5);
  const tower=g.towers[1];
  // Isolate a tower hit from enemy AI, minions and tower protection.
  Object.assign(p,{x:tower.x-95,y:tower.y+95});
  g.heroes[1].stun=5;
  assert.ok(g.recall());
  g.step(.6);
  assert.ok(p.hp<p.maxHp);
  assert.equal(p.recall,0);
  const hurt=p.hp;
  assert.ok(g.heal());
  assert.ok(p.hp>hurt && p.healCd>34);
  assert.equal(g.heal(),false);
  g.attack(true);
  g.step(.55);
  assert.ok(tower.hp<tower.maxHp);
  g.attack(false);
});

test('an attack tap between frames lands once and starts the correct animation',()=>{
  const g=create({mode:1,hero:0,opponent:1});
  const [p,enemy]=g.heroes;
  Object.assign(p,{x:1500,y:1500});
  Object.assign(enemy,{x:1550,y:1450});
  g.attack(true);
  g.attack(false);
  assert.ok(enemy.hp<enemy.maxHp);
  const hurt=enemy.hp;
  g.attack(true);
  g.attack(false);
  assert.equal(enemy.hp,hurt);
  assert.deepEqual(p.action,{start:0,angle:-Math.PI/4,skill:-1,seq:1});
});

test('idle, attacking beyond range and releasing the joystick never start auto-travel',()=>{
  for (const hero of [0,8]) {
    const g=create({mode:1,hero,opponent:3});
    const [p,v]=g.heroes;
    assert.equal(g.go,undefined);
    assert.equal(g.target,undefined);
    Object.assign(p,{x:1500,y:1500});
    Object.assign(v,{x:p.x+p.range+100,y:p.y,stun:5});
    g.attack(true);
    g.step(.6);
    assert.deepEqual([p.x,p.y],[1500,1500]);
    assert.equal(p.target,null);
    assert.equal(v.hp,v.maxHp);
    g.move(1,0);
    g.step(.6);
    g.move(0,0);
    const x=p.x;
    g.step(.5);
    assert.ok(v.hp<v.maxHp);
    assert.equal(p.action.skill,-1);
    assert.equal(p.x,x);
    v.x=p.x+p.range+100;
    g.step(.5);
    assert.equal(p.target,null);
    assert.equal(p.x,x);
    assert.equal(p.y,1500);
  }
});

test('joystick collision respects jungle obstacles and idle players resist passing waves',()=>{
  const g=draft({mode:5,hero:0});
  const p=g.player;
  g.step(2);
  assert.equal(distance(p,p.spawn),0);
  const c=g.obstacles[0];
  Object.assign(p,{x:c.x,y:c.y+c.r+p.r+50});
  g.move(0,-1);
  g.step(.9);
  g.move(0,0);
  assert.ok(Math.abs(distance(p,c)-c.r-p.r)<.001);
});

test('an idle player dies, respawns and eventually loses to the 1v1 bot',()=>{
  const g=create({mode:1,hero:0,opponent:8});
  const occurred=new Set();
  for(let i=0;i<200 && g.winner===null;i++) {
    g.step(1);
    g.events.forEach(e=>occurred.add(e.type));
    g.events.length=0;
    if (g.player.respawn) {
      assert.equal(g.player.hp,0);
      assert.equal(g.cast(0),false);
      assert.equal(g.heal(),false);
      assert.equal(g.recall(),false);
    }
  }
  for (const e of ['kill','respawn','level','tower','end']) assert.ok(occurred.has(e),e);
  assert.equal(g.winner,1);
  assert.equal(g.bases[0].hp,0);
  assert.equal(g.bases[0].locked,false);
  assert.ok(g.score[1]>0 && g.player.deaths>0);
});

for(const [mode,hero] of [[1,8],[5,2]]) {
  test(mode+'v'+mode+' can be won through normal combat, progression, tower and core destruction',()=>{
    const g=draft({mode,hero,opponent:(hero+1)%10});
    const p=g.player,b=g.bases[1];
    const tower=g.towers.find(t=>t.team===1 && t.lane===1);
    while(g.winner===null && g.time<420) {
      // Use only regular player controls. Push the nearest enemy, then
      // the middle tower and finally the core.
      const enemy=g.units.filter(u=>u.hp>0 && u.team===1 && !u.locked && distance(u,p)<410)
        .sort((u,v)=>distance(u,p)-distance(v,p))[0];
      const goal=enemy || (tower.hp?tower:b);
      const danger=tower.hp?tower:b;
      const covered=g.units.some(u=>u.kind==='minion' && u.team===0 &&
        u.hp>0 && distance(u,danger)<=danger.range);
      // Wait for a wave early on. Once siege damage ramps up, rush the objective.
      if (!covered && g.time<120 && distance(p,danger)<danger.range+70) g.move(-1,1);
      else if (distance(p,goal)>p.range+goal.r-2) g.move(goal.x-p.x,goal.y-p.y);
      else g.move(0,0);
      g.attack(true);
      if (enemy && ['hero','minion'].includes(enemy.kind)) {
        if (g.heroes.some(v=>v.team===1 && v.hp>0 && distance(v,p)<350)) g.cast(2);
        g.cast(0);g.cast(1);
      }
      if (p.hp/p.maxHp<.6) g.heal();
      const next=g.recommend();
      if (next!==-1) assert.ok(g.buy(next));
      g.step(.25);
      assert.ok(g.units.every(u=>Number.isFinite(u.x) && Number.isFinite(u.y) && u.hp>=0 && u.hp<=u.maxHp));
      assert.equal(b.locked,!g.towers.some(t=>t.team===1 && t.hp===0));
      if (b.locked) assert.equal(b.hp,b.maxHp);
    }
    assert.equal(g.winner,0);
    assert.equal(b.hp,0);
    assert.ok(p.items.length>0 && p.level>1);
    assert.ok(g.score[0]>0);
    const settled=g.time;
    g.step(1);
    assert.equal(g.time,settled);
    assert.equal(g.cast(1),false);
  });
}

test('respawn shield appears only with enemy heroes near the spawn and expires after three seconds',()=>{
  for (const near of [true,false]) {
    const g=create({mode:1,hero:0,opponent:1});
    const p=g.player,enemy=g.heroes[1];
    p.hp=0;p.respawn=1/60;
    if(near)Object.assign(enemy,{x:p.spawn.x+325,y:p.spawn.y-300,stun:5});
    g.step(1/60);
    assert.equal(p.life,1);
    assert.equal(p.shield,near?Math.round(p.maxHp*.5):0);
    g.step(3.1);
    assert.equal(p.shield,0);
  }
});


test('six role builds, valid recipes and a distinct signature piece for every role',()=>{
  assert.equal(items.length,26);
  assert.equal(new Set(items.map(i=>i.name)).size,26);
  assert.equal(new Set(heroes.map(h=>h.role)).size,6);
  assert.deepEqual(new Set(categories),new Set(items.map(i=>i.category)));
  assert.deepEqual(new Set(items.map(i=>i.tier)),new Set([1,2,3]));
  for (const item of items) {
    assert.ok(item.cost>0 && item.roles.length);
    assert.ok(item.cost>item.recipe.reduce((sum,id)=>sum+items[id].cost,0));
    for (const id of item.recipe) {
      assert.ok(items[id].tier<item.tier);
      assert.ok(item.roles.every(role=>items[id].roles.includes(role)));
    }
  }
  for (const {role} of heroes) {
    const build=builds[role];
    assert.equal(new Set(build).size,6);
    assert.equal(items[build[0]].tier,3);
    assert.deepEqual(items[build[0]].roles,[role]);
    assert.ok(build.every(id=>items[id].roles.includes(role)));
  }
});

test('recommendations progress through the three tiers, charging each role exactly its final build',()=>{
  for (const [hero,h] of heroes.entries()) {
    const g=create({hero}),p=g.player;
    let paid=0;
    const tiers=new Set();
    for (let i=0;i<700;i++) {
      const next=g.recommend();
      if (next!==-1) {
        const q=g.quote(next);
        assert.ok(q.allowed && q.ready);
        assert.ok(g.buy(next));
        tiers.add(items[next].tier);
        paid+=q.price;
        assert.ok(p.gold>=0 && p.items.length<=6);
        assert.equal(p.gold,350+i*10-paid);
      }
      p.gold+=10;
    }
    assert.deepEqual(tiers,new Set([1,2,3]));
    assert.deepEqual(p.items,builds[h.role]);
    assert.equal(paid,p.items.reduce((sum,id)=>sum+items[id].cost,0));
    assert.equal(g.recommend(),-1);
  }
});

test('crafting consumes precisely the highest owned parts and recalculates combat stats once',()=>{
  const g=create({hero:0}),p=g.player;
  p.gold=3000;
  p.hp-=250;
  for (const id of [6,0,6,8]) assert.ok(g.buy(id));
  assert.deepEqual(p.items,[0,6,8]);
  const q=g.quote(14);
  assert.deepEqual(q.consume,[0,8]); // id 6 is already included in id 0
  assert.equal(q.discount,items[0].cost+items[8].cost);
  assert.equal(q.price,items[14].cost-q.discount);
  assert.ok(g.buy(14));
  assert.deepEqual(p.items,[6,14]);
  assert.equal(p.gold,3000-items[14].cost-items[6].cost);
  assert.equal(p.maxHp,heroes[0].hp+580);
  assert.equal(p.hp,p.maxHp-250);
  assert.equal(p.damage,heroes[0].damage+52+10);
  assert.deepEqual(g.events.at(-1).consume,q.consume);
  assert.equal(g.events.at(-1).price,q.price);
});

test('full slots allow upgrades, invalid purchases and forbidden classes leave state intact',()=>{
  const g=create({hero:0}),p=g.player;
  const snapshot=()=>structuredClone({
    gold:p.gold,gear:p.gear,items:p.items,events:g.events.length,hp:p.hp,damage:p.damage,period:p.period
  });
  function reject(id) {
    const before=snapshot();
    assert.ok(!g.quote(id).ready && g.quote(id).reason);
    assert.equal(g.buy(id),false);
    assert.deepEqual(snapshot(),before);
  }
  for (const id of [-1,undefined,26,1.2,'0','__proto__',NaN]) reject(id);
  assert.equal(g.quote(14).missing,items[14].cost-p.gold);
  reject(14);
  p.gold=10000;
  assert.equal(g.quote(15).allowed,false);
  reject(15);
  for (const id of [6,8,10,11,12,1]) assert.ok(g.buy(id));
  reject(8);
  reject(7); // one movement item at a time
  assert.equal(g.quote(9).full,true);
  reject(9);
  const q=g.quote(14);
  assert.equal(q.full,false);
  assert.deepEqual(q.consume,[6,8]);
  assert.ok(g.buy(14));
  assert.equal(p.items.length,5);
  assert.equal(p.gold,10000-p.items.reduce((sum,id)=>sum+items[id].cost,0));
  assert.ok(g.buy(20));
  assert.equal(p.speed,heroes[0].speed+50);
  reject(7);
  reject(1);
  g.winner=0;
  reject(9);
  assert.equal(g.recommend(),-1);
});

test('gear effects modify actual healing, cooldowns, mitigation, basic attack cadence and life steal',()=>{
  const heal=create({hero:5}),support=heal.player;
  support.gold=2000;
  assert.ok(heal.buy(18) && heal.buy(23));
  support.hp=200;
  assert.ok(heal.cast(1));
  assert.ok(Math.abs(support.hp-(200+212*1.65*1.30))<1e-6);
  assert.ok(Math.abs(support.cd[1]-9*.92)<1e-6);

  const g=create({hero:8,opponent:3});
  const [u,v]=g.heroes;
  u.gold=items[24].cost;
  assert.ok(g.buy(24));
  assert.equal(u.period,heroes[8].period/1.44);
  Object.assign(u,{x:1500,y:1500,hp:400,lastHurt:0});
  Object.assign(v,{x:1660,y:1500,gold:items[17].cost,cd:[10,10,10]});
  g.step(.02); // Tank bot buys its preferred armor before the first bolt lands.
  assert.deepEqual(v.items,[17]);
  v.stun=1;
  const hp=v.hp;
  g.attack(true);g.attack(false);
  const health=u.hp;
  g.step(.35);
  const dealt=Math.round(u.damage*.92);
  assert.equal(hp-v.hp,dealt);
  assert.ok(Math.abs(u.hp-(health+dealt*.22))<1e-6);
});

test('bots buy and combine only role-compatible equipment in actual 5v5 combat',()=>{
  const g=draft({hero:0,mode:5});
  let upgrades=0;
  for (let i=0;i<100 && g.winner===null;i++) {
    g.step(1);
    for (const e of g.events) if (e.type==='buy') {
      assert.notEqual(e.source,g.player);
      assert.ok(items[e.index].roles.includes(heroes[e.source.hero].role));
      assert.ok(e.source.items.length<=6 && e.source.gold>=0);
      if (e.consume.length && items[e.index].tier===3) upgrades++;
    }
    g.events.length=0;
  }
  assert.ok(upgrades>0);
});

test('unopposed taps and holds animate in place at each hero’s attack cadence, without combat effects',()=>{
  for (let hero=0;hero<heroes.length;hero++) {
    const g=create({hero,opponent:3}),u=g.player;
    assert.equal(u.action,undefined);
    g.attack(true);
    const first=u.action;
    assert.equal(first.skill,-1);
    assert.equal(first.preview,true);
    assert.equal(first.angle,Math.atan2(u.dir.y,u.dir.x));
    assert.equal(first.start,0);
    assert.equal(u.attackCd,0);
    assert.equal(u.target,null);
    g.step(u.period-.02);
    assert.equal(u.action,first);
    g.step(.04);
    assert.equal(u.action.seq,2);
    assert.equal(u.action.preview,true);
    assert.ok(u.action.start>=u.period && u.action.start<=u.period+.02);
    assert.equal(distance(u,u.spawn),0);
    assert.equal(u.attackCd,0);
    assert.equal(g.fx.some(f=>f.source===u),false);
    assert.equal(g.events.some(e=>e.source===u),false);
    g.attack(false);
    g.step(u.period+.02);
    assert.equal(u.action.seq,2);
    g.move(-1,0);g.step(.1);g.move(0,0);
    g.attack(true);g.attack(false);
    assert.equal(u.action.seq,3);
    assert.equal(Math.abs(u.action.angle),Math.PI);
  }
});

test('a practice swing neither delays a hit nor overrides an active cast or stun',()=>{
  const g=create({hero:0,opponent:3}),[u,v]=g.heroes;
  g.attack(true);
  assert.equal(u.action.preview,true);
  Object.assign(v,{x:u.x+90,y:u.y,stun:2});
  g.step(1/60);
  assert.ok(v.hp<v.maxHp);
  assert.equal(u.attackCd,u.period);
  assert.equal(u.action.seq,2);
  assert.equal(u.action.preview,undefined);

  const free=create({hero:0,opponent:3});
  assert.ok(free.cast(2));
  const action=free.player.action;
  free.attack(true);
  free.step(.60);
  assert.equal(free.player.action,action);
  free.step(.05);
  assert.equal(free.player.action.preview,true);
  free.attack(false);
  free.player.stun=2;
  const previous=free.player.action;
  free.attack(true);
  free.step(1);
  assert.equal(free.player.action,previous);
});

test('a warrior with no healing ability can still use ward gear for the shared healing action',()=>{
  const g=create({hero:6}),p=g.player;
  assert.ok(g.buy(12));
  p.hp=200;
  assert.ok(g.heal());
  assert.ok(Math.abs(p.hp-(200+.28*p.maxHp*1.06))<1e-6);
});
