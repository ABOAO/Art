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
    up: "#22f08a",
    down: "#ff5147",
    upFill: "rgba(34,240,138,0.18)",
    downFill: "rgba(255,81,71,0.18)",
    text: "#cdd6e4",
    muted: "#6b7689",
    amber: "#f3b13b",
    blood: "#e01313",
    bloodDark: "#7d0808",
    bike: "#dfe6f0",
    bikeDark: "#8b94a6",
  };

  // ---- sound (WebAudio, generated on the fly — no assets) ----
  const SFX = (() => {
    let ac = null, master = null, windGain = null, windFilt = null, muted = false;
    function ensure() {
      if (muted) return false;
      if (ac) { if (ac.state === "suspended") ac.resume(); return true; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        ac = new AC();
        master = ac.createGain(); master.gain.value = 0.4; master.connect(ac.destination);
        // wind loop: filtered noise, gain follows speed
        const len = Math.floor(ac.sampleRate * 1.5);
        const buf = ac.createBuffer(1, len, ac.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
        windFilt = ac.createBiquadFilter(); windFilt.type = "lowpass"; windFilt.frequency.value = 400;
        windGain = ac.createGain(); windGain.gain.value = 0;
        src.connect(windFilt); windFilt.connect(windGain); windGain.connect(master);
        src.start();
      } catch (e) { ac = null; return false; }
      return true;
    }
    function tone(freq, dur, opts = {}) {
      if (!ensure()) return;
      const t0 = ac.currentTime + (opts.delay || 0);
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = opts.type || "sine";
      o.frequency.setValueAtTime(Math.max(30, freq), t0);
      if (opts.slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + opts.slide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(opts.vol || 0.18, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.05);
    }
    function burst(dur, vol, freq) {
      if (!ensure()) return;
      const len = Math.max(1, Math.floor(ac.sampleRate * dur));
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const s = ac.createBufferSource(); s.buffer = buf;
      const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = freq || 800;
      const g = ac.createGain(); g.gain.value = vol;
      s.connect(f); f.connect(g); g.connect(master);
      s.start();
    }
    return {
      ensure,
      toggle() { muted = !muted; if (muted && windGain) windGain.gain.value = 0; return muted; },
      coin(streak) { tone(760 * Math.pow(2, Math.min(streak || 0, 9) / 12), 0.09, { type: "triangle", vol: 0.14, slide: 240 }); },
      trick(n) { tone(440, 0.1, { type: "square", vol: 0.09 }); tone(660 * (1 + 0.12 * Math.min(n || 1, 4)), 0.16, { type: "square", vol: 0.11, delay: 0.07 }); },
      air() { tone(520, 0.14, { type: "sine", vol: 0.09, slide: 200 }); },
      hurt(f) { burst(0.14, Math.min(0.5, 0.1 + f * 0.03), 900); },
      death() { burst(0.5, 0.5, 500); tone(220, 0.7, { type: "sawtooth", vol: 0.14, slide: -140 }); tone(110, 0.9, { type: "sine", vol: 0.18, slide: -40, delay: 0.1 }); },
      finish() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: "triangle", vol: 0.15, delay: i * 0.11 })); },
      boost() { tone(300, 0.32, { type: "sawtooth", vol: 0.07, slide: 420 }); },
      wind(v) { if (!ac || muted || !windGain) return; windGain.gain.value = v * 0.25; windFilt.frequency.value = 300 + v * 900; },
    };
  })();

  // ---- vehicles ----
  // Every vehicle reuses the same two-wheel + frame + rider skeleton so the
  // physics stays stable; what differs is the geometry (layout), the handling
  // multipliers (stats) and how it's drawn (style + colors).
  //   layout: pixel offsets from the rear axle (x0,y0). Keys must match `parts`.
  //   wheelR: wheel radius (also the contact radius used by the engine).
  //   stats : multipliers over the baseline tuning + display bars (0..5).
  //   hand  : "bar" draws the arm onto the handlebar, "free" leaves it loose.
  const BASE_GRAVITY = 0.5;
  const VEHICLES = [
    {
      id: "bike", name: "腳踏車", tag: "ROAD BIKE", desc: "全方位均衡，新手友善。",
      wheelR: 21, hand: "bar", style: "bike",
      colors: { frame: "#dfe6f0", dark: "#8b94a6", accent: "#f3b13b", torso: "#3a6ea5", body: null },
      stats: { pedal: 1.0, climb: 1.0, roll: 0.994, weight: 1.0, lean: 1.0, bounce: 0.08,
               bars: { spd: 3, climb: 3, agi: 3, wt: 3 } },
      layout: {
        rear: [0, 0], front: [92, 0], bb: [46, -8], seat: [38.6, -54], bar: [86, -50],
        pelvis: [40.5, -62], chest: [46, -98], head: [51.5, -126], hand: [84, -56], foot: [46, 4],
      },
    },
    {
      id: "bmx", name: "BMX 越野", tag: "DIRT BMX", desc: "小車身、超強爬坡與彈跳，極速一般。",
      wheelR: 18, hand: "bar", style: "bmx",
      colors: { frame: "#ff9a3c", dark: "#b5642a", accent: "#ffd34d", torso: "#d6622e", body: null },
      stats: { pedal: 0.93, climb: 1.4, roll: 0.990, weight: 0.92, lean: 1.42, bounce: 0.17,
               bars: { spd: 2, climb: 5, agi: 4, wt: 2 } },
      layout: {
        rear: [0, 0], front: [78, 0], bb: [39, -6], seat: [30, -42], bar: [70, -48],
        pelvis: [33, -50], chest: [38, -86], head: [43, -114], hand: [68, -50], foot: [39, 6],
      },
    },
    {
      id: "scooter", name: "滑板車", tag: "KICK SCOOTER", desc: "輕快靈巧、好操控，但爬陡坡較弱。",
      wheelR: 15, hand: "bar", style: "scooter",
      colors: { frame: "#46e6d0", dark: "#2a9488", accent: "#8ef7ea", torso: "#1f8f86", body: null },
      stats: { pedal: 1.06, climb: 0.72, roll: 0.995, weight: 0.8, lean: 1.26, bounce: 0.06,
               bars: { spd: 3, climb: 2, agi: 4, wt: 1 } },
      layout: {
        rear: [0, 0], front: [76, 0], bb: [34, 2], seat: [34, -48], bar: [72, -80],
        pelvis: [36, -58], chest: [38, -98], head: [40, -126], hand: [70, -74], foot: [33, 4],
      },
    },
    {
      id: "moto", name: "重機", tag: "STREET MOTO", desc: "極速最高、最穩，但轉向遲鈍、撞擊很重。",
      wheelR: 23, hand: "bar", style: "moto",
      colors: { frame: "#ff5147", dark: "#7d1410", accent: "#ffd34d", torso: "#222833", body: "#2b3340" },
      stats: { pedal: 1.36, climb: 0.85, roll: 0.997, weight: 1.34, lean: 0.62, bounce: 0.05,
               bars: { spd: 5, climb: 2, agi: 2, wt: 5 } },
      layout: {
        rear: [0, 0], front: [108, 0], bb: [52, -6], seat: [40, -46], bar: [98, -44],
        pelvis: [44, -52], chest: [56, -82], head: [70, -104], hand: [96, -50], foot: [50, 8],
      },
    },
    {
      id: "skate", name: "滑板", tag: "LONGBOARD", desc: "貼地滑行、超靈活，推進力很弱，下坡才是主場。",
      wheelR: 10, hand: "free", style: "skate",
      colors: { frame: "#b18cff", dark: "#6f4fc0", accent: "#e0d2ff", torso: "#5b3fa6", body: null },
      stats: { pedal: 0.62, climb: 0.55, roll: 0.998, weight: 0.95, lean: 1.5, bounce: 0.05,
               bars: { spd: 4, climb: 1, agi: 5, wt: 2 } },
      layout: {
        rear: [0, 0], front: [64, 0], bb: [32, 0], seat: [32, -36], bar: [58, -2],
        pelvis: [28, -38], chest: [34, -68], head: [40, -92], hand: [54, -64], foot: [36, 2],
      },
    },
  ];
  const VEHICLE_BY_ID = Object.fromEntries(VEHICLES.map((v) => [v.id, v]));
  let vehicle = VEHICLES[0];

  // ---- world scale ----
  const DX = 120;           // px between raw chart points (world units)
  const AMP = 440;          // vertical amplitude of terrain
  const BASE_Y = 240;       // baseline (top region of price band)
  const GROUND_PAD = 1400;  // how far ground extends below
  const STEP = 10;          // dense terrain sample spacing
  const RUNWAY = 360;       // flat run-up before the chart begins
  const RUNOUT = 320;       // flat run-out after the finish
  const MAX_UP_GRADE = 0.9;
  const MAX_DOWN_GRADE = 1.08;
  const TERRAIN_BOOST = { D: 1.38, M: 1.62, Y: 1.82 };
  const CORNER_BOOST = { D: 0.24, M: 0.38, Y: 0.48 };
  const RALLY_LIFT = { D: 0.24, M: 0.34, Y: 0.42 };
  const LEAN_TORQUE = 0.0105;
  const LEAN_RESPONSE = 0.15;
  // 強力上坡 / power climb: rapid-tapping ↑ (連點) charges a strong climbing
  // boost so the steep "抖" sections that normal pedalling stalls on become
  // passable. Holding ↑ does NOT trigger it — only genuine taps do.
  const CLIMB_TAP_WINDOW = 620;  // ms — taps within this window count toward charge
  const CLIMB_TAP_MIN = 3;       // taps inside the window needed to ignite
  const CLIMB_TAP_FULL = 6;      // taps inside the window for full power
  const CLIMB_FORCE = 1.72;      // peak extra tangential pedal force at full charge
  const CLIMB_RISE = 0.58;       // charge ramp-up smoothing (snappy)
  const CLIMB_DECAY = 0.04;      // per-frame charge fade once tapping stops

  let state = "menu"; // menu | playing | dead | finished
  let data = null;    // stock dataset
  let chart = [];     // course anchors [{x,y,price}]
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
  let leanInput = 0;
  let camShake = 0;
  let speedKmh = 0;
  let upTaps = [];     // timestamps of recent genuine ↑ taps (power climb)
  let climbPower = 0;  // 0..1 smoothed power-climb charge
  let courseBounds = { minY: BASE_Y, maxY: BASE_Y + AMP };

  // ---- score / juice state ----
  let coins = [];               // collectibles [{x,y,r,val,big,got,phase}]
  let sparks = [];              // dust / coin sparkles / confetti particles
  let popups = [];              // floating score texts
  let score = 0, coinsGot = 0;
  let combo = 0, comboTimer = 0;
  let bestTrick = "", bestTrickScore = 0;
  let wasAir = false, airFrames = 0, spinAccum = 0, prevAngle = 0;
  let coinStreak = 0, lastCoinAt = 0;
  let damageFlash = 0;          // red vignette on hits
  let slowmo = 0;               // death slow-motion frames
  let frameNo = 0;
  let boostPlayed = false;

  const keys = {};
  window.addEventListener("keydown", (e) => {
    const typing = e.target && /input|textarea|select/i.test(e.target.tagName);
    const key = e.key.toLowerCase();
    if (typing) return;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
    keys[key] = true;
    // record a genuine ↑ tap for the power climb (e.repeat = held key, not a tap)
    if ((key === "arrowup" || key === "w") && !e.repeat && state === "playing") registerUpTap();
    if (key === "m" && !e.repeat) {
      const m = SFX.toggle();
      addPopup(camX, camY - 40, m ? "🔇 MUTED" : "🔊 SOUND ON", "#cdd6e4", 15);
    }
    if (key === "r" && state !== "menu" && window.__currentData) {
      e.preventDefault();
      restart();
    }
    if (e.key === "Escape" && state !== "menu") {
      e.preventDefault();
      toMenu();
    }
    if (e.key === "Enter" && (state === "dead" || state === "finished")) restart();
    if (e.key === "Enter" && state === "menu") {
      const startBtn = document.getElementById("start-btn");
      if (startBtn && !startBtn.disabled) startBtn.click();
    }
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
  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }
  function limitGrade(samples, passes) {
    const out = samples.map((p) => ({ ...p }));
    const maxUp = MAX_UP_GRADE * STEP;
    const maxDown = MAX_DOWN_GRADE * STEP;
    for (let k = 0; k < passes; k++) {
      for (let i = 1; i < out.length; i++) {
        out[i].y = clamp(out[i].y, out[i - 1].y - maxUp, out[i - 1].y + maxDown);
      }
      for (let i = out.length - 2; i >= 0; i--) {
        out[i].y = clamp(out[i].y, out[i + 1].y - maxDown, out[i + 1].y + maxUp);
      }
    }
    return out;
  }
  function sharpenTurns(values, amount) {
    const out = values.slice();
    const minTurn = 5;
    const maxExtra = AMP * 0.18;
    for (let i = 1; i < values.length - 1; i++) {
      const prev = values[i - 1], curr = values[i], next = values[i + 1];
      const left = curr - prev, right = next - curr;
      if (left * right >= 0 || Math.abs(left) + Math.abs(right) < minTurn) continue;
      const mid = (prev + next) * 0.5;
      out[i] = curr + clamp((curr - mid) * amount, -maxExtra, maxExtra);
    }
    return out;
  }
  function punchUpRallies(values, prices, amount) {
    const out = values.slice();
    const maxLift = AMP * 0.22;
    for (let i = 1; i < values.length; i++) {
      const prevPrice = prices[i - 1] || prices[i] || 1;
      const ret = (prices[i] - prevPrice) / prevPrice;
      if (ret <= 0) continue;
      const screenRise = Math.max(0, values[i - 1] - values[i]);
      const lift = clamp(screenRise * amount + ret * AMP * 2.2, 0, maxLift);
      out[i] -= lift;
      if (i + 1 < out.length) out[i + 1] -= lift * 0.22;
    }
    return out;
  }
  function sampleTerrainList(samples, x) {
    const last = samples[samples.length - 1];
    if (x <= 0) return samples[0].y;
    if (x >= last.x) return last.y;
    const idx = Math.floor(x / STEP);
    const a = samples[idx], b = samples[idx + 1] || a;
    const t = (x - a.x) / ((b.x - a.x) || 1);
    return a.y + (b.y - a.y) * t;
  }
  function updateCourseBounds() {
    let minY = Infinity, maxY = -Infinity;
    for (const p of terrain) {
      if (p.x < RUNWAY || p.x > finishX) continue;
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    if (!Number.isFinite(minY) || !Number.isFinite(maxY)) {
      minY = BASE_Y; maxY = BASE_Y + AMP;
    }
    const pad = Math.max(34, (maxY - minY) * 0.08);
    courseBounds = { minY: minY - pad, maxY: maxY + pad };
  }
  function buildTerrain(dataset) {
    data = dataset;
    const prices = data.prices;
    minP = Math.min(...prices); maxP = Math.max(...prices);
    const range = maxP - minP || 1;
    // Height profile: lightly smoothed, then rally-boosted so positive moves
    // read as stronger uphill sections without turning every drop vertical.
    let h = prices.map((p) => BASE_Y + (1 - (p - minP) / range) * AMP);
    h = smoothArr(h, data.timeframe === "D" ? 1 : 0);
    const boost = TERRAIN_BOOST[data.timeframe] || TERRAIN_BOOST.M;
    const mid = BASE_Y + AMP * 0.5;
    h = h.map((y) => mid + (y - mid) * boost);
    h = punchUpRallies(h, prices, RALLY_LIFT[data.timeframe] || RALLY_LIFT.M);
    h = sharpenTurns(h, CORNER_BOOST[data.timeframe] || CORNER_BOOST.M);
    const anchors = prices.map((p, i) => ({ x: RUNWAY + i * DX, y: h[i], price: p }));
    finishX = anchors[anchors.length - 1].x;
    // Angular stock-chart height at any x (flat runway / run-out at the ends).
    const cy = (x) => {
      if (x <= anchors[0].x) return anchors[0].y;
      if (x >= finishX) return anchors[anchors.length - 1].y;
      const i = Math.floor((x - anchors[0].x) / DX);
      const p1 = anchors[i], p2 = anchors[i + 1];
      const t = (x - p1.x) / (p2.x - p1.x);
      return p1.y + (p2.y - p1.y) * t;
    };
    const total = finishX + RUNOUT;
    const raw = [];
    for (let x = 0; x <= total; x += STEP) raw.push({ x, y: cy(x) });
    terrain = limitGrade(raw, 2);
    chart = prices.map((p, i) => {
      const x = RUNWAY + i * DX;
      return { x, y: sampleTerrainList(terrain, x), rawY: h[i], price: p };
    });
    updateCourseBounds();
    buildCoins();
  }
  // Coins: a trail hugging the terrain, arcs over big drops (reward jumping),
  // and big 500-point bonus coins floating above local peaks.
  function buildCoins() {
    coins = [];
    for (let x = RUNWAY + 160; x < finishX - 80; x += 150 + (Math.floor(x / 150) % 4) * 40) {
      coins.push({ x, y: terrainYAt(x) - 46, r: 9, val: 100, big: false, got: false, phase: x * 0.03 });
    }
    let arcs = 0;
    for (let i = 1; i < chart.length - 1 && arcs < 7; i++) {
      const a = chart[i], b = chart[i + 1];
      if (b.y - a.y > AMP * 0.28) {
        for (let k = 0; k < 5; k++) {
          const t = k / 4;
          coins.push({
            x: a.x + 30 + t * 240,
            y: a.y - 46 - Math.sin(t * Math.PI) * 88 + t * (b.y - a.y) * 0.25,
            r: 9, val: 100, big: false, got: false, phase: (a.x + k * 37) * 0.03,
          });
        }
        arcs++; i++;
      }
    }
    for (let i = 1; i < chart.length - 1; i++) {
      const p = chart[i];
      if (p.y < chart[i - 1].y - 30 && p.y < chart[i + 1].y - 30) {
        coins.push({ x: p.x, y: p.y - 90, r: 14, val: 500, big: true, got: false, phase: p.x * 0.03 });
      }
    }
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
  function terrainSlopeAt(x) {
    const dx = 10;
    return (terrainYAt(x + dx) - terrainYAt(x - dx)) / (2 * dx);
  }
  function terrainTangentAt(x) {
    const slope = terrainSlopeAt(x);
    const len = Math.hypot(1, slope) || 1;
    return [1 / len, slope / len];
  }
  function priceAt(x) {
    if (x <= chart[0].x) return chart[0].price;
    if (x >= finishX) return chart[chart.length - 1].price;
    const i = Math.floor((x - chart[0].x) / DX);
    const a = chart[i], b = chart[i + 1];
    const t = Math.max(0, Math.min(1, (x - a.x) / (b.x - a.x)));
    return a.price + (b.price - a.price) * t;
  }

  // ---- vehicle + rider ----
  function buildBike(x0, y0) {
    const L = vehicle.layout;
    const st = vehicle.stats;
    const wr = vehicle.wheelR;
    world = new World({ gravity: BASE_GRAVITY * st.weight, air: 0.994, iterations: 7, terrainY: terrainYAt, onImpact });
    const P = (key, o) => world.add(new Point(x0 + L[key][0], y0 + L[key][1], o));

    const rear = P("rear", { r: wr, kind: "wheel", friction: 0.985, rollingFriction: st.roll, bounce: st.bounce });
    const front = P("front", { r: wr, kind: "wheel", friction: 0.985, rollingFriction: st.roll, bounce: st.bounce });
    const bb = P("bb", { r: 6, kind: "frame" });   // bottom bracket / deck centre
    const seat = P("seat", { r: 6, kind: "frame" });
    const bar = P("bar", { r: 6, kind: "frame" });   // handlebar (front)

    // rider
    const pelvis = P("pelvis", { r: 8, kind: "body", friction: 0.7 });
    const chest = P("chest", { r: 9, kind: "body", friction: 0.7 });
    const head = P("head", { r: 13, kind: "head", friction: 0.6 });
    const hand = P("hand", { r: 6, kind: "body" });
    const foot = P("foot", { r: 6, kind: "body" });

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
    if (p.kind === "wheel" || p.kind === "frame") {
      if (p.kind === "wheel" && vdotn > 4.5) spawnDust(p.x, p.y + p.r * 0.6, Math.min(16, Math.round(vdotn * 1.6)), vdotn);
      return;
    }
    const force = vdotn;
    const minF = p.kind === "head" ? 3 : 3.5;
    if (force < minF) return;
    const hard = p.kind === "head" ? 7.5 : 14;
    const dmg = Math.max(0, force - minF) * (p.kind === "head" ? 3.2 : 1.0);
    health -= dmg;
    damageFlash = Math.min(1, damageFlash + dmg / 30);
    SFX.hurt(force);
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
    if ((moving && invFrames > 14) || invFrames > 26) wipeout();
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

  // ---- score helpers / particles ----
  function addPopup(x, y, text, col, size) {
    popups.push({ x, y, text, col, size: size || 14, vy: -1.4, life: 1 });
    if (popups.length > 24) popups.shift();
  }
  function spawnDust(x, y, n, pow) {
    for (let i = 0; i < n; i++) {
      sparks.push({
        x: x + (Math.random() - 0.5) * 8, y,
        vx: (Math.random() - 0.7) * (1 + pow * 0.25),
        vy: -Math.random() * (0.6 + pow * 0.12),
        r: 2 + Math.random() * 3,
        col: "rgba(150,162,184,0.5)", life: 0.55, grav: 0.015, fade: 0.028,
      });
    }
  }
  function spawnSparkle(x, y, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 3;
      sparks.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1,
        r: 1.2 + Math.random() * 1.8, col: "#ffd34d", life: 0.9, grav: 0.05, fade: 0.045,
      });
    }
  }
  function spawnConfetti(x, y) {
    const cols = ["#22f08a", "#ff5147", "#f3b13b", "#46e6d0", "#b18cff", "#ffd34d"];
    for (let i = 0; i < 110; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const sp = 3 + Math.random() * 9;
      sparks.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        r: 2 + Math.random() * 3, col: cols[i % cols.length],
        life: 1 + Math.random() * 0.4, grav: 0.11, fade: 0.006, rect: true,
      });
    }
  }
  function updateParticles() {
    for (const s of sparks) {
      s.vy += s.grav; s.x += s.vx; s.y += s.vy; s.vx *= 0.985;
      s.life -= s.fade;
      const gy = terrainYAt(s.x);
      if (s.y > gy - 1) { s.y = gy - 1; s.vy *= -0.35; s.vx *= 0.6; }
    }
    sparks = sparks.filter((s) => s.life > 0);
    for (const p of popups) { p.y += p.vy; p.vy *= 0.96; p.life -= 0.014; }
    popups = popups.filter((p) => p.life > 0);
  }
  function collectCoins() {
    const probes = [parts.bb, parts.chest, parts.head];
    for (const c of coins) {
      if (c.got || Math.abs(c.x - parts.bb.x) > 140) continue;
      for (const p of probes) {
        const dx = c.x - p.x, dy = c.y - p.y;
        const rr = c.r + 30;
        if (dx * dx + dy * dy < rr * rr) {
          c.got = true; coinsGot++;
          const now = perfNow();
          coinStreak = now - lastCoinAt < 1500 ? coinStreak + 1 : 0;
          lastCoinAt = now;
          score += c.val;
          addPopup(c.x, c.y - 16, "+" + c.val, c.big ? "#ffd34d" : C.amber, c.big ? 18 : 13);
          SFX.coin(coinStreak);
          spawnSparkle(c.x, c.y, c.big ? 16 : 7);
          break;
        }
      }
    }
  }
  // Airtime + flip tracking: accumulate frame rotation while airborne,
  // award points (scaled by combo) on a clean landing.
  function trackTricks() {
    const airborne = !parts.rear.grounded && !parts.front.grounded;
    const ang = Math.atan2(parts.front.y - parts.rear.y, parts.front.x - parts.rear.x);
    if (airborne) {
      if (!wasAir) { spinAccum = 0; airFrames = 0; }
      let d = ang - prevAngle;
      if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
      spinAccum += d;
      airFrames++;
    } else if (wasAir && !dead) {
      const flips = Math.floor((Math.abs(spinAccum) + 1.1) / (Math.PI * 2));
      let gained = 0, label = "";
      if (flips > 0) {
        combo = Math.min(combo + 1, 9);
        gained = 600 * flips * combo;
        label = (spinAccum < 0 ? "後空翻" : "前空翻") + (flips > 1 ? ` x${flips}` : "");
        comboTimer = 210;
        SFX.trick(flips + combo);
      } else if (airFrames > 42) {
        combo = Math.min(combo + 1, 9);
        gained = Math.round(airFrames * 3) * combo;
        label = "大滯空";
        comboTimer = 210;
        SFX.air();
      }
      if (gained > 0) {
        score += gained;
        if (gained > bestTrickScore) { bestTrickScore = gained; bestTrick = `${label} +${gained}`; }
        addPopup(parts.head.x, parts.head.y - 44, `${label}${combo > 1 ? ` COMBO x${combo}` : ""} +${gained}`, C.amber, 16);
      }
      airFrames = 0; spinAccum = 0;
    }
    prevAngle = ang;
    wasAir = airborne;
    if (comboTimer > 0) { comboTimer--; if (comboTimer === 0) combo = 0; }
  }

  function kill(reason) {
    if (dead) return;
    dead = true; deadReason = reason; deadAt = performance.now(); state = "dead";
    ragdoll(); // rider comes apart
    camShake = Math.min(26, camShake + 16);
    slowmo = 55; // savour the wipeout
    SFX.death();
    document.getElementById("hud").classList.add("hidden");
    setTouch(false);
    setTimeout(() => { if (state === "dead") showOverlay(reason); }, 900);
  }

  // ---- input / control ----
  function perfNow() { return performance.now(); }
  function registerUpTap() {
    upTaps.push(perfNow());
    if (upTaps.length > 16) upTaps.shift();
  }
  function control() {
    const grounded = parts.rear.grounded || parts.front.grounded;
    const accel = keys["arrowup"] || keys["w"] || keys[" "];
    const brake = keys["arrowdown"] || keys["s"];
    const leanBack = keys["arrowleft"] || keys["a"];
    const leanFwd = keys["arrowright"] || keys["d"];
    const midX = (parts.rear.x + parts.front.x) * 0.5;
    const [tx, ty] = terrainTangentAt(midX);

    // pedal: push wheels forward when grounded
    pedalPow += ((accel ? 1 : 0) - pedalPow) * 0.18;
    if (accel && grounded) {
      const f = 0.94 * pedalPow * vehicle.stats.pedal;
      parts.rear.addVel(tx * f, ty * f);
      parts.front.addVel(tx * f * 0.64, ty * f * 0.64);
    }
    // 強力上坡 / power climb: rapid ↑ taps build a charge that delivers extra
    // tangential force, biased uphill so steep grades become climbable.
    const nowT = perfNow();
    upTaps = upTaps.filter((t) => nowT - t <= CLIMB_TAP_WINDOW);
    const taps = upTaps.length;
    const target = taps >= CLIMB_TAP_MIN
      ? clamp((taps - CLIMB_TAP_MIN + 1) / (CLIMB_TAP_FULL - CLIMB_TAP_MIN + 1), 0, 1)
      : 0;
    if (target > climbPower) climbPower += (target - climbPower) * CLIMB_RISE;
    else climbPower = Math.max(0, climbPower - CLIMB_DECAY);
    if (climbPower > 0.04 && grounded) {
      const upBias = clamp(-ty, 0, 1);          // ty < 0 ⇒ the surface climbs ahead
      const f = CLIMB_FORCE * climbPower * (0.55 + upBias) * vehicle.stats.climb;
      parts.rear.addVel(tx * f, ty * f);
      parts.front.addVel(tx * f * 0.7, ty * f * 0.7);
    }
    if (brake) {
      const rearRoll = parts.rear.vx * tx + parts.rear.vy * ty;
      const frontRoll = parts.front.vx * tx + parts.front.vy * ty;
      parts.rear.addVel(-tx * rearRoll * 0.16, -ty * rearRoll * 0.16);
      parts.front.addVel(-tx * frontRoll * 0.14, -ty * frontRoll * 0.14);
      if (grounded) parts.rear.addVel(-tx * 0.38, -ty * 0.38);
    }
    // lean: a smoothed posture input, so taps make corrections instead of flips.
    const targetLean = (leanFwd ? 1 : 0) - (leanBack ? 1 : 0);
    leanInput += (targetLean - leanInput) * LEAN_RESPONSE;
    if (Math.abs(leanInput) < 0.01) leanInput = 0;
    if (leanInput !== 0) {
      const vx = (parts.rear.vx + parts.front.vx) * 0.5;
      const speedScale = clamp(Math.abs(vx) / 10, 0.45, 1.05);
      const airScale = grounded ? 1 : 0.62;
      applyTorque(leanInput * LEAN_TORQUE * speedScale * airScale * vehicle.stats.lean);
    }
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

    frameNo++;
    if (state === "playing") {
      control();
      world.step();
      detectCrash();
      trackTricks();
      collectCoins();
      updateBlood();
      updateParticles();
      checkProgress();
      const vx = (parts.rear.vx + parts.front.vx) * 0.5;
      wheelAngle += vx / 21;
      speedKmh = Math.abs(vx) * 3.6 * 1.6;
      if ((parts.rear.grounded || parts.front.grounded) && Math.abs(vx) > 7 && frameNo % 3 === 0) {
        spawnDust(parts.rear.x - vx * 0.4, parts.rear.y + parts.rear.r * 0.7, 1, 2);
      }
      if (climbPower > 0.5 && !boostPlayed) { boostPlayed = true; SFX.boost(); }
      else if (climbPower < 0.2) boostPlayed = false;
      SFX.wind(clamp(speedKmh / 260, 0, 1));
    } else if (state === "dead" || state === "finished") {
      // slow-motion for the first beat of a wipeout, then settle normally
      if (slowmo > 0) { slowmo--; if (frameNo % 3 === 0) world.step(); }
      else world.step();
      updateBlood();
      updateParticles();
      SFX.wind(0);
    } else {
      SFX.wind(0);
    }

    render();
    updateHud();
  }

  function checkProgress() {
    const x = parts.rear.x;
    if (x > distMax) score += (x - distMax) * 0.06; // steady points for forward progress
    distMax = Math.max(distMax, x);
    if (x >= finishX) {
      state = "finished";
      SFX.finish();
      spawnConfetti((parts.rear.x + parts.front.x) / 2, parts.head.y - 40);
      document.getElementById("hud").classList.add("hidden");
      setTouch(false);
      setTimeout(() => { if (state === "finished") showOverlay("ride complete"); }, 900);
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
    const bikeX = (parts.rear.x + parts.front.x) / 2;
    const bikeY = (parts.rear.y + parts.front.y) / 2;
    const vx = (parts.rear.vx + parts.front.vx) * 0.5;
    const lead = state === "playing" ? clamp(vx * 14, 70, 260) : 0;
    let tcx = bikeX + lead;
    let tcy = bikeY * 0.72 + terrainYAt(bikeX + lead) * 0.28 - 54;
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
    drawCoins();
    drawBike();
    drawRider();
    drawClimbFx();
    drawBlood();
    drawParticles();
    drawPopups();
    drawCombo();

    ctx.restore();

    drawSpeedLines(w, h);
    drawDamageFlash(w, h);
    drawMinimap(w, h);
  }

  function drawCoins() {
    const t = perfNow() / 1000;
    for (const c of coins) {
      if (c.got || c.x < camX - 1100 || c.x > camX + 1500) continue;
      const y = c.y + Math.sin(t * 2.2 + c.phase) * 4;
      const rx = Math.max(2.5, c.r * Math.abs(Math.sin(t * 3.4 + c.phase)));
      if (c.big) {
        const g = ctx.createRadialGradient(c.x, y, 2, c.x, y, c.r * 3);
        g.addColorStop(0, "rgba(243,177,59,0.35)");
        g.addColorStop(1, "rgba(243,177,59,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(c.x, y, c.r * 3, 0, 7); ctx.fill();
      }
      ctx.fillStyle = c.big ? "#ffd34d" : "#f3b13b";
      ctx.beginPath(); ctx.ellipse(c.x, y, rx, c.r, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = c.big ? "#f3b13b" : "#b5832a";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(c.x, y, rx, c.r, 0, 0, 7); ctx.stroke();
      if (rx > c.r * 0.5) {
        ctx.fillStyle = "#7a5510";
        ctx.font = `800 ${Math.round(c.r * 1.1)}px ui-monospace, monospace`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("$", c.x, y + 1);
        ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      }
    }
  }

  function drawParticles() {
    for (const s of sparks) {
      ctx.globalAlpha = clamp(s.life, 0, 1);
      ctx.fillStyle = s.col;
      if (s.rect) ctx.fillRect(s.x - s.r, s.y - s.r * 0.6, s.r * 2, s.r * 1.2);
      else { ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }

  function drawPopups() {
    for (const p of popups) {
      ctx.globalAlpha = clamp(p.life * 1.4, 0, 1);
      ctx.font = `800 ${p.size}px "Saira Condensed", ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.fillStyle = p.col;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = "left";
  }

  function drawCombo() {
    if (state !== "playing" || combo < 2) return;
    const cx = parts.head.x, cy = parts.head.y - 64;
    ctx.textAlign = "center";
    ctx.font = "800 17px 'Saira Condensed', ui-monospace, monospace";
    ctx.fillStyle = C.amber;
    ctx.fillText(`COMBO x${combo}`, cx, cy);
    ctx.fillStyle = "rgba(243,177,59,0.28)";
    ctx.fillRect(cx - 30, cy + 5, 60, 3);
    ctx.fillStyle = C.amber;
    ctx.fillRect(cx - 30, cy + 5, 60 * (comboTimer / 210), 3);
    ctx.textAlign = "left";
  }

  function drawSpeedLines(w, h) {
    if (state !== "playing" || speedKmh < 105) return;
    const a = clamp((speedKmh - 105) / 150, 0, 1);
    ctx.strokeStyle = `rgba(205,214,228,${0.05 + a * 0.1})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const y = (i * 137 + 40) % h;
      const len = 60 + a * 160 + ((i * 31) % 60);
      const x = w - ((frameNo * (18 + a * 26) + i * 173) % (w + len));
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
    }
  }

  function drawDamageFlash(w, h) {
    if (damageFlash < 0.01) { damageFlash = 0; return; }
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.72);
    g.addColorStop(0, "rgba(224,19,19,0)");
    g.addColorStop(1, `rgba(224,19,19,${damageFlash * 0.45})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    damageFlash *= 0.9;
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
    const bottom = courseBounds.maxY + GROUND_PAD;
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
    ctx.fillRect(terrain[0].x, courseBounds.maxY + 220, terrain[terrain.length - 1].x, GROUND_PAD);

    // tinted band just under the line, colored by local direction
    ctx.lineJoin = "miter"; ctx.lineCap = "square"; ctx.miterLimit = 8;
    for (let i = 0; i < terrain.length - 1; i++) {
      const a = terrain[i], b = terrain[i + 1];
      const grade = (b.y - a.y) / ((b.x - a.x) || 1);
      const mag = clamp(Math.abs(grade) / 0.62, 0, 1);
      const up = grade < -0.012;
      const flat = Math.abs(grade) <= 0.012;
      const band = 28 + mag * 32;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      ctx.lineTo(b.x, b.y + band); ctx.lineTo(a.x, a.y + band);
      ctx.closePath();
      ctx.fillStyle = flat ? "rgba(120,140,170,0.05)" : up ? C.upFill : C.downFill;
      ctx.fill();
    }
    // glow + price line itself (the rideable surface)
    for (let i = 0; i < terrain.length - 1; i++) {
      const a = terrain[i], b = terrain[i + 1];
      const grade = (b.y - a.y) / ((b.x - a.x) || 1);
      const mag = clamp(Math.abs(grade) / 0.62, 0, 1);
      const up = grade < -0.012;
      const flat = Math.abs(grade) <= 0.012;
      if (!flat) {
        ctx.strokeStyle = up ? `rgba(34,240,138,${0.16 + mag * 0.24})` : `rgba(255,81,71,${0.16 + mag * 0.24})`;
        ctx.lineWidth = 10 + mag * 10;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.strokeStyle = flat ? C.muted : up ? C.up : C.down;
      ctx.lineWidth = 5 + mag * 1.8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    drawTrendMarkers();
    // start & finish flags
    flag({ x: RUNWAY, y: terrainYAt(RUNWAY) }, "START", C.muted);
    flag({ x: finishX, y: chart[chart.length - 1].y }, "EXIT", C.amber);
  }
  function drawTrendMarkers() {
    for (let i = 1; i < chart.length; i++) {
      const p = chart[i], prev = chart[i - 1];
      const chg = (p.price - prev.price) / (prev.price || p.price || 1);
      const mag = Math.abs(chg);
      const visualMag = chg >= 0 ? mag * 1.35 : mag;
      const col = chg >= 0 ? C.up : C.down;
      const r = 1.8 + clamp(visualMag * 105, 0, chg >= 0 ? 8 : 6);
      ctx.fillStyle = mag > 0.01 ? col : "rgba(205,214,228,0.18)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, 7);
      ctx.fill();
      if (mag > (chg >= 0 ? 0.018 : 0.028)) {
        const dir = chg >= 0 ? -1 : 1;
        const y = p.y + dir * 15;
        ctx.fillStyle = col;
        ctx.beginPath();
        if (dir < 0) {
          ctx.moveTo(p.x, y - 7); ctx.lineTo(p.x - 6, y + 5); ctx.lineTo(p.x + 6, y + 5);
        } else {
          ctx.moveTo(p.x, y + 7); ctx.lineTo(p.x - 6, y - 5); ctx.lineTo(p.x + 6, y - 5);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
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
    const col = vehicle.colors;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    switch (vehicle.style) {
      case "scooter": drawScooter(col); break;
      case "moto": drawMoto(col); break;
      case "skate": drawSkate(col); break;
      case "bmx": drawBmx(col); break;
      default: drawClassicBike(col);
    }
  }

  function drawClassicBike(col) {
    const { rear, front, bb, seat, bar } = parts;
    ctx.strokeStyle = col.frame; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(rear.x, rear.y); ctx.lineTo(bb.x, bb.y);
    ctx.lineTo(seat.x, seat.y); ctx.lineTo(rear.x, rear.y);
    ctx.lineTo(front.x, front.y); ctx.lineTo(bb.x, bb.y);
    ctx.moveTo(seat.x, seat.y); ctx.lineTo(bar.x, bar.y); ctx.lineTo(front.x, front.y);
    ctx.stroke();
    saddle(seat, bar, col);
    spokeWheel(rear, col, 6); spokeWheel(front, col, 6);
  }

  function drawBmx(col) {
    const { rear, front, bb, seat, bar } = parts;
    ctx.strokeStyle = col.frame; ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(rear.x, rear.y); ctx.lineTo(bb.x, bb.y);
    ctx.lineTo(seat.x, seat.y); ctx.lineTo(rear.x, rear.y);
    ctx.lineTo(front.x, front.y); ctx.lineTo(bb.x, bb.y);
    ctx.moveTo(seat.x, seat.y); ctx.lineTo(bar.x, bar.y); ctx.lineTo(front.x, front.y);
    ctx.stroke();
    // stubby seat post + small saddle
    saddle(seat, bar, col, 0.7);
    // axle pegs
    ctx.fillStyle = col.dark;
    for (const w of [rear, front]) {
      const tang = unit(front.x - rear.x, front.y - rear.y);
      ctx.beginPath(); ctx.arc(w.x - tang[0] * (vehicle.wheelR + 5), w.y - tang[1] * (vehicle.wheelR + 5), 3, 0, 7); ctx.fill();
    }
    spokeWheel(rear, col, 5); spokeWheel(front, col, 5);
  }

  function drawScooter(col) {
    const { rear, front, bb, bar } = parts;
    // deck between the wheels
    const [tx, ty] = unit(front.x - rear.x, front.y - rear.y);
    const [nx, ny] = [-ty, tx];
    const deckBack = [rear.x + tx * 8, rear.y + ty * 8];
    const deckFront = [front.x - tx * 14, front.y - ty * 14];
    const lift = vehicle.wheelR - 4;
    ctx.fillStyle = col.frame;
    ctx.beginPath();
    ctx.moveTo(deckBack[0] - nx * lift, deckBack[1] - ny * lift);
    ctx.lineTo(deckFront[0] - nx * lift, deckFront[1] - ny * lift);
    ctx.lineTo(deckFront[0] - nx * (lift + 7), deckFront[1] - ny * (lift + 7));
    ctx.lineTo(deckBack[0] - nx * (lift + 7), deckBack[1] - ny * (lift + 7));
    ctx.closePath(); ctx.fill();
    // rear fork + front fork/stem to handlebar
    ctx.strokeStyle = col.dark; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(rear.x, rear.y); ctx.lineTo(deckBack[0] - nx * (lift + 3), deckBack[1] - ny * (lift + 3));
    ctx.stroke();
    ctx.strokeStyle = col.frame; ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(front.x, front.y); ctx.lineTo(bar.x, bar.y);  // tall stem
    ctx.stroke();
    // T handlebar
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(bar.x - nx * 11 - tx * 4, bar.y - ny * 11 - ty * 4);
    ctx.lineTo(bar.x + nx * 11 - tx * 4, bar.y + ny * 11 - ty * 4);
    ctx.stroke();
    solidWheel(rear, col); solidWheel(front, col);
  }

  function drawMoto(col) {
    const { rear, front, bb, seat, bar } = parts;
    const [tx, ty] = unit(front.x - rear.x, front.y - rear.y);
    const [nx, ny] = [-ty, tx];
    // body shell
    ctx.fillStyle = col.body || col.dark;
    ctx.strokeStyle = col.frame; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rear.x - tx * 2 - nx * 8, rear.y - ty * 2 - ny * 8);
    ctx.lineTo(seat.x - nx * 6, seat.y - ny * 6);
    ctx.lineTo(bar.x - nx * 4, bar.y - ny * 4);
    ctx.lineTo(front.x - nx * 6, front.y - ny * 6);
    ctx.lineTo(bb.x - nx * 2, bb.y - ny * 2);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // seat pad
    ctx.fillStyle = "#15181f";
    ctx.beginPath();
    ctx.ellipse(seat.x, seat.y - 4, 16, 6, Math.atan2(ty, tx), 0, 7); ctx.fill();
    // fork
    ctx.strokeStyle = col.dark; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(front.x, front.y); ctx.lineTo(bar.x, bar.y); ctx.stroke();
    // handlebar
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(bar.x - nx * 9, bar.y - ny * 9);
    ctx.lineTo(bar.x + nx * 5, bar.y + ny * 5);
    ctx.stroke();
    motoWheel(rear, col); motoWheel(front, col);
  }

  function drawSkate(col) {
    const { rear, front } = parts;
    const [tx, ty] = unit(front.x - rear.x, front.y - rear.y);
    const [nx, ny] = [-ty, tx];
    const lift = vehicle.wheelR + 3;
    const back = [rear.x - tx * 12, rear.y - ty * 12];
    const fwd = [front.x + tx * 12, front.y + ty * 12];
    // trucks
    ctx.strokeStyle = col.dark; ctx.lineWidth = 4;
    for (const w of [rear, front]) {
      ctx.beginPath(); ctx.moveTo(w.x, w.y); ctx.lineTo(w.x - nx * lift, w.y - ny * lift); ctx.stroke();
    }
    // deck with kicktails
    ctx.fillStyle = col.frame;
    ctx.beginPath();
    ctx.moveTo(back[0] - nx * lift, back[1] - ny * lift);
    ctx.lineTo(back[0] - nx * (lift + 6) - tx * 4, back[1] - ny * (lift + 6) - ty * 4);
    ctx.lineTo(fwd[0] - nx * (lift + 6) + tx * 4, fwd[1] - ny * (lift + 6) + ty * 4);
    ctx.lineTo(fwd[0] - nx * lift, fwd[1] - ny * lift);
    ctx.closePath(); ctx.fill();
    // grip-tape top stripe
    ctx.strokeStyle = col.accent; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(back[0] - nx * (lift + 6), back[1] - ny * (lift + 6));
    ctx.lineTo(fwd[0] - nx * (lift + 6), fwd[1] - ny * (lift + 6));
    ctx.stroke();
    solidWheel(rear, col); solidWheel(front, col);
  }

  // saddle + seat post helper for pedal bikes
  function saddle(seat, bar, col, scale) {
    const s = scale || 1;
    ctx.fillStyle = col.frame;
    ctx.save(); ctx.translate(seat.x, seat.y);
    ctx.beginPath(); ctx.ellipse(0, -2, 11 * s, 4, 0, 0, 7); ctx.fill();
    ctx.restore();
  }

  function unit(x, y) { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; }

  function spokeWheel(p, col, n) {
    ctx.strokeStyle = col.frame; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.stroke();
    ctx.strokeStyle = col.dark; ctx.lineWidth = 1.4;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(wheelAngle);
    for (let i = 0; i < n; i++) {
      ctx.rotate((Math.PI * 2) / n);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(p.r - 2, 0); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = col.frame;
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, 7); ctx.fill();
  }

  function solidWheel(p, col) {
    ctx.fillStyle = col.dark;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
    ctx.strokeStyle = col.frame; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.stroke();
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(wheelAngle);
    ctx.strokeStyle = col.accent; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-p.r + 2, 0); ctx.lineTo(p.r - 2, 0); ctx.stroke();
    ctx.restore();
  }

  function motoWheel(p, col) {
    ctx.fillStyle = "#0c0e13";
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
    ctx.strokeStyle = col.dark; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r - 2, 0, 7); ctx.stroke();
    // rim + a few thick spokes
    ctx.strokeStyle = col.frame; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.5, 0, 7); ctx.stroke();
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(wheelAngle);
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(p.r * 0.5, 0); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = col.frame;
    ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, 7); ctx.fill();
  }

  function drawRider() {
    const { pelvis, chest, head, hand, foot, bar } = parts;
    const col = vehicle.colors;
    const hurt = health < 60;
    const limb = hurt ? "#c9a9a9" : "#b9c2d2";
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    // legs
    ctx.strokeStyle = limb; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(pelvis.x, pelvis.y); ctx.lineTo(foot.x, foot.y); ctx.stroke();
    // torso
    ctx.strokeStyle = hurt ? "#9a3b3b" : col.torso; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(pelvis.x, pelvis.y); ctx.lineTo(chest.x, chest.y); ctx.stroke();
    // arm — onto the handlebar, or loose for the skateboard
    ctx.strokeStyle = limb; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(chest.x, chest.y); ctx.lineTo(hand.x, hand.y);
    if (vehicle.hand === "bar") ctx.lineTo(bar.x, bar.y);
    ctx.stroke();
    // head + helmet (helmet brim uses the vehicle accent)
    ctx.fillStyle = hurt ? "#caa" : "#e8d3b0";
    ctx.beginPath(); ctx.arc(head.x, head.y, head.r, 0, 7); ctx.fill();
    ctx.fillStyle = col.accent;
    ctx.beginPath(); ctx.arc(head.x, head.y, head.r, Math.PI, 2 * Math.PI); ctx.fill();
    ctx.fillRect(head.x - head.r, head.y - 2, head.r * 2, 3);
  }

  // glowing aura + thrust chevrons + label while the power climb is engaged
  function drawClimbFx() {
    if (climbPower <= 0.04 || state !== "playing") return;
    const { rear, front } = parts;
    const cx = (rear.x + front.x) / 2, cy = (rear.y + front.y) / 2;
    const [tx, ty] = terrainTangentAt(cx);
    const p = climbPower;
    const t = perfNow() / 1000;
    const pulse = 0.6 + 0.4 * Math.sin(t * 18);
    // forward-uphill aura
    const R = 64 + p * 28;
    const g = ctx.createRadialGradient(cx, cy, 6, cx, cy, R);
    g.addColorStop(0, `rgba(243,177,59,${0.22 * p * pulse})`);
    g.addColorStop(0.55, `rgba(34,240,138,${0.10 * p})`);
    g.addColorStop(1, "rgba(34,240,138,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
    // thrust chevrons streaming up the slope behind the bike
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(ty, tx));
    ctx.strokeStyle = `rgba(243,177,59,${0.55 * p * pulse})`;
    ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.lineJoin = "round";
    const drift = (t * 120) % 16;
    for (let i = 0; i < 3; i++) {
      const off = -36 - i * 16 - drift;
      ctx.beginPath();
      ctx.moveTo(off - 8, -9); ctx.lineTo(off, 0); ctx.lineTo(off - 8, 9);
      ctx.stroke();
    }
    ctx.restore();
    // label
    ctx.fillStyle = `rgba(243,177,59,${0.85 * p})`;
    ctx.font = "800 13px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.fillText("⚡ 強力上坡", cx, cy - 82);
    ctx.textAlign = "left";
  }

  function drawMinimap(w, h) {
    const margin = 16;
    const mw = clamp(w - margin * 2, 240, 620), mh = 58;
    const mx = (w - mw) / 2, my = h - mh - 18;
    ctx.fillStyle = "rgba(10,13,19,0.8)";
    roundRect(mx - 10, my - 10, mw + 20, mh + 20, 8); ctx.fill();
    ctx.strokeStyle = "rgba(120,140,170,0.18)"; ctx.lineWidth = 1; ctx.stroke();
    const mapX = (x) => mx + clamp((x - RUNWAY) / (finishX - RUNWAY || 1), 0, 1) * mw;
    const mapY = (y) => {
      const t = (y - courseBounds.minY) / (courseBounds.maxY - courseBounds.minY || 1);
      return my + clamp(t, 0, 1) * mh;
    };
    ctx.lineJoin = "miter"; ctx.lineCap = "square"; ctx.miterLimit = 6;
    for (let i = 0; i < chart.length - 1; i++) {
      const a = chart[i], b = chart[i + 1];
      const chg = (b.price - a.price) / (a.price || b.price || 1);
      const mag = clamp(Math.abs(chg) / 0.035, 0, 1);
      const up = chg > 0.0004;
      const flat = Math.abs(chg) <= 0.0004;
      ctx.strokeStyle = flat ? "rgba(120,140,170,0.42)" : up ? C.up : C.down;
      ctx.lineWidth = flat ? 2 : 2.4 + mag * 1.3;
      ctx.beginPath();
      ctx.moveTo(mapX(a.x), mapY(a.y));
      ctx.lineTo(mapX(b.x), mapY(b.y));
      ctx.stroke();
    }
    const prog = Math.max(0, Math.min(1, (parts.rear.x - RUNWAY) / (finishX - RUNWAY)));
    const markerX = clamp(parts.rear.x, RUNWAY, finishX);
    const markerY = terrainYAt(markerX);
    ctx.fillStyle = C.amber;
    ctx.beginPath(); ctx.arc(mx + prog * mw, mapY(markerY), 4.5, 0, 7); ctx.fill();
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
    const scoreEl = document.getElementById("hud-score");
    if (scoreEl) scoreEl.textContent = Math.round(score).toLocaleString();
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
  const DEATH_QUIPS = [
    "融資斷頭，出場。", "這根 K 棒不講武德。", "主力洗盤，把你洗下車。",
    "追高殺低，粉身碎骨。", "你已被市場情緒收割。", "跌停鎖死，逃不掉了。",
    "隔日沖大戶感謝你的貢獻。",
  ];
  const WIN_QUIPS = ["鑽石手認證 💎", "你就是波段之神。", "存活即獲利。", "收盤鐘響，你還活著。", "這波操作，很可以。"];
  function showOverlay(reason) {
    const ov = document.getElementById("result");
    const title = document.getElementById("result-title");
    const sub = document.getElementById("result-sub");
    const price = priceAt(distMax);
    const chg = ((price - data.prices[0]) / data.prices[0]) * 100;
    if (state === "finished") {
      const quip = WIN_QUIPS[Math.floor(Math.random() * WIN_QUIPS.length)];
      title.textContent = "你撐到了收盤";
      title.style.color = C.up;
      sub.innerHTML = `${data.name} · ${data.sym} &nbsp; 全程完成 &nbsp;|&nbsp; 報酬 ${chg >= 0 ? "+" : ""}${chg.toFixed(2)}% &nbsp;|&nbsp; 剩餘體力 ${Math.round(Math.max(0, health))}%<br /><span style="color:var(--text)">${quip}</span>`;
    } else {
      const quip = DEATH_QUIPS[Math.floor(Math.random() * DEATH_QUIPS.length)];
      title.textContent = reason;
      title.style.color = C.down;
      const prog = Math.round(Math.max(0, Math.min(100, ((distMax - RUNWAY) / (finishX - RUNWAY)) * 100)));
      sub.innerHTML = `${data.name} · ${data.sym} &nbsp; 騎到第 ${prog}% &nbsp;|&nbsp; 此處 ${chg >= 0 ? "+" : ""}${chg.toFixed(2)}%<br /><span style="color:var(--text)">${quip}</span>`;
    }
    renderResultStats();
    ov.classList.remove("hidden");
    setTimeout(() => ov.classList.add("show"), 30);
  }
  function renderResultStats() {
    const el = document.getElementById("result-stats");
    if (!el) return;
    const key = `sedwheels-best-${data.market}-${data.sym}-${data.timeframe}`;
    let best = 0;
    try { best = Number(localStorage.getItem(key)) || 0; } catch (e) {}
    const sc = Math.round(score);
    const isRecord = sc > best;
    if (isRecord) { try { localStorage.setItem(key, String(sc)); } catch (e) {} }
    el.innerHTML =
      `<div class="rs"><div class="k">得分</div><div class="v" style="color:${C.amber}">${sc.toLocaleString()}</div></div>` +
      `<div class="rs"><div class="k">金幣</div><div class="v">${coinsGot}</div></div>` +
      `<div class="rs"><div class="k">最佳特技</div><div class="v trick">${bestTrick || "—"}</div></div>` +
      `<div class="rs"><div class="k">最高紀錄</div><div class="v" style="color:${isRecord ? C.up : "var(--text)"}">${Math.max(best, sc).toLocaleString()}${isRecord ? " 🏆" : ""}</div></div>`;
  }

  function start(dataset, vehicleId) {
    if (vehicleId && VEHICLE_BY_ID[vehicleId]) vehicle = VEHICLE_BY_ID[vehicleId];
    buildTerrain(dataset);
    document.getElementById("hud-sym").textContent = data.sym;
    document.getElementById("hud-name").textContent = data.name;
    const src = document.getElementById("hud-source");
    if (src) {
      src.textContent = data.source === "live" ? "LIVE" : "SIM";
      src.style.color = data.source === "live" ? C.up : C.amber;
    }
    const x0 = 44;
    const y0 = terrainYAt(x0) - 60;
    blood = []; stains = []; health = 100; dead = false; distMax = x0;
    camX = x0; camY = y0; camShake = 0; wheelAngle = 0; leanInput = 0; invFrames = 0;
    upTaps = []; climbPower = 0;
    score = 0; coinsGot = 0; combo = 0; comboTimer = 0;
    bestTrick = ""; bestTrickScore = 0;
    sparks = []; popups = [];
    wasAir = false; airFrames = 0; spinAccum = 0; prevAngle = 0;
    coinStreak = 0; lastCoinAt = 0;
    damageFlash = 0; slowmo = 0; boostPlayed = false;
    buildBike(x0, y0);
    state = "playing";
    started = performance.now();
    SFX.ensure(); // user gesture just happened — safe to unlock audio
    document.getElementById("menu").classList.remove("show");
    setTimeout(() => document.getElementById("menu").classList.add("hidden"), 350);
    document.getElementById("result").classList.remove("show", "hidden");
    document.getElementById("result").classList.add("hidden");
    document.getElementById("hud").classList.remove("hidden");
    setTouch(true);
  }

  function restart() {
    document.getElementById("result").classList.remove("show");
    setTimeout(() => {
      document.getElementById("result").classList.add("hidden");
      start(window.__currentData, window.__currentVehicle);
    }, 250);
  }
  function toMenu() {
    state = "menu";
    document.getElementById("hud").classList.add("hidden");
    document.getElementById("result").classList.add("hidden");
    setTouch(false);
    const m = document.getElementById("menu");
    m.classList.remove("hidden"); setTimeout(() => m.classList.add("show"), 20);
  }

  // ---- touch controls (shown via CSS only on coarse pointers) ----
  function setTouch(v) {
    const el = document.getElementById("touch");
    if (el) el.classList.toggle("hidden", !v);
  }
  (function bindTouch() {
    const el = document.getElementById("touch");
    if (!el) return;
    el.querySelectorAll(".tbtn").forEach((b) => {
      const k = b.dataset.k;
      const off = (e) => { e.preventDefault(); keys[k] = false; };
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        try { b.setPointerCapture(e.pointerId); } catch (err) {}
        keys[k] = true;
        if (k === "arrowup" && state === "playing") registerUpTap();
      });
      b.addEventListener("pointerup", off);
      b.addEventListener("pointercancel", off);
      b.addEventListener("contextmenu", (e) => e.preventDefault());
    });
  })();

  // expose to UI
  window.SED = {
    VEHICLES: VEHICLES.map((v) => ({ id: v.id, name: v.name, tag: v.tag, desc: v.desc, colors: v.colors, bars: v.stats.bars })),
    startWith(dataset, vehicleId) { window.__currentData = dataset; window.__currentVehicle = vehicleId; start(dataset, vehicleId); },
    restart,
    toMenu,
    // offline frame pump (rAF is throttled in hidden/preview iframes).
    // mode: falsy = coast · true|"pedal" = hold ↑ · "mash" = rapid-tap ↑ (power climb)
    _pump(n, mode) {
      const pedal = mode === true || mode === "pedal" || mode === "mash";
      const mash = mode === "mash";
      for (let i = 0; i < (n || 1); i++) {
        if (state === "playing") {
          if (pedal) keys["arrowup"] = true;
          if (mash && i % 2 === 0) registerUpTap();
          control();
          world.step();
          detectCrash();
          trackTricks();
          collectCoins();
          updateBlood();
          updateParticles();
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
        climbPower: Math.round(climbPower * 100) / 100,
        upTaps: upTaps.length,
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
