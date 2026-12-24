/* Reference-style galaxies for the main screen.
   The particle tree, bloom pipeline, click spark burst, shooting stars and photo
   fireworks are adapted from the open-source project
   https://github.com/zwxll/galaxy-christmas-tree (zwxll, 抖音 Vvxxx1223).
   The site keeps its own flow, gifts, pearl ornaments, mini tree, DOM photo ring
   and settings, while using the reference's rendering language for the scene. */

import * as THREE from '../vendor/three.module.min.js';
import { getTheme } from './themes.js';
import { TreeParticles, helixPoint } from './treeParticles.js';
import { RibbonMesh } from './ribbonMesh.js';
import { SparkBurst } from './sparkBurst.js';
import { ShootingStar } from './shootingStar.js';
import { PhotoFireworks } from './photoFireworks.js';
import { MiniTree } from './miniTree.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const TAU = Math.PI * 2;
const FOV = 47;
const BASE_PARTICLES = 290015;
const MAX_GIFTS = 10;
const MAX_BAUBLES = 60;

/* ------------------------------------------------------------------ */
/* Reference post-processing shaders                                   */
/* ------------------------------------------------------------------ */

const QUAD_VS = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const EXTRACT_FS = /* glsl */ `
  uniform sampler2D u_scene;
  uniform float u_threshold;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(u_scene, vUv).rgb;
    gl_FragColor = vec4(max(c - vec3(u_threshold), vec3(0.0)), 1.0);
  }
`;

const BLUR_FS = /* glsl */ `
  uniform sampler2D u_tex;
  uniform vec2 u_step;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(u_tex, vUv).rgb * 0.2270270;
    c += texture2D(u_tex, vUv + u_step * 1.3846154).rgb * 0.3162162;
    c += texture2D(u_tex, vUv - u_step * 1.3846154).rgb * 0.3162162;
    c += texture2D(u_tex, vUv + u_step * 3.2307692).rgb * 0.0702703;
    c += texture2D(u_tex, vUv - u_step * 3.2307692).rgb * 0.0702703;
    gl_FragColor = vec4(c, 1.0);
  }
`;

const COMPOSITE_FS = /* glsl */ `
  uniform sampler2D u_scene;
  uniform sampler2D u_bloom;
  uniform float u_bloomStrength;
  uniform float u_exposure;
  uniform float u_aspect;
  uniform vec3 u_skyBase;
  uniform vec3 u_skyGlow;
  uniform vec3 u_floorHaze;
  uniform float u_time;
  varying vec2 vUv;

  void main() {
    vec3 hdr = texture2D(u_scene, vUv).rgb
             + texture2D(u_bloom, vUv).rgb * u_bloomStrength;
    vec3 color = vec3(1.0) - exp(-max(hdr, vec3(0.0)) * u_exposure);
    color = pow(color, vec3(1.04));

    vec2 uv = (vUv - 0.5) * vec2(u_aspect, 1.0);
    vec3 sky = u_skyBase + u_skyGlow * exp(-dot(uv, uv) * 1.3);
    vec2 floorCloud = uv - vec2(0.0, -0.34);
    float haze = exp(-((floorCloud.x * floorCloud.x) / 0.21 + (floorCloud.y * floorCloud.y) / 0.045));
    sky += u_floorHaze * haze;

    float vig = 1.0 - 0.24 * smoothstep(0.28, 1.32, length(uv));
    vec3 finalCol = (color + sky) * vig;
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(u_time * 13.7) * 64.0, vec2(0.06711056, 0.00583715))));
    finalCol += (ign - 0.5) * (1.35 / 255.0);
    gl_FragColor = vec4(max(finalCol, vec3(0.0)), 1.0);
  }
`;

