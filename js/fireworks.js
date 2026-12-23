/* 2D fireworks show drawn on a transparent overlay. Self-contained, original implementation. */

function hexToRgb(hex) {
  const h = (hex || '#ffffff').replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return {
    r: parseInt(n.slice(0, 2), 16),
    g: parseInt(n.slice(2, 4), 16),
    b: parseInt(n.slice(4, 6), 16),
  };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class Fireworks2D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1;
    this.w = 1;
    this.h = 1;
    this.running = false;
    this.raf = 0;
    this._resolve = null;
    this.particles = [];
    this.rings = [];
    this.flashes = [];
    this.bursts = [];
    this.nextBurst = 0;
    this.t = 0;
    this.last = 0;
    this.onBurst = null;
    this.finalT = 0;

    this._onResize = this.resize.bind(this);
    window.addEventListener('resize', this._onResize);
    this.resize();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.65);
    this.w = Math.max(1, window.innerWidth || 390);
    this.h = Math.max(1, window.innerHeight || 844);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    cancelAnimationFrame(this.raf);
    this._clear();
    const r = this._resolve;
    this._resolve = null;
    if (r) r(false);
  }

  play({ palette = ['#ffd98a', '#ff7c72', '#ffffff'], onBurst = null } = {}) {
    this.stop();
    this.resize();
    this.palette = palette.map(hexToRgb);
    this.onBurst = onBurst;
    this.particles = [];
    this.rings = [];
    this.flashes = [];
    this.nextBurst = 0;
    this.t = 0;
    this.last = performance.now();

    const w = this.w;
    const h = this.h;
    const spots = [
      [0.2, 0.34, 0.24],
      [0.8, 0.3, 0.28],
      [0.52, 0.16, 0.22],
      [0.34, 0.2, 0.26],
      [0.7, 0.46, 0.3],
      [0.14, 0.5, 0.22],
      [0.88, 0.5, 0.24],
      [0.5, 0.36, 0.3],
      [0.4, 0.56, 0.2],
      [0.64, 0.26, 0.2],
    ];
    const times = [260, 820, 1460, 2140, 2860, 3560, 4260, 5020, 5680, 6200];
    this.bursts = spots.map((s, i) => ({
      time: times[i],
      x: s[0] * w,
      y: s[1] * h,
      radius: s[2] * Math.min(w, h) * 1.35,
    }));
    this.finalT = times[times.length - 1] + 2500;

    this._clear();
    return new Promise((resolve) => {
      this._resolve = resolve;
      this.running = true;
      this.raf = requestAnimationFrame(this._frame.bind(this));
    });
  }

  _clear() {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  _spawnBurst(b) {
    const colors = this.palette;
    const main = colors[Math.floor(Math.random() * colors.length)];
    const second = colors[Math.floor(Math.random() * colors.length)];
    const count = 96 + Math.floor(Math.random() * 40);
    const spread = b.radius * 1.75;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = spread * (0.28 + Math.pow(Math.random(), 0.62) * 0.72);
      const c = Math.random() < 0.76 ? main : second;
      const life = 1.0 + Math.random() * 1.25;
      const size = 1.1 + Math.random() * 1.9;
      this.particles.push({
        x: b.x,
        y: b.y,
        px: b.x,
        py: b.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        maxLife: life,
        size,
        color: c,
        glitter: Math.random() < 0.18,
        wobble: Math.random() * Math.PI * 2,
      });
    }
    // a small cluster of very slow gold dust
    for (let i = 0; i < 26; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = spread * (0.08 + Math.random() * 0.28);
      const life = 1.7 + Math.random() * 1.1;
      const c = colors[Math.floor(Math.random() * colors.length)];
      this.particles.push({
        x: b.x,
        y: b.y,
        px: b.x,
        py: b.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        maxLife: life,
        size: 0.8 + Math.random() * 1.1,
        color: c,
        glitter: true,
        small: true,
        wobble: Math.random() * Math.PI * 2,
      });
    }
    this.rings.push({ x: b.x, y: b.y, r: b.radius * 0.1, maxR: b.radius * 1.05, life: 0.62, maxLife: 0.62 });
    this.flashes.push({ x: b.x, y: b.y, life: 0.35, maxLife: 0.35, r: b.radius * 0.9 });
    if (this.onBurst) {
      try {
        this.onBurst(b);
      } catch (e) {
        /* ignore */
      }
    }
  }

  _frame(now) {
    if (!this.running) return;
    const ctx = this.ctx;
    const dt = Math.min(0.04, (now - this.last) / 1000);
    this.last = now;
    this.t += dt * 1000;

    while (this.nextBurst < this.bursts.length && this.t >= this.bursts[this.nextBurst].time) {
      this._spawnBurst(this.bursts[this.nextBurst]);
      this.nextBurst++;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    // flashes
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.flashes.splice(i, 1);
        continue;
      }
      const a = f.life / f.maxLife;
      const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
      grad.addColorStop(0, `rgba(255, 246, 222, ${(0.5 * a).toFixed(3)})`);
      grad.addColorStop(0.35, `rgba(255, 220, 170, ${(0.16 * a).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 200, 140, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i];
      ring.life -= dt;
      if (ring.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const p = 1 - ring.life / ring.maxLife;
      const radius = ring.r + (ring.maxR - ring.r) * (1 - Math.pow(1 - p, 2.2));
      const a = (1 - p) * 0.4;
      ctx.strokeStyle = `rgba(255, 238, 204, ${a.toFixed(3)})`;
      ctx.lineWidth = 1.2 + (1 - p) * 1.4;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // particles
    const gravity = this.h * 0.055;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      const drag = Math.exp(-1.35 * dt);
      p.px = p.x;
      p.py = p.y;
      p.vx *= drag;
      p.vy = p.vy * drag + gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const a = clamp(p.life / p.maxLife, 0, 1);
      const fade = Math.min(1, a * 3.2);
      const c = p.color;
      const alpha = fade * (p.small ? 0.6 : 0.82);
      if (p.glitter) {
        const tw = 0.55 + 0.45 * Math.sin(p.wobble + p.life * 18);
        ctx.fillStyle = `rgba(${c.r},${c.g},${c.b},${(alpha * tw).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.6 + tw * 0.6), 0, Math.PI * 2);
        ctx.fill();
        if (p.size > 1.5) {
          ctx.strokeStyle = `rgba(${c.r},${c.g},${c.b},${(alpha * tw * 0.5).toFixed(3)})`;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(p.x - p.size * 3.2, p.y);
          ctx.lineTo(p.x + p.size * 3.2, p.y);
          ctx.moveTo(p.x, p.y - p.size * 3.2);
          ctx.lineTo(p.x, p.y + p.size * 3.2);
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = `rgba(${c.r},${c.g},${c.b},${(alpha * 0.72).toFixed(3)})`;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.fillStyle = `rgba(255, 248, 235, ${(alpha * 0.72).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.6, p.size * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.globalCompositeOperation = 'source-over';

    if (this.t >= this.finalT) {
      this.running = false;
      this._clear();
      const r = this._resolve;
      this._resolve = null;
      if (r) r(true);
      return;
    }
    this.raf = requestAnimationFrame(this._frame.bind(this));
  }

  destroy() {
    this.stop();
    window.removeEventListener('resize', this._onResize);
    if (this.ctx) this._clear();
  }
}
