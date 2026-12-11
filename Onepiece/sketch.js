import * as THREE from "../shared/vendor/three.module.js";
import { OrbitControls } from "../shared/vendor/OrbitControls.module.js";

// ---------------------------------------------------------------------------
// ONE PIECE・世界航行
// 地球儀模式:點選任一片海洋 → 航行模式:千陽號/黃金梅利號在該海域上航行。
// ---------------------------------------------------------------------------

const app = document.getElementById("app");
const el = {
  hint: document.getElementById("hint"),
  location: document.getElementById("location"),
  ocean: document.querySelector("#location .ocean"),
  blue: document.querySelector("#location .blue"),
  coords: document.querySelector("#location .coords"),
  speed: document.querySelector("#location .speed"),
  controls: document.getElementById("controls"),
  back: document.getElementById("back"),
  toast: document.getElementById("toast"),
  fader: document.getElementById("fader"),
  loading: document.getElementById("loading"),
  btnSunny: document.getElementById("ship-sunny"),
  btnMerry: document.getElementById("ship-merry"),
  btnDrive: document.getElementById("drive"),
  depart: document.getElementById("depart"),
};

const renderer = new THREE.WebGLRenderer({ antialias: true });
window.ArtRuntime.bindRenderer(renderer);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28;
app.appendChild(renderer.domElement);

const tick = window.ArtRuntime.createClock();
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let transitionToken = 0;
let transitioning = false;
let mode = "globe"; // 'globe' | 'sail'

// ---------------------------------------------------------------------------
// 共用小工具
// ---------------------------------------------------------------------------

const matCache = new Map();
function mat(color, { rough = 0.85, flat = false, metal = 0.05 } = {}) {
  const key = `${color}|${rough}|${flat}|${metal}`;
  if (!matCache.has(key)) {
    matCache.set(
      key,
      new THREE.MeshStandardMaterial({
        color,
        roughness: rough,
        metalness: metal,
        flatShading: flat,
      }),
    );
  }
  return matCache.get(key);
}

function put(parent, geo, material, p = [0, 0, 0], r = [0, 0, 0], s = null) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...p);
  m.rotation.set(...r);
  if (s) m.scale.set(...s);
  parent.add(m);
  return m;
}

// 依經緯度做出可重現的偽隨機數(同一地點的雲、冰山排列固定)
function seededRandom(seed) {
  let s = Math.floor(Math.abs(seed) * 65537) % 2147483647 || 7;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.toast.classList.remove("show"), 1800);
}

// ---------------------------------------------------------------------------
// 世界地圖貼圖(以 Natural Earth 110m 陸地 GeoJSON 畫成等距圓柱投影)
// ---------------------------------------------------------------------------

const MAP_W = 2048;
const MAP_H = 1024;
let landMask = null; // Uint8ClampedArray,用來判斷點到的是海還是陸地

function lonLatToXY(lon, lat) {
  return [((lon + 180) / 360) * MAP_W, ((90 - lat) / 180) * MAP_H];
}

function buildMapTexture(geojson) {
  const canvas = document.createElement("canvas");
  canvas.width = MAP_W;
  canvas.height = MAP_H;
  const ctx = canvas.getContext("2d");

  // 海洋:由淺到深的藍
  const sea = ctx.createLinearGradient(0, 0, 0, MAP_H);
  sea.addColorStop(0, "#497786");
  sea.addColorStop(0.20, "#15495b");
  sea.addColorStop(0.52, "#245e6c");
  sea.addColorStop(0.81, "#123d54");
  sea.addColorStop(1, "#6a9197");
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, MAP_W, MAP_H);

  // 偉大的航路:赤道附近一條淡金色航帶
  ctx.fillStyle = "rgba(255, 209, 102, 0.10)";
  const [, yTop] = lonLatToXY(0, 8);
  const [, yBot] = lonLatToXY(0, -8);
  ctx.fillRect(0, yTop, MAP_W, yBot - yTop);
  ctx.strokeStyle = "rgba(255, 209, 102, 0.35)";
  ctx.setLineDash([18, 14]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, (yTop + yBot) / 2);
  ctx.lineTo(MAP_W, (yTop + yBot) / 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 經緯網格
  ctx.strokeStyle = "rgba(255,255,255,0.07)";
  ctx.lineWidth = 1;
  for (let lon = -150; lon <= 150; lon += 30) {
    const [x] = lonLatToXY(lon, 0);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, MAP_H);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const [, y] = lonLatToXY(0, lat);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(MAP_W, y);
    ctx.stroke();
  }

  // The coastline and picking mask are traced from the same polygons.
  const landPaths = [];
  for (const feature of geojson.features) {
    const polygons = feature.geometry.type === "Polygon"
      ? [feature.geometry.coordinates] : feature.geometry.coordinates;
    for (const polygon of polygons) {
      const outline = new Path2D();
      for (const ring of polygon) {
        ring.forEach(([lon, lat], index) => {
          const [x, y] = lonLatToXY(lon, lat);
          if (index === 0) outline.moveTo(x, y);
          else outline.lineTo(x, y);
        });
        outline.closePath();
      }
      landPaths.push(outline);
    }
  }

  ctx.lineJoin = "round";
  for (const [width, ink] of [[13, "#396d78"], [8, "#275665"], [5, "#80a3a2"]]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = ink;
    for (const outline of landPaths) ctx.stroke(outline);
  }
  const paper = ctx.createLinearGradient(0, 0, 0, MAP_H);
  paper.addColorStop(0, "#ecdfbd");
  paper.addColorStop(0.42, "#c9ad78");
  paper.addColorStop(0.63, "#d6be8a");
  paper.addColorStop(1, "#e4d3ad");
  ctx.fillStyle = paper;
  ctx.strokeStyle = "#775e40";
  ctx.lineWidth = 1.3;
  for (const outline of landPaths) {
    ctx.fill(outline);
    ctx.stroke(outline);
  }

  // 陸地遮罩(黑=海、白=陸),供點擊判斷
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = MAP_W;
  maskCanvas.height = MAP_H;
  const mctx = maskCanvas.getContext("2d", { willReadFrequently: true });
  mctx.fillStyle = "#000";
  mctx.fillRect(0, 0, MAP_W, MAP_H);
  mctx.fillStyle = "#fff";
  for (const outline of landPaths) mctx.fill(outline);
  landMask = mctx.getImageData(0, 0, MAP_W, MAP_H).data;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function isOcean(lat, lon) {
  const [x, y] = lonLatToXY(lon, lat);
  const xi = Math.min(MAP_W - 1, Math.max(0, Math.round(x)));
  const yi = Math.min(MAP_H - 1, Math.max(0, Math.round(y)));
  return landMask[(yi * MAP_W + xi) * 4] < 128;
}

// ---------------------------------------------------------------------------
// 海域命名(真實海洋 + 航海王的「五大海」)
// ---------------------------------------------------------------------------

function oceanName(lat, lon) {
  if (lat >= 66) return "北冰洋 Arctic Ocean";
  if (lat <= -60) return "南冰洋 Southern Ocean";
  if (lat > 30 && lat < 46 && lon > -6 && lon < 37) return "地中海 Mediterranean Sea";
  if (lat > 9 && lat < 23 && lon > -89 && lon < -60) return "加勒比海 Caribbean Sea";
  if (lat > -1 && lat < 24 && lon > 99 && lon < 122) return "南海 South China Sea";
  if (lat > 30 && lat < 52 && lon > 127 && lon < 142) return "日本海 Sea of Japan";
  if (lon >= 20 && lon < 115) return "印度洋 Indian Ocean";
  if (lon >= 115 || lon < -70) return "太平洋 Pacific Ocean";
  return "大西洋 Atlantic Ocean";
}

function blueName(lat, lon) {
  if (Math.abs(lat) < 8) return "偉大的航路 GRAND LINE";
  if (Math.abs(lat) < 11) return "無風帶 CALM BELT";
  if (lat > 0) return lon >= 0 ? "東海 EAST BLUE" : "北海 NORTH BLUE";
  return lon >= 0 ? "南海 SOUTH BLUE" : "西海 WEST BLUE";
}

// 依緯度決定航行場景的氣候
const ZONES = {
  tropical: {
    label: "熱帶海域",
    skyTop: 0x063a91, skyBottom: 0x67bfff,
    deep: 0x061939, shallow: 0x0a2a44,
    sun: 0xffb44f, sunElev: 18,
    fog: 0x052a6b, fogNear: 140, fogFar: 420,
    amp: 0.28, clouds: 0, ice: false,
  },
  temperate: {
    label: "溫帶海域",
    skyTop: 0x082d72, skyBottom: 0x72b9ef,
    deep: 0x061939, shallow: 0x0a2a44,
    sun: 0xffa642, sunElev: 16,
    fog: 0x052a6b, fogNear: 120, fogFar: 400,
    amp: 0.34, clouds: 0, ice: false,
  },
  cold: {
    label: "寒帶海域",
    skyTop: 0x33608f, skyBottom: 0xa8bccb,
    deep: 0x113a55, shallow: 0x3a7086,
    sun: 0xffd9a0, sunElev: 22,
    fog: 0xa9bcc9, fogNear: 90, fogFar: 340,
    amp: 0.42, clouds: 0, ice: false,
  },
  polar: {
    label: "極地海域",
    skyTop: 0x5a7ea0, skyBottom: 0xdfe9ee,
    deep: 0x14364c, shallow: 0x5f93aa,
    sun: 0xffe1b8, sunElev: 12,
    fog: 0xdde8ec, fogNear: 70, fogFar: 300,
    amp: 0.3, clouds: 0, ice: true,
  },
};

function zoneFor(lat) {
  const a = Math.abs(lat);
  if (a >= 60) return ZONES.polar;
  if (a >= 45) return ZONES.cold;
  if (a >= 23.5) return ZONES.temperate;
  return ZONES.tropical;
}

// ---------------------------------------------------------------------------
// 場景一:地球儀
// ---------------------------------------------------------------------------

const globeScene = new THREE.Scene();
const globeCamera = new THREE.PerspectiveCamera(
  45, window.innerWidth / window.innerHeight, 0.1, 200,
);
globeCamera.position.set(0, 0.7, 2.9);

