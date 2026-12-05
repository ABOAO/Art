// Garden 3 — 月庭: bamboo grove, kōgetsudai sand cone, pine, lanterns and
// a working shishi-odoshi (bamboo deer-scarer that clacks).
import * as THREE from "../shared/vendor/three.module.js";
import {
  buildDeciduousTree, buildPine, buildMossMound, buildBambooGrove,
  setLeafPalette, SEASON_FLORA
} from "./flora.js";
import { buildWall, createRock, createLantern, snowMat } from "./parts.js";

const CONE_TONES = { spring: "#efe7d2", summer: "#ece5d3", autumn: "#e9dcc2", winter: "#f3f2ec" };

function buildShishiOdoshi() {
  const root = new THREE.Group();
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0x9caf6c, roughness: 0.7 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x6d7c4a, roughness: 0.8 });

  // strike stone
  const stone = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: 0x6a6b64, roughness: 0.95 }));
  stone.scale.set(1.3, 0.6, 1.1);
  stone.position.set(-0.3, 0.08, 0);
  stone.castShadow = true;
  root.add(stone);

  // support posts + crossbar
  [-0.14, 0.14].forEach((z) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.5, 7), bambooMat);
    post.position.set(0, 0.25, z);
    post.castShadow = true;
    root.add(post);
  });
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 6), darkMat);
  axle.rotation.x = Math.PI / 2;
  axle.position.set(0, 0.46, 0);
  root.add(axle);

  // pivoting tube (pivot at origin of this group)
  const arm = new THREE.Group();
  arm.position.set(0, 0.46, 0);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.64, 8), bambooMat.clone());
  tube.rotation.z = Math.PI / 2;
  tube.position.x = 0.1; // mouth end heavier side toward +x
  tube.castShadow = true;
  arm.add(tube);
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 8), darkMat);
  lip.rotation.z = Math.PI / 2;
  lip.position.x = 0.42;
  arm.add(lip);
  root.add(arm);

  // water spout above the mouth
  const spoutPost = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.95, 7), bambooMat);
  spoutPost.position.set(0.72, 0.475, 0);
  spoutPost.castShadow = true;
  root.add(spoutPost);
  const spoutArm = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.34, 7), bambooMat);
  spoutArm.rotation.z = Math.PI / 2;
  spoutArm.position.set(0.57, 0.9, 0);
  root.add(spoutArm);

  // thin water stream from spout to tube mouth
  const stream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.012, 0.42, 6),
    new THREE.MeshBasicMaterial({ color: 0xcfe4ea, transparent: true, opacity: 0.5 })
  );
  stream.position.set(0.43, 0.68, 0);
  root.add(stream);

  // pebble bed
  const pebbleMat = new THREE.MeshStandardMaterial({ color: 0x55564f, roughness: 0.95 });
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.05 + Math.random() * 0.04, 8, 6), pebbleMat);
    p.scale.y = 0.55;
    p.position.set(Math.cos(a) * (0.3 + Math.random() * 0.25), 0.035, Math.sin(a) * (0.25 + Math.random() * 0.2));
    root.add(p);
  }

  return { root, arm, stream };
}

