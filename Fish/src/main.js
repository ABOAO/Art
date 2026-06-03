import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import GUI from 'lil-gui';

const app = document.querySelector('#app');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070d);
scene.fog = new THREE.FogExp2(0x05070d, 0.0027);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 5000);
camera.position.set(280, 300, 420);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.target.set(0, 10, 0);
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 160;
controls.maxDistance = 1100;

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.15, 0.55, 0.12);
composer.addPass(bloomPass);

const config = {
  fishCount: 360,
  citySize: 760,
  fishNormalSpeed: 32,
  fishEscapeSpeed: 92,
  predatorSpeed: 48,
  dangerRadius: 118,
  neighborRadius: 72,
  separationRadius: 18,
  groupSearchRadius: 105,
  cohesionWeight: 1.18,
  separationWeight: 1.72,
  alignmentWeight: 1.0,
  escapeWeight: 7.2,
  predatorLookAhead: 0.34,
  randomWeight: 0.08,
  boundaryWeight: 4.5,
  obstacleAvoidanceWeight: 2.8,
  bloomStrength: 1.15,
  bloomRadius: 0.55,
  bloomThreshold: 0.12,
  resetSimulation
};

const clock = new THREE.Clock();
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();

const world = new THREE.Group();
scene.add(world);

const fishes = [];
let predator;
let buildings = [];
let fishInstancedMesh;
let fishTrailMesh;
let roadGroup;
let buildingGroup;
let targetMarker;
let predatorMesh;
let predatorTrailMesh;
let frameCount = 0;
let lastTargetCenter = new THREE.Vector3();

const fishGeometry = new THREE.SphereGeometry(2.2, 10, 10);
const fishMaterial = new THREE.MeshBasicMaterial({ color: 0x52efff });
const trailGeometry = new THREE.SphereGeometry(1.15, 8, 8);
const fishTrailMaterial = new THREE.MeshBasicMaterial({ color: 0x1d9eff, transparent: true, opacity: 0.26 });

initLights();
initCity();
initSimulation();
initGUI();
animate();

function initLights() {
  const ambient = new THREE.AmbientLight(0xaecbff, 0.42);
  scene.add(ambient);

  const dir = new THREE.DirectionalLight(0xdaf7ff, 1.1);
  dir.position.set(220, 360, 180);
  scene.add(dir);

  const point = new THREE.PointLight(0x24c9ff, 2.0, 900);
  point.position.set(0, 160, 0);
  scene.add(point);
}

function initCity() {
  if (roadGroup) world.remove(roadGroup);
  if (buildingGroup) world.remove(buildingGroup);

  roadGroup = new THREE.Group();
  buildingGroup = new THREE.Group();
  world.add(roadGroup, buildingGroup);

  buildings = generateCityBlocks(7, 7, 74, 32);
  createGround();
  createRoads();
  createBuildings();
}

function createGround() {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(config.citySize + 160, config.citySize + 160, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x071018, roughness: 0.92, metalness: 0.04 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.6;
  roadGroup.add(ground);

  const grid = new THREE.GridHelper(config.citySize + 160, 28, 0x1b4d69, 0x11222f);
  grid.material.transparent = true;
  grid.material.opacity = 0.22;
  roadGroup.add(grid);
}

function createRoads() {
  const roadMaterial = new THREE.MeshBasicMaterial({ color: 0x102334, transparent: true, opacity: 0.95 });
  const lineMaterial = new THREE.LineBasicMaterial({ color: 0x2ad9ff, transparent: true, opacity: 0.32 });
  const half = config.citySize / 2;
  const step = 106;

  for (let x = -318; x <= 318; x += step) {
    const road = new THREE.Mesh(new THREE.BoxGeometry(20, 0.32, config.citySize + 60), roadMaterial);
    road.position.set(x, 0, 0);
    roadGroup.add(road);

    const points = [new THREE.Vector3(x, 0.8, -half), new THREE.Vector3(x, 0.8, half)];
    roadGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), lineMaterial));
  }

  for (let z = -318; z <= 318; z += step) {
    const road = new THREE.Mesh(new THREE.BoxGeometry(config.citySize + 60, 0.32, 20), roadMaterial);
    road.position.set(0, 0.02, z);
    roadGroup.add(road);

    const points = [new THREE.Vector3(-half, 0.9, z), new THREE.Vector3(half, 0.9, z)];
    roadGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), lineMaterial));
  }
}

