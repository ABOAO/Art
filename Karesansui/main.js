// Karesansui v2 — three gardens, four times of day, weather, synthesized ambience.
import * as THREE from "../shared/vendor/three.module.js";
import { OrbitControls } from "../shared/vendor/OrbitControls.module.js";
import { createSand, FIELD } from "./sand.js";
import { FallingParticles } from "./flora.js";
import { surfaceBox, woodMap } from "./materials.js";
import { createSky } from "./sky.js";
import { Weather } from "./weather.js";
import { GardenAudio } from "./audio.js";
import { buildIslandGarden } from "./garden-island.js";
import { buildStoneGarden } from "./garden-stone.js";
import { buildMoonGarden } from "./garden-moon.js";

const viewport = document.querySelector("#viewport");
const toast = document.querySelector("#toast");
const hint = document.querySelector("#hint");

const SETTINGS_KEY = "karesansui-v2";
const sandKey = (g) => `karesansui-v2-sand-${g}`;

const state = {
  garden: "island", season: "summer", time: "morning", weather: "clear",
  tool: "rake", raking: false, saveTimer: 0
};

// ---------- renderer / scene ----------
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf2dcc0, 15, 38);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 160);
camera.position.set(4.6, 5.6, 10.8);
function fitCamera() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.zoom = Math.min(1, Math.max(0.42, camera.aspect));
  camera.updateProjectionMatrix();
}
fitCamera();

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
window.ArtRuntime.bindRenderer(renderer);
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
keyLight.position.set(6.5, 5.2, 6.0);
keyLight.castShadow = true;
const shadowSize = matchMedia("(pointer: coarse)").matches ? 1024 : 2048;
keyLight.shadow.mapSize.set(shadowSize, shadowSize);
keyLight.shadow.camera.left = -11;
keyLight.shadow.camera.right = 11;
keyLight.shadow.camera.top = 11;
keyLight.shadow.camera.bottom = -11;
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 60;
keyLight.shadow.bias = -0.0004;
scene.add(keyLight);
scene.add(keyLight.target);

const rimLight = new THREE.DirectionalLight(0xbfd7ff, 0.8);
rimLight.position.set(8, 5, -7);
scene.add(rimLight);

// ---------- sky / weather / audio ----------
const sky = createSky();
scene.add(sky.group);
const weatherFx = new Weather(scene);
const audio = new GardenAudio();

// ---------- gravel field + frame + veranda (shared) ----------
const sand = createSand();
scene.add(sand.mesh);
sand.onStroke((speed) => audio.rake(speed));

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
[[-FIELD.w / 2 - 0.11, 0], [FIELD.w / 2 + 0.11, 0]].forEach(([x, z]) => {
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.24, frameH, FIELD.d + 0.5), frameMat);
  bar.position.set(x, frameH / 2 - 0.02, z);
  bar.castShadow = true;
  bar.receiveShadow = true;
  scene.add(bar);
});

const veranda = new THREE.Group();
const deckBase = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.5, 1.9), new THREE.MeshStandardMaterial({ color: 0x3a2c1e, roughness: 0.9 }));
deckBase.position.set(0, 0.05, 5.62);
veranda.add(deckBase);
for (let i = 0; i < 14; i += 1) {
  const tone = 0.78 + (i % 3) * 0.09;
  const plank = new THREE.Mesh(
    surfaceBox(1.06, 0.05, 1.78, true),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(0xbda887).multiplyScalar(tone), map: woodMap, roughness: 0.82 })
  );
  plank.position.set(-7.15 + i * 1.1, 0.325, 5.62);
  plank.receiveShadow = true;
  veranda.add(plank);
}
scene.add(veranda);

// ---------- gardens ----------
const gardenBuilders = { island: buildIslandGarden, stone: buildStoneGarden, moon: buildMoonGarden };
const gardens = new Map();
let wetMaterials = [];
const particles = new FallingParticles(scene);
const activeGarden = () => gardens.get(state.garden);

