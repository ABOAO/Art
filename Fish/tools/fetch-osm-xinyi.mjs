import { writeFile } from "node:fs/promises";

const BBOX = {
  south: 25.0282,
  west: 121.5560,
  north: 25.0438,
  east: 121.5735,
};

const CENTER = {
  lat: 25.0339639,
  lon: 121.5644722,
};

const OVERPASS = "https://overpass-api.de/api/interpreter";

const query = `
[out:json][timeout:25];
(
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service|pedestrian|living_street|footway|path|steps)$"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  way["building"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  way["leisure"~"^(park|garden)$"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  way["landuse"~"^(grass|forest|recreation_ground)$"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  way["natural"~"^(wood|water)$"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
);
out body geom qt;
`.trim();

const latRad = CENTER.lat * Math.PI / 180;
const metersPerLat =
  111132.92 -
  559.82 * Math.cos(2 * latRad) +
  1.175 * Math.cos(4 * latRad) -
  0.0023 * Math.cos(6 * latRad);
const metersPerLon =
  111412.84 * Math.cos(latRad) -
  93.5 * Math.cos(3 * latRad) +
  0.118 * Math.cos(5 * latRad);

const roadWidths = {
  motorway: 42,
  trunk: 38,
  primary: 34,
  secondary: 30,
  tertiary: 24,
  unclassified: 18,
  residential: 15,
  living_street: 13,
  service: 10,
  pedestrian: 12,
  footway: 4,
  path: 4,
  steps: 3,
};

const projectedBounds = (() => {
  const nw = project({ lat: BBOX.north, lon: BBOX.west });
  const se = project({ lat: BBOX.south, lon: BBOX.east });
  return {
    minX: Math.min(nw[0], se[0]),
    maxX: Math.max(nw[0], se[0]),
    minZ: Math.min(nw[1], se[1]),
    maxZ: Math.max(nw[1], se[1]),
  };
})();

const flowRoadTypes = new Set([
  "motorway",
  "trunk",
  "primary",
  "secondary",
  "tertiary",
  "unclassified",
  "residential",
  "living_street",
  "service",
  "pedestrian",
]);

function project({ lat, lon }) {
  return [
    round((lon - CENTER.lon) * metersPerLon),
    round(-(lat - CENTER.lat) * metersPerLat),
  ];
}

function round(n) {
  return Math.round(n * 10) / 10;
}

function hash01(value) {
  const s = Math.sin(value * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

function distToSegmentSq(p, a, b) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  if (Math.abs(dx) + Math.abs(dz) < 1e-9) {
    const px = p[0] - a[0];
    const pz = p[1] - a[1];
    return px * px + pz * pz;
  }
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)));
  const x = a[0] + dx * t;
  const z = a[1] + dz * t;
  const px = p[0] - x;
  const pz = p[1] - z;
  return px * px + pz * pz;
}

function simplify(points, tolerance) {
  if (points.length <= 2) return points;
  const tol2 = tolerance * tolerance;
  const keep = new Array(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;

  function step(first, last) {
    let best = -1;
    let bestD = 0;
    for (let i = first + 1; i < last; i++) {
      const d = distToSegmentSq(points[i], points[first], points[last]);
      if (d > bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0 && bestD > tol2) {
      keep[best] = true;
      step(first, best);
      step(best, last);
    }
  }

  step(0, points.length - 1);
  return points.filter((_, i) => keep[i]);
}

function cleanPoints(points, minStep = 0.8) {
  const out = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= minStep) out.push(p);
  }
  return out;
}

function isInsideBounds(point, margin = 0) {
  return (
    point[0] >= projectedBounds.minX - margin &&
    point[0] <= projectedBounds.maxX + margin &&
    point[1] >= projectedBounds.minZ - margin &&
    point[1] <= projectedBounds.maxZ + margin
  );
}

function clippedPolylineChunks(points, margin = 80) {
  const chunks = [];
  let chunk = [];
  for (let i = 0; i < points.length; i++) {
    const keep =
      isInsideBounds(points[i], margin) ||
      (i > 0 && isInsideBounds(points[i - 1], margin)) ||
      (i < points.length - 1 && isInsideBounds(points[i + 1], margin));
    if (keep) {
      chunk.push(points[i]);
    } else if (chunk.length) {
      if (chunk.length >= 2) chunks.push(chunk);
      chunk = [];
    }
  }
  if (chunk.length >= 2) chunks.push(chunk);
  return chunks;
}

function closeRing(points) {
  if (points.length < 3) return points;
  const first = points[0];
  const last = points[points.length - 1];
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1) return points.slice(0, -1);
  return points;
}

function polygonArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(area) / 2;
}

function centroid(points) {
  let x = 0;
  let z = 0;
  for (const p of points) {
    x += p[0];
    z += p[1];
  }
  return [round(x / points.length), round(z / points.length)];
}

