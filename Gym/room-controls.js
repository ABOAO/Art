(() => {
  'use strict';

  function connectSound(button) {
    let sound = true;
    try { sound = localStorage.getItem('pulse-arcade.sound') !== 'off'; } catch {}
    let audio;
    function unlockAudio() {
      if (!sound) return;
      try {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!audio && Audio) audio = new Audio();
        if (audio?.state === 'suspended') audio.resume().catch(() => {});
      } catch {}
    }

    function beep(notes, length, volume = 0.028) {
      if (!sound || audio?.state !== 'running') return;
      notes.forEach((pitch, index) => {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        const start = audio.currentTime + index * length;
        oscillator.type = 'square';
        oscillator.frequency.value = pitch;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(volume, start + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.001, start + length);
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
        oscillator.start(start);
        oscillator.stop(start + length);
      });
    }

    function showSound() {
      const label = sound ? '關閉音效' : '開啟音效';
      button.title = label;
      button.setAttribute('aria-label', label);
      button.setAttribute('aria-pressed', String(sound));
      button.querySelector('i').classList.toggle('muted', !sound);
    }

    button.addEventListener('click', () => {
      sound = !sound;
      try { localStorage.setItem('pulse-arcade.sound', sound ? 'on' : 'off'); } catch {}
      showSound();
      unlockAudio();
      if (sound) beep([660], 0.09);
    });
    showSound();
    document.addEventListener('pointerdown', unlockAudio, { once: true });
    document.addEventListener('keydown', unlockAudio, { once: true });
    return { unlockAudio, beep };
  }

  const bones = [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28]];
  function drawPose(video, skeleton, points) {
    const context = skeleton.getContext('2d');
    const w = video.videoWidth || 640, h = video.videoHeight || 480;
    if (skeleton.width !== w || skeleton.height !== h) { skeleton.width = w; skeleton.height = h; }
    context.clearRect(0, 0, w, h);
    if (!points.length) return;
    context.strokeStyle = '#bafb8b';
    context.lineWidth = Math.max(2, w / 165);
    context.lineCap = 'round';
    for (const [start, end] of bones) {
      const a = points[start], b = points[end];
      if (a.visibility < 0.32 || b.visibility < 0.32) continue;
      context.beginPath();
      context.moveTo(a.x * w, a.y * h);
      context.lineTo(b.x * w, b.y * h);
      context.stroke();
    }
    context.fillStyle = '#e8caff';
    for (const p of points) {
      if (p.visibility < 0.32) continue;
      context.fillRect(p.x * w - 2, p.y * h - 2, 5, 5);
    }
  }

  // Both rep-driven rooms use the same camera preview and pose tracker.
  function connectRepCamera({ getMode, onRep, onDisconnect, activeHint }) {
    const byId = id => document.getElementById(id);
    const video = byId('video'), skeleton = byId('skeleton'), button = byId('camera');
    const labels = { loading: '啟動中', align: '對位中', ready: '辨識中', down: '辨識中', error: '未連線', off: '未啟用' };
    let active = false;

    function showStatus(text, state) {
      const wasActive = active;
      if (state === 'off' || state === 'error') active = false;
      const tracking = ['align', 'ready', 'down'].includes(state);
      byId('camera-status').textContent = labels[state];
      byId('camera-status').classList.toggle('live', tracking);
      byId('camera-preview').classList.toggle('active', active && (tracking || Boolean(video.srcObject)));
      byId('preview-caption').textContent = state === 'loading' ? '正在啟動攝影機' : '攝影機尚未開啟';
      byId('camera-note').textContent = state === 'down' && activeHint ? activeHint(getMode()) : text;
      byId('camera-note').classList.toggle('error', state === 'error');
      button.setAttribute('aria-pressed', String(active));
      button.querySelector('span').textContent = active ? (state === 'loading' ? '取消啟動' : '關閉攝影機') : '啟用攝影機';
      if (wasActive && !active) onDisconnect?.();
    }

    function stop() {
      window.GymPose.stop();
      drawPose(video, skeleton, []);
      showStatus('影像僅在你的裝置上辨識。', 'off');
    }

    function start() {
      if (active) return;
      active = true;
      window.GymPose.start(getMode(), video, {
        onPose: points => drawPose(video, skeleton, points),
        onStatus: showStatus,
        onRep
      });
    }

    button.addEventListener('click', () => active ? stop() : start());
    return { start, stop, get active() { return active; } };
  }

  window.GymRoomControls = { connectSound, drawPose, connectRepCamera };
})();
