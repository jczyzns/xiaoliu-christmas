/* A miniature particle Christmas tree that lives at the centre of the "星光漂浮"
   galaxy. Its shape follows the same helix ribbon model as the big reference-style
   tree, so the tiny tree looks like a reduced echo of the main one. */

import * as THREE from '../vendor/three.module.min.js';
import { helixPoint, ribbonWidth } from './treeParticles.js';

const TAU = Math.PI * 2;
const TREE_HEIGHT = 9.5 - 0.88;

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

function pick(rng, items, weights) {
  let r = rng();
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

const VERT = /* glsl */ `
  uniform float u_time;
  uniform float u_pixelScale;
  uniform float u_sizeBoost;
  uniform float u_opacity;
  uniform vec3 u_palette[5];

  attribute vec3 aColorSpec;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aKind;

  out vec3 v_color;
  out float v_phase;
  out float v_speed;
  out float v_kind;

  vec2 rot2(vec2 v, float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, -s, s, c) * v;
  }

  vec3 roleColor(float role, float blend) {
    int idx = int(clamp(floor(role + 0.5), 0.0, 4.0));
    vec3 base = u_palette[0];
    if (idx == 1) base = u_palette[1];
    else if (idx == 2) base = u_palette[2];
    else if (idx == 3) base = u_palette[3];
    else if (idx == 4) base = u_palette[4];
    return mix(base, u_palette[0], blend * 0.4);
  }

  void main() {
    vec3 p = position;
    p.xz = rot2(p.xz, u_time * 0.085);
    float breath = 1.0 + 0.012 * sin(u_time * 0.9 + aPhase);
    p.xz *= breath;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vec4 clip = projectionMatrix * mv;
    gl_Position = clip;

    float twinkle = 0.78 + 0.22 * sin(u_time * (1.1 + aSpeed) + aPhase * 5.0);
    float sz = aSize * u_pixelScale * u_sizeBoost / max(clip.w, 0.1);
    if (aKind > 1.5) sz *= 1.35;
    gl_PointSize = clamp(sz * (0.85 + 0.25 * twinkle), 1.2, 36.0);

    vec3 base = roleColor(aColorSpec.x, aColorSpec.z);
    v_color = base * aColorSpec.y * (0.78 + 0.22 * twinkle);
    v_phase = aPhase;
    v_speed = aSpeed;
    v_kind = aKind;
  }
`;

const FRAG = /* glsl */ `
  uniform float u_time;
  uniform float u_opacity;
  in vec3 v_color;
  in float v_phase;
  in float v_speed;
  in float v_kind;

  out vec4 fragColor;

  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float rr = dot(p, p);
    if (rr > 1.0) discard;

    float glow;
    if (v_kind > 1.5) {
      // larger pearl / sparkle ornaments
      glow = 0.95 * exp(-rr * 11.0) + 0.08 * exp(-rr * 2.6);
    } else {
      glow = 0.92 * exp(-rr * 14.0) + 0.025 * exp(-rr * 2.8);
    }
    float pulse = 0.86 + 0.14 * sin(u_time * (1.4 + v_speed) + v_phase * 6.4);
    vec3 emission = v_color * glow * pulse;
    if (v_kind > 1.5) emission += vec3(1.0, 0.95, 0.95) * 0.22 * exp(-rr * 36.0);
    fragColor = vec4(emission * u_opacity, 1.0);
  }
`;

export class MiniTree {
  constructor(palette) {
    this.uniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 800 },
      u_sizeBoost: { value: 1.25 },
      u_opacity: { value: 0 },
      u_palette: { value: palette.map((c) => new THREE.Vector3(c[0], c[1], c[2])) },
    };
    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.material = material;
    const geometry = this._buildGeometry();
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    this.group = new THREE.Group();
    this.group.add(this.points);
    this.group.visible = false;
  }

  _buildGeometry() {
    const rng = mulberry32(20261224);
    const positions = [];
    const colorSpecs = [];
    const sizes = [];
    const phases = [];
    const speeds = [];
    const kinds = [];

    // All positions are normalised into a 1-unit-tall tree centred on the origin.
    const nx = (r, a) => (r * Math.cos(a)) / TREE_HEIGHT;
    const nz = (r, a) => (r * Math.sin(a)) / TREE_HEIGHT;
    const ny = (y) => (y - 0.88) / TREE_HEIGHT - 0.5;

    const add = (x, y, z, role, gain, blend, size, kind, speed = 0) => {
      positions.push(x, y, z);
      colorSpecs.push(role, gain, blend);
      sizes.push(size);
      phases.push(rng() * TAU);
      speeds.push(speed);
      kinds.push(kind);
    };

    const addHelix = (r, a, y, role, gain, blend, size, kind, speed = 0) => {
      add(nx(r, a), ny(y), nz(r, a), role, gain, blend, size, kind, speed);
    };

    // 1. main spiral ribbon
    for (let i = 0; i < 1800; i++) {
      const t = Math.pow(rng(), 0.92);
      const [r0, a0, y0] = helixPoint(t);
      const w = ribbonWidth(t);
      const across = rng() * 2 - 1;
      const r = r0 + across * w * -0.38 + (rng() - 0.5) * 0.06;
      const a = a0 + (rng() - 0.5) * 0.04;
      const y = y0 + across * w + (rng() - 0.5) * 0.05;
      const role = pick(rng, [1, 0, 2], [0.56, 0.28, 0.16]);
      const gain = 0.7 + rng() * 0.45;
      addHelix(r, a, y, role, gain, 0.25, 0.065 + rng() * 0.06, 0);
    }

    // 2. bright ribbon edge filaments
    for (let i = 0; i < 650; i++) {
      const t = Math.pow(rng(), 0.92);
      const [r0, a0, y0] = helixPoint(t);
      const w = ribbonWidth(t);
      const across = [-0.75, -0.28, 0.33, 0.78][Math.floor(rng() * 4)] + (rng() - 0.5) * 0.2;
      const r = r0 - across * w * 0.38 + (rng() - 0.5) * 0.04;
      const y = y0 + across * w + (rng() - 0.5) * 0.035;
      addHelix(r, a0, y, 2, 1.0 + rng() * 0.25, 0.3, 0.06 + rng() * 0.05, 0);
    }

    // 3. drooping tassels
    for (let i = 0; i < 700; i++) {
      const t = rng() * 0.94;
      const [r0, a0, y0] = helixPoint(t);
      const along = Math.pow(rng(), 0.6);
      const drop = (0.28 + 0.42 * (1 - t)) * along;
      const r = r0 + drop * 0.2 + (rng() - 0.5) * 0.2;
      const a = a0 + (rng() - 0.5) * 0.05;
      const y = y0 - drop + (rng() - 0.5) * 0.16;
      const role = pick(rng, [1, 3, 0], [0.45, 0.4, 0.15]);
      addHelix(r, a, y, role, 0.45 + rng() * 0.4, 0.15, 0.055 + rng() * 0.05, 0);
    }

    // 4. interior volume
    for (let i = 0; i < 950; i++) {
      const t = Math.pow(rng(), 1.2) * 0.96;
      const [mr, , y] = helixPoint(t);
      const a = rng() * TAU;
      const r = mr * Math.sqrt(0.035 + rng() * 0.965);
      const role = pick(rng, [1, 3, 0], [0.46, 0.38, 0.16]);
      addHelix(r, a, y, role, 0.4 + rng() * 0.35, 0.15, 0.05 + rng() * 0.045, 0);
    }

    // 5. pearl ornaments and a handful of cross sparkles
    for (let i = 0; i < 130; i++) {
      const t = Math.pow(rng(), 1.35) * 0.93;
      const [mr, , y] = helixPoint(t);
      const a = rng() * TAU;
      const r = mr * Math.sqrt(0.04 + rng() * 0.92);
      const role = pick(rng, [2, 4, 1, 0], [0.33, 0.31, 0.28, 0.08]);
      addHelix(r, a, y, role, 1.05 + rng() * 0.25, 0.2, 0.13 + rng() * 0.13, 2, 0.2 + rng() * 0.6);
    }
    for (let i = 0; i < 36; i++) {
      const t = Math.pow(rng(), 1.25) * 0.92;
      const [mr, , y] = helixPoint(t);
      const r = mr * (0.45 + rng() * 0.58);
      const a = rng() * TAU;
      const role = pick(rng, [2, 4, 0], [0.4, 0.35, 0.25]);
      addHelix(r, a, y, role, 1.3 + rng() * 0.25, 0.25, 0.18 + rng() * 0.1, 2, 0.2 + rng() * 1.0);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aColorSpec', new THREE.Float32BufferAttribute(colorSpecs, 3));
    geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
    geometry.setAttribute('aSpeed', new THREE.Float32BufferAttribute(speeds, 1));
    geometry.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 1));
    geometry.computeBoundingSphere();
    return geometry;
  }

  setPalette(paletteVectors) {
    for (let i = 0; i < 5; i++) {
      this.uniforms.u_palette.value[i].copy(paletteVectors[i]);
    }
  }

  update(elapsed, pixelScale, opacity) {
    this.uniforms.u_time.value = elapsed;
    this.uniforms.u_pixelScale.value = pixelScale;
    this.uniforms.u_opacity.value = opacity;
  }

  dispose() {
    this.points.geometry.dispose();
    this.material.dispose();
  }
}