// ---------- environment (time × weather × season) ----------
const C = (hex) => new THREE.Color(hex);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function makeEnv(o) {
  return {
    keyI: o.keyI, keyColor: C(o.keyColor), keyPos: o.keyPos,
    hemiI: o.hemiI, hemiSky: C(o.hemiSky), hemiGround: C(o.hemiGround),
    rimI: o.rimI, exposure: o.exposure,
    fogColor: C(o.fogColor), fogNear: o.fogNear, fogFar: o.fogFar,
    skyTop: C(o.skyTop), skyHorizon: C(o.skyHorizon), skyBottom: C(o.skyBottom),
    sunGlow: o.sunGlow, starAlpha: o.starAlpha, moonAlpha: o.moonAlpha,
    cloudAlpha: o.cloudAlpha, cloudTint: C(o.cloudTint), lantern: o.lantern
  };
}

const TIMES = {
  morning: makeEnv({
    keyI: 3.6, keyColor: "#ffe2b0", keyPos: V(6.5, 5.2, 6.0),
    hemiI: 1.35, hemiSky: "#ffefd5", hemiGround: "#4d4234", rimI: 0.7, exposure: 1.04,
    fogColor: "#f2dcc0", fogNear: 15, fogFar: 38,
    skyTop: "#8fb8dd", skyHorizon: "#f4dcba", skyBottom: "#d9bb90",
    sunGlow: 1, starAlpha: 0, moonAlpha: 0, cloudAlpha: 0.5, cloudTint: "#ffffff", lantern: 0
  }),
  noon: makeEnv({
    keyI: 4.4, keyColor: "#fff3de", keyPos: V(1.2, 12, 3.4),
    hemiI: 1.6, hemiSky: "#fdf6e8", hemiGround: "#55503f", rimI: 0.6, exposure: 1.06,
    fogColor: "#e8e0cd", fogNear: 16, fogFar: 44,
    skyTop: "#6fa3d8", skyHorizon: "#dfe9ec", skyBottom: "#cabb9b",
    sunGlow: 0.85, starAlpha: 0, moonAlpha: 0, cloudAlpha: 0.55, cloudTint: "#ffffff", lantern: 0
  }),
  evening: makeEnv({
    keyI: 2.9, keyColor: "#ffa468", keyPos: V(-8, 2.8, 4.6),
    hemiI: 0.95, hemiSky: "#ffd9b3", hemiGround: "#3e3329", rimI: 0.5, exposure: 1.0,
    fogColor: "#e2b183", fogNear: 13, fogFar: 36,
    skyTop: "#7a7aa8", skyHorizon: "#f2a868", skyBottom: "#b97a4e",
    sunGlow: 1, starAlpha: 0.12, moonAlpha: 0.15, cloudAlpha: 0.6, cloudTint: "#ffd9b0", lantern: 0.85
  }),
  night: makeEnv({
    keyI: 0.85, keyColor: "#b8ccf5", keyPos: V(-9, 14, -18),
    hemiI: 0.42, hemiSky: "#6f82b5", hemiGround: "#1d2230", rimI: 0.9, exposure: 0.86,
    fogColor: "#2c3550", fogNear: 12, fogFar: 36,
    skyTop: "#101a30", skyHorizon: "#2c3a55", skyBottom: "#11151f",
    sunGlow: 0, starAlpha: 1, moonAlpha: 1, cloudAlpha: 0.16, cloudTint: "#93a3c4", lantern: 1.8
  })
};

