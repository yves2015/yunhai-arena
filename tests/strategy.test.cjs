'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../entry/src/main/resources/rawfile/game/engine.js');
const {create,heroes,pathsByRole,stages,blessings}=globalThis.Engine;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6, x+' ≠ '+y);
function draft(options,random=()=>.61) {
  const old=Math.random;
  try {Math.random=random;return create(options);}
  finally {Math.random=old;}
}
function place(u,p,dx=0) {u.x=p.x+dx;u.y=p.y;}
function freezeNPCs(g) {for (const u of g.heroes) if (u!==g.player) u.stun=40;}

test('classic stays isolated, expedition rejects mismatched paths and duplicate or premature blessings',()=>{
  assert.deepEqual(stages.map(s=>s.mode),[1,5,5]);
  assert.equal(new Set(Object.values(pathsByRole).flat().map(p=>p.id)).size,12);
  assert.equal(new Set(blessings.map(b=>b.id)).size,6);
  for (const [hero,h] of heroes.entries()) {
    const [a,b]=pathsByRole[h.role];
    const classic=draft({hero,path:b.id,mode:5,blessings:['coin','jade']});
    assert.equal(classic.stage,0);
    assert.equal(classic.shrine,null);
    assert.equal(classic.path,null);
    assert.equal(classic.player.maxHp,h.hp);
    assert.equal(classic.player.gold,350);
    const g=draft({hero,stage:1,mode:5,path:'invalid',blessings:['coin']});
    assert.equal(g.mode,1);
    assert.equal(g.path,a.id);
    assert.deepEqual(g.blessings,[]);
    const end=draft({hero,stage:3,mode:1,path:b.id,blessings:['bad','coin','coin','jade','wings']});
    assert.equal(end.mode,5);
    assert.equal(end.path,b.id);
    assert.deepEqual(end.blessings,['coin','jade']);
    assert.equal(end.player.gold,700);
    assert.equal(end.player.maxHp,h.hp+300);
    assert.equal(end.player.hp,end.player.maxHp);
    assert.equal(end.player.speed,h.speed);
    assert.ok(end.heroes.filter(u=>u!==end.player).every(u=>u.maxHp===heroes[u.hero].hp));
  }
});

test('all 100 opening duels can reach the first ring by joystick and capture within 13 seconds',()=>{
  for (let hero=0;hero<heroes.length;hero++) for (let opponent=0;opponent<heroes.length;opponent++) {
    const g=create({hero,opponent,stage:1});
    g.move(1,-1);
    g.attack(true);
    let arrival=null;
    for (let i=0;i<130 && !g.stats.captures;i++) {
      const d=distance(g.player,g.shrine);
      if (arrival===null && d<120) {g.move(0,0);arrival=g.time;}
      if (d<250 && g.time>6) g.cast(0);
      g.step(.1);
    }
    assert.ok(arrival!==null && arrival<8, hero+' vs '+opponent);
    assert.equal(g.stats.captures,1,hero+' vs '+opponent);
  }
});

test('contesting pauses capture, leaving loses progress, owner heals and resets skills, ring reopens',()=>{
  const g=draft({stage:1}), p=g.player, enemy=g.heroes[1], s=g.shrine;
  freezeNPCs(g);
  place(p,s);
  p.lastHurt=0;
  p.hp=p.maxHp*.5;
  p.cd=[8,9,10];
  g.step(.5);
  near(s.progress,.2);
  place(enemy,s,90);
  g.step(.5);
  assert.equal(s.contested,true);
  near(s.progress,.2);
  place(enemy,enemy.spawn);
  place(p,p.spawn);
  g.step(.25);
  near(s.progress,0);
  assert.equal(s.team,null);
  place(p,s);
  const hp=p.hp;
  g.step(2.5);
  assert.equal(s.active,false);
  near(s.remaining,22);
  near(p.hp,hp+p.maxHp*.3);
  assert.deepEqual(p.cd,[0,0,0]);
  assert.equal(g.stats.captures,1);
  assert.deepEqual(g.events.find(e=>e.type==='capture'),{type:'capture',team:0,personal:true});
  place(p,p.spawn);
  g.step(22);
  assert.equal(s.active,true);
  assert.equal(s.progress,0);
  assert.ok(g.events.some(e=>e.type==='shrine'));
});

