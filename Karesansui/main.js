// Karesansui — realistic dry-landscape garden.
// Rakeable gravel, waterfall corner, seasonal trees, day/night light.
import * as THREE from "./vendor/three.module.js";
import { OrbitControls } from "./vendor/OrbitControls.module.js";
import { createSand, FIELD } from "./sand.js";
import { createWaterfall } from "./waterfall.js";
import {
  buildDeciduousTree, buildPine, buildMossMound,
  setLeafPalette, FallingParticles, SEASON_FLORA
} from "./flora.js";

const viewport = document.querySelector("#viewport");
const ambience = document.querySelector("#ambience");
const toast = document.querySelector("#toast");
const hint = document.querySelector("#hint");

const SETTINGS_KEY = "karesansui-real";
const SAND_KEY = "karesansui-real-sand";

const state = { season: "summer", time: "morning", tool: "rake", raking: false, saveTimer: 0 };

// ---------- renderer / scene ----------
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf2dcc0, 15, 34);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 90);
camera.position.set(4.6, 5.6, 10.8);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
viewport.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.enablePan = false;
controls.minDistance = 5.2;
controls.maxDistance = 17;
controls.minPolarAngle = 0.42;
controls.maxPolarAngle = 1.32;
controls.target.set(0, 0.5, -0.4);
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };

// ---------- lights ----------
const hemiLight = new THREE.HemisphereLight(0xffefd5, 0x4d4234, 1.45);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xffdfad, 4.0);
keyLight.position.set(-6.5, 10.5, 6.5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.left = -11;
keyLight.shadow.camera.right = 11;
keyLight.shadow.camera.top = 11;
keyLight.shadow.camera.bottom = -11;
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 32;
keyLight.shadow.bias = -0.0004;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0xbfd7ff, 0.8);
rimLight.position.set(8, 5, -7);
scene.add(rimLight);

// ---------- gravel field ----------
const sand = createSand();
scene.add(sand.mesh);

// dark stone border frame
const frameMat = new THREE.MeshStandardMaterial({ color: 0x46413a, roughness: 0.85 });
const frameH = 0.16;
[
  [0, -FIELD.d / 2 - 0.11, FIELD.w + 0.5, 0.24],
  [0, FIELD.d / 2 + 0.11, FIELD.w + 0.5, 0.24]
].forEach(([x, z, len, w]) => {
  const bar = new THREE.Mesh(new THREE.BoxGeometry(len, frameH, w), frameMat);
  bar.position.set(x, frameH / 2 - 0.02, z);
  bar.castShadow = true;
  bar.receiveShadow = true;
  scene.add(bar);
});
[
  [-FIELD.w / 2 - 0.11, 0],
  [FIELD.w / 2 + 0.11, 0]
].forEach(([x, z]) => {
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.24, frameH, FIELD.d + 0.5), frameMat);
  bar.position.set(x, frameH / 2 - 0.02, z);
  bar.castShadow = true;
  bar.receiveShadow = true;
  scene.add(bar);
});

// ---------- walls (earthen, tiled cap) ----------
const plasterMat = new THREE.MeshStandardMaterial({ color: 0xd9cfb8, roughness: 0.96 });
const tileMat = new THREE.MeshStandardMaterial({ color: 0x3c4146, roughness: 0.6 });
const woodMat = new THREE.MeshStandardMaterial({ color: 0x4f3a28, roughness: 0.88 });

function buildWall(length) {
  const wall = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(length, 1.42, 0.3), plasterMat);
  body.position.y = 0.78;
  body.castShadow = true;
  body.receiveShadow = true;
  wall.add(body);
  const base = new THREE.Mesh(new THREE.BoxGeometry(length, 0.18, 0.4), woodMat);
  base.position.y = 0.09;
  wall.add(base);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(length + 0.3, 0.12, 0.56), tileMat);
  cap.position.y = 1.55;
  cap.castShadow = true;
  wall.add(cap);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(length + 0.34, 0.07, 0.16), tileMat);
  ridge.position.y = 1.64;
  wall.add(ridge);
  for (let x = -length / 2 + 1.4; x < length / 2; x += 2.8) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.42, 0.36), woodMat);
    post.position.set(x, 0.78, 0);
    wall.add(post);
  }
  return wall;
}

const backWall = buildWall(15.8);
backWall.position.set(0, 0, -5.05);
scene.add(backWall);

