// Waterfall corner: rock cliff, two layered falling-water shader sheets,
// pond, foam, mist sprites. Freezes over in winter.
import * as THREE from "../shared/vendor/three.module.js";

import { stoneMap } from "./materials.js";

const NOISE_GLSL = `
  float wfHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float wfNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(wfHash(i), wfHash(i + vec2(1.0, 0.0)), f.x),
      mix(wfHash(i + vec2(0.0, 1.0)), wfHash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
`;

function fallMaterial(speed, alpha) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uFlow: { value: 1 },
      uSpeed: { value: speed },
      uAlpha: { value: alpha },
      uTint: { value: new THREE.Color(1, 1, 1) }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uFlow;
      uniform float uSpeed;
      uniform float uAlpha;
      uniform vec3 uTint;
      ${NOISE_GLSL}
      void main() {
        float t = uTime * uSpeed * uFlow;
        float n1 = wfNoise(vec2(vUv.x * 16.0, vUv.y * 3.5 - t * 2.4));
        float n2 = wfNoise(vec2(vUv.x * 6.0 + 4.7, vUv.y * 1.6 - t * 1.4));
        float n3 = wfNoise(vec2(vUv.x * 30.0, vUv.y * 8.0 - t * 3.2));
        float streak = smoothstep(0.34, 0.86, n1 * 0.52 + n2 * 0.42 + n3 * 0.2);
        float edge = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        float head = smoothstep(1.0, 0.9, vUv.y);
        float accel = 0.75 + (1.0 - vUv.y) * 0.45; // water thins/brightens as it falls
        float a = streak * edge * head * uAlpha * accel;
        vec3 col = mix(vec3(0.72, 0.82, 0.86), vec3(1.0), streak) * uTint;
        gl_FragColor = vec4(col, a);
      }
    `
  });
}

function foamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uFlow: { value: 1 },
      uTint: { value: new THREE.Color(1, 1, 1) }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uFlow;
      uniform vec3 uTint;
      ${NOISE_GLSL}
      void main() {
        vec2 c = vUv - 0.5;
        float r = length(c) * 2.0;
        float t = uTime * uFlow;
        float n = wfNoise(vUv * 9.0 + vec2(t * 0.7, -t * 0.5));
        float bubbles = smoothstep(0.45, 0.95, n);
        float fade = smoothstep(1.0, 0.25, r);
        float a = (0.35 + bubbles * 0.55) * fade * 0.75;
        gl_FragColor = vec4(uTint, a);
      }
    `
  });
}

function rockMaterial(hex) {
  return new THREE.MeshStandardMaterial({ color: new THREE.Color(hex).lerp(new THREE.Color(0xffffff), 0.35), map: stoneMap, bumpMap: stoneMap, bumpScale: 0.025, roughness: 0.94 });
}

