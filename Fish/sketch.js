// sketch.js — 信義 · 魚群車流
// A slowly turning 3D night-model of Taipei's Xinyi District. Schools of
// glowing fish stream along the streets, split when a big fish strikes, and
// regroup once the danger passes.

import * as THREE from "../shared/vendor/three.module.js";
import { OrbitControls } from "../shared/vendor/OrbitControls.module.js";
import { buildCity } from "./city.js";
import { FlowSystem } from "./flow.js";

const mount = document.getElementById("scene");
const loading = document.getElementById("loading");
const hint = document.getElementById("hint");
const viewButtons = [...document.querySelectorAll("button[data-view-mode]")];
const touchControls = matchMedia("(pointer: coarse)");
const compass = document.querySelector(".compass");
const compassDirection = new THREE.Vector3();

let scene, camera, renderer, controls;
let city, flow;
const tick = window.ArtRuntime.createClock();
const mapCenter = new THREE.Vector3();
const orbitPosition = new THREE.Vector3();
const orbitTarget = new THREE.Vector3();
const AUTO_ORBIT_IDLE_DELAY = 1.0;
const AUTO_ORBIT_SPEED = 0.42;
let orbitIdleTimer = 0;

const VIEW_HINTS = {
  orbit: "拖曳環視 · 滾輪縮放 · 點擊驚擾魚群 · 魚群避開建築流動",
  follow: "跟著大魚 · 拖曳調整角度 · 滾輪拉近拉遠",
  free: "自由視角 · 方向鍵 / WASD 移動 · 點畫面控制視角",
  freeLocked: "滑鼠環視 · WASD 移動 · Q / E 升降 · Esc 釋放滑鼠",
};
const TOUCH_HINTS = {
  orbit: "拖曳環視 · 雙指縮放 · 輕點驚擾魚群",
  follow: "跟著大魚 · 拖曳調整角度 · 雙指縮放",
  free: "拖曳環視 · 長按方向鍵移動或升降",
};

let viewMode = "orbit";

const followState = {
  angle: Math.PI * 0.18,
  radius: 290,
  height: 150,
  manualT: 0,
};
const viewPointers = new Map();
const followLook = new THREE.Vector3();
const followDesired = new THREE.Vector3();

const freeState = {
  keys: new Set(),
  yaw: 0,
  pitch: 0,
  pointerLocked: false,
};
const freeEuler = new THREE.Euler(0, 0, 0, "YXZ");
const freeMove = new THREE.Vector3();
const freeForward = new THREE.Vector3();
const freeRight = new THREE.Vector3();
const freeUp = new THREE.Vector3(0, 1, 0);
const FREE_KEYS = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD",
  "KeyQ", "KeyE", "KeyC", "Space",
  "ShiftLeft", "ShiftRight",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
]);

init();

function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070d);
  scene.fog = new THREE.FogExp2(0x05070d, 0.00036);

  camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 1, 7000);
  camera.position.set(620, 1580, 700);

  renderer = new THREE.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: false,
    powerPreference: "high-performance",
  });
  window.ArtRuntime.bindRenderer(renderer);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  mount.appendChild(renderer.domElement);

  setupLights();

  // ---- city -------------------------------------------------------------
  const groundSize = Math.min(renderer.capabilities.maxTextureSize, touchControls.matches ? 2048 : 4096);
  city = buildCity(THREE, groundSize);
  // clamp the ground texture's anisotropy to what the GPU actually supports
  if (city.groundTex) {
    city.groundTex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  }
  scene.add(city.group);
  mapCenter.set(
    city.bounds ? (city.bounds.minX + city.bounds.maxX) / 2 : (city.tower101?.x ?? 0),
    28,
    city.bounds ? (city.bounds.minZ + city.bounds.maxZ) / 2 : (city.tower101?.z ?? 0)
  );

  // ---- fish swarm + big-fish predator ------------------------------------
  flow = new FlowSystem(THREE, scene, {
    nodes: city.nodes,
    edges: city.edges,
    bounds: city.bounds,
    obstacles: city.obstacles,
    terrain: city.terrain,
    spawnCenter: city.tower101,
    roadHalf: city.roadHalf,
  }, { fishCount: 260, freeSwim: true });

  // ---- controls ----------------------------------------------------------
  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(mapCenter);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = true;
  controls.panSpeed = 1.25;
  controls.screenSpacePanning = true;
  if ("zoomToCursor" in controls) controls.zoomToCursor = true;
  controls.minDistance = 360;
  controls.maxDistance = 2300;
  controls.maxPolarAngle = Math.PI * 0.46;
  controls.autoRotate = false;
  controls.autoRotateSpeed = AUTO_ORBIT_SPEED;
  controls.update();

  // Keep the map free to pan away from the starting center.
  controls.addEventListener("start", markOrbitInteraction);

  setupViewModes();
  setupInteraction();
  setupTowerText();
  window.addEventListener("resize", onResize);

  window.ArtRuntime.startAnimation(animate);
}

