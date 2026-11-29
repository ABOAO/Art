import * as THREE from "../shared/vendor/three.module.js";

// ——— B612 · 小王子的星球 ———
// 依照《小王子》原著還原的場景道具:
// · 一朵驕傲的玫瑰,夜裡罩著她的玻璃罩(放在星球頂端)
// · 兩座活火山(小王子每天早上疏通,用來熱早餐)
// · 一座休火山(「不過,誰知道呢!」)
// · 幾株剛冒出頭的猴麵包樹幼苗(要記得拔掉)

const UP = new THREE.Vector3(0, 1, 0);

function seededRandomB612(seed) {
  let s = seed;
  return function () {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function paintB612Texture(context, width, height) {
  // 溫暖的繪本水彩質感:沙金色基底、柔和色塊、淺淺的小隕石坑。
  context.fillStyle = "#cfb285";
  context.fillRect(0, 0, width, height);

  const rand = seededRandomB612(612);

  const washes = [
    "rgba(232, 204, 150, 0.5)",
    "rgba(214, 168, 116, 0.4)",
    "rgba(206, 178, 122, 0.45)",
    "rgba(224, 186, 154, 0.35)",
    "rgba(186, 168, 112, 0.3)"
  ];
  for (let i = 0; i < 26; i++) {
    const cx = rand() * width;
    const cy = rand() * height;
    const radius = 60 + rand() * 180;
    const gradient = context.createRadialGradient(cx, cy, 0, cx, cy, radius);
    gradient.addColorStop(0, washes[i % washes.length]);
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  }

  // 圓潤的小隕石坑,像鋼筆淡彩插畫
  for (let i = 0; i < 26; i++) {
    const radius = 6 + rand() * 22;
    const x = rand() * width;
    const y = rand() * height;
    const depth = 0.08 + rand() * 0.1;

    context.beginPath();
    context.fillStyle = `rgba(146, 112, 74, ${depth})`;
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();

    context.beginPath();
    context.strokeStyle = `rgba(255, 238, 200, ${depth * 0.9})`;
    context.lineWidth = 1.4;
    context.arc(x + radius * 0.12, y - radius * 0.12, radius * 0.85, -0.7, 1.9);
    context.stroke();
  }

  // 紙張顆粒感
  const imageData = context.getImageData(0, 0, width, height);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    const noise = (rand() - 0.5) * 9;
    data[i] += noise;
    data[i + 1] += noise * 0.9;
    data[i + 2] += noise * 0.7;
  }
  context.putImageData(imageData, 0, 0);
}

function placeOnSurface(object, radius, latDeg, lonDeg) {
  const lat = THREE.MathUtils.degToRad(latDeg);
  const lon = THREE.MathUtils.degToRad(lonDeg);
  const normal = new THREE.Vector3(
    Math.cos(lat) * Math.cos(lon),
    Math.sin(lat),
    Math.cos(lat) * Math.sin(lon)
  );
  object.position.copy(normal).multiplyScalar(radius * 0.995);
  object.quaternion.setFromUnitVectors(UP, normal);
  return object;
}

function createRose(scale) {
  const rose = new THREE.Group();
  const stemHeight = 0.3 * scale;

  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013 * scale, 0.02 * scale, stemHeight, 10),
    new THREE.MeshPhongMaterial({ color: 0x3e7c47, shininess: 8 })
  );
  stem.position.y = stemHeight / 2;
  rose.add(stem);

  const leafMaterial = new THREE.MeshPhongMaterial({ color: 0x4f9156, shininess: 10 });
  [
    { y: 0.11, angle: 0.6, tilt: 0.9 },
    { y: 0.19, angle: 2.8, tilt: 1.0 },
    { y: 0.15, angle: 4.4, tilt: 0.8 }
  ].forEach((leafSpec) => {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.05 * scale, 10, 8), leafMaterial);
    leaf.scale.set(1, 0.22, 0.45);
    const reach = 0.05 * scale;
    leaf.position.set(
      Math.cos(leafSpec.angle) * reach,
      leafSpec.y * scale,
      Math.sin(leafSpec.angle) * reach
    );
    leaf.rotation.y = -leafSpec.angle;
    leaf.rotation.z = leafSpec.tilt * 0.35;
    rose.add(leaf);
  });

  // 花朵:外圈花瓣、內圈花瓣、捲起的花心
  const bloomY = stemHeight + 0.055 * scale;
  const outerPetalMaterial = new THREE.MeshPhongMaterial({
    color: 0xc22330,
    shininess: 16,
    specular: new THREE.Color(0x40080c)
  });
  const innerPetalMaterial = new THREE.MeshPhongMaterial({
    color: 0xa8141f,
    shininess: 14,
    specular: new THREE.Color(0x330509)
  });

  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.052 * scale, 10, 8), outerPetalMaterial);
    petal.scale.set(1, 0.62, 0.55);
    petal.position.set(
      Math.cos(angle) * 0.05 * scale,
      bloomY,
      Math.sin(angle) * 0.05 * scale
    );
    petal.quaternion.setFromAxisAngle(
      new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle)),
      0.55
    );
    rose.add(petal);
  }

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + 0.5;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.042 * scale, 10, 8), innerPetalMaterial);
    petal.scale.set(1, 0.78, 0.6);
    petal.position.set(
      Math.cos(angle) * 0.025 * scale,
      bloomY + 0.022 * scale,
      Math.sin(angle) * 0.025 * scale
    );
    petal.quaternion.setFromAxisAngle(
      new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle)),
      0.28
    );
    rose.add(petal);
  }

  const heart = new THREE.Mesh(
    new THREE.SphereGeometry(0.034 * scale, 12, 10),
    new THREE.MeshPhongMaterial({ color: 0x8e0f1a, shininess: 12 })
  );
  heart.scale.set(1, 1.3, 1);
  heart.position.y = bloomY + 0.042 * scale;
  rose.add(heart);

  // 花萼
  const sepal = new THREE.Mesh(
    new THREE.ConeGeometry(0.045 * scale, 0.06 * scale, 8),
    leafMaterial
  );
  sepal.position.y = stemHeight - 0.005 * scale;
  rose.add(sepal);

  return rose;
}

