(() => {
  'use strict';

  const WIDTH = 360;
  const HEIGHT = 168;
  const FLOOR = 144;
  const HALF_WIDTH = 5;
  const PLAYER_HEIGHT = 21;
  const PHYSICS_STEP = 1 / 120;
  const SPEED = 39;
  const GRAVITY = 360;
  const JUMP_SPEED = 188;
  const CONTACT_TOLERANCE = 0.01;

  function rectangle(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }

  // Fill stepped silhouettes on the native pixel grid, including diagonal edges.
  function silhouette(ctx, points, color, step = 1) {
    const top = Math.min(...points.map(p => p[1]));
    const bottom = Math.max(...points.map(p => p[1]));
    ctx.fillStyle = color;
    for (let y = top; y < bottom; y += step) {
      const row = y + step / 2;
      const intersections = [];
      for (let i = 0; i < points.length; i++) {
        const [x1, y1] = points[i];
        const [x2, y2] = points[(i + 1) % points.length];
        if ((y1 <= row && y2 > row) || (y2 <= row && y1 > row)) {
          intersections.push(x1 + (x2 - x1) * (row - y1) / (y2 - y1));
        }
      }
      intersections.sort((a, b) => a - b);
      for (let i = 0; i < intersections.length; i += 2) {
        const left = Math.round(intersections[i] / step) * step;
        const right = Math.round(intersections[i + 1] / step) * step;
        ctx.fillRect(left, y, right - left, step);
      }
    }
  }

  function randomSource(seed) {
    let value = seed;
    return () => {
      value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  function cloud(ctx, x, y, scale, small = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const shape = small
      ? [[0, 9], [3, 9], [3, 6], [7, 6], [7, 4], [13, 4], [13, 6], [16, 6], [16, 3], [19, 3], [19, 1], [25, 1],
        [25, 3], [28, 3], [28, 6], [32, 6], [32, 7], [36, 7], [36, 9], [39, 9], [39, 11], [32, 11], [32, 12],
        [2, 12], [2, 11], [0, 11]]
      : [[0, 16], [3, 16], [3, 13], [7, 13], [7, 10], [11, 10], [11, 8], [17, 8], [17, 10], [19, 10], [19, 6],
        [22, 6], [22, 3], [26, 3], [26, 1], [34, 1], [34, 3], [38, 3], [38, 6], [41, 6], [41, 9], [44, 9], [44, 7],
        [48, 7], [48, 8], [51, 8], [51, 11], [54, 11], [54, 14], [58, 14], [58, 15], [62, 15], [62, 17], [65, 17],
        [65, 19], [62, 19], [62, 20], [43, 20], [43, 21], [28, 21], [28, 20], [6, 20], [6, 19], [0, 19]];
    silhouette(ctx, shape.map(([a, b]) => [a, b + 1]), '#70bfdd');
    silhouette(ctx, shape, '#bfdfec');
    if (small) {
      silhouette(ctx, [[3, 9], [3, 7], [8, 7], [8, 5], [12, 5], [12, 7], [17, 7], [17, 4], [20, 4], [20, 2], [24, 2],
        [24, 4], [27, 4], [27, 7], [32, 7], [32, 8], [35, 8], [35, 9], [24, 9], [24, 8], [21, 8], [21, 9], [13, 9],
        [13, 10], [5, 10]], '#f4f6e9');
    } else {
      silhouette(ctx, [[3, 16], [3, 14], [8, 14], [8, 11], [12, 11], [12, 9], [16, 9], [16, 11], [20, 11], [20, 7],
        [23, 7], [23, 4], [27, 4], [27, 2], [33, 2], [33, 4], [37, 4], [37, 7], [40, 7], [40, 10], [45, 10], [45, 8],
        [47, 8], [47, 9], [50, 9], [50, 12], [53, 12], [53, 15], [58, 15], [58, 16], [60, 16], [60, 17], [50, 17],
        [50, 16], [45, 16], [45, 14], [40, 14], [40, 15], [36, 15], [36, 17], [28, 17], [28, 15], [22, 15], [22, 14],
        [18, 14], [18, 16], [10, 16], [10, 17], [3, 17]], '#faf8ec');
      rectangle(ctx, 7, 18, 11, 1, '#dceced');
      rectangle(ctx, 36, 18, 13, 1, '#dceced');
    }
    ctx.restore();
  }

  function pine(ctx, x, base, height, light, shadow) {
    const half = Math.max(2, Math.floor(height * 0.31));
    const top = base - height;
    rectangle(ctx, x - 1, base - 4, 3, 4, shadow);
    function crown(width, bottom, tip) {
      silhouette(ctx, [[x, tip], [x + width, bottom], [x - width, bottom]], light);
      silhouette(ctx, [[x, tip + 1], [x + width, bottom], [x + 1, bottom]], shadow);
    }
    crown(half, base - 3, top + Math.floor(height * 0.33));
    crown(Math.max(2, half - 1), base - Math.floor(height * 0.35), top + Math.floor(height * 0.15));
    crown(Math.max(1, half - 2), base - Math.floor(height * 0.53), top);
  }

  function hill(ctx, x, base, w, h, colors, seed) {
    const shape = [[0, 1], [0.06, 0.92], [0.14, 0.83], [0.21, 0.69], [0.28, 0.63], [0.35, 0.48], [0.43, 0.37],
      [0.51, 0.20], [0.59, 0.07], [0.65, 0], [0.72, 0.03], [0.77, 0.13], [0.82, 0.36], [0.87, 0.42], [0.90, 0.56],
      [0.93, 0.61], [1, 1]];
    const points = shape.map(([a, b]) => [Math.round(x + a * w), Math.round(base - h + b * h)]);
    silhouette(ctx, points, colors[0], 2);
    function face(parts, color) {
      silhouette(ctx, parts.map(([a, b]) => [Math.round(x + a * w), Math.round(base - h + b * h)]), color, 2);
    }
    face([[0.67, 0.02], [0.72, 0.04], [0.77, 0.15], [0.82, 0.37], [0.87, 0.44], [0.90, 0.57], [0.93, 0.63],
      [0.99, 1], [0.42, 1], [0.47, 0.84], [0.62, 0.68], [0.61, 0.53], [0.70, 0.37], [0.66, 0.27],
      [0.70, 0.14]], colors[1]);
    const random = randomSource(seed);
    for (let i = 0; i < 48; i++) {
      const row = 0.30 + random() * 0.68;
      const left = 0.65 * (1 - row);
      const a = left + random() * (0.71 - left);
      rectangle(ctx, x + a * w, base - h + row * h, 2 + Math.floor(random() * 4), 1, colors[2]);
    }
  }

  function backdrop() {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d');
    // Soft atmospheric bands maintain a limited pixel-art palette.
    const sky = ctx.createLinearGradient(0, 0, 0, 148);
    sky.addColorStop(0, '#77c9f4');
    sky.addColorStop(0.52, '#9fdef2');
    sky.addColorStop(1, '#e0efa8');
    rectangle(ctx, 0, 0, WIDTH, HEIGHT, sky);
    cloud(ctx, 8, 20, 1);
    cloud(ctx, 112, 36, 1, true);
    cloud(ctx, 210, 11, 1);
    cloud(ctx, 314, 41, 1, true);
    rectangle(ctx, 78, 48, 13, 2, '#c4e9ed');
    rectangle(ctx, 84, 46, 9, 2, '#c4e9ed');
    rectangle(ctx, 191, 33, 7, 1, '#d1ecf0');
    rectangle(ctx, 283, 39, 10, 1, '#c7e9ed');
    // Far peaks, their sunlit facets, and a second ridge above the valley.
    const peaks = [[-4, 109], [16, 99], [33, 79], [42, 72], [49, 77], [62, 92], [79, 79], [94, 65], [102, 60],
      [117, 75], [127, 88], [150, 99], [168, 86], [182, 81], [196, 69], [204, 67], [225, 87], [239, 79], [252, 65],
      [262, 61], [276, 73], [290, 90], [313, 80], [326, 68], [333, 65], [349, 82], [366, 92], [366, 144],
      [-4, 144]];
    silhouette(ctx, peaks, '#a2d8da', 2);
    [
      [[29, 86], [42, 72], [53, 85], [44, 81], [41, 81], [38, 79]],
      [[80, 80], [102, 60], [118, 77], [105, 69], [100, 72], [98, 67]],
      [[183, 83], [203, 67], [218, 83], [206, 77], [201, 73], [199, 78]],
      [[243, 76], [262, 61], [275, 74], [264, 69], [260, 71], [258, 68]],
      [[316, 79], [333, 65], [347, 80], [334, 72], [330, 75], [329, 71]]
    ].forEach(peak => silhouette(ctx, peak, '#c8e7dc', 2));
    silhouette(ctx, [[-2, 120], [18, 106], [37, 110], [62, 95], [76, 92], [94, 103], [117, 88], [130, 85],
      [154, 106], [178, 95], [196, 92], [217, 102], [244, 88], [259, 93], [282, 106], [305, 92], [320, 87],
      [336, 98], [362, 88], [362, 144], [-2, 144]], '#88c9c6', 2);
    hill(ctx, -73, 145, 135, 61, ['#81caaa', '#63b8a2', '#a0d9b1'], 22);
    hill(ctx, 16, 145, 110, 45, ['#87cba6', '#6fb99a', '#a4d7ac'], 25);
    hill(ctx, 96, 145, 119, 50, ['#7bc4ad', '#5eb4a4', '#9ad3b2'], 96);
    hill(ctx, 212, 145, 116, 51, ['#80c8ac', '#68b79e', '#9bd5ad'], 12);
    hill(ctx, 280, 145, 116, 65, ['#74c1aa', '#58ad9a', '#9ad3b5'], 83);
    const flora = randomSource(517);
    for (let x = -3; x < WIDTH + 4; x += 4 + Math.floor(flora() * 4)) {
      const base = 135 + Math.round(4 * Math.sin(x / 23));
      const h = 8 + Math.round(flora() * 7);
      pine(ctx, x, base, h, '#74b99c', '#68af99');
    }
    silhouette(ctx, [[-2, 131], [14, 126], [32, 129], [53, 135], [79, 132], [107, 127], [124, 129], [143, 134],
      [173, 127], [189, 131], [206, 133], [235, 128], [263, 132], [284, 130], [307, 125], [334, 128], [362, 123],
      [362, 145], [-2, 145]], '#58af8b', 2);
    [[0, 137, 26], [7, 137, 20], [15, 137, 13], [43, 139, 12], [50, 139, 16], [91, 141, 19], [98, 141, 13],
      [141, 140, 18], [148, 140, 12], [191, 139, 12], [196, 139, 19], [245, 139, 17], [251, 139, 12], [307, 138, 21],
      [314, 138, 13], [347, 140, 18],
      [356, 140, 23]].forEach(([x, y, h]) => pine(ctx, x, y, h, '#499b79', '#3a9078'));
    silhouette(ctx, [[-2, 136], [7, 132], [18, 134], [34, 139], [54, 138], [70, 135], [80, 138], [104, 142],
      [132, 138], [152, 141], [171, 137], [186, 137], [198, 140], [212, 138], [237, 142], [254, 136], [273, 138],
      [299, 133], [310, 134], [326, 140], [342, 136], [362, 135], [362, 145], [-2, 145]], '#79b957', 2);
    function bush(x, y, w) {
      silhouette(ctx, [[x, y], [x, y - 3], [x + 3, y - 3], [x + 3, y - 6], [x + 6, y - 6], [x + 6, y - 9],
        [x + 11, y - 9], [x + 11, y - 7], [x + 14, y - 7], [x + 14, y - 5], [x + w - 5, y - 5], [x + w - 5, y - 7],
        [x + w - 2, y - 7], [x + w - 2, y - 4], [x + w, y - 4], [x + w, y]], '#3e883e');
      rectangle(ctx, x + 6, y - 8, 5, 2, '#aedf63');
      rectangle(ctx, x + 3, y - 5, 4, 2, '#86c84d');
      rectangle(ctx, x + 11, y - 5, 3, 2, '#70b448');
      rectangle(ctx, x + w - 5, y - 5, 3, 2, '#91cb50');
    }
    [[-7, 144, 24], [42, 144, 18], [122, 144, 21], [184, 144, 18], [294, 144, 20], [339, 144, 24]].forEach(v => bush(...v));
    for (const x of [18, 54, 76, 134, 151, 254, 300, 324]) {
      rectangle(ctx, x, FLOOR - 4, 1, 4, '#4d8f40');
      rectangle(ctx, x - 1, FLOOR - 5, 3, 2, '#fff1a6');
      rectangle(ctx, x, FLOOR - 5, 1, 1, '#f6b43c');
    }
    drawSoil(ctx);
    return canvas;
  }

  function drawSoil(ctx) {
    const random = randomSource(887);
    rectangle(ctx, 0, FLOOR, WIDTH, HEIGHT - FLOOR, '#96512e');
    // Broken beds of ochre and shaded stones below the turf.
    for (let y = FLOOR + 5; y < HEIGHT; y += 5) {
      for (let x = -8; x < WIDTH; x += 6 + Math.floor(random() * 8)) {
        const w = 3 + Math.floor(random() * 7);
        const offset = Math.floor(random() * 3);
        const shades = ['#aa6234', '#bc753c', '#82452e', '#ad693b'];
        rectangle(ctx, x, y + offset, w, 2, shades[Math.floor(random() * shades.length)]);
        if (random() > 0.36) rectangle(ctx, x + 1, y + offset - 1, Math.max(1, w - 3), 1, '#c7864a');
      }
    }
    rectangle(ctx, 0, FLOOR, WIDTH, 6, '#417d30');
    rectangle(ctx, 0, FLOOR, WIDTH, 2, '#c2f270');
    rectangle(ctx, 0, FLOOR + 2, WIDTH, 2, '#80ce45');
    for (let x = -2; x < WIDTH; x += 7) {
      const d = 1 + Math.floor(random() * 4);
      rectangle(ctx, x, FLOOR + 5, 5, d, '#6e4c27');
      rectangle(ctx, x, FLOOR + 4, 4, d, '#417d30');
      rectangle(ctx, x + 1, FLOOR + 3, 2, d, '#65ad36');
      if (random() > 0.4) rectangle(ctx, x + 3, FLOOR, 2, 1, '#e0fa8f');
    }
  }

  // A sprite's rectangles are authored relative to its top-left pixel.
  function spriteBrush(ctx, left, top) {
    return (x, y, width, height, color) => rectangle(ctx, left + x, top + y, width, height, color);
  }

  function brick(ctx, x, y) {
    const fill = spriteBrush(ctx, x, y);
    fill(0, 0, 16, 16, '#643923');
    fill(1, 1, 14, 14, '#a6542e');
    for (const [a, b, w, h] of [[1, 1, 6, 3], [8, 1, 7, 3], [1, 6, 3, 4], [5, 6, 7, 4], [13, 6, 2, 4], [1, 12, 6, 3], [8, 12, 7, 3]]) {
      fill(a, b, w, h, '#c87943');
      fill(a, b, w, 1, '#f2aa62');
      fill(a, b, 1, h, '#e79653');
      if (w > 3) fill(a + 2, b + h - 1, w - 2, 1, '#ae5d36');
    }
    fill(1, 5, 14, 1, '#713c2a');
    fill(1, 11, 14, 1, '#713c2a');
  }

  function bonus(ctx, x, y) {
    const fill = spriteBrush(ctx, x, y);
    fill(1, 0, 14, 16, '#714829');
    fill(0, 1, 16, 14, '#714829');
    fill(1, 1, 14, 14, '#d38521');
    fill(1, 1, 13, 12, '#f7b935');
    fill(2, 1, 11, 1, '#fff28a');
    fill(1, 2, 1, 10, '#ffe46b');
    fill(3, 3, 1, 1, '#bd7a28');
    fill(12, 3, 1, 1, '#bd7a28');
    fill(3, 12, 1, 1, '#ac6425');
    fill(12, 12, 1, 1, '#ac6425');
    const mark = [[6, 3, 4, 1], [5, 4, 6, 2], [5, 6, 2, 1], [9, 6, 2, 1], [8, 7, 2, 1], [7, 8, 2, 2], [7, 11, 2, 2]];
    for (const [a, b, w, h] of mark) fill(a + 1, b + 1, w, h, '#9c5b20');
    for (const [a, b, w, h] of mark) fill(a, b, w, h, '#fff6be');
  }

  function pipe(ctx, x, y, w, h) {
    const fill = spriteBrush(ctx, x, y);
    fill(2, 6, w - 4, h - 6, '#22533a');
    fill(4, 7, w - 8, h - 7, '#4b9f38');
    fill(5, 8, 3, h - 8, '#a3e258');
    fill(8, 8, 2, h - 8, '#7aca43');
    fill(11, 8, 4, h - 8, '#64b93c');
    fill(w - 8, 8, 3, h - 8, '#3e963e');
    fill(w - 5, 8, 1, h - 8, '#347844');
    fill(3, 7, w - 6, 2, '#327d32');
    fill(0, 0, w, 7, '#22533a');
    fill(1, 1, w - 2, 4, '#77c648');
    fill(3, 1, w - 7, 1, '#d0ed7a');
    fill(2, 2, 3, 3, '#adE961');
    fill(6, 2, 2, 3, '#9cdc50');
    fill(w - 7, 2, 3, 4, '#4a9d39');
    fill(w - 4, 2, 3, 4, '#398440');
    fill(1, 5, w - 2, 1, '#438d37');
  }

  function coin(ctx, item, time, index) {
    const phase = (time * 3.1 + index * 0.8) % (Math.PI * 2);
    const x = item.x;
    const y = Math.round(item.y + Math.sin(phase) * 1.1);
    const narrow = Math.cos(phase) < -0.58;
    const w = narrow ? 5 : 8;
    const left = x - Math.floor(w / 2);
    const fill = spriteBrush(ctx, left, y);
    fill(2, -6, w - 4, 13, '#885324');
    fill(1, -5, w - 2, 11, '#885324');
    fill(0, -3, w, 7, '#885324');
    fill(2, -5, w - 4, 11, '#f6ae22');
    fill(1, -3, w - 2, 7, '#ffc73a');
    fill(2, -4, 1, 8, '#fff5a9');
    if (!narrow) {
      fill(3, -5, 2, 1, '#fff3a4');
      fill(5, -3, 1, 7, '#db8e1c');
      fill(3, 4, 2, 1, '#e49621');
    }
    if (Math.cos(phase) > 0.97) {
      rectangle(ctx, left + w + 1, y - 8, 1, 3, '#fff8c2');
      rectangle(ctx, left + w, y - 7, 3, 1, '#fff8c2');
    }
  }

  function flag(ctx, x, time, open) {
    // Raise the pennant and replace its padlock with a check when the exit opens.
    rectangle(ctx, x - 1, 65, 3, FLOOR - 65, '#41695b');
    rectangle(ctx, x - 1, 65, 1, FLOOR - 65, '#e1e6ad');
    rectangle(ctx, x - 2, 62, 5, 4, '#566642');
    rectangle(ctx, x - 1, 61, 3, 4, '#f8c451');
    rectangle(ctx, x - 1, 62, 1, 2, '#fff3a2');
    const top = open ? 66 : 92;
    const wave = Math.sin(time * 4) > 0.25 ? 1 : 0;
    ctx.save();
    ctx.translate(x, top);
    silhouette(ctx, [[2, 0], [12, 0], [18, 2 + wave], [24, 2 + wave], [18, 7], [12, 9 + wave],
      [8, 9], [2, 12]], open ? '#894128' : '#4b4b63');
    silhouette(ctx, [[2, 0], [11, 0], [17, 2 + wave], [21, 2 + wave], [16, 6],
      [10, 8 + wave], [2, 10]], open ? '#fc8050' : '#9291a6');
    rectangle(ctx, 2, 0, 9, 1, open ? '#ffd978' : '#c9c7d0');
    if (open) {
      rectangle(ctx, 5, 4, 2, 2, '#fff3a2');
      rectangle(ctx, 6, 6, 2, 1, '#fff3a2');
      rectangle(ctx, 8, 4, 2, 2, '#fff3a2');
      rectangle(ctx, 10, 2, 2, 2, '#fff3a2');
    } else {
      rectangle(ctx, 6, 2, 4, 1, '#484656');
      rectangle(ctx, 6, 3, 1, 2, '#484656');
      rectangle(ctx, 9, 3, 1, 2, '#484656');
      rectangle(ctx, 5, 5, 6, 3, '#484656');
      rectangle(ctx, 7, 5, 1, 2, '#dedce5');
    }
    ctx.restore();
    rectangle(ctx, x - 4, FLOOR - 3, 9, 3, '#696b4c');
    rectangle(ctx, x - 3, FLOOR - 4, 7, 2, '#b4b997');
  }

  const palette = { K: '#3d322e', R: '#bd3934', r: '#f35340', h: '#ff8560', W: '#fff3cf', o: '#d7834b', s: '#ffbe78', S: '#ffd29a', B: '#784631', b: '#9d6037', l: '#2184bd', n: '#225581', N: '#183a57', y: '#ffc647' };
  const upperBody = [
    '      KKKKKK       ',
    '     KrrrrrrKK     ',
    '    KrrhrrWWrrK    ',
    '   KrrrrrrWrWrrKK  ',
    '   KRRrrrrrWrrrrrK ',
    '   KKKKKKKKKKKKKK  ',
    '    KBBboSSKsK     ',
    '   KBbsBoSSKsKK    ',
    '   KBsssoSSSsSSK   ',
    '    KsoooSBooSSK   ',
    '     KssSBBBBBK    ',
    '      KooSSSSK     ',
    '    KKRRKnnKK      ',
    '   KRrrrlKnrlK     ',
    '  KRrrrRllnlrlK    ',
    '  KWWKRlylllylK    ',
    ' KWsWWKlllllllK    ',
    '  KWWKlNlllllnK    ',
    '   KKKNnnnnnnNK    '
  ];
  const legs = [
    ['     KnnlKKnllK    ', '     KNNnKKnllK    ', '    KBBbbKKbbbKK   ', '    KBBBBKKBBBBBK  ', '    KKKKKKKKKKKKK  '],
    ['   KKnnlK  KllnK   ', '  KBbnnK   KnllK   ', ' KBBBKK     KbbKK  ', ' KBBK       KBBBBK ', '  KK        KKKKKK '],
    ['    KnnllKKllnK    ', '     KnlllKKnK     ', '      KBBbKbbK     ', '      KBBBKBBBK    ', '       KKKKKKKK    ']
  ];

  function runner(ctx, player, time) {
    const moving = player.grounded ? Math.floor(time * 8) % 4 : 1;
    const pose = player.grounded ? [0, 1, 0, 2][moving] : 1;
    const bob = player.grounded && moving === 2 ? 1 : 0;
    ctx.save();
    ctx.translate(Math.round(player.x), Math.round(player.y));
    ctx.scale(player.direction, 1);
    const pixels = [...upperBody, ...legs[pose]];
    pixels.forEach((row, iy) => {
      for (let ix = 0; ix < row.length; ix++) {
        const color = palette[row[ix]];
        if (color) rectangle(ctx, ix - 10, iy - 24 + (iy < 19 ? bob : 0), 1, 1, color);
      }
    });
    ctx.restore();
  }

  function create(canvas, hooks = {}, initialCompleted = 0) {
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const levels = window.GymLevels;
    const campaignTotalCoins = levels.reduce((sum, stage) => sum + stage.coins.length, 0);
    const grassCanvas = backdrop();
    const particles = [];

    let levelIndex, level, previousCoins, previousJumps, cameraX;
    let player, coins, collected, jumps, running, cleared, touchingFlag, pendingJumps, time;
    let lastFrameTime = null;
    let accumulator = 0;
    let frameId = null;
    let disposed = false;

    function getState() {
      return {
        score: (previousCoins + collected) * 100,
        coins: collected,
        totalCoins: coins.length,
        campaignCoins: previousCoins + collected,
        campaignTotalCoins,
        direction: player.direction,
        running,
        jumps,
        cleared,
        won: cleared && levelIndex === levels.length - 1,
        exitOpen: collected === coins.length,
        level: levelIndex + 1,
        levelName: level.name,
        levelCount: levels.length
      };
    }

    function announce() {
      hooks.onUpdate?.(getState());
    }

    function stopClock() {
      if (frameId !== null) cancelAnimationFrame(frameId);
      frameId = null;
      lastFrameTime = null;
      accumulator = 0;
    }

    function loadLevel(index, completedJumps, finished = false) {
      stopClock();
      levelIndex = index;
      level = levels[index];
      previousCoins = levels.slice(0, index).reduce((sum, stage) => sum + stage.coins.length, 0);
      previousJumps = completedJumps;
      const startX = finished ? level.flagX : level.spawnX;
      player = { x: startX, y: FLOOR, velocityY: 0, direction: 1, grounded: true };
      coins = level.coins.map(position => ({ ...position, taken: finished }));
      collected = finished ? coins.length : 0;
      jumps = previousJumps;
      time = 0;
      cameraX = 0;
      running = false;
      cleared = finished;
      touchingFlag = false;
      pendingJumps = 0;
      particles.length = 0;
      render();
      announce();
    }

    function reset() {
      if (!disposed) loadLevel(0, 0);
    }

    function restartLevel() {
      if (!disposed) loadLevel(levelIndex, previousJumps);
    }

    function nextLevel() {
      if (disposed || !cleared || levelIndex + 1 >= levels.length) return false;
      loadLevel(levelIndex + 1, jumps);
      return true;
    }

    function launch() {
      player.velocityY = -JUMP_SPEED;
      player.grounded = false;
      jumps++;
      hooks.onJump?.();
      announce();
    }

    function jump(queueEveryRep = false) {
      if (!running) return false;

      if (player.grounded) {
        launch();
      } else if (queueEveryRep) {
        pendingJumps++;
      } else {
        // A key or touch input buffers at most one jump while airborne.
        pendingJumps = Math.max(1, pendingJumps);
      }
      return true;
    }

    // The runner's position is the centre of his feet. Resolve side impacts
    // before vertical movement so standing on a block never reverses a run.
    function moveHorizontally(dt) {
      const startX = player.x;
      const direction = player.direction;
      const leftEdge = HALF_WIDTH + 1;
      const rightEdge = level.width - HALF_WIDTH - 1;
      let nextX = startX + direction * SPEED * dt;

      if (nextX < leftEdge || nextX > rightEdge) {
        nextX = Math.max(leftEdge, Math.min(rightEdge, nextX));
        player.direction *= -1;
      }
      for (const block of level.obstacles) {
        const bottom = block.y + block.h;
        if (player.y <= block.y + CONTACT_TOLERANCE ||
            player.y - PLAYER_HEIGHT >= bottom - CONTACT_TOLERANCE) continue;

        const right = block.x + block.w;
        if (direction === 1 && startX + HALF_WIDTH <= block.x + CONTACT_TOLERANCE &&
            nextX + HALF_WIDTH >= block.x) {
          nextX = block.x - HALF_WIDTH;
          player.direction = -1;
        }
        if (direction === -1 && startX - HALF_WIDTH >= right - CONTACT_TOLERANCE &&
            nextX - HALF_WIDTH <= right) {
          nextX = right + HALF_WIDTH;
          player.direction = 1;
        }
      }
      player.x = nextX;
      if (direction !== player.direction) announce();
    }

    function moveVertically(dt) {
      const startY = player.y;
      player.velocityY += GRAVITY * dt;
      let nextY = startY + player.velocityY * dt;
      let landingHeight = FLOOR;

      for (const block of level.obstacles) {
        if (player.x + HALF_WIDTH <= block.x || player.x - HALF_WIDTH >= block.x + block.w) {
          continue;
        }
        const bottom = block.y + block.h;
        if (player.velocityY >= 0 && startY <= block.y + CONTACT_TOLERANCE) {
          landingHeight = Math.min(landingHeight, block.y);
        } else if (player.velocityY < 0 && startY - PLAYER_HEIGHT >= bottom - CONTACT_TOLERANCE &&
                   nextY - PLAYER_HEIGHT <= bottom) {
          nextY = bottom + PLAYER_HEIGHT;
          player.velocityY = 0;
        }
      }
      player.grounded = nextY >= landingHeight;
      player.y = player.grounded ? landingHeight : nextY;
      if (player.grounded) {
        player.velocityY = 0;
        if (pendingJumps) {
          pendingJumps--;
          launch();
        }
      }
    }

    function collectCoins() {
      for (const item of coins) {
        const outsideReach = Math.abs(player.x - item.x) > HALF_WIDTH + 4 ||
          player.y < item.y - 6 || player.y - PLAYER_HEIGHT > item.y + 6;
        if (item.taken || outsideReach) continue;

        item.taken = true;
        collected++;
        for (let i = 0; i < 8; i++) {
          const angle = i * Math.PI / 4;
          particles.push({
            x: item.x, y: item.y,
            vx: Math.cos(angle) * 19, vy: Math.sin(angle) * 19 - 8,
            life: 0.38
          });
        }
        hooks.onCollect?.(getState());
        announce();
      }
    }

    function checkFlag() {
      const atFlag = Math.abs(player.x - level.flagX) <= HALF_WIDTH + 2 && player.y >= 61;
      if (atFlag && collected === coins.length) {
        running = false;
        cleared = true;
        pendingJumps = 0;
        announce();
        hooks.onWin?.(getState());
      } else if (atFlag && !touchingFlag) {
        hooks.onLocked?.(getState());
      }
      touchingFlag = atFlag;
    }

    function advance(dt) {
      time += dt;
      moveHorizontally(dt);
      moveVertically(dt);
      collectCoins();
      checkFlag();

      for (let i = particles.length - 1; i >= 0; i--) {
        const particle = particles[i];
        particle.life -= dt;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.vy += 36 * dt;
        if (particle.life <= 0) particles.splice(i, 1);
      }
    }

    function render() {
      // Keep the runner in the middle third when turning back for a missed coin.
      cameraX = Math.min(cameraX, player.x - WIDTH * 0.34);
      cameraX = Math.max(cameraX, player.x - WIDTH * 0.56);
      cameraX = Math.round(Math.max(0, Math.min(level.width - WIDTH, cameraX)));
      const rightEdge = cameraX + WIDTH;
      window.GymScenery.drawBackdrop(ctx, level, cameraX, grassCanvas);
      ctx.save();
      ctx.translate(-cameraX, 0);
      if (level.flagX + 24 >= cameraX && level.flagX - 5 <= rightEdge) {
        flag(ctx, level.flagX, time, collected === coins.length);
      }
      for (const block of level.obstacles) {
        if (block.x + block.w < cameraX || block.x > rightEdge) continue;
        if (window.GymScenery.drawBlock(ctx, block, level.theme)) continue;
        if (block.kind === 'pipe') {
          pipe(ctx, block.x, block.y, block.w, block.h);
          continue;
        }
        for (let dx = 0; dx < block.w; dx += 16) {
          for (let dy = 0; dy < block.h; dy += 16) {
            const special = block.kind === 'bonus' || (block.kind === 'row' && dx === 16);
            const drawTile = special ? bonus : brick;
            drawTile(ctx, block.x + dx, block.y + dy);
          }
        }
      }
      coins.forEach((item, index) => {
        if (!item.taken && item.x + 8 >= cameraX && item.x - 8 <= rightEdge) {
          coin(ctx, item, time, index);
        }
      });
      for (const particle of particles) {
        const bright = particle.life > 0.2;
        rectangle(ctx, particle.x, particle.y, bright ? 2 : 1, 2, bright ? '#fff7b3' : '#ffcc4b');
      }
      runner(ctx, player, time);
      ctx.restore();
    }

    function tick(stamp) {
      frameId = null;
      if (!running || disposed) return;
      if (lastFrameTime !== null) {
        accumulator += Math.min((stamp - lastFrameTime) / 1000, 0.08);
      }
      lastFrameTime = stamp;
      while (accumulator >= PHYSICS_STEP && running) {
        accumulator -= PHYSICS_STEP;
        advance(PHYSICS_STEP);
      }
      render();
      if (running && frameId === null) frameId = requestAnimationFrame(tick);
    }

    function start() {
      if (disposed || running || cleared) return;
      running = true;
      lastFrameTime = null;
      frameId = requestAnimationFrame(tick);
      announce();
    }

    function pause() {
      if (!running) return;
      running = false;
      pendingJumps = 0;
      stopClock();
      announce();
    }

    function destroy() {
      disposed = true;
      running = false;
      stopClock();
    }

    const completed = Number.isInteger(initialCompleted) && initialCompleted >= 0 && initialCompleted <= levels.length
      ? initialCompleted : 0;
    const finished = completed === levels.length;
    loadLevel(finished ? levels.length - 1 : completed, 0, finished);
    return { start, pause, reset, restartLevel, nextLevel, jump, getState, destroy };
  }

  window.GymGame = { create };
})();
