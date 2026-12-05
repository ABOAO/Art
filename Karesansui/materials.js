import * as THREE from "../shared/vendor/three.module.js";

const loader = new THREE.TextureLoader();

function surface(file, repeatX = 1, repeatY = 1) {
  const map = loader.load(new URL("./assets/" + file, import.meta.url).href);
  map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export const stoneMap = surface("schist.webp");
export const woodMap = surface("cedar.webp");
export const plasterMap = surface("limewash.webp");
export const canopyMap = surface("canopy.webp", 3, 2);
export const mossMap = surface("moss.webp", 2, 2);
export const gravelMap = surface("gravel.webp", 7, 4.5);

// Give each face a consistent physical grain size. Timber fibres follow the long axis.
export function surfaceBox(width, height, depth, timber = false) {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  const { uv } = geometry.attributes;
  const faces = [[depth, height], [depth, height], [width, depth],
    [width, depth], [width, height], [width, height]];
  faces.forEach(([spanU, spanV], face) => {
    for (let corner = 0; corner < 4; corner++) {
      const i = face * 4 + corner;
      const u = uv.getX(i) * spanU;
      const v = uv.getY(i) * spanV;
      const alongV = timber && spanV > spanU;
      uv.setXY(i, (alongV ? v : u) / 1.5, (alongV ? u : v) / 1.5);
    }
  });
  return geometry;
}
