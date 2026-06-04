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

let scene, camera, renderer, controls;
let city, flow;
const clock = new THREE.Clock();

init();

function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070d);
  scene.fog = new THREE.FogExp2(0x05070d, 0.00065);

  camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 1, 7000);
  camera.position.set(620, 1580, 700);

  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.34;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  mount.appendChild(renderer.domElement);

  setupLights();

  // ---- city -------------------------------------------------------------
  city = buildCity(THREE);
  scene.add(city.group);

  // ---- fish swarm + big-fish predator ------------------------------------
  flow = new FlowSystem(THREE, scene, {
    nodes: city.nodes,
    edges: city.edges,
    roadHalf: city.roadHalf,
  }, { fishCount: 260 });

  // ---- controls ----------------------------------------------------------
  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 28, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 360;
  controls.maxDistance = 2300;
  controls.maxPolarAngle = Math.PI * 0.46;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.45;
  controls.update();

  // pause auto-rotate briefly while the user drags
  controls.addEventListener("start", () => { controls.autoRotate = false; });
  controls.addEventListener("end", () => {
    clearTimeout(window.__arT);
    window.__arT = setTimeout(() => { controls.autoRotate = true; }, 3500);
  });

  setupInteraction();
  window.addEventListener("resize", onResize);

  setTimeout(() => loading.classList.add("hide"), 350);
  animate();
}

function setupLights() {
  scene.add(new THREE.AmbientLight(0x2a3550, 0.82));

  const hemi = new THREE.HemisphereLight(0x9fc0ff, 0x0a0e16, 1.0);
  scene.add(hemi);

  // cool moonlight, casts soft shadows
  const moon = new THREE.DirectionalLight(0xbcd6ff, 1.5);
  moon.position.set(-480, 620, 360);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  const d = 1100;
  moon.shadow.camera.left = -d; moon.shadow.camera.right = d;
  moon.shadow.camera.top = d; moon.shadow.camera.bottom = -d;
  moon.shadow.camera.near = 80; moon.shadow.camera.far = 2200;
  moon.shadow.bias = -0.0006;
  scene.add(moon);

  // warm city bounce from the SE
  const bounce = new THREE.DirectionalLight(0xffd2a0, 0.5);
  bounce.position.set(500, 160, -420);
  scene.add(bounce);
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

  let downX = 0, downY = 0, moved = false;
  renderer.domElement.addEventListener("pointerdown", (e) => {
    downX = e.clientX; downY = e.clientY; moved = false;
  });
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) moved = true;
  });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!moved) poke(e.clientX, e.clientY); // tap, not orbit-drag
  });
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const time = clock.elapsedTime;

  flow.update(dt, time);

  controls.update();
  renderer.render(scene, camera);
}
