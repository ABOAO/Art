// ===== The Starry Night — living 3D diorama =====
// Van Gogh's actual painting (assets/starrynight.jpg) is brought to life:
//   • DEPTH LAYERS — an authored depth map pushes the cypress forward, the
//     village/hills to mid, and the swirling sky far back, so a gently drifting
//     camera reveals real parallax (a diorama, not a flat picture).
//   • LIVING SKY — the sky's brushstrokes flow along their own curves (a flow-map
//     advection following Van Gogh's strokes); the stars and moon twinkle.
//   • IMPASTO — the painting's luminance also raises the thick paint as fine 3D
//     relief, raked by an adjustable light.
// Head-on it still reads as the painting; it then slowly comes alive on its own,
// and you can drag to look around. No external tools / no pixel read-back, so it
// works offline and opening the file directly.
(function () {
  "use strict";

  var IMG_W = 1920;
  var IMG_H = 1520;
  var ASPECT = IMG_W / IMG_H; // 1.263 : 1

  var canvas = document.getElementById("scene");

  if (!window.THREE) {
    showFallback("無法載入 Three.js（lib/three.min.js）。");
    return;
  }

  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: "high-performance" });
  } catch (e) {
    showFallback("此瀏覽器不支援 WebGL,立體星夜無法啟動。");
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x05070f, 1);
  renderer.outputEncoding = THREE.LinearEncoding; // pass the sRGB JPEG through untouched

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

  // ---- shared, slider-driven state ----
  var state = (window.STARRY_STATE = {
    flow: 0.45,    // 0..1  sky brushstroke flow speed
    depth: 0.6,    // 0..1  scene depth / parallax between layers
    impasto: 0.5,  // 0..1  thick-paint relief (geometry + lighting)
    twinkle: 0.5,  // 0..1  star / moon shimmer
    lightAz: 138,  // degrees, raking-light azimuth
    lightEl: 42,   // degrees, light elevation
    paused: false,
  });

  // ---- authored maps (drawn with canvas paths — no painting pixel read-back) ----
  function makeCanvas() {
    var c = document.createElement("canvas");
    c.width = 512;
    c.height = Math.round(512 / ASPECT); // 405
    return c;
  }
  // canvas y is top-down; the painting's cypress/horizon are placed to match.
  function depthTexture() {
    var c = makeCanvas(), x = c.getContext("2d"), W = c.width, H = c.height;
    // vertical gradient: top = far (dark), bottom = near (light)
    var g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0.0, "#1f1f1f");
    g.addColorStop(0.55, "#3c3c3c");
    g.addColorStop(0.78, "#6a6a6a");
    g.addColorStop(1.0, "#808080");
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
    // right-side hills sit a touch nearer than the sky
    x.filter = "blur(14px)";
    x.fillStyle = "rgba(150,150,150,0.55)";
    x.beginPath();
    x.moveTo(W, H * 0.58);
    x.quadraticCurveTo(W * 0.74, H * 0.6, W * 0.6, H * 0.72);
    x.lineTo(W, H * 0.72);
    x.closePath();
    x.fill();
    // cypress — nearest layer, a tall flame on the left
    x.filter = "blur(10px)";
    x.fillStyle = "#f2f2f2";
    cypressPath(x, W, H);
    x.fill();
    x.filter = "none";
    var t = new THREE.CanvasTexture(c);
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    return t;
  }
  function skyTexture() {
    var c = makeCanvas(), x = c.getContext("2d"), W = c.width, H = c.height;
    // start all-sky (white), then carve out the foreground
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, W, H);
    x.filter = "blur(9px)";
    x.fillStyle = "#000000";
    // foreground below the horizon (village dips low, right hills rise)
    x.beginPath();
    x.moveTo(0, H * 0.70);
    x.quadraticCurveTo(W * 0.30, H * 0.74, W * 0.48, H * 0.80);
    x.quadraticCurveTo(W * 0.58, H * 0.70, W * 0.66, H * 0.60);
    x.quadraticCurveTo(W * 0.84, H * 0.54, W, H * 0.56);
    x.lineTo(W, H);
    x.lineTo(0, H);
    x.closePath();
    x.fill();
    // the cypress does not flow
    x.filter = "blur(7px)";
    cypressPath(x, W, H);
    x.fill();
    x.filter = "none";
    var t = new THREE.CanvasTexture(c);
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    return t;
  }
  function cypressPath(x, W, H) {
    x.beginPath();
    x.moveTo(W * 0.20, H * 1.02);
    x.bezierCurveTo(W * 0.16, H * 0.66, W * 0.265, H * 0.34, W * 0.275, H * 0.04);
    x.bezierCurveTo(W * 0.30, H * 0.34, W * 0.40, H * 0.62, W * 0.39, H * 1.02);
    x.closePath();
  }

  // ---- relief + flow shader ----
  var uniforms = {
    uMap: { value: null },
    uDepth: { value: depthTexture() },
    uSky: { value: skyTexture() },
    uTexel: { value: new THREE.Vector2(1 / IMG_W, 1 / IMG_H) },
    uTime: { value: 0 },
    uFlow: { value: 0 },
    uFlowAmp: { value: 0.0065 },
    uParallax: { value: 0 },
    uImpasto: { value: 0 },
    uRelief: { value: 0 },
    uGloss: { value: 0.16 },
    uTwinkle: { value: 0 },
    uLight: { value: new THREE.Vector3(0, 0, 1) },
    uAmbient: { value: 0.55 },
    uDiffuse: { value: 0.7 },
  };

  var vertexShader = [
    "precision highp float;",
    "uniform sampler2D uMap;",
    "uniform sampler2D uDepth;",
    "uniform float uParallax;",
    "uniform float uImpasto;",
    "varying vec2 vUv;",
    "varying vec3 vWPos;",
    "void main(){",
    "  vUv = uv;",
    "  float d = texture2D(uDepth, uv).r;", // 0 far sky .. 1 near cypress
    "  vec3 c = texture2D(uMap, uv).rgb;",
    "  float L = dot(c, vec3(0.299, 0.587, 0.114));",
    "  float zMacro = d * uParallax;", // layer separation → parallax
    "  float zMicro = (L - 0.32) * uImpasto;", // impasto relief
    "  vec3 p = position + vec3(0.0, 0.0, 1.0) * (zMacro + zMicro);",
    "  vec4 wp = modelMatrix * vec4(p, 1.0);",
    "  vWPos = wp.xyz;",
    "  gl_Position = projectionMatrix * viewMatrix * wp;",
    "}",
  ].join("\n");

  var fragmentShader = [
    "precision highp float;",
    "uniform sampler2D uMap;",
    "uniform sampler2D uSky;",
    "uniform vec2 uTexel;",
    "uniform float uTime, uFlow, uFlowAmp, uRelief, uGloss, uTwinkle;",
    "uniform vec3 uLight;",
    "uniform float uAmbient, uDiffuse;",
    "varying vec2 vUv;",
    "varying vec3 vWPos;",
    "float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }",
    "void main(){",
    "  float sky = texture2D(uSky, vUv).r;",
    // brushstroke direction = perpendicular to the luminance gradient
    "  float a1 = lum(texture2D(uMap, vUv + vec2(uTexel.x, 0.0)).rgb);",
    "  float a2 = lum(texture2D(uMap, vUv - vec2(uTexel.x, 0.0)).rgb);",
    "  float a3 = lum(texture2D(uMap, vUv + vec2(0.0, uTexel.y)).rgb);",
    "  float a4 = lum(texture2D(uMap, vUv - vec2(0.0, uTexel.y)).rgb);",
    "  vec2 grad = vec2(a1 - a2, a3 - a4);",
    "  vec2 dir = normalize(vec2(-grad.y, grad.x) + 1e-5);",
    // flow-map advection: two phase-shifted samples blended → endless flow, no smear
    "  float amp = uFlowAmp * sky;",
    "  float phase = fract(uTime * uFlow);",
    "  vec2 uvA = vUv - dir * amp * phase;",
    "  vec2 uvB = vUv - dir * amp * fract(phase + 0.5);",
    "  float wB = abs(phase - 0.5) * 2.0;",
    "  vec3 flowed = mix(texture2D(uMap, uvA).rgb, texture2D(uMap, uvB).rgb, wB);",
    "  vec3 albedo = mix(texture2D(uMap, vUv).rgb, flowed, sky);",
    // impasto normal, sampled at the flowed position in the sky so relief flows too
    "  vec2 sUv = mix(vUv, uvB, sky);",
    "  float n1 = lum(texture2D(uMap, sUv + vec2(uTexel.x, 0.0)).rgb);",
    "  float n2 = lum(texture2D(uMap, sUv - vec2(uTexel.x, 0.0)).rgb);",
    "  float n3 = lum(texture2D(uMap, sUv + vec2(0.0, uTexel.y)).rgb);",
    "  float n4 = lum(texture2D(uMap, sUv - vec2(0.0, uTexel.y)).rgb);",
    "  vec3 N = normalize(vec3(-(n1 - n2) * uRelief, -(n3 - n4) * uRelief, 1.0));",
    "  vec3 Ld = normalize(uLight);",
    "  float diff = max(dot(N, Ld), 0.0);",
    "  float flatv = uAmbient + uDiffuse * max(Ld.z, 0.0);",
    "  float light = (uAmbient + uDiffuse * diff) / max(flatv, 0.001);",
    "  vec3 V = normalize(cameraPosition - vWPos);",
    "  vec3 H = normalize(Ld + V);",
    "  float spec = pow(max(dot(N, H), 0.0), 28.0) * uGloss;",
    "  vec3 col = albedo * light + spec * vec3(1.0, 0.97, 0.86);",
    // twinkle: bright spots in the sky shimmer (stars + moon)
    "  float br = lum(albedo);",
    "  float starm = smoothstep(0.60, 0.85, br) * sky;",
    "  float tw = 0.5 + 0.5 * sin(uTime * 2.1 + vUv.x * 57.0 + vUv.y * 38.0);",
    "  col += starm * uTwinkle * (0.35 + 0.65 * tw) * vec3(1.0, 0.92, 0.58);",
    "  gl_FragColor = vec4(col, 1.0);",
    "}",
  ].join("\n");

  var material = new THREE.ShaderMaterial({
    uniforms: uniforms,
    vertexShader: vertexShader,
    fragmentShader: fragmentShader,
    side: THREE.FrontSide,
  });

  var PLANE_H = 2.0;
  var PLANE_W = PLANE_H * ASPECT;
  var geometry = new THREE.PlaneGeometry(PLANE_W, PLANE_H, 512, 405);
  var mesh = new THREE.Mesh(geometry, material);
  scene.add(mesh);

  // ---- load the painting ----
  new THREE.TextureLoader().load(
    "assets/starrynight.jpg",
    function (tex) {
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy() || 1;
      uniforms.uMap.value = tex;
      applyState();
      resetView();
    },
    undefined,
    function () {
      showFallback("找不到畫作 assets/starrynight.jpg。");
    }
  );

  // ---- camera state: a small custom orbit + gentle idle drift ----
  var FIT_DIST = 4;
  var view = { az: 0, el: 0, dist: 4, caz: 0, cel: 0, cdist: 4 };
  var AZ_MAX = 0.62, EL_MIN = -0.34, EL_MAX = 0.46;
  var lastInteract = -1e9;
  var dragging = false, lastX = 0, lastY = 0;

  function clamp(v, lo, hi) { return Math.min(Math.max(v, lo), hi); }

  function fitCamera() {
    var aspect = window.innerWidth / window.innerHeight;
    if (!isFinite(aspect) || aspect <= 0) aspect = 1; // guard 0/NaN viewport during load
    camera.aspect = aspect;
    var halfFov = (camera.fov * Math.PI) / 360;
    var fitH = (PLANE_H / 2) / Math.tan(halfFov);
    var fitW = (PLANE_W / 2) / (Math.tan(halfFov) * aspect);
    FIT_DIST = Math.max(fitH, fitW) * 1.08;
    camera.updateProjectionMatrix();
  }

  function resetView() {
    fitCamera();
    view.az = view.el = 0;
    view.dist = view.cdist = FIT_DIST;
    view.caz = 0; view.cel = 0;
    lastInteract = performance.now(); // hold dead-on briefly, then come alive
  }

  function placeCamera() {
    var ce = Math.cos(view.cel);
    camera.position.set(
      view.cdist * ce * Math.sin(view.caz),
      view.cdist * Math.sin(view.cel),
      view.cdist * ce * Math.cos(view.caz)
    );
    camera.lookAt(0, 0, 0);
  }

  // pointer drag to look around
  canvas.addEventListener("pointerdown", function (e) {
    if (e.target.closest && e.target.closest("#panel")) return;
    dragging = true; lastX = e.clientX; lastY = e.clientY;
    lastInteract = performance.now();
    if (canvas.setPointerCapture) try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  });
  window.addEventListener("pointermove", function (e) {
    if (!dragging) return;
    view.az = clamp(view.az - (e.clientX - lastX) * 0.0028, -AZ_MAX, AZ_MAX);
    view.el = clamp(view.el + (e.clientY - lastY) * 0.0028, EL_MIN, EL_MAX);
    lastX = e.clientX; lastY = e.clientY;
    lastInteract = performance.now();
  });
  window.addEventListener("pointerup", function () { dragging = false; });
  canvas.addEventListener("wheel", function (e) {
    e.preventDefault();
    view.dist = clamp(view.dist * (1 + e.deltaY * 0.0009), FIT_DIST * 0.5, FIT_DIST * 1.55);
    lastInteract = performance.now();
  }, { passive: false });

  // ---- light from azimuth / elevation ----
  function updateLight() {
    var az = (state.lightAz * Math.PI) / 180, el = (state.lightEl * Math.PI) / 180;
    var ce = Math.cos(el);
    uniforms.uLight.value.set(ce * Math.cos(az), ce * Math.sin(az), Math.sin(el));
  }
  function applyState() {
    uniforms.uFlow.value = state.flow * 0.13;
    uniforms.uParallax.value = state.depth * 0.95; // layer separation in world units
    uniforms.uImpasto.value = state.impasto * 0.12;
    uniforms.uRelief.value = 3.5 + state.impasto * 11.0;
    uniforms.uTwinkle.value = state.twinkle * 0.5;
    updateLight();
  }

  // ---- continuous animation loop ----
  var clock = 0, t0 = performance.now();
  function animate(now) {
    var dt = Math.min((now - t0) / 1000, 0.05);
    t0 = now;
    if (!state.paused) clock += dt;
    uniforms.uTime.value = clock;

    // idle auto-drift reveals the parallax between layers
    var idle = now - lastInteract > 1500 && !dragging && !state.paused;
    var driftAz = idle ? 0.075 * Math.sin(clock * 0.16) : 0;
    var driftEl = idle ? 0.038 * Math.sin(clock * 0.115) + 0.02 : 0;
    var k = Math.min(dt * 2.4, 1);
    view.caz += (view.az + driftAz - view.caz) * k;
    view.cel += (view.el + driftEl - view.cel) * k;
    view.cdist += (view.dist - view.cdist) * k;
    placeCamera();

    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }

  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    var ratio = view.dist / FIT_DIST;
    if (!isFinite(ratio) || ratio <= 0) ratio = 1;
    fitCamera();
    view.dist = clamp(FIT_DIST * ratio, FIT_DIST * 0.5, FIT_DIST * 1.55);
  }
  window.addEventListener("resize", resize);

  window.STARRY_APPLY = applyState;
  window.STARRY_RESET = resetView;
  window.STARRY_PAUSE = function (p) { state.paused = p; if (!p) t0 = performance.now(); };

  function showFallback(msg) {
    var f = document.getElementById("webglFallback");
    if (!f) { f = document.createElement("div"); f.id = "webglFallback"; document.body.appendChild(f); }
    f.textContent = msg;
  }

  renderer.setSize(window.innerWidth, window.innerHeight, false);
  applyState();
  resetView();
  requestAnimationFrame(animate);
})();