const globeControls = new OrbitControls(globeCamera, renderer.domElement);
globeControls.enableDamping = true;
globeControls.dampingFactor = 0.06;
globeControls.enablePan = false;
globeControls.minDistance = 1.5;
globeControls.maxDistance = 5;
globeControls.autoRotate = !reducedMotion.matches;
globeControls.autoRotateSpeed = 0.55;
globeControls.addEventListener("start", () => {
  globeControls.autoRotate = false;
});

let globeMesh = null;

function buildGlobe(mapTexture) {
  globeScene.add(new THREE.AmbientLight(0x8899bb, 0.9));
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
  sun.position.set(4, 2, 3);
  globeScene.add(sun);

  globeMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 96, 64),
    new THREE.MeshPhongMaterial({ map: mapTexture, shininess: 12 }),
  );
  globeScene.add(globeMesh);

  // 大氣輝光
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(1.045, 64, 48),
    new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
        varying vec3 vN;
        void main() {
          vN = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vN;
        void main() {
          float glow = pow(max(0.0, 0.72 - dot(vN, vec3(0.0, 0.0, -1.0))), 3.0);
          gl_FragColor = vec4(0.35, 0.65, 1.0, 1.0) * glow;
        }
      `,
    }),
  );
  globeScene.add(glow);

  // 星空
  const starCount = 1600;
  const positions = new Float32Array(starCount * 3);
  const rng = seededRandom(42);
  for (let i = 0; i < starCount; i++) {
    const r = 40 + rng() * 50;
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(rng() * 2 - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  globeScene.add(
    new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        color: 0xcfe0ff, size: 0.35, sizeAttenuation: true,
        transparent: true, opacity: 0.85,
      }),
    ),
  );
}

// ---------------------------------------------------------------------------
// 場景二:航行
// ---------------------------------------------------------------------------

const sailScene = new THREE.Scene();
const sailCamera = new THREE.PerspectiveCamera(
  72, window.innerWidth / window.innerHeight, 0.35, 900,
);
sailCamera.position.set(12.5, 3.6, 15.5);

const sailControls = new OrbitControls(sailCamera, renderer.domElement);
sailControls.enableDamping = true;
sailControls.dampingFactor = 0.06;
sailControls.enablePan = false;
sailControls.target.set(0, 5.0, 0);
sailControls.minDistance = 6;
sailControls.maxDistance = 70;
sailControls.maxPolarAngle = 1.65;
sailControls.enabled = false;

const hemiLight = new THREE.HemisphereLight(0xbfd9ff, 0x1a3a4a, 1.25);
sailScene.add(hemiLight);
const sunLight = new THREE.DirectionalLight(0xffe9b0, 2.4);
sailScene.add(sunLight);

// --- 天空圓頂：照片級火燒雲全景，並與海面共用以得到真正鏡射 ---
let skyRequested = false;
function loadSky() {
  if (skyRequested) return;
  skyRequested = true;
  new THREE.TextureLoader().load("./assets/fire-cloud-panorama.png", texture => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    // atan jumps by a full turn at the meridian. Its implicit mip derivative
    // would otherwise leave a dashed line through the sky and its reflection.
    texture.minFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.mapping = THREE.EquirectangularReflectionMapping;
    skyUniforms.uSkyMap.value = texture;
    waterUniforms.uSkyMap.value = texture;
    skyUniforms.uHasSkyMap.value = true;
    sailScene.environment = texture;
  }, undefined, () => { skyRequested = false; });
}

const skyUniforms = {
  uTop: { value: new THREE.Color(0x1b5fb8) },
  uBottom: { value: new THREE.Color(0xa9d2f2) },
  uSunDir: { value: new THREE.Vector3(0.4, 0.3, 0.2).normalize() },
  uTime: { value: 0 },
  uSkyMap: { value: null },
  uHasSkyMap: { value: false },
};
const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(420, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uBottom;
      uniform vec3 uSunDir;
      uniform float uTime;
      varying vec3 vPos;

      uniform sampler2D uSkyMap;
      uniform bool uHasSkyMap;
      const float PI = 3.141592653589793;

      vec2 skyUV(vec3 d) {
        d = normalize(d);
        return vec2(atan(d.z, d.x) / (2.0 * PI) + 0.5,
                    asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5);
      }
      void main() {
        vec3 d = normalize(vPos);
        vec2 uv = skyUV(d);
        vec3 col = uHasSkyMap ? texture2D(uSkyMap, uv).rgb : mix(uBottom, uTop, smoothstep(0.0, 0.75, d.y));
        // The reference is deliberately punchy rather than physically neutral.
        col = pow(col, vec3(0.88));
        col *= vec3(0.96, 1.0, 1.08);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  }),
);
sailScene.add(skyDome);

// --- 太陽 ---
function makeSunTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "rgba(255,255,240,1)");
  g.addColorStop(0.25, "rgba(255,238,180,0.95)");
  g.addColorStop(0.55, "rgba(255,214,120,0.35)");
  g.addColorStop(1, "rgba(255,200,90,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const sunSprite = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: makeSunTexture(), fog: false, depthWrite: false,
    transparent: true,
  }),
);
sunSprite.scale.set(90, 90, 1);
sunSprite.visible = false;
sailScene.add(sunSprite);

// --- 雲 ---
function makeCloudTexture(rng) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d");
  const under = ctx.createLinearGradient(0, 26, 0, 120);
  under.addColorStop(0, "rgba(255,250,225,0.92)");
  under.addColorStop(0.55, "rgba(255,153,55,0.86)");
  under.addColorStop(1, "rgba(80,38,82,0)");
  ctx.fillStyle = under;
  for (let i = 0; i < 19; i++) {
    const x = 40 + rng() * 176;
    const y = 55 + rng() * 40;
    const r = 18 + rng() * 30;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, i % 3 ? "rgba(255,246,220,0.92)" : "rgba(255,142,48,0.9)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const cloudTextures = [];
{
  const rng = seededRandom(7);
  for (let i = 0; i < 3; i++) cloudTextures.push(makeCloudTexture(rng));
}
const clouds = [];
for (let i = 0; i < 14; i++) {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: cloudTextures[i % cloudTextures.length],
      transparent: true, opacity: 0.96, depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  sprite.visible = false;
  sailScene.add(sprite);
  clouds.push({ sprite, speed: 0.4 });
}

// --- 海面(自訂 shader,波形與 JS 端同步供船身起伏使用)---
const WAVES = [
  { dx: 1, dz: 0.35, amp: 0.5, len: 36, speed: 0.85 },
  { dx: -0.62, dz: 1, amp: 0.28, len: 19, speed: 1.2 },
  { dx: 0.31, dz: -1, amp: 0.13, len: 9.5, speed: 1.8 },
  { dx: 1, dz: 0.9, amp: 0.06, len: 4.6, speed: 2.4 },
].map((w) => {
  const n = Math.hypot(w.dx, w.dz);
  return { ...w, dx: w.dx / n, dz: w.dz / n, k: (Math.PI * 2) / w.len };
});
const AMP_SUM = WAVES.reduce((s, w) => s + w.amp, 0);
let ampScale = 1;

function waveHeight(x, z, t) {
  let h = 0;
  for (const w of WAVES) {
    h += w.amp * Math.sin(w.k * (w.dx * x + w.dz * z) + t * w.speed);
  }
  return h * ampScale;
}

const waveVertexChunk = WAVES.map((w) => {
  const f = (v) => v.toFixed(6);
  return `
    ph = ${f(w.k)} * (${f(w.dx)} * p.x + ${f(w.dz)} * p.z) + uTime * ${f(w.speed)};
    h += ${f(w.amp)} * sin(ph);
    c = ${f(w.amp)} * ${f(w.k)} * cos(ph);
    dhx += c * ${f(w.dx)};
    dhz += c * ${f(w.dz)};`;
}).join("\n");

// Render the whole scene from a camera mirrored below y=0.  Unlike an
// environment-map lookup, this captures the ship itself in the water.
const reflectionTarget = new THREE.WebGLRenderTarget(1, 1, {
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter,
  depthBuffer: true,
  stencilBuffer: renderer.capabilities.isWebGL2,
});
reflectionTarget.texture.colorSpace = THREE.NoColorSpace;
reflectionTarget.texture.generateMipmaps = false;
const reflectionCamera = new THREE.PerspectiveCamera();
const reflectionMatrix = new THREE.Matrix4();
const reflectionBias = new THREE.Matrix4().set(
  0.5, 0, 0, 0.5,
  0, 0.5, 0, 0.5,
  0, 0, 0.5, 0.5,
  0, 0, 0, 1,
);
const reflectionLook = new THREE.Vector3();

function resizeReflectionTarget(w, h) {
  const scale = Math.min(renderer.getPixelRatio(), 1.5) * (matchMedia("(pointer: coarse)").matches ? 0.5 : 0.75);
  reflectionTarget.setSize(
    Math.min(2048, Math.ceil(w * scale)),
    Math.min(1280, Math.ceil(h * scale)),
  );
}
resizeReflectionTarget(window.innerWidth, window.innerHeight);

const waterUniforms = {
  uTime: { value: 0 },
  uAmp: { value: 1 },
  uDeep: { value: new THREE.Color(0x0b4a74) },
  uShallow: { value: new THREE.Color(0x2f8fae) },
  uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.2).normalize() },
  uSunColor: { value: new THREE.Color(0xffe9b0) },
  uFogColor: { value: new THREE.Color(0xbdd9ee) },
  uFogRange: { value: new THREE.Vector2(120, 400) },
  uSkyMap: { value: null },
  uReflectionMap: { value: reflectionTarget.texture },
  uReflectionMatrix: { value: reflectionMatrix },
};

const waterGeo = new THREE.PlaneGeometry(760, 760, 156, 156);
waterGeo.rotateX(-Math.PI / 2);
const waterMat = new THREE.ShaderMaterial({
  uniforms: waterUniforms,
  vertexShader: `
    uniform float uTime;
    uniform float uAmp;
    varying vec3 vWorld;
    varying vec3 vN;
    varying float vCrest;
    varying vec4 vReflectionCoord;
    uniform mat4 uReflectionMatrix;
    void main() {
      // 先轉到世界座標再算波形,海面平移跟隨船隻時波浪仍固定於世界
      vec3 p = (modelMatrix * vec4(position, 1.0)).xyz;
      float h = 0.0;
      float dhx = 0.0;
      float dhz = 0.0;
      float ph;
      float c;
      ${waveVertexChunk}
      p.y += h * uAmp;
      vCrest = h / ${AMP_SUM.toFixed(6)};
      vN = normalize(vec3(-dhx * uAmp, 1.0, -dhz * uAmp));
      vWorld = p;
      vReflectionCoord = uReflectionMatrix * vec4(vWorld, 1.0);
      gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform vec3 uDeep;
    uniform vec3 uShallow;
    uniform vec3 uSunDir;
    uniform vec3 uSunColor;
    uniform vec3 uFogColor;
    uniform vec2 uFogRange;
    uniform sampler2D uSkyMap;
    uniform sampler2D uReflectionMap;
    varying vec3 vWorld;
    varying vec3 vN;
    varying float vCrest;
    varying vec4 vReflectionCoord;
    const float PI = 3.141592653589793;

    vec2 skyUV(vec3 d) {
      d = normalize(d);
      return vec2(atan(d.z, d.x) / (2.0 * PI) + 0.5,
                  asin(clamp(abs(d.y), 0.0, 1.0)) / PI + 0.5);
    }
    void main() {
      vec3 n = normalize(vN);
      n.xz += 0.018 * vec2(
        sin(vWorld.x * 1.7 + vWorld.z * 0.6 + uTime * 1.4),
        cos(vWorld.z * 1.9 - vWorld.x * 0.4 + uTime * 1.1)
      );
      n = normalize(n);
      vec3 v = normalize(cameraPosition - vWorld);
      float fres = pow(1.0 - max(dot(v, n), 0.0), 3.0);
      float lift = clamp(vCrest * 0.5 + 0.5, 0.0, 1.0);
      vec3 col = mix(uDeep, uShallow, lift * 0.34 + fres * 0.62);
      vec3 reflected = reflect(-v, n);
      vec2 reflectionUV = skyUV(reflected);
      // Fine lateral wobble turns the exact sky reflection into the long streaks in the reel.
      reflectionUV.x += sin(vWorld.x * 2.9 + vWorld.z * 0.24 + uTime * 1.7) * 0.0018;
      float streak = mix(0.002, 0.016, 1.0 - clamp(abs(reflected.y), 0.0, 1.0));
      vec3 skyReflection = texture2D(uSkyMap, reflectionUV).rgb * 0.34;
      skyReflection += texture2D(uSkyMap, reflectionUV + vec2(0.0, streak)).rgb * 0.18;
      skyReflection += texture2D(uSkyMap, reflectionUV - vec2(0.0, streak)).rgb * 0.18;
      skyReflection += texture2D(uSkyMap, reflectionUV + vec2(0.0, streak * 2.2)).rgb * 0.15;
      skyReflection += texture2D(uSkyMap, reflectionUV - vec2(0.0, streak * 2.2)).rgb * 0.15;
      skyReflection *= vec3(0.95, 0.98, 1.0);

      vec2 planarUV = vReflectionCoord.xy / max(vReflectionCoord.w, 0.0001);
      planarUV += vec2(n.x, -n.z) * 0.006;
      vec2 vanishingPoint = vec2(0.5, 0.47);
      vec2 blurDir = normalize(planarUV - vanishingPoint + vec2(0.0001));
      float blurAmount = 0.003 + length(planarUV - vanishingPoint) * 0.022;
      vec3 planarReflection = texture2D(uReflectionMap, planarUV).rgb * 0.34;
      planarReflection += texture2D(uReflectionMap, planarUV + blurDir * blurAmount).rgb * 0.18;
      planarReflection += texture2D(uReflectionMap, planarUV - blurDir * blurAmount).rgb * 0.18;
      planarReflection += texture2D(uReflectionMap, planarUV + blurDir * blurAmount * 2.2).rgb * 0.15;
      planarReflection += texture2D(uReflectionMap, planarUV - blurDir * blurAmount * 2.2).rgb * 0.15;
      planarReflection *= vec3(0.95, 0.98, 1.0);
      vec3 fullReflection = mix(skyReflection, planarReflection, 0.82);
      // Water reflects more at grazing angles, and reveals its depth when viewed from above.
      col = mix(col, fullReflection, 0.12 + fres * 0.83);
      float horizon = pow(1.0 - abs(reflected.y), 7.0);
      float warmMirror = pow(max(dot(normalize(reflected), normalize(uSunDir)), 0.0), 5.0);
      col += uSunColor * (horizon * 0.035 + warmMirror * 0.12);
      vec3 r = reflect(-normalize(uSunDir), n);
      col += uSunColor * pow(max(dot(r, v), 0.0), 70.0) * 0.42;
      float foam = smoothstep(0.72, 1.0, vCrest);
      col = mix(col, vec3(0.94, 0.98, 1.0), foam * 0.45);
      float fogF = smoothstep(uFogRange.x, uFogRange.y, distance(cameraPosition, vWorld)) * 0.22;
      col = mix(col, uFogColor, fogF);
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
const waterMesh = new THREE.Mesh(waterGeo, waterMat);
sailScene.add(waterMesh);

// Low dark silhouettes frame the bright center exactly like the reference reel.
const horizonIslands = new THREE.Group();
const islandMaterial = new THREE.MeshStandardMaterial({
  color: 0x294958,
  roughness: 0.96,
  metalness: 0,
});
function addHorizonIsland(azimuthDeg, distance, sx, sy, sz, seed) {
  const azimuth = THREE.MathUtils.degToRad(azimuthDeg);
  const island = new THREE.Group();
  island.position.set(
    Math.sin(azimuth) * distance,
    -0.55,
    Math.cos(azimuth) * distance,
  );
  island.rotation.y = azimuth;
  const base = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 8), islandMaterial);
  base.position.y = sy * 0.08;
  base.scale.set(sx * 0.92, sy * 0.22, sz * 0.86);
  island.add(base);
  const ridge = new THREE.SphereGeometry(1, 36, 12);
  const points = ridge.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
    const profile = 0.60 + 0.18 * Math.sin(x * 6 + seed)
      + 0.11 * Math.sin(x * 13 - seed * 2) + 0.06 * Math.cos(z * 9 + x * 3);
    points.setY(i, y > 0 ? y * profile : y * 0.16);
  }
  ridge.computeVertexNormals();
  const mountain = new THREE.Mesh(ridge, islandMaterial);
  mountain.scale.set(sx, sy, sz);
  island.add(mountain);
  horizonIslands.add(island);
}
addHorizonIsland(-112, 185, 50, 9, 18, 1);
addHorizonIsland(-105, 202, 28, 6, 14, 2);
addHorizonIsland(-171, 205, 26, 5.5, 12, 3);
sailScene.add(horizonIslands);

