// city.js — Xinyi District (信義計畫區) around Taipei 101.
// Returns extruded buildings (instanced), a ground "satellite" texture,
// and the road graph used by the fish-school flow.

import { REAL_MAP } from "./realMapData.js";

const REAL_MAP_EDGE_MARGIN = 72;

export function buildCity(THREE) {
  return buildRealCity(THREE);
}

function buildProceduralCity(THREE) {
  const group = new THREE.Group();

  // Xinyi's grid is rotated roughly NE; tilt the whole grid for character.
  const theta = -0.42; // radians
  const cu = Math.cos(theta), su = Math.sin(theta);
  const U = new THREE.Vector2(cu, su);   // along avenues
  const V = new THREE.Vector2(-su, cu);  // along cross-streets

  const nA = 12;            // avenue count
  const nB = 12;            // cross-street count
  const spacing = 120;      // block pitch
  const roadHalf = 22;      // half road width (Xinyi's wide planned boulevards)
  const span = (nA - 1) * spacing;
  const worldSize = span + spacing * 1.4;

  // ---- node grid -----------------------------------------------------------
  const nodes = [];         // nodes[i][j] = {x, z, i, j}
  const cx0 = -span / 2, cz0 = -span / 2;
  for (let i = 0; i < nA; i++) {
    nodes[i] = [];
    for (let j = 0; j < nB; j++) {
      const a = i * spacing + cx0;
      const b = j * spacing + cz0;
      const x = a * U.x + b * V.x;
      const z = a * U.y + b * V.y;
      nodes[i][j] = { x, z, i, j };
    }
  }

  // ---- road graph edges ----------------------------------------------------
  const edges = [];
  for (let i = 0; i < nA; i++) {
    for (let j = 0; j < nB; j++) {
      if (i < nA - 1) edges.push([nodes[i][j], nodes[i + 1][j]]);
      if (j < nB - 1) edges.push([nodes[i][j], nodes[i][j + 1]]);
    }
  }

  // main boulevards — Xinyi's wide signature avenues (信義路 / 松智路 / 松高路)
  const boulevards = [
    [nodes[6][0], nodes[6][nB - 1]],
    [nodes[3][0], nodes[3][nB - 1]],
    [nodes[0][3], nodes[nA - 1][3]],
    [nodes[0][7], nodes[nA - 1][7]],
  ];

  // ---- a park (Sun Yat-sen Memorial area, NW) and 101 cell ------------------
  const parkCells = new Set(["2,9", "3,9", "2,10", "3,10"]);
  // Taipei 101 sits toward the south-central part of the district.
  const tower101 = nodes[6][3];

  // ---- ground "satellite" texture -----------------------------------------
  const TS = 2048;
  const tex = document.createElement("canvas");
  tex.width = tex.height = TS;
  const g = tex.getContext("2d");

  // base: dark asphalt / night ground
  g.fillStyle = "#0a0d14";
  g.fillRect(0, 0, TS, TS);

  const worldToTex = (x, z) => [
    ((x + worldSize / 2) / worldSize) * TS,
    ((z + worldSize / 2) / worldSize) * TS,
  ];

  paintSatelliteNoise(g, TS);
  drawRoadBeds(g, edges, boulevards, roadHalf, worldSize, TS, worldToTex);

  // rooftop palette — muted night satellite tones
  const roofPalette = [
    "#54595f", "#5f656e", "#474d57", "#665f56", "#586670",
    "#6c6258", "#5a606a", "#4d5763", "#675c4e", "#5c645c",
  ];

  // collect building placements while drawing parcels
  const buildings = []; // {x, z, w, d, h, color, rot}

  function rand(seed) { // deterministic-ish
    const s = Math.sin(seed * 12.9898) * 43758.5453;
    return s - Math.floor(s);
  }

  let cellSeed = 1;
  for (let i = 0; i < nA - 1; i++) {
    for (let j = 0; j < nB - 1; j++) {
      const key = `${i},${j}`;
      const c0 = nodes[i][j], c1 = nodes[i + 1][j], c2 = nodes[i + 1][j + 1], c3 = nodes[i][j + 1];
      const cxm = (c0.x + c2.x) / 2, czm = (c0.z + c2.z) / 2;

      if (parkCells.has(key)) {
        // green park parcel
        g.fillStyle = "#1a2b1a";
        fillQuad(g, c0, c1, c2, c3, roadHalf, worldToTex);
        drawParkDetails(g, cxm, czm, spacing, theta, worldToTex, () => rand(cellSeed++));
        // tree dots
        for (let t = 0; t < 26; t++) {
          const rx = cxm + (rand(cellSeed++) - 0.5) * spacing * 0.7;
          const rz = czm + (rand(cellSeed++) - 0.5) * spacing * 0.7;
          const [tx, tz] = worldToTex(rx, rz);
          g.fillStyle = rand(cellSeed++) > 0.5 ? "#243a22" : "#2c4628";
          g.beginPath();
          g.arc(tx, tz, 6 + rand(cellSeed++) * 8, 0, Math.PI * 2);
          g.fill();
        }
        continue;
      }

      // parcel rooftop fill
      const roof = roofPalette[Math.floor(rand(cellSeed++) * roofPalette.length)];
      g.fillStyle = roof;
      fillQuad(g, c0, c1, c2, c3, roadHalf, worldToTex);
      drawParcelRoofDetails(g, cxm, czm, spacing, theta, worldToTex, roof, () => rand(cellSeed++));

      // distance-to-center → taller toward middle / toward 101
      const dCenter = Math.hypot(cxm, czm);
      const d101 = Math.hypot(cxm - tower101.x, czm - tower101.z);
      const centrality = Math.max(0, 1 - dCenter / (span * 0.62));
      const near101 = Math.max(0, 1 - d101 / (spacing * 3.4));

      // leave an open plaza around 101 for the signature landmark cluster
      if (d101 < spacing * 1.7) continue;

      // split parcel into 1-3 buildings
      const subN = 1 + Math.floor(rand(cellSeed++) * 3);
      for (let s = 0; s < subN; s++) {
        const ox = (rand(cellSeed++) - 0.5) * spacing * 0.42;
        const oz = (rand(cellSeed++) - 0.5) * spacing * 0.42;
        const w = spacing * (0.22 + rand(cellSeed++) * 0.26);
        const d = spacing * (0.22 + rand(cellSeed++) * 0.26);
        const baseH = 14 + rand(cellSeed++) * 34;
        // rise steeply toward the 101 cluster, mid-rise carpet elsewhere
        const h = baseH + centrality * 90 + Math.pow(near101, 1.4) * 300 * (0.5 + rand(cellSeed++) * 0.5);
        const shade = 1.05 + rand(cellSeed++) * 0.6;
        const col = new THREE.Color(roof).multiplyScalar(shade);
        buildings.push({ x: cxm + ox, z: czm + oz, w, d, h, color: col, rot: theta });
      }
    }
  }

  drawRoadMarkings(g, edges, boulevards, nodes, roadHalf, worldSize, TS, worldToTex, theta);

  // 信義商圈 night-glow pooled on the ground around 101
  {
    const [tx, tz] = worldToTex(tower101.x, tower101.z);
    const rad = (spacing * 2.8 / worldSize) * TS;
    const rg = g.createRadialGradient(tx, tz, 0, tx, tz, rad);
    rg.addColorStop(0, "rgba(126,158,190,0.20)");
    rg.addColorStop(0.5, "rgba(120,150,180,0.08)");
    rg.addColorStop(1, "rgba(120,150,180,0)");
    g.fillStyle = rg;
    g.beginPath(); g.arc(tx, tz, rad, 0, Math.PI * 2); g.fill();
  }

  const groundTex = new THREE.CanvasTexture(tex);
  groundTex.colorSpace = THREE.SRGBColorSpace;
  groundTex.anisotropy = 8;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(worldSize, worldSize),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.95, metalness: 0.0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  // ---- instanced buildings -------------------------------------------------
  const box = new THREE.BoxGeometry(1, 1, 1);
  box.translate(0, 0.5, 0); // base at y=0
  const mat = new THREE.MeshStandardMaterial({
    roughness: 0.72, metalness: 0.14,
    emissive: 0x141b28, emissiveIntensity: 0.85,
  });
  const inst = new THREE.InstancedMesh(box, mat, buildings.length);
  inst.castShadow = true;
  inst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  buildings.forEach((b, idx) => {
    dummy.position.set(b.x, 0, b.z);
    dummy.rotation.set(0, b.rot, 0);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.updateMatrix();
    inst.setMatrixAt(idx, dummy.matrix);
    inst.setColorAt(idx, b.color);
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  group.add(inst);

  // window-light specks: a second instanced set of small emissive quads
  addWindowLights(THREE, group, buildings, theta);
  addRoofSkinPatches(THREE, group, buildings, theta);
  addRooftopEquipment(THREE, group, buildings, theta);
  addTrafficLightThreads(THREE, group, edges, theta);

  // ---- Taipei 101 ----------------------------------------------------------
  group.add(buildTower101(THREE, tower101, theta));

  // ---- 信義 skyline cluster (Nan Shan Plaza, office towers, malls) ----------
  group.add(buildLandmarks(THREE, tower101, U, V, theta));

  // ---- 象山 Elephant Mountain rising behind 101 ----------------------------
  group.add(buildElephantMountain(THREE, tower101, U, V));

  // City Hall — long low slab NE of 101
  const hall = nodes[8][7];
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(spacing * 1.5, 46, spacing * 0.7),
    new THREE.MeshStandardMaterial({ color: 0x4a4d55, roughness: 0.7, metalness: 0.1 })
  );
  slab.position.set(hall.x, 23, hall.z);
  slab.rotation.y = theta;
  slab.castShadow = true;
  group.add(slab);

  return { group, nodes, edges, worldSize, theta, tower101, groundTex, roadHalf };
}

function buildRealCity(THREE) {
  const map = REAL_MAP;
  const group = new THREE.Group();
  const bounds = realMapBounds(map);
  const worldSize = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) + REAL_MAP_EDGE_MARGIN;
  const mapCenter = {
    x: (bounds.minX + bounds.maxX) / 2,
    z: (bounds.minZ + bounds.maxZ) / 2,
  };
  const roadHalf = 18;

  // 4096px ≈ 每公尺 2.3px;整張貼圖鋪滿 1.7km 街區,2048 在中低空會糊掉
  const TS = 4096;
  const tex = document.createElement("canvas");
  tex.width = tex.height = TS;
  const g = tex.getContext("2d");

  g.fillStyle = "#090d14";
  g.fillRect(0, 0, TS, TS);

  const worldToTexFor = (S) => (x, z) => [
    ((x - mapCenter.x + worldSize / 2) / worldSize) * S,
    ((z - mapCenter.z + worldSize / 2) / worldSize) * S,
  ];
  const worldToTex = worldToTexFor(TS);

  paintSatelliteNoise(g, TS);
  drawRealLanduse(g, map.landuse, worldSize, TS, worldToTex);
  drawRealTrees(g, map.landuse, worldSize, TS, worldToTex);
  drawRealRoadBeds(g, map.roads, worldSize, TS, worldToTex);
  drawRealRoadMarkings(g, map.roads, worldSize, TS, worldToTex);
  drawRealCrosswalks(g, map.roads, worldSize, TS, worldToTex);
  drawRealBuildingFootprints(g, map.buildings, worldSize, TS, worldToTex);

  {
    const [tx, tz] = worldToTex(map.tower101.x, map.tower101.z);
    const rad = (260 / worldSize) * TS;
    const rg = g.createRadialGradient(tx, tz, 0, tx, tz, rad);
    rg.addColorStop(0, "rgba(126,180,190,0.22)");
    rg.addColorStop(0.52, "rgba(98,138,170,0.08)");
    rg.addColorStop(1, "rgba(98,138,170,0)");
    g.fillStyle = rg;
    g.beginPath();
    g.arc(tx, tz, rad, 0, Math.PI * 2);
    g.fill();
  }

  const groundTex = new THREE.CanvasTexture(tex);
  groundTex.colorSpace = THREE.SRGBColorSpace;
  groundTex.anisotropy = 16;

  // 路燈光暈自發光層:沿車道灑鈉燈色光點與光帶,夜裡路網自己會亮,
  // 不吃月光方向,也讓陰影區的街道保有城市光感。
  const GS = 2048;
  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = glowCanvas.height = GS;
  const glowCtx = glowCanvas.getContext("2d");
  drawStreetGlow(glowCtx, map, worldSize, GS, worldToTexFor(GS));
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  glowTex.anisotropy = 8;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(worldSize, worldSize),
    new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.96,
      metalness: 0.0,
      emissive: 0xffffff,
      emissiveMap: glowTex,
      emissiveIntensity: 0.62,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(mapCenter.x, 0, mapCenter.z);
  ground.receiveShadow = true;
  group.add(ground);

  // 重要地標:用辨識度高的客製量體取代同位置的 OSM 方塊擠出
  // (南山廣場斜冠塔、台北市政府、國父紀念館飛簷、象山)。
  const landmarks = REAL_LANDMARKS.map((L) => ({ ...L, mesh: buildLandmarkModel(THREE, L) }));
  const underLandmark = (b) => {
    const c = polyCentroid(b.points);
    return landmarks.some((L) => L.clearR > 0 && Math.hypot(c[0] - L.x, c[1] - L.z) < L.clearR);
  };
  const shownBuildings = map.buildings.filter((b) => !underLandmark(b));

  group.add(buildRealBuildingMesh(THREE, shownBuildings));

  addRealWindowLights(THREE, group, shownBuildings);
  addRealTrafficLightThreads(THREE, group, map.roads);

  const towerRot = map.tower101.rot ?? 0.02;
  const tower = buildTower101(THREE, map.tower101, towerRot);
  group.add(tower);

  // 台北101購物中心裙樓 —— OSM 來源裡 101 同名足跡被塔樓判定吸收,
  // 先以近似量體補上(實體約 5-6 層,接在塔樓東北側、松智路以西)。
  const MALL = { x: 25, z: -80, w: 130, d: 140, h: 36 };
  const mall = makeMall(THREE, { w: MALL.w, d: MALL.d, h: MALL.h });
  mall.position.set(MALL.x, 0, MALL.z);
  mall.rotation.y = towerRot;
  group.add(mall);

  for (const L of landmarks) group.add(L.mesh);

  // 地形罩(象山):魚群據此貼著山面上方飛掠,不會鑽進山體
  const terrain = landmarks
    .filter((L) => L.mesh.userData.terrain)
    .map((L) => ({ cx: L.x, cz: L.z, rot: L.rot ?? 0, ...L.mesh.userData.terrain }));

  const edges = realRoadEdges(map.roads);
  return {
    group,
    nodes: [],
    edges,
    worldSize,
    theta: 0,
    tower101: map.tower101,
    bounds,
    terrain,
    obstacles: [
      ...shownBuildings.map((b) => ({ id: b.id, points: b.points, height: b.height })),
      rectObstacle("taipei-101", map.tower101.x, map.tower101.z, 40, 40, towerRot, 508),
      rectObstacle("taipei-101-mall", MALL.x, MALL.z, MALL.w / 2 + 4, MALL.d / 2 + 4, towerRot, MALL.h),
      ...landmarks
        .filter((L) => L.obW > 0)
        .map((L) => rectObstacle(L.id, L.x, L.z, L.obW / 2 + 4, L.obD / 2 + 4, L.rot ?? 0.02, L.obH)),
    ],
    groundTex,
    roadHalf,
    setTowerText: tower.userData.setText,
    source: map.source,
  };
}

