(() => {
  'use strict';

  /**
   * Codex Pulse v1.0 — 8 Authentic WebGL2 Dynamic Backdrops
   * Faithfully ported from upstream open-source GLSL implementations:
   * - React Bits (MIT, DavidHDev/react-bits): LightRays, SideRays, GhostFibers, Galaxy, LiquidChrome, Iridescence
   * - Paper Shaders (Apache-2.0, paper-design/shaders): NeuroNoise, Water
   * Each shader keeps its authentic native physical mouse interaction (zero dirty cursor spotlight glow),
   * balanced eye-comfort luminance for coding legibility, Porcelain Light support, and optional OKLab accent tinting.
   */

  const AMBIENT_SCENES = {
    light_rays:    { id: 'light_rays',    name: '顶窗光束', tag: 'ReactBits · LightRays',    desc: '光柱随鼠微倾' },
    side_rays:     { id: 'side_rays',     name: '侧射光幕', tag: 'ReactBits · SideRays',     desc: '双色光束含尘' },
    ghost_fibers:  { id: 'ghost_fibers',  name: '幽光纤维', tag: 'ReactBits · GhostFibers',  desc: '3D丝带随鼠拨开' },
    galaxy:        { id: 'galaxy',        name: '深空星野', tag: 'ReactBits · Galaxy',       desc: '星芒斥力视差' },
    liquid_metal:  { id: 'liquid_metal',  name: '液态水银', tag: 'ReactBits · LiquidChrome', desc: '摄影棚反射涟漪' },
    iridescence:   { id: 'iridescence',   name: '流彩珠母', tag: 'ReactBits · Iridescence',  desc: '流体旋涡折光' },
    neuro_noise:   { id: 'neuro_noise',   name: '神经脉络', tag: 'Paper · NeuroNoise',       desc: '15层有机丝膜' },
    water_shimmer: { id: 'water_shimmer', name: '静水波纹', tag: 'Paper · Water',            desc: '双层焦散水波' }
  };

  // Harmonized Surface Palettes (Dark & Porcelain Light) paired with each authentic shader
  const WALL_SURFACE_TINTS = {
    light_rays: {
      dark:  { canvas: '#090b10', sidebar: '#06080c', card: '#10141c', elevated: '#181e2a', rail: '#0c1017', composer: '#11161f', border: 'rgba(196,214,236,0.13)', accent: '#b4c8e0' },
      light: { canvas: '#f3f5f8', sidebar: '#eaeef3', card: '#f8fafc', elevated: '#e6ebf2', rail: '#eef1f6', composer: '#fafcfe', border: 'rgba(54,74,102,0.11)', accent: '#4d678b' }
    },
    side_rays: {
      dark:  { canvas: '#0c0b0e', sidebar: '#08080a', card: '#141318', elevated: '#1e1c24', rail: '#100f14', composer: '#16141b', border: 'rgba(226,196,156,0.13)', accent: '#d8b484' },
      light: { canvas: '#f6f4f0', sidebar: '#eeebe5', card: '#faf9f6', elevated: '#ebe6de', rail: '#f2efe9', composer: '#fcfbf8', border: 'rgba(116,90,56,0.11)', accent: '#8c6d43' }
    },
    ghost_fibers: {
      dark:  { canvas: '#0a0812', sidebar: '#07060d', card: '#120f20', elevated: '#1c1730', rail: '#0e0c19', composer: '#141022', border: 'rgba(182,162,246,0.14)', accent: '#a78bfa' },
      light: { canvas: '#f4f2fa', sidebar: '#ece8f5', card: '#f9f7fc', elevated: '#e8e2f4', rail: '#f0ecf8', composer: '#fbfafd', border: 'rgba(104,76,178,0.12)', accent: '#7c5cd6' }
    },
    galaxy: {
      dark:  { canvas: '#070910', sidebar: '#05070c', card: '#0e121e', elevated: '#161c2e', rail: '#0a0e18', composer: '#0f1421', border: 'rgba(168,188,224,0.13)', accent: '#9bb4dc' },
      light: { canvas: '#f2f4f9', sidebar: '#e9edf5', card: '#f7f9fc', elevated: '#e5eaf4', rail: '#edf0f7', composer: '#f9fbfe', border: 'rgba(56,74,112,0.11)', accent: '#4e6799' }
    },
    liquid_metal: {
      dark:  { canvas: '#0a0b0e', sidebar: '#07080a', card: '#121318', elevated: '#1b1d24', rail: '#0e0f13', composer: '#13151a', border: 'rgba(202,208,220,0.13)', accent: '#bcc4d4' },
      light: { canvas: '#f3f4f6', sidebar: '#ebedf1', card: '#f8f9fb', elevated: '#e7e9ef', rail: '#eef0f4', composer: '#fafbfd', border: 'rgba(63,68,82,0.11)', accent: '#5a6274' }
    },
    iridescence: {
      dark:  { canvas: '#0b0a12', sidebar: '#08070d', card: '#13121e', elevated: '#1d1b2c', rail: '#0f0e18', composer: '#151321', border: 'rgba(196,184,224,0.14)', accent: '#b8a8d8' },
      light: { canvas: '#f5f3f9', sidebar: '#ede9f3', card: '#faf8fc', elevated: '#e9e4f2', rail: '#f1eef6', composer: '#fcfbfe', border: 'rgba(92,76,128,0.11)', accent: '#7561a3' }
    },
    neuro_noise: {
      dark:  { canvas: '#080b13', sidebar: '#06080e', card: '#101522', elevated: '#182034', rail: '#0c101b', composer: '#111725', border: 'rgba(156,182,226,0.14)', accent: '#8fb0e0' },
      light: { canvas: '#f2f5fa', sidebar: '#e9eef6', card: '#f7f9fd', elevated: '#e5ebf5', rail: '#edf1f8', composer: '#f9fbfe', border: 'rgba(56,82,126,0.11)', accent: '#4d70a6' }
    },
    water_shimmer: {
      dark:  { canvas: '#071118', sidebar: '#050c12', card: '#0d1b25', elevated: '#152938', rail: '#0a151e', composer: '#0e1d28', border: 'rgba(148,202,224,0.14)', accent: '#84bdd4' },
      light: { canvas: '#f0f6f9', sidebar: '#e7f0f5', card: '#f6f9fb', elevated: '#e3eef4', rail: '#ebf3f7', composer: '#f8fbfd', border: 'rgba(42,92,116,0.11)', accent: '#3e7794' }
    },
    // Static ambient presets
    starfield: {
      dark:  { canvas: '#0a0d14', sidebar: '#070a10', card: '#111520', elevated: '#192030', rail: '#0d111a', composer: '#121723', border: 'rgba(162,178,204,0.12)', accent: '#96aac8' },
      light: { canvas: '#f1f4f8', sidebar: '#e8edf4', card: '#f7f9fc', elevated: '#e5ebf3', rail: '#edf1f6', composer: '#f9fbfd', border: 'rgba(56,74,104,0.11)', accent: '#506892' }
    },
    glacier: {
      dark:  { canvas: '#080e14', sidebar: '#060a0f', card: '#0f1823', elevated: '#172534', rail: '#0b121b', composer: '#101a26', border: 'rgba(134,198,228,0.13)', accent: '#67c7e8' },
      light: { canvas: '#f1f6fa', sidebar: '#e7f0f7', card: '#f7fafd', elevated: '#e3edf5', rail: '#ecf3f8', composer: '#f9fcfe', border: 'rgba(34,94,132,0.11)', accent: '#0284c7' }
    },
    pine: {
      dark:  { canvas: '#090f0d', sidebar: '#060a09', card: '#101a17', elevated: '#182622', rail: '#0c1411', composer: '#111c19', border: 'rgba(128,218,198,0.13)', accent: '#5eead4' },
      light: { canvas: '#f0f7f5', sidebar: '#e6f1ee', card: '#f6fbf9', elevated: '#e2efeb', rail: '#ebf4f1', composer: '#f8fcfa', border: 'rgba(30,104,88,0.11)', accent: '#0f766e' }
    },
    amber: {
      dark:  { canvas: '#100d08', sidebar: '#0b0905', card: '#18130c', elevated: '#241d12', rail: '#130f09', composer: '#1a150d', border: 'rgba(229,184,106,0.13)', accent: '#e5a93c' },
      light: { canvas: '#f8f5ef', sidebar: '#f0ebe0', card: '#fcfaf5', elevated: '#eee6d6', rail: '#f4efe4', composer: '#fdfbf7', border: 'rgba(136,92,24,0.11)', accent: '#b45309' }
    },
    vinyl: {
      dark:  { canvas: '#100d0b', sidebar: '#0b0908', card: '#181411', elevated: '#231d19', rail: '#14100e', composer: '#1a1512', border: 'rgba(206,180,152,0.13)', accent: '#c4a684' },
      light: { canvas: '#f7f4ef', sidebar: '#efeae3', card: '#fbf9f6', elevated: '#ece5dc', rail: '#f3efe9', composer: '#fdfbf8', border: 'rgba(116,88,60,0.11)', accent: '#8c6b48' }
    },
    mist: {
      dark:  { canvas: '#0d0b14', sidebar: '#09080f', card: '#151220', elevated: '#1f1b2e', rail: '#110e1a', composer: '#161322', border: 'rgba(184,172,210,0.12)', accent: '#ab9ec8' },
      light: { canvas: '#f4f2f8', sidebar: '#ece9f3', card: '#f9f7fc', elevated: '#e8e3f2', rail: '#f0edf6', composer: '#fbfafd', border: 'rgba(88,72,118,0.11)', accent: '#715e96' }
    },
    rose: {
      dark:  { canvas: '#110a0e', sidebar: '#0c070a', card: '#1a1016', elevated: '#261820', rail: '#140c11', composer: '#1c1218', border: 'rgba(236,154,176,0.13)', accent: '#f08ca4' },
      light: { canvas: '#f9f3f5', sidebar: '#f2e8ec', card: '#fcf8fa', elevated: '#efe1e6', rail: '#f5ecef', composer: '#fdfafb', border: 'rgba(148,44,74,0.11)', accent: '#be123c' }
    }
  };

  // WebGL2 Fullscreen Triangle Vertex Shader (zero VBO needed)
  const FULLSCREEN_VERT_GL2 = `#version 300 es
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = corners[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

  // Shared WebGL2 Uniforms + Optional OKLab Accent Tint + Anti-Banding Dither
  const GL2_COMMON = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uRes;
uniform float uTime;
uniform float uLight;
uniform vec2 uMouse;
uniform float uMouseAct;
uniform vec2 uMouseVel;
uniform float uInteract;
uniform float uQuality;
uniform vec3 uAccent;
uniform float uTintByAccent;
uniform vec4 uRipples[8];
uniform vec4 uSwirls[6];
uniform float uBoost;
in vec2 vUv;
out vec4 fragColor;

vec3 _s2l(vec3 c) { return pow(max(c, 0.0), vec3(2.2)); }
vec3 _l2s(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }
vec3 _l2ok(vec3 c) {
  float l = pow(max(0.0, 0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b), 0.3333333);
  float m = pow(max(0.0, 0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b), 0.3333333);
  float s = pow(max(0.0, 0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b), 0.3333333);
  return vec3(
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
  );
}
vec3 _ok2l(vec3 lab) {
  float l_ = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m_ = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s_ = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;
  float l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;
  return vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
}
vec3 applyAccentHarmonize(vec3 col) {
  if (uTintByAccent > 0.5) {
    vec3 labC = _l2ok(_s2l(col));
    vec3 labA = _l2ok(_s2l(uAccent));
    float chroma = length(labC.yz);
    float aNorm = max(0.0001, length(labA.yz));
    vec2 target = (labA.yz / aNorm) * min(0.095, max(chroma * 1.08, 0.024));
    labC.yz = mix(labC.yz, target, 0.78);
    col = clamp(_l2s(_ok2l(labC)), 0.0, 1.0);
  }
  float grain = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  return clamp(col + grain, 0.0, 1.0);
}
`;

  // 7 Fullscreen WebGL2 Fragment Shaders (ported verbatim from React Bits & Paper Shaders)
  const SCENE_SHADERS = {
    // 1. React Bits · LightRays (real dual-pair angular interference + mouse aim steering + cursor shadow + click pulses)
    light_rays: GL2_COMMON + `
float lrHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float lrValueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(lrHash(i), lrHash(i + vec2(1.0, 0.0)), w.x), mix(lrHash(i + vec2(0.0, 1.0)), lrHash(i + vec2(1.0, 1.0)), w.x), w.y);
}
float lrShape(float strength, float width, float sharpness) {
  float edge = max(mix(0.5, 0.08, sharpness), width);
  return mix(strength, smoothstep(0.62 - edge, 0.62 + edge, strength), sharpness);
}
void main() {
  vec2 coord = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 src = vec2(0.5 * uRes.x, -0.2 * uRes.y);
  float reach = max(uRes.x, uRes.y);

  // Authentic mouse aim steering (silky-gentle amplitude scaled by uInteract)
  vec2 baseDir = vec2(0.0, 1.0);
  vec2 aim = baseDir;
  float mI = uMouseAct * uInteract;
  if (mI > 0.001) {
    vec2 toM = vec2(uMouse.x * uRes.x, uMouse.y * uRes.y) - src;
    vec2 mDir = toM / max(length(toM), 1e-4);
    aim = normalize(mix(baseDir, mDir, 0.14 * mI));
  }

  vec2 delta = coord - src;
  float dist = length(delta);
  vec2 dir = delta / max(dist, 1e-4);
  float cosAngle = dot(dir, aim);
  float angle = cosAngle + 0.03 * sin(uTime * 1.4 + dist * 0.015) * 0.2;
  float slope = fwidth(angle);
  float depth = dist / reach;

  float uSpread = 0.56;
  float uDensity = 1.05;
  float uSharpness = 0.36;
  float source = exp(-depth * depth * 9.0) * 0.9 + exp(-depth * 3.2) * 0.25;
  float glowLight = 0.55 * source * smoothstep(-0.2, 0.6, cosAngle);
  float spread = pow(max(angle, 0.0), 1.0 / uSpread);
  float lengthFalloff = clamp(1.0 - dist / (reach * 2.8), 0.0, 1.0);
  float fadeFalloff = clamp(1.0 - dist / (reach * 1.05), 0.5, 1.0);
  float envelope = spread * lengthFalloff * fadeFalloff;

  float phaseA = angle * 36.2214 * uDensity + uTime * 1.35;
  float phaseB = -angle * 21.11349 * uDensity + uTime * 1.35;
  float phaseC = angle * 22.3991 * uDensity + uTime * 1.0;
  float phaseD = -angle * 18.0234 * uDensity + uTime * 1.0;
  float strengthA = clamp(0.75 + 0.15 * sin(phaseA) + 0.2 * cos(phaseB), 0.0, 1.0);
  float strengthB = clamp(0.75 + 0.15 * sin(phaseC) + 0.2 * cos(phaseD), 0.0, 1.0);
  float widthA = abs(0.15 * 36.2214 * cos(phaseA) + 0.2 * 21.11349 * sin(phaseB)) * uDensity * slope;
  float widthB = abs(0.15 * 22.3991 * cos(phaseC) + 0.2 * 18.0234 * sin(phaseD)) * uDensity * slope;
  float rayLight = envelope * (0.5 * lrShape(strengthA, widthA, uSharpness) + 0.4 * lrShape(strengthB, widthB, uSharpness));

  // Authentic drifting volumetric haze
  float around = atan(aim.x * dir.y - aim.y * dir.x, cosAngle);
  vec2 drift = vec2(around * 2.2 + uTime * 0.035, depth * 2.6 - uTime * 0.10);
  float fog = 0.65 * lrValueNoise(drift * vec2(3.0, 1.0)) + 0.35 * lrValueNoise(drift * vec2(7.0, 2.3) + 4.1);
  rayLight *= mix(1.0, 0.25 + 1.2 * fog, 0.28);

  // Soft atmospheric cursor shadow (subtle penumbra, zero harsh dark band)
  float cursorShade = 1.0;
  if (mI > 0.005) {
    vec2 curPos = vec2(uMouse.x * uRes.x, uMouse.y * uRes.y);
    vec2 toCursor = curPos - src;
    float curDist = length(toCursor);
    float along = dot(delta, toCursor) / max(curDist * curDist, 1e-4);
    float side = abs(delta.x * toCursor.y - delta.y * toCursor.x) / max(curDist, 1e-4);
    float trail = max(along - 1.0, 0.0);
    float wSh = 34.0 * along + 0.28 * trail * curDist;
    float behind = smoothstep(0.96, 1.30, along) * exp(-trail * 1.25);
    float shade = (1.0 - smoothstep(wSh * 0.25, wSh * 1.75, side)) * behind;
    cursorShade = 1.0 - mI * 0.22 * shade;
    rayLight *= cursorShade;
  }

  // Soft empty-area click radial pulse waves down the rays
  float boost = 0.0;
  if (uInteract > 0.005) {
    for (int i = 0; i < 4; i++) {
      vec4 rp = uRipples[i];
      if (rp.z <= 0.0 || rp.z >= 1.0) continue;
      float wavePos = 0.05 + rp.z * 1.8;
      float waveW = 0.16 + rp.z * 0.24;
      float x = (depth - wavePos) / waveW;
      float envP = smoothstep(0.0, 0.14, rp.z) * (1.0 - smoothstep(0.25, 1.0, rp.z));
      boost += 0.24 * uInteract * rp.w * envP * exp(-x * x);
    }
  }

  float light = (rayLight * (1.0 + boost) + glowLight) * 0.88;
  float near = clamp(1.2 - dist / max(uRes.y, 1.0), 0.0, 1.0);
  vec3 tint = mix(vec3(0.9), vec3(0.14, 0.32, 0.52) + near * vec3(0.82, 0.66, 0.54), 0.92);
  vec3 hue = tint * vec3(0.95, 0.97, 1.0);

  if (uLight > 0.5) {
    vec3 bgL = mix(vec3(0.924, 0.944, 0.974), vec3(0.960, 0.966, 0.980), clamp(depth * 1.05, 0.0, 1.0));
    float envL = pow(max(angle, 0.0), 1.0 / 0.74) * clamp(1.0 - dist / (reach * 2.65), 0.0, 1.0);
    float ribA = smoothstep(0.56, 0.92, strengthA);
    float ribB = smoothstep(0.54, 0.90, strengthB);
    float rib = clamp((0.58 * ribA + 0.42 * ribB) * envL * mix(1.0, 0.35 + 1.15 * fog, 0.30) * cursorShade * (1.0 + boost), 0.0, 1.0);
    float coreShaft = pow(rib, 0.82);
    vec3 absSky = mix(vec3(0.92, 0.52, 0.14), vec3(0.74, 0.46, 0.18), near * 0.45) * coreShaft * 0.78;
    vec3 colL = bgL * exp(-absSky);
    float edgeRib = smoothstep(0.55, 0.95, coreShaft) * 0.12;
    colL = mix(colL, vec3(0.24, 0.44, 0.76), edgeRib);
    float srcWarm = exp(-depth * depth * 7.5) * smoothstep(-0.1, 0.65, cosAngle) * 0.20;
    colL = mix(colL, vec3(0.98, 0.95, 0.88), srcWarm * (1.0 - coreShaft * 0.65));
    fragColor = vec4(applyAccentHarmonize(clamp(colL, 0.0, 1.0)), 1.0);
    return;
  }
  vec3 bgD = vec3(0.028, 0.035, 0.052);
  float level = light < 0.72 ? light : 0.72 + 0.24 * (1.0 - exp(-(light - 0.72) / 0.28));
  float top = max(hue.r, max(hue.g, hue.b));
  hue = mix(hue, vec3(top), smoothstep(0.75, 1.0, level) * 0.42);
  vec3 shown = clamp(hue * level * level * 0.92, 0.0, 1.0);
  fragColor = vec4(applyAccentHarmonize(bgD + shown), 1.0);
}
`,

    // 2. React Bits · SideRays (dual amber/glacial shafts + sparkling ray-lit dust motes + mouse angle focus)
    side_rays: GL2_COMMON + `
float srHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float srNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(srHash(i), srHash(i + vec2(1.0, 0.0)), w.x), mix(srHash(i + vec2(0.0, 1.0)), srHash(i + vec2(1.0, 1.0)), w.x), w.y);
}
float srShafts(float u, float t, float seed, float aa) {
  float sway = 0.4 * sin(t * 0.31 + seed) + 0.24 * sin(t * 0.17 + seed * 2.3);
  float n = 0.7 * srNoise(vec2(u + sway + seed, t * 0.3)) + 0.3 * srNoise(vec2(u * 2.4 + sway * 1.5 + seed * 1.7, t * 0.45 + 3.0));
  float width = mix(0.5, 0.1, 0.5);
  float s = mix(smoothstep(0.5 - width, 0.5 + width, n), 0.5, aa);
  return mix(0.05, 1.0, s);
}
float srMotes(vec2 p, float cell, float t, float seed) {
  p += vec2(t * 0.021, -t * 0.013) + seed * 7.31;
  vec2 grid = p / cell;
  vec2 id = floor(grid);
  vec2 f = grid - id;
  float h = srHash(id + seed);
  if (h > 0.5) return 0.0;
  vec2 center = 0.25 + 0.5 * vec2(srHash(id + 1.7 + seed), srHash(id + 3.1 + seed));
  center += 0.1 * vec2(sin(t * 0.7 + h * 31.0), cos(t * 0.6 + h * 23.0));
  float sz = mix(0.035, 0.09, srHash(id + 5.3 + seed));
  float edge = length(fwidth(grid)) * 0.7;
  float twinkle = 0.55 + 0.45 * sin(t * 1.9 + h * 41.0);
  return (1.0 - smoothstep(sz - edge, sz + edge, length(f - center))) * twinkle;
}
void main() {
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 q = (gl_FragCoord.xy - 0.5 * uRes) / max(1.0, uRes.y);
  vec2 source = vec2(aspect * 0.5 + 0.06, 0.58);
  float baseHeading = -2.42;
  float uSpread = 0.64;
  float uDensity = 4.6;

  // Silky-gentle mouse pointerAngle steering + restrained angular focus
  float aimVal = 0.0;
  float focusAng = 0.0;
  float focusStr = 0.0;
  float mI = uMouseAct * uInteract;
  if (mI > 0.001) {
    vec2 mp = vec2((uMouse.x - 0.5) * aspect, 0.5 - uMouse.y);
    float pointed = mod(atan(mp.y - source.y, mp.x - source.x) - baseHeading + 3.14159265, 6.28318531) - 3.14159265;
    aimVal = clamp(pointed, -uSpread, uSpread) * 0.24 * mI;
    focusAng = clamp(pointed - aimVal, -uSpread * 1.4, uSpread * 1.4);
    focusStr = 0.26 * mI;
  }

  float heading = baseHeading + aimVal + 0.035 * sin(uTime * 0.21);
  vec2 v = q - source;
  float r = length(v);
  float angle = mod(atan(v.y, v.x) - heading + 3.14159265, 6.28318531) - 3.14159265;
  float t = uTime;
  float u = angle * uDensity;
  float aa = smoothstep(0.12, 0.45, fwidth(u));
  float offset = uSpread * 0.22;
  float fanA = exp(-pow((angle + offset) / uSpread, 2.0) * 1.15);
  float fanB = exp(-pow((angle - offset) / (uSpread * 1.18), 2.0) * 1.15);
  float focus = 1.0 + focusStr * exp(-pow((angle - focusAng) / max(0.09, uSpread * 0.28), 2.0));

  float lightA = fanA * srShafts(u, t, 0.0, aa) * focus;
  float lightB = fanB * srShafts(u * 0.83, t * 0.6, 17.0, aa) * focus;
  float reach = 1.0 / (1.0 + pow(r / 0.78, 1.35));

  vec3 colA = vec3(1.0, 0.77, 0.42);   // #FFC46B warm amber-champagne
  vec3 colB = vec3(0.59, 0.78, 1.0);   // #96C8FF cool glacial sky
  float blend = 0.56;
  vec3 glowColor = mix(colA, colB, blend);
  vec3 light = (colA * lightA * (1.0 - blend) + colB * lightB * blend) * 2.15 * reach;
  light += glowColor * 0.72 * exp(-pow(r / 0.52, 2.0));

  // Authentic illuminated floating dust motes strictly inside the rays (quality-scaled)
  float sparkle = srMotes(q, 0.06, t, 0.0);
  if (uQuality >= 0.5) sparkle += 0.7 * srMotes(q, 0.038, t * 0.8, 9.0);
  light += mix(glowColor, vec3(1.0), 0.6) * sparkle * (lightA + lightB) * reach * 0.52 * 2.4;

  light *= 0.92;
  float peak = max(light.r, max(light.g, light.b));

  if (uLight > 0.5) {
    vec3 bgL = vec3(0.952, 0.949, 0.944);
    float reachL = 1.0 / (1.0 + pow(r / 1.18, 1.12));
    float fanSep = uSpread * 0.40;
    float fAL = exp(-pow((angle + fanSep) / (uSpread * 0.86), 2.0) * 1.25);
    float fBL = exp(-pow((angle - fanSep) / (uSpread * 0.92), 2.0) * 1.25);
    float sAL = fAL * srShafts(u, t, 0.0, aa) * focus;
    float sBL = fBL * srShafts(u * 0.83, t * 0.6, 17.0, aa) * focus;
    float aA = clamp(1.0 - exp(-sAL * reachL * 2.85), 0.0, 1.0);
    float aB = clamp(1.0 - exp(-sBL * reachL * 3.05), 0.0, 1.0);
    float halo = exp(-pow(r / 0.68, 2.0)) * 0.22;
    vec3 absWarm = vec3(0.08, 0.42, 0.86) * aA * 0.72;
    vec3 absCool = vec3(0.92, 0.46, 0.04) * aB * 0.88;
    vec3 colL = bgL * exp(-(absWarm + absCool));
    colL = mix(colL, vec3(0.84, 0.87, 0.93), halo * 0.34);
    float moteMask = clamp(sparkle * (sAL + sBL) * reachL * 1.10, 0.0, 0.85);
    colL = mix(colL, vec3(0.18, 0.34, 0.62), moteMask * 0.58);
    fragColor = vec4(applyAccentHarmonize(clamp(colL, 0.0, 1.0)), 1.0);
    return;
  }
  vec3 bgD = vec3(0.028, 0.027, 0.038);
  float mapped = 1.0 - exp(-peak * 0.95);
  vec3 tone = light * (mapped / max(peak, 1e-4));
  tone = mix(tone, vec3(mapped), smoothstep(0.75, 1.0, mapped) * 0.32);
  fragColor = vec4(applyAccentHarmonize(bgD + clamp(tone * 0.72, 0.0, 0.85)), 1.0);
}
`,

    // 3. React Bits · Galaxy (real 4-layer 3D parallax starfield + 8-point diffraction spikes + twinkle + Gaussian mouse repulsion)
    galaxy: GL2_COMMON + `
#define STAR_COLOR_CUTOFF 0.2
#define MAT45 mat2(0.7071, -0.7071, 0.7071, 0.7071)
#define PERIOD 3.0

float gHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float gTri(float x) { return abs(fract(x) * 2.0 - 1.0); }
float gTris(float x) { float t = fract(x); return 1.0 - smoothstep(0.0, 1.0, abs(2.0 * t - 1.0)); }
float gTrisn(float x) { float t = fract(x); return 2.0 * (1.0 - smoothstep(0.0, 1.0, abs(2.0 * t - 1.0))) - 1.0; }
vec3 gHsv2rgb(vec3 c) {
  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}
float gStar(vec2 uv, float d, float flare, float invReach, float starGlow, float flareGain) {
  float m = starGlow / max(d, 0.0005);
  if (flare > 0.001) {
    float fg = flare * flareGain;
    float rays = smoothstep(0.0, 1.0, 1.0 - abs(uv.x * uv.y * 1000.0));
    m += rays * fg;
    vec2 uv45 = uv * MAT45;
    rays = smoothstep(0.0, 1.0, 1.0 - abs(uv45.x * uv45.y * 1000.0));
    m += rays * 0.3 * fg;
  }
  return m * smoothstep(1.0, 0.2, d * invReach);
}
vec3 gStarLayer(vec2 uv, vec2 radial, vec2 repelAt, float pushCells, float spread, float gloss, float starGlow, float flareGain, float squash) {
  vec3 col = vec3(0.0);
  vec2 gv = fract(uv) - 0.5;
  vec2 id = floor(uv);
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 offset = vec2(float(x), float(y));
      vec2 si = id + offset;
      float seed = gHash21(si);
      vec2 pad = vec2(gTris(seed * 34.0 + uTime * 0.08), gTris(seed * 38.0 + uTime * 0.027)) - 0.5;
      vec2 shift = vec2(0.0);
      float invReach = 1.0;
      if (pushCells > 0.0001) {
        vec2 away = si + 0.5 + pad - repelAt;
        float dist2 = dot(away, away);
        float q2 = dist2 * spread * spread;
        if (q2 < 9.0) {
          float dist = sqrt(dist2);
          float cells = pushCells * exp(-q2);
          float moved = cells * inversesqrt(1.0 + cells * cells * 2.78);
          shift = away * (moved / max(dist, 0.0001));
          invReach = 1.0 / max(0.15, 1.0 - moved);
        }
      }
      vec2 diff = gv - offset - pad - shift;
      float along = squash > 0.0001 ? dot(diff, radial) : 0.0;
      float d2 = max(dot(diff, diff) - squash * along * along, 0.0);
      if (d2 * invReach * invReach >= 1.0) continue;

      float size = fract(seed * 345.32);
      float flareSize = size > 0.88 ? smoothstep(0.88, 1.0, size) * gTri(gloss / (PERIOD * seed + 1.0)) : 0.0;
      float star = gStar(diff, sqrt(d2), flareSize, invReach, starGlow, flareGain);
      if (star < 0.0005) continue;

      float red = smoothstep(STAR_COLOR_CUTOFF, 1.0, gHash21(si + 1.0)) + STAR_COLOR_CUTOFF;
      float blu = smoothstep(STAR_COLOR_CUTOFF, 1.0, gHash21(si + 3.0)) + STAR_COLOR_CUTOFF;
      float grn = min(red, blu) * seed;
      vec3 base = vec3(red, grn, blu);
      float hue = atan(base.g - base.r, base.b - base.r) / 6.28318 + 0.5;
      hue = fract(hue + 140.0 / 360.0);
      float sat = length(base - vec3(dot(base, vec3(0.299, 0.587, 0.114)))) * 0.28;
      float val = max(max(base.r, base.g), base.b);
      base = gHsv2rgb(vec3(hue, sat, val));

      float twinkle = gTrisn(uTime * 0.9 + seed * 6.2831) * 0.5 + 1.0;
      twinkle = mix(1.0, twinkle, 0.35);
      col += star * twinkle * size * base;
    }
  }
  return col;
}
void main() {
  vec2 focalPx = 0.5 * uRes;
  vec2 uv = (gl_FragCoord.xy - focalPx) / max(1.0, uRes.y);
  vec2 mouseGl = vec2(uMouse.x, 1.0 - uMouse.y);

  // Silky-gentle mouse repulsion physics + subtle empty-area click drift
  float mI = uMouseAct * uInteract;
  vec2 repelAt = (mouseGl * uRes - focalPx) / max(1.0, uRes.y);
  float strength = 1.05;
  float push = strength * 0.040 * mI;
  float radius = 0.17 + 0.035 * strength;
  uv += (mouseGl - 0.5) * 0.022 * mI;

  vec2 radial = length(uv) > 0.0001 ? normalize(uv) : vec2(1.0, 0.0);
  float angle = uTime * 0.045;
  mat2 rot = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
  uv = rot * uv;
  radial = rot * radial;
  repelAt = rot * repelAt;

  float stretch = 1.0 + uBoost * 1.45 * uInteract;
  float starGlow = (0.05 * 0.28) / pow(stretch, 0.6);
  float flareGain = 0.28 * 1.1;
  float squash = 1.0 - 1.0 / (stretch * stretch);
  float depthBase = uTime * 0.045;
  float gloss = uTime * 0.05;

  vec3 col = vec3(0.0);
  int nLayers = uQuality < 0.5 ? 3 : 4;
  float fLayers = float(nLayers);
  float layerGain = uQuality < 0.5 ? 1.24 : 1.0;
  for (int k = 0; k < 4; k++) {
    if (k >= nLayers) break;
    float i = float(k) / fLayers;
    float depth = fract(i + depthBase);
    float scale = mix(20.0, 0.5, depth);
    float fade = depth * smoothstep(1.0, 0.9, depth);
    vec2 offset = vec2(i * 453.32);
    col += gStarLayer(uv * scale + offset, radial, repelAt * scale + offset, push * scale, 1.0 / (scale * radius), gloss, starGlow, flareGain, squash) * fade * layerGain;
  }

  if (uLight > 0.5) {
    vec3 bgL = mix(vec3(0.916, 0.932, 0.964), vec3(0.952, 0.958, 0.978), clamp(length(uv) * 0.75, 0.0, 1.0));
    vec3 lit = col * smoothstep(0.0, 0.18, length(col));
    float energy = max(max(lit.r, lit.g), lit.b);
    vec3 tint = lit / max(energy, 0.0001);
    vec3 ink = tint * (0.17 / max(dot(tint, vec3(0.2126, 0.7152, 0.0722)), 0.18));
    float coverage = pow(min(energy * 2.1, 1.0), 0.85) * 0.88;
    fragColor = vec4(applyAccentHarmonize(mix(bgL, clamp(ink, 0.0, 0.55), coverage)), 1.0);
    return;
  }
  vec3 bgD = vec3(0.022, 0.027, 0.045);
  fragColor = vec4(applyAccentHarmonize(bgD + col * 0.88), 1.0);
}
`,

    // 4. React Bits · LiquidChrome (real analytical Jacobian + photographic studio softbox reflection + 4x crease AA + ACES + mouse tilt & ripples)
    liquid_metal: GL2_COMMON + `
float lcLamp(vec2 p, vec2 center, vec2 size, float soft) {
  vec2 grown = size + soft;
  vec2 q = (p - center) / grown;
  q *= q;
  float d = sqrt(sqrt(dot(q, q)));
  float edge = soft / min(grown.x, grown.y);
  float shape = (1.0 - smoothstep(1.0 - edge, 1.0 + edge, d)) * (1.0 - 0.45 * d * d);
  return shape * size.x * size.y / (grown.x * grown.y);
}
vec3 lcStudio(vec3 r, float blur, vec2 shift) {
  vec2 p = r.xy / max(r.z + 1.0, 0.05);
  p += shift * smoothstep(0.3, 1.0, length(p));
  float radius = length(p);
  float soft = 0.008 + blur;
  vec2 dir = p / max(radius, 1e-3);
  float key = lcLamp(p, vec2(-0.25, 0.42), vec2(0.3, 0.12), soft);
  float side = lcLamp(p, vec2(0.48, 0.12), vec2(0.06, 0.3), soft);
  float ground = lcLamp(p, vec2(-0.1, -0.55), vec2(0.45, 0.06), soft);
  float rise = smoothstep(-1.0, 1.0, dir.y);
  if (uLight > 0.5) {
    float edge = 0.008 + blur * 0.8;
    float lobe = smoothstep(0.15, 0.85, 0.5 + 0.5 * sin(atan(dir.y, dir.x) * 2.0 + 0.9));
    float tone = mix(1.85, 0.78, smoothstep(0.48 - edge, 1.0 + edge, radius));
    tone = mix(tone, 0.10, smoothstep(0.96 - edge, 1.12 + edge, radius));
    tone = mix(tone, mix(0.14, 0.42, lobe) * (0.78 + 0.3 * rise), smoothstep(1.14 - edge, 1.3 + edge, radius));
    float width = 0.035 + edge;
    tone += 1.65 * exp(-pow((radius - 1.4) / width, 2.0)) * min(1.0, 0.06 / width) * (0.6 + 0.4 * rise);
    return vec3(tone) * (1.0 - 0.42 * side) * (1.0 - 0.28 * ground) + 0.52 * key;
  }
  float width = 0.015 + soft * 2.0;
  float rim = exp(-abs(radius - 1.0) / width) * 0.031 / width * (0.8 + smoothstep(-0.5, 0.8, p.y));
  float band = 1.0 - 0.95 * smoothstep(1.04 - soft, 1.12 + soft, radius);
  float wall = smoothstep(1.25, 1.55, radius) * (0.6 + 0.4 * rise);
  float streak = smoothstep(0.2, 0.8, 0.5 + 0.5 * sin(atan(dir.y, dir.x) * 3.0 + 0.6));
  vec3 color = vec3(0.006, 0.007, 0.010) + 0.022 * smoothstep(-0.4, 0.6, p.y);
  color += vec3(1.0, 0.97, 0.94) * key * 3.2 + vec3(0.88, 0.94, 1.0) * side * 2.5 + ground * 1.0;
  color += vec3(0.96, 0.98, 1.0) * rim * 0.85;
  color *= band;
  return color + vec3(mix(0.35, 1.35, streak)) * wall;
}
vec3 lcShade(vec2 slope, vec3 v, float blur, vec3 f0, vec2 shift) {
  float steep = length(slope);
  slope *= 3.0 * tanh(steep / 3.0) / max(steep, 1e-6);
  vec3 n = normalize(vec3(-slope, 1.0));
  vec3 r = reflect(v, n);
  float facing = clamp(dot(n, -v), 0.0, 1.0);
  return lcStudio(r, blur, shift) * (f0 + (1.0 - f0) * pow(1.0 - facing, 5.0));
}
vec3 lcAces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
void main() {
  vec2 frag = gl_FragCoord.xy;
  float unit = min(uRes.x, uRes.y);
  vec2 uv = (2.0 * frag - uRes) / max(1.0, unit);
  vec2 p = uv;
  vec2 rowX = vec2(1.0, 0.0);
  vec2 rowY = vec2(0.0, 1.0);
  float t = uTime * 0.24;
  float amplitude = 0.30;
  vec2 freq = vec2(3.0, 3.0);

  for (float i = 1.0; i <= 4.0; i += 1.0) {
    float a = amplitude / i;
    float soften = exp(0.3 - 0.3 * i);
    float argX = i * freq.x * p.y + t;
    p.x += a * cos(argX);
    rowX -= a * sin(argX) * i * freq.x * soften * rowY;
    float argY = i * freq.y * p.x + t;
    p.y += a * cos(argY);
    rowY -= a * sin(argY) * i * freq.y * soften * rowX;
  }

  float phase = t - p.x - p.y;
  vec2 field = -(rowX + rowY);
  float density = max(length(field), 1e-3);
  vec2 across = field / density;
  float k = 1.6667;
  float sn = sin(phase);
  float cs = cos(phase);
  float th = tanh(k * sn);
  float bevel = (1.0 - th * th) / tanh(k);
  float fade = smoothstep(3.0, 9.0, 3.14159 * unit / density);
  float weight = 1.0 * fade;

  // Soft physical mouse ripple slopes across the molten chrome surface (skipped when uInteract == 0)
  vec2 rSlope = vec2(0.0);
  if (uInteract > 0.005) {
    float asp = uRes.x / max(1.0, uRes.y);
    vec2 pn = (vUv - 0.5) * vec2(asp, 1.0);
    for (int i = 0; i < 5; i++) {
      vec4 rp = uRipples[i];
      if (rp.z <= 0.0 || rp.z >= 1.0) continue;
      vec2 rpPos = (vec2(rp.x, 1.0 - rp.y) - 0.5) * vec2(asp, 1.0);
      vec2 dv = pn - rpPos;
      float d = length(dv);
      float rad = 0.025 + rp.z * 0.42;
      float env = exp(-pow((d - rad) * 12.5, 2.0)) * pow(1.0 - rp.z, 2.0) * rp.w;
      rSlope += (dv / max(0.001, d)) * cos((d - rad) * 28.0) * env * 0.56 * uInteract;
    }
  }

  vec2 slope = k * cs * bevel * weight * across + rSlope;
  vec2 sweep = -k * bevel * (sn + 2.0 * k * cs * cs * th) * weight * density * 2.0 / max(1.0, unit) * across;
  vec2 stepX = dFdx(slope);
  vec2 stepY = dFdy(slope);
  vec2 crease = dot(stepX, stepX) > dot(stepY, stepY) ? stepX : stepY;
  if (dot(crease, crease) > dot(sweep, sweep)) sweep = crease;
  float bend = length(sweep);

  // Subtle studio light-box tilt driven smoothly by cursor (zero spotlight blob!)
  vec2 idleShift = vec2(0.20 * sin(t * 1.2), 0.14 * sin(t * 0.85 + 1.7));
  vec2 mouseShift = vec2((uMouse.x * 2.0 - 1.0) * 0.18, -(uMouse.y * 2.0 - 1.0) * 0.15);
  vec2 shift = mix(idleShift, mouseShift, uMouseAct * uInteract);
  vec3 tint = vec3(0.92, 0.95, 1.0);
  vec3 f0 = mix(vec3(1.0), tint, smoothstep(0.05, 0.6, length(slope))) * 0.90;
  vec3 v = normalize(vec3(uv * 0.08, -1.0));
  float blur = 0.34 * 0.35;

  vec3 light;
  if (bend < 0.01 || uQuality < 0.5) {
    light = lcShade(slope, v, blur + bend * 0.48, f0, shift);
  } else if (uQuality < 1.5) {
    light = 0.5 * (
      lcShade(slope - sweep * 0.25, v, blur + bend * 0.22, f0, shift) +
      lcShade(slope + sweep * 0.25, v, blur + bend * 0.22, f0, shift)
    );
  } else {
    light = vec3(0.0);
    for (float s = -0.375; s < 0.4; s += 0.25) {
      light += lcShade(slope + sweep * s, v, blur + bend * 0.15, f0, shift);
    }
    light *= 0.25;
  }
  float exposure = uLight > 0.5 ? 0.86 : 0.34;
  vec3 color = pow(lcAces(light * exposure), vec3(1.0 / 2.2));
  if (uLight > 0.5) color = mix(vec3(0.928, 0.938, 0.956), color, 0.76);
  else color = vec3(0.022, 0.025, 0.034) + color * 0.46;
  fragColor = vec4(applyAccentHarmonize(color), 1.0);
}
`,

    // 5. React Bits · Iridescence (exact 8-pass coupled cos/sin + real vortex mouse swirls + zero spotlight blob)
    iridescence: GL2_COMMON + `
void main() {
  float mr = min(uRes.x, uRes.y);
  vec2 aspect = uRes / max(1.0, mr);
  vec2 st = vUv;

  // Silky-gentle fluid swirls stirred by pointer sweep & empty-area click
  if (uInteract > 0.005) {
    for (int k = 0; k < 4; k++) {
      vec4 swirl = uSwirls[k];
      if (abs(swirl.w) < 0.0001) continue;
      vec2 delta = (st - swirl.xy) * aspect;
      float angle = swirl.w * uInteract * exp(-dot(delta, delta) / max(0.001, swirl.z * swirl.z));
      float ca = cos(angle), sa = sin(angle);
      st = swirl.xy + vec2(ca * delta.x - sa * delta.y, sa * delta.x + ca * delta.y) / aspect;
    }
  }

  vec2 uv = (st * 2.0 - 1.0) * aspect;
  uv += (vec2(uMouse.x, 1.0 - uMouse.y) - vec2(0.5)) * 0.070 * uMouseAct * uInteract;

  float d = -uTime * 0.42;
  float a = 0.0;
  int nIters = uQuality < 0.5 ? 6 : 8;
  for (int i = 0; i < 8; i++) {
    if (i >= nIters) break;
    float fi = float(i);
    a += cos(fi - d - a * uv.x);
    d += sin(uv.y * fi + a);
  }
  d += uTime * 0.42;
  vec3 col = vec3(cos(uv * vec2(d, a)) * 0.6 + 0.4, cos(a + d) * 0.5 + 0.5);
  col = cos(col * cos(vec3(d, a, 2.5)) * 0.5 + 0.5);

  // Eye-comfort dark black-pearl curve (jewel-like dark iridescence, zero milky washout!)
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, uLight > 0.5 ? 0.78 : 0.72);
  if (uLight > 0.5) {
    col = mix(vec3(0.940, 0.934, 0.962), col * 0.84 + 0.06, 0.64);
  } else {
    col = vec3(0.024, 0.022, 0.038) + pow(clamp(col, 0.0, 1.0), vec3(2.35)) * 0.27;
  }
  fragColor = vec4(applyAccentHarmonize(col), 1.0);
}
`,

    // 6. Paper Shaders · NeuroNoise (exact 15-iteration Zozuar/Paper neuroShape + gentle mouse parallax & warp)
    neuro_noise: GL2_COMMON + `
vec2 nnRotate(vec2 uv, float th) {
  return mat2(cos(th), sin(th), -sin(th), cos(th)) * uv;
}
float neuroShape(vec2 uv, float t, int maxJ) {
  vec2 sine_acc = vec2(0.0);
  vec2 res = vec2(0.0);
  float scale = 8.0;
  for (int j = 0; j < 15; j++) {
    if (j >= maxJ) break;
    uv = nnRotate(uv, 1.0);
    sine_acc = nnRotate(sine_acc, 1.0);
    vec2 layer = uv * scale + float(j) + sine_acc - t;
    sine_acc += sin(layer);
    res += (0.5 + 0.5 * cos(layer)) / scale;
    scale *= 1.2;
  }
  return res.x + res.y;
}
void main() {
  float asp = uRes.x / max(1.0, uRes.y);
  vec2 uv = (vUv - 0.5) * vec2(asp, 1.0);
  float mI = uMouseAct * uInteract;

  // Organic zero-glow cursor flow shift + gentle elastic parting near cursor
  if (mI > 0.005) {
    vec2 mp = (vec2(uMouse.x, 1.0 - uMouse.y) - 0.5) * vec2(asp, 1.0);
    vec2 md = uv - mp;
    float mdLen = length(md);
    uv += (mp * 0.026 + (md / max(mdLen, 0.001)) * exp(-mdLen * mdLen * 10.0) * 0.020) * mI;
  }

  // Full-canvas branching neural web scale (quality-scaled iterations: 11 / 13 / 15)
  vec2 shape_uv = uv * 0.74;
  float t = 0.42 * uTime;
  int maxJ = uQuality < 0.5 ? 11 : (uQuality < 1.5 ? 13 : 15);
  float noise = neuroShape(shape_uv, t, maxJ);

  float uBrightness = 0.04;
  float uContrast = 0.34;
  noise = (1.0 + uBrightness) * noise * noise;
  noise = pow(max(noise, 0.0), 0.7 + 6.0 * uContrast);
  noise = min(1.25, noise);
  float blend = smoothstep(0.62, 1.22, noise);
  float safeN = clamp(noise, 0.0, 1.15);

  if (uLight > 0.5) {
    vec3 bgL = vec3(0.938, 0.948, 0.970);
    vec3 midL = vec3(0.30, 0.44, 0.70);
    vec3 frontL = vec3(0.14, 0.24, 0.50);
    vec3 fg = mix(midL, frontL, blend);
    float op = clamp(safeN * 0.68, 0.0, 0.76);
    fragColor = vec4(applyAccentHarmonize(mix(bgL, fg, op)), 1.0);
    return;
  }
  vec3 bgD = vec3(0.024, 0.031, 0.052);
  vec3 midD = vec3(0.22, 0.38, 0.66);
  vec3 frontD = vec3(0.76, 0.86, 0.98);
  vec3 fg = mix(midD, frontD, blend);
  vec3 color = bgD + fg * safeN * 0.46;
  fragColor = vec4(applyAccentHarmonize(color), 1.0);
}
`,

    // 7. Paper Shaders · Water (exact dual-layer getCausticNoise + simplex wavesNoise + physical mouse water ripples)
    water_shimmer: GL2_COMMON + `
vec3 wMod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 wMod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 wPermute(vec3 x) { return wMod289(((x * 34.0) + 1.0) * x); }
float wSnoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = wMod289(i);
  vec3 p = wPermute(wPermute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m; m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}
mat2 wRot(float r) { return mat2(cos(r), sin(r), -sin(r), cos(r)); }
float getCausticNoise(vec2 uv, float t, float scale, int cIters) {
  vec2 n = vec2(0.1);
  vec2 N = vec2(0.1);
  mat2 m = wRot(0.5);
  for (int j = 0; j < 6; j++) {
    if (j >= cIters) break;
    uv *= m;
    n *= m;
    vec2 q = uv * scale + float(j) + n + (0.5 + 0.5 * float(j)) * (mod(float(j), 2.0) - 1.0) * t;
    n += sin(q);
    N += cos(q) / scale;
    scale *= 1.1;
  }
  return (N.x + N.y + 1.0);
}
void main() {
  float asp = uRes.x / max(1.0, uRes.y);
  vec2 p = (vUv - 0.5) * vec2(asp, 1.0);
  float t = uTime * 0.42;

  // Silky-soft water ripples bending the caustic pattern (zero bright trail flash!)
  vec2 rDisp = vec2(0.0);
  float rCrest = 0.0;
  if (uInteract > 0.005) {
    for (int i = 0; i < 5; i++) {
      vec4 rp = uRipples[i];
      if (rp.z <= 0.0 || rp.z >= 1.0) continue;
      vec2 rpPos = (vec2(rp.x, 1.0 - rp.y) - 0.5) * vec2(asp, 1.0);
      vec2 dv = p - rpPos;
      float d = length(dv);
      float rad = 0.02 + rp.z * 0.42;
      float env = exp(-pow((d - rad) * 13.0, 2.0)) * pow(1.0 - rp.z, 2.1) * rp.w;
      rDisp += (dv / max(0.001, d)) * sin((d - rad) * 30.0) * env * 0.28 * uInteract;
      rCrest += max(0.0, cos((d - rad) * 30.0)) * env * uInteract;
    }
  }

  vec2 patternUV = p / 0.145 + rDisp;
  float wavesNoise = wSnoise((0.3 + 0.1 * sin(t)) * 0.1 * patternUV + vec2(0.0, 0.35 * t));
  float uWaves = 0.42;
  int cIters = uQuality < 0.5 ? 4 : (uQuality < 1.5 ? 5 : 6);
  float cGain = uQuality < 0.5 ? 1.14 : (uQuality < 1.5 ? 1.05 : 1.0);
  float causticNoise = getCausticNoise(patternUV + uWaves * vec2(1.0, -1.0) * wavesNoise, 1.45 * t, 1.5, cIters);
  causticNoise += 0.62 * getCausticNoise(patternUV + 2.0 * uWaves * vec2(1.0, -1.0) * wavesNoise, 1.1 * t, 2.0, cIters);
  causticNoise = causticNoise * causticNoise * cGain;

  float hiMix = clamp(0.038 * causticNoise, 0.0, 0.72);
  float shimmer = clamp(0.020 * causticNoise * (0.5 + 0.5 * wavesNoise), 0.0, 0.45);

  if (uLight > 0.5) {
    vec3 bgL = mix(vec3(0.725, 0.848, 0.918), vec3(0.862, 0.928, 0.964), smoothstep(-0.6, 0.7, p.y + wavesNoise * 0.25));
    vec3 troughL = vec3(0.54, 0.73, 0.85);
    bgL = mix(bgL, troughL, clamp(smoothstep(0.12, 0.55, 1.0 - hiMix) * 0.22, 0.0, 0.25));
    vec3 hiL = vec3(0.996, 0.999, 1.0);
    vec3 col = mix(bgL, hiL, clamp(hiMix * 1.12 + rCrest * 0.16, 0.0, 0.90)) + hiL * shimmer * 0.28;
    fragColor = vec4(applyAccentHarmonize(clamp(col, 0.0, 1.0)), 1.0);
    return;
  }
  vec3 bgD = mix(vec3(0.022, 0.056, 0.088), vec3(0.048, 0.125, 0.175), smoothstep(-0.65, 0.75, p.y + wavesNoise * 0.35));
  vec3 hiD = vec3(0.62, 0.86, 0.96);
  vec3 col = mix(bgD, hiD, clamp(hiMix * 0.56 + rCrest * 0.09, 0.0, 0.64)) + vec3(0.75, 0.92, 0.98) * (shimmer * 0.34 + rCrest * 0.05);
  fragColor = vec4(applyAccentHarmonize(col), 1.0);
}
`
  };

  // 8. React Bits · GhostFibers — Authentic 3D Instanced WebGL2 Twisted Ribbons + Depth-of-Field Bokeh + Real Mouse Parting
  const GHOST_RIBBON_SHAPE = `
uniform float uTime;
uniform float uTwist;
uniform float uRoll;
uniform float uWaves;
uniform float uWidth;
uniform float uRibbon;
uniform mat3 uOrient;
uniform float uScale;
uniform vec4 uPlace;
uniform float uVolume;

float gfHash11(float n) { return fract(sin(n * 91.3458) * 47453.5453); }

vec3 gfCenterLocal(float s) {
  float t = uTime;
  float ph = uPlace.w;
  float x = s * 24.0;
  float y = uWaves * (0.52 * sin(x * 0.43 + t * 0.31 + ph) + 0.26 * sin(x * 0.79 - t * 0.23 + 1.3 + ph * 0.7)) + uPlace.x + x * uPlace.z;
  float z = uWaves * 0.65 * sin(x * 0.33 + t * 0.19 + 0.7 + ph * 1.3) + uPlace.y;
  return vec3(x, y, z);
}

float gfTwistAt(float s, float layer) {
  float x = s * 24.0;
  return uTwist * 0.483 * x + uRoll + uPlace.w * 0.6 + layer * uVolume * 0.42 + 0.5 * sin(x * 0.26 + uTime * 0.27 + uPlace.w);
}

vec3 gfRibbonPoint(float s, float v, float n, float layer, out vec3 normal) {
  vec3 c0 = gfCenterLocal(s);
  vec3 c1 = gfCenterLocal(s + 0.004);
  vec3 tangent = normalize(c1 - c0);
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 n0 = normalize(up - tangent * dot(up, tangent));
  vec3 b0 = cross(tangent, n0);
  float th = gfTwistAt(s, layer);
  vec3 across = cos(th) * n0 + sin(th) * b0;
  vec3 sheet = -sin(th) * n0 + cos(th) * b0;
  float halfWidth = uWidth * (0.78 + 0.22 * cos(s * 3.14159));
  vec3 local = c0 + across * v * halfWidth + sheet * (n + layer * uVolume * 0.16) * halfWidth;
  normal = uOrient * sheet;
  return uOrient * (local * uScale);
}
`;

  const GHOST_DOT_VERT_GL2 = `#version 300 es
precision highp float;
${GHOST_RIBBON_SHAPE}
uniform mat4 uViewProj;
uniform vec3 uEye;
uniform vec2 uViewport;
uniform float uDpr;
uniform float uFibers;
uniform float uDots;
uniform float uFlow;
uniform float uSize;
uniform float uFocus;
uniform float uDof;
uniform float uMaxCoc;
uniform float uFocal;
uniform vec4 uHover;
uniform float uDotLength;
uniform float uSparkle;
uniform float uDepthSpread;
uniform float uGain;
uniform float uTint;
uniform float uFold;

out vec2 vLocal;
out float vRadius;
out float vSegment;
out vec3 vLight;
out float vTint;

vec3 gfProject(vec3 world, out float depth) {
  vec4 clip = uViewProj * vec4(world, 1.0);
  depth = clip.w;
  vec2 ndc = clip.xy / clip.w;
  return vec3((ndc * 0.5 + 0.5) * uViewport, clip.w);
}

vec2 gfPart(vec2 px) {
  if (uHover.w <= 0.0) return px;
  vec2 away = px - uHover.xy;
  float dist = length(away);
  float radius = uHover.z;
  float push = uHover.w * radius * 0.62 * exp(-dist * dist / (radius * radius));
  return px + away / max(dist, 1e-3) * push * smoothstep(0.0, radius * 0.25, dist);
}

void main() {
  int perFiber = int(uDots);
  int fiber = gl_InstanceID / perFiber;
  int bead = gl_InstanceID - fiber * perFiber;
  float fi = float(fiber);
  float fk = float(bead);

  float seed = gfHash11(fi * 1.731 + uRibbon * 17.0);
  float s = fract((fk + uFlow + seed * uDots) / uDots) - 0.5;
  float sNext = s + 1.0 / uDots;
  float layer = mod(fi, 3.0) - 1.0;
  float slot = floor(fi / 3.0);
  float perLayer = max(floor(uFibers / 3.0), 1.0);
  float v = ((slot + 0.5) / perLayer) * 2.0 - 1.0 + (gfHash11(fi * 3.113 + 4.0) - 0.5) * (1.6 / perLayer) + layer * 0.12 / perLayer;
  float depthOffset = (gfHash11(fi * 7.919 + 2.0) - 0.5) * uDepthSpread * (0.35 + 6.0 * s * s);

  vec3 normal;
  vec3 world = gfRibbonPoint(s, v, depthOffset, layer, normal);
  vec3 nextNormal;
  vec3 nextWorld = gfRibbonPoint(sNext, v, depthOffset, layer, nextNormal);

  float depth;
  vec3 p0 = gfProject(world, depth);
  float nextDepth;
  vec3 p1 = gfProject(nextWorld, nextDepth);
  vec2 px = gfPart(p0.xy);
  vec2 pxNext = gfPart(p1.xy);

  float baseRadius = max(0.5 * uSize * uDpr * uFocal / max(depth, 0.1), 0.55);
  float coc = min(uDof * abs(1.0 - uFocus / max(depth, 0.1)) * uViewport.y * 0.035, uMaxCoc * uDpr);
  float radius = baseRadius + coc;
  float spill = max(10.0 * uDpr, baseRadius);
  float energy = pow(baseRadius / min(radius, spill), 1.25) * pow(min(1.0, spill / radius), 2.0);

  vec3 toEye = normalize(uEye - world);
  float facing = abs(dot(normalize(normal), toEye));
  float focalPx = uViewport.y * 1.73766 / max(depth, 0.1);
  float widthPx = 2.0 * uWidth * uScale * focalPx;
  float stack = (widthPx * facing + 2.0 * baseRadius) / (widthPx + 2.0 * baseRadius);
  float spacingFace = length(nextWorld - world) * focalPx;
  float trail = (length(p1.xy - p0.xy) + 2.0 * baseRadius) / (spacingFace + 2.0 * baseRadius);
  float crowd = sqrt(clamp(stack * trail, 0.002, 1.0));
  float fold = pow(1.0 - facing, 6.0) * uFold;
  float endFade = smoothstep(0.5, 0.4, abs(s)) * smoothstep(1.6, 4.2, depth);
  float twinklePhase = gfHash11(fi * 13.7 + fk * 0.917 + uRibbon * 3.0);
  float twinkle = pow(max(sin(uTime * (1.2 + 2.6 * twinklePhase) * 2.5 + twinklePhase * 61.0), 0.0), 32.0) * uSparkle;
  float strength = mix(0.45, 1.0, gfHash11(fi * 5.37 + 1.0)) * mix(1.0, 0.72, abs(layer) * uVolume);
  float intensity = energy * crowd * strength * endFade * 0.92 * uGain * (1.0 + fold * 6.5 + twinkle * 4.5);
  float highlight = clamp(fold * 0.55 + twinkle, 0.0, 1.0);

  vec2 segment = (pxNext - px) * uDotLength;
  float segmentLength = length(segment);
  vec2 axis = segmentLength > 1e-3 ? segment / segmentLength : vec2(1.0, 0.0);
  vec2 perp = vec2(-axis.y, axis.x);
  vec2 corner = vec2(gl_VertexID == 1 || gl_VertexID == 3 ? 1.0 : 0.0, gl_VertexID >= 2 ? 1.0 : 0.0);
  float along = mix(-radius, segmentLength + radius, corner.x);
  float across = mix(-radius, radius, corner.y);
  vec2 position = px + axis * along + perp * across;

  vLocal = vec2(along, across);
  vRadius = radius;
  vSegment = segmentLength;
  vLight = vec3(intensity, highlight, coc / max(radius, 1e-3));
  vTint = clamp(uTint + smoothstep(uFocus, uFocus + 5.0, depth) * 0.5, 0.0, 1.0);
  if (intensity < 0.0005) position = vec2(-1e4);
  gl_Position = vec4(position / uViewport * 2.0 - 1.0, 0.0, 1.0);
}`;

  const GHOST_DUST_VERT_GL2 = `#version 300 es
precision highp float;
uniform mat4 uViewProj;
uniform vec2 uViewport;
uniform float uDpr;
uniform float uTime;
uniform float uSize;
uniform float uFocus;
uniform float uDof;
uniform float uMaxCoc;
uniform float uFocal;
uniform float uSparkle;
uniform float uScale;
uniform float uGain;

out vec2 vLocal;
out float vRadius;
out float vSegment;
out vec3 vLight;
out float vTint;

float gdHash11(float n) { return fract(sin(n * 91.3458) * 47453.5453); }

void main() {
  float id = float(gl_InstanceID);
  vec3 seed = vec3(gdHash11(id * 1.37 + 0.3), gdHash11(id * 2.91 + 1.7), gdHash11(id * 4.17 + 2.9));
  vec3 p = (seed - 0.5) * vec3(9.0, 5.4, 6.0);
  p.z -= 0.6;
  p += 0.18 * vec3(sin(uTime * 0.21 + seed.x * 40.0), sin(uTime * 0.17 + seed.y * 40.0), sin(uTime * 0.13 + seed.z * 40.0));
  p *= mix(1.0, uScale, 0.5);
  vec4 clip = uViewProj * vec4(p, 1.0);
  float depth = clip.w;
  vec2 px = (clip.xy / clip.w * 0.5 + 0.5) * uViewport;
  float sz = uSize * mix(0.5, 1.4, gdHash11(id * 7.7));
  float baseRadius = max(0.5 * sz * uDpr * uFocal / max(depth, 0.1), 0.55);
  float coc = min(uDof * abs(1.0 - uFocus / max(depth, 0.1)) * uViewport.y * 0.035, uMaxCoc * uDpr * 1.5);
  float radius = baseRadius + coc;
  float spill = max(10.0 * uDpr, baseRadius);
  float energy = pow(baseRadius / min(radius, spill), 0.9) * pow(min(1.0, spill / radius), 2.0);
  float twinkle = pow(max(sin(uTime * (0.8 + 1.6 * seed.y) * 2.0 + seed.z * 50.0), 0.0), 8.0);
  float intensity = energy * (0.35 + 0.65 * twinkle) * mix(0.4, 1.0, seed.x) * (depth > 0.2 ? 1.0 : 0.0);
  vec2 corner = vec2(gl_VertexID == 1 || gl_VertexID == 3 ? 1.0 : 0.0, gl_VertexID >= 2 ? 1.0 : 0.0) * 2.0 - 1.0;
  vec2 position = px + corner * radius;
  vLocal = corner * radius;
  vRadius = radius;
  vSegment = 0.0;
  vLight = vec3(intensity * 0.78 * uGain, 0.3 + 0.6 * twinkle * uSparkle, coc / max(radius, 1e-3));
  vTint = 0.45 + 0.55 * seed.y;
  gl_Position = vec4(position / uViewport * 2.0 - 1.0, 0.0, 1.0);
}`;

  const GHOST_DOT_FRAG_GL2 = `#version 300 es
precision highp float;
uniform vec3 uGlowColor;
uniform vec3 uLineColor;
uniform vec3 uSecondaryColor;
in vec2 vLocal;
in float vRadius;
in float vSegment;
in vec3 vLight;
in float vTint;
out vec4 fragColor;
void main() {
  float along = clamp(vLocal.x, 0.0, vSegment);
  float d = length(vec2(vLocal.x - along, vLocal.y));
  float rho = d / max(vRadius, 1e-3);
  if (rho > 1.0) discard;
  float soft = clamp(2.6 / max(vRadius, 1e-3), 0.14, 1.0);
  float disk = 1.0 - smoothstep(1.0 - soft, 1.0, rho);
  float bokeh = disk * (0.94 + 0.08 * smoothstep(0.55, 0.95, rho));
  float core = exp(-rho * rho * 3.2);
  float shape = mix(core, bokeh, smoothstep(0.25, 0.7, vLight.z));
  vec3 color = mix(mix(uGlowColor, uSecondaryColor, vTint), uLineColor, vLight.y);
  fragColor = vec4(color * shape * vLight.x, shape * vLight.x);
}`;

  window.__CodexPulseShaders = {
    AMBIENT_SCENES,
    WALL_SURFACE_TINTS,
    SCENE_VERT_GLSL: FULLSCREEN_VERT_GL2,
    SCENE_SHADERS,
    GHOST_FIBERS_GL2: {
      dotVert: GHOST_DOT_VERT_GL2,
      dustVert: GHOST_DUST_VERT_GL2,
      dotFrag: GHOST_DOT_FRAG_GL2
    }
  };
})();
