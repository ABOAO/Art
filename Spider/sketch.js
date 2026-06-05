// Click anywhere to drop a spider. Each spider continuously weaves new
// threads, animating each strand as it grows from a known node toward a
// random distant target.
//
// Audio: instead of a single bleep per strand, every thread voices a grand,
// sustained chord — stacked octaves and fifths through a long reverb — so the
// web fills the room with the swelling, cinematic "cosmic" harmonies of a
// space film. A low drone bed underpins everything for scale.

let spiders = [];
let allNodes = [];
let paused = false;
let audioReady = false;

// Low, consonant roots (C major pentatonic, octave 3). Stacking octaves and
// fifths on top of any of these — over a C/G drone — keeps every overlapping
// chord lush and grand rather than dissonant.
const ROOT_NOTES = [
  130.81, // C3
  146.83, // D3
  164.81, // E3
  196.0, // G3
  220.0, // A3
];

// Shared cosmic audio bus.
let masterGain = null;
let cosmicReverb = null;
let drone = [];

function setup() {
  createCanvas(windowWidth, windowHeight);
  pixelDensity(2);
  paintBackground();
  frameRate(60);
  setupUI();
}

function draw() {
  if (paused) return;
  for (const s of spiders) s.tick();
}

function setupUI() {
  const pauseBtn = document.getElementById("pauseBtn");
  const clearBtn = document.getElementById("clearBtn");
  if (pauseBtn) {
    pauseBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      paused = !paused;
      if (paused) {
        for (const s of spiders) s.stopTone();
      } else {
        for (const s of spiders) s.resumeToneIfNeeded();
      }
      pauseBtn.textContent = paused ? "繼續" : "暫停";
    });
  }
  if (clearBtn) {
    clearBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      for (const s of spiders) s.destroy();
      spiders = [];
      allNodes = [];
      paintBackground();
    });
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  paintBackground();
  // Lose history on resize — keep things simple.
  for (const s of spiders) s.replantOrigin();
}

function mousePressed(event) {
  // Ignore clicks on UI buttons.
  if (event && event.target && event.target.tagName === "BUTTON") return;
  bootAudio();
  if (mouseX < 0 || mouseY < 0 || mouseX > width || mouseY > height) return;
  spiders.push(new Spider(mouseX, mouseY));
}

function bootAudio() {
  if (audioReady) return;
  userStartAudio();
  audioReady = true;
  initCosmicAudio();
}

// Build the shared signal path: every voice feeds a master gain, which is sent
// through a long, blended reverb for that vast, hall-sized space. A sustained
// low drone (root + fifth + warm octave) swells in underneath as the bed.
function initCosmicAudio() {
  masterGain = new p5.Gain();
  masterGain.amp(0.55);

  cosmicReverb = new p5.Reverb();
  // Long tail + slow decay = cathedral / deep-space scale.
  cosmicReverb.process(masterGain, 7, 4);
  cosmicReverb.drywet(0.55);

  const droneSpecs = [
    { type: "sine", freq: 65.41, level: 0.055 }, // C2 — foundation
    { type: "sine", freq: 98.0, level: 0.04 }, // G2 — the grand fifth
    { type: "triangle", freq: 130.81, level: 0.022 }, // C3 — warmth
  ];
  drone = [];
  for (const d of droneSpecs) {
    const o = new p5.Oscillator(d.type);
    o.amp(0);
    o.disconnect();
    o.connect(masterGain);
    o.start();
    o.amp(d.level, 3.5); // slow swell over 3.5s
    drone.push(o);
  }
}

function paintBackground() {
  // Aged paper base
  background(238, 231, 216);
  const ctx = drawingContext;

  // Warm vignette / uneven toning — like old sketch paper
  const rg = ctx.createRadialGradient(
    width * 0.5, height * 0.45, Math.min(width, height) * 0.1,
    width * 0.5, height * 0.55, Math.max(width, height) * 0.75
  );
  rg.addColorStop(0, "rgba(255, 250, 238, 0.55)");
  rg.addColorStop(0.6, "rgba(232, 220, 198, 0)");
  rg.addColorStop(1, "rgba(150, 130, 100, 0.35)");
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, width, height);

  // Paper fiber grain (speckle)
  const grainCount = Math.floor(width * height / 260);
  for (let i = 0; i < grainCount; i++) {
    const gx = Math.random() * width;
    const gy = Math.random() * height;
    const shade = Math.random();
    const a = Math.random() * 0.09 + 0.02;
    if (shade < 0.55) {
      ctx.fillStyle = `rgba(120, 100, 80, ${a})`;
    } else {
      ctx.fillStyle = `rgba(255, 250, 240, ${a * 1.2})`;
    }
    ctx.fillRect(gx, gy, Math.random() < 0.15 ? 1.3 : 0.7, Math.random() < 0.15 ? 1.3 : 0.7);
  }

  // Occasional darker flecks — foxing
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = `rgba(110, 80, 50, ${Math.random() * 0.08 + 0.04})`;
    const fx = Math.random() * width;
    const fy = Math.random() * height;
    ctx.beginPath();
    ctx.arc(fx, fy, Math.random() * 1.8 + 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Faint horizontal fiber streaks
  ctx.strokeStyle = "rgba(120, 100, 80, 0.05)";
  ctx.lineWidth = 0.5;
  for (let i = 0; i < 40; i++) {
    const y = Math.random() * height;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(width * 0.3, y + (Math.random() - 0.5) * 4,
                      width * 0.7, y + (Math.random() - 0.5) * 4,
                      width, y + (Math.random() - 0.5) * 6);
    ctx.stroke();
  }
}

