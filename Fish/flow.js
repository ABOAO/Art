// flow.js — Fish (小魚) / Predator (大魚) interaction.
//
// Small fish can either stream near the road graph like traffic or free-swim
// through the open map. The big fish
// searches for the densest visible school, steers toward that centre, then
// switches into a short strike when it gets close. A captured fish disappears
// briefly and respawns, while nearby fish panic, split, and regroup.

const DEFAULTS = {
  fishCount: 260,

  simulationRadius: 560,
  freeSwim: false,
  initialClusterRadius: 240,
  predatorInitialClusterRadius: 150,
  roadHalfWidth: 22,
  fishRoadMargin: 3.5,
  predatorRoadMargin: 8,
  mapEdgePadding: 10,
  mapPadding: 28,
  mapBoundaryAvoidDistance: 92,

  buildingAvoidDistance: 58,
  predatorBuildingAvoidDistance: 28,
  buildingCollisionRadius: 12,
  predatorCollisionRadius: 2.2,
  predatorNavigationRadius: 2.2,
  predatorStrikeNavigationRadius: 1.6,
  // Visual glow stays full-sized; movement and collision use the tiny core above.
  predatorHeadSize: 24,
  predatorHaloSize: 90,
  predatorTrailSize: 22,
  buildingAvoidWeight: 11.5,
  predatorBuildingAvoidWeight: 2.7,
  predatorWallFollowDistance: 24,
  predatorWallFollowDuration: 0.7,
  predatorWallFollowWeight: 0.92,
  predatorWallFollowPush: 0.24,
  spawnBuildingClearance: 20,
  predatorSpawnBuildingClearance: 5,
  collisionSkin: 2.5,
  collisionIterations: 8,
  unstickSearchRadius: 130,
  obstacleGridSize: 120,
  terrainClearance: 6,        // 魚群貼著地形(象山)表面上方飛掠的高度餘裕

  neighborRadius: 78,
  separationRadius: 24,
  dangerRadius: 198,
  safeRadius: 292,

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
  predatorVisionRadius: 1350,
  predatorLockDuration: 5,
  predatorWanderSpeed: 38,
  predatorWanderAcceleration: 30,
  predatorWanderRadius: 560,
  predatorWanderTargetInterval: 2.65,
  predatorWanderArriveRadius: 82,
  predatorWanderTurn: 1.05,
  predatorLeadTime: 0.86,
  predatorStrikeLeadTime: 0.38,
  strikeRadius: 250,
  strikeDuration: 0.78,
  captureRadius: 26,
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
    this.roadBounds = this._buildMapBounds(graph);
    this.mapBounds = this.roadBounds;
    this.mapCenter = {
      x: (this.mapBounds.minX + this.mapBounds.maxX) / 2,
      z: (this.mapBounds.minZ + this.mapBounds.maxZ) / 2,
    };
    this.spawnCenter = (
      Number.isFinite(graph?.spawnCenter?.x) &&
      Number.isFinite(graph?.spawnCenter?.z)
    ) ? graph.spawnCenter : this.mapCenter;
    this._initObstacleCache(graph?.obstacles || graph?.buildings || []);
    this._initTerrain(graph?.terrain);

    const cfg = this.config;
    this.fishes = [];
    for (let i = 0; i < cfg.fishCount; i++) {
      const spawn = this._spawnPoint({
        centered: true,
        radius: cfg.initialClusterRadius,
        collisionRadius: cfg.buildingCollisionRadius,
        clearance: cfg.spawnBuildingClearance,
      });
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
        bright: 0.82 + Math.random() * 0.78,
      });
    }

    const predatorSpawn = this._spawnPoint({
      centered: true,
      radius: cfg.predatorInitialClusterRadius,
      collisionRadius: this._predatorPathRadius(false),
      clearance: cfg.predatorSpawnBuildingClearance,
    });
    this.predator = {
      x: predatorSpawn.x,
      z: predatorSpawn.z,
      y: 28,
      vx: predatorSpawn.dirX * cfg.predatorMaxSpeed * 0.35,
      vz: predatorSpawn.dirZ * cfg.predatorMaxSpeed * 0.35,
      lockFish: null,
      lockTimer: 0,
      focusFish: null,
      wanderTarget: null,
      wanderTimer: 0,
      wanderHeading: Math.atan2(predatorSpawn.dirZ, predatorSpawn.dirX),
      wallFollowT: 0,
      wallNx: 0,
      wallNz: 0,
      strikeT: 0,
      captureCooldown: 0,
      flash: 0,
      heading: 0,
      cruiseAng: Math.random() * Math.PI * 2,
      trail: [],
    };

    this.scares = [];
    this.dummy = new THREE.Object3D();
    this._prevScratch = { x: 0, z: 0 };
    // spatial hash for fish-fish neighbor lookups (head map + linked indices)
    this._fishGridHead = new Map();
    this._fishGridNext = new Int32Array(this.fishes.length);

    this._initFishRender(THREE, scene);
    this._initPredatorRender(THREE, scene);
  }

  _spawnPoint(options = {}) {
    const cfg = this.config;
    const collisionRadius = options.collisionRadius ?? cfg.buildingCollisionRadius;
    const clearance = options.clearance ?? cfg.spawnBuildingClearance;
    if (cfg.freeSwim) {
      const b = this.mapBounds || this.roadBounds;
      if (options.centered) {
        const center = options.center || this.spawnCenter || this.mapCenter || { x: 0, z: 0 };
        const radius = Math.max(20, options.radius || cfg.initialClusterRadius);
        for (let attempt = 0; attempt < 190; attempt++) {
          const a = Math.random() * Math.PI * 2;
          const grow = attempt < 110 ? 1 : 1.55;
          const r = Math.sqrt(Math.random()) * radius * grow;
          const x = center.x + Math.cos(a) * r;
          const z = center.z + Math.sin(a) * r;
          if (x < b.minX + cfg.mapPadding || x > b.maxX - cfg.mapPadding || z < b.minZ + cfg.mapPadding || z > b.maxZ - cfg.mapPadding) continue;
          if (!this._isOpenPoint(x, z, collisionRadius, clearance)) continue;
          const dir = Math.random() * Math.PI * 2;
          return { x, z, dirX: Math.cos(dir), dirZ: Math.sin(dir) };
        }
      }

      for (let attempt = 0; attempt < 130; attempt++) {
        const x = b.minX + cfg.mapPadding + Math.random() * Math.max(1, b.maxX - b.minX - cfg.mapPadding * 2);
        const z = b.minZ + cfg.mapPadding + Math.random() * Math.max(1, b.maxZ - b.minZ - cfg.mapPadding * 2);
        if (!this._isOpenPoint(x, z, collisionRadius, clearance)) continue;
        const a = Math.random() * Math.PI * 2;
        return { x, z, dirX: Math.cos(a), dirZ: Math.sin(a) };
      }

      const fallbackCenter = options.center || this.spawnCenter || this.mapCenter || { x: 0, z: 0 };
      const fallback =
        this._findNearbyOpenPoint(fallbackCenter.x, fallbackCenter.z, collisionRadius, 0) ||
        this._findNearbyOpenPoint(this.mapCenter.x, this.mapCenter.z, collisionRadius, 0);
      if (fallback) {
        const a = Math.random() * Math.PI * 2;
        return { x: fallback.x, z: fallback.z, dirX: Math.cos(a), dirZ: Math.sin(a) };
      }
    }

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

  _buildMapBounds(graph) {
    const b = graph?.bounds;
    if (
      Number.isFinite(b?.minX) &&
      Number.isFinite(b?.maxX) &&
      Number.isFinite(b?.minZ) &&
      Number.isFinite(b?.maxZ)
    ) {
      return { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ };
    }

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

  _initObstacleCache(rawObstacles) {
    const gridSize = this.config.obstacleGridSize;
    this.obstacles = (Array.isArray(rawObstacles) ? rawObstacles : [])
      .map((raw) => {
        const points = (raw.points || [])
          .map((p) => Array.isArray(p) ? { x: p[0], z: p[1] } : { x: p.x, z: p.z })
          .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.z));
        if (points.length < 3) return null;
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        let cx = 0, cz = 0;
        for (const p of points) {
          minX = Math.min(minX, p.x);
          maxX = Math.max(maxX, p.x);
          minZ = Math.min(minZ, p.z);
          maxZ = Math.max(maxZ, p.z);
          cx += p.x;
          cz += p.z;
        }
        return { points, minX, maxX, minZ, maxZ, cx: cx / points.length, cz: cz / points.length, stamp: 0 };
      })
      .filter(Boolean);

    this.obstacleGridSize = gridSize;
    // numeric cell keys (ix * 65536 + iz) avoid per-query string building
    this.obstacleGrid = new Map();
    this._obstacleQueryStamp = 0;
    this._obstacleScratch = [];
    for (const obstacle of this.obstacles) {
      const minCellX = Math.floor(obstacle.minX / gridSize);
      const maxCellX = Math.floor(obstacle.maxX / gridSize);
      const minCellZ = Math.floor(obstacle.minZ / gridSize);
      const maxCellZ = Math.floor(obstacle.maxZ / gridSize);
      for (let ix = minCellX; ix <= maxCellX; ix++) {
        for (let iz = minCellZ; iz <= maxCellZ; iz++) {
          const key = ix * 65536 + iz;
          if (!this.obstacleGrid.has(key)) this.obstacleGrid.set(key, []);
          this.obstacleGrid.get(key).push(obstacle);
        }
      }
    }
  }

  // ---- terrain (象山) -------------------------------------------------------
  // Landmark domes the fish must ride *over*, not pass *through*. Each entry is
  // an ellipse (cx,cz + rotated semi-axes ax/az) with a peaked dome profile.
  // Pre-compute the rotation and inverse axes so the per-frame height query is
  // a couple of multiplies.
  _initTerrain(terrain) {
    this.terrain = (Array.isArray(terrain) ? terrain : [])
      .filter((t) => t && t.ax > 0 && t.az > 0 && t.peak > 0)
      .map((t) => {
        const rot = t.rot ?? 0;
        return {
          cx: t.cx, cz: t.cz, peak: t.peak,
          cos: Math.cos(-rot), sin: Math.sin(-rot),
          invAx: 1 / t.ax, invAz: 1 / t.az,
        };
      });
  }

  // Highest terrain surface at (x, z) across all domes, or 0 if clear. A conic
  // profile peak·(1−r) tracks 象山's tree-canopy cone, so a fish lifted to this
  // height skims just over the treetops at every radius — on top, never inside.
  _terrainHeight(x, z) {
    let h = 0;
    for (const t of this.terrain) {
      const dx = x - t.cx, dz = z - t.cz;
      // into the dome's local (un-rotated) frame
      const lx = (dx * t.cos - dz * t.sin) * t.invAx;
      const lz = (dx * t.sin + dz * t.cos) * t.invAz;
      const r2 = lx * lx + lz * lz;
      if (r2 >= 1) continue;
      const y = t.peak * (1 - Math.sqrt(r2));
      if (y > h) h = y;
    }
    return h;
  }

  // Returns a shared scratch array, valid until the next call. Dedup uses a
  // per-query stamp on each obstacle instead of allocating a Set every call —
  // this runs several times per fish per frame.
  _obstacleCandidates(x, z, radius) {
    const out = this._obstacleScratch;
    out.length = 0;
    if (!this.obstacles.length) return out;
    const gridSize = this.obstacleGridSize || 120;
    const stamp = ++this._obstacleQueryStamp;
    const minCellX = Math.floor((x - radius) / gridSize);
    const maxCellX = Math.floor((x + radius) / gridSize);
    const minCellZ = Math.floor((z - radius) / gridSize);
    const maxCellZ = Math.floor((z + radius) / gridSize);
    for (let ix = minCellX; ix <= maxCellX; ix++) {
      for (let iz = minCellZ; iz <= maxCellZ; iz++) {
        const bucket = this.obstacleGrid.get(ix * 65536 + iz);
        if (!bucket) continue;
        for (const obstacle of bucket) {
          if (obstacle.stamp === stamp) continue;
          obstacle.stamp = stamp;
          out.push(obstacle);
        }
      }
    }
    return out;
  }

  _pointInPolygon(x, z, points) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i];
      const b = points[j];
      const crosses = ((a.z > z) !== (b.z > z)) &&
        (x < (b.x - a.x) * (z - a.z) / ((b.z - a.z) || 1e-9) + a.x);
      if (crosses) inside = !inside;
    }
    return inside;
  }

  _nearestObstacleEdge(x, z, points) {
    let bestX = x;
    let bestZ = z;
    let bestD2 = Infinity;
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const sx = b.x - a.x;
      const sz = b.z - a.z;
      const l2 = sx * sx + sz * sz;
      const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((x - a.x) * sx + (z - a.z) * sz) / l2)) : 0;
      const px = a.x + sx * t;
      const pz = a.z + sz * t;
      const dx = x - px;
      const dz = z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestX = px;
        bestZ = pz;
      }
    }
    return { x: bestX, z: bestZ, dist: Math.sqrt(bestD2) };
  }

  _buildingContact(x, z, radius, avoidDistance = radius) {
    let hit = false;
    let bestPush = 0;
    let bestNx = 0;
    let bestNz = 0;
    let fx = 0;
    let fz = 0;
    let insideAny = false;
    const scanRadius = Math.max(radius, avoidDistance) + 6;

    for (const obstacle of this._obstacleCandidates(x, z, scanRadius)) {
      if (
        x < obstacle.minX - scanRadius ||
        x > obstacle.maxX + scanRadius ||
        z < obstacle.minZ - scanRadius ||
        z > obstacle.maxZ + scanRadius
      ) continue;

      const inside = this._pointInPolygon(x, z, obstacle.points);
      const nearest = this._nearestObstacleEdge(x, z, obstacle.points);
      let dx = x - nearest.x;
      let dz = z - nearest.z;
      let dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < 1e-6) {
        dx = x - obstacle.cx;
        dz = z - obstacle.cz;
        dist = Math.sqrt(dx * dx + dz * dz) || 1;
      }

      let nx = dx / dist;
      let nz = dz / dist;
      if (inside) {
        nx = -nx;
        nz = -nz;
        insideAny = true;
        const push = nearest.dist + radius + 1.5;
        if (push > bestPush) {
          hit = true;
          bestPush = push;
          bestNx = nx;
          bestNz = nz;
        }
        fx += nx * 2.2;
        fz += nz * 2.2;
      } else {
        if (nearest.dist < radius) {
          const push = radius - nearest.dist + 1.5;
          if (push > bestPush) {
            hit = true;
            bestPush = push;
            bestNx = nx;
            bestNz = nz;
          }
        }
        if (nearest.dist < avoidDistance) {
          const s = Math.pow(1 - nearest.dist / Math.max(1, avoidDistance), 1.7);
          fx += nx * s;
          fz += nz * s;
        }
      }
    }

    const fl = Math.sqrt(fx * fx + fz * fz);
    if (fl > 1) {
      fx /= fl;
      fz /= fl;
    }
    return { hit, inside: insideAny, nx: bestNx, nz: bestNz, push: bestPush, fx, fz };
  }

  _buildingAvoidance(x, z, avoidDistance, radius = 0) {
    const contact = this._buildingContact(x, z, radius, avoidDistance);
    return { x: contact.fx, z: contact.fz };
  }

  _predatorPathRadius(strike = false) {
    const cfg = this.config;
    const base = Number.isFinite(cfg.predatorNavigationRadius)
      ? cfg.predatorNavigationRadius
      : cfg.predatorCollisionRadius;
    const strikeRadius = Number.isFinite(cfg.predatorStrikeNavigationRadius)
      ? cfg.predatorStrikeNavigationRadius
      : base;
    return Math.max(1.5, strike ? Math.min(base, strikeRadius) : base);
  }

  _mapBoundaryAvoidance(x, z, distance) {
    const b = this.mapBounds || this.roadBounds;
    const d = Math.max(1, distance);
    let fx = 0;
    let fz = 0;

    const left = x - b.minX;
    const right = b.maxX - x;
    const top = z - b.minZ;
    const bottom = b.maxZ - z;

    if (left < d) fx += Math.pow(1 - Math.max(0, left) / d, 1.7);
    if (right < d) fx -= Math.pow(1 - Math.max(0, right) / d, 1.7);
    if (top < d) fz += Math.pow(1 - Math.max(0, top) / d, 1.7);
    if (bottom < d) fz -= Math.pow(1 - Math.max(0, bottom) / d, 1.7);

    const l = Math.hypot(fx, fz);
    if (l > 1) {
      fx /= l;
      fz /= l;
    }
    return { x: fx, z: fz };
  }

  _contactNormal(contact) {
    if (!contact) return null;
    let nx = contact.hit ? contact.nx : contact.fx;
    let nz = contact.hit ? contact.nz : contact.fz;
    const l = Math.hypot(nx, nz);
    if (l < 1e-5) return null;
    return { x: nx / l, z: nz / l, strength: contact.hit || contact.inside ? 1 : l };
  }

  _applyPredatorWallFollow(p, tx, tz, maxSpeed, maxAccel, dt, contact) {
    const cfg = this.config;
    const normal = this._contactNormal(contact);
    if (normal) {
      const intoWall = p.vx * normal.x + p.vz * normal.z < maxSpeed * 0.08;
      if (contact.hit || contact.inside || (normal.strength > 0.18 && intoWall)) {
        p.wallFollowT = cfg.predatorWallFollowDuration;
        p.wallNx = normal.x;
        p.wallNz = normal.z;
      }
    }

    if (p.wallFollowT <= 0) return;

    const nl = Math.hypot(p.wallNx, p.wallNz);
    if (nl < 1e-5) return;
    const nx = p.wallNx / nl;
    const nz = p.wallNz / nl;
    let tangentX = -nz;
    let tangentZ = nx;
    const desiredX = tx - p.x;
    const desiredZ = tz - p.z;
    if (tangentX * desiredX + tangentZ * desiredZ < 0) {
      tangentX = -tangentX;
      tangentZ = -tangentZ;
    }

    const wallSpeed = maxSpeed * (p.strikeT > 0 ? 0.82 : 0.92);
    const targetVx = tangentX * wallSpeed + nx * wallSpeed * cfg.predatorWallFollowPush;
    const targetVz = tangentZ * wallSpeed + nz * wallSpeed * cfg.predatorWallFollowPush;
    let sx = targetVx - p.vx;
    let sz = targetVz - p.vz;
    const sl = Math.hypot(sx, sz);
    const limit = maxAccel * cfg.predatorWallFollowWeight;
    if (sl > limit) {
      sx = (sx / sl) * limit;
      sz = (sz / sl) * limit;
    }
    p.vx += sx * dt;
    p.vz += sz * dt;
  }

  _isOpenPoint(x, z, radius, clearance = 0) {
    const b = this.mapBounds || this.roadBounds;
    const edge = Math.max(1, radius);
    if (x < b.minX + edge || x > b.maxX - edge || z < b.minZ + edge || z > b.maxZ - edge) return false;
    const safeRadius = radius + Math.max(0, clearance);
    const contact = this._buildingContact(x, z, safeRadius, safeRadius);
    return !contact.hit && !contact.inside;
  }

  _findNearbyOpenPoint(x, z, radius, clearance = 0) {
    if (this._isOpenPoint(x, z, radius, clearance)) return { x, z };
    const cfg = this.config;
    const maxR = Math.max(24, cfg.unstickSearchRadius);
    const rings = 9;
    const steps = 24;
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let ring = 1; ring <= rings; ring++) {
      const dist = (maxR * ring) / rings;
      for (let i = 0; i < steps; i++) {
        const a = i * golden + ring * 0.43;
        const p = this._clampToMapBounds(x + Math.cos(a) * dist, z + Math.sin(a) * dist);
        if (this._isOpenPoint(p.x, p.z, radius, clearance)) return p;
      }
    }
    return null;
  }

  _deflectFromContact(mover, contact) {
    const nx = contact?.nx || 0;
    const nz = contact?.nz || 0;
    if (Math.hypot(nx, nz) < 1e-6) {
      mover.vx *= -0.18;
      mover.vz *= -0.18;
      return;
    }
    const into = mover.vx * nx + mover.vz * nz;
    if (into < 0) {
      mover.vx -= nx * into * 1.65;
      mover.vz -= nz * into * 1.65;
    }
    const tx = -nz;
    const tz = nx;
    const slide = mover.vx * tx + mover.vz * tz;
    mover.vx = tx * slide * 0.72 + nx * 4.5;
    mover.vz = tz * slide * 0.72 + nz * 4.5;
  }

  _constrainToOpenMap(mover, radius, previous = null) {
    const cfg = this.config;
    let collided = false;
    let returnedContact = null;
    const bounded = this._clampToMapBounds(mover.x, mover.z);
    if (bounded.x !== mover.x) {
      mover.x = bounded.x;
      mover.vx *= -0.25;
    }
    if (bounded.z !== mover.z) {
      mover.z = bounded.z;
      mover.vz *= -0.25;
    }

    let lastContact = null;
    for (let i = 0; i < cfg.collisionIterations; i++) {
      const contact = this._buildingContact(mover.x, mover.z, radius, radius + cfg.collisionSkin);
      if (!contact.hit) break;
      lastContact = contact;
      returnedContact = contact;
      collided = true;
      mover.x += contact.nx * (contact.push + cfg.collisionSkin);
      mover.z += contact.nz * (contact.push + cfg.collisionSkin);
      this._deflectFromContact(mover, contact);
      const rebound = this._clampToMapBounds(mover.x, mover.z);
      mover.x = rebound.x;
      mover.z = rebound.z;
    }

    const blocked = this._buildingContact(mover.x, mover.z, radius, radius + cfg.collisionSkin);
    if (blocked.hit || blocked.inside) {
      collided = true;
      returnedContact = blocked.hit ? blocked : lastContact;
      const previousOpen = previous && this._isOpenPoint(previous.x, previous.z, radius, 0);
      const fallback = previousOpen
        ? previous
        : this._findNearbyOpenPoint(previous?.x ?? mover.x, previous?.z ?? mover.z, radius, cfg.collisionSkin);
      if (fallback) {
        mover.x = fallback.x;
        mover.z = fallback.z;
      }
      this._deflectFromContact(mover, blocked.hit ? blocked : lastContact);
    }
    return { collided, contact: returnedContact || lastContact };
  }

  _clampToMapBounds(x, z) {
    const b = this.mapBounds || this.roadBounds;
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
      size: 9,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      sizeAttenuation: true,
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);

    this.glow = new THREE.Points(this.geo, new THREE.PointsMaterial({
      size: 32,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      sizeAttenuation: true,
    }));
    this.glow.frustumCulled = false;
    scene.add(this.glow);

    const fishGeo = makeFishGeometry(THREE);
    this.fishMesh = new THREE.InstancedMesh(
      fishGeo,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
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
    this.predatorCold = new THREE.Color(0x80dce9);
    this.predatorHot = new THREE.Color(0xff3d34);
    this.predatorHeadCold = new THREE.Color(0xf5fbff);
    this.predatorHeadHot = new THREE.Color(0xffb1a5);

    const group = new THREE.Group();
    this.predatorGroup = group;
    this.predatorMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const body = new THREE.Mesh(this.fishMesh.geometry, this.predatorMaterial);
    body.scale.setScalar(3.2);
    group.add(body);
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
        depthTest: true,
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
      size: cfg.predatorHeadSize,
      map: this._glowTex,
      color: 0xffffff,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      sizeAttenuation: true,
    }));
    this.head.frustumCulled = false;
    this.head.renderOrder = 43;
    scene.add(this.head);

    this.headHalo = new THREE.Points(headGeo, new THREE.PointsMaterial({
      size: cfg.predatorHaloSize,
      map: this._glowTex,
      color: 0xdff7ff,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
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
    this.trailGeo.setDrawRange(0, 0);
    this.trailGeo.setAttribute("position", new THREE.BufferAttribute(this.trailPos, 3));
    this.trailGeo.setAttribute("color", new THREE.BufferAttribute(this.trailCol, 3));
    this.trailObj = new THREE.Points(this.trailGeo, new THREE.PointsMaterial({
      size: cfg.predatorTrailSize,
      map: this._glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.15,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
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
  // predator targeting: lock onto a single visible fish to chase
  // ----------------------------------------------------------------------- //
  _pickLockTarget(exclude = null) {
    const cfg = this.config;
    const p = this.predator;
    const visionRadius = Number.isFinite(cfg.predatorVisionRadius) ? cfg.predatorVisionRadius : Infinity;
    const vision2 = visionRadius * visionRadius;
    let best = null;
    let bestD2 = Infinity;
    for (const f of this.fishes) {
      if (f.caught > 0 || f === exclude) continue;
      const dx = f.x - p.x;
      const dz = f.z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > vision2) continue;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = f;
      }
    }
    return best;
  }

  _predictOpenPoint(x, z, vx, vz, lead, radius) {
    const predicted = this._clampToMapBounds(x + vx * lead, z + vz * lead);
    if (!this.config.freeSwim) {
      const road = this._nearestRoadPoint(predicted.x, predicted.z);
      return road ? { x: road.x, z: road.z } : predicted;
    }
    if (this._isOpenPoint(predicted.x, predicted.z, radius, 0)) return predicted;
    return this._findNearbyOpenPoint(predicted.x, predicted.z, radius, 0) || predicted;
  }

  _predictFishTarget(fish, hunterX, hunterZ, strike) {
    const cfg = this.config;
    const dx = fish.x - hunterX;
    const dz = fish.z - hunterZ;
    const dist = Math.hypot(dx, dz);
    const hunterSpeed = strike ? cfg.predatorStrikeSpeed : cfg.predatorMaxSpeed;
    const fishSpeed = Math.hypot(fish.vx, fish.vz);
    const maxLead = strike ? cfg.predatorStrikeLeadTime : cfg.predatorLeadTime;
    const lead = Math.min(maxLead, Math.max(0.1, dist / Math.max(1, hunterSpeed + fishSpeed * 0.35)));
    return this._predictOpenPoint(fish.x, fish.z, fish.vx, fish.vz, lead, this._predatorPathRadius(strike));
  }

  _pickPredatorWanderTarget() {
    const cfg = this.config;
    const p = this.predator;
    const radius = Math.max(160, cfg.predatorWanderRadius);
    const pathRadius = this._predatorPathRadius(false);
    const arrive = cfg.predatorWanderArriveRadius;

    if (
      p.wanderTarget &&
      p.wanderTimer > 0 &&
      Math.hypot(p.wanderTarget.x - p.x, p.wanderTarget.z - p.z) > arrive
    ) {
      return p.wanderTarget;
    }

    p.wanderTimer = cfg.predatorWanderTargetInterval * (0.65 + Math.random() * 0.75);
    const speed = Math.hypot(p.vx, p.vz);
    const currentHeading = speed > 2 ? Math.atan2(p.vz, p.vx) : (p.wanderHeading ?? p.cruiseAng);
    p.wanderHeading = currentHeading + (Math.random() - 0.5) * cfg.predatorWanderTurn;

    if (!cfg.freeSwim && this.roadCache.length) {
      const near = this._nearestRoadPoint(p.x, p.z);
      const e = near
        ? this.roadCache.reduce((best, road) => {
            const mx = (road.a.x + road.b.x) * 0.5;
            const mz = (road.a.z + road.b.z) * 0.5;
            const d2 = (mx - p.x) ** 2 + (mz - p.z) ** 2;
            return !best || d2 < best.d2 ? { road, d2 } : best;
          }, null)?.road
        : this.roadCache[Math.floor(Math.random() * this.roadCache.length)];
      const t = 0.08 + Math.random() * 0.84;
      p.wanderTarget = { x: e.a.x + e.dx * t, z: e.a.z + e.dz * t };
      return p.wanderTarget;
    }

    for (let attempt = 0; attempt < 56; attempt++) {
      const nearCurrent = attempt < 44;
      const base = nearCurrent ? p : this.mapCenter;
      const turn = attempt < 30
        ? (Math.random() - 0.5) * cfg.predatorWanderTurn * 1.15
        : Math.random() * Math.PI * 2;
      const a = nearCurrent ? p.wanderHeading + turn : turn;
      const dist = radius * (attempt < 30 ? 0.46 + Math.random() * 0.42 : 0.18 + Math.random() * 0.9);
      const candidate = this._clampToMapBounds(
        base.x + Math.cos(a) * dist,
        base.z + Math.sin(a) * dist
      );
      const open = this._isOpenPoint(candidate.x, candidate.z, pathRadius, 0)
        ? candidate
        : this._findNearbyOpenPoint(candidate.x, candidate.z, pathRadius, 0);
      if (open && Math.hypot(open.x - p.x, open.z - p.z) > arrive * 0.7) {
        p.wanderTarget = open;
        p.wanderHeading = Math.atan2(open.z - p.z, open.x - p.x);
        return p.wanderTarget;
      }
    }

    p.wanderTarget =
      this._findNearbyOpenPoint(this.mapCenter.x, this.mapCenter.z, pathRadius, 0) ||
      this._clampToMapBounds(this.mapCenter.x, this.mapCenter.z);
    return p.wanderTarget;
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

    p.lockTimer = Math.max(0, p.lockTimer - dt);
    p.wanderTimer = Math.max(0, p.wanderTimer - dt);
    p.wallFollowT = Math.max(0, p.wallFollowT - dt);

    // Lock onto a single fish and chase it for up to predatorLockDuration
    // seconds. If the locked fish is caught or the timer runs out without a
    // capture, switch to a different fish. With no fish in sight, wander.
    if (p.lockFish && p.lockFish.caught > 0) p.lockFish = null;
    if (!p.lockFish || p.lockTimer <= 0) {
      const next = this._pickLockTarget(p.lockFish) || (p.lockFish && p.lockFish.caught <= 0 ? p.lockFish : null);
      p.lockFish = next;
      p.lockTimer = next ? cfg.predatorLockDuration : 0;
    }

    // Burst into a strike once the locked fish is within striking range.
    p.focusFish = p.lockFish;
    if (p.lockFish && p.captureCooldown <= 0) {
      const fd = Math.hypot(p.lockFish.x - p.x, p.lockFish.z - p.z);
      if (fd < cfg.strikeRadius) p.strikeT = Math.max(p.strikeT, cfg.strikeDuration);
    }

    let tx;
    let tz;
    let wandering = false;
    if (p.lockFish && p.lockFish.caught <= 0) {
      const intercept = this._predictFishTarget(p.lockFish, p.x, p.z, p.strikeT > 0);
      tx = intercept.x;
      tz = intercept.z;
    } else {
      const wander = this._pickPredatorWanderTarget();
      tx = wander.x;
      tz = wander.z;
      wandering = true;
    }

    const dx = tx - p.x;
    const dz = tz - p.z;
    const dl = Math.hypot(dx, dz) || 1;
    const strike = p.strikeT > 0;
    const predatorRadius = this._predatorPathRadius(strike);
    const maxSpeed = strike ? cfg.predatorStrikeSpeed : wandering ? cfg.predatorWanderSpeed : cfg.predatorMaxSpeed;
    const maxAccel = strike ? cfg.predatorStrikeAcceleration : wandering ? cfg.predatorWanderAcceleration : cfg.predatorAcceleration;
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

    const wallContact = this._buildingContact(
      p.x,
      p.z,
      predatorRadius,
      Math.max(cfg.predatorBuildingAvoidDistance, cfg.predatorWallFollowDistance)
    );
    p.vx += wallContact.fx * maxAccel * cfg.predatorBuildingAvoidWeight * dt;
    p.vz += wallContact.fz * maxAccel * cfg.predatorBuildingAvoidWeight * dt;
    this._applyPredatorWallFollow(p, tx, tz, maxSpeed, maxAccel, dt, wallContact);

    const boundaryAvoid = this._mapBoundaryAvoidance(p.x, p.z, cfg.mapBoundaryAvoidDistance + predatorRadius * 1.8);
    const boundaryWeight = strike ? 0.72 : 1.08;
    p.vx += boundaryAvoid.x * maxAccel * boundaryWeight * dt;
    p.vz += boundaryAvoid.z * maxAccel * boundaryWeight * dt;

    const predatorRoad = cfg.freeSwim ? null : this._nearestRoadPoint(p.x, p.z);
    if (!cfg.freeSwim && predatorRoad) {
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

    const prevPredator = this._prevScratch;
    prevPredator.x = p.x;
    prevPredator.z = p.z;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    const collision = cfg.freeSwim
      ? this._constrainToOpenMap(p, predatorRadius, prevPredator)
      : null;
    if (!cfg.freeSwim) this._constrainToRoad(p, cfg.predatorRoadMargin, 1);
    if (collision?.collided && collision.contact) {
      const normal = this._contactNormal(collision.contact);
      if (normal) {
        p.wallFollowT = cfg.predatorWallFollowDuration;
        p.wallNx = normal.x;
        p.wallNz = normal.z;
      }
    }
    const predGround = this.terrain.length ? this._terrainHeight(p.x, p.z) : 0;
    p.y = Math.max(28, predGround + cfg.terrainClearance + 6) +
      Math.sin(time * 3.0) * 3.0 + (strike ? 4.0 : 0);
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
    if (p.focusFish === f) p.focusFish = null;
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

    this.predatorGroup.position.set(p.x, p.y, p.z);
    this.predatorGroup.rotation.y = p.heading;
    this.predatorMaterial.color.copy(this.predatorCold).lerp(this.predatorHot, hot);
    const scale = 1 + hot * 0.16;
    this.predatorGroup.scale.set(scale, scale, scale);

    this.captureRing.position.set(p.x, 2.2, p.z);
    this.captureRing.material.opacity = 0.055 + hot * 0.12;
    this.captureRing.material.color.set(hot > 0.1 ? 0xff6b5a : 0x7fefff);

    const forwardX = Math.cos(p.heading) * scale, forwardZ = -Math.sin(p.heading) * scale;
    this.headPos[0] = p.x + forwardX * 12;
    this.headPos[1] = p.y + 1.5;
    this.headPos[2] = p.z + forwardZ * 12;
    this.headGeo.attributes.position.needsUpdate = true;
    this.head.material.color.copy(this.predatorHeadCold).lerp(this.predatorHeadHot, hot);
    this.head.material.opacity = 0.25 + hot * 0.12;
    this.headHalo.material.color.copy(this.predatorHeadCold).lerp(this.predatorHeadHot, hot);
    this.headHalo.material.opacity = 0.17 + hot * 0.13;

    const tailX = p.x - forwardX * 17, tailZ = p.z - forwardZ * 17;
    const latest = p.trail[0];
    if (!latest || Math.hypot(tailX - latest.x, p.y - latest.y, tailZ - latest.z) >= 3) {
      p.trail.unshift({ x: tailX, y: p.y, z: tailZ, hot, time });
      if (p.trail.length > this.trailN) p.trail.pop();
    }
    while (p.trail.length && time - p.trail[p.trail.length - 1].time > 0.8) p.trail.pop();
    this.trailGeo.setDrawRange(0, p.trail.length);
    for (let i = 0; i < p.trail.length; i++) {
      const q = p.trail[i];
      this.trailPos[i * 3] = q.x;
      this.trailPos[i * 3 + 1] = q.y;
      this.trailPos[i * 3 + 2] = q.z;
      const a = (1 - (time - q.time) / 0.8) * (1 - i / this.trailN) * 0.75;
      this.trailCol[i * 3] = a * (1.08 + (q.hot || 0) * 0.95);
      this.trailCol[i * 3 + 1] = a * (1 - (q.hot || 0) * 0.28);
      this.trailCol[i * 3 + 2] = a * (1 - (q.hot || 0) * 0.34);
    }
    this.trailGeo.attributes.position.needsUpdate = true;
    this.trailGeo.attributes.color.needsUpdate = true;
  }

  _dangerSources(whale) {
    const cfg = this.config;
    const strikeHeat = Math.min(1, this.predator.strikeT / Math.max(0.001, cfg.strikeDuration));
    const list = [{
      x: this.predator.x,
      z: this.predator.z,
      radius: cfg.dangerRadius + strikeHeat * 42,
      safeRadius: cfg.safeRadius + strikeHeat * 36,
      weight: 1.0 + strikeHeat * 0.32,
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

    // Rebuild the neighbor hash once per frame so each fish only scans its
    // 3x3 surrounding cells instead of every other fish (O(N·k) vs O(N²)).
    const cellSize = cfg.neighborRadius;
    const gridHead = this._fishGridHead;
    const gridNext = this._fishGridNext;
    gridHead.clear();
    for (let i = 0; i < fishes.length; i++) {
      const f = fishes[i];
      if (f.caught > 0) continue;
      const key = Math.floor(f.x / cellSize) * 65536 + Math.floor(f.z / cellSize);
      const prev = gridHead.get(key);
      gridNext[i] = prev === undefined ? -1 : prev;
      gridHead.set(key, i);
    }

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
      let escx = 0;
      let escz = 0;
      for (const d of dangers) {
        const dx = f.x - d.x;
        const dz = f.z - d.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < nearestDanger) {
          nearestDanger = dist;
          safeDistance = d.safeRadius || cfg.safeRadius;
        }
        if (dist < d.radius) {
          const s = (1 - dist / d.radius) * d.weight;
          if (s > strongestDanger) strongestDanger = s;
          if (dist > 1e-6) {
            const e = Math.pow(1 - dist / d.radius, 1.35) * d.weight;
            const inv = 1 / dist;
            escx += dx * inv * e - dz * inv * e * cfg.tangentEscapeWeight * f.side;
            escz += dz * inv * e + dx * inv * e * cfg.tangentEscapeWeight * f.side;
          }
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
      const cellX = Math.floor(f.x / cellSize);
      const cellZ = Math.floor(f.z / cellSize);
      for (let gx = cellX - 1; gx <= cellX + 1; gx++) {
        for (let gz = cellZ - 1; gz <= cellZ + 1; gz++) {
          let j = gridHead.get(gx * 65536 + gz);
          if (j === undefined) continue;
          for (; j !== -1; j = gridNext[j]) {
            if (j === i) continue;
            const g = fishes[j];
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
        }
      }

      let cohx = 0;
      let cohz = 0;
      if (cnt > 0) {
        const tx = cx / cnt - f.x;
        const tz = cz / cnt - f.z;
        const l = Math.sqrt(tx * tx + tz * tz) || 1;
        cohx = tx / l;
        cohz = tz / l;
      }

      let alx = 0;
      let alz = 0;
      if (cnt > 0) {
        const ax = avx / cnt;
        const az = avz / cnt;
        const l = Math.sqrt(ax * ax + az * az) || 1;
        alx = ax / l;
        alz = az / l;
      }

      let rx = Math.random() * 2 - 1;
      let rz = Math.random() * 2 - 1;
      const rl = Math.hypot(rx, rz) || 1;
      rx /= rl;
      rz /= rl;

      const boundaryAvoid = this._mapBoundaryAvoidance(
        f.x,
        f.z,
        cfg.mapBoundaryAvoidDistance * (danger ? 1.18 : 1)
      );
      const bx = boundaryAvoid.x;
      const bz = boundaryAvoid.z;

      const obstacleAvoid = this._buildingAvoidance(
        f.x,
        f.z,
        cfg.buildingAvoidDistance + f.panic * 18,
        cfg.buildingCollisionRadius
      );

      let roadx = 0;
      let roadz = 0;
      let rax = 0;
      let raz = 0;
      const road = cfg.freeSwim ? null : this._nearestRoadPoint(f.x, f.z);
      if (!cfg.freeSwim && road) {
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
      const wRoad = cfg.freeSwim ? 0 : (danger ? cfg.dangerRoadPullWeight : cfg.roadPullWeight);
      const wRoadAli = cfg.freeSwim ? 0 : (danger ? cfg.dangerRoadAlignWeight : cfg.roadAlignWeight);
      if (!cfg.freeSwim && danger && road) {
        const roadEscape = this._roadDirectionAwayFrom(road, this.predator.x, this.predator.z);
        escx = escx * 0.2 + roadEscape.x * Math.max(0.25, strongestDanger);
        escz = escz * 0.2 + roadEscape.z * Math.max(0.25, strongestDanger);
      }

      f.ax = cohx * wCoh + sepx * wSep + alx * wAli + escx * wEsc + rx * cfg.randomWeight + bx * wBnd + roadx * wRoad + rax * wRoadAli + obstacleAvoid.x * cfg.buildingAvoidWeight;
      f.az = cohz * wCoh + sepz * wSep + alz * wAli + escz * wEsc + rz * cfg.randomWeight + bz * wBnd + roadz * wRoad + raz * wRoadAli + obstacleAvoid.z * cfg.buildingAvoidWeight;

      f.vx += f.ax * dt;
      f.vz += f.az * dt;
      const maxSpeed = cfg.normalMaxSpeed * (1 - f.panic) + cfg.escapeMaxSpeed * f.panic;
      const sp = Math.sqrt(f.vx * f.vx + f.vz * f.vz);
      if (sp > maxSpeed) {
        f.vx = (f.vx / sp) * maxSpeed;
        f.vz = (f.vz / sp) * maxSpeed;
      }

      const prevFish = this._prevScratch;
      prevFish.x = f.x;
      prevFish.z = f.z;
      f.x += f.vx * dt;
      f.z += f.vz * dt;
      if (cfg.freeSwim) this._constrainToOpenMap(f, cfg.buildingCollisionRadius, prevFish);
      else this._constrainToRoad(f, cfg.fishRoadMargin, danger ? 1 : 0.96);
      const fishBob = Math.sin(time * 4.6 + f.bobPhase) * f.bobAmp * (1 + f.panic * 1.35);
      // ride over 象山 instead of through it: never below the surface + clearance
      const fishGround = this.terrain.length ? this._terrainHeight(f.x, f.z) : 0;
      f.y = Math.max(7, fishGround + cfg.terrainClearance) + fishBob;

      this._writeFishRender(i, f, time);
    }

    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.fishMesh.instanceMatrix.needsUpdate = true;
    if (this.fishMesh.instanceColor) this.fishMesh.instanceColor.needsUpdate = true;
  }

  _respawnFish(f) {
    const spawn = this._spawnPoint({
      collisionRadius: this.config.buildingCollisionRadius,
      clearance: this.config.spawnBuildingClearance,
    });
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
    const b = f.bright * pulse * (1.38 + panic * 1.0);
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

// A tapered body and split tail keep the silhouette legible from above and at street level.
function makeFishGeometry(THREE) {
  const positions = [];
  const colors = [];
  function facet(a, b, c, shade) {
    positions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) colors.push(shade, shade, shade);
  }
  const nose = [6.8, 0, 0], neck = [-3.8, 0, 0];
  const bodyRing = [[1.5, 1.8, 0], [1.5, 0, 2.1], [1.5, -1.6, 0], [1.5, 0, -2.1]];
  const tones = [0.95, 0.58, 0.48, 0.78];
  bodyRing.forEach((edge, i) => {
    const next = bodyRing[(i + 1) % bodyRing.length];
    facet(nose, edge, next, tones[i]);
    facet(neck, next, edge, tones[i] * 0.8);
  });
  const fork = [-5.6, 0, 0];
  for (const side of [-1, 1]) {
    facet(neck, fork, [-7.6, 1.35 * side, 2.1 * side], 0.8);
    facet([1.4, 0, 1.2 * side], [-1.7, -0.45, 3.4 * side], [-1.6, 0, side], 0.57);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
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