function rectObstacle(id, cx, cz, hw, hd, rot, height) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const corners = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ];
  return {
    id,
    height,
    points: corners.map(([x, z]) => [
      cx + x * c - z * s,
      cz + x * s + z * c,
    ]),
  };
}

function realMapBounds(map) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const visit = (p) => {
    minX = Math.min(minX, p[0]);
    maxX = Math.max(maxX, p[0]);
    minZ = Math.min(minZ, p[1]);
    maxZ = Math.max(maxZ, p[1]);
  };
  for (const collection of [map.roads, map.buildings, map.landuse]) {
    for (const item of collection) for (const p of item.points) visit(p);
  }
  visit([map.tower101.x, map.tower101.z]);
  return { minX, maxX, minZ, maxZ };
}

function realRoadEdges(roads) {
  const edges = [];
  for (const road of roads) {
    if (!road.flow) continue;
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1];
      const b = road.points[i];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 8) continue;
      edges.push([{ x: a[0], z: a[1] }, { x: b[0], z: b[1] }]);
    }
  }
  return edges;
}

function drawPath(g, points, w2t) {
  if (!points.length) return;
  const [x0, y0] = w2t(points[0][0], points[0][1]);
  g.beginPath();
  g.moveTo(x0, y0);
  for (let i = 1; i < points.length; i++) {
    const [x, y] = w2t(points[i][0], points[i][1]);
    g.lineTo(x, y);
  }
}

function drawPolygon(g, points, w2t) {
  if (points.length < 3) return;
  const [x0, y0] = w2t(points[0][0], points[0][1]);
  g.beginPath();
  g.moveTo(x0, y0);
  for (let i = 1; i < points.length; i++) {
    const [x, y] = w2t(points[i][0], points[i][1]);
    g.lineTo(x, y);
  }
  g.closePath();
}

function drawRealLanduse(g, landuse, worldSize, texSize, w2t) {
  for (const area of landuse) {
    const kind = area.kind;
    if (kind === "water") g.fillStyle = "rgba(10,24,36,0.74)";
    else if (kind === "forest" || kind === "wood") g.fillStyle = "rgba(20,43,24,0.62)";
    else if (kind === "park" || kind === "garden" || kind === "grass") g.fillStyle = "rgba(30,58,33,0.52)";
    else g.fillStyle = "rgba(26,40,30,0.22)";
    drawPolygon(g, area.points, w2t);
    g.fill();
  }

  const tw = (wu) => (wu / worldSize) * texSize;
  g.save();
  g.strokeStyle = "rgba(108,145,118,0.18)";
  g.lineWidth = tw(2);
  for (const area of landuse) {
    if (area.kind !== "park" && area.kind !== "garden" && area.kind !== "grass") continue;
    drawPolygon(g, area.points, w2t);
    g.stroke();
  }
  g.restore();
}

const WALK_KINDS = new Set(["footway", "path", "steps", "pedestrian"]);

function drawRealRoadBeds(g, roads, worldSize, texSize, w2t) {
  const tw = (wu) => (wu / worldSize) * texSize;
  // 步道與車道分開:步道細、暖灰、鋪最底;車道依寬度由窄到寬疊,
  // 幹道最後畫,路口才會呈現「大路蓋過巷子」的正確層級。
  const walk = roads.filter((r) => WALK_KINDS.has(r.kind));
  const drive = roads.filter((r) => !WALK_KINDS.has(r.kind)).sort((a, b) => a.width - b.width);
  const layers = [
    { scale: 1.45, color: "rgba(3,7,12,0.96)" },
    { scale: 1.08, color: "rgba(16,23,32,0.96)" },
    { scale: 0.72, color: "rgba(35,45,56,0.72)" },
  ];

  g.save();
  g.lineCap = "round";
  g.lineJoin = "round";

  for (const road of walk) {
    g.strokeStyle = road.kind === "pedestrian"
      ? "rgba(104,99,88,0.5)"
      : road.kind === "steps" ? "rgba(120,112,98,0.4)" : "rgba(90,86,76,0.34)";
    g.lineWidth = Math.max(1, tw(Math.min(road.width, 7) * 0.9));
    drawPath(g, road.points, w2t);
    g.stroke();
  }

  for (const layer of layers) {
    for (const road of drive) {
      g.strokeStyle = layer.color;
      g.lineWidth = Math.max(1, tw(road.width * layer.scale));
      drawPath(g, road.points, w2t);
      g.stroke();
    }
  }
  g.restore();
}

// 以相鄰線段法線平均的方式平移折線後描邊(路緣線、車道線用)
function strokeOffsetPath(g, points, offset, w2t) {
  if (points.length < 2) return;
  const off = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    off.push([points[i][0] - (dz / len) * offset, points[i][1] + (dx / len) * offset]);
  }
  drawPath(g, off, w2t);
  g.stroke();
}

function drawRealRoadMarkings(g, roads, worldSize, texSize, w2t) {
  const tw = (wu) => (wu / worldSize) * texSize;
  g.save();
  g.lineCap = "round";
  g.lineJoin = "round";

  // 路緣線:車道邊緣一對淡淡的實線,拉近時道路輪廓不再是模糊漸層
  g.strokeStyle = "rgba(175,196,216,0.09)";
  g.lineWidth = Math.max(1, tw(1.3));
  for (const road of roads) {
    if (road.width < 14 || WALK_KINDS.has(road.kind)) continue;
    strokeOffsetPath(g, road.points, road.width * 0.44, w2t);
    strokeOffsetPath(g, road.points, -road.width * 0.44, w2t);
  }

  for (const road of roads) {
    if (road.width < 18 || WALK_KINDS.has(road.kind)) continue;

    if (road.width >= 30) {
      // 幹道:台灣式雙黃分向線 + 兩側白虛線車道線
      g.strokeStyle = "rgba(255,208,110,0.20)";
      g.lineWidth = Math.max(1, tw(1.5));
      g.setLineDash([]);
      strokeOffsetPath(g, road.points, 1.1, w2t);
      strokeOffsetPath(g, road.points, -1.1, w2t);

      g.strokeStyle = "rgba(190,215,240,0.11)";
      g.lineWidth = Math.max(1, tw(1.6));
      g.setLineDash([tw(12), tw(10)]);
      strokeOffsetPath(g, road.points, road.width * 0.22, w2t);
      strokeOffsetPath(g, road.points, -road.width * 0.22, w2t);
      g.setLineDash([]);
    } else {
      g.strokeStyle = "rgba(150,185,220,0.13)";
      g.lineWidth = Math.max(1, tw(2.0));
      g.setLineDash([tw(15), tw(12)]);
      drawPath(g, road.points, w2t);
      g.stroke();
      g.setLineDash([]);
    }
  }
  g.restore();
}

// ---- 斑馬線:主要道路的路口自動擺行人穿越道 -------------------------------
// OSM 的路在路口會斷成多條 way(端點相接),所以用「端點聚類」找路口:
// 收集主要道路兩端的位置與朝向,14m 內視為同一路口,≥3 支路才算交叉口。
function drawRealCrosswalks(g, roads, worldSize, texSize, w2t) {
  const majors = roads.filter(
    (r) => r.width >= 16 && (r.kind === "trunk" || r.kind === "primary" || r.kind === "secondary" || r.kind === "tertiary")
  );

  const arms = [];
  for (const r of majors) {
    const P = r.points;
    if (P.length < 2) continue;
    const total = P.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0), 0);
    arms.push({ p: P[0], dir: [P[1][0] - P[0][0], P[1][1] - P[0][1]], w: r.width, len: total });
    const n = P.length - 1;
    arms.push({ p: P[n], dir: [P[n - 1][0] - P[n][0], P[n - 1][1] - P[n][1]], w: r.width, len: total });
  }

  const clusters = [];
  for (const a of arms) {
    let c = clusters.find((c) => Math.hypot(c.x - a.p[0], c.z - a.p[1]) < 14);
    if (!c) {
      c = { x: a.p[0], z: a.p[1], arms: [] };
      clusters.push(c);
    }
    c.arms.push(a);
  }

  g.save();
  g.fillStyle = "rgba(212,226,238,0.17)";
  for (const junction of clusters) {
    if (junction.arms.length < 3) continue;
    const maxW = Math.max(...junction.arms.map((a) => a.w));

    // 平行分向道(雙向道拆成兩條 way)朝向幾乎相同,合併成一支再畫
    const merged = [];
    for (const a of junction.arms) {
      const len = Math.hypot(a.dir[0], a.dir[1]) || 1;
      const ux = a.dir[0] / len, uz = a.dir[1] / len;
      const same = merged.find((m) => m.ux * ux + m.uz * uz > 0.86);
      if (same) {
        same.w = Math.max(same.w, a.w);
        same.len = Math.max(same.len, a.len);
      } else {
        merged.push({ ux, uz, w: a.w, len: a.len });
      }
    }

    for (const arm of merged) {
      const gap = maxW / 2 + 5.5;
      if (arm.len < gap + 8) continue; // 支路太短,畫出去會越過下一個路口
      const cx = junction.x + arm.ux * gap;
      const cz = junction.z + arm.uz * gap;
      const rot = Math.atan2(arm.uz, arm.ux);
      const span = arm.w * 0.82;
      const stripes = Math.max(4, Math.floor(span / 2.1));
      for (let k = 0; k < stripes; k++) {
        const off = (k - (stripes - 1) / 2) * (span / stripes);
        fillOrientedRect(g, cx - arm.uz * off, cz + arm.ux * off, 3.4, 1.05, rot, w2t);
      }
    }
  }
  g.restore();
}

// ---- 公園、綠地灑樹冠 ----------------------------------------------------
function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1];
    const xj = pts[j][0], zj = pts[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function polyArea(pts) {
  let area = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    area += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  }
  return Math.abs(area) / 2;
}

function drawRealTrees(g, landuse, worldSize, texSize, w2t) {
  const GREEN = { wood: 55, forest: 55, park: 150, garden: 190, recreation_ground: 260, grass: 420 };
  const tw = (wu) => (wu / worldSize) * texSize;
  let seed = 7;
  const rnd = () => { const s = Math.sin(seed++ * 12.9898) * 43758.5453; return s - Math.floor(s); };

  for (const area of landuse) {
    const per = GREEN[area.kind];
    if (!per) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of area.points) {
      minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
      minZ = Math.min(minZ, p[1]); maxZ = Math.max(maxZ, p[1]);
    }
    let n = Math.min(320, Math.floor(polyArea(area.points) / per));
    let tries = n * 10;
    while (n > 0 && tries-- > 0) {
      const x = minX + rnd() * (maxX - minX);
      const z = minZ + rnd() * (maxZ - minZ);
      if (!pointInPoly(x, z, area.points)) continue;
      n--;
      const [tx, tz] = w2t(x, z);
      const r = Math.max(1.5, tw(2.0 + rnd() * 2.8));
      g.fillStyle = "rgba(5,9,7,0.4)";
      g.beginPath(); g.arc(tx + r * 0.4, tz + r * 0.4, r, 0, Math.PI * 2); g.fill();
      const grad = g.createRadialGradient(tx - r * 0.3, tz - r * 0.3, r * 0.1, tx, tz, r);
      grad.addColorStop(0, rnd() > 0.5 ? "rgba(64,99,56,0.92)" : "rgba(52,88,50,0.92)");
      grad.addColorStop(1, "rgba(20,38,20,0.88)");
      g.fillStyle = grad;
      g.beginPath(); g.arc(tx, tz, r, 0, Math.PI * 2); g.fill();
    }
  }
}

function drawRealBuildingFootprints(g, buildings, worldSize, texSize, w2t) {
  const tw = (wu) => (wu / worldSize) * texSize;

  // 落地陰影(AO):足跡外緣兩圈暗描邊,建築跟地面咬合、不再浮貼
  g.save();
  g.lineJoin = "round";
  g.strokeStyle = "rgba(0,0,0,0.16)";
  g.lineWidth = Math.max(1, tw(7));
  for (const b of buildings) {
    drawPolygon(g, b.points, w2t);
    g.stroke();
  }
  g.strokeStyle = "rgba(0,0,0,0.24)";
  g.lineWidth = Math.max(1, tw(3));
  for (const b of buildings) {
    drawPolygon(g, b.points, w2t);
    g.stroke();
  }
  g.restore();

  for (const b of buildings) {
    const shade = Math.min(0.24, 0.07 + b.height / 700);
    const r = Math.round(80 + b.color[0] * 80);
    const gg = Math.round(86 + b.color[1] * 85);
    const bb = Math.round(92 + b.color[2] * 90);
    g.fillStyle = `rgba(${r},${gg},${bb},${shade})`;
    drawPolygon(g, b.points, w2t);
    g.fill();
  }
}

