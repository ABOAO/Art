(() => {
  'use strict';

  const ink = '#edf0f2';
  const muted = '#b1b9c0';
  const rule = '#40464e';
  const silverEdge = '#77818a';
  const ice = '#c3e3f5';
  const paper = '#101214';
  const sans = '"Helvetica Neue", Arial, "PingFang TC", "Microsoft JhengHei", sans-serif';
  const mono = '"IBM Plex Mono", Menlo, Consolas, monospace';

  function write(ctx, value, x, y, size, options = {}) {
    ctx.fillStyle = options.color || ink;
    ctx.font = (options.weight || 500) + ' ' + size + 'px ' + (options.family || sans);
    ctx.textAlign = options.align || 'left';
    ctx.fillText(value, x, y);
  }

  function line(ctx, x1, y1, x2, y2, color = rule) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function headerWash(ctx, width, height) {
    const wash = ctx.createLinearGradient(0, 0, width, height);
    wash.addColorStop(0, '#24282c');
    wash.addColorStop(0.4, '#343d44');
    wash.addColorStop(0.64, '#23282d');
    wash.addColorStop(1, '#181a1e');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, height);
  }

  function brand(ctx, x, y, color) {
    const logo = new Path2D('M8 0h12v4H8zM4 4h8v4H4zm12 0h8v4h-8zM0 8h8v8H0zm8 4h12v4H8zm12 0h8v8h-8zM4 20h8v4H4zm12 0h8v4h-8zM8 24h12v4H8z');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(0.68, 0.68);
    ctx.fillStyle = color;
    ctx.fill(logo);
    ctx.restore();
    write(ctx, 'SeanPixel.', x + 28, y + 15, 19, { color, weight: 750 });
  }

  function marker(ctx, x, y, width, height) {
    const midX = x + width / 2;
    const midY = y + height / 2;
    ctx.beginPath();
    ctx.rect(x, y, width, height);
    ctx.moveTo(x - 9, midY);
    ctx.lineTo(x - 3, midY);
    ctx.moveTo(x + width + 3, midY);
    ctx.lineTo(x + width + 9, midY);
    ctx.moveTo(midX, y - 9);
    ctx.lineTo(midX, y - 3);
    ctx.moveTo(midX, y + height + 3);
    ctx.lineTo(midX, y + height + 9);
    ctx.strokeStyle = '#090b0d';
    ctx.lineWidth = 2.3;
    ctx.stroke();
    ctx.strokeStyle = '#f2f8fb';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function portrait(ctx, image, patch, x, y, height) {
    const width = height * image.naturalWidth / image.naturalHeight;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, width, height);
    ctx.clip();
    ctx.drawImage(image, x, y, width, height);
    const scale = height / image.naturalHeight;
    marker(ctx, x + patch.left * scale, y + patch.top * scale, patch.width * scale, patch.height * scale);
    ctx.restore();
    return width;
  }

  function detail(ctx, image, patch, x, y, maxSide) {
    const scale = maxSide / Math.max(patch.width, patch.height);
    const width = patch.width * scale;
    const height = patch.height * scale;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, patch.left, patch.top, patch.width, patch.height, x, y, width, height);
    ctx.strokeStyle = rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 0.5, y - 0.5, width + 1, height + 1);
    ctx.restore();
  }

  // Wrap even a long unspaced name without cutting a grapheme or squeezing its glyphs.
  function recipient(ctx, name, x, top, width, maxSize, maxHeight) {
    const characters = typeof Intl.Segmenter === 'function'
      ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(name), part => part.segment)
      : Array.from(name);
    let size = maxSize;
    let lines;
    do {
      ctx.font = '650 ' + size + 'px ' + sans;
      lines = [''];
      for (const character of characters) {
        const last = lines.length - 1;
        const next = lines[last] + character;
        if (lines[last] && ctx.measureText(next).width > width) lines.push(character);
        else lines[last] = next;
      }
      if (size * 1.18 * lines.length <= maxHeight || size <= 8) break;
      size -= 1;
    } while (size > 0);
    lines.forEach((value, i) => write(ctx, value.trim(), x, top + size * (0.94 + 1.18 * i),
      size, { weight: 650 }));
  }

  function labels(ctx, label, value, x, y) {
    write(ctx, label, x, y, 12, { color: muted });
    write(ctx, value, x, y + 24, 17, { family: mono, weight: 600 });
  }

  function certificate(ctx, record, image, data) {
    const { id, date, hex, patch } = data;
    headerWash(ctx, 1000, 65);
    brand(ctx, 45, 30, ink);
    write(ctx, 'CERTIFICATE OF ADOPTION', 955, 44, 13, { color: ink, family: mono, align: 'right' });
    line(ctx, 45, 65, 955, 65, silverEdge);

    const photoWidth = portrait(ctx, image, patch, 45, 95, 536);
    write(ctx, 'SEAN / PORTRAIT', 45, 653, 11, { family: mono, color: muted });
    write(ctx, image.naturalWidth + ' × ' + image.naturalHeight, 45 + photoWidth, 653, 11,
      { family: mono, color: muted, align: 'right' });

    const left = 340;
    write(ctx, '照片碎片認養證書', left - 3, 172, 65, { weight: 750 });
    write(ctx, '碎片編號', left, 233, 15, { color: muted });
    write(ctx, '#' + id, left - 6, 319, 94, { family: mono, weight: 750, color: ice });
    line(ctx, left, 342, 955, 342);
    write(ctx, '原照碎片 ' + (patch.index + 1) + ' / ' + window.SeanGrains.count, left, 380, 14, { color: muted });
    detail(ctx, image, patch, left, 396, 208);
    write(ctx, patch.width + ' × ' + patch.height + ' PX', left, 630, 16, { family: mono, color: muted });
    const detailsLeft = 583;
    write(ctx, '認養人', detailsLeft, 380, 14, { color: muted });
    recipient(ctx, record.name, detailsLeft, 392, 372, 40, 84);
    line(ctx, detailsLeft, 490, 955, 490);
    labels(ctx, '照片座標 X / Y', record.x + ' / ' + record.y, detailsLeft, 518);
    labels(ctx, '認養日期', date, 785, 518);
    labels(ctx, '中心色', hex, detailsLeft, 601);
    line(ctx, 45, 680, 955, 680, silverEdge);
  }

  function card(ctx, record, image, data) {
    const { id, date, hex, rgb, patch } = data;
    headerWash(ctx, 440, 55);
    brand(ctx, 22, 19, ink);
    write(ctx, 'PIXEL CARD', 418, 35, 13, { color: ink, family: mono, align: 'right' });
    write(ctx, '照片碎片收藏卡', 21, 112, 40, { weight: 750 });
    line(ctx, 22, 131, 418, 131, silverEdge);
    write(ctx, '原照定位', 22, 156, 12, { color: muted });
    write(ctx, '碎片 ' + (patch.index + 1) + ' / ' + window.SeanGrains.count, 214, 156, 12, { color: muted });
    write(ctx, patch.width + ' × ' + patch.height + ' PX', 418, 156, 11, { color: muted, family: mono, align: 'right' });

    portrait(ctx, image, patch, 22, 168, 379);
    detail(ctx, image, patch, 214, 168, 204);
    labels(ctx, '碎片左上角 X / Y', patch.left + ' / ' + patch.top, 214, 408);
    line(ctx, 214, 457, 418, 457);
    write(ctx, '中心色', 214, 482, 12, { color: muted });
    write(ctx, hex, 213, 514, 27, { family: mono, weight: 650 });
    write(ctx, 'RGB  ' + rgb, 214, 538, 13, { family: mono, color: muted });

    line(ctx, 22, 566, 418, 566, silverEdge);
    write(ctx, '#' + id, 19, 632, 64, { family: mono, weight: 750, color: ice });
    if (date) {
      write(ctx, '認養人', 22, 662, 12, { color: muted });
      recipient(ctx, record.name, 22, 670, 396, 30, 68);
    } else {
      write(ctx, '原始影像', 22, 662, 12, { color: muted });
      write(ctx, 'Sean 的肖像', 22, 700, 30, { weight: 650 });
    }
    line(ctx, 22, 744, 418, 744);
    labels(ctx, '照片座標 X / Y', record.x + ' / ' + record.y, 22, 766);
    if (date) labels(ctx, '認養日期', date, 214, 766);
    else labels(ctx, '影像尺寸', image.naturalWidth + ' × ' + image.naturalHeight, 214, 766);
  }

  function render(kind, record, image, hex) {
    const isCard = kind === 'card';
    const hasOwner = Boolean(record.name && record.date);
    if (!isCard && !hasOwner) throw new TypeError('認養證書需要認養人與日期');
    const canvas = document.createElement('canvas');
    const width = isCard ? 440 : 1000;
    const height = isCard ? 811 : 707;
    const scale = 3;
    canvas.width = width * scale;
    canvas.height = height * scale;
    canvas.setAttribute('role', 'img');
    const owner = hasOwner ? record.name + ' 的' : '';
    const patch = window.SeanGrains.cellAt(record.x, record.y);
    canvas.setAttribute('aria-label', owner + '照片碎片' + (isCard ? '收藏卡' : '認養證書') +
      '，編號 ' + record.id + '，座標 ' + record.x + '、' + record.y +
      '，原照片段 ' + patch.width + ' × ' + patch.height + ' 像素');
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, width, height);
    const data = {
      id: String(record.id).padStart(6, '0'), patch,
      date: hasOwner ? new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit'
      }).format(new Date(record.date)) : null,
      hex: hex.toUpperCase(),
      rgb: [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')
    };
    if (isCard) card(ctx, record, image, data);
    else certificate(ctx, record, image, data);
    return canvas;
  }

  function preview(artwork, id, fragment) {
    const view = document.querySelector('#certificate-preview-template').content.firstElementChild.cloneNode(true);
    const stage = view.querySelector('.certificate-stage');
    const object = view.querySelector('.certificate-object');
    const front = view.querySelector('.certificate-front');
    const back = view.querySelector('.certificate-back');
    const flip = view.querySelector('.certificate-flip');
    const reset = view.querySelector('.certificate-reset');
    front.append(artwork);
    fragment.setAttribute('aria-hidden', 'true');
    back.querySelector('.certificate-detail').append(fragment);
    back.querySelector('b').textContent = '#' + String(id).padStart(6, '0');
    back.querySelector('small').textContent = fragment.width + ' × ' + fragment.height + ' PX';

    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let pitch = reducedMotion ? 0 : 4;
    let yaw = reducedMotion ? 0 : -7;
    let drag = null;

    function orient(animate = false) {
      const reversed = Math.cos(yaw * Math.PI / 180) < 0;
      object.classList.toggle('is-turning', animate);
      object.style.setProperty('--pitch', pitch + 'deg');
      object.style.setProperty('--yaw', yaw + 'deg');
      object.style.setProperty('--shine', (50 + 45 * Math.sin(yaw * Math.PI / 180)) + '%');
      front.setAttribute('aria-hidden', String(reversed));
      back.setAttribute('aria-hidden', String(!reversed));
      flip.textContent = reversed ? '翻到正面' : '翻到背面';
      reset.disabled = pitch === 0 && yaw % 180 === 0;
    }

    function face(angle) {
      yaw = angle + 360 * Math.round((yaw - angle) / 360);
      pitch = 0;
      orient(true);
    }

    stage.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || drag) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, pitch, yaw };
      stage.setPointerCapture(event.pointerId);
      stage.classList.add('is-held');
    });
    stage.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.id) return;
      yaw = drag.yaw + (event.clientX - drag.x) * 230 / stage.clientWidth;
      pitch = Math.max(-44, Math.min(44, drag.pitch - (event.clientY - drag.y) * 95 / stage.clientHeight));
      orient();
    });
    function release(event) {
      if (!drag || event.pointerId !== drag.id) return;
      drag = null;
      stage.classList.remove('is-held');
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      stage.addEventListener(type, release);
    }
    stage.addEventListener('keydown', event => {
      switch (event.key) {
        case 'ArrowLeft': yaw -= 15; break;
        case 'ArrowRight': yaw += 15; break;
        case 'ArrowUp': pitch = Math.min(44, pitch + 10); break;
        case 'ArrowDown': pitch = Math.max(-44, pitch - 10); break;
        case 'Home': face(0); event.preventDefault(); return;
        default: return;
      }
      event.preventDefault();
      orient(true);
    });
    flip.addEventListener('click', () => face(back.getAttribute('aria-hidden') === 'true' ? 180 : 0));
    reset.addEventListener('click', () => face(back.getAttribute('aria-hidden') === 'true' ? 0 : 180));
    orient();
    return view;
  }

  window.SeanCertificate = Object.freeze({ render, preview });
})();
