const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// A complete forward playthrough for each course. Each number is the frame
// at which the player completes one exercise at 30 fps. The game still runs
// its own fixed-step physics, scrolling, collisions and coin collection.
const routes = [
  { name: '晴空草原', jumps: [23, 115, 207], coins: 3 },
  { name: '蘑菇森林', jumps: [41, 102, 202, 273], coins: 4 },
  { name: '水晶礦洞', jumps: [25, 117, 175, 234, 312], coins: 5 },
  { name: '星夜城堡', jumps: [15, 68, 128, 235, 308, 369], coins: 6 }
];

function makeCanvas() {
  const noop = () => {};
  const context = {
    fillRect: noop, drawImage: noop, translate: noop, scale: noop, save: noop, restore: noop,
    createLinearGradient: () => ({ addColorStop: noop })
  };
  return { getContext: () => context };
}

function makeGame(initialCompleted = 0, hooks = {}) {
  let frameId = 0;
  let clock = 0;
  let cameraX = 0;
  const frames = new Map();
  const window = {
    GymScenery: {
      drawBackdrop(_ctx, _level, offset) { cameraX = offset; },
      drawBlock() { return true; }
    }
  };
  const browser = vm.createContext({
    window,
    document: { createElement: makeCanvas },
    requestAnimationFrame(callback) { frames.set(++frameId, callback); return frameId; },
    cancelAnimationFrame(id) { frames.delete(id); }
  });
  for (const script of ['levels.js', 'game.js']) {
    const file = path.join(__dirname, '../Gym', script);
    vm.runInContext(fs.readFileSync(file, 'utf8'), browser, { filename: file });
  }
  const game = window.GymGame.create(makeCanvas(), hooks, initialCompleted);
  function playFrames(count, jumps = []) {
    for (let i = 0; i < count; i++) {
      if (jumps.includes(i)) assert.equal(game.jump(true), true);
      clock += 1000 / 30;
      assert.ok(frames.size <= 1, 'only one frame loop should be active');
      for (const [id, callback] of Array.from(frames)) {
        frames.delete(id);
        callback(clock);
      }
    }
  }
  return { game, playFrames, getCameraX: () => cameraX, levels: window.GymLevels };
}

test('each course opens its own flag and carries the score and jump count through the final flag', () => {
  let finishes = 0, collections = 0, totalCoins = 0, totalJumps = 0;
  const { game, playFrames, getCameraX } = makeGame(0, {
    onWin() { finishes++; },
    onCollect() { collections++; }
  });

  for (const [index, route] of routes.entries()) {
    const start = game.getState();
    assert.equal(start.levelName, route.name);
    assert.equal(start.level, index + 1);
    assert.equal(start.levelCount, routes.length);
    assert.equal(start.coins, 0);
    assert.equal(start.totalCoins, route.coins);
    assert.equal(start.running, false);
    assert.equal(start.score, totalCoins * 100);
    assert.equal(start.jumps, totalJumps);
    assert.equal(game.nextLevel(), false);
    game.start();

    // The last coin is within reach before the runner arrives at the pole.
    playFrames(route.jumps.at(-1) + 32, route.jumps);
    const open = game.getState();
    assert.equal(open.exitOpen, true, route.name);
    assert.equal(open.cleared, false);
    assert.equal(open.running, true);
    assert.ok(getCameraX() > 0, route.name + ' should extend beyond the viewport');

    playFrames(105);
    const finish = game.getState();
    totalCoins += route.coins;
    totalJumps += route.jumps.length;
    const isFinal = index === routes.length - 1;
    assert.equal(finish.cleared, true, route.name);
    assert.equal(finish.won, isFinal);
    assert.equal(finish.running, false);
    assert.equal(finish.coins, route.coins);
    assert.equal(finish.campaignCoins, totalCoins);
    assert.equal(finish.score, totalCoins * 100);
    assert.equal(finish.jumps, totalJumps);
    assert.equal(finishes, index + 1);
    assert.equal(collections, totalCoins);
    assert.equal(game.nextLevel(), !isFinal);
  }

  assert.equal(game.getState().campaignTotalCoins, 18);
  assert.equal(game.getState().score, 1800);
  game.start();
  assert.equal(game.getState().running, false);
  game.reset();
  assert.equal(game.getState().level, 1);
  assert.equal(game.getState().won, false);
  assert.equal(game.getState().score, 0);
  assert.equal(game.getState().jumps, 0);
  game.destroy();
});