function setupLights() {
  scene.add(new THREE.AmbientLight(0x344260, 0.35));

  const hemi = new THREE.HemisphereLight(0xb7d2ff, 0x111827, 0.7);
  scene.add(hemi);

  // cool moonlight, casts soft shadows
  const moon = new THREE.DirectionalLight(0xc8dcff, 1.35);
  moon.position.set(-480, 620, 360);
  moon.castShadow = true;
  // Only the fixed city geometry casts shadows in this scene.
  moon.shadow.autoUpdate = false;
  moon.shadow.needsUpdate = true;
  renderer.domElement.addEventListener("webglcontextrestored", () => { moon.shadow.needsUpdate = true; });
  const shadowSize = touchControls.matches ? 1024 : 2048;
  moon.shadow.mapSize.set(shadowSize, shadowSize);
  moon.shadow.radius = 3;
  const d = 1100;
  moon.shadow.camera.left = -d; moon.shadow.camera.right = d;
  moon.shadow.camera.top = d; moon.shadow.camera.bottom = -d;
  moon.shadow.camera.near = 80; moon.shadow.camera.far = 2200;
  moon.shadow.bias = -0.0006;
  scene.add(moon);

  // warm city bounce from the SE
  const bounce = new THREE.DirectionalLight(0xffd9ac, 0.38);
  bounce.position.set(500, 160, -420);
  scene.add(bounce);
}

function setupViewModes() {
  syncViewUI();

  for (const button of viewButtons) {
    button.addEventListener("click", () => {
      setViewMode(button.dataset.viewMode);
    });
  }

  touchControls.addEventListener("change", syncViewUI);
  renderer.domElement.addEventListener("pointerdown", onViewPointerDown);
  renderer.domElement.addEventListener("pointermove", onViewPointerMove);
  renderer.domElement.addEventListener("pointerup", onViewPointerUp);
  renderer.domElement.addEventListener("pointercancel", onViewPointerUp);
  renderer.domElement.addEventListener("lostpointercapture", onViewPointerUp);
  renderer.domElement.addEventListener("wheel", onViewWheel, { passive: false });

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", () => freeState.keys.clear());
  document.addEventListener("art:input-reset", () => {
    freeState.keys.clear();
    resetViewPointers();
  });
  document.addEventListener("art:pause", event => {
    controls.enabled = viewMode === "orbit" && !event.detail.paused;
  });
  document.addEventListener("mousemove", onFreeMouseMove);
  document.addEventListener("pointerlockchange", onPointerLockChange);
}

function markOrbitInteraction() {
  if (viewMode !== "orbit") return;
  orbitIdleTimer = 0;
  controls.autoRotate = false;
}

function updateOrbitCamera(dt) {
  orbitIdleTimer += dt;
  if (orbitIdleTimer >= AUTO_ORBIT_IDLE_DELAY) {
    controls.autoRotate = true;
    controls.autoRotateSpeed = AUTO_ORBIT_SPEED * dt * 60;
  } else {
    controls.autoRotate = false;
  }
}

