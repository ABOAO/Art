// game.js — Sed Wheels. Ride a bike down a stock chart. Bleed on impact.

(function () {
  const { Point, World } = window.ENGINE;
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const skyline = new Image();
  skyline.src = "assets/market-at-night.webp";
  skyline.onload = () => render(0);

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
      toggle() {
        muted = !muted;
        if (master) master.gain.setTargetAtTime(muted ? 0 : 0.4, ac.currentTime, 0.015);
        if (muted && windGain) windGain.gain.value = 0;
        return muted;
      },
      pause(paused) {
        if (!ac) return;
        (paused ? ac.suspend() : ac.resume()).catch(() => {});
      },
      coin(streak) { tone(760 * Math.pow(2, Math.min(streak || 0, 9) / 12), 0.09, { type: "triangle", vol: 0.14, slide: 240 }); },
      trick(n) { tone(440, 0.1, { type: "square", vol: 0.09 }); tone(660 * (1 + 0.12 * Math.min(n || 1, 4)), 0.16, { type: "square", vol: 0.11, delay: 0.07 }); },
      air() { tone(520, 0.14, { type: "sine", vol: 0.09, slide: 200 }); },
      hurt(f) { burst(0.14, Math.min(0.5, 0.1 + f * 0.03), 900); },
      death() { burst(0.5, 0.5, 500); tone(220, 0.7, { type: "sawtooth", vol: 0.14, slide: -140 }); tone(110, 0.9, { type: "sine", vol: 0.18, slide: -40, delay: 0.1 }); },
      finish() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: "triangle", vol: 0.15, delay: i * 0.11 })); },
      boost() { tone(300, 0.32, { type: "sawtooth", vol: 0.07, slide: 420 }); },
      jump() { tone(330, 0.12, { type: "square", vol: 0.08, slide: 180 }); },
      eject() { burst(0.14, 0.25, 1500); tone(520, 0.34, { type: "sawtooth", vol: 0.09, slide: 380 }); },
      gib() { burst(0.26, 0.45, 620); tone(180, 0.2, { type: "sawtooth", vol: 0.08, slide: -80 }); },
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
      wheelR: 21, hand: "bar", style: "bike", pedals: true,
      colors: { frame: "#dfe6f0", dark: "#8b94a6", accent: "#f3b13b", torso: "#3a6ea5", body: null },
      rider: { skin: "#ecc9a3", shirt: "#3a6ea5", pants: "#333a4c", shoe: "#232838", hat: "cap", hatCol: "#f3b13b", detail: "tie", detailCol: "#ffd34d" },
      stats: { pedal: 1.0, climb: 1.0, roll: 0.994, weight: 1.0, lean: 1.0, bounce: 0.08, jump: 1.0,
               bars: { spd: 3, climb: 3, agi: 3, wt: 3 } },
      layout: {
        rear: [0, 0], front: [92, 0], bb: [46, -8], seat: [38.6, -54], bar: [86, -50],
        pelvis: [40.5, -62], chest: [46, -98], head: [51.5, -126], hand: [84, -56], foot: [46, 4],
      },
    },
    {
      id: "bmx", name: "BMX 越野", tag: "DIRT BMX", desc: "小車身、超強爬坡與彈跳，極速一般。",
      wheelR: 18, hand: "bar", style: "bmx", pedals: true,
      colors: { frame: "#ff9a3c", dark: "#b5642a", accent: "#ffd34d", torso: "#d6622e", body: null },
      rider: { skin: "#e3b48a", shirt: "#d6622e", pants: "#2b2f3c", shoe: "#1d222e", hat: "helmet", hatCol: "#ffd34d" },
      stats: { pedal: 0.93, climb: 1.4, roll: 0.990, weight: 0.92, lean: 1.42, bounce: 0.17, jump: 1.3,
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
      rider: { skin: "#f0d0ac", shirt: "#1f8f86", pants: "#39404f", shoe: "#22303c", hat: "helmet", hatCol: "#8ef7ea" },
      stats: { pedal: 1.06, climb: 0.72, roll: 0.995, weight: 0.8, lean: 1.26, bounce: 0.06, jump: 1.15,
               bars: { spd: 3, climb: 2, agi: 4, wt: 1 } },
      layout: {
        rear: [0, 0], front: [76, 0], bb: [34, 2], seat: [34, -48], bar: [72, -80],
        pelvis: [36, -58], chest: [38, -98], head: [40, -126], hand: [70, -74], foot: [33, -18],
      },
    },
    {
      id: "moto", name: "重機", tag: "STREET MOTO", desc: "極速最高、最穩，但轉向遲鈍、撞擊很重。",
      wheelR: 23, hand: "bar", style: "moto",
      colors: { frame: "#ff5147", dark: "#7d1410", accent: "#ffd34d", torso: "#222833", body: "#2b3340" },
      rider: { skin: "#e5bd93", shirt: "#222833", pants: "#191d26", shoe: "#11141b", hat: "full", hatCol: "#ff5147" },
      stats: { pedal: 1.36, climb: 0.85, roll: 0.997, weight: 1.34, lean: 0.62, bounce: 0.05, jump: 0.6,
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
      rider: { skin: "#dfc09c", shirt: "#5b3fa6", pants: "#2e2440", shoe: "#efe7ff", hat: "beanie", hatCol: "#b18cff" },
      stats: { pedal: 0.62, climb: 0.55, roll: 0.998, weight: 0.95, lean: 1.5, bounce: 0.05, jump: 1.35,
               bars: { spd: 4, climb: 1, agi: 5, wt: 2 } },
      layout: {
        rear: [0, 0], front: [64, 0], bb: [32, 0], seat: [32, -36], bar: [58, -2],
        pelvis: [28, -38], chest: [34, -68], head: [40, -92], hand: [54, -64], foot: [36, -19],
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
  let camX = 0, camY = 0;
  let blood = [];     // particles
  let stains = [];    // permanent splats on ground
  let health = 100;
  let dead = false, deadReason = "";
  let distMax = 0;
  let wheelAngle = 0;
  let crankAngle = 0;
  let jumpQueued = false;
  let elapsedMs = 0;
  let resultDueAt = 0, resultShown = false;
  let pedalPow = 0;
  let leanInput = 0;
  let camShake = 0;
  let speedKmh = 0;
  let upTaps = [];     // timestamps of recent genuine ↑ taps (power climb)
  let climbPower = 0;  // 0..1 smoothed power-climb charge
  let courseBounds = { minY: BASE_Y, maxY: BASE_Y + AMP };
  // Happy Wheels-isms: eject, hop, dismemberment
  let ejected = false;                              // rider thrown clear (Z)
  let jumpCd = 0;                                   // bunny-hop cooldown frames
  let stallFrames = 0;                              // ejected body lying still
  let gibs = { hand: false, foot: false, head: false }; // severed parts
  let bleeders = [];                                // spurting stumps [{p,t}]
  let riderDims = null;                             // IK limb segment lengths
  let liveFrames = 0;                               // frames since spawn (grace period)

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
    if (typing || e.target?.isContentEditable || window.ArtRuntime.paused()) return;
    if (e.target?.closest("button,a") && ["Enter", " "].includes(e.key)) return;
    if (state !== "playing" && !["m", "r", "escape", "enter"].includes(key)) return;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
    keys[key] = true;
    if (key === " " && !e.repeat && state === "playing") jumpQueued = true;
    // record a genuine ↑ tap for the power climb (e.repeat = held key, not a tap)
    if ((key === "arrowup" || key === "w") && !e.repeat && state === "playing") registerUpTap();
    if (key === "z" && !e.repeat && state === "playing") eject();
    if (key === "m" && !e.repeat) {
      const m = window.SED.toggleSound();
      addPopup(camX, camY - 40, m ? "🔇 MUTED" : "🔊 SOUND ON", "#cdd6e4", 15);
    }
    if (key === "r" && !e.repeat && state !== "menu" && window.__currentData) {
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
  function clearInput() { for (const key in keys) delete keys[key]; jumpQueued = false; upTaps = []; }
  window.addEventListener("blur", clearInput);
  document.addEventListener("art:input-reset", clearInput);

  function resize() {
    const dpr = window.ArtRuntime.pixelRatio();
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    canvas.style.width = innerWidth + "px";
    canvas.style.height = innerHeight + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (parts) render(0);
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
    world = new World({ gravity: BASE_GRAVITY, air: 0.994, iterations: 7, terrainY: terrainYAt, onImpact });
    const P = (key, o) => world.add(new Point(x0 + L[key][0], y0 + L[key][1], {
      mass: ['rear', 'front', 'bb', 'seat', 'bar'].includes(key) ? st.weight * 1.5 : key === 'chest' || key === 'pelvis' ? 2 : 0.7,
      ...o
    }));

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
    head.part = "head"; hand.part = "hand"; foot.part = "foot"; // dismemberable

    parts = { rear, front, bb, seat, bar, pelvis, chest, head, hand, foot };

    const rigid = (a, b) => world.link(a, b, { stiff: 1 });
    // bike frame (rigid triangle mesh)
    rigid(rear, front); rigid(rear, bb); rigid(front, bb);
    rigid(bb, seat); rigid(seat, rear); rigid(seat, front);
    rigid(bar, front); rigid(bar, bb); rigid(bar, seat);

    // rider — split into two stick groups (Happy Wheels style):
    //   posture: braces onto the frame; a crash shatters these -> rider flops off.
    //   skeleton: the body's own joints; they survive a crash so the ragdoll
    //   stays in one piece, and only tear on extreme strain (= dismemberment).
    sticks = { posture: [] };
    const post = (a, b, stiff, breakAt) => {
      const s = world.link(a, b, { stiff, breakAt: breakAt != null ? breakAt : 0.9 });
      sticks.posture.push(s);
      return s;
    };
    sticks.attach = post(pelvis, seat, 1, 0.85);
    post(pelvis, bb, 0.9, 0.9);
    post(chest, seat, 0.9, 0.8);     // brace torso up & back
    post(chest, bar, 0.85, 0.8);     // brace torso forward (over the bars)
    post(head, bar, 0.55, 0.7);      // hold head up in a forward lean
    sticks.grip = post(hand, bar, 0.95, 0.6);
    post(foot, bb, 0.9, 0.7);
    const bone = (a, b, stiff, breakAt) => world.link(a, b, { stiff, breakAt });
    sticks.skel = {
      torso: bone(chest, pelvis, 1, 9),   // effectively untearable
      neck: bone(head, chest, 0.9, 2.4),
      arm: bone(hand, chest, 0.5, 2.6),
      leg: bone(foot, pelvis, 0.55, 2.6),
    };

    // IK limb segment lengths for drawing (elbows/knees), from rest pose
    riderDims = {
      arm: Math.hypot(chest.x - hand.x, chest.y - hand.y) * 0.58,
      leg: Math.hypot(pelvis.x - foot.x, pelvis.y - foot.y) * 0.6,
      crank: Math.max(10, wr * 0.58),
    };
    ejected = false;
    gibs = { hand: false, foot: false, head: false };
    bleeders = [];
    stallFrames = 0;
    jumpCd = 0;
    liveFrames = 0;

    bike = { rear, front };
  }

  function onImpact(p, speed, nx, ny, vdotn) {
    if (state !== "playing" && state !== "dead") return;
    if (p.kind === "wheel" || p.kind === "frame") {
      if (state === "playing" && p.kind === "wheel" && vdotn > 4.5) spawnDust(p.x, p.y + p.r * 0.6, Math.min(16, Math.round(vdotn * 1.6)), vdotn);
      return;
    }
    const force = vdotn;
    // the corpse keeps painting the chart (Happy Wheels tradition)
    if (state === "dead") {
      if (force > 3.2) { spawnBlood(p.x, p.y, Math.min(20, Math.round(force * 2)), nx, ny); SFX.hurt(force * 0.6); }
      if (p.part && force > (p.part === "head" ? 9 : 8)) dismember(p.part);
      return;
    }
    if (liveFrames < 45) return; // spawn grace — settling on the saddle shouldn't hurt
    const minF = p.kind === "head" ? 3 : 3.5;
    if (force < minF) return;
    const hard = p.kind === "head" ? 7.5 : 14;
    const dmg = Math.max(0, force - minF) * (p.kind === "head" ? 3.2 : 1.0);
    health -= dmg;
    damageFlash = Math.min(1, damageFlash + dmg / 30);
    SFX.hurt(force);
    camShake = Math.min(20, camShake + force * 0.6);
    spawnBlood(p.x, p.y, Math.min(46, Math.round(force * 2.4)), nx, ny);
    if (p.part && p.part !== "head" && force > 12) dismember(p.part);
    if (force > hard && p.kind === "head") {
      if (force > 11) dismember("head");
      if (!dead) kill("頭部撞擊 — LIQUIDATED");
    } else if (health <= 0) {
      kill("失血過多 — MARGIN CALL");
    }
  }

  // Tear a limb (or the head) clean off: break every stick touching it,
  // fling it, spray, and leave both ends spurting for a while.
  function dismember(name) {
    if (gibs[name]) return;
    gibs[name] = true;
    const p = parts[name];
    for (const s of world.sticks) if (s.a === p || s.b === p) s.broken = true;
    p.addVel((Math.random() - 0.3) * 4, -3 - Math.random() * 3);
    spawnBlood(p.x, p.y, 36, 0, -1);
    bleeders.push({ p, t: 320 });
    bleeders.push({ p: name === "foot" ? parts.pelvis : parts.chest, t: 260 });
    camShake = Math.min(24, camShake + 10);
    SFX.gib();
    addPopup(p.x, p.y - 24, name === "head" ? "爆頭!!" : "斷肢!", C.blood, 19);
    if (state === "playing" && !dead) {
      if (name === "head") {
        kill("斷頭出場 — DELISTED");
      } else {
        health -= 30;
        damageFlash = Math.min(1, damageFlash + 0.5);
        if (health <= 0) kill("失血過多 — MARGIN CALL");
      }
    }
  }
  // skeleton sticks can also tear from raw strain — register those as gibs too
  function syncGibs() {
    if (!sticks || !sticks.skel) return;
    if (sticks.skel.neck.broken) dismember("head");
    if (sticks.skel.arm.broken) dismember("hand");
    if (sticks.skel.leg.broken) dismember("foot");
  }

  // Inverted-bike wipeout: the reliable crash trigger.
  let invFrames = 0;
  function detectCrash() {
    if (ejected) return; // rider is already off the vehicle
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
    if (ejected) return; // no trick scoring for a flying corpse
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
    if (dead || state !== "playing") return;
    clearInput();
    dead = true; deadReason = reason; state = "dead";
    ragdoll(); // rider comes apart
    camShake = Math.min(26, camShake + 16);
    slowmo = 55; // savour the wipeout
    SFX.death();
    document.getElementById("hud").classList.add("hidden");
    setTouch(false);
    resultDueAt = elapsedMs + 900;
  }

  // ---- input / control ----
  function perfNow() { return elapsedMs; }
  function registerUpTap() {
    upTaps.push(perfNow());
    if (upTaps.length > 16) upTaps.shift();
  }
  // Z — Happy Wheels signature move: fling the rider off the vehicle.
  // The body becomes a free ragdoll; slide it across the finish line to win.
  function eject() {
    if (ejected || dead || state !== "playing") return;
    ejected = true;
    ragdoll();
    const vx = (parts.rear.vx + parts.front.vx) * 0.5;
    for (const p of [parts.pelvis, parts.chest, parts.head, parts.hand, parts.foot]) {
      p.addVel(vx * 0.35 + 2.6, -8.2);
    }
    parts.head.addVel(0.6, -1.2);
    stallFrames = 0;
    camShake = Math.min(20, camShake + 8);
    addPopup(parts.chest.x, parts.chest.y - 60, "⏏ 彈射逃生!", C.amber, 18);
    SFX.eject();
    spawnDust(parts.bb.x, parts.bb.y, 10, 6);
  }

  function control() {
    liveFrames++;
    if (ejected) return; // no control over a flying body
    const grounded = parts.rear.grounded || parts.front.grounded;
    const accel = keys["arrowup"] || keys["w"];
    const brake = keys["arrowdown"] || keys["s"];
    const leanBack = keys["arrowleft"] || keys["a"];
    const leanFwd = keys["arrowright"] || keys["d"];
    const midX = (parts.rear.x + parts.front.x) * 0.5;
    const [tx, ty] = terrainTangentAt(midX);

    // pedal: push wheels forward when grounded
    pedalPow += ((accel ? 1 : 0) - pedalPow) * 0.18;
    const forwardSpeed = (parts.rear.vx + parts.front.vx) * tx * 0.5 + (parts.rear.vy + parts.front.vy) * ty * 0.5;
    const topSpeed = { bike: 12, bmx: 10, scooter: 10, moto: 27, skate: 14 }[vehicle.id];
    if (accel && grounded && !brake) {
      const f = 2.8 * pedalPow * vehicle.stats.pedal * Math.max(0, 1 - Math.pow(Math.max(0, forwardSpeed) / topSpeed, 2));
      // A driven tire needs contact with the road to deliver traction.
      if (parts.rear.grounded) parts.rear.addVel(tx * f, ty * f);
      if (parts.front.grounded && vehicle.style !== "moto") parts.front.addVel(tx * f * 0.5, ty * f * 0.5);
    }
    if (accel && !brake) crankAngle += 0.09 * pedalPow + Math.min(Math.abs(forwardSpeed) * 0.025, 0.28);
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
    if (climbPower > 0.04 && grounded && !brake) {
      const upBias = clamp(-ty, 0, 1);          // ty < 0 ⇒ the surface climbs ahead
      const f = CLIMB_FORCE * climbPower * (0.55 + upBias) * vehicle.stats.climb;
      parts.rear.addVel(tx * f, ty * f);
      parts.front.addVel(tx * f * 0.7, ty * f * 0.7);
    }
    if (brake && grounded) {
      const rearRoll = parts.rear.vx * tx + parts.rear.vy * ty;
      const frontRoll = parts.front.vx * tx + parts.front.vy * ty;
      if (parts.rear.grounded) parts.rear.addVel(-tx * rearRoll * 0.26, -ty * rearRoll * 0.26);
      if (parts.front.grounded) parts.front.addVel(-tx * frontRoll * 0.26, -ty * frontRoll * 0.26);
      // holding ↓ past a stop reverses, Happy Wheels style
      if (parts.rear.grounded && Math.abs(forwardSpeed) < 2) parts.rear.addVel(-tx * 0.65, -ty * 0.65);
    }
    // Space — bunny hop off the terrain normal (each vehicle jumps differently)
    jumpCd--;
    const wantsJump = jumpQueued; jumpQueued = false;
    if (wantsJump && jumpCd <= 0 && grounded) {
      jumpCd = 30;
      const [jnx, jny] = world.normalAt(midX);
      const J = 5.6 * (vehicle.stats.jump || 1);
      for (const k in parts) parts[k].addVel(jnx * J * 0.28, jny * J);
      parts.front.addVel(jnx * J * 0.2, jny * J * 0.3); // nose pop
      SFX.jump();
      spawnDust(midX, terrainYAt(midX), 8, 5);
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
  const tick = window.ArtRuntime.createClock();
  let accumulator = 0;
  let lastHudUpdate = 0;
  document.addEventListener("art:pause", ({ detail }) => {
    accumulator = 0;
    if (detail.paused) SFX.wind(0);
    SFX.pause(detail.paused);
  });
  function simulateStep() {
    elapsedMs += 1000 / 60;
    frameNo++;
    if (state === "playing") {
      control();
      world.step();
      syncGibs();
      if (state === "playing") detectCrash();
      if (state !== "playing") return;
      trackTricks();
      collectCoins();
      updateBlood();
      updateParticles();
      checkProgress();
      const vA = ejected ? parts.chest : parts.rear;
      const vB = ejected ? parts.head : parts.front;
      const vx = (vA.vx + vB.vx) * 0.5;
      for (const point of [parts.rear, parts.front]) {
        const [tx, ty] = terrainTangentAt(point.x);
        if (point.grounded) point.spin = (point.vx * tx + point.vy * ty) / point.r;
        else point.spin = (point.spin || 0) * 0.999;
        point.angle = (point.angle || 0) + point.spin;
      }
      wheelAngle = parts.rear.angle || 0;
      speedKmh = Math.hypot((vA.vx + vB.vx) * 0.5, (vA.vy + vB.vy) * 0.5) * 60 / 45 * 3.6;
      if (speedKmh < 1 && parts.rear.grounded && parts.front.grounded) speedKmh = 0;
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
      syncGibs();
      updateBlood();
      updateParticles();
      SFX.wind(0);
      if (!resultShown && elapsedMs >= resultDueAt) {
        resultShown = true;
        showOverlay(deadReason);
      }
    } else {
      SFX.wind(0);
    }

  }
  function loop(now) {
    const timing = tick(now);
    if (state === "menu" || resultShown) return;
    accumulator += timing.dt;
    while (accumulator >= 1 / 60) { simulateStep(); accumulator -= 1 / 60; }
    render(timing.dt);
    if (state === "playing" && now - lastHudUpdate >= 100) {
      updateHud();
      lastHudUpdate = now;
    }
  }

  function checkProgress() {
    if (state !== "playing" || dead) return;
    const x = ejected ? parts.chest.x : parts.rear.x; // ejected body carries progress
    if (x > distMax) score += (x - distMax) * 0.06; // steady points for forward progress
    distMax = Math.max(distMax, x);
    if (ejected && state === "playing") {
      const sp = Math.hypot(parts.chest.vx, parts.chest.vy) + Math.hypot(parts.head.vx, parts.head.vy);
      if (sp < 0.9) { if (++stallFrames > 100) kill("彈射落地 — 動彈不得"); }
      else stallFrames = 0;
    }
    if (x >= finishX) {
      state = "finished";
      SFX.finish();
      spawnConfetti((parts.rear.x + parts.front.x) / 2, parts.head.y - 40);
      document.getElementById("hud").classList.add("hidden");
      setTouch(false);
      clearInput();
      resultDueAt = elapsedMs + 900;
    }
    if (health <= 0 && !dead) kill("失血過多 — MARGIN CALL");
  }

  function updateBlood() {
    // stumps spurt for a while after a dismemberment
    for (const bl of bleeders) {
      bl.t--;
      if (bl.t > 0 && frameNo % 3 === 0) spawnBlood(bl.p.x, bl.p.y, 2, (Math.random() - 0.5) * 0.6, -1);
    }
    bleeders = bleeders.filter((b) => b.t > 0);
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
  function render(dt = 1 / 60) {
    const w = innerWidth, h = innerHeight;
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    if (skyline.naturalWidth) {
      const scale = Math.max(w * 1.08 / skyline.naturalWidth, h / skyline.naturalHeight);
      const width = skyline.naturalWidth * scale;
      const height = skyline.naturalHeight * scale;
      const progress = clamp((camX - RUNWAY) / Math.max(1, finishX - RUNWAY), 0, 1);
      const x = (w - width) / 2 + (0.5 - progress) * Math.min(w * 0.08, width - w);
      const y = (h - height) / 2 - h * 0.18;
      ctx.drawImage(skyline, x, y, width, height);
      const bottom = y + height;
      if (bottom < h) {
        ctx.drawImage(skyline, 0, skyline.naturalHeight - 1, skyline.naturalWidth, 1,
          x, bottom - 1, width, h - bottom + 1);
      }
    }

    // camera follows the bike — or the body once it's flying / a corpse
    const followBody = ejected || dead;
    const cA = followBody ? parts.chest : parts.rear;
    const cB = followBody ? parts.head : parts.front;
    const bikeX = (cA.x + cB.x) / 2;
    const bikeY = (cA.y + cB.y) / 2;
    const vx = (cA.vx + cB.vx) * 0.5;
    const lead = state === "playing" ? clamp(vx * 14, 70, 260) : 0;
    let tcx = bikeX + lead;
    let tcy = bikeY * 0.72 + terrainYAt(bikeX + lead) * 0.28 - 54;
    camX += (tcx - camX) * (1 - Math.exp(-7.7 * dt));
    camY += (tcy - camY) * (1 - Math.exp(-5 * dt));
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
    drawTerrain(-ox, w - ox);
    drawStains();
    drawCoins();
    drawContactShadow();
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

  function drawTerrain(left, right) {
    const first = clamp(Math.floor((left - 24) / STEP), 0, terrain.length - 1);
    const last = clamp(Math.ceil((right + 24) / STEP), 0, terrain.length - 1);
    const bottom = courseBounds.maxY + GROUND_PAD;
    // single filled body under the dense line
    ctx.beginPath();
    ctx.moveTo(terrain[first].x, bottom);
    for (let i = first; i <= last; i++) ctx.lineTo(terrain[i].x, terrain[i].y);
    ctx.lineTo(terrain[last].x, bottom);
    ctx.closePath();
    ctx.fillStyle = "rgba(15,20,28,0.92)";
    ctx.fill();
    // deep ground tint
    ctx.fillStyle = "rgba(6,8,12,0.6)";
    ctx.fillRect(terrain[0].x, courseBounds.maxY + 220, terrain[terrain.length - 1].x, GROUND_PAD);

    // tinted band just under the line, colored by local direction
    ctx.lineJoin = "miter"; ctx.lineCap = "square"; ctx.miterLimit = 8;
    for (let i = first; i < last; i++) {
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
    for (let i = first; i < last; i++) {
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
      if (Math.abs(chart[i].x - camX) > innerWidth) continue;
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
    ctx.font = "700 11px ui-monospace, monospace";
    ctx.fillRect(p.x, p.y - 70, Math.ceil(ctx.measureText(label).width) + 8, 18);
    ctx.fillStyle = C.bg;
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

  function drawContactShadow() {
    const x = (parts.rear.x + parts.front.x) * 0.5;
    const y = terrainYAt(x); const gap = Math.max(0, y - (parts.rear.y + parts.front.y) * 0.5 - vehicle.wheelR);
    ctx.save(); ctx.translate(x, y + 5); ctx.rotate(Math.atan(terrainSlopeAt(x)));
    ctx.scale(1, 0.12); const radius = 64 + gap * 0.1;
    const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    shadow.addColorStop(0, `rgba(0,0,0,${0.42 * Math.exp(-gap / 100)})`); shadow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = shadow; ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.fill(); ctx.restore();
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
    ctx.moveTo(bb.x, bb.y); ctx.lineTo(front.x, front.y);
    ctx.moveTo(seat.x, seat.y); ctx.lineTo(bar.x, bar.y); ctx.lineTo(front.x, front.y);
    ctx.stroke();
    saddle(seat, bar, col);
    spokeWheel(rear, col, 6); spokeWheel(front, col, 6);
    drawCrank(col);
  }

  // spinning crank arms + pedals — the rider's feet track these
  function drawCrank(col) {
    const { bb } = parts;
    const a = crankAngle, cr = riderDims.crank;
    ctx.strokeStyle = col.dark; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bb.x - Math.cos(a) * cr, bb.y - Math.sin(a) * cr);
    ctx.lineTo(bb.x + Math.cos(a) * cr, bb.y + Math.sin(a) * cr);
    ctx.stroke();
    ctx.strokeStyle = "#20242e"; ctx.lineWidth = 4;
    for (const s of [1, -1]) {
      const px = bb.x + Math.cos(a) * cr * s, py = bb.y + Math.sin(a) * cr * s;
      ctx.beginPath(); ctx.moveTo(px - 5, py); ctx.lineTo(px + 5, py); ctx.stroke();
    }
    ctx.fillStyle = col.dark;
    ctx.beginPath(); ctx.arc(bb.x, bb.y, 4.5, 0, 7); ctx.fill();
  }

  function drawBmx(col) {
    const { rear, front, bb, seat, bar } = parts;
    ctx.strokeStyle = col.frame; ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(rear.x, rear.y); ctx.lineTo(bb.x, bb.y);
    ctx.lineTo(seat.x, seat.y); ctx.lineTo(rear.x, rear.y);
    ctx.moveTo(bb.x, bb.y); ctx.lineTo(front.x, front.y);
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
    drawCrank(col);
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
    // Rubber tire, machined rim, alternating spoke lacing, and axle.
    ctx.strokeStyle = "#10161b"; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r - 1, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#65717c"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 1, Math.PI * 1.06, Math.PI * 1.83); ctx.stroke();
    ctx.strokeStyle = "#b1bbc4"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r - 4, 0, Math.PI * 2); ctx.stroke();
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle || 0);
    ctx.strokeStyle = "#9aa7b580"; ctx.lineWidth = 0.7;
    for (let i = 0; i < n * 2; i++) {
      const angle = i * Math.PI / n; const offset = (i % 2 ? 1 : -1) * 2;
      ctx.beginPath(); ctx.moveTo(offset, 0); ctx.lineTo(Math.cos(angle) * (p.r - 4), Math.sin(angle) * (p.r - 4)); ctx.stroke();
    }
    ctx.restore(); ctx.fillStyle = col.dark;
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#d6e0e8"; ctx.beginPath(); ctx.arc(p.x, p.y, 1.4, 0, Math.PI * 2); ctx.fill();
  }

  function solidWheel(p, col) {
    ctx.fillStyle = col.dark;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
    ctx.strokeStyle = col.frame; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.stroke();
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle || 0);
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
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle || 0);
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(p.r * 0.5, 0); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = col.frame;
    ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, 7); ctx.fill();
  }

  // ---- rider: Happy Wheels-style character — jointed limbs, a face, gore ----
  function dk(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = (((n >> 16) & 255) * f) | 0, g = (((n >> 8) & 255) * f) | 0, b = ((n & 255) * f) | 0;
    return `rgb(${r},${g},${b})`;
  }
  // two-bone IK limb: shoulder/hip -> (elbow/knee) -> hand/foot
  function limb(ax, ay, bx, by, l1, l2, bendDir, w1, w2, c1, c2) {
    let dx = bx - ax, dy = by - ay;
    let d = Math.hypot(dx, dy) || 0.0001;
    const dMax = l1 + l2 - 0.6;
    if (d > dMax) { bx = ax + (dx / d) * dMax; by = ay + (dy / d) * dMax; dx = bx - ax; dy = by - ay; d = dMax; }
    const base = Math.atan2(dy, dx);
    const cosv = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const ang = base + Math.acos(cosv) * bendDir;
    const jx = ax + Math.cos(ang) * l1, jy = ay + Math.sin(ang) * l1;
    ctx.strokeStyle = c1; ctx.lineWidth = w1;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(jx, jy); ctx.stroke();
    ctx.strokeStyle = c2; ctx.lineWidth = w2;
    ctx.beginPath(); ctx.moveTo(jx, jy); ctx.lineTo(bx, by); ctx.stroke();
    return [bx, by];
  }
  function shoe(x, y, tx, ty, col, w) {
    ctx.strokeStyle = col; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x - tx * 3, y - ty * 3); ctx.lineTo(x + tx * 6, y + ty * 6); ctx.stroke();
  }
  // a torn-off limb chunk tumbling with its physics point
  function severedPiece(p, colLimb, colTip) {
    const a = Math.atan2(p.vy, p.vx) + perfNow() / 150;
    const dx = Math.cos(a) * 8, dy = Math.sin(a) * 8;
    ctx.strokeStyle = colLimb; ctx.lineWidth = 6.5;
    ctx.beginPath(); ctx.moveTo(p.x - dx, p.y - dy); ctx.lineTo(p.x + dx, p.y + dy); ctx.stroke();
    ctx.fillStyle = colTip;
    ctx.beginPath(); ctx.arc(p.x + dx, p.y + dy, 3.6, 0, 7); ctx.fill();
    ctx.fillStyle = C.blood;
    ctx.beginPath(); ctx.arc(p.x - dx, p.y - dy, 3.2, 0, 7); ctx.fill();
  }
  // twitching stump where a limb used to be
  function stump(x, y, len, col, w) {
    const a = Math.PI / 2 + Math.sin(perfNow() / 140) * 0.45;
    const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
    ctx.strokeStyle = col; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.fillStyle = C.blood;
    ctx.beginPath(); ctx.arc(ex, ey, w * 0.55, 0, 7); ctx.fill();
  }

  function riderExpr() {
    if (dead || gibs.head) return "dead";
    if (gibs.hand || gibs.foot || damageFlash > 0.22 || health < 32) return "pain";
    if (ejected || (wasAir && airFrames > 18) || speedKmh > 150) return "scream";
    if (climbPower > 0.35) return "grit";
    if (speedKmh > 90) return "worry";
    return "sad"; // SED WHEELS 的預設心情
  }

  function drawHeadAt(hx, hy, tilt, expr) {
    const R = vehicle.rider;
    const r = parts.head.r;
    ctx.save();
    ctx.translate(hx, hy); ctx.rotate(tilt);
    const full = R.hat === "full";
    if (!full) {
      const skin = ctx.createLinearGradient(-r, -r, r, r);
      skin.addColorStop(0, R.skin); skin.addColorStop(1, dk(R.skin, 0.7)); ctx.fillStyle = skin;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.88, r, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = dk(R.skin, 0.86);
      ctx.beginPath(); ctx.arc(-r * 0.2, r * 0.08, r * 0.2, 0, 7); ctx.fill(); // ear
    }
    const hc = R.hatCol;
    if (R.hat === "cap") {
      ctx.fillStyle = hc;
      ctx.beginPath(); ctx.arc(0, 0, r + 1, Math.PI, 2 * Math.PI); ctx.fill();
      ctx.fillRect(0, -r * 0.5, r * 1.15, 4); // brim
    } else if (R.hat === "helmet") {
      ctx.fillStyle = hc;
      ctx.beginPath(); ctx.arc(0, -r * 0.08, r + 2, Math.PI * 0.92, Math.PI * 2.08); ctx.fill();
      ctx.strokeStyle = dk(hc, 0.6); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, -r * 0.08, r * 0.55, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); // vent
    } else if (R.hat === "beanie") {
      ctx.fillStyle = hc;
      ctx.beginPath(); ctx.arc(0, -r * 0.18, r + 1, Math.PI, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = dk(hc, 0.72);
      ctx.fillRect(-r - 1, -r * 0.42, (r + 1) * 2, r * 0.34); // fold band
      ctx.fillStyle = hc;
      ctx.beginPath(); ctx.arc(0, -r - 3, 3.4, 0, 7); ctx.fill(); // pompom
    } else if (full) {
      // full-face moto helmet: shell + dark visor, the eye peeks through
      ctx.fillStyle = hc;
      ctx.beginPath(); ctx.arc(0, 0, r + 2.5, 0, 7); ctx.fill();
      ctx.fillStyle = dk(hc, 0.72);
      ctx.beginPath(); ctx.arc(0, 0, r + 2.5, Math.PI * 0.2, Math.PI * 0.8); ctx.fill(); // chin guard
      ctx.fillStyle = "#0d1016";
      roundRect(-r * 0.05, -r * 0.52, r * 1.05, r * 0.62, 3); ctx.fill();
    }
    // face — one big side-view eye + mouth
    const ex = r * 0.42, ey = -r * 0.2;
    if (expr === "dead") {
      ctx.strokeStyle = full ? "#e8ecf2" : "#3a2323"; ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(ex - 4, ey - 4); ctx.lineTo(ex + 4, ey + 4);
      ctx.moveTo(ex - 4, ey + 4); ctx.lineTo(ex + 4, ey - 4);
      ctx.stroke();
    } else {
      const wide = expr === "scream" || expr === "pain" ? 1.3 : 1;
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.ellipse(ex, ey, r * 0.19 * wide, r * 0.21 * wide, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#1c2230";
      ctx.beginPath(); ctx.arc(ex + r * 0.09, ey + (expr === "worry" ? r * 0.07 : 0), r * 0.13, 0, 7); ctx.fill();
      if (!full) {
        ctx.strokeStyle = dk(R.skin, 0.5); ctx.lineWidth = 2;
        ctx.beginPath();
        if (expr === "grit" || expr === "pain") { ctx.moveTo(ex - r * 0.32, ey - r * 0.5); ctx.lineTo(ex + r * 0.3, ey - r * 0.3); }
        else if (expr === "scream") { ctx.moveTo(ex - r * 0.32, ey - r * 0.62); ctx.lineTo(ex + r * 0.3, ey - r * 0.66); }
        else { ctx.moveTo(ex - r * 0.32, ey - r * 0.38); ctx.lineTo(ex + r * 0.3, ey - r * 0.52); }
        ctx.stroke();
      }
    }
    if (!full) {
      const mx = r * 0.5, my = r * 0.42;
      if (expr === "scream" || expr === "dead") {
        ctx.fillStyle = "#4a1616";
        ctx.beginPath(); ctx.ellipse(mx, my, r * 0.22, r * (expr === "dead" ? 0.2 : 0.32), 0, 0, 7); ctx.fill();
        if (expr === "dead") { ctx.fillStyle = "#e88"; ctx.fillRect(mx - 2, my + 2, 5, 6); } // tongue
      } else if (expr === "grit" || expr === "pain") {
        ctx.fillStyle = "#fff";
        ctx.fillRect(mx - r * 0.26, my - r * 0.1, r * 0.5, r * 0.2);
        ctx.strokeStyle = "#3a2323"; ctx.lineWidth = 1;
        ctx.strokeRect(mx - r * 0.26, my - r * 0.1, r * 0.5, r * 0.2);
        ctx.beginPath(); ctx.moveTo(mx, my - r * 0.1); ctx.lineTo(mx, my + r * 0.1); ctx.stroke();
      } else {
        // sad / worry: the trademark downturned mouth
        ctx.strokeStyle = "#3a2323"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(mx, my + r * 0.24, r * 0.2, Math.PI * 1.18, Math.PI * 1.82); ctx.stroke();
      }
      if (!dead && health < 45) { // blood trickle from the mouth
        ctx.strokeStyle = C.blood; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(mx + 2, my + 3); ctx.lineTo(mx + 3, my + 9); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawRider() {
    const { pelvis, chest, head, hand, foot, bb, rear, front } = parts;
    const R = vehicle.rider;
    const rag = dead || ejected || sticks.grip.broken || sticks.attach.broken;
    const [tx, ty] = unit(front.x - rear.x, front.y - rear.y);
    const flip = tx >= 0 ? 1 : -1;
    const armL = riderDims.arm, legL = riderDims.leg;
    const sleeveN = dk(R.shirt, 0.9), sleeveF = dk(R.shirt, 0.55);
    const skinN = R.skin, skinF = dk(R.skin, 0.62);
    const pantsN = R.pants, pantsF = dk(R.pants, 0.55);
    ctx.lineCap = "round"; ctx.lineJoin = "round";

    // limb targets: pedal cranks / deck stance / footpegs, physics points when ragdolled
    let f1, f2, h1, h2;
    if (!rag && vehicle.pedals) {
      const a = crankAngle, cr = riderDims.crank;
      f1 = [bb.x + Math.cos(a) * cr, bb.y + Math.sin(a) * cr];
      f2 = [bb.x - Math.cos(a) * cr, bb.y - Math.sin(a) * cr];
    } else if (!rag) {
      const s = vehicle.style === "skate" ? 13 : vehicle.style === "scooter" ? 9 : 7;
      f1 = [foot.x + tx * s, foot.y + ty * s];
      f2 = [foot.x - tx * s, foot.y - ty * s];
    } else {
      f1 = [foot.x, foot.y];
      f2 = [foot.x - 6 * flip, foot.y + 3];
    }
    if (!rag && vehicle.hand === "bar") {
      h1 = [hand.x, hand.y];
      h2 = [hand.x - tx * 6, hand.y - ty * 6 + 3];
    } else if (!rag) { // loose arms (skateboard) flail for balance
      const t = perfNow() / 1000;
      h1 = [hand.x, hand.y];
      h2 = [chest.x - tx * 24, chest.y + Math.sin(t * 5) * 5 + 2];
    } else {
      h1 = [hand.x, hand.y];
      h2 = [hand.x - 5 * flip, hand.y + 4];
    }

    // far side first (darker, behind the torso)
    limb(pelvis.x, pelvis.y, f2[0], f2[1], legL, legL, -flip, 6.5, 5.5, pantsF, pantsF);
    shoe(f2[0], f2[1], tx, ty, dk(R.shoe, 0.6), 5.5);
    limb(chest.x, chest.y, h2[0], h2[1], armL, armL, flip, 5.5, 4.5, sleeveF, skinF);

    // torso + neck
    if (!gibs.head) {
      ctx.strokeStyle = skinN; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(chest.x, chest.y); ctx.lineTo(head.x, head.y); ctx.stroke();
    }
    const fabric = ctx.createLinearGradient(pelvis.x - 6, pelvis.y, pelvis.x + 6, pelvis.y);
    fabric.addColorStop(0, dk(R.shirt, 0.65)); fabric.addColorStop(0.65, R.shirt); fabric.addColorStop(1, dk(R.shirt, 0.88));
    ctx.strokeStyle = fabric; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(pelvis.x, pelvis.y); ctx.lineTo(chest.x, chest.y); ctx.stroke();
    ctx.strokeStyle = pantsN; ctx.lineWidth = 12; // hip / belt
    ctx.beginPath(); ctx.moveTo(pelvis.x, pelvis.y);
    ctx.lineTo(pelvis.x + (chest.x - pelvis.x) * 0.18, pelvis.y + (chest.y - pelvis.y) * 0.18); ctx.stroke();
    if (R.detail === "tie") {
      const dxT = pelvis.x - chest.x, dyT = pelvis.y - chest.y;
      const dl = Math.hypot(dxT, dyT) || 1;
      const ux = dxT / dl, uy = dyT / dl, px = -uy, py = ux;
      ctx.fillStyle = R.detailCol;
      ctx.beginPath();
      ctx.moveTo(chest.x + ux * 3 + px * 4, chest.y + uy * 3 + py * 4);
      ctx.lineTo(chest.x + ux * 17 + px * 6.5, chest.y + uy * 17 + py * 6.5);
      ctx.lineTo(chest.x + ux * 15 + px, chest.y + uy * 15 + py);
      ctx.closePath(); ctx.fill();
    }

    // near leg
    if (gibs.foot) {
      stump(pelvis.x, pelvis.y, legL * 0.5, pantsN, 7);
      severedPiece(foot, pantsN, R.shoe);
    } else {
      limb(pelvis.x, pelvis.y, f1[0], f1[1], legL, legL, -flip, 7.5, 6.5, pantsN, pantsN);
      shoe(f1[0], f1[1], tx, ty, R.shoe, 6.5);
    }
    // near arm
    if (gibs.hand) {
      stump(chest.x, chest.y, armL * 0.45, sleeveN, 6);
      severedPiece(hand, sleeveN, skinN);
    } else {
      const hEnd = limb(chest.x, chest.y, h1[0], h1[1], armL, armL, flip, 6.5, 5.5, sleeveN, skinN);
      ctx.fillStyle = skinN;
      ctx.beginPath(); ctx.arc(hEnd[0], hEnd[1], 3.6, 0, 7); ctx.fill();
    }

    // head
    if (gibs.head) {
      ctx.fillStyle = C.blood; // neck stump
      ctx.beginPath(); ctx.arc(chest.x, chest.y - 4, 5, 0, 7); ctx.fill();
      drawHeadAt(head.x, head.y, perfNow() / 130, "dead");
    } else {
      const tilt = !rag
        ? Math.atan2(ty, tx)
        : Math.atan2(head.y - chest.y, head.x - chest.x) + Math.PI / 2;
      drawHeadAt(head.x, head.y, tilt, riderExpr());
    }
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
    const anchorX = ejected ? parts.chest.x : parts.rear.x;
    const prog = Math.max(0, Math.min(1, (anchorX - RUNWAY) / (finishX - RUNWAY)));
    const markerX = clamp(anchorX, RUNWAY, finishX);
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
    const price = priceAt(ejected ? parts.chest.x : parts.rear.x);
    const first = data.prices[0];
    const chg = ((price - first) / first) * 100;
    document.getElementById("hud-price").textContent = data.currency + fmt(price);
    const chgEl = document.getElementById("hud-chg");
    chgEl.textContent = (chg >= 0 ? "+" : "") + chg.toFixed(2) + "%";
    chgEl.style.color = chg >= 0 ? C.up : C.down;
    document.getElementById("hud-speed").textContent = Math.round(speedKmh);
    const scoreEl = document.getElementById("hud-score");
    if (scoreEl) scoreEl.textContent = Math.round(score).toLocaleString();
    const trackX = ejected ? parts.chest.x : parts.rear.x;
    const prog = Math.round(Math.max(0, Math.min(100, ((trackX - RUNWAY) / (finishX - RUNWAY)) * 100)));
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
    ov.classList.add("show");
    document.getElementById("retry-btn").focus({ preventScroll: true });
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
    if (!dataset || !Array.isArray(dataset.prices) || dataset.prices.length < 2 || dataset.prices.some(p => !Number.isFinite(p) || p <= 0)) throw new Error("賽道價格資料無效");
    clearInput(); elapsedMs = 0; accumulator = 0; pedalPow = 0; speedKmh = 0; crankAngle = 0;
    frameNo = 0; resultShown = false;
    if (vehicleId && VEHICLE_BY_ID[vehicleId]) vehicle = VEHICLE_BY_ID[vehicleId];
    buildTerrain(dataset);
    document.getElementById("hud-sym").textContent = data.sym;
    document.getElementById("hud-name").textContent = data.name;
    const src = document.getElementById("hud-source");
    if (src) {
      src.textContent = data.source === "live" ? "歷史" : "模擬";
      src.style.color = data.source === "live" ? C.up : C.amber;
    }
    const x0 = 44;
    const y0 = terrainYAt(x0) - vehicle.wheelR - 1;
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
    SFX.ensure(); // user gesture just happened — safe to unlock audio
    document.getElementById("menu").classList.remove("show");
    document.getElementById("menu").classList.add("hidden");
    document.getElementById("result").classList.remove("show", "hidden");
    document.getElementById("result").classList.add("hidden");
    document.getElementById("hud").classList.remove("hidden");
    updateHud();
    canvas.focus({ preventScroll: true });
    setTouch(true);
  }

  function restart() {
    if (!window.__currentData) return;
    start(window.__currentData, window.__currentVehicle);
  }

  function toMenu() {
    clearInput(); state = "menu"; SFX.wind(0);
    document.getElementById("hud").classList.add("hidden");
    document.getElementById("result").classList.add("hidden");
    setTouch(false);
    const m = document.getElementById("menu");
    m.classList.remove("hidden"); m.classList.add("show");
    document.getElementById("start-btn").focus({ preventScroll: true });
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
        if (state !== "playing" || window.ArtRuntime.paused()) return;
        if (k === " ") jumpQueued = true;
        try { b.setPointerCapture(e.pointerId); } catch (err) {}
        keys[k] = true;
        if (k === "arrowup" && state === "playing") registerUpTap();
        if (k === "z" && state === "playing") eject();
      });
      b.addEventListener("pointerup", off);
      b.addEventListener("pointercancel", off);
      b.addEventListener("lostpointercapture", off);
      b.addEventListener("contextmenu", (e) => e.preventDefault());
    });
  })();

  // expose to UI
  window.SED = {
    VEHICLES: VEHICLES.map((v) => ({ id: v.id, name: v.name, tag: v.tag, desc: v.desc, colors: v.colors, bars: v.stats.bars })),
    startWith(dataset, vehicleId) { window.__currentData = dataset; window.__currentVehicle = vehicleId; start(dataset, vehicleId); },
    restart,
    toMenu,
    notify(message) { addPopup(parts.head.x, parts.head.y - 60, message, C.amber, 15); },
    toggleSound() {
      const muted = SFX.toggle(); const button = document.getElementById("sound-btn");
      button.textContent = muted ? "音效 關" : "音效 開"; button.setAttribute("aria-pressed", String(!muted)); return muted;
    },
    // offline frame pump (rAF is throttled in hidden/preview iframes).
    // mode: falsy = coast · true|"pedal" = hold ↑ · "mash" = rapid-tap ↑ (power climb)
    _pump(n, mode) {
      const pedal = mode === true || mode === "pedal" || mode === "mash";
      for (let i = 0; i < (n || 1); i++) {
        if (pedal) keys.arrowup = true;
        if (mode === "mash" && i % 8 === 0) registerUpTap();
        simulateStep();
      }
      keys.arrowup = false; render(); updateHud();
    },
    _dbg() {
      return {
        state, speed: speedKmh, score, crankAngle, elapsedMs, jumpCd, grounded: parts.rear.grounded || parts.front.grounded,
        velocity: [parts.rear.vx, parts.rear.vy],
        rear: [Math.round(parts.rear.x), Math.round(parts.rear.y)],
        head: [Math.round(parts.head.x), Math.round(parts.head.y)],
        cam: [Math.round(camX), Math.round(camY)],
        gyAtRear: Math.round(terrainYAt(parts.rear.x)),
        finishX, runway: RUNWAY,
        climbPower: Math.round(climbPower * 100) / 100,
        upTaps: upTaps.length,
        health: Math.round(health), ejected, gibs: { ...gibs },
      };
    },
  };

  resize();
  // idle backdrop terrain before first ride
  buildTerrain(window.STOCKS.generate("TW", "2330", "M"));
  buildBike(44, terrainYAt(44) - 60);
  state = "menu";
  render(); // paint one frame immediately (rAF may be throttled before focus)
  window.ArtRuntime.startAnimation(loop);
})();