function createBuildings() {
  const baseMaterial = new THREE.MeshStandardMaterial({
    color: 0x101824,
    roughness: 0.76,
    metalness: 0.22,
    emissive: 0x02070d,
    emissiveIntensity: 0.25
  });

  const edgeMaterial = new THREE.LineBasicMaterial({ color: 0x285e76, transparent: true, opacity: 0.35 });

  for (const b of buildings) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.width, b.height, b.depth), baseMaterial.clone());
    mesh.position.set(b.x, b.height / 2, b.z);
    buildingGroup.add(mesh);

    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), edgeMaterial);
    edges.position.copy(mesh.position);
    buildingGroup.add(edges);
  }
}

function generateCityBlocks(rows, cols, blockSize, roadWidth) {
  const result = [];
  const step = blockSize + roadWidth;
  const startX = -((cols - 1) * step) / 2;
  const startZ = -((rows - 1) * step) / 2;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (Math.random() < 0.16) continue;
      const width = blockSize * (0.58 + Math.random() * 0.28);
      const depth = blockSize * (0.58 + Math.random() * 0.28);
      const height = 12 + Math.pow(Math.random(), 1.8) * 100;
      result.push({
        x: startX + c * step,
        z: startZ + r * step,
        width,
        depth,
        height
      });
    }
  }
  return result;
}

function initSimulation() {
  clearSimulationObjects();

  fishInstancedMesh = new THREE.InstancedMesh(fishGeometry, fishMaterial, config.fishCount);
  fishInstancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  world.add(fishInstancedMesh);

  fishTrailMesh = new THREE.InstancedMesh(trailGeometry, fishTrailMaterial, config.fishCount * 3);
  fishTrailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  world.add(fishTrailMesh);

  fishes.length = 0;
  for (let i = 0; i < config.fishCount; i++) {
    const position = randomFreePosition();
    fishes.push({
      position,
      velocity: randomVelocity(config.fishNormalSpeed * 0.35),
      trail: [position.clone(), position.clone(), position.clone()]
    });
  }

  predator = {
    position: new THREE.Vector3(0, 10, 0),
    velocity: randomVelocity(20),
    target: new THREE.Vector3(),
    trail: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  };

  predatorMesh = createPredatorMesh();
  predatorTrailMesh = createPredatorTrailMesh();
  targetMarker = createTargetMarker();
  world.add(predatorMesh, predatorTrailMesh, targetMarker);
}

function clearSimulationObjects() {
  for (const obj of [fishInstancedMesh, fishTrailMesh, predatorMesh, predatorTrailMesh, targetMarker]) {
    if (obj) world.remove(obj);
  }
}

function createPredatorMesh() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(8.8, 18, 18),
    new THREE.MeshBasicMaterial({ color: 0xff496e })
  );
  const aura = new THREE.Mesh(
    new THREE.SphereGeometry(14, 18, 18),
    new THREE.MeshBasicMaterial({ color: 0xff244c, transparent: true, opacity: 0.26 })
  );
  group.add(aura, body);
  return group;
}

function createPredatorTrailMesh() {
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(4.5, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xff2458, transparent: true, opacity: 0.23 }),
    4
  );
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

function createTargetMarker() {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(18, 0.8, 8, 48),
    new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.64 })
  );
  ring.rotation.x = Math.PI / 2;
  return ring;
}

function initGUI() {
  const gui = new GUI({ title: 'Simulation Control' });
  gui.add(config, 'fishCount', 50, 900, 1).name('Fish Count').onFinishChange(resetSimulation);
  gui.add(config, 'dangerRadius', 40, 220, 1).name('Danger Radius');
  gui.add(config, 'neighborRadius', 30, 140, 1).name('Neighbor Radius');
  gui.add(config, 'separationRadius', 6, 40, 1).name('Separation Radius');
  gui.add(config, 'groupSearchRadius', 40, 180, 1).name('Predator Search Radius');
  gui.add(config, 'fishNormalSpeed', 10, 80, 1).name('Fish Normal Speed');
  gui.add(config, 'fishEscapeSpeed', 30, 160, 1).name('Fish Escape Speed');
  gui.add(config, 'predatorSpeed', 10, 120, 1).name('Predator Speed');
  gui.add(config, 'cohesionWeight', 0, 4, 0.01).name('Cohesion');
  gui.add(config, 'separationWeight', 0, 5, 0.01).name('Separation');
  gui.add(config, 'alignmentWeight', 0, 4, 0.01).name('Alignment');
  gui.add(config, 'escapeWeight', 0, 12, 0.01).name('Escape');
  gui.add(config, 'obstacleAvoidanceWeight', 0, 8, 0.01).name('Avoid Buildings');
  gui.add(config, 'bloomStrength', 0, 3, 0.01).name('Bloom Strength').onChange(v => bloomPass.strength = v);
  gui.add(config, 'bloomRadius', 0, 1.5, 0.01).name('Bloom Radius').onChange(v => bloomPass.radius = v);
  gui.add(config, 'bloomThreshold', 0, 1, 0.01).name('Bloom Threshold').onChange(v => bloomPass.threshold = v);
  gui.add(config, 'resetSimulation').name('Reset');
}

