const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const browser = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../Gym/fishing-engine.js'), 'utf8'), browser);
const { classify, create } = browser.window.GymFishing;

const straightArm = [[80, 36], [80, 51], [80, 65], [55, 45], [34, 54], [13, 61]];
const forearm = [[80, 47], [80, 61], [94, 62], [55, 52], [34, 57], [13, 62]];
const upright = [[52, 12], [53, 29], [55, 43], [49, 42], [45, 65], [46, 88]];
const hunched = [[79, 44], [79, 59], [78, 69], [55, 19], [37, 39], [23, 61]];
const kneeling = [[80, 45], [80, 58], [80, 66], [56, 51], [53, 66], [32, 66]];
const lying = [[80, 55], [68, 56], [56, 57], [55, 56], [34, 57], [13, 58]];
const jointIds = [11, 13, 15, 23, 25, 27];

function points(pose, { aspect = 4 / 3, mirror = false, hidden = [] } = {}) {
  const body = [];
  jointIds.forEach((id, index) => {
    const [x, y] = pose[index];
    body[id] = {
      x: 0.5 + (x - 50) * 0.006 * (mirror ? -1 : 1) / aspect,
      y: 0.5 + (y - 50) * 0.006,
      visibility: hidden.includes(id) ? 0.1 : 0.9
    };
  });
  return body;
}

test('side-on forearm and straight-arm planks work in mirrored and portrait video', () => {
  for (const aspect of [4 / 3, 9 / 16]) {
    for (const mirror of [true, false]) {
      const opts = { aspect, mirror };
      for (const pose of [straightArm, forearm]) {
        assert.equal(classify(points(pose, opts), aspect), 'plank');
      }
      assert.equal(classify(points(upright, { ...opts, hidden: [25, 27] }), aspect), 'upright');
      for (const pose of [hunched, kneeling, lying]) {
        assert.equal(classify(points(pose, opts), aspect), 'other');
      }
      for (const hidden of [[11], [23], [25], [27], [13, 15]]) {
        assert.equal(classify(points(forearm, { ...opts, hidden }), aspect), 'unknown');
      }
    }
  }
});

function round(random = () => 0) {
  const phases = [];
  const fish = create({ random, onChange: state => phases.push(state.phase) });
  let now = 0;
  function frames(posture, duration) {
    for (let ms = 0; ms < duration; ms += 50) fish.sample(posture, now += 50);
    return fish.getState();
  }
  function arm() {
    assert.equal(fish.cast(), true);
    assert.equal(frames('plank', 500).phase, 'holding');
  }
  return { fish, phases, frames, arm };
}

test('cast, sustained plank, bite and confirmed rise land one fish per round', () => {
  const { fish, phases, frames } = round();
  const fromCamera = pose => classify(points(pose), 4 / 3);
  const plank = fromCamera(forearm), rise = fromCamera(upright);
  for (let n = 1; n <= 2; n++) {
    assert.equal(fish.cast(), true);
    assert.equal(frames(rise, 1000).phase, 'aiming');
    assert.equal(frames(plank, 250).phase, 'aiming');
    frames('other', 100);
    const cast = frames(plank, 500);
    assert.equal(cast.phase, 'holding');
    assert.equal(cast.targetMs, 4000);
    assert.equal(fish.cast(), false, 'casting again must not replace an active line');
    assert.equal(frames(plank, 3950).phase, 'holding');
    assert.equal(frames(plank, 50).phase, 'bite');
    assert.equal(frames(plank, 2000).catches, n - 1);
    assert.equal(frames('other', 900).phase, 'bite');
    assert.equal(frames(rise, 150).phase, 'bite');
    frames('unknown', 100);
    assert.equal(frames(rise, 400).phase, 'caught');
    assert.equal(frames(rise, 1000).catches, n);
    assert.equal(phases.filter(phase => phase === 'caught').length, n);
  }
  fish.cancel();
  assert.equal(fish.getState().catches, 2);
  fish.reset();
  assert.equal(fish.getState().catches, 0);
});

test('early rising and extended tracking loss cannot catch a fish', () => {
  for (const badPose of ['upright', 'other', 'unknown']) {
    const { fish, frames, arm } = round();
    arm();
    frames('plank', 3900);
    const escaped = frames(badPose, 1500);
    assert.equal(escaped.phase, 'escaped');
    assert.equal(escaped.reason, badPose === 'unknown' ? 'lost' : 'early');
    assert.equal(frames('upright', 1000).catches, 0);
    assert.equal(fish.cast(), true);
    assert.equal(fish.getState().heldMs, 0);
  }
});

test('missing, duplicate or stale observations never advance the bite timer', () => {
  const { fish, frames, arm } = round(() => 1);
  arm();
  assert.equal(fish.getState().targetMs, 8000);
  frames('plank', 1000);
  const before = fish.getState().heldMs;
  frames('unknown', 300);
  frames('plank', 50);
  assert.equal(fish.getState().heldMs, before);
  fish.sample('plank', 1850);
  fish.sample('plank', 1750);
  fish.sample('plank', NaN);
  assert.equal(fish.getState().heldMs, before);
  fish.sample('plank', 2400);
  assert.equal(fish.getState().heldMs, before, 'sparse frames cannot credit unattended time');
  fish.tick(3700);
  assert.equal(fish.getState().reason, 'lost');
  assert.equal(fish.getState().catches, 0);
});

test('brief posture noise at the end of a hold cannot grant a bite during a break', () => {
  const { fish, frames, arm } = round();
  arm();
  frames('plank', 3950);
  frames('other', 100);
  frames('unknown', 150);
  const resumed = frames('plank', 50);
  assert.equal(resumed.phase, 'holding');
  assert.equal(resumed.heldMs, 3950);
  assert.equal(frames('plank', 50).phase, 'bite');
  assert.equal(frames('upright', 200).phase, 'bite');
  assert.equal(frames('other', 200).phase, 'bite');
  assert.equal(frames('upright', 200).phase, 'bite');
  assert.equal(frames('upright', 200).phase, 'caught');
  assert.equal(fish.getState().catches, 1);
});

test('a lost frame stream after the bite and a cancelled round never accept a late rise', () => {
  const { fish, frames, arm } = round();
  arm();
  frames('plank', 4000);
  assert.equal(fish.getState().phase, 'bite');
  fish.sample('upright', 8000);
  assert.equal(fish.getState().phase, 'escaped');
  fish.cast();
  fish.cancel();
  fish.sample('plank', 10000);
  fish.sample('upright', 20000);
  assert.equal(fish.getState().phase, 'idle');
  assert.equal(fish.getState().catches, 0);
});