// ---- 夜間路燈光暈(自發光貼圖) ------------------------------------------
function drawStreetGlow(g, map, worldSize, texSize, w2t) {
  const tw = (wu) => (wu / worldSize) * texSize;
  g.fillStyle = "#000000";
  g.fillRect(0, 0, texSize, texSize);
  g.lineCap = "round";
  g.lineJoin = "round";

  // 沿車道的連續光帶(寬幹道亮、巷道淡)
  for (const road of map.roads) {
    if (WALK_KINDS.has(road.kind) || road.width < 8) continue;
    const major = road.width >= 24;
    g.strokeStyle = major ? "rgba(64,42,18,0.55)" : "rgba(38,26,12,0.45)";
    g.lineWidth = Math.max(1, tw(road.width * 2.2));
    drawPath(g, road.points, w2t);
    g.stroke();
    g.strokeStyle = major ? "rgba(96,64,26,0.5)" : "rgba(52,36,16,0.4)";
    g.lineWidth = Math.max(1, tw(road.width * 1.1));
    drawPath(g, road.points, w2t);
    g.stroke();
  }

  // 路燈點:沿路兩側交錯的鈉燈光斑
  let seed = 3;
  const rnd = () => { const s = Math.sin(seed++ * 12.9898) * 43758.5453; return s - Math.floor(s); };
  for (const road of map.roads) {
    if (WALK_KINDS.has(road.kind) || road.width < 12) continue;
    let lampIdx = 0;
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1], b = road.points[i];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      if (len < 12) continue;
      const nx = -dz / len, nz = dx / len;
      const count = Math.max(1, Math.floor(len / 30));
      for (let k = 0; k < count; k++) {
        const t = (k + 0.5) / count;
        const side = (lampIdx++ % 2 ? 1 : -1) * road.width * 0.42;
        const [tx, tz] = w2t(a[0] + dx * t + nx * side, a[1] + dz * t + nz * side);
        const r = Math.max(2, tw(5.5 + road.width * 0.22));
        const grad = g.createRadialGradient(tx, tz, 0, tx, tz, r);
        const warm = rnd() > 0.22;
        grad.addColorStop(0, warm ? "rgba(255,206,138,0.5)" : "rgba(200,228,255,0.42)");
        grad.addColorStop(0.4, warm ? "rgba(255,166,84,0.16)" : "rgba(140,190,240,0.13)");
        grad.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = grad;
        g.beginPath(); g.arc(tx, tz, r, 0, Math.PI * 2); g.fill();
      }
    }
  }

  // 信義商圈:101 周邊的整片城市光池
  {
    const [tx, tz] = w2t(map.tower101.x, map.tower101.z);
    const rad = tw(320);
    const grad = g.createRadialGradient(tx, tz, 0, tx, tz, rad);
    grad.addColorStop(0, "rgba(120,110,90,0.5)");
    grad.addColorStop(0.5, "rgba(70,62,48,0.22)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.beginPath(); g.arc(tx, tz, rad, 0, Math.PI * 2); g.fill();
  }
}

// 立面貼圖庫 —— ambientCG.com 的實拍 PBR 建築立面(CC0 授權,檔案已收進
// repo 的 textures/,離線可用):Color 當牆面 map、Emission 當夜窗發光。
// repeatW / repeatH 是一張貼圖鋪上牆面後涵蓋的公尺數,依貼圖內的
// 開間 × 樓層數估算,讓窗寬 ~3m、樓高 ~3.2m,跟信義區實際尺度一致。
const FACADE_VARIANTS = [
  { file: "Facade007", repeatW: 78, repeatH: 125, emissive: 1.2 },  // 夜間玻璃帷幕辦公塔
  { file: "Facade009", repeatW: 96, repeatH: 56, emissive: 1.15 },  // 落地窗辦公塔(夜)
  { file: "Facade017", repeatW: 60, repeatH: 54, emissive: 1.0 },   // 暖光辦公樓板
  { file: "Facade013", repeatW: 72, repeatH: 90, emissive: 0.95 },  // 高密度住商混合
  { file: "Facade012", repeatW: 66, repeatH: 80, emissive: 0.9 },   // 公寓窗格
];