function random32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class GalaxyScene {
  constructor(canvas, initialSettings = {}) {
    this.canvas = canvas;
    this.settings = { ...initialSettings };
    this.theme = getTheme(this.settings.themeId);
    this.mobile =
      window.matchMedia('(pointer: coarse)').matches ||
      Math.min(window.innerWidth, window.innerHeight) < 650;
    this.autoRotate = true;
    this.dragging = false;
    this.active = true;
    this.rafId = 0;
    this.lastTs = 0;
    this.elapsed = 0;
    this.introDuration = 3.6;
    this.introElapsed = 0;
    this.introProgress = 0;
    this.introCompleted = false;
    this.introCrownPulseDone = false;

    const baseDistance = this._defaultDistance();
    this.yaw = -Math.PI * 0.85;
    this.targetYaw = -Math.PI / 2;
    this.pitch = 0.2;
    this.targetPitch = 0.36;
    this.distance = baseDistance * 1.18;
    this.targetDistance = baseDistance;

    this.renderW = 0;
    this.renderH = 0;
    this.scatterFactor = this.settings.displayMode === 'float' ? 1 : 0;
    this.targetScatter = this.scatterFactor;
    this.scatterTween = null;
    this.displayMode = this.settings.displayMode === 'float' ? 'float' : 'tree';
    this._particleTimer = 0;
    this._pendingParticles = null;

    this._tmpVec = new THREE.Vector3();
    this._crownVec = new THREE.Vector3(0, 9.93, 0);
    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._hitPlane = new THREE.Plane();
    this._hitPoint = new THREE.Vector3();
    this._camDir = new THREE.Vector3();

    this._show = {
      active: false,
      phase: 'idle',
      countdown: 0,
      restoreTarget: 0,
      resolve: null,
      onSound: null,
      reducedMotion: false,
    };

    const ref = this.theme.ref;
    this.lerpState = {
      palette: ref.palette.map((c) => new THREE.Vector3(c[0], c[1], c[2])),
      starBody: new THREE.Vector3(...ref.starBody),
      starCore: new THREE.Vector3(...ref.starCore),
      skyBase: new THREE.Vector3(...ref.skyBase),
      skyGlow: new THREE.Vector3(...ref.skyGlow),
      floorHaze: new THREE.Vector3(...ref.floorHaze),
      ribbonColor: new THREE.Vector3(...ref.ribbonColor),
    };

    this._initRenderer();
    this._initScene();
    this._initPostprocessing();
    this._resize();
    this._applyParticleCount(this.settings.particleCount ?? 36000);
    this._layoutGifts(this.settings.giftCount ?? 5);
    this._setBaubleCount(this.settings.baubleCount ?? 36);
    this._applyDecorTheme();
    this._bindEvents();
    this._startLoop();
  }

  _isPortraitPhone() {
    return this.mobile && window.innerHeight > window.innerWidth * 1.1;
  }

  _defaultDistance() {
    return this._isPortraitPhone() ? 22 : 23;
  }

  _targetY() {
    return this._isPortraitPhone() ? 5.15 : 4.25;
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!(this.renderer.getContext() instanceof WebGL2RenderingContext)) {
      throw new Error('需要支持 WebGL2 的浏览器');
    }
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.autoClear = false;
    const gl = this.renderer.getContext();
    this.starPointLimit = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1];
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 180);
    this.treeParticles = new TreeParticles(this.theme.ref);
    this.ribbonMesh = new RibbonMesh(this.theme.ref);
    this.sparkBurst = new SparkBurst();
    this.shootingStars = [1.5, 4, 6.5].map((delay) => new ShootingStar(delay));
    this.miniTree = new MiniTree(this.theme.ref.palette);
    this.photoFireworks = new PhotoFireworks(
      (playing, failed, completion) => this._onPhotoFireworksChange(playing, failed, completion),
      undefined,
      (complete) => complete(),
      (type, detail) => {
        if (this._show.onSound) {
          try {
            this._show.onSound(type, detail);
          } catch (e) {
            /* sound is optional */
          }
        }
      }
    );

    this.scene.add(this.treeParticles.group);
    this.scene.add(this.ribbonMesh.mesh);
    this.scene.add(this.sparkBurst.points);
    for (const star of this.shootingStars) this.scene.add(star.mesh);
    this.scene.add(this.miniTree.group);

    /* lights only affect the site's own gifts and ornaments */
    this.ambient = new THREE.AmbientLight(0xffffff, 1.55);
    this.scene.add(this.ambient);
    this.dirLight = new THREE.DirectionalLight(0xffffff, 2.4);
    this.dirLight.position.set(3.5, 8, 10);
    this.scene.add(this.dirLight);
    this.warmLight = new THREE.PointLight(0xffd9a0, 75, 45, 2);
    this.warmLight.position.set(0, 5.5, 8);
    this.scene.add(this.warmLight);

    this._initDecor();
  }

  _initDecor() {
    /* ---------------- pearl ornaments ---------------- */
    this.ornamentGroup = new THREE.Group();
    this.ornamentSpecs = [];
    const ornGeo = new THREE.SphereGeometry(0.11, 12, 10);
    const ornMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.22,
      metalness: 0.32,
      emissive: new THREE.Color(this.theme.primary),
      emissiveIntensity: 0.35,
    });
    this.ornamentMaterial = ornMat;
    this.ornamentMesh = new THREE.InstancedMesh(ornGeo, ornMat, MAX_BAUBLES);
    this.ornamentMesh.frustumCulled = false;
    const rndOrn = random32(334455);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < MAX_BAUBLES; i++) {
      const t = 0.17 + Math.pow(rndOrn(), 0.8) * 0.77;
      const [r0, a0, y0] = helixPoint(t);
      const theta = a0 + (rndOrn() - 0.5) * 0.85;
      const rad = r0 * (0.8 + rndOrn() * 0.25);
      const scale = 0.86 + rndOrn() * 0.78;
      const spec = { slot: rndOrn(), tint: rndOrn(), scale };
      this.ornamentSpecs.push(spec);
      dummy.position.set(Math.cos(theta) * rad, y0 + (rndOrn() - 0.5) * 0.55, Math.sin(theta) * rad);
      dummy.rotation.set(rndOrn() * TAU, rndOrn() * TAU, rndOrn() * TAU);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      this.ornamentMesh.setMatrixAt(i, dummy.matrix);
    }
    this.ornamentMesh.instanceMatrix.needsUpdate = true;
    this.ornamentMesh.count = 0;
    this._recolorOrnaments();
    this.ornamentGroup.add(this.ornamentMesh);
    this.scene.add(this.ornamentGroup);

    /* ---------------- gift boxes around the base ---------------- */
    this.giftGroup = new THREE.Group();
    this.giftGroup.position.y = 0.68;
    this.scene.add(this.giftGroup);
    const giftBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.giftSlotMats = [1, 2, 3, 0].map(
      (slot) =>
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(this.theme.colors[slot]),
          roughness: 0.46,
          metalness: 0.18,
          emissive: new THREE.Color(this.theme.colors[slot]).multiplyScalar(0.3),
        })
    );
    this.giftRibbonMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.theme.colors[0]),
      roughness: 0.28,
      metalness: 0.55,
      emissive: new THREE.Color(this.theme.colors[0]).multiplyScalar(0.3),
    });
    const knotGeo = new THREE.SphereGeometry(1, 10, 8);
    this.giftSpecs = [];
    this.giftGroups = [];
    const rndGift = random32(667788);
    for (let i = 0; i < MAX_GIFTS; i++) {
      const spec = {
        w: 0.52 + rndGift() * 0.34,
        h: 0.38 + rndGift() * 0.34,
        d: 0.48 + rndGift() * 0.3,
        slot: Math.floor(rndGift() * 4),
        rot: (rndGift() - 0.5) * 0.6,
      };
      this.giftSpecs.push(spec);
      const grp = new THREE.Group();
      const box = new THREE.Mesh(giftBoxGeo, this.giftSlotMats[spec.slot]);
      box.scale.set(spec.w, spec.h, spec.d);
      box.position.y = spec.h / 2;
      grp.add(box);
      const rib1 = new THREE.Mesh(giftBoxGeo, this.giftRibbonMat);
      rib1.scale.set(spec.w * 0.16, spec.h * 1.03, spec.d * 1.06);
      rib1.position.y = spec.h / 2;
      grp.add(rib1);
      const rib2 = new THREE.Mesh(giftBoxGeo, this.giftRibbonMat);
      rib2.scale.set(spec.w * 1.06, spec.h * 1.03, spec.d * 0.16);
      rib2.position.y = spec.h / 2;
      grp.add(rib2);
      const knot = new THREE.Mesh(knotGeo, this.giftRibbonMat);
      knot.scale.set(spec.w * 0.11, spec.w * 0.075, spec.w * 0.11);
      knot.position.y = spec.h + 0.02;
      grp.add(knot);
      grp.visible = false;
      this.giftGroups.push(grp);
      this.giftGroup.add(grp);
    }
  }

  _layoutGifts(n) {
    const count = clamp(Math.round(n), 0, MAX_GIFTS);
    for (let i = 0; i < MAX_GIFTS; i++) {
      const grp = this.giftGroups[i];
      if (i >= count) {
        grp.visible = false;
        continue;
      }
      const spec = this.giftSpecs[i];
      // even distribution around the whole base — matching the reference's
      // galaxy disc, the gifts now circle the bottom of the tall tree
      const step = TAU / Math.max(1, count);
      const angle = 0.34 + i * step + (count === 1 ? 0 : Math.sin(i * 1.7) * 0.035);
      const radius = 4.08 + (i % 3) * 0.2;
      grp.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
      grp.rotation.y = angle + spec.rot;
      grp.visible = true;
    }
  }

  _setBaubleCount(n) {
    this.ornamentMesh.count = clamp(Math.round(n), 0, MAX_BAUBLES);
  }

  _recolorOrnaments() {
    const theme = this.theme;
    const cTop = new THREE.Color(theme.colors[0]);
    const c1 = new THREE.Color(theme.colors[1]);
    const c2 = new THREE.Color(theme.colors[2]);
    const c3 = new THREE.Color(theme.colors[3]);
    const tmp = new THREE.Color();
    for (let i = 0; i < MAX_BAUBLES; i++) {
      const spec = this.ornamentSpecs[i];
      if (spec.slot < 0.38) tmp.copy(c1);
      else if (spec.slot < 0.7) tmp.copy(c2);
      else if (spec.slot < 0.9) tmp.copy(c3);
      else tmp.copy(cTop);
      tmp.lerp(cTop, spec.tint * 0.32);
      this.ornamentMesh.setColorAt(i, tmp);
    }
    if (this.ornamentMesh.instanceColor) this.ornamentMesh.instanceColor.needsUpdate = true;
  }

  _applyDecorTheme() {
    const theme = this.theme;
    this._recolorOrnaments();
    this.giftSlotMats.forEach((mat, idx) => {
      const slot = [1, 2, 3, 0][idx];
      mat.color.set(theme.colors[slot]);
      mat.emissive.set(theme.colors[slot]).multiplyScalar(0.3);
    });
    this.giftRibbonMat.color.set(theme.colors[0]);
    this.giftRibbonMat.emissive.set(theme.colors[0]).multiplyScalar(0.3);
    this.ornamentMaterial.emissive.set(theme.primary);
    this.warmLight.color.set(theme.primary);
  }

  _initPostprocessing() {
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.extractMat = new THREE.ShaderMaterial({
      uniforms: {
        u_scene: { value: null },
        u_threshold: { value: 0.56 },
      },
      vertexShader: QUAD_VS,
      fragmentShader: EXTRACT_FS,
      depthTest: false,
      depthWrite: false,
    });

    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        u_tex: { value: null },
        u_step: { value: new THREE.Vector2(0.002, 0) },
      },
      vertexShader: QUAD_VS,
      fragmentShader: BLUR_FS,
      depthTest: false,
      depthWrite: false,
    });

    this.compositeMat = new THREE.ShaderMaterial({
      uniforms: {
        u_scene: { value: null },
        u_bloom: { value: null },
        u_bloomStrength: { value: 0.44 },
        u_exposure: { value: 0.92 },
        u_aspect: { value: 1.0 },
        u_skyBase: { value: this.lerpState.skyBase.clone() },
        u_skyGlow: { value: this.lerpState.skyGlow.clone() },
        u_floorHaze: { value: this.lerpState.floorHaze.clone() },
        u_time: { value: 0 },
      },
      vertexShader: QUAD_VS,
      fragmentShader: COMPOSITE_FS,
      depthTest: false,
      depthWrite: false,
    });

    this.quadMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.compositeMat);
    this.quadMesh.frustumCulled = false;
    this.postScene.add(this.quadMesh);

    this.mainTarget = null;
    this.bloomA = null;
    this.bloomB = null;
    this.bloomReady = false;
  }

  _makeRenderTarget(w, h, useHalf) {
    return new THREE.WebGLRenderTarget(w, h, {
      type: useHalf ? THREE.HalfFloatType : THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
    });
  }

  _rebuildTargets(w, h) {
    this.mainTarget?.dispose();
    this.bloomA?.dispose();
    this.bloomB?.dispose();
    const gl = this.renderer.getContext();
    const supportsHalf =
      this.renderer.capabilities.isWebGL2 &&
      Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.mainTarget = this._makeRenderTarget(w, h, supportsHalf);
    this.bloomA = this._makeRenderTarget(Math.max(1, w >> 2), Math.max(1, h >> 2), supportsHalf);
    this.bloomB = this._makeRenderTarget(Math.max(1, w >> 2), Math.max(1, h >> 2), supportsHalf);
    this.bloomReady = true;
  }

  _bindEvents() {
    this._onResize = () => this._resize();
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
    this._onVisibility = () => {
      this.lastTs = 0;
    };
    document.addEventListener('visibilitychange', this._onVisibility);
    this._onContextLost = (e) => {
      e.preventDefault();
      this.active = false;
    };
    this.canvas.addEventListener('webglcontextlost', this._onContextLost);
  }

  _resize() {
    const cssW = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const cssH = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, this.mobile ? 1.2 : 1.5);
    let maxDim = this.mobile ? 960 : 1600;
    let w = Math.max(1, Math.round(cssW * dpr));
    let h = Math.max(1, Math.round(cssH * dpr));
    const capScale = Math.min(1, maxDim / Math.max(w, h));
    w = Math.max(1, Math.round(w * capScale));
    h = Math.max(1, Math.round(h * capScale));

    const portrait = this._isPortraitPhone();
    if (portrait !== this.lastPortrait) {
      this.lastPortrait = portrait;
      this.targetDistance = this._defaultDistance();
      this.distance = this.targetDistance;
    }

    if (w !== this.renderW || h !== this.renderH) {
      this.renderW = w;
      this.renderH = h;
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(w, h, false);
      this._rebuildTargets(w, h);
    }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.compositeMat) {
      this.compositeMat.uniforms.u_aspect.value = w / h;
    }
    this._layoutScatterCenter();
  }

  _layoutScatterCenter() {
    const targetY = this._targetY();
    const baseDistance = this._defaultDistance();
    const viewHeight = 2 * baseDistance * Math.tan((FOV * Math.PI) / 360);
    const miniScale = clamp(viewHeight * 0.225, 3.0, 4.7);
    this.miniScale = miniScale;
    this.miniTree.group.position.set(0, targetY, 0);
    this.miniTree.group.scale.setScalar(miniScale);
    this.miniStarY = targetY + miniScale * 0.5 + 0.03 * miniScale;
    this.treeParticles.setStarScatterHeight(this.miniStarY);
  }

  _applyParticleCount(count) {
    const wanted = Number.isFinite(Number(count)) ? Number(count) : 36000;
    const scale = clamp(wanted / BASE_PARTICLES, 0.045, 0.62);
    let boost = 1.14;
    if (scale <= 0.12) boost = 1.24;
    else if (scale < 0.3) boost = 1.24 + ((scale - 0.12) / 0.18) * (1.14 - 1.24);
    else if (scale < 0.56) boost = 1.14 + ((scale - 0.3) / 0.26) * (1.04 - 1.14);
    else boost = 1.04;
    this.treeParticles.rebuild(scale, boost);
  }

  _scheduleParticleCount(count) {
    this._pendingParticles = count;
    clearTimeout(this._particleTimer);
    this._particleTimer = window.setTimeout(() => {
      this._particleTimer = 0;
      if (this._pendingParticles == null) return;
      const n = this._pendingParticles;
      this._pendingParticles = null;
      this._applyParticleCount(n);
    }, 160);
  }

  applySettings(next) {
    if (!next) return;
    const prevTheme = this.settings.themeId;
    const prevParticles = this.settings.particleCount;
    const prevGifts = this.settings.giftCount;
    const prevBaubles = this.settings.baubleCount;
    Object.assign(this.settings, next);

    if (this.settings.themeId !== prevTheme) {
      this.theme = getTheme(this.settings.themeId);
      this._applyDecorTheme();
    }
    if (this.settings.particleCount !== prevParticles) {
      this._scheduleParticleCount(this.settings.particleCount);
    }
    if (this.settings.giftCount !== prevGifts) {
      this._layoutGifts(this.settings.giftCount);
    }
    if (this.settings.baubleCount !== prevBaubles) {
      this._setBaubleCount(this.settings.baubleCount);
    }
  }

  _startScatterTween(to, dur = 1500) {
    const target = to >= 0.5 ? 1 : 0;
    if (this.scatterTween) {
      const old = this.scatterTween;
      this.scatterTween = null;
      old.resolve?.(false);
    }
    this.targetScatter = target;
    if (Math.abs(this.scatterFactor - target) < 0.001) {
      this.scatterFactor = target;
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      this.scatterTween = {
        from: this.scatterFactor,
        to: target,
        start: performance.now(),
        dur: Math.max(1, dur),
        resolve,
      };
    });
  }

  setDisplayMode(mode) {
    const m = mode === 'float' ? 'float' : 'tree';
    this.displayMode = m;
    return this._startScatterTween(m === 'float' ? 1 : 0, m === 'float' ? 1600 : 1400);
  }

  scatter() {
    return this._startScatterTween(1, 2050);
  }

  replay() {
    if (this._show.active) this.stopPhotoFireworks();
    if (this.scatterTween) {
      const old = this.scatterTween;
      this.scatterTween = null;
      old.resolve?.(false);
    }
    this.scatterFactor = 0;
    this.targetScatter = 0;
    this.introElapsed = 0;
    this.introProgress = 0;
    this.introCompleted = false;
    this.introCrownPulseDone = false;
    const baseDist = this._defaultDistance();
    this.yaw = -Math.PI * 0.85;
    this.pitch = 0.2;
    this.distance = baseDist * 1.18;
    this.targetYaw = -Math.PI / 2;
    this.targetPitch = 0.36;
    this.targetDistance = baseDist;
    this.treeParticles.setTreeVisible(true);
    this.ribbonMesh.mesh.visible = true;
    this.photoFireworks.stop('stopped');
    this.treeParticles.uniforms.u_pulseStrength.value = 0;
    this.treeParticles.uniforms.u_countdown.value = -1;
  }

  rotateBy(dx, pointerType = 'mouse') {
    const yawDir = pointerType === 'touch' || this.mobile ? 1 : -1;
    this.targetYaw += dx * 0.0065 * yawDir;
  }

  setDragging(v) {
    this.dragging = !!v;
  }

  setAutoRotate(v) {
    this.autoRotate = !!v;
  }

  _setPointerNDC(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    this._ndc.x = (x / Math.max(1, rect.width)) * 2 - 1;
    this._ndc.y = 1 - (y / Math.max(1, rect.height)) * 2;
  }

  sparkAt(clientX, clientY) {
    this._setPointerNDC(clientX, clientY);
    this._ndc.x = clamp(this._ndc.x, -0.95, 0.95);
    this._ndc.y = clamp(this._ndc.y, -0.95, 0.95);
    this._raycaster.setFromCamera(this._ndc, this.camera);
    const centerY = this._targetY();
    this._tmpVec.set(0, centerY, 0);
    this.camera.getWorldDirection(this._camDir);
    this._hitPlane.setFromNormalAndCoplanarPoint(this._camDir.negate(), this._tmpVec);
    if (this._raycaster.ray.intersectPlane(this._hitPlane, this._hitPoint)) {
      this._hitPoint.x = clamp(this._hitPoint.x, -9, 9);
      this._hitPoint.y = clamp(this._hitPoint.y, 0.3, 11.2);
      this._hitPoint.z = clamp(this._hitPoint.z, -9, 9);
    } else {
      this._hitPoint.copy(this._tmpVec);
    }
    this.sparkBurst.trigger(this._hitPoint, this.theme.ref.sparkColors);
    this.treeParticles.triggerPulse(this._hitPoint);
  }

  burstAt(clientX, clientY) {
    this.sparkAt(clientX, clientY);
  }

  /* ---------------- photo fireworks show ---------------- */

  _onPhotoFireworksChange(playing, failed, completion) {
    if (!this._show.active) return;
    if (completion) {
      this._finishPhotoShow(!failed, completion.hadPhotos);
    } else if (!playing && failed) {
      this._finishPhotoShow(false, false);
    }
  }

  playPhotoFireworks(photos, options = {}) {
    if (this._show.active) this.stopPhotoFireworks();
    const list = Array.isArray(photos) ? photos.filter(Boolean) : [];
    return new Promise((resolve) => {
      this._show.active = true;
      this._show.phase = 'gather';
      this._show.countdown = 0;
      this._show.restoreTarget = this.targetScatter >= 0.5 ? 1 : 0;
      this._show.resolve = resolve;
      this._show.onSound = options.onSound || null;
      this._show.reducedMotion = Boolean(options.reducedMotion);
      this.treeParticles.prepareCountdown();
      this.treeParticles.setTreeVisible(true);
      this.ribbonMesh.mesh.visible = true;
      this._startScatterTween(0, 900);
      const started = this.photoFireworks.start(
        list,
        this._show.reducedMotion,
        this.mobile
      );
      if (!started) {
        this._finishPhotoShow(false, false);
      }
    });
  }

  _restoreTreeAfterShow() {
    this.treeParticles.setTreeVisible(true);
    this.ribbonMesh.mesh.visible = true;
    this.treeParticles.uniforms.u_countdown.value = -1;
    this.treeParticles.uniforms.u_countdownRestore.value = 0;
  }

  _finishPhotoShow(ok, hadPhotos) {
    if (!this._show.active) return;
    const resolve = this._show.resolve;
    const restoreTarget = this._show.restoreTarget;
    this._show.active = false;
    this._show.phase = 'idle';
    this._show.countdown = 0;
    this._show.resolve = null;
    this._show.onSound = null;
    this._restoreTreeAfterShow();
    this._startScatterTween(restoreTarget, 1350);
    if (resolve) resolve({ ok, hadPhotos, cancelled: false });
  }

  stopPhotoFireworks() {
    if (!this._show.active) return;
    const resolve = this._show.resolve;
    const restoreTarget = this._show.restoreTarget;
    this._show.active = false;
    this._show.phase = 'idle';
    this._show.countdown = 0;
    this._show.resolve = null;
    this._show.onSound = null;
    try {
      this.photoFireworks.stop('stopped');
    } catch (e) {
      /* ignore */
    }
    this._restoreTreeAfterShow();
    this._startScatterTween(restoreTarget, 1000);
    if (resolve) resolve({ ok: false, hadPhotos: false, cancelled: true });
  }

  _advanceShow(dt) {
    const show = this._show;
    if (!show.active) return;
    if (show.phase === 'gather') {
      if (this.introProgress >= 1 && this.scatterFactor < 0.035) {
        show.phase = 'countdown';
        show.countdown = 0;
        this.treeParticles.setTreeVisible(true);
        this.ribbonMesh.mesh.visible = true;
      }
    } else if (show.phase === 'countdown') {
      show.countdown = Math.min(3, show.countdown + dt);
      if (show.countdown >= 3) {
        show.phase = 'photos';
        this.treeParticles.setTreeVisible(false);
        this.ribbonMesh.mesh.visible = false;
      }
    } else if (show.phase === 'photos') {
      this.treeParticles.setTreeVisible(false);
      this.ribbonMesh.mesh.visible = false;
      this.photoFireworks.update(
        dt,
        true,
        this.renderW,
        this.renderH,
        this.theme.primary
      );
    }
  }

  _lerpTheme(dt) {
    const k = 1 - Math.exp(-dt * 5.2);
    const t = this.theme.ref;
    const tmp = this._tmpVec;
    for (let i = 0; i < 5; i++) {
      tmp.set(t.palette[i][0], t.palette[i][1], t.palette[i][2]);
      this.lerpState.palette[i].lerp(tmp, k);
    }
    this.lerpState.starBody.lerp(tmp.set(...t.starBody), k);
    this.lerpState.starCore.lerp(tmp.set(...t.starCore), k);
    this.lerpState.skyBase.lerp(tmp.set(...t.skyBase), k);
    this.lerpState.skyGlow.lerp(tmp.set(...t.skyGlow), k);
    this.lerpState.floorHaze.lerp(tmp.set(...t.floorHaze), k);
    this.lerpState.ribbonColor.lerp(tmp.set(...t.ribbonColor), k);

    this.treeParticles.setLerpedTheme(
      this.lerpState.palette,
      this.lerpState.starBody,
      this.lerpState.starCore,
      this.lerpState.skyGlow
    );
    this.miniTree.setPalette(this.lerpState.palette);

    const cu = this.compositeMat.uniforms;
    cu.u_skyBase.value.copy(this.lerpState.skyBase);
    cu.u_skyGlow.value.copy(this.lerpState.skyGlow);
    cu.u_floorHaze.value.copy(this.lerpState.floorHaze);
  }

  _updateCamera() {
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);
    const targetY = this._targetY();
    const wide =
      !this.mobile && window.innerWidth > 820
        ? clamp((this.camera.aspect - 1.1) / 0.45, 0, 1)
        : 0;
    const distance = this.distance / (1 + 0.12 * wide * (1 - this.scatterFactor));
    this.camera.position.set(
      distance * cp * cy,
      targetY + distance * sp,
      distance * cp * sy
    );
    this.camera.lookAt(0, targetY, 0);
  }

  _renderFrame() {
    this.renderer.setRenderTarget(this.mainTarget);
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.clear(true, false, false);
    this.renderer.render(this.scene, this.camera);

    if (this.bloomReady) {
      this.extractMat.uniforms.u_scene.value = this.mainTarget.texture;
      this.quadMesh.material = this.extractMat;
      this.renderer.setRenderTarget(this.bloomA);
      this.renderer.clear(true, false, false);
      this.renderer.render(this.postScene, this.postCamera);

      this.blurMat.uniforms.u_tex.value = this.bloomA.texture;
      this.blurMat.uniforms.u_step.value.set(1.0 / this.bloomA.width, 0);
      this.quadMesh.material = this.blurMat;
      this.renderer.setRenderTarget(this.bloomB);
      this.renderer.render(this.postScene, this.postCamera);

      this.blurMat.uniforms.u_tex.value = this.bloomB.texture;
      this.blurMat.uniforms.u_step.value.set(0, 1.0 / this.bloomB.height);
      this.quadMesh.material = this.blurMat;
      this.renderer.setRenderTarget(this.bloomA);
      this.renderer.render(this.postScene, this.postCamera);
    }

    this.compositeMat.uniforms.u_scene.value = this.mainTarget.texture;
    this.compositeMat.uniforms.u_bloom.value = this.bloomReady
      ? this.bloomA.texture
      : this.mainTarget.texture;
    this.quadMesh.material = this.compositeMat;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);

    if (this.photoFireworks.scene.visible) {
      this.renderer.clearDepth();
      this.renderer.render(this.photoFireworks.scene, this.photoFireworks.camera);
    }
  }

  _updateDecor() {
    const allowed =
      !this._show.active && this.introProgress > 0.6 && this.scatterFactor < 0.04;
    if (this.ornamentGroup.visible !== allowed) this.ornamentGroup.visible = allowed;
    if (this.giftGroup.visible !== allowed) this.giftGroup.visible = allowed;
    if (allowed) {
      // the main tree's ribbon spins at u_time * 0.065 in the shader
      this.ornamentGroup.rotation.y = -this.elapsed * 0.065;
    }
  }

  _updateMiniTree(pixelScale) {
    const appear = smooth(0.5, 0.94, this.scatterFactor);
    const visible = appear > 0.001 && !this._show.active;
    this.miniTree.group.visible = visible;
    if (visible) {
      this.miniTree.update(this.elapsed, pixelScale, appear);
      this.miniTree.group.rotation.y = this.elapsed * 0.32;
    }
  }

  _startLoop() {
    const tick = (now) => {
      if (!this.active) return;
      this.rafId = requestAnimationFrame(tick);
      const dt = this.lastTs ? Math.min((now - this.lastTs) / 1000, 0.08) : 0.016;
      this.lastTs = now;
      this.elapsed += dt;

      if (this.introProgress < 1) {
        this.introElapsed += dt;
        this.introProgress = Math.min(1, this.introElapsed / this.introDuration);
        if (!this.introCrownPulseDone && this.introProgress >= 0.74) {
          this.introCrownPulseDone = true;
          this.sparkBurst.trigger(this._crownVec, this.theme.ref.sparkColors);
          this.treeParticles.triggerPulse(this._crownVec);
        }
        if (this.introProgress >= 1) this.introCompleted = true;
      }

      if (!this.dragging && this.autoRotate) {
        this.targetYaw += dt * (this.scatterFactor > 0.5 ? 0.045 : 0.08);
      }
      const camDamp = 1 - Math.exp(-dt * (this.introProgress < 0.9 ? 3.2 : 11.0));
      this.yaw += (this.targetYaw - this.yaw) * camDamp;
      this.pitch += (this.targetPitch - this.pitch) * camDamp;
      this.distance += (this.targetDistance - this.distance) * camDamp;

      if (this.scatterTween) {
        const tw = this.scatterTween;
        const k = clamp((now - tw.start) / tw.dur, 0, 1);
        this.scatterFactor = tw.from + (tw.to - tw.from) * easeInOutCubic(k);
        if (k >= 1) {
          this.scatterFactor = tw.to;
          this.scatterTween = null;
          tw.resolve?.(true);
        }
      }

      this._advanceShow(dt);
      this._lerpTheme(dt);
      this._updateCamera();

      const pixelScale = (this.renderH * 0.5) / Math.tan((FOV * Math.PI) / 360);
      let countdown = -1;
      if (this._show.active && this._show.phase === 'countdown') {
        countdown = Math.min(3, this._show.countdown);
      }
      this.treeParticles.update(
        dt,
        this.elapsed,
        pixelScale,
        this.scatterFactor,
        this.introProgress,
        countdown,
        0
      );
      this.ribbonMesh.update(
        this.elapsed,
        this.scatterFactor,
        this.lerpState.ribbonColor,
        this.introProgress
      );
      this.sparkBurst.update(dt, pixelScale);
      for (const star of this.shootingStars) {
        star.update(dt, this.camera, this.introProgress, this.lerpState.ribbonColor);
      }
      this._updateDecor();
      this._updateMiniTree(pixelScale);

      this.compositeMat.uniforms.u_time.value = this.elapsed;
      this._renderFrame();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  resize() {
    this._resize();
  }

  dispose() {
    this.active = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibility);
    this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
    clearTimeout(this._particleTimer);
    this._show.active = false;
    this._show.resolve = null;
    this.mainTarget?.dispose();
    this.bloomA?.dispose();
    this.bloomB?.dispose();
    this.extractMat.dispose();
    this.blurMat.dispose();
    this.compositeMat.dispose();
    this.quadMesh.geometry.dispose();
    this.treeParticles.dispose();
    this.ribbonMesh.dispose();
    this.sparkBurst.dispose();
    for (const star of this.shootingStars) star.dispose();
    this.miniTree.dispose();
    this.photoFireworks.dispose();
    this.renderer.dispose();
  }
}

export function createGalaxyScene(canvas, initialSettings) {
  return new GalaxyScene(canvas, initialSettings);
}
