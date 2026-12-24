/* Galaxy Christmas tree — the 3D main scene.
   Three.js (local vendor build) with a custom additive particle shader.
   Handles: tree / floating-starlight display modes, themes, ornament & gift counts,
   nebula dispersal into a tiny tree, entrance/replay animation, and drag rotation. */

import * as THREE from '../vendor/three.module.min.js';
import { getTheme } from './themes.js';

const TAU = Math.PI * 2;
const MAX_PARTICLES = 20000;
const MINI_PARTICLES = 1800;
const MAX_BAUBLES = 60;
const MAX_GIFTS = 10;

const TREE_TOP = 2.85;
const TREE_BASE = -2.95;
const TREE_H = TREE_TOP - TREE_BASE;
const TREE_RADIUS = 1.72;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PARTICLE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uScatter;
  uniform float uFloat;
  uniform float uPixelRatio;
  uniform float uSizeScale;
  uniform float uDepthScale;
  uniform float uOpacity;
  uniform vec3 uColorTop;
  uniform vec3 uColorMid;
  uniform vec3 uColorBot;
  uniform vec3 uColorAccent;
  attribute vec3 aFloat;
  attribute vec3 aNebula;
  attribute float aSize;
  attribute float aTint;
  attribute float aSeed;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p = mix(p, aFloat, uFloat);
    p = mix(p, aNebula, uScatter);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.72 + 0.28 * sin(uTime * (0.75 + aSeed * 1.8) + aSeed * 37.0);
    float size = aSize * uSizeScale * (0.85 + 0.3 * tw);
    float scatterPulse = sin(clamp(uScatter, 0.0, 1.0) * 3.14159265);
    float scatterDim = mix(1.0, 0.86, uScatter) * (1.0 + 0.24 * scatterPulse);
    gl_PointSize = clamp(size * scatterDim * uPixelRatio * (uDepthScale / max(1.0, -mv.z)), 1.0, 64.0);
    float g = smoothstep(0.0, 0.55, aTint);
    vec3 col = mix(uColorTop, uColorMid, g);
    col = mix(col, uColorBot, smoothstep(0.5, 1.0, aTint));
    col = mix(col, uColorAccent, step(0.93, aSeed) * 0.85);
    col = mix(col, vec3(1.0), step(0.988, aSeed) * 0.9);
    vColor = col;
    vAlpha = uOpacity * (0.62 + 0.38 * tw) * mix(1.0, 0.86, uScatter) * (1.0 + 0.22 * scatterPulse);
  }
`;

/* ---------- background stars, drifting snow and transient fireworks / starlight ---------- */

const BG_STAR_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uOpacity;
  uniform vec3 uTint;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.68 + 0.32 * sin(uTime * aSpeed + aPhase);
    float glint = pow(max(0.0, sin(uTime * aSpeed * 0.58 + aPhase * 1.7)), 10.0);
    vColor = mix(aColor, uTint, 0.22) * (0.9 + glint * 1.9);
    vAlpha = clamp(0.42 + 0.4 * tw + glint * 0.75, 0.0, 1.3) * uOpacity;
    gl_PointSize = aSize * uPixelRatio * (0.86 + 0.28 * tw + glint * 0.7);
  }
`;

const BG_STAR_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    if (d > 0.5) discard;
    float soft = smoothstep(0.5, 0.08, d);
    float glow = pow(soft, 2.0);
    if (glow < 0.006) discard;
    gl_FragColor = vec4(vColor * (0.8 + 1.15 * soft), glow * vAlpha);
    #include <colorspace_fragment>
  }
`;

const SNOW_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSizeScale;
  uniform float uDepthScale;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aDrift;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p.y = mod(position.y - uTime * (0.38 + aSpeed * 0.8) + 5.5, 13.0) - 5.5;
    p.x += sin(uTime * (0.28 + aDrift * 0.5) + aPhase) * (0.16 + aDrift * 0.55);
    p.z += cos(uTime * (0.18 + aDrift * 0.35) + aPhase * 1.4) * 0.12;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.72 + 0.28 * sin(uTime * (0.5 + aSpeed * 0.7) + aPhase * 2.0);
    vAlpha = (0.45 + 0.35 * aDrift) * tw;
    gl_PointSize = clamp(aSize * uSizeScale * uPixelRatio * (uDepthScale / max(1.0, -mv.z)), 1.0, 28.0);
  }
`;

const SNOW_FRAG = /* glsl */ `
  uniform vec3 uSnowColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    if (d > 0.5) discard;
    float soft = smoothstep(0.5, 0.05, d);
    float glow = pow(soft, 1.8);
    if (glow < 0.008) discard;
    vec3 col = mix(vec3(1.0), uSnowColor, 0.42) * (0.85 + 0.7 * soft);
    gl_FragColor = vec4(col, glow * vAlpha);
    #include <colorspace_fragment>
  }
`;

const FX_VERT = /* glsl */ `
  uniform float uPixelRatio;
  uniform float uDepthScale;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * uPixelRatio * (uDepthScale / max(1.0, -mv.z)), 1.0, 88.0);
    vColor = aColor;
    vAlpha = aAlpha;
  }
`;

const FX_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    if (d > 0.5) discard;
    float soft = smoothstep(0.5, 0.0, d);
    float glow = pow(soft, 1.38);
    if (glow < 0.012) discard;
    gl_FragColor = vec4(vColor * (0.92 + 1.15 * soft), glow * vAlpha * 1.32);
    #include <colorspace_fragment>
  }
`;

const PARTICLE_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    if (d > 0.5) discard;
    float soft = smoothstep(0.5, 0.06, d);
    float glow = pow(soft, 2.0);
    if (glow < 0.008) discard;
    vec3 c = vColor * (0.78 + 1.05 * soft);
    gl_FragColor = vec4(c, glow * vAlpha);
    #include <colorspace_fragment>
  }
`;

