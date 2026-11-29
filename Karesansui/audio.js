// Garden ambience engine — everything synthesized with Web Audio.
// Continuous beds: waterfall, wind, rain, rake, trickle, cicada drone, cricket bed.
// Events: songbirds, uguisu, higurashi, crows, owl, suzumushi, wind chime,
// temple bell, shishi-odoshi clack.

export class GardenAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.volume = 0.7;
    this.state = null;
    this.beds = {};
    this.events = [];
    this.nextScheduleCheck = 0;
    this.windLevel = 0;
  }

  // must be called from a user gesture
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(this.ctx.destination);
    this.noiseBuf = this._makeNoise();
    this._buildBeds();
    this._buildSchedulers();
    if (this.state) this.update(this.state);
  }

  setVolume(v) {
    this.volume = v;
    if (this.master && !this.muted) {
      this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1);
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) {
      this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.08);
    }
  }

  _makeNoise() {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  _noiseSource() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    src.start();
    return src;
  }

  _bed(buildChain) {
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    buildChain(gain);
    gain.connect(this.master);
    return gain;
  }

  _buildBeds() {
    const ctx = this.ctx;

    // -- waterfall: rumble + hiss --
    this.beds.waterfall = this._bed((out) => {
      const low = ctx.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.value = 340;
      const lowG = ctx.createGain();
      lowG.gain.value = 0.65;
      this._noiseSource().connect(low);
      low.connect(lowG);
      lowG.connect(out);

      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 1900;
      band.Q.value = 0.7;
      const bandG = ctx.createGain();
      bandG.gain.value = 0.22;
      this._noiseSource().connect(band);
      band.connect(bandG);
      bandG.connect(out);
    });

    // -- wind: band-swept noise with slow LFOs --
    this.beds.wind = this._bed((out) => {
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 380;
      band.Q.value = 0.5;
      this._noiseSource().connect(band);
      const amp = ctx.createGain();
      amp.gain.value = 0.6;
      band.connect(amp);
      amp.connect(out);

      const lfoF = ctx.createOscillator();
      lfoF.frequency.value = 0.06;
      const lfoFG = ctx.createGain();
      lfoFG.gain.value = 170;
      lfoF.connect(lfoFG);
      lfoFG.connect(band.frequency);
      lfoF.start();

      const lfoA = ctx.createOscillator();
      lfoA.frequency.value = 0.085;
      const lfoAG = ctx.createGain();
      lfoAG.gain.value = 0.26;
      lfoA.connect(lfoAG);
      lfoAG.connect(amp.gain);
      lfoA.start();
    });

    // -- winter whistle on top of wind --
    this.beds.whistle = this._bed((out) => {
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 880;
      band.Q.value = 9;
      this._noiseSource().connect(band);
      band.connect(out);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.11;
      const lg = ctx.createGain();
      lg.gain.value = 240;
      lfo.connect(lg);
      lg.connect(band.frequency);
      lfo.start();
    });

    // -- rain: patter + body --
    this.beds.rain = this._bed((out) => {
      const hi = ctx.createBiquadFilter();
      hi.type = "bandpass";
      hi.frequency.value = 5200;
      hi.Q.value = 0.45;
      const hiG = ctx.createGain();
      hiG.gain.value = 0.5;
      this._noiseSource().connect(hi);
      hi.connect(hiG);
      hiG.connect(out);

      const body = ctx.createBiquadFilter();
      body.type = "lowpass";
      body.frequency.value = 1100;
      const bodyG = ctx.createGain();
      bodyG.gain.value = 0.5;
      this._noiseSource().connect(body);
      body.connect(bodyG);
      bodyG.connect(out);
    });

    // -- rake scratching --
    this.beds.rake = this._bed((out) => {
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 2700;
      band.Q.value = 0.9;
      this._noiseSource().connect(band);
      band.connect(out);
      const low = ctx.createBiquadFilter();
      low.type = "bandpass";
      low.frequency.value = 700;
      low.Q.value = 0.8;
      const lowG = ctx.createGain();
      lowG.gain.value = 0.7;
      this._noiseSource().connect(low);
      low.connect(lowG);
      lowG.connect(out);
    });

    // -- shishi-odoshi water trickle --
    this.beds.trickle = this._bed((out) => {
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 3400;
      band.Q.value = 2.5;
      this._noiseSource().connect(band);
      band.connect(out);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 1.7;
      const lg = ctx.createGain();
      lg.gain.value = 700;
      lfo.connect(lg);
      lg.connect(band.frequency);
      lfo.start();
    });

    // -- cicada drone (minmin, summer day) --
    this.beds.cicada = this._bed((out) => {
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 5600;
      band.Q.value = 14;
      this._noiseSource().connect(band);
      const am = ctx.createGain();
      am.gain.value = 0.5;
      band.connect(am);
      am.connect(out);
      const amOsc = ctx.createOscillator();
      amOsc.type = "square";
      amOsc.frequency.value = 88;
      const amG = ctx.createGain();
      amG.gain.value = 0.45;
      amOsc.connect(amG);
      amG.connect(am.gain);
      amOsc.start();
      const swell = ctx.createOscillator();
      swell.frequency.value = 0.16;
      const swellG = ctx.createGain();
      swellG.gain.value = 0.3;
      swell.connect(swellG);
      swellG.connect(am.gain);
      swell.start();
      // second voice, slightly detuned band
      const band2 = ctx.createBiquadFilter();
      band2.type = "bandpass";
      band2.frequency.value = 4300;
      band2.Q.value = 12;
      this._noiseSource().connect(band2);
      const am2 = ctx.createGain();
      am2.gain.value = 0.3;
      band2.connect(am2);
      am2.connect(out);
      const amOsc2 = ctx.createOscillator();
      amOsc2.type = "square";
      amOsc2.frequency.value = 67;
      const amG2 = ctx.createGain();
      amG2.gain.value = 0.3;
      amOsc2.connect(amG2);
      amG2.connect(am2.gain);
      amOsc2.start();
    });

    // -- cricket bed (summer night, gentle continuous trill) --
    this.beds.cricket = this._bed((out) => {
      const osc = ctx.createOscillator();
      osc.frequency.value = 4250;
      const am = ctx.createGain();
      am.gain.value = 0;
      osc.connect(am);
      am.connect(out);
      osc.start();
      const pulse = ctx.createOscillator();
      pulse.type = "square";
      pulse.frequency.value = 23;
      const pg = ctx.createGain();
      pg.gain.value = 0.5;
      pulse.connect(pg);
      pg.connect(am.gain);
      pulse.start();
      const slow = ctx.createOscillator();
      slow.type = "square";
      slow.frequency.value = 0.7;
      const sg = ctx.createGain();
      sg.gain.value = 0.5;
      slow.connect(sg);
      sg.connect(am.gain);
      slow.start();
    });
  }

  // ---------- one-shot voices ----------

  _env(gainNode, t0, attack, peak, decay) {
    const g = gainNode.gain;
    g.setValueAtTime(0.0001, t0);
    g.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + attack);
    g.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  }

  _songbird() {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.05;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    g.gain.value = 0;
    osc.connect(g);
    g.connect(this.master);
    const syllables = 2 + Math.floor(Math.random() * 4);
    let t = t0;
    const base = 2300 + Math.random() * 1300;
    for (let i = 0; i < syllables; i += 1) {
      const f0 = base * (0.9 + Math.random() * 0.25);
      const f1 = f0 * (Math.random() < 0.5 ? 1.25 : 0.78);
      const dur = 0.05 + Math.random() * 0.09;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05 + Math.random() * 0.03, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      t += dur + 0.04 + Math.random() * 0.1;
    }
    osc.start(t0);
    osc.stop(t + 0.1);
  }

  _uguisu() {
    // "hooo——hokekyo"
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.05;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    g.gain.value = 0;
    osc.connect(g);
    g.connect(this.master);
    osc.frequency.setValueAtTime(1180, t0);
    osc.frequency.linearRampToValueAtTime(1300, t0 + 0.5);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.055, t0 + 0.4);
    g.gain.setValueAtTime(0.055, t0 + 0.52);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.58);
    // ho-ke-kyo
    const t1 = t0 + 0.62;
    osc.frequency.setValueAtTime(2300, t1);
    osc.frequency.exponentialRampToValueAtTime(1500, t1 + 0.07);
    g.gain.setValueAtTime(0.0001, t1);
    g.gain.exponentialRampToValueAtTime(0.07, t1 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t1 + 0.08);
    const t2 = t1 + 0.1;
    osc.frequency.setValueAtTime(2800, t2);
    osc.frequency.exponentialRampToValueAtTime(1750, t2 + 0.16);
    g.gain.setValueAtTime(0.0001, t2);
    g.gain.exponentialRampToValueAtTime(0.08, t2 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.18);
    osc.start(t0);
    osc.stop(t2 + 0.3);
  }

  _higurashi() {
    // evening cicada — descending "kana kana kana…"
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.05;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    g.gain.value = 0;
    osc.connect(g);
    g.connect(this.master);
    const n = 9 + Math.floor(Math.random() * 5);
    let t = t0;
    for (let i = 0; i < n; i += 1) {
      const f = 3900 - i * 38;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.92, t + 0.07);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.035 * Math.sin(((i + 1) / n) * Math.PI) + 0.004, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
      t += 0.118;
    }
    osc.start(t0);
    osc.stop(t + 0.1);
  }

  _crow() {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.05;
    const caws = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < caws; i += 1) {
      const t = t0 + i * (0.32 + Math.random() * 0.1);
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(540 + Math.random() * 80, t);
      osc.frequency.exponentialRampToValueAtTime(360, t + 0.16);
      const form = ctx.createBiquadFilter();
      form.type = "bandpass";
      form.frequency.value = 1150;
      form.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.value = 0;
      osc.connect(form);
      form.connect(g);
      g.connect(this.master);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      osc.start(t);
      osc.stop(t + 0.26);
    }
  }

  _owl() {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.05;
    [0, 0.42].forEach((off, i) => {
      const t = t0 + off;
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(i === 0 ? 365 : 330, t);
      osc.frequency.linearRampToValueAtTime(i === 0 ? 345 : 308, t + 0.3);
      const vib = ctx.createOscillator();
      vib.frequency.value = 6.5;
      const vibG = ctx.createGain();
      vibG.gain.value = 7;
      vib.connect(vibG);
      vibG.connect(osc.frequency);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 900;
      const g = ctx.createGain();
      g.gain.value = 0;
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.06, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      osc.start(t);
      osc.stop(t + 0.5);
      vib.start(t);
      vib.stop(t + 0.5);
    });
  }

  _suzumushi() {
    // autumn bell cricket — ringing trill "riii…n"
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.05;
    const dur = 0.5 + Math.random() * 0.7;
    const osc = ctx.createOscillator();
    osc.frequency.value = 4500;
    const vib = ctx.createOscillator();
    vib.frequency.value = 38;
    const vibG = ctx.createGain();
    vibG.gain.value = 160;
    vib.connect(vibG);
    vibG.connect(osc.frequency);
    const g = ctx.createGain();
    g.gain.value = 0;
    osc.connect(g);
    g.connect(this.master);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.035, t0 + 0.08);
    g.gain.setValueAtTime(0.035, t0 + dur - 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
    vib.start(t0);
    vib.stop(t0 + dur + 0.05);
  }

  _chime() {
    // furin — small glass wind chime
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.05;
    const base = 1900 + Math.random() * 900;
    const partials = [1, 2.71, 5.18];
    partials.forEach((p, i) => {
      const osc = ctx.createOscillator();
      osc.frequency.value = base * p;
      const g = ctx.createGain();
      g.gain.value = 0;
      osc.connect(g);
      g.connect(this.master);
      const peak = 0.035 / (i + 1);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.6 + Math.random());
      osc.start(t0);
      osc.stop(t0 + 3);
    });
  }

  _bell() {
    // distant temple bell
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.05;
    const partials = [[98, 0.07], [196, 0.045], [289, 0.028], [403, 0.014]];
    partials.forEach(([f, peak]) => {
      const osc = ctx.createOscillator();
      osc.frequency.value = f * (1 + (Math.random() - 0.5) * 0.004);
      const g = ctx.createGain();
      g.gain.value = 0;
      osc.connect(g);
      g.connect(this.master);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 6.5);
      osc.start(t0);
      osc.stop(t0 + 7);
    });
  }

  shishiClack() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    // bamboo knock
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 1250;
    band.Q.value = 7;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(band);
    band.connect(g);
    g.connect(this.master);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.13);
    src.start(t0);
    src.stop(t0 + 0.2);
    // hollow tone
    const osc = ctx.createOscillator();
    osc.frequency.value = 480;
    const og = ctx.createGain();
    og.gain.value = 0;
    osc.connect(og);
    og.connect(this.master);
    og.gain.setValueAtTime(0.0001, t0);
    og.gain.exponentialRampToValueAtTime(0.08, t0 + 0.006);
    og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
    osc.start(t0);
    osc.stop(t0 + 0.25);
  }

  // ---------- schedulers ----------

  _buildSchedulers() {
    const S = (when, intervalMin, intervalMax, fire) => {
      this.events.push({ when, intervalMin, intervalMax, fire, next: this.ctx.currentTime * 1000 + 1500 + Math.random() * 4000 });
    };
    const st = () => this.state || {};
    const calm = () => st().weather !== "rain";

    S((s = st()) => s.time === "morning" && calm() && s.season !== "winter", 2500, 7000, () => this._songbird());
    S((s = st()) => s.time === "noon" && calm() && s.season !== "winter", 7000, 16000, () => this._songbird());
    S((s = st()) => s.time === "morning" && calm() && s.season === "winter", 9000, 18000, () => this._songbird());
    S((s = st()) => s.season === "spring" && (s.time === "morning" || s.time === "noon") && calm(), 9000, 19000, () => this._uguisu());
    S((s = st()) => s.season === "summer" && s.time === "evening" && calm(), 7000, 14000, () => this._higurashi());
    S((s = st()) => s.time === "evening" && calm(), 9000, 20000, () => this._crow());
    S((s = st()) => s.time === "night" && calm() && s.season !== "winter", 16000, 34000, () => this._owl());
    S((s = st()) => s.season === "autumn" && s.time !== "noon" && calm(), 1800, 5200, () => this._suzumushi());
    S((s = st()) => s.season !== "winter" && calm(), 8000, 22000, () => this._chime());
    S((s = st()) => s.time === "evening" || s.time === "night", 55000, 110000, () => this._bell());
  }

  tick() {
    if (!this.ctx || this.ctx.state !== "running" || this.muted) return;
    const now = this.ctx.currentTime * 1000;
    if (now < this.nextScheduleCheck) return;
    this.nextScheduleCheck = now + 240;
    this.events.forEach((e) => {
      if (now < e.next) return;
      if (e.when()) e.fire();
      e.next = now + e.intervalMin + Math.random() * (e.intervalMax - e.intervalMin);
    });
  }

  // ---------- state mapping ----------

  update(state) {
    this.state = state;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const set = (bed, v, tc = 0.8) => {
      this.beds[bed].gain.setTargetAtTime(v, t, tc);
    };
    const { time, season, weather } = state;
    const rain = weather === "rain";
    const fog = weather === "fog";
    const winter = season === "winter";

    set("waterfall", state.waterfall ? (state.frozen ? 0.02 : 0.34) : 0, 1.2);
    let wind = 0.045;
    if (winter) wind = 0.3;
    if (fog) wind = Math.max(wind, 0.075);
    if (rain) wind += 0.05;
    if (time === "night") wind += 0.02;
    this.windLevel = wind;
    set("wind", wind, 1.5);
    set("whistle", winter ? (rain ? 0.05 : 0.028) : 0, 2);
    set("rain", rain ? (winter ? 0.1 : 0.34) : 0, 1.2);
    set("trickle", state.shishi ? 0.05 : 0, 1);
    set("cicada", season === "summer" && (time === "noon" || time === "morning") && !rain ? 0.05 : 0, 2.5);
    set("cricket", season === "summer" && time === "night" && !rain ? 0.04 : 0, 2);
  }

  rake(speed) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const v = Math.min(0.4, speed * 0.12);
    const g = this.beds.rake.gain;
    g.cancelScheduledValues(this.ctx.currentTime);
    g.setTargetAtTime(v, this.ctx.currentTime, 0.03);
    g.setTargetAtTime(0, this.ctx.currentTime + 0.09, 0.07);
  }
}
