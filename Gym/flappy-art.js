(() => {
  'use strict';

  const WIDTH = 360;
  const HEIGHT = 168;
  const TILE = 512;
  let layers;

  function surface(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  function rect(ctx, color, x, y, width, height) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), width, height);
  }

  // Integer scan lines keep very small mountain ridges and cloud edges crisp.
  function polygon(ctx, color, points) {
    ctx.fillStyle = color;
    const ys = points.map(p => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y < Math.ceil(Math.max(...ys)); y++) {
      const cuts = [];
      const mid = y + 0.5;
      let previous = points.at(-1);
      for (const p of points) {
        if ((previous[1] <= mid) !== (p[1] <= mid)) {
          cuts.push(previous[0] + (mid - previous[1]) * (p[0] - previous[0]) / (p[1] - previous[1]));
        }
        previous = p;
      }
      cuts.sort((a, b) => a - b);
      for (let i = 0; i < cuts.length; i += 2) {
        const x = Math.round(cuts[i]);
        ctx.fillRect(x, y, Math.round(cuts[i + 1]) - x, 1);
      }
    }
  }

  function ellipse(ctx, color, x, y, rx, ry) {
    for (let dy = -ry; dy <= ry; dy++) {
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2)));
      rect(ctx, color, x - half, y + dy, 2 * half + 1, 1);
    }
  }

  function makeSky() {
    const layer = surface(WIDTH, HEIGHT);
    const ctx = layer.getContext('2d');
    const sky = ctx.createLinearGradient(0, 0, 0, 141);
    sky.addColorStop(0, '#70afc7');
    sky.addColorStop(.30, '#a3d4db');
    sky.addColorStop(.62, '#f8dcbc');
    sky.addColorStop(1, '#f4c6a0');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ellipse(ctx, '#f8e5c2', 246, 64, 22, 22);
    ellipse(ctx, '#fff5d6', 246, 64, 18, 18);
    rect(ctx, '#ffecca', 226, 69, 39, 2);
    rect(ctx, '#f6dfbb', 230, 76, 29, 2);
    return layer;
  }

  // A cloud is a stack of sunlit lobes above a flat, shaded shelf.
  function cloud(ctx, x, y, scale, distant = false) {
    const colors = distant ? ['#dabbac', '#f1cdb3', '#ffe3c4', '#ffe9ce'] :
      ['#b9c7c9', '#e5d8c8', '#fff0d4', '#fff5df'];
    const shape = (color, points) => polygon(ctx, color, points.map(([px, py]) => [x + px * scale, y + py * scale]));
    shape(colors[0], [[0,12],[4,11],[5,9],[11,9],[13,6],[19,6],[20,3],[24,3],
      [26,0],[33,0],[35,2],[38,2],[41,6],[47,6],[51,9],[56,9],[57,11],
      [65,11],[66,13],[57,14],[45,14],[42,16],[18,16],[16,15],[3,15]]);
    shape(colors[2], [[0,12],[5,11],[5,9],[12,9],[14,6],[19,6],[21,3],[25,3],
      [27,0],[33,0],[36,3],[38,3],[41,7],[47,7],[51,10],[56,10],[58,12],
      [44,12],[42,13],[24,13],[20,12],[12,13],[0,13]]);
    shape(colors[1], [[8,12],[14,10],[20,10],[23,7],[28,7],[31,5],[34,5],[36,8],
      [39,9],[42,11],[47,11],[47,12],[34,12],[31,10],[24,10],[22,12]]);
    rect(ctx, colors[3], x + 26 * scale, y + scale, Math.ceil(7 * scale), Math.max(1, Math.round(scale)));
  }

  function makeMountains() {
    const layer = surface(TILE, HEIGHT);
    const ctx = layer.getContext('2d');
    for (const [x,y,s] of [[12,34,.70],[98,13,.65],[162,54,.46],[267,32,.86],
      [375,15,.56],[431,53,.72]]) cloud(ctx,x,y,s);

    const far = [[0,111],[15,102],[26,105],[47,96],[53,97],[68,89],[79,94],[91,90],
      [99,92],[125,75],[134,76],[141,68],[149,73],[163,75],[178,90],[190,85],
      [211,91],[226,86],[246,91],[261,82],[270,83],[291,63],[301,68],[309,68],
      [332,86],[340,85],[353,94],[366,87],[376,89],[399,73],[410,77],[416,75],
      [440,97],[454,96],[471,107],[487,100],[494,102],[TILE,111]];
    polygon(ctx,'#dac3ba',[...far,[TILE,HEIGHT],[0,HEIGHT]]);
    for (const [x, y, size] of [[68,89,.55],[141,68,.94],[291,63,1.1],[399,73,.82]]) {
      const face = coordinates => coordinates.map(([dx,dy]) => [x + dx * size, y + dy * size]);
      polygon(ctx,'#eed5bd',face([[0,0],[-7,8],[-12,8],[-28,23],[-14,17],[-9,17],[-5,11],[1,9],[-2,6]]));
      polygon(ctx,'#c7b7b5',face([[0,0],[9,5],[11,5],[18,11],[14,10],[21,19],[11,15],[4,7]]));
    }
    return layer;
  }

  function windmill(ctx, x, y, size) {
    // Pale louvred sails on the cliffs, safely behind the playing field.
    const p = (color, coords) => polygon(ctx,color,coords.map(([dx,dy]) => [x+dx*size,y+dy*size]));
    p('#988f99',[[-3,1],[-2,-11],[1,-11],[4,1]]);
    p('#d8c9b3',[[-3,1],[-2,-10],[0,-10],[1,1]]);
    p('#887b88',[[-4,-10],[-1,-14],[3,-10]]);
    const cx = x, cy = y-10*size;
    for (let turn = 0; turn < 4; turn++) {
      const angle = Math.PI * (turn / 2 + .10);
      const points = [[0,0],[0,-8],[-2,-8],[-2,-3]].map(([a,b]) => [
        cx + (a*Math.cos(angle)-b*Math.sin(angle))*size, cy + (a*Math.sin(angle)+b*Math.cos(angle))*size]);
      polygon(ctx,'#8c8c91',points);
    }
    rect(ctx,'#695e6c',cx,cy,2,2);
  }

  function makeBluffs() {
    const layer = surface(TILE, HEIGHT);
    const ctx = layer.getContext('2d');
    const bluff = (x, y, size) => {
      const p = (color, coords) => polygon(ctx,color,coords.map(([dx,dy]) => [x+dx*size,y+dy*size]));
      p('#afa9a7',[[0,20],[10,13],[15,13],[23,7],[31,7],[38,0],[56,0],[62,3],
        [72,3],[82,10],[94,13],[108,23],[108,31],[0,31]]);
      p('#d9c2ac',[[0,20],[10,13],[15,13],[23,7],[31,7],[38,0],[56,0],[53,3],[39,4],
        [35,10],[31,12],[29,22],[23,22],[21,28],[0,29]]);
      p('#c6b3a6',[[56,0],[63,4],[72,4],[78,9],[64,8],[62,14],[59,14],[58,22],[54,27],
        [52,18],[55,12],[51,9],[55,7]]);
      p('#bfbbb0',[[13,13],[22,7],[32,7],[38,0],[56,0],[62,3],[73,3],[76,6],
        [61,5],[53,3],[39,3],[34,10],[22,10],[17,14]]);
    };
    bluff(-64,112,1.0);
    bluff(39,102,.85);
    bluff(180,99,1.1);
    bluff(314,112,.82);
    bluff(408,110,1.1);
    windmill(ctx,226,99,.85);
    windmill(ctx,78,102,.64);
    windmill(ctx,461,110,.60);

    // The low sea of clouds separates scenery from the striped solid ground.
    for (const [x,y,s] of [[-34,126,1.2],[24,122,1.4],[95,130,1.15],[150,120,1.6],
      [212,125,1.3],[277,115,1.6],[349,126,1.3],[405,122,1.5],[473,124,1.3]]) cloud(ctx,x,y,s,true);
    const banks = [[0,144],[12,144],[18,140],[27,140],[32,138],[44,138],[48,141],[62,141],
      [68,144],[87,144],[92,141],[106,141],[113,137],[127,137],[133,135],[146,135],[152,138],
      [166,138],[171,142],[186,142],[190,144],[204,144],[212,140],[223,140],[230,136],[239,136],
      [244,133],[259,133],[264,135],[278,135],[283,138],[292,138],[301,142],[315,142],[322,140],
      [333,140],[340,136],[350,136],[355,134],[367,134],[376,138],[385,138],[393,141],[411,141],
      [418,138],[430,138],[435,135],[452,135],[462,139],[478,139],[486,142],[501,142],[506,144],[TILE,144]];
    polygon(ctx,'#82a8ae',[...banks,[TILE,HEIGHT],[0,HEIGHT]]);
    polygon(ctx,'#aec4bd',[...banks,...banks.slice().reverse().map(([x,y])=>[x,y+2])]);
    const streaks = [[4,147,17],[26,143,9],[46,149,23],[89,146,12],[112,142,12],[139,139,13],
      [180,148,17],[225,143,13],[250,138,17],[280,145,8],[321,146,15],[353,139,16],
      [386,147,11],[420,141,15],[471,144,17],[506,148,6]];
    for (const [x,y,w] of streaks) rect(ctx,'#9bb8b8',x,y,w,1);
    return layer;
  }

  function paintPipe(ctx, x, y, w, height, upper) {
    if (height < 1) return;
    const outline = '#314e52', dark = '#326566', mid = '#4d8780', light = '#83ae89';
    const shaft = x + 2, cap = upper ? y + height - 6 : y;
    rect(ctx,outline,shaft,y,w-4,height);
    rect(ctx,mid,shaft+1,y,w-6,height);
    rect(ctx,light,shaft+2,y,3,height);
    rect(ctx,'#639b86',shaft+5,y,4,height);
    rect(ctx,dark,x+w-8,y,4,height);
    rect(ctx,'#9fb98e',shaft+2,y,1,height);
    // Brass band and separate pixel rivets give the gates a workshop finish.
    rect(ctx,outline,x,cap,w,6);
    rect(ctx,'#c39359',x+1,cap+1,w-2,4);
    rect(ctx,'#f4d18b',x+1,cap+1,w-2,1);
    rect(ctx,'#dba968',x+3,cap+2,w-7,2);
    rect(ctx,'#86684d',x+w-5,cap+2,3,3);
    rect(ctx,'#ffe2a1',x+4,cap+2,2,1);
    rect(ctx,'#8a7153',x+4,cap+3,2,1);
    rect(ctx,outline,x+2,upper ? cap-2 : cap+6,w-4,1);
    const seam = upper ? cap-18 : cap+25;
    if (seam >= y+2 && seam < y+height-3) {
      rect(ctx,'#3a736e',shaft+1,seam,w-6,1);
      rect(ctx,'#88ae91',shaft+2,seam+1,w-9,1);
    }
  }

  const birdBody = [
    '.........kk.k.....',
    '.......kkggkgk....',
    '......kgyyygggk...',
    '...kkkgyyyywwewk..',
    '..kggggsssyweewk..',
    'kggyggsyyygwwewkb.',
    '.kgyyyggyyggggkbbb',
    '..kgyyggyyiiiikbbk',
    'kgggssyyyiiwwwikk.',
    '.kkkggggiiiwwwik..',
    '....kkgggiiwwik...',
    '......kkkiiikk....',
    '........kkkk......'
  ];
  const birdPalette = {k:'#523e3c',g:'#e99e3e',y:'#ffca51',s:'#ffe481',i:'#ffdb83',
    w:'#fff3ce',e:'#393a43',b:'#ee8852',h:'#cf783e'};
  const wings = [
    ['..kkk..','.kyyyk.','kyssyk.','kgyyyk.','.kgggkk','..khhk.','...kk..'],
    ['.......','.......','..kkkk.','kkyssyk','kyyyygk','.khhgk.','..kkk..'],
    ['.......','.......','...kkk.','..kysyk','..kyygk','..kggk.','...kk..']
  ];

  function stamp(ctx, sprite, x, y) {
    for (let row=0; row<sprite.length; row++) {
      for (let col=0; col<sprite[row].length; col++) {
        const color = birdPalette[sprite[row][col]];
        if (color) rect(ctx,color,x+col,y+row,1,1);
      }
    }
  }

  function paintBird(ctx, state, time) {
    const x = Math.round(state.birdX), y = Math.round(state.y);
    const resting = state.phase === 'ready';
    const wingAge = state.timeSinceFlap;
    let pose = 1;
    if (resting) pose = Math.sin(time*4) > .35 ? 0 : 1;
    else if (state.phase === 'playing') {
      if (wingAge < .22) pose = 2;
      else if (wingAge < .45 || Math.sin(time*5) > .55) pose = 0;
    }
    const lift = resting ? Math.round(Math.sin(time*2.8)) : 0;
    if (state.phase === 'playing' && wingAge < .65) {
      const drift = Math.round(wingAge*7);
      rect(ctx,'#fff5d8',x-15-drift,y+1,4,1);
      rect(ctx,'#fff4d5',x-13-drift,y+5+drift,2,1);
    }
    stamp(ctx,birdBody,x-9,y-6+lift);
    stamp(ctx,wings[pose],x-8,y-4+lift);
  }

  function ground(ctx, top, distance) {
    rect(ctx,'#406661',0,top,WIDTH,HEIGHT-top);
    rect(ctx,'#d9d18a',0,top+1,WIDTH,2);
    rect(ctx,'#8ca26b',0,top+3,WIDTH,2);
    rect(ctx,'#697d68',0,top+5,WIDTH,2);
    rect(ctx,'#847466',0,top+7,WIDTH,HEIGHT-top-7);
    const shift = Math.floor(distance) % 20;
    for (let x=-20-shift; x<WIDTH; x+=20) {
      rect(ctx,'#f2de96',x+4,top+1,9,1);
      rect(ctx,'#b2ba78',x+2,top+3,10,1);
      rect(ctx,'#b2ba78',x,top+4,9,1);
      rect(ctx,'#ab8c6c',x+13,top+8,4,1);
      rect(ctx,'#70645e',x+5,top+10,5,1);
    }
  }

  function draw(canvas, state, timeSeconds=0) {
    if (!layers) layers = { sky:makeSky(), mountains:makeMountains(), bluffs:makeBluffs(), frame:surface(WIDTH,HEIGHT) };
    const ctx = layers.frame.getContext('2d');
    ctx.drawImage(layers.sky,0,0);
    const distance = state.distance || 0;
    for (const [layer,speed] of [[layers.mountains,.09],[layers.bluffs,.26]]) {
      const offset = Math.floor(distance*speed) % TILE;
      ctx.drawImage(layer,-offset,0);
      if (offset+WIDTH > TILE) ctx.drawImage(layer,TILE-offset,0);
    }
    for (const pipe of state.pipes) {
      const left = Math.round(pipe.x);
      const topEnd = Math.round(pipe.gapY-pipe.gapHeight/2);
      const lowerStart = Math.round(pipe.gapY+pipe.gapHeight/2);
      paintPipe(ctx,left,0,pipe.width,topEnd,true);
      paintPipe(ctx,left,lowerStart,pipe.width,state.floorY-lowerStart,false);
    }
    ground(ctx,state.floorY,distance);
    paintBird(ctx,state,timeSeconds);
    const output = canvas.getContext('2d');
    output.imageSmoothingEnabled = false;
    output.drawImage(layers.frame,0,0,canvas.width,canvas.height);
  }

  window.GymFlappyArt = { draw };
})();