function makeSoftCircleTexture() {
  const s = 96;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.75)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStarTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const g = c.getContext('2d');
  const cx = s / 2;
  const cy = s / 2;
  const halo = g.createRadialGradient(cx, cy, 0, cx, cy, s / 2);
  halo.addColorStop(0, 'rgba(255,255,255,0.95)');
  halo.addColorStop(0.14, 'rgba(255,244,213,0.62)');
  halo.addColorStop(0.42, 'rgba(255,221,160,0.18)');
  halo.addColorStop(1, 'rgba(255,210,140,0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, s, s);

  g.save();
  g.translate(cx, cy);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const len = i % 2 === 0 ? 118 : 74;
    const ray = g.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
    ray.addColorStop(0, 'rgba(255,255,255,0.8)');
    ray.addColorStop(0.4, 'rgba(255,236,190,0.28)');
    ray.addColorStop(1, 'rgba(255,220,160,0)');
    g.strokeStyle = ray;
    g.lineWidth = i % 2 === 0 ? 2.2 : 1.1;
    g.beginPath();
    g.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
    g.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    g.stroke();
  }
  g.restore();

  // five-point star
  g.save();
  g.translate(cx, cy);
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * (Math.PI / 5);
    const r = i % 2 === 1 ? 31 : 84;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
  g.shadowColor = 'rgba(255, 242, 200, 0.95)';
  g.shadowBlur = 26;
  g.fillStyle = '#fffdf4';
  g.fill();
  g.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildMainGeometry() {
  const rnd = mulberry32(20261225);
  const position = new Float32Array(MAX_PARTICLES * 3);
  const aFloat = new Float32Array(MAX_PARTICLES * 3);
  const aNebula = new Float32Array(MAX_PARTICLES * 3);
  const aSize = new Float32Array(MAX_PARTICLES);
  const aTint = new Float32Array(MAX_PARTICLES);
  const aSeed = new Float32Array(MAX_PARTICLES);
  const surface = (u) => TREE_RADIUS * Math.pow(clamp(u, 0, 1), 0.88);

  for (let i = 0; i < MAX_PARTICLES; i++) {
    const j = i * 3;
    const u = Math.pow(rnd(), 0.9);
    const radius = surface(u);
    const spiral = rnd() < 0.24;
    let theta;
    let rad;
    if (spiral) {
      const strand = rnd() < 0.5 ? 0 : 1;
      theta = u * TAU * (strand ? 4.5 : 3.7) + (strand ? 1.9 : -0.6) + (rnd() - 0.5) * 0.12;
      rad = radius * (0.965 + (rnd() - 0.5) * 0.05);
    } else {
      theta = rnd() * TAU + u * 1.7;
      rad = radius * (rnd() < 0.68 ? 0.7 + rnd() * 0.32 : 0.12 + rnd() * 0.58);
    }
    const droop = radius > 0 ? (rad / Math.max(0.25, radius)) : 0;
    position[j] = Math.cos(theta) * rad + (rnd() - 0.5) * 0.025;
    position[j + 1] = TREE_TOP - u * TREE_H + (rnd() - 0.5) * 0.06 - droop * 0.07;
    position[j + 2] = Math.sin(theta) * rad + (rnd() - 0.5) * 0.025;

    // soft floating cloud used for "星光漂浮" and the entrance
    const fr = 0.22 + Math.pow(rnd(), 0.6) * 1.95;
    const fa = rnd() * TAU + fr * 0.95;
    aFloat[j] = Math.cos(fa) * fr;
    aFloat[j + 1] = 0.1 + (rnd() - 0.5) * 2 * (2.65 - 0.5 * fr);
    aFloat[j + 2] = Math.sin(fa) * fr * 0.62;

    // nebula target after "星云散开" — wider and denser, closer to a field of stars
    const halo = rnd() < 0.46;
    let nr;
    let ntheta;
    if (halo) {
      nr = 1.2 + Math.pow(rnd(), 0.58) * 3.25;
      ntheta = rnd() * TAU;
    } else {
      const arm = Math.floor(rnd() * 3);
      nr = 1.05 + Math.pow(rnd(), 0.62) * 2.95;
      ntheta = arm * (TAU / 3) + nr * 0.92 + (rnd() - 0.5) * 0.5;
    }
    const nx = Math.cos(ntheta) * nr;
    const nz0 = Math.sin(ntheta) * nr * 0.78;
    const ny0 = (rnd() - 0.5) * (halo ? 2.0 + nr * 0.45 : 0.8 + nr * 0.3);
    const tilt = -0.2;
    const ny = ny0 * Math.cos(tilt) - nz0 * Math.sin(tilt) + 0.05;
    const nz = ny0 * Math.sin(tilt) + nz0 * Math.cos(tilt);
    aNebula[j] = nx;
    aNebula[j + 1] = ny;
    aNebula[j + 2] = nz;

    let size = 1.25 + rnd() * 1.75;
    if (rnd() < 0.055) size += 1.1;
    if (spiral) size += 0.18;
    aSize[i] = size;
    aTint[i] = clamp(u + (rnd() - 0.5) * 0.09, 0, 1);
    aSeed[i] = rnd();

    if (i === 0) {
      // keep at least one point exactly at the tree top
      position[j] = 0;
      position[j + 1] = TREE_TOP;
      position[j + 2] = 0;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geo.setAttribute('aFloat', new THREE.BufferAttribute(aFloat, 3));
  geo.setAttribute('aNebula', new THREE.BufferAttribute(aNebula, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
  geo.setAttribute('aTint', new THREE.BufferAttribute(aTint, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 20);
  return geo;
}

function buildMiniGeometry() {
  const rnd = mulberry32(112233);
  const pos = new Float32Array(MINI_PARTICLES * 3);
  const aFloat = new Float32Array(MINI_PARTICLES * 3);
  const aNebula = new Float32Array(MINI_PARTICLES * 3);
  const aSize = new Float32Array(MINI_PARTICLES);
  const aTint = new Float32Array(MINI_PARTICLES);
  const aSeed = new Float32Array(MINI_PARTICLES);
  const h = 1.18;
  const baseY = -0.6;
  const topY = baseY + h;
  const radius = 0.36;
  for (let i = 0; i < MINI_PARTICLES; i++) {
    const j = i * 3;
    const u = Math.pow(rnd(), 0.9);
    const rr = radius * Math.pow(u, 0.88);
    const theta = rnd() * TAU + u * 1.6;
    const rad = rr * (rnd() < 0.7 ? 0.72 + rnd() * 0.3 : 0.15 + rnd() * 0.57);
    pos[j] = Math.cos(theta) * rad;
    pos[j + 1] = topY - u * h + (rnd() - 0.5) * 0.02;
    pos[j + 2] = Math.sin(theta) * rad;
    aFloat[j] = pos[j];
    aFloat[j + 1] = pos[j + 1];
    aFloat[j + 2] = pos[j + 2];
    aNebula[j] = pos[j];
    aNebula[j + 1] = pos[j + 1];
    aNebula[j + 2] = pos[j + 2];
    aSize[i] = 0.85 + rnd() * 1.35 + (rnd() < 0.06 ? 0.7 : 0);
    aTint[i] = clamp(u + (rnd() - 0.5) * 0.08, 0, 1);
    aSeed[i] = rnd();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aFloat', new THREE.BufferAttribute(aFloat, 3));
  geo.setAttribute('aNebula', new THREE.BufferAttribute(aNebula, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
  geo.setAttribute('aTint', new THREE.BufferAttribute(aTint, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 4);
  return { geo, h, topY };
}

export function createGalaxyScene(canvas, initialSettings) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    powerPreference: 'high-performance',
    premultipliedAlpha: true,
  });
  const lowMemory = typeof navigator !== 'undefined' && navigator.deviceMemory && navigator.deviceMemory <= 4;
  const maxDpr = lowMemory ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 90);

  const settings = { ...initialSettings };
  let theme = getTheme(settings.themeId);
  let width = window.innerWidth || 390;
  let height = window.innerHeight || 844;

  const softTex = makeSoftCircleTexture();
  const starTex = makeStarTexture();

  /* ---------- lights (for the little ornaments and gift boxes) ---------- */
  const ambient = new THREE.AmbientLight(0xffffff, 1.0);
  scene.add(ambient);
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.8);
  dirLight.position.set(2.5, 5, 7);
  scene.add(dirLight);
  const warmLight = new THREE.PointLight(0xffd9a0, 24, 26, 2);
  warmLight.position.set(0, 1.8, 4.5);
  scene.add(warmLight);
  const coolLight = new THREE.PointLight(0x89b8ff, 12, 22, 2);
  coolLight.position.set(-4, 0.2, 3);
  scene.add(coolLight);

  /* ---------- distant twinkling stars ---------- */
  const bgGeo = new THREE.BufferGeometry();
  {
    const rnd = mulberry32(771122);
    const n = lowMemory ? 1050 : 1550;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const starSize = new Float32Array(n);
    const starPhase = new Float32Array(n);
    const starSpeed = new Float32Array(n);
    const tmp = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const j = i * 3;
      pos[j] = (rnd() - 0.5) * 26;
      pos[j + 1] = (rnd() - 0.5) * 22;
      pos[j + 2] = -8 - rnd() * 20;
      const pick = rnd();
      if (pick < 0.55) tmp.set('#a9c7ff');
      else if (pick < 0.82) tmp.set('#eaf3ff');
      else tmp.set('#ffd9a0');
      tmp.multiplyScalar(0.62 + rnd() * 0.45);
      col[j] = tmp.r;
      col[j + 1] = tmp.g;
      col[j + 2] = tmp.b;
      const bright = rnd() < 0.075;
      starSize[i] = (1.3 + rnd() * 2.25) * (bright ? 1.75 : 1);
      starPhase[i] = rnd() * TAU;
      starSpeed[i] = 0.45 + rnd() * 1.65;
    }
    bgGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    bgGeo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    bgGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
    bgGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
    bgGeo.setAttribute('aSpeed', new THREE.BufferAttribute(starSpeed, 1));
  }
  const bgStarUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: renderer.getPixelRatio() },
    uOpacity: { value: 1 },
    uTint: { value: new THREE.Color(theme.soft) },
  };
  const bgMat = new THREE.ShaderMaterial({
    uniforms: bgStarUniforms,
    vertexShader: BG_STAR_VERT,
    fragmentShader: BG_STAR_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bgStars = new THREE.Points(bgGeo, bgMat);
  bgStars.frustumCulled = false;
  bgStars.renderOrder = 0;
  scene.add(bgStars);

  /* ---------- gentle drifting snow ---------- */
  const snowGeo = new THREE.BufferGeometry();
  {
    const rnd = mulberry32(447711);
    const n = lowMemory ? 220 : 380;
    const pos = new Float32Array(n * 3);
    const sizes = new Float32Array(n);
    const phases = new Float32Array(n);
    const speeds = new Float32Array(n);
    const drifts = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const j = i * 3;
      pos[j] = (rnd() * 2 - 1) * 8.2;
      pos[j + 1] = -5.5 + rnd() * 13.0;
      pos[j + 2] = -9 + rnd() * 14;
      sizes[i] = 0.85 + rnd() * 1.65 + (rnd() < 0.18 ? 0.95 : 0);
      phases[i] = rnd() * TAU;
      speeds[i] = 0.22 + rnd() * 0.88;
      drifts[i] = 0.14 + rnd() * 0.86;
    }
    snowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    snowGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    snowGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    snowGeo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    snowGeo.setAttribute('aDrift', new THREE.BufferAttribute(drifts, 1));
  }
  const snowUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: renderer.getPixelRatio() },
    uSizeScale: { value: 1.6 },
    uDepthScale: { value: 12.0 },
    uSnowColor: { value: new THREE.Color(theme.soft) },
  };
  const snowMat = new THREE.ShaderMaterial({
    uniforms: snowUniforms,
    vertexShader: SNOW_VERT,
    fragmentShader: SNOW_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  snowPoints.renderOrder = 4;
  scene.add(snowPoints);

  /* ---------- main particle tree ---------- */
  const mainGeo = buildMainGeometry();
  function makeParticleMaterial(sizeScale, depthScale, opacity = 1) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uScatter: { value: 0 },
        uFloat: { value: 0 },
        uPixelRatio: { value: renderer.getPixelRatio() },
        uSizeScale: { value: sizeScale },
        uDepthScale: { value: depthScale },
        uOpacity: { value: opacity },
        uColorTop: { value: new THREE.Color(theme.colors[0]) },
        uColorMid: { value: new THREE.Color(theme.colors[1]) },
        uColorBot: { value: new THREE.Color(theme.colors[2]) },
        uColorAccent: { value: new THREE.Color(theme.colors[3]) },
      },
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }
  const mainMat = makeParticleMaterial(1.75, 12.0, 1);
  const mainPoints = new THREE.Points(mainGeo, mainMat);
  mainPoints.frustumCulled = false;
  mainPoints.renderOrder = 2;
  mainGeo.setDrawRange(0, clamp(settings.particleCount, 1000, MAX_PARTICLES));
  scene.add(mainPoints);

  /* ---------- decorations that live on the big tree ---------- */
  const decorGroup = new THREE.Group();
  scene.add(decorGroup);

  // ornaments (instanced)
  const ornGeo = new THREE.SphereGeometry(0.07, 12, 10);
  const ornMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.3,
    metalness: 0.35,
  });
  const ornMesh = new THREE.InstancedMesh(ornGeo, ornMat, MAX_BAUBLES);
  ornMesh.frustumCulled = false;
  const ornSpecs = [];
  {
    const rnd = mulberry32(334455);
    const dummy = new THREE.Object3D();
    const surface = (u) => TREE_RADIUS * Math.pow(clamp(u, 0, 1), 0.88);
    for (let i = 0; i < MAX_BAUBLES; i++) {
      const u = 0.12 + Math.pow(rnd(), 0.8) * 0.84;
      const theta = rnd() * TAU;
      const rad = surface(u) * (0.94 + rnd() * 0.06);
      const scale = 0.75 + rnd() * 0.75;
      ornSpecs.push({ u, theta, rad, scale, tint: rnd(), slot: rnd() });
      dummy.position.set(Math.cos(theta) * rad, TREE_TOP - u * TREE_H, Math.sin(theta) * rad);
      dummy.rotation.set(rnd() * TAU, rnd() * TAU, rnd() * TAU);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      ornMesh.setMatrixAt(i, dummy.matrix);
      ornMesh.setColorAt(i, new THREE.Color('#ffffff'));
    }
    ornMesh.instanceMatrix.needsUpdate = true;
    if (ornMesh.instanceColor) ornMesh.instanceColor.needsUpdate = true;
  }
  ornMesh.count = clamp(settings.baubleCount, 0, MAX_BAUBLES);
  decorGroup.add(ornMesh);

  function recolorOrnaments() {
    const cTop = new THREE.Color(theme.colors[0]);
    const c1 = new THREE.Color(theme.colors[1]);
    const c2 = new THREE.Color(theme.colors[2]);
    const c3 = new THREE.Color(theme.colors[3]);
    const tmp = new THREE.Color();
    for (let i = 0; i < MAX_BAUBLES; i++) {
      const spec = ornSpecs[i];
      if (spec.slot < 0.38) tmp.copy(c1);
      else if (spec.slot < 0.7) tmp.copy(c2);
      else if (spec.slot < 0.9) tmp.copy(c3);
      else tmp.copy(cTop);
      tmp.lerp(cTop, spec.tint * 0.32);
      ornMesh.setColorAt(i, tmp);
    }
    if (ornMesh.instanceColor) ornMesh.instanceColor.needsUpdate = true;
  }

  // gift boxes
  const giftGroup = new THREE.Group();
  decorGroup.add(giftGroup);
  const giftBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const giftSlotMats = [1, 2, 3, 0].map(
    (slot) =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(theme.colors[slot]),
        roughness: 0.46,
        metalness: 0.18,
        emissive: new THREE.Color(theme.colors[slot]).multiplyScalar(0.18),
      })
  );
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(theme.colors[0]),
    roughness: 0.28,
    metalness: 0.55,
    emissive: new THREE.Color(theme.colors[0]).multiplyScalar(0.2),
  });
  const knotGeo = new THREE.SphereGeometry(1, 10, 8);
  const giftSpecs = [];
  const giftGroups = [];
  {
    const rnd = mulberry32(667788);
    for (let i = 0; i < MAX_GIFTS; i++) {
      const spec = {
        w: 0.3 + rnd() * 0.2,
        h: 0.22 + rnd() * 0.2,
        d: 0.28 + rnd() * 0.16,
        slot: Math.floor(rnd() * 4),
        rot: (rnd() - 0.5) * 0.6,
      };
      giftSpecs.push(spec);
      const grp = new THREE.Group();

      const box = new THREE.Mesh(giftBoxGeo, giftSlotMats[spec.slot]);
      box.scale.set(spec.w, spec.h, spec.d);
      box.position.y = spec.h / 2;
      grp.add(box);

      const rib1 = new THREE.Mesh(giftBoxGeo, ribbonMat);
      rib1.scale.set(spec.w * 0.16, spec.h * 1.03, spec.d * 1.06);
      rib1.position.y = spec.h / 2;
      grp.add(rib1);

      const rib2 = new THREE.Mesh(giftBoxGeo, ribbonMat);
      rib2.scale.set(spec.w * 1.06, spec.h * 1.03, spec.d * 0.16);
      rib2.position.y = spec.h / 2;
      grp.add(rib2);

      const knot = new THREE.Mesh(knotGeo, ribbonMat);
      knot.scale.set(spec.w * 0.11, spec.w * 0.075, spec.w * 0.11);
      knot.position.y = spec.h + 0.02;
      grp.add(knot);

      giftGroups.push(grp);
      giftGroup.add(grp);
      grp.visible = false;
    }
  }
  function layoutGifts(n) {
    const count = clamp(Math.round(n), 0, MAX_GIFTS);
    for (let i = 0; i < MAX_GIFTS; i++) {
      const grp = giftGroups[i];
      if (i >= count) {
        grp.visible = false;
        continue;
      }
      const spec = giftSpecs[i];
      // distribute the gifts evenly around the whole tree, not just across the front arc
      const step = TAU / Math.max(1, count);
      const angle = 0.34 + i * step + (count === 1 ? 0 : Math.sin(i * 1.7) * 0.035);
      const radius = 1.72 + (i % 3) * 0.085;
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;
      grp.position.set(x, TREE_BASE - 0.02, z);
      grp.rotation.y = angle + spec.rot;
      grp.visible = true;
    }
  }
  layoutGifts(settings.giftCount);

  // base glow
  const baseGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.4, 5.4),
    new THREE.MeshBasicMaterial({
      map: softTex,
      color: new THREE.Color(theme.primary),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  baseGlow.rotation.x = -Math.PI / 2;
  baseGlow.position.set(0, TREE_BASE - 0.03, 0);
  decorGroup.add(baseGlow);

  // top star with a soft halo behind it
  const starHaloMat = new THREE.SpriteMaterial({
    map: softTex,
    color: new THREE.Color(theme.primary),
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const starHalo = new THREE.Sprite(starHaloMat);
  starHalo.position.set(0, TREE_TOP + 0.18, 0);
  starHalo.scale.set(2.5, 2.5, 1);
  decorGroup.add(starHalo);

  const starMat = new THREE.SpriteMaterial({
    map: starTex,
    color: new THREE.Color(theme.colors[0]),
    transparent: true,
    opacity: 1,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const topStar = new THREE.Sprite(starMat);
  topStar.position.set(0, TREE_TOP + 0.2, 0);
  topStar.scale.setScalar(1.05);
  decorGroup.add(topStar);

  /* ---------- the tiny tree that appears in the nebula ---------- */
  const miniGroup = new THREE.Group();
  scene.add(miniGroup);
  const miniData = buildMiniGeometry();
  const miniHaloMat = new THREE.SpriteMaterial({
    map: softTex,
    color: new THREE.Color(theme.primary),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const miniHalo = new THREE.Sprite(miniHaloMat);
  miniHalo.position.set(0, 0.02, -0.05);
  miniHalo.scale.set(1.9, 1.9, 1);
  miniHalo.renderOrder = -1;
  miniGroup.add(miniHalo);
  const miniMat = makeParticleMaterial(1.95, 12.0, 0);
  const miniPoints = new THREE.Points(miniData.geo, miniMat);
  miniPoints.frustumCulled = false;
  miniPoints.renderOrder = 3;
  miniGroup.add(miniPoints);
  const miniStarMat = new THREE.SpriteMaterial({
    map: starTex,
    color: new THREE.Color(theme.colors[0]),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const miniStar = new THREE.Sprite(miniStarMat);
  miniStar.position.set(0, miniData.topY + 0.04, 0);
  miniStar.scale.setScalar(0.38);
  miniGroup.add(miniStar);
  miniGroup.visible = false;
  miniGroup.scale.setScalar(0.0001);

  /* ---------- nebula haze sprites ---------- */
  const nebulaGroup = new THREE.Group();
  scene.add(nebulaGroup);
  const nebulaSpecs = [
    { x: -2.6, y: 0.8, z: -4.2, sx: 7.8, sy: 6.2, base: 0.3, colorKey: 'secondary' },
    { x: 2.7, y: 0.1, z: -4.8, sx: 7.2, sy: 5.8, base: 0.24, colorKey: 'primary' },
    { x: 0.2, y: -1.3, z: -5.2, sx: 6.2, sy: 5.4, base: 0.2, colorKey: 'soft' },
  ];
  for (const spec of nebulaSpecs) {
    spec.base *= 0.62;
    const mat = new THREE.SpriteMaterial({
      map: softTex,
      color: new THREE.Color(theme[spec.colorKey]),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(spec.x, spec.y, spec.z);
    sprite.scale.set(spec.sx, spec.sy, 1);
    sprite.visible = false;
    sprite.renderOrder = 0;
    nebulaGroup.add(sprite);
  }

  /* ---------- transient sparkle / firework particle system ---------- */
  const MAX_FX = lowMemory ? 2000 : 2800;
  const fxGeo = new THREE.BufferGeometry();
  const fxPositions = new Float32Array(MAX_FX * 3);
  const fxColors = new Float32Array(MAX_FX * 3);
  const fxSizes = new Float32Array(MAX_FX);
  const fxAlphas = new Float32Array(MAX_FX);
  fxGeo.setAttribute('position', new THREE.BufferAttribute(fxPositions, 3).setUsage(THREE.DynamicDrawUsage));
  fxGeo.setAttribute('aColor', new THREE.BufferAttribute(fxColors, 3).setUsage(THREE.DynamicDrawUsage));
  fxGeo.setAttribute('aSize', new THREE.BufferAttribute(fxSizes, 1).setUsage(THREE.DynamicDrawUsage));
  fxGeo.setAttribute('aAlpha', new THREE.BufferAttribute(fxAlphas, 1).setUsage(THREE.DynamicDrawUsage));
  fxGeo.setDrawRange(0, 0);
  const fxUniforms = {
    uPixelRatio: { value: renderer.getPixelRatio() },
    uDepthScale: { value: 30.0 },
  };
  const fxMat = new THREE.ShaderMaterial({
    uniforms: fxUniforms,
    vertexShader: FX_VERT,
    fragmentShader: FX_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const fxPoints = new THREE.Points(fxGeo, fxMat);
  fxPoints.frustumCulled = false;
  fxPoints.renderOrder = 6;
  scene.add(fxPoints);
  const fxParticles = [];
  const fxTmpColor = new THREE.Color();
  const fxTmpVec = new THREE.Vector3();
  const fxDir = new THREE.Vector3();
  let fxLastRendered = 0;

  function toFxColor(hex) {
    fxTmpColor.set(hex);
    return [fxTmpColor.r, fxTmpColor.g, fxTmpColor.b];
  }

  // Unproject a screen-space NDC point onto a plane in front of the tree. Using a
  // plane keeps burst particles at a sane distance from the camera (otherwise
  // point sizes explode when unprojecting at the near plane).
  function fxWorldFromNdc(nx, ny, zPlane = 0.55) {
    fxDir.set(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize();
    const dz = Math.abs(fxDir.z) < 1e-4 ? -1e-4 : fxDir.z;
    const t = (zPlane - camera.position.z) / dz;
    return fxTmpVec.copy(camera.position).addScaledVector(fxDir, t);
  }

  function spawnFxBurst({
    origin,
    colors,
    count = 32,
    speedMin = 0.45,
    speedMax = 1.3,
    lifeMin = 0.6,
    lifeMax = 1.1,
    sizeMin = 1.25,
    sizeMax = 2.7,
    gravity = 0.85,
    drag = 1.05,
    show = false,
    flash = false,
  }) {
    const palette = colors && colors.length ? colors : [[1, 1, 1]];
    const room = MAX_FX - fxParticles.length;
    const n = Math.min(count, room);
    for (let i = 0; i < n; i++) {
      const col = palette[Math.floor(Math.random() * palette.length)];
      const a = Math.random() * TAU;
      const zMix = (Math.random() - 0.5) * 0.8;
      const sp = Math.sqrt(Math.max(0, 1 - zMix * zMix));
      const speed = flash ? 0.02 + Math.random() * 0.05 : speedMin + Math.pow(Math.random(), 0.72) * (speedMax - speedMin);
      const life = lifeMin + Math.random() * (lifeMax - lifeMin);
      const big = Math.random() < 0.16;
      const size = (sizeMin + Math.random() * (sizeMax - sizeMin)) * (big ? 1.45 : 0.82);
      fxParticles.push({
        x: origin.x,
        y: origin.y,
        z: origin.z,
        vx: Math.cos(a) * sp * speed,
        vy: Math.sin(a) * sp * speed + (flash ? 0 : 0.05),
        vz: zMix * speed * 0.6,
        life,
        maxLife: life,
        size,
        r: col[0],
        g: col[1],
        b: col[2],
        gravity,
        drag,
        alpha: (flash ? 0.3 : 0.92) + Math.random() * 0.08,
        show,
        phase: Math.random() * TAU,
        twinkle: flash ? 0 : Math.random() < 0.36 ? 7 + Math.random() * 9 : 0,
      });
    }
  }

  function updateFx(dt, now) {
    for (let i = fxParticles.length - 1; i >= 0; i--) {
      const p = fxParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        fxParticles[i] = fxParticles[fxParticles.length - 1];
        fxParticles.pop();
        continue;
      }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy = p.vy * damp - p.gravity * dt;
      p.vz *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
    const count = Math.min(fxParticles.length, MAX_FX);
    for (let i = 0; i < count; i++) {
      const p = fxParticles[i];
      const j = i * 3;
      fxPositions[j] = p.x;
      fxPositions[j + 1] = p.y;
      fxPositions[j + 2] = p.z;
      fxColors[j] = p.r;
      fxColors[j + 1] = p.g;
      fxColors[j + 2] = p.b;
      fxSizes[i] = p.size;
      const k = Math.max(0, p.life / p.maxLife);
      let a = p.alpha * Math.pow(k, 0.74);
      if (p.twinkle) a *= 0.55 + 0.45 * Math.sin(now * p.twinkle + p.phase);
      fxAlphas[i] = a;
    }
    fxGeo.setDrawRange(0, count);
    if (count > 0 || fxLastRendered > 0) {
      fxGeo.attributes.position.needsUpdate = true;
      fxGeo.attributes.aColor.needsUpdate = true;
      fxGeo.attributes.aSize.needsUpdate = true;
      fxGeo.attributes.aAlpha.needsUpdate = true;
    }
    fxLastRendered = count;
  }

  const fxShow = {
    active: false,
    start: 0,
    next: 0,
    bursts: [],
    resolve: null,
    onBurst: null,
    duration: 0,
    colors: [],
  };

  const SHOW_BURST_SPECS = [
    { time: 140, nx: -0.46, ny: 0.38, group: 0 },
    { time: 800, nx: 0.48, ny: 0.34, group: 1 },
    { time: 1460, nx: 0.02, ny: 0.6, group: 2 },
    { time: 2100, nx: -0.3, ny: 0.5, group: 3 },
    { time: 2740, nx: 0.31, ny: 0.52, group: 0 },
    { time: 3380, nx: -0.56, ny: 0.22, group: 1 },
    { time: 4020, nx: 0.57, ny: 0.2, group: 2 },
    { time: 4660, nx: -0.1, ny: 0.32, group: 3 },
    { time: 5300, nx: 0.14, ny: 0.66, group: 0 },
    { time: 5940, nx: -0.4, ny: 0.62, group: 1 },
    { time: 6580, nx: 0.42, ny: 0.56, group: 2 },
    { time: 7100, nx: 0.0, ny: 0.4, group: 3 },
  ];

  function finishFireworksShow(done) {
    if (!fxShow.active) return;
    fxShow.active = false;
    const resolve = fxShow.resolve;
    fxShow.resolve = null;
    if (resolve) resolve(!!done);
  }

  function stopFireworksShow() {
    if (!fxShow.active) return;
    finishFireworksShow(false);
    for (let i = fxParticles.length - 1; i >= 0; i--) {
      if (fxParticles[i].show) {
        fxParticles[i] = fxParticles[fxParticles.length - 1];
        fxParticles.pop();
      }
    }
  }

  function playFireworksShow({ palette = theme.firework, duration = 8800, onBurst = null } = {}) {
    stopFireworksShow();
    return new Promise((resolve) => {
      fxShow.active = true;
      fxShow.start = performance.now();
      fxShow.next = 0;
      fxShow.resolve = resolve;
      fxShow.onBurst = typeof onBurst === 'function' ? onBurst : null;
      fxShow.duration = duration;
      const source = palette && palette.length ? palette : theme.firework;
      fxShow.colors = source.map(toFxColor);
      fxShow.bursts = SHOW_BURST_SPECS.map((b) => ({ ...b }));
    });
  }

  function tickFireworksShow(now) {
    if (!fxShow.active) return;
    const elapsed = now - fxShow.start;
    while (fxShow.next < fxShow.bursts.length && elapsed >= fxShow.bursts[fxShow.next].time) {
      const b = fxShow.bursts[fxShow.next];
      const origin = fxWorldFromNdc(b.nx, b.ny, 0.55).clone();
      const colors = fxShow.colors.length ? fxShow.colors : [toFxColor('#ffffff')];
      const burstColors = [
        colors[b.group % colors.length],
        colors[Math.floor(Math.random() * colors.length)],
      ];
      spawnFxBurst({
        origin,
        colors: burstColors,
        count: lowMemory ? 112 : 150,
        speedMin: 1.55,
        speedMax: 3.0,
        lifeMin: 1.25,
        lifeMax: 2.2,
        sizeMin: 1.85,
        sizeMax: 3.9,
        gravity: 0.85,
        drag: 0.9,
        show: true,
      });
      spawnFxBurst({
        origin,
        colors: [toFxColor('#fff4d6'), toFxColor(theme.soft)],
        count: lowMemory ? 26 : 34,
        speedMin: 0.35,
        speedMax: 1.25,
        lifeMin: 1.7,
        lifeMax: 2.6,
        sizeMin: 1.2,
        sizeMax: 2.7,
        gravity: 0.35,
        drag: 1.1,
        show: true,
      });
      spawnFxBurst({
        origin,
        colors: [toFxColor('#ffffff'), burstColors[0], toFxColor(theme.soft)],
        count: 7,
        speedMin: 0.01,
        speedMax: 0.14,
        lifeMin: 0.5,
        lifeMax: 0.85,
        sizeMin: 10,
        sizeMax: 16,
        gravity: 0,
        drag: 2,
        show: true,
        flash: true,
      });
      if (fxShow.onBurst) {
        try {
          fxShow.onBurst(b, fxShow.next);
        } catch (e) {
          /* sound is optional */
        }
      }
      fxShow.next++;
    }
    if (elapsed >= fxShow.duration) finishFireworksShow(true);
  }

  function burstAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    const origin = fxWorldFromNdc(nx, ny, 0.55).clone();
    spawnFxBurst({
      origin,
      colors: [toFxColor(theme.colors[0]), toFxColor(theme.primary), toFxColor(theme.secondary), toFxColor('#ffffff')],
      count: lowMemory ? 42 : 60,
      speedMin: 0.55,
      speedMax: 1.55,
      lifeMin: 0.65,
      lifeMax: 1.15,
      sizeMin: 1.5,
      sizeMax: 3.5,
      gravity: 0.9,
      drag: 1.25,
    });
    spawnFxBurst({
      origin,
      colors: [toFxColor('#ffffff'), toFxColor(theme.soft), toFxColor(theme.primary)],
      count: 7,
      speedMin: 0.02,
      speedMax: 0.15,
      lifeMin: 0.3,
      lifeMax: 0.5,
      sizeMin: 4.5,
      sizeMax: 7.5,
      gravity: 0,
      drag: 2.2,
      flash: true,
    });
  }

  /* ---------- colors ---------- */
  function applyThemeColors() {
    for (const mat of [mainMat, miniMat]) {
      mat.uniforms.uColorTop.value.set(theme.colors[0]);
      mat.uniforms.uColorMid.value.set(theme.colors[1]);
      mat.uniforms.uColorBot.value.set(theme.colors[2]);
      mat.uniforms.uColorAccent.value.set(theme.colors[3]);
    }
    bgStarUniforms.uTint.value.set(theme.soft);
    snowUniforms.uSnowColor.value.set(theme.soft);
    recolorOrnaments();
    giftSlotMats.forEach((mat, idx) => {
      const slot = [1, 2, 3, 0][idx];
      mat.color.set(theme.colors[slot]);
      mat.emissive.set(theme.colors[slot]).multiplyScalar(0.18);
    });
    ribbonMat.color.set(theme.colors[0]);
    ribbonMat.emissive.set(theme.colors[0]).multiplyScalar(0.2);
    baseGlow.material.color.set(theme.primary);
    starMat.color.set(theme.colors[0]);
    starHaloMat.color.set(theme.primary);
    miniStarMat.color.set(theme.colors[0]);
    miniHaloMat.color.set(theme.primary);
    nebulaSpecs.forEach((spec, i) => {
      nebulaGroup.children[i].material.color.set(theme[spec.colorKey]);
    });
    warmLight.color.set(theme.primary);
    coolLight.color.set(theme.secondary);
  }

  /* ---------- camera fitting ---------- */
  function fitCamera() {
    width = Math.max(1, window.innerWidth || canvas.clientWidth || 390);
    height = Math.max(1, window.innerHeight || canvas.clientHeight || 844);
    const aspect = width / height;
    camera.aspect = aspect;
    const halfV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const halfWUnits = 2.1;
    // Widescreen and short viewports need a little more breathing room so the tree
    // never hides behind the header / bottom controls.
    const halfHUnits = aspect > 0.95 ? 4.35 : height < 720 ? 4.25 : 3.6;
    const zW = halfWUnits / (halfV * aspect);
    const zH = halfHUnits / halfV;
    const z = Math.max(zW, zH) * 1.04 + 0.45;
    camera.position.set(0, 0.55, z);
    camera.lookAt(0, 0.05, 0);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    const pixelRatio = renderer.getPixelRatio();
    mainMat.uniforms.uPixelRatio.value = pixelRatio;
    miniMat.uniforms.uPixelRatio.value = pixelRatio;
    bgStarUniforms.uPixelRatio.value = pixelRatio;
    snowUniforms.uPixelRatio.value = pixelRatio;
    fxUniforms.uPixelRatio.value = pixelRatio;
  }
  fitCamera();
  applyThemeColors();

  /* ---------- state & tweens ---------- */
  const state = {
    displayMode: settings.displayMode === 'float' ? 'float' : 'tree',
    float: 1,
    floatTween: null,
    scatter: 0,
    scatterTween: null,
    scatterResolve: null,
    scatterPromise: null,
    treeRotY: 0,
    miniRotY: 0,
    entranceDone: false,
  };

  function startFloatTween(to, dur) {
    state.floatTween = {
      from: state.float,
      to,
      start: performance.now(),
      dur: dur * 1000,
    };
  }

  function playEntrance() {
    state.scatter = 0;
    state.scatterTween = null;
    if (state.scatterResolve) {
      const r = state.scatterResolve;
      state.scatterResolve = null;
      state.scatterPromise = null;
      r(false);
    }
    state.treeRotY = 0;
    state.miniRotY = 0;
    state.miniHidden = true;
    miniGroup.visible = false;
    if (state.displayMode === 'tree') {
      state.float = 1;
      startFloatTween(0, 2.6);
    } else {
      state.float = 1;
      state.floatTween = null;
    }
  }

  function scatter() {
    if (!state.scatterTween && state.scatter >= 0.999) return Promise.resolve(true);
    if (state.scatterPromise) return state.scatterPromise;
    state.scatterPromise = new Promise((resolve) => {
      state.scatterResolve = resolve;
      state.scatterTween = {
        from: state.scatter,
        to: 1,
        start: performance.now(),
        dur: 2050,
      };
    });
    return state.scatterPromise;
  }

  function applySettings(next) {
    const prevTheme = settings.themeId;
    const prevMode = settings.displayMode;
    const prevCount = settings.particleCount;
    const prevGifts = settings.giftCount;
    const prevBaubles = settings.baubleCount;
    Object.assign(settings, next || {});

    if (settings.themeId !== prevTheme) {
      theme = getTheme(settings.themeId);
      applyThemeColors();
    }
    if (settings.particleCount !== prevCount) {
      mainGeo.setDrawRange(0, clamp(Math.round(settings.particleCount), 1000, MAX_PARTICLES));
    }
    if (settings.giftCount !== prevGifts) layoutGifts(settings.giftCount);
    if (settings.baubleCount !== prevBaubles) {
      ornMesh.count = clamp(Math.round(settings.baubleCount), 0, MAX_BAUBLES);
    }
    if (settings.displayMode !== prevMode) {
      state.displayMode = settings.displayMode === 'float' ? 'float' : 'tree';
      startFloatTween(state.displayMode === 'float' ? 1 : 0, 1.35);
    }
  }

  function rotateBy(deltaRadians) {
    state.treeRotY += deltaRadians;
  }

  /* ---------- animation loop ---------- */
  let last = performance.now();
  let raf = 0;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;

    // tween: float mode / entrance
    if (state.floatTween) {
      const tw = state.floatTween;
      const k = clamp((now - tw.start) / tw.dur, 0, 1);
      state.float = lerp(tw.from, tw.to, easeInOutCubic(k));
      if (k >= 1) {
        state.float = tw.to;
        state.floatTween = null;
        if (tw.to === 0) state.entranceDone = true;
      }
    }
    mainMat.uniforms.uFloat.value = state.float;

    // tween: scatter to nebula
    if (state.scatterTween) {
      const tw = state.scatterTween;
      const k = clamp((now - tw.start) / tw.dur, 0, 1);
      state.scatter = lerp(tw.from, tw.to, easeInOutCubic(k));
      if (k >= 1) {
        state.scatter = tw.to;
        state.scatterTween = null;
        const r = state.scatterResolve;
        state.scatterResolve = null;
        state.scatterPromise = null;
        if (r) r(true);
      }
    }
    mainMat.uniforms.uScatter.value = state.scatter;
    const timeSec = now / 1000;
    mainMat.uniforms.uTime.value = timeSec;
    miniMat.uniforms.uTime.value = timeSec;
    bgStarUniforms.uTime.value = timeSec;
    snowUniforms.uTime.value = timeSec;
    tickFireworksShow(now);
    updateFx(dt, now);

    // rotation
    const rotatingSlowly = state.scatter > 0.01;
    if (!state.isDragging) {
      state.treeRotY += dt * (rotatingSlowly ? 0.04 : 0.085);
    }
    mainPoints.rotation.y = state.treeRotY;
    decorGroup.rotation.y = state.treeRotY;
    state.miniRotY += dt * 0.36;
    miniGroup.rotation.y = state.miniRotY;

    // decorations visibility depends on both float and scatter progress
    const decorVis = (1 - smoothstep(0.03, 0.55, state.float)) * (1 - smoothstep(0.0, 0.62, state.scatter));
    if (decorVis > 0.002) {
      decorGroup.visible = true;
      decorGroup.scale.setScalar(Math.max(0.0001, decorVis));
    } else {
      decorGroup.visible = false;
    }
    if (decorGroup.visible) {
      const pulse = 1 + Math.sin(now / 1000 * 2.1) * 0.055;
      topStar.scale.setScalar(1.05 * pulse);
      topStar.material.opacity = 0.9 + Math.sin(now / 1000 * 1.7) * 0.1;
      starHalo.scale.setScalar(2.5 * pulse);
      starHalo.material.opacity = 0.3 + Math.sin(now / 1000 * 1.5) * 0.06;
      baseGlow.material.opacity = 0.36 + Math.sin(now / 1000 * 1.3) * 0.05;
    }

    // mini tree appears inside the nebula
    const appear = smoothstep(0.56, 1.0, state.scatter);
    if (appear > 0.001) {
      miniGroup.visible = true;
      miniGroup.scale.setScalar((0.0001 + appear * appear) * 1.32);
      miniMat.uniforms.uOpacity.value = appear;
      miniStarMat.opacity = appear;
      miniHaloMat.opacity = appear * 0.3;
    } else if (miniGroup.visible) {
      miniGroup.visible = false;
    }
    // small sparkle on the mini tree star
    if (miniGroup.visible) {
      const p = 1 + Math.sin(now / 1000 * 2.4) * 0.08;
      miniStar.scale.setScalar(0.38 * p);
    }

    // nebula haze fades in with the scatter
    const haze = smoothstep(0.12, 0.85, state.scatter);
    if (haze > 0.002) {
      nebulaGroup.visible = true;
      nebulaSpecs.forEach((spec, i) => {
        nebulaGroup.children[i].material.opacity = spec.base * haze;
      });
    } else if (nebulaGroup.visible) {
      nebulaGroup.visible = false;
    }

    renderer.render(scene, camera);
  }

  playEntrance();
  raf = requestAnimationFrame(frame);

  const onResize = () => {
    fitCamera();
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);

  return {
    applySettings,
    scatter,
    replay() {
      playEntrance();
    },
    rotateBy,
    setDragging(v) {
      state.isDragging = !!v;
    },
    burstAt,
    playFireworksShow,
    stopFireworksShow,
    resize: fitCamera,
    dispose() {
      stopFireworksShow();
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      renderer.dispose();
    },
    _state: state,
    _torch: { renderer, scene, camera, mainPoints, decorGroup, miniGroup, ornMesh },
  };
}
