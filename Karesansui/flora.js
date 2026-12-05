// Seasonal flora: procedural cherry / maple / pine trees, moss mounds,
// and a falling-particle system (petals, leaves, snow).
import { canopyMap, mossMap } from "./materials.js";
import * as THREE from "../shared/vendor/three.module.js";

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const UP = new THREE.Vector3(0, 1, 0);

// Smaller overlapping crowns break up the silhouette beyond the garden wall.
export function buildThicket(crowns) {
  const rng = mulberry32(1895);
  const tuft = new THREE.IcosahedronGeometry(1, 2);
  const vertices = tuft.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const r = 1 + 0.08 * Math.sin(13 * x + 5 * y) * Math.cos(9 * z - 3 * y);
    vertices.setXYZ(i, r * x, r * y, r * z);
  }
  const foliage = new THREE.MeshStandardMaterial({ color: 0x94aa9d, map: canopyMap, roughness: 1 });
  const clumps = 15;
  const mesh = new THREE.InstancedMesh(tuft, foliage, crowns.length * clumps);
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  let index = 0;
  for (const [x, y, z, radius] of crowns) {
    for (let j = 0; j < clumps; j++) {
      const angle = j * 2.4 + rng() * 0.3;
      const dist = Math.sqrt(j / clumps);
      const size = radius * (0.35 + rng() * 0.23);
      pose.position.set(x + Math.cos(angle) * radius * dist * 0.74,
        y + radius * (0.48 - dist * dist * 0.56 + rng() * 0.13),
        z + Math.sin(angle) * radius * dist * 0.72);
      pose.scale.set(size * 1.15, size * 0.78, size);
      pose.rotation.y = rng() * 6.28;
      pose.updateMatrix();
      mesh.setMatrixAt(index, pose.matrix);
      mesh.setColorAt(index++, color.setHSL(0.22 + rng() * 0.06, 0.11, 0.69 + rng() * 0.17));
    }
  }
  mesh.receiveShadow = true;
  const grove = new THREE.Group();
  grove.add(mesh);
  const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.7, 1, 1, 8),
    new THREE.MeshStandardMaterial({ color: 0x514638, roughness: 1 }), crowns.length);
  crowns.forEach(([x, y, z, r], i) => {
    pose.position.set(x, y / 2, z);
    pose.rotation.set(0, 0, 0.045 * Math.sin(i * 3));
    pose.scale.set(r * 0.065, y + r * 0.35, r * 0.065);
    pose.updateMatrix();
    stems.setMatrixAt(i, pose.matrix);
  });
  grove.add(stems);
  return grove;
}