function onViewPointerDown(event) {
  if (viewMode === "orbit") {
    markOrbitInteraction();
    return;
  }

  if (event.button !== 0 || window.ArtRuntime.paused()) return;
  if (viewPointers.size >= (viewMode === "follow" ? 2 : 1)) return;
  viewPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  followState.manualT = 2.0;
  if (!freeState.pointerLocked) renderer.domElement.setPointerCapture(event.pointerId);
}

function onViewPointerMove(event) {
  const point = viewPointers.get(event.pointerId);
  if (!point || freeState.pointerLocked) return;
  const dx = event.clientX - point.x;
  const dy = event.clientY - point.y;
  if (viewPointers.size === 2) {
    const other = [...viewPointers.values()].find(p => p !== point);
    const before = Math.hypot(point.x - other.x, point.y - other.y);
    const after = Math.hypot(event.clientX - other.x, event.clientY - other.y);
    point.x = event.clientX;
    point.y = event.clientY;
    if (before > 1 && after > 1) zoomFollow(before / after);
    return;
  }
  point.x = event.clientX;
  point.y = event.clientY;
  if (viewMode === "free") {
    freeState.yaw -= dx * 0.005; freeState.pitch -= dy * 0.005;
    freeState.pitch = THREE.MathUtils.clamp(freeState.pitch, -Math.PI * 0.49, Math.PI * 0.49);
    applyFreeLook(); return;
  }
  followState.angle -= dx * 0.006;
  followState.height = THREE.MathUtils.clamp(followState.height + dy * 0.62, 70, 420);
  followState.manualT = 2.0;
}

function onViewPointerUp(event) {
  if (!viewPointers.delete(event.pointerId)) return;
  if (renderer.domElement.hasPointerCapture(event.pointerId)) renderer.domElement.releasePointerCapture(event.pointerId);
}

function resetViewPointers() {
  for (const id of viewPointers.keys()) {
    if (renderer.domElement.hasPointerCapture(id)) renderer.domElement.releasePointerCapture(id);
  }
  viewPointers.clear();
}

function onViewWheel(event) {
  if (viewMode === "orbit") {
    markOrbitInteraction();
    return;
  }

  if (viewMode !== "follow" || window.ArtRuntime.paused()) return;
  event.preventDefault();
  const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
  zoomFollow(Math.exp(pixels * 0.001));
}

function zoomFollow(zoom) {
  followState.radius = THREE.MathUtils.clamp(followState.radius * zoom, 150, 820);
  followState.height = THREE.MathUtils.clamp(followState.height * Math.sqrt(zoom), 70, 420);
  followState.manualT = 2.4;
}

function setViewMode(nextMode) {
  if (!["orbit", "follow", "free"].includes(nextMode) || viewMode === nextMode) return;
  if (viewMode === "orbit") {
    orbitPosition.copy(camera.position);
    orbitTarget.copy(controls.target);
  }

  viewMode = nextMode;
  controls.autoRotate = false;
  controls.enabled = nextMode === "orbit" && !window.ArtRuntime.paused();
  resetViewPointers();
  freeState.keys.clear();

  if (nextMode !== "free" && document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock?.();
  }

  if (nextMode === "orbit") {
    camera.position.copy(orbitPosition);
    controls.target.copy(orbitTarget);
    orbitIdleTimer = 0;
    controls.update();
  }

  if (nextMode === "follow") {
    syncFollowOrbitAngle();
  }

  if (nextMode === "free") {
    syncFreeAnglesFromCamera();
  }

  syncViewUI();
}

function syncViewUI() {
  document.body.dataset.viewMode = viewMode;
  document.body.dataset.pointerLock = String(freeState.pointerLocked);

  for (const button of viewButtons) {
    const active = button.dataset.viewMode === viewMode;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }

  if (hint) {
    hint.textContent = viewMode === "free" && freeState.pointerLocked
      ? VIEW_HINTS.freeLocked
      : (touchControls.matches ? TOUCH_HINTS : VIEW_HINTS)[viewMode];
  }
}

function requestFreePointerLock() {
  try {
    const lockRequest = renderer.domElement.requestPointerLock?.();
    lockRequest?.catch?.(() => {});
  } catch {
    // Embedded/headless browsers can expose Pointer Lock while still rejecting it.
  }
}

