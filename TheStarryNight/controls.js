// ===== The Starry Night — control panel (living 3D diorama) =====
(function () {
  "use strict";
  var S = window.STARRY_STATE;
  if (!S) return;

  var sliders = [
    { key: "flow",    label: "天空流動",   min: 0,  max: 1,   step: 0.01, fmt: pct },
    { key: "depth",   label: "景深層次",   min: 0,  max: 1,   step: 0.01, fmt: pct },
    { key: "impasto", label: "厚塗立體",   min: 0,  max: 1,   step: 0.01, fmt: pct },
    { key: "twinkle", label: "星光閃爍",   min: 0,  max: 1,   step: 0.01, fmt: pct },
    { key: "lightAz", label: "光線方位",   min: 0,  max: 360, step: 1,    fmt: deg },
    { key: "lightEl", label: "光線高度",   min: 8,  max: 86,  step: 1,    fmt: deg },
  ];

  function pct(v) { return Math.round(v * 100) + "%"; }
  function deg(v) { return Math.round(v) + "°"; }

  var body = document.getElementById("panelBody");

  sliders.forEach(function (cfg) {
    var row = document.createElement("div");
    row.className = "ctl-row";

    var head = document.createElement("div");
    head.className = "ctl-head";
    var label = document.createElement("span");
    label.className = "ctl-label";
    label.textContent = cfg.label;
    var val = document.createElement("span");
    val.className = "ctl-val";
    val.textContent = cfg.fmt(S[cfg.key]);
    head.appendChild(label);
    head.appendChild(val);

    var input = document.createElement("input");
    input.type = "range";
    input.min = cfg.min;
    input.max = cfg.max;
    input.step = cfg.step;
    input.value = S[cfg.key];
    input.addEventListener("input", function () {
      var v = parseFloat(input.value);
      S[cfg.key] = v;
      val.textContent = cfg.fmt(v);
      if (window.STARRY_APPLY) window.STARRY_APPLY();
    });

    row.appendChild(head);
    row.appendChild(input);
    body.appendChild(row);
  });

  // pause / resume the living motion
  var pauseBtn = document.getElementById("pauseBtn");
  if (pauseBtn) {
    pauseBtn.addEventListener("click", function () {
      S.paused = !S.paused;
      if (window.STARRY_PAUSE) window.STARRY_PAUSE(S.paused);
      pauseBtn.textContent = S.paused ? "▶ 繼續" : "⏸ 暫停";
      pauseBtn.classList.toggle("is-paused", S.paused);
    });
  }

  // reset to the dead-on, painting-accurate view
  var resetBtn = document.getElementById("resetBtn");
  if (resetBtn) {
    resetBtn.addEventListener("click", function () {
      if (window.STARRY_RESET) window.STARRY_RESET();
    });
  }

  // collapse / expand the panel
  var panel = document.getElementById("panel");
  var toggle = document.getElementById("panelToggle");
  if (toggle && panel) {
    toggle.addEventListener("click", function () {
      panel.classList.toggle("is-collapsed");
    });
  }
})();
