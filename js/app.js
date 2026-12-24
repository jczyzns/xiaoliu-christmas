import { initIntro } from './intro.js';
import { AudioManager } from './audio.js';
import { Fireworks2D } from './fireworks.js';
import { BlessingFinale } from './blessingFinale.js';
import { THEMES, DEFAULT_SETTINGS, getTheme, applyThemeToCss } from './themes.js';

const DATA = window.GIFT;
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const TAU = Math.PI * 2;
const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const el = {
  introScreen: $('#screen-intro'),
  introCanvas: $('#intro-canvas'),
  starBtn: $('#star-hit'),
  introFlash: $('#intro-flash'),
  gateScreen: $('#screen-gate'),
  gateForm: $('#gate-form'),
  gateInput: $('#gate-input'),
  gateError: $('#gate-error'),
  gateSubmit: $('#gate-submit'),
  waxSeal: $('#wax-seal'),
  letterScreen: $('#screen-letter'),
  letterSalutation: $('#letter-salutation'),
  letterBody: $('#letter-body'),
  letterSign: $('#letter-sign'),
  btnToStories: $('#btn-to-stories'),
  storiesScreen: $('#screen-stories'),
  storiesList: $('#stories-list'),
  btnToMain: $('#btn-to-main'),
  snowTransition: $('#snow-transition'),
  snowCanvas: $('#snow-canvas'),
  mainScreen: $('#screen-main'),
  sceneCanvas: $('#scene-canvas'),
  fireworksCanvas: $('#fireworks-canvas'),
  showCanvas: $('#show-canvas'),
  showStop: $('#show-stop'),
  fireworksShowBtn: $('#fireworks-show-btn'),
  photoStage: $('#photo-stage'),
  photoRing: $('#photo-ring'),
  photoHint: $('#photo-hint'),
  mainHint: $('#main-hint'),
  mainFallback: $('#main-fallback'),
  fallbackGrid: $('#fallback-grid'),
  fallbackBlessing: $('#fallback-blessing'),
  scatterBtn: $('#scatter-btn'),
  replayBtn: $('#replay-btn'),
  finale: $('#finale'),
  finaleTo: $('#finale-to'),
  finaleText: $('#finale-text'),
  finaleSign: $('#finale-sign'),
  finaleClose: $('#finale-close'),
  musicBtn: $('#music-btn'),
  settingsBtn: $('#settings-btn'),
  settingsSheet: $('#settings-sheet'),
  musicSheet: $('#music-sheet'),
  themeSwatches: $('#theme-swatches'),
  themeName: $('#theme-name'),
  modeName: $('#mode-name'),
  modeSeg: $('#mode-seg'),
  particleRange: $('#particle-range'),
  giftRange: $('#gift-range'),
  baubleRange: $('#bauble-range'),
  particleOut: $('#particle-out'),
  giftOut: $('#gift-out'),
  baubleOut: $('#bauble-out'),
  settingsReset: $('#settings-reset'),
  musicList: $('#music-list'),
  musicToggle: $('#music-toggle'),
  musicNext: $('#music-next'),
  musicNote: $('#music-note'),
  photoModal: $('#photo-modal'),
  photoModalImg: $('#photo-modal-img'),
  photoModalCaption: $('#photo-modal-caption'),
  photoModalCount: $('#photo-modal-count'),
  photoPrev: $('#photo-prev'),
  photoNext: $('#photo-next'),
  toast: $('#toast'),
};

const audio = new AudioManager(DATA.tracks);
const fireworks = new Fireworks2D(el.fireworksCanvas);
const IS_PHONE =
  window.matchMedia('(pointer: coarse)').matches ||
  Math.min(window.innerWidth, window.innerHeight) < 650;
const DEFAULT_PARTICLES = IS_PHONE ? 58000 : 87000;
const settings = { ...DEFAULT_SETTINGS, particleCount: DEFAULT_PARTICLES };
const blessingFinale = new BlessingFinale(
  el.showCanvas,
  () => getTheme(settings.themeId),
  (type) => {
    if (type === 'launch') audio.whoosh();
    else if (type === 'burst') audio.boom();
    else if (type === 'chime') audio.success();
  }
);
let intro = null;
let reduceMotion = false;
try {
  reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
} catch (e) {
  reduceMotion = false;
}

const ui = {
  current: 'intro',
  introStarted: false,
  gateOpening: false,
  scene: null,
  sceneReady: false,
  sceneFailed: false,
  sceneModule: null,
  sceneModulePromise: null,
  sceneInstancePromise: null,
  mainActive: false,
  mainStage: 'idle', // idle | scattering | scattered
  mainBusy: false,
  seqToken: 0,
  showRunning: false,
  showToken: 0,
  finaleResolve: null,
  modeToken: 0,
  modeBusy: false,
  modalPhotoOnly: false,
  ringShown: false,
  ringMode: 'story',
  ringAngle: 0,
  ringAuto: 0.12,
  ringRaf: 0,
  ringLast: 0,
  ringDragging: false,
  ringRx: 132,
  ringRy: 198,
  pointerActive: false,
  pointerId: null,
  downX: 0,
  downY: 0,
  lastX: 0,
  lastY: 0,
  moved: false,
  candidateCard: -1,
  modalIndex: 0,
  modalOpen: false,
  transitionActive: false,
  toastTimer: 0,
};

const snowState = {
  running: false,
  raf: 0,
  start: 0,
  W: 0,
  H: 0,
  dpr: 1,
  flakes: [],
};

/* ============================================================
   static content
   ============================================================ */