// The fold along the midrib catches light on the two halves of the leaf.
function leafBlade(width, length, maple = false) {
  const edge = maple
    ? [[0,-0.5],[0.20,-0.24],[0.43,-0.2],[0.26,-0.06],[0.51,0.2],[0.21,0.09],
       [0.24,0.43],[0.075,0.23],[0,0.56],[-0.075,0.23],[-0.24,0.43],[-0.21,0.09],
       [-0.51,0.2],[-0.26,-0.06],[-0.43,-0.2],[-0.20,-0.24]]
    : [[0,-0.5],[0.32,-0.3],[0.39,0],[0.25,0.23],[0,0.56],[-0.25,0.23],[-0.39,0],[-0.32,-0.3]];
  const vertices = [0, 0, width * 0.14];
  const indices = [];
  edge.forEach(([x, y], i) => {
    vertices.push(x * width, y * length, 0);
    indices.push(0, i + 1, (i + 1) % edge.length + 1);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function cherryFlower(size) {
  const flower = new THREE.Shape();
  for (let i = 0; i < 40; i++) {
    const angle = i * Math.PI / 20;
    const radius = size * (0.34 - 0.14 * Math.cos(5 * angle));
    const x = radius * Math.cos(angle), y = radius * Math.sin(angle);
    if (i === 0) flower.moveTo(x, y); else flower.lineTo(x, y);
  }
  flower.closePath();
  return new THREE.ShapeGeometry(flower);
}

// ---------- deciduous tree ----------
export function buildDeciduousTree(opts) {
  const {
    seed = 1,
    height = 2.9,
    lean = 0.14,
    barkColor = 0x5d4632,
    foliage = "cherry",
    leafCount = 650,
    leafSize = 0.13,
    spread = 1.0
  } = opts;

  const rng = mulberry32(seed);
  const group = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ color: barkColor, roughness: 0.93 });
  const clusters = [];

  function addSegment(origin, dir, len, rad, level) {
    const geo = new THREE.CylinderGeometry(Math.max(rad * 0.62, 0.012), rad, len, 7);
    const mesh = new THREE.Mesh(geo, barkMat);
    const d = dir.clone().normalize();
    mesh.quaternion.setFromUnitVectors(UP, d);
    mesh.position.copy(origin).addScaledVector(d, len / 2);
    mesh.castShadow = true;
    group.add(mesh);
    const end = origin.clone().addScaledVector(d, len);

    if (level >= 3 || rad < 0.03) {
      clusters.push({ center: end, r: (0.32 + rng() * 0.22) * spread });
      return;
    }
    const kids = level === 0 ? 3 : (rng() < 0.55 ? 2 : 3);
    for (let i = 0; i < kids; i += 1) {
      const axis = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
      const ndir = d.clone().applyAxisAngle(axis, 0.38 + rng() * 0.55);
      if (ndir.y < 0.08) ndir.y = 0.08 + rng() * 0.25;
      ndir.normalize();
      addSegment(end, ndir, len * (0.6 + rng() * 0.2), rad * 0.58, level + 1);
    }
  }

  const trunkDir = new THREE.Vector3(lean, 1, (rng() - 0.5) * 0.24).normalize();
  addSegment(new THREE.Vector3(0, 0, 0), trunkDir, height * 0.42, height * 0.052, 0);

  const leafGeo = leafBlade(leafSize, leafSize * 1.25, foliage === "maple");
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    side: THREE.DoubleSide
  });
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  leaves.userData.leafGeometry = leafGeo;
  if (foliage === "cherry") leaves.userData.flowerGeometry = cherryFlower(leafSize);
  leaves.castShadow = true;

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const canopyCenter = new THREE.Vector3();

  for (let i = 0; i < leafCount; i += 1) {
    const c = clusters[Math.floor(rng() * clusters.length)];
    const a = rng() * Math.PI * 2;
    const b = Math.acos(2 * rng() - 1);
    const rr = c.r * Math.cbrt(rng());
    p.set(
      c.center.x + Math.sin(b) * Math.cos(a) * rr,
      c.center.y + Math.cos(b) * rr * 0.78,
      c.center.z + Math.sin(b) * Math.sin(a) * rr
    );
    e.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    q.setFromEuler(e);
    const sc = 0.75 + rng() * 0.6;
    s.set(sc, sc, sc);
    m.compose(p, q, s);
    leaves.setMatrixAt(i, m);
    canopyCenter.add(p);
  }
  canopyCenter.divideScalar(leafCount);
  group.add(leaves);

  let canopyR = 0;
  clusters.forEach((c) => {
    canopyR = Math.max(canopyR, c.center.distanceTo(canopyCenter) + c.r);
  });

  return { group, leaves, canopy: { center: canopyCenter, r: canopyR } };
}

export function setLeafPalette(leaves, hexes, rngSeed = 7, flowering = false) {
  leaves.geometry = flowering && leaves.userData.flowerGeometry || leaves.userData.leafGeometry;
  const rng = mulberry32(rngSeed);
  const color = new THREE.Color();
  for (let i = 0; i < leaves.count; i += 1) {
    color.set(hexes[Math.floor(rng() * hexes.length)]);
    color.offsetHSL((rng() - 0.5) * 0.03, (rng() - 0.5) * 0.1, (rng() - 0.5) * 0.1);
    leaves.setColorAt(i, color);
  }
  leaves.instanceColor.needsUpdate = true;
}

