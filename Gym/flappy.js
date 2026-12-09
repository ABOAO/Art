(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const room = byId('bird-room'), canvas = byId('game'), run = byId('run');
  const game = window.GymFlappy.create();
  const { unlockAudio, beep } = window.GymRoomControls.connectSound(byId('sound'));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const bestKey = 'pulse-arcade.flappy.best';
  const modeKey = 'pulse-arcade.flappy.exercise';
  const pad = n => String(n).padStart(2, '0');
  const write = (el, value) => { if (el.textContent !== value) el.textContent = value; };

  let best = 0, mode = 'squat';
  try {
    const saved = Number(localStorage.getItem(bestKey));
    if (Number.isSafeInteger(saved) && saved > 0) best = saved;
    if (localStorage.getItem(modeKey) === 'pushup') mode = 'pushup';
  } catch {}
  byId('best').textContent = pad(best);

  let phase = 'ready', lastFrame = null, animation = null;
  let cameraTried = false, reopenCamera = false, cameraOpenedByArm = false, lastScore = 0;
  const camera = window.GymRoomControls.connectRepCamera({
    getMode: () => mode,
    onRep: () => flap(true),
    activeHint: id => id === 'squat' ? '站直就會拍翅' : '撐直手臂就會拍翅',
    onDisconnect: () => {
      if (phase === 'playing') pause();
      else updateControls();
    }
  });

  function updateControls() {
    room.dataset.phase = phase;
    const airborne = game.getState().phase === 'playing';
    const buttons = { ready: '準備起飛', armed: airborne ? '暫停飛行' : '取消起飛', playing: '暫停飛行', paused: '繼續飛行', over: '再飛一次' };
    const status = { ready: '準備就緒', armed: '等待拍翅', playing: '飛行中', paused: '已暫停', over: '本局結束' };
    run.querySelector('span').textContent = buttons[phase];
    run.querySelector('i').className = 'icon ' + (phase === 'playing' || phase === 'armed' ? 'pause' : 'play');
    byId('run-status').dataset.phase = phase;
    write(byId('run-status').lastElementChild, status[phase]);
    const cue = byId('cue');
    cue.hidden = phase !== 'armed';
    if (!cue.hidden) write(cue, camera.active ? '完成一次' + GymExercises[mode].name + '就拍翅' : '點畫面或按空白鍵拍翅，也可啟用攝影機');
    byId('overlay').hidden = phase !== 'paused' && phase !== 'over';
    if (!byId('overlay').hidden) {
      const state = game.getState();
      const cause = { pipe: '碰到水管', floor: '碰到地面', ceiling: '飛到畫面頂端' };
      byId('overlay-title').textContent = phase === 'paused' ? '飛行暫停' : cause[state.reason];
      byId('overlay-text').textContent = phase === 'paused' ? '繼續後，拍一下翅膀就能接著飛。' :
        '本局 ' + state.score + ' 分' + (camera.active ? '，再做一次動作就能重飛。' : '，準備好了就再飛一次。');
      byId('overlay-action').textContent = buttons[phase];
    }
  }

  function setPhase(next) {
    phase = next;
    lastFrame = null;
    updateControls();
  }

  function draw(now) {
    const state = game.getState();
    const seconds = Math.floor(state.elapsed);
    window.GymFlappyArt.draw(canvas, state, phase === 'ready' && !reducedMotion.matches ? now / 1000 : state.elapsed);
    write(byId('flaps'), pad(state.flaps));
    write(byId('elapsed'), pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60));
    write(byId('score'), pad(state.score));
    if (state.score > lastScore) {
      beep([880, 1175], 0.085);
      if (state.score > best) {
        best = state.score;
        byId('best').textContent = pad(best);
        try { localStorage.setItem(bestKey, String(best)); } catch {}
      }
    }
    lastScore = state.score;
    if (phase === 'playing' && state.phase === 'over') {
      setPhase('over');
      beep([330, 220, 147], 0.12);
      if (camera.active) window.GymPose.setMode(mode);
      if (document.activeElement === canvas) byId('overlay-action').focus({ preventScroll: true });
    }
  }

  function frame(now) {
    animation = null;
    if (document.hidden) return;
    if (phase === 'playing' && lastFrame !== null) game.step((now - lastFrame) / 1000);
    lastFrame = now;
    draw(now);
    requestPaint();
  }

  function requestPaint() {
    const animated = phase === 'playing' || (phase === 'ready' && !reducedMotion.matches);
    if (animated && animation === null && !document.hidden) animation = requestAnimationFrame(frame);
  }

  function flap(fromCamera) {
    if (document.hidden || phase === 'paused' || (fromCamera && phase === 'ready')) return;
    if (phase === 'over') game.reset();
    if (game.getState().phase === 'ready') game.start();
    else game.flap();
    if (phase !== 'playing') setPhase('playing');
    beep([430, 645], 0.055);
    draw(performance.now());
    requestPaint();
  }

  function pause() {
    if (phase !== 'armed' && phase !== 'playing') return;
    setPhase('paused');
    if (camera.active) window.GymPose.setMode(mode);
  }

  function arm() {
    const firstFlight = phase === 'ready';
    if (phase === 'over') game.reset();
    setPhase('armed');
    cameraOpenedByArm = false;
    if (camera.active) window.GymPose.setMode(mode);
    else if ((firstFlight && !cameraTried) || reopenCamera) {
      cameraTried = true;
      cameraOpenedByArm = true;
      camera.start();
    }
    reopenCamera = false;
    updateControls();
    draw(performance.now());
    canvas.focus({ preventScroll: true });
  }

  function toggleRun() {
    unlockAudio();
    if (phase === 'playing' || (phase === 'armed' && game.getState().phase === 'playing')) pause();
    else if (phase === 'armed') {
      setPhase('ready');
      if (cameraOpenedByArm && camera.active) {
        camera.stop();
        cameraTried = false;
      }
      requestPaint();
    } else arm();
  }

  function showMode() {
    for (const button of byId('mode-options').children) {
      const selected = button.dataset.mode === mode;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
    byId('mode-guide').textContent = GymExercises[mode].guide;
  }
  byId('mode-options').addEventListener('click', event => {
    const button = event.target.closest('[data-mode]');
    if (!button || button.dataset.mode === mode) return;
    mode = button.dataset.mode;
    try { localStorage.setItem(modeKey, mode); } catch {}
    if (camera.active) window.GymPose.setMode(mode);
    if (phase === 'playing' && camera.active) setPhase('armed');
    showMode();
    updateControls();
  });
  byId('camera').addEventListener('click', () => {
    cameraTried = true;
    cameraOpenedByArm = false;
    updateControls();
  });

  run.addEventListener('click', toggleRun);
  byId('overlay-action').addEventListener('click', toggleRun);
  canvas.addEventListener('click', () => { unlockAudio(); flap(false); });
  document.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.repeat) return;
    if (event.code === 'Space' || (event.code === 'Enter' && event.target === canvas)) {
      if (event.target.closest('button, a')) return;
      event.preventDefault();
      unlockAudio();
      flap(false);
    } else if (event.code === 'KeyP' && ['playing', 'paused', 'armed'].includes(phase)) {
      event.preventDefault();
      if (phase === 'paused') arm();
      else pause();
    }
  });

  function suspend() {
    if (camera.active) reopenCamera = true;
    pause();
    if (camera.active) camera.stop();
    cancelAnimationFrame(animation);
    animation = null;
  }
  document.addEventListener('visibilitychange', () => document.hidden ? suspend() : requestPaint());
  window.addEventListener('pagehide', suspend);
  window.addEventListener('pageshow', requestPaint);
  reducedMotion.addEventListener('change', requestPaint);
  showMode();
  updateControls();
  draw(performance.now());
  requestPaint();
})();