function setupStaticContent() {
  applyThemeToCss(getTheme(settings.themeId));

  // letter
  el.letterSalutation.textContent = DATA.letter.salutation;
  el.letterBody.innerHTML = '';
  for (const line of DATA.letter.lines) {
    const p = document.createElement('p');
    p.textContent = line;
    el.letterBody.appendChild(p);
  }
  el.letterSign.textContent = DATA.letter.signature;

  // stories
  el.storiesList.innerHTML = '';
  DATA.stories.forEach((story, index) => {
    const card = document.createElement('article');
    card.className = 'story-card';
    const date = document.createElement('div');
    date.className = 'story-date';
    date.textContent = story.dateLabel;
    const text = document.createElement('p');
    text.className = 'story-text';
    text.textContent = story.text;
    card.append(date, text);
    el.storiesList.appendChild(card);
  });

  // photo ring cards
  el.photoRing.innerHTML = '';
  DATA.photos.forEach((photo, index) => {
    const card = document.createElement('div');
    card.className = 'photo-card';
    card.dataset.index = String(index);
    card.style.setProperty('--i', String(index));
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-label', `回忆照片 ${index + 1}`);
    const img = document.createElement('img');
    img.src = photo.thumb;
    img.alt = '';
    img.draggable = false;
    card.appendChild(img);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openPhotoModal(index);
      }
    });
    el.photoRing.appendChild(card);
  });

  // finale blessing
  el.finaleTo.textContent = DATA.blessing.to;
  el.finaleText.textContent = DATA.blessing.text;
  el.finaleSign.textContent = DATA.blessing.sign;

  // fallback grid
  if (el.fallbackGrid) {
    el.fallbackGrid.innerHTML = '';
    DATA.photos.forEach((photo, index) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', `回忆照片 ${index + 1}`);
      const img = document.createElement('img');
      img.src = photo.thumb;
      img.alt = '';
      img.loading = 'lazy';
      b.appendChild(img);
      b.addEventListener('click', () => openPhotoModal(index));
      el.fallbackGrid.appendChild(b);
    });
  }
  if (el.fallbackBlessing) {
    el.fallbackBlessing.textContent = `${DATA.blessing.to}${DATA.blessing.text} ${DATA.blessing.sign}`;
  }

  buildThemeSwatches();
  buildMusicList();
  updateMusicUI(audio.snapshot());
  updateSettingsUI();
}

/* ============================================================
   screens
   ============================================================ */

const screenMap = () => ({
  intro: el.introScreen,
  gate: el.gateScreen,
  letter: el.letterScreen,
  stories: el.storiesScreen,
  main: el.mainScreen,
});

function showScreen(name) {
  const map = screenMap();
  Object.entries(map).forEach(([key, node]) => {
    if (!node) return;
    const active = key === name;
    node.classList.toggle('is-active', active);
    node.setAttribute('aria-hidden', String(!active));
  });
  ui.current = name;
  ui.mainActive = name === 'main';
  if (name === 'letter') el.letterScreen.scrollTop = 0;
  if (name === 'stories') el.storiesScreen.scrollTop = 0;
}

/* ============================================================
   intro
   ============================================================ */

function initIntroScene() {
  try {
    intro = initIntro({
      canvas: el.introCanvas,
      starButton: el.starBtn,
      onStar: handleStarClick,
    });
  } catch (err) {
    console.warn('[gift] intro failed', err);
    intro = null;
  }
}

function handleStarClick() {
  if (ui.introStarted) return;
  ui.introStarted = true;
  audio.unlock();
  audio.start(0);
  audio.star();
  el.starBtn.disabled = true;
  el.introFlash.classList.add('is-flashing');
  window.setTimeout(() => {
    showScreen('gate');
    if (intro) {
      try {
        intro.stop();
      } catch (e) {
        /* ignore */
      }
    }
    window.setTimeout(() => {
      try {
        el.gateInput.focus({ preventScroll: true });
      } catch (e) {
        /* ignore */
      }
    }, 650);
  }, 480);
}

/* ============================================================
   gate / password
   ============================================================ */

function normalizeBirthday(input) {
  let s = String(input == null ? '' : input).trim();
  s = s.replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
  s = s.replace(/\s+/g, '');
  const m = s.match(/^(\d{4})[年\-/.](\d{1,2})[月\-/.](\d{1,2})日?$/);
  if (m) return `${m[1]}${m[2].padStart(2, '0')}${m[3].padStart(2, '0')}`;
  if (/^\d{6}$/.test(s) || /^\d{8}$/.test(s)) return s;
  return s.replace(/\D/g, '');
}

function isValidBirthday(raw) {
  const n = normalizeBirthday(raw);
  return n === '070601' || n === '20070601';
}

function shakeGate() {
  el.gateScreen.classList.remove('is-shaking');
  // force reflow so the animation can restart
  void el.gateScreen.offsetWidth;
  el.gateScreen.classList.add('is-shaking');
  window.setTimeout(() => el.gateScreen.classList.remove('is-shaking'), 560);
}

function onGateSubmit(e) {
  e.preventDefault();
  if (ui.gateOpening) return;
  const raw = el.gateInput.value;
  if (!raw.trim()) {
    el.gateError.textContent = '先把生日告诉我呀';
    el.gateInput.focus();
    audio.error();
    return;
  }
  if (isValidBirthday(raw)) {
    handleCorrectPassword();
    return;
  }
  el.gateError.textContent = '不对哦，再想想，是你的生日';
  el.gateInput.classList.add('is-wrong');
  shakeGate();
  audio.error();
  el.gateInput.value = '';
  el.gateInput.focus();
}

function handleCorrectPassword() {
  ui.gateOpening = true;
  el.gateError.textContent = '';
  el.gateInput.classList.remove('is-wrong');
  el.gateSubmit.disabled = true;
  el.gateInput.disabled = true;
  audio.success();
  audio.sealBreak();
  el.gateScreen.classList.add('is-opening');
  window.setTimeout(() => {
    el.gateScreen.classList.remove('is-opening');
    ui.gateOpening = false;
    el.gateSubmit.disabled = false;
    el.gateInput.disabled = false;
    el.gateInput.value = '';
    showScreen('letter');
    preloadSceneModule();
  }, 1250);
}

/* ============================================================
   letter -> stories -> snow -> main
   ============================================================ */

function revealStories() {
  const cards = $$('.story-card', el.storiesList);
  cards.forEach((c) => c.classList.remove('is-visible'));
  cards.forEach((card, index) => {
    window.setTimeout(() => {
      if (ui.current === 'stories') card.classList.add('is-visible');
    }, 180 + index * 150);
  });
}

