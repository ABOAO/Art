// flow.js — Fish (小魚) / Predator (大魚) interaction.
//
// Small fish normally stream near the road graph like traffic. The big fish
// searches for the densest visible school, steers toward that centre, then
// switches into a short strike when it gets close. A captured fish disappears
// briefly and respawns on a road edge, while nearby fish panic, split, and
// return to the road network only after they are safe again.

const DEFAULTS = {
  fishCount: 260,

  simulationRadius: 560,
  roadHalfWidth: 22,
  fishRoadMargin: 3.5,
  predatorRoadMargin: 8,
  mapEdgePadding: 10,

  neighborRadius: 78,
  separationRadius: 24,
  dangerRadius: 145,
  safeRadius: 210,

  normalMaxSpeed: 34,
  escapeMaxSpeed: 118,

  // normal-state weights
  cohesionWeight: 1.15,
  separationWeight: 1.7,
  alignmentWeight: 1.0,
  escapeWeight: 0.0,
  randomWeight: 0.06,
  boundaryWeight: 1.2,
  roadPullWeight: 1.15,
  roadAlignWeight: 0.85,

  // danger-state weights
  dangerCohesionWeight: 0.12,
  dangerSeparationWeight: 2.9,
  dangerAlignmentWeight: 0.22,
  dangerEscapeWeight: 7.4,
  dangerBoundaryWeight: 1.35,
  dangerRoadPullWeight: 0.08,
  dangerRoadAlignWeight: 0.12,
  tangentEscapeWeight: 1.35,

  // predator
  predatorMaxSpeed: 56,
  predatorAcceleration: 42,
  predatorStrikeSpeed: 132,
  predatorStrikeAcceleration: 118,
  predatorAggression: 1.15,
  groupSearchRadius: 132,
  targetUpdateInterval: 0.34,
  strikeRadius: 96,
  strikeDuration: 0.62,
  captureRadius: 24,
  captureCooldown: 0.18,
  respawnDelay: 1.45,
  panicSpreadRadius: 185,
};

export class FlowSystem {
  constructor(THREE, scene, graph, opts = {}) {
    this.THREE = THREE;
    this.scene = scene;
    this.config = Object.assign({}, DEFAULTS, opts);
    this.edges = Array.isArray(graph?.edges) ? graph.edges : [];
    if (Number.isFinite(graph?.roadHalf)) this.config.roadHalfWidth = graph.roadHalf;
    this.roadCache = this.edges
      .map(([a, b]) => {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        return len > 1e-6 ? { a, b, dx, dz, len, invLen: 1 / len } : null;
      })
      .filter(Boolean);
    this.roadBounds = this._buildRoadBounds();

    const cfg = this.config;
    this.fishes = [];
    for (let i = 0; i < cfg.fishCount; i++) {
      const spawn = this._spawnPoint();
      const speed = cfg.normalMaxSpeed * (0.35 + Math.random() * 0.7);
      this.fishes.push({
        id: i,
        x: spawn.x,
        z: spawn.z,
        vx: spawn.dirX * speed + (Math.random() - 0.5) * 7,
        vz: spawn.dirZ * speed + (Math.random() - 0.5) * 7,
        ax: 0,
        az: 0,
        state: "normal",
        panic: 0,
        caught: 0,
        side: Math.random() > 0.5 ? 1 : -1,
        y: 7,
        bobPhase: Math.random() * Math.PI * 2,
        bobAmp: 1.0 + Math.random() * 2.4,
        bright: 0.55 + Math.random() * 0.55,
      });
    }

    this.predator = {
      x: 0,
      z: 0,
      y: 28,
      vx: 0,
      vz: 0,
      target: null,
      targetInfo: null,
      targetTimer: 0,
      focusFish: null,
      strikeT: 0,
      captureCooldown: 0,
      flash: 0,
      heading: 0,
      cruiseAng: Math.random() * Math.PI * 2,
      trail: [],
    };

    this.scares = [];
    this.dummy = new THREE.Object3D();

    this._initFishRender(THREE, scene);
    this._initPredatorRender(THREE, scene);
  }

