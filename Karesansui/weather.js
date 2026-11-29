// Weather visuals: rain streaks (snow flurry in winter) + ground mist for fog.
import * as THREE from "../shared/vendor/three.module.js";

const RAIN_COUNT = 640;
const AREA = { x: 19, z: 14, h: 9 };

function mistTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d");
  for (let i = 0; i < 9; i += 1) {
    const x = 30 + Math.random() * 196;
    const y = 40 + Math.random() * 48;
    const r = 26 + Math.random() * 50;
    const grad = g.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, "rgba(255,255,255,0.12)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Weather {
  constructor(scene) {
    this.mode = "clear";
    this.season = "summer";

    // ---- rain / flurry ----
    const geo = new THREE.PlaneGeometry(1, 1);
    this.rainMat = new THREE.MeshBasicMaterial({
      color: 0xc8d2dd,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.rain = new THREE.InstancedMesh(geo, this.rainMat, RAIN_COUNT);
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 10;
    this.drops = [];
    for (let i = 0; i < RAIN_COUNT; i += 1) {
      this.drops.push({
        x: (Math.random() - 0.5) * AREA.x,
        y: Math.random() * AREA.h,
        z: (Math.random() - 0.5) * AREA.z,
        speed: 0.8 + Math.random() * 0.5,
        rot: Math.random() * Math.PI,
        phase: Math.random() * Math.PI * 2
      });
    }
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._s = new THREE.Vector3();
    this._p = new THREE.Vector3();
    scene.add(this.rain);

    // ---- ground mist (fog weather) ----
    const tex = mistTexture();
    this.mists = [];
    for (let i = 0; i < 6; i += 1) {
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false });
      const s = new THREE.Sprite(mat);
      s.position.set((Math.random() - 0.5) * 14, 0.5 + Math.random() * 0.9, -3 + Math.random() * 8);
      s.scale.set(7 + Math.random() * 5, 1.7 + Math.random() * 0.9, 1);
      s.renderOrder = 11;
      s.userData.speed = 0.08 + Math.random() * 0.1;
      s.userData.base = 0.5 + Math.random() * 0.5;
      this.mists.push(s);
      scene.add(s);
    }

    this._rainAlpha = 0;
    this._mistAlpha = 0;
  }

  set(mode, season) {
    this.mode = mode;
    this.season = season;
  }

  get snowing() {
    return this.mode === "rain" && this.season === "winter";
  }

  update(dt, t) {
    const wantRain = this.mode === "rain" ? (this.snowing ? 0.75 : 0.4) : 0;
    const wantMist = this.mode === "fog" ? 0.5 : (this.mode === "rain" ? 0.1 : 0);
    const k = 1 - Math.exp(-dt * 1.6);
    this._rainAlpha += (wantRain - this._rainAlpha) * k;
    this._mistAlpha += (wantMist - this._mistAlpha) * k;

    this.rainMat.opacity = this._rainAlpha;
    this.rain.visible = this._rainAlpha > 0.01;
    if (this.rain.visible) {
      const snow = this.snowing;
      this.rainMat.color.set(snow ? 0xf2f5f8 : 0xc8d2dd);
      const fall = snow ? 1.1 : 11.5;
      const sway = snow ? 0.5 : 0.16;
      for (let i = 0; i < RAIN_COUNT; i += 1) {
        const d = this.drops[i];
        d.y -= fall * d.speed * dt;
        d.x += Math.sin(t * 1.3 + d.phase) * sway * dt + (snow ? 0 : 0.6 * dt);
        if (d.y < 0.02) {
          d.y = AREA.h * (0.85 + Math.random() * 0.15);
          d.x = (Math.random() - 0.5) * AREA.x;
          d.z = (Math.random() - 0.5) * AREA.z;
        }
        this._p.set(d.x, d.y, d.z);
        if (snow) {
          this._e.set(t * 1.2 + d.phase, t * 0.9 + d.phase * 2, 0);
          this._s.set(0.045, 0.045, 0.045);
        } else {
          this._e.set(0, d.rot, 0.05);
          this._s.set(0.011, 0.34 * d.speed, 0.011);
        }
        this._q.setFromEuler(this._e);
        this._m.compose(this._p, this._q, this._s);
        this.rain.setMatrixAt(i, this._m);
      }
      this.rain.instanceMatrix.needsUpdate = true;
    }

    this.mists.forEach((s, i) => {
      s.material.opacity = this._mistAlpha * s.userData.base;
      if (this._mistAlpha > 0.01) {
        s.position.x += s.userData.speed * dt;
        if (s.position.x > 9) s.position.x = -9;
        s.position.y = 0.6 + Math.sin(t * 0.2 + i * 1.7) * 0.18;
      }
    });
  }
}