function computeTarget() {
  const base = TIMES[state.time];
  const e = makeEnv({
    keyI: base.keyI, keyColor: "#ffffff", keyPos: base.keyPos.clone(),
    hemiI: base.hemiI, hemiSky: "#ffffff", hemiGround: "#000000", rimI: base.rimI, exposure: base.exposure,
    fogColor: "#ffffff", fogNear: base.fogNear, fogFar: base.fogFar,
    skyTop: "#ffffff", skyHorizon: "#ffffff", skyBottom: "#ffffff",
    sunGlow: base.sunGlow, starAlpha: base.starAlpha, moonAlpha: base.moonAlpha,
    cloudAlpha: base.cloudAlpha, cloudTint: "#ffffff", lantern: base.lantern
  });
  e.keyColor.copy(base.keyColor);
  e.hemiSky.copy(base.hemiSky);
  e.hemiGround.copy(base.hemiGround);
  e.fogColor.copy(base.fogColor);
  e.skyTop.copy(base.skyTop);
  e.skyHorizon.copy(base.skyHorizon);
  e.skyBottom.copy(base.skyBottom);
  e.cloudTint.copy(base.cloudTint);

  if (state.season === "winter") {
    const pale = C("#dfe7ee");
    e.skyTop.lerp(pale, 0.2);
    e.skyHorizon.lerp(pale, 0.2);
    e.skyBottom.lerp(pale, 0.25);
    e.fogColor.lerp(pale, 0.3);
    e.keyColor.lerp(C("#ffffff"), 0.3);
  }

  if (state.weather === "rain") {
    const grey = state.time === "night" ? C("#1f2530") : C("#9aa4ad");
    e.keyI *= 0.32;
    e.hemiI *= 0.85;
    e.sunGlow = 0;
    e.cloudAlpha = 1;
    e.cloudTint.lerp(grey, 0.7);
    e.skyTop.lerp(grey, 0.55);
    e.skyHorizon.lerp(grey, 0.55);
    e.skyBottom.lerp(grey, 0.5);
    e.fogColor.lerp(grey, 0.55);
    e.fogNear = 11;
    e.fogFar = 30;
    e.starAlpha *= 0.05;
    e.moonAlpha *= 0.15;
    e.exposure -= 0.04;
  } else if (state.weather === "fog") {
    const milk = state.time === "night" ? C("#39414f") : C("#d9dcd6");
    e.keyI *= 0.55;
    e.sunGlow *= 0.2;
    e.cloudAlpha = Math.max(e.cloudAlpha, 0.8);
    e.cloudTint.lerp(milk, 0.6);
    e.skyTop.lerp(milk, 0.45);
    e.skyHorizon.lerp(milk, 0.6);
    e.skyBottom.lerp(milk, 0.55);
    e.fogColor.lerp(milk, 0.7);
    e.fogNear = 5.5;
    e.fogFar = 17;
    e.starAlpha *= 0.12;
    e.moonAlpha *= 0.35;
  }
  return e;
}

let envTarget = computeTarget();
const env = computeTarget(); // current (lerped) values

function lerpEnv(dt) {
  const k = 1 - Math.exp(-dt * 2.0);
  Object.keys(env).forEach((key) => {
    const cur = env[key];
    const tgt = envTarget[key];
    if (typeof cur === "number") env[key] = cur + (tgt - cur) * k;
    else cur.lerp(tgt, k); // Color and Vector3 both have lerp
  });
}

function applyEnv() {
  keyLight.intensity = env.keyI;
  keyLight.color.copy(env.keyColor);
  keyLight.position.copy(env.keyPos);
  hemiLight.intensity = env.hemiI;
  hemiLight.color.copy(env.hemiSky);
  hemiLight.groundColor.copy(env.hemiGround);
  rimLight.intensity = env.rimI;
  renderer.toneMappingExposure = env.exposure;
  scene.fog.color.copy(env.fogColor);
  scene.fog.near = env.fogNear;
  scene.fog.far = env.fogFar;
  sky.apply(env);
  activeGarden().lanternLights.forEach((light) => { light.intensity = env.lantern; });
}

// ---------- seasons / sand tones ----------
const SEASONS = {
  spring: { sand: "#efe7d2" }, summer: { sand: "#ece5d3" },
  autumn: { sand: "#e9dcc2" }, winter: { sand: "#f3f2ec" }
};

function audioState() {
  const g = activeGarden();
  return {
    time: state.time, season: state.season, weather: state.weather,
    waterfall: g.audio.waterfall, frozen: state.season === "winter", shishi: g.audio.shishi
  };
}

function refreshAtmosphere() {
  envTarget = computeTarget();
  weatherFx.set(state.weather, state.season);
  audio.update(audioState());
}