function resetSimulation() {
  initCity();
  initSimulation();
}

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.033);
  frameCount++;

  updatePredator(delta);
  for (const fish of fishes) updateFish(fish, delta);
  updateInstancedMeshes();

  controls.update();
  composer.render();
}

function updateFish(fish, delta) {
  const distToPredator = fish.position.distanceTo(predator.position);
  const isDanger = distToPredator < config.dangerRadius;

  const cohesion = getCohesionForce(fish);
  const separation = getSeparationForce(fish);
  const alignment = getAlignmentForce(fish);
  const escape = getEscapeForce(fish);
  const boundary = getBoundaryForce(fish);
  const obstacle = getObstacleAvoidanceForce(fish);
  const random = randomPlanarVector().multiplyScalar(config.randomWeight);

  const acceleration = new THREE.Vector3();

  if (isDanger) {
    acceleration.add(escape.multiplyScalar(config.escapeWeight));
    acceleration.add(separation.multiplyScalar(config.separationWeight * 1.4));
    acceleration.add(cohesion.multiplyScalar(config.cohesionWeight * 0.12));
    acceleration.add(alignment.multiplyScalar(config.alignmentWeight * 0.45));
  } else {
    acceleration.add(cohesion.multiplyScalar(config.cohesionWeight));
    acceleration.add(separation.multiplyScalar(config.separationWeight));
    acceleration.add(alignment.multiplyScalar(config.alignmentWeight));
  }

  acceleration.add(boundary.multiplyScalar(config.boundaryWeight));
  acceleration.add(obstacle.multiplyScalar(config.obstacleAvoidanceWeight));
  acceleration.add(random);

  fish.velocity.add(acceleration.multiplyScalar(delta * 38));

  const maxSpeed = isDanger ? config.fishEscapeSpeed : config.fishNormalSpeed;
  limitVector(fish.velocity, maxSpeed);

  const next = fish.position.clone().add(fish.velocity.clone().multiplyScalar(delta));
  next.y = 8;

  if (isBlocked(next)) {
    fish.velocity.multiplyScalar(-0.45);
    fish.velocity.add(getObstacleAvoidanceForce(fish).multiplyScalar(18));
  } else {
    fish.position.copy(next);
  }

  updateTrail(fish.trail, fish.position, frameCount % 3 === 0);
}

function updatePredator(delta) {
  const targetGroup = findDensestFishGroup();
  if (targetGroup.count > 0) {
    lastTargetCenter.lerp(targetGroup.center, config.predatorLookAhead);
  }

  predator.target.copy(lastTargetCenter);
  predator.target.y = 10;

  const desired = predator.target.clone().sub(predator.position);
  if (desired.lengthSq() > 0.001) {
    desired.normalize().multiplyScalar(config.predatorSpeed);
    const steer = desired.sub(predator.velocity);
    limitVector(steer, 34);
    predator.velocity.add(steer.multiplyScalar(delta * 2.2));
  }

  limitVector(predator.velocity, config.predatorSpeed);
  predator.velocity.add(getBoundaryForce(predator).multiplyScalar(delta * 60));

  const next = predator.position.clone().add(predator.velocity.clone().multiplyScalar(delta));
  next.y = 10;
  if (!isBlocked(next)) predator.position.copy(next);
  else predator.velocity.multiplyScalar(-0.45);

  updateTrail(predator.trail, predator.position, frameCount % 4 === 0);
}

function findDensestFishGroup() {
  let bestCount = 0;
  const bestCenter = new THREE.Vector3();

  for (const fish of fishes) {
    const center = new THREE.Vector3();
    let count = 0;
    for (const other of fishes) {
      if (fish.position.distanceTo(other.position) < config.groupSearchRadius) {
        center.add(other.position);
        count++;
      }
    }
    if (count > bestCount) {
      bestCount = count;
      bestCenter.copy(center.divideScalar(count));
    }
  }

  return { center: bestCenter, count: bestCount };
}

function getCohesionForce(fish) {
  const center = new THREE.Vector3();
  let count = 0;
  for (const other of fishes) {
    if (other === fish) continue;
    const d = fish.position.distanceTo(other.position);
    if (d < config.neighborRadius) {
      center.add(other.position);
      count++;
    }
  }
  if (!count) return new THREE.Vector3();
  center.divideScalar(count);
  return center.sub(fish.position).setY(0).normalize();
}