function loadFacadeTexture(THREE, file, anisotropy = 8) {
  const tex = new THREE.TextureLoader().load(`textures/${file}`);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

// ---- 知名建築客製立面 ------------------------------------------------------
// 信義區的地標建築逐棟依「真實外觀」設計程序化立面(牆色、開間、樓高、
// 窗型、夜間亮窗色溫都對照實景),依 OSM 名稱精準套用;
// 其餘無名建築維持實拍 PBR 貼圖。repeatW/repeatH 單位是公尺。
//
// window.type: punched 打孔窗 | ribbon 橫帶窗 | curtain 玻璃帷幕(含層間帶)
//            | grid 細格網玻璃 | balcony 綠植陽台 | none 實牆板
const CUSTOM_FACADES = {
  // 新光三越 A4/A8/A9/A11(香堤大道):灰米色石材、大片實牆、窄橫帶窗;
  // 底下兩層是百貨櫥窗亮玻璃。repeatH 蓋滿整棟,櫥窗只會出現在地面層。
  mitsukoshi: {
    repeatW: 36, repeatH: 58.5, floorH: 4.5, bayW: 6,
    wall: "#b5ad9c", joint: "#98907c",
    window: { type: "ribbon", h: 1.0, sill: 2.9, glass: "#141a20" },
    base: { floors: 2, glass: "#161d22", lit: 0.85, colors: ["#fff1d6", "#ffe3b0"] },
    lit: { ratio: 0.26, colors: ["#ffd9a0", "#fff2d8"] },
    rough: 0.8, metal: 0.05, emissive: 0.9,
  },
  // BELLAVITA:歐式古典米白石材、高窗、壁柱、挑高精品櫥窗、暖金光
  bellavita: {
    repeatW: 32.4, repeatH: 50.6, floorH: 4.6, bayW: 5.4,
    wall: "#cec3ab", joint: "#b0a488", pilasterW: 0.7, pilaster: "#dbd1ba",
    window: { type: "punched", w: 2.6, h: 3.0, glass: "#181c20" },
    base: { floors: 1, glass: "#161c22", lit: 0.9, colors: ["#ffe8c0", "#ffdca2"] },
    lit: { ratio: 0.42, colors: ["#ffe0b0", "#ffd090"] },
    rough: 0.75, metal: 0.05, emissive: 1.0,
  },
  // 臺北市政府:米白磁磚、深色橫帶窗(makeCityHall 客製量體使用)
  cityhall: {
    repeatW: 28.8, repeatH: 43.2, floorH: 3.6, bayW: 3.6,
    wall: "#d8d1c0", joint: "#bcb3a0",
    window: { type: "ribbon", h: 1.5, sill: 1.5, glass: "#1a2126" },
    lit: { ratio: 0.3, colors: ["#ffe2b0", "#dcecff"] },
    rough: 0.8, metal: 0.05, emissive: 0.85,
  },
  // 國泰置地廣場/國泰金融中心:深藍綠玻璃帷幕、層間暗帶、冷色辦公光
  cathay: {
    repeatW: 25.6, repeatH: 67.2, floorH: 4.2, bayW: 3.2,
    wall: "#0a121a",
    window: { type: "curtain", glass: "#101f2a", spandrelH: 1.1, spandrel: "#0a121a", mullion: "#1d2e3a" },
    lit: { ratio: 0.3, colors: ["#cfe6ff", "#9fc8e8"] },
    rough: 0.32, metal: 0.5, emissive: 1.1,
  },
  // 微風南山:藍綠玻璃 + 密集垂直遮陽柵
  breeze: {
    repeatW: 24, repeatH: 70.4, floorH: 4.4, bayW: 3.0,
    wall: "#0e1a1e",
    window: { type: "curtain", glass: "#152a30", spandrelH: 0.9, spandrel: "#0e1a1e", mullion: "#233c44", finSpacing: 1.5, fin: "#47626d" },
    lit: { ratio: 0.36, colors: ["#dff2ff", "#bfe2f2"] },
    rough: 0.35, metal: 0.45, emissive: 1.05,
  },
  // 玻璃盒商場(遠東 Garden City、市府轉運站、微風松高):亮暖玻璃
  glassmall: {
    repeatW: 32, repeatH: 27.6, floorH: 4.6, bayW: 4.0,
    wall: "#101c24",
    window: { type: "curtain", glass: "#1b2f3c", spandrelH: 0.7, spandrel: "#101c24", mullion: "#2b4250" },
    lit: { ratio: 0.5, colors: ["#ffe2b8", "#d8ecff"] },
    rough: 0.4, metal: 0.35, emissive: 1.15,
  },
  // 統一國際大樓:淺灰花崗岩格、打孔窗、整齊辦公窗陣
  uni: {
    repeatW: 27.2, repeatH: 31.2, floorH: 3.9, bayW: 3.4,
    wall: "#8d8a82", joint: "#6f6c64",
    window: { type: "punched", w: 2.2, h: 1.9, glass: "#12181e" },
    lit: { ratio: 0.3, colors: ["#ffe5c0", "#e8f2ff"] },
    rough: 0.7, metal: 0.1, emissive: 0.95,
  },
  // 君悅酒店:米白牆、密集方窗、飯店暖房光
  hyatt: {
    repeatW: 23.2, repeatH: 26.4, floorH: 3.3, bayW: 2.9,
    wall: "#cfc6b2", joint: "#b4ab97",
    window: { type: "punched", w: 1.9, h: 1.7, glass: "#14181c" },
    lit: { ratio: 0.45, colors: ["#ffdda6", "#ffe9c8"] },
    rough: 0.8, metal: 0.05, emissive: 1.0,
  },
  // 臺北大巨蛋:銀白金屬殼板、水平接縫、幾乎不透光
  dome: {
    repeatW: 42, repeatH: 19.2, floorH: 3.2, bayW: 7,
    wall: "#aeb6bc", joint: "#868f96",
    window: { type: "none" },
    lit: { ratio: 0.04, colors: ["#dfe9f2", "#cfdbe4"] },
    rough: 0.35, metal: 0.55, emissive: 0.4,
  },
  // 遠百信義A13:深色玻璃 + 細格 LED 網格、零星彩色光
  a13: {
    repeatW: 25.6, repeatH: 25.6, floorH: 4.2, bayW: 3.2,
    wall: "#0e141b",
    window: { type: "grid", glass: "#0e141b", gridStep: 1.6, grid: "#20303c" },
    lit: { ratio: 0.14, colors: ["#7fd7ff", "#ff7fd0", "#cfe6ff", "#cfe6ff"] },
    rough: 0.3, metal: 0.5, emissive: 1.2,
  },
  // 臺北國際會議中心/世貿展覽大樓:紅棕花崗岩、橫帶窗
  ticc: {
    repeatW: 42, repeatH: 26.4, floorH: 4.4, bayW: 7,
    wall: "#7c675a", joint: "#5e4d43",
    window: { type: "ribbon", h: 1.4, sill: 2.5, glass: "#12161a" },
    lit: { ratio: 0.22, colors: ["#ffd9a0", "#ffe9c8"] },
    rough: 0.8, metal: 0.08, emissive: 0.8,
  },
  // 中油大樓/國貿大樓:深褐古銅帷幕、暖色辦公光
  bronze: {
    repeatW: 27.2, repeatH: 31.2, floorH: 3.9, bayW: 3.4,
    wall: "#141009",
    window: { type: "curtain", glass: "#1d150c", spandrelH: 1.0, spandrel: "#141009", mullion: "#2e2517" },
    lit: { ratio: 0.3, colors: ["#ffce8e", "#ffdfae"] },
    rough: 0.4, metal: 0.5, emissive: 1.0,
  },
  // ATT 4 FUN:深色金屬板、夜間霓虹彩光帶
  att: {
    repeatW: 33.6, repeatH: 25.2, floorH: 4.2, bayW: 4.2,
    wall: "#23262b", joint: "#15181c",
    window: { type: "ribbon", h: 1.0, sill: 2.8, glass: "#101418" },
    lit: { ratio: 0.24, colors: ["#ff9ecf", "#8fd8ff", "#ffd9a0"] },
    rough: 0.55, metal: 0.3, emissive: 1.1,
  },
  // 陶朱隱園:每層綠植陽台環繞的深色住宅塔
  tao: {
    repeatW: 36, repeatH: 27, floorH: 4.5, bayW: 6,
    wall: "#10171a",
    window: { type: "balcony", glass: "#10171a", slabH: 0.5, slab: "#6f6f68", foliageH: 1.7 },
    lit: { ratio: 0.12, colors: ["#ffd9a0", "#ffe9c8"] },
    rough: 0.7, metal: 0.1, emissive: 0.7,
  },
  // 富邦信義A25:深色玻璃、暖金色豎框的新總部塔
  fubon: {
    repeatW: 25.6, repeatH: 68.8, floorH: 4.3, bayW: 3.2,
    wall: "#0c1116",
    window: { type: "curtain", glass: "#131a22", spandrelH: 0.8, spandrel: "#0c1116", mullion: "#5c4d30" },
    lit: { ratio: 0.34, colors: ["#ffe9c4", "#dcebff"] },
    rough: 0.3, metal: 0.5, emissive: 1.05,
  },
  // 遠雄系辦公塔(遠雄金融中心/巨蛋大樓/國際中心/洲際酒店):藍綠玻璃帷幕
  farglory: {
    repeatW: 25.6, repeatH: 64, floorH: 4.0, bayW: 3.2,
    wall: "#0f1e24",
    window: { type: "curtain", glass: "#1b3640", spandrelH: 0.9, spandrel: "#0f1e24", mullion: "#2f4d58" },
    lit: { ratio: 0.34, colors: ["#d8f0ff", "#a8d4e8"] },
    rough: 0.32, metal: 0.48, emissive: 1.05,
  },
  // 華銀總行/聯合報大樓:雙層帷幕、白色水平遮陽板
  huanan: {
    repeatW: 24, repeatH: 65.6, floorH: 4.1, bayW: 3.0,
    wall: "#22303a",
    window: { type: "curtain", glass: "#16262e", spandrelH: 0.7, spandrel: "#9db0ba", mullion: "#31434e" },
    lit: { ratio: 0.32, colors: ["#e2f1ff", "#ffe9c4"] },
    rough: 0.35, metal: 0.4, emissive: 1.0,
  },
  // 臺北市議會:80 年代紅棕磁磚、整齊格窗
  council: {
    repeatW: 28.8, repeatH: 30.4, floorH: 3.8, bayW: 3.6,
    wall: "#7a5749", joint: "#5c4036",
    window: { type: "punched", w: 2.3, h: 1.7, glass: "#141a1e" },
    lit: { ratio: 0.22, colors: ["#ffe0ae", "#f2ead2"] },
    rough: 0.8, metal: 0.05, emissive: 0.8,
  },
  // 寒舍艾美酒店:深灰石材格、飯店暖房光
  lemeridien: {
    repeatW: 24.8, repeatH: 28, floorH: 3.5, bayW: 3.1,
    wall: "#57534b", joint: "#3e3a34",
    window: { type: "punched", w: 2.1, h: 1.8, glass: "#12161a" },
    lit: { ratio: 0.4, colors: ["#ffd9a0", "#ffe6bd"] },
    rough: 0.75, metal: 0.08, emissive: 1.0,
  },
  // 克緹國際大樓:米色石材精品辦公、大開窗
  kelti: {
    repeatW: 32, repeatH: 33.6, floorH: 4.2, bayW: 4.0,
    wall: "#c3b9a2", joint: "#a89d85",
    window: { type: "punched", w: 2.6, h: 2.6, glass: "#161c20" },
    lit: { ratio: 0.35, colors: ["#fff0d0", "#ffe2ae"] },
    rough: 0.75, metal: 0.06, emissive: 0.95,
  },
  // 信義豪宅群(琢白/寶徠花園廣場/首席公館):淺色石材、夜裡燈稀
  residence: {
    repeatW: 35.2, repeatH: 28.8, floorH: 3.6, bayW: 4.4,
    wall: "#b9b5ac", joint: "#98948b",
    window: { type: "punched", w: 2.8, h: 2.0, glass: "#12171b" },
    lit: { ratio: 0.14, colors: ["#ffd9a0", "#ffedd0"] },
    rough: 0.8, metal: 0.05, emissive: 0.75,
  },
};

const CUSTOM_FACADE_MATCHERS = [
  { test: /新光三越/, style: "mitsukoshi" },
  { test: /BELLAVITA/i, style: "bellavita" },
  { test: /國泰置地|國泰金融|華新麗華大樓|台北天空塔/, style: "cathay" },
  { test: /微風南山/, style: "breeze" },
  { test: /微風松高|遠東 Garden City|市府轉運站/, style: "glassmall" },
  { test: /統一國際大樓|環球世貿大樓|新光信義金融大樓|信義經貿大樓|大統領經貿廣場/, style: "uni" },
  { test: /君悅/, style: "hyatt" },
  { test: /臺北大巨蛋/, style: "dome" },
  { test: /遠百信義A13/, style: "a13" },
  { test: /國際會議中心|展覽大樓/, style: "ticc" },
  { test: /中油大樓|國貿大樓|震旦國際大樓|世紀金融大廈/, style: "bronze" },
  { test: /ATT 4 FUN|Neo 19/i, style: "att" },
  { test: /陶朱隱園/, style: "tao" },
  { test: /富邦信義A25|信義富邦國際館/, style: "fubon" },
  { test: /遠雄金融中心|遠雄巨蛋大樓|遠雄國際中心|遠雄洲際酒店/, style: "farglory" },
  { test: /華銀總行|聯合報辦公大樓/, style: "huanan" },
  { test: /臺北市議會/, style: "council" },
  { test: /寒舍艾美/, style: "lemeridien" },
  { test: /克緹國際大樓/, style: "kelti" },
  { test: /琢白|寶徠花園廣場|首席公館/, style: "residence" },
];

function customStyleFor(name) {
  if (!name) return null;
  for (const m of CUSTOM_FACADE_MATCHERS) if (m.test.test(name)) return m.style;
  return null;
}

function shadeHex(hex, k) {
  const c = parseHex(hex);
  const cl = clampRgb(c.r * k, c.g * k, c.b * k);
  return `rgb(${cl.r},${cl.g},${cl.b})`;
}

// 依規格畫出一組(牆面 map + 夜窗 emission)canvas 貼圖。
// UV 原點在左下(flipY),所以樓層從 canvas 底部往上排。
function makeCustomFacadeTextures(THREE, spec) {
  const W = 1024, H = 1024;
  const pxX = W / spec.repeatW;
  const pxY = H / spec.repeatH;
  const mapCv = document.createElement("canvas"); mapCv.width = W; mapCv.height = H;
  const emiCv = document.createElement("canvas"); emiCv.width = W; emiCv.height = H;
  const mg = mapCv.getContext("2d");
  const eg = emiCv.getContext("2d");
  let seed = 17;
  const rnd = () => { const s = Math.sin(seed++ * 12.9898) * 43758.5453; return s - Math.floor(s); };

  mg.fillStyle = spec.wall;
  mg.fillRect(0, 0, W, H);
  eg.fillStyle = "#000000";
  eg.fillRect(0, 0, W, H);

  const floors = Math.max(1, Math.round(spec.repeatH / spec.floorH));
  const bays = Math.max(1, Math.round(spec.repeatW / spec.bayW));
  const fh = H / floors;
  const bw = W / bays;
  const win = spec.window;
  const litColor = () => spec.lit.colors[Math.floor(rnd() * spec.lit.colors.length)];

  // 石材/板材的逐格明暗差
  for (let f = 0; f < floors; f++) {
    for (let b = 0; b < bays; b++) {
      mg.fillStyle = shadeHex(spec.wall, 0.95 + rnd() * 0.1);
      mg.fillRect(b * bw, f * fh, bw + 1, fh + 1);
    }
  }

  for (let f = 0; f < floors; f++) {
    const cellTop = H - (f + 1) * fh; // 樓層 f(由下往上)在 canvas 的頂邊
    for (let b = 0; b < bays; b++) {
      const x0 = b * bw;
      const lit = rnd() < spec.lit.ratio;

      // 底層櫥窗:整層亮玻璃店面(百貨/精品的騎樓層)
      if (spec.base && f < spec.base.floors) {
        const inX = bw * 0.06, inY = fh * 0.08;
        mg.fillStyle = spec.base.glass;
        mg.fillRect(x0 + inX, cellTop + inY, bw - inX * 2, fh - inY * 2);
        if (rnd() < spec.base.lit) {
          eg.fillStyle = spec.base.colors[Math.floor(rnd() * spec.base.colors.length)];
          eg.fillRect(x0 + inX, cellTop + inY, bw - inX * 2, fh - inY * 2);
        }
        continue;
      }

      if (win.type === "punched") {
        const ww = win.w * pxX, wh = win.h * pxY;
        const wx = x0 + (bw - ww) / 2;
        const wy = cellTop + (fh - wh) * 0.42;
        mg.fillStyle = win.glass;
        mg.fillRect(wx, wy, ww, wh);
        mg.fillStyle = "rgba(255,255,255,0.10)"; // 窗楣高光
        mg.fillRect(wx, wy, ww, Math.max(1, wh * 0.08));
        if (lit) { eg.fillStyle = litColor(); eg.fillRect(wx, wy, ww, wh); }
      } else if (win.type === "ribbon") {
        if (b > 0) continue; // 橫帶窗整層一次畫
        const wh = win.h * pxY;
        const wy = cellTop + fh - (win.sill + win.h) * pxY;
        mg.fillStyle = win.glass;
        mg.fillRect(0, wy, W, wh);
        for (let s = 0; s < bays * 2; s++) { // 帶內分段亮窗
          if (rnd() >= spec.lit.ratio) continue;
          eg.fillStyle = litColor();
          eg.fillRect((s / (bays * 2)) * W, wy, W / (bays * 2), wh);
        }
      } else if (win.type === "curtain") {
        const spH = win.spandrelH * pxY;
        mg.fillStyle = win.glass;
        mg.fillRect(x0, cellTop, bw + 1, fh - spH);
        mg.fillStyle = win.spandrel;
        mg.fillRect(x0, cellTop + fh - spH, bw + 1, spH + 1);
        if (lit) { eg.fillStyle = litColor(); eg.fillRect(x0 + 1, cellTop + 1, bw - 2, fh - spH - 2); }
      } else if (win.type === "grid") {
        mg.fillStyle = win.glass;
        mg.fillRect(x0, cellTop, bw + 1, fh + 1);
        if (lit) {
          const gs = win.gridStep * pxX;
          eg.fillStyle = litColor();
          eg.fillRect(x0 + Math.floor(rnd() * (bw / gs)) * gs, cellTop + Math.floor(rnd() * (fh / (win.gridStep * pxY))) * win.gridStep * pxY, gs, win.gridStep * pxY);
        }
      } else if (win.type === "balcony") {
        const slabH = win.slabH * pxY;
        const folH = win.foliageH * pxY;
        mg.fillStyle = win.glass;
        mg.fillRect(x0, cellTop, bw + 1, fh + 1);
        mg.fillStyle = win.slab;
        mg.fillRect(x0, cellTop + fh - slabH, bw + 1, slabH);
        for (let t = 0; t < 14; t++) { // 陽台植栽
          const tx = x0 + rnd() * bw;
          const ty = cellTop + fh - slabH - rnd() * folH;
          const tr = (0.4 + rnd() * 0.6) * pxY * 0.9;
          mg.fillStyle = rnd() > 0.5 ? "rgba(58,92,52,0.95)" : "rgba(40,70,40,0.95)";
          mg.beginPath(); mg.arc(tx, ty, tr, 0, Math.PI * 2); mg.fill();
        }
        if (lit) {
          eg.fillStyle = litColor();
          eg.fillRect(x0 + bw * 0.25, cellTop + fh * 0.25, bw * 0.5, fh * 0.3);
        }
      }
    }
  }

  // 板縫 / 帷幕豎框
  const jointColor = spec.joint || win.mullion;
  if (jointColor) {
    mg.strokeStyle = jointColor;
    mg.lineWidth = Math.max(1, pxX * 0.09);
    for (let b = 0; b <= bays; b++) {
      mg.beginPath(); mg.moveTo(b * bw, 0); mg.lineTo(b * bw, H); mg.stroke();
    }
    for (let f = 0; f <= floors; f++) {
      mg.beginPath(); mg.moveTo(0, f * fh); mg.lineTo(W, f * fh); mg.stroke();
    }
  }

  // 垂直遮陽柵(微風南山)
  if (win.finSpacing) {
    mg.strokeStyle = win.fin;
    mg.lineWidth = Math.max(1, pxX * 0.14);
    for (let x = 0; x <= W; x += win.finSpacing * pxX) {
      mg.beginPath(); mg.moveTo(x, 0); mg.lineTo(x, H); mg.stroke();
    }
  }

  // 細格網(A13 LED 網格)
  if (win.type === "grid") {
    mg.strokeStyle = win.grid;
    mg.lineWidth = Math.max(1, pxX * 0.06);
    for (let x = 0; x <= W; x += win.gridStep * pxX) {
      mg.beginPath(); mg.moveTo(x, 0); mg.lineTo(x, H); mg.stroke();
    }
    for (let y = 0; y <= H; y += win.gridStep * pxY) {
      mg.beginPath(); mg.moveTo(0, y); mg.lineTo(W, y); mg.stroke();
    }
  }

  // 壁柱(BELLAVITA)
  if (spec.pilasterW) {
    mg.fillStyle = spec.pilaster;
    const pw = spec.pilasterW * pxX;
    for (let b = 0; b <= bays; b++) {
      mg.fillRect(b * bw - pw / 2, 0, pw, H);
    }
  }

  const wrap = (cv) => {
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return { map: wrap(mapCv), emissiveMap: wrap(emiCv) };
}

// 四面牆的量體,UV 以公尺換算(u 沿周長累計、v 由地面起算),
// 多個量體可共用同一張客製立面材質;屋頂請另外加蓋板。
function makeCustomWallBox(THREE, w, h, d, mat, spec) {
  const corners = [
    [-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2],
  ];
  const pos = [], uv = [], idx = [];
  let uDist = 0;
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u0 = uDist / spec.repeatW, u1 = (uDist + len) / spec.repeatW;
    uDist += len;
    const base = pos.length / 3;
    pos.push(a[0], 0, a[1], b[0], 0, b[1], b[0], h, b[1], a[0], h, a[1]);
    uv.push(u0, 0, u1, 0, u1, h / spec.repeatH, u0, h / spec.repeatH);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildRealBuildingMesh(THREE, buildings) {
  // 兩層渲染:牆面依建物高度分組,鋪上實拍立面貼圖(map + emissiveMap,
  // 夜裡亮窗會發光),屋頂維持頂點色平頂。UV 以公尺為單位換算,
  // 窗格數量自然跟著 OSM 的真實樓高走。
  const hash01 = (v) => { const s = Math.sin(v * 12.9898) * 43758.5453; return s - Math.floor(s); };

  // 高層配夜間帷幕塔、中層配辦公樓、低層配住商混合/公寓
  const pickVariant = (b, k) => {
    if (b.height >= 90) return k < 0.5 ? 0 : 1;
    if (b.height >= 35) return k < 0.42 ? 2 : k < 0.72 ? 1 : 0;
    return k < 0.5 ? 3 : 4;
  };

  const buckets = FACADE_VARIANTS.map(() => ({ pos: [], col: [], uv: [], idx: [] }));
  const customBuckets = new Map(); // styleKey -> bucket(知名建築客製立面)
  const roofPos = [], roofCol = [], roofIdx = [];

  for (const b of buildings) {
    // OSM footprints arrive with mixed winding; normalize to clockwise in the
    // (x, z) plane so walls always face outward and can render single-sided.
    let pts = b.points;
    let area = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      area += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
    }
    if (area > 0) pts = pts.slice().reverse();

    const contour = pts.map((p) => new THREE.Vector2(p[0], p[1]));
    const triangles = THREE.ShapeUtils.triangulateShape(contour, []);
    if (!triangles.length) continue;
    const n = pts.length;
    const color = b.color;

    // ---- roof cap --------------------------------------------------------
    const roofBase = roofPos.length / 3;
    for (const p of pts) {
      roofPos.push(p[0], b.height, p[1]);
      roofCol.push(color[0], color[1], color[2]);
    }
    for (const tri of triangles) {
      let i0 = tri[0], i1 = tri[1], i2 = tri[2];
      const ax = pts[i0][0], az = pts[i0][1];
      const bx = pts[i1][0], bz = pts[i1][1];
      const cx = pts[i2][0], cz = pts[i2][1];
      // flip any roof triangle that would face down instead of up (+Y)
      if ((bz - az) * (cx - ax) - (bx - ax) * (cz - az) < 0) {
        const t = i1; i1 = i2; i2 = t;
      }
      roofIdx.push(roofBase + i0, roofBase + i1, roofBase + i2);
    }

    // ---- walls -----------------------------------------------------------
    // 每道牆獨立四個頂點,U 沿牆面周長累計、V 沿樓高,皆以公尺除以
    // 該立面貼圖的涵蓋尺寸;每棟以足跡 id 決定貼圖起始偏移,
    // 亮窗分布才不會棟棟相同。
    const styleKey = customStyleFor(b.name);
    let fv, bucket, uo, vo, r, gC, bC;
    if (styleKey) {
      // 地標建築:套客製立面。v 從 0 起算讓樓層縫對齊地面,
      // 顏色不做隨機染色,設計好的牆色才會如實呈現。
      fv = CUSTOM_FACADES[styleKey];
      if (!customBuckets.has(styleKey)) customBuckets.set(styleKey, { pos: [], col: [], uv: [], idx: [] });
      bucket = customBuckets.get(styleKey);
      uo = Math.floor(hash01(b.id) * 8) * (fv.bayW / fv.repeatW); // 對齊開間
      vo = 0;
      r = gC = bC = 0.92 + hash01(b.id * 2.3 + 0.7) * 0.08;
    } else {
      const variant = pickVariant(b, hash01(b.id * 3.7 + 1.9));
      fv = FACADE_VARIANTS[variant];
      bucket = buckets[variant];
      uo = hash01(b.id) * 8;
      vo = hash01(b.id * 1.7 + 3.1) * 8;
      // 實拍貼圖自帶色彩,頂點色只做每棟明暗差與底部陰影,避免染色失真
      const tint = 0.74 + hash01(b.id * 2.3 + 0.7) * 0.32;
      r = tint * (0.85 + color[0] * 0.15);
      gC = tint * (0.85 + color[1] * 0.15);
      bC = tint * (0.85 + color[2] * 0.15);
    }
    const vTop = vo + b.height / fv.repeatH;
    let uDist = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ax = pts[i][0], az = pts[i][1];
      const bx = pts[j][0], bz = pts[j][1];
      const len = Math.hypot(bx - ax, bz - az);
      const u0 = uo + uDist / fv.repeatW;
      const u1 = uo + (uDist + len) / fv.repeatW;
      uDist += len;
      const base = bucket.pos.length / 3;
      bucket.pos.push(ax, 0, az, bx, 0, bz, bx, b.height, bz, ax, b.height, az);
      bucket.uv.push(u0, vo, u1, vo, u1, vTop, u0, vTop);
      const dim = 0.62;
      bucket.col.push(
        r * dim, gC * dim, bC * dim,
        r * dim, gC * dim, bC * dim,
        r, gC, bC,
        r, gC, bC
      );
      bucket.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  const walls = new THREE.Group();
  for (let v = 0; v < buckets.length; v++) {
    const bucket = buckets[v];
    if (!bucket.idx.length) continue;
    const fv = FACADE_VARIANTS[v];
    const wallGeo = new THREE.BufferGeometry();
    wallGeo.setAttribute("position", new THREE.Float32BufferAttribute(bucket.pos, 3));
    wallGeo.setAttribute("color", new THREE.Float32BufferAttribute(bucket.col, 3));
    wallGeo.setAttribute("uv", new THREE.Float32BufferAttribute(bucket.uv, 2));
    wallGeo.setIndex(bucket.idx);
    wallGeo.computeVertexNormals();
    const mesh = new THREE.Mesh(wallGeo, new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: loadFacadeTexture(THREE, `${fv.file}_Color.jpg`),
      emissive: 0xffffff,
      emissiveMap: loadFacadeTexture(THREE, `${fv.file}_Emission.jpg`),
      emissiveIntensity: fv.emissive * 0.55,
      roughness: 0.78,
      metalness: 0.1,
    }));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    walls.add(mesh);
  }

  for (const [styleKey, bucket] of customBuckets) {
    if (!bucket.idx.length) continue;
    const spec = CUSTOM_FACADES[styleKey];
    const tex = makeCustomFacadeTextures(THREE, spec);
    const wallGeo = new THREE.BufferGeometry();
    wallGeo.setAttribute("position", new THREE.Float32BufferAttribute(bucket.pos, 3));
    wallGeo.setAttribute("color", new THREE.Float32BufferAttribute(bucket.col, 3));
    wallGeo.setAttribute("uv", new THREE.Float32BufferAttribute(bucket.uv, 2));
    wallGeo.setIndex(bucket.idx);
    wallGeo.computeVertexNormals();
    const mesh = new THREE.Mesh(wallGeo, new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: tex.map,
      emissive: 0xffffff,
      emissiveMap: tex.emissiveMap,
      emissiveIntensity: spec.emissive,
      roughness: spec.rough,
      metalness: spec.metal,
    }));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    walls.add(mesh);
  }

  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute("position", new THREE.Float32BufferAttribute(roofPos, 3));
  roofGeo.setAttribute("color", new THREE.Float32BufferAttribute(roofCol, 3));
  roofGeo.setIndex(roofIdx);
  roofGeo.computeVertexNormals();
  const roofs = new THREE.Mesh(roofGeo, new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: 0x8f969f, // 屋頂壓暗,避免月光下整片泛白
    roughness: 0.84,
    metalness: 0.06,
    emissive: 0x10161f,
    emissiveIntensity: 0.55,
  }));
  roofs.castShadow = true;
  roofs.receiveShadow = true;

  const group = new THREE.Group();
  group.add(walls);
  group.add(roofs);
  return group;
}

