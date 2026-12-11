(() => {
  'use strict';

  const $ = selector => document.querySelector(selector);
  const image = $('#portrait');
  const panel = $('#viewer-panel');
  const stage = $('#stage');
  const dialog = $('#modal');
  const body = $('#modal-body');
  const result = $('#claim-result');
  const registry = window.SeanRegistry;
  const grains = window.SeanGrains;
  const sourcePixelCount = grains.width * grains.height;
  const formatId = id => '#' + String(id).padStart(6, '0');
  let connection = 'connecting';
  let viewer;
  let selected = 0;
  let issuedRecord;
  let formAction = 'adopt';
  let imageError = '';
  let statusVersion = 0;
  let returnFocus;

  function coords(id) {
    return { x: (id - 1) % grains.width, y: Math.floor((id - 1) / grains.width) };
  }

  function parseId(text) {
    const match = /^#?(\d{1,6})$/.exec(text.trim());
    const id = match ? Number(match[1]) : 0;
    return id >= 1 && id <= sourcePixelCount ? id : 0;
  }

  function announce(message) { $('#page-status').textContent = message; }

  function applyModeHint() {
    const unavailable = connection === 'unavailable';
    const message = unavailable ? '目前無法連上 Google 試算表名冊。恢復連線後即可領取或找回證書。'
      : connection === 'connecting' ? '正在連線至領取名冊…' : '';
    document.querySelectorAll('.mode-hint').forEach(hint => {
      hint.textContent = message;
    });
    document.querySelectorAll('.registry-retry').forEach(button => {
      button.hidden = !unavailable;
    });
    document.querySelectorAll('#adopt-form, #recover-form').forEach(form => {
      form.querySelector('.primary').disabled = !viewer || connection !== 'connected' || form.dataset.busy === 'true';
    });
  }

  async function refreshStatus() {
    const version = ++statusVersion;
    $('#mine-count').textContent = registry.collection().length;
    if (connection === 'unavailable') connection = 'connecting';
    applyModeHint();
    try {
      const status = await registry.status();
      if (version !== statusVersion) return;
      connection = 'connected';
      $('#claimed-count').textContent = status.adopted.toLocaleString('en-US');
      $('#mode-note').textContent = '';
    } catch {
      if (version !== statusVersion) return;
      markDisconnected();
    }
    applyModeHint();
  }

  function markDisconnected() {
    connection = 'unavailable';
    $('#claimed-count').textContent = '—';
    $('#mode-note').textContent = '・領取名冊尚未連線';
  }

  function reportSelection(id) {
    selected = id;
    $('#viewer-readout').hidden = !id;
    $('#focus').disabled = !id;
    $('#card-open').disabled = !id;
    if (!id) return;
    const { x, y } = coords(id);
    $('#pixel-id').textContent = formatId(id);
    $('#hex').textContent = '中心色 ' + viewer.sample(x, y);
  }

  function onFlight(active) {
    panel.classList.toggle('is-flying', active);
    panel.setAttribute('aria-busy', String(active));
  }

  function setupViewer() {
    try {
      viewer = window.SeanViewer.create({
        image, stage, onFlight,
        onZoom: value => { $('#zoom-value').textContent = value + '%'; }
      });
      // Sample the hat embroidery, clear frames and lanyard directly from the portrait.
      const samplePoints = { cap: [315, 248], glasses: [451, 447], strap: [280, 1192] };
      for (const button of document.querySelectorAll('.samples button')) {
        const [x, y] = samplePoints[button.dataset.sample];
        grains.crop(image, x, y, button.querySelector('canvas'));
        const sample = grains.cellAt(x, y);
        button.title = '第 ' + (sample.index + 1) + ' 片 · ' + sample.width + ' × ' + sample.height + ' PX';
        button.onclick = () => flyTo(sample.pixel);
      }
      stage.inert = true;
      applyModeHint();
      const query = new URLSearchParams(location.search);
      const id = parseId(query.get('pixel') || '');
      if (id) {
        if (query.get('autosubmit') === 'true') flyTo(id);
        else showSearch('id', id);
      }
    } catch {
      imageError = location.protocol === 'file:'
        ? '請從網站網址開啟，讓瀏覽器能讀取照片。'
        : '無法讀取肖像，請重新整理後再試一次。';
      announce(imageError);
      $('#viewer-enter').disabled = true;
      for (const button of document.querySelectorAll('.samples button')) button.disabled = true;
    }
  }

  function show(title, template, wide = false) {
    $('#modal-title').textContent = title;
    body.replaceChildren();
    if (template) body.append(document.getElementById(template + '-template').content.cloneNode(true));
    dialog.classList.toggle('wide', wide);
    if (!dialog.open) dialog.showModal();
  }

  function enterViewer() {
    if (!viewer) { announce(imageError); return false; }
    if (!panel.classList.contains('immersive')) {
      returnFocus = document.activeElement;
      panel.classList.add('immersive');
      stage.inert = false;
      viewer.overview();
      // Only viewer controls and its dialogs participate in keyboard navigation.
      $('.top').inert = true;
      for (const el of $('main').children) {
        if (el.contains(panel)) {
          for (const sibling of panel.parentElement.children) sibling.inert = sibling !== panel;
        } else {
          el.inert = true;
        }
      }
    }
    return true;
  }

  async function leaveViewer() {
    if (!panel.classList.contains('immersive')) return;
    if (dialog.open) dialog.close();
    if (document.fullscreenElement && document.exitFullscreen) {
      try { await document.exitFullscreen(); } catch { /* Windowed view is still available. */ }
    }
    panel.classList.remove('immersive', 'is-flying');
    $('.top').inert = false;
    for (const el of $('main').children) el.inert = false;
    for (const sibling of panel.parentElement.children) sibling.inert = false;
    stage.inert = true;
    viewer.reset();
    reportSelection(0);
    if (returnFocus?.isConnected && returnFocus !== document.body) returnFocus.focus({ preventScroll: true });
  }

  function flyTo(id) {
    if (!enterViewer()) return;
    if (dialog.open) dialog.close();
    const { x, y } = coords(id);
    reportSelection(id);
    viewer.flyToPixel(x, y);
    stage.focus({ preventScroll: true });
  }

  function errorMessage(error) {
    const messages = {
      invalid_name: '請填寫證書上的名字。',
      invalid_email: '請填寫完整的電子郵件地址。',
      email_used: '這個信箱已領過一片。請用當時的名字與信箱找回證書。',
      full: '這張照片的 ' + grains.count + ' 片碎片已全部領完。',
      not_found: '找不到符合這組名字與電子郵件的紀錄。'
    };
    return messages[error.message] || '暫時無法存取領取紀錄，請稍後再試。';
  }

  function certificateData(record, kind) {
    const { x, y } = coords(record.pixel);
    return window.SeanCertificate.render(kind, { ...record, id: record.pixel, x, y }, image, viewer.sample(x, y));
  }

  function download(canvas, filename, type, message) {
    canvas.toBlob(blob => {
      if (!blob) { message.textContent = '無法產生圖片，請再試一次。'; return; }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }, type, 0.94);
  }

  function fragmentFor(id, canvas) {
    const { x, y } = coords(id);
    return grains.crop(image, x, y, canvas);
  }

  function enableFragmentDownload(container, id, fragment) {
    const filename = 'SeanPixel-' + formatId(id).slice(1) + '-fragment.png';
    container.querySelector('.download-fragment').onclick = () => {
      download(fragment, filename, 'image/png', container.querySelector('.form-status'));
    };
  }

  function printCanvas(canvas, portrait) {
    document.querySelector('.print-frame')?.remove();
    const frame = document.createElement('iframe');
    frame.className = 'print-frame';
    frame.title = '列印照片碎片文件';
    frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:1000px;height:700px;border:0';
    document.body.append(frame);
    const doc = frame.contentDocument;
    doc.title = portrait ? '碎片收藏卡' : '照片碎片認養證書';
    const style = doc.createElement('style');
    style.textContent = '@page{size:A4 ' + (portrait ? 'portrait' : 'landscape') + ';margin:8mm}body{margin:0}canvas{display:block;margin:auto;max-width:100%;height:auto;max-height:' + (portrait ? '276mm' : '191mm') + '}';
    doc.head.append(style);
    const copy = doc.createElement('canvas');
    copy.width = canvas.width;
    copy.height = canvas.height;
    copy.getContext('2d').drawImage(canvas, 0, 0);
    doc.body.append(copy);
    frame.contentWindow.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 0), { once: true });
    frame.contentWindow.focus();
    frame.contentWindow.print();
  }

  function showIssue(record, created) {
    issuedRecord = record;
    $('.cover-action').firstChild.nodeValue = '查看我的碎片';
    const canvas = certificateData(record, 'certificate');
    $('#issue-title').textContent = created ? '你領到的照片碎片' : '你的認養證書';
    $('#issue-id').textContent = formatId(record.pixel);
    const fragment = fragmentFor(record.pixel, $('#issue-fragment'));
    const { x, y } = coords(record.pixel);
    const patch = grains.cellAt(x, y);
    $('#fragment-size').textContent = '第 ' + (patch.index + 1) + ' / ' + grains.count + ' 片 · ' + fragment.width + ' × ' + fragment.height + ' PX';
    enableFragmentDownload(result, record.pixel, fragment);
    result.querySelector('.art-preview').replaceChildren(
      window.SeanCertificate.preview(canvas, record.pixel, fragmentFor(record.pixel))
    );
    const status = result.querySelector('.form-status');
    status.textContent = '';
    const prefix = 'SeanPixel-' + formatId(record.pixel).slice(1);
    result.querySelector('.download').onclick = () => download(canvas, prefix + '-certificate.jpg', 'image/jpeg', status);
    result.querySelector('.print').onclick = () => printCanvas(canvas, false);
    result.querySelector('.locate').onclick = () => showSearch('id', record.pixel);
    $('#claim-pane').hidden = true;
    result.hidden = false;
    $('#issue-title').focus({ preventScroll: true });
    result.scrollIntoView({ block: 'nearest' });
  }

  async function submitForm(event, action) {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"],button.primary');
    if (button.disabled) return;
    const status = form.querySelector('.form-status');
    const fields = new FormData(form);
    const surname = (fields.get('name') || '').trim();
    const given = (fields.get('given') || '').trim();
    const name = /[\u3400-\u9fff]/u.test(surname + given) ? surname + given : [given, surname].filter(Boolean).join(' ');
    if (!name) { status.textContent = errorMessage(new Error('invalid_name')); form.elements.name.focus(); return; }
    if (!viewer) { status.textContent = imageError || '照片載入中，請稍候。'; return; }
    button.disabled = true;
    form.dataset.busy = 'true';
    const isLandingForm = form.id === 'adopt-form';
    if (isLandingForm) $('#recover-open').disabled = true;
    status.textContent = action === 'adopt' ? '正在分配照片碎片…' : '正在找回證書…';
    try {
      const { record, created } = await registry.submit(action, { name, email: fields.get('email').trim() });
      refreshStatus();
      if (!isLandingForm && (!form.isConnected || !dialog.open)) return;
      if (dialog.open) dialog.close();
      if (panel.classList.contains('immersive')) await leaveViewer();
      form.reset();
      status.textContent = '';
      showIssue(record, created);
    } catch (error) {
      status.textContent = errorMessage(error);
      if (error.message === 'unavailable' || error.message === 'not_configured') {
        ++statusVersion;
        markDisconnected();
      }
    } finally {
      delete form.dataset.busy;
      applyModeHint();
      if (isLandingForm) $('#recover-open').disabled = false;
    }
  }

  function showSearch(tab = 'id', id = 0) {
    if (tab === 'id' && !enterViewer()) return;
    viewer?.cancelFlight();
    show(tab === 'recover' ? '找回認養證書' : '尋找你的照片碎片', 'search');
    const find = $('#find-form');
    const recover = $('#recover-form');
    if (id) find.elements.pixel.value = formatId(id).slice(1);
    const go = find.querySelector('button.primary');
    const sync = () => { go.disabled = !parseId(find.elements.pixel.value); };
    find.elements.pixel.addEventListener('input', sync);
    sync();
    function changeTab(key) {
      body.querySelectorAll('[data-tab]').forEach(item => item.setAttribute('aria-pressed', item.dataset.tab === key));
      find.hidden = key !== 'id';
      recover.hidden = key !== 'recover';
      $('#to-claim').hidden = key !== 'id';
      (key === 'id' ? find.elements.pixel : recover.elements.name).focus();
    }
    $('#to-claim').onclick = async () => {
      dialog.close();
      await leaveViewer();
      result.querySelector('.again').click();
    };
    changeTab(tab);
    applyModeHint();
    body.querySelectorAll('[data-tab]').forEach(item => item.onclick = () => changeTab(item.dataset.tab));
    find.onsubmit = event => {
      event.preventDefault();
      const id = parseId(find.elements.pixel.value);
      if (id) flyTo(id);
    };
    recover.onsubmit = event => submitForm(event, 'recover');
  }

  function showResult(record, kind = 'certificate') {
    const id = record.pixel;
    show(kind === 'card' ? '碎片收藏卡' : '你的認養證書', 'result', true);
    const preview = body.querySelector('.art-preview');
    const buttons = body.querySelectorAll('[data-view]');
    let current;
    let artwork;
    function display(next) {
      current = next;
      buttons.forEach(item => item.setAttribute('aria-pressed', item.dataset.view === next));
      artwork = certificateData(record, next);
      preview.replaceChildren(next === 'certificate'
        ? window.SeanCertificate.preview(artwork, id, fragmentFor(id))
        : artwork);
    }
    if (!record.name || kind === 'card' && panel.classList.contains('immersive')) body.querySelector('.tabs').hidden = true;
    buttons.forEach(item => item.onclick = () => display(item.dataset.view));
    display(kind);
    enableFragmentDownload(body, id, fragmentFor(id));
    body.querySelector('.locate').onclick = () => flyTo(id);
    body.querySelector('.print').onclick = () => printCanvas(artwork, current === 'card');
    body.querySelector('.download').onclick = () => download(artwork, 'SeanPixel-' + formatId(id).slice(1) + '-' + current + '.png', 'image/png', body.querySelector('.form-status'));
  }

  function showCollection() {
    show('我的收藏');
    const records = registry.collection();
    const note = document.createElement('p');
    note.className = 'collection-note';
    note.textContent = records.length ? '這個瀏覽器收藏的證書。' : '這個瀏覽器還沒有收藏。領取一片照片，或用原本的名字和信箱找回證書。';
    body.append(note);
    const list = document.createElement('div');
    list.className = 'collection-list';
    if (viewer) for (const record of records) {
      const button = document.createElement('button');
      button.className = 'collection-item';
      const thumbnail = fragmentFor(record.pixel);
      thumbnail.setAttribute('aria-hidden', 'true');
      const id = document.createElement('b');
      id.textContent = formatId(record.pixel);
      const name = document.createElement('span');
      name.textContent = record.name;
      button.append(thumbnail, id, name, '→');
      button.onclick = () => showResult(record);
      list.append(button);
    }
    body.append(list);
    const recover = document.createElement('button');
    recover.className = 'text-action';
    recover.textContent = '用名字與信箱找回證書 →';
    recover.onclick = () => showSearch('recover');
    body.append(recover);
  }

  function showLandingForm(action) {
    formAction = action;
    $('.cover-action').firstChild.nodeValue = action === 'recover' ? '找回我的證書' : '領取我的碎片';
    const recover = action === 'recover';
    const form = $('#adopt-form');
    form.reset();
    form.querySelector('.form-status').textContent = '';
    $('#claim-title').textContent = recover ? '找回你的證書' : '領取一片原照';
    $('#claim-pane .claim-description').textContent = recover
      ? '輸入領取時的姓名與信箱，查看原本的碎片編號與證書。'
      : '填寫姓名與信箱，隨機領取一小片原照，連同具名證書一起收藏。';
    $('#claim-button').firstChild.nodeValue = recover ? '找回證書' : '領取照片碎片';
    $('#recover-open').firstChild.nodeValue = recover ? '還沒有碎片？領取一片 ' : '找回我的證書 ';
    result.hidden = true;
    $('#claim-pane').hidden = false;
    form.elements.name.focus();
  }

  $('#adopt-form').onsubmit = event => submitForm(event, formAction);
  result.querySelector('.again').onclick = () => {
    issuedRecord = null;
    showLandingForm('adopt');
  };
  $('#close').onclick = () => {
    const find = body.querySelector('#find-form');
    const entered = find && !find.hidden && parseId(find.elements.pixel.value);
    if (entered && !selected) flyTo(entered);
    else dialog.close();
  };
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const b = dialog.getBoundingClientRect();
    if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) dialog.close();
  });
  $('#recover-open').onclick = () => showLandingForm(formAction === 'adopt' ? 'recover' : 'adopt');
  $('#search-open').onclick = () => showSearch('id', issuedRecord?.pixel);
  $('#viewer-enter').onclick = () => showSearch('id', issuedRecord?.pixel);
  $('#viewer-search').onclick = () => showSearch('id', selected);
  $('#viewer-exit').onclick = leaveViewer;
  $('#collection-open').onclick = showCollection;
  $('#zoom-in').onclick = () => viewer?.zoom(1.5);
  $('#zoom-out').onclick = () => viewer?.zoom(1 / 1.5);
  $('#fit').onclick = () => viewer?.fit();
  $('#focus').onclick = () => viewer?.focusPixel();
  $('#card-open').onclick = () => {
    if (!viewer || !selected) return;
    const record = registry.collection().find(row => row.pixel === selected);
    showResult(record || { pixel: selected, name: null, date: null }, 'card');
  };
  $('#full').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    } catch { /* The immersive viewer already fills the browser viewport. */ }
  };
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !dialog.open && !document.fullscreenElement) leaveViewer();
  });
  $('#help-open').onclick = () => {
    show('使用說明');
    body.innerHTML = '<div class="help"><h3>領取一片照片</h3><p>填寫證書姓名和電子郵件，按「領取照片碎片」。系統會從全圖 ' + grains.count + ' 片中隨機分配尚未被領取的一片。你可以下載原尺寸的小圖與具名證書。每個信箱可領一次。</p><h3>看它在照片的哪裡</h3><p>開啟「尋找碎片」，輸入證書編號。檢視器會從完整肖像放大到你領取的照片範圍。你可以切回全圖、拖曳或使用方向鍵平移照片，也可以下載收藏卡。</p><p class="mode-hint"></p><a href="https://science.nasa.gov/mission/roman-space-telescope/adopt-a-pixel/" target="_blank" rel="noopener noreferrer">參考作品 · NASA Adopt a Pixel ↗</a></div>';
    applyModeHint();
  };

  document.addEventListener('click', event => {
    if (event.target.closest('.registry-retry')) refreshStatus();
  });
  window.addEventListener('online', refreshStatus);
  window.addEventListener('storage', () => { $('#mine-count').textContent = registry.collection().length; });
  if (image.complete) setupViewer();
  else {
    image.addEventListener('load', setupViewer, { once: true });
    image.addEventListener('error', setupViewer, { once: true });
  }
  refreshStatus();
})();