function applySeason(season, silent) {
  state.season = season;
  activeGarden().applySeason(season);
  sand.setTone(SEASONS[season].sand);
  const rainButton = document.querySelector('[data-weather="rain"]');
  rainButton.querySelector(".glyph").textContent = season === "winter" ? "雪" : "雨";
  rainButton.querySelector("span:last-child").textContent = season === "winter" ? "雪" : "雨";
  particles.configure(activeGarden().particleConfig(season));
  refreshAtmosphere();
  setActive("[data-season]", season);
  saveSettings();
  if (!silent) showToast({
    spring: "春 — 櫻花綻放", summer: "夏 — 綠蔭深深", autumn: "秋 — 楓紅落葉", winter: "冬 — 雪落無聲"
  }[season]);
}

function applyTime(time, silent) {
  state.time = time;
  refreshAtmosphere();
  setActive("[data-time]", time);
  saveSettings();
  if (!silent) showToast({ morning: "朝 — 晨光", noon: "午 — 日盛", evening: "夕 — 暮色", night: "夜 — 月明" }[time]);
}

function applyWeather(weather, silent) {
  state.weather = weather;
  refreshAtmosphere();
  setActive("[data-weather]", weather);
  saveSettings();
  if (!silent) showToast({
    clear: "晴 — 天朗氣清",
    rain: state.season === "winter" ? "雪 — 紛紛揚揚" : "雨 — 細雨敲沙",
    fog: "霧 — 山色朦朧"
  }[weather]);
}

function applyGarden(garden, silent) {
  const previous = activeGarden();
  if (previous && garden === state.garden) return;
  endRake();
  clearTimeout(state.saveTimer);
  if (previous) {
    saveSand();
    scene.remove(previous.group);
  }
  sand.cancelLoad();
  state.garden = garden;
  if (!gardens.has(garden)) {
    const built = gardenBuilders[garden]();
    const materials = new Set();
    built.group.traverse(object => {
      if (object.material?.userData.dryColor) materials.add(object.material);
    });
    built.wetMaterials = [...materials];
    gardens.set(garden, built);
  }
  const g = activeGarden();
  scene.add(g.group);
  wetMaterials = g.wetMaterials;
  g.applySeason(state.season);
  sand.classic(g.sandFeatures, false);
  sand.load(sandKey(garden), () => sand.classic(g.sandFeatures, false));
  particles.configure(g.particleConfig(state.season));
  refreshAtmosphere();
  setActive("[data-scene]", garden);
  saveSettings();
  if (!silent) showToast({ island: "島庭 — 瀑石之景", stone: "石庭 — 十五石", moon: "月庭 — 竹影向月" }[garden]);
}

// ---------- raking ----------
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPoint = new THREE.Vector3();
const previousRakePoint = new THREE.Vector3();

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

function crossesIsland(from, to) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const lengthSq = dx * dx + dz * dz;
  return activeGarden().sandFeatures.some(f => {
    const t = lengthSq ? THREE.MathUtils.clamp(((f.x - from.x) * dx + (f.z - from.z) * dz) / lengthSq, 0, 1) : 0;
    return Math.hypot(from.x + t * dx - f.x, from.z + t * dz - f.z) < f.r * 0.82;
  });
}

renderer.domElement.addEventListener("pointerdown", (event) => {
  if (window.ArtRuntime.paused() || state.raking || state.tool !== "rake" || event.button !== 0) return;
  const p = pointerToGround(event);
  if (!p || !insideField(p)) return;
  if (crossesIsland(p, p) || !sand.begin(p)) return;
  event.stopImmediatePropagation();
  previousRakePoint.copy(p);
  state.raking = true;
  state.rakePointer = event.pointerId;
  controls.enabled = false;
  renderer.domElement.setPointerCapture(event.pointerId);
  renderer.domElement.classList.add("raking");
}, { capture: true });

renderer.domElement.addEventListener("pointermove", (event) => {
  if (!state.raking || event.pointerId !== state.rakePointer) return;
  const p = pointerToGround(event);
  if (!p || !insideField(p) || crossesIsland(p, p)) {
    sand.end();
    state.rakeInterrupted = true;
    return;
  }
  if (state.rakeInterrupted || crossesIsland(previousRakePoint, p)) {
    sand.begin(p);
    state.rakeInterrupted = false;
  } else {
    sand.move(p);
  }
  previousRakePoint.copy(p);
});

