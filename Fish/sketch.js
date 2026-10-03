// sketch.js — 信義 · 魚群車流
// A slowly turning 3D night-model of Taipei's Xinyi District. Schools of
// glowing fish stream along the streets, split when a big fish strikes, and
// regroup once the danger passes.

import * as THREE from "./vendor/three.module.js";
import { OrbitControls } from "./vendor/OrbitControls.module.js";
import { buildCity } from "./city.js";
import { FlowSystem } from "./flow.js";

const mount = document.getElementById("scene");
const loading = document.getElementById("loading");
const hint = document.getElementById("hint");
const viewButtons = [...document.querySelectorAll("button[data-view-mode]")];

let scene, camera, renderer, controls;
let city, flow;
const tick = window.ArtRuntime.createClock();
const mapCenter = new THREE.Vector3();
const AUTO_ORBIT_IDLE_DELAY = 1.0;
const AUTO_ORBIT_SPEED = 0.42;
let orbitIdleTimer = 0;

const VIEW_HINTS = {
  orbit: "拖曳環視 · 滾輪縮放 · 點擊驚擾魚群 · 魚群避開建築流動",
  follow: "跟著大魚 · 拖曳調整角度 · 滾輪拉近拉遠",
  free: "自由視角 · 方向鍵 / WASD 移動 · 點畫面控制視角",
  freeLocked: "滑鼠控制視角 · 再點畫面固定視角 · 方向鍵 / WASD 移動",
};

let viewMode = "orbit";

const followState = {
  angle: Math.PI * 0.18,
  radius: 290,
  height: 150,
  manualT: 0,
  dragging: false,
  lastX: 0,
  lastY: 0,
  pointerId: null,
};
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
  city = buildCity(THREE);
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

  setTimeout(() => loading.classList.add("hide"), 350);
  animate();
}

function setupLights() {
  scene.add(new THREE.AmbientLight(0x344260, 0.35));

  const hemi = new THREE.HemisphereLight(0xb7d2ff, 0x111827, 0.7);
  scene.add(hemi);

  // cool moonlight, casts soft shadows
  const moon = new THREE.DirectionalLight(0xc8dcff, 1.35);
  moon.position.set(-480, 620, 360);
  moon.castShadow = true;
  const shadowSize = matchMedia("(pointer: coarse)").matches ? 1024 : 2048;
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

  renderer.domElement.addEventListener("click", () => {
    if (viewMode === "free" && !matchMedia("(pointer: coarse)").matches) toggleFreePointerLock();
  });
  renderer.domElement.addEventListener("pointerdown", onViewPointerDown);
  renderer.domElement.addEventListener("pointermove", onViewPointerMove);
  renderer.domElement.addEventListener("pointerup", onViewPointerUp);
  renderer.domElement.addEventListener("pointercancel", onViewPointerUp);
  renderer.domElement.addEventListener("wheel", onViewWheel, { passive: false });

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", () => freeState.keys.clear());
  document.addEventListener("art:input-reset", () => {
    freeState.keys.clear(); followState.dragging = false; followState.pointerId = null;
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

  if (!['follow', 'free'].includes(viewMode) || event.button !== 0 || window.ArtRuntime.paused()) return;
  followState.dragging = true;
  followState.pointerId = event.pointerId;
  followState.lastX = event.clientX;
  followState.lastY = event.clientY;
  followState.manualT = 2.0;
  renderer.domElement.setPointerCapture?.(event.pointerId);
}

function onViewPointerMove(event) {
  if (!followState.dragging || !['follow', 'free'].includes(viewMode) || followState.pointerId !== event.pointerId) return;

  const dx = event.clientX - followState.lastX;
  const dy = event.clientY - followState.lastY;
  followState.lastX = event.clientX;
  followState.lastY = event.clientY;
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
  if (followState.pointerId !== event.pointerId) return;
  followState.dragging = false;
  followState.pointerId = null;
  renderer.domElement.releasePointerCapture?.(event.pointerId);
}

function onViewWheel(event) {
  if (viewMode === "orbit") {
    markOrbitInteraction();
    return;
  }

  if (viewMode !== "follow") return;
  event.preventDefault();
  const zoom = Math.exp(event.deltaY * 0.001);
  followState.radius = THREE.MathUtils.clamp(followState.radius * zoom, 150, 820);
  followState.height = THREE.MathUtils.clamp(followState.height * Math.sqrt(zoom), 70, 420);
  followState.manualT = 2.4;
}

function setViewMode(nextMode, options = {}) {
  if (!["orbit", "follow", "free"].includes(nextMode)) return;

  if (viewMode === nextMode) {
    if (nextMode === "free" && options.requestLock) requestFreePointerLock();
    return;
  }

  const previousMode = viewMode;
  viewMode = nextMode;
  controls.autoRotate = false;
  controls.enabled = nextMode === "orbit";
  followState.dragging = false;
  followState.pointerId = null;

  if (nextMode !== "free" && document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock?.();
  }

  if (nextMode === "orbit") {
    if (previousMode === "follow") {
      controls.target.copy(followLook);
    } else if (previousMode === "free") {
      camera.getWorldDirection(freeForward);
      controls.target.copy(camera.position).addScaledVector(freeForward, 620);
    }
    orbitIdleTimer = 0;
    controls.update();
  }

  if (nextMode === "follow") {
    syncFollowOrbitAngle();
  }

  if (nextMode === "free") {
    syncFreeAnglesFromCamera();
    if (options.requestLock) requestFreePointerLock();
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
      : VIEW_HINTS[viewMode];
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
  if (event.defaultPrevented || window.ArtRuntime.paused() || isTypingTarget(event.target)) return;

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
  if (followState.manualT <= 0) followState.angle += dt * 0.18;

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
    if (viewMode === "free" || window.ArtRuntime.paused()) return;
    if (!moved) poke(e.clientX, e.clientY); // tap, not orbit-drag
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

function animate() {
  requestAnimationFrame(animate);
  const { dt, time, active } = tick();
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
