// Sample each imagined world on a sphere so its surface meets at the meridian and poles.
export function paintExoplanet(context, name, family) {
  const { width, height } = context.canvas;
  const pixels = context.createImageData(width, height);
  let seed = 2166136261;
  for (const ch of name) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const samples = new Float32Array(32768);
  for (let i = 0; i < samples.length; i++) samples[i] = random();
  function noise(x, y, z) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const fx = x - ix, fy = y - iy, fz = z - iz;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
    const a = ((ix & 31) << 10), b = (((ix + 1) & 31) << 10);
    const c = ((iy & 31) << 5), d = (((iy + 1) & 31) << 5);
    const e = iz & 31, f = (iz + 1) & 31;
    const lo = (1 - v) * ((1 - u) * samples[a | c | e] + u * samples[b | c | e])
      + v * ((1 - u) * samples[a | d | e] + u * samples[b | d | e]);
    const hi = (1 - v) * ((1 - u) * samples[a | c | f] + u * samples[b | c | f])
      + v * ((1 - u) * samples[a | d | f] + u * samples[b | d | f]);
    return lo + (hi - lo) * w;
  }

  const palettes = {
    rock: [[[48, 45, 53], [156, 123, 106], [217, 202, 180]], [[57, 61, 65], [129, 131, 124], [209, 201, 179]]],
    temperate: [[[22, 65, 83], [124, 133, 103], [219, 224, 210]], [[40, 66, 77], [160, 133, 99], [226, 218, 199]]],
    gas: [[[65, 64, 93], [150, 135, 145], [226, 206, 179]], [[104, 67, 61], [181, 130, 100], [242, 218, 178]]],
    haze: [[[62, 79, 110], [129, 157, 177], [204, 214, 207]], [[70, 57, 92], [152, 127, 148], [226, 206, 189]]]
  };
  const [dark, mid, light] = palettes[family][Math.floor(random() * 2)];
  const phase = random() * 6, belts = 14 + random() * 14;
  const cosLon = new Float32Array(width), sinLon = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    const longitude = (x + 0.5) * 2 * Math.PI / width;
    cosLon[x] = Math.cos(longitude);
    sinLon[x] = Math.sin(longitude);
  }
  for (let row = 0; row < height; row++) {
    const lat = Math.PI * (0.5 - (row + 0.5) / height);
    const radius = Math.cos(lat), y = Math.sin(lat);
    for (let col = 0; col < width; col++) {
      const x = radius * cosLon[col], z = radius * sinLon[col];
      const broad = noise(x * 2.2, y * 2.2, z * 2.2);
      const fold = noise(x * 7 + 2 * broad, y * 7, z * 7 - broad);
      const fine = noise(x * 24, y * 24, z * 24);
      const grain = noise(x * 85 + fold, y * 85, z * 85);
      let value = 0.5 * broad + 0.29 * fold + 0.14 * fine + 0.07 * grain;
      if (family === 'gas' || family === 'haze') {
        const flow = y * belts + phase + 3.2 * broad + 1.6 * fold;
        const stream = Math.sin(flow) * 0.17 + Math.sin(3.6 * flow + 4 * fine) * 0.06;
        value += stream * (family === 'gas' ? 1 : 0.42);
      } else if (family === 'temperate') {
        const land = Math.max(0, Math.min(1, (value - 0.44) * 24));
        value = 0.12 + 0.3 * value + land * (0.25 + 0.2 * fold) + 0.23 * Math.pow(Math.abs(y), 8);
      } else {
        const ridge = 1 - Math.abs(2 * fold - 1);
        value += 0.22 * (ridge * ridge - 0.4) + 0.15 * (grain - 0.5);
      }
      value = Math.max(0, Math.min(1, (value - 0.5) * 1.55 + 0.5));
      const lo = value < 0.5 ? dark : mid, hi = value < 0.5 ? mid : light;
      const mix = value < 0.5 ? value * 2 : value * 2 - 1;
      const offset = (row * width + col) * 4;
      for (let k = 0; k < 3; k++) pixels.data[offset + k] = lo[k] + (hi[k] - lo[k]) * mix;
      pixels.data[offset + 3] = 255;
    }
  }
  context.putImageData(pixels, 0, 0);
}
