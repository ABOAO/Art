/* Shared lifecycle and navigation for the independent, dependency-free artworks. */
(function () {
  "use strict";
  const artworks = [
    ["Paintings", "走進名畫", "全景與光影"], ["Fish", "魚群", "信義區的流動城市"],
    ["Universe", "宇宙", "星球與遠方世界"], ["Karesansui", "枯山水", "季節、沙紋與雨聲"],
    ["Onepiece", "世界航行", "海洋與草帽一伙"], ["SplashInk", "墨流", "水面上的色彩"],
    ["SadWheels", "Sad Wheels", "股票走勢的騎乘旅程"]
  ];
  const selectorEntries = [
    ...artworks.map(([id, name, description]) => [
      id + "/", name, description, "shared/previews/thumb/" + id + ".webp"
    ]),
    ["SeanPixel/", "SeanPixel 照片碎片", "領取肖像的一片與具名證書", "SeanPixel/portrait.jpg"],
    ["Work01/", "旅行人格測驗", "找出你的旅行風格", "Work01/public/art/coastal-railway.webp"],
    ["Gym/runner.html", "體感跑酷", "用運動跳過障礙、收集金幣", "Gym/assets/runner-cover.png"],
    ["Gym/fishing.html", "平板撐釣魚", "等魚上鉤，起身收竿", "Gym/assets/fishing-cover.png"],
    ["Gym/flappy.html", "飛越水管", "深蹲或伏地挺身讓小鳥拍翅", "Gym/assets/flappy-cover.png"]
  ];
  const assetBase = new URL("../", document.currentScript.src);
  let manualPause = false, dialogOpen = false, contextLost = false, pageHidden = false;
  const paused = () => manualPause || dialogOpen || contextLost || pageHidden || document.hidden;
  let clockGeneration = 0;
  let lastPaused = paused();
  function announcePause() {
    const inactive = paused();
    if (lastPaused === inactive) return;
    lastPaused = inactive;
    clockGeneration++;
    document.dispatchEvent(new CustomEvent("art:pause", { detail: { paused: inactive } }));
  }
  function startAnimation(render) {
    let frame = null;
    function sync() {
      if (paused()) {
        if (frame !== null) cancelAnimationFrame(frame);
        frame = null;
      } else if (frame === null) {
        frame = requestAnimationFrame(draw);
      }
    }
    function draw(now) {
      frame = null;
      if (paused()) return;
      render(now);
      sync();
    }
    document.addEventListener("art:pause", sync);
    sync();
  }
  window.ArtRuntime = {
    artworks, paused, startAnimation,
    pixelRatio() { return Math.min(devicePixelRatio || 1, matchMedia("(pointer: coarse)").matches ? 1.5 : 2); },
    createClock() {
      let previous = null;
      let time = 0;
      let wasPaused = true;
      let generation = clockGeneration;
      return function tick(now = performance.now()) {
        const inactive = paused();
        const resumed = wasPaused || generation !== clockGeneration;
        const dt = previous === null || inactive || resumed ? 0 : Math.max(0, Math.min((now - previous) / 1000, 0.05));
        generation = clockGeneration;
        previous = now;
        wasPaused = inactive;
        time += dt;
        return { dt, time, active: !inactive };
      };
    },
    bindRenderer(renderer) {
      renderer.setPixelRatio(this.pixelRatio());
      const canvas = renderer.domElement;
      canvas.addEventListener("webglcontextlost", (event) => {
        event.preventDefault();
        contextLost = true;
        announcePause();
        showRecovery("繪圖暫時中斷，正在恢復…");
      });
      canvas.addEventListener("webglcontextrestored", () => {
        contextLost = false;
        document.getElementById("art-recovery")?.remove();
        announcePause();
      });
    }
  };
  function showRecovery(message) {
    if (!document.body || document.getElementById("art-recovery")) return;
    const panel = document.createElement("div");
    panel.id = "art-recovery";
    panel.setAttribute("role", "alert");
    const label = document.createElement("p");
    label.textContent = message;
    const button = document.createElement("button");
    button.textContent = "重新載入";
    button.onclick = () => location.reload();
    const home = document.createElement("a");
    home.href = assetBase.href;
    home.textContent = "回到作品集";
    panel.append(label, button, home);
    document.body.append(panel);
  }
  window.addEventListener("error", (event) => {
    if (event.target.tagName === "SCRIPT" && event.target.type === "module") {
      const message = location.protocol === "file:"
        ? "請在作品集根目錄執行 npm start，再開啟 http://127.0.0.1:8765/ 進入作品。"
        : "作品程式未能載入，請檢查連線後重試。";
      showRecovery(message);
    } else if (/webgl|shader/i.test(event.message || "")) {
      showRecovery("此裝置無法啟動 3D 畫面。");
    }
  }, true);
  document.addEventListener("visibilitychange", announcePause);
  window.addEventListener("pagehide", () => { pageHidden = true; announcePause(); });
  window.addEventListener("pageshow", () => { pageHidden = false; announcePause(); });
  window.addEventListener("blur", () => document.dispatchEvent(new CustomEvent("art:input-reset")));
  document.addEventListener("art:pause", (event) => {
    if (event.detail.paused) {
      if (document.pointerLockElement) document.exitPointerLock?.();
      document.dispatchEvent(new CustomEvent("art:input-reset"));
    }
  });
  document.addEventListener("DOMContentLoaded", () => {
    const nav = document.createElement("nav"); nav.id = "art-nav"; nav.setAttribute("aria-label", "作品導覽");
    const home = document.createElement("a"); home.href = assetBase.href; home.textContent = "ART."; home.setAttribute("aria-label", "回到作品集");
    const selector = document.createElement("button"); selector.type = "button"; selector.textContent = "作品";
    selector.setAttribute("aria-haspopup", "dialog");
    selector.setAttribute("aria-controls", "art-selector"); selector.setAttribute("aria-expanded", "false");
    const pauseButton = document.createElement("button"); pauseButton.type = "button";
    pauseButton.textContent = "暫停"; pauseButton.setAttribute("aria-pressed", "false");
    pauseButton.onclick = () => {
      manualPause = !manualPause; pauseButton.textContent = manualPause ? "繼續" : "暫停";
      pauseButton.setAttribute("aria-pressed", String(manualPause)); announcePause();
    };
    nav.append(home, selector, pauseButton); document.body.append(nav);
    const current = artworks.find(([id]) => location.href.startsWith(new URL(id + "/", assetBase).href))?.[0];
    document.body.dataset.artwork = current || "";
    const dialog = document.createElement("dialog"); dialog.id = "art-selector";
    dialog.setAttribute("aria-labelledby", "art-selector-title");
    const header = document.createElement("header");
    const title = document.createElement("h2"); title.id = "art-selector-title"; title.textContent = "切換作品";
    const close = document.createElement("button"); close.type = "button"; close.textContent = "關閉 ×";
    close.className = "art-close"; close.onclick = () => dialog.close();
    const list = document.createElement("div"); list.className = "art-links";
    function populateSelector() {
      for (const [path, name, description, image] of selectorEntries) {
        const link = document.createElement("a"); link.href = new URL(path, assetBase).href;
        const preview = document.createElement("img");
        preview.src = new URL(image, assetBase).href;
        preview.alt = ""; preview.width = 52; preview.height = 52; preview.decoding = "async";
        const copy = document.createElement("div");
        const label = document.createElement("strong"); label.textContent = name;
        const sub = document.createElement("span"); sub.textContent = description;
        if (path === current + "/") {
          link.setAttribute("aria-current", "page");
          sub.textContent = "目前作品";
        }
        copy.append(label, sub); link.append(preview, copy); list.append(link);
      }
    }
    const lobby = document.createElement("a");
    lobby.className = "art-lobby"; lobby.href = new URL("Gym/", assetBase).href; lobby.textContent = "進入體感遊戲室";
    header.append(title, close); dialog.append(header, list, lobby); document.body.append(dialog);
    selector.onclick = () => {
      if (!list.childElementCount) populateSelector();
      dialog.showModal();
      dialogOpen = true; selector.setAttribute("aria-expanded", "true"); announcePause();
    };
    dialog.addEventListener("close", () => {
      dialogOpen = false; selector.setAttribute("aria-expanded", "false"); announcePause(); selector.focus();
    });
    dialog.addEventListener("click", (event) => { if (event.target === dialog) {
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    }});
  });
})();
