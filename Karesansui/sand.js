// Interactive rakeable sand — heightmap canvas drives displacement + bump.
import * as THREE from "./vendor/three.module.js";

export const FIELD = { w: 14, d: 9 };

const CW = 1344; // 96 px per meter
const CH = 864;  // 96 px per meter — uniform scale on both axes
const BASE = "rgba(128,128,128,1)";

export function createSand() {
  // ---- height canvas ----
  const canvas = document.createElement("canvas");
  canvas.width = CW;
  canvas.height = CH;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = BASE;
  ctx.fillRect(0, 0, CW, CH);

  const heightTex = new THREE.CanvasTexture(canvas);
  heightTex.wrapS = THREE.ClampToEdgeWrapping;
  heightTex.wrapT = THREE.ClampToEdgeWrapping;

  // ---- fine grain color map (tiled) ----
  const grain = document.createElement("canvas");
  grain.width = 256;
  grain.height = 256;
  const gctx = grain.getContext("2d");
  gctx.fillStyle = "#ffffff";
  gctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 14000; i += 1) {
    const v = Math.random();
    gctx.fillStyle = v < 0.5
      ? `rgba(96, 82, 60, ${0.03 + Math.random() * 0.07})`
      : `rgba(255, 255, 244, ${0.04 + Math.random() * 0.08})`;
    gctx.fillRect(Math.random() * 256, Math.random() * 256, 1, 1);
  }
  const grainTex = new THREE.CanvasTexture(grain);
  grainTex.wrapS = THREE.RepeatWrapping;
  grainTex.wrapT = THREE.RepeatWrapping;
  grainTex.repeat.set(10, 6.4);
  grainTex.colorSpace = THREE.SRGBColorSpace;

  // ---- mesh ----
  const geometry = new THREE.PlaneGeometry(FIELD.w, FIELD.d, 420, 270);
  geometry.rotateX(-Math.PI / 2);

  const material = new THREE.MeshStandardMaterial({
    color: 0xece5d3,
    map: grainTex,
    roughness: 1,
    metalness: 0,
    bumpMap: heightTex,
    bumpScale: 0.6,
    displacementMap: heightTex,
    displacementScale: 0.11,
    displacementBias: -0.055
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.name = "Raked gravel field";

  // ---- raking ----
  let tines = 5;
  const spacing = 12;   // px between tines (= 12.5 cm)
  let last = null;

  function toPx(point) {
    return {
      x: (point.x / FIELD.w + 0.5) * CW,
      y: (point.z / FIELD.d + 0.5) * CH
    };
  }

  function line(a, b, ox, oy) {
    ctx.beginPath();
    ctx.moveTo(a.x + ox, a.y + oy);
    ctx.lineTo(b.x + ox, b.y + oy);
    ctx.stroke();
  }

  function segment(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) return;
    const nx = -dy / len;
    const ny = dx / len;
    const half = (tines - 1) / 2;

    // flatten the band under the rake (erases old marks)
    ctx.lineCap = "butt";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(128,128,128,0.85)";
    ctx.lineWidth = (tines - 1) * spacing + 14;
    line(a, b, 0, 0);

    // ridges pushed up between the tines
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(224,224,224,0.62)";
    ctx.lineWidth = 6;
    for (let i = -half; i < half; i += 1) {
      const off = (i + 0.5) * spacing;
      line(a, b, nx * off, ny * off);
    }

    // soft outer berms
    ctx.strokeStyle = "rgba(186,186,186,0.4)";
    ctx.lineWidth = 5;
    line(a, b, nx * (half + 0.55) * spacing, ny * (half + 0.55) * spacing);
    line(a, b, -nx * (half + 0.55) * spacing, -ny * (half + 0.55) * spacing);

    // grooves cut by the tines
    ctx.strokeStyle = "rgba(26,26,26,0.72)";
    ctx.lineWidth = 5;
    for (let i = -half; i <= half; i += 1) {
      const off = i * spacing;
      line(a, b, nx * off, ny * off);
    }
  }

  function begin(worldPoint) {
    last = toPx(worldPoint);
  }

  function move(worldPoint) {
    if (!last) return false;
    const p = toPx(worldPoint);
    if (Math.hypot(p.x - last.x, p.y - last.y) < 3) return false;
    segment(last, p);
    last = p;
    heightTex.needsUpdate = true;
    return true;
  }

  function end() {
    last = null;
  }

  // ---- pattern helpers ----
  function grooveStyle(width, alpha) {
    ctx.lineCap = "round";
    ctx.lineWidth = width;
    ctx.strokeStyle = `rgba(26,26,26,${alpha})`;
  }

  function ridgeStyle(width, alpha) {
    ctx.lineCap = "round";
    ctx.lineWidth = width;
    ctx.strokeStyle = `rgba(224,224,224,${alpha})`;
  }

  function smooth() {
    ctx.fillStyle = BASE;
    ctx.fillRect(0, 0, CW, CH);
    heightTex.needsUpdate = true;
  }

  function ring(cx, cy, r) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Classic temple pattern: long straight lines + ripple rings around islands.
  // features: [{ x, z, r }] in world units — rings are drawn around each.
  function classic(features) {
    smooth();
    const margin = 26;

    // straight raked lines, parallel to the veranda
    for (let py = margin + 8; py < CH - margin; py += 13) {
      grooveStyle(4.4, 0.6);
      line({ x: margin, y: py }, { x: CW - margin, y: py }, 0, 0);
      ridgeStyle(3.2, 0.5);
      line({ x: margin, y: py - 6 }, { x: CW - margin, y: py - 6 }, 0, 0);
    }

    // ripple rings around each island / stone group
    (features || []).forEach((f) => {
      const cx = (f.x / FIELD.w + 0.5) * CW;
      const cy = (f.z / FIELD.d + 0.5) * CH;
      const r0 = f.r * 96 + 8;

      // calm halo first
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(128,128,128,0.9)";
      for (let r = r0; r < r0 + 64; r += 5) {
        ctx.lineWidth = 7;
        ring(cx, cy, r);
      }

      for (let k = 0; k < 4; k += 1) {
        const r = r0 + 7 + k * 15;
        grooveStyle(4.6, 0.62);
        ring(cx, cy, r);
        ridgeStyle(3.2, 0.52);
        ring(cx, cy, r + 6);
      }
    });

    heightTex.needsUpdate = true;
  }

  // ---- persistence ----
  function save(storageKey) {
    try {
      const small = document.createElement("canvas");
      small.width = CW / 2;
      small.height = CH / 2;
      small.getContext("2d").drawImage(canvas, 0, 0, small.width, small.height);
      localStorage.setItem(storageKey, small.toDataURL("image/png"));
      return true;
    } catch (error) {
      return false;
    }
  }

  function load(storageKey) {
    let url = null;
    try {
      url = localStorage.getItem(storageKey);
    } catch (error) {
      return false;
    }
    if (!url) return false;
    const img = new Image();
    img.onload = () => {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, 0, 0, CW, CH);
      heightTex.needsUpdate = true;
    };
    img.src = url;
    return true;
  }

  return {
    mesh,
    material,
    begin,
    move,
    end,
    smooth,
    classic,
    save,
    load,
    setTone(hex) {
      material.color.set(hex);
    },
    setTines(n) {
      tines = Math.max(3, Math.min(7, Math.round(n)));
    },
    getTines() {
      return tines;
    }
  };
}