function createGlassDome(scale) {
  const dome = new THREE.Group();

  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(0.24 * scale, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.56),
    new THREE.MeshPhongMaterial({
      color: 0xd9ecff,
      transparent: true,
      opacity: 0.16,
      shininess: 140,
      specular: new THREE.Color(0xeaf6ff),
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  glass.scale.y = 2.05;
  dome.add(glass);

  // 罩底細圈,讓玻璃罩的輪廓讀得出來
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.235 * scale, 0.006 * scale, 8, 40),
    new THREE.MeshPhongMaterial({
      color: 0xbcd8ee,
      transparent: true,
      opacity: 0.5,
      shininess: 90
    })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.02 * scale;
  dome.add(rim);

  return dome;
}

function createEmberTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(255, 236, 200, 1)");
  gradient.addColorStop(0.3, "rgba(255, 160, 70, 0.85)");
  gradient.addColorStop(0.65, "rgba(255, 110, 40, 0.25)");
  gradient.addColorStop(1, "rgba(255, 110, 40, 0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createVolcano(scale, { active = false, size = 1 } = {}) {
  const volcano = new THREE.Group();
  const height = 0.26 * scale * size;
  const baseRadius = 0.16 * scale * size;
  const topRadius = baseRadius * 0.55;

  const cone = new THREE.Mesh(
    new THREE.CylinderGeometry(topRadius, baseRadius, height, 18, 1),
    new THREE.MeshPhongMaterial({ color: 0xb3895f, shininess: 6, flatShading: true })
  );
  cone.position.y = height / 2;
  volcano.add(cone);

  const crater = new THREE.Mesh(
    new THREE.CircleGeometry(topRadius * 0.8, 18),
    new THREE.MeshBasicMaterial({ color: active ? 0xff7c2e : 0x4e4036 })
  );
  crater.rotation.x = -Math.PI / 2;
  crater.position.y = height + 0.002 * scale;
  volcano.add(crater);

  if (active) {
    const ember = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createEmberTexture(),
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    ember.scale.set(0.14 * scale * size, 0.14 * scale * size, 1);
    ember.position.y = height + 0.015 * scale;
    volcano.add(ember);

    [
      { y: 0.06, r: 0.02, o: 0.34, x: 0.004 },
      { y: 0.115, r: 0.027, o: 0.24, x: 0.014 },
      { y: 0.18, r: 0.035, o: 0.15, x: 0.028 }
    ].forEach((puff) => {
      const smoke = new THREE.Mesh(
        new THREE.SphereGeometry(puff.r * scale * size, 10, 8),
        new THREE.MeshBasicMaterial({
          color: 0xcfd4da,
          transparent: true,
          opacity: puff.o,
          depthWrite: false
        })
      );
      smoke.position.set(puff.x * scale, height + puff.y * scale, 0);
      volcano.add(smoke);
    });
  }

  return volcano;
}

function createBaobabSprout(scale) {
  const sprout = new THREE.Group();
  const stemHeight = 0.085 * scale;

  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008 * scale, 0.012 * scale, stemHeight, 8),
    new THREE.MeshPhongMaterial({ color: 0x7a5a40, shininess: 6 })
  );
  stem.position.y = stemHeight / 2;
  sprout.add(stem);

  const leafMaterial = new THREE.MeshPhongMaterial({ color: 0x5d8b4e, shininess: 8 });
  [-1, 1].forEach((side) => {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.026 * scale, 8, 6), leafMaterial);
    leaf.scale.set(1, 0.3, 0.5);
    leaf.position.set(side * 0.024 * scale, stemHeight, 0);
    leaf.rotation.z = side * 0.5;
    sprout.add(leaf);
  });

  return sprout;
}

export function createB612Decor(planetRadius) {
  const decor = new THREE.Group();
  const scale = planetRadius;

  // 玫瑰與她的玻璃罩,在星球頂端
  const roseGarden = new THREE.Group();
  roseGarden.add(createRose(scale));
  roseGarden.add(createGlassDome(scale));
  decor.add(placeOnSurface(roseGarden, planetRadius, 58, 128));

  // 兩座活火山 + 一座休火山
  decor.add(placeOnSurface(createVolcano(scale, { active: true, size: 1 }), planetRadius, 12, 92));
  decor.add(placeOnSurface(createVolcano(scale, { active: true, size: 0.78 }), planetRadius, 2, 152));
  decor.add(placeOnSurface(createVolcano(scale, { active: false, size: 0.9 }), planetRadius, -18, 196));

  // 猴麵包樹幼苗(要記得拔)
  decor.add(placeOnSurface(createBaobabSprout(scale), planetRadius, -30, 120));
  decor.add(placeOnSurface(createBaobabSprout(scale), planetRadius, 22, 238));

  return decor;
}