// ---------- pine ----------
export function buildPine({ seed = 3, height = 2.5 } = {}) {
  const rng = mulberry32(seed);
  const group = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x6a4f35, roughness: 0.92 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0x2e5237, roughness: 0.96 });

  // S-curved trunk in 3 segments
  let origin = new THREE.Vector3(0, 0, 0);
  let dir = new THREE.Vector3(0.3, 1, 0.1).normalize();
  const padAnchors = [];
  for (let i = 0; i < 3; i += 1) {
    const len = height * (0.34 - i * 0.04);
    const rad = 0.085 - i * 0.024;
    const geo = new THREE.CylinderGeometry(rad * 0.7, rad, len, 8);
    const mesh = new THREE.Mesh(geo, barkMat);
    mesh.quaternion.setFromUnitVectors(UP, dir);
    mesh.position.copy(origin).addScaledVector(dir, len / 2);
    mesh.castShadow = true;
    group.add(mesh);
    origin = origin.clone().addScaledVector(dir, len);
    padAnchors.push(origin.clone());
    dir = new THREE.Vector3(dir.x * -0.55 + (rng() - 0.5) * 0.3, 1, dir.z * -0.4 + (rng() - 0.5) * 0.3).normalize();
  }

  // foliage pads
  const pads = [];
  const padDefs = [
    { a: padAnchors[0], dx: 0.55, dy: 0.1, dz: 0.15, r: 0.5 },
    { a: padAnchors[0], dx: -0.5, dy: 0.22, dz: -0.2, r: 0.44 },
    { a: padAnchors[1], dx: 0.35, dy: 0.16, dz: -0.3, r: 0.42 },
    { a: padAnchors[1], dx: -0.3, dy: 0.28, dz: 0.3, r: 0.38 },
    { a: padAnchors[2], dx: 0.05, dy: 0.18, dz: 0.0, r: 0.46 }
  ];
  padDefs.forEach((def, i) => {
    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.034, Math.hypot(def.dx, def.dz) + 0.2, 6),
      barkMat
    );
    const armDir = new THREE.Vector3(def.dx, def.dy * 0.6, def.dz).normalize();
    arm.quaternion.setFromUnitVectors(UP, armDir);
    arm.position.copy(def.a).addScaledVector(armDir, (Math.hypot(def.dx, def.dz) + 0.2) / 2);
    arm.castShadow = true;
    group.add(arm);

    const pad = new THREE.Mesh(new THREE.SphereGeometry(def.r, 14, 10), padMat.clone());
    pad.material.color.offsetHSL((rng() - 0.5) * 0.02, 0, (rng() - 0.5) * 0.06);
    pad.scale.set(1.25, 0.34, 1.1);
    pad.position.set(def.a.x + def.dx, def.a.y + def.dy, def.a.z + def.dz);
    pad.castShadow = true;
    pads.push(pad);
    group.add(pad);
  });

  return { group, pads };
}

// ---------- moss mound ----------
export function buildMossMound({ seed = 5, radius = 1.4 } = {}) {
  const rng = mulberry32(seed);
  const geo = new THREE.CircleGeometry(radius, 56);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const h = radius * 0.11 + 0.05;
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    const r = Math.hypot(v.x, v.z) / radius;
    const dome = Math.max(0, 1 - r * r);
    const wob = 1 + Math.sin(v.x * 7 + seed) * 0.18 + Math.cos(v.z * 9 - seed) * 0.14;
    pos.setY(i, dome * h * wob);
  }
  geo.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, map: mossMap, bumpMap: mossMap, bumpScale: 0.02, roughness: 1 });
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.castShadow = false;

  // sparse tufts
  const group = new THREE.Group();
  group.add(mesh);
  for (let i = 0; i < 12; i += 1) {
    const a = rng() * Math.PI * 2;
    const rr = Math.sqrt(rng()) * radius * 0.8;
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.07 + rng() * 0.07, 8, 6), material);
    tuft.position.set(Math.cos(a) * rr, h * 0.55, Math.sin(a) * rr);
    tuft.scale.set(1.3 + rng(), 0.4 + rng() * 0.25, 1 + rng() * 0.6);
    group.add(tuft);
  }

  return { group, material };
}