const leftWall = buildWall(10.6);
leftWall.rotation.y = Math.PI / 2;
leftWall.position.set(-7.55, 0, 0.1);
scene.add(leftWall);

// ---------- veranda (viewing deck, front edge) ----------
const veranda = new THREE.Group();
const deckBase = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.5, 1.9), new THREE.MeshStandardMaterial({ color: 0x3a2c1e, roughness: 0.9 }));
deckBase.position.set(0, 0.05, 5.62);
veranda.add(deckBase);
for (let i = 0; i < 14; i += 1) {
  const tone = 0.78 + (i % 3) * 0.09;
  const plank = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.05, 1.78),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(0x8a6844).multiplyScalar(tone), roughness: 0.82 })
  );
  plank.position.set(-7.15 + i * 1.1, 0.325, 5.62);
  plank.receiveShadow = true;
  veranda.add(plank);
}
scene.add(veranda);

// ---------- backdrop: forest blobs + hedge ----------
const forestMat = new THREE.MeshStandardMaterial({ color: 0x4a6b3c, roughness: 1 });
[
  [-5.5, 1.9, -7.2, 2.6], [-1.5, 2.3, -7.8, 3.1], [2.8, 1.7, -7.0, 2.4],
  [6.4, 2.1, -7.6, 2.8], [-8.8, 1.8, -3.5, 2.5], [-8.4, 2.2, 1.5, 2.9]
].forEach(([x, y, z, s], i) => {
  const blob = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), forestMat.clone());
  blob.material.color.offsetHSL((i % 3 - 1) * 0.015, 0, (i % 2 ? 0.03 : -0.04));
  blob.position.set(x, y, z);
  blob.scale.set(s, s * 0.72, s * 0.9);
  scene.add(blob);
});
const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x32502f, roughness: 1 });
for (let z = -3.6; z <= 4.2; z += 1.55) {
  const bush = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), hedgeMat.clone());
  bush.material.color.offsetHSL(0, 0, (Math.sin(z * 7.3) * 0.04));
  bush.position.set(7.95, 0.55, z);
  bush.scale.set(0.95, 0.8, 0.98);
  bush.castShadow = true;
  scene.add(bush);
}

// ---------- rocks ----------
const snowGroup = new THREE.Group();
snowGroup.visible = false;
scene.add(snowGroup);
const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.9 });

function createRock(seed, sx, sy, sz, x, z, ry) {
  const geo = new THREE.IcosahedronGeometry(1, 4);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    const n = 1
      + Math.sin(v.x * 3.1 + seed) * 0.07
      + Math.cos(v.y * 4.2 - seed * 1.7) * 0.06
      + Math.sin(v.z * 5.1 + seed * 0.6) * 0.04
      + Math.sin(v.x * 11.3 - v.z * 9.1 + seed) * 0.016
      + Math.cos(v.y * 13.7 + v.x * 8.3 - seed) * 0.012;
    v.multiplyScalar(n);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0x6e6f68, roughness: 0.93 });
  mat.color.offsetHSL((Math.sin(seed * 3.1) * 0.5) * 0.03, 0, Math.cos(seed * 2.3) * 0.05);
  const rock = new THREE.Mesh(geo, mat);
  rock.scale.set(sx, sy, sz);
  rock.position.set(x, sy * 0.62, z);
  rock.rotation.y = ry;
  rock.castShadow = true;
  rock.receiveShadow = true;
  scene.add(rock);

  const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), snowMat);
  cap.scale.set(sx * 0.82, sy * 0.3, sz * 0.82);
  cap.position.set(x, sy * 0.62 + sy * 0.82, z);
  cap.rotation.y = ry;
  snowGroup.add(cap);
  return rock;
}

// stone triad on moss island
createRock(11, 0.6, 1.3, 0.52, 2.55, -1.15, 0.4);
createRock(23, 0.56, 0.55, 0.5, 1.6, -0.6, 1.8);
createRock(37, 0.72, 0.32, 0.6, 2.95, -0.3, -0.7);
// pair, front-left, directly on the sand
createRock(51, 0.5, 0.46, 0.44, -2.85, 1.85, 0.9);
createRock(67, 0.32, 0.24, 0.3, -2.25, 2.2, 2.1);

