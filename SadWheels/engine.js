// engine.js — tiny Verlet integrator: point masses + distance constraints.
// Gives the wobbly ragdoll feel for free.

(function (global) {
  class Point {
    constructor(x, y, opts = {}) {
      this.x = x; this.y = y;
      this.px = x; this.py = y;
      this.r = opts.r != null ? opts.r : 6;
      this.kind = opts.kind || "body"; // wheel | frame | body | head
      this.pinned = Boolean(opts.pinned);
      this.mass = Math.max(0.001, opts.mass ?? 1);
      this.grounded = false;
      this.friction = opts.friction != null ? opts.friction : 0.985;
      this.rollingFriction = opts.rollingFriction != null ? opts.rollingFriction : null;
      this.bounce = opts.bounce != null ? opts.bounce : 0.18;
    }
    get invMass() { return this.pinned ? 0 : 1 / this.mass; }
    get vx() { return this.x - this.px; }
    get vy() { return this.y - this.py; }
    addVel(dx, dy) { this.px -= dx; this.py -= dy; }
  }

  class Stick {
    constructor(a, b, opts = {}) {
      this.a = a; this.b = b;
      this.len = opts.len != null ? opts.len : Math.hypot(a.x - b.x, a.y - b.y);
      this.stiff = opts.stiff != null ? opts.stiff : 1;
      this.breakAt = opts.breakAt != null ? opts.breakAt : Infinity; // strain ratio
      this.broken = false;
    }
    solve() {
      if (this.broken) return;
      const a = this.a, b = this.b;
      let dx = b.x - a.x, dy = b.y - a.y;
      let d = Math.hypot(dx, dy) || 0.0001;
      const diff = (this.len - d) / d * this.stiff;
      if (Math.abs(d - this.len) / Math.max(this.len, 0.001) > this.breakAt) { this.broken = true; return; }
      const am = a.invMass, bm = b.invMass;
      const total = am + bm;
      if (!total) return;
      a.x -= dx * diff * am / total; a.y -= dy * diff * am / total;
      b.x += dx * diff * bm / total; b.y += dy * diff * bm / total;
    }
  }

  class World {
    constructor(opts = {}) {
      this.points = [];
      this.sticks = [];
      this.gravity = opts.gravity != null ? opts.gravity : 0.45;
      this.air = opts.air != null ? opts.air : 0.995;
      this.iterations = opts.iterations || 6;
      this.terrainY = opts.terrainY || (() => 99999); // fn(x) -> ground y
      this.onImpact = opts.onImpact || null; // (point, speed, nx, ny)
    }
    add(p) { this.points.push(p); return p; }
    link(a, b, opts) { const s = new Stick(a, b, opts); this.sticks.push(s); return s; }

    integrate() {
      for (const p of this.points) {
        if (p.pinned) continue;
        const vx = (p.x - p.px) * this.air;
        const vy = (p.y - p.py) * this.air;
        p.px = p.x; p.py = p.y;
        p.x += vx;
        p.y += vy + this.gravity;
      }
    }
    normalAt(x) {
      const dx = 4;
      const slope = (this.terrainY(x + dx) - this.terrainY(x - dx)) / (2 * dx);
      let nx = slope, ny = -1;
      const nl = Math.hypot(nx, ny) || 1;
      return [nx / nl, ny / nl];
    }
    // position-only: push points out of the ground along the slope normal,
    // preserving velocity by moving px/py by the same correction.
    resolvePenetration() {
      for (const p of this.points) {
        if (p.pinned) continue;
        const gy = this.terrainY(p.x);
        const [nx, ny] = this.normalAt(p.x);
        const distFromSurface = (p.y - gy) * ny;
        if (distFromSurface < p.r) {
          const pen = p.r - distFromSurface;
          p.x += nx * pen; p.y += ny * pen;
          p.px += nx * pen; p.py += ny * pen;
          p.grounded = true;
        }
      }
    }
    // once per step: tangential friction, normal bounce, impact callback
    applyContacts() {
      for (const p of this.points) {
        if (!p.grounded || p.pinned) continue;
        const [nx, ny] = this.normalAt(p.x);
        if ((p.y - this.terrainY(p.x)) * ny > p.r + 0.75) { p.grounded = false; continue; }
        const vx = p.vx, vy = p.vy;
        const vdotn = vx * nx + vy * ny; // <0 means moving into ground
        let tvx = vx - vdotn * nx, tvy = vy - vdotn * ny;
        const contactFriction = p.rollingFriction != null ? p.rollingFriction : p.friction;
        tvx *= contactFriction; tvy *= contactFriction;
        const into = Math.max(0, -vdotn);
        const out = Math.max(0, vdotn);
        const normalVel = out || into * p.bounce;
        const nvx = tvx + nx * normalVel;
        const nvy = tvy + ny * normalVel;
        p.px = p.x - nvx; p.py = p.y - nvy;
        if (this.onImpact && into > 0.5) this.onImpact(p, Math.hypot(vx, vy), nx, ny, into);
      }
    }
    step() {
      this.integrate();
      for (const p of this.points) p.grounded = false;
      for (let i = 0; i < this.iterations; i++) {
        for (const s of this.sticks) s.solve();
        this.resolvePenetration();
      }
      this.applyContacts();
    }
  }

  global.ENGINE = { Point, Stick, World };
})(window);
