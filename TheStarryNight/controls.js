// ===== The Starry Night — control panel =====
(function () {
  "use strict";
  const S = window.STARRY_STATE;

  const sliders = [
    { key: "flowSpeed",   label: "流動速度",   min: 0,    max: 1.2, step: 0.01, fmt: (v) => v.toFixed(2) },
    { key: "swirlScale",  label: "漩渦尺度",   min: 0.8,  max: 4.5, step: 0.05, fmt: (v) => v.toFixed(2) },
    { key: "impasto",     label: "厚塗立體感", min: 0.1,  max: 1.0, step: 0.01, fmt: (v) => Math.round(v * 10) + " / 10" },
    { key: "brush",       label: "筆觸強度",   min: 0,    max: 1.4, step: 0.01, fmt: (v) => v.toFixed(2) },
    { key: "starDensity", label: "星星密度",   min: 0,    max: 1.0, step: 0.01, fmt: (v) => Math.round(v * 100) + "%" },
    { key: "warmth",      label: "色調暖度",   min: 0,    max: 1.0, step: 0.01, fmt: (v) => Math.round(v * 100) + "%" },
    { key: "mouseForce",  label: "滑鼠擾動力", min: 0,    max: 1.5, step: 0.01, fmt: (v) => v.toFixed(2) },
    { key: "fujiSize",    label: "山與雲大小", min: 0,    max: 1.4, step: 0.01, fmt: (v) => (v < 0.02 ? "隱藏" : v.toFixed(2)) },
  ];

  const panel = document.getElementById("panel");
  const body = document.getElementById("panelBody");

  sliders.forEach((cfg) => {
    const row = document.createElement("div");
    row.className = "ctl-row";

    const head = document.createElement("div");
    head.className = "ctl-head";
    const label = document.createElement("span");
    label.className = "ctl-label";
    label.textContent = cfg.label;
    const val = document.createElement("span");
    val.className = "ctl-val";
    val.textContent = cfg.fmt(S[cfg.key]);
    head.appendChild(label);
    head.appendChild(val);

    const input = document.createElement("input");
    input.type = "range";
    input.min = cfg.min;
    input.max = cfg.max;
    input.step = cfg.step;
    input.value = S[cfg.key];
    input.addEventListener("input", () => {
      const v = parseFloat(input.value);
      S[cfg.key] = v;
      val.textContent = cfg.fmt(v);
    });

    row.appendChild(head);
    row.appendChild(input);
    body.appendChild(row);
  });

  // pause / play
  const pauseBtn = document.getElementById("pauseBtn");
  pauseBtn.addEventListener("click", () => {
    S.paused = !S.paused;
    pauseBtn.textContent = S.paused ? "▶ 繼續流動" : "⏸ 暫停";
    pauseBtn.classList.toggle("is-paused", S.paused);
  });

  // collapse
  const toggle = document.getElementById("panelToggle");
  toggle.addEventListener("click", () => {
    panel.classList.toggle("is-collapsed");
  });
})();