function preloadSceneModule() {
  if (ui.sceneModule) return Promise.resolve(ui.sceneModule);
  if (ui.sceneModulePromise) return ui.sceneModulePromise;
  ui.sceneModulePromise = import('./scene.js')
    .then((mod) => {
      ui.sceneModule = mod;
      return mod;
    })
    .catch((err) => {
      console.warn('[gift] scene module failed to load', err);
      ui.sceneModulePromise = null;
      return null;
    });
  return ui.sceneModulePromise;
}

async function ensureSceneInstance() {
  if (ui.scene) return true;
  if (ui.sceneFailed) return false;
  if (ui.sceneInstancePromise) return ui.sceneInstancePromise;
  ui.sceneInstancePromise = (async () => {
    const mod = await preloadSceneModule();
    if (!mod) {
      ui.sceneFailed = true;
      return false;
    }
    try {
      ui.scene = mod.createGalaxyScene(el.sceneCanvas, { ...settings });
      ui.sceneReady = true;
      return true;
    } catch (err) {
      console.warn('[gift] scene init failed', err);
      ui.sceneFailed = true;
      return false;
    }
  })();
  const ok = await ui.sceneInstancePromise;
  return ok;
}

async function enterMain() {
  if (ui.transitionActive) return;
  ui.transitionActive = true;
  el.btnToMain.disabled = true;
  audio.click();
  audio.whoosh();

  startSnowTransition();
  const t0 = performance.now();
  const ok = await ensureSceneInstance();
  const remain = Math.max(0, 2100 - (performance.now() - t0));
  if (remain > 0) await wait(remain);

  showScreen('main');
  ui.mainActive = true;
  if (ok && ui.scene) {
    el.mainScreen.classList.remove('is-fallback', 'is-immersed');
    if (el.mainFallback) el.mainFallback.hidden = true;
    ui.mainStage = 'idle';
    ui.mainBusy = false;
    layoutPhotoRing();
    setRingVisible(false);
    updateCta();
    updateSettingsUI();
    try {
      ui.scene.replay();
    } catch (e) {
      /* ignore */
    }
  } else {
    showFallback();
  }

  await wait(380);
  el.snowTransition.classList.remove('is-active');
  await wait(460);
  stopSnowAnimation();
  ui.transitionActive = false;
  el.btnToMain.disabled = false;
  updateCta();
  updateSettingsUI();
}

function showFallback() {
  el.mainScreen.classList.add('is-fallback');
  if (el.mainFallback) el.mainFallback.hidden = false;
  updateCta();
}

/* ============================================================
   snow transition
   ============================================================ */

