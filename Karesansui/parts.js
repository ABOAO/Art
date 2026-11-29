// Shared garden parts: walls, rocks (with winter snow caps), stone lanterns.
import * as THREE from "../shared/vendor/three.module.js";

// Reusable surface maps, generated locally with deterministic grain and mineral veins.
function surfaceTexture(kind) {
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d"); const pixels = ctx.createImageData(256, 256);
  let seed = 9127;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const grain = (random() - 0.5) * (kind === "stone" ? 45 : 12);
    const vein = kind === "wood" ? Math.sin(y * 0.27 + Math.sin(x * 0.018) * 2) * 15
      : kind === "stone" ? Math.sin(x * 0.075 + y * 0.12 + Math.sin(y * 0.04) * 3) * 13 : 0;
    const value = Math.max(0, Math.min(255, 210 + grain + vein)); const p = (y * 256 + x) * 4;
    pixels.data[p] = value; pixels.data[p + 1] = value; pixels.data[p + 2] = value; pixels.data[p + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0); const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4; return map;
}
const stoneMap = surfaceTexture("stone"), woodMap = surfaceTexture("wood"), plasterMap = surfaceTexture("plaster");
function wettable(material) { material.userData.dryRoughness = material.roughness; material.userData.dryColor = material.color.clone(); return material; }

export const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.9 });
export const plasterMat = wettable(new THREE.MeshStandardMaterial({ color: 0xe0ddd1, map: plasterMap, bumpMap: plasterMap, bumpScale: 0.015, roughness: 0.96 }));
export const tileMat = wettable(new THREE.MeshStandardMaterial({ color: 0x3c4146, map: stoneMap, roughness: 0.72 }));
export const woodMat = wettable(new THREE.MeshStandardMaterial({ color: 0x4f3a28, map: woodMap, bumpMap: woodMap, bumpScale: 0.018, roughness: 0.88 }));

export function buildWall(length, height = 1.42) {
  const wall = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(length, height, 0.3), plasterMat);
  body.position.y = height / 2 + 0.07;
  body.castShadow = true;
  body.receiveShadow = true;
  wall.add(body);
  const base = new THREE.Mesh(new THREE.BoxGeometry(length, 0.18, 0.4), woodMat);
  base.position.y = 0.09;
  wall.add(base);
  const capY = height + 0.13;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(length + 0.3, 0.12, 0.56), tileMat);
  cap.position.y = capY;
  cap.castShadow = true;
  wall.add(cap);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(length + 0.34, 0.07, 0.16), tileMat);
  ridge.position.y = capY + 0.09;
  wall.add(ridge);
  for (let x = -length / 2 + 1.4; x < length / 2; x += 2.8) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, height, 0.36), woodMat);
    post.position.set(x, height / 2 + 0.07, 0);
    wall.add(post);
  }
  return wall;
}

export function createRock(parent, snowGroup, seed, sx, sy, sz, x, z, ry) {
  const geo = new THREE.IcosahedronGeometry(1, 4);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    const n = 1
      + Math.sin(v.x * 3.1 + seed) * 0.07
      + Math.cos(v.y * 4.2 - seed * 1.7) * 0.06
      + Math.sin(v.z * 5.1 + seed * 0.6) * 0.04
      + Math.sin(v.x * 11.3 - v.z * 9.1 + seed) * 0.016
      + Math.cos(v.y * 13.7 + v.x * 8.3 - seed) * 0.012;
    v.multiplyScalar(n);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  // Icosahedron triangles duplicate their vertices: average shared normals to remove faceted plastic lighting.
  const normals = geo.attributes.normal, sums = new Map(), keys = [];
  for (let i = 0; i < pos.count; i++) {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map(n => n.toFixed(5)).join(","); keys.push(key);
    const sum = sums.get(key) || new THREE.Vector3(); sum.add(new THREE.Vector3().fromBufferAttribute(normals, i)); sums.set(key, sum);
  }
  for (let i = 0; i < pos.count; i++) { const n = sums.get(keys[i]).clone().normalize(); normals.setXYZ(i, n.x, n.y, n.z); }
  const mat = new THREE.MeshStandardMaterial({ color: 0x767b72, map: stoneMap, bumpMap: stoneMap, bumpScale: 0.055, roughness: 0.93 });
  mat.color.offsetHSL((Math.sin(seed * 3.1) * 0.5) * 0.03, 0, Math.cos(seed * 2.3) * 0.05);
  wettable(mat);
  const rock = new THREE.Mesh(geo, mat);
  rock.scale.set(sx, sy, sz);
  rock.position.set(x, sy * 0.62, z);
  rock.rotation.y = ry;
  rock.castShadow = true;
  rock.receiveShadow = true;
  parent.add(rock);

  if (snowGroup) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), snowMat);
    cap.scale.set(sx * 0.82, sy * 0.3, sz * 0.82);
    cap.position.set(x, sy * 0.62 + sy * 0.82, z);
    cap.rotation.y = ry;
    snowGroup.add(cap);
  }
  return rock;
}

export function createLantern(parent, snowGroup, lanternLights, x, z, scale) {
  const group = new THREE.Group();
  group.position.set(x, 0.02, z);
  group.scale.setScalar(scale);
  const granite = new THREE.MeshStandardMaterial({ color: 0x797a72, roughness: 0.9 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.16, 8), granite);
  base.position.y = 0.08;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.6, 10), granite.clone());
  post.position.y = 0.46;
  const shelf = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.18, 0.1, 8), granite.clone());
  shelf.position.y = 0.81;
  const house = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.4), granite.clone());
  house.position.y = 1.01;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.46, 0.24, 4), granite.clone());
  cap.position.y = 1.28;
  cap.rotation.y = Math.PI / 4;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), granite.clone());
  finial.position.y = 1.44;
  group.add(base, post, shelf, house, cap, finial);
  group.children.forEach((m) => { m.castShadow = true; m.receiveShadow = true; });

  const glow = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.18, 0.28),
    new THREE.MeshBasicMaterial({ color: 0xffc36f, transparent: true, opacity: 0.16 })
  );
  glow.position.y = 1.01;
  group.add(glow);
  const light = new THREE.PointLight(0xffb66d, 0, 3.4, 2);
  light.position.y = 1.05;
  lanternLights.push(light);
  group.add(light);

  if (snowGroup) {
    const capSnow = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), snowMat);
    capSnow.scale.set(0.42 * scale, 0.07 * scale, 0.42 * scale);
    capSnow.position.set(x, 0.02 + 1.4 * scale, z);
    snowGroup.add(capSnow);
  }
  parent.add(group);
  return group;
}