// Cinematic composite: preserve the central ship while pulling the background
// toward the measured vanishing point from the reference (50%, 53%).
const sailTarget = new THREE.WebGLRenderTarget(1, 1, {
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter,
  depthBuffer: true,
  // The packed 24-bit depth buffer keeps closely spaced hull plating distinct.
  stencilBuffer: renderer.capabilities.isWebGL2,
  samples: Math.min(4, renderer.capabilities.maxSamples),
});
sailTarget.texture.colorSpace = THREE.NoColorSpace;
sailTarget.texture.generateMipmaps = false;

const postUniforms = {
  uScene: { value: sailTarget.texture },
  uResolution: { value: new THREE.Vector2(1, 1) },
  uStrength: { value: 0.02 },
  uBloom: { value: 0.09 },
};
const postScene = new THREE.Scene();
const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const postMaterial = new THREE.ShaderMaterial({
  uniforms: postUniforms,
  depthTest: false,
  depthWrite: false,
  toneMapped: true,
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D uScene;
    uniform vec2 uResolution;
    uniform float uStrength;
    uniform float uBloom;
    varying vec2 vUv;

    vec3 sceneSample(vec2 uv) {
      return texture2D(uScene, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
    }
    vec3 brightPart(vec3 c) {
      float l = max(max(c.r, c.g), c.b);
      return c * smoothstep(0.86, 0.99, l);
    }
    void main() {
      vec2 vanishingPoint = vec2(0.5, 0.47);
      vec2 delta = vUv - vanishingPoint;
      float aspect = uResolution.x / max(uResolution.y, 1.0);
      float radius = length(delta * vec2(aspect, 1.0));
      float edgeMask = smoothstep(0.22, 0.92, radius);

      // An ellipse masks both the ship and its reflection from the zoom blur.
      float shipEllipse = length((vUv - vec2(0.5, 0.505)) / vec2(0.155, 0.41));
      float shipProtection = 1.0 - smoothstep(0.88, 1.18, shipEllipse);
      float blur = uStrength * edgeMask * (1.0 - shipProtection);

      vec3 col = sceneSample(vUv) * 0.26;
      for (int i = 1; i <= 8; i++) {
        float stepAmount = float(i) / 8.0;
        col += sceneSample(vUv - delta * blur * stepAmount) * 0.0925;
      }

      vec2 px = 1.0 / max(uResolution, vec2(1.0));
      vec3 bloom = vec3(0.0);
      bloom += brightPart(sceneSample(vUv + vec2(3.0, 0.0) * px));
      bloom += brightPart(sceneSample(vUv - vec2(3.0, 0.0) * px));
      bloom += brightPart(sceneSample(vUv + vec2(0.0, 3.0) * px));
      bloom += brightPart(sceneSample(vUv - vec2(0.0, 3.0) * px));
      bloom += brightPart(sceneSample(vUv + vec2(11.0, 7.0) * px));
      bloom += brightPart(sceneSample(vUv - vec2(11.0, 7.0) * px));
      bloom += brightPart(sceneSample(vUv + vec2(11.0, -7.0) * px));
      bloom += brightPart(sceneSample(vUv - vec2(11.0, -7.0) * px));
      col += bloom * (uBloom / 8.0);

      col = max(col, 0.0);
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, 1.04);
      float vignette = smoothstep(0.48, 1.02, radius);
      col *= 1.0 - vignette * 0.16;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }
  `,
});
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMaterial));

function resizeSailTarget(w, h) {
  const scale = Math.min(renderer.getPixelRatio(), 1.5);
  const rw = Math.min(2048, Math.ceil(w * scale));
  const rh = Math.min(1280, Math.ceil(h * scale));
  sailTarget.setSize(rw, rh);
  postUniforms.uResolution.value.set(rw, rh);
}
resizeSailTarget(window.innerWidth, window.innerHeight);

// --- 冰山(極地限定)---
const icebergs = [];
{
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0xe8f4fa, roughness: 0.55, flatShading: true,
  });
  for (let i = 0; i < 9; i++) {
    const berg = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), iceMat);
    berg.visible = false;
    sailScene.add(berg);
    icebergs.push(berg);
  }
}

// ---------------------------------------------------------------------------
// 帆布徽章 / 海賊旗(草帽海賊團)
// ---------------------------------------------------------------------------

function drawJollyRoger(ctx, cx, cy, s, ink, hole) {
  // 交叉骨
  ctx.strokeStyle = ink;
  ctx.lineCap = "round";
  ctx.lineWidth = s * 0.13;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx - dir * s * 0.62, cy - s * 0.5);
    ctx.lineTo(cx + dir * s * 0.62, cy + s * 0.62);
    ctx.stroke();
  }
  // 骨頭端點的圓球
  ctx.fillStyle = ink;
  for (const [bx, by] of [
    [cx - s * 0.62, cy - s * 0.5], [cx + s * 0.62, cy + s * 0.62],
    [cx + s * 0.62, cy - s * 0.5], [cx - s * 0.62, cy + s * 0.62],
  ]) {
    for (const a of [-0.5, 0.5]) {
      ctx.beginPath();
      ctx.arc(bx + Math.cos(a) * s * 0.05, by + Math.sin(a) * s * 0.09, s * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // 頭骨
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(cx - s * 0.22, cy + s * 0.3, s * 0.44, s * 0.22, s * 0.06);
  ctx.fill();
  // 眼睛與鼻孔(挖空)
  ctx.fillStyle = hole;
  ctx.beginPath();
  ctx.arc(cx - s * 0.16, cy + s * 0.02, s * 0.1, 0, Math.PI * 2);
  ctx.arc(cx + s * 0.16, cy + s * 0.02, s * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.16);
  ctx.lineTo(cx - s * 0.05, cy + s * 0.26);
  ctx.lineTo(cx + s * 0.05, cy + s * 0.26);
  ctx.closePath();
  ctx.fill();
  // 草帽
  ctx.fillStyle = "#f2c14e";
  ctx.beginPath();
  ctx.ellipse(cx, cy - s * 0.3, s * 0.56, s * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.32, s * 0.34, Math.PI, 0);
  ctx.fill();
  // 紅帽帶
  ctx.fillStyle = "#c1272d";
  ctx.beginPath();
  ctx.rect(cx - s * 0.34, cy - s * 0.42, s * 0.68, s * 0.11);
  ctx.fill();
}

function makeSailTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#f4efe2";
  ctx.fillRect(0, 0, 512, 512);
  // 帆布紋理
  ctx.strokeStyle = "rgba(120,100,70,0.12)";
  ctx.lineWidth = 3;
  for (let y = 64; y < 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  drawJollyRoger(ctx, 256, 250, 190, "#1a1a1a", "#f4efe2");
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeFlagTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 170;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#141414";
  ctx.fillRect(0, 0, 256, 170);
  drawJollyRoger(ctx, 128, 85, 62, "#f6f6f6", "#141414");
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const sailTexture = makeSailTexture();
const flagTexture = makeFlagTexture();

// 帆:帶弧度的方形帆
function makeSail(width, height) {
  const geo = new THREE.PlaneGeometry(width, height, 16, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / width + 0.5;
    const v = pos.getY(i) / height + 0.5;
    pos.setZ(i, Math.sin(u * Math.PI) * (0.5 + 0.5 * Math.sin(v * Math.PI)) * width * 0.14);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      map: sailTexture, side: THREE.DoubleSide, roughness: 0.9,
    }),
  );
}

function makeFlag(width, height) {
  const geo = new THREE.PlaneGeometry(width, height, 12, 4);
  const flag = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      map: flagTexture, side: THREE.DoubleSide, roughness: 0.9,
    }),
  );
  flag.userData.isFlag = true;
  flag.userData.base = geo.attributes.position.array.slice();
  return flag;
}

const flags = [];

// ---------------------------------------------------------------------------
// 千陽號 Thousand Sunny
// ---------------------------------------------------------------------------

function buildSunny(g) {
  const oak = mat(0x935d39);
  const darkWood = mat(0x69412b);
  const red = mat(0xad302b);
  const cream = mat(0xf6efdf);
  const black = mat(0x332e30);
  const brass = mat(0xe7ae31, { rough: 0.5, metal: 0.15 });
  const grass = mat(0x68a050);
  const sphere = new THREE.SphereGeometry(1, 20, 14);
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 32);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const tau = Math.PI * 2;

  // Raising the ends of each plank gives the hull its two high bulwarks
  // and the grass well amidships. Each station is [length, beam, gunwale].
  const stations = [
    [-4.55, 0.66, 2.04], [-4.25, 1.42, 2.18], [-3.3, 1.89, 2.22],
    [-2.1, 2.15, 1.71], [-1.12, 2.22, 1.46], [1.05, 2.22, 1.46],
    [2.0, 2.08, 1.95], [3.17, 1.65, 2.22], [4.16, 1.03, 2.21], [4.58, 0.35, 1.98],
  ];
  const strakes = [
    [-1.14, .08], [-.66, .52, darkWood], [.04, .84, oak], [.13, .88, black],
    [.27, .92, oak], [.33, .94, cream], [.72, .99, red], [.77, 1, cream],
    [.94, 1, red], [1, 1.01, cream],
  ];
  // Positive heights after the keel are fractions of each station's gunwale.
  function plankPoint(station, layer, side) {
    const [z, beam, top] = station;
    const [height, width] = layer;
    return [side * width * beam, height < 0 ? height : top * height, z];
  }
  const vertices = [];
  const colors = [];
  function quad(a, b, c, d, color) {
    for (const point of [a, b, c, c, d, a]) {
      vertices.push(...point);
      colors.push(color.r, color.g, color.b);
    }
  }
  for (let i = 1; i < stations.length; i++) {
    const aft = stations[i - 1], fore = stations[i];
    for (const side of [-1, 1]) {
      for (let j = 1; j < strakes.length; j++) {
        const low = strakes[j - 1], high = strakes[j];
        const a = plankPoint(aft, low, side), b = plankPoint(aft, high, side);
        const c = plankPoint(fore, high, side), d = plankPoint(fore, low, side);
        if (side > 0) quad(a, b, c, d, high[2].color);
        else quad(d, c, b, a, high[2].color);
      }
    }
    const top = strakes.at(-1);
    const deck = aft[0] >= -2.1 && fore[0] <= 2 ? grass : oak;
    quad(plankPoint(aft, top, -1), plankPoint(fore, top, -1),
         plankPoint(fore, top, 1), plankPoint(aft, top, 1), deck.color);
  }
  for (const end of [stations[0], stations.at(-1)]) {
    for (let j = 1; j < strakes.length; j++) {
      const low = strakes[j - 1], high = strakes[j];
      const a = plankPoint(end, low, -1), b = plankPoint(end, low, 1);
      const c = plankPoint(end, high, 1), d = plankPoint(end, high, -1);
      if (end[0] > 0) quad(a, b, c, d, high[2].color);
      else quad(d, c, b, a, high[2].color);
    }
  }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  hull.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  hull.computeVertexNormals();
  const paintedWood = mat(0xffffff, { rough: 0.88, metal: 0 });
  paintedWood.vertexColors = true;
  put(g, hull, paintedWood);

  // Both Soldier Dock shutters carry the same upright, outward-facing red 1.
  const one = new THREE.Shape();
  const numeral = [[-.29,.34],[-.04,.54],[.15,.54],[.15,-.52],[-.09,-.52],[-.09,.24],[-.29,.11]];
  numeral.forEach(([x, y], i) => i ? one.lineTo(x, y) : one.moveTo(x, y));
  one.closePath();
  const digit = new THREE.ShapeGeometry(one);
  for (const side of [-1, 1]) {
    put(g, cylinder, black, [side*2.12, .70, .08], [0, 0, Math.PI/2], [.89, .31, .89]);
    put(g, cylinder, oak, [side*2.29, .70, .08], [0, 0, Math.PI/2], [.74, .04, .74]);
    put(g, digit, red, [side*2.32, .70, .08], [0, side*Math.PI/2, 0]);
    for (const z of [-3.20, -2.53, 2.52, 3.12]) {
      const x = z < -2.8 ? 1.88 : z < 0 ? 2.04 : z > 3 ? 1.71 : 1.94;
      put(g, sphere, cream, [side*x, 1.18, z], [0, 0, 0], [.15, .16, .16]);
      put(g, sphere, black, [side*(x+.07), 1.18, z], [0, 0, 0], [.12, .095, .095]);
    }
  }

  const bow = new THREE.Group();
  bow.position.set(0, 1.58, 4.37);
  bow.rotation.x = -.14;
  g.add(bow);
  const diskRotation = [Math.PI/2, 0, 0];
  put(bow, cylinder, brass, [0, 0, .01], diskRotation, [1.26, .17, 1.26]);
  put(bow, cylinder, black, [0, 0, .12], diskRotation, [.87, .07, .87]);
  for (let i = 0; i < 12; i++) {
    const a = i*tau/12;
    put(bow, sphere, brass, [1.06*Math.cos(a), 1.06*Math.sin(a), .11],
      [0, 0, 0], [.086, .086, .06]);
  }
  for (const dir of [-1, 1]) {
    put(bow, cylinder, cream, [0, 0, .23], [0, 0, dir*Math.PI/4], [.075, 2.19, .075]);
    for (const end of [-1, 1]) {
      for (const lobe of [-1, 1]) {
        put(bow, sphere, cream, [end*.80 + lobe*.065, -dir*end*.80 + dir*lobe*.065, .23],
          [0, 0, 0], [.12, .12, .095]);
      }
    }
  }
  const mane = mat(0xf2642b);
  const ray = new THREE.Shape();
  ray.moveTo(-.18, .32);
  ray.quadraticCurveTo(-.28, .79, 0, 1.12);
  ray.quadraticCurveTo(.23, .76, .18, .33);
  ray.closePath();
  const blade = new THREE.ExtrudeGeometry(ray, {
    depth: .14, bevelEnabled: true, bevelSize: .025, bevelThickness: .035, bevelSegments: 1, curveSegments: 7,
  });
  for (const degrees of [-129, -70, -36, 0, 36, 70, 129]) {
    put(bow, blade, mane, [0, 0, .22], [0, 0, THREE.MathUtils.degToRad(degrees)]);
  }
  put(bow, sphere, mat(0xffd236), [0, 0, .53], [0, 0, 0], [.54, .54, .47]);
  put(bow, sphere, mat(0xffebb8), [0, -.18, .98], [0, 0, 0], [.25, .24, .18]);
  put(bow, sphere, darkWood, [0, -.09, 1.145], [0, 0, 0], [.071, .067, .047]);
  put(bow, box, darkWood, [0, -.19, 1.156], [0, 0, 0], [.017, .12, .012]);
  for (const side of [-1, 1]) {
    put(bow, sphere, cream, [side*.31, .115, .892], [0, side*.5, 0], [.105, .118, .05]);
    put(bow, sphere, black, [side*.325, .119, .923], [0, side*.5, 0], [.079, .086, .035]);
  }

  // Red-and-gold domes cap the forecastle lookout and the round stern library.
  function dome(x, y, z, radius) {
    for (let i = 0; i < 8; i++) {
      const wedge = new THREE.SphereGeometry(radius, 4, 7, tau*i/8, tau/8, 0, Math.PI/2);
      put(g, wedge, i % 2 ? brass : red, [x, y, z], [0, 0, 0], [1, .55, 1]);
    }
  }
  const glass = mat(0x4c8999);
  put(g, cylinder, cream, [0, 2.50, -3.12], [0, 0, 0], [1.32, .82, 1.19]);
  put(g, cylinder, glass, [0, 2.84, -3.12], [0, 0, 0], [1.30, .21, 1.18]);
  dome(0, 2.98, -3.12, 1.43);
  put(g, cylinder, black, [0, .65, -4.64], diskRotation, [.69, .47, .69]);
  put(g, new THREE.TorusGeometry(.61, .09, 8, 28), brass, [0, .65, -4.90]);

  const main = makeSail(5.20, 3.12);
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#faf6ec";
  ctx.fillRect(0, 0, 512, 320);
  ctx.fillStyle = "#e6dfd0";
  for (let x = 18; x < 512; x += 48) ctx.fillRect(x, 0, 1, 320);
  ctx.translate(256, 158);
  ctx.lineJoin = "round";
  ctx.lineWidth = 3.8;
  ctx.strokeStyle = "#25242a";
  function insignia(path, fill) {
    const contour = new Path2D(path);
    ctx.fillStyle = fill;
    ctx.fill(contour);
    ctx.stroke(contour);
  }
  for (const angle of [-.84, .84, Math.PI-.84, Math.PI+.84]) {
    ctx.save();
    ctx.rotate(angle);
    insignia("M-7 4 L-7 -111 Q-7 -116 -14 -118 C-32 -120 -30 -143 -15 -145 Q-6 -147 0 -136 C8 -154 29 -147 28 -134 Q28 -122 15 -117 Q7 -114 7 -107 L7 4Z", "#fffdf7");
    ctx.restore();
  }
  insignia("M-36 27 Q-37 105 0 108 Q38 106 37 27Z", "#fffdf7");
  ctx.stroke(new Path2D("M-34 61 Q0 78 35 61 M-30 80 Q0 95 30 80 M0 46V87 M-18 46 L-17 84 M18 46 L17 84"));
  insignia("M-55 -34 C-76 8 -46 54 0 56 C47 54 73 12 56 -34 Q0 -72 -55 -34Z", "#fffdf7");
  ctx.fillStyle = "#25242a";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side*25, 0, 14, 17, side*.10, 0, tau);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.ellipse(0, 27, 6, 7, 0, 0, tau);
  ctx.fill();
  insignia("M-56 -43 C-53 -118 51 -119 56 -43Z", "#f4b94c");
  insignia("M-54 -65 Q0 -79 54 -65 L56 -49 Q0 -63 -56 -49Z", "#cf3c34");
  insignia("M-78 -41 C-56 -65 54 -67 79 -42 Q81 -37 70 -39 Q0 -53 -67 -39 Q-82 -35 -78 -41Z", "#f4b94c");
  main.userData.fallbackCloth = new THREE.CanvasTexture(canvas);
  main.userData.fallbackCloth.colorSpace = THREE.SRGBColorSpace;
  main.material.map = main.userData.fallbackCloth;
  main.position.set(0, 4.75, 1.34);
  g.add(main);
  const plain = mat(0xf9f4ea);
  const striped = [mat(0xc02a30), mat(0x322b32)];
  for (const fabric of [plain, ...striped]) fabric.side = THREE.DoubleSide;
  function cloth(width, height, materials, position, yaw) {
    const strips = Array.isArray(materials) ? 7 : 12;
    const geo = new THREE.PlaneGeometry(width, height, strips, 5);
    const points = geo.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const u = points.getX(i)/width + .5;
      const v = points.getY(i)/height + .5;
      points.setZ(i, Math.sin(Math.PI*u) * width * (.065 + .075*Math.sin(Math.PI*v)));
    }
    if (Array.isArray(materials)) {
      const colors = [[], []];
      const indices = geo.index.array;
      for (let cell = 0; cell < strips * 5; cell++) {
        colors[(cell % strips) % 2].push(...indices.subarray(cell*6, cell*6 + 6));
      }
      geo.setIndex(colors[0].concat(colors[1]));
      geo.clearGroups();
      geo.addGroup(0, colors[0].length, 0);
      geo.addGroup(colors[0].length, colors[1].length, 1);
    }
    geo.computeVertexNormals();
    put(g, geo, materials, position, [0, yaw, 0]);
  }
  cloth(4.02, 2.23, plain, [0, 6.25, -1.86], 0);
  cloth(2.43, 2.01, striped, [0, 4.40, -3.07], Math.PI/2);
  for (const h of [3.39, 5.41]) {
    put(g, cylinder, darkWood, [0, h, -3.07], [Math.PI/2, 0, 0], [.045, 2.57, .045]);
  }
  for (const [z, top, width, yard] of [[1.30, 7.68, 5.49, 6.32], [-1.90, 8.26, 4.26, 7.37]]) {
    put(g, cylinder, oak, [0, (top+1.4)/2, z], [0, 0, 0], [.095, top-1.4, .095]);
    put(g, cylinder, darkWood, [0, yard, z], [0, 0, Math.PI/2], [.055, width, .055]);
    const flag = makeFlag(.82, .49);
    flag.rotation.y = Math.PI/2;
    flag.position.set(0, top-.23, z-.41);
    g.add(flag);
    flags.push(flag);
  }
  put(g, cylinder, cream, [0, 6.81, 1.30], [0, 0, 0], [.43, .28, .43]);
  dome(0, 6.97, 1.30, .49);
  const rigging = [];
  for (const side of [-1, 1]) {
    function stay(z, t) {
      return [side*(2.07 - 2*t), 1.49 + 4.72*t, z*(1-t) + 1.28*t];
    }
    for (const z of [.06, .40, .74]) rigging.push(...stay(z, 0), ...stay(z, 1));
    for (let i = 1; i < 14; i++) rigging.push(...stay(.06, i/14), ...stay(.74, i/14));
  }
  const ropes = new THREE.BufferGeometry();
  ropes.setAttribute("position", new THREE.Float32BufferAttribute(rigging, 3));
  const ropeMaterial = new THREE.LineBasicMaterial({ color: 0x5f493b });
  const stays = new THREE.LineSegments(ropes, ropeMaterial);
  // The loader disposes the fallback geometry when the detailed model arrives.
  ropes.addEventListener("dispose", () => ropeMaterial.dispose());
  g.add(stays);
  g.userData.baseScale = 1;
}

// ---------------------------------------------------------------------------
// 黃金梅利號 Going Merry
// ---------------------------------------------------------------------------

function buildMerry(g) {
  const tan = mat(0xcaa768);
  const tanDark = mat(0x9a7444);
  const white = mat(0xf2ecd9);
  const redBrown = mat(0xa8432f);
  const gold = mat(0xd9a94f, { rough: 0.55, metal: 0.2 });
  const black = mat(0x141414);
  const wool = mat(0xf7f3e8, { rough: 0.95 });

  // ---- 船體(卡拉維爾帆船)----
  put(g, new THREE.SphereGeometry(1, 36, 24), tan, [0, 0.05, 0], [0, 0, 0], [1.85, 1.25, 3.9]);
  put(g, new THREE.CylinderGeometry(1, 1, 0.28, 36), tanDark, [0, 0.32, 0], [0, 0, 0], [1.9, 1, 3.95]);
  // 板材接縫線
  put(g, new THREE.CylinderGeometry(1, 1, 0.05, 36), tanDark, [0, 0.78, 0], [0, 0, 0], [1.87, 1, 3.92]);
  // 白色舷牆與紅棕頂緣
  put(g, new THREE.CylinderGeometry(1, 1, 0.85, 36), white, [0, 1.35, 0], [0, 0, 0], [1.78, 1, 3.8]);
  put(g, new THREE.CylinderGeometry(1, 1, 0.15, 36), redBrown, [0, 1.84, 0], [0, 0, 0], [1.84, 1, 3.86]);
  // 甲板
  put(g, new THREE.CylinderGeometry(1, 1, 0.1, 36), mat(0xd9b988), [0, 1.32, 0], [0, 0, 0], [1.62, 1, 3.6]);

  // ---- 船首頸座與羊頭艏像 ----
  put(g, new THREE.ConeGeometry(0.62, 1.5, 18), white, [0, 1.75, 3.9], [-1.15, 0, 0]);
  put(g, new THREE.SphereGeometry(0.78, 28, 20), wool, [0, 2.5, 4.35]);
  // 頭頂與後腦的羊毛
  for (const [x, y, z, r] of [
    [-0.42, 3.0, 4.1, 0.32], [0.42, 3.0, 4.1, 0.32], [0, 3.15, 3.95, 0.34],
    [-0.55, 2.6, 3.85, 0.3], [0.55, 2.6, 3.85, 0.3], [0, 2.85, 3.7, 0.33],
    [-0.25, 3.1, 4.35, 0.26], [0.25, 3.1, 4.35, 0.26],
  ]) {
    put(g, new THREE.SphereGeometry(r, 14, 10), wool, [x, y, z]);
  }
  // 口鼻
  put(g, new THREE.SphereGeometry(0.42, 20, 16), wool, [0, 2.18, 4.9], [0, 0, 0], [0.9, 0.75, 0.8]);
  // 大捲角(招牌特徵,雙層螺旋)
  for (const side of [-1, 1]) {
    const hornA = put(g, new THREE.TorusGeometry(0.42, 0.13, 12, 28, 5.8), gold,
      [side * 0.74, 2.62, 4.2], [0, side * (Math.PI / 2), Math.PI * 0.95]);
    hornA.scale.set(1, 1, 0.85);
    const hornB = put(g, new THREE.TorusGeometry(0.22, 0.1, 10, 22, 5.2), gold,
      [side * 0.86, 2.52, 4.32], [0, side * (Math.PI / 2), Math.PI * 0.6]);
    hornB.scale.set(1, 1, 0.8);
  }
  // 眼睛與微笑
  for (const side of [-1, 1]) {
    put(g, new THREE.SphereGeometry(0.09, 12, 10), black, [side * 0.28, 2.62, 5.0]);
  }
  {
    const smile = new THREE.TorusGeometry(0.16, 0.025, 8, 20, Math.PI * 0.7);
    put(g, smile, black, [0, 2.2, 5.24], [0.2, 0, Math.PI + Math.PI * 0.15]);
  }

  // ---- 船首斜桁與三角帆(高於羊頭,避免穿模)----
  put(g, new THREE.CylinderGeometry(0.05, 0.065, 2.2, 10), tanDark, [0, 3.65, 4.35], [-1.25, 0, 0]);
  {
    const jibGeo = new THREE.BufferGeometry();
    jibGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([
      0.02, 4.35, 2.3,
      0.02, 3.95, 5.3,
      0.02, 2.75, 2.5,
    ]), 3));
    jibGeo.computeVertexNormals();
    const jib = new THREE.Mesh(jibGeo, new THREE.MeshStandardMaterial({
      color: 0xf4efe2, side: THREE.DoubleSide, roughness: 0.85,
      emissive: 0x8a877c, emissiveIntensity: 0.25,
    }));
    g.add(jib);
  }

  // ---- 主桅與大主帆 ----
  put(g, new THREE.CylinderGeometry(0.1, 0.13, 5.2, 14), tanDark, [0, 3.7, 0]);
  put(g, new THREE.CylinderGeometry(0.05, 0.05, 4.2, 10), tanDark, [0, 5.45, 0], [0, 0, Math.PI / 2]);
  const mainSail = makeSail(3.9, 2.75);
  mainSail.position.set(0, 4.0, 0.15);
  g.add(mainSail);
  // 桶型瞭望台與旗幟
  put(g, new THREE.CylinderGeometry(0.3, 0.35, 0.52, 14), tanDark, [0, 5.95, 0]);
  put(g, new THREE.CylinderGeometry(0.03, 0.03, 1.0, 8), tanDark, [0, 6.7, 0]);
  const flag = makeFlag(1.0, 0.66);
  flag.position.set(0.53, 6.85, 0);
  flag.rotation.y = Math.PI / 2;
  g.add(flag);
  flags.push(flag);

  // ---- 船尾樓(白牆紅頂小屋)----
  put(g, new THREE.BoxGeometry(2.3, 0.6, 1.8), white, [0, 1.7, -2.6]);
  put(g, new THREE.BoxGeometry(2.1, 1.05, 1.55), white, [0, 2.5, -2.7]);
  put(g, new THREE.BoxGeometry(2.35, 0.15, 1.8), redBrown, [0, 3.1, -2.7]);
  // 前窗
  for (const side of [-1, 1]) {
    put(g, new THREE.BoxGeometry(0.42, 0.38, 0.06), mat(0x9adcf0), [side * 0.55, 2.5, -1.9]);
    put(g, new THREE.BoxGeometry(0.5, 0.46, 0.04), gold, [side * 0.55, 2.5, -1.93]);
  }
  // 船尾圓窗
  for (const side of [-1, 0, 1]) {
    put(g, new THREE.CylinderGeometry(0.16, 0.16, 0.07, 16), mat(0x9adcf0),
      [side * 0.62, 2.45, -3.5], [Math.PI / 2, 0, 0]);
    const rim = new THREE.TorusGeometry(0.16, 0.035, 8, 18);
    put(g, rim, gold, [side * 0.62, 2.45, -3.5], [0, 0, 0]);
  }
  // 舵
  put(g, new THREE.BoxGeometry(0.13, 1.0, 0.55), tanDark, [0, 0.1, -3.95]);

  g.scale.setScalar(0.94);
  g.userData.baseScale = 0.94;
}

const shipSunny = new THREE.Group();
const shipMerry = new THREE.Group();
shipMerry.visible = false;
const shipRig = new THREE.Group();
shipRig.add(shipSunny, shipMerry);
sailScene.add(shipRig);

let activeShip = "sunny";
let shipPopT = 1; // 換船時的縮放動畫進度

function setShip(name) {
  if (activeShip === name) return;
  activeShip = name;
  updateSailLens();
  loadShip(name);
  shipSunny.visible = name === "sunny";
  shipMerry.visible = name === "merry";
  shipPopT = 0;
  el.btnSunny.classList.toggle("active", name === "sunny");
  el.btnMerry.classList.toggle("active", name === "merry");
  el.btnSunny.setAttribute("aria-pressed", String(name === "sunny"));
  el.btnMerry.setAttribute("aria-pressed", String(name === "merry"));
}

el.btnSunny.addEventListener("click", () => setShip("sunny"));
el.btnMerry.addEventListener("click", () => setShip("merry"));

// ---------------------------------------------------------------------------
// 開船模式:WASD / 方向鍵操控,追尾鏡頭
// ---------------------------------------------------------------------------

const HINT_VIEW = "拖曳環繞船身,滾輪縮放。切換船隻或回到世界地圖再選一片海。";
const HINT_DRIVE = "W/↑ 加速、S/↓ 減速倒退、A/← 與 D/→ 轉向。再按一次「開船模式」交還鏡頭。";

const drive = {
  on: false,
  speed: 0,
  heading: 0,
  pos: new THREE.Vector3(),
  keys: new Set(),
};

const KEYMAP = {
  ArrowUp: "up", KeyW: "up",
  ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
};

window.addEventListener("keydown", (e) => {
  const k = KEYMAP[e.code];
  if (e.target?.closest("input,textarea,select,[contenteditable=true]")) return;
  if (k && mode === "sail" && drive.on && !window.ArtRuntime.paused()) {
    drive.keys.add(k);
    e.preventDefault();
  }
});
window.addEventListener("keyup", (e) => {
  const k = KEYMAP[e.code];
  if (k) drive.keys.delete(k);
});

window.addEventListener("blur", () => drive.keys.clear());
document.addEventListener("art:input-reset", () => drive.keys.clear());

function updateSailLens() {
  sailCamera.fov = activeShip === "sunny" && !drive.on ? 52 : 72;
  sailCamera.updateProjectionMatrix();
}

function orbitTargetHeight() {
  return activeShip === "sunny" ? 4.45 : 5;
}

function resetShipView() {
  const height = orbitTargetHeight();
  sailControls.target.set(0, height, 0);
  if (activeShip === "sunny") {
    // Leave room for the figurehead and both yards on a portrait screen.
    const framing = Math.max(1, 0.64 / sailCamera.aspect);
    sailCamera.position.set(11.75 * framing, height + 1.95 * framing, 13.5 * framing);
  } else {
    sailCamera.position.set(12.5, 3.6, 15.5);
  }
  sailControls.update();
}

function setDrive(on) {
  if (on && mode !== "sail") return;
  drive.on = on;
  updateSailLens();
  document.body.dataset.driving = String(on);
  el.btnDrive.setAttribute("aria-pressed", String(on));
  drive.keys.clear();
  el.btnDrive.classList.toggle("active", on);
  el.speed.classList.toggle("visible", on);
  sailControls.enabled = !on && mode === "sail";
  el.hint.textContent = on ? HINT_DRIVE : HINT_VIEW;
  if (!on) {
    sailControls.target.copy(shipRig.position).setY(orbitTargetHeight());
  }
}

el.btnDrive.addEventListener("click", () => setDrive(!drive.on));

// ---- 船尾浪花粒子 ----
const WAKE_N = 170;
const wakePos = new Float32Array(WAKE_N * 3);
const wakeLife = new Float32Array(WAKE_N);
const wakeSize = new Float32Array(WAKE_N);
const wakeVel = new Float32Array(WAKE_N * 3);
const wakeGeo = new THREE.BufferGeometry();
wakeGeo.setAttribute("position", new THREE.BufferAttribute(wakePos, 3));
wakeGeo.setAttribute("aLife", new THREE.BufferAttribute(wakeLife, 1));
wakeGeo.setAttribute("aSize", new THREE.BufferAttribute(wakeSize, 1));
const wakeMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  vertexShader: `
    attribute float aLife;
    attribute float aSize;
    varying float vLife;
    void main() {
      vLife = aLife;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = aSize * (1.8 - aLife) * (240.0 / max(-mv.z, 1.0));
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: `
    varying float vLife;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      float alpha = smoothstep(0.5, 0.12, d) * vLife * 0.55;
      gl_FragColor = vec4(0.93, 0.97, 1.0, alpha);
    }
  `,
});
const wakePoints = new THREE.Points(wakeGeo, wakeMat);
wakePoints.frustumCulled = false;
sailScene.add(wakePoints);
let wakeCursor = 0;
let wakeAcc = 0;

function spawnWake(x, y, z, vx, vz, size) {
  const i = wakeCursor++ % WAKE_N;
  wakePos[i * 3] = x;
  wakePos[i * 3 + 1] = y;
  wakePos[i * 3 + 2] = z;
  wakeVel[i * 3] = vx;
  wakeVel[i * 3 + 1] = 0;
  wakeVel[i * 3 + 2] = vz;
  wakeLife[i] = 1;
  wakeSize[i] = size;
}

function clearWake() {
  wakeLife.fill(0);
  wakeGeo.attributes.aLife.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// GLB 模型自動載入:支援下列任一路徑(依序嘗試),存在即取代程式建模
//   models/<name>.glb
//   models/<name>/scene.glb
//   models/<name>/scene.gltf   (Sketchfab zip 解壓後的標準結構)
// 模型請以 +Z 為船首方向;若方向不對,調整 MODEL_YAW。
// ---------------------------------------------------------------------------

const MODEL_YAW = { sunny: 0, merry: Math.PI / 2 }; // 載入後若船頭方向不對,改這裡(單位:弧度)

async function tryLoadGLB(name, group, targetLen) {
  try {
    const candidates = [
      `models/${name}.glb`,
      `models/${name}/scene.glb`,
      `models/${name}/scene.gltf`,
    ];
    const { GLTFLoader } = await import("./vendor/GLTFLoader.module.js");
    const loader = new GLTFLoader();
    let model;
    for (const candidate of candidates) {
      try {
        model = (await loader.loadAsync(candidate)).scene;
        break;
      } catch (error) {
        if (candidate === candidates.at(-1)) throw error;
      }
    }
    model.rotation.y = MODEL_YAW[name] ?? 0;
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const scale = targetLen / Math.max(size.x, size.z);
    model.scale.setScalar(scale);
    box.setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    const draft = name === "sunny" ? 0.105 : 0.06;
    model.position.y -= box.min.y + targetLen * draft;
    const geometries = new Set();
    group.traverse(child => {
      if (child.geometry) geometries.add(child.geometry);
      const cloth = child.userData.fallbackCloth;
      if (cloth || child.material?.map === sailTexture || child.material?.map === flagTexture) {
        cloth?.dispose();
        child.material.dispose();
      }
      if (child.userData.isFlag) flags.splice(flags.indexOf(child), 1);
    });
    group.clear();
    geometries.forEach(geometry => geometry.dispose());
    group.add(model);
  } catch (err) {
    console.warn(`models/${name} 載入失敗,沿用內建模型`, err);
  }
}
const requestedShips = new Set();
function loadShip(name) {
  if (requestedShips.has(name)) return;
  requestedShips.add(name);
  if (name === "sunny") {
    buildSunny(shipSunny);
    tryLoadGLB(name, shipSunny, 11);
  } else {
    buildMerry(shipMerry);
    tryLoadGLB(name, shipMerry, 9);
  }
}

// ---------------------------------------------------------------------------
// 依點選位置設定航行場景的氣候與擺設
// ---------------------------------------------------------------------------

function themeSail(lat, lon) {
  const zone = zoneFor(lat);
  ampScale = zone.amp;

  skyUniforms.uTop.value.setHex(zone.skyTop);
  skyUniforms.uBottom.value.setHex(zone.skyBottom);

  waterUniforms.uAmp.value = zone.amp;
  waterUniforms.uDeep.value.setHex(zone.deep);
  waterUniforms.uShallow.value.setHex(zone.shallow);
  waterUniforms.uSunColor.value.setHex(zone.sun);
  waterUniforms.uFogColor.value.setHex(zone.fog);
  waterUniforms.uFogRange.value.set(zone.fogNear, zone.fogFar);

  const elev = THREE.MathUtils.degToRad(zone.sunElev);
  const azim = THREE.MathUtils.degToRad(-151);
  const sunDir = new THREE.Vector3(
    Math.cos(elev) * Math.sin(azim),
    Math.sin(elev),
    Math.cos(elev) * Math.cos(azim),
  );
  waterUniforms.uSunDir.value.copy(sunDir);
  skyUniforms.uSunDir.value.copy(sunDir);
  sunLight.color.setHex(zone.sun).lerp(new THREE.Color(0xffecd5), 0.55);
  sunLight.position.copy(sunDir).multiplyScalar(100);
  sunSprite.position.copy(sunDir).multiplyScalar(390);
  hemiLight.color.setHex(zone.skyBottom).lerp(new THREE.Color(0xf9e9d3), 0.52);
  hemiLight.groundColor.setHex(zone.deep).lerp(new THREE.Color(0x6c7584), 0.30);

  const rng = seededRandom(lat * 13.37 + lon * 7.77);
  clouds.forEach((cloud, i) => {
    cloud.sprite.visible = i < zone.clouds;
    const a = rng() * Math.PI * 2;
    const r = 130 + rng() * 200;
    cloud.sprite.position.set(Math.cos(a) * r, 45 + rng() * 55, Math.sin(a) * r);
    const s = 45 + rng() * 55;
    cloud.sprite.scale.set(s, s * 0.5, 1);
    cloud.speed = 0.25 + rng() * 0.5;
  });

  icebergs.forEach((berg) => {
    berg.visible = zone.ice;
    if (zone.ice) {
      const a = rng() * Math.PI * 2;
      const r = 55 + rng() * 190;
      berg.position.set(Math.cos(a) * r, -0.6, Math.sin(a) * r);
      berg.scale.set(2.5 + rng() * 5, 2 + rng() * 6, 2.5 + rng() * 5);
      berg.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
    }
  });

  el.ocean.textContent = oceanName(lat, lon);
  el.blue.textContent = `${blueName(lat, lon)}・${zone.label}`;
  const latStr = `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? "N" : "S"}`;
  const lonStr = `${Math.abs(lon).toFixed(1)}°${lon >= 0 ? "E" : "W"}`;
  el.coords.textContent = `${latStr} , ${lonStr}`;
}

// ---------------------------------------------------------------------------
// 模式切換
// ---------------------------------------------------------------------------

function enterSail(lat, lon) {
  if (mode !== "globe" || transitioning || window.ArtRuntime.paused()) return;
  const token = ++transitionToken; transitioning = true;
  loadSky();
  loadShip(activeShip);
  themeSail(lat, lon);
  el.fader.classList.add("on");
  setTimeout(() => {
    if (token !== transitionToken) return;
    const moveFocus = document.activeElement === el.depart;
    transitioning = false; mode = "sail"; document.body.dataset.mode = "sail";
    globeControls.enabled = false;
    drive.pos.set(0, 0, 0);
    drive.heading = 0;
    drive.speed = 0;
    clearWake();
    setDrive(false);
    resetShipView();
    el.location.classList.add("visible");
    el.controls.classList.add("visible");
    el.back.classList.add("visible");
    if (moveFocus) (activeShip === "sunny" ? el.btnSunny : el.btnMerry).focus();
    el.fader.classList.remove("on");
  }, reducedMotion.matches ? 0 : 580);
}

function enterGlobe() {
  if (mode !== "sail" || transitioning) return;
  const token = ++transitionToken; transitioning = true; drive.keys.clear();
  el.fader.classList.add("on");
  setTimeout(() => {
    if (token !== transitionToken) return;
    const moveFocus = document.activeElement === el.back;
    transitioning = false; mode = "globe"; document.body.dataset.mode = "globe";
    setDrive(false);
    sailControls.enabled = false;
    globeControls.enabled = true;
    globeControls.autoRotate = !reducedMotion.matches;
    el.location.classList.remove("visible");
    el.controls.classList.remove("visible");
    el.back.classList.remove("visible");
    if (moveFocus) el.depart.focus();
    el.hint.textContent = "拖曳旋轉地球,點選任何一片海洋,草帽一伙就會航向那裡。";
    el.fader.classList.remove("on");
  }, reducedMotion.matches ? 0 : 580);
}

el.back.addEventListener("click", enterGlobe);
el.depart.addEventListener("click", () => enterSail(5, -150));

// 點選地球:與拖曳旋轉區分(位移小於門檻才算點擊)
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downPos = null;

renderer.domElement.addEventListener("pointerdown", (e) => {
  if (downPos) { downPos = null; return; }
  if (e.pointerType === "mouse" && e.button !== 0) return;
  downPos = [e.clientX, e.clientY, e.pointerId];
});

renderer.domElement.addEventListener("pointerup", (e) => {
  const start = downPos;
  downPos = null;
  if (mode !== "globe" || transitioning || !start || !globeMesh || start[2] !== e.pointerId || window.ArtRuntime.paused()) return;
  const moved = Math.hypot(e.clientX - start[0], e.clientY - start[1]);
  if (moved > 6) return;

  pointer.set(
    (e.clientX / window.innerWidth) * 2 - 1,
    -(e.clientY / window.innerHeight) * 2 + 1,
  );
  raycaster.setFromCamera(pointer, globeCamera);
  const hit = raycaster.intersectObject(globeMesh, false)[0];
  if (!hit || !hit.uv) return;

  const lon = hit.uv.x * 360 - 180;
  const lat = hit.uv.y * 180 - 90;
  if (isOcean(lat, lon)) {
    enterSail(lat, lon);
  } else {
    showToast("這裡是陸地——請選擇海洋!");
  }
});

renderer.domElement.addEventListener("pointercancel", () => { downPos = null; });
document.addEventListener("art:input-reset", () => { downPos = null; });

// ---------------------------------------------------------------------------
// 主迴圈
// ---------------------------------------------------------------------------

const tmpEuler = new THREE.Euler();
const tmpQuat = new THREE.Quaternion();
const camDesired = new THREE.Vector3();
const camLook = new THREE.Vector3();

function renderWaterReflection() {
  sailCamera.getWorldDirection(reflectionLook);
  reflectionLook.add(sailCamera.position);
  reflectionLook.y *= -1;

  reflectionCamera.position.copy(sailCamera.position);
  reflectionCamera.position.y *= -1;
  reflectionCamera.up.set(0, 1, 0).applyQuaternion(sailCamera.quaternion);
  reflectionCamera.up.y *= -1;
  reflectionCamera.projectionMatrix.copy(sailCamera.projectionMatrix);
  reflectionCamera.projectionMatrixInverse.copy(sailCamera.projectionMatrixInverse);
  reflectionCamera.lookAt(reflectionLook);
  reflectionCamera.updateMatrixWorld();

  reflectionMatrix.copy(reflectionBias)
    .multiply(reflectionCamera.projectionMatrix)
    .multiply(reflectionCamera.matrixWorldInverse);

  const previousTarget = renderer.getRenderTarget();
  const waterWasVisible = waterMesh.visible;
  const wakeWasVisible = wakePoints.visible;
  waterMesh.visible = false;
  wakePoints.visible = false;
  renderer.setRenderTarget(reflectionTarget);
  renderer.clear();
  renderer.render(sailScene, reflectionCamera);
  renderer.setRenderTarget(previousTarget);
  waterMesh.visible = waterWasVisible;
  wakePoints.visible = wakeWasVisible;
}

function animate(now) {
  const { dt, time: t, active } = tick(now);
  if (!active) return;

  if (mode === "globe") {
    globeControls.autoRotateSpeed = 0.55 * dt * 60;
    globeControls.update();
    renderer.render(globeScene, globeCamera);
    return;
  }

  // --- 航行場景 ---
  waterUniforms.uTime.value = t;
  skyUniforms.uTime.value = t;

  // 開船物理
  if (drive.on) {
    const throttle = (drive.keys.has("up") ? 1 : 0) - (drive.keys.has("down") ? 0.55 : 0);
    const targetSpeed = throttle * 8 / 0.45;
    drive.speed += (targetSpeed - drive.speed) * (1 - Math.exp(-0.45 * dt));
    drive.speed = THREE.MathUtils.clamp(drive.speed, -5, 16);
    const turn = (drive.keys.has("left") ? 1 : 0) - (drive.keys.has("right") ? 1 : 0);
    const agility = THREE.MathUtils.clamp(Math.abs(drive.speed) / 6, 0, 1);
    drive.heading += turn * dt * 1.05 * agility * (drive.speed >= 0 ? 1 : -1);
  } else {
    drive.speed *= Math.exp(-dt * 0.8);
  }
  const fx = Math.sin(drive.heading);
  const fz = Math.cos(drive.heading);
  drive.pos.x += fx * drive.speed * dt;
  drive.pos.z += fz * drive.speed * dt;
  const px = drive.pos.x;
  const pz = drive.pos.z;

  // 船身隨浪起伏(以船的世界位置與航向取樣波高)
  const L = 3.4;
  const W = 1.5;
  const rx = fz; // 右舷方向 = 航向轉 90°
  const rz = -fx;
  const h0 = waveHeight(px, pz, t);
  const pitch = Math.atan2(
    waveHeight(px + fx * L, pz + fz * L, t) - waveHeight(px - fx * L, pz - fz * L, t), 2 * L,
  );
  const roll = Math.atan2(
    waveHeight(px + rx * W, pz + rz * W, t) - waveHeight(px - rx * W, pz - rz * W, t), 2 * W,
  );
  shipRig.position.set(px, h0 * 0.85 + 0.15, pz);
  tmpEuler.set(
    pitch * 0.7 + drive.speed * 0.004,
    drive.heading + Math.sin(t * 0.23) * 0.03,
    -roll * 0.6 - (drive.on ? ((drive.keys.has("left") ? 1 : 0) - (drive.keys.has("right") ? 1 : 0)) * Math.min(Math.abs(drive.speed) / 16, 1) * 0.12 : 0),
    "YXZ",
  );
  shipRig.quaternion.slerp(tmpQuat.setFromEuler(tmpEuler), 1 - Math.exp(-5 * dt));

  // 世界跟著船走:海面、天空、太陽
  waterMesh.position.set(px, 0, pz);
  skyDome.position.set(px, 0, pz);
  const sunDir = waterUniforms.uSunDir.value;
  sunSprite.position.set(px + sunDir.x * 390, sunDir.y * 390, pz + sunDir.z * 390);
  sunLight.position.set(px + sunDir.x * 100, sunDir.y * 100, pz + sunDir.z * 100);
  sunLight.target.position.set(px, 0, pz);
  sunLight.target.updateMatrixWorld();

  // 鏡頭:開船時追尾,否則自由環繞
  if (drive.on) {
    const dist = 15 + Math.max(drive.speed, 0) * 0.35;
    camDesired.set(px - fx * dist, 3.6 + h0 * 0.3, pz - fz * dist);
    sailCamera.position.lerp(camDesired, 1 - Math.exp(-2.6 * dt));
    camLook.set(px + fx * 5, 5.0, pz + fz * 5);
    sailCamera.lookAt(camLook);
    el.speed.textContent = `航速 ${(Math.abs(drive.speed) * 1.94).toFixed(1)} 節`;
  } else {
    sailControls.target.lerp(camLook.set(px, orbitTargetHeight(), pz), 1 - Math.exp(-7.7 * dt));
    sailControls.update();
  }

  // 船尾浪花
  if (drive.on && Math.abs(drive.speed) > 1.2) {
    wakeAcc += dt * Math.abs(drive.speed) * 4.5;
    while (wakeAcc > 1) {
      wakeAcc -= 1;
      const side = Math.random() * 2 - 1;
      // 船尾亂流
      spawnWake(
        px - fx * 4.4 + rx * side * 1.1,
        h0 * 0.85 + 0.1,
        pz - fz * 4.4 + rz * side * 1.1,
        rx * side * 1.4 - fx * drive.speed * 0.12,
        rz * side * 1.4 - fz * drive.speed * 0.12,
        5 + Math.random() * 5,
      );
      // 船首兩側的浪
      if (drive.speed > 4) {
        const bowSide = Math.random() > 0.5 ? 1 : -1;
        spawnWake(
          px + fx * 4.2 + rx * bowSide * 1.6,
          h0 * 0.85 + 0.12,
          pz + fz * 4.2 + rz * bowSide * 1.6,
          rx * bowSide * 2.2 + fx * drive.speed * 0.25,
          rz * bowSide * 2.2 + fz * drive.speed * 0.25,
          3 + Math.random() * 3,
        );
      }
    }
  }
  for (let i = 0; i < WAKE_N; i++) {
    if (wakeLife[i] <= 0) continue;
    wakeLife[i] = Math.max(0, wakeLife[i] - dt * 0.6);
    wakePos[i * 3] += wakeVel[i * 3] * dt;
    wakePos[i * 3 + 2] += wakeVel[i * 3 + 2] * dt;
    wakePos[i * 3 + 1] = waveHeight(wakePos[i * 3], wakePos[i * 3 + 2], t) * 0.9 + 0.08;
  }
  wakeGeo.attributes.position.needsUpdate = true;
  wakeGeo.attributes.aLife.needsUpdate = true;
  wakeGeo.attributes.aSize.needsUpdate = true;

  // 換船的彈出動畫
  if (shipPopT < 1) {
    shipPopT = Math.min(1, shipPopT + dt * 2.6);
    const s = 0.6 + 0.4 * (1 - Math.pow(1 - shipPopT, 3));
    const ship = activeShip === "sunny" ? shipSunny : shipMerry;
    ship.scale.setScalar(s * (ship.userData.baseScale ?? 1));
  }

  // 旗幟飄動
  for (const flag of flags) {
    const pos = flag.geometry.attributes.position;
    const base = flag.userData.base;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3];
      pos.setZ(i, Math.sin(x * 5.5 + t * 6) * 0.05 * (x + 0.5));
    }
    pos.needsUpdate = true;
  }

  // 雲飄移(以船為中心回繞,船開多遠雲都跟得上)
  for (const cloud of clouds) {
    if (!cloud.sprite.visible) continue;
    const cp = cloud.sprite.position;
    cp.x += cloud.speed * dt * 4;
    if (cp.x - px > 380) cp.x -= 760;
    if (cp.x - px < -380) cp.x += 760;
    if (cp.z - pz > 380) cp.z -= 760;
    if (cp.z - pz < -380) cp.z += 760;
  }

  // 冰山回繞
  for (const berg of icebergs) {
    if (!berg.visible) continue;
    const bp = berg.position;
    if (bp.x - px > 400) bp.x -= 800;
    if (bp.x - px < -400) bp.x += 800;
    if (bp.z - pz > 400) bp.z -= 800;
    if (bp.z - pz < -400) bp.z += 800;
  }

  const savedToneMapping = renderer.toneMapping;
  const savedExposure = renderer.toneMappingExposure;
  renderer.toneMapping = THREE.NoToneMapping;
  renderWaterReflection();
  postUniforms.uStrength.value = THREE.MathUtils.clamp(Math.abs(drive.speed) / 16, 0, 1) * 0.014;
  renderer.setRenderTarget(sailTarget);
  renderer.clear();
  renderer.render(sailScene, sailCamera);
  renderer.setRenderTarget(null);
  renderer.toneMapping = savedToneMapping;
  renderer.toneMappingExposure = 0.93;
  renderer.render(postScene, postCamera);
  renderer.toneMappingExposure = savedExposure;
}