test('stage 2 summons escort minions for either side without giving an absent player personal credit',()=>{
  for (const team of [0,1]) {
    const g=draft({stage:2,hero:2});
    freezeNPCs(g);
    const ally=g.heroes.find(u=>u!==g.player && u.team===team);
    place(ally,g.shrine);
    g.step(2.5);
    assert.equal(g.stats.captures,0);
    assert.deepEqual(g.events.find(e=>e.type==='capture'),{type:'capture',team,personal:false});
    const escorts=g.units.filter(v=>v.escort);
    assert.equal(escorts.length,2);
    assert.ok(escorts.every(v=>v.team===team && v.lane===1 && v.kind==='minion' && v.heavy));
    assert.ok(escorts.every(v=>v.maxHp===722 && v.damage===68));
  }
  const g=draft({stage:2,hero:2});
  freezeNPCs(g);
  place(g.player,g.shrine);
  g.step(2.5);
  assert.equal(g.stats.captures,1);
  const escorts=g.units.filter(v=>v.escort);
  assert.equal(escorts.length,2);
  assert.ok(escorts.every(v=>v.maxHp===1002 && v.damage===96));
});

test('stage 3 siege is temporary and team-specific, respects tower protection and locked cores',()=>{
  const g=draft({stage:3,hero:0});
  freezeNPCs(g);
  place(g.player,g.shrine);
  g.step(2.5);
  assert.deepEqual(g.siege,[16,0]);
  const tower=g.towers.find(v=>v.team===1 && v.lane===1);
  place(g.player,tower,-95);
  g.attack(true);
  g.attack(false);
  assert.equal(g.stats.towerDamage,Math.round(g.player.damage*.19*1.5));
  assert.equal(g.bases[1].locked,true);
  place(g.player,g.player.spawn);
  g.step(16.1);
  assert.deepEqual(g.siege,[0,0]);
});

// Setup only for deterministic effect-level tests. The complete campaigns
// below use the same player inputs and unmodified state as normal play.
function duel(hero,path,options={}) {
  const g=draft({stage:1,hero,path,opponent:3,...options});
  freezeNPCs(g);
  const p=g.player, enemy=g.heroes.find(u=>u.team===1);
  place(p,g.shrine,-55);
  place(enemy,g.shrine,35);
  p.lastHurt=enemy.lastHurt=0;
  return {g,p,enemy};
}

test('warrior paths grant one empowered basic attack or a second-skill heal',()=>{
  const {g,p,enemy}=duel(0,'ember');
  g.cast(0);
  const hp=enemy.hp;
  g.attack(true);
  assert.equal(hp-enemy.hp,Math.round(p.damage*1.8));
  g.step(.84);
  assert.equal(hp-enemy.hp,Math.round(p.damage*1.8)+p.damage);
  assert.equal(g.stats.procs,1);
  assert.ok(g.events.some(e=>e.type==='path' && e.id==='ember'));
  const b=duel(0,'forge');
  b.p.hp*=.5;
  b.g.cast(1);
  near(b.p.hp,b.p.maxHp*.62);
});

test('marksman paths trigger a third-hit wave or temporary movement and attack speed',()=>{
  const {g,p}=duel(1,'echo');
  g.attack(true);
  g.step(1.8);
  assert.equal(g.stats.heroDamage,p.damage*3+Math.round(p.damage*.6));
  assert.equal(g.stats.procs,1);
  const b=duel(1,'wind');
  b.g.cast(0);
  near(b.p.speed,heroes[1].speed*1.25);
  near(b.p.period,heroes[1].period/1.4);
  b.g.step(3.1);
  near(b.p.speed,heroes[1].speed);
  near(b.p.period,heroes[1].period);
});