// ---------- moss islands ----------
const mossMats = [];
function placeMoss(seed, radius, x, z) {
  const moss = buildMossMound({ seed, radius });
  moss.group.position.set(x, 0.045, z);
  scene.add(moss.group);
  mossMats.push(moss.material);
  return moss;
}
placeMoss(5, 1.65, 2.3, -0.85);   // under triad
placeMoss(9, 1.3, -1.7, -3.35);   // under cherry
placeMoss(13, 1.5, 5.2, -2.65);   // under maple
placeMoss(17, 1.0, -5.9, 0.75);   // under pine

// ---------- trees ----------
const cherry = buildDeciduousTree({ seed: 101, height: 3.0, lean: 0.2, barkColor: 0x5a4434, leafCount: 950, leafSize: 0.1, spread: 1.05 });
cherry.group.position.set(-1.7, 0.16, -3.35);
cherry.group.rotation.y = 0.7;
scene.add(cherry.group);

const maple = buildDeciduousTree({ seed: 202, height: 2.7, lean: -0.24, barkColor: 0x46362a, leafCount: 1050, leafSize: 0.108, spread: 1.2 });
maple.group.position.set(5.2, 0.18, -2.65);
maple.group.rotation.y = -0.4;
scene.add(maple.group);

const pine = buildPine({ seed: 303, height: 2.4 });
pine.group.position.set(-5.9, 0.12, 0.75);
pine.group.rotation.y = 1.9;
scene.add(pine.group);

// snow pads above pine foliage
pine.pads.forEach((pad) => {
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), snowMat);
  const wp = pad.getWorldPosition(new THREE.Vector3());
  cap.scale.set(pad.scale.x * pad.geometry.parameters.radius * 0.92, 0.07, pad.scale.z * pad.geometry.parameters.radius * 0.88);
  cap.position.set(wp.x, wp.y + pad.scale.y * pad.geometry.parameters.radius * 0.7, wp.z);
  snowGroup.add(cap);
});

// ---------- stone lantern ----------
const lanternLights = [];
function createLantern(x, z, scale) {
  const group = new THREE.Group();
  group.position.set(x, 0.02, z);
  group.scale.setScalar(scale);
  const granite = new THREE.MeshStandardMaterial({ color: 0x797a72, roughness: 0.9 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.16, 8), granite);
  base.position.y = 0.08;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.6, 10), granite.clone());
  post.position.y = 0.46;
  const shelf = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.18, 0.1, 8), granite.clone());
  shelf.position.y = 0.81;
  const house = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.4), granite.clone());
  house.position.y = 1.01;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.46, 0.24, 4), granite.clone());
  cap.position.y = 1.28;
  cap.rotation.y = Math.PI / 4;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), granite.clone());
  finial.position.y = 1.44;
  group.add(base, post, shelf, house, cap, finial);
  group.children.forEach((m) => { m.castShadow = true; m.receiveShadow = true; });

  const glow = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.18, 0.28),
    new THREE.MeshBasicMaterial({ color: 0xffc36f, transparent: true, opacity: 0.16 })
  );
  glow.position.y = 1.01;
  group.add(glow);
  const light = new THREE.PointLight(0xffb66d, 0, 3.4, 2);
  light.position.y = 1.05;
  lanternLights.push(light);
  group.add(light);

  const capSnow = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), snowMat);
  capSnow.scale.set(0.42 * scale, 0.07 * scale, 0.42 * scale);
  capSnow.position.set(x, 0.02 + 1.4 * scale, z);
  snowGroup.add(capSnow);
  scene.add(group);
}
createLantern(-3.15, -3.7, 0.95);

// ---------- waterfall ----------
const waterfall = createWaterfall();
scene.add(waterfall.group);

// ---------- particles ----------
const particles = new FallingParticles(scene);
scene.updateMatrixWorld(true);

const cherryCanopy = cherry.group.localToWorld(cherry.canopy.center.clone());
const mapleCanopy = maple.group.localToWorld(maple.canopy.center.clone());