function endRake(event) {
  if (!state.raking || (event && event.pointerId !== state.rakePointer)) return;
  state.raking = false;
  state.rakeInterrupted = false;
  controls.enabled = !window.ArtRuntime.paused();
  sand.end();
  renderer.domElement.classList.remove("raking");
  if (renderer.domElement.hasPointerCapture(state.rakePointer)) {
    renderer.domElement.releasePointerCapture(state.rakePointer);
  }
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(saveSand, 700);
}
renderer.domElement.addEventListener("pointerup", endRake);
renderer.domElement.addEventListener("pointercancel", event => {
  if (state.raking && event.pointerId === state.rakePointer) {
    event.stopImmediatePropagation();
    endRake(event);
  }
}, { capture: true });
renderer.domElement.addEventListener("lostpointercapture", endRake);
document.addEventListener("art:input-reset", () => endRake());
function saveSand() {
  if (!sand.save(sandKey(state.garden))) showToast("瀏覽器無法保存沙紋，這次開啟期間仍可切換庭園");
}
window.addEventListener("pagehide", () => { endRake(); clearTimeout(state.saveTimer); saveSand(); });

// ---------- UI ----------
function setActive(selector, value) {
  document.querySelectorAll(selector).forEach((button) => {
    const active = Object.values(button.dataset).includes(value);
    button.classList.toggle("active", active); button.setAttribute("aria-pressed", String(active));
  });
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("visible"), 1600);
}

function setTool(tool) {
  endRake();
  state.tool = tool;
  setActive("[data-tool]", tool);
  renderer.domElement.classList.toggle("rake-cursor", tool === "rake");
  hint.textContent = tool === "rake"
    ? "在沙面上拖曳即可耙出沙紋 ・ 右鍵拖曳旋轉視角 ・ 滾輪縮放"
    : "拖曳旋轉視角 ・ 滾輪縮放";
}

document.querySelectorAll("[data-scene]").forEach((b) => b.addEventListener("click", () => applyGarden(b.dataset.scene)));
document.querySelectorAll("[data-season]").forEach((b) => b.addEventListener("click", () => applySeason(b.dataset.season)));
document.querySelectorAll("[data-time]").forEach((b) => b.addEventListener("click", () => applyTime(b.dataset.time)));
document.querySelectorAll("[data-weather]").forEach((b) => b.addEventListener("click", () => applyWeather(b.dataset.weather)));
document.querySelectorAll("[data-tool]").forEach((b) => b.addEventListener("click", () => setTool(b.dataset.tool)));

document.querySelector("#smoothSand").addEventListener("click", () => {
  endRake();
  sand.smooth();
  showToast("沙面已撫平");
  saveSand();
});
document.querySelector("#classicSand").addEventListener("click", () => {
  endRake();
  sand.classic(activeGarden().sandFeatures);
  showToast("已鋪上古典紋樣");
  saveSand();
});
document.querySelector("#tineRange").addEventListener("input", (event) => {
  sand.setTines(Number(event.target.value));
  document.querySelector("#tineValue").value = event.target.value;
  saveSettings();
});

// ---------- sound UI ----------
const soundToggle = document.querySelector("#soundToggle");
const soundGlyph = soundToggle.querySelector(".glyph");
const soundLabel = soundToggle.querySelector("span:last-child");
const volumeRange = document.querySelector("#volumeRange");

function reflectSound() {
  const on = !audio.muted;
  soundToggle.setAttribute("aria-pressed", String(on));
  soundToggle.classList.toggle("active", on);
  soundGlyph.textContent = on ? "音" : "默";
  soundLabel.textContent = on ? "環境音 開" : "環境音 關";
}

soundToggle.addEventListener("click", () => {
  unlockAudio();
  audio.setMuted(!audio.muted);
  reflectSound();
  saveSettings();
  showToast(audio.muted ? "靜默" : "傾聽庭園");
});

volumeRange.addEventListener("input", (event) => {
  unlockAudio();
  audio.setVolume(Number(event.target.value) / 100);
  saveSettings();
});

