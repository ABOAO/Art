(() => {
  'use strict';

  const assetBase = new URL('./vendor/', document.currentScript.src);
  const inputSize = 192;
  // Map MoveNet's 17 COCO landmarks to the standard 33-point body layout.
  const landmarkIds = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  let modelPromise;
  let session;

  function loadRuntime() {
    if (window.tf) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL('tf.min.js', assetBase).href;
      script.onload = resolve;
      script.onerror = () => { script.remove(); reject(new Error('runtime')); };
      document.head.append(script);
    });
  }

  function loadModel() {
    if (!modelPromise) {
      modelPromise = loadRuntime().then(async () => {
        await window.tf.ready();
        return window.tf.loadGraphModel(new URL('movenet/model.json', assetBase).href);
      }).catch(error => {
        modelPromise = undefined;
        throw error;
      });
    }
    return modelPromise;
  }

  function updateCrop(s, points, w, h) {
    const torsoVisible = [11, 12].some(id => points[id].visibility > 0.3) &&
      [23, 24].some(id => points[id].visibility > 0.3);
    if (!torsoVisible) {
      if (++s.misses >= 4) s.crop = null;
      return;
    }
    s.misses = 0;
    const body = points.filter(p => p.visibility > 0.2);
    const xs = body.map(p => p.x * w), ys = body.map(p => p.y * h);
    const xmin = Math.min(...xs), xmax = Math.max(...xs);
    const ymin = Math.min(...ys), ymax = Math.max(...ys);
    // Keep enough room for a standing athlete to descend or rise between frames.
    const padding = s.mode === 'overheadReach' || s.mode === 'jumpingJack' ? 1.60 : 1.38;
    const size = Math.min(Math.max(w, h), Math.max(xmax - xmin, ymax - ymin, Math.min(w, h) * 0.45) * padding);
    const cx = (xmin + xmax) / 2, cy = (ymin + ymax) / 2;
    const prev = s.crop;
    s.crop = prev ? {
      cx: prev.cx * 0.6 + cx * 0.4,
      cy: prev.cy * 0.6 + cy * 0.4,
      size: prev.size * 0.6 + size * 0.4
    } : { cx, cy, size };
  }

  async function infer(s) {
    const { video, context, model } = s;
    const w = video.videoWidth, h = video.videoHeight;
    const modeVersion = s.modeVersion;
    if (w !== s.width || h !== s.height) {
      s.crop = null;
      s.tracker?.reset(s.mode);
    }
    s.width = w;
    s.height = h;
    const crop = s.crop || { cx: w / 2, cy: h / 2, size: Math.max(w, h) };
    const scale = inputSize / crop.size;
    const width = w * scale, height = h * scale;
    const left = inputSize / 2 - crop.cx * scale, top = inputSize / 2 - crop.cy * scale;
    context.fillRect(0, 0, inputSize, inputSize);
    context.drawImage(video, left, top, width, height);
    const tf = window.tf;
    const result = tf.tidy(() => model.execute(tf.browser.fromPixels(context.canvas).expandDims(0)));
    try {
      const data = await result.data();
      const points = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
      landmarkIds.forEach((id, i) => {
        const x = (data[i * 3 + 1] * inputSize - left) / width;
        const y = (data[i * 3] * inputSize - top) / height;
        const visibility = x >= 0 && x <= 1 && y >= 0 && y <= 1 ? data[i * 3 + 2] : 0;
        points[id] = { x, y, visibility };
      });
      if (session === s && modeVersion === s.modeVersion) updateCrop(s, points, w, h);
      return points;
    } finally {
      result.dispose();
    }
  }

  function status(s, message, state) {
    if (session !== s || s.message === message) return;
    s.message = message;
    s.callbacks.onStatus?.(message, state);
  }

  function trackMovement(s, points, now) {
    const result = s.tracker.update(points, s.video.videoWidth / s.video.videoHeight, now);
    status(s, result.text, result.state);
    if (result.rep) s.callbacks.onRep?.();
  }

  function stop() {
    const s = session;
    if (!s) return;
    session = null;
    cancelAnimationFrame(s.frame);
    if (s.stream) {
      for (const track of s.stream.getTracks()) {
        track.removeEventListener('ended', s.onEnded);
        track.stop();
      }
      if (s.video.srcObject === s.stream) s.video.srcObject = null;
    }
  }

  function fail(s, text) {
    if (session !== s) return;
    stop();
    s.callbacks.onPose?.([]);
    s.callbacks.onStatus?.(text, 'error');
  }

  function cameraError(error) {
    switch (error.name) {
      case 'NotAllowedError':
      case 'SecurityError': return '請在瀏覽器允許相機權限，再重新開啟';
      case 'NotFoundError':
      case 'OverconstrainedError': return '找不到可用的相機，請連接後再試一次';
      case 'NotReadableError': return '相機可能正由其他程式使用，請稍後再試';
      default: return '相機啟動失敗，請重新開啟';
    }
  }

  function run(s) {
    async function next(now) {
      if (session !== s) return;
      const video = s.video;
      if (!document.hidden && video.readyState >= 2 && video.videoWidth &&
          video.currentTime !== s.lastFrame && now - s.lastInference >= 66) {
        s.lastFrame = video.currentTime;
        s.lastInference = now;
        const modeVersion = s.modeVersion;
        try {
          const points = await infer(s);
          if (session !== s) return;
          if (modeVersion === s.modeVersion && !document.hidden) {
            s.callbacks.onPose?.(points, now);
            if (s.tracker) trackMovement(s, points, now);
          }
        } catch {
          fail(s, '無法分析相機畫面，請重新開啟體感');
          return;
        }
      }
      if (session === s) s.frame = requestAnimationFrame(next);
    }
    s.frame = requestAnimationFrame(next);
  }

  function setMode(mode) {
    if (!session?.tracker || !Object.hasOwn(window.GymExercises, mode)) return;
    const s = session;
    s.mode = mode;
    s.modeVersion++;
    s.crop = null;
    s.misses = 0;
    s.tracker.reset(mode);
    if (s.model) status(s, window.GymExercises[mode].initial, 'align');
  }

  function start(mode, video, callbacks = {}) {
    if (!Object.hasOwn(window.GymExercises, mode)) mode = 'squat';
    return openCamera(video, callbacks, mode, window.GymRepTracker.create(mode));
  }

  function startTracking(video, callbacks = {}) {
    return openCamera(video, callbacks, null, null);
  }

  async function openCamera(video, callbacks, mode, tracker) {
    stop();
    const s = {
      video, callbacks, mode, tracker,
      modeVersion: 0, frame: 0, lastInference: -Infinity, lastFrame: -1, misses: 0
    };
    session = s;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      fail(s, '相機需要安全連線，請用 HTTPS 或 localhost 開啟');
      return false;
    }
    try {
      status(s, '等待相機權限', 'loading');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } }
      });
      if (session !== s) {
        stream.getTracks().forEach(track => track.stop());
        return false;
      }
      s.stream = stream;
      s.onEnded = () => fail(s, '相機已中斷，請重新開啟');
      for (const track of stream.getVideoTracks()) track.addEventListener('ended', s.onEnded);
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      await video.play();
    } catch (error) {
      fail(s, cameraError(error));
      return false;
    }
    if (session !== s) return false;
    status(s, '載入動作辨識模型', 'loading');
    try {
      s.model = await loadModel();
      if (session !== s) return false;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = inputSize;
      s.context = canvas.getContext('2d', { willReadFrequently: true });
      if (!s.context) throw new Error('canvas');
      if (s.tracker) setMode(s.mode);
      else status(s, '攝影機已就緒', 'ready');
      run(s);
      return true;
    } catch {
      fail(s, '無法載入動作辨識模型，請重新開啟體感');
      return false;
    }
  }

  window.addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', () => {
    if (!session) return;
    if (session.tracker) setMode(session.mode);
    else {
      session.modeVersion++;
      session.crop = null;
      session.misses = 0;
    }
  });
  window.GymPose = { start, startTracking, stop, setMode };
})();