  _spawnPoint() {
    const cfg = this.config;
    if (!this.roadCache.length) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * cfg.simulationRadius * 0.84;
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, dirX: -Math.sin(a), dirZ: Math.cos(a) };
    }

    const e = this.roadCache[Math.floor(Math.random() * this.roadCache.length)];
    const t = 0.08 + Math.random() * 0.84;
    const dir = Math.random() > 0.5 ? 1 : -1;
    const nx = -e.dz * e.invLen;
    const nz = e.dx * e.invLen;
    const laneMax = Math.max(0, cfg.roadHalfWidth - cfg.fishRoadMargin);
    const lane = (Math.random() > 0.5 ? 1 : -1) * Math.min(laneMax, 5 + Math.random() * 10);
    return {
      x: e.a.x + e.dx * t + nx * lane,
      z: e.a.z + e.dz * t + nz * lane,
      dirX: e.dx * e.invLen * dir,
      dirZ: e.dz * e.invLen * dir,
    };
  }

  _buildRoadBounds() {
    if (!this.roadCache.length) {
      const r = this.config.simulationRadius;
      return { minX: -r, maxX: r, minZ: -r, maxZ: r };
    }
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const e of this.roadCache) {
      minX = Math.min(minX, e.a.x, e.b.x);
      maxX = Math.max(maxX, e.a.x, e.b.x);
      minZ = Math.min(minZ, e.a.z, e.b.z);
      maxZ = Math.max(maxZ, e.a.z, e.b.z);
    }
    const pad = this.config.roadHalfWidth - this.config.mapEdgePadding;
    return { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
  }

  _clampToMapBounds(x, z) {
    const b = this.roadBounds;
    return {
      x: Math.max(b.minX, Math.min(b.maxX, x)),
      z: Math.max(b.minZ, Math.min(b.maxZ, z)),
    };
  }

  _nearestRoadPoint(x, z) {
    const bounded = this._clampToMapBounds(x, z);
    x = bounded.x;
    z = bounded.z;
    let best = null;
    let bestD2 = Infinity;
    for (const e of this.roadCache) {
      const rx = x - e.a.x;
      const rz = z - e.a.z;
      const t = Math.max(0, Math.min(1, (rx * e.dx + rz * e.dz) / (e.len * e.len)));
      const px = e.a.x + e.dx * t;
      const pz = e.a.z + e.dz * t;
      const dx = px - x;
      const dz = pz - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = {
          x: px,
          z: pz,
          dirX: e.dx * e.invLen,
          dirZ: e.dz * e.invLen,
          normalX: -e.dz * e.invLen,
          normalZ: e.dx * e.invLen,
          dist: Math.sqrt(d2),
        };
      }
    }
    return best;
  }

  _constrainToRoad(mover, margin, snap = 0.92) {
    const road = this._nearestRoadPoint(mover.x, mover.z);
    if (!road) {
      const bounded = this._clampToMapBounds(mover.x, mover.z);
      mover.x = bounded.x;
      mover.z = bounded.z;
      return null;
    }

    const maxOffset = Math.max(0, this.config.roadHalfWidth - margin);
    const off = (mover.x - road.x) * road.normalX + (mover.z - road.z) * road.normalZ;
    const clampedOff = Math.max(-maxOffset, Math.min(maxOffset, off));
    const targetX = road.x + road.normalX * clampedOff;
    const targetZ = road.z + road.normalZ * clampedOff;

    mover.x += (targetX - mover.x) * snap;
    mover.z += (targetZ - mover.z) * snap;

    const tangentSpeed = mover.vx * road.dirX + mover.vz * road.dirZ;
    const normalSpeed = mover.vx * road.normalX + mover.vz * road.normalZ;
    const edgePush = Math.abs(off) > maxOffset * 0.82 ? 0.02 : 0.18;
    mover.vx = road.dirX * tangentSpeed + road.normalX * normalSpeed * edgePush;
    mover.vz = road.dirZ * tangentSpeed + road.normalZ * normalSpeed * edgePush;
    return road;
  }

  _roadDirectionToward(road, x, z) {
    if (!road) return { x: 0, z: 0 };
    const towardX = x - road.x;
    const towardZ = z - road.z;
    const dot = road.dirX * towardX + road.dirZ * towardZ;
    const sign = dot >= 0 ? 1 : -1;
    return { x: road.dirX * sign, z: road.dirZ * sign };
  }

  _roadDirectionAwayFrom(road, x, z) {
    const toward = this._roadDirectionToward(road, x, z);
    return { x: -toward.x, z: -toward.z };
  }

  // ----------------------------------------------------------------------- //
  // rendering setup
  // ----------------------------------------------------------------------- //
  _initFishRender(THREE, scene) {
    const N = this.fishes.length;
    this.positions = new Float32Array(N * 3);
    this.colors = new Float32Array(N * 3);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    this.geo.setAttribute("color", new THREE.BufferAttribute(this.colors, 3));

    const base = new THREE.Color(0x5eeaff);
    const alt = new THREE.Color(0xbdfaff);
    const deep = new THREE.Color(0x3aa8ff);
    const warm = new THREE.Color(0xffd08a);
    this.hotColor = new THREE.Color(0xff5e48);
    this.whiteColor = new THREE.Color(0xffffff);
    this.hiddenColor = new THREE.Color(0x000000);
    this.renderColor = new THREE.Color();

    for (let i = 0; i < N; i++) {
      const r = Math.random();
      const c = r > 0.95 ? warm : r > 0.62 ? alt : r > 0.28 ? base : deep;
      this.fishes[i].baseColor = c.clone();
    }

    const glowTex = makeGlow(THREE);
    this._glowTex = glowTex;
    this.points = new THREE.Points(this.geo, new THREE.PointsMaterial({
      size: 11,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      sizeAttenuation: true,
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);

    this.glow = new THREE.Points(this.geo, new THREE.PointsMaterial({
      size: 28,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      sizeAttenuation: true,
    }));
    this.glow.frustumCulled = false;
    scene.add(this.glow);

    const fishGeo = new THREE.ConeGeometry(2.6, 12, 8);
    fishGeo.rotateZ(-Math.PI / 2);
    fishGeo.translate(2.2, 0, 0);
    this.fishMesh = new THREE.InstancedMesh(
      fishGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
      }),
      N
    );
    this.fishMesh.frustumCulled = false;
    this.points.renderOrder = 30;
    this.glow.renderOrder = 29;
    this.fishMesh.renderOrder = 31;
    scene.add(this.fishMesh);

    for (let i = 0; i < N; i++) this._writeFishRender(i, this.fishes[i], 0);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.fishMesh.instanceMatrix.needsUpdate = true;
    if (this.fishMesh.instanceColor) this.fishMesh.instanceColor.needsUpdate = true;
  }

  _initPredatorRender(THREE, scene) {
    const cfg = this.config;
    this.predatorCold = new THREE.Color(0x18516a);
    this.predatorHot = new THREE.Color(0xff3d34);
    this.predatorHeadCold = new THREE.Color(0xf5fbff);
    this.predatorHeadHot = new THREE.Color(0xffb1a5);

    this.predatorBodyMat = new THREE.MeshStandardMaterial({
      color: 0xdaf7ff,
      roughness: 0.34,
      metalness: 0.16,
      emissive: 0x18516a,
      emissiveIntensity: 0.72,
      depthTest: false,
    });
    this.predatorBellyMat = new THREE.MeshBasicMaterial({
      color: 0x86edff,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    });

    const group = new THREE.Group();
    this.predatorGroup = group;

    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 18), this.predatorBodyMat);
    body.scale.set(34, 8, 13);
    body.castShadow = true;
    group.add(body);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), this.predatorBodyMat);
    nose.position.x = 27;
    nose.scale.set(10, 6, 9);
    group.add(nose);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), this.predatorBellyMat);
    belly.position.set(4, -1.6, 0);
    belly.scale.set(29, 4, 10);
    group.add(belly);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(9, 28, 4), this.predatorBodyMat);
    tail.position.x = -37;
    tail.rotation.z = Math.PI / 2;
    tail.scale.set(1, 0.55, 1.45);
    this.predatorTail = tail;
    group.add(tail);

    const finGeo = new THREE.ConeGeometry(4.2, 18, 3);
    finGeo.rotateZ(Math.PI / 2);
    const leftFin = new THREE.Mesh(finGeo, this.predatorBodyMat);
    leftFin.position.set(1, -1, 13);
    leftFin.rotation.y = 0.45;
    leftFin.scale.set(1, 0.7, 1);
    group.add(leftFin);

    const rightFin = leftFin.clone();
    rightFin.position.z = -13;
    rightFin.rotation.y = -0.45;
    group.add(rightFin);

    group.traverse((obj) => { obj.renderOrder = 42; });
    group.position.set(0, 28, 0);
    scene.add(group);

    this.captureRing = new THREE.Mesh(
      new THREE.RingGeometry(cfg.captureRadius * 1.5, cfg.dangerRadius * 0.92, 80),
      new THREE.MeshBasicMaterial({
        color: 0x7fefff,
        transparent: true,
        opacity: 0.045,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
      })
    );
    this.captureRing.rotation.x = -Math.PI / 2;
    scene.add(this.captureRing);

    const headGeo = new THREE.BufferGeometry();
    this.headPos = new Float32Array(3);
    headGeo.setAttribute("position", new THREE.BufferAttribute(this.headPos, 3));
    this.headGeo = headGeo;
    this.head = new THREE.Points(headGeo, new THREE.PointsMaterial({
      size: 58,
      map: this._glowTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      sizeAttenuation: true,
    }));
    this.head.frustumCulled = false;
    this.head.renderOrder = 43;
    scene.add(this.head);

    this.headHalo = new THREE.Points(headGeo, new THREE.PointsMaterial({
      size: 154,
      map: this._glowTex,
      color: 0xdff7ff,
      transparent: true,
      opacity: 0.30,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      sizeAttenuation: true,
    }));
    this.headHalo.frustumCulled = false;
    this.headHalo.renderOrder = 41;
    scene.add(this.headHalo);

    const trailN = 22;
    this.trailN = trailN;
    this.trailPos = new Float32Array(trailN * 3);
    this.trailCol = new Float32Array(trailN * 3);
    this.trailGeo = new THREE.BufferGeometry();
    this.trailGeo.setAttribute("position", new THREE.BufferAttribute(this.trailPos, 3));
    this.trailGeo.setAttribute("color", new THREE.BufferAttribute(this.trailCol, 3));
    this.trailObj = new THREE.Points(this.trailGeo, new THREE.PointsMaterial({
      size: 32,
      map: this._glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      sizeAttenuation: true,
    }));
    this.trailObj.frustumCulled = false;
    this.trailObj.renderOrder = 40;
    scene.add(this.trailObj);
  }

  // a pointer poke acts like a brief extra predator the fish flee from
  addScare(x, z) {
    this.scares.push({ x, z, t: 0, duration: 1.45, radius: this.config.panicSpreadRadius, weight: 0.95 });
  }

  // ----------------------------------------------------------------------- //
  // predator targeting: find the densest school of visible fish
  // ----------------------------------------------------------------------- //
  findDensestFishGroup(fishes, groupSearchRadius) {
    const r2 = groupSearchRadius * groupSearchRadius;
    let bestCount = 0;
    let bestCx = 0;
    let bestCz = 0;
    let anchor = null;

    for (let i = 0; i < fishes.length; i++) {
      const a = fishes[i];
      if (a.caught > 0) continue;
      let count = 0;
      let sx = 0;
      let sz = 0;
      for (let j = 0; j < fishes.length; j++) {
        const b = fishes[j];
        if (b.caught > 0) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        if (dx * dx + dz * dz < r2) {
          count++;
          sx += b.x;
          sz += b.z;
        }
      }

      // Prefer dense, calm schools over already-scattered danger fish.
      const calmBonus = 1.0 - a.panic * 0.32;
      const score = count * calmBonus;
      if (score > bestCount) {
        bestCount = score;
        bestCx = sx / count;
        bestCz = sz / count;
        anchor = a;
      }
    }

    if (!anchor) return { center: null, count: 0, anchorFish: null };
    return { center: { x: bestCx, z: bestCz }, count: bestCount, anchorFish: anchor };
  }

  update(dt, time, whale) {
    if (dt <= 0) return;
    dt = Math.min(dt, 0.05);

    this._ageScares(dt);
    this._updatePredator(dt, time);
    this._updateFish(dt, time, whale);
  }

  _ageScares(dt) {
    for (let i = this.scares.length - 1; i >= 0; i--) {
      const s = this.scares[i];
      s.t += dt;
      if (s.t > s.duration) this.scares.splice(i, 1);
    }
  }

  _updatePredator(dt, time) {
    const cfg = this.config;
    const p = this.predator;

    p.targetTimer -= dt;
    if (p.targetTimer <= 0 || !p.target) {
      const group = this.findDensestFishGroup(this.fishes, cfg.groupSearchRadius);
      p.targetInfo = group;
      p.target = group.center;
      p.targetTimer = cfg.targetUpdateInterval;
    }

    const strikeCandidate = this._nearestAvailableFish(p.x, p.z, cfg.strikeRadius);
    if (strikeCandidate && p.captureCooldown <= 0) {
      p.focusFish = strikeCandidate.fish;
      p.strikeT = Math.max(p.strikeT, cfg.strikeDuration);
    }

    let tx;
    let tz;
    if (p.strikeT > 0 && p.focusFish && p.focusFish.caught <= 0) {
      const targetRoad = this._nearestRoadPoint(p.focusFish.x + p.focusFish.vx * 0.2, p.focusFish.z + p.focusFish.vz * 0.2);
      tx = targetRoad?.x ?? p.focusFish.x;
      tz = targetRoad?.z ?? p.focusFish.z;
    } else if (p.target) {
      const targetRoad = this._nearestRoadPoint(p.target.x, p.target.z);
      tx = targetRoad?.x ?? p.target.x;
      tz = targetRoad?.z ?? p.target.z;
    } else {
      p.cruiseAng += dt * 0.35;
      const road = this.roadCache[Math.floor((p.cruiseAng / (Math.PI * 2)) * Math.max(1, this.roadCache.length)) % Math.max(1, this.roadCache.length)];
      tx = road ? (road.a.x + road.b.x) * 0.5 : Math.cos(p.cruiseAng) * 190;
      tz = road ? (road.a.z + road.b.z) * 0.5 : Math.sin(p.cruiseAng) * 190;
    }

    const dx = tx - p.x;
    const dz = tz - p.z;
    const dl = Math.hypot(dx, dz) || 1;
    const strike = p.strikeT > 0;
    const maxSpeed = strike ? cfg.predatorStrikeSpeed : cfg.predatorMaxSpeed;
    const maxAccel = strike ? cfg.predatorStrikeAcceleration : cfg.predatorAcceleration;
    const desVx = (dx / dl) * maxSpeed;
    const desVz = (dz / dl) * maxSpeed;
    let stx = desVx - p.vx;
    let stz = desVz - p.vz;
    const sl = Math.hypot(stx, stz);
    if (sl > maxAccel) {
      stx = (stx / sl) * maxAccel;
      stz = (stz / sl) * maxAccel;
    }

    p.vx += stx * dt * cfg.predatorAggression;
    p.vz += stz * dt * cfg.predatorAggression;

    const predatorRoad = this._nearestRoadPoint(p.x, p.z);
    if (predatorRoad) {
      const dir = this._roadDirectionToward(predatorRoad, tx, tz);
      const roadBias = strike ? 0.12 : 0.2;
      p.vx += dir.x * maxAccel * roadBias * dt;
      p.vz += dir.z * maxAccel * roadBias * dt;
    }

    const vl = Math.hypot(p.vx, p.vz);
    if (vl > maxSpeed) {
      p.vx = (p.vx / vl) * maxSpeed;
      p.vz = (p.vz / vl) * maxSpeed;
    }

    p.x += p.vx * dt;
    p.z += p.vz * dt;
    this._constrainToRoad(p, cfg.predatorRoadMargin, 1);
    p.y = 28 + Math.sin(time * 3.0) * 3.0 + (strike ? 4.0 : 0);
    if (vl > 0.01) p.heading = Math.atan2(-p.vz, p.vx);

    p.strikeT = Math.max(0, p.strikeT - dt);
    p.captureCooldown = Math.max(0, p.captureCooldown - dt);
    p.flash = Math.max(0, p.flash - dt * 3.2);

    this._captureNearbyFish();
    this._writePredatorRender(dt, time);
  }

  _nearestAvailableFish(x, z, radius = Infinity) {
    const r2 = radius * radius;
    let best = null;
    let bestD2 = r2;
    for (const f of this.fishes) {
      if (f.caught > 0) continue;
      const dx = f.x - x;
      const dz = f.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        best = f;
        bestD2 = d2;
      }
    }
    return best ? { fish: best, dist: Math.sqrt(bestD2) } : null;
  }

  _captureNearbyFish() {
    const cfg = this.config;
    const p = this.predator;
    if (p.captureCooldown > 0) return;

    const hit = this._nearestAvailableFish(p.x, p.z, cfg.captureRadius);
    if (!hit) return;

    const f = hit.fish;
    f.caught = cfg.respawnDelay;
    f.state = "danger";
    f.panic = 1;
    p.captureCooldown = cfg.captureCooldown;
    p.flash = 1;
    p.strikeT = Math.max(p.strikeT, 0.24);
    this.scares.push({
      x: f.x,
      z: f.z,
      t: 0,
      duration: 1.25,
      radius: cfg.panicSpreadRadius,
      weight: 1.15,
    });
  }

  _writePredatorRender(dt, time) {
    const p = this.predator;
    const hot = Math.max(p.flash, Math.min(1, p.strikeT / this.config.strikeDuration));
    this.predatorBodyMat.emissive.copy(this.predatorCold).lerp(this.predatorHot, hot);
    this.predatorBodyMat.emissiveIntensity = 0.72 + hot * 1.1;
    this.predatorBellyMat.opacity = 0.28 + hot * 0.34;
    this.predatorBellyMat.color.set(hot > 0.15 ? 0xff8b78 : 0x86edff);

    this.predatorGroup.position.set(p.x, p.y, p.z);
    this.predatorGroup.rotation.y = p.heading;
    const scale = 1 + hot * 0.16;
    this.predatorGroup.scale.set(scale, scale, scale);
    this.predatorTail.rotation.y = Math.sin(time * 12) * (0.16 + hot * 0.42);

    this.captureRing.position.set(p.x, 2.2, p.z);
    this.captureRing.material.opacity = 0.035 + hot * 0.075;
    this.captureRing.material.color.set(hot > 0.1 ? 0xff6b5a : 0x7fefff);

    this.headPos[0] = p.x + Math.cos(p.heading) * 25;
    this.headPos[1] = p.y + 1.5;
    this.headPos[2] = p.z - Math.sin(p.heading) * 25;
    this.headGeo.attributes.position.needsUpdate = true;
    this.head.material.color.copy(this.predatorHeadCold).lerp(this.predatorHeadHot, hot);
    this.headHalo.material.color.copy(this.predatorHeadCold).lerp(this.predatorHeadHot, hot);
    this.headHalo.material.opacity = 0.24 + hot * 0.28;

    p.trail.unshift({ x: p.x, y: p.y, z: p.z, hot });
    if (p.trail.length > this.trailN) p.trail.pop();
    for (let i = 0; i < this.trailN; i++) {
      const q = p.trail[Math.min(i, p.trail.length - 1)] || p;
      this.trailPos[i * 3] = q.x;
      this.trailPos[i * 3 + 1] = q.y;
      this.trailPos[i * 3 + 2] = q.z;
      const a = (1 - i / this.trailN) * 0.82;
      this.trailCol[i * 3] = a * (1 + (q.hot || 0) * 0.8);
      this.trailCol[i * 3 + 1] = a * (1 - (q.hot || 0) * 0.35);
      this.trailCol[i * 3 + 2] = a * (1 - (q.hot || 0) * 0.45);
    }
    this.trailGeo.attributes.position.needsUpdate = true;
    this.trailGeo.attributes.color.needsUpdate = true;
  }

  _dangerSources(whale) {
    const cfg = this.config;
    const list = [{
      x: this.predator.x,
      z: this.predator.z,
      radius: cfg.dangerRadius,
      safeRadius: cfg.safeRadius,
      weight: 1.0,
      kind: "predator",
    }];

    if (whale) {
      list.push({
        x: whale.x,
        z: whale.z,
        radius: cfg.dangerRadius * 0.78,
        safeRadius: cfg.safeRadius * 0.88,
        weight: 0.45,
        kind: "overhead",
      });
    }

    for (const s of this.scares) {
      const life = Math.max(0, 1 - s.t / s.duration);
      list.push({
        x: s.x,
        z: s.z,
        radius: s.radius * (0.35 + life * 0.65),
        safeRadius: s.radius,
        weight: s.weight * life,
        kind: "scare",
      });
    }
    return list;
  }

  _updateFish(dt, time, whale) {
    const cfg = this.config;
    const fishes = this.fishes;
    const dangers = this._dangerSources(whale);
    const neighbor2 = cfg.neighborRadius * cfg.neighborRadius;
    const separation2 = cfg.separationRadius * cfg.separationRadius;

    for (let i = 0; i < fishes.length; i++) {
      const f = fishes[i];

      if (f.caught > 0) {
        f.caught -= dt;
        if (f.caught <= 0) this._respawnFish(f);
        else {
          this._writeHiddenFish(i);
          continue;
        }
      }

      let nearestDanger = Infinity;
      let strongestDanger = 0;
      let safeDistance = cfg.safeRadius;
      for (const d of dangers) {
        const dx = f.x - d.x;
        const dz = f.z - d.z;
        const dist = Math.hypot(dx, dz);
        if (dist < nearestDanger) {
          nearestDanger = dist;
          safeDistance = d.safeRadius || cfg.safeRadius;
        }
        if (dist < d.radius) {
          const s = (1 - dist / d.radius) * d.weight;
          strongestDanger = Math.max(strongestDanger, s);
        }
      }

      if (f.state === "normal" && strongestDanger > 0.08) f.state = "danger";
      else if (f.state === "danger" && nearestDanger > safeDistance && f.panic < 0.08) f.state = "normal";
      f.panic = Math.max(0, Math.min(1, Math.max(f.panic - dt * 0.72, strongestDanger)));
      const danger = f.state === "danger" || f.panic > 0.18;

      let cnt = 0;
      let cx = 0;
      let cz = 0;
      let avx = 0;
      let avz = 0;
      let sepx = 0;
      let sepz = 0;
      for (let j = 0; j < fishes.length; j++) {
        if (j === i) continue;
        const g = fishes[j];
        if (g.caught > 0) continue;
        const dx = f.x - g.x;
        const dz = f.z - g.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < neighbor2) {
          cnt++;
          cx += g.x;
          cz += g.z;
          avx += g.vx;
          avz += g.vz;
        }
        if (d2 < separation2 && d2 > 1e-6) {
          const inv = 1 / d2;
          sepx += dx * inv;
          sepz += dz * inv;
        }
      }

      let cohx = 0;
      let cohz = 0;
      if (cnt > 0) {
        const tx = cx / cnt - f.x;
        const tz = cz / cnt - f.z;
        const l = Math.hypot(tx, tz) || 1;
        cohx = tx / l;
        cohz = tz / l;
      }

      let alx = 0;
      let alz = 0;
      if (cnt > 0) {
        const ax = avx / cnt;
        const az = avz / cnt;
        const l = Math.hypot(ax, az) || 1;
        alx = ax / l;
        alz = az / l;
      }

      let escx = 0;
      let escz = 0;
      for (const d of dangers) {
        const dx = f.x - d.x;
        const dz = f.z - d.z;
        const dist = Math.hypot(dx, dz);
        if (dist < d.radius && dist > 1e-6) {
          const s = Math.pow(1 - dist / d.radius, 1.35) * d.weight;
          escx += (dx / dist) * s;
          escz += (dz / dist) * s;
          escx += (-dz / dist) * s * cfg.tangentEscapeWeight * f.side;
          escz += (dx / dist) * s * cfg.tangentEscapeWeight * f.side;
        }
      }

      let rx = Math.random() * 2 - 1;
      let rz = Math.random() * 2 - 1;
      const rl = Math.hypot(rx, rz) || 1;
      rx /= rl;
      rz /= rl;

      let bx = 0;
      let bz = 0;
      const bounded = this._clampToMapBounds(f.x, f.z);
      const boundDx = bounded.x - f.x;
      const boundDz = bounded.z - f.z;
      const boundDist = Math.hypot(boundDx, boundDz);
      if (boundDist > 1e-6) {
        bx = boundDx / boundDist;
        bz = boundDz / boundDist;
      }

      let roadx = 0;
      let roadz = 0;
      let rax = 0;
      let raz = 0;
      const road = this._nearestRoadPoint(f.x, f.z);
      if (road) {
        const l = road.dist || 1;
        const pullScale = Math.min(1, l / Math.max(1, cfg.roadHalfWidth));
        roadx = ((road.x - f.x) / l) * pullScale;
        roadz = ((road.z - f.z) / l) * pullScale;
        const dot = road.dirX * f.vx + road.dirZ * f.vz;
        const sign = dot >= 0 ? 1 : -1;
        rax = road.dirX * sign;
        raz = road.dirZ * sign;
      }

      const wCoh = danger ? cfg.dangerCohesionWeight : cfg.cohesionWeight;
      const wSep = danger ? cfg.dangerSeparationWeight : cfg.separationWeight;
      const wAli = danger ? cfg.dangerAlignmentWeight : cfg.alignmentWeight;
      const wEsc = danger ? cfg.dangerEscapeWeight : cfg.escapeWeight;
      const wBnd = danger ? cfg.dangerBoundaryWeight : cfg.boundaryWeight;
      const wRoad = danger ? cfg.dangerRoadPullWeight : cfg.roadPullWeight;
      const wRoadAli = danger ? cfg.dangerRoadAlignWeight : cfg.roadAlignWeight;
      if (danger && road) {
        const roadEscape = this._roadDirectionAwayFrom(road, this.predator.x, this.predator.z);
        escx = escx * 0.2 + roadEscape.x * Math.max(0.25, strongestDanger);
        escz = escz * 0.2 + roadEscape.z * Math.max(0.25, strongestDanger);
      }

      f.ax = cohx * wCoh + sepx * wSep + alx * wAli + escx * wEsc + rx * cfg.randomWeight + bx * wBnd + roadx * wRoad + rax * wRoadAli;
      f.az = cohz * wCoh + sepz * wSep + alz * wAli + escz * wEsc + rz * cfg.randomWeight + bz * wBnd + roadz * wRoad + raz * wRoadAli;

      f.vx += f.ax * dt;
      f.vz += f.az * dt;
      const maxSpeed = cfg.normalMaxSpeed * (1 - f.panic) + cfg.escapeMaxSpeed * f.panic;
      const sp = Math.hypot(f.vx, f.vz);
      if (sp > maxSpeed) {
        f.vx = (f.vx / sp) * maxSpeed;
        f.vz = (f.vz / sp) * maxSpeed;
      }

      f.x += f.vx * dt;
      f.z += f.vz * dt;
      this._constrainToRoad(f, cfg.fishRoadMargin, danger ? 1 : 0.96);
      f.y = 7 + Math.sin(time * 4.6 + f.bobPhase) * f.bobAmp * (1 + f.panic * 1.35);

      this._writeFishRender(i, f, time);
    }

    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.fishMesh.instanceMatrix.needsUpdate = true;
    if (this.fishMesh.instanceColor) this.fishMesh.instanceColor.needsUpdate = true;
  }

  _respawnFish(f) {
    const spawn = this._spawnPoint();
    const speed = this.config.normalMaxSpeed * (0.5 + Math.random() * 0.6);
    f.x = spawn.x;
    f.z = spawn.z;
    f.vx = spawn.dirX * speed;
    f.vz = spawn.dirZ * speed;
    f.state = "danger";
    f.panic = 0.42;
    f.caught = 0;
    f.side = Math.random() > 0.5 ? 1 : -1;
  }

  _writeHiddenFish(i) {
    this.positions[i * 3] = 0;
    this.positions[i * 3 + 1] = -9999;
    this.positions[i * 3 + 2] = 0;
    this.colors[i * 3] = 0;
    this.colors[i * 3 + 1] = 0;
    this.colors[i * 3 + 2] = 0;
    this.dummy.position.set(0, -9999, 0);
    this.dummy.scale.set(0.001, 0.001, 0.001);
    this.dummy.updateMatrix();
    this.fishMesh.setMatrixAt(i, this.dummy.matrix);
    this.fishMesh.setColorAt(i, this.hiddenColor);
  }

  _writeFishRender(i, f, time) {
    this.positions[i * 3] = f.x;
    this.positions[i * 3 + 1] = f.y;
    this.positions[i * 3 + 2] = f.z;

    const pulse = 0.9 + Math.sin(time * (6.0 + f.panic * 7.0) + f.bobPhase) * 0.12;
    const panic = Math.min(1, f.panic);
    this.renderColor.copy(f.baseColor).lerp(this.hotColor, panic * 0.72).lerp(this.whiteColor, Math.max(0, panic - 0.62) * 0.55);
    const b = f.bright * pulse * (1 + panic * 0.85);
    this.colors[i * 3] = this.renderColor.r * b;
    this.colors[i * 3 + 1] = this.renderColor.g * b;
    this.colors[i * 3 + 2] = this.renderColor.b * b;

    const heading = Math.hypot(f.vx, f.vz) > 0.001 ? Math.atan2(-f.vz, f.vx) : 0;
    const s = 0.86 + panic * 0.42;
    this.dummy.position.set(f.x, f.y, f.z);
    this.dummy.rotation.set(0, heading, 0);
    this.dummy.scale.set(s, s, s);
    this.dummy.updateMatrix();
    this.fishMesh.setMatrixAt(i, this.dummy.matrix);
    this.fishMesh.setColorAt(i, this.renderColor);
  }
}

function makeGlow(THREE) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.22, "rgba(200,248,255,0.95)");
  grd.addColorStop(0.55, "rgba(110,225,255,0.4)");
  grd.addColorStop(1, "rgba(110,225,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