function addRealWindowLights(THREE, group, buildings) {
  const positions = [];
  const colors = [];
  const warm = new THREE.Color(0xffd39a);
  const cool = new THREE.Color(0xbde6ff);

  for (const b of buildings) {
    if (b.height < 16 || b.area < 90) continue;
    const floors = Math.min(16, Math.max(2, Math.floor(b.height / 16)));
    const perBuilding = Math.min(18, Math.max(3, Math.floor(Math.sqrt(b.area) / 7)));
    for (let k = 0; k < perBuilding; k++) {
      if (Math.random() > 0.58) continue;
      const edge = Math.floor(Math.random() * b.points.length);
      const a = b.points[edge];
      const c = b.points[(edge + 1) % b.points.length];
      const t = 0.12 + Math.random() * 0.76;
      const floor = 1 + Math.floor(Math.random() * Math.max(1, floors - 1));
      positions.push(
        a[0] + (c[0] - a[0]) * t,
        (floor / floors) * b.height,
        a[1] + (c[1] - a[1]) * t
      );
      const col = Math.random() > 0.45 ? warm : cool;
      const dim = 0.38 + Math.random() * 0.55;
      colors.push(col.r * dim, col.g * dim, col.b * dim);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 2.2,
    vertexColors: true,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  group.add(pts);
}

function addRealTrafficLightThreads(THREE, group, roads) {
  const positions = [];
  const colors = [];
  const cyan = new THREE.Color(0x4fe8ff);
  const red = new THREE.Color(0xff4b42);
  const amber = new THREE.Color(0xffc36f);

  for (const road of roads) {
    if (!road.flow || road.width < 10) continue;
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1];
      const b = road.points[i];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      if (len < 16) continue;
      const steps = Math.max(1, Math.floor(len / 32));
      const nx = -dz / len;
      const nz = dx / len;
      for (let k = 0; k < steps; k++) {
        if (Math.random() > 0.34) continue;
        const t = (k + Math.random()) / steps;
        const lane = (Math.random() > 0.5 ? 1 : -1) * Math.min(road.width * 0.32, 10);
        positions.push(a[0] + dx * t + nx * lane, 3.4 + Math.random() * 1.4, a[1] + dz * t + nz * lane);
        const col = Math.random() > 0.76 ? red : Math.random() > 0.48 ? cyan : amber;
        const dim = 0.34 + Math.random() * 0.5;
        colors.push(col.r * dim, col.g * dim, col.b * dim);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 3.2,
    vertexColors: true,
    transparent: true,
    opacity: 0.76,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  group.add(pts);
}

function paintSatelliteNoise(g, size) {
  // Layer small tonal flecks over the dark base so the map reads like a night
  // satellite crop instead of a flat procedural plane.
  const k = (size / 2048) ** 2; // 噪點密度跟著解析度走,4096 不會變稀疏
  for (let i = 0; i < 18000 * k; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const s = 1 + Math.random() * 3;
    const v = 16 + Math.random() * 38;
    const a = 0.03 + Math.random() * 0.08;
    g.fillStyle = `rgba(${v},${v + 6},${v + 12},${a})`;
    g.fillRect(x, y, s, s);
  }
  for (let i = 0; i < 360 * k; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 14 + Math.random() * 70;
    const h = 8 + Math.random() * 42;
    g.fillStyle = Math.random() > 0.45
      ? "rgba(80,88,98,0.035)"
      : "rgba(40,58,46,0.045)";
    g.fillRect(x, y, w, h);
  }
}

function drawRoadBeds(g, edges, boulevards, roadHalf, worldSize, texSize, w2t) {
  const tw = (wu) => (wu / worldSize) * texSize;
  const stroke = (segments, width, color, cap = "round") => {
    g.save();
    g.lineCap = cap;
    g.lineJoin = "round";
    g.strokeStyle = color;
    g.lineWidth = tw(width);
    for (const [a, b] of segments) {
      const [ax, az] = w2t(a.x, a.z);
      const [bx, bz] = w2t(b.x, b.z);
      g.beginPath();
      g.moveTo(ax, az);
      g.lineTo(bx, bz);
      g.stroke();
    }
    g.restore();
  };

  stroke(edges, roadHalf * 2.95, "rgba(3,7,12,0.95)");
  stroke(edges, roadHalf * 2.25, "rgba(17,23,32,0.98)");
  stroke(edges, roadHalf * 1.45, "rgba(31,39,49,0.82)");
  stroke(boulevards, roadHalf * 3.9, "rgba(6,12,18,0.95)");
  stroke(boulevards, roadHalf * 3.1, "rgba(28,36,47,0.98)");
  stroke(boulevards, roadHalf * 1.65, "rgba(45,55,68,0.66)");
}

function drawRoadMarkings(g, edges, boulevards, nodes, roadHalf, worldSize, texSize, w2t, theta) {
  const tw = (wu) => (wu / worldSize) * texSize;

  // lane guides and cool road reflections
  g.save();
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = "rgba(155,183,214,0.13)";
  g.lineWidth = tw(2.3);
  g.setLineDash([tw(13), tw(12)]);
  for (const [a, b] of edges) {
    const [ax, az] = w2t(a.x, a.z);
    const [bx, bz] = w2t(b.x, b.z);
    g.beginPath();
    g.moveTo(ax, az);
    g.lineTo(bx, bz);
    g.stroke();
  }
  g.setLineDash([]);

  g.strokeStyle = "rgba(170,210,255,0.17)";
  g.lineWidth = tw(4);
  for (const [a, b] of boulevards) {
    const [ax, az] = w2t(a.x, a.z);
    const [bx, bz] = w2t(b.x, b.z);
    g.beginPath();
    g.moveTo(ax, az);
    g.lineTo(bx, bz);
    g.stroke();
  }
  g.restore();

  // intersections: brighter asphalt plus crosswalk ticks on major nodes
  g.save();
  for (let i = 0; i < nodes.length; i++) {
    for (let j = 0; j < nodes[i].length; j++) {
      const n = nodes[i][j];
      const [x, y] = w2t(n.x, n.z);
      const major = i === 3 || i === 6 || j === 3 || j === 7;
      const r = tw(major ? roadHalf * 1.25 : roadHalf * 0.8);
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, major ? "rgba(135,162,190,0.18)" : "rgba(80,104,128,0.10)");
      grd.addColorStop(1, "rgba(80,104,128,0)");
      g.fillStyle = grd;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();

      if (major && i > 0 && j > 0 && i < nodes.length - 1 && j < nodes[i].length - 1) {
        drawCrosswalkPair(g, n.x, n.z, roadHalf, theta, w2t);
      }
    }
  }
  g.restore();
}

function drawCrosswalkPair(g, x, z, roadHalf, theta, w2t) {
  const stride = 7;
  const count = 6;
  g.fillStyle = "rgba(210,225,235,0.18)";
  for (let k = -count / 2; k < count / 2; k++) {
    const off = k * stride;
    fillOrientedRect(g, x + Math.cos(theta) * off, z + Math.sin(theta) * off, 2.2, roadHalf * 1.1, theta, w2t);
    fillOrientedRect(g, x - Math.sin(theta) * off, z + Math.cos(theta) * off, roadHalf * 1.1, 2.2, theta, w2t);
  }
}

function drawParkDetails(g, cx, cz, spacing, theta, w2t, rnd) {
  const lawn = ["rgba(34,61,34,0.55)", "rgba(42,75,42,0.45)", "rgba(25,48,26,0.55)"];
  for (let i = 0; i < 12; i++) {
    const ox = (rnd() - 0.5) * spacing * 0.62;
    const oz = (rnd() - 0.5) * spacing * 0.62;
    g.fillStyle = lawn[Math.floor(rnd() * lawn.length)];
    fillOrientedRect(g, cx + ox, cz + oz, spacing * (0.08 + rnd() * 0.18), spacing * (0.08 + rnd() * 0.18), theta + rnd() * 0.25, w2t);
  }

  g.save();
  g.strokeStyle = "rgba(155,132,98,0.20)";
  g.lineWidth = 3;
  g.setLineDash([10, 8]);
  for (let i = 0; i < 4; i++) {
    const a = theta + (i % 2 ? Math.PI / 2 : 0);
    const len = spacing * (0.58 + rnd() * 0.2);
    const ox = (rnd() - 0.5) * spacing * 0.25;
    const oz = (rnd() - 0.5) * spacing * 0.25;
    const [x1, y1] = w2t(cx + ox - Math.cos(a) * len * 0.5, cz + oz - Math.sin(a) * len * 0.5);
    const [x2, y2] = w2t(cx + ox + Math.cos(a) * len * 0.5, cz + oz + Math.sin(a) * len * 0.5);
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  }
  g.restore();
}

function drawParcelRoofDetails(g, cx, cz, spacing, theta, w2t, roof, rnd) {
  const base = parseHex(roof);
  const detailN = 8 + Math.floor(rnd() * 8);
  for (let i = 0; i < detailN; i++) {
    const ox = (rnd() - 0.5) * spacing * 0.58;
    const oz = (rnd() - 0.5) * spacing * 0.58;
    const w = spacing * (0.04 + rnd() * 0.16);
    const d = spacing * (0.025 + rnd() * 0.1);
    const lift = 0.72 + rnd() * 0.58;
    const c = clampRgb(base.r * lift, base.g * lift, base.b * lift);
    g.fillStyle = `rgba(${c.r},${c.g},${c.b},${0.28 + rnd() * 0.28})`;
    fillOrientedRect(g, cx + ox, cz + oz, w, d, theta + (rnd() - 0.5) * 0.16, w2t);
  }

  // tiny rooftop equipment / skylight clusters
  for (let i = 0; i < 12; i++) {
    const ox = (rnd() - 0.5) * spacing * 0.62;
    const oz = (rnd() - 0.5) * spacing * 0.62;
    g.fillStyle = rnd() > 0.45 ? "rgba(205,220,225,0.18)" : "rgba(35,42,50,0.34)";
    fillOrientedRect(g, cx + ox, cz + oz, 5 + rnd() * 10, 3 + rnd() * 8, theta, w2t);
  }

  // parking-lot stripe hints on lower parcels
  if (rnd() > 0.62) {
    g.save();
    g.strokeStyle = "rgba(215,220,205,0.11)";
    g.lineWidth = 1.2;
    const a = theta + Math.PI / 2;
    const ox = (rnd() - 0.5) * spacing * 0.42;
    const oz = (rnd() - 0.5) * spacing * 0.42;
    for (let k = -3; k <= 3; k++) {
      const px = cx + ox + Math.cos(theta) * k * 8;
      const pz = cz + oz + Math.sin(theta) * k * 8;
      const [x1, y1] = w2t(px - Math.cos(a) * 18, pz - Math.sin(a) * 18);
      const [x2, y2] = w2t(px + Math.cos(a) * 18, pz + Math.sin(a) * 18);
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
    }
    g.restore();
  }
}

function fillQuad(g, c0, c1, c2, c3, inset, w2t) {
  // inset toward centroid to leave road gaps
  const cx = (c0.x + c1.x + c2.x + c3.x) / 4;
  const cz = (c0.z + c1.z + c2.z + c3.z) / 4;
  const pts = [c0, c1, c2, c3].map((c) => {
    const dx = c.x - cx, dz = c.z - cz;
    const len = Math.hypot(dx, dz) || 1;
    return w2t(c.x - (dx / len) * inset, c.z - (dz / len) * inset);
  });
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]);
  g.closePath();
  g.fill();
}

