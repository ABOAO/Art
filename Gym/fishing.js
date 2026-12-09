(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const room = byId('fishing-room'), scene = byId('lake-scene');
  const video = byId('video'), skeleton = byId('skeleton');
  const camera = byId('camera'), cast = byId('cast');
  const steps = document.querySelectorAll('.lake-steps li');
  const { unlockAudio, beep } = GymRoomControls.connectSound(byId('sound'));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fishNames = ['河鯽', '彩虹鱒', '黃鱸'];
  const counts = fishNames.map(() => 0);
  const fishLabels = fishNames.map((name, i) => {
    const slot = document.createElement('div');
    slot.className = 'fish-slot';
    const icon = document.createElement('canvas');
    icon.width = 36;
    icon.height = 22;
    icon.setAttribute('aria-hidden', 'true');
    GymFishingArt.drawFish(icon, i);
    const label = document.createElement('strong');
    label.textContent = name;
    const count = document.createElement('span');
    count.textContent = '×0';
    slot.append(icon, label, count);
    byId('creel-slots').append(slot);
    return count;
  });

  const rounds = {
    idle: ['準備就緒', '按「準備拋餌」，再側身進入平板撐。', '等待拋餌'],
    aiming: ['撐穩就會拋餌', '讓鏡頭從側面拍到手臂、髖部和雙腳。', '姿勢對位'],
    holding: ['魚餌已拋出，繼續撐住', '保持平板撐，等浮標下沉再起身。', '等待上鉤'],
    bite: ['魚上鉤了！', '現在可以起身，讓鏡頭看見你的上半身直立。', '起身收竿'],
    caught: ['', '魚已進入下方的魚簍。準備好了就再拋一竿。', '收竿成功'],
    escaped: ['魚逃走了', '', '可以再試一竿']
  };
  const postureLabels = { unknown: '等你入鏡', other: '已入鏡', plank: '平板撐', upright: '軀幹直立' };
  let fishIndex = 0, phase, phaseStart = 0;
  let cameraState = 'off', cameraGeneration = 0, cameraNote = '';
  let animation = null, lastPaint = -Infinity;

  function activeRound() {
    return ['aiming', 'holding', 'bite'].includes(phase);
  }

  function setText(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }

  function showCamera() {
    const ready = cameraState === 'ready', loading = cameraState === 'loading';
    byId('camera-preview').classList.toggle('active', ready);
    byId('camera-status').classList.toggle('live', ready);
    byId('camera-status').textContent = { off: '未啟用', loading: '啟用中', error: '未連線', ready: '已就緒' }[cameraState];
    camera.querySelector('span').textContent = loading ? '取消開啟' : ready ? '關閉攝影機' : '啟用攝影機';
    camera.setAttribute('aria-pressed', String(ready));
    byId('preview-caption').textContent = loading ? cameraNote : '攝影機尚未開啟';
    byId('camera-note').textContent = cameraNote || '影像僅在你的裝置上辨識。';
    cast.disabled = loading;
    updateRound(engine.getState());
  }

  function paint(now) {
    const elapsed = reducedMotion.matches ? 1 : Math.max(0, (now - phaseStart) / 1000);
    GymFishingArt.draw(scene, phase, elapsed, fishIndex);
    lastPaint = now;
  }

  function updateRound(state) {
    const transition = phase !== state.phase;
    if (transition) {
      phase = state.phase;
      phaseStart = performance.now();
      room.dataset.phase = phase;
      if (phase === 'holding') beep([330, 494], 0.07);
      if (phase === 'bite') beep([784, 1047, 1319, 1047], 0.14, 0.045);
      if (phase === 'escaped') beep([262, 165], 0.17);
      if (phase === 'caught') {
        fishLabels[fishIndex].textContent = '×' + (++counts[fishIndex]);
        beep([523, 659, 784, 1047], 0.10);
      }
      const step = ['aiming', 'holding', 'bite'].indexOf(phase);
      steps.forEach((el, i) => el.classList.toggle('active', i === step));
      byId('bite-signal').hidden = phase !== 'bite';
      byId('catch-count').textContent = String(state.catches).padStart(2, '0');
      paint(phaseStart);
    }

    let [title, guide, status] = rounds[phase];
    if (phase === 'caught') title = '釣到' + fishNames[fishIndex] + '了！';
    if (phase === 'escaped') guide = state.reason === 'early'
      ? '魚還沒咬餌就離開了平板撐。下次等上鉤提示再起身。'
      : '鏡頭失去了你的姿勢。讓肩、髖和雙腳入鏡，再試一次。';
    if (phase === 'aiming' && state.posture === 'plank') guide = '保持這個姿勢，即將自動拋餌。';
    if (phase === 'holding' && state.posture === 'unknown') guide = '暫時看不清姿勢，請保持平板撐並留在鏡頭裡。';
    if (phase === 'idle' && cameraState === 'error') {
      title = '攝影機未連線';
      guide = cameraNote;
    }
    if (phase === 'idle' && cameraState === 'loading') {
      title = '正在開啟攝影機';
      guide = cameraNote;
    }
    setText(byId('round-title'), title);
    setText(byId('round-guide'), guide);
    setText(byId('round-status'), status);
    const time = (state.heldMs / 1000).toFixed(1) + ' ';
    if (byId('hold-time').firstChild.nodeValue !== time) byId('hold-time').firstChild.nodeValue = time;
    byId('hold-meter').value = state.targetMs ? state.heldMs / state.targetMs * 100 : 0;
    const castLabel = cameraState === 'loading' ? '攝影機啟用中' : activeRound() ? '取消這一竿' :
      phase === 'caught' || phase === 'escaped' ? '再拋一竿' : '準備拋餌';
    setText(cast.querySelector('span'), castLabel);
    cast.querySelector('i').className = 'icon ' + (activeRound() ? 'close' : 'play');
  }

  const engine = GymFishing.create({ onChange: updateRound });

  function arm() {
    fishIndex = Math.floor(Math.random() * fishNames.length);
    engine.cast();
  }

  function stopCamera() {
    cameraGeneration++;
    GymPose.stop();
    cameraState = 'off';
    cameraNote = '';
    GymRoomControls.drawPose(video, skeleton, []);
    engine.cancel();
    showCamera();
  }

  async function startCamera(armOnReady) {
    const generation = ++cameraGeneration;
    cameraState = 'loading';
    cameraNote = '等待相機權限';
    showCamera();
    const ready = await GymPose.startTracking(video, {
      onStatus(message, status) {
        if (generation !== cameraGeneration) return;
        cameraState = status;
        cameraNote = status === 'ready' ? '請從側面拍攝，讓上半身和雙腳都入鏡。' : message;
        if (status === 'error') engine.cancel();
        showCamera();
      },
      onPose(points, now) {
        if (generation !== cameraGeneration) return;
        GymRoomControls.drawPose(video, skeleton, points);
        if (cameraState !== 'ready') return;
        const posture = GymFishing.classify(points, video.videoWidth / video.videoHeight);
        setText(byId('camera-status'), postureLabels[posture]);
        engine.sample(posture, now);
      }
    });
    if (generation === cameraGeneration && ready && armOnReady) arm();
  }

  cast.addEventListener('click', () => {
    unlockAudio();
    if (activeRound()) engine.cancel();
    else if (cameraState === 'ready') arm();
    else if (cameraState !== 'loading') startCamera(true);
  });

  camera.addEventListener('click', () => {
    unlockAudio();
    if (cameraState === 'ready' || cameraState === 'loading') stopCamera();
    else startCamera(false);
  });

  function frame(now) {
    animation = null;
    if (document.hidden) return;
    engine.tick(now);
    if (!reducedMotion.matches && now - lastPaint >= 65) paint(now);
    animation = requestAnimationFrame(frame);
  }

  function suspend() {
    cancelAnimationFrame(animation);
    animation = null;
    if (cameraState === 'ready' || cameraState === 'loading') stopCamera();
  }

  function resume() {
    if (!document.hidden && animation === null) animation = requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => document.hidden ? suspend() : resume());
  window.addEventListener('pagehide', suspend);
  window.addEventListener('pageshow', resume);
  showCamera();
  resume();
})();