export function buildMoonGarden() {
  const group = new THREE.Group();
  group.name = "月庭";
  const snowGroup = new THREE.Group();
  snowGroup.visible = false;
  group.add(snowGroup);
  const lanternLights = [];

  // back wall + bamboo groves rising behind it
  const backWall = buildWall(15.8, 1.2);
  backWall.position.set(0, 0, -5.05);
  group.add(backWall);

  const groveBack = buildBambooGrove({ seed: 21, count: 52, width: 16, depth: 2.8 });
  groveBack.group.position.set(0, 0, -6.6);
  group.add(groveBack.group);
  const groveLeft = buildBambooGrove({ seed: 47, count: 30, width: 10, depth: 2.4 });
  groveLeft.group.rotation.y = Math.PI / 2;
  groveLeft.group.position.set(-8.6, 0, 0.2);
  group.add(groveLeft.group);

  // hedge along the right
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x32502f, roughness: 1 });
  for (let z = -3.6; z <= 4.2; z += 1.55) {
    const bush = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), hedgeMat.clone());
    bush.material.color.offsetHSL(0, 0, (Math.sin(z * 7.3) * 0.04));
    bush.position.set(7.95, 0.55, z);
    bush.scale.set(0.95, 0.8, 0.98);
    bush.castShadow = true;
    group.add(bush);
  }

  // kōgetsudai — moon-viewing sand cone
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xece5d3, roughness: 1 });
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 1.18, 0.72, 48), coneMat);
  cone.position.set(0.9, 0.36, -0.7);
  cone.castShadow = true;
  cone.receiveShadow = true;
  group.add(cone);
  const coneSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.62, 0.1, 48), snowMat);
  coneSnow.position.set(0.9, 0.74, -0.7);
  snowGroup.add(coneSnow);

  // rocks
  createRock(group, snowGroup, 71, 0.55, 0.85, 0.5, -3.4, -1.7, 0.6);
  createRock(group, snowGroup, 83, 0.4, 0.3, 0.36, -2.6, -1.1, 1.9);
  createRock(group, snowGroup, 97, 0.45, 0.4, 0.4, 4.3, 1.3, -0.7);
  createRock(group, snowGroup, 109, 0.3, 0.2, 0.26, 4.9, 1.8, 1.3);

  // moss + trees
  const mossMats = [];
  function placeMoss(seed, radius, x, z) {
    const moss = buildMossMound({ seed, radius });
    moss.group.position.set(x, 0.045, z);
    group.add(moss.group);
    mossMats.push(moss.material);
  }
  placeMoss(3, 1.35, -3.0, -1.4);
  placeMoss(7, 1.15, 4.6, 1.5);
  placeMoss(11, 1.25, -5.6, 2.3);
  placeMoss(15, 0.95, 5.6, -3.0);

  const cherry = buildDeciduousTree({ seed: 606, height: 2.8, lean: 0.24, barkColor: 0x5a4434, leafCount: 850, leafSize: 0.098, spread: 1.0 });
  cherry.group.position.set(-5.6, 0.14, 2.3);
  cherry.group.rotation.y = 0.4;
  group.add(cherry.group);

  const maple = buildDeciduousTree({ foliage: "maple", seed: 707, height: 2.5, lean: -0.2, barkColor: 0x46362a, leafCount: 900, leafSize: 0.1, spread: 1.05 });
  maple.group.position.set(5.6, 0.16, -3.0);
  maple.group.rotation.y = -0.9;
  group.add(maple.group);

  const pine = buildPine({ seed: 808, height: 2.5 });
  pine.group.position.set(-3.1, 0.12, -1.5);
  pine.group.rotation.y = 0.8;
  group.add(pine.group);

  group.updateMatrixWorld(true);
  pine.pads.forEach((pad) => {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), snowMat);
    const wp = pad.getWorldPosition(new THREE.Vector3());
    cap.scale.set(pad.scale.x * pad.geometry.parameters.radius * 0.92, 0.07, pad.scale.z * pad.geometry.parameters.radius * 0.88);
    cap.position.set(wp.x, wp.y + pad.scale.y * pad.geometry.parameters.radius * 0.7, wp.z);
    snowGroup.add(cap);
  });

  createLantern(group, snowGroup, lanternLights, 2.9, -3.6, 1.0);
  createLantern(group, snowGroup, lanternLights, -6.3, -0.6, 0.75);

  // shishi-odoshi near the veranda corner
  const shishi = buildShishiOdoshi();
  shishi.root.position.set(-4.9, 0.02, 3.4);
  shishi.root.rotation.y = -0.5;
  group.add(shishi.root);

  group.updateMatrixWorld(true);
  const cherryCanopy = cherry.group.localToWorld(cherry.canopy.center.clone());
  const mapleCanopy = maple.group.localToWorld(maple.canopy.center.clone());

  const sandFeatures = [
    { x: 0.9, z: -0.7, r: 1.5 },
    { x: -3.0, z: -1.4, r: 1.6 },
    { x: 4.6, z: 1.5, r: 1.35 },
    { x: -5.6, z: 2.3, r: 1.4 },
    { x: 5.6, z: -3.0, r: 1.2 },
    { x: 2.9, z: -3.6, r: 0.6 },
    { x: -4.9, z: 3.4, r: 0.95 }
  ];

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
    coneMat.color.set(CONE_TONES[season]);
    snowGroup.visible = season === "winter";
  }

  function particleConfig(season) {
    if (season === "spring") {
      const r = cherry.canopy.r + 0.5;
      return {
        count: 75, colors: ["#f4bcca", "#f0aabd", "#fad2dc"], size: 0.85, fall: 0.3, sway: 0.3,
        region: {
          min: new THREE.Vector3(cherryCanopy.x - r, 0.6, cherryCanopy.z - r),
          max: new THREE.Vector3(cherryCanopy.x + r, cherryCanopy.y + cherry.canopy.r, cherryCanopy.z + r)
        }
      };
    }
    if (season === "autumn") {
      const r = maple.canopy.r + 0.5;
      return {
        count: 55, colors: ["#c2422c", "#d95f31", "#a93226", "#dd8a3e"], size: 1.25, fall: 0.5, sway: 0.35,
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

  // shishi-odoshi cycle: slow fill, tip, snap back with a clack
  const CYCLE = 14;
  let lastCycle = -1;

  function update(t, dt, hooks) {
    const cycle = Math.floor(t / CYCLE);
    const p = (t % CYCLE) / CYCLE;
    let angle;
    if (p < 0.86) {
      angle = -0.06 - (p / 0.86) * 0.4; // mouth slowly dips as it fills
    } else if (p < 0.9) {
      angle = -0.46 + ((p - 0.86) / 0.04) * 0.58; // dumps, swings back hard
    } else {
      const k = (p - 0.9) / 0.1;
      angle = 0.12 - k * 0.18 + Math.sin(k * Math.PI * 3) * 0.04 * (1 - k); // strike + settle
      if (cycle !== lastCycle && hooks && hooks.onClack) {
        hooks.onClack();
        lastCycle = cycle;
      }
    }
    shishi.arm.rotation.z = angle;
    shishi.stream.scale.y = 0.85 + Math.sin(t * 11) * 0.12;
    shishi.stream.material.opacity = 0.4 + Math.sin(t * 13.7) * 0.1;

    cherry.leaves.rotation.z = Math.sin(t * 0.7) * 0.009;
    maple.leaves.rotation.z = Math.sin(t * 0.6 + 1.1) * 0.009;
    groveBack.leaves.rotation.z = Math.sin(t * 0.5) * 0.006;
  }

  return {
    group, sandFeatures, lanternLights, snowGroup,
    applySeason, particleConfig, update,
    audio: { waterfall: false, shishi: true }
  };
}