function fillOrientedRect(g, cx, cz, w, d, rot, w2t) {
  const ux = Math.cos(rot), uz = Math.sin(rot);
  const vx = -Math.sin(rot), vz = Math.cos(rot);
  const hw = w / 2, hd = d / 2;
  const pts = [
    w2t(cx - ux * hw - vx * hd, cz - uz * hw - vz * hd),
    w2t(cx + ux * hw - vx * hd, cz + uz * hw - vz * hd),
    w2t(cx + ux * hw + vx * hd, cz + uz * hw + vz * hd),
    w2t(cx - ux * hw + vx * hd, cz - uz * hw + vz * hd),
  ];
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
  g.fill();
}

function parseHex(hex) {
  const n = parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function clampRgb(r, g, b) {
  return {
    r: Math.max(0, Math.min(255, Math.round(r))),
    g: Math.max(0, Math.min(255, Math.round(g))),
    b: Math.max(0, Math.min(255, Math.round(b))),
  };
}

function addWindowLights(THREE, group, buildings, theta) {
  // scatter warm/cool window dots on building faces as a points cloud
  const positions = [];
  const colors = [];
  const warm = new THREE.Color(0xffd9a0);
  const cool = new THREE.Color(0xbfe3ff);
  for (const b of buildings) {
    const floors = Math.max(2, Math.floor(b.h / 12));
    const perFloor = Math.max(2, Math.floor(b.w / 8));
    for (let f = 1; f < floors; f++) {
      for (let k = 0; k < perFloor; k++) {
        if (Math.random() > 0.32) continue;
        const fy = (f / floors) * b.h;
        const along = (Math.random() - 0.5) * b.w * 0.92;
        const side = Math.random() > 0.5 ? 1 : -1;
        // local face point, then rotate by theta
        const lx = along, lz = side * b.d * 0.5;
        const wx = b.x + lx * Math.cos(theta) - lz * Math.sin(theta);
        const wz = b.z + lx * Math.sin(theta) + lz * Math.cos(theta);
        positions.push(wx, fy, wz);
        const c = Math.random() > 0.5 ? warm : cool;
        colors.push(c.r, c.g, c.b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 2.4, vertexColors: true, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  group.add(new THREE.Points(geo, mat));
}

function addRoofSkinPatches(THREE, group, buildings, theta) {
  const patches = [];
  for (const b of buildings) {
    const n = 1 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      if (Math.random() > 0.74 && b.w < 34) continue;
      const lx = (Math.random() - 0.5) * b.w * 0.5;
      const lz = (Math.random() - 0.5) * b.d * 0.5;
      const w = b.w * (0.18 + Math.random() * 0.42);
      const d = b.d * (0.12 + Math.random() * 0.36);
      const wx = b.x + lx * Math.cos(theta) - lz * Math.sin(theta);
      const wz = b.z + lx * Math.sin(theta) + lz * Math.cos(theta);
      const shade = 0.72 + Math.random() * 0.48;
      patches.push({ x: wx, z: wz, y: b.h + 0.18 + i * 0.04, w, d, shade });
    }
  }
  if (!patches.length) return;

  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0.05,
    emissive: 0x151a20,
    emissiveIntensity: 0.28,
  });
  const inst = new THREE.InstancedMesh(geo, mat, patches.length);
  inst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  for (let i = 0; i < patches.length; i++) {
    const p = patches[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, theta, 0);
    dummy.scale.set(p.w, 0.36, p.d);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    c.setRGB(0.42 * p.shade, 0.48 * p.shade, 0.55 * p.shade);
    inst.setColorAt(i, c);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  group.add(inst);
}

function addRooftopEquipment(THREE, group, buildings, theta) {
  const pieces = [];
  for (const b of buildings) {
    if (b.h < 22 || Math.random() > 0.72) continue;
    const n = 1 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const lx = (Math.random() - 0.5) * b.w * 0.62;
      const lz = (Math.random() - 0.5) * b.d * 0.62;
      const ew = Math.min(14, b.w * (0.08 + Math.random() * 0.08));
      const ed = Math.min(12, b.d * (0.08 + Math.random() * 0.08));
      const eh = 2.5 + Math.random() * 4.5;
      const wx = b.x + lx * Math.cos(theta) - lz * Math.sin(theta);
      const wz = b.z + lx * Math.sin(theta) + lz * Math.cos(theta);
      pieces.push({ x: wx, z: wz, y: b.h + eh / 2 + 0.4, w: ew, d: ed, h: eh });
    }
  }
  if (!pieces.length) return;

  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x9aa5ad,
    roughness: 0.68,
    metalness: 0.18,
    emissive: 0x141a20,
    emissiveIntensity: 0.35,
  });
  const inst = new THREE.InstancedMesh(geo, mat, pieces.length);
  inst.castShadow = true;
  inst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, theta, 0);
    dummy.scale.set(p.w, p.h, p.d);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  group.add(inst);
}

function addTrafficLightThreads(THREE, group, edges, theta) {
  const positions = [];
  const colors = [];
  const cyan = new THREE.Color(0x4fe8ff);
  const red = new THREE.Color(0xff4b42);
  const amber = new THREE.Color(0xffc36f);
  const white = new THREE.Color(0xeaf6ff);

  for (const [a, b] of edges) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const steps = Math.max(3, Math.floor(len / 24));
    const nx = -dz / len;
    const nz = dx / len;
    for (let k = 1; k < steps; k++) {
      if (Math.random() > 0.42) continue;
      const t = (k + Math.random() * 0.45) / steps;
      const side = Math.random() > 0.5 ? 1 : -1;
      const lane = side * (7 + Math.random() * 8);
      positions.push(a.x + dx * t + nx * lane, 3.0 + Math.random() * 1.6, a.z + dz * t + nz * lane);
      const c = Math.random() > 0.72 ? red : Math.random() > 0.46 ? cyan : Math.random() > 0.25 ? amber : white;
      const dim = 0.45 + Math.random() * 0.55;
      colors.push(c.r * dim, c.g * dim, c.b * dim);
    }
  }

  // a few longer streaks on the boulevard direction, echoing traffic trails
  for (let i = 0; i < 90; i++) {
    const x = (Math.random() - 0.5) * 920;
    const z = (Math.random() - 0.5) * 920;
    const a = theta + (Math.random() > 0.5 ? 0 : Math.PI / 2);
    const c = Math.random() > 0.5 ? cyan : red;
    for (let s = 0; s < 4; s++) {
      const off = s * 5;
      positions.push(x + Math.cos(a) * off, 3.4, z + Math.sin(a) * off);
      const dim = 0.34 * (1 - s / 5);
      colors.push(c.r * dim, c.g * dim, c.b * dim);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 3.4,
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  group.add(pts);
}

export function buildTower101(THREE, node, theta) {
  const t = new THREE.Group();
  t.position.set(node.x, 0, node.z);
  t.rotation.y = theta;

  // 帷幕牆:map 用 ambientCG Facade005 實拍藍綠玻璃帷幕(CC0,
  // 最接近 101 的雙層隔熱玻璃),emissiveMap 維持程序化零星亮窗
  const glassTex = loadFacadeTexture(THREE, "Facade005_Color.jpg", 4);
  const winTex = makeCurtainWallTexture(THREE);
  const glassMat = new THREE.MeshStandardMaterial({
    map: glassTex,
    color: 0xc4ece1,
    roughness: 0.34, metalness: 0.5,
    emissive: 0x9fe6d6, emissiveMap: winTex, emissiveIntensity: 1.05,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x8adcc9, roughness: 0.3, metalness: 0.45,
    emissive: 0x2fae9a, emissiveIntensity: 0.9,
  });
  const ornamentMat = new THREE.MeshStandardMaterial({
    color: 0xd9e6e2, roughness: 0.42, metalness: 0.58,
    emissive: 0x3a5a54, emissiveIntensity: 0.5,
  });

  // The tower is static, so collapse all glass / trim / ornament parts into
  // one merged geometry each (3 draw calls).
  const glassParts = [];
  const trimParts = [];
  const ornamentParts = [];

  // ---- 依實體比例(公尺)組建:總高 508m,屋頂 449m -----------------------
  // 1) 底部斜面基座:地面 ~64m 收到 46m 的內斜截角錐(實體 1-26 樓)
  const BASE_H = 100, BASE_BOTTOM = 64, BASE_TOP = 46;
  glassParts.push(trapezoidBox(THREE, BASE_BOTTOM, BASE_H, BASE_TOP, 2.6, 2.6).translate(0, 0, 0));
  glassParts.push(new THREE.BoxGeometry(74, 12, 74).translate(0, 6, 0)); // 入口裙樓

  // 2) 8 節倒梯形「斗」:每節向上外張 ~8°,是 101 的招牌輪廓
  const SEG_N = 8, SEG_H = 41, SEG_BOTTOM = 42, SEG_TOP = 54;
  const modules = [];
  let y = BASE_H;
  for (let s = 0; s < SEG_N; s++) {
    glassParts.push(trapezoidBox(THREE, SEG_BOTTOM, SEG_H, SEG_TOP, 1, 1).translate(0, y, 0));
    // 每節頂部的亮緣帶
    trimParts.push(new THREE.BoxGeometry(SEG_TOP + 2.4, 2.4, SEG_TOP + 2.4).translate(0, y + SEG_H - 1.0, 0));
    // 每節底部四面的如意飾
    const wAt = SEG_BOTTOM + (SEG_TOP - SEG_BOTTOM) * (7 / SEG_H);
    const off = wAt / 2 + 1.0;
    for (let f = 0; f < 4; f++) {
      const a = (f * Math.PI) / 2;
      ornamentParts.push(
        new THREE.BoxGeometry(10, 5, 1.6)
          .rotateY(a)
          .translate(Math.sin(a) * off, y + 7, Math.cos(a) * off)
      );
    }
    modules.push({ y0: y, y1: y + SEG_H, wb: SEG_BOTTOM, wt: SEG_TOP });
    y += SEG_H;
  }

  // 3) 收頂與塔尖:屋頂 ~449m,尖頂到 508m
  glassParts.push(trapezoidBox(THREE, SEG_TOP, 12, 30, 1, 0.4).translate(0, y, 0));
  glassParts.push(trapezoidBox(THREE, 30, 9, 16, 0.6, 0.3).translate(0, y + 12, 0));
  const spireBase = y + 21;
  trimParts.push(new THREE.CylinderGeometry(2.6, 4.6, 10, 8).translate(0, spireBase + 5, 0));
  trimParts.push(new THREE.CylinderGeometry(0.9, 2.4, 49, 8).translate(0, spireBase + 10 + 24.5, 0));
  for (const ry of [14, 26, 38]) {
    trimParts.push(new THREE.CylinderGeometry(2.3, 2.3, 0.9, 8).translate(0, spireBase + ry, 0));
  }

  const glass = new THREE.Mesh(mergeGeometries(THREE, glassParts), glassMat);
  glass.castShadow = true;
  glass.receiveShadow = true;
  t.add(glass);
  t.add(new THREE.Mesh(mergeGeometries(THREE, trimParts), trimMat));
  t.add(new THREE.Mesh(mergeGeometries(THREE, ornamentParts), ornamentMat));

  // 4) 外牆燈字:像跨年點燈一樣,把文字打在 8 節塔身的窗格上(可自訂)
  const textWall = makeTowerTextWall(THREE, modules);
  t.add(textWall.mesh);
  t.userData.setText = textWall.setText;
  textWall.setText("ABAO No.1");

  // 5) 塔尖航空警示紅燈 + 頂部信標
  {
    const warn = new THREE.BufferGeometry();
    warn.setAttribute("position", new THREE.Float32BufferAttribute(
      [0, spireBase + 16, 0, 0, spireBase + 34, 0, 0, spireBase + 52, 0], 3));
    t.add(new THREE.Points(warn, new THREE.PointsMaterial({
      color: 0xff4540, size: 4.2, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    })));
  }
  const beacon = new THREE.PointLight(0x9af0ff, 2.2, 300, 2);
  beacon.position.y = spireBase + 60; t.add(beacon);
  const beaconBall = new THREE.Mesh(
    new THREE.SphereGeometry(2.4, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xcdfbff })
  );
  beaconBall.position.y = spireBase + 59; t.add(beaconBall);

  t.userData.height = spireBase + 59;
  return t;
}