function getSeparationForce(fish) {
  const force = new THREE.Vector3();
  let count = 0;
  for (const other of fishes) {
    if (other === fish) continue;
    const d = fish.position.distanceTo(other.position);
    if (d > 0 && d < config.separationRadius) {
      force.add(fish.position.clone().sub(other.position).normalize().divideScalar(Math.max(d, 0.001)));
      count++;
    }
  }
  if (!count) return new THREE.Vector3();
  return force.divideScalar(count).setY(0).normalize();
}

function getAlignmentForce(fish) {
  const avg = new THREE.Vector3();
  let count = 0;
  for (const other of fishes) {
    if (other === fish) continue;
    const d = fish.position.distanceTo(other.position);
    if (d < config.neighborRadius) {
      avg.add(other.velocity);
      count++;
    }
  }
  if (!count) return new THREE.Vector3();
  return avg.divideScalar(count).setY(0).normalize();
}

function getEscapeForce(fish) {
  const away = fish.position.clone().sub(predator.position).setY(0);
  const d = away.length();
  if (d > config.dangerRadius || d === 0) return new THREE.Vector3();
  const strength = 1 - d / config.dangerRadius;
  return away.normalize().multiplyScalar(strength * strength + 0.25);
}

function getBoundaryForce(obj) {
  const p = obj.position;
  const half = config.citySize / 2;
  const margin = 58;
  const force = new THREE.Vector3();

  if (p.x < -half + margin) force.x += 1;
  if (p.x > half - margin) force.x -= 1;
  if (p.z < -half + margin) force.z += 1;
  if (p.z > half - margin) force.z -= 1;

  return force.normalize();
}

function getObstacleAvoidanceForce(fish) {
  const future = fish.position.clone().add(fish.velocity.clone().normalize().multiplyScalar(22));
  const force = new THREE.Vector3();
  for (const b of buildings) {
    if (isInsideBuilding(future, b, 8)) {
      force.add(future.clone().sub(new THREE.Vector3(b.x, 8, b.z)).setY(0));
    }
  }
  return force.lengthSq() > 0 ? force.normalize() : force;
}

function updateInstancedMeshes() {
  const dummy = new THREE.Object3D();

  for (let i = 0; i < fishes.length; i++) {
    dummy.position.copy(fishes[i].position);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    fishInstancedMesh.setMatrixAt(i, dummy.matrix);

    for (let t = 0; t < 3; t++) {
      const idx = i * 3 + t;
      dummy.position.copy(fishes[i].trail[t]);
      dummy.scale.setScalar(1 - t * 0.22);
      dummy.updateMatrix();
      fishTrailMesh.setMatrixAt(idx, dummy.matrix);
    }
  }
  fishInstancedMesh.instanceMatrix.needsUpdate = true;
  fishTrailMesh.instanceMatrix.needsUpdate = true;

  predatorMesh.position.copy(predator.position);
  predatorMesh.lookAt(predator.position.clone().add(predator.velocity));

  for (let i = 0; i < predator.trail.length; i++) {
    dummy.position.copy(predator.trail[i]);
    dummy.scale.setScalar(1 - i * 0.16);
    dummy.updateMatrix();
    predatorTrailMesh.setMatrixAt(i, dummy.matrix);
  }
  predatorTrailMesh.instanceMatrix.needsUpdate = true;

  targetMarker.position.copy(predator.target);
  targetMarker.position.y = 2.2;
  targetMarker.rotation.z += 0.015;
}

function updateTrail(trail, position, shouldShift) {
  if (!shouldShift) return;
  for (let i = trail.length - 1; i > 0; i--) trail[i].copy(trail[i - 1]);
  trail[0].copy(position);
}

function randomFreePosition() {
  for (let i = 0; i < 500; i++) {
    const half = config.citySize / 2 - 40;
    const p = new THREE.Vector3(
      THREE.MathUtils.randFloatSpread(half * 2),
      8,
      THREE.MathUtils.randFloatSpread(half * 2)
    );
    if (!isBlocked(p)) return p;
  }
  return new THREE.Vector3(0, 8, 0);
}

function randomVelocity(speed) {
  return randomPlanarVector().multiplyScalar(speed);
}

function randomPlanarVector() {
  const angle = Math.random() * Math.PI * 2;
  return new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
}

function limitVector(v, max) {
  if (v.length() > max) v.setLength(max);
}

function isBlocked(pos) {
  return buildings.some(b => isInsideBuilding(pos, b, 4));
}

function isInsideBuilding(pos, b, padding = 0) {
  return (
    pos.x > b.x - b.width / 2 - padding &&
    pos.x < b.x + b.width / 2 + padding &&
    pos.z > b.z - b.depth / 2 - padding &&
    pos.z < b.z + b.depth / 2 + padding
  );
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});
