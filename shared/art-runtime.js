/* Shared lifecycle and navigation for the independent, dependency-free artworks. */
(function () {
  "use strict";
  const artworks = [
    ["Paintings", "走進名畫", "全景與光影"], ["Fish", "魚群", "信義區的流動城市"],
    ["Universe", "宇宙", "星球與遠方世界"], ["Karesansui", "枯山水", "季節、沙紋與雨聲"],
    ["Onepiece", "世界航行", "海洋與草帽一伙"], ["SplashInk", "墨流", "水面上的色彩"],
    ["SadWheels", "Sad Wheels", "股票走勢的騎乘旅程"]
  ];
  const assetBase = new URL("../", document.currentScript.src);
  let manualPause = false, dialogOpen = false, contextLost = false;
  const paused = () => manualPause || dialogOpen || contextLost || document.hidden;
  function announcePause() {
    document.dispatchEvent(new CustomEvent("art:pause", { detail: { paused: paused() } }));
  }
  window.ArtRuntime = {
    artworks, paused,
    pixelRatio() { return Math.min(devicePixelRatio || 1, matchMedia("(pointer: coarse)").matches ? 1.5 : 2); },
    createClock() {
      let previous = null, time = 0, wasPaused = true;
      return function tick(now = performance.now()) {
        const inactive = paused();
        const dt = previous === null || inactive || wasPaused ? 0 : Math.max(0, Math.min((now - previous) / 1000, 0.05));
        previous = now; wasPaused = inactive; time += dt;
        return { dt, time, active: !inactive };
      };
    },
    bindRenderer(renderer) {
      renderer.setPixelRatio(this.pixelRatio());
      const canvas = renderer.domElement;
      canvas.addEventListener("webglcontextlost", (event) => {
        event.preventDefault(); contextLost = true; announcePause();
        showRecovery("繪圖暫時中斷，正在恢復…", false);
      });
      canvas.addEventListener("webglcontextrestored", () => {
        contextLost = false; document.getElementById("art-recovery")?.remove(); announcePause();
      });
    }
  };
  function showRecovery(message, reload = true) {
    if (!document.body) return;
    let panel = document.getElementById("art-recovery");
    if (panel) return;
    panel = document.createElement("div"); panel.id = "art-recovery"; panel.setAttribute("role", "alert");
    const label = document.createElement("p"); label.textContent = message; panel.append(label);
    if (reload) {
      const button = document.createElement("button"); button.textContent = "重新載入";
      button.onclick = () => location.reload(); panel.append(button);
    }
    document.body.append(panel);
  }
  window.addEventListener("error", (event) => {
    if (/webgl|context|shader/i.test(event.message || "")) showRecovery("畫面無法啟動，請重新載入作品。");
  });
  document.addEventListener("visibilitychange", announcePause);
  window.addEventListener("blur", () => document.dispatchEvent(new CustomEvent("art:input-reset")));
  document.addEventListener("art:pause", (event) => {
    if (event.detail.paused) {
      if (document.pointerLockElement) document.exitPointerLock?.();
      document.dispatchEvent(new CustomEvent("art:input-reset"));
    }
  });
  document.addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("link"); style.rel = "stylesheet";
    style.href = new URL("shared/art-runtime.css", assetBase).href; document.head.append(style);
    const nav = document.createElement("nav"); nav.id = "art-nav"; nav.setAttribute("aria-label", "作品導覽");
    const home = document.createElement("a"); home.href = assetBase.href; home.textContent = "ART"; home.title = "回到作品集";
    const selector = document.createElement("button"); selector.type = "button"; selector.textContent = "作品";
    selector.setAttribute("aria-haspopup", "dialog");
    const pauseButton = document.createElement("button"); pauseButton.type = "button";
    pauseButton.textContent = "暫停"; pauseButton.setAttribute("aria-pressed", "false");
    pauseButton.onclick = () => {
      manualPause = !manualPause; pauseButton.textContent = manualPause ? "繼續" : "暫停";
      pauseButton.setAttribute("aria-pressed", String(manualPause)); announcePause();
    };
    nav.append(home, selector, pauseButton); document.body.append(nav);
    document.body.dataset.artwork = location.pathname.split("/").filter(Boolean).find(part => artworks.some(([id]) => id === part)) || "";
    const dialog = document.createElement("dialog"); dialog.id = "art-selector";
    dialog.setAttribute("aria-labelledby", "art-selector-title");
    const title = document.createElement("h2"); title.id = "art-selector-title"; title.textContent = "選一個世界";
    const close = document.createElement("button"); close.type = "button"; close.textContent = "關閉 ×";
    close.className = "art-close"; close.onclick = () => dialog.close();
    const list = document.createElement("div"); list.className = "art-links";
    for (const [id, name, description] of artworks) {
      const link = document.createElement("a"); link.href = new URL(id + "/", assetBase).href;
      const label = document.createElement("strong"); label.textContent = name;
      const sub = document.createElement("span"); sub.textContent = description;
      if (document.body.dataset.artwork === id) link.setAttribute("aria-current", "page");
      link.append(label, sub); list.append(link);
    }
    dialog.append(title, close, list); document.body.append(dialog);
    selector.onclick = () => { dialogOpen = true; announcePause(); dialog.showModal(); };
    dialog.addEventListener("close", () => { dialogOpen = false; announcePause(); selector.focus(); });
    dialog.addEventListener("click", (event) => { if (event.target === dialog) {
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    }});
  });
})();
