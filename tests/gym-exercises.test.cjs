const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const browser = { window: {} };
const filename = path.join(__dirname, '../Gym/exercises.js');
vm.runInNewContext(fs.readFileSync(filename, 'utf8'), browser, { filename });
const { GymRepTracker } = browser.window;

// Each row holds a left and right joint in body-space units. X is relative
// to the image centre. Y increases towards the floor. Project into camera
// coordinates only after constructing the body so different aspect ratios
// represent the same exercise rather than different limb angles.
const joints = { shoulders: 11, elbows: 13, wrists: 15, hips: 23, knees: 25, ankles: 27 };
const standing = {
  shoulders: [-9, 28, 9, 28], elbows: [-10, 41, 10, 41], wrists: [-10, 54, 10, 54],
  hips: [-6, 52, 6, 52], knees: [-6, 70, 6, 70], ankles: [-6, 89, 6, 89]
};
const sideStanding = {
  shoulders: [-2, 28, 2, 28], elbows: [-2, 41, 2, 41], wrists: [-2, 54, 2, 54],
  hips: [-2, 52, 2, 52], knees: [-2, 70, 2, 70], ankles: [-2, 89, 2, 89]
};
const squatting = {
  shoulders: [-4, 44, 0, 44], elbows: [5, 52, 9, 52], wrists: [16, 48, 20, 48],
  hips: [-13, 68, -9, 68], knees: [5, 68, 9, 68], ankles: [2, 87, 6, 87]
};
const plank = {
  shoulders: [22, 46, 24, 46], elbows: [22, 60, 24, 60], wrists: [22, 74, 24, 74],
  hips: [-2, 54, 0, 54], knees: [-20, 61, -18, 61], ankles: [-38, 69, -36, 69]
};
const lowPlank = {
  ...plank, shoulders: [20, 60, 22, 60], hips: [-4, 64, -2, 64],
  elbows: [7, 60, 9, 60], wrists: [9, 74, 11, 74]
};
const armsUp = { elbows: [-13, 15, 13, 15], wrists: [-15, 2, 15, 2] };
const legsOpen = { knees: [-14, 69, 14, 69], ankles: [-23, 86, 23, 86] };
const highLeft = { ...standing, knees: [-14, 50, 6, 70], ankles: [-16, 69, 6, 89] };
const highRight = { ...standing, knees: [-6, 70, 14, 50], ankles: [-6, 89, 16, 69] };
const splitLow = {
  shoulders: [-2, 43, 2, 43], elbows: [-4, 54, 0, 54], wrists: [2, 63, 6, 63],
  hips: [-2, 68, 2, 68], knees: [15, 68, -8, 84], ankles: [15, 87, -26, 88]
};
const exercises = {
  squat: [sideStanding, squatting],
  pushup: [plank, lowPlank],
  jumpingJack: [standing, { ...standing, ...armsUp, ...legsOpen }],
  highKnee: [standing, highLeft],
  overheadReach: [standing, { ...standing, ...armsUp }],
  lunge: [sideStanding, splitLow]
};

function landmarks(pose, aspect, mirrored, hidden) {
  const scale = Math.min(1, aspect) * 0.009;
  const points = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
  function project(id, x, y) {
    points[id] = {
      x: 0.5 + (mirrored ? -1 : 1) * x * scale / aspect,
      y: 0.5 + (y - 50) * scale, visibility: hidden.includes(id) ? 0.05 : (pose.confidence?.[id] ?? 0.97)
    };
  }
  const [sx, sy, rx, ry] = pose.shoulders;
  project(0, (sx + rx) / 2, (sy + ry) / 2 - 9);
  for (const [name, first] of Object.entries(joints)) {
    const [lx, ly, rx, ry] = pose[name];
    project(first, lx, ly);
    project(first + 1, rx, ry);
  }
  return points;
}

function camera(mode, aspect = 4 / 3, mirrored = false) {
  const tracker = GymRepTracker.create(mode);
  let now = 0;
  let count = 0;
  // 15 fps matches the upper end of the production inference loop.
  function hold(pose, frames = 5, hidden = []) {
    const points = landmarks(pose, aspect, mirrored, hidden);
    for (let i = 0; i < frames; i++) {
      now += 1000 / 15;
      if (tracker.update(points, aspect, now).rep) count++;
    }
    return count;
  }
  function move(from, to) {
    for (const fraction of [0.25, 0.5, 0.75]) {
      const pose = {};
      for (const joint of Object.keys(joints)) {
        pose[joint] = from[joint].map((start, i) => start + (to[joint][i] - start) * fraction);
      }
      hold(pose, 1);
    }
  }
  return { hold, move, reset: next => tracker.reset(next) };
}

for (const [mode, [rest, active]] of Object.entries(exercises)) {
  test(mode + ' counts each return once in landscape and mirrored portrait video', () => {
    for (const [aspect, mirrored] of [[16 / 9, false], [9 / 16, true]]) {
      const cam = camera(mode, aspect, mirrored);
      assert.equal(cam.hold(active), 0, 'starting midway is not a complete repetition');
      assert.equal(cam.hold(rest), 0);
      assert.equal(cam.hold(active, 1), 0);
      assert.equal(cam.hold(rest), 0, 'one noisy frame must not arm a repetition');
      assert.equal(cam.hold(active, 16), 0);
      assert.equal(cam.hold(rest, 16), 1);
      cam.move(rest, active);
      assert.equal(cam.hold(active), 1);
      cam.move(active, rest);
      assert.equal(cam.hold(rest), 2);
    }
  });
}

