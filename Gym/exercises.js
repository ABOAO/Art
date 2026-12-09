(() => {
  'use strict';

  // Each measurement returns a recognized posture, null while moving between
  // postures, or undefined when the required body landmarks are unavailable.
  function jointAngle(a, b, c) {
    const ax = a.x - b.x, ay = a.y - b.y;
    const cx = c.x - b.x, cy = c.y - b.y;
    const length = Math.hypot(ax, ay) * Math.hypot(cx, cy);
    if (length < 0.0003) return NaN;
    return Math.acos(Math.max(-1, Math.min(1, (ax * cx + ay * cy) / length))) * 180 / Math.PI;
  }

  function sideBend(body, squat) {
    const ids = squat ? [11, 23, 25, 27] : [23, 11, 13, 15];
    let bestScore = 0;
    let bestAngle;
    for (const side of [0, 1]) {
      const joints = ids.map(id => body[id + side]);
      if (!joints.every(Boolean)) continue;
      const score = Math.min(...joints.map(p => p.visibility));
      if (score <= bestScore) continue;
      const [anchor, a, b, c] = joints;
      if (squat) {
        if (anchor.y >= a.y || a.y >= c.y) continue;
      } else if (Math.abs(anchor.x - a.x) < Math.abs(anchor.y - a.y) * 1.1 || c.y <= a.y) {
        continue;
      }
      const angle = jointAngle(a, b, c);
      if (Number.isFinite(angle)) {
        bestAngle = angle;
        bestScore = score;
      }
    }
    if (bestAngle === undefined) return;
    if (bestAngle >= (squat ? 155 : 150)) return 'neutral';
    return bestAngle <= (squat ? 115 : 112) ? 'active' : null;
  }

  function uprightTorso(body) {
    const [ls, rs, lh, rh] = [body[11], body[12], body[23], body[24]];
    if (!ls || !rs || !lh || !rh) return;
    const height = (lh.y + rh.y - ls.y - rs.y) / 2;
    const lean = Math.abs(lh.x + rh.x - ls.x - rs.x) / 2;
    if (height < 0.045 || lean > height * 0.85) return;
    return { height, width: Math.abs(ls.x - rs.x) };
  }

  function frontTorso(body) {
    const torso = uprightTorso(body);
    if (torso && torso.width >= torso.height * 0.32) return torso;
  }

  function overheadReach(body) {
    const torso = frontTorso(body);
    if (!torso || ![13, 14, 15, 16].every(id => body[id])) return;
    const arms = [0, 1];
    const down = arms.every(i => body[15 + i].y >= body[11 + i].y + torso.height * 0.48);
    if (down) return 'neutral';
    const overhead = arms.every(i => {
      const shoulder = body[11 + i], elbow = body[13 + i], wrist = body[15 + i];
      const aboveShoulder = shoulder.y - elbow.y;
      const extended = aboveShoulder >= torso.height * 0.24 || jointAngle(shoulder, elbow, wrist) >= 130;
      return extended && aboveShoulder >= -torso.height * 0.10 && shoulder.y - wrist.y >= torso.height * 0.55;
    });
    return overhead ? 'active' : null;
  }

  function jumpingJack(body) {
    const torso = frontTorso(body);
    if (!torso || ![15, 16, 27, 28].every(id => body[id])) return;
    if (body[27].y <= body[23].y || body[28].y <= body[24].y) return;
    const span = Math.abs(body[27].x - body[28].x);
    const armsDown = [0, 1].every(i => body[15 + i].y >= body[11 + i].y + torso.height * 0.45);
    if (armsDown && span <= Math.max(torso.width * 1.08, torso.height * 0.52)) return 'neutral';
    const armsUp = [0, 1].every(i => body[15 + i].y <= body[11 + i].y - torso.height * 0.15);
    return armsUp && span >= Math.max(torso.width * 1.42, torso.height * 1.02) ? 'active' : null;
  }

  function highKnee(body) {
    const torso = frontTorso(body);
    if (!torso || ![25, 26, 27, 28].every(id => body[id])) return;
    const knees = [body[25], body[26]];
    const clearKnees = knees.every(p => p.visibility >= 0.32);
    const kneeDrop = [0, 1].map(i => (body[25 + i].y - body[23 + i].y) / torso.height);
    if (clearKnees && kneeDrop.every(drop => drop >= 0.60)) return 'neutral';
    for (const side of [0, 1]) {
      const other = 1 - side;
      if (knees[other].visibility < 0.32 || kneeDrop[other] < 0.60) continue;
      const footLift = (body[27 + other].y - body[27 + side].y) / torso.height;
      // In a frontal view the raised shin can hide the knee. A weaker knee
      // estimate still needs a high thigh AND a clear foot at the other knee.
      const ankle = body[27 + side];
      const corroborated = knees[side].visibility < 0.32 && ankle.visibility >= 0.38 &&
        ankle.y <= knees[other].y + torso.height * 0.06 && footLift >= 0.55 && kneeDrop[side] <= 0.45;
      if ((clearKnees && kneeDrop[side] <= 0.36 && footLift >= 0.20) || corroborated) {
        return side === 0 ? 'left-knee' : 'right-knee';
      }
    }
    return clearKnees ? null : undefined;
  }

  function lunge(body) {
    const torso = uprightTorso(body);
    if (!torso || ![25, 26, 27, 28].every(id => body[id])) return;
    const feet = [body[27], body[28]];
    if (feet.some((ankle, i) => ankle.y <= body[23 + i].y)) return;
    const angles = [0, 1].map(i => jointAngle(body[23 + i], body[25 + i], feet[i]));
    if (!angles.every(Number.isFinite)) return;
    if (Math.min(...angles) >= 145 && Math.max(...angles) >= 150) return 'neutral';
    // A side-on split places the feet much farther apart than the hips in
    // the image. Combined with two bent knees it rejects an ordinary squat.
    const stride = Math.abs(feet[0].x - feet[1].x);
    const hipWidth = Math.abs(body[23].x - body[24].x);
    const split = stride >= Math.max(torso.height * 0.72, hipWidth * 2);
    const rearKneeForward = feet.some((ankle, i) => {
      const towardsOtherFoot = Math.sign(feet[1 - i].x - ankle.x);
      return (body[25 + i].x - ankle.x) * towardsOtherFoot >= torso.height * 0.24;
    });
    // The rear heel rises and the two feet are at different depths. Judge
    // support from the legs themselves rather than matching ankle heights.
    const legsBelowHips = feet.every((ankle, i) => ankle.y - body[23 + i].y >= torso.height * 0.24);
    const supportingShin = feet.some((ankle, i) => ankle.y - body[25 + i].y >= torso.height * 0.40);
    return split && rearKneeForward && legsBelowHips && supportingShin &&
      Math.min(...angles) <= 119 && Math.max(...angles) <= 152 ? 'active' : null;
  }

  const exercises = {
    squat: {
      name: '深蹲', guide: '側身站直，蹲下再站起。',
      align: '側身入鏡，讓肩膀到腳踝清楚可見', initial: '先側身站直，準備開始深蹲',
      ready: '已就位，屈膝下蹲', active: '站起來就會跳躍', measure: body => sideBend(body, true)
    },
    pushup: {
      name: '伏地挺身', guide: '側身撐地，降低身體再撐直手臂。',
      align: '側身入鏡，讓肩膀、手腕和髖部清楚可見', initial: '先側身撐地，伸直手臂',
      ready: '已就位，彎曲手肘降低身體', active: '撐起身體就會跳躍', measure: body => sideBend(body, false)
    },
    jumpingJack: {
      name: '開合跳', guide: '面向鏡頭，跳開雙腳並舉手，再併腳放下雙手。',
      align: '正面入鏡，讓雙手和雙腳都在畫面內', initial: '先併腳站好，雙手自然垂下',
      ready: '已就位，跳開雙腳並舉起雙手', active: '併腳並放下雙手就會跳躍', measure: jumpingJack
    },
    highKnee: {
      name: '原地抬膝', guide: '面向鏡頭，單膝抬近腰部再放下，每腳算一次。',
      align: '正面站立，讓髖部、雙膝和雙腳都入鏡', initial: '先站好，雙腳落地',
      ready: '已就位，將一側膝蓋抬近腰部', active: '放下抬起的腳就會跳躍', measure: highKnee
    },
    overheadReach: {
      name: '雙手上舉', guide: '正面坐好或站好，雙手舉過頭頂再放下。',
      align: '正面入鏡，讓髖部、肩膀、手肘和手腕清楚可見', initial: '先放下雙手，讓手腕低於胸口',
      ready: '已就位，將雙手舉過頭頂', active: '雙手放回身旁就會跳躍', measure: overheadReach
    },
    lunge: {
      name: '弓箭步', guide: '斜側身，一腳在前、一腳在後，雙膝下沉再站直。',
      align: '斜側身入鏡，讓兩邊的膝蓋和腳踝清楚可見', initial: '先伸直雙腿，讓兩腳都入鏡',
      ready: '已就位，前後分腿並彎曲雙膝', active: '伸直雙腿就會跳躍', measure: lunge
    }
  };

  function create(mode) {
    let exercise, phase, candidate, since, lastSeen, holdMs, lostMs;
    function reset(nextMode = mode) {
      mode = Object.hasOwn(exercises, nextMode) ? nextMode : 'squat';
      exercise = exercises[mode];
      const sideBendMode = mode === 'squat' || mode === 'pushup';
      holdMs = sideBendMode ? 85 : 60;
      lostMs = sideBendMode ? 950 : 700;
      phase = 'initial';
      candidate = null;
      lastSeen = null;
    }
    reset();

    function update(points, aspect, now) {
      if (lastSeen !== null && now - lastSeen > lostMs) reset();
      const body = [];
      if (Number.isFinite(aspect) && aspect > 0) {
        // Correct the camera aspect before computing horizontal spans and angles.
        points.forEach((p, id) => {
          const minVisibility = mode === 'highKnee' && (id === 25 || id === 26) ? 0.18 : 0.32;
          if (p && p.visibility >= minVisibility && Number.isFinite(p.x) && Number.isFinite(p.y)) {
            body[id] = { x: p.x * aspect, y: p.y, visibility: p.visibility };
          }
        });
      }
      const posture = exercise.measure(body);
      if (posture === undefined) {
        candidate = null;
        return { state: 'align', text: exercise.align, rep: false };
      }
      lastSeen = now;
      let rep = false;
      if (posture === null || candidate !== posture) {
        candidate = posture;
        since = now;
      } else if (now - since >= holdMs) {
        if (phase !== posture && (phase !== 'initial' || posture === 'neutral')) {
          // Switching directly between raised knees also finishes the previous
          // lift: the opposite leg is required to be down before either qualifies.
          rep = phase !== 'initial' && phase !== 'neutral';
          phase = posture;
        }
      }
      if (phase === 'initial') return { state: 'align', text: exercise.initial, rep };
      if (phase === 'neutral') return { state: 'ready', text: exercise.ready, rep };
      return { state: 'down', text: exercise.active, rep };
    }
    return { reset, update };
  }

  window.GymExercises = exercises;
  window.GymRepTracker = { create };
})();