// 一節「斗」單面的帷幕牆窗格:24 窗格 × 8 層樓,亮窗零星分布。
// 同一張貼圖以 RepeatWrapping 重複到基座與收頂段。
function makeCurtainWallTexture(THREE) {
  const COLS = 24, ROWS = 8, CELL = 16;
  const cv = document.createElement("canvas");
  cv.width = COLS * CELL;
  cv.height = ROWS * CELL;
  const g = cv.getContext("2d");

  g.fillStyle = "#0b2320";
  g.fillRect(0, 0, cv.width, cv.height);

  const rand = (seed) => {
    const s = Math.sin(seed * 12.9898) * 43758.5453;
    return s - Math.floor(s);
  };

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const k = rand(r * 37.7 + c * 5.3);
      if (k < 0.30) {
        // 亮窗:大多是冷調的藍綠,偶有暖光
        const warm = k < 0.04;
        const a = 0.22 + rand(k * 91) * 0.4;
        g.fillStyle = warm
          ? `rgba(255,212,150,${a})`
          : `rgba(86,182,164,${a})`;
        g.fillRect(c * CELL + 2, r * CELL + 3, CELL - 4, CELL - 6);
      } else if (k < 0.62) {
        // 微亮的玻璃反光
        g.fillStyle = `rgba(46,96,88,${0.10 + rand(k * 53) * 0.12})`;
        g.fillRect(c * CELL + 2, r * CELL + 3, CELL - 4, CELL - 6);
      }
    }
  }

  // 直橫框料(mullion)
  g.strokeStyle = "rgba(140,200,188,0.10)";
  g.lineWidth = 1;
  for (let c = 0; c <= COLS; c++) {
    g.beginPath(); g.moveTo(c * CELL + 0.5, 0); g.lineTo(c * CELL + 0.5, cv.height); g.stroke();
  }
  g.strokeStyle = "rgba(5,13,12,0.85)";
  g.lineWidth = 2;
  for (let r = 0; r <= ROWS; r++) {
    g.beginPath(); g.moveTo(0, r * CELL); g.lineTo(cv.width, r * CELL); g.stroke();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// 塔身外牆燈字 —— 像 101 跨年/活動點燈:把訊息「打」在帷幕牆的窗格上,
// 一格窗就是一顆像素,文字直排、貼著 8 節塔身的外張斜面。
function makeTowerTextWall(THREE, modules) {
  const COLS = 36;                    // 一面牆的燈格欄數(~1.3m 寬)
  const ROWS_PER_MODULE = 18;         // 每節 18 排燈格(細密的 LED 網)
  const ROWS = modules.length * ROWS_PER_MODULE;
  const CELL = 14;                    // 顯示貼圖上每格的像素數
  const FACE_W = 48;                  // 名目牆寬(公尺)
  const zoneY0 = modules[0].y0;
  const zoneH = modules[modules.length - 1].y1 - zoneY0;

  const display = document.createElement("canvas");
  display.width = COLS * CELL;
  display.height = ROWS * CELL;
  const dg = display.getContext("2d");

  const scratch = document.createElement("canvas");
  scratch.width = display.width;
  scratch.height = display.height;
  const sg = scratch.getContext("2d");

  const sample = document.createElement("canvas");
  sample.width = COLS;
  sample.height = ROWS;
  const smg = sample.getContext("2d", { willReadFrequently: true });

  const texture = new THREE.CanvasTexture(display);
  texture.colorSpace = THREE.SRGBColorSpace;

  // ---- 幾何:每節 × 每面一塊貼合斜率的梯形片,稍微浮出玻璃面 ----
  const OUT = 1.5;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let mi = 0; mi < modules.length; mi++) {
    const m = modules[mi];
    const hbx = (m.wb / 2) * 0.94, hbz = m.wb / 2 + OUT;
    const htx = (m.wt / 2) * 0.94, htz = m.wt / 2 + OUT;
    const v0 = mi / modules.length, v1 = (mi + 1) / modules.length;
    for (let f = 0; f < 4; f++) {
      const a = (f * Math.PI) / 2;
      const c = Math.cos(a), s = Math.sin(a);
      const base = positions.length / 3;
      const corners = [
        [-hbx, m.y0, hbz], [hbx, m.y0, hbz], [htx, m.y1, htz], [-htx, m.y1, htz],
      ];
      for (const [x, yy, z] of corners) {
        positions.push(x * c + z * s, yy, -x * s + z * c);
      }
      uvs.push(0, v0, 1, v0, 1, v1, 0, v1);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false, // LED 燈字不吃 ACES 色調映射,才有真實點燈的亮度
  }));
  mesh.frustumCulled = false;

  const rand = (seed) => {
    const s = Math.sin(seed * 12.9898) * 43758.5453;
    return s - Math.floor(s);
  };

  function setText(text) {
    const chars = [...String(text == null ? "" : text)].slice(0, 16);

    // 1) 把直排文字畫到草稿(座標以公尺為單位,非等比縮放會自動
    //    補償窗格「寬 2m × 高 5m」的長寬比,字形才不會變形)
    sg.setTransform(1, 0, 0, 1, 0, 0);
    sg.fillStyle = "#000";
    sg.fillRect(0, 0, scratch.width, scratch.height);

    if (chars.some((ch) => ch.trim())) {
      sg.setTransform(scratch.width / FACE_W, 0, 0, scratch.height / zoneH, 0, 0);
      sg.fillStyle = "#fff";
      sg.strokeStyle = "#fff";
      sg.textAlign = "center";
      sg.textBaseline = "middle";
      const slotH = Math.min(52, (zoneH - 16) / chars.length);
      const yStart = (zoneH - slotH * chars.length) / 2;
      sg.font = `800 ${(slotH * 0.86).toFixed(1)}px "Noto Sans TC", "Segoe UI", sans-serif`;
      // 細描邊微微加粗筆畫即可,格點夠密就不需要把字描胖
      sg.lineWidth = slotH * 0.035;
      sg.lineJoin = "round";
      chars.forEach((ch, i) => {
        if (!ch.trim()) return;
        const cy = yStart + slotH * (i + 0.5);
        sg.strokeText(ch, FACE_W / 2, cy, FACE_W * 0.9);
        sg.fillText(ch, FACE_W / 2, cy, FACE_W * 0.9);
      });
    }

    // 2) 量化成窗格:縮到 1 格 = 1 像素再取回
    smg.drawImage(scratch, 0, 0, COLS, ROWS);
    const data = smg.getImageData(0, 0, COLS, ROWS).data;

    // 3) 以「亮窗」重繪:暖白光暈 + 核心,亮度跟著字形覆蓋率走
    dg.clearRect(0, 0, display.width, display.height);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cover = data[(r * COLS + c) * 4] / 255;
        if (cover < 0.10) continue;
        const a = Math.min(1, cover * 1.5);
        const x = c * CELL, yy = r * CELL;
        const jitter = 0.9 + rand(r * 31.7 + c * 7.3) * 0.2;
        // 光暈收小,亮格才不會互相暈成一片
        const halo = dg.createRadialGradient(
          x + CELL / 2, yy + CELL / 2, 1,
          x + CELL / 2, yy + CELL / 2, CELL * 1.1
        );
        halo.addColorStop(0, `rgba(255,236,190,${(0.30 * a * jitter).toFixed(3)})`);
        halo.addColorStop(1, "rgba(255,236,190,0)");
        dg.fillStyle = halo;
        dg.fillRect(x - CELL, yy - CELL, CELL * 3, CELL * 3);
        dg.fillStyle = `rgba(255,246,220,${Math.min(1, 0.28 + 0.78 * a * jitter).toFixed(3)})`;
        dg.fillRect(x + 2, yy + 2, CELL - 4, CELL - 4);
      }
    }
    texture.needsUpdate = true;
  }

  return { mesh, setText };
}

// a glassy banded high-rise: stacked floor slabs with a faint gap per floor,
// optional taper and a lit crown. Reads as a real office/hotel tower.
function makeOfficeTower(THREE, { w, d, h, color, emissive, taper = 0, crown = null }) {
  const grp = new THREE.Group();
  const pitch = 12;
  const floors = Math.max(5, Math.round(h / pitch));
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: 0.34, metalness: 0.55, emissive, emissiveIntensity: 0.5,
  });
  // merge all floor slabs into one geometry — one mesh per tower, not per floor
  const slabs = [];
  for (let f = 0; f < floors; f++) {
    const t = f / floors;
    const sw = w * (1 - taper * t), sd = d * (1 - taper * t);
    slabs.push(new THREE.BoxGeometry(sw, pitch * 0.84, sd).translate(0, f * pitch + pitch / 2, 0));
  }
  const body = new THREE.Mesh(mergeGeometries(THREE, slabs), mat);
  body.castShadow = true; body.receiveShadow = true;
  grp.add(body);
  if (crown) {
    const cmat = new THREE.MeshStandardMaterial({
      color: crown.color, emissive: crown.color, emissiveIntensity: 0.85,
      roughness: 0.3, metalness: 0.4,
    });
    const c = new THREE.Mesh(new THREE.ConeGeometry(crown.r, crown.h, 4), cmat);
    c.position.y = floors * pitch + crown.h / 2;
    c.rotation.y = Math.PI / 4;
    grp.add(c);
  }
  return grp;
}

// a wide low shopping-mall block with warm LED facade bands (信義商圈)
function makeMall(THREE, { w, d, h }) {
  const grp = new THREE.Group();
  // 實拍暖光辦公/百貨立面(ambientCG Facade017, CC0);
  // r152 起 map / emissiveMap 各自支援 repeat,以牆面公尺數換算
  const mallMap = loadFacadeTexture(THREE, "Facade017_Color.jpg");
  const mallEmissive = loadFacadeTexture(THREE, "Facade017_Emission.jpg");
  for (const t of [mallMap, mallEmissive]) t.repeat.set(Math.max(1, w / 60), Math.max(0.5, h / 54));
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({
      color: 0x8a8076, roughness: 0.5, metalness: 0.3,
      map: mallMap,
      emissive: 0xffd9a6, emissiveMap: mallEmissive, emissiveIntensity: 0.85,
    })
  );
  body.position.y = h / 2; body.castShadow = true; body.receiveShadow = true;
  grp.add(body);

  const bandMat = new THREE.MeshBasicMaterial({
    color: 0xffca73, transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const bandGeos = [];
  for (let k = 1; k <= 3; k++) {
    bandGeos.push(new THREE.BoxGeometry(w + 0.8, 2.4, d + 0.8).translate(0, (h / 4) * k, 0));
  }
  grp.add(new THREE.Mesh(mergeGeometries(THREE, bandGeos), bandMat));

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.96, 1.6, d * 0.96),
    new THREE.MeshStandardMaterial({
      color: 0x6a7686, emissive: 0x222a33, emissiveIntensity: 0.6, roughness: 0.6,
    })
  );
  roof.position.y = h + 0.8; grp.add(roof);
  return grp;
}

// the signature cluster around 101: Nan Shan Plaza, a few office towers, and
// the wide mall podiums of the Xinyi shopping district. Offsets are in the
// rotated street frame relative to 101 (a = along avenues, b = along cross-streets).
function buildLandmarks(THREE, n, U, V, theta) {
  const g = new THREE.Group();
  const place = (a, b) => ({ x: n.x + a * U.x + b * V.x, z: n.z + a * U.y + b * V.y });

  const towers = [
    // 南山廣場 Nan Shan Plaza — tapered glass tower beside 101, second tallest
    { a: 12, b: 152, w: 42, d: 42, h: 286, color: 0x2c4f4a, emissive: 0x103a34, taper: 0.55, crown: { r: 6, h: 36, color: 0x8fe6d6 } },
    // slim office spire just north of 101
    { a: -28, b: 64, w: 30, d: 30, h: 204, color: 0x33414e, emissive: 0x10202c, taper: 0.32, crown: { r: 4, h: 24, color: 0x7fc8e6 } },
    // 微風/遠百信義 office block
    { a: -132, b: 126, w: 50, d: 50, h: 158, color: 0x39414f, emissive: 0x121821, taper: 0.16 },
    // office slab west of 101
    { a: 158, b: 78, w: 76, d: 36, h: 126, color: 0x434a56, emissive: 0x141a24, taper: 0.04 },
    // 君悅 Grand Hyatt / 世貿 slab east of 101
    { a: 216, b: -44, w: 98, d: 40, h: 76, color: 0x4a4137, emissive: 0x1c140c, taper: 0 },
  ];
  for (const t of towers) {
    const tw = makeOfficeTower(THREE, t);
    const p = place(t.a, t.b);
    tw.position.set(p.x, 0, p.z);
    tw.rotation.y = theta;
    g.add(tw);
  }

  const malls = [
    { a: -64, b: 250, w: 132, d: 92, h: 34 },   // 新光三越 A-series
    { a: -206, b: 188, w: 112, d: 78, h: 40 },  // 威秀影城 / ATT 4 FUN
    { a: 70, b: 248, w: 92, d: 70, h: 30 },      // 微風信義
  ];
  for (const m of malls) {
    const ml = makeMall(THREE, m);
    const p = place(m.a, m.b);
    ml.position.set(p.x, 0, p.z);
    ml.rotation.y = theta;
    g.add(ml);
  }
  return g;
}

// 象山 — the green ridge that rises directly behind 101, the iconic backdrop
// in every Xinyi skyline photo. A deformed dome with a scattered tree canopy.
function buildElephantMountain(THREE, n, U, V) {
  const g = new THREE.Group();
  const place = (a, b) => ({ x: n.x + a * U.x + b * V.x, z: n.z + a * U.y + b * V.y });
  const p = place(-70, -360);

  const geo = new THREE.SphereGeometry(210, 44, 26);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if (v.y < 0) v.y *= 0.04;                         // flatten the underside
    const ridge = (Math.sin(v.x * 0.03) * Math.cos(v.z * 0.04) + Math.sin(v.z * 0.02 + 1.3)) * 16;
    const k = Math.max(0, v.y) / 210;
    v.y = v.y * 0.62 + ridge * k;
    v.x += Math.sin(v.z * 0.05) * 10;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();

  const hill = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: 0x18271a, roughness: 0.97, metalness: 0.0,
    emissive: 0x0a150b, emissiveIntensity: 0.35,
  }));
  hill.scale.set(1.7, 1.05, 1.25);
  hill.position.set(p.x, -8, p.z);
  hill.castShadow = true; hill.receiveShadow = true;
  g.add(hill);

  // forest canopy speckle
  const tp = [], tc = [];
  const c1 = new THREE.Color(0x2c4a26), c2 = new THREE.Color(0x1c3318);
  for (let i = 0; i < 1400; i++) {
    const ang = Math.random() * Math.PI * 2;
    const rr = Math.pow(Math.random(), 0.6);
    const lx = Math.cos(ang) * rr * 210 * 1.7;
    const lz = Math.sin(ang) * rr * 210 * 1.25;
    const hy = Math.max(0, 1 - rr) * 120 + 4;
    tp.push(p.x + lx, hy, p.z + lz);
    const c = Math.random() > 0.5 ? c1 : c2;
    tc.push(c.r, c.g, c.b);
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute("position", new THREE.Float32BufferAttribute(tp, 3));
  tg.setAttribute("color", new THREE.Float32BufferAttribute(tc, 3));
  g.add(new THREE.Points(tg, new THREE.PointsMaterial({
    size: 6, vertexColors: true, transparent: true, opacity: 0.9,
    sizeAttenuation: true, depthWrite: false,
  })));
  return g;
}