function particleConfig(season) {
  if (season === "spring") {
    const r = cherry.canopy.r + 0.5;
    return {
      count: 80, colors: ["#f4bcca", "#f0aabd", "#fad2dc"], size: 0.85, fall: 0.3, sway: 0.3,
      region: {
        min: new THREE.Vector3(cherryCanopy.x - r, 0.6, cherryCanopy.z - r),
        max: new THREE.Vector3(cherryCanopy.x + r, cherryCanopy.y + cherry.canopy.r, cherryCanopy.z + r)
      }
    };
  }
  if (season === "autumn") {
    const r = maple.canopy.r + 0.5;
    return {
      count: 60, colors: ["#c2422c", "#d95f31", "#a93226", "#dd8a3e"], size: 1.25, fall: 0.5, sway: 0.35,
      region: {
        min: new THREE.Vector3(mapleCanopy.x - r, 0.6, mapleCanopy.z - r),
        max: new THREE.Vector3(mapleCanopy.x + r, mapleCanopy.y + maple.canopy.r, mapleCanopy.z + r)
      }
    };
  }
  if (season === "winter") {
    return {
      count: 170, colors: ["#ffffff", "#f2f6fa"], size: 0.6, fall: 0.55, sway: 0.14,
      region: {
        min: new THREE.Vector3(-7.6, 3.2, -5.2),
        max: new THREE.Vector3(7.6, 6.0, 5.2)
      }
    };
  }
  return null;
}

// ---------- sand pattern features ----------
const sandFeatures = [
  ...waterfall.sandFeatures,
  { x: 2.3, z: -0.85, r: 1.7 },
  { x: -1.7, z: -3.35, r: 1.35 },
  { x: 5.2, z: -2.65, r: 1.55 },
  { x: -5.9, z: 0.75, r: 1.05 },
  { x: -2.65, z: 1.95, r: 0.95 },
  { x: -3.15, z: -3.7, r: 0.55 }
];

// ---------- seasons ----------
const SEASONS = {
  spring: { sand: "#efe7d2", fogTint: 1 },
  summer: { sand: "#ece5d3", fogTint: 1 },
  autumn: { sand: "#e9dcc2", fogTint: 1 },
  winter: { sand: "#f3f2ec", fogTint: 1 }
};

function applySeason(season, silent) {
  state.season = season;
  const flora = SEASON_FLORA[season];
  setLeafPalette(cherry.leaves, flora.cherry, 11);
  setLeafPalette(maple.leaves, flora.maple, 23);
  cherry.leaves.visible = flora.deciduousVisible;
  maple.leaves.visible = flora.deciduousVisible;
  mossMats.forEach((m, i) => {
    m.color.set(flora.moss);
    m.color.offsetHSL((i % 3 - 1) * 0.012, 0, (i % 2 ? 0.02 : -0.025));
  });
  sand.setTone(SEASONS[season].sand);
  waterfall.setWinter(season === "winter");
  snowGroup.visible = season === "winter";
  particles.configure(particleConfig(season));
  setActive("[data-season]", season);
  saveSettings();
  if (!silent) showToast({
    spring: "春 — 櫻花綻放", summer: "夏 — 綠蔭深深", autumn: "秋 — 楓紅落葉", winter: "冬 — 雪落無聲"
  }[season]);
}

// ---------- time of day ----------
const TIMES = {
  morning: {
    key: 4.0, keyColor: 0xffdfad, hemi: 1.45, rim: 0.8, exposure: 1.04,
    fog: 0xf2dcc0, top: "#f6dcc2", bottom: "#cda87b", lantern: 0,
    overlay: "radial-gradient(circle at 48% 42%, rgba(255,255,255,0), rgba(18,12,8,0.16) 72%), linear-gradient(180deg, rgba(255,246,228,0.16), rgba(78,48,24,0.18))"
  },
  evening: {
    key: 3.2, keyColor: 0xffa468, hemi: 1.0, rim: 0.5, exposure: 1.0,
    fog: 0xe2b183, top: "#e9ad79", bottom: "#6d4935", lantern: 0.8,
    overlay: "radial-gradient(circle at 44% 42%, rgba(255,196,132,0.02), rgba(40,18,10,0.27) 74%), linear-gradient(180deg, rgba(255,177,105,0.18), rgba(45,22,14,0.32))"
  },
  night: {
    key: 0.9, keyColor: 0xaec3ff, hemi: 0.5, rim: 1.1, exposure: 0.85,
    fog: 0x3c4660, top: "#59657d", bottom: "#171a23", lantern: 1.8,
    overlay: "radial-gradient(circle at 52% 46%, rgba(180,205,255,0.02), rgba(3,5,12,0.44) 76%), linear-gradient(180deg, rgba(56,68,96,0.22), rgba(4,6,11,0.48))"
  }
};

