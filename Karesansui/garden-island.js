// Garden 1 — 島庭: moss islands, stone triad, cherry / maple / pine,
// lantern and the waterfall corner. (The original layout.)
import * as THREE from "../shared/vendor/three.module.js";
import { createWaterfall } from "./waterfall.js";
import { buildDeciduousTree, buildPine, buildMossMound, setLeafPalette, SEASON_FLORA } from "./flora.js";
import { buildWall, createRock, createLantern, snowMat } from "./parts.js";

export function buildIslandGarden() {
  const group = new THREE.Group();
  group.name = "島庭";
  const snowGroup = new THREE.Group();
  snowGroup.visible = false;
  group.add(snowGroup);
  const lanternLights = [];

  // walls
  const backWall = buildWall(15.8);
  backWall.position.set(0, 0, -5.05);
  group.add(backWall);
  const leftWall = buildWall(10.6);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-7.55, 0, 0.1);
  group.add(leftWall);

  // backdrop forest + hedge
  const forestMat = new THREE.MeshStandardMaterial({ color: 0x4a6b3c, roughness: 1 });
  [
    [-5.5, 1.9, -7.2, 2.6], [-1.5, 2.3, -7.8, 3.1], [2.8, 1.7, -7.0, 2.4],
    [6.4, 2.1, -7.6, 2.8], [-8.8, 1.8, -3.5, 2.5], [-8.4, 2.2, 1.5, 2.9]
  ].forEach(([x, y, z, s], i) => {
    const blob = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), forestMat.clone());
    blob.material.color.offsetHSL((i % 3 - 1) * 0.015, 0, (i % 2 ? 0.03 : -0.04));
    blob.position.set(x, y, z);
    blob.scale.set(s, s * 0.72, s * 0.9);
    group.add(blob);
  });
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x32502f, roughness: 1 });
  for (let z = -3.6; z <= 4.2; z += 1.55) {
    const bush = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), hedgeMat.clone());
    bush.material.color.offsetHSL(0, 0, (Math.sin(z * 7.3) * 0.04));
    bush.position.set(7.95, 0.55, z);
    bush.scale.set(0.95, 0.8, 0.98);
    bush.castShadow = true;
    group.add(bush);
  }

  // rocks
  createRock(group, snowGroup, 11, 0.6, 1.3, 0.52, 2.55, -1.15, 0.4);
  createRock(group, snowGroup, 23, 0.56, 0.55, 0.5, 1.6, -0.6, 1.8);
  createRock(group, snowGroup, 37, 0.72, 0.32, 0.6, 2.95, -0.3, -0.7);
  createRock(group, snowGroup, 51, 0.5, 0.46, 0.44, -2.85, 1.85, 0.9);
  createRock(group, snowGroup, 67, 0.32, 0.24, 0.3, -2.25, 2.2, 2.1);

  // moss islands
  const mossMats = [];
  function placeMoss(seed, radius, x, z) {
    const moss = buildMossMound({ seed, radius });
    moss.group.position.set(x, 0.045, z);
    group.add(moss.group);
    mossMats.push(moss.material);
  }
  placeMoss(5, 1.65, 2.3, -0.85);
  placeMoss(9, 1.3, -1.7, -3.35);
  placeMoss(13, 1.5, 5.2, -2.65);
  placeMoss(17, 1.0, -5.9, 0.75);

  // trees
  const cherry = buildDeciduousTree({ seed: 101, height: 3.0, lean: 0.2, barkColor: 0x5a4434, leafCount: 950, leafSize: 0.1, spread: 1.05 });
  cherry.group.position.set(-1.7, 0.16, -3.35);
  cherry.group.rotation.y = 0.7;
  group.add(cherry.group);

  const maple = buildDeciduousTree({ seed: 202, height: 2.7, lean: -0.24, barkColor: 0x46362a, leafCount: 1050, leafSize: 0.108, spread: 1.2 });
  maple.group.position.set(5.2, 0.18, -2.65);
  maple.group.rotation.y = -0.4;
  group.add(maple.group);

  const pine = buildPine({ seed: 303, height: 2.4 });
  pine.group.position.set(-5.9, 0.12, 0.75);
  pine.group.rotation.y = 1.9;
  group.add(pine.group);

  group.updateMatrixWorld(true);
  pine.pads.forEach((pad) => {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), snowMat);
    const wp = pad.getWorldPosition(new THREE.Vector3());
    cap.scale.set(pad.scale.x * pad.geometry.parameters.radius * 0.92, 0.07, pad.scale.z * pad.geometry.parameters.radius * 0.88);
    cap.position.set(wp.x, wp.y + pad.scale.y * pad.geometry.parameters.radius * 0.7, wp.z);
    snowGroup.add(cap);
  });

  createLantern(group, snowGroup, lanternLights, -3.15, -3.7, 0.95);

  // waterfall corner
  const waterfall = createWaterfall();
  group.add(waterfall.group);

  group.updateMatrixWorld(true);
  const cherryCanopy = cherry.group.localToWorld(cherry.canopy.center.clone());
  const mapleCanopy = maple.group.localToWorld(maple.canopy.center.clone());

  const sandFeatures = [
    ...waterfall.sandFeatures,
    { x: 2.3, z: -0.85, r: 1.7 },
    { x: -1.7, z: -3.35, r: 1.35 },
    { x: 5.2, z: -2.65, r: 1.55 },
    { x: -5.9, z: 0.75, r: 1.05 },
    { x: -2.65, z: 1.95, r: 0.95 },
    { x: -3.15, z: -3.7, r: 0.55 }
  ];

  function applySeason(season) {
    const flora = SEASON_FLORA[season];
    setLeafPalette(cherry.leaves, flora.cherry, 11);
    setLeafPalette(maple.leaves, flora.maple, 23);
    cherry.leaves.visible = flora.deciduousVisible;
    maple.leaves.visible = flora.deciduousVisible;
    mossMats.forEach((m, i) => {
      m.color.set(flora.moss);
      m.color.offsetHSL((i % 3 - 1) * 0.012, 0, (i % 2 ? 0.02 : -0.025));
    });
    waterfall.setWinter(season === "winter");
    snowGroup.visible = season === "winter";
  }

  function particleConfig(season) {
    if (season === "spring") {
      const r = cherry.canopy.r + 0.5;
      return {
        count: 80, colors: ["#f4bcca", "#f0aabd", "#fad2dc"], size: 0.85, fall: 0.3, sway: 0.3,
        region: {
          min: new THREE.Vector3(cherryCanopy.x - r, 0.6, cherryCanopy.z - r),
          max: new THREE.Vector3(cherryCanopy.x + r, cherryCanopy.y + cherry.canopy.r, cherryCanopy.z + r)
        }
      };
    }
    if (season === "autumn") {
      const r = maple.canopy.r + 0.5;
      return {
        count: 60, colors: ["#c2422c", "#d95f31", "#a93226", "#dd8a3e"], size: 1.25, fall: 0.5, sway: 0.35,
        region: {
          min: new THREE.Vector3(mapleCanopy.x - r, 0.6, mapleCanopy.z - r),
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

  function update(t, dt, hooks) {
    waterfall.update(t);
    const sway = Math.sin(t * 0.7) * 0.009;
    cherry.leaves.rotation.z = sway;
    maple.leaves.rotation.z = Math.sin(t * 0.62 + 1.7) * 0.009;
  }

  return {
    group, sandFeatures, lanternLights, snowGroup,
    applySeason, particleConfig, update,
    audio: { waterfall: true, shishi: false }
  };
}
