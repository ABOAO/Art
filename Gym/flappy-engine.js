(() => {
  'use strict';

  const WIDTH = 360, FLOOR_Y = 156;
  const BIRD_X = 82, BIRD_RADIUS = 6, START_Y = 91;
  const PIPE_WIDTH = 24, PIPE_SPACING = 142, SCROLL_SPEED = 37;
  const GRAVITY = 32, PHYSICS_STEP = 1 / 120;

  function create({ random = Math.random } = {}) {
    let phase, reason, y, vy, score, flaps, distance, elapsed, timeSinceFlap;
    let pipes, pipeCount;

    function addPipe(x) {
      const difficulty = Math.min(1, pipeCount / 10);
      const gapHeight = 100 - Math.round(17 * difficulty);
      const variation = 6 + 10 * difficulty;
      const gapY = pipeCount === 0 ? 83 : Math.round(82 + (random() * 2 - 1) * variation);
      pipes.push({ x, width: PIPE_WIDTH, gapY, gapHeight, passed: false });
      pipeCount++;
    }

    function reset() {
      phase = 'ready';
      reason = null;
      y = START_Y;
      vy = score = flaps = distance = elapsed = timeSinceFlap = 0;
      pipes = [];
      pipeCount = 0;
      addPipe(224);
      addPipe(224 + PIPE_SPACING);
    }

    function flap() {
      if (phase !== 'playing') return false;
      // Extra lift low in the flight lane lets a slower repetition recover.
      // A short stroke high in the lane still lets the player steer down.
      const lift = 40 + (y - START_Y) * 0.52;
      vy = -Math.max(21, Math.min(65, lift));
      flaps++;
      timeSinceFlap = 0;
      return true;
    }

    function start() {
      if (phase !== 'ready') return false;
      phase = 'playing';
      return flap();
    }

    function end(cause) {
      phase = 'over';
      reason = cause;
    }

    function hitPipe(pipe) {
      const dx = Math.max(pipe.x - BIRD_X, BIRD_X - (pipe.x + pipe.width), 0);
      if (dx > BIRD_RADIUS) return false;
      const halfGap = pipe.gapHeight / 2;
      const dy = Math.max(0, halfGap - Math.abs(y - pipe.gapY));
      return dx * dx + dy * dy <= BIRD_RADIUS * BIRD_RADIUS;
    }

    function advance(dt) {
      y += vy * dt + GRAVITY * dt * dt / 2;
      vy += GRAVITY * dt;
      distance += SCROLL_SPEED * dt;
      elapsed += dt;
      timeSinceFlap += dt;
      for (const pipe of pipes) pipe.x -= SCROLL_SPEED * dt;

      if (y + BIRD_RADIUS >= FLOOR_Y) {
        y = FLOOR_Y - BIRD_RADIUS;
        end('floor');
      } else if (y <= BIRD_RADIUS) {
        y = BIRD_RADIUS;
        end('ceiling');
      } else if (pipes.some(hitPipe)) {
        end('pipe');
      }
      if (phase === 'over') return;

      for (const pipe of pipes) {
        if (!pipe.passed && pipe.x + pipe.width < BIRD_X - BIRD_RADIUS) {
          pipe.passed = true;
          score++;
        }
      }
      if (pipes[0].x + PIPE_WIDTH < 0) pipes.shift();
      const last = pipes[pipes.length - 1];
      if (last.x < WIDTH) addPipe(last.x + PIPE_SPACING);
    }

    function step(seconds) {
      if (!Number.isFinite(seconds) || seconds <= 0) return;
      // Splitting gaps between paints keeps a delayed frame from jumping
      // straight past a pipe. All elapsed time is simulated until collision.
      let remaining = seconds;
      while (phase === 'playing' && remaining > 0) {
        const dt = Math.min(remaining, PHYSICS_STEP);
        advance(dt);
        remaining -= dt;
      }
    }

    function getState() {
      return {
        phase, reason, birdX: BIRD_X, birdRadius: BIRD_RADIUS, floorY: FLOOR_Y,
        y, vy, score, flaps, distance, elapsed, timeSinceFlap,
        pipes: pipes.map(pipe => ({ ...pipe }))
      };
    }

    reset();
    return { start, flap, step, reset, getState };
  }

  window.GymFlappy = { create };
})();