test('mage passives trigger only once on the crossing and returning skill',()=>{
  const a=duel(2,'thunder'), b=duel(2,'frost');
  for (const {g} of [a,b]) {
    g.cast(0);
    g.step(.55);
    assert.equal(g.stats.procs,1);
  }
  assert.equal(a.g.stats.heroDamage-b.g.stats.heroDamage,128);
  near(a.p.cd[0]-b.p.cd[0],1);
  assert.ok(b.enemy.slow>1);
});

test('tank paths retaliate after three hits or shield at low life without retriggering immediately',()=>{
  for (const path of ['quake','shell']) {
    const {g,p,enemy}=duel(3,path);
    const tower=g.towers.find(v=>v.team===1);
    place(p,tower,-105);
    place(enemy,p,-80);
    if (path==='shell') p.hp*=.39;
    g.step(.3);
    if (path==='shell') near(p.shield,p.maxHp*.25);
    else assert.equal(g.stats.procs,0);
    g.step(2.2);
    assert.equal(g.stats.procs,1);
    if (path==='quake') {
      assert.equal(g.stats.heroDamage,93);
      assert.ok(enemy.slow>0);
    }
  }
});

test('assassin low-life bonus and takedown recovery are distinct',()=>{
  const {g,p,enemy}=duel(4,'hunt');
  enemy.hp*=.49;
  g.attack(true);
  assert.equal(g.stats.heroDamage,Math.round(p.damage*1.3));
  const b=duel(4,'shadow');
  b.enemy.hp=1;
  b.p.hp*=.5;
  b.p.cd[1]=8;
  b.g.cast(0);
  assert.equal(b.p.kills,1);
  assert.deepEqual(b.p.cd.slice(0,2),[0,0]);
  assert.equal(b.g.stats.healing,Math.round(.16*b.p.maxHp));
});

test('support heals the most wounded nearby hero or grants nearby heroes a timed shield and haste',()=>{
  for (const path of ['bloom','vow']) {
    const {g,p}=duel(5,path,{stage:2});
    const ally=g.heroes.find(u=>u.team===0 && u!==p);
    place(ally,p,-80);
    ally.hp*=.45;
    p.hp*=.7;
    const period=ally.period;
    if (path==='bloom') {
      g.cast(0);
      near(ally.hp,.55*ally.maxHp);
      near(p.hp,.7*p.maxHp);
    } else {
      g.cast(1);
      near(ally.shield,.13*ally.maxHp);
      near(ally.period,period/1.3);
      g.step(3.1);
      near(ally.period,period);
      assert.equal(ally.shield,0);
    }
    assert.equal(g.stats.procs,1);
  }
});

test('blessings survive gear changes and apply to their stated targets only',()=>{
  const {g,p}=duel(0,'forge',{stage:3,blessings:['wings','jade']});
  assert.equal(g.buy(g.recommend()),true);
  near(p.speed,heroes[0].speed+p.gear.speed+22);
  near(p.period,heroes[0].period/(1+p.gear.haste/100+.18));
  near(p.maxHp,heroes[0].hp+p.gear.hp+300);
  p.hp-=200;
  const hp=p.hp;
  g.attack(true);
  near(p.hp,hp+g.stats.heroDamage*(p.gear.drain+8)/100);
  const b=duel(0,'forge',{stage:3,blessings:['sun','moon']});
  b.g.cast(0);
  near(b.p.cd[0],heroes[0].skills[0].cd*.9);
  assert.equal(b.g.stats.heroDamage,Math.round(177*1.16*1.18));
  const c=draft({hero:0,stage:3,blessings:['coin','banner']});
  freezeNPCs(c);
  c.step(.1);
  const m=c.units.find(v=>v.kind==='minion' && v.team===1 && v.lane===1);
  place(m,c.shrine);
  place(c.player,m,-90);
  const gold=c.player.gold;
  c.attack(true);
  assert.equal(m.maxHp-m.hp,Math.round(c.player.damage*1.3));
  c.step(1.7);
  assert.equal(c.stats.minions,1);
  assert.equal(c.player.gold-gold,59+30+6);
});

