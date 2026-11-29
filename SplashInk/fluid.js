"use strict";

/* SplashInk — stable-fluids solver (Jos Stam style) on a coarse grid.
   Velocities are in cell-units per second. Dye is 3-channel pigment
   absorption (subtractive), so colors layer like real ink on paper. */

class Fluid {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    const n = (w + 2) * (h + 2);
    this.size = n;
    this.u = new Float32Array(n);
    this.v = new Float32Array(n);
    this.u0 = new Float32Array(n);
    this.v0 = new Float32Array(n);
    this.p = new Float32Array(n);
    this.div = new Float32Array(n);
    this.curlBuf = new Float32Array(n);
    this.dye = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    this.dye0 = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    this.velDecay = 0.986;   // per-frame damping — water in a shallow tray
    this.dyeDecay = 0.99985; // ink barely fades
    this.vorticity = 2.2;    // swirl preservation
    this.pressureIters = 22;
  }

  ix(x, y) {
    return x + (this.w + 2) * y;
  }

  setBnd(b, x) {
    const w = this.w, h = this.h, W = w + 2;
    for (let i = 1; i <= w; i++) {
      x[i] = b === 2 ? -x[i + W] : x[i + W];
      x[i + W * (h + 1)] = b === 2 ? -x[i + W * h] : x[i + W * h];
    }
    for (let j = 1; j <= h; j++) {
      x[W * j] = b === 1 ? -x[1 + W * j] : x[1 + W * j];
      x[w + 1 + W * j] = b === 1 ? -x[w + W * j] : x[w + W * j];
    }
    x[0] = 0.5 * (x[1] + x[W]);
    x[w + 1] = 0.5 * (x[w] + x[w + 1 + W]);
    x[W * (h + 1)] = 0.5 * (x[1 + W * (h + 1)] + x[W * h]);
    x[w + 1 + W * (h + 1)] = 0.5 * (x[w + W * (h + 1)] + x[w + 1 + W * h]);
  }

  linSolve(b, x, x0, a, c, iters) {
    const w = this.w, h = this.h, W = w + 2;
    const invC = 1 / c;
    for (let k = 0; k < iters; k++) {
      for (let j = 1; j <= h; j++) {
        let idx = 1 + W * j;
        for (let i = 1; i <= w; i++, idx++) {
          x[idx] = (x0[idx] + a * (x[idx - 1] + x[idx + 1] + x[idx - W] + x[idx + W])) * invC;
        }
      }
      this.setBnd(b, x);
    }
  }

  advect(b, d, d0, u, v, dt) {
    const w = this.w, h = this.h, W = w + 2;
    for (let j = 1; j <= h; j++) {
      let idx = 1 + W * j;
      for (let i = 1; i <= w; i++, idx++) {
        let x = i - dt * u[idx];
        let y = j - dt * v[idx];
        if (x < 0.5) x = 0.5; else if (x > w + 0.5) x = w + 0.5;
        if (y < 0.5) y = 0.5; else if (y > h + 0.5) y = h + 0.5;
        const i0 = x | 0, j0 = y | 0;
        const s1 = x - i0, s0 = 1 - s1;
        const t1 = y - j0, t0 = 1 - t1;
        const a = i0 + W * j0;
        d[idx] = s0 * (t0 * d0[a] + t1 * d0[a + W]) +
                 s1 * (t0 * d0[a + 1] + t1 * d0[a + 1 + W]);
      }
    }
    this.setBnd(b, d);
  }

  project(u, v, p, div) {
    const w = this.w, h = this.h, W = w + 2;
    for (let j = 1; j <= h; j++) {
      let idx = 1 + W * j;
      for (let i = 1; i <= w; i++, idx++) {
        div[idx] = -0.5 * (u[idx + 1] - u[idx - 1] + v[idx + W] - v[idx - W]);
        p[idx] = 0;
      }
    }
    this.setBnd(0, div);
    this.setBnd(0, p);
    this.linSolve(0, p, div, 1, 4, this.pressureIters);
    for (let j = 1; j <= h; j++) {
      let idx = 1 + W * j;
      for (let i = 1; i <= w; i++, idx++) {
        u[idx] -= 0.5 * (p[idx + 1] - p[idx - 1]);
        v[idx] -= 0.5 * (p[idx + W] - p[idx - W]);
      }
    }
    this.setBnd(1, u);
    this.setBnd(2, v);
  }

  confine(dt) {
    const w = this.w, h = this.h, W = w + 2;
    const u = this.u, v = this.v, c = this.curlBuf;
    for (let j = 1; j <= h; j++) {
      let idx = 1 + W * j;
      for (let i = 1; i <= w; i++, idx++) {
        c[idx] = 0.5 * ((v[idx + 1] - v[idx - 1]) - (u[idx + W] - u[idx - W]));
      }
    }
    const eps = this.vorticity;
    for (let j = 2; j < h; j++) {
      let idx = 2 + W * j;
      for (let i = 2; i < w; i++, idx++) {
        let nx = 0.5 * (Math.abs(c[idx + 1]) - Math.abs(c[idx - 1]));
        let ny = 0.5 * (Math.abs(c[idx + W]) - Math.abs(c[idx - W]));
        const len = Math.sqrt(nx * nx + ny * ny) + 1e-5;
        nx /= len;
        ny /= len;
        u[idx] += dt * eps * ny * c[idx];
        v[idx] -= dt * eps * nx * c[idx];
      }
    }
  }

  step(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    dt = Math.min(dt, 0.05);
    this.confine(dt);

    [this.u, this.u0] = [this.u0, this.u];
    [this.v, this.v0] = [this.v0, this.v];
    this.advect(1, this.u, this.u0, this.u0, this.v0, dt);
    this.advect(2, this.v, this.v0, this.u0, this.v0, dt);
    this.project(this.u, this.v, this.p, this.div);

    const vd = Math.pow(this.velDecay, dt * 60);
    for (let i = 0; i < this.size; i++) {
      this.u[i] *= vd;
      this.v[i] *= vd;
    }

    const dd = Math.pow(this.dyeDecay, dt * 60);
    [this.dye, this.dye0] = [this.dye0, this.dye];
    this.advectPigment(dt, dd);
  }

  // All three pigments trace back through the same velocity field.
  advectPigment(dt, decay) {
    const stride = this.w + 2;
    for (let j = 1; j <= this.h; j++) {
      let idx = 1 + stride * j;
      for (let i = 1; i <= this.w; i++, idx++) {
        const x = Math.max(0.5, Math.min(this.w + 0.5, i - dt * this.u[idx]));
        const y = Math.max(0.5, Math.min(this.h + 0.5, j - dt * this.v[idx]));
        const left = Math.floor(x), top = Math.floor(y);
        const fx = x - left, fy = y - top;
        const corner = left + stride * top;
        const a = (1 - fx) * (1 - fy), b = fx * (1 - fy);
        const c = (1 - fx) * fy, d = fx * fy;
        for (let ch = 0; ch < 3; ch++) {
          const src = this.dye0[ch];
          this.dye[ch][idx] = decay * (a * src[corner] + b * src[corner + 1]
            + c * src[corner + stride] + d * src[corner + stride + 1]);
        }
      }
    }
    for (const channel of this.dye) this.setBnd(0, channel);
  }

  /* x, y in cell coords. dx, dy in cells/sec. */
  splatVel(x, y, dx, dy, radius) {
    const w = this.w, h = this.h, W = w + 2;
    const r = Math.max(1.5, radius);
    const r2 = r * r;
    const x0 = Math.max(1, Math.floor(x - r * 2));
    const x1 = Math.min(w, Math.ceil(x + r * 2));
    const y0 = Math.max(1, Math.floor(y - r * 2));
    const y1 = Math.min(h, Math.ceil(y + r * 2));
    for (let j = y0; j <= y1; j++) {
      for (let i = x0; i <= x1; i++) {
        const fx = i - x, fy = j - y;
        const g = Math.exp(-(fx * fx + fy * fy) / r2);
        const idx = i + W * j;
        this.u[idx] += dx * g;
        this.v[idx] += dy * g;
      }
    }
  }

  /* absorb = [aR, aG, aB] pigment absorption 0..1, amount scales it */
  splatDye(x, y, absorb, amount, radius) {
    const w = this.w, h = this.h, W = w + 2;
    const r = Math.max(1.5, radius);
    const r2 = r * r;
    const x0 = Math.max(1, Math.floor(x - r * 2));
    const x1 = Math.min(w, Math.ceil(x + r * 2));
    const y0 = Math.max(1, Math.floor(y - r * 2));
    const y1 = Math.min(h, Math.ceil(y + r * 2));
    const dR = this.dye[0], dG = this.dye[1], dB = this.dye[2];
    for (let j = y0; j <= y1; j++) {
      for (let i = x0; i <= x1; i++) {
        const fx = i - x, fy = j - y;
        const g = Math.exp(-(fx * fx + fy * fy) / r2) * amount;
        const idx = i + W * j;
        dR[idx] += absorb[0] * g;
        dG[idx] += absorb[1] * g;
        dB[idx] += absorb[2] * g;
      }
    }
  }

  maxDye() {
    let m = 0;
    const dR = this.dye[0], dG = this.dye[1], dB = this.dye[2];
    for (let i = 0; i < this.size; i++) {
      const s = dR[i] + dG[i] + dB[i];
      if (s > m) m = s;
    }
    return m;
  }
}

window.Fluid = Fluid;
