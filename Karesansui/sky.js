// Sky system: gradient dome with sun disc, stars, moon, drifting clouds.
import * as THREE from "../shared/vendor/three.module.js";

function cloudTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d");
  for (let i = 0; i < 26; i += 1) {
    const x = 60 + Math.random() * 392;
    const y = 90 + Math.random() * 76;
    const r = 28 + Math.random() * 60;
    const grad = g.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, "rgba(255,255,255,0.16)");
    grad.addColorStop(0.6, "rgba(255,255,255,0.07)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function moonTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(64, 64, 6, 64, 64, 56);
  grad.addColorStop(0, "rgba(252,250,238,1)");
  grad.addColorStop(0.82, "rgba(244,240,222,0.96)");
  grad.addColorStop(0.92, "rgba(236,232,212,0.4)");
  grad.addColorStop(1, "rgba(236,232,212,0)");
  g.fillStyle = grad;
  g.beginPath();
  g.arc(64, 64, 56, 0, Math.PI * 2);
  g.fill();
  // faint maria
  g.fillStyle = "rgba(176,172,154,0.28)";
  [[46, 50, 13], [70, 42, 9], [60, 74, 15], [82, 66, 8]].forEach(([x, y, r]) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, "rgba(228,232,248,0.5)");
  grad.addColorStop(0.5, "rgba(214,222,244,0.14)");
  grad.addColorStop(1, "rgba(214,222,244,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function createSky() {
  const group = new THREE.Group();
  group.name = "Sky";

  // ---- gradient dome with sun ----
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color("#8fb6d9") },
      uHorizon: { value: new THREE.Color("#f2d9b8") },
      uBottom: { value: new THREE.Color("#d9b98c") },
      uSunDir: { value: new THREE.Vector3(0.5, 0.5, 0.5).normalize() },
      uSunColor: { value: new THREE.Color("#fff0d0") },
      uSunGlow: { value: 1 }
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uBottom;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunGlow;
      void main() {
        float y = vDir.y;
        vec3 col = mix(uBottom, uHorizon, smoothstep(-0.25, 0.06, y));
        col = mix(col, uTop, smoothstep(0.04, 0.55, y));
        float d = dot(vDir, normalize(uSunDir));
        float disc = smoothstep(0.9994, 0.99975, d);
        float halo = pow(max(d, 0.0), 30.0) * 0.4 + pow(max(d, 0.0), 6.0) * 0.1;
        col += uSunColor * (disc * 0.9 + halo) * uSunGlow;
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(70, 36, 24), domeMat);
  dome.renderOrder = -10;
  group.add(dome);

  // ---- stars ----
  const starCount = 420;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const y = 0.12 + Math.random() * 0.85;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    starPos[i * 3] = Math.cos(a) * r * 64;
    starPos[i * 3 + 1] = y * 64;
    starPos[i * 3 + 2] = Math.sin(a) * r * 64;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xe8edf8,
    size: 0.34,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.renderOrder = -9;
  group.add(stars);

  // a few brighter stars
  const brightCount = 26;
  const brightPos = new Float32Array(brightCount * 3);
  for (let i = 0; i < brightCount; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const y = 0.2 + Math.random() * 0.74;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    brightPos[i * 3] = Math.cos(a) * r * 63;
    brightPos[i * 3 + 1] = y * 63;
    brightPos[i * 3 + 2] = Math.sin(a) * r * 63;
  }
  const brightGeo = new THREE.BufferGeometry();
  brightGeo.setAttribute("position", new THREE.BufferAttribute(brightPos, 3));
  const brightMat = starMat.clone();
  brightMat.size = 0.72;
  const bright = new THREE.Points(brightGeo, brightMat);
  bright.renderOrder = -9;
  group.add(bright);

  // ---- moon ----
  const moonMat = new THREE.SpriteMaterial({ map: moonTexture(), transparent: true, opacity: 0, depthWrite: false });
  const moon = new THREE.Sprite(moonMat);
  moon.position.set(-22, 34, -48);
  moon.scale.setScalar(6.2);
  moon.renderOrder = -8;
  group.add(moon);

  const moonGlowMat = new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, opacity: 0, depthWrite: false });
  const moonGlow = new THREE.Sprite(moonGlowMat);
  moonGlow.position.copy(moon.position);
  moonGlow.scale.setScalar(17);
  moonGlow.renderOrder = -9;
  group.add(moonGlow);

  // ---- clouds ----
  const cloudTex = cloudTexture();
  const clouds = [];
  const cloudDefs = [
    [-30, 24, -52, 34, 11], [8, 28, -55, 40, 12], [38, 22, -44, 30, 10],
    [-48, 20, -18, 28, 9], [50, 26, 6, 32, 11], [-12, 30, -58, 44, 13]
  ];
  cloudDefs.forEach(([x, y, z, sx, sy], i) => {
    const m = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0, depthWrite: false });
    const s = new THREE.Sprite(m);
    s.position.set(x, y, z);
    s.scale.set(sx, sy, 1);
    s.renderOrder = -7;
    s.userData.speed = 0.14 + (i % 3) * 0.07;
    s.userData.alphaScale = 0.55 + Math.random() * 0.45;
    clouds.push(s);
    group.add(s);
  });

  let starTarget = 0;
  let twinkleT = 0;

  function apply(env) {
    domeMat.uniforms.uTop.value.copy(env.skyTop);
    domeMat.uniforms.uHorizon.value.copy(env.skyHorizon);
    domeMat.uniforms.uBottom.value.copy(env.skyBottom);
    domeMat.uniforms.uSunDir.value.copy(env.keyPos).normalize();
    domeMat.uniforms.uSunColor.value.copy(env.keyColor);
    domeMat.uniforms.uSunGlow.value = env.sunGlow;
    starTarget = env.starAlpha;
    moonMat.opacity = env.moonAlpha;
    moonGlowMat.opacity = env.moonAlpha * 0.5;
    clouds.forEach((c) => {
      c.material.opacity = env.cloudAlpha * c.userData.alphaScale;
      c.material.color.copy(env.cloudTint);
    });
  }

  function update(dt, t) {
    twinkleT = t;
    starMat.opacity = starTarget * (0.82 + Math.sin(t * 1.7) * 0.08);
    brightMat.opacity = starTarget * (0.9 + Math.sin(t * 2.3 + 1.4) * 0.1);
    clouds.forEach((c) => {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 64) c.position.x = -64;
    });
  }

  return { group, apply, update };
}
