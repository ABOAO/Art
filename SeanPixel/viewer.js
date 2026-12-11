(() => {
  "use strict";

  function clamp(value, low, high) {
    return Math.max(low, Math.min(high, value));
  }

  function create({ stage, image, onZoom, onFlight }) {
    const grains = window.SeanGrains;
    const { width, height } = grains;
    if (image.naturalWidth !== width || image.naturalHeight !== height) throw new Error("Unexpected portrait size");
    const frame = stage.querySelector("#image-frame");
    const marker = frame.querySelector("#marker");
    const markerLabel = marker.querySelector("#marker-label");
    // The visible image stays at source resolution. Use a separate, unscaled
    // copy only for the color readout at the center of each photograph fragment.
    const source = document.createElement("canvas");
    source.width = width;
    source.height = height;
    const context = source.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    image.style.pointerEvents = "none";
    image.draggable = false;

    stage.style.touchAction = "none";
    stage.style.userSelect = "none";
    if (!stage.hasAttribute("tabindex")) stage.tabIndex = 0;
    frame.style.position = "absolute";
    marker.hidden = true;
    marker.style.position = "absolute";
    marker.style.pointerEvents = "none";

    let viewportWidth = 0;
    let viewportHeight = 0;
    let baseScale = 1;
    let fitScale = 1;
    let scale = 1;
    let left = 0;
    let top = 0;
    let selectedX;
    let selectedY;
    let lastZoom = 0;
    const maxScale = 8;
    const coverCenterY = height * 0.333;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let flightActive = false;
    let introTimer = 0;
    let animation = 0;

    function paint() {
      const displayWidth = width * scale;
      const displayHeight = height * scale;
      left = displayWidth <= viewportWidth ? (viewportWidth - displayWidth) / 2 : clamp(left, viewportWidth / 2 - displayWidth, viewportWidth / 2);
      top = displayHeight <= viewportHeight ? (viewportHeight - displayHeight) / 2 : clamp(top, viewportHeight / 2 - displayHeight, viewportHeight / 2);
      Object.assign(frame.style, {
        width: displayWidth + "px",
        height: displayHeight + "px",
        left: left + "px",
        top: top + "px"
      });
      if (selectedX !== undefined) {
        const cell = grains.cellAt(selectedX, selectedY);
        marker.hidden = false;
        marker.style.left = (cell.left + cell.width / 2) * scale + "px";
        marker.style.top = (cell.top + cell.height / 2) * scale + "px";
        marker.style.width = cell.width * scale + "px";
        marker.style.height = cell.height * scale + "px";
        if (markerLabel) {
          const nearRight = left + cell.left * scale > viewportWidth - 115;
          const nearBottom = top + (cell.top + cell.height) * scale > viewportHeight - 60;
          markerLabel.style.left = nearRight ? "auto" : "-4px";
          markerLabel.style.right = nearRight ? "-4px" : "auto";
          markerLabel.style.top = nearBottom ? "auto" : "calc(100% + 4px)";
          markerLabel.style.bottom = nearBottom ? "calc(100% + 4px)" : "auto";
        }
      }
      const percentage = Math.round(scale / baseScale * 100);
      if (percentage !== lastZoom) {
        lastZoom = percentage;
        onZoom?.(percentage);
      }
    }

    function centerAt(x, y) {
      left = viewportWidth / 2 - x * scale;
      top = viewportHeight / 2 - y * scale;
    }

    function fragmentScale(cell) {
      const targetSize = Math.min(216, viewportWidth * 0.42, viewportHeight * 0.42);
      return clamp(targetSize / Math.max(cell.width, cell.height), fitScale, maxScale);
    }

    function isVisible(x, y) {
      const screenX = left + (x + 0.5) * scale;
      const screenY = top + (y + 0.5) * scale;
      return screenX >= 0 && screenX < viewportWidth && screenY >= 0 && screenY < viewportHeight;
    }

    function resize() {
      const nextWidth = stage.clientWidth;
      const nextHeight = stage.clientHeight;
      if (!nextWidth || !nextHeight || (viewportWidth === nextWidth && viewportHeight === nextHeight)) return;
      const initial = !viewportWidth;
      const finishFlight = flightActive;
      cancelFlight();
      const centerX = initial ? width / 2 : (viewportWidth / 2 - left) / scale;
      const centerY = initial ? coverCenterY : (viewportHeight / 2 - top) / scale;
      const selectedWasVisible = selectedX !== undefined && isVisible(selectedX, selectedY);
      const zoomRatio = scale / baseScale;
      viewportWidth = nextWidth;
      viewportHeight = nextHeight;
      baseScale = Math.max(nextWidth / width, nextHeight / height);
      fitScale = Math.min(nextWidth / width, nextHeight / height);
      scale = clamp(baseScale * zoomRatio, Math.min(baseScale, fitScale), maxScale);
      centerAt(centerX, centerY);
      if (selectedWasVisible && !isVisible(selectedX, selectedY)) centerAt(selectedX + 0.5, selectedY + 0.5);
      if (finishFlight) {
        const cell = grains.cellAt(selectedX, selectedY);
        scale = fragmentScale(cell);
        centerAt(cell.left + cell.width / 2, cell.top + cell.height / 2);
      }
      paint();
    }

    function mark(x, y) {
      selectedX = clamp(Math.floor(x), 0, width - 1);
      selectedY = clamp(Math.floor(y), 0, height - 1);
      if (markerLabel) {
        const id = String(selectedY * width + selectedX + 1).padStart(6, "0");
        markerLabel.textContent = "#" + id + "\nX " + selectedX + "  Y " + selectedY + "\n" + sample(selectedX, selectedY);
        markerLabel.style.whiteSpace = "pre";
      }
    }

    function locate(x, y) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      cancelFlight();
      mark(x, y);
      if (!isVisible(selectedX, selectedY)) centerAt(selectedX + 0.5, selectedY + 0.5);
      paint();
    }

    function setScaleAt(nextScale, from, to = from) {
      const anchorX = (from.x - left) / scale;
      const anchorY = (from.y - top) / scale;
      scale = clamp(nextScale, Math.min(fitScale, baseScale), maxScale);
      left = to.x - anchorX * scale;
      top = to.y - anchorY * scale;
      paint();
    }

    function setFlight(active) {
      if (flightActive === active) return;
      flightActive = active;
      stage.setAttribute("aria-busy", String(active));
      onFlight?.(active);
    }

    function cancelFlight() {
      clearTimeout(introTimer);
      cancelAnimationFrame(animation);
      introTimer = 0;
      animation = 0;
      setFlight(false);
    }

    // Spring progression in image space. Logarithmic zoom covers equal ratios in equal time.
    function spring(elapsed, duration, stiffness) {
      const t = clamp(elapsed / duration, 0, 1);
      return Math.expm1(-stiffness * t) / Math.expm1(-stiffness);
    }

    function moveTo(targetScale, targetX, targetY, slow = false, anchorZoom = false) {
      cancelAnimationFrame(animation);
      const startScale = scale;
      const startX = (viewportWidth / 2 - left) / scale;
      const startY = (viewportHeight / 2 - top) / scale;
      const duration = slow ? 6000 : 1200;
      const stiffness = slow ? 1.8 : 6.5;
      const start = performance.now();

      function step(now) {
        const elapsed = now - start;
        if (reducedMotion.matches || elapsed >= duration) {
          scale = targetScale;
          centerAt(targetX, targetY);
          paint();
          animation = 0;
          setFlight(false);
          return;
        }
        const zoom = spring(elapsed, duration, stiffness);
        scale = startScale * Math.pow(targetScale / startScale, zoom);
        // An anchored click keeps the same image coordinate under the pointer throughout the zoom.
        const pan = anchorZoom ? (1 / startScale - 1 / scale) / (1 / startScale - 1 / targetScale)
          : spring(elapsed, 1200, 6.5);
        centerAt(startX + (targetX - startX) * pan, startY + (targetY - startY) * pan);
        paint();
        animation = requestAnimationFrame(step);
      }
      step(start);
    }

    function reset() {
      cancelFlight();
      resize();
      pointers.clear();
      selectedX = selectedY = undefined;
      marker.hidden = true;
      scale = baseScale;
      centerAt(width / 2, coverCenterY);
      paint();
    }

    function overview() {
      cancelFlight();
      resize();
      scale = fitScale;
      centerAt(width / 2, height / 2);
      paint();
    }

    function zoom(factor, at = { x: viewportWidth / 2, y: viewportHeight / 2 }) {
      if (flightActive || !Number.isFinite(factor) || factor <= 0) return;
      const target = clamp(scale * factor, Math.min(fitScale, baseScale), maxScale);
      if (target === scale) return;
      const x = (at.x - left) / scale + (viewportWidth / 2 - at.x) / target;
      const y = (at.y - top) / scale + (viewportHeight / 2 - at.y) / target;
      moveTo(target, x, y, false, true);
    }

    function pan(dx, dy) {
      const x = (viewportWidth / 2 - left + dx * viewportWidth * 0.1) / scale;
      const y = (viewportHeight / 2 - top + dy * viewportHeight * 0.1) / scale;
      moveTo(scale, x, y);
    }

    function fit() {
      if (!flightActive) moveTo(fitScale, width / 2, height / 2);
    }

    function focusPixel() {
      if (flightActive || selectedX === undefined) return;
      const cell = grains.cellAt(selectedX, selectedY);
      moveTo(fragmentScale(cell), cell.left + cell.width / 2, cell.top + cell.height / 2);
    }

    function flyToPixel(x, y) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      cancelFlight();
      // The caller may have just switched from the compact panel to the immersive view.
      resize();
      pointers.clear();
      mark(x, y);
      const cell = grains.cellAt(selectedX, selectedY);
      const approach = () => moveTo(fragmentScale(cell), cell.left + cell.width / 2, cell.top + cell.height / 2, true);
      if (reducedMotion.matches) {
        approach();
        return;
      }
      setFlight(true);
      scale = fitScale;
      centerAt(width / 2, height / 2);
      paint();
      introTimer = setTimeout(approach, 2400);
    }

    function localPoint(event) {
      const rect = stage.getBoundingClientRect();
      return { x: event.clientX - rect.left - stage.clientLeft, y: event.clientY - rect.top - stage.clientTop };
    }

    function onControl(event) {
      return event.target.closest("button, a, input, select, textarea, summary, [data-viewer-control]");
    }

    const pointers = new Map();
    let previousTap;
    function pinch() {
      const [a, b] = pointers.values();
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
    }

    stage.addEventListener("pointerdown", event => {
      if (flightActive || event.button !== 0 || onControl(event) || pointers.size >= 2) return;
      cancelAnimationFrame(animation);
      const point = localPoint(event);
      pointers.set(event.pointerId, { ...point, start: point, startTime: event.timeStamp, dragged: false });
      if (pointers.size === 2) {
        previousTap = undefined;
        for (const p of pointers.values()) p.dragged = true;
      }
      stage.setPointerCapture(event.pointerId);
      stage.focus({ preventScroll: true });
    });

    stage.addEventListener("pointermove", event => {
      const p = pointers.get(event.pointerId);
      if (!p) return;
      const next = localPoint(event);
      const previousPinch = pointers.size === 2 ? pinch() : null;
      const from = p.dragged ? { x: p.x, y: p.y } : p.start;
      Object.assign(p, next);
      if (previousPinch) {
        const nextPinch = pinch();
        if (previousPinch.distance > 0 && nextPinch.distance > 0) {
          setScaleAt(scale * nextPinch.distance / previousPinch.distance, previousPinch, nextPinch);
        }
      } else if (p.dragged || Math.hypot(next.x - from.x, next.y - from.y) >= 4) {
        p.dragged = true;
        left += next.x - from.x;
        top += next.y - from.y;
        paint();
      }
    });

    stage.addEventListener("pointerup", event => {
      const p = pointers.get(event.pointerId);
      pointers.delete(event.pointerId);
      if (!p || p.dragged || event.timeStamp - p.startTime > 300) {
        previousTap = undefined;
        return;
      }
      const point = localPoint(event);
      if (event.pointerType === "touch") {
        const doubleTap = previousTap && event.timeStamp - previousTap.time < 300
          && Math.hypot(point.x - previousTap.x, point.y - previousTap.y) <= 20;
        previousTap = doubleTap ? undefined : { ...point, time: event.timeStamp };
        if (!doubleTap) return;
      }
      zoom(event.shiftKey ? 0.5 : 2, point);
    });
    for (const type of ["pointercancel", "lostpointercapture"]) {
      stage.addEventListener(type, event => pointers.delete(event.pointerId));
    }
    stage.addEventListener("wheel", event => {
      if (onControl(event)) return;
      event.preventDefault();
      if (flightActive) return;
      cancelAnimationFrame(animation);
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewportHeight : 1;
      const delta = clamp(event.deltaY * unit, -800, 800);
      setScaleAt(scale * Math.exp(-delta * 0.0035), localPoint(event));
    }, { passive: false });
    stage.addEventListener("keydown", event => {
      if (flightActive || onControl(event) || event.ctrlKey || event.metaKey || event.altKey) return;
      switch (event.key) {
        case "ArrowLeft": pan(-1, 0); break;
        case "ArrowRight": pan(1, 0); break;
        case "ArrowUp": pan(0, -1); break;
        case "ArrowDown": pan(0, 1); break;
        case "+": case "=": zoom(1.5); break;
        case "-": case "_": zoom(1 / 1.5); break;
        default: return;
      }
      event.preventDefault();
    });

    function sample(x, y) {
      const cell = grains.cellAt(x, y);
      const [r, g, b] = context.getImageData(cell.x, cell.y, 1, 1).data;
      return "#" + ((r << 16) | (g << 8) | b).toString(16).padStart(6, "0").toUpperCase();
    }

    resize();
    new ResizeObserver(resize).observe(stage);
    return { locate, zoom, fit, focusPixel, flyToPixel, cancelFlight, reset, overview, sample };
  }

  window.SeanViewer = { create };
})();
