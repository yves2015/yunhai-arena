'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../entry/src/main/resources/rawfile/game/engine.js');
require('../entry/src/main/resources/rawfile/game/voyage.js');
const { heroes, pathsByRole, blessings } = globalThis.Engine;
const { begin, restore, choose, settle, total, roles, badges } = globalThis.Voyage;
const clone = data => JSON.parse(JSON.stringify(data));
const reload = data => restore(clone(data));
const pathFor = hero => pathsByRole[heroes[hero].role][0].id;
function battle(data, options = {}) {
  const { hero, stage, path } = data.run;
  return { stage, path, winner: 0, player: { hero, deaths: 3 },
    time: 61.95, stats: { captures: 1 }, ...options };
}
function win(data, options) {
  const res = settle(data, battle(data, options));
  if (data.run) assert.ok(choose(data, data.run.offer[0]));
  return res;
}

test('old profiles start empty and cannot wear a locked halo or enter with another profession’s path', () => {
  const data = restore();
  assert.deepEqual(data, restore({ marks: [-1, null, '3'], medals: ['九曜'], wear: '九曜' }));
  const wrong = heroes.findIndex(h => h.role !== heroes[0].role);
  assert.equal(begin(data, 0, 1, pathFor(wrong)), false);
  assert.equal(begin(data, -1, 0, pathFor(0)), false);
  assert.ok(begin(data, 0, 1, pathFor(0)));
  assert.notEqual(data.run.hero, data.run.opponent);
  assert.equal(begin(data, wrong, 0, pathFor(wrong)), false);
  assert.deepEqual(data, reload(data));
});

test('unfinished, classic, stale and unrelated results do not award a star', () => {
  const data = restore();
  begin(data, 2, 1, 'frost');
  const before = clone(data);
  for (const override of [{winner:null}, {stage:0}, {stage:2}, {path:'x'}, {player:{hero:1}}]) {
    assert.equal(settle(data, battle(data, override)), undefined);
  }
  assert.deepEqual(data, before);
  const game = battle(data);
  assert.equal(settle(data, game).earned, 3);
  assert.equal(settle(data, game), undefined);
  assert.equal(settle(data, battle(data)), undefined);
  assert.equal(total(data), 3);
});

test('reloading preserves the exact three choices and prevents duplicate or unoffered blessings', () => {
  let data = restore();
  begin(data, 1, 0, pathFor(1));
  for (let i = 0; i < 2; i++) {
    settle(data, battle(data));
    const { offer, blessings: owned } = data.run;
    data = reload(data);
    assert.deepEqual(data.run.offer, offer);
    assert.equal(new Set(offer.concat(owned)).size, 3 + i);
    assert.equal(choose(data, blessings.find(b => !offer.includes(b.id)).id), false);
    assert.ok(choose(data, offer[1]));
    assert.equal(choose(data, offer[1]), false);
    assert.equal(choose(data, offer[0]), false);
    assert.deepEqual(reload(data).run.blessings, [...owned, offer[1]]);
  }
});

test('malformed checkpoints do not wipe previous achievements', () => {
  const data = restore();
  begin(data, 2, 0, 'frost');
  win(data);
  const id = data.run.blessings[0];
  for (const patch of [{offer:[id,id,id]}, {blessings:['unknown']}, {opponent:2},
    {stage:3}, {stage:0}, {path:'bogus'}, {hero:900}, {blessings:null}]) {
    const fixed = restore({...data, run:{...data.run, ...patch}});
    assert.equal(fixed.run, null);
    assert.equal(total(fixed), 3);
  }
});

test('retry retains progress, best time sums only winning clocks as displayed', () => {
  let data = restore();
  begin(data, 2, 1, 'frost');
  win(data, {time:225.21});
  const kept = clone(data);
  assert.equal(settle(data, battle(data, {time:72.99, winner:1})).earned, 0);
  data = reload(data);
  assert.deepEqual(data, kept);
  win(data, {time:170.75});
  const final = battle(data, {time:195.99});
  assert.ok(settle(data, final).best);
  assert.equal(settle(data, final), undefined);
  assert.equal(data.best, 590);
  assert.equal(data.clears, 1);
  assert.equal(data.wear, '法师');
  assert.equal(data.run, null);
  assert.equal(total(data), 9);
  assert.equal(reload({...data, wear:'九曜'}).wear, '九曜');
});

test('replays combine separate goals, grant each role once and retain the fastest clear', () => {
  let data = restore();
  for (const [index, role] of [roles[0], ...roles].entries()) {
    const hero = heroes.findIndex(h => h.role === role);
    begin(data, hero, 0, pathFor(hero));
    let result;
    for (let stage = 1; stage <= 3; stage++) {
      result = win(data, {time:index===1?45:60, stats:{captures:index===0?0:1},
        player:{hero, deaths:index===0?3:4}});
      assert.equal(result.earned, index===0?2:index===1?1:0);
    }
    assert.equal(result.newBadge, index===1?'九曜':badges[role][0]);
    assert.equal(result.best, index <= 1);
    data = reload(data);
  }
  assert.deepEqual(data.medals, roles);
  assert.equal(data.wear, roles[0]);
  assert.equal(data.clears, 7);
  assert.equal(data.best, 135);
  assert.equal(total(data), 9);
});
