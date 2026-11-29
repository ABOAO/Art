"use strict";

/* SplashInk — 墨流 main: rendering, pointer, palette, auto performance. */

(function () {
  const canvas = document.getElementById("ink");
  const ctx = canvas.getContext("2d");
  const hintEl = document.getElementById("hint");
  const autoBtn = document.getElementById("autoBtn");
  const washBtn = document.getElementById("washBtn");

  /* ---------- palette ---------- */

  const PALETTE = [
    { name: "墨黑", hex: "#322b25" },
    { name: "胭脂", hex: "#b8453a" },
    { name: "靛青", hex: "#3d6b9e" },
    { name: "松綠", hex: "#47755c" },
    { name: "棕赭", hex: "#92603a" },
  ];

  function hexToAbsorb(hex) {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    return [1 - r, 1 - g, 1 - b];
  }

  const pigments = PALETTE.map((color) => hexToAbsorb(color.hex));
  let currentColor = 0;

  /* ---------- simulation ---------- */

  const LONG_SIDE = matchMedia("(pointer: coarse)").matches ? 252 : 360;
  let fluid, simW, simH, simImage, columnDrift;

  function initSim() {
    const vw = Math.max(320, window.innerWidth);
    const vh = Math.max(320, window.innerHeight);
    if (vw >= vh) {
      simW = LONG_SIDE;
      simH = Math.max(96, Math.round(LONG_SIDE * vh / vw));
    } else {
      simH = LONG_SIDE;
      simW = Math.max(96, Math.round(LONG_SIDE * vw / vh));
    }
    fluid = new Fluid(simW, simH);
    columnDrift = new Float32Array(simW + 1);
    simImage = ctx.createImageData(simW, simH);
    /* opaque alpha once */
    const px = simImage.data;
    for (let i = 3; i < px.length; i += 4) px[i] = 255;
  }

  function resizeCanvas() {
    canvas.width = simW;
    canvas.height = simH;
  }

  /* paper tone (slightly warm) */
  const PAPER = [243, 237, 224];
  // Quantize absorption finely enough to stay within one 8-bit color level.
  const absorptionScale = 512;
  const darkest = absorptionScale * 8;
  const paperTones = PAPER.map((value) => Uint8ClampedArray.from(
    { length: darkest + 1 }, (_, i) => value * Math.exp(-i / absorptionScale)
  ));

  function render() {
    const px = simImage.data;
    const dR = fluid.dye[0], dG = fluid.dye[1], dB = fluid.dye[2];
    const W = simW + 2;
    let p = 0;
    for (let j = 1; j <= simH; j++) {
      let idx = 1 + W * j;
      for (let i = 1; i <= simW; i++, idx++, p += 4) {
        px[p] = paperTones[0][Math.min(darkest, Math.round(dR[idx] * absorptionScale))];
        px[p + 1] = paperTones[1][Math.min(darkest, Math.round(dG[idx] * absorptionScale))];
        px[p + 2] = paperTones[2][Math.min(darkest, Math.round(dB[idx] * absorptionScale))];
      }
    }
    ctx.putImageData(simImage, 0, 0);
  }

  /* ---------- scripted intro composition ---------- */

  const eventQueue = []; // {t, x, y, dx, dy, color, amount, radius}

  function queueStroke(pts, colorIdx, start, duration, amount, radius) {
    const absorb = pigments[colorIdx];
    const steps = 26;
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const seg = Math.min(pts.length - 2, Math.floor(f * (pts.length - 1)));
      const lf = f * (pts.length - 1) - seg;
      const a = pts[seg], b = pts[seg + 1];
      const x = (a[0] + (b[0] - a[0]) * lf) * simW;
      const y = (a[1] + (b[1] - a[1]) * lf) * simH;
      const dx = (b[0] - a[0]) * simW * 2.2;
      const dy = (b[1] - a[1]) * simH * 2.2;
      eventQueue.push({
        t: start + duration * f,
        x, y, dx, dy,
        absorb,
        amount: amount * (0.7 + 0.6 * Math.sin(f * Math.PI)),
        radius: radius,
      });
    }
    eventQueue.sort((a, b) => a.t - b.t);
  }

  function spiralPts(cx, cy, r0, r1, a0, a1, n) {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const r = r0 + (r1 - r0) * f;
      const a = a0 + (a1 - a0) * f;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.4]);
    }
    return pts;
  }

  function seedScene() {
    queueStroke(spiralPts(0.18, 0.42, 0.11, 0.02, 0.6, 4.6, 14), 0, 0.4, 2.0, 0.55, simW * 0.016);
    queueStroke(
      [[0.46, 0.22], [0.56, 0.15], [0.66, 0.14], [0.73, 0.19], [0.75, 0.28]],
      1, 1.1, 1.6, 0.5, simW * 0.015
    );
    queueStroke(
      [[0.52, 0.64], [0.57, 0.68], [0.60, 0.72], [0.57, 0.74]],
      2, 1.9, 1.2, 0.45, simW * 0.017
    );
  }

  /* ---------- auto performance ---------- */

  let autoMode = false;
  const brushes = [
    { px: 0, py: 0, has: false, phase: 0.0, speed: 0.061, cOff: 0, lastDrop: 0 },
    { px: 0, py: 0, has: false, phase: 2.6, speed: 0.047, cOff: 2, lastDrop: 0 },
  ];

  function brushPos(b, t) {
    const a = b.phase + t * b.speed * Math.PI * 2;
    const x = 0.5 + 0.34 * Math.sin(a * 1.0) * Math.cos(a * 0.37 + b.phase);
    const y = 0.48 + 0.30 * Math.sin(a * 0.73 + 1.7) * Math.cos(a * 0.21);
    return [x * simW, y * simH];
  }

  function autoStep(t, dt) {
    for (const b of brushes) {
      const [x, y] = brushPos(b, t);
      if (b.has) {
        const dx = (x - b.px) / Math.max(dt, 1e-3);
        const dy = (y - b.py) / Math.max(dt, 1e-3);
        fluid.splatVel(x, y, dx * 0.5 * dt * 60, dy * 0.5 * dt * 60, simW * 0.014);
        const colorIdx = (Math.floor(t / 9) + b.cOff) % PALETTE.length;
        fluid.splatDye(x, y, pigments[colorIdx],
          (0.05 + 0.04 * Math.sin(t * 0.9 + b.phase)) * dt * 60, simW * 0.012);
      }
      b.px = x;
      b.py = y;
      b.has = true;
    }
  }

  /* ---------- ambient drift ---------- */

  function ambient(t, dt) {
    const W = simW + 2;
    const u = fluid.u, v = fluid.v;
    const k = 0.55 * dt;
    for (let i = 1; i <= simW; i += 3) columnDrift[i] = k * Math.sin(i / simW * 5.1 - t * 0.06) * 0.7;
    for (let j = 1; j <= simH; j += 3) {
      const rowDrift = k * Math.sin(j / simH * 6.3 + t * 0.07 + 1.3) * Math.sin(j / simH * 4.1 + t * 0.05);
      let idx = 1 + W * j;
      for (let i = 1; i <= simW; i += 3, idx += 3) {
        u[idx] += rowDrift;
        v[idx] += columnDrift[i];
      }
    }
  }

  /* ---------- washing (reset) ---------- */

  let washing = false;
  let idle = false;

  function washStep(dt) {
    const fade = Math.pow(0.88, dt * 60);
    const damp = Math.pow(0.9, dt * 60);
    const dR = fluid.dye[0], dG = fluid.dye[1], dB = fluid.dye[2];
    for (let i = 0; i < fluid.size; i++) {
      dR[i] *= fade;
      dG[i] *= fade;
      dB[i] *= fade;
      fluid.u[i] *= damp;
      fluid.v[i] *= damp;
    }
    if (fluid.maxDye() < 0.01) {
      for (const channel of fluid.dye) channel.fill(0);
      fluid.u.fill(0);
      fluid.v.fill(0);
      washing = false;
      idle = true;
    }
  }

  /* ---------- pointer ---------- */

  let pointerDown = false;
  let activePointer = null;
  let lastPX = null, lastPY = null, lastPT = 0;
  let interacted = false;

  function toSim(e) {
    const rect = canvas.getBoundingClientRect();
    return [
      (e.clientX - rect.left) / rect.width * simW,
      (e.clientY - rect.top) / rect.height * simH,
    ];
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (window.ArtRuntime.paused() || activePointer !== null || (e.pointerType === "mouse" && e.button !== 0)) return;
    activePointer = e.pointerId; pointerDown = true; washing = false; idle = false;
    eventQueue.length = 0;
    canvas.setPointerCapture(e.pointerId);
    const [x, y] = toSim(e);
    lastPX = x; lastPY = y; lastPT = performance.now();
    fluid.splatDye(x, y, pigments[currentColor], 0.5, simW * 0.014);
    if (!interacted) {
      interacted = true;
      hintEl.classList.add("hidden");
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (window.ArtRuntime.paused() || (activePointer !== null && activePointer !== e.pointerId)) return;
    const [x, y] = toSim(e);
    const now = performance.now();
    if (lastPX !== null) {
      const dt = Math.max((now - lastPT) / 1000, 1e-3);
      let dx = (x - lastPX) / dt;
      let dy = (y - lastPY) / dt;
      const mag = Math.hypot(dx, dy);
      const cap = simW * 1.6;
      if (mag > cap) { dx *= cap / mag; dy *= cap / mag; }
      /* hover stirs the water; press releases ink */
      const distance = Math.hypot(x - lastPX, y - lastPY);
      const steps = Math.max(1, Math.min(32, Math.ceil(distance / Math.max(1, simW * 0.007))));
      const pressure = e.pointerType === "pen" ? Math.max(0.1, e.pressure) : 0.5;
      for (let i = 1; i <= steps; i++) {
        const px = lastPX + (x - lastPX) * i / steps;
        const py = lastPY + (y - lastPY) * i / steps;
        // Integrate by time/distance, rather than by the device's pointer-event frequency.
        const impulse = Math.min(dt, 0.05) * 60 / steps;
        fluid.splatVel(px, py, dx * (pointerDown ? 0.55 : 0.3) * impulse, dy * (pointerDown ? 0.55 : 0.3) * impulse,
          simW * (pointerDown ? 0.016 : 0.011));
        if (pointerDown) fluid.splatDye(px, py, pigments[currentColor],
          (distance / simW * 4.5 + Math.min(dt, 0.05) * 1.5) / steps * pressure * 2, simW * 0.012);
      }
    }
    lastPX = x; lastPY = y; lastPT = now;
  });

  function endPointer(e) {
    if (e && activePointer !== e.pointerId) return;
    pointerDown = false; activePointer = null; lastPX = lastPY = null;
  }
  canvas.addEventListener("lostpointercapture", endPointer);
  document.addEventListener("art:input-reset", () => endPointer());
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("pointerleave", () => { lastPX = null; lastPY = null; });

  /* ---------- UI ---------- */

  const swatchHolder = document.getElementById("swatches");
  PALETTE.forEach((c, i) => {
    const b = document.createElement("button");
    b.className = "swatch" + (i === currentColor ? " active" : "");
    b.style.setProperty("--c", c.hex);
    b.title = c.name;
    b.setAttribute("aria-label", c.name);
    b.setAttribute("aria-pressed", String(i === currentColor));
    b.addEventListener("click", () => {
      currentColor = i;
      swatchHolder.querySelectorAll(".swatch").forEach((el, k) => {
        el.classList.toggle("active", k === i);
        el.setAttribute("aria-pressed", String(k === i));
      });
    });
    swatchHolder.appendChild(b);
  });

  autoBtn.addEventListener("click", () => {
    autoMode = !autoMode;
    if (autoMode) { washing = false; idle = false; }
    autoBtn.classList.toggle("active", autoMode);
    autoBtn.setAttribute("aria-pressed", String(autoMode));
    autoBtn.textContent = autoMode ? "停止演出" : "自動演出";
    for (const b of brushes) b.has = false;
  });

  washBtn.addEventListener("click", () => {
    eventQueue.length = 0; autoMode = false;
    autoBtn.classList.remove("active"); autoBtn.setAttribute("aria-pressed", "false"); autoBtn.textContent = "自動演出";
    endPointer(); washing = !idle;
  });

  /* ---------- main loop ---------- */

  const tick = window.ArtRuntime.createClock();
  let elapsed = 0;

  function frame(now) {
    const timing = tick(now);
    if (!timing.active || idle) return;
    const dt = timing.dt;
    elapsed = timing.time;

    while (eventQueue.length && eventQueue[0].t <= elapsed) {
      const ev = eventQueue.shift();
      fluid.splatVel(ev.x, ev.y, ev.dx, ev.dy, ev.radius * 1.2);
      fluid.splatDye(ev.x, ev.y, ev.absorb, ev.amount, ev.radius);
    }

    ambient(elapsed, dt);
    if (autoMode && !washing) autoStep(elapsed, dt);
    if (pointerDown && lastPX !== null && performance.now() - lastPT > 100 && !washing) {
      fluid.splatDye(lastPX, lastPY, pigments[currentColor], dt * 1.5, simW * 0.012);
    }
    if (washing) washStep(dt);

    fluid.step(dt);
    render();
  }

  /* ---------- boot ---------- */

  initSim();
  resizeCanvas();
  seedScene();
  window.addEventListener("resize", () => {
    const old = fluid;
    initSim();
    resizeCanvas();
    for (let j = 1; j <= simH; j++) for (let i = 1; i <= simW; i++) {
      const ox = Math.min(old.w, Math.max(1, Math.round(i / simW * old.w)));
      const oy = Math.min(old.h, Math.max(1, Math.round(j / simH * old.h)));
      const a = old.ix(ox, oy), b = fluid.ix(i, j);
      for (let c = 0; c < 3; c++) fluid.dye[c][b] = old.dye[c][a];
      fluid.u[b] = old.u[a] * simW / old.w; fluid.v[b] = old.v[a] * simH / old.h;
    }
    endPointer();
    for (const brush of brushes) brush.has = false;
    for (const event of eventQueue) {
      event.x *= simW / old.w;
      event.dx *= simW / old.w;
      event.y *= simH / old.h;
      event.dy *= simH / old.h;
      event.radius *= simW / old.w;
    }
    render();
  });
  window.__ink = { state: () => ({ auto: autoMode, washing, pointerDown, maxDye: fluid.maxDye(), width: simW, height: simH }) };
  render();
  window.ArtRuntime.startAnimation(frame);
})();