function startSnowTransition() {
  const c = el.snowCanvas;
  const ctx = c && c.getContext('2d');
  if (!ctx) {
    el.snowTransition.classList.add('is-active');
    return;
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = Math.max(1, window.innerWidth || 390);
  const H = Math.max(1, window.innerHeight || 844);
  snowState.W = W;
  snowState.H = H;
  snowState.dpr = dpr;
  snowState.start = performance.now();
  c.width = Math.round(W * dpr);
  c.height = Math.round(H * dpr);
  snowState.flakes = [];
  for (let i = 0; i < 185; i++) {
    snowState.flakes.push({
      x: Math.random(),
      y: Math.random(),
      z: Math.random(),
      sp: 0.35 + Math.random() * 0.95,
      r: 0.8 + Math.random() * 2.5,
      p: Math.random() * Math.PI * 2,
      drift: (Math.random() - 0.5) * 0.1,
    });
  }
  snowState.running = true;
  el.snowTransition.classList.add('is-active');
  el.snowTransition.setAttribute('aria-hidden', 'false');
  cancelAnimationFrame(snowState.raf);
  snowState.raf = requestAnimationFrame(snowFrame);
}

function snowFrame(now) {
  if (!snowState.running) return;
  const c = el.snowCanvas;
  const ctx = c.getContext('2d');
  const W = snowState.W;
  const H = snowState.H;
  const dpr = snowState.dpr;
  const t = (now - snowState.start) / 1000;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  const sky = ctx.createLinearGradient(0, 0, W, H);
  sky.addColorStop(0, '#f3f8ff');
  sky.addColorStop(0.42, '#d7e6ff');
  sky.addColorStop(0.75, '#c8dcff');
  sky.addColorStop(1, '#eef5ff');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  const mist = ctx.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.42, Math.max(W, H) * 0.62);
  mist.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
  mist.addColorStop(0.36, 'rgba(226, 239, 255, 0.7)');
  mist.addColorStop(0.75, 'rgba(190, 214, 255, 0.22)');
  mist.addColorStop(1, 'rgba(180, 208, 255, 0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 0, W, H);

  const scale = Math.min(W, H) / 720;
  ctx.globalCompositeOperation = 'lighter';
  for (const f of snowState.flakes) {
    const y = ((f.y + t * f.sp * (0.14 + f.z * 0.25)) % 1.12) - 0.06;
    let x = (f.x + Math.sin(t * 0.8 * f.sp + f.p) * 0.055 + t * f.drift + t * 0.03 * (f.z - 0.5)) % 1;
    if (x < 0) x += 1;
    const px = x * W;
    const py = y * H;
    const r = f.r * (0.55 + f.z * 1.75) * Math.max(0.7, scale);
    const a = 0.22 + f.z * 0.58;
    if (f.z > 0.84) {
      const gr = ctx.createRadialGradient(px, py, 0, px, py, r * 2.9);
      gr.addColorStop(0, `rgba(255,255,255,${(a * 0.85).toFixed(3)})`);
      gr.addColorStop(0.55, `rgba(220,235,255,${(a * 0.35).toFixed(3)})`);
      gr.addColorStop(1, 'rgba(210, 228, 255, 0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(px, py, r * 2.9, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(0.4, r), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // wind streaks
  for (let i = 0; i < 16; i++) {
    const yy = ((i * 0.087 + t * 0.32) % 1) * H;
    const xx = ((i * 0.373 + t * 0.18) % 1) * W;
    const len = (50 + (i % 4) * 26) * Math.max(0.7, scale);
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.08 + (i % 3) * 0.035})`;
    ctx.lineWidth = 1 + (i % 2) * 0.7;
    ctx.beginPath();
    ctx.moveTo(xx, yy);
    ctx.lineTo(xx + len, yy - len * 0.42);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  snowState.raf = requestAnimationFrame(snowFrame);
}

function stopSnowAnimation() {
  snowState.running = false;
  cancelAnimationFrame(snowState.raf);
  el.snowTransition.setAttribute('aria-hidden', 'true');
}

/* ============================================================
   main controls: scatter / fireworks / finale / replay
   ============================================================ */

function updateCta() {
  if (!el.scatterBtn) return;
  const floatIdle = settings.displayMode === 'float' && ui.mainStage === 'idle';
  if (ui.mainStage === 'scattering') {
    el.scatterBtn.textContent = '星河散开中';
    el.scatterBtn.disabled = true;
  } else if (ui.mainStage === 'scattered') {
    el.scatterBtn.textContent = '再看烟花';
    el.scatterBtn.disabled = ui.mainBusy;
  } else if (floatIdle) {
    el.scatterBtn.textContent = ui.modeBusy ? '星光漂浮中…' : '回到圣诞树';
    el.scatterBtn.disabled = ui.mainBusy || ui.modeBusy || !ui.sceneReady || ui.sceneFailed;
  } else {
    el.scatterBtn.textContent = '星云散开';
    el.scatterBtn.disabled = ui.mainBusy || ui.modeBusy || !ui.sceneReady || ui.sceneFailed;
  }
  if (el.replayBtn) el.replayBtn.disabled = false;
  updateModeAvailability();
}

function updateModeAvailability() {
  if (!el.modeSeg) return;
  const locked =
    !ui.sceneReady ||
    ui.sceneFailed ||
    ui.mainStage !== 'idle' ||
    ui.modeBusy ||
    ui.showRunning;
  el.modeSeg.classList.toggle('is-disabled', locked);
  el.modeSeg.setAttribute('aria-disabled', String(locked));
}

/* Switch between the regular tree and the floating galaxy.
   In "星光漂浮" all particles drift apart, a miniature tree gathers at the
   centre (with the reference star as its topper) and the photo ring becomes
   smaller and caption-free. */
async function setDisplayModePreference(mode) {
  const target = mode === 'float' ? 'float' : 'tree';
  if (!ui.mainActive || ui.transitionActive) return false;
  if (!ui.scene || !ui.sceneReady || ui.sceneFailed || ui.mainStage !== 'idle') {
    toast('回到圣诞树后可以切换展示模式');
    return false;
  }
  if (ui.showRunning || ui.modeBusy) return false;
  if (target === settings.displayMode) return false;

  const token = ++ui.modeToken;
  ui.modeBusy = true;
  settings.displayMode = target;
  if (target === 'tree') setRingVisible(false);
  updateSettingsUI();
  updateCta();
  audio.click();

  let ok = true;
  try {
    await ui.scene.setDisplayMode(target);
  } catch (e) {
    ok = false;
  }
  if (token !== ui.modeToken) return false;
  ui.modeBusy = false;

  if (target === 'float') {
    if (ok) {
      setRingVisible(true, 'float');
    } else {
      settings.displayMode = 'tree';
      try {
        await ui.scene.setDisplayMode('tree');
      } catch (e) {
        /* ignore */
      }
    }
  } else {
    setRingVisible(false);
    ui.ringMode = 'story';
  }
  updateSettingsUI();
  updateCta();
  return ok;
}

async function startScatterSequence() {
  if (ui.showRunning) cancelFireworksShow();
  if (settings.displayMode === 'float') return;
  if (ui.mainBusy || ui.mainStage !== 'idle' || !ui.scene || ui.sceneFailed) return;
  ui.mainBusy = true;
  ui.mainStage = 'scattering';
  const token = ++ui.seqToken;
  updateCta();
  updateSettingsUI();
  el.mainScreen.classList.add('is-immersed');
  audio.click();
  audio.whoosh();

  const scatterPromise = ui.scene.scatter();
  const fireworksPromise = fireworks.play({
    palette: getTheme(settings.themeId).firework,
    onBurst: () => audio.boom(),
  });

  await scatterPromise;
  if (token !== ui.seqToken) return;
  setRingVisible(true, 'story');

  await fireworksPromise;
  if (token !== ui.seqToken) return;
  ui.mainStage = 'scattered';
  ui.mainBusy = false;
  updateCta();
  updateSettingsUI();
  showFinale(true);
  audio.success();
}

async function startFireworksAgain() {
  if (ui.showRunning) cancelFireworksShow();
  if (ui.mainBusy || ui.mainStage !== 'scattered' || !ui.scene || ui.sceneFailed) return;
  ui.mainBusy = true;
  const token = ++ui.seqToken;
  showFinale(false);
  updateCta();
  audio.click();
  const p = fireworks.play({
    palette: getTheme(settings.themeId).firework,
    onBurst: () => audio.boom(),
  });
  await p;
  if (token !== ui.seqToken) return;
  ui.mainBusy = false;
  updateCta();
  showFinale(true);
  audio.success();
}

function showFinale(show) {
  el.finale.classList.toggle('is-visible', show);
  el.finale.setAttribute('aria-hidden', String(!show));
}

/* ============================================================
   reference-style fireworks show on the big tree homepage (no photos)
   ============================================================ */

function resetToTreeHomeForShow() {
  // The fireworks show lives only on the big-tree homepage. If the visitor is
  // currently in 星光漂浮 or the 星云散开 gallery, leave that state first.
  if (ui.mainStage !== 'idle') {
    ui.seqToken++;
    ui.mainStage = 'idle';
    ui.mainBusy = false;
    fireworks.stop();
    showFinale(false);
    el.mainScreen.classList.remove('is-immersed');
  }
  if (settings.displayMode !== 'tree' || ui.ringShown || ui.modeBusy) {
    ui.modeToken++;
    ui.modeBusy = false;
    settings.displayMode = 'tree';
    setRingVisible(false);
    ui.ringMode = 'story';
  }
}

function cancelFireworksShow() {
  if (!ui.showRunning) return;
  ui.showToken++;
  ui.showRunning = false;
  if (ui.scene) {
    try {
      ui.scene.stopCountdown();
    } catch (e) {
      /* ignore */
    }
  }
  const resolve = ui.finaleResolve;
  ui.finaleResolve = null;
  if (resolve) resolve(false);
  try {
    blessingFinale.cancel();
  } catch (e) {
    /* ignore */
  }
  el.mainScreen.classList.remove('is-showing');
  if (el.fireworksShowBtn) el.fireworksShowBtn.disabled = false;
  updateSettingsUI();
  updateCta();
}

async function startFireworksShow() {
  if (ui.showRunning) return;
  if (!ui.mainActive || ui.transitionActive || !ui.sceneReady || ui.sceneFailed || !ui.scene) {
    toast('星河还在点亮，稍等一下再放烟花');
    return;
  }
  if (ui.mainBusy || ui.modeBusy) {
    toast('等这一轮星河落定，再开始烟花秀');
    return;
  }
  if (ui.modalOpen) closePhotoModal();
  closeSheets();
  resetToTreeHomeForShow();
  ui.showRunning = true;
  const token = ++ui.showToken;
  el.mainScreen.classList.add('is-showing');
  showFinale(false);
  updateSettingsUI();
  updateCta();
  audio.click();

  try {
    const countOk = await ui.scene.playCountdown({ reducedMotion: reduceMotion });
    if (token !== ui.showToken) return;
    if (!countOk) return;
    await new Promise((resolve) => {
      ui.finaleResolve = resolve;
      blessingFinale.play(
        {
          to: DATA.blessing.to,
          message: DATA.blessing.text,
          sign: DATA.blessing.sign,
        },
        () => {
          const finish = ui.finaleResolve;
          ui.finaleResolve = null;
          if (finish) finish(true);
        },
        { standalone: true }
      );
    });
    if (token !== ui.showToken) return;
  } catch (err) {
    if (token === ui.showToken) {
      console.warn('[gift] fireworks show failed', err);
      toast('烟花秀暂时放不出来，稍后再试');
    }
  } finally {
    if (token === ui.showToken) {
      ui.showRunning = false;
      ui.showToken++;
      ui.finaleResolve = null;
      try {
        blessingFinale.cancel();
      } catch (e) {
        /* ignore */
      }
      try {
        ui.scene.stopCountdown();
      } catch (e) {
        /* ignore */
      }
      el.mainScreen.classList.remove('is-showing');
      updateSettingsUI();
      updateCta();
    }
  }
}

function replayAll() {
  if (ui.showRunning) cancelFireworksShow();
  if (!ui.scene || ui.sceneFailed) return;
  ui.seqToken++;
  ui.modeToken++;
  ui.modeBusy = false;
  ui.mainBusy = false;
  ui.mainStage = 'idle';
  fireworks.stop();
  showFinale(false);
  setRingVisible(false);
  ui.ringMode = 'story';
  el.mainScreen.classList.remove('is-showing', 'is-immersed');
  settings.displayMode = 'tree';
  try {
    ui.scene.applySettings({ ...settings });
    ui.scene.replay();
  } catch (e) {
    /* ignore */
  }
  ui.ringAngle = 0;
  updateSettingsUI();
  updateCta();
  audio.click();
}

/* ============================================================
   photo ring + modal
   ============================================================ */

function updateOrbitCards() {
  const cards = el.photoRing ? el.photoRing.children : [];
  const n = cards.length;
  if (!n || !ui.ringRx || !ui.ringRy) return;
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * TAU + ui.ringAngle;
    const x = Math.sin(angle) * ui.ringRx;
    const y = -Math.cos(angle) * ui.ringRy;
    const z = Math.cos(angle) * 16;
    const rotY = -(x / ui.ringRx) * 8;
    cards[i].style.transform =
      `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${rotY.toFixed(2)}deg)`;
  }
}

function layoutPhotoRing() {
  const W = Math.max(1, window.innerWidth || 390);
  const H = Math.max(1, window.innerHeight || 844);
  const landscape = W / H > 1.2;
  const compact = ui.ringMode === 'float';
  let cardW;
  let rx;
  let ry;
  if (landscape) {
    if (compact) {
      cardW = clampN(Math.min(W * 0.045, H * 0.105), 46, 64);
      rx = clampN(W * 0.22, 150, 340);
      ry = clampN(H * 0.22, 70, 160);
    } else {
      cardW = clampN(Math.min(W * 0.075, H * 0.17), 64, 100);
      rx = clampN(W * 0.22, 160, 380);
      ry = clampN(H * 0.26, 80, 190);
    }
  } else if (compact) {
    cardW = clampN(Math.min(W * 0.155, H * 0.072), 46, 66);
    rx = clampN(W * 0.335, 100, 160);
    ry = clampN(H * 0.195, 104, 170);
  } else {
    cardW = clampN(Math.min(W * 0.21, H * 0.11), 68, 94);
    rx = clampN(W * 0.34, 110, 175);
    ry = clampN(H * 0.235, 118, 212);
  }
  const cardH = cardW * 1.34;
  el.photoRing.style.setProperty('--card-w', `${cardW.toFixed(1)}px`);
  el.photoRing.style.setProperty('--card-h', `${cardH.toFixed(1)}px`);
  ui.ringRx = rx;
  ui.ringRy = ry;
  updateOrbitCards();
}

function setRingVisible(show, mode) {
  if (mode) ui.ringMode = mode === 'float' ? 'float' : 'story';
  ui.ringShown = show;
  el.photoStage.classList.toggle('is-visible', show);
  el.photoStage.setAttribute('aria-hidden', String(!show));
  el.mainScreen.classList.toggle('has-ring', show);
  el.photoHint.classList.toggle('is-visible', show);
  if (show) {
    el.photoHint.textContent =
      ui.ringMode === 'float'
        ? '左右拖动 · 轻点照片'
        : '左右拖动 · 轻点照片看故事';
    layoutPhotoRing();
    startRingLoop();
  } else {
    stopRingLoop();
  }
}

function startRingLoop() {
  if (ui.ringRaf) return;
  ui.ringLast = performance.now();
  const loop = (now) => {
    if (!ui.ringShown) {
      ui.ringRaf = 0;
      return;
    }
    const dt = Math.max(0, Math.min(0.05, (now - ui.ringLast) / 1000));
    ui.ringLast = now;
    if (!ui.ringDragging) {
      ui.ringAngle += dt * ui.ringAuto;
    }
    updateOrbitCards();
    ui.ringRaf = requestAnimationFrame(loop);
  };
  ui.ringRaf = requestAnimationFrame(loop);
}

function stopRingLoop() {
  if (ui.ringRaf) cancelAnimationFrame(ui.ringRaf);
  ui.ringRaf = 0;
  ui.ringDragging = false;
}

function updateModalContent() {
  const photos = DATA.photos;
  const n = photos.length;
  if (!n) return;
  ui.modalIndex = ((ui.modalIndex % n) + n) % n;
  const photo = photos[ui.modalIndex];
  el.photoModalCaption.textContent = photo.caption;
  el.photoModalCount.textContent = `MEMORY ${String(ui.modalIndex + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`;
  const img = el.photoModalImg;
  img.classList.remove('is-loaded');
  img.alt = `给小刘的回忆照片 ${ui.modalIndex + 1}`;
  img.onload = () => img.classList.add('is-loaded');
  img.onerror = () => {
    try {
      const fallback = new URL(photo.thumb, window.location.href).href;
      if (img.src !== fallback) {
        img.src = photo.thumb;
      } else {
        img.classList.add('is-loaded');
      }
    } catch (e) {
      img.classList.add('is-loaded');
    }
  };
  img.src = photo.src;
  // quietly warm the neighbours
  if (n > 1) {
    [ui.modalIndex - 1, ui.modalIndex + 1].forEach((i) => {
      const q = photos[(i + n) % n];
      const pre = new Image();
      pre.src = q.src;
    });
  }
}

function openPhotoModal(index) {
  if (ui.modalOpen) return;
  ui.modalIndex = index;
  ui.modalOpen = true;
  // In the floating-galaxy mode the lightbox shows only the photo itself:
  // no caption / story and no memory counter.
  ui.modalPhotoOnly = ui.ringShown && ui.ringMode === 'float';
  el.photoModal.classList.toggle('is-photo-only', ui.modalPhotoOnly);
  updateModalContent();
  el.photoModal.classList.add('is-open');
  el.photoModal.setAttribute('aria-hidden', 'false');
  audio.click();
  window.setTimeout(() => {
    const closeBtn = $('.modal-close', el.photoModal);
    if (closeBtn) {
      try {
        closeBtn.focus({ preventScroll: true });
      } catch (e) {
        /* ignore */
      }
    }
  }, 80);
}

function closePhotoModal() {
  if (!ui.modalOpen) return;
  ui.modalOpen = false;
  ui.modalPhotoOnly = false;
  el.photoModal.classList.remove('is-open', 'is-photo-only');
  el.photoModal.setAttribute('aria-hidden', 'true');
  audio.click();
}

/* ============================================================
   sheets & settings
   ============================================================ */

function closeSheets() {
  [el.settingsSheet, el.musicSheet].forEach((sheet) => {
    if (!sheet) return;
    sheet.classList.remove('is-open');
    sheet.setAttribute('aria-hidden', 'true');
  });
}

function openSheet(which) {
  closeSheets();
  const sheet = which === 'settings' ? el.settingsSheet : el.musicSheet;
  if (!sheet) return;
  sheet.classList.add('is-open');
  sheet.setAttribute('aria-hidden', 'false');
  if (which === 'settings') {
    updateSettingsUI();
  } else {
    updateMusicUI(audio.snapshot());
  }
  audio.click();
}

function buildThemeSwatches() {
  if (!el.themeSwatches) return;
  el.themeSwatches.innerHTML = '';
  THEMES.forEach((theme) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-swatch';
    btn.dataset.theme = theme.id;
    const dots = document.createElement('span');
    dots.className = 'dots';
    theme.swatch.forEach((c) => {
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = c;
      dots.appendChild(dot);
    });
    const label = document.createElement('span');
    label.textContent = theme.name;
    btn.append(dots, label);
    btn.addEventListener('click', () => setTheme(theme.id));
    el.themeSwatches.appendChild(btn);
  });
}

function setTheme(id) {
  if (!THEMES.some((t) => t.id === id)) return;
  if (settings.themeId === id) {
    audio.click();
    return;
  }
  settings.themeId = id;
  applyThemeToCss(getTheme(id));
  if (ui.scene) ui.scene.applySettings({ ...settings });
  updateSettingsUI();
  audio.click();
}

function updateRangeFill(input) {
  if (!input) return;
  const min = Number(input.min);
  const max = Number(input.max);
  const val = Number(input.value);
  const pct = max === min ? 0 : ((val - min) / (max - min)) * 100;
  input.style.setProperty('--fill', `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`);
}

function updateSettingsUI() {
  if (!el.themeName) return;
  el.themeName.textContent = getTheme(settings.themeId).name;
  if (el.themeSwatches) {
    $$('.theme-swatch', el.themeSwatches).forEach((b) => {
      b.classList.toggle('is-active', b.dataset.theme === settings.themeId);
    });
  }
  $$('button[data-mode]', el.modeSeg).forEach((b) => {
    const active = b.dataset.mode === settings.displayMode;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', String(active));
  });
  el.modeName.textContent = settings.displayMode === 'float' ? '星光漂浮' : '圣诞树';
  el.particleRange.value = String(settings.particleCount);
  el.giftRange.value = String(settings.giftCount);
  el.baubleRange.value = String(settings.baubleCount);
  el.particleOut.textContent = String(settings.particleCount);
  el.giftOut.textContent = String(settings.giftCount);
  el.baubleOut.textContent = String(settings.baubleCount);
  [el.particleRange, el.giftRange, el.baubleRange].forEach(updateRangeFill);
  if (el.fireworksShowBtn) {
    el.fireworksShowBtn.disabled =
      ui.showRunning ||
      ui.transitionActive ||
      ui.mainBusy ||
      ui.modeBusy ||
      !ui.sceneReady ||
      ui.sceneFailed ||
      !ui.mainActive;
    el.fireworksShowBtn.textContent = ui.showRunning ? '烟花秀进行中…' : '开始烟花秀';
  }
  updateModeAvailability();
}

function resetSettings() {
  const leavingFloat =
    settings.displayMode === 'float' && ui.mainStage === 'idle';
  Object.assign(settings, DEFAULT_SETTINGS);
  settings.particleCount = DEFAULT_PARTICLES;
  const theme = getTheme(settings.themeId);
  applyThemeToCss(theme);
  if (leavingFloat) {
    ui.modeToken++;
    ui.modeBusy = false;
    setRingVisible(false);
    ui.ringMode = 'story';
    if (ui.scene) {
      try {
        ui.scene.setDisplayMode('tree');
      } catch (e) {
        /* ignore */
      }
    }
  }
  if (ui.scene) ui.scene.applySettings({ ...settings });
  updateSettingsUI();
  updateCta();
  audio.click();
  toast('已恢复默认设置');
}

/* ============================================================
   music
   ============================================================ */

function buildMusicList() {
  if (!el.musicList) return;
  el.musicList.innerHTML = '';
  DATA.tracks.forEach((track, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'music-item';
    btn.dataset.index = String(index);
    const idx = document.createElement('span');
    idx.className = 'music-idx';
    idx.textContent = String(index + 1).padStart(2, '0');
    const title = document.createElement('span');
    title.className = 'music-title';
    title.textContent = track.title;
    const state = document.createElement('span');
    state.className = 'music-state';
    state.textContent = '';
    btn.append(idx, title, state);
    btn.addEventListener('click', () => {
      audio.playTrack(index);
      toast(`正在播放：${track.title}`);
    });
    el.musicList.appendChild(btn);
  });
}

function updateMusicUI(snap) {
  if (!el.musicList) return;
  $$('.music-item', el.musicList).forEach((btn, index) => {
    const active = index === snap.index;
    btn.classList.toggle('is-active', active);
    const state = $('.music-state', btn);
    if (state) state.textContent = active ? (snap.playing ? '播放中' : snap.started ? '已暂停' : '') : '';
  });
  if (el.musicToggle) el.musicToggle.textContent = snap.playing ? '暂停' : '播放';
  if (el.musicBtn) el.musicBtn.classList.toggle('is-playing', !!snap.playing);
  if (el.musicNote) {
    el.musicNote.textContent = snap.started
      ? `${snap.playing ? '正在播放' : '已暂停'}：${snap.title}`
      : '轻触任意一首即可切换。';
  }
}

/* ============================================================
   toast + sparkles
   ============================================================ */

function toast(message, ms = 1900) {
  if (!el.toast) return;
  el.toast.textContent = message;
  el.toast.classList.add('is-visible');
  window.clearTimeout(ui.toastTimer);
  ui.toastTimer = window.setTimeout(() => {
    el.toast.classList.remove('is-visible');
  }, ms);
}

function tapSparkle(x, y) {
  if (!ui.scene || !ui.sceneReady) return;
  try {
    // Reference-style 3D star-flare spark burst + a pulse wave through the tree.
    ui.scene.sparkAt(x, y);
  } catch (e) {
    /* sparkle in the scene is a bonus */
  }
}

/* ============================================================
   pointer interactions on the main canvas / photo cards
   ============================================================ */

function onMainPointerDown(e) {
  if (!ui.mainActive || ui.transitionActive || ui.showRunning || ui.modeBusy) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const target = e.target;
  if (!(target instanceof Element)) return;

  const card = target.closest('.photo-card');
  if (card && ui.ringShown) {
    ui.candidateCard = Number(card.dataset.index);
  } else {
    if (target.closest('button, input, textarea, select, a, .sheet, .modal, .finale, .main-head, .main-foot, .photo-hint')) {
      return;
    }
    ui.candidateCard = -1;
    if (!target.closest('#scene-canvas') && !target.closest('.photo-stage')) return;
  }

  ui.pointerActive = true;
  ui.pointerId = e.pointerId;
  ui.downX = e.clientX;
  ui.downY = e.clientY;
  ui.lastX = e.clientX;
  ui.lastY = e.clientY;
  ui.moved = false;
  ui.ringDragging = false;
  if (!ui.ringShown && ui.scene) ui.scene.setDragging(true);
  try {
    e.preventDefault();
  } catch (err) {
    /* ignore */
  }
}

function onWindowPointerMove(e) {
  if (!ui.pointerActive || e.pointerId !== ui.pointerId) return;
  const dx = e.clientX - ui.lastX;
  ui.lastX = e.clientX;
  ui.lastY = e.clientY;
  if (!ui.moved) {
    const dist = Math.hypot(e.clientX - ui.downX, e.clientY - ui.downY);
    if (dist > 7) ui.moved = true;
  }
  if (!ui.moved) return;
  if (ui.ringShown) {
    ui.ringDragging = true;
    ui.ringAngle += dx * 0.0075;
    updateOrbitCards();
  } else if (ui.scene && ui.sceneReady) {
    ui.scene.rotateBy(dx, e.pointerType);
  }
}

function onWindowPointerUp(e) {
  if (!ui.pointerActive || e.pointerId !== ui.pointerId) return;
  const wasMoved = ui.moved;
  const candidate = ui.candidateCard;
  ui.pointerActive = false;
  ui.pointerId = null;
  ui.moved = false;
  ui.candidateCard = -1;
  ui.ringDragging = false;
  if (ui.scene) ui.scene.setDragging(false);
  if (e.type === 'pointercancel') return;

  if (!wasMoved) {
    if (ui.ringShown && candidate >= 0) {
      openPhotoModal(candidate);
    } else if (ui.ringShown) {
      tapSparkle(e.clientX, e.clientY);
      audio.tap();
    } else {
      tapSparkle(e.clientX, e.clientY);
      audio.tap();
    }
  }
}

/* ============================================================
   global events
   ============================================================ */

function bindEvents() {
  // unlock / resume music on any gesture
  document.addEventListener(
    'pointerdown',
    () => {
      audio.unlock();
      audio.resumeIfNeeded();
    },
    { capture: true, passive: true }
  );

  // intro
  if (el.starBtn) el.starBtn.addEventListener('click', handleStarClick);

  // gate
  el.gateForm.addEventListener('submit', onGateSubmit);
  el.gateInput.addEventListener('input', () => {
    el.gateError.textContent = '';
    el.gateInput.classList.remove('is-wrong');
  });
  el.waxSeal.addEventListener('click', () => {
    el.waxSeal.classList.remove('is-nudge');
    void el.waxSeal.offsetWidth;
    el.waxSeal.classList.add('is-nudge');
    el.gateInput.focus();
    audio.click();
  });

  // letter / stories
  el.btnToStories.addEventListener('click', () => {
    audio.click();
    showScreen('stories');
    revealStories();
  });
  el.btnToMain.addEventListener('click', enterMain);

  // main buttons
  el.scatterBtn.addEventListener('click', () => {
    if (settings.displayMode === 'float' && ui.mainStage === 'idle') {
      setDisplayModePreference('tree');
      return;
    }
    if (ui.mainStage === 'scattered') startFireworksAgain();
    else startScatterSequence();
  });
  el.replayBtn.addEventListener('click', replayAll);
  el.finaleClose.addEventListener('click', () => {
    showFinale(false);
    audio.click();
  });
  el.musicBtn.addEventListener('click', () => openSheet('music'));
  el.settingsBtn.addEventListener('click', () => openSheet('settings'));

  // pointer interactions
  el.mainScreen.addEventListener('pointerdown', onMainPointerDown);
  window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
  window.addEventListener('pointerup', onWindowPointerUp, { passive: true });
  window.addEventListener('pointercancel', onWindowPointerUp, { passive: true });
  window.addEventListener('resize', () => {
    if (ui.ringShown) layoutPhotoRing();
  });

  // sheet / modal close buttons
  $$('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const which = btn.getAttribute('data-close');
      if (which === 'photo') closePhotoModal();
      else if (which === 'settings' || which === 'music') closeSheets();
    });
  });

  // settings
  el.modeSeg.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-mode]');
    if (!btn) return;
    if (ui.mainStage !== 'idle' || ui.showRunning) {
      toast('回到圣诞树后可以切换展示模式');
      return;
    }
    if (ui.modeBusy) return;
    const mode = btn.dataset.mode === 'float' ? 'float' : 'tree';
    if (mode === settings.displayMode) return;
    setDisplayModePreference(mode);
  });

  el.particleRange.addEventListener('input', () => {
    const min = Number(el.particleRange.min) || 3000;
    const max = Number(el.particleRange.max) || 20000;
    settings.particleCount = clampNum(Number(el.particleRange.value), min, max);
    el.particleOut.textContent = String(settings.particleCount);
    updateRangeFill(el.particleRange);
    if (ui.scene) ui.scene.applySettings({ ...settings });
  });
  el.giftRange.addEventListener('input', () => {
    settings.giftCount = clampNum(Number(el.giftRange.value), 0, 10);
    el.giftOut.textContent = String(settings.giftCount);
    updateRangeFill(el.giftRange);
    if (ui.scene) ui.scene.applySettings({ ...settings });
  });
  el.baubleRange.addEventListener('input', () => {
    settings.baubleCount = clampNum(Number(el.baubleRange.value), 0, 60);
    el.baubleOut.textContent = String(settings.baubleCount);
    updateRangeFill(el.baubleRange);
    if (ui.scene) ui.scene.applySettings({ ...settings });
  });
  el.settingsReset.addEventListener('click', resetSettings);
  if (el.fireworksShowBtn) el.fireworksShowBtn.addEventListener('click', startFireworksShow);
  if (el.showStop) el.showStop.addEventListener('click', () => cancelFireworksShow());

  // music sheet
  el.musicToggle.addEventListener('click', () => {
    audio.toggle();
    audio.click();
  });
  el.musicNext.addEventListener('click', () => {
    audio.next();
    audio.click();
  });
  audio.onChange(updateMusicUI);

  // photo modal
  el.photoPrev.addEventListener('click', () => {
    if (!ui.modalOpen) return;
    ui.modalIndex -= 1;
    updateModalContent();
    audio.click();
  });
  el.photoNext.addEventListener('click', () => {
    if (!ui.modalOpen) return;
    ui.modalIndex += 1;
    updateModalContent();
    audio.click();
  });

  // keyboard
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (ui.showRunning) {
        cancelFireworksShow();
      } else if (ui.modalOpen) {
        closePhotoModal();
      } else if (el.settingsSheet.classList.contains('is-open') || el.musicSheet.classList.contains('is-open')) {
        closeSheets();
      }
      return;
    }
    if (ui.modalOpen && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      ui.modalIndex += e.key === 'ArrowRight' ? 1 : -1;
      updateModalContent();
      audio.click();
    }
  });
}

function clampNum(v, lo, hi) {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

/* ============================================================
   boot
   ============================================================ */

function boot() {
  if (!DATA) {
    console.error('[gift] missing data');
    return;
  }
  setupStaticContent();
  bindEvents();
  updateMusicUI(audio.snapshot());
  initIntroScene();
  // Keep the first screen active in case the markup was changed.
  showScreen('intro');
}

boot();
