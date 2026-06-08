// ===== The Starry Night — WebGL engine =====
(function () {
  "use strict";

  const canvas = document.getElementById("scene");
  const gl = canvas.getContext("webgl2", {
    antialias: true,
    powerPreference: "high-performance",
    preserveDrawingBuffer: true,
  });

  // ---- shared, tweakable state (read by render loop, written by controls.js) ----
  const state = (window.STARRY_STATE = {
    flowSpeed: 0.35,
    swirlScale: 1.7,
    impasto: 0.7, // slider 1..10 mapped → 0.1..1.0 (default answer = 7)
    starDensity: 0.5,
    warmth: 0.15,
    fujiSize: 1.0,
    mouseForce: 0.7,
    brush: 0.85,
    paused: false,
  });

  // ---- image mountain + cloud overlay ----
  const mountainImage = document.getElementById("mountainImage");
  const cloudLayer = document.getElementById("cloudLayer");
  let imageMountainReady = false;
  let lastMountainSize = -1;

  function syncMountainOverlay() {
    if (!mountainImage || !imageMountainReady) return;
    const size = Math.max(0, state.fujiSize);
    if (Math.abs(size - lastMountainSize) < 0.001) return;
    lastMountainSize = size;

    document.documentElement.style.setProperty("--mountain-scale", size.toFixed(3));
    document.documentElement.style.setProperty("--mountain-opacity", size < 0.02 ? "0" : "0.96");
    document.documentElement.style.setProperty("--cloud-opacity", size < 0.02 ? "0" : "0.86");
    mountainImage.classList.toggle("is-hidden", size < 0.02);
    if (cloudLayer) cloudLayer.classList.toggle("is-hidden", size < 0.02);
  }

  if (mountainImage) {
    const enableImageMountain = () => {
      imageMountainReady = true;
      mountainImage.classList.add("is-loaded");
      if (cloudLayer) cloudLayer.classList.add("is-loaded");
      syncMountainOverlay();
    };

    if (mountainImage.complete && mountainImage.naturalWidth > 0) {
      enableImageMountain();
    } else {
      mountainImage.addEventListener("load", enableImageMountain, { once: true });
      mountainImage.addEventListener(
        "error",
        () => {
          imageMountainReady = false;
          mountainImage.classList.remove("is-loaded");
          if (cloudLayer) cloudLayer.classList.remove("is-loaded");
          console.warn("The image mountain was not found at assets/mountain.png; using shader fallback.");
        },
        { once: true }
      );
    }
  }

  if (!gl) {
    const fallback = document.createElement("div");
    fallback.id = "webglFallback";
    fallback.textContent = "此瀏覽器不支援 WebGL2，星空動畫無法啟動。";
    document.body.appendChild(fallback);
    return;
  }

  // ---- compile ----
  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(s));
      throw new Error("shader compile error");
    }
    return s;
  }

  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, window.STARRY_VERT));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, window.STARRY_FRAG));
  gl.bindAttribLocation(prog, 0, "aPos");
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(prog));
    throw new Error("program link error");
  }
  gl.useProgram(prog);

  // fullscreen triangle
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  // ---- uniforms ----
  const U = {};
  [
    "uRes", "uTime", "uMouse", "uMouseActive",
    "uFlowSpeed", "uSwirlScale", "uImpasto", "uStarDensity",
    "uWarmth", "uFujiSize", "uMouseForce", "uBrush",
  ].forEach((name) => (U[name] = gl.getUniformLocation(prog, name)));

  // ---- resize ----
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(window.innerWidth * dpr);
    const h = Math.floor(window.innerHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }
  window.addEventListener("resize", resize);
  resize();

  // ---- mouse / touch ----
  const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, active: 0, tActive: 0 };
  function setPointer(clientX, clientY) {
    mouse.tx = clientX / window.innerWidth;
    mouse.ty = 1.0 - clientY / window.innerHeight;
    mouse.tActive = 1;
  }
  window.addEventListener("pointermove", (e) => {
    if (e.target.closest && e.target.closest("#panel")) return;
    setPointer(e.clientX, e.clientY);
  });
  window.addEventListener("pointerdown", (e) => {
    if (e.target.closest && e.target.closest("#panel")) return;
    setPointer(e.clientX, e.clientY);
  });
  window.addEventListener("pointerleave", () => (mouse.tActive = 0));

  // ---- render loop ----
  let t0 = performance.now();
  let clock = 0;
  window.__frames = 0;

  function frame(now) {
    try {
    const dt = Math.min((now - t0) / 1000, 0.05);
    t0 = now;
    if (!state.paused) clock += dt;
    window.__frames++;

    // ease pointer + activity
    mouse.x += (mouse.tx - mouse.x) * Math.min(dt * 6, 1);
    mouse.y += (mouse.ty - mouse.y) * Math.min(dt * 6, 1);
    mouse.active += (mouse.tActive - mouse.active) * Math.min(dt * 3, 1);

    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uTime, clock);
    gl.uniform2f(U.uMouse, mouse.x, mouse.y);
    gl.uniform1f(U.uMouseActive, mouse.active);

    gl.uniform1f(U.uFlowSpeed, state.flowSpeed);
    gl.uniform1f(U.uSwirlScale, state.swirlScale);
    gl.uniform1f(U.uImpasto, state.impasto);
    gl.uniform1f(U.uStarDensity, state.starDensity);
    gl.uniform1f(U.uWarmth, state.warmth);
    syncMountainOverlay();
    gl.uniform1f(U.uFujiSize, imageMountainReady ? 0.0 : state.fujiSize);
    gl.uniform1f(U.uMouseForce, state.mouseForce);
    gl.uniform1f(U.uBrush, state.brush);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    } catch (err) {
      window.__frameErr = String((err && err.stack) || err);
      console.error("frame error", err);
    }
  }

  // expose a manual pump (used for offline verification)
  window.__pump = function (n) {
    n = n || 1;
    for (let i = 0; i < n; i++) frame(performance.now() + i * 16.7);
  };

  // Primary driver: requestAnimationFrame (smooth, vsync-synced, foreground tabs).
  let rafAlive = false;
  function rafLoop(now) {
    rafAlive = true;
    frame(now);
    requestAnimationFrame(rafLoop);
  }
  requestAnimationFrame(rafLoop);

  // Safety net: if rAF never starts (suspended/throttled environments),
  // fall back to a timer so the scene still animates.
  setTimeout(function () {
    if (!rafAlive) {
      setInterval(function () {
        if (!rafAlive) frame(performance.now());
      }, 1000 / 60);
    }
  }, 300);
})();
