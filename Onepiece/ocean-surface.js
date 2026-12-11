import * as THREE from "../shared/vendor/three.module.js";

// Spend the existing vertex budget near the hull. The perimeter still reaches
// the horizon, while the close grid resolves the swells sampled by buoyancy.
export function oceanGeometry() {
  const geometry = new THREE.PlaneGeometry(2, 2, 152, 152);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const stretch = x => x * (24 + 356 * x * x);
  for (let i = 0; i < positions.count; i++) {
    positions.setXYZ(i, stretch(positions.getX(i)), 0, stretch(positions.getZ(i)));
  }
  geometry.computeBoundingSphere();
  return geometry;
}

// Wind-aligned wavelets on a torus. Store slopes and height so animated layers
// can share one small, mip-filtered texture on desktop and mobile.
export function makeWavelets() {
  const size = 256;
  const heights = new Float32Array(size * size);
  const texels = new Uint8Array(size * size * 4);
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const a = 2 * Math.PI * x / size;
      const b = 2 * Math.PI * z / size;
      const bend = 1.2 * Math.sin(a + 2*b) + 0.67 * Math.sin(2*a - 3*b + 2);
      const cross = 0.8 * Math.sin(2*a + b + 1.7);
      const h = 0.38 * Math.sin(5*a + 2*b + bend)
        + 0.22 * Math.sin(8*a + 3*b + 1.7*bend + 0.9)
        + 0.15 * Math.sin(11*a + b + 2.1*bend)
        + 0.09 * Math.sin(16*a + 6*b + 2.8*bend + 2)
        + 0.11 * Math.sin(2*a - 6*b + cross)
        + 0.08 * Math.sin(7*a - 8*b + 1.6*cross + 4);
      heights[z * size + x] = h + 0.27 * h * h;
    }
  }
  const at = (x, z) => heights[(z & 255) * size + (x & 255)];
  const encode = v => Math.round(THREE.MathUtils.clamp(v * 0.5 + 0.5, 0, 1) * 255);
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const i = 4 * (z * size + x);
      texels[i] = encode(2.8 * (at(x+1, z) - at(x-1, z)));
      texels[i+1] = encode(2.8 * (at(x, z+1) - at(x, z-1)));
      texels[i+2] = encode(at(x, z));
      texels[i+3] = 255;
    }
  }
  const texture = new THREE.DataTexture(texels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export const oceanFragment = `
  uniform float uTime;
  uniform float uAmp;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uFogColor;
  uniform vec2 uFogRange;
  uniform bool uHasSkyMap;
  uniform sampler2D uSkyMap;
  uniform sampler2D uReflectionMap;
  uniform sampler2D uWavelets;
  uniform vec2 uShipPosition;
  uniform vec4 uVessel; // heading XZ, hull half-length, speed relative to full throttle
  varying vec3 vWorld;
  varying vec3 vN;
  varying float vCrest;
  varying vec4 vReflectionCoord;

  vec3 reflectedSky(vec3 direction) {
    vec2 uv = vec2(atan(direction.z, direction.x) * 0.159155 + 0.5,
                   0.502 + asin(clamp(direction.y, 0.0, 0.99)) * 0.31831);
    return uHasSkyMap ? texture2D(uSkyMap, uv).rgb : mix(uFogColor, vec3(0.17, 0.35, 0.56), uv.y);
  }
  void main() {
    vec2 p = vWorld.xz;
    vec3 view = normalize(cameraPosition - vWorld);
    float distanceToEye = length(cameraPosition - vWorld);
    const mat2 turn = mat2(0.866, -0.5, 0.5, 0.866);
    vec3 longRipples = texture2D(uWavelets, p / 24.0 + vec2(0.014, 0.003) * uTime).rgb * 2.0 - 1.0;
    vec3 crossRipples = texture2D(uWavelets, turn * p / 11.7 + vec2(-0.009, 0.021) * uTime).rgb * 2.0 - 1.0;
    vec3 shortRipples = texture2D(uWavelets, p.yx / 5.1 + vec2(-0.018, 0.026) * uTime).rgb * 2.0 - 1.0;
    vec3 capillary = texture2D(uWavelets, turn * p / 2.15 + vec2(0.034, -0.012) * uTime).rgb * 2.0 - 1.0;
    vec2 slope = 0.47 * longRipples.rg + 0.29 * (crossRipples.rg * turn)
      + 0.17 * shortRipples.gr + 0.12 * (capillary.rg * turn);
    slope *= mix(1.0, 0.48, smoothstep(30.0, 155.0, distanceToEye));
    vec3 normal = normalize(vN + vec3(-slope.x, 0.0, -slope.y) * (0.75 + 0.30 * uAmp));
    float facing = clamp(mix(dot(view, normal), view.y, 0.24), 0.0, 1.0);
    float fresnel = 0.023 + 0.977 * pow(1.0 - facing, 5.0);

    float towardLight = dot(normal, normalize(vec3(-0.32, 0.32, -0.81)));
    float litWater = clamp(0.26 + towardLight * 0.58 + 0.21 * vCrest + 0.12 * longRipples.b, 0.0, 1.0);
    vec3 water = mix(uDeep, uShallow, litWater);
    vec3 reflected = reflect(-view, normal);
    vec3 sky = reflectedSky(reflected);
    vec2 fromShip = p - uShipPosition;
    float nearShip = 1.0 - smoothstep(9.0, 34.0, length(fromShip));
    // Break up the reflected hull on individual wave facets. Screen-space
    // distortion uses the camera axes so it rotates with the orbit view.
    vec2 projected = vReflectionCoord.xy / max(vReflectionCoord.w, 0.001);
    vec3 viewSlope = mat3(viewMatrix) * vec3(normal.x, 0.0, normal.z);
    vec2 distortion = viewSlope.xy * (0.064 + 0.033 * nearShip);
    vec3 mirror = texture2D(uReflectionMap, clamp(projected + distortion, 0.002, 0.998)).rgb;
    vec3 reflection = mix(sky, mirror, 0.14 + 0.58 * nearShip);
    // Most facets see diffuse skylight. The copper stripe belongs to facets
    // facing the sun, and shadowed facets below the local horizon see water.
    vec3 light = uHasSkyMap ? normalize(vec3(-0.17, 0.14, -0.98)) : normalize(uSunDir);
    float alignment = dot(-view.xz, light.xz) / max(length(view.xz) * length(light.xz), 0.001);
    float warmBand = smoothstep(0.74, 0.995, alignment);
    float luminance = dot(reflection, vec3(0.2126, 0.7152, 0.0722));
    vec3 skyFill = luminance * vec3(0.40, 0.76, 0.92);
    reflection = mix(skyFill, reflection, 0.16 + 0.67 * warmBand);
    reflection *= 0.65 + 0.35 * smoothstep(-0.10, 0.21, reflected.y);
    vec3 color = mix(water, reflection, 0.045 + 0.62 * fresnel);

    vec3 halfway = normalize(light + view);
    float glint = pow(max(dot(normal, halfway), 0.0), 173.0);
    float sunward = smoothstep(-0.10, 0.74, dot(-view.xz, light.xz));
    color += vec3(1.0, 0.69, 0.37) * uSunColor * glint * sunward * 1.42;

    float textureCrest = 0.58 * longRipples.b + 0.32 * crossRipples.b + 0.10 * shortRipples.b;
    float breaking = smoothstep(0.57, 0.98, vCrest + 0.32 * textureCrest);
    float flecks = smoothstep(0.19, 0.51, textureCrest + 0.17 * shortRipples.r);
    float lace = smoothstep(-0.10, 0.37, capillary.b + 0.28 * shortRipples.r);
    float foam = breaking * flecks * lace * min(0.48, uAmp * 0.5);
    float behindBow = uVessel.z - dot(fromShip, uVessel.xy);
    float across = abs(dot(fromShip, vec2(uVessel.y, -uVessel.x)));
    float bowLine = uVessel.z * 0.27 * (1.0 - exp(-0.8 * max(behindBow, 0.0))) + 0.22 * behindBow;
    float bowDistance = (across - bowLine - textureCrest * 0.38) / 0.48;
    float wash = exp(-bowDistance * bowDistance);
    wash *= smoothstep(0.0, 2.6, behindBow) * (1.0 - smoothstep(7.0, 16.0, behindBow));
    foam = max(foam, wash * uVessel.w * (0.48 + 0.42 * textureCrest));
    color = mix(color, vec3(0.58, 0.78, 0.80), foam * (1.0 - smoothstep(52.0, 145.0, distanceToEye)));
    float haze = smoothstep(uFogRange.x, uFogRange.y, distanceToEye);
    color = mix(color, mix(uFogColor, reflectedSky(vec3(reflected.x, 0.01, reflected.z)), 0.43), haze * 0.42);
    // Match the actual ray into the sky dome at the outer edge. A high orbit
    // sees the photographed distant sea below the horizon as well as the sky.
    float edge = smoothstep(145.0, 360.0, max(abs(fromShip.x), abs(fromShip.y)));
    if (uHasSkyMap && edge > 0.0) {
      vec3 eye = cameraPosition - vec3(uShipPosition.x, 0.0, uShipPosition.y);
      float projection = dot(eye, view);
      float rayDistance = projection + sqrt(max(0.0, projection * projection + 420.0 * 420.0 - dot(eye, eye)));
      vec3 skyPoint = normalize(eye - view * rayDistance);
      vec2 uv = vec2(atan(skyPoint.z, skyPoint.x) * 0.159155 + 0.5,
                     asin(clamp(skyPoint.y, -1.0, 1.0)) * 0.31831 + 0.5);
      vec3 horizon = pow(texture2D(uSkyMap, uv).rgb, vec3(0.88)) * vec3(0.96, 1.0, 1.08);
      color = mix(color, horizon, edge);
    }
    gl_FragColor = vec4(color, 1.0);
  }
`;
