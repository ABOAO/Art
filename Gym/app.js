(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const canvas = byId('game');
  const guide = byId('guide');
  const video = byId('video');
  const skeleton = byId('skeleton');
  const context = skeleton.getContext('2d');
  const runButton = byId('run');
  const cameraButton = byId('camera');
  const panel = byId('console');
  const pad = (value, places = 2) => String(value).padStart(places, '0');
  const caption = (button, text) => { button.querySelector('span').textContent = text; };

  function read(key) {
    try { return localStorage.getItem('pulse-arcade.' + key); } catch { return null; }
  }

  function save(key, value) {
    try { localStorage.setItem('pulse-arcade.' + key, String(value)); } catch {}
  }

  let sound = read('sound') !== 'off';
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
    const button = byId('sound');
    button.title = label;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', String(sound));
    button.querySelector('i').classList.toggle('muted', !sound);
  }

  byId('sound').addEventListener('click', () => {
    sound = !sound;
    save('sound', sound ? 'on' : 'off');
    showSound();
    unlockAudio();
    if (sound) beep([660], 0.09);
  });
  showSound();
  document.addEventListener('pointerdown', unlockAudio, { once: true });
  document.addEventListener('keydown', unlockAudio, { once: true });

  const levels = window.GymLevels;

  function readCheckpoint() {
    try {
      const data = JSON.parse(read('campaign-v1'));
      if (data && Number.isInteger(data.completed) && data.completed >= 0 && data.completed <= levels.length &&
          Number.isSafeInteger(data.jumps) && data.jumps >= 0 &&
          Number.isSafeInteger(data.elapsed) && data.elapsed >= 0) return data;
    } catch {}
    return { completed: 0, jumps: 0, elapsed: 0 };
  }

  const checkpoint = readCheckpoint();
  let best = Math.max(0, Number(read('best')) || 0);
  let played = false;
  let mode = 'squat';
  let cameraActive = false;
  let resumeAfterHelp = false;
  let startedAt = null;
  let elapsed = checkpoint.elapsed;
  let entryElapsed = elapsed;
  let restoredJumps = checkpoint.jumps;
  let timer;
  let noticeTimer;
  byId('best').textContent = pad(best, 6);

  const stops = levels.map(level => {
    const stop = document.createElement('li');
    const emblem = document.createElement('i');
    emblem.className = 'route-emblem ' + level.theme;
    emblem.setAttribute('aria-hidden', 'true');
    stop.append(emblem, document.createTextNode(level.name));
    byId('route-stops').append(stop);
    return stop;
  });
  byId('route-meter').max = levels.length;

  function showRoute(state) {
    const completed = state.level - (state.cleared ? 0 : 1);
    byId('route-percent').textContent = Math.floor(completed / state.levelCount * 100) + '%';
    byId('route-meter').value = completed;
    stops.forEach((stop, i) => {
      const current = i === state.level - 1 && !state.cleared;
      stop.classList.toggle('current', current);
      stop.classList.toggle('done', i < completed);
      if (current) stop.setAttribute('aria-current', 'step');
      else stop.removeAttribute('aria-current');
      const status = i < completed ? '已通關' : current ? '目前關卡' : '尚未解鎖';
      stop.setAttribute('aria-label', levels[i].name + '，' + status);
    });
  }

  function showTime() {
    const seconds = Math.floor((elapsed + (startedAt === null ? 0 : performance.now() - startedAt)) / 1000);
    byId('elapsed').textContent = pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60);
  }

  function setClock(running) {
    if (running && startedAt === null) {
      startedAt = performance.now();
      timer = setInterval(showTime, 250);
    } else if (!running && startedAt !== null) {
      elapsed += performance.now() - startedAt;
      startedAt = null;
      clearInterval(timer);
    }
    showTime();
  }

  function showNotice(message = '') {
    clearTimeout(noticeTimer);
    const notice = byId('stage-notice');
    notice.textContent = message;
    notice.hidden = !message;
    if (message) noticeTimer = setTimeout(() => showNotice(), 3200);
  }

  function display(state) {
    setClock(state.running);
    showRoute(state);
    byId('world-code').textContent = 'STAGE ' + pad(state.level);
    byId('world-name').textContent = state.levelName;
    canvas.setAttribute('aria-label', state.levelName + '。點按或按空白鍵可跳躍。');
    byId('score').textContent = pad(state.score, 6);
    byId('coins').textContent = pad(state.coins);
    byId('coins-total').textContent = '/ ' + pad(state.totalCoins);
    byId('jumps').textContent = pad(restoredJumps + state.jumps);
    if (state.score > best) {
      best = state.score;
      byId('best').textContent = pad(best, 6);
      save('best', best);
    }

    const paused = played && !state.running && !state.cleared;
    let status = '準備就緒';
    let action = state.level > 1 ? '繼續闖關' : '開始遊戲';
    if (state.running) {
      status = state.exitOpen ? '前往終點旗' : '遊戲進行中';
      action = '暫停遊戲';
    } else if (state.cleared) {
      status = state.won ? '全關卡完成' : '本關通過';
      action = state.won ? '重新挑戰' : '下一關';
    } else if (paused) {
      status = '已暫停';
      action = '繼續遊戲';
    }
    byId('run-status').dataset.phase = paused ? 'paused' : 'ready';
    byId('run-status').lastElementChild.textContent = status;
    caption(runButton, action);
    runButton.firstElementChild.className = 'icon ' + (state.running ? 'pause' : 'play');
    byId('restart').hidden = state.cleared;
    byId('overlay').hidden = !(state.cleared || paused);
    if (paused || state.cleared) {
      byId('overlay').dataset.phase = state.won ? 'victory' : state.cleared ? 'clear' : 'pause';
      let title = '遊戲暫停';
      let text = '';
      if (state.won) {
        title = '全關卡制霸！';
        text = '完成 ' + state.levelCount + ' 關，收齊 ' + state.campaignCoins + ' 枚金幣';
      } else if (state.cleared) {
        title = state.levelName + '通關！';
        text = '下一站　' + levels[state.level].name;
        if (cameraActive) text += ' · 再做一次動作即可出發';
      }
      byId('overlay-title').textContent = title;
      byId('overlay-text').textContent = text;
      byId('overlay-action').textContent = action;
      byId('overlay-icon').className = state.won ? 'sprite trophy' : state.cleared ? 'route-emblem ' + levels[state.level - 1].theme : 'icon pause';
    }
  }

  const game = window.GymGame.create(canvas, {
    onUpdate: display,
    onJump: () => beep([275, 440, 660], 0.047),
    onCollect: state => {
      beep([988, 1319], 0.08);
      if (state.exitOpen) showNotice('金幣收齊！前往終點旗');
    },
    onLocked: state => showNotice('還差 ' + (state.totalCoins - state.coins) + ' 枚金幣，折返收集！'),
    onWin: state => {
      showNotice();
      if (cameraActive) window.GymPose.setMode(mode);
      const progress = { completed: state.level, jumps: restoredJumps + state.jumps, elapsed: Math.round(elapsed) };
      if (readCheckpoint().completed <= state.level) save('campaign-v1', JSON.stringify(progress));
      beep(state.won ? [523, 659, 784, 1047, 1319] : [523, 659, 784], 0.13);
      if (!guide.open) byId('overlay-action').focus({ preventScroll: true });
    }
  }, checkpoint.completed);

  function begin() {
    played = true;
    game.start();
  }

  function restartLevel() {
    setClock(false);
    elapsed = entryElapsed;
    showNotice();
    played = false;
    game.restartLevel();
    if (cameraActive) window.GymPose.setMode(mode);
    begin();
    canvas.focus({ preventScroll: true });
  }

  function advanceFromFlag(state) {
    showNotice();
    played = false;
    if (state.won) {
      elapsed = 0;
      restoredJumps = 0;
      save('campaign-v1', JSON.stringify({ completed: 0, jumps: 0, elapsed: 0 }));
      game.reset();
    } else {
      game.nextLevel();
    }
    entryElapsed = elapsed;
    if (cameraActive) window.GymPose.setMode(mode);
    begin();
    canvas.focus({ preventScroll: true });
  }

  function toggleRun() {
    unlockAudio();
    const state = game.getState();
    if (state.cleared) {
      advanceFromFlag(state);
    } else if (state.running) {
      game.pause();
      showNotice();
      if (cameraActive) window.GymPose.setMode(mode);
      byId('overlay-action').focus({ preventScroll: true });
    } else {
      if (played && cameraActive) window.GymPose.setMode(mode);
      begin();
      canvas.focus({ preventScroll: true });
    }
  }

  function jump(exercise = false) {
    if (guide.open || document.hidden) return;
    const state = game.getState();
    if (state.cleared) {
      if (!exercise || state.won) return;
      advanceFromFlag(state);
    }
    if (!played) begin();
    game.jump(exercise);
  }
  runButton.addEventListener('click', toggleRun);
  byId('overlay-action').addEventListener('click', toggleRun);
  byId('restart').addEventListener('click', restartLevel);
  canvas.addEventListener('click', () => { unlockAudio(); jump(); });

  const guides = { squat: '蹲下再站起，角色就會跳一下。', pushup: '降低身體再撐起，角色就會跳一下。' };
  document.querySelectorAll('.mode').forEach(button => button.addEventListener('click', () => {
    const next = button.dataset.mode;
    if (mode === next) return;
    mode = next;
    document.querySelectorAll('.mode').forEach(option => {
      const selected = option.dataset.mode === mode;
      option.classList.toggle('selected', selected);
      option.setAttribute('aria-pressed', String(selected));
    });
    byId('mode-guide').textContent = guides[mode];
    window.GymPose.setMode(mode);
  }));

  const bones = [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28]];
  function drawPose(points) {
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

  function cameraStatus(text, state) {
    const ready = ['align', 'ready', 'down'].includes(state);
    const live = ready || Boolean(video.srcObject);
    if (state === 'error' || state === 'off') cameraActive = false;
    const labels = { loading: '啟動中', align: '對位中', ready: '辨識中', down: '辨識中', error: '未連線', off: '未啟用' };
    byId('camera-status').textContent = labels[state];
    byId('camera-status').classList.toggle('live', ready);
    byId('camera-preview').classList.toggle('active', live && cameraActive);
    byId('preview-caption').textContent = state === 'loading' ? '正在啟動攝影機' : '攝影機尚未開啟';
    byId('camera-note').textContent = text;
    byId('camera-note').classList.toggle('error', state === 'error');
    cameraButton.setAttribute('aria-pressed', String(cameraActive));
    caption(cameraButton, cameraActive ? (state === 'loading' ? '取消啟動' : '關閉攝影機') : '啟用攝影機');
  }

  function stopCamera() {
    window.GymPose.stop();
    drawPose([]);
    cameraStatus('影像僅在你的裝置上辨識。', 'off');
  }

  cameraButton.addEventListener('click', () => {
    if (cameraActive) { stopCamera(); return; }
    cameraActive = true;
    window.GymPose.start(mode, video, {
      onStatus: cameraStatus,
      onPose: drawPose,
      onRep: () => jump(true)
    });
  });

  byId('help').addEventListener('click', () => {
    resumeAfterHelp = game.getState().running;
    if (resumeAfterHelp) game.pause();
    guide.showModal();
  });
  byId('close-help').addEventListener('click', () => guide.close());
  byId('understood').addEventListener('click', () => guide.close());
  guide.addEventListener('click', event => {
    const box = guide.getBoundingClientRect();
    if (event.target === guide && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom)) guide.close();
  });
  guide.addEventListener('close', () => {
    if (cameraActive) window.GymPose.setMode(mode);
    if (resumeAfterHelp && !document.hidden) begin();
    resumeAfterHelp = false;
  });

  function showFull() {
    const on = document.fullscreenElement === panel || panel.classList.contains('fallback-full');
    byId('fullscreen').setAttribute('aria-label', on ? '離開全螢幕' : '進入全螢幕');
    byId('fullscreen').title = on ? '離開全螢幕（F）' : '全螢幕（F）';
    document.body.classList.toggle('full-open', on);
  }

  async function toggleFull() {
    if (document.fullscreenElement === panel) await document.exitFullscreen();
    else if (panel.classList.contains('fallback-full')) panel.classList.remove('fallback-full');
    else {
      try {
        if (panel.requestFullscreen) await panel.requestFullscreen();
        else panel.classList.add('fallback-full');
      } catch { panel.classList.add('fallback-full'); }
    }
    showFull();
  }
  byId('fullscreen').addEventListener('click', toggleFull);
  document.addEventListener('fullscreenchange', showFull);
  document.addEventListener('keydown', event => {
    if (guide.open || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code === 'Space') {
      if (event.target.closest('button, a') && event.target.matches(':focus-visible')) return;
      event.preventDefault();
      if (!event.repeat) jump();
    } else if (!event.repeat) {
      if (event.code === 'KeyP' && played && !game.getState().cleared) toggleRun();
      if (event.code === 'KeyF') toggleFull();
      if (event.key === 'Escape' && panel.classList.contains('fallback-full')) toggleFull();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      resumeAfterHelp = false;
      game.pause();
    }
  });
  window.addEventListener('pagehide', () => { game.pause(); stopCamera(); });
})();