function toggleFreePointerLock() {
  if (document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock?.();
  } else {
    requestFreePointerLock();
  }
}

function onPointerLockChange() {
  freeState.pointerLocked = document.pointerLockElement === renderer.domElement;
  syncViewUI();
}

function onKeyDown(event) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || window.ArtRuntime.paused() || isTypingTarget(event.target)) return;
  if (event.code === "Space" && event.target.closest?.("button, a")) return;

  if (event.code === "Digit1") {
    setViewMode("orbit");
    event.preventDefault();
    return;
  }
  if (event.code === "Digit2") {
    setViewMode("follow");
    event.preventDefault();
    return;
  }
  if (event.code === "Digit3") {
    setViewMode("free");
    event.preventDefault();
    return;
  }

  if (viewMode === "free" && FREE_KEYS.has(event.code)) {
    freeState.keys.add(event.code);
    event.preventDefault();
  }
}

function onKeyUp(event) {
  freeState.keys.delete(event.code);
}

function isTypingTarget(target) {
  const tag = target?.tagName;
  return target?.isContentEditable || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

function syncFollowOrbitAngle() {
  const p = flow?.predator;
  if (!p) return;

  followLook.set(p.x, p.y + 28, p.z);
  followState.angle = Math.atan2(camera.position.z - p.z, camera.position.x - p.x);
  if (!Number.isFinite(followState.angle)) followState.angle = Math.PI * 0.18;
}

function updateFollowCamera(dt, time) {
  const p = flow?.predator;
  if (!p) return;

  followState.manualT = Math.max(0, followState.manualT - dt);
  if (followState.manualT <= 0 && !viewPointers.size) followState.angle += dt * 0.18;

  const speed = Math.hypot(p.vx, p.vz);
  const lead = speed > 0.01 ? Math.min(95, Math.max(28, speed * 1.05)) : 36;
  const leadX = speed > 0.01 ? (p.vx / speed) * lead : 0;
  const leadZ = speed > 0.01 ? (p.vz / speed) * lead : 0;
  const radius = followState.radius;
  const height = followState.height + Math.sin(time * 0.72) * 10;

  followLook.set(p.x + leadX, p.y + 22, p.z + leadZ);
  followDesired.set(
    p.x + Math.cos(followState.angle) * radius - leadX * 0.28,
    p.y + height,
    p.z + Math.sin(followState.angle) * radius - leadZ * 0.28
  );

  const alpha = 1 - Math.exp(-dt * 3.4);
  camera.position.lerp(followDesired, alpha);
  camera.lookAt(followLook);
  camera.updateMatrixWorld();
}

function syncFreeAnglesFromCamera() {
  freeEuler.setFromQuaternion(camera.quaternion, "YXZ");
  freeState.pitch = THREE.MathUtils.clamp(freeEuler.x, -Math.PI * 0.49, Math.PI * 0.49);
  freeState.yaw = freeEuler.y;
  applyFreeLook();
}

function onFreeMouseMove(event) {
  if (viewMode !== "free" || !freeState.pointerLocked) return;

  const lookSpeed = 0.0021;
  freeState.yaw -= event.movementX * lookSpeed;
  freeState.pitch -= event.movementY * lookSpeed;
  freeState.pitch = THREE.MathUtils.clamp(freeState.pitch, -Math.PI * 0.49, Math.PI * 0.49);
  applyFreeLook();
}

function applyFreeLook() {
  freeEuler.set(freeState.pitch, freeState.yaw, 0, "YXZ");
  camera.quaternion.setFromEuler(freeEuler);
  camera.updateMatrixWorld();
}

function updateFreeCamera(dt) {
  freeMove.set(0, 0, 0);
  camera.getWorldDirection(freeForward);
  freeRight.setFromMatrixColumn(camera.matrixWorld, 0);

  if (freeState.keys.has("KeyW") || freeState.keys.has("ArrowUp")) freeMove.add(freeForward);
  if (freeState.keys.has("KeyS") || freeState.keys.has("ArrowDown")) freeMove.sub(freeForward);
  if (freeState.keys.has("KeyD") || freeState.keys.has("ArrowRight")) freeMove.add(freeRight);
  if (freeState.keys.has("KeyA") || freeState.keys.has("ArrowLeft")) freeMove.sub(freeRight);
  if (freeState.keys.has("KeyE") || freeState.keys.has("Space")) freeMove.add(freeUp);
  if (freeState.keys.has("KeyQ") || freeState.keys.has("KeyC")) freeMove.sub(freeUp);

  if (freeMove.lengthSq() > 0) {
    const fast = freeState.keys.has("ShiftLeft") || freeState.keys.has("ShiftRight");
    const speed = fast ? 720 : 320;
    camera.position.addScaledVector(freeMove.normalize(), speed * dt);
    camera.position.y = Math.max(18, camera.position.y);
    if (city.bounds) {
      camera.position.x = THREE.MathUtils.clamp(camera.position.x, city.bounds.minX - 400, city.bounds.maxX + 400);
      camera.position.z = THREE.MathUtils.clamp(camera.position.z, city.bounds.minZ - 400, city.bounds.maxZ + 400);
    }
    camera.updateMatrixWorld();
  }
}

function setupTowerText() {
  const input = document.getElementById("towerTextInput");
  if (!city.setTowerText) return;

  // 也開放主控台直接呼叫:__fish.setTowerText("…");camera/controls 供除錯取景
  window.__fish = Object.assign(window.__fish || {}, {
    setTowerText: city.setTowerText,
    camera,
    controls,
    city,
    state: () => ({ mode: viewMode, position: camera.position.toArray(), keys: [...freeState.keys], predator: flow.predator ? { x: flow.predator.x, y: flow.predator.y, z: flow.predator.z } : null }),
  });

  if (!input) return;
  const apply = () => city.setTowerText(input.value);
  input.addEventListener("change", apply);
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") {
      apply();
      input.blur();
    }
  });
  apply();
}