test('course geometry keeps coins and exits clear and permits early or late jumps', () => {
  const { levels, game: preview } = makeGame();
  preview.destroy();
  assert.equal(new Set(levels.map(level => level.id)).size, routes.length);
  assert.equal(new Set(levels.map(level => JSON.stringify(level.obstacles))).size, routes.length);

  for (const [index, level] of levels.entries()) {
    assert.ok(level.width > 360 && level.spawnX < level.flagX && level.flagX < level.width);
    const targets = [...level.coins, { x: level.flagX, y: 143 }];
    for (const target of targets) {
      assert.ok(target.x > 0 && target.x < level.width && target.y > 0 && target.y < 144);
      assert.ok(level.obstacles.every(block =>
        target.x < block.x || target.x > block.x + block.w ||
        target.y < block.y || target.y > block.y + block.h
      ), level.name + ' has a target inside a solid block');
    }

    // Alternate early and late gestures. This also exercises different
    // intervals between reps instead of requiring frame-perfect playback.
    for (const offset of [-4, 4]) {
      const { game, playFrames } = makeGame(index);
      const timings = routes[index].jumps.map((frame, i) => frame + (i % 2 ? -offset : offset));
      game.start();
      playFrames(480, timings);
      assert.equal(game.getState().cleared, true, level.name);
      game.destroy();
    }
  }
});

test('both end walls allow a missed coin to be collected on the return trip', () => {
  const locked = [];
  const { game, playFrames } = makeGame(0, {
    onLocked(state) { locked.push(state.coins); }
  });
  game.start();
  // Skip the first coin, jump the two obstacles, then reach the locked flag.
  playFrames(310, [115, 207]);
  assert.deepEqual(locked, [2]);
  assert.equal(game.getState().exitOpen, false);
  assert.equal(game.getState().cleared, false);
  assert.equal(game.nextLevel(), false);

  // The right wall turns the runner left. Jump back over the pipe and step,
  // then collect the original coin on approach from its other side.
  playFrames(310, [387 - 310, 463 - 310, 592 - 310]);
  assert.equal(game.getState().direction, -1);
  assert.equal(game.getState().exitOpen, true);
  assert.equal(game.getState().cleared, false);

  playFrames(400, [790 - 620, 883 - 620]);
  assert.equal(game.getState().direction, 1);
  assert.equal(game.getState().cleared, true);
  assert.equal(game.getState().score, 300);
  game.destroy();
});

test('checkpoint, retry and buffered exercise inputs keep the earned totals consistent', () => {
  const { game, playFrames } = makeGame(1);
  assert.equal(game.getState().level, 2);
  assert.equal(game.getState().score, 300);
  assert.equal(game.jump(true), false);
  game.start();
  playFrames(70, [41]);
  assert.equal(game.getState().score, 400);
  game.restartLevel();
  assert.equal(game.getState().level, 2);
  assert.equal(game.getState().score, 300);
  assert.equal(game.getState().coins, 0);
  assert.equal(game.getState().running, false);
  game.start();
  for (let i = 0; i < 4; i++) game.jump(true);
  playFrames(185);
  assert.equal(game.getState().jumps, 4);
  game.pause();
  assert.equal(game.jump(true), false);
  playFrames(60);
  assert.equal(game.getState().jumps, 4);
  game.reset();
  assert.equal(game.getState().level, 1);
  assert.equal(game.getState().score, 0);
  game.destroy();
});