class Spider {
  constructor(x, y) {
    this.origin = { x, y, size: 6 };
    this.nodes = [this.origin];
    allNodes.push(this.origin);
    drawNode(x, y, this.origin.size);
    this.current = null;
    this.restFrames = 0;
    // Each spider owns a stack of voices that together sound one grand chord.
    // They are created lazily once the audio context is unlocked.
    this.voices = [];
    this.playingTone = false;
  }

  replantOrigin() {
    drawNode(this.origin.x, this.origin.y, this.origin.size);
  }

  tick() {
    if (this.restFrames-- > 0) return;

    if (!this.current) {
      this.startNewThread();
      if (!this.current) return;
    }

    // Advance the animated thread by a few segments per frame so it
    // visibly grows across the canvas instead of popping into existence.
    const speed = 6;
    for (let i = 0; i < speed && this.current; i++) {
      this.advanceCurrent();
    }
  }

  startNewThread() {
    this.stopTone();
    const from = random(this.nodes);

    let to;
    let plantNode = false;
    if (random() < 0.3 && allNodes.length > 1) {
      let pick = random(allNodes);
      let tries = 0;
      while (pick === from && tries++ < 5) pick = random(allNodes);
      to = pick;
    } else {
      // Random point spread far across the canvas — biased long.
      const ang = random(TWO_PI);
      const reach = min(width, height);
      const dist = random(reach * 0.25, reach * 0.85);
      const nx = constrain(from.x + cos(ang) * dist, 12, width - 12);
      const ny = constrain(from.y + sin(ang) * dist, 12, height - 12);
      to = { x: nx, y: ny, size: random(2.6, 4.2) };
      plantNode = true;
    }

    // Pre-compute a slight perpendicular bow for the thread so it draws
    // as a quadratic curve, segment by segment.
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = sqrt(dx * dx + dy * dy);
    const bow = random(-1.6, 1.6);
    const cx = (from.x + to.x) * 0.5 + (-dy / max(len, 0.001)) * bow;
    const cy = (from.y + to.y) * 0.5 + (dx / max(len, 0.001)) * bow;

    // Steps proportional to length so long threads don't draw faster
    // than short ones.
    const steps = max(8, floor(len / 4));

    this.current = {
      from,
      to,
      cx,
      cy,
      steps,
      step: 0,
      prev: { x: from.x, y: from.y },
      prevHeading: null,
      turned: false,
      plantNode
    };
    this.startTone();
  }

