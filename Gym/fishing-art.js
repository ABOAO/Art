(() => {
  'use strict';

  const WIDTH = 360;
  const HEIGHT = 168;
  const WATERLINE = 82;
  let backdrop;
  let foreground;
  let frame;
  const fishSprites = [];

  function surface(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  function rect(ctx, color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  // All silhouette edges fall on the native pixel grid, even during motion.
  function shape(ctx, color, points) {
    ctx.fillStyle = color;
    const rows = points.map(point => point[1]);
    const last = Math.max(...rows);
    for (let y = Math.floor(Math.min(...rows)); y < last; y++) {
      const middle = y + 0.5;
      const cuts = [];
      let a = points[points.length - 1];
      for (const b of points) {
        if ((a[1] <= middle) !== (b[1] <= middle)) {
          cuts.push(a[0] + (middle - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
        }
        a = b;
      }
      cuts.sort((left, right) => left - right);
      for (let i = 0; i < cuts.length; i += 2) {
        const left = Math.round(cuts[i]);
        ctx.fillRect(left, y, Math.round(cuts[i + 1]) - left, 1);
      }
    }
  }

  function line(ctx, color, x1, y1, x2, y2, weight = 1) {
    const length = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
    for (let step = 0; step <= Math.ceil(length); step++) {
      const t = Math.min(1, step / length);
      rect(ctx, color, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, weight, weight);
    }
  }

  function ellipse(ctx, color, x, y, rx, ry) {
    for (let dy = -ry; dy <= ry; dy++) {
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - dy * dy / (ry * ry))));
      rect(ctx, color, x - half, y + dy, half * 2 + 1, 1);
    }
  }

  function rng(seed) {
    return (min, max) => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return min + Math.floor(seed / 4294967296 * (max - min + 1));
    };
  }

  function gradient(ctx, top, bottom, colors) {
    const fill = ctx.createLinearGradient(0, top, 0, bottom);
    colors.forEach(([stop, color]) => fill.addColorStop(stop, color));
    rect(ctx, fill, 0, top, WIDTH, bottom - top);
  }

  function cloud(ctx, x, y, w, h) {
    const contour = [[0,.72],[.10,.68],[.13,.49],[.20,.49],[.22,.31],[.30,.31],[.33,.18],[.40,.18],
      [.43,.04],[.54,.04],[.60,.27],[.67,.25],[.72,.45],[.79,.45],[.83,.60],[.92,.61],[.94,.74],
      [1,.77],[1,.90],[.75,.91],[.72,1],[.38,1],[.36,.94],[.08,.94],[.08,.85],[0,.85]];
    const points = contour.map(([u,v]) => [x + u*w, y + v*h]);
    shape(ctx, '#d9a6ad', points.map(([px,py])=>[px,py+2]));
    shape(ctx, '#ffe1c1', points);
    shape(ctx, '#fff0d5', [[x+w*.12,y+h*.68],[x+w*.23,y+h*.37],[x+w*.31,y+h*.40],[x+w*.41,y+h*.12],
      [x+w*.51,y+h*.08],[x+w*.62,y+h*.35],[x+w*.64,y+h*.51],[x+w*.56,y+h*.47],[x+w*.51,y+h*.4],
      [x+w*.44,y+h*.43],[x+w*.39,y+h*.59],[x+w*.32,y+h*.56],[x+w*.24,y+h*.68]]);
    rect(ctx,'#edbbc0',x+w*.52,y+h*.84,w*.32,1);
  }

  function pine(ctx, x, base, height, shadow, sunlit) {
    const y = base-height;
    const w = height*.36;
    const points = [[0,0],[.19,.23],[.12,.23],[.31,.41],[.19,.40],[.40,.61],[.27,.59],[.51,.83],
      [.20,.84],[.20,.90],[-.09,.88],[-.16,.92],[-.50,.85],[-.24,.62],[-.40,.64],[-.19,.41],[-.31,.45],[-.09,.22],[-.17,.24]];
    rect(ctx,shadow,x-1,y+height*.75,2,height*.25);
    shape(ctx,shadow,points.map(([a,b])=>[x+a*w*2,y+b*height]));
    if (sunlit) {
      shape(ctx,sunlit,[[x,y+2],[x+w*.24,y+height*.25],[x+1,y+height*.22],[x+w*.50,y+height*.43],
        [x+w*.16,y+height*.4],[x+w*.69,y+height*.64],[x+w*.29,y+height*.60],[x+w*.83,y+height*.79],
        [x+w*.18,y+height*.73],[x+w*.28,y+height*.65],[x-w*.06,y+height*.54],[x+w*.12,y+height*.50],[x-w*.08,y+height*.31]]);
    }
  }

  function lodge(ctx) {
    // Boat shed on the far shore, with warm windows and a landing.
    rect(ctx,'#415c61',279,76,42,8);
    rect(ctx,'#76695e',283,71,28,11);
    rect(ctx,'#a68665',285,72,17,9);
    for (let y=73;y<81;y+=3) rect(ctx,'#95745f',284,y,24,1);
    shape(ctx,'#575663',[[279,73],[290,63],[304,63],[316,72],[316,74],[279,74]]);
    shape(ctx,'#ae7567',[[281,72],[291,64],[304,64],[309,68],[293,68],[289,72]]);
    rect(ctx,'#68616b',303,62,3,6);
    rect(ctx,'#645e69',302,61,5,2);
    rect(ctx,'#ffd495',286,75,4,4);
    rect(ctx,'#f5bf82',294,75,4,4);
    rect(ctx,'#465458',303,75,5,8);
    rect(ctx,'#d8b083',273,82,52,1);
    rect(ctx,'#53605a',276,83,1,3);
    rect(ctx,'#53605a',319,83,1,3);
  }

  function shore(ctx) {
    curveMountain(ctx,'#b6a8bc',[[0,61],[21,57],[48,42],[65,48],[84,41],[101,29],[119,37],[135,32],
      [155,44],[176,54],[197,43],[218,29],[235,39],[247,32],[274,48],[296,56],[323,43],[342,45],[360,36]]);
    shape(ctx,'#d1b4bc',[[78,45],[101,29],[114,35],[106,35],[102,33],[98,36],[100,37],[95,38],[92,41],[88,40]]);
    shape(ctx,'#d9b9bb',[[191,49],[218,29],[235,39],[226,35],[222,35],[217,33],[212,38],[210,37]]);
    curveMountain(ctx,'#8998ad',[[0,48],[12,40],[26,43],[46,54],[61,58],[84,48],[101,42],[126,54],[146,63],
      [163,65],[188,59],[207,49],[226,51],[244,43],[262,46],[288,60],[302,62],[327,49],[346,42],[360,46]]);
    shape(ctx,'#a7a7b7',[[48,56],[80,49],[102,42],[110,46],[101,45],[94,48],[85,54],[76,53],[65,57]]);
    shape(ctx,'#a5a5b5',[[210,53],[244,43],[254,45],[244,46],[233,51],[225,51],[223,54]]);
    curveMountain(ctx,'#6a928f',[[0,50],[14,52],[34,62],[65,67],[89,65],[106,59],[130,64],[149,71],[177,75],
      [198,72],[221,68],[238,58],[257,55],[278,62],[296,66],[319,63],[341,51],[360,50]]);
    const rand = rng(95);
    for (let x=-3;x<WIDTH+3;x+=rand(3,7)) {
      const y=76+Math.sin(x/23)*2;
      pine(ctx,x,y,rand(7,15),'#638985');
    }
    curveMountain(ctx,'#5d807c',[[0,63],[18,65],[36,70],[51,69],[73,72],[88,75],[104,73],[130,75],[150,77],
      [169,78],[191,79],[210,77],[234,73],[251,72],[270,70],[288,73],[314,68],[344,66],[360,63]]);
    for (const [left,right,base] of [[-3,70,81],[244,279,81],[317,365,82]]) {
      for (let x=left;x<right;x+=rand(3,7)) pine(ctx,x,base,rand(8,22),'#436d68','#618278');
    }
    rect(ctx,'#96a997',100,80,91,1);
    rect(ctx,'#b5b6a1',183,81,44,1);
    lodge(ctx);
  }

  function curveMountain(ctx,color,ridge) {
    shape(ctx,color,[...ridge,[WIDTH,WATERLINE+2],[0,WATERLINE+2]]);
  }

  function cattail(ctx, x, y, height, lean) {
    line(ctx,'#354e45',x,y,x+lean,y-height);
    line(ctx,'#58463c',x+lean,y-height-5,x+lean,y-height,2);
    rect(ctx,'#b39562',x+lean,y-height-6,1,3);
    line(ctx,'#57764e',x,y,x-4,y-height*.52);
  }

  function dock(ctx) {
    // Diagonal board ends and broad beams keep the pier legible at thumbnail size.
    shape(ctx,'#494957',[[0,119],[89,119],[120,131],[120,135],[0,135]]);
    shape(ctx,'#aa7656',[[0,119],[89,119],[120,131],[0,131]]);
    const rand = rng(76);
    for (let x=-30;x<94;x+=9) {
      const top=Math.max(0,x);
      line(ctx,'#765144',top,119,x+29,130);
      line(ctx,'#d39a65',top+1,119,x+31,130);
    }
    for(let i=0;i<37;i++) {
      const y=rand(120,130);
      const x=rand(1,Math.floor(87+(y-119)*2.4));
      rect(ctx,'#c18a5d',x,y,rand(2,7),1);
    }
    rect(ctx,'#e5a76d',0,130,119,1);
    rect(ctx,'#885a47',0,132,119,3);
    rect(ctx,'#52424a',0,135,120,2);
    for (const [x,length] of [[17,15],[85,16],[108,8]]) {
      rect(ctx,'#3b4850',x,135,5,length);
      rect(ctx,'#8d6752',x,136,2,length-4);
      rect(ctx,'#4b6668',x+1,135+length,5,2);
    }
    // A battered tin bait pail and a closed tackle box on the dock.
    rect(ctx,'#53484a',43,113,10,2);
    rect(ctx,'#444951',44,115,8,8);
    rect(ctx,'#7d9c96',45,115,5,7);
    rect(ctx,'#bdcab0',45,116,2,5);
    line(ctx,'#606463',44,113,46,109);
    line(ctx,'#606463',46,109,49,109);
    line(ctx,'#606463',49,109,52,113);
    rect(ctx,'#464552',60,116,14,7);
    rect(ctx,'#be7657',60,116,14,2);
    rect(ctx,'#dbab70',61,116,12,1);
    rect(ctx,'#8d5b54',61,119,11,3);
    rect(ctx,'#f1b76d',66,118,2,2);
  }

  function landscape() {
    const c = surface(WIDTH,HEIGHT), ctx = c.getContext('2d');
    gradient(ctx,0,WATERLINE,[[0,'#a8b5d5'],[.45,'#efbbc2'],[.80,'#ffd6ae'],[1,'#ffeabe']]);
    ellipse(ctx,'#ffe4ba',188,41,17,17);
    ellipse(ctx,'#fff2cb',188,41,13,13);
    cloud(ctx,16,20,58,11);
    cloud(ctx,120,8,46,8);
    cloud(ctx,231,24,57,10);
    cloud(ctx,307,10,44,8);
    rect(ctx,'#ffe9c6',173,45,17,2);
    rect(ctx,'#f5cdba',184,50,25,1);
    for(const [x,y] of [[161,27],[168,24],[263,15]]) {
      rect(ctx,'#85899a',x,y,2,1);
      rect(ctx,'#85899a',x+2,y+1,2,1);
      rect(ctx,'#85899a',x+4,y,2,1);
    }
    shore(ctx);
    gradient(ctx,WATERLINE+2,HEIGHT,[[0,'#91b4a1'],[.12,'#78afa4'],[.44,'#539aa2'],[.75,'#3c8295'],[1,'#386b83']]);
    const rand = rng(5219);
    for(let y=WATERLINE+2;y<HEIGHT;y++){
      const width=Math.floor((y-WATERLINE)*.59+3);
      const x=186+Math.sin(y*.3)*1.5;
      if(rand(0,5)>1) {
        const colors = y<101?['#b7c5a3','#d7c999','#b2bfa0']:y<128?['#8bb3a1','#a6b8a0','#78aaa1']:['#619b9c','#699d9e','#559499'];
        rect(ctx,colors[rand(0,2)],x+rand(-width,width),y,rand(3,15),1);
      }
    }
    for(let i=0;i<195;i++){
      const x=rand(0,WIDTH),y=rand(86,HEIGHT-1);
      const colors=y<98?['#9bbba7','#7ca79c','#a6b8a1']:y<125?['#78aaa2','#69a5a3','#59989c']:['#4b8998','#57949c','#3e8190'];
      rect(ctx,colors[i%3],x,y,rand(2,12),1);
    }
    // Interrupted vertical patches suggest shoreline reflections.
    for (const [x,width] of [[19,33],[52,15],[251,26],[300,19],[337,24]]) {
      for(let i=0;i<17;i++) {
        const y=rand(84,93);
        rect(ctx,i%3?'#71928c':'#88a79a',x+rand(-width,width),y,rand(2,9),1);
      }
    }
    return c;
  }

  function foregroundScenery() {
    const c=surface(WIDTH,HEIGHT),ctx=c.getContext('2d');
    const rand=rng(185);
    shape(ctx,'#416e69',[[0,100],[15,99],[24,97],[38,98],[50,100],[47,102],[18,103],[0,105]]);
    for (const [x,h] of [[-1,57],[8,43],[20,34],[32,22],[42,18]]) pine(ctx,x,100,h,'#375f5e','#668477');
    shape(ctx,'#739078',[[0,99],[25,97],[43,99],[51,101],[42,102],[0,102]]);
    rect(ctx,'#a4ada0',41,102,7,1);
    // Foreground vegetation adds depth around the sunlit open water.
    shape(ctx,'#3c625a',[[0,149],[8,148],[18,151],[25,156],[42,159],[44,162],[57,167],[0,168]]);
    shape(ctx,'#466f65',[[313,168],[322,165],[330,161],[340,160],[349,155],[360,154],[360,168]]);
    for(const [x,y,h,d] of [[3,153,12,0],[14,156,16,-2],[22,158,13,3],[31,162,10,1],
      [335,165,14,-3],[344,161,16,3],[351,160,10,2],[359,159,8,-1]]) cattail(ctx,x,y,h,d);
    for(let i=0;i<33;i++) {
      const right=i>15;
      const x=right?rand(324,360):rand(0,40);
      const y=right?168-(x-324)*.26:153+x*.32;
      const color=['#789367','#84966a','#577f64'][i%3];
      line(ctx,color,x,y,x+rand(-4,4),y-rand(3,10));
    }
    dock(ctx);
    return c;
  }

  const fisher = [
    '........hhhhhh........',
    '.......hllllllh.......',
    '......hllyyyyyyh......',
    '......hlyyyyyyyh......',
    '.....hhcccccccchh.....',
    '....hllllllllllllhh...',
    '....hhhhhhhhhhhhhhh...',
    '......hhwwsssshs......',
    '......hwwsssfshs......',
    '.......wwsssssas......',
    '.......hhsassss.......',
    '........woosss........',
    '......hhcooooh........',
    '.....hgggcccjhh.......',
    '.....hkgjjjjkjh.......',
    '....hgggjyyjkjh.......',
    '....hkggjyyjkjh.......',
    '....hgggjjjjkjh.......',
    '....hkggjyyjkjh.......',
    '....hkggjyyjkjh.......',
    '....hhhgjjjjkjh.......',
    '.....hbbbbbbbbbh......',
    '.....hbbpppbbbbbh.....',
    '......hbbppppbbbbhh...',
    '.......hhhppppppbbbh..',
    '..........hhhpppbpbh..',
    '............hbbbhpph..',
    '............hbbbhpph..',
    '............hbbb.htm..',
    '............httthttm..',
    '............htttthtth.',
    '............hhhhhhhhh.'
  ];
  const ink = {h:'#373e48',l:'#f3cf7f',y:'#d8a65e',c:'#9f614b',w:'#4e4345',s:'#e5ad82',a:'#bf8267',
    f:'#413d43',o:'#c36d51',g:'#699182',k:'#486d6b',j:'#b99b66',b:'#465765',p:'#617880',t:'#604d43',m:'#846653'};

  function drawAngler(ctx, phase, time) {
    const swing = phase==='aiming' ? 1 : phase==='holding' ? Math.max(0,1-time/.58) : 0;
    const raised = phase==='caught' || phase==='escaped' ? 1 : swing;
    const bounce=phase==='bite' ? Math.round(Math.sin(time*14)) : 0;
    // A blue cooler under the seated angler anchors him to the pier.
    rect(ctx,'#3e4d53',77,111,21,14);
    rect(ctx,'#d8c4a0',76,111,22,3);
    rect(ctx,'#78968d',78,115,17,8);
    rect(ctx,'#4f7674',79,120,14,3);
    rect(ctx,'#c5baa1',84,114,5,2);
    const x=77,y=89+bounce;
    for(let row=0;row<fisher.length;row++) {
      for(let col=0;col<fisher[row].length;col++) {
        const color=ink[fisher[row][col]];
        if(color) rect(ctx,color,x+col,y+row,1,1);
      }
    }
    const handX=102-5*raised, handY=106-7*raised+bounce;
    line(ctx,'#3c5356',89,104+bounce,91,110+bounce,4);
    line(ctx,'#628477',91,109+bounce,handX-1,handY,4);
    line(ctx,'#92a28a',92,109+bounce,handX-1,handY,2);
    line(ctx,'#654a43',handX-1,handY,handX+2,handY-1,3);
    rect(ctx,'#eaba88',handX,handY,3,2);
    let tipX=153-70*swing,tipY=83-30*swing+bounce*2;
    if(phase==='idle') {
      tipX=111;
      tipY=66;
    } else if(phase==='caught'||phase==='escaped') {
      tipX=135;
      tipY=57;
    }
    const middleX=(handX+tipX)/2, middleY=(handY+tipY)/2-4;
    const gripLength=Math.hypot(middleX-handX,middleY-handY);
    const gripX=(middleX-handX)/gripLength,gripY=(middleY-handY)/gripLength;
    line(ctx,'#4e4b4c',handX-4*gripX,handY-4*gripY,middleX,middleY);
    line(ctx,'#6d594d',middleX,middleY,tipX,tipY);
    line(ctx,'#daaf74',handX-gripX,handY-gripY,handX+7*gripX,handY+7*gripY);
    rect(ctx,'#384c54',handX+1,handY+2,4,3);
    rect(ctx,'#c2aa74',handX+2,handY+2,2,1);
    return [tipX,tipY];
  }

  function buildFish(index) {
    const c=surface(36,22),ctx=c.getContext('2d');
    const palettes=[
      ['#534e45','#807b52','#c4ab72','#efd6a0','#b78958'],
      ['#404f62','#658879','#aec7b4','#eee4c4','#d79592'],
      ['#4f5345','#7b8d56','#cfb966','#f0d586','#d18c50']
    ];
    const [dark,back,body,belly,accent]=palettes[index];
    const top=index===1?7:5,bottom=index===1?16:18;
    shape(ctx,dark,[[2,6],[8,10],[12,9],[9,14],[2,18],[3,12]]);
    shape(ctx,accent,[[3,8],[8,11],[8,13],[3,16],[4,12]]);
    shape(ctx,dark,[[12,top+2],[16,top-3],[20,top-4],[23,top],[26,top+2]]);
    shape(ctx,back,[[14,top+1],[17,top-2],[20,top-3],[23,top+1]]);
    shape(ctx,dark,[[8,10],[12,top+2],[17,top],[25,top],[30,top+2],[34,10],[35,12],[31,15],[26,bottom],[17,bottom+1],[12,bottom-1],[8,14]]);
    shape(ctx,body,[[9,11],[14,top+2],[18,top+1],[25,top+1],[30,top+3],[33,11],[33,13],[28,bottom-2],[24,bottom],[17,bottom],[12,bottom-2],[9,13]]);
    shape(ctx,back,[[11,10],[15,top+2],[18,top+1],[25,top+1],[30,top+3],[27,top+4],[23,top+3],[19,top+4]]);
    shape(ctx,belly,[[12,14],[17,15],[23,15],[28,14],[32,13],[28,bottom-1],[24,bottom],[17,bottom]]);
    if(index===1) {
      shape(ctx,accent,[[10,12],[16,11],[25,10],[29,11],[25,12],[17,13],[12,13]]);
      for(const [x,y] of [[14,9],[17,8],[20,9],[23,8],[26,9]]) rect(ctx,dark,x,y,1,1);
    } else if(index===2) {
      for(const [x,len] of [[13,3],[17,5],[21,4],[25,4]]) {
        rect(ctx,back,x,top+2,2,len);
        rect(ctx,back,x+1,top+len,1,2);
      }
    } else {
      for(const [x,y] of [[15,10],[20,10],[18,13],[23,12]]) {
        rect(ctx,'#ddc38b',x,y,2,1);
        rect(ctx,back,x+2,y+1,1,1);
      }
    }
    shape(ctx,dark,[[18,14],[23,13],[21,17],[18,18]]);
    shape(ctx,accent,[[19,14],[22,14],[20,16],[19,17]]);
    rect(ctx,dark,27,12,1,3);
    rect(ctx,belly,29,9,3,3);
    rect(ctx,dark,30,10,2,2);
    rect(ctx,dark,32,13,2,1);
    return c;
  }

  function fishSprite(index) {
    const id=Number.isInteger(index)&&index>=0&&index<3?index:0;
    if(!fishSprites[id]) fishSprites[id]=buildFish(id);
    return fishSprites[id];
  }

  function drawFish(canvas,index=0) {
    const ctx=canvas.getContext('2d');
    const sprite=fishSprite(index);
    const s=Math.min(canvas.width/sprite.width,canvas.height/sprite.height);
    const scale=s>=1?Math.floor(s):s;
    const w=sprite.width*scale,h=sprite.height*scale;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(sprite,Math.round((canvas.width-w)/2),Math.round((canvas.height-h)/2),w,h);
  }

  function ripples(ctx,x,y,width,time,color) {
    const spread=Math.round((time*.75%1)*6);
    const r=width+spread;
    rect(ctx,color,x-r,y-1,Math.max(2,r/2),1);
    rect(ctx,color,x+r*.55,y-1,Math.max(2,r*.45),1);
    rect(ctx,color,x-r*.65,y+1,Math.max(2,r*.4),1);
    rect(ctx,color,x+r*.22,y+1,Math.max(2,r*.45),1);
  }

  function waterMotion(ctx,time) {
    for(let i=0;i<24;i++) {
      const x=(i*79+Math.floor(time*(1+i%2)))%WIDTH;
      const y=88+(i*29)%76;
      rect(ctx,y<114?'#a8c4b4':'#76a9aa',x,y,2+Math.round((1+Math.sin(time*1.5+i))*2),1);
    }
    for(const [start,base,speed] of [[154,146,1.6],[264,132,-1.1],[304,156,1.1]]) {
      const x=start+Math.sin(time*.08*speed)*12;
      const y=base+Math.sin(time*.7+start)*.75;
      const dir=speed>0?1:-1;
      shape(ctx,'#4a8a91',[[x-7*dir,y-2],[x-4*dir,y],[x+2*dir,y-2],[x+6*dir,y-1],
        [x+8*dir,y+1],[x+3*dir,y+2],[x-3*dir,y+1],[x-8*dir,y+3],[x-7*dir,y]]);
    }
  }

  // The bait hangs over the pier at rest and behind the rod during the backswing.
  const suspendedBait = { idle:[113,100], aiming:[80,81], caught:[147,87], escaped:[147,97] };

  function fishingLine(ctx,phase,time,tip,index) {
    const [x,y]=tip;
    const caught=phase==='caught';
    const dry=suspendedBait[phase];
    const biting=phase==='bite';
    const cast=phase==='holding'?Math.max(0,1-time/.65):0;
    let endX,endY;
    if(dry) {
      endX=dry[0]+Math.sin(time*1.8)*2;
      endY=dry[1];
    } else {
      endX=221-cast*141+(biting?Math.sin(time*13)*2:0);
      endY=117-cast*36-Math.sin(cast*Math.PI)*38+(biting?Math.sin(time*14)*2:Math.sin(time*2)*.6);
    }
    const sag=dry?1:4;
    const bendX=(x+endX)/2+2, bendY=(y+endY)/2+sag;
    line(ctx,'#dde4c4',x,y,bendX,bendY);
    line(ctx,'#d5ddc1',bendX,bendY,endX,endY-3);
    if(!dry && cast===0) ripples(ctx,endX,endY+3,biting?10:5,time,biting?'#e0e7c7':'#b1cbbb');
    rect(ctx,'#e9e6c7',endX,endY-4,1,2);
    rect(ctx,'#b5554b',endX-2,endY-2,5,4);
    rect(ctx,'#ea7b60',endX-1,endY-2,3,2);
    rect(ctx,'#fff0c6',endX-2,endY+1,5,2);
    rect(ctx,'#6d6860',endX-1,endY+3,3,1);
    if(caught) {
      ctx.save();
      ctx.translate(Math.round(endX),Math.round(endY+22));
      ctx.rotate(-Math.PI/2);
      ctx.drawImage(fishSprite(index),-18,-11);
      ctx.restore();
    } else if(dry) {
      line(ctx,'#ded8b4',endX,endY+4,endX,endY+10);
      rect(ctx,'#74675c',endX-2,endY+10,3,1);
      rect(ctx,'#74675c',endX-2,endY+8,1,2);
    }
    if(biting) {
      const pulse=1+Math.sin(time*12);
      for(const direction of [-1,1]) {
        rect(ctx,'#edf2d1',endX+direction*(5+pulse*2),endY-2-pulse*2,2,2);
        rect(ctx,'#cae0c8',endX+direction*11,endY+1,2,1);
      }
      const markerY=Math.round(endY-21-pulse);
      rect(ctx,'#54515b',endX-2,markerY,5,9);
      rect(ctx,'#ffe49a',endX-1,markerY,3,7);
      rect(ctx,'#ffe49a',endX-1,markerY+9,3,2);
    }
    if(phase==='escaped' && time<2.8) {
      const travel=Math.min(1,time/1.5);
      const tailX=221+Math.round(travel*31);
      const tailY=117+Math.round(travel*6);
      ripples(ctx,221,120,5+Math.round(travel*8),time,'#b0cbbc');
      ripples(ctx,tailX,tailY+2,3,time,'#c0d2bf');
      if(travel<1) {
        const arc=Math.round(Math.sin(travel*Math.PI)*6);
        shape(ctx,'#4d7776',[[tailX-5,tailY-3-arc],[tailX,tailY-1-arc],[tailX+2,tailY-5-arc],
          [tailX+3,tailY-3-arc],[tailX+2,tailY-arc],[tailX+5,tailY+2],[tailX+1,tailY+2]]);
      }
    }
  }

  function draw(canvas,phase='idle',timeSeconds=0,fishIndex=0) {
    if(!backdrop) backdrop=landscape();
    if(!foreground) foreground=foregroundScenery();
    if(!frame) frame=surface(WIDTH,HEIGHT);
    const ctx=frame.getContext('2d');
    const time=Number.isFinite(timeSeconds)?Math.max(0,timeSeconds):0;
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(backdrop,0,0);
    waterMotion(ctx,time);
    ctx.drawImage(foreground,0,0);
    const tip=drawAngler(ctx,phase,time);
    fishingLine(ctx,phase,time,tip,fishIndex);
    const output=canvas.getContext('2d');
    output.imageSmoothingEnabled=false;
    output.drawImage(frame,0,0,canvas.width,canvas.height);
  }

  window.GymFishingArt = { draw, drawFish };
})();
