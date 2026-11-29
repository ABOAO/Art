const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
function load(file, extras = {}) {
  const window = {};
  const context = vm.createContext({ window, ...extras });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
  return context.window;
}
const { Point, Stick, World } = load('SadWheels/engine.js').ENGINE;
const { Fluid } = load('SplashInk/fluid.js');
const { STOCKS } = load('SadWheels/stocks.js');
const close = (actual, expected, tolerance = 1e-6) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} should be near ${expected}`);

test('distance constraints converge exactly while preserving center of mass', () => {
  const a = new Point(0, 0, { mass: 1 }), b = new Point(20, 0, { mass: 3 });
  const before = (a.x * a.mass + b.x * b.mass) / 4;
  new Stick(a, b, { len: 10 }).solve();
  close(b.x - a.x, 10); close((a.x * a.mass + b.x * b.mass) / 4, before);
});
test('a pinned endpoint stays fixed and the free endpoint gets the whole correction', () => {
  const a = new Point(0, 0, { pinned: true }), b = new Point(20, 0);
  new Stick(a, b, { len: 10 }).solve(); close(a.x, 0); close(b.x, 10);
});
test('gravity accelerates light and heavy points equally', () => {
  const world = new World({ gravity: 0.5 });
  const light = world.add(new Point(0, 0, { mass: 1 }));
  const heavy = world.add(new Point(20, 0, { mass: 100 }));
  for (let i = 0; i < 30; i++) world.step();
  close(light.y, heavy.y); close(light.vy, heavy.vy);
});
test('pinned points are not displaced by ground contacts', () => {
  const world = new World({ terrainY: () => 0 });
  const point = world.add(new Point(0, 100, { pinned: true })); world.step(); close(point.y, 100);
});
test('a resting wheel stays above a slope and does not acquire explosive bounce', () => {
  const world = new World({ terrainY: x => x * 0.25, gravity: 0.5 });
  const point = world.add(new Point(0, -20, { r: 20, bounce: 0.04, rollingFriction: 0.994 }));
  for (let i = 0; i < 600; i++) world.step();
  const [nx, ny] = world.normalAt(point.x);
  assert.ok((point.y - world.terrainY(point.x)) * ny >= point.r - 0.1);
  assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y));
  assert.ok(Math.hypot(point.vx, point.vy) < 25);
});
test('broken constraints no longer pull detached parts back', () => {
  const a = new Point(0, 0), b = new Point(30, 0);
  const stick = new Stick(a, b, { len: 10, breakAt: 0.5 }); stick.solve();
  assert.equal(stick.broken, true); close(a.x, 0); close(b.x, 30);
});
test('fluid pigment decay follows elapsed time at 30, 60 and 120 Hz', () => {
  const results = [30, 60, 120].map(fps => {
    const f = new Fluid(12, 12); f.dye[0].fill(1);
    for (let i = 0; i < fps; i++) f.step(1 / fps);
    return f.dye[0][f.ix(6, 6)];
  });
  close(results[0], results[1], 1e-5); close(results[1], results[2], 1e-5);
});
test('flow retains finite, nonnegative pigment after strong stirring near tray edges', () => {
  const f = new Fluid(24, 16);
  f.splatDye(2, 2, [1, 0.3, 0.6], 1, 2); f.splatVel(2, 2, 90, -90, 4);
  for (let i = 0; i < 180; i++) f.step(1 / 60);
  for (const field of [f.u, f.v, ...f.dye]) for (const value of field) assert.ok(Number.isFinite(value));
  for (const field of f.dye) for (const value of field) assert.ok(value >= 0);
});
test('a zero or invalid fluid time step cannot mutate or poison the simulation', () => {
  const f = new Fluid(8, 8); f.splatDye(4, 4, [1, 1, 1], 1, 2);
  const before = f.dye[0].slice(); f.step(0); f.step(NaN); f.step(-1);
  assert.deepEqual(f.dye[0], before);
});
test('ticker searches resolve names without inventing an invalid custom symbol', () => {
  const matches = STOCKS.search('TW', '台積電');
  assert.equal(matches.length, 1); assert.equal(matches[0].sym, '2330');
  assert.equal(STOCKS.search('US', 'Apple')[0].sym, 'AAPL');
  assert.equal(STOCKS.search('TW', '<img src=x onerror=alert(1)>').length, 0);
});
test('custom symbols support numeric Taiwan tickers and US share classes', () => {
  assert.equal(STOCKS.isValidSymbol('TW', '006208.TW'), true);
  assert.equal(STOCKS.isValidSymbol('US', 'BRK-B'), true);
  assert.equal(STOCKS.isValidSymbol('US', 'Apple Inc'), false);
  assert.equal(STOCKS.search('TW', '9999')[0].sym, '9999');
});
test('simulation data is repeatable and clearly identified', () => {
  const first = STOCKS.generate('TW', '2330', 'M');
  const second = STOCKS.generate('TW', '2330', 'M');
  assert.deepEqual(first.prices, second.prices); assert.equal(first.source, 'sim');
  assert.ok(first.prices.every(price => Number.isFinite(price) && price > 0));
});
test('shared clocks freeze on pause and discard elapsed background time on resume', () => {
  const handlers = new Map();
  const document = { hidden: false, currentScript: { src: 'http://localhost/shared/art-runtime.js' }, addEventListener: (name, fn) => handlers.set(name, fn) };
  const runtime = load('shared/art-runtime.js', { document, URL, performance: { now: () => 0 }, matchMedia: () => ({ matches: false }), devicePixelRatio: 1, window: { addEventListener() {} } });
  // The runtime uses the supplied window; load() returns that object.
  const ticker = runtime.ArtRuntime.createClock();
  close(ticker(0).time, 0); close(ticker(16).dt, 0.016);
  document.hidden = true; close(ticker(5000).dt, 0);
  document.hidden = false; close(ticker(10000).dt, 0); close(ticker(10016).time, 0.032);
});

test('pausing cancels the frame request and resuming starts exactly one fresh frame', () => {
  const document = new EventTarget();
  document.currentScript = { src: 'http://localhost/shared/art-runtime.js' };
  document.hidden = false;
  const frames = new Map();
  let requestId = 0;
  const { ArtRuntime } = load('shared/art-runtime.js', {
    document, URL, CustomEvent, window: new EventTarget(),
    requestAnimationFrame(callback) { frames.set(++requestId, callback); return requestId; },
    cancelAnimationFrame(id) { frames.delete(id); }
  });
  const clock = ArtRuntime.createClock();
  const steps = [];
  ArtRuntime.startAnimation(now => steps.push(clock(now).dt));
  function displayFrame(now) {
    assert.equal(frames.size, 1);
    const [id, callback] = frames.entries().next().value;
    frames.delete(id);
    callback(now);
  }
  displayFrame(0);
  displayFrame(16);
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(frames.size, 0);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  document.dispatchEvent(new Event('visibilitychange'));
  displayFrame(9000);
  displayFrame(9016);
  assert.deepEqual(steps, [0, 0.016, 0, 0.016]);
});
