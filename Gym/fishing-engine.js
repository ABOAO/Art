(() => {
  'use strict';

  const SETTLE_MS = 450;
  const RISE_MS = 350;
  const BREAK_GRACE_MS = 400;
  const FRAME_GAP_MS = 350;
  const LOST_MS = 1200;

  function straightJoint(a, b, c) {
    const ax = a.x - b.x, ay = a.y - b.y;
    const cx = c.x - b.x, cy = c.y - b.y;
    const length = Math.hypot(ax, ay) * Math.hypot(cx, cy);
    // The projected joint must open beyond 145 degrees.
    return length > 0.00025 && (ax * cx + ay * cy) / length <= -0.819;
  }

  function assessSide(body, side) {
    const [shoulder, elbow, wrist, hip, knee, ankle] = [11, 13, 15, 23, 25, 27].map(id => body[id + side]);
    if (!shoulder || !hip) return 'unknown';
    const dx = hip.x - shoulder.x, dy = hip.y - shoulder.y;
    const torso = Math.hypot(dx, dy);
    if (torso < 0.055) return 'unknown';
    // A vertical trunk is sufficient for sitting or kneeling up after a bite.
    if (dy > Math.abs(dx) * 1.5) return 'upright';
    if (!knee || !ankle || (!elbow && !wrist)) return 'unknown';

    const bodyDx = ankle.x - shoulder.x, bodyDy = ankle.y - shoulder.y;
    const extended = straightJoint(shoulder, hip, knee) && straightJoint(hip, knee, ankle);
    const horizontal = Math.abs(dy) <= Math.abs(dx) * 0.72 &&
      Math.abs(bodyDy) <= Math.abs(bodyDx) * 0.66 && Math.abs(bodyDx) > torso * 1.65;
    const supported = [elbow, wrist].some(joint => joint &&
      joint.y - shoulder.y >= torso * 0.34 && Math.abs(joint.x - shoulder.x) <= torso * 1.12);
    return extended && horizontal && supported ? 'plank' : 'other';
  }

  function classify(points, aspect) {
    if (!Array.isArray(points) || !Number.isFinite(aspect) || aspect <= 0) return 'unknown';
    // Use frame-height units on both axes before comparing angles and distances.
    const body = points.map(p => p && p.visibility >= 0.32 && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 ?
      { x: p.x * aspect, y: p.y } : null);
    const sides = [assessSide(body, 0), assessSide(body, 1)];
    if (sides.includes('plank') && !sides.includes('upright')) return 'plank';
    if (sides.includes('upright') && !sides.includes('plank')) return 'upright';
    return sides.includes('other') ? 'other' : 'unknown';
  }

  function create({ onChange, random = Math.random } = {}) {
    let state = { phase: 'idle', posture: 'unknown', heldMs: 0, targetMs: 0, catches: 0, reason: null };
    let lastFrame = null, lastKnown = null, postureSince = null, lastPlank = null;
    const getState = () => ({ ...state });

    function emit() { onChange?.(getState()); }

    function startPhase(phase, catches) {
      state = { phase, posture: 'unknown', heldMs: 0, targetMs: 0, catches, reason: null };
      lastFrame = lastKnown = postureSince = lastPlank = null;
      emit();
    }

    function cast() {
      if (!['idle', 'caught', 'escaped'].includes(state.phase)) return false;
      startPhase('aiming', state.catches);
      return true;
    }

    function cancel() { startPhase('idle', state.catches); }
    function reset() { startPhase('idle', 0); }

    // The watchdog only detects a stalled stream. Hold time always comes from
    // consecutive observed plank frames, never from animation ticks or a timeout.
    function tick(now) {
      if (state.phase !== 'holding' && state.phase !== 'bite') return;
      if (lastKnown !== null && now - lastKnown >= LOST_MS) {
        state.phase = 'escaped';
        state.reason = 'lost';
        state.posture = 'unknown';
        emit();
      }
    }

    function sample(posture, now = performance.now()) {
      if (state.phase === 'idle' || state.phase === 'caught' || state.phase === 'escaped') return;
      if (!Number.isFinite(now) || (lastFrame !== null && now <= lastFrame)) return;
      tick(now);
      if (state.phase === 'escaped') return;
      const gap = lastFrame === null ? Infinity : now - lastFrame;
      const previous = state.posture;
      const changed = posture !== previous;
      if (changed || gap > FRAME_GAP_MS) postureSince = now;
      lastFrame = now;
      if (posture !== 'unknown') lastKnown = now;
      state.posture = posture;

      if (state.phase === 'aiming') {
        if (posture === 'plank' && now - postureSince >= SETTLE_MS) {
          state.phase = 'holding';
          state.targetMs = Math.round(4000 + Math.min(1, Math.max(0, random())) * 4000);
          lastPlank = now;
          emit();
        } else if (changed) emit();
        return;
      }

      if (state.phase === 'holding') {
        if (posture === 'plank') {
          lastPlank = now;
          if (!changed && gap <= FRAME_GAP_MS) {
            state.heldMs = Math.min(state.targetMs, state.heldMs + gap);
            if (state.heldMs >= state.targetMs) state.phase = 'bite';
          }
        } else if (posture !== 'unknown' && now - lastPlank >= BREAK_GRACE_MS) {
          state.phase = 'escaped';
          state.reason = 'early';
        }
        if (changed || posture === 'plank' || state.phase === 'escaped') emit();
        return;
      }

      if (posture === 'upright' && now - postureSince >= RISE_MS) {
        state.phase = 'caught';
        state.catches++;
        emit();
      } else if (changed) emit();
    }

    return { cast, sample, tick, cancel, reset, getState };
  }

  window.GymFishing = { create, classify };
})();