// Full matches. Only the draft is seeded. There are no writes to live units,
// currency, trophies, game time or structures. The loop drains UI events.
function trial(stage,hero,style,agent,seed,boons=['wings','sun']) {
  let rng=1076345987+1736937*seed+823493*hero+3799511*stage;
  const random=seed===undefined ? ()=>.61 : ()=>((rng=rng*48271%2147483647)/2147483647);
  const path=pathsByRole[heroes[hero].role][style].id;
  const g=draft({stage,hero,path,blessings:boons.slice(0,stage-1)},random);
  const p=g.player, tower=g.towers.find(t=>t.team===1 && t.lane===1);
  let retreat=false;
  while (g.winner===null && g.time<330) {
    if (agent!=='idle') {
      const enemy=g.units.filter(u=>u.hp>0 && u.team===1 && !u.locked && distance(u,p)<410)
        .sort((u,v)=>distance(u,p)-distance(v,p))[0];
      const danger=tower.hp?tower:g.bases[1], goal=enemy||danger;
      const covered=g.units.some(u=>u.kind==='minion' && u.team===0 &&
        u.hp>0 && distance(u,danger)<=danger.range);
      if (agent==='careful' && p.hp/p.maxHp<.26 && p.healCd>0) retreat=true;
      if (p.hp/p.maxHp>.82) retreat=false;
      if (retreat) {
        if (distance(p,p.spawn)<100) g.move(0,0);
        else g.move(p.spawn.x-p.x,p.spawn.y-p.y);
      } else if (g.shrine.active && g.stats.captures===0 && g.time<65) {
        if (distance(p,g.shrine)>123) g.move(g.shrine.x-p.x,g.shrine.y-p.y);
        else g.move(0,0);
      } else if (agent!=='casual' && !covered && g.time<100 && distance(p,danger)<danger.range+70) {
        g.move(-1,1);
      } else if (distance(p,goal)>p.range+goal.r-2) g.move(goal.x-p.x,goal.y-p.y);
      else g.move(0,0);
      g.attack(true);
      if (!retreat && enemy && ['hero','minion'].includes(enemy.kind)) {
        if (g.heroes.some(v=>v.team===1 && v.hp>0 && distance(v,p)<350)) g.cast(2);
        g.cast(0);
        g.cast(1);
      }
      if (p.hp/p.maxHp<.6) g.heal();
      const next=g.recommend();
      if (next!==-1) g.buy(next);
    }
    g.step(agent==='casual' ? .5 : .25);
    g.events.length=0;
  }
  return {winner:g.winner,seconds:Math.round(g.time),deaths:p.deaths,captures:g.stats.captures};
}

test('Wangshu with Thunder earns all nine stars across three complete matches by player inputs',()=>{
  for (const stage of [1,2,3]) {
    const result=trial(stage,2,0,'normal',undefined,['moon','coin']);
    assert.equal(result.winner,0);
    assert.ok(result.captures>0);
    assert.ok(result.deaths<=3);
  }
});

// Optional longer sweep, one agent at a time. See test-results/expedition/balance.md.
const extra=process.env.YUNHAI_SWEEP==='extra';
const agent=extra?'normal':process.env.YUNHAI_SWEEP;
if (['normal','casual','careful','idle'].includes(agent)) test('expedition sweep '+agent,()=>{
  for (const stage of (extra?[2,3]:[1,2,3])) {
    const data=[];
    const firstSeed=extra?5:1;
    for (let seed=firstSeed;seed<firstSeed+4;seed++) for (let hero=0;hero<heroes.length;hero++) {
      data.push(trial(stage,hero,seed%2,agent,seed));
    }
    const wins=data.filter(r=>r.winner===0);
    const count3=wins.filter(r=>r.captures>0 && r.deaths<=3).length;
    const captured=data.filter(r=>r.captures>0).length;
    const wonSeconds=wins.reduce((sum,r)=>sum+r.seconds,0);
    const deaths=data.reduce((sum,r)=>sum+r.deaths,0);
    console.log({agent,stage,wins:wins.length,count3,captured,
      meanWonSeconds:wins.length ? Math.round(wonSeconds/wins.length) : null,
      meanDeaths:deaths/data.length});
    assert.ok(data.every(r=>r.winner!==null));
  }
});