// audio can only start after a user gesture
function unlockAudio() {
  if (window.ArtRuntime.paused()) return;
  audio.ensure();
  if (audio.ctx) {
    window.removeEventListener("pointerdown", unlockAudio, true);
    window.removeEventListener("keydown", unlockAudio);
  }
}
window.addEventListener("pointerdown", unlockAudio, { capture: true });
window.addEventListener("keydown", unlockAudio);

// ---------- persistence ----------
function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      garden: state.garden, season: state.season, time: state.time, weather: state.weather,
      volume: Math.round(audio.volume * 100), muted: audio.muted, tines: sand.getTines()
    }));
  } catch (error) { /* unavailable */ }
}

function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
  } catch (error) {
    return {};
  }
}

// ---------- boot ----------
const saved = loadSettings();
if (typeof saved.volume === "number") audio.volume = Math.max(0, Math.min(1, saved.volume / 100));
if (typeof saved.muted === "boolean") audio.muted = saved.muted;
if (Number.isInteger(saved.tines)) sand.setTines(saved.tines);
document.querySelector("#tineRange").value = sand.getTines();
document.querySelector("#tineValue").value = sand.getTines();
volumeRange.value = Math.round(audio.volume * 100);
reflectSound();

applyGarden(["island", "stone", "moon"].includes(saved.garden) ? saved.garden : "island", true);
applySeason(["spring", "summer", "autumn", "winter"].includes(saved.season) ? saved.season : "summer", true);
applyTime(["morning", "noon", "evening", "night"].includes(saved.time) ? saved.time : "morning", true);
applyWeather(["clear", "rain", "fog"].includes(saved.weather) ? saved.weather : "clear", true);
setTool("rake");

// jump the env to its target on first load (no slow fade-in)
Object.keys(env).forEach((key) => {
  if (typeof env[key] === "number") env[key] = envTarget[key];
  else env[key].copy(envTarget[key]);
});

window.addEventListener("resize", () => {
  fitCamera();
  renderer.setPixelRatio(window.ArtRuntime.pixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight);
});

let wetness = 0;
const shishiHooks = { onClack: () => audio.shishiClack() };
document.addEventListener("art:pause", event => {
  controls.enabled = !event.detail.paused && !state.raking;
  if (!audio.ctx) return;
  if (event.detail.paused) audio.ctx.suspend().catch(() => {});
  else audio.ctx.resume().catch(() => {});
});
window.__garden = { state: () => ({ garden: state.garden, season: state.season, weather: state.weather, time: state.time, tool: state.tool, raking: state.raking, wetness }), camera, controls };
const tick = window.ArtRuntime.createClock();

function animate(now) {
  const { dt, time: t, active } = tick(now);
  if (!active) return;
  audio.tick();
  controls.update();
  lerpEnv(dt);
  const wetTarget = state.weather === "rain" && state.season !== "winter" ? 1 : 0;
  wetness += (wetTarget - wetness) * (1 - Math.exp(-dt * 0.7));
  wetMaterials.forEach(material => {
    material.roughness = material.userData.dryRoughness * (1 - wetness * 0.5);
    material.color.copy(material.userData.dryColor).multiplyScalar(1 - wetness * 0.22);
  });
  applyEnv();
  sky.update(dt, t);
  weatherFx.update(dt, t);
  activeGarden().update(t, dt, shishiHooks);
  particles.update(dt, t);
  renderer.render(scene, camera);
}
window.ArtRuntime.startAnimation(animate);

const settingsButton = document.getElementById("garden-settings");
const settingsPanels = document.getElementById("garden-panels");
function setSettingsOpen(open) {
  document.body.dataset.settings = open ? "open" : "closed";
  settingsButton.setAttribute("aria-expanded", String(open));
  settingsButton.textContent = open ? "收起設定" : "庭園設定";
}
settingsButton.addEventListener("click", event => {
  const open = document.body.dataset.settings !== "open";
  setSettingsOpen(open);
  if (open && event.detail === 0) settingsPanels.querySelector("button.active").focus();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && settingsButton.offsetWidth && document.body.dataset.settings === "open" && !document.querySelector("dialog[open]")) {
    setSettingsOpen(false);
    settingsButton.focus();
  }
});
