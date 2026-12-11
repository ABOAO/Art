const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

test('an edge fragment moves continuously toward the centre as the portrait grows past the viewport', () => {
  let time = 0, nextFrame, timer;
  const marker = { style: {}, querySelector: () => null };
  const frame = { style: {}, querySelector: () => marker };
  const stage = {
    style: {}, clientWidth: 1200, clientHeight: 720, querySelector: () => frame,
    hasAttribute: () => true, setAttribute() {}, addEventListener() {}
  };
  const browser = vm.createContext({
    window: { matchMedia: () => ({ matches: false }) },
    document: { createElement: () => ({ getContext: () => ({ drawImage() {} }) }) },
    performance: { now: () => time },
    requestAnimationFrame: callback => { nextFrame = callback; return 1; },
    cancelAnimationFrame: () => { nextFrame = undefined; },
    setTimeout: (callback, delay) => { timer = { callback, due: time + delay }; return 1; },
    clearTimeout: () => { timer = undefined; },
    ResizeObserver: class { observe() {} }
  });
  for (const file of ['grains.js', 'viewer.js']) {
    vm.runInContext(readFileSync(join(__dirname, '..', 'SeanPixel', file), 'utf8'), browser);
  }
  const { width, height } = browser.window.SeanGrains;
  const image = { style: {}, naturalWidth: width, naturalHeight: height };
  const viewer = browser.window.SeanViewer.create({ stage, image });
  viewer.overview();
  viewer.flyToPixel(15, height - 20);

  function markerDistance() {
    const x = parseFloat(frame.style.left) + parseFloat(marker.style.left) - stage.clientWidth / 2;
    const y = parseFloat(frame.style.top) + parseFloat(marker.style.top) - stage.clientHeight / 2;
    return Math.hypot(x, y);
  }

  const start = markerDistance();
  let previous = start;
  assert(parseFloat(frame.style.width) < stage.clientWidth);
  while ((nextFrame || timer) && time < 10000) {
    time += 16;
    if (timer && timer.due <= time) {
      const { callback } = timer;
      timer = undefined;
      callback();
    }
    const update = nextFrame;
    nextFrame = undefined;
    update?.(time);
    const current = markerDistance();
    assert(current <= previous + 1e-6, 'fragment moved away from the centre');
    assert(previous - current < start * 0.05, 'fragment jumped between consecutive frames');
    previous = current;
  }
  assert(parseFloat(frame.style.width) > stage.clientWidth);
  assert(previous < 0.01, 'fragment should finish at the centre');
});
