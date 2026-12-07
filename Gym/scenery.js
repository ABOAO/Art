(() => {
  'use strict';

  const VIEW_WIDTH = 360;
  const HEIGHT = 168;
  const FLOOR = 144;
  const scenes = new WeakMap();
  const blocks = new Map();

  function surface(width, height = HEIGHT) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  function rect(ctx, color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  // Rasterize silhouettes into whole-pixel strips, including their diagonal edges.
  function shape(ctx, color, points, step = 1) {
    const rows = points.map(point => point[1]);
    const top = Math.floor(Math.min(...rows));
    const bottom = Math.ceil(Math.max(...rows));
    ctx.fillStyle = color;
    for (let y = top; y < bottom; y += step) {
      const mid = y + step / 2;
      const cuts = [];
      let a = points.at(-1);
      for (const b of points) {
        if ((a[1] <= mid) !== (b[1] <= mid)) {
          cuts.push(a[0] + (b[0] - a[0]) * (mid - a[1]) / (b[1] - a[1]));
        }
        a = b;
      }
      cuts.sort((left, right) => left - right);
      for (let i = 0; i + 1 < cuts.length; i += 2) {
        const x = Math.round(cuts[i] / step) * step;
        const end = Math.round(cuts[i + 1] / step) * step;
        ctx.fillRect(x, y, end - x, step);
      }
    }
  }

  function rng(seed) {
    return (min, max) => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return min + Math.floor(seed / 4294967296 * (max - min + 1));
    };
  }

  function sky(ctx, colors) {
    const gradient = ctx.createLinearGradient(0, 0, 0, FLOOR);
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
    rect(ctx, gradient, 0, 0, ctx.canvas.width, HEIGHT);
  }

  function star(ctx, x, y, color, highlight) {
    rect(ctx, color, x - 2, y, 5, 1);
    rect(ctx, color, x, y - 2, 1, 5);
    rect(ctx, highlight, x, y, 1, 1);
  }

  function leafCluster(ctx, x, y, w, h, color, light, speckles = 9) {
    const random = rng(239 + Math.round(x * x + y));
    const points = [[0,.5],[.07,.5],[.07,.3],[.19,.3],[.19,.15],[.31,.15],[.31,.06],
      [.47,.06],[.47,0],[.59,0],[.59,.12],[.72,.12],[.72,.22],[.85,.22],[.85,.35],
      [.94,.35],[.94,.5],[1,.5],[1,.74],[.92,.74],[.92,.86],[.77,.86],[.77,.94],
      [.60,.94],[.60,1],[.43,1],[.43,.92],[.27,.92],[.27,.83],[.12,.83],[.12,.72],[0,.72]];
    shape(ctx, color, points.map(([dx,dy]) => [x + w * dx, y + h * dy]));
    for (let i = 0; i < speckles; i++) {
      const dx = x + w * random(23, 77) / 100;
      const dy = y + h * random(26, 60) / 100;
      rect(ctx, light, dx, dy, random(2, 5), 1);
      rect(ctx, light, dx - 1, dy + 1, 3, 1);
    }
  }

  function tree(ctx, x, base, height, colors) {
    const [trunk, bark, leaves, light] = colors;
    const y = base - height;
    const width = Math.max(4, Math.round(height * .08));
    shape(ctx, trunk, [[x - width,base],[x - 2,base - 8],[x - 3,y + 19],[x - 19,y + 7],
      [x - 17,y + 5],[x - 1,y + 14],[x + 3,y + 1],[x + 5,y],[x + 3,y + 19],
      [x + 18,y + 10],[x + 19,y + 12],[x + 4,y + 25],[x + width - 2,base - 6],[x + width + 4,base]]);
    rect(ctx, bark, x + 1, y + 29, 2, height - 40);
    rect(ctx, bark, x - 1, y + height * .71, 1, 7);
    leafCluster(ctx, x - height * .41, y - 14, height * .6, height * .28, leaves, light);
    leafCluster(ctx, x - 2, y - 10, height * .45, height * .23, leaves, light);
  }

  function mushroom(ctx, x, base, size, cap, shade, spots) {
    ctx.save();
    ctx.translate(x, base);
    function paint(color, points) {
      shape(ctx, color, points.map(([a,b]) => [a * size, b * size]));
    }
    paint('#638867',[[-.22,0],[-.12,-.15],[-.04,-.64],[.09,-.62],[.07,-.35],[.10,-.1],[.22,0]]);
    paint('#d4c99b',[[-.16,-.01],[-.07,-.12],[-.02,-.63],[.06,-.62],[.015,-.35],[.05,-.1],[.13,-.01]]);
    paint('#eee0ae',[[-.09,-.06],[-.03,-.32],[-.02,-.55],[.015,-.55],[-.005,-.30],[-.015,-.13]]);
    paint(shade,[[-.52,-.56],[-.51,-.64],[-.39,-.78],[-.20,-.92],[-.08,-.99],[.09,-1],
      [.25,-.89],[.4,-.77],[.53,-.62],[.51,-.56],[.30,-.51],[0,-.5],[-.27,-.51]]);
    paint('#e9b49b',[[-.49,-.59],[-.28,-.61],[.04,-.60],[.46,-.61],[.49,-.57],
      [.29,-.54],[-.01,-.52],[-.27,-.54]]);
    paint(cap,[[-.5,-.61],[-.38,-.76],[-.19,-.91],[-.06,-.97],[.08,-.98],[.25,-.87],
      [.46,-.69],[.49,-.62],[.32,-.64],[.17,-.61],[-.04,-.63],[-.21,-.60],[-.34,-.64]]);
    paint('rgba(252,186,126,.28)',[[-.43,-.68],[-.27,-.84],[-.06,-.97],[.05,-.97],
      [-.12,-.90],[-.20,-.82],[-.26,-.82],[-.37,-.7]]);
    paint('rgba(105,56,75,.19)',[[.13,-.93],[.26,-.85],[.45,-.69],[.48,-.63],
      [.32,-.65],[.29,-.73],[.25,-.73],[.20,-.82],[.15,-.84]]);
    const patches = [[-.22,-.79,.12],[-.03,-.92,.105],[.20,-.79,.10],[-.35,-.68,.075],[.025,-.72,.08],[.34,-.68,.065]];
    for (const [sx,sy,sw] of patches) {
      rect(ctx, spots, sx * size, sy * size, Math.max(2, sw * size), Math.max(1, .035 * size));
      rect(ctx, spots, sx * size + 1, sy * size - 1, Math.max(1, sw * size - 2), 1);
    }
    for (let i = -2; i <= 2; i++) {
      rect(ctx, shade, i * .12 * size, -.57 * size, Math.max(1, .03 * size), 1);
    }
    ctx.restore();
  }

  function groveFar(ctx, width) {
    sky(ctx, ['#7dbb9b','#d8dc9c','#f3dda4','#8fc5a0']);
    const random = rng(157);
    for (let x = -24; x < width + 45; x += random(31, 58)) {
      tree(ctx, x, 140, random(75, 122), ['#9ebf98','#b5cba0','#a3c69b','#b7d1a6']);
    }
    for (let x = 55; x < width + 50; x += 151) {
      shape(ctx, 'rgba(255,248,178,.24)', [[x,0],[x + 11,0],[x - 34,114],[x - 63,133]], 2);
      shape(ctx, 'rgba(255,246,176,.15)', [[x + 23,0],[x + 27,0],[x - 7,99],[x - 17,103]], 2);
    }
  }

  function groveMiddle(ctx, width) {
    const random = rng(568);
    for (let x = -15; x < width + 45; x += random(70, 102)) {
      tree(ctx, x, 144, random(113, 150), ['#629784','#78aa8f','#6da982','#8fbe8b']);
    }
    for (let x = -25; x < width; x += random(27, 43)) {
      leafCluster(ctx, x, random(113, 126), random(44, 59), 30, '#79ac89', '#96bb85');
    }
    const caps = [
      ['#c96960','#975c5c','#f9d69d'], ['#daa361','#a58262','#fae1a3'],
      ['#b57781','#936377','#f3c4ae']
    ];
    const mushrooms = [[45,78,0],[82,42,1],[152,49,2],[171,29,1],[261,89,1],[284,57,0],
      [333,32,2],[397,66,0],[418,35,1],[462,48,2],[501,28,0]];
    for (const [x,size,color] of mushrooms) {
      mushroom(ctx, x, 144, size, ...caps[color]);
    }
    for (let x = -18; x < width + 18; x += random(18, 29)) {
      leafCluster(ctx, x, random(129, 138), random(22, 40), 18, '#568c70', '#83ae7a', 3);
    }
    for (let x = -30; x < width + 42; x += random(34, 53)) {
      const y = random(-19, -10);
      leafCluster(ctx, x, y + 3, 66, random(24, 36), '#437e6b', '#579777', 7);
      leafCluster(ctx, x + 6, y - 2, 58, 26, '#568f70', '#78ab78', 9);
      if (random(0, 2) === 0) {
        rect(ctx, '#548b6b', x + 26, y + 21, 1, 14);
        rect(ctx, '#78aa79', x + 24, y + 28, 2, 3);
      }
    }
    for (let i = 0; i < width / 8; i++) {
      const x = random(0,width), y = random(20,130);
      rect(ctx, '#f7e4a1', x, y, random(1,2), 1);
    }
  }

  function crystal(ctx, x, y, w, h, lean, palette) {
    const [outline, shadow, mid, light, glint] = palette;
    const tip = x + lean;
    shape(ctx, outline, [[x - w / 2,y],[tip - w / 2,y - h * .72],[tip,y - h],
      [tip + w / 2 + 1,y - h * .72],[x + w / 2,y]]);
    shape(ctx, mid, [[x - w / 2 + 1,y - 1],[tip - w / 2 + 1,y - h * .71],
      [tip,y - h + 2],[tip + 1,y - h * .67],[x + 1,y - 1]]);
    shape(ctx, shadow, [[x + 1,y - 1],[tip + 1,y - h * .67],[tip + w / 2,y - h * .71],[x + w / 2 - 1,y - 1]]);
    shape(ctx, light, [[tip - w / 2 + 1,y - h * .71],[tip,y - h + 1],[tip + w / 2,y - h * .72],[tip + 1,y - h * .64]]);
    shape(ctx, glint, [[tip - w / 2 + 1,y - h * .7],[tip - w / 2 + 3,y - h * .68],
      [x - w / 2 + 2,y - h * .16],[x - w / 2 + 1,y - h * .15]]);
  }

  const amethyst = ['#48325e','#634567','#956bb4','#bf96cf','#d2abda'];
  const aquamarine = ['#284e62','#356976','#59a7ac','#83cbcb','#b4e5d2'];

  function cavernFar(ctx, width) {
    sky(ctx, ['#363654','#514d70','#73808d','#446d7f']);
    const random = rng(809);
    for (let x = 29; x < width + 40; x += 103) {
      const y = random(32,52);
      shape(ctx,'rgba(134,138,161,.17)',[[x - 26,y + 16],[x - 5,y + 2],[x + 3,y],
        [x + 28,y + 5],[x + 37,y + 17],[x + 17,y + 9],[x + 3,y + 5]]);
    }
    for (let x = -30; x < width + 25; x += random(28,49)) {
      const w = random(12, 30), h = random(21, 63);
      shape(ctx, '#454661', [[x,-1],[x + w + 15,-1],[x + w / 2 + 7,13],
        [x + w / 2 + 4,h - 6],[x + w / 2,h],[x + w / 2 - 4,h - 9],[x + w / 2 - 7,19]]);
      crystal(ctx, x, 130, 20, random(32,61), random(-13,12), ['#627387','#677c89','#708797','#8099a1','#849ea5']);
    }
    for (let x = 93; x < width + 42; x += 226) {
      shape(ctx, '#708d9b', [[x - 20,123],[x - 15,103],[x - 14,82],[x - 6,72],[x - 3,59],
        [x + 5,54],[x + 14,64],[x + 16,77],[x + 21,81],[x + 23,104],[x + 29,124]]);
      shape(ctx, '#9ab6b7', [[x - 8,124],[x - 4,89],[x + 1,83],[x + 2,66],[x + 5,60],
        [x + 10,67],[x + 10,84],[x + 16,91],[x + 16,124]]);
      rect(ctx, '#bed2c8', x + 3, 84, 2, 38);
      rect(ctx, '#95b7bb', x - 22, 124, 62, 2);
      rect(ctx, '#91aeb5', x - 13, 128, 28, 1);
    }
  }

  function cavernMiddle(ctx, width) {
    const random = rng(997);
    for (let x = -25; x < width; x += random(27, 40)) {
      const h = random(14,40), w = random(34,52);
      shape(ctx, '#383749', [[x,-1],[x + w,-1],[x + w - 4,9],[x + w / 2 + 4,16],
        [x + w / 2,h],[x + w / 2 - 4,h - 4],[x + w / 2 - 5,15],[x + 6,18],[x,8]],2);
      shape(ctx, '#505066', [[x + 3,6],[x + w - 4,1],[x + w - 9,6],[x + w / 2 + 1,11],
        [x + w / 2,h - 4],[x + w / 2 - 2,12]],2);
      rect(ctx, '#636477', x + 4, 6, 5, 1);
      rect(ctx, '#636477', x + 8, 5, 5, 1);
      if (x % 3 === 0) {
        shape(ctx, '#7986a1', [[x + 2,10],[x + 8,11],[x + 7,18],[x + 4,24],[x + 3,16]]);
        rect(ctx,'#a2abc0',x + 4,13,1,6);
      }
    }
    for (let x = -5; x < width + 30; x += random(75, 108)) {
      const y = random(133,142);
      const palette = random(0,1) ? amethyst : aquamarine;
      crystal(ctx, x - 9, y, 9, 24, -10, palette);
      crystal(ctx, x, y, 18, random(39,55), -4, palette);
      crystal(ctx, x + 10, y + 1, 11, 31, 10, palette);
      crystal(ctx, x + 18, y + 2, 7, 15, 7, palette);
      star(ctx, x - 6, y - 46, '#b4c9c9','#dfdfcb');
    }
    // Old adits and their suspended lamps sit behind the walkable surfaces.
    for (let x = 137; x < width + 21; x += 217) {
      const y = 111;
      shape(ctx, '#3b4354', [[x,144],[x + 1,y - 4],[x + 6,y - 5],[x + 6,144]]);
      shape(ctx, '#3b4354', [[x + 30,144],[x + 27,y - 5],[x + 32,y - 4],[x + 36,144]]);
      rect(ctx, '#5e5660', x - 3, y - 6, 40, 5);
      rect(ctx, '#8c746d', x - 2, y - 6, 37, 1);
      rect(ctx, '#70616a', x + 3, y, 1, 24);
      rect(ctx, '#554551', x + 17, y - 2, 1, 7);
      rect(ctx, '#805c57', x + 15, y + 4, 5, 6);
      rect(ctx, '#eebc79', x + 16, y + 5, 3, 3);
    }
    for (let x = -13; x < width + 20; x += random(14, 26)) {
      const y = random(130,139);
      shape(ctx, '#464a60', [[x,FLOOR],[x + 3,y + 3],[x + 11,y],[x + 17,y + 3],[x + 24,FLOOR]]);
      rect(ctx, '#68677a', x + 7, y + 2, 6, 1);
    }
  }

  function tower(ctx, x, bottom, width, height, palette, banner = false) {
    const [dark, stone, trim, roof, window] = palette;
    const y = bottom - height;
    rect(ctx, dark, x, y, width, height);
    rect(ctx, stone, x + 2, y + 1, Math.round(width * .58), height - 1);
    for (let dx = 0; dx < width; dx += 6) rect(ctx, stone, x + dx, y - 3, Math.min(3, width - dx), 4);
    rect(ctx, trim, x - 1, y + 3, width + 2, 2);
    const middle = x + Math.floor(width / 2);
    shape(ctx, roof, [[x - 4,y],[x - 1,y - 3],[middle - 4,y - 13],
      [middle,y - 21],[middle + 4,y - 13],[x + width + 1,y - 3],[x + width + 4,y]]);
    shape(ctx, trim, [[x - 3,y - 1],[middle - 2,y - 17],[middle,y - 20],[middle - 1,y - 11],[x + 3,y - 1]]);
    if (banner) {
      rect(ctx, dark, middle, y - 31, 1, 12);
      shape(ctx, '#ba7b87', [[middle + 1,y - 31],[middle + 12,y - 30],[middle + 8,y - 27],
        [middle + 13,y - 26],[middle + 1,y - 26]]);
    }
    for (let wy = y + 12; wy < bottom - 8; wy += 14) {
      for (let wx = x + 4; wx < x + width - 3; wx += 8) {
        rect(ctx, dark, wx - 1, wy - 1, 4, 5);
        rect(ctx, window, wx, wy, 2, 3);
        rect(ctx, window, wx + 1, wy - 1, 1, 1);
      }
    }
  }

  function citadelFar(ctx, width) {
    sky(ctx, ['#37446d','#656998','#b08aab','#f0b5a1']);
    const random = rng(507);
    for (let i = 0; i < width * .2; i++) {
      const x = random(0,width), y = random(2,86);
      if (i % 13 === 0) star(ctx, x,y,'#bdc5d9','#f7e7cd');
      else rect(ctx, i % 3 ? '#acb2d0' : '#e8d3c5', x,y,1,1);
    }
    const moon = [[0,7],[4,7],[4,3],[10,3],[10,0],[20,0],[20,2],[25,2],[25,5],[28,5],
      [28,9],[31,9],[31,18],[28,18],[28,22],[24,22],[24,25],[17,25],[17,27],[10,27],
      [10,25],[5,25],[5,22],[2,22],[2,18],[0,18]];
    shape(ctx, '#f8dba6', moon.map(([x,y]) => [262 + x, 15 + y]));
    rect(ctx, '#e9c497', 268,32,6,3);
    rect(ctx, '#edcba0', 283,22,4,2);
    rect(ctx, '#edcba0', 276,34,3,2);
    for (let x = -8; x < width + 35; x += random(38,64)) {
      const y = random(35,78);
      rect(ctx, '#b09ab1', x,y, random(23,49),2);
      rect(ctx, '#bd9eb4', x + 8,y - 2, random(12,25),2);
    }
    const skyline = ['#7f7191','#947e9a','#a58ca2','#81738f','#e3bdab'];
    for (let x = -14; x < width + 24; x += random(28,46)) {
      const y = random(88,108), w = random(20,32);
      rect(ctx, '#8b7993', x - 4,y + 13,w + 18,144 - y);
      rect(ctx, '#a18ba0', x - 4,y + 13,w + 18,1);
      tower(ctx, x, 144, w, 144 - y, skyline);
    }
  }

  function citadelMiddle(ctx, width) {
    const pal = ['#4f4e70','#6c6480','#98819b','#585477','#e4b892'];
    for (const x of [-21, 328, 514]) {
      if (x > width) continue;
      rect(ctx, '#71677f', x + 13,105,69,28);
      for (let i = 13; i < 83; i += 8) rect(ctx, '#807489', x + i,102,5,4);
      tower(ctx, x + 1, 140, 21, 57, pal);
      tower(ctx, x + 61, 141, 25, 69, pal, true);
      shape(ctx, '#aa777f', [[x + 33,106],[x + 41,106],[x + 41,122],[x + 37,119],[x + 33,122]]);
      rect(ctx, '#d5a18c', x + 34,107,1,12);
    }
    // The main keep rises above the flanking watchtowers. Its open gate and
    // paired standards are visible from both approaches across the bridge.
    const keepX = 183;
    rect(ctx,'#575775',keepX - 36,96,80,42);
    rect(ctx,'#766c89',keepX - 20,64,43,75);
    rect(ctx,'#645f7d',keepX + 12,64,11,75);
    for (let i = 0; i < 6; i++) rect(ctx,'#80758d',keepX - 20 + i * 7,59,5,7);
    rect(ctx,'#a98b9b',keepX - 22,66,47,2);
    rect(ctx,'#585773',keepX - 22,69,47,2);
    rect(ctx,'#8b7c90',keepX - 19,80,40,2);
    for (let i = 0; i < 3; i++) {
      const x = keepX - 11 + 10 * i;
      rect(ctx,'#4f4e6e',x,74,4,5);
      rect(ctx,'#f2cd9e',x + 1,74,2,3);
    }
    for (const x of [keepX - 14,keepX + 10]) {
      shape(ctx,'#a45f74',[[x,84],[x + 7,84],[x + 7,102],[x + 3,99],[x,102]]);
      rect(ctx,'#eac495',x + 2,89,3,2);
      rect(ctx,'#eac495',x + 3,88,1,4);
    }
    shape(ctx,'#514e67',[[keepX - 7,132],[keepX - 7,109],[keepX - 5,106],
      [keepX - 1,103],[keepX + 3,103],[keepX + 7,106],[keepX + 9,109],[keepX + 9,132]]);
    for (let x = keepX - 4; x <= keepX + 6; x += 3) rect(ctx,'#6d6375',x,108,1,25);
    tower(ctx,keepX - 42,140,20,53,pal);
    tower(ctx,keepX + 25,140,22,57,pal,true);
    rect(ctx, '#66758a', 0,135,width,9);
    const random = rng(419);
    for (let x = 0; x < width; x += random(7,18)) {
      rect(ctx, '#98a0ae', x,random(136,143),random(3,9),1);
    }
    // Bridge bays have open centres, showing the water through their arches.
    for (let x = -7; x < width + 32; x += 33) {
      shape(ctx, '#555369', [[x,121],[x + 33,121],[x + 33,144],[x + 27,144],[x + 27,136],
        [x + 25,131],[x + 21,128],[x + 12,128],[x + 8,131],[x + 6,136],[x + 6,144],[x,144]]);
      rect(ctx, '#a996a0', x,121,33,2);
      rect(ctx, '#817482', x,125,31,1);
      rect(ctx, '#938292', x + 8,129,3,2);
      rect(ctx, '#938292', x + 23,129,3,2);
      rect(ctx, '#b4a2a8', x + 3,117,2,4);
      rect(ctx, '#b4a2a8', x + 3,116,33,1);
    }
  }

  function ground(ctx, theme, width) {
    const random = rng(1933);
    if (theme === 'citadel') {
      rect(ctx, '#4e495e',0,FLOOR,width,24);
      for (let y = FLOOR + 6; y < HEIGHT; y += 6) {
        for (let x = (y % 4 ? -9 : -2); x < width; x += 17) {
          const color = ['#756779','#847582','#716576'][random(0,2)];
          rect(ctx,color,x,y,16,5);
          rect(ctx,'#aa9191',x + 1,y,13,1);
          rect(ctx,'#5f556b',x + 2,y + 4,14,1);
        }
      }
      rect(ctx,'#e1baa5',0,FLOOR,width,2);
      rect(ctx,'#af8d91',0,FLOOR + 2,width,3);
      for (let x = 6; x < width; x += 19) rect(ctx,'#766575',x,FLOOR + 1,1,4);
      return;
    }
    const forest = theme === 'grove';
    const earth = forest ? '#795340' : '#51475e';
    const deep = forest ? '#60433b' : '#403d56';
    const mid = forest ? '#926749' : '#665976';
    const light = forest ? '#b98759' : '#84708d';
    rect(ctx,earth,0,FLOOR,width,24);
    for (let y = FLOOR + 7; y < HEIGHT; y += 5) {
      for (let x = -5; x < width; x += random(8,14)) {
        const w = random(2,8), d = random(0,2);
        rect(ctx, random(0,1) ? mid : deep,x,y + d,w,2);
        if (w > 4) rect(ctx,light,x + 2,y + d - 1,w - 3,1);
      }
    }
    rect(ctx,forest ? '#bad877' : '#b0c3c3',0,FLOOR,width,2);
    rect(ctx,forest ? '#79974c' : '#748499',0,FLOOR + 2,width,2);
    for (let x = -1; x < width; x += random(7,12)) {
      const d = random(1,4);
      rect(ctx,forest ? '#526e45' : '#5d617d',x,FLOOR + 3,7,d);
      rect(ctx,forest ? '#91b15c' : '#90a6ac',x,FLOOR + 2,4,d);
    }
    for (let x = 20; x < width; x += random(45,70)) {
      if (forest) {
        shape(ctx, '#c18b55', [[x,148],[x + 4,148],[x + 9,155],[x + 18,157],
          [x + 22,162],[x + 17,159],[x + 8,157],[x + 6,159],[x + 1,160],[x + 5,156]]);
        for (let i = 0; i < 3; i++) {
          const gx = x + 17 + i * 3, gy = FLOOR - random(2,5);
          rect(ctx,'#799c55',gx,gy,1,FLOOR - gy);
          rect(ctx,'#c5c67d',gx - 2,gy - 1,3,1);
        }
      } else {
        const palette = random(0,1) ? amethyst : aquamarine;
        rect(ctx,palette[3],x,155,2,2);
        rect(ctx,palette[2],x + 2,157,4,1);
        rect(ctx,palette[2],x + 6,158,2,1);
        crystal(ctx,x + 14,FLOOR,4,5,2,palette);
      }
    }
  }

  function mirrorPrairie(ctx, source, top, bottom) {
    const w = source.width, h = bottom - top;
    for (let x = 0; x < ctx.canvas.width; x += w) {
      ctx.save();
      const mirrored = (x / w) % 2 === 1;
      ctx.translate(mirrored ? x + w : x, 0);
      ctx.scale(mirrored ? -1 : 1, 1);
      ctx.drawImage(source,0,top,w,h,0,top,w,h);
      ctx.restore();
    }
  }

  function buildScene(level, prairie) {
    const extent = Math.max(0, level.width - VIEW_WIDTH);
    function layer(factor, draw) {
      const width = VIEW_WIDTH + Math.ceil(extent * factor);
      const canvas = surface(width);
      draw(canvas.getContext('2d'), width);
      return { canvas, factor };
    }
    if (level.theme === 'meadow') {
      return [layer(.35, ctx => mirrorPrairie(ctx,prairie,0,FLOOR)),
        layer(1, ctx => mirrorPrairie(ctx,prairie,FLOOR,HEIGHT))];
    }
    const painters = { grove: [groveFar,groveMiddle], cavern: [cavernFar,cavernMiddle], citadel: [citadelFar,citadelMiddle] };
    const [far, middle] = painters[level.theme];
    return [layer(.18,far), layer(.57,middle), layer(1,(ctx,w) => ground(ctx,level.theme,w))];
  }

  function drawBackdrop(ctx, level, cameraX, grassCanvas) {
    if (!scenes.has(level)) scenes.set(level, buildScene(level,grassCanvas));
    for (const { canvas, factor } of scenes.get(level)) {
      ctx.drawImage(canvas, -Math.round(cameraX * factor), 0);
    }
  }

  // Alternate materials follow the collision rectangle exactly. The original
  // golden question blocks and meadow tiles are rendered by the game itself.
  const masonry = {
    grove: ['#553c39','#815540','#a7764c','#c99766','#e8b67b'],
    cavern: ['#373248','#514961','#736985','#978bab','#bbadc1'],
    citadel: ['#493c55','#65546a','#917b8b','#b89aa3','#d4b7b1']
  };

  function materialTile(ctx, x, y, theme, palette) {
    const [dark, shade, main, light, shine] = palette;
    rect(ctx,dark,x,y,16,16);
    rect(ctx,main,x + 1,y + 1,14,14);
    if (theme === 'grove') {
      for (let row = 0; row < 2; row++) {
        const sy = y + row * 7;
        rect(ctx,light,x + 1,sy + 1,14,1);
        rect(ctx,shade,x + 3,sy + 4,8,1);
        rect(ctx,dark,x + 1,sy + 7,14,1);
        rect(ctx,shine,x + 2,sy + 2,1,1);
        rect(ctx,shade,x + 11,sy + 3,2,1);
      }
      return;
    }
    for (let row = 0; row < 3; row++) {
      const sy = y + 1 + row * 5;
      rect(ctx,light,x + 1,sy,14,1);
      rect(ctx,shade,x + 1,sy + 3,14,1);
      rect(ctx,dark,x + (row === 1 ? 5 : 10),sy,1,4);
    }
    rect(ctx,shine,x + 2,y + 1,4,1);
  }

  function makeBlock(theme, kind, w, h) {
    const canvas = surface(w,h);
    const ctx = canvas.getContext('2d');
    const palette = masonry[theme];
    if (kind === 'pipe') {
      const [dark, shade, face, light, shine] = palette;
      rect(ctx,dark,1,0,w - 2,h);
      rect(ctx,face,3,5,w - 6,h - 5);
      rect(ctx,light,4,5,3,h - 5);
      rect(ctx,shade,w - 8,5,5,h - 5);
      rect(ctx,dark,0,0,w,7);
      rect(ctx,light,1,1,w - 2,4);
      rect(ctx,shine,2,1,w - 5,1);
      rect(ctx,shade,2,5,w - 4,1);
      rect(ctx,dark,3,7,w - 6,1);
      if (theme === 'cavern') {
        rect(ctx,'#7996a4',5,11,2,3);
        rect(ctx,'#9fc2bd',6,10,1,2);
      }
    } else {
      for (let y = 0; y < h; y += 16) {
        for (let x = 0; x < w; x += 16) materialTile(ctx,x,y,theme,palette);
      }
    }
    return canvas;
  }

  function drawBlock(ctx, block, theme) {
    if (!masonry[theme] || !['pipe','brick'].includes(block.kind)) return false;
    const { x, y, w, h, kind } = block;
    const key = [theme,kind,w,h].join('/');
    if (!blocks.has(key)) blocks.set(key,makeBlock(theme,kind,w,h));
    ctx.drawImage(blocks.get(key),x,y);
    return true;
  }

  window.GymScenery = { drawBackdrop, drawBlock };
})();