test('briefly or persistently missing required joints cannot finish a new exercise', () => {
  const hiddenByMode = { jumpingJack: [27], highKnee: [25, 26], overheadReach: [15], lunge: [27, 28] };
  for (const [mode, hidden] of Object.entries(hiddenByMode)) {
    const [rest, active] = exercises[mode];
    const cam = camera(mode);
    cam.hold(rest);
    cam.hold(active, 10, hidden);
    assert.equal(cam.hold(rest), 0, mode + ' must see the active pose');
    cam.hold(active);
    cam.hold(rest, 22, hidden);
    assert.equal(cam.hold(rest), 0, mode + ' must re-arm after losing the subject');
    cam.hold(active);
    assert.equal(cam.hold(rest), 1);
  }
});

test('switching exercises or re-aligning midway discards the previous repetition', () => {
  const cam = camera('jumpingJack');
  cam.hold(standing);
  cam.hold(exercises.jumpingJack[1]);
  cam.reset('overheadReach');
  assert.equal(cam.hold(standing), 0);
  cam.hold(exercises.overheadReach[1]);
  cam.reset('overheadReach');
  assert.equal(cam.hold(standing), 0);
  cam.hold(exercises.overheadReach[1]);
  assert.equal(cam.hold(standing), 1);
});

test('opening only arms or only feet does not trigger a jumping jack', () => {
  const cam = camera('jumpingJack');
  cam.hold(standing);
  cam.hold(exercises.overheadReach[1]);
  assert.equal(cam.hold(standing), 0);
  cam.hold({ ...standing, ...legsOpen });
  assert.equal(cam.hold(standing), 0);
  cam.hold(exercises.jumpingJack[1]);
  assert.equal(cam.hold(standing), 1);
});

test('seated overhead reaches count on return with both legs outside the camera frame', () => {
  const cam = camera('overheadReach');
  const hiddenLegs = [25, 26, 27, 28];
  const seated = {
    shoulders: [-9, 43, 9, 43], hips: [-7, 66, 7, 66],
    elbows: [-12, 54, 12, 54], wrists: [-15, 62, 15, 62],
    knees: [-10, 67, 10, 67], ankles: [-10, 87, 10, 87]
  };
  const raised = { ...seated, elbows: [-13, 31, 13, 31], wrists: [-15, 17, 15, 17] };
  assert.equal(cam.hold(seated, 5, hiddenLegs), 0);
  assert.equal(cam.hold(raised, 30, hiddenLegs), 0);
  assert.equal(cam.hold(seated, 30, hiddenLegs), 1);
  assert.equal(cam.hold(raised, 30, hiddenLegs), 1);
  assert.equal(cam.hold(seated, 30, hiddenLegs), 2);
});

test('partial reaches, a shallow knee lift and a squat in lunge mode do not count', () => {
  const oneArm = {
    ...standing, elbows: [-13, 15, 10, 41], wrists: [-15, 2, 10, 54]
  };
  const goalpostArms = {
    ...standing, elbows: [-22, 28, 22, 28], wrists: [-22, 14, 22, 14]
  };
  const shallowLift = { ...standing, knees: [-7, 68, 6, 70], ankles: [-9, 86, 6, 89] };
  const heelKick = { ...standing, ankles: [-8, 65, 6, 89] };
  const wideSquat = {
    ...standing, shoulders: [-9, 39, 9, 39], hips: [-7, 62, 7, 62],
    knees: [-23, 68, 23, 68], ankles: [-21, 87, 21, 87]
  };
  const partials = [
    ['overheadReach', oneArm], ['overheadReach', goalpostArms], ['highKnee', shallowLift],
    ['highKnee', heelKick], ['lunge', squatting], ['lunge', wideSquat]
  ];
  for (const [mode, partial] of partials) {
    const [rest] = exercises[mode];
    const cam = camera(mode);
    cam.hold(rest);
    cam.hold(partial);
    assert.equal(cam.hold(rest), 0, mode);
  }
});

test('high knees count once per leg even when the camera samples right across a change of foot', () => {
  for (const [first, second] of [[highLeft, highRight], [highRight, highLeft]]) {
    const cam = camera('highKnee');
    cam.hold(standing);
    assert.equal(cam.hold(first), 0);
    assert.equal(cam.hold(second), 1);
    assert.equal(cam.hold(standing), 2);
  }
});

test('an oblique lunge can finish with the raised rear heel projected above the front ankle', () => {
  const cam = camera('lunge');
  const obliqueLunge = {
    ...splitLow, shoulders: [-5, 42, 5, 43], hips: [-4, 66, 5, 66],
    knees: [15, 67, -11, 80], ankles: [15, 88, -30, 76]
  };
  cam.hold(sideStanding);
  assert.equal(cam.hold(obliqueLunge), 0);
  assert.equal(cam.hold(sideStanding), 1);
});

test('a foreshortened high knee needs a clearly raised ankle and a visible supporting knee', () => {
  const cam = camera('highKnee');
  const raised = {
    ...standing, knees: [-6, 61, 6, 70], ankles: [-4, 69, 6, 89], confidence: { 25: 0.26 }
  };
  cam.hold(standing);
  for (const insufficient of [
    { ...raised, ankles: [-4, 79, 6, 89] },
    { ...raised, confidence: { 25: 0.26, 27: 0.25 } },
    { ...raised, confidence: { 25: 0.26, 26: 0.25 } }
  ]) {
    cam.hold(insufficient);
    assert.equal(cam.hold(standing), 0);
  }
  assert.equal(cam.hold(raised, 16), 0);
  assert.equal(cam.hold(standing), 1);
});