// ---------------------------------------------------------------------------
// 啟動
// ---------------------------------------------------------------------------

window.addEventListener("resize", () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(window.ArtRuntime.pixelRatio());
  renderer.setSize(w, h);
  resizeReflectionTarget(w, h);
  resizeSailTarget(w, h);
  globeCamera.aspect = w / h;
  globeCamera.updateProjectionMatrix();
  sailCamera.aspect = w / h;
  sailCamera.updateProjectionMatrix();
});

async function init() {
  try {
    const res = await fetch("./data/land-110m.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const geojson = await res.json();
    buildGlobe(buildMapTexture(geojson));
    el.loading.classList.add("off");
    el.depart.disabled = false;
    window.ArtRuntime.startAnimation(animate);
  } catch (err) {
    console.error(err);
    const message = document.createElement("p");
    message.textContent = "無法載入世界地圖，請檢查連線後再試一次。";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "重新載入地圖";
    retry.onclick = () => {
      el.loading.textContent = "正在重新載入地圖…";
      init().then(() => { if (!el.depart.disabled) el.depart.focus(); });
    };
    el.loading.replaceChildren(message, retry);
  }
}

init();

// Multi-touch helm: each held pointer controls its own direction.
for (const button of document.querySelectorAll("[data-helm]")) {
  const key = button.dataset.helm;
  const release = () => { drive.keys.delete(key); button.classList.remove("held"); };
  button.addEventListener("pointerdown", event => {
    if (!drive.on || window.ArtRuntime.paused()) return;
    event.preventDefault(); button.setPointerCapture(event.pointerId); drive.keys.add(key); button.classList.add("held");
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) button.addEventListener(event, release);
  document.addEventListener("art:input-reset", release);
}
window.__sail = { state: () => ({ mode, driving: drive.on, speed: drive.speed, position: drive.pos.toArray(), heading: drive.heading, keys: [...drive.keys], ship: activeShip, transitioning }), enter: enterSail, back: enterGlobe };
