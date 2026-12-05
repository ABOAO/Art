// Garden 2 — 石庭: fifteen stones in five groups on open gravel,
// low walls on three sides, distant mountain ridges beyond.
import * as THREE from "../shared/vendor/three.module.js";
import { buildDeciduousTree, buildMossMound, setLeafPalette, SEASON_FLORA } from "./flora.js";
import { buildWall, createRock } from "./parts.js";

function ridge(x, z, w, h, color) {
  const geo = new THREE.IcosahedronGeometry(1, 3);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    const n = 1 + Math.sin(v.x * 2.2 + x) * 0.16 + Math.cos(v.z * 3.1 + z) * 0.1;
    v.multiplyScalar(n);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshBasicMaterial({ color, fog: true });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, 0, z);
  m.scale.set(w, h, w * 0.5);
  return m;
}

export function buildStoneGarden() {
  const group = new THREE.Group();
  group.name = "石庭";
  const snowGroup = new THREE.Group();
  snowGroup.visible = false;
  group.add(snowGroup);
  const lanternLights = [];

  // low walls on three sides
  const backWall = buildWall(15.8, 1.08);
  backWall.position.set(0, 0, -5.05);
  group.add(backWall);
  const leftWall = buildWall(10.6, 1.08);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-7.55, 0, 0.1);
  group.add(leftWall);
  const rightWall = buildWall(10.6, 1.08);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(7.55, 0, 0.1);
  group.add(rightWall);

  // distant mountains (unlit, fade with sky)
  const mountains = [
    ridge(-26, -46, 24, 9.5, 0x6f7f99),
    ridge(2, -52, 30, 12, 0x5f7090),
    ridge(30, -48, 26, 8.5, 0x76869f),
    ridge(-44, -34, 18, 6.5, 0x8492a8),
    ridge(48, -30, 20, 7, 0x8090a6)
  ];
  mountains.forEach((m) => group.add(m));

  // trees leaning in from outside the walls
  const cherry = buildDeciduousTree({ seed: 404, height: 3.4, lean: 0.42, barkColor: 0x5a4434, leafCount: 900, leafSize: 0.1, spread: 1.1 });
  cherry.group.position.set(-8.6, 0.1, -2.2);
  cherry.group.rotation.y = -0.5;
  group.add(cherry.group);

  const maple = buildDeciduousTree({ foliage: "maple", seed: 505, height: 3.1, lean: -0.4, barkColor: 0x46362a, leafCount: 950, leafSize: 0.105, spread: 1.15 });
  maple.group.position.set(8.7, 0.1, -3.0);
  maple.group.rotation.y = 2.4;
  group.add(maple.group);

  // fifteen stones in five clusters, each on a moss collar
  const clusters = [
    {
      x: -4.4, z: -1.3, r: 1.5, rocks: [
        [111, 0.62, 1.05, 0.55, -4.7, -1.5, 0.5], [123, 0.5, 0.42, 0.44, -3.8, -0.9, 1.6],
        [131, 0.34, 0.26, 0.3, -5.2, -0.7, 2.4], [149, 0.4, 0.3, 0.36, -4.0, -1.9, -0.8],
        [157, 0.26, 0.18, 0.24, -3.4, -1.5, 0.2]
      ]
    },
    {
      x: -0.9, z: 1.1, r: 1.0, rocks: [
        [211, 0.55, 0.62, 0.5, -1.1, 0.95, -0.4], [223, 0.34, 0.24, 0.3, -0.4, 1.45, 1.2]
      ]
    },
    {
      x: 1.9, z: -1.8, r: 1.25, rocks: [
        [311, 0.6, 0.78, 0.54, 1.7, -2.05, 0.9], [317, 0.42, 0.32, 0.38, 2.5, -1.5, -1.3],
        [331, 0.3, 0.2, 0.26, 1.3, -1.25, 0.3]
      ]
    },
    {
      x: 4.5, z: 0.6, r: 0.95, rocks: [
        [411, 0.5, 0.5, 0.46, 4.3, 0.45, 1.9], [421, 0.3, 0.22, 0.27, 5.0, 0.95, -0.6]
      ]
    },
    {
      x: 5.9, z: -2.7, r: 1.1, rocks: [
        [511, 0.55, 0.68, 0.5, 5.7, -2.95, -0.3], [523, 0.38, 0.28, 0.34, 6.4, -2.35, 1.1],
        [541, 0.27, 0.18, 0.24, 5.2, -2.2, 2.0]
      ]
    }
  ];

  const mossMats = [];
  clusters.forEach((c, i) => {
    const moss = buildMossMound({ seed: 31 + i * 7, radius: c.r });
    moss.group.position.set(c.x, 0.04, c.z);
    moss.group.scale.y = 0.55;
    group.add(moss.group);
    mossMats.push(moss.material);
    c.rocks.forEach(([seed, sx, sy, sz, x, z, ry]) => createRock(group, snowGroup, seed, sx, sy, sz, x, z, ry));
  });

  group.updateMatrixWorld(true);
  const cherryCanopy = cherry.group.localToWorld(cherry.canopy.center.clone());
  const mapleCanopy = maple.group.localToWorld(maple.canopy.center.clone());

  const sandFeatures = clusters.map((c) => ({ x: c.x, z: c.z, r: c.r + 0.25 }));

  function applySeason(season) {
    const flora = SEASON_FLORA[season];
    setLeafPalette(cherry.leaves, flora.cherry, 11, season === "spring");
    setLeafPalette(maple.leaves, flora.maple, 23);
    cherry.leaves.visible = flora.deciduousVisible;
    maple.leaves.visible = flora.deciduousVisible;
    mossMats.forEach((m, i) => {
      m.color.set(flora.moss);
      m.color.offsetHSL((i % 3 - 1) * 0.012, 0, (i % 2 ? 0.02 : -0.025));
    });
    snowGroup.visible = season === "winter";
    const mountainTints = {
      spring: [0x7d8aa4, 0x6d7e9c], summer: [0x6f7f99, 0x5f7090],
      autumn: [0x82798f, 0x6f6a85], winter: [0x9aa5b5, 0x8b97ab]
    }[season];
    mountains.forEach((m, i) => m.material.color.set(i % 2 ? mountainTints[0] : mountainTints[1]));
  }

  function particleConfig(season) {
    if (season === "spring") {
      // petals blown across the whole field from the west cherry
      return {
        count: 70, colors: ["#f4bcca", "#f0aabd", "#fad2dc"], size: 0.85, fall: 0.26, sway: 0.5,
        region: {
          min: new THREE.Vector3(-8.5, 0.7, -4.4),
          max: new THREE.Vector3(2.5, cherryCanopy.y + 1.2, 3.6)
        }
      };
    }
    if (season === "autumn") {
      const r = maple.canopy.r + 0.6;
      return {
        count: 55, colors: ["#c2422c", "#d95f31", "#a93226", "#dd8a3e"], size: 1.25, fall: 0.5, sway: 0.4,
        region: {
          min: new THREE.Vector3(mapleCanopy.x - r - 1.5, 0.6, mapleCanopy.z - r),
          max: new THREE.Vector3(mapleCanopy.x + r, mapleCanopy.y + maple.canopy.r, mapleCanopy.z + r)
        }
      };
    }
    if (season === "winter") {
      return {
        count: 130, colors: ["#ffffff", "#f2f6fa"], size: 0.6, fall: 0.55, sway: 0.14,
        region: { min: new THREE.Vector3(-7.6, 3.2, -5.2), max: new THREE.Vector3(7.6, 6.0, 5.2) }
      };
    }
    return null;
  }

  function update(t) {
    cherry.leaves.rotation.z = Math.sin(t * 0.66) * 0.01;
    maple.leaves.rotation.z = Math.sin(t * 0.58 + 2.3) * 0.01;
  }

  return {
    group, sandFeatures, lanternLights, snowGroup,
    applySeason, particleConfig, update,
    audio: { waterfall: false, shishi: false }
  };
}