function parseMeters(value) {
  if (!value) return null;
  const match = String(value).replace(",", ".").match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const n = Number(match[0]);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

function buildingHeight(tags, area, id, center) {
  const explicit = parseMeters(tags.height);
  if (explicit) return Math.min(520, Math.max(4, explicit));

  const levels = parseMeters(tags["building:levels"]);
  if (levels) return Math.min(220, Math.max(4, levels * 3.45 + 2));

  const centrality = Math.max(0, 1 - Math.hypot(center[0], center[1]) / 850);
  const bulk = Math.min(30, Math.sqrt(area) * 0.26);
  return round(8 + bulk + centrality * 32 + hash01(id) * 18);
}

function buildingColor(area, height, id) {
  const warmth = hash01(id + 17);
  const lift = 0.78 + hash01(id + 31) * 0.28;
  const base = warmth > 0.62
    ? [0.40, 0.37, 0.32]
    : warmth > 0.34
      ? [0.34, 0.38, 0.42]
      : [0.30, 0.34, 0.40];
  const tall = Math.min(0.18, height / 1200);
  const large = Math.min(0.10, area / 50000);
  return base.map((v) => round(Math.min(0.72, (v + tall + large) * lift)));
}

async function fetchOsm() {
  const url = `${OVERPASS}?data=${encodeURIComponent(query)}`;
  const response = await fetch(url, {
    headers: {
      accept: "application/json",
      "user-agent": "Codex Xinyi map alignment prototype",
    },
  });
  if (!response.ok) {
    throw new Error(`Overpass ${response.status}: ${await response.text()}`);
  }
  return response.json();
}

function convert(osm) {
  const roads = [];
  const buildings = [];
  const landuse = [];
  // Several OSM ways match the 101 name (the tower, the shopping-mall podium,
  // the MRT station). Collect them all, then pick the tower itself — the one
  // with the tallest explicit height — for the landmark anchor. The other
  // matches stay in the regular building list so the block isn't left empty.
  const candidates101 = [];
  let tower101 = { x: 0, z: 20, rot: 0.02 };

  for (const element of osm.elements || []) {
    if (element.type !== "way" || !Array.isArray(element.geometry)) continue;
    const tags = element.tags || {};
    const rawPoints = cleanPoints(element.geometry.map(project));

    if (tags.highway) {
      const chunks = clippedPolylineChunks(rawPoints);
      for (let i = 0; i < chunks.length; i++) {
        const points = simplify(chunks[i], tags.highway === "footway" || tags.highway === "path" ? 1.4 : 2.2);
        if (points.length < 2) continue;
        roads.push({
          id: element.id * 10 + i,
          name: tags.name || "",
          kind: tags.highway,
          width: roadWidths[tags.highway] || 12,
          flow: flowRoadTypes.has(tags.highway) && tags.area !== "yes",
          points,
        });
      }
      continue;
    }

    const ring = simplify(closeRing(rawPoints), 1.2);
    if (ring.length < 3) continue;
    const area = polygonArea(ring);
    const c = centroid(ring);
    if (!isInsideBounds(c, 40)) continue;

    if (tags.building) {
      if (area < 40) continue;
      const name = tags.name || tags["name:en"] || "";
      const height = buildingHeight(tags, area, element.id, c);
      const building = {
        id: element.id,
        name,
        area: round(area),
        height,
        color: buildingColor(area, height, element.id),
        points: ring,
      };
      if (/Taipei 101|台北101|臺北101/i.test(name)) {
        candidates101.push({ building, center: c, explicitHeight: parseMeters(tags.height) || 0 });
        continue;
      }
      buildings.push(building);
      continue;
    }

    if (tags.leisure || tags.landuse || tags.natural) {
      if (area < 80) continue;
      landuse.push({
        id: element.id,
        name: tags.name || "",
        kind: tags.leisure || tags.landuse || tags.natural,
        area: round(area),
        points: simplify(ring, 2.4),
      });
    }
  }

  if (candidates101.length) {
    // The tower has height=508 in OSM; tie-break by distance to the map
    // center, which is Taipei 101's own coordinate.
    candidates101.sort((a, b) =>
      (b.explicitHeight - a.explicitHeight) ||
      (Math.hypot(a.center[0], a.center[1]) - Math.hypot(b.center[0], b.center[1]))
    );
    const tower = candidates101.shift();
    tower101 = { x: tower.center[0], z: tower.center[1], rot: 0.02 };
    for (const extra of candidates101) buildings.push(extra.building);
  }

  roads.sort((a, b) => b.width - a.width);
  buildings.sort((a, b) => b.area - a.area);
  landuse.sort((a, b) => b.area - a.area);

  return {
    generatedAt: new Date().toISOString(),
    source: "OpenStreetMap contributors via Overpass API",
    license: "ODbL-1.0",
    center: CENTER,
    bbox: BBOX,
    tower101,
    roads,
    buildings,
    landuse,
  };
}

function serialize(data) {
  return `// Generated by tools/fetch-osm-xinyi.mjs from OpenStreetMap data.\n` +
    `// Source: ${data.source}; license: ${data.license}; generated: ${data.generatedAt}\n` +
    `export const REAL_MAP = ${JSON.stringify(data)};\n`;
}

const osm = await fetchOsm();
const data = convert(osm);
await writeFile(new URL("../realMapData.js", import.meta.url), serialize(data));

console.log(`roads=${data.roads.length}`);
console.log(`flowRoads=${data.roads.filter((r) => r.flow).length}`);
console.log(`buildings=${data.buildings.length}`);
console.log(`landuse=${data.landuse.length}`);
console.log(`tower101=(${data.tower101.x}, ${data.tower101.z})`);