function cliffRock(x, y, z, sx, sy, sz, ry, mat, detail = 4) {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    const n = 1
      + (Math.sin(v.x * 4.1 + v.y * 2.7) + Math.cos(v.z * 3.3 - v.x * 2.4)) * 0.06
      + Math.sin(v.x * 10.7 - v.y * 8.9 + v.z * 7.3) * 0.018;
    v.multiplyScalar(n);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat.clone());
  mesh.material.color.offsetHSL((Math.random() - 0.5) * 0.02, 0, (Math.random() - 0.5) * 0.05);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.rotation.y = ry;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function mistTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, "rgba(255,255,255,0.55)");
  grad.addColorStop(0.55, "rgba(255,255,255,0.18)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWaterfall() {
  const group = new THREE.Group();
  group.name = "Waterfall corner";

  const FX = -4.55; // fall center x
  const FZ = -3.0;  // fall face z

  // ---- cliff rocks ----
  const dark = rockMaterial(0x585b56);
  const grey = rockMaterial(0x6c6e68);
  group.add(
    cliffRock(FX, 1.05, FZ - 0.85, 1.15, 1.5, 0.95, 0.3, dark),   // back tower
    cliffRock(FX - 0.05, 2.0, FZ - 0.7, 0.8, 0.62, 0.7, 1.1, grey), // crown
    cliffRock(FX - 1.05, 0.85, FZ - 0.35, 0.85, 1.25, 0.8, 0.7, grey), // left flank
    cliffRock(FX + 0.95, 0.7, FZ - 0.4, 0.78, 1.0, 0.74, -0.5, dark),  // right flank
    cliffRock(FX - 1.7, 0.32, FZ + 0.45, 0.62, 0.5, 0.58, 1.9, dark),
    cliffRock(FX + 1.6, 0.28, FZ + 0.35, 0.58, 0.44, 0.55, -1.2, grey),
    cliffRock(FX - 0.6, 0.18, FZ + 0.55, 0.4, 0.3, 0.36, 0.4, grey),
    cliffRock(FX + 0.55, 0.16, FZ + 0.6, 0.36, 0.26, 0.34, 2.2, dark)
  );

  // wet slate behind the falling water
  const slate = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 2.0, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x2e3134, roughness: 0.4, metalness: 0.08 })
  );
  slate.position.set(FX, 1.05, FZ - 0.12);
  slate.receiveShadow = true;
  group.add(slate);

  // ---- falling water (two layered sheets) ----
  const sheetA = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 2.05), fallMaterial(1.0, 0.92));
  sheetA.position.set(FX, 1.06, FZ - 0.02);
  sheetA.rotation.x = -0.035;
  sheetA.renderOrder = 4;
  const sheetB = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 2.05), fallMaterial(0.62, 0.45));
  sheetB.position.set(FX, 1.04, FZ + 0.05);
  sheetB.rotation.x = -0.05;
  sheetB.renderOrder = 5;
  group.add(sheetA, sheetB);

  // ---- pond ----
  const pondShape = new THREE.Shape();
  const pts = 40;
  for (let i = 0; i <= pts; i += 1) {
    const a = (i / pts) * Math.PI * 2;
    const wob = 1 + Math.sin(a * 3.0) * 0.09 + Math.cos(a * 5.0) * 0.05;
    const px = Math.cos(a) * 1.45 * wob;
    const py = Math.sin(a) * 1.1 * wob;
    if (i === 0) pondShape.moveTo(px, py);
    else pondShape.lineTo(px, py);
  }
  pondShape.closePath();

  const pondGeo = new THREE.ShapeGeometry(pondShape, 24);
  pondGeo.rotateX(-Math.PI / 2);

  const soil = new THREE.Mesh(
    pondGeo.clone(),
    new THREE.MeshStandardMaterial({ color: 0x3c382f, roughness: 1 })
  );
  soil.scale.set(1.16, 1, 1.16);
  soil.position.set(FX + 0.1, 0.065, FZ + 1.05);
  soil.receiveShadow = true;
  group.add(soil);

  const pondMat = new THREE.MeshPhysicalMaterial({
    color: 0x3f6e76,
    roughness: 0.08,
    metalness: 0,
    transparent: true,
    opacity: 0.88,
    clearcoat: 1,
    clearcoatRoughness: 0.08
  });
  const pond = new THREE.Mesh(pondGeo, pondMat);
  pond.position.set(FX + 0.1, 0.1, FZ + 1.05);
  pond.renderOrder = 2;
  group.add(pond);

  // foam where the fall lands
  const foam = new THREE.Mesh(new THREE.CircleGeometry(0.52, 32), foamMaterial());
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(FX, 0.115, FZ + 0.55);
  foam.renderOrder = 6;
  group.add(foam);

  // pebbles around the pond rim
  const pebbleMat = rockMaterial(0x53554f);
  for (let i = 0; i < 26; i += 1) {
    const a = (i / 26) * Math.PI * 2 + Math.sin(i * 2.3) * 0.1;
    const wob = 1 + Math.sin(a * 3.0) * 0.09 + Math.cos(a * 5.0) * 0.05;
    const px = FX + 0.1 + Math.cos(a) * 1.52 * wob;
    const pz = FZ + 1.05 + Math.sin(a) * 1.18 * wob;
    const s = 0.1 + Math.random() * 0.12;
    const pebble = cliffRock(px, 0.07, pz, s * 1.5, s, s * 1.2, Math.random() * Math.PI, pebbleMat, 2);
    group.add(pebble);
  }

  // ---- mist sprites ----
  const mistTex = mistTexture();
  const mists = [];
  for (let i = 0; i < 6; i += 1) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: mistTex,
      transparent: true,
      opacity: 0,
      depthWrite: false
    }));
    sprite.position.set(FX + (Math.random() - 0.5) * 0.7, 0.3, FZ + 0.45 + Math.random() * 0.3);
    sprite.scale.setScalar(0.6 + Math.random() * 0.5);
    sprite.renderOrder = 8;
    sprite.userData.phase = Math.random() * Math.PI * 2;
    sprite.userData.baseX = sprite.position.x;
    mists.push(sprite);
    group.add(sprite);
  }

  const animated = [sheetA.material, sheetB.material, foam.material];
  let frozen = false;

  function update(t) {
    animated.forEach((m) => {
      m.uniforms.uTime.value = t;
    });
    const flow = frozen ? 0.08 : 1;
    mists.forEach((s, i) => {
      const cycle = (t * (0.32 + i * 0.05) + s.userData.phase) % 1.6;
      const k = cycle / 1.6;
      s.position.y = 0.22 + k * 1.0;
      s.position.x = s.userData.baseX + Math.sin(t * 0.8 + i) * 0.08;
      s.material.opacity = (frozen ? 0.05 : 0.34) * Math.sin(k * Math.PI) * flow;
    });
  }

  function setWinter(on) {
    frozen = on;
    const tint = on ? new THREE.Color(0.82, 0.9, 1.0) : new THREE.Color(1, 1, 1);
    animated.forEach((m) => {
      m.uniforms.uFlow.value = on ? 0.07 : 1;
      m.uniforms.uTint.value.copy(tint);
    });
    pondMat.color.set(on ? 0x9fb9bd : 0x3f6e76);
    pondMat.roughness = on ? 0.32 : 0.08;
    pondMat.opacity = on ? 0.96 : 0.88;
  }

  // world-space features for sand ripple rings
  const sandFeatures = [
    { x: FX + 0.1, z: FZ + 1.05, r: 1.85 }
  ];

  return { group, update, setWinter, sandFeatures };
}
