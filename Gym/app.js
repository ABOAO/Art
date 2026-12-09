(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const canvas = byId('game');
  const guide = byId('guide');
  const video = byId('video');
  const skeleton = byId('skeleton');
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

  const { unlockAudio, beep } = window.GymRoomControls.connectSound(byId('sound'));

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
  const exercises = window.GymExercises;
  const savedMode = read('exercise');
  let mode = Object.hasOwn(exercises, savedMode) ? savedMode : 'squat';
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

  const options = byId('mode-options');
  for (const [id, exercise] of Object.entries(exercises)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mode';
    button.dataset.mode = id;

    const figure = document.createElement('i');
    figure.className = 'exercise-figure';
    figure.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.textContent = exercise.name;
    const check = document.createElement('i');
    check.className = 'mode-check';
    check.setAttribute('aria-hidden', 'true');
    button.append(figure, label, check);
    options.append(button);
  }

  function showMode() {
    for (const button of options.children) {
      const selected = button.dataset.mode === mode;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
    byId('mode-guide').textContent = exercises[mode].guide;
  }

  options.addEventListener('click', event => {
    const button = event.target.closest('button[data-mode]');
    if (!button || mode === button.dataset.mode) return;
    mode = button.dataset.mode;
    window.GymPose.setMode(mode);
    showMode();
    save('exercise', mode);
  });
  showMode();

  function drawPose(points) {
    window.GymRoomControls.drawPose(video, skeleton, points);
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
