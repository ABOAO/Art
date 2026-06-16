// game.js — Sed Wheels. Ride a bike down a stock chart. Bleed on impact.

(function () {
  const { Point, World } = window.ENGINE;
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");

  // ---- palette ----
  const C = {
    bg: "#06080c",
    grid: "rgba(120,140,170,0.06)",
    gridStrong: "rgba(120,140,170,0.12)",
    up: "#2fe08a",
    down: "#ff5a52",
    upFill: "rgba(47,224,138,0.10)",
    downFill: "rgba(255,90,82,0.10)",
    text: "#cdd6e4",
    muted: "#6b7689",
    amber: "#f3b13b",
    blood: "#e01313",
    bloodDark: "#7d0808",
    bike: "#dfe6f0",
    bikeDark: "#8b94a6",
  };

  // ---- world scale ----
  const DX = 120;           // px between raw chart points (world units)
  const AMP = 300;          // vertical amplitude of terrain
  const BASE_Y = 240;       // baseline (top region of price band)
  const GROUND_PAD = 1400;  // how far ground extends below
  const STEP = 12;          // dense terrain sample spacing
  const RUNWAY = 360;       // flat run-up before the chart begins
  const RUNOUT = 320;       // flat run-out after the finish

  let state = "menu"; // menu | playing | dead | finished
  let data = null;    // stock dataset
  let chart = [];     // raw chart points [{x,y,price}]
  let terrain = [];   // dense rideable samples [{x,y}] (uniform STEP from x=0)
  let finishX = 0;
  let minP, maxP;
  let world, bike, parts, sticks;
  let camX = 0, camY = 0, zoom = 1;
  let blood = [];     // particles
  let stains = [];    // permanent splats on ground
  let health = 100;
  let dead = false, deadAt = 0, deadReason = "";
  let started = 0, distMax = 0;
  let wheelAngle = 0;
  let pedalPow = 0;
  let camShake = 0;
  let speedKmh = 0;

  const keys = {};
  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
    keys[e.key.toLowerCase()] = true;
    if (e.key === "Enter" && (state === "dead" || state === "finished")) restart();
  });
  window.addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    canvas.style.width = innerWidth + "px";
    canvas.style.height = innerHeight + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);

  // ---- terrain ----
  function smoothArr(arr, passes) {
    let a = arr.slice();
    for (let k = 0; k < passes; k++) {
      const b = a.slice();
      for (let i = 1; i < a.length - 1; i++) b[i] = a[i] * 0.5 + a[i - 1] * 0.25 + a[i + 1] * 0.25;
      a = b;
    }
    return a;
  }
  function catmull(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }
  function buildTerrain(dataset) {
    data = dataset;
    const prices = data.prices;
    minP = Math.min(...prices); maxP = Math.max(...prices);
    const range = maxP - minP || 1;
    // height profile, lightly smoothed so single-bar spikes stay rideable
    let h = prices.map((p) => BASE_Y + (1 - (p - minP) / range) * AMP);
    h = smoothArr(h, 2);
    chart = prices.map((p, i) => ({ x: RUNWAY + i * DX, y: h[i], price: p }));
    finishX = chart[chart.length - 1].x;
    // smooth spline height at any x (flat runway / run-out at the ends)
    const cy = (x) => {
      if (x <= chart[0].x) return chart[0].y;
      if (x >= finishX) return chart[chart.length - 1].y;
      const i = Math.floor((x - chart[0].x) / DX);
      const p1 = chart[i], p2 = chart[i + 1];
      const p0 = chart[i - 1] || p1, p3 = chart[i + 2] || p2;
      const t = (x - p1.x) / (p2.x - p1.x);
      return catmull(p0.y, p1.y, p2.y, p3.y, t);
    };
    terrain = [];
    const total = finishX + RUNOUT;
    for (let x = 0; x <= total; x += STEP) terrain.push({ x, y: cy(x) });
  }
  function terrainYAt(x) {
    const last = terrain[terrain.length - 1];
    if (x <= 0) return terrain[0].y;
    if (x >= last.x) return last.y;
    const idx = Math.floor(x / STEP);
    const a = terrain[idx], b = terrain[idx + 1] || a;
    const t = (x - a.x) / ((b.x - a.x) || 1);
    return a.y + (b.y - a.y) * t;
  }
  function priceAt(x) {
    if (x <= chart[0].x) return chart[0].price;
    if (x >= finishX) return chart[chart.length - 1].price;
    const i = Math.floor((x - chart[0].x) / DX);
    const a = chart[i], b = chart[i + 1];
    const t = Math.max(0, Math.min(1, (x - a.x) / (b.x - a.x)));
    return a.price + (b.price - a.price) * t;
  }

  // ---- bike + rider ----
  function buildBike(x0, y0) {
    world = new World({ gravity: 0.5, air: 0.994, iterations: 7, terrainY: terrainYAt, onImpact });
    const P = (x, y, o) => world.add(new Point(x0 + x, y0 + y, o));

    const WB = 92; // wheelbase
    const rear = P(0, 0, { r: 21, kind: "wheel", friction: 0.92, bounce: 0.12 });
    const front = P(WB, 0, { r: 21, kind: "wheel", friction: 0.92, bounce: 0.12 });
    const bb = P(WB * 0.5, -8, { r: 6, kind: "frame" });   // bottom bracket
    const seat = P(WB * 0.42, -54, { r: 6, kind: "frame" });
    const bar = P(WB - 6, -50, { r: 6, kind: "frame" });   // handlebar

    // rider
    const pelvis = P(WB * 0.44, -62, { r: 8, kind: "body", friction: 0.7 });
    const chest = P(WB * 0.5, -98, { r: 9, kind: "body", friction: 0.7 });
    const head = P(WB * 0.56, -126, { r: 13, kind: "head", friction: 0.6 });
    const hand = P(WB - 8, -56, { r: 6, kind: "body" });
    const foot = P(WB * 0.5, 4, { r: 6, kind: "body" });

    parts = { rear, front, bb, seat, bar, pelvis, chest, head, hand, foot };

    const rigid = (a, b) => world.link(a, b, { stiff: 1 });
    // bike frame (rigid triangle mesh)
    rigid(rear, front); rigid(rear, bb); rigid(front, bb);
    rigid(bb, seat); rigid(seat, rear); rigid(seat, front);
    rigid(bar, front); rigid(bar, bb); rigid(bar, seat);

    // rider — triangulated into a stable cyclist posture.
    // Each rider point is braced to TWO fixed frame points so it can't flop;
    // a crash (wipeout/kill) shatters these struts -> ragdoll.
    sticks = { posture: [] };
    const post = (a, b, stiff, breakAt) => {
      const s = world.link(a, b, { stiff, breakAt: breakAt != null ? breakAt : 0.9 });
      sticks.posture.push(s);
      return s;
    };
    sticks.attach = post(pelvis, seat, 1, 0.85);
    post(pelvis, bb, 0.9, 0.9);
    post(chest, pelvis, 1, 1.1);
    post(chest, seat, 0.9, 0.8);     // brace torso up & back
    post(chest, bar, 0.85, 0.8);     // brace torso forward (over the bars)
    post(head, chest, 1, 1.0);
    post(head, bar, 0.55, 0.7);      // hold head up in a forward lean
    sticks.grip = post(hand, bar, 0.95, 0.6);
    post(hand, chest, 0.8, 0.7);
    post(foot, bb, 0.9, 0.7);
    post(foot, pelvis, 0.7, 0.9);

    bike = { rear, front };
  }

  function onImpact(p, speed, nx, ny, vdotn) {
    if (state !== "playing") return;
    if (p.kind === "wheel" || p.kind === "frame") return;
    const force = vdotn;
    const minF = p.kind === "head" ? 3 : 3.5;
    if (force < minF) return;
    const hard = p.kind === "head" ? 7.5 : 14;
    const dmg = Math.max(0, force - minF) * (p.kind === "head" ? 3.2 : 1.0);
    health -= dmg;
    camShake = Math.min(20, camShake + force * 0.6);
    spawnBlood(p.x, p.y, Math.min(46, Math.round(force * 2.4)), nx, ny);
    if (force > hard && p.kind === "head") {
      kill("頭部撞擊 — LIQUIDATED");
    } else if (health <= 0) {
      kill("失血過多 — MARGIN CALL");
    }
  }

  // Inverted-bike wipeout: the reliable crash trigger.
  let invFrames = 0;
  function detectCrash() {
    const { rear, front, seat, head, pelvis } = parts;
    const axleY = (rear.y + front.y) / 2;
    const inverted = seat.y > axleY + 4 || head.y > pelvis.y + 6;
    const moving = Math.abs(rear.vx) + Math.abs(front.vx) > 1.2;
    if (inverted) invFrames++; else invFrames = Math.max(0, invFrames - 2);
    if (invFrames > 10) wipeout();
  }
  function ragdoll() {
    for (const s of sticks.posture) s.broken = true;
  }
  function wipeout() {
    if (dead) return;
    // throw the rider off and bleed
    ragdoll();
    const h = parts.head;
    spawnBlood(h.x, h.y, 34, 0, -1);
    spawnBlood(parts.chest.x, parts.chest.y, 22, 0, -1);
    health -= 45;
    camShake = Math.min(26, camShake + 18);
    kill("翻車 — WIPED OUT");
  }

  function spawnBlood(x, y, n, nx, ny) {
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(ny, nx) + (Math.random() - 0.5) * 2.0;
      const sp = 2 + Math.random() * 7;
      blood.push({
        x, y,
        vx: Math.cos(a) * sp + (Math.random() - 0.5) * 2,
        vy: Math.sin(a) * sp - Math.random() * 3,
        r: 1.5 + Math.random() * 3.5,
        life: 1,
        settled: false,
      });
    }
  }

  function kill(reason) {
    if (dead) return;
    dead = true; deadReason = reason; deadAt = performance.now(); state = "dead";
    ragdoll(); // rider comes apart
    camShake = Math.min(26, camShake + 16);
    document.getElementById("hud").classList.add("hidden");
    showOverlay(reason);
  }

  // ---- input / control ----
  function control() {
    const grounded = parts.rear.grounded || parts.front.grounded;
    const accel = keys["arrowup"] || keys["w"];
    const brake = keys["arrowdown"] || keys["s"];
    const leanBack = keys["arrowleft"] || keys["a"];
    const leanFwd = keys["arrowright"] || keys["d"];

    // pedal: push wheels forward when grounded
    pedalPow += ((accel ? 1 : 0) - pedalPow) * 0.18;
    if (accel && grounded) {
      const f = 1.05 * pedalPow;
      parts.rear.addVel(f, 0);
      parts.front.addVel(f * 0.7, 0);
    }
    if (brake) {
      parts.rear.addVel(-parts.rear.vx * 0.12, 0);
      parts.front.addVel(-parts.front.vx * 0.12, 0);
      if (grounded) { parts.rear.addVel(-0.5, 0); }
    }
    // lean: rotate the whole bike+rider rigidly about the bottom bracket
    let omega = 0;
    if (leanFwd) omega += 0.022;   // nose down (endo)
    if (leanBack) omega -= 0.022;  // nose up (wheelie)
    if (omega !== 0) applyTorque(omega);
  }

  // rigid rotation impulse about the bottom bracket
  function applyTorque(omega) {
    const cx = parts.bb.x, cy = parts.bb.y;
    const group = [parts.rear, parts.front, parts.seat, parts.bar, parts.bb,
                   parts.pelvis, parts.chest, parts.head, parts.hand, parts.foot];
    for (const p of group) {
      const rx = p.x - cx, ry = p.y - cy;
      p.addVel(-ry * omega, rx * omega);
    }
  }

  // ---- loop ----
  let last = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(33, now - (last || now)); last = now;

    if (state === "playing") {
      control();
      world.step();
      detectCrash();
      updateBlood();
      checkProgress();
      const vx = (parts.rear.vx + parts.front.vx) * 0.5;
      wheelAngle += vx / 21;
      speedKmh = Math.abs(vx) * 3.6 * 1.6;
    } else if (state === "dead") {
      world.step(); // let ragdoll settle
      updateBlood();
    }

    render();
    updateHud();
  }

  function checkProgress() {
    const x = parts.rear.x;
    distMax = Math.max(distMax, x);
    if (x >= finishX) {
      state = "finished";
      document.getElementById("hud").classList.add("hidden");
      showOverlay("ride complete");
    }
    if (health <= 0 && !dead) kill("失血過多 — MARGIN CALL");
  }

  function updateBlood() {
    for (const b of blood) {
      if (b.settled) { b.life -= 0.0006; continue; }
      b.vy += 0.35;
      b.vx *= 0.99;
      b.x += b.vx; b.y += b.vy;
      const gy = terrainYAt(b.x);
      if (b.y + b.r > gy) {
        b.y = gy - b.r; b.settled = true; b.vx = 0; b.vy = 0;
        stains.push({ x: b.x, y: gy, r: b.r * (1.2 + Math.random()), a: 0.5 + Math.random() * 0.4 });
        if (stains.length > 600) stains.shift();
      }
      b.life -= 0.002;
    }
    blood = blood.filter((b) => b.life > 0);
  }

  // ---- render ----
  function render() {
    const w = innerWidth, h = innerHeight;
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);

    // camera follows bike
    let tcx = (parts.rear.x + parts.front.x) / 2;
    let tcy = (parts.rear.y + parts.front.y) / 2 - 40;
    camX += (tcx - camX) * 0.12;
    camY += (tcy - camY) * 0.08;
    let shx = 0, shy = 0;
    if (camShake > 0.2) {
      shx = (Math.random() - 0.5) * camShake;
      shy = (Math.random() - 0.5) * camShake;
      camShake *= 0.88;
    }
    const ox = w * 0.36 - camX + shx;
    const oy = h * 0.52 - camY + shy;

    ctx.save();
    ctx.translate(ox, oy);

    drawGrid(w, h, ox, oy);
    drawTerrain();
    drawStains();
    drawBike();
    drawRider();
    drawBlood();

    ctx.restore();

    drawMinimap(w, h);
  }

  function drawGrid(w, h, ox, oy) {
    const step = 80;
    const left = -ox, top = -oy;
    ctx.lineWidth = 1;
    ctx.strokeStyle = C.grid;
    ctx.beginPath();
    const startX = Math.floor(left / step) * step;
    for (let x = startX; x < left + w + step; x += step) {
      ctx.moveTo(x, top); ctx.lineTo(x, top + h);
    }
    const startY = Math.floor(top / step) * step;
    for (let y = startY; y < top + h + step; y += step) {
      ctx.moveTo(left, y); ctx.lineTo(left + w, y);
    }
    ctx.stroke();
  }

  function drawTerrain() {
    const bottom = BASE_Y + AMP + GROUND_PAD;
    // single filled body under the dense line
    ctx.beginPath();
    ctx.moveTo(terrain[0].x, bottom);
    for (let i = 0; i < terrain.length; i++) ctx.lineTo(terrain[i].x, terrain[i].y);
    ctx.lineTo(terrain[terrain.length - 1].x, bottom);
    ctx.closePath();
    ctx.fillStyle = "rgba(15,20,28,0.92)";
    ctx.fill();
    // deep ground tint
    ctx.fillStyle = "rgba(6,8,12,0.6)";
    ctx.fillRect(terrain[0].x, BASE_Y + AMP + 220, terrain[terrain.length - 1].x, GROUND_PAD);

    // tinted band just under the line, colored by local direction
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    for (let i = 0; i < terrain.length - 1; i++) {
      const a = terrain[i], b = terrain[i + 1];
      const up = b.y < a.y - 0.3;
      const flat = Math.abs(b.y - a.y) <= 0.3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      ctx.lineTo(b.x, b.y + 26); ctx.lineTo(a.x, a.y + 26);
      ctx.closePath();
      ctx.fillStyle = flat ? "rgba(120,140,170,0.05)" : up ? C.upFill : C.downFill;
      ctx.fill();
    }
    // the price line itself (the rideable surface)
    for (let i = 0; i < terrain.length - 1; i++) {
      const a = terrain[i], b = terrain[i + 1];
      const up = b.y < a.y - 0.3;
      const flat = Math.abs(b.y - a.y) <= 0.3;
      ctx.strokeStyle = flat ? C.muted : up ? C.up : C.down;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    // chart node dots at the raw price points
    ctx.fillStyle = "rgba(205,214,228,0.22)";
    for (let i = 0; i < chart.length; i++) {
      ctx.beginPath(); ctx.arc(chart[i].x, chart[i].y, 1.8, 0, 7); ctx.fill();
    }
    // start & finish flags
    flag(terrain[0], "START", C.muted);
    flag({ x: finishX, y: chart[chart.length - 1].y }, "EXIT", C.amber);
  }
  function flag(p, label, col) {
    ctx.strokeStyle = col; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 70); ctx.stroke();
    ctx.fillStyle = col;
    ctx.fillRect(p.x, p.y - 70, 34, 18);
    ctx.fillStyle = C.bg; ctx.font = "700 11px ui-monospace, monospace";
    ctx.fillText(label, p.x + 4, p.y - 57);
  }

  function drawStains() {
    for (const s of stains) {
      ctx.fillStyle = `rgba(125,8,8,${s.a})`;
      ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r, s.r * 0.4, 0, 0, 7); ctx.fill();
    }
  }

  function drawBlood() {
    for (const b of blood) {
      ctx.fillStyle = b.settled ? `rgba(125,8,8,${b.life})` : `rgba(224,19,19,${Math.min(1, b.life + 0.3)})`;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill();
    }
  }

  function drawBike() {
    const { rear, front, bb, seat, bar } = parts;
    // frame
    ctx.strokeStyle = C.bike; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(rear.x, rear.y); ctx.lineTo(bb.x, bb.y);
    ctx.lineTo(seat.x, seat.y); ctx.lineTo(rear.x, rear.y);
    ctx.lineTo(front.x, front.y); ctx.lineTo(bb.x, bb.y);
    ctx.moveTo(seat.x, seat.y); ctx.lineTo(bar.x, bar.y); ctx.lineTo(front.x, front.y);
    ctx.stroke();
    // wheels
    for (const wname of [rear, front]) wheel(wname);
  }
  function wheel(p) {
    ctx.strokeStyle = C.bike; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.stroke();
    ctx.strokeStyle = C.bikeDark; ctx.lineWidth = 1.4;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(wheelAngle);
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(p.r - 2, 0); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = C.bike;
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, 7); ctx.fill();
  }

  function drawRider() {
    const { pelvis, chest, head, hand, foot, bar } = parts;
    const hurt = health < 60;
    const limb = hurt ? "#c9a9a9" : "#b9c2d2";
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    // legs
    ctx.strokeStyle = limb; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(pelvis.x, pelvis.y); ctx.lineTo(foot.x, foot.y); ctx.stroke();
    // torso
    ctx.strokeStyle = hurt ? "#9a3b3b" : "#3a6ea5"; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(pelvis.x, pelvis.y); ctx.lineTo(chest.x, chest.y); ctx.stroke();
    // arm
    ctx.strokeStyle = limb; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(chest.x, chest.y); ctx.lineTo(hand.x, hand.y); ctx.lineTo(bar.x, bar.y); ctx.stroke();
    // head + helmet
    ctx.fillStyle = hurt ? "#caa" : "#e8d3b0";
    ctx.beginPath(); ctx.arc(head.x, head.y, head.r, 0, 7); ctx.fill();
    ctx.fillStyle = C.amber;
    ctx.beginPath(); ctx.arc(head.x, head.y, head.r, Math.PI, 2 * Math.PI); ctx.fill();
    ctx.fillRect(head.x - head.r, head.y - 2, head.r * 2, 3);
  }

  function drawMinimap(w, h) {
    const mw = Math.min(560, w - 360), mh = 50;
    const mx = (w - mw) / 2, my = h - mh - 18;
    ctx.fillStyle = "rgba(10,13,19,0.8)";
    roundRect(mx - 10, my - 10, mw + 20, mh + 20, 8); ctx.fill();
    ctx.strokeStyle = "rgba(120,140,170,0.18)"; ctx.lineWidth = 1; ctx.stroke();
    const n = chart.length;
    const topY = BASE_Y, botY = BASE_Y + AMP;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const px = mx + (i / (n - 1)) * mw;
      const t = (chart[i].y - topY) / (botY - topY || 1);
      const py = my + Math.max(0, Math.min(1, t)) * mh;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = C.muted; ctx.lineWidth = 2; ctx.stroke();
    const prog = Math.max(0, Math.min(1, (parts.rear.x - RUNWAY) / (finishX - RUNWAY)));
    ctx.fillStyle = C.amber;
    ctx.beginPath(); ctx.arc(mx + prog * mw, my + mh * 0.5, 4, 0, 7); ctx.fill();
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---- HUD ----
  function updateHud() {
    if (!data) return;
    const price = state === "playing" ? priceAt(parts.rear.x) : (data ? data.prices[data.prices.length - 1] : 0);
    const first = data.prices[0];
    const chg = ((price - first) / first) * 100;
    document.getElementById("hud-price").textContent = data.currency + fmt(price);
    const chgEl = document.getElementById("hud-chg");
    chgEl.textContent = (chg >= 0 ? "+" : "") + chg.toFixed(2) + "%";
    chgEl.style.color = chg >= 0 ? C.up : C.down;
    document.getElementById("hud-speed").textContent = Math.round(speedKmh);
    const prog = Math.round(Math.max(0, Math.min(100, ((parts.rear.x - RUNWAY) / (finishX - RUNWAY)) * 100)));
    document.getElementById("hud-prog").textContent = prog + "%";
    const hb = document.getElementById("health-bar");
    hb.style.width = Math.max(0, health) + "%";
    hb.style.background = health > 55 ? C.up : health > 25 ? C.amber : C.down;
  }
  function fmt(v) {
    if (v >= 1000) return v.toFixed(0);
    if (v >= 100) return v.toFixed(1);
    return v.toFixed(2);
  }

  // ---- overlays / lifecycle ----
  function showOverlay(reason) {
    const ov = document.getElementById("result");
    const title = document.getElementById("result-title");
    const sub = document.getElementById("result-sub");
    const price = priceAt(distMax);
    const chg = ((price - data.prices[0]) / data.prices[0]) * 100;
    if (state === "finished") {
      title.textContent = "你撐到了收盤";
      title.style.color = C.up;
      sub.innerHTML = `${data.name} · ${data.sym} &nbsp; 全程完成 &nbsp;|&nbsp; 報酬 ${chg >= 0 ? "+" : ""}${chg.toFixed(2)}% &nbsp;|&nbsp; 剩餘體力 ${Math.round(Math.max(0, health))}%`;
    } else {
      title.textContent = reason;
      title.style.color = C.down;
      const prog = Math.round(Math.max(0, Math.min(100, ((distMax - RUNWAY) / (finishX - RUNWAY)) * 100)));
      sub.innerHTML = `${data.name} · ${data.sym} &nbsp; 騎到第 ${prog}% &nbsp;|&nbsp; 此處 ${chg >= 0 ? "+" : ""}${chg.toFixed(2)}%`;
    }
    ov.classList.remove("hidden");
    setTimeout(() => ov.classList.add("show"), 30);
  }

  function start(dataset) {
    buildTerrain(dataset);
    document.getElementById("hud-sym").textContent = data.sym;
    document.getElementById("hud-name").textContent = data.name;
    const x0 = 44;
    const y0 = terrainYAt(x0) - 60;
    blood = []; stains = []; health = 100; dead = false; distMax = x0;
    camX = x0; camY = y0; camShake = 0; wheelAngle = 0; invFrames = 0;
    buildBike(x0, y0);
    state = "playing";
    started = performance.now();
    document.getElementById("menu").classList.remove("show");
    setTimeout(() => document.getElementById("menu").classList.add("hidden"), 350);
    document.getElementById("result").classList.remove("show", "hidden");
    document.getElementById("result").classList.add("hidden");
    document.getElementById("hud").classList.remove("hidden");
  }

  function restart() {
    document.getElementById("result").classList.remove("show");
    setTimeout(() => {
      document.getElementById("result").classList.add("hidden");
      start(window.__currentData);
    }, 250);
  }

  // expose to UI
  window.SED = {
    startWith(dataset) { window.__currentData = dataset; start(dataset); },
    restart,
    toMenu() {
      state = "menu";
      document.getElementById("hud").classList.add("hidden");
      document.getElementById("result").classList.add("hidden");
      const m = document.getElementById("menu");
      m.classList.remove("hidden"); setTimeout(() => m.classList.add("show"), 20);
    },
    // offline frame pump (rAF is throttled in hidden/preview iframes)
    _pump(n, pedal) {
      for (let i = 0; i < (n || 1); i++) {
        if (state === "playing") {
          if (pedal) keys["arrowup"] = true;
          control();
          world.step();
          detectCrash();
          updateBlood();
          checkProgress();
          const vx = (parts.rear.vx + parts.front.vx) * 0.5;
          wheelAngle += vx / 21;
          speedKmh = Math.abs(vx) * 3.6 * 1.6;
        } else if (state === "dead") {
          world.step(); updateBlood();
        }
      }
      keys["arrowup"] = false;
      render(); updateHud();
    },
    _dbg() {
      return {
        state,
        rear: [Math.round(parts.rear.x), Math.round(parts.rear.y)],
        head: [Math.round(parts.head.x), Math.round(parts.head.y)],
        cam: [Math.round(camX), Math.round(camY)],
        gyAtRear: Math.round(terrainYAt(parts.rear.x)),
        finishX, runway: RUNWAY,
      };
    },
  };

  resize();
  // idle backdrop terrain before first ride
  buildTerrain(window.STOCKS.generate("TW", "2330", "M"));
  buildBike(44, terrainYAt(44) - 60);
  state = "menu";
  render(); // paint one frame immediately (rAF may be throttled before focus)
  requestAnimationFrame(loop);
})();