// Merge static BufferGeometries (position/normal/index) into one geometry so
// a multi-part model that shares a material renders as a single draw call.
export function mergeGeometries(THREE, geometries) {
  let vertexCount = 0;
  let indexCount = 0;
  for (const geo of geometries) {
    vertexCount += geo.attributes.position.count;
    indexCount += geo.index ? geo.index.count : geo.attributes.position.count;
  }

  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const hasUV = geometries.every((geo) => geo.attributes.uv);
  const mergedUVs = hasUV ? new Float32Array(vertexCount * 2) : null;
  const indices = vertexCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);

  let vOffset = 0;
  let iOffset = 0;
  for (const geo of geometries) {
    const pos = geo.attributes.position;
    positions.set(pos.array, vOffset * 3);
    normals.set(geo.attributes.normal.array, vOffset * 3);
    if (mergedUVs) mergedUVs.set(geo.attributes.uv.array, vOffset * 2);
    if (geo.index) {
      const idx = geo.index.array;
      for (let i = 0; i < idx.length; i++) indices[iOffset + i] = idx[i] + vOffset;
      iOffset += idx.length;
    } else {
      for (let i = 0; i < pos.count; i++) indices[iOffset + i] = i + vOffset;
      iOffset += pos.count;
    }
    vOffset += pos.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  if (mergedUVs) merged.setAttribute("uv", new THREE.BufferAttribute(mergedUVs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

// a box spanning y 0..height whose top face can be wider/narrower than its
// bottom face. Each side face gets its own vertices and a 0..uRepeat/vRepeat
// UV range so a curtain-wall texture maps cleanly onto every face.
function trapezoidBox(THREE, bottom, height, top, uRepeat = 1, vRepeat = 1) {
  const hb = bottom / 2, ht = top / 2;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let f = 0; f < 4; f++) {
    const a = (f * Math.PI) / 2;
    const c = Math.cos(a), s = Math.sin(a);
    const base = positions.length / 3;
    const corners = [
      [-hb, 0, hb], [hb, 0, hb], [ht, height, ht], [-ht, height, ht],
    ];
    for (const [x, y, z] of corners) {
      positions.push(x * c + z * s, y, -x * s + z * c);
    }
    uvs.push(0, 0, uRepeat, 0, uRepeat, vRepeat, 0, vRepeat);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  // caps
  const cap = positions.length / 3;
  positions.push(-hb, 0, -hb, hb, 0, -hb, hb, 0, hb, -hb, 0, hb);
  positions.push(-ht, height, -ht, ht, height, -ht, ht, height, ht, -ht, height, ht);
  for (let i = 0; i < 8; i++) uvs.push(0, 0);
  indices.push(cap, cap + 1, cap + 2, cap, cap + 2, cap + 3);
  indices.push(cap + 4, cap + 6, cap + 5, cap + 4, cap + 7, cap + 6);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ===========================================================================
// 信義區重要地標 —— 真實座標、可辨識量體
// ---------------------------------------------------------------------------
// OSM 足跡是無名方塊,除了 101 之外的地標都看不出來。下面用實體比例的客製
// 量體取代同位置的方塊:座標由經緯度換算成地圖的公尺座標系(101≈原點,
// x 東為正、z 南為正)。每個地標會把半徑 clearR 內的 OSM 方塊清掉再貼上。
// ===========================================================================
const REAL_LANDMARKS = [
  // 南山廣場 Taipei Nan Shan Plaza —— 全區第二高(272m),招牌是頂部斜切的天空玻璃冠
  { id: "nan-shan-plaza", kind: "nanshan", x: 190, z: -188, rot: 0.02, clearR: 62, obW: 56, obD: 56, obH: 276 },
  // 臺北市政府 Taipei City Hall —— 對稱雙中庭的市政量體,中央鐘塔升高
  { id: "taipei-city-hall", kind: "cityhall", x: -44, z: -402, rot: 0.02, clearR: 130, obW: 182, obD: 122, obH: 60 },
  // 國父紀念館 Sun Yat-sen Memorial Hall —— 黃琉璃飛簷大屋頂,全區最不像其他樓的剪影
  { id: "sun-yat-sen-memorial", kind: "memorial", x: -441, z: -667, rot: 0.0, clearR: 110, obW: 116, obD: 116, obH: 40 },
  // 象山 Elephant Mountain —— 101 背後的綠色山脊,信義天際線必有的背景
  { id: "elephant-mountain", kind: "mountain", x: 660, z: 540, rot: -0.5, clearR: 250, obW: 0, obD: 0, obH: 0 },
];

function polyCentroid(points) {
  let x = 0, z = 0;
  for (const p of points) { x += p[0]; z += p[1]; }
  return [x / points.length, z / points.length];
}

function buildLandmarkModel(THREE, L) {
  let m;
  if (L.kind === "nanshan") m = makeNanShanPlaza(THREE);
  else if (L.kind === "cityhall") m = makeCityHall(THREE);
  else if (L.kind === "memorial") m = makeMemorialHall(THREE);
  else if (L.kind === "mountain") m = makeElephantRidge(THREE);
  else m = new THREE.Group();
  m.position.set(L.x, 0, L.z);
  m.rotation.y = L.rot ?? 0.02;
  return m;
}

// 實拍立面方塊:Facade Color 當牆面、Emission 當夜窗,UV 以牆面公尺換算
function facadeBox(THREE, w, h, d, file, opts = {}) {
  const { repW = 26, repH = 26, color = 0x8a8076, emissive = 0xffd9a6, eInt = 0.85,
          rough = 0.6, metal = 0.22 } = opts;
  const map = loadFacadeTexture(THREE, `${file}_Color.jpg`);
  const emi = loadFacadeTexture(THREE, `${file}_Emission.jpg`);
  for (const t of [map, emi]) t.repeat.set(Math.max(1, w / repW), Math.max(1, h / repH));
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: rough, metalness: metal,
    map, emissive, emissiveMap: emi, emissiveIntensity: eInt,
  });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.y = h / 2;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// 一個頂面沿 x 線性傾斜的箱子(底在 y=0):-x 邊高 hLow、+x 邊高 hHigh
function slantTopBox(THREE, w, d, hLow, hHigh) {
  const geo = new THREE.BoxGeometry(w, hHigh, d);
  geo.translate(0, hHigh / 2, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > hHigh - 0.01) {
      const x = pos.getX(i);
      pos.setY(i, hLow + (hHigh - hLow) * ((x + w / 2) / w));
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// 南山廣場:藍綠玻璃帷幕塔 + 頂部斜切玻璃冠 + 亮緣
function makeNanShanPlaza(THREE) {
  const g = new THREE.Group();
  const W = 52, D = 52, shaftH = 232;

  const map = loadFacadeTexture(THREE, "Facade007_Color.jpg");
  const emi = loadFacadeTexture(THREE, "Facade007_Emission.jpg");
  for (const t of [map, emi]) t.repeat.set(W / 28, shaftH / 120);
  const glass = new THREE.MeshStandardMaterial({
    color: 0x6f93a4, roughness: 0.3, metalness: 0.55,
    map, emissive: 0xbfe2ee, emissiveMap: emi, emissiveIntensity: 1.05,
  });
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(W, shaftH, D), glass);
  shaft.position.y = shaftH / 2; shaft.castShadow = true; shaft.receiveShadow = true;
  g.add(shaft);

  // 斜切玻璃冠(天空花園):一邊 16m、對邊 48m
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0x8fd0e0, roughness: 0.22, metalness: 0.62,
    emissive: 0x4fb6cc, emissiveIntensity: 0.9,
  });
  const crown = new THREE.Mesh(slantTopBox(THREE, W, D, 16, 48), crownMat);
  crown.position.set(0, shaftH, 0);
  crown.castShadow = true;
  g.add(crown);

  // 亮邊冠帶
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(W + 1.6, 3, D + 1.6),
    new THREE.MeshBasicMaterial({
      color: 0x9ff0ff, transparent: true, opacity: 0.6,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })
  );
  trim.position.y = shaftH; g.add(trim);

  // 頂部信標
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(2, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xff5a4f })
  );
  beacon.position.y = shaftH + 50; g.add(beacon);
  return g;
}

// 臺北市政府:對稱市政量體,三道南北樓條 + 前後連廊圍出兩個中庭,中央鐘塔升高
function makeCityHall(THREE) {
  // 米白磁磚+深色橫帶窗的雙十字量體(cityhall 規格),不再用金色照片立面
  const g = new THREE.Group();
  const SPAN_D = 116;
  const spec = CUSTOM_FACADES.cityhall;
  const tex = makeCustomFacadeTextures(THREE, spec);
  const wallMat = new THREE.MeshStandardMaterial({
    map: tex.map,
    emissive: 0xffffff,
    emissiveMap: tex.emissiveMap,
    emissiveIntensity: spec.emissive,
    roughness: spec.rough,
    metalness: spec.metal,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x8e8b80, roughness: 0.85, metalness: 0.05,
    emissive: 0x10161f, emissiveIntensity: 0.4,
  });
  const bar = (x, z, w, h, d) => {
    const m = makeCustomWallBox(THREE, w, h, d, wallMat, spec);
    m.position.set(x, 0, z);
    g.add(m);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w, 0.6, d), roofMat);
    roof.position.set(x, h + 0.3, z);
    roof.castShadow = roof.receiveShadow = true;
    g.add(roof);
  };
  // 三道南北樓條
  bar(-66, 0, 30, 44, SPAN_D);
  bar(66, 0, 30, 44, SPAN_D);
  bar(0, 0, 40, 56, SPAN_D);
  // 前後連廊(東西向)圍出兩個中庭
  bar(0, 48, 168, 40, 20);
  bar(0, -48, 168, 40, 20);
  // 中央鐘塔頂冠
  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(34, 8, 34),
    new THREE.MeshStandardMaterial({ color: 0x9a958a, roughness: 0.6, metalness: 0.15,
      emissive: 0x2a3340, emissiveIntensity: 0.5 })
  );
  cap.position.y = 60; g.add(cap);
  const clockGlow = new THREE.Mesh(
    new THREE.BoxGeometry(36, 4, 36),
    new THREE.MeshBasicMaterial({ color: 0xffe6a8, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false })
  );
  clockGlow.position.y = 56; g.add(clockGlow);
  return g;
}

// 國父紀念館:石造台基 + 紅柱列 + 黃琉璃飛簷大屋頂(凹弧簷、翹角)
function makeMemorialHall(THREE) {
  const g = new THREE.Group();
  const HALF = 55;            // 台基半寬
  const podiumH = 13;
  const colH = 11;
  const eaveY = podiumH + colH;   // 簷口高度
  const apexY = eaveY + 22;       // 屋脊高度
  const overhang = 11;            // 出簷
  const cornerLift = 10;          // 翹角抬升量

  // 台基(暖石)
  const podium = facadeBox(THREE, HALF * 2, podiumH, HALF * 2, "Facade017",
    { repW: 30, repH: 16, color: 0x9c8f7c, eInt: 0.5 });
  g.add(podium);

  // 柱列(四面,暖紅褐)—— 合併成一組
  const colMat = new THREE.MeshStandardMaterial({
    color: 0x9a5a44, roughness: 0.6, metalness: 0.1,
    emissive: 0x40160e, emissiveIntensity: 0.5,
  });
  const cols = [];
  const per = 9, inset = HALF - 4;
  for (let s = 0; s < 4; s++) {
    for (let i = 0; i <= per; i++) {
      const t = -inset + (2 * inset) * (i / per);
      let x, z;
      if (s === 0) { x = t; z = inset; }
      else if (s === 1) { x = t; z = -inset; }
      else if (s === 2) { x = inset; z = t; }
      else { x = -inset; z = t; }
      cols.push(new THREE.BoxGeometry(3, colH, 3).translate(x, podiumH + colH / 2, z));
    }
  }
  g.add(new THREE.Mesh(mergeGeometries(THREE, cols), colMat));

  // 入口暖光
  const innerGlow = new THREE.PointLight(0xffcf8a, 1.4, 160, 2);
  innerGlow.position.set(0, podiumH + 6, 0); g.add(innerGlow);

  // 黃琉璃大屋頂(凹弧簷 + 翹角)
  const R = HALF + overhang;
  const perEdge = 10;
  const corners = [[-R, -R], [R, -R], [R, R], [-R, R]];
  const ring = [];
  for (let e = 0; e < 4; e++) {
    const a = corners[e], b = corners[(e + 1) % 4];
    for (let s = 0; s < perEdge; s++) {
      const u = s / perEdge;
      const x = a[0] + (b[0] - a[0]) * u;
      const z = a[1] + (b[1] - a[1]) * u;
      const lift = cornerLift * Math.pow(2 * u - 1, 2); // 中段低、兩端(角)高 → 凹弧
      const flare = 1 + 0.06 * Math.pow(2 * u - 1, 4);   // 翹角微微外張
      ring.push([x * flare, eaveY + lift, z * flare]);
    }
  }
  const pos = [0, apexY, 0];
  for (const p of ring) pos.push(p[0], p[1], p[2]);
  const idx = [];
  const n = ring.length;
  for (let i = 0; i < n; i++) idx.push(0, 1 + i, 1 + ((i + 1) % n));
  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  roofGeo.setIndex(idx);
  roofGeo.computeVertexNormals();
  const roof = new THREE.Mesh(roofGeo, new THREE.MeshStandardMaterial({
    color: 0xe6b03a, roughness: 0.42, metalness: 0.25,
    emissive: 0x6a4612, emissiveIntensity: 0.6, side: THREE.DoubleSide,
  }));
  roof.castShadow = true;
  g.add(roof);

  // 屋脊金頂
  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(2.4, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xffd874, emissive: 0x6a4d12, emissiveIntensity: 0.8,
      roughness: 0.35, metalness: 0.6 })
  );
  finial.position.y = apexY + 1.5; g.add(finial);
  return g;
}

// 象山:101 背後的綠色山脊(變形半球 + 樹冠點雲)
function makeElephantRidge(THREE) {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(210, 56, 34);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if (v.y < 0) v.y *= 0.04;
    const ridge =
      (Math.sin(v.x * 0.03) * Math.cos(v.z * 0.04) + Math.sin(v.z * 0.02 + 1.3)) * 18 +
      (Math.sin(v.x * 0.09 + 2.1) + Math.cos(v.z * 0.11)) * 9 +
      Math.sin(v.x * 0.21 + v.z * 0.18) * 4;
    const k = Math.max(0, v.y) / 210;
    v.y = v.y * 0.5 + ridge * k;
    v.x += Math.sin(v.z * 0.05) * 12;
    v.z += Math.cos(v.x * 0.04) * 8;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const hill = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: 0x11200f, roughness: 1.0, metalness: 0.0,
    emissive: 0x060f08, emissiveIntensity: 0.22, flatShading: true,
  }));
  hill.scale.set(2.0, 0.72, 1.35);
  hill.position.y = -12;
  hill.castShadow = true; hill.receiveShadow = true;
  g.add(hill);

  const tp = [], tc = [];
  const c1 = new THREE.Color(0x294326), c2 = new THREE.Color(0x16280f), c3 = new THREE.Color(0x1f3a1a);
  for (let i = 0; i < 3000; i++) {
    const ang = Math.random() * Math.PI * 2;
    const rr = Math.pow(Math.random(), 0.55);
    const lx = Math.cos(ang) * rr * 210 * 2.0;
    const lz = Math.sin(ang) * rr * 210 * 1.35;
    const hy = Math.max(0, 1 - rr) * 118 + 3;
    tp.push(lx, hy, lz);
    const c = Math.random() < 0.4 ? c1 : Math.random() < 0.6 ? c2 : c3;
    tc.push(c.r, c.g, c.b);
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute("position", new THREE.Float32BufferAttribute(tp, 3));
  tg.setAttribute("color", new THREE.Float32BufferAttribute(tc, 3));
  g.add(new THREE.Points(tg, new THREE.PointsMaterial({
    size: 5, vertexColors: true, transparent: true, opacity: 0.92,
    sizeAttenuation: true, depthWrite: false,
  })));

  // 地形足跡:供魚群避讓使用的橢圓罩(半徑 = 球半徑 × 水平縮放,峰高蓋過樹冠)
  // —— 魚群會被抬到這個表面上方飛掠,而不會穿進山體裡。
  g.userData.terrain = { ax: 210 * 2.0, az: 210 * 1.35, peak: 124 };
  return g;
}