  advanceCurrent() {
    const c = this.current;
    c.step++;
    const t = c.step / c.steps;
    const pt = quadPoint(c.from.x, c.from.y, c.cx, c.cy, c.to.x, c.to.y, t);

    // Ink sketch: draw several jittered overlapping strokes with variable weight
    const ctx = drawingContext;
    const dx = pt.x - c.prev.x;
    const dy = pt.y - c.prev.y;
    const segLen = Math.hypot(dx, dy) || 0.001;
    // perpendicular unit vector for jitter offset
    const nx = -dy / segLen;
    const ny = dx / segLen;

    // Base ink stroke (dark, slightly wavy around the path)
    const passes = 3;
    for (let i = 0; i < passes; i++) {
      const jitter = (Math.random() - 0.5) * 0.9;
      const weight = 0.35 + Math.random() * 0.65;
      const alpha = 0.18 + Math.random() * 0.35;
      // Tone: warm ink / sepia-black mix
      const tone = Math.random();
      const r = tone < 0.8 ? 22 : 60;
      const g = tone < 0.8 ? 20 : 38;
      const b = tone < 0.8 ? 24 : 28;
      ctx.strokeStyle = `rgba(${r},${g},${b},${alpha})`;
      ctx.lineWidth = weight;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(c.prev.x + nx * jitter, c.prev.y + ny * jitter);
      const midJit = (Math.random() - 0.5) * 0.6;
      const mx = (c.prev.x + pt.x) * 0.5 + nx * midJit;
      const my = (c.prev.y + pt.y) * 0.5 + ny * midJit;
      ctx.quadraticCurveTo(mx, my, pt.x + nx * jitter * 0.6, pt.y + ny * jitter * 0.6);
      ctx.stroke();
    }

    // Occasional ink blot / bleed
    if (Math.random() < 0.012) {
      ctx.fillStyle = `rgba(25, 20, 22, ${0.25 + Math.random() * 0.25})`;
      ctx.beginPath();
      ctx.arc(pt.x + (Math.random() - 0.5) * 1.2, pt.y + (Math.random() - 0.5) * 1.2,
              0.6 + Math.random() * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    const segHeading = atan2(pt.y - c.prev.y, pt.x - c.prev.x);
    if (c.prevHeading !== null && !c.turned) {
      const turnAngle = abs(angleDelta(segHeading, c.prevHeading));
      if (turnAngle > radians(12)) {
        c.turned = true;
        this.stopTone();
      }
    }
    c.prevHeading = segHeading;

    c.prev = pt;

    if (c.step >= c.steps) {
      if (c.plantNode) {
        this.nodes.push(c.to);
        allNodes.push(c.to);
        drawNode(c.to.x, c.to.y, c.to.size);
      }
      this.stopTone();
      this.current = null;
      this.restFrames = floor(random(4, 14));
    }
  }

  // Lazily build this spider's chord voice stack. Each voice is one partial of
  // a stacked-fifths/octaves chord; sines dominate for an organ-like purity
  // with a triangle adding body. All feed the shared reverb bus.
  ensureVoices() {
    if (this.voices.length || !audioReady || !masterGain) return;
    const specs = [
      { type: "sine", mult: 0.5, level: 0.05 }, // sub octave — depth
      { type: "sine", mult: 1.0, level: 0.06 }, // root
      { type: "sine", mult: 1.5, level: 0.045 }, // perfect fifth
      { type: "triangle", mult: 2.0, level: 0.035 }, // octave — body
      { type: "sine", mult: 3.0, level: 0.02 }, // octave + fifth — shimmer
    ];
    for (const s of specs) {
      const o = new p5.Oscillator(s.type);
      o.amp(0);
      o.disconnect();
      o.connect(masterGain);
      o.start();
      this.voices.push({ osc: o, mult: s.mult, level: s.level });
    }
  }

  startTone() {
    this.ensureVoices();
    if (!audioReady || this.playingTone || !this.voices.length) return;
    const root = random(ROOT_NOTES);
    for (const v of this.voices) {
      v.osc.freq(root * v.mult);
      v.osc.amp(v.level, 0.6); // slow, grand swell-in
    }
    this.playingTone = true;
  }

  stopTone() {
    if (!this.playingTone) return;
    for (const v of this.voices) v.osc.amp(0, 1.2); // long, lingering release
    this.playingTone = false;
  }

  resumeToneIfNeeded() {
    if (!this.current || this.current.turned) return;
    this.startTone();
  }

  destroy() {
    this.stopTone();
    for (const v of this.voices) {
      v.osc.stop();
      if (v.osc.dispose) v.osc.dispose();
    }
    this.voices = [];
  }
}

function quadPoint(x0, y0, x1, y1, x2, y2, t) {
  const u = 1 - t;
  return {
    x: u * u * x0 + 2 * u * t * x1 + t * t * x2,
    y: u * u * y0 + 2 * u * t * y1 + t * t * y2
  };
}

function drawNode(x, y, size) {
  const ctx = drawingContext;

  // Ink pool / bleed — soft halo of sepia bleeding into paper
  const halo = ctx.createRadialGradient(x, y, 0, x, y, size * 2.4);
  halo.addColorStop(0, "rgba(50, 35, 30, 0.55)");
  halo.addColorStop(0.5, "rgba(50, 35, 30, 0.18)");
  halo.addColorStop(1, "rgba(50, 35, 30, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, size * 2.4, 0, Math.PI * 2);
  ctx.fill();

  // Core ink drop — dense black, slightly irregular
  ctx.fillStyle = "rgba(15, 12, 14, 0.95)";
  ctx.beginPath();
  const sides = 12;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const r = size * (0.5 + Math.random() * 0.18);
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Tiny paper-white highlight — wet ink glint
  ctx.fillStyle = "rgba(255, 250, 240, 0.35)";
  ctx.beginPath();
  ctx.arc(x - size * 0.22, y - size * 0.22, size * 0.18, 0, Math.PI * 2);
  ctx.fill();
}

function angleDelta(a, b) {
  return atan2(sin(a - b), cos(a - b));
}