function setupInteraction() {
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const planeY0 = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();

  function poke(clientX, clientY) {
    ndc.x = (clientX / window.innerWidth) * 2 - 1;
    ndc.y = -(clientY / window.innerHeight) * 2 + 1;
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(planeY0, hit)) {
      flow.addScare(hit.x, hit.z);
    }
  }

  let downX = 0, downY = 0, moved = false, pointerId = null;
  renderer.domElement.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (pointerId !== null) { moved = true; return; }
    pointerId = e.pointerId; downX = e.clientX; downY = e.clientY; moved = false;
  });
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) moved = true;
  });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    if (moved || window.ArtRuntime.paused()) return;
    if (viewMode === "free") {
      if (e.pointerType === "mouse") toggleFreePointerLock();
    } else {
      poke(e.clientX, e.clientY);
    }
  });
  renderer.domElement.addEventListener("pointercancel", () => { pointerId = null; moved = true; });
  document.addEventListener("art:input-reset", () => { pointerId = null; moved = true; });
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(window.ArtRuntime.pixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate(now) {
  const { dt, time, active } = tick(now);
  if (!active) return;

  flow.update(dt, time);

  if (viewMode === "follow") {
    updateFollowCamera(dt, time);
  } else if (viewMode === "free") {
    updateFreeCamera(dt);
  } else {
    updateOrbitCamera(dt);
    controls.update();
  }
  renderer.render(scene, camera);
  if (!loading.classList.contains("hide")) loading.classList.add("hide");
  camera.getWorldDirection(compassDirection);
  compass.style.transform = `rotate(${Math.atan2(-compassDirection.x, -compassDirection.z)}rad)`;
}

for (const button of document.querySelectorAll("[data-flight]")) {
  const code = button.dataset.flight;
  const release = () => { freeState.keys.delete(code); button.classList.remove("held"); };
  button.addEventListener("pointerdown", event => {
    if (viewMode !== "free" || window.ArtRuntime.paused()) return;
    event.preventDefault(); button.setPointerCapture(event.pointerId); freeState.keys.add(code); button.classList.add("held");
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) button.addEventListener(event, release);
  document.addEventListener("art:input-reset", release);
}
