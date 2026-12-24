/* A gentle 2D particle blessing used by the lightweight fireworks show. */

const TAU = Math.PI * 2;
const FONT_STACK = '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "SimSun", "STSong", serif';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function hexToRgb(hex) {
  let h = String(hex || '#ffffff').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return {
    r: parseInt(h.slice(0, 2), 16) || 255,
    g: parseInt(h.slice(2, 4), 16) || 255,
    b: parseInt(h.slice(4, 6), 16) || 255,
  };
}

function reducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {
    return false;
  }
}

export class ParticleBlessing {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.running = false;
    this.raf = 0;
    this.resolve = null;
    this.W = 1;
    this.H = 1;
    this.dpr = 1;
    this.startAt = 0;
    this.duration = 0;
    this.centerY = 0.46;
    this.particles = [];
    this.groups = [];
    this.reduced = false;
    this._tick = this._tick.bind(this);
    this._onResize = () => this.resize();
    if (this.ctx) window.addEventListener('resize', this._onResize);
    this.resize();
  }

  resize() {
    if (!this.ctx) return;
    this.W = Math.max(1, window.innerWidth || 390);
    this.H = Math.max(1, window.innerHeight || 844);
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.8);
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
  }

  _build(lines, palette, maxParticles) {
    const texts = (lines || []).map((l) => String(l || '')).filter((l) => l.length);
    const mainLines = texts.slice(0, 2);
    const signLine = texts[2] || '';
    this.particles = [];
    this.groups = [];
    if (!mainLines.length) return;

    const ink = document.createElement('canvas');
    ink.width = 1000;
    ink.height = 420;
    const c = ink.getContext('2d');

    let base = 96;
    for (let pass = 0; pass < 3; pass++) {
      c.font = `600 ${base}px ${FONT_STACK}`;
      let width = 0;
      for (const line of mainLines) width = Math.max(width, c.measureText(line).width);
      if (width <= 860 || base <= 40) break;
      base *= 860 / width;
    }
    const signSize = signLine ? Math.max(26, base * 0.68) : 0;
    const entries = mainLines.map((text) => ({ text, size: base, weight: 600 }));
    if (signLine) entries.push({ text: signLine, size: signSize, weight: 600, isSign: true });

    const gapMain = base * 0.3;
    const gapSign = base * 0.22;
    let total = 0;
    entries.forEach((entry, i) => {
      total += entry.size;
      if (i < entries.length - 1) total += signLine && i === entries.length - 2 ? gapSign : gapMain;
    });
    let cursor = 210 - total / 2;
    entries.forEach((entry, i) => {
      entry.y = cursor + entry.size / 2;
      cursor += entry.size;
      if (i < entries.length - 1) cursor += signLine && i === entries.length - 2 ? gapSign : gapMain;
    });

    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#ffffff';
    let signY = null;
    let signH = 0;
    for (const entry of entries) {
      c.font = `${entry.weight} ${entry.size}px ${FONT_STACK}`;
      c.fillText(entry.text, 500, entry.y);
      if (entry.isSign) {
        signY = entry.y;
        signH = entry.size;
      }
    }

    const pixels = c.getImageData(0, 0, 1000, 420).data;
    const target = Math.max(280, maxParticles);
    let step = 4;
    let points = [];
    for (let pass = 0; pass < 6; pass++) {
      points = [];
      for (let y = 0; y < 420; y += step) {
        for (let x = 0; x < 1000; x += step) {
          const alpha = pixels[(y * 1000 + x) * 4 + 3];
          if (alpha > 128) {
            points.push({
              x: x + (Math.random() - 0.5) * step * 0.8,
              y: y + (Math.random() - 0.5) * step * 0.8,
            });
          }
        }
      }
      if (points.length <= target) break;
      step += 1;
    }
    if (points.length > target) {
      const ratio = target / points.length;
      points = points.filter(() => Math.random() < ratio);
    }
    if (!points.length) return;

    const paletteColors = [hexToRgb('#fffdf4')];
    for (const color of palette || []) {
      const rgb = hexToRgb(color);
      if (!paletteColors.some((c0) => c0.r === rgb.r && c0.g === rgb.g && c0.b === rgb.b)) paletteColors.push(rgb);
    }
    const colorIndex = new Map();
    const groupFor = (rgb) => {
      const key = `${rgb.r},${rgb.g},${rgb.b}`;
      if (!colorIndex.has(key)) {
        colorIndex.set(key, this.groups.length);
        this.groups.push({
          r: rgb.r,
          g: rgb.g,
          b: rgb.b,
          phase: Math.random() * TAU,
          speed: 0.7 + Math.random() * 0.8,
          particles: [],
        });
      }
      return colorIndex.get(key);
    };
    const dotScale = clamp(this.W / 450, 0.95, 1.7);
    const reduce = reducedMotion();
    this.reduced = reduce;

    for (const point of points) {
      const pickWhite = Math.random() < 0.7;
      const rgb = pickWhite ? paletteColors[0] : paletteColors[1 + Math.floor(Math.random() * Math.max(1, paletteColors.length - 1))];
      const gi = groupFor(rgb);
      const angle = Math.random() * TAU;
      const startRadius = reduce ? 0 : 28 + Math.random() * 145;
      // The signer line uses slightly larger, sparklier starlight so the
      // "—— 鲁" remains legible at the bottom of the blessing.
      const signBoost = signY != null && Math.abs(point.y - signY) <= signH * 0.68;
      const particle = {
        x: point.x,
        y: point.y,
        ox: Math.cos(angle) * startRadius,
        oy: Math.sin(angle) * startRadius * 0.72,
        delay: reduce ? 0 : Math.random() * 0.38,
        fly: 0.72 + Math.random() * 0.45,
        size: (1.2 + Math.random() * 1.25) * dotScale * (signBoost ? 1.55 : 1),
        gi,
        phase: Math.random() * TAU,
        twinkle: 2.2 + Math.random() * 3.1,
        sparkle: Math.random() < (signBoost ? 0.16 : 0.09),
        sx: 0,
        sy: 0,
        sk: 0,
      };
      this.particles.push(particle);
      this.groups[gi].particles.push(particle);
    }
  }

  play({ lines, palette = ['#fff4d6', '#ffd98a'], duration = 5400, maxParticles = 650, centerY = 0.46 } = {}) {
    if (!this.ctx) return Promise.resolve(false);
    this.stop(false);
    this.resize();
    this.duration = Math.max(1800, duration);
    this.centerY = centerY;
    this.startAt = performance.now();
    this._build(lines, palette, maxParticles);
    this.canvas.classList.add('is-visible');
    return new Promise((resolve) => {
      this.resolve = resolve;
      this.running = true;
      this.raf = requestAnimationFrame(this._tick);
    });
  }

  _tick(now) {
    if (!this.running) return;
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    const t = (now - this.startAt) / 1000;
    const total = this.duration / 1000;
    if (t >= total) {
      this._finish(true);
      return;
    }
    this.raf = requestAnimationFrame(this._tick);

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const fadeIn = clamp(t / 0.5, 0, 1);
    const fadeOut = clamp((total - t) / 1.15, 0, 1);
    const globalAlpha = Math.min(fadeIn, fadeOut);
    const visible = globalAlpha > 0.002;
    if (visible) {
      const displayScale = Math.min(W * 0.92, 1180) / 1000;
      const cx = W / 2;
      const cy = H * this.centerY;
      // A deep, soft dark pool keeps the particle writing legible over the
      // much brighter HDR reference tree.
      const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W * 0.6, H * 0.34));
      halo.addColorStop(0, `rgba(3, 6, 16, ${(0.92 * globalAlpha).toFixed(3)})`);
      halo.addColorStop(0.5, `rgba(3, 6, 16, ${(0.74 * globalAlpha).toFixed(3)})`);
      halo.addColorStop(0.82, `rgba(3, 6, 16, ${(0.36 * globalAlpha).toFixed(3)})`);
      halo.addColorStop(1, 'rgba(3, 6, 16, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, W, H);

      ctx.globalCompositeOperation = 'lighter';
      for (const p of this.particles) {
        const rawK = this.reduced ? 1 : clamp((t - 0.12 - p.delay) / p.fly, 0, 1);
        const ease = 1 - Math.pow(1 - rawK, 3);
        const tx = cx + (p.x - 500) * displayScale;
        const ty = cy + (p.y - 210) * displayScale;
        p.sx = tx + p.ox * displayScale * (1 - ease);
        p.sy = ty + p.oy * displayScale * (1 - ease);
        p.sk = rawK;
      }

      for (const group of this.groups) {
        const alpha = globalAlpha * (0.86 + 0.14 * Math.sin(t * group.speed * 2.4 + group.phase));
        let any = false;
        ctx.beginPath();
        for (const p of group.particles) {
          if (p.sk <= 0.001) continue;
          const tw = 0.8 + 0.2 * Math.sin(t * p.twinkle + p.phase);
          const size = p.size * (0.68 + 0.4 * p.sk) * tw;
          if (size <= 0.1) continue;
          any = true;
          ctx.moveTo(p.sx + size, p.sy);
          ctx.arc(p.sx, p.sy, size, 0, TAU);
        }
        if (!any) continue;
        ctx.fillStyle = `rgba(${group.r}, ${group.g}, ${group.b}, ${alpha.toFixed(3)})`;
        ctx.fill();
        ctx.fillStyle = `rgba(${group.r}, ${group.g}, ${group.b}, ${(alpha * 0.16).toFixed(3)})`;
        // A wider, weaker second pass gives the writing a soft starlight bloom.
        ctx.beginPath();
        for (const p of group.particles) {
          if (p.sk <= 0.001) continue;
          const tw = 0.8 + 0.2 * Math.sin(t * p.twinkle + p.phase);
          const size = p.size * (0.68 + 0.4 * p.sk) * tw * 2.35;
          if (size <= 0.1) continue;
          ctx.moveTo(p.sx + size, p.sy);
          ctx.arc(p.sx, p.sy, size, 0, TAU);
        }
        ctx.fill();
      }

      // A handful of four-point glints make the writing feel like settled starlight.
      for (const p of this.particles) {
        if (!p.sparkle || p.sk <= 0.001) continue;
        const tw = 0.5 + 0.5 * Math.sin(t * p.twinkle * 1.4 + p.phase);
        if (tw < 0.25) continue;
        const group = this.groups[p.gi];
        const s = p.size * (2.3 + 2.2 * p.sk) * (0.5 + 0.5 * tw);
        ctx.strokeStyle = `rgba(255, 252, 240, ${(globalAlpha * tw * 0.72).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.7, p.size * 0.52);
        ctx.beginPath();
        ctx.moveTo(p.sx - s, p.sy);
        ctx.lineTo(p.sx + s, p.sy);
        ctx.moveTo(p.sx, p.sy - s * 0.76);
        ctx.lineTo(p.sx, p.sy + s * 0.76);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  _finish(result) {
    if (!this.running) return;
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.ctx) {
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
    this.canvas.classList.remove('is-visible');
    const resolve = this.resolve;
    this.resolve = null;
    if (resolve) resolve(result);
  }

  stop(result = false) {
    if (!this.running) return;
    this._finish(result);
  }
}
