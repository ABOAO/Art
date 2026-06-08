// ===== The Starry Night - shaders =====
// WebGL2 GLSL ES 3.00. A Van Gogh-inspired sky with explicit spiral fields,
// haloed stars, ringed moon strokes, and a hand-drawn blue X-eyed mountain.

window.STARRY_VERT = `#version 300 es
in vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }
`;

window.STARRY_FRAG = `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2  uRes;
uniform float uTime;
uniform vec2  uMouse;        // 0..1, y up
uniform float uMouseActive;  // eased 0..1

uniform float uFlowSpeed;
uniform float uSwirlScale;
uniform float uImpasto;
uniform float uStarDensity;
uniform float uWarmth;
uniform float uFujiSize;
uniform float uMouseForce;
uniform float uBrush;

// ---------------- noise ----------------
vec2 hash2(vec2 p){
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453) * 2.0 - 1.0;
}

float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = dot(hash2(i + vec2(0.0, 0.0)), f - vec2(0.0, 0.0));
  float b = dot(hash2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(hash2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(hash2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p){
  float v = 0.0, a = 0.55;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for(int i = 0; i < 5; i++){
    v += a * vnoise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}

vec2 curl(vec2 p){
  float e = 0.07;
  float dx = fbm(p + vec2(0.0, e)) - fbm(p - vec2(0.0, e));
  float dy = fbm(p + vec2(e, 0.0)) - fbm(p - vec2(e, 0.0));
  return vec2(dx, -dy) / (2.0 * e);
}

mat2 rot(float a){
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float sdSegment(vec2 p, vec2 a, vec2 b){
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);
  return length(pa - ba * h);
}

float inkLine(float d, float w){
  return smoothstep(w * 2.1, w * 0.55, d);
}

float ellipseFill(vec2 p, vec2 r){
  return smoothstep(1.04, 0.92, length(p / r));
}

float ellipseRing(vec2 p, vec2 r, float w){
  float d = abs(length(p / r) - 1.0);
  return smoothstep(w, 0.0, d);
}

float starrySpiral(vec2 uv, vec2 center, float radius, float turns, float phase, float aspX){
  vec2 d = (uv - center) * vec2(aspX, 1.0);
  float r = length(d);
  float a = atan(d.y, d.x);
  float shell = smoothstep(radius, 0.0, r);
  float arm = 0.5 + 0.5 * sin(a * turns - r * 34.0 + phase + fbm(d * 6.0) * 1.8);
  float broken = smoothstep(0.22, 0.92, arm);
  float notch = 0.5 + 0.5 * sin((uv.x + uv.y) * 96.0 + phase * 0.7);
  return shell * broken * (0.62 + 0.38 * notch);
}

float starryDarkSpiral(vec2 uv, vec2 center, float radius, float turns, float phase, float aspX){
  vec2 d = (uv - center) * vec2(aspX, 1.0);
  float r = length(d);
  float a = atan(d.y, d.x);
  float shell = smoothstep(radius, 0.0, r);
  float arm = 0.5 + 0.5 * sin(a * turns - r * 43.0 + phase + 1.7);
  return shell * smoothstep(0.54, 0.96, arm);
}

float streamBand(vec2 uv){
  float y1 = 0.38 + 0.18 * sin((uv.x - 0.12) * 3.7) + 0.035 * sin(uv.x * 17.0);
  float y2 = 0.61 + 0.11 * sin((uv.x + 0.18) * 5.1) + 0.020 * sin(uv.x * 29.0);
  float b1 = smoothstep(0.110, 0.010, abs(uv.y - y1));
  float b2 = smoothstep(0.090, 0.012, abs(uv.y - y2));
  return max(b1 * smoothstep(0.03, 0.28, uv.y), b2 * smoothstep(0.20, 0.58, uv.y));
}

float starMask(vec2 uv, vec2 center, float radius, float seed, float aspX){
  vec2 d = (uv - center) * vec2(aspX, 1.0);
  float r = length(d);
  float a = atan(d.y, d.x);
  float halo = smoothstep(radius * 1.85, 0.0, r);
  float rings = 0.5 + 0.5 * sin(a * 7.0 - r * 74.0 + seed + uTime * 0.22);
  float broken = smoothstep(0.18, 0.96, rings);
  float core = smoothstep(radius * 0.24, 0.0, r);
  return halo * (0.35 + 0.65 * broken) + core * 1.25;
}

// Star map traced from the canvas: a loose arc across the upper sky, with
// Venus (the morning star, i==0) burning largest to the right of centre.
vec2 starPos(int i){
  if(i == 0) return vec2(0.720, 0.560);  // Venus / morning star
  if(i == 1) return vec2(0.092, 0.820);  // far upper-left
  if(i == 2) return vec2(0.205, 0.730);
  if(i == 3) return vec2(0.300, 0.815);
  if(i == 4) return vec2(0.150, 0.585);
  if(i == 5) return vec2(0.395, 0.700);
  if(i == 6) return vec2(0.470, 0.800);
  if(i == 7) return vec2(0.610, 0.730);
  if(i == 8) return vec2(0.660, 0.470);
  if(i == 9) return vec2(0.250, 0.640);
  return vec2(0.555, 0.640);
}

float starSize(int i){
  if(i == 0) return 0.075;  // Venus dominates
  if(i == 1) return 0.046;
  if(i == 2) return 0.040;
  if(i == 3) return 0.052;
  if(i == 4) return 0.036;
  if(i == 5) return 0.044;
  if(i == 6) return 0.050;
  if(i == 7) return 0.042;
  if(i == 8) return 0.038;
  if(i == 9) return 0.039;
  return 0.034;
}

float cloudSketch(vec2 uv, vec2 center, float scale, float aspX){
  vec2 p = (uv - center) * vec2(aspX, 1.0) / scale;
  float a = ellipseRing(p - vec2(-0.62, -0.04), vec2(0.50, 0.22), 0.095);
  float b = ellipseRing(p - vec2(-0.08, 0.09), vec2(0.62, 0.28), 0.095);
  float c = ellipseRing(p - vec2(0.56, -0.02), vec2(0.48, 0.20), 0.095);
  float base = inkLine(sdSegment(p, vec2(-1.15, -0.20), vec2(1.10, -0.20)), 0.040);
  float trim = smoothstep(1.18, 0.25, length(p));
  return max(max(max(a, b), c), base) * trim;
}

// Hand-drawn mountain top, shaped after the supplied blue sketch.
float fujiTop(float fx, float halfW, float peakH, float baseY){
  float x = clamp(fx / max(halfW, 0.001), -1.0, 1.0);
  float nx = abs(x);
  float baseSlope = pow(max(1.0 - nx, 0.0), 0.62) * 0.54;
  float leftDome = 0.93 * exp(-pow((x + 0.40) / 0.46, 2.0));
  float midPeak = 0.72 * exp(-pow((x + 0.03) / 0.27, 2.0));
  float rightMound = 0.60 * exp(-pow((x - 0.36) / 0.38, 2.0));
  float profile = max(baseSlope, max(leftDome, max(midPeak, rightMound)));
  profile *= 1.0 - smoothstep(0.92, 1.03, nx);
  float hand = 0.012 * sin(x * 18.0 + 0.8) + 0.010 * fbm(vec2(x * 13.0, 3.1));
  hand *= smoothstep(0.02, 0.22, profile) * (1.0 - smoothstep(0.86, 1.0, nx));
  return baseY + peakH * (profile + hand);
}

void main(){
  vec2 uv  = gl_FragCoord.xy / uRes;
  vec2 asp = vec2(uRes.x / uRes.y, 1.0);
  vec2 p   = (uv - 0.5) * asp;

  float t = uTime * uFlowSpeed;
  float breath = 0.5 + 0.5 * sin(uTime * 0.22);

  // ---- mouse vortex: stir the painterly flow ----
  vec2 mp = (uMouse - 0.5) * asp;
  vec2 toM = p - mp;
  float md = length(toM);
  float infl = uMouseForce * 1.45 * exp(-md * md * 7.0) * uMouseActive;
  p = mp + rot(infl) * toM;

  // ---- domain-warped brush field ----
  vec2 q = p * uSwirlScale;
  vec2 w = q;
  float amp = 1.0;
  for(int i = 0; i < 5; i++){
    vec2 g = curl(w * 0.9 + vec2(0.0, t * 0.13) + float(i) * 1.7);
    w += g * amp;
    amp *= 0.6;
  }
  w += vec2(t * 0.045, t * 0.018);

  vec2 dir  = normalize(curl(w * 0.9) + 1e-4);
  vec2 perp = vec2(-dir.y, dir.x);
  float across = dot(w, perp);
  float along  = dot(w, dir);

  float base = fbm(w * 0.72) * 0.5 + 0.5;
  base = smoothstep(0.16, 0.88, base);

  float bands = sin(across * 15.0 + fbm(w * 0.84) * 2.1 + along * 0.55);
  float ridges = bands;
  float micro  = vnoise(vec2(along * 22.0, across * 6.5));
  float v = clamp(base + uBrush * 0.17 * bands, 0.0, 1.0);

  // ---- Starry Night composition: the iconic interlocking double swirl ----
  // Two counter-rotating spirals roll across the upper-center of the sky like a
  // breaking wave, exactly as in Van Gogh's canvas; a smaller eddy trails left.
  float swirlA = starrySpiral(uv, vec2(0.430, 0.660), 0.210,  3.05,  t * 0.75, asp.x);
  float swirlB = starrySpiral(uv, vec2(0.585, 0.612), 0.165, -3.45, -t * 0.88, asp.x);
  float swirlL = starrySpiral(uv, vec2(0.250, 0.585), 0.110,  3.60, -t * 0.95, asp.x);
  float centralSwirl = clamp(max(max(swirlA, swirlB), swirlL * 0.85), 0.0, 1.0);
  float centralInk   = clamp(max(
        starryDarkSpiral(uv, vec2(0.430, 0.660), 0.215,  2.95,  t * 0.60, asp.x),
        starryDarkSpiral(uv, vec2(0.585, 0.612), 0.170, -3.35, -t * 0.70, asp.x)), 0.0, 1.0);
  float lowerSwirl   = swirlL;
  float stream       = streamBand(uv);
  float flowLight    = clamp(centralSwirl * 0.92 + lowerSwirl * 0.40 + stream * 0.70, 0.0, 1.0);
  v = clamp(v + flowLight * 0.34, 0.0, 1.0);

  // ---- crescent moon in the upper-right, wrapped in concentric haloes ----
  vec2 moonD = (uv - vec2(0.840, 0.790)) * vec2(asp.x, 1.0);
  float mr = length(moonD);
  float ma = atan(moonD.y, moonD.x);
  float moonHalo = smoothstep(0.255, 0.0, mr);
  // crescent = bright disc minus an offset disc, opening toward lower-left
  float moonDisc = smoothstep(0.090, 0.074, mr);
  float moonBite = smoothstep(0.082, 0.066, length(moonD - vec2(0.034, 0.026)));
  float moonCore = clamp(moonDisc - moonBite, 0.0, 1.0);
  // concentric painted rings radiating out from the moon
  float moonStroke = moonHalo * smoothstep(0.20, 0.94, 0.5 + 0.5 * sin(mr * 78.0 - ma * 4.0 + t * 0.6));

  vec3 starCol = vec3(0.0);
  float starRelief = 0.0;
  for(int i = 0; i < 11; i++){
    vec2 c = starPos(i);
    float r = starSize(i) * (0.78 + uStarDensity * 0.55);
    float s = float(i) * 5.17 + 1.3;
    float sm = starMask(uv, c, r, s, asp.x);
    float pulse = 0.83 + 0.17 * sin(uTime * 0.55 + s);
    vec3 pale = vec3(0.92, 0.92, 0.67);
    vec3 ochre = vec3(1.00, 0.72, 0.18);
    vec3 blueWhite = vec3(0.70, 0.84, 0.92);
    vec3 local = mix(pale, ochre, fract(float(i) * 0.37));
    local = mix(local, blueWhite, 0.22 * smoothstep(0.0, 0.6, sm));
    starCol += local * sm * pulse * (0.52 + uStarDensity * 0.90);
    starRelief += sm;
  }

  float sketchClouds =
    cloudSketch(uv, vec2(0.235, 0.610), 0.055, asp.x) +
    cloudSketch(uv, vec2(0.745, 0.520), 0.048, asp.x) +
    cloudSketch(uv, vec2(0.115, 0.715), 0.038, asp.x);
  sketchClouds = clamp(sketchClouds, 0.0, 1.0);

  // ============ hand-drawn mountain geometry ============
  float fmask = 0.0, cap = 0.0, eyes = 0.0, eyePatch = 0.0, eyeRim = 0.0;
  float rim = 0.0, hatch = 0.0, innerRidge = 0.0, mountainPaper = 0.0;
  if(uFujiSize > 0.01){
    float halfW = 0.300 * uFujiSize;
    float peakH = 0.505 * uFujiSize;
    float baseY = 0.010;
    float fx = uv.x - 0.5;
    float outlineWobble = 0.0035 * sin(fx * 90.0) + 0.0045 * fbm(vec2(fx * 24.0, 8.0));
    float topY = fujiTop(fx, halfW, peakH, baseY) + outlineWobble;
    float edge = 0.0038 + 0.0045 * uFujiSize;
    float widthMask = 1.0 - smoothstep(halfW - 0.004, halfW + 0.014, abs(fx));
    fmask = smoothstep(topY + edge, topY - edge, uv.y) * widthMask;

    float topRim = smoothstep(edge * 1.65, edge * 0.34, abs(uv.y - topY));
    float secondRim = smoothstep(edge * 1.45, edge * 0.44, abs(uv.y - topY + 0.007 + 0.002 * sin(fx * 55.0)));
    float sideRim = smoothstep(0.014, 0.0018, abs(abs(fx) - halfW))
                  * smoothstep(baseY - 0.020, baseY + 0.070, uv.y)
                  * smoothstep(topY - 0.012, topY - 0.110, uv.y);
    rim = clamp(max(max(topRim, secondRim * 0.42) * widthMask, sideRim), 0.0, 1.0);

    float capDrop = (0.072 + 0.008 * sin(fx * 20.0) + 0.010 * fbm(vec2(fx * 18.0, 2.0))) * uFujiSize;
    float capLine = topY - capDrop;
    cap = smoothstep(capLine - 0.005, capLine + 0.009, uv.y) * fmask;

    float eyeY = baseY + peakH * 0.385;
    for(int e = 0; e < 2; e++){
      float ex = (e == 0 ? -1.0 : 1.0) * 0.063 * uFujiSize;
      vec2 ep = (vec2(fx, uv.y) - vec2(ex, eyeY)) * vec2(asp.x, 1.0);
      float er = 0.044 * uFujiSize;
      float eyeFill = ellipseFill(ep, vec2(er * 0.80, er * 1.02));
      float patchRim = ellipseRing(ep, vec2(er * 0.80, er * 1.02), 0.060);
      float x1 = inkLine(sdSegment(ep, vec2(-er * 0.43, -er * 0.48), vec2(er * 0.43, er * 0.48)), er * 0.075);
      float x2 = inkLine(sdSegment(ep, vec2(-er * 0.43, er * 0.48), vec2(er * 0.43, -er * 0.48)), er * 0.075);
      eyePatch = max(eyePatch, eyeFill * fmask);
      eyeRim = max(eyeRim, patchRim * eyeFill * fmask);
      eyes = max(eyes, max(x1, x2) * eyeFill * fmask);
    }

    float bodyNoise = fbm(vec2(fx * 18.0, uv.y * 7.0));
    float dash = smoothstep(0.040, 0.006, abs(sin(fx * 52.0 + uv.y * 82.0 + bodyNoise * 3.1)));
    float broken = smoothstep(0.66, 0.99, fract(fx * 18.0 - uv.y * 11.0 + bodyNoise * 1.8));
    hatch = dash * broken * fmask * (1.0 - cap) * 0.62;

    vec2 lp = vec2(fx / max(halfW, 0.001), (uv.y - baseY) / max(peakH, 0.001));
    float ridgeA = inkLine(sdSegment(lp, vec2(-0.18, 0.14), vec2(-0.02, 0.50)), 0.0065);
    float ridgeB = inkLine(sdSegment(lp, vec2(0.07, 0.32), vec2(0.27, 0.50)), 0.0055);
    float ridgeC = inkLine(sdSegment(lp, vec2(-0.44, 0.24), vec2(-0.30, 0.40)), 0.0050);
    innerRidge = max(max(ridgeA, ridgeB), ridgeC) * fmask * 0.72;

    mountainPaper = (0.5 + 0.5 * fbm(vec2(fx * 28.0, uv.y * 16.0))) * fmask;
    rim = clamp(rim + innerRidge * 0.72 + hatch * 0.22 + eyeRim, 0.0, 1.0);
  }

  sketchClouds *= (1.0 - fmask * 0.75);

  // ============ impasto height field ============
  float heightSky = v
                  + uBrush * (0.075 * ridges + 0.042 * micro)
                  + flowLight * 0.090
                  + centralInk * 0.035
                  + (moonStroke + moonCore) * 0.125
                  + starRelief * 0.040
                  + sketchClouds * 0.040;

  float fbrush = fbm(vec2((uv.x - 0.5) * 20.0, uv.y * 9.0));
  float heightFuji = 0.50 + 0.018 * fbrush + cap * 0.018 + hatch * 0.010;
  float height = mix(heightSky, heightFuji, fmask);
  height -= rim * 0.055;
  height -= eyes * 0.035;

  float hx = dFdx(height);
  float hy = dFdy(height);
  float k = (0.35 + uImpasto * 1.6) * 40.0;
  vec3 n = normalize(vec3(-hx * k, -hy * k, 1.0));
  vec3 L = normalize(vec3(-0.45, 0.7, 0.62));
  float diff = clamp(dot(n, L) * 0.5 + 0.5, 0.0, 1.0);
  float spec = pow(clamp(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 26.0);

  // ============ sky palette ============
  vec3 c1 = vec3(0.020, 0.040, 0.145);
  vec3 c2 = vec3(0.045, 0.115, 0.360);
  vec3 c3 = vec3(0.120, 0.310, 0.630);
  vec3 c4 = vec3(0.560, 0.735, 0.870);
  vec3 sky = mix(c1, c2, smoothstep(0.00, 0.45, v));
  sky = mix(sky, c3, smoothstep(0.34, 0.74, v));
  sky = mix(sky, c4, smoothstep(0.66, 1.00, v));

  vec3 paleStroke = vec3(0.66, 0.78, 0.88);
  vec3 greenStroke = vec3(0.58, 0.66, 0.42);
  vec3 deepInk = vec3(0.012, 0.025, 0.100);
  sky = mix(sky, paleStroke, flowLight * (0.46 + 0.22 * uBrush));
  // cream highlights ride the crests of the central vortex, as in the canvas
  sky += vec3(0.95, 0.90, 0.62) * centralSwirl * 0.10 * (0.6 + 0.4 * breath);
  sky = mix(sky, greenStroke, stream * 0.18 * (0.4 + uWarmth));
  sky = mix(sky, deepInk, centralInk * 0.32);

  vec3 gold = vec3(0.98, 0.80, 0.25);
  vec3 lemon = vec3(0.98, 0.92, 0.58);
  sky += gold * (moonHalo * 0.20 + moonStroke * 0.46 + moonCore * 1.06) * (0.86 + 0.14 * breath);
  sky += lemon * moonStroke * 0.22;
  sky += starCol;
  sky = mix(sky, vec3(0.76, 0.86, 0.92), sketchClouds * 0.42);

  // ============ mountain color ============
  vec3 fujiBody = vec3(0.48, 0.76, 0.82);
  vec3 fujiShade = vec3(0.35, 0.64, 0.72);
  vec3 fujiTopLight = vec3(0.63, 0.82, 0.85);
  vec3 pencil = vec3(0.105, 0.115, 0.120);
  float flatShade = smoothstep(0.58, 0.05, uv.y) * 0.20
                  + smoothstep(0.00, 0.28, abs(uv.x - 0.5)) * 0.10;
  vec3 fcol = mix(fujiBody, fujiShade, flatShade);
  fcol = mix(fcol, fujiTopLight, cap * 0.30);
  fcol += (mountainPaper - 0.5) * vec3(0.050, 0.060, 0.052);
  fcol = mix(fcol, vec3(0.88, 0.92, 0.91), eyePatch * 0.95);
  fcol = mix(fcol, pencil, clamp(rim * 1.10 + hatch * 0.30, 0.0, 1.0));
  fcol = mix(fcol, vec3(0.035, 0.045, 0.060), eyes);

  // ============ lighting, grain, vignette ============
  vec3 skyLit = sky * (0.34 + 0.78 * diff);
  skyLit += spec * (0.28 + 0.45 * uImpasto) * mix(vec3(0.8, 0.86, 1.0), vec3(1.0, 0.95, 0.72), uWarmth);
  vec3 col = mix(skyLit, fcol, fmask);

  float grain = vnoise(uv * uRes.xy * 0.18) * 0.006;
  float canvas = sin(uv.x * uRes.x * 0.36) * sin(uv.y * uRes.y * 0.30) * 0.002;
  col += grain + canvas;
  float vig = smoothstep(1.38, 0.42, length((uv - 0.5) * vec2(1.0, 1.1)));
  col *= 0.86 + 0.14 * vig;

  col = pow(clamp(col, 0.0, 1.0), vec3(0.90));
  fragColor = vec4(col, 1.0);
}
`;