function applyTime(time, silent) {
  state.time = time;
  const t = TIMES[time];
  keyLight.intensity = t.key;
  keyLight.color.set(t.keyColor);
  hemiLight.intensity = t.hemi;
  rimLight.intensity = t.rim;
  renderer.toneMappingExposure = t.exposure;
  scene.fog.color.set(t.fog);
  viewport.style.setProperty("--sky-top", t.top);
  viewport.style.setProperty("--sky-bottom", t.bottom);
  ambience.style.background = t.overlay;
  lanternLights.forEach((l) => { l.intensity = t.lantern; });
  setActive("[data-time]", time);
  saveSettings();
  if (!silent) showToast({ morning: "朝", evening: "夕暮", night: "夜" }[time]);
}

// ---------- raking interaction ----------
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPoint = new THREE.Vector3();

function pointerToGround(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, camera);
  if (!raycaster.ray.intersectPlane(groundPlane, hitPoint)) return null;
  return hitPoint;
}

function insideField(p) {
  return Math.abs(p.x) < FIELD.w / 2 - 0.1 && Math.abs(p.z) < FIELD.d / 2 - 0.1;
}

renderer.domElement.addEventListener("pointerdown", (event) => {
  if (state.tool !== "rake" || event.button !== 0) return;
  const p = pointerToGround(event);
  if (!p || !insideField(p)) return;
  state.raking = true;
  controls.enabled = false;
  sand.begin(p);
  renderer.domElement.setPointerCapture(event.pointerId);
  renderer.domElement.classList.add("raking");
});

renderer.domElement.addEventListener("pointermove", (event) => {
  if (!state.raking) return;
  const p = pointerToGround(event);
  if (!p) return;
  p.x = Math.max(-FIELD.w / 2 + 0.05, Math.min(FIELD.w / 2 - 0.05, p.x));
  p.z = Math.max(-FIELD.d / 2 + 0.05, Math.min(FIELD.d / 2 - 0.05, p.z));
  sand.move(p);
});

function endRake(event) {
  if (!state.raking) return;
  state.raking = false;
  controls.enabled = true;
  sand.end();
  renderer.domElement.classList.remove("raking");
  if (event && renderer.domElement.hasPointerCapture(event.pointerId)) {
    renderer.domElement.releasePointerCapture(event.pointerId);
  }
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(() => sand.save(SAND_KEY), 700);
}
renderer.domElement.addEventListener("pointerup", endRake);
renderer.domElement.addEventListener("pointercancel", endRake);

// ---------- UI ----------
function setActive(selector, value) {
  document.querySelectorAll(selector).forEach((button) => {
    button.classList.toggle("active", Object.values(button.dataset).includes(value));
  });
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("visible"), 1600);
}

function setTool(tool) {
  state.tool = tool;
  setActive("[data-tool]", tool);
  renderer.domElement.classList.toggle("rake-cursor", tool === "rake");
  hint.textContent = tool === "rake"
    ? "在沙面上拖曳即可耙出沙紋 ・ 右鍵拖曳旋轉視角 ・ 滾輪縮放"
    : "拖曳旋轉視角 ・ 滾輪縮放";
}

document.querySelectorAll("[data-season]").forEach((b) => b.addEventListener("click", () => applySeason(b.dataset.season)));
document.querySelectorAll("[data-time]").forEach((b) => b.addEventListener("click", () => applyTime(b.dataset.time)));
document.querySelectorAll("[data-tool]").forEach((b) => b.addEventListener("click", () => setTool(b.dataset.tool)));

document.querySelector("#smoothSand").addEventListener("click", () => {
  sand.smooth();
  sand.save(SAND_KEY);
  showToast("沙面已撫平");
});
document.querySelector("#classicSand").addEventListener("click", () => {
  sand.classic(sandFeatures);
  sand.save(SAND_KEY);
  showToast("已鋪上古典紋樣");
});
document.querySelector("#tineRange").addEventListener("input", (event) => {
  sand.setTines(Number(event.target.value));
});

// ---------- persistence ----------
function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ season: state.season, time: state.time }));
  } catch (error) { /* unavailable */ }
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) || {};
  } catch (error) {
    return {};
  }
}

// ---------- boot ----------
const saved = loadSettings();
applySeason(["spring", "summer", "autumn", "winter"].includes(saved.season) ? saved.season : "summer", true);
applyTime(["morning", "evening", "night"].includes(saved.time) ? saved.time : "morning", true);
setTool("rake");
if (!sand.load(SAND_KEY)) {
  sand.classic(sandFeatures);
}

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  controls.update();
  waterfall.update(t);
  particles.update(dt, t);
  renderer.render(scene, camera);
}
animate();