// ---------- falling particles ----------
const PARTICLE_MAX = 170;

export class FallingParticles {
  constructor(scene) {
    const geo = new THREE.PlaneGeometry(0.07, 0.07);
    this.mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      depthWrite: false
    });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, PARTICLE_MAX);
    this.mesh.renderOrder = 9;
    this.mesh.frustumCulled = false;
    this.items = [];
    this.active = 0;
    this.config = null;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._s = new THREE.Vector3();
    this._c = new THREE.Color();
    for (let i = 0; i < PARTICLE_MAX; i += 1) {
      this.items.push({
        pos: new THREE.Vector3(),
        phase: Math.random() * Math.PI * 2,
        spin: new THREE.Vector3(Math.random(), Math.random(), Math.random()),
        speed: 1,
        size: 1
      });
    }
    scene.add(this.mesh);
  }

  configure(config) {
    // config: null | { count, colors, size, fall, sway, region: {min, max} }
    this.config = config;
    this.active = config ? Math.min(config.count, PARTICLE_MAX) : 0;
    this.mesh.visible = !!config;
    if (!config) return;
    for (let i = 0; i < this.active; i += 1) {
      this._respawn(this.items[i], true);
      this._c.set(config.colors[i % config.colors.length]);
      this._c.offsetHSL((Math.random() - 0.5) * 0.02, 0, (Math.random() - 0.5) * 0.1);
      this.mesh.setColorAt(i, this._c);
    }
    // park unused instances
    this._s.set(0, 0, 0);
    this._m.compose(new THREE.Vector3(0, -50, 0), this._q, this._s);
    for (let i = this.active; i < PARTICLE_MAX; i += 1) {
      this.mesh.setMatrixAt(i, this._m);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  _respawn(item, randomY) {
    const r = this.config.region;
    item.pos.set(
      r.min.x + Math.random() * (r.max.x - r.min.x),
      randomY
        ? r.min.y + Math.random() * (r.max.y - r.min.y)
        : r.max.y,
      r.min.z + Math.random() * (r.max.z - r.min.z)
    );
    item.speed = 0.7 + Math.random() * 0.6;
    item.size = 0.7 + Math.random() * 0.7;
  }

  update(dt, t) {
    if (!this.config || !this.active) return;
    const cfg = this.config;
    for (let i = 0; i < this.active; i += 1) {
      const it = this.items[i];
      it.pos.y -= cfg.fall * it.speed * dt;
      it.pos.x += Math.sin(t * 1.4 + it.phase) * cfg.sway * dt;
      it.pos.z += Math.cos(t * 1.1 + it.phase * 1.7) * cfg.sway * 0.6 * dt;
      if (it.pos.y < 0.04) this._respawn(it, false);
      this._e.set(t * it.spin.x * 3, t * it.spin.y * 3, t * it.spin.z * 2);
      this._q.setFromEuler(this._e);
      const sz = cfg.size * it.size;
      this._s.set(sz, sz, sz);
      this._m.compose(it.pos, this._q, this._s);
      this.mesh.setMatrixAt(i, this._m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------- bamboo grove (instanced, used as backdrop) ----------
export function buildBambooGrove({ seed = 21, count = 46, width = 14, depth = 2.6 } = {}) {
  const rng = mulberry32(seed);
  const group = new THREE.Group();

  const stalkGeo = new THREE.CylinderGeometry(1, 1, 1, 7);
  stalkGeo.translate(0, 0.5, 0);
  const stalkMat = new THREE.MeshStandardMaterial({ color: 0x7c9a55, roughness: 0.72 });
  const stalks = new THREE.InstancedMesh(stalkGeo, stalkMat, count);
  stalks.castShadow = true;

  const ringGeo = new THREE.CylinderGeometry(1, 1, 1, 7);
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x55703c, roughness: 0.8 });
  const ringsPer = 7;
  const rings = new THREE.InstancedMesh(ringGeo, ringMat, count * ringsPer);

  const leafGeo = leafBlade(0.085, 0.46);
  leafGeo.rotateZ(-Math.PI / 2);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x5d7f42, roughness: 0.9, side: THREE.DoubleSide });
  const leavesPer = 26;
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, count * leavesPer);

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const c = new THREE.Color();

  let ringI = 0;
  let leafI = 0;
  for (let i = 0; i < count; i += 1) {
    const x = (rng() - 0.5) * width;
    const z = (rng() - 0.5) * depth;
    const h = 4.2 + rng() * 2.2;
    const r = 0.038 + rng() * 0.03;
    const leanX = (rng() - 0.5) * 0.09;
    const leanZ = (rng() - 0.5) * 0.07;

    e.set(leanZ, rng() * Math.PI, leanX);
    q.setFromEuler(e);
    p.set(x, 0, z);
    s.set(r, h, r);
    m.compose(p, q, s);
    stalks.setMatrixAt(i, m);
    c.set(0x7c9a55).offsetHSL((rng() - 0.5) * 0.03, (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.1);
    stalks.setColorAt(i, c);

    // node rings along the stalk
    for (let k = 0; k < ringsPer; k += 1) {
      const hy = (k + 0.6) * (h / (ringsPer + 0.5));
      p.set(x + leanX * hy * 0.8, hy, z + leanZ * hy * 0.8);
      s.set(r * 1.12, 0.022, r * 1.12);
      e.set(leanZ, 0, leanX);
      q.setFromEuler(e);
      m.compose(p, q, s);
      rings.setMatrixAt(ringI, m);
      ringI += 1;
    }

    // leaves near the top
    for (let k = 0; k < leavesPer; k += 1) {
      const hy = h * (0.55 + rng() * 0.45);
      const a = rng() * Math.PI * 2;
      const rr = 0.12 + rng() * 0.55;
      p.set(
        x + leanX * hy * 0.8 + Math.cos(a) * rr,
        hy,
        z + leanZ * hy * 0.8 + Math.sin(a) * rr
      );
      e.set((rng() - 0.5) * 1.1, rng() * Math.PI * 2, -0.5 - rng() * 0.7);
      q.setFromEuler(e);
      const sc = 0.75 + rng() * 0.65;
      s.set(sc, sc, sc);
      m.compose(p, q, s);
      leaves.setMatrixAt(leafI, m);
      c.set(0x5d7f42).offsetHSL((rng() - 0.5) * 0.04, (rng() - 0.5) * 0.1, (rng() - 0.5) * 0.12);
      leaves.setColorAt(leafI, c);
      leafI += 1;
    }
  }
  stalks.instanceMatrix.needsUpdate = true;
  rings.instanceMatrix.needsUpdate = true;
  leaves.instanceMatrix.needsUpdate = true;

  group.add(stalks, rings, leaves);
  return { group, leaves };
}

// ---------- season palettes ----------
export const SEASON_FLORA = {
  spring: {
    cherry: ["#f2b3c5", "#eea4ba", "#f8ccd8", "#f3bccb"],
    maple: ["#7da356", "#8fb164", "#6d934b"],
    moss: "#e0f0c2",
    deciduousVisible: true
  },
  summer: {
    cherry: ["#4a7042", "#557e4b", "#3f6339"],
    maple: ["#3e6638", "#48733f", "#35592f"],
    moss: "#c7d5ac",
    deciduousVisible: true
  },
  autumn: {
    cherry: ["#d08a3e", "#c97a31", "#dd9c4d"],
    maple: ["#c2422c", "#a93226", "#d95f31", "#b53a28"],
    moss: "#dac69b",
    deciduousVisible: true
  },
  winter: {
    cherry: ["#ffffff"],
    maple: ["#ffffff"],
    moss: "#bfcac4",
    deciduousVisible: false
  }
};
