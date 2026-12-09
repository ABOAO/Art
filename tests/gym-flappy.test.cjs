const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const browser = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../Gym/flappy-engine.js'), 'utf8'), browser);
const { create } = browser.window.GymFlappy;
const fixedCourse = () => create({ random: () => 0.5 });

test('a round waits for its first flap, falls without more input and resets cleanly', () => {
  const game = fixedCourse();
  const ready = game.getState();
  game.step(30);
  assert.equal(game.flap(), false);
  assert.deepEqual(game.getState(), ready);
  assert.equal(game.start(), true);
  assert.equal(game.start(), false);
  assert.equal(game.getState().flaps, 1);
  game.step(0.2);
  assert.ok(game.getState().y < ready.y);
  game.step(10);
  const stopped = game.getState();
  assert.equal(stopped.reason, 'floor');
  assert.equal(stopped.y + stopped.birdRadius, stopped.floorY);
  assert.equal(game.flap(), false);
  game.step(1);
  assert.deepEqual(game.getState(), stopped);
  game.reset();
  assert.deepEqual(game.getState(), ready);
  game.start();
  assert.equal(game.getState().score, 0);
});

test('each completed movement lifts once, and each fully cleared pair scores once', () => {
  const game = fixedCourse();
  game.start();
  game.step(2.5);
  assert.ok(game.getState().vy > 0);
  assert.equal(game.flap(), true);
  const rising = game.getState();
  assert.ok(rising.vy < 0);
  assert.equal(rising.flaps, 2);
  game.step(2);
  assert.equal(game.getState().score, 0);
  game.step(0.2);
  assert.equal(game.getState().score, 1);
  game.step(0.3);
  assert.equal(game.getState().score, 1);
  game.flap();
  game.step(2.5);
  game.flap();
  game.step(1.2);
  assert.equal(game.getState().score, 2);
});

test('exercise-paced flaps traverse a long course as gaps move and narrow', () => {
  const intervals = [2.35, 2.65, 2.75, 2.4];
  for (const roll of [0, 0.5, 1]) {
    const game = create({ random: () => roll });
    game.start();
    for (let rep = 0; rep < 48; rep++) {
      game.step(intervals[rep % intervals.length]);
      assert.equal(game.flap(), true);
    }
    const state = game.getState();
    assert.ok(state.score >= 30);
    assert.equal(state.flaps, 49);
    assert.ok(state.pipes.length <= 4);
  }
});

test('two- and three-second repetitions can both fly for a full minute', () => {
  for (const interval of [2, 3]) {
    const game = fixedCourse();
    game.start();
    for (let seconds = 0; seconds < 60; seconds += interval) {
      game.step(interval);
      assert.equal(game.flap(), true);
    }
    assert.ok(game.getState().score >= 15);
  }
});

test('delayed frames detect the same pipe collision as frequent paints', () => {
  function fly(frameSeconds) {
    const game = fixedCourse();
    game.start();
    for (let rep = 0; rep < 4; rep++) {
      for (let i = 0; i < Math.round(0.8 / frameSeconds); i++) game.step(frameSeconds);
      game.flap();
    }
    for (let i = 0; i < Math.round(2.4 / frameSeconds); i++) game.step(frameSeconds);
    return game.getState();
  }
  const smooth = fly(1 / 60), choppy = fly(0.8);
  assert.equal(choppy.reason, 'pipe');
  assert.equal(choppy.score, 0);
  assert.equal(smooth.reason, choppy.reason);
  assert.ok(Math.abs(smooth.elapsed - choppy.elapsed) < 0.01);
  assert.ok(Math.abs(smooth.y - choppy.y) < 0.25);
});

test('flying into the ceiling ends the round and invalid time cannot move the bird', () => {
  const game = fixedCourse();
  game.start();
  const started = game.getState();
  for (const dt of [0, -1, Infinity, NaN]) game.step(dt);
  assert.deepEqual(game.getState(), started);
  for (let i = 0; i < 100; i++) {
    game.step(0.05);
    if (!game.flap()) break;
  }
  const state = game.getState();
  assert.equal(state.reason, 'ceiling');
  assert.equal(state.y, state.birdRadius);
});
