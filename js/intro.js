/* Opening scene: a hand-drawn winter fir in blue twilight, with one golden star to touch.
   Original procedural illustration written for this gift; no external assets. */

const TAU = Math.PI * 2;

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

function rgba(hex, alpha) {
  const h = hex.replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha))})`;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function initIntro({ canvas, starButton, onStar }) {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;

  let W = 0;
  let H = 0;
  let DPR = 1;
  let S = 1;
  let OX = 0;
  let OY = 0;
  let cx = 215;
  let starY = 158;
  let baseY = 704;
  let halfBase = 178;
  let Ht = 500;
  let wide = false;
  let bgCanvas = null;
  let treeCanvas = null;
  let treeDx = 0;
  let treeDy = 0;
  let treeDw = 0;
  let treeDh = 0;
  let treeW = 0;
  let treeH = 0;
  let glints = [];
  let snow = [];
  let twinkleStars = [];
  let crystalFlakes = [];
  let meteors = [];
  let nextMeteorAt = 2.4;
  let elapsed = 0;
  let raf = 0;
  let running = false;
  let startTime = 0;
  let resizeTimer = 0;
  let starPx = { x: 0, y: 0 };
  let reduceMotion = false;

  try {
    reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {
    reduceMotion = false;
  }

  function layout() {
    W = Math.max(1, window.innerWidth || canvas.clientWidth || 390);
    H = Math.max(1, window.innerHeight || canvas.clientHeight || 844);
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);

    wide = W / H > 0.95;
    const SW = wide ? 980 : 430;
    const SH = wide ? 700 : 860;
    S = Math.min(W / SW, H / SH);
    OX = (W - SW * S) / 2;
    OY = (H - SH * S) / 2;
    cx = SW * 0.5;
    starY = wide ? 92 : 158;
    baseY = wide ? 600 : 704;
    halfBase = wide ? 208 : 178;
    Ht = baseY - starY;
  }

  function buildBackground() {
    bgCanvas = document.createElement('canvas');
    bgCanvas.width = canvas.width;
    bgCanvas.height = canvas.height;
    const b = bgCanvas.getContext('2d');
    b.setTransform(DPR, 0, 0, DPR, 0, 0);

    const sky = b.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#02050e');
    sky.addColorStop(0.38, '#051026');
    sky.addColorStop(0.72, '#0a1a36');
    sky.addColorStop(1, '#071121');
    b.fillStyle = sky;
    b.fillRect(0, 0, W, H);

    const treeScreenX = OX + cx * S;
    const treeScreenBase = OY + baseY * S;

    // soft blue bloom behind the tree
    b.save();
    b.translate(treeScreenX, treeScreenBase - 120 * S);
    b.scale(1.45, 0.95);
    const bloom = b.createRadialGradient(0, 0, 0, 0, 0, Math.max(W, H) * 0.58);
    bloom.addColorStop(0, 'rgba(92, 130, 188, 0.34)');
    bloom.addColorStop(0.34, 'rgba(54, 86, 140, 0.2)');
    bloom.addColorStop(0.72, 'rgba(18, 36, 72, 0.1)');
    bloom.addColorStop(1, 'rgba(4, 10, 24, 0)');
    b.fillStyle = bloom;
    b.beginPath();
    b.arc(0, 0, Math.max(W, H) * 0.58, 0, TAU);
    b.fill();
    b.restore();

    // stars
    const rnd = mulberry32(78123);
    for (let i = 0; i < 460; i++) {
      const x = rnd() * W;
      const y = rnd() * H * 0.82;
      const d = rnd();
      const r = 0.35 + d * 1.25;
      const a = (0.12 + rnd() * 0.55) * (0.45 + d * 0.55);
      b.fillStyle = `rgba(214, 230, 255, ${a.toFixed(3)})`;
      b.beginPath();
      b.arc(x, y, r, 0, TAU);
      b.fill();
    }
    for (let i = 0; i < 22; i++) {
      const x = rnd() * W;
      const y = rnd() * H * 0.66;
      const rad = (0.9 + rnd() * 2.4) * Math.max(0.7, S);
      const gr = b.createRadialGradient(x, y, 0, x, y, rad * 4.2);
      gr.addColorStop(0, 'rgba(224, 238, 255, 0.7)');
      gr.addColorStop(0.3, 'rgba(180, 210, 255, 0.22)');
      gr.addColorStop(1, 'rgba(160, 200, 255, 0)');
      b.fillStyle = gr;
      b.beginPath();
      b.arc(x, y, rad * 4.2, 0, TAU);
      b.fill();
    }

    // distant dark firs, left and right
    const drawFarFir = (x, base, height, w, alpha) => {
      b.save();
      b.fillStyle = `rgba(4, 10, 22, ${alpha})`;
      for (let i = 0; i < 5; i++) {
        const u = i / 5;
        const yy = base - height * (0.22 + u * 0.78);
        const ww = w * (1 - u * 0.74);
        b.beginPath();
        b.moveTo(x, base - height * (1 - u * 0.82));
        b.lineTo(x - ww, yy + height * 0.1);
        b.lineTo(x + ww, yy + height * 0.1);
        b.closePath();
        b.fill();
      }
      b.restore();
    };
    drawFarFir(W * 0.08, OY + baseY * S + 12 * S, 165 * S, 70 * S, 0.55);
    drawFarFir(W * 0.955, OY + baseY * S + 22 * S, 130 * S, 58 * S, 0.42);
    drawFarFir(W * 0.19, OY + baseY * S + 38 * S, 98 * S, 42 * S, 0.33);
    drawFarFir(W * 0.86, OY + baseY * S + 44 * S, 82 * S, 36 * S, 0.28);

    // snowy hill
    const groundY = treeScreenBase + 8 * S;
    const hill = b.createLinearGradient(0, groundY - 30 * S, 0, H);
    hill.addColorStop(0, 'rgba(36, 56, 88, 0.95)');
    hill.addColorStop(0.3, 'rgba(18, 31, 56, 0.96)');
    hill.addColorStop(1, 'rgba(5, 10, 22, 1)');
    b.beginPath();
    b.moveTo(0, H);
    b.lineTo(0, groundY + 28 * S);
    b.bezierCurveTo(W * 0.2, groundY + 4 * S, W * 0.34, groundY - 4 * S, W * 0.5, groundY + 2 * S);
    b.bezierCurveTo(W * 0.68, groundY + 8 * S, W * 0.8, groundY + 16 * S, W, groundY + 10 * S);
    b.lineTo(W, H);
    b.closePath();
    b.fillStyle = hill;
    b.fill();

    // moonlit snow patch under the tree
    b.save();
    b.translate(treeScreenX, treeScreenBase + 20 * S);
    b.scale(1.8, 0.3);
    const pool = b.createRadialGradient(0, 0, 0, 0, 0, 190 * S);
    pool.addColorStop(0, 'rgba(150, 181, 225, 0.35)');
    pool.addColorStop(0.45, 'rgba(92, 124, 173, 0.18)');
    pool.addColorStop(1, 'rgba(50, 76, 120, 0)');
    b.fillStyle = pool;
    b.beginPath();
    b.arc(0, 0, 190 * S, 0, TAU);
    b.fill();
    b.restore();

    // snow speckles on the hill
    const rnd2 = mulberry32(9917);
    for (let i = 0; i < 1500; i++) {
      const x = rnd2() * W;
      const y = groundY + 12 * S + Math.abs(rnd2() + rnd2() - 1) * (H - groundY) * 0.46;
      const rr = (0.35 + rnd2() * 1.1) * Math.max(0.6, S);
      const a = 0.05 + rnd2() * 0.25;
      b.fillStyle = `rgba(206, 224, 250, ${a.toFixed(3)})`;
      b.beginPath();
      b.ellipse(x, y, rr * 1.7, rr * 0.8, 0, 0, TAU);
      b.fill();
    }
  }

  function buildTreeArt() {
    treeW = halfBase * 2 + 70;
    treeH = Ht + 58;
    treeCanvas = document.createElement('canvas');
    const pxScale = S * DPR;
    treeCanvas.width = Math.max(1, Math.ceil(treeW * pxScale));
    treeCanvas.height = Math.max(1, Math.ceil(treeH * pxScale));
    const g = treeCanvas.getContext('2d');
    g.setTransform(pxScale, 0, 0, pxScale, 0, 0);
    g.translate(halfBase + 35, 0);

    const rnd = mulberry32(20261225);
    const gauss = () => rnd() + rnd() + rnd() - 1.5;
    const yTop = 30;
    const yBase = Ht;
    const colors = ['#f4f9ff', '#d7e6fa', '#b7cee9', '#93b3d9', '#e4edfb', '#fff5e8', '#aac5e4'];
    const halfAt = (u) => 9 + (halfBase - 9) * Math.pow(clamp(u, 0, 1), 0.93);

    glints = [];

    // dark soft body behind the needles
    g.save();
    g.beginPath();
    g.moveTo(0, yTop - 12);
    g.lineTo(-halfBase * 0.94, yBase - 8);
    g.quadraticCurveTo(0, yBase + 13, halfBase * 0.94, yBase - 8);
    g.closePath();
    g.clip();
    const body = g.createLinearGradient(0, yTop, 0, yBase);
    body.addColorStop(0, 'rgba(36, 60, 104, 0.06)');
    body.addColorStop(0.45, 'rgba(17, 36, 76, 0.3)');
    body.addColorStop(0.85, 'rgba(5, 13, 32, 0.62)');
    body.addColorStop(1, 'rgba(3, 8, 20, 0.5)');
    g.fillStyle = body;
    g.fillRect(-halfBase - 20, yTop - 20, halfBase * 2 + 40, yBase - yTop + 60);
    g.restore();

    // branches & needles
    const arms = [];
    const tiers = 26;
    for (let tier = 0; tier < tiers; tier++) {
      const u = (tier + 0.4) / tiers;
      const yc = yTop + 12 + u * (Ht - yTop - 32);
      const half = halfAt(u);
      const count = 12 + Math.floor(u * 7);
      for (let j = 0; j < count; j++) {
        const a = (j / count) * TAU + tier * 2.399 + (rnd() - 0.5) * 0.32;
        const rad = half * (0.7 + rnd() * 0.38);
        const z = Math.sin(a) * rad;
        arms.push({
          x: Math.cos(a) * rad,
          y: yc + z * 0.15,
          z,
          drop: 14 + rnd() * 16 + u * 22,
          a,
          u,
          shade: 0.56 + 0.44 * (Math.sin(a) * 0.5 + 0.5),
        });
      }
    }
    arms.sort((p, q) => p.z - q.z);

    for (const arm of arms) {
      const back = arm.z < 0;
      const shade = arm.shade;
      const count = Math.ceil(11 + arm.u * 8 + rnd() * 5);

      // branch spine
      g.strokeStyle = rgba('#9ab6dd', (0.1 + shade * 0.17) * (back ? 0.7 : 1));
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(arm.x * 0.14, arm.y + arm.drop * 0.02);
      g.quadraticCurveTo(arm.x * 0.6, arm.y + arm.drop * 0.42, arm.x, arm.y + arm.drop);
      g.stroke();

      for (let k = 0; k < count; k++) {
        const f = 0.12 + rnd() * 0.9;
        const len = (4.6 + rnd() * 6.4) * (1.14 - 0.34 * f);
        const s = rnd() < 0.5 ? -1 : 1;
        const px = arm.x * f + gauss() * 2.3;
        const py = arm.y + arm.drop * Math.pow(f, 0.84) - 3.5 * f + gauss() * 2.2;
        const dx = Math.cos(arm.a) * len * (0.2 + rnd() * 0.55) + s * len * 0.55;
        const dy = -len * (0.45 + rnd() * 0.72);
        const col = colors[Math.floor(rnd() * colors.length)];
        const alpha = (0.3 + shade * 0.54) * (0.6 + rnd() * 0.4) * (back ? 0.7 : 1);

        g.strokeStyle = rgba(col, alpha);
        g.lineWidth = 0.55 + rnd() * 0.55;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + dx, py + dy);
        g.stroke();

        if (rnd() < 0.38) {
          g.fillStyle = rgba(col, alpha * 0.85);
          g.beginPath();
          g.arc(px + dx, py + dy, 0.5 + rnd() * 0.62, 0, TAU);
          g.fill();
        }
        // occasional frost on the branch tips
        if (!back && rnd() < 0.07) {
          g.strokeStyle = `rgba(255, 252, 242, ${(0.32 + rnd() * 0.4).toFixed(3)})`;
          g.lineWidth = 0.75;
          g.beginPath();
          g.moveTo(px + dx * 0.8, py + dy * 0.8);
          g.lineTo(px + dx * 1.02, py + dy * 1.02);
          g.stroke();
        }
        if (!back && rnd() < 0.012) {
          glints.push({
            x: px + dx,
            y: py + dy,
            r: 1.2 + rnd() * 2.2,
            phase: rnd() * TAU,
            speed: 0.6 + rnd() * 1.3,
          });
        }
      }
    }

    // trunk
    const trunk = g.createLinearGradient(-10, yBase - 24, 10, yBase + 10);
    trunk.addColorStop(0, '#1b263e');
    trunk.addColorStop(0.45, '#0e172a');
    trunk.addColorStop(1, '#050a15');
    g.fillStyle = trunk;
    g.beginPath();
    g.moveTo(-9, yBase - 40);
    g.lineTo(9, yBase - 40);
    g.lineTo(12, yBase + 12);
    g.lineTo(-12, yBase + 12);
    g.closePath();
    g.fill();

    // light ribbons (two strands spiralling around the fir)
    const bulbPoints = [];
    g.save();
    g.globalCompositeOperation = 'lighter';
    const strands = [
      { turns: 3.7, phase: -0.6, color: '#a9dcff', core: '#f3fdff' },
      { turns: 4.5, phase: 1.9, color: '#ffd58a', core: '#fff7da' },
    ];
    for (let sIdx = 0; sIdx < strands.length; sIdx++) {
      const st = strands[sIdx];
      const pts = [];
      const N = 520;
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        const a = u * TAU * st.turns + st.phase;
        const rad = (10 + (halfBase - 10) * Math.pow(u, 0.93)) * (sIdx ? 0.97 : 1);
        const z = rad * Math.sin(a);
        const x = Math.cos(a) * rad;
        const y = yTop + 8 + u * (Ht - yTop - 26) + z * 0.15;
        pts.push({ x, y, u });
      }
      const drawStrand = (width, alpha) => {
        g.lineWidth = width;
        g.strokeStyle = rgba(st.color, alpha);
        g.beginPath();
        for (let i = 0; i < pts.length; i++) {
          if (i === 0) g.moveTo(pts[i].x, pts[i].y);
          else g.lineTo(pts[i].x, pts[i].y);
        }
        g.stroke();
      };
      drawStrand(10, 0.035);
      drawStrand(4.2, 0.11);
      drawStrand(1.25, 0.62);
      g.strokeStyle = rgba(st.core, 0.62);
      g.lineWidth = 0.55;
      g.beginPath();
      for (let i = 0; i < pts.length; i++) {
        if (i === 0) g.moveTo(pts[i].x, pts[i].y);
        else g.lineTo(pts[i].x, pts[i].y);
      }
      g.stroke();

      for (let i = 8; i < pts.length; i += 13) {
        const p = pts[i];
        const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, 5.2);
        gr.addColorStop(0, rgba(st.core, 0.85));
        gr.addColorStop(0.3, rgba(st.color, 0.34));
        gr.addColorStop(1, rgba(st.color, 0));
        g.fillStyle = gr;
        g.beginPath();
        g.arc(p.x, p.y, 5.2, 0, TAU);
        g.fill();
      }
      for (let i = 6; i < pts.length; i += 19) {
        const p = pts[i];
        bulbPoints.push({
          x: p.x,
          y: p.y,
          phase: rnd() * TAU,
          speed: 0.9 + rnd() * 1.4,
          color: st.core,
          size: 1.0 + rnd() * 1.4,
        });
      }
      for (let i = 0; i < 10; i++) {
        const p = pts[Math.floor(rnd() * pts.length)];
        glints.push({ x: p.x + (rnd() - 0.5) * 4, y: p.y + (rnd() - 0.5) * 4, r: 1.2 + rnd() * 1.8, phase: rnd() * TAU, speed: 0.7 + rnd() * 1.2 });
      }
    }
    g.restore();

    // ornaments
    const tones = {
      gold: ['#fff6d8', '#ffd88e', '#b88340', '#5a4228'],
      ice: ['#ffffff', '#d6ecff', '#7d9fc8', '#2f4668'],
      pearl: ['#fff9ef', '#eedcc4', '#a89a88', '#625346'],
      rose: ['#ffe8ef', '#ff9fba', '#b65473', '#5f2638'],
      violet: ['#f5e6ff', '#c6a1ef', '#7d5bb0', '#38234f'],
    };
    const toneNames = ['gold', 'gold', 'ice', 'ice', 'pearl', 'rose', 'violet'];
    const balls = [];
    for (let i = 0; i < 58; i++) {
      const u = 0.12 + Math.pow(rnd(), 0.82) * 0.84;
      const a = rnd() * TAU;
      const half = halfAt(u);
      const rad = half * (0.8 + rnd() * 0.17);
      const z = Math.sin(a) * rad;
      const x = Math.cos(a) * rad;
      const y = yTop + 8 + u * (Ht - yTop - 26) + z * 0.15 + 1.5;
      balls.push({
        x,
        y,
        z,
        r: (2.7 + rnd() * 3.6) * (0.72 + u * 0.5),
        tone: tones[toneNames[Math.floor(rnd() * toneNames.length)]],
      });
    }
    balls.sort((p, q) => p.z - q.z);
    for (const ball of balls) {
      const { x, y, r } = ball;
      const p = ball.tone;
      g.strokeStyle = 'rgba(180, 198, 226, 0.42)';
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(x, y - r * 2.05);
      g.lineTo(x, y - r);
      g.stroke();
      g.fillStyle = 'rgba(200, 182, 145, 0.85)';
      g.fillRect(x - r * 0.24, y - r - 1.8, r * 0.48, 1.8);

      const grad = g.createRadialGradient(x - r * 0.4, y - r * 0.44, r * 0.08, x + r * 0.12, y + r * 0.16, r * 1.15);
      grad.addColorStop(0, p[0]);
      grad.addColorStop(0.28, p[1]);
      grad.addColorStop(0.75, p[2]);
      grad.addColorStop(0.94, p[3]);
      grad.addColorStop(1, p[2]);
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(255, 255, 255, 0.86)';
      g.beginPath();
      g.ellipse(x - r * 0.32, y - r * 0.46, r * 0.22, r * 0.12, -0.5, 0, TAU);
      g.fill();
      if (ball.z > 0 && rnd() < 0.3) {
        glints.push({ x: x - r * 0.3, y: y - r * 0.4, r: r * 0.7, phase: rnd() * TAU, speed: 0.8 + rnd() * 1.2 });
      }
    }

    // gift boxes at the foot of the tree
    const scaleGift = halfBase / 178;
    const giftPalette = {
      navy: ['#2a446b', '#162b47', '#58769b', '#dac99e'],
      white: ['#d4d9de', '#8e98a8', '#f0f1f4', '#b99d6c'],
      pale: ['#6e8ba9', '#496480', '#aec1d0', '#e6d9b3'],
      wine: ['#6d3348', '#44202f', '#a25b6e', '#e3c591'],
    };
    const gifts = [
      [-176, 16, 34, 40, 'navy'],
      [-140, 30, 24, 29, 'white'],
      [-100, 14, 40, 44, 'pale'],
      [-58, 32, 34, 29, 'navy'],
      [-12, 12, 45, 35, 'white'],
      [34, 32, 30, 27, 'pale'],
      [72, 10, 40, 40, 'wine'],
      [112, 28, 28, 28, 'white'],
      [148, 14, 36, 34, 'pale'],
      [176, 30, 24, 24, 'navy'],
    ];
    function drawGift(x, y, w, h, mat) {
      const k = w * 0.45;
      const pal = giftPalette[mat];
      const gy = yBase + y * scaleGift;
      const gx = x * scaleGift;
      // shadow
      g.save();
      g.globalAlpha = 0.36;
      g.fillStyle = '#020611';
      g.beginPath();
      g.ellipse(gx + w * 0.45 * scaleGift, gy + 3 * scaleGift, w * 0.64 * scaleGift, h * 0.13 * scaleGift, 0, 0, TAU);
      g.fill();
      g.restore();

      // front
      g.fillStyle = pal[0];
      g.beginPath();
      g.moveTo(gx, gy - h);
      g.lineTo(gx + w, gy - h + 2);
      g.lineTo(gx + w, gy);
      g.lineTo(gx, gy - 2);
      g.closePath();
      g.fill();
      // side
      g.fillStyle = pal[1];
      g.beginPath();
      g.moveTo(gx + w, gy - h + 2);
      g.lineTo(gx + w + k, gy - h - k * 0.4);
      g.lineTo(gx + w + k, gy - k * 0.4);
      g.lineTo(gx + w, gy);
      g.closePath();
      g.fill();
      // top
      g.fillStyle = pal[2];
      g.beginPath();
      g.moveTo(gx, gy - h);
      g.lineTo(gx + k, gy - h - k * 0.44);
      g.lineTo(gx + w + k, gy - h - k * 0.44 + 2);
      g.lineTo(gx + w, gy - h + 2);
      g.closePath();
      g.fill();

      // ribbon
      g.strokeStyle = pal[3];
      g.lineWidth = Math.max(1.4, w * 0.085);
      g.beginPath();
      g.moveTo(gx + w * 0.38, gy - h);
      g.lineTo(gx + w * 0.38, gy);
      g.stroke();
      g.globalAlpha = 0.8;
      g.beginPath();
      g.moveTo(gx + w * 0.38, gy - h);
      g.lineTo(gx + w * 0.38 + k, gy - h - k * 0.44 + 1);
      g.stroke();
      g.globalAlpha = 1;

      // bow
      const bx = gx + w * 0.38;
      const by = gy - h - 1;
      g.strokeStyle = pal[3];
      g.lineWidth = Math.max(1.2, w * 0.07);
      g.beginPath();
      g.moveTo(bx, by);
      g.bezierCurveTo(bx - 12, by - 10, bx - 14, by - 1, bx, by);
      g.moveTo(bx, by);
      g.bezierCurveTo(bx + 12, by - 10, bx + 14, by - 1, bx, by);
      g.stroke();
    }
    for (const gd of gifts) drawGift(gd[0], gd[1], gd[2], gd[3], gd[4]);

    // add a few lights on the gifts for life
    glints.push({ x: -104 * scaleGift, y: yBase + 3 * scaleGift, r: 2.2, phase: rnd() * TAU, speed: 1.1 });
    glints.push({ x: 72 * scaleGift, y: yBase + 1 * scaleGift, r: 2.0, phase: rnd() * TAU, speed: 0.9 });

    // store positions for drawing: tree art is drawn with local origin at (center, starY)
    treeDx = OX + (cx - halfBase - 35) * S;
    treeDy = OY + starY * S;
    treeDw = treeW * S;
    treeDh = treeH * S;

    // bulbs get drawn in the live layer as twinkles
    for (const b of bulbPoints) glints.push({ x: b.x, y: b.y, r: b.size, phase: b.phase, speed: b.speed, bulb: true });
  }

  function buildSnow() {
    snow = [];
    const rnd = mulberry32(5521);
    const count = reduceMotion ? 38 : 128;
    for (let i = 0; i < count; i++) {
      snow.push({
        x: rnd(),
        y: rnd(),
        d: rnd(),
        p: rnd() * TAU,
        sp: 0.6 + rnd() * 0.9,
      });
    }
  }

  function buildSkyFx() {
    const rnd = mulberry32(481516);
    const starCount = reduceMotion ? 60 : W < 480 ? 96 : 142;
    twinkleStars = [];
    for (let i = 0; i < starCount; i++) {
      const bright = rnd() < 0.15;
      twinkleStars.push({
        x: (0.012 + rnd() * 0.976) * W,
        y: (0.012 + Math.pow(rnd(), 1.18) * 0.8) * H,
        r: (0.52 + rnd() * 1.15) * (bright ? 1.95 : 1) * Math.max(0.78, S),
        p: rnd() * TAU,
        sp: 0.42 + rnd() * 1.65,
        bright,
        warm: rnd() < 0.3,
        a: 0.2 + rnd() * 0.52,
      });
    }

    crystalFlakes = [];
    const crystalCount = reduceMotion ? 5 : 9;
    for (let i = 0; i < crystalCount; i++) {
      crystalFlakes.push({
        x: rnd(),
        y: rnd(),
        d: rnd(),
        p: rnd() * TAU,
        sp: 0.42 + rnd() * 0.62,
        r: (6 + rnd() * 11) * Math.max(0.74, S),
        rot: rnd() * TAU,
        spin: (rnd() - 0.5) * 0.16,
        alpha: 0.07 + rnd() * 0.11,
      });
    }

    meteors = [];
    nextMeteorAt = elapsed + (reduceMotion ? 1e9 : 1.9 + rnd() * 2.4);
  }

  function build() {
    layout();
    buildBackground();
    buildTreeArt();
    buildSnow();
    buildSkyFx();
    starPx.x = OX + cx * S;
    starPx.y = OY + starY * S;
    if (starButton) {
      starButton.style.left = `${starPx.x}px`;
      starButton.style.top = `${starPx.y}px`;
    }
  }

  function withA(hex, a) {
    return rgba(hex, a);
  }

  function drawStar(t) {
    const sx = starPx.x;
    const sy = starPx.y;
    const pulse = 1 + Math.sin(t * 2.25) * 0.055 + Math.sin(t * 0.7) * 0.025;
    const r = (wide ? 23 : 20) * S * pulse;
    const ctx2 = ctx;
    ctx2.save();
    ctx2.setTransform(DPR, 0, 0, DPR, 0, 0);

    // small motes of light orbiting the star
    ctx2.save();
    ctx2.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const a = t * 0.28 + i * (TAU / 6);
      const orbit = (34 + 6 * Math.sin(t * 1.25 + i * 1.7)) * S;
      const mx = sx + Math.cos(a) * orbit;
      const my = sy + Math.sin(a) * orbit * 0.62;
      const mr = (2.2 + 1.2 * Math.sin(t * 1.8 + i)) * Math.max(0.7, S);
      const mg = ctx2.createRadialGradient(mx, my, 0, mx, my, mr * 3.4);
      mg.addColorStop(0, 'rgba(255, 249, 228, 0.82)');
      mg.addColorStop(0.32, 'rgba(255, 222, 158, 0.34)');
      mg.addColorStop(1, 'rgba(255, 214, 140, 0)');
      ctx2.fillStyle = mg;
      ctx2.beginPath();
      ctx2.arc(mx, my, mr * 3.4, 0, TAU);
      ctx2.fill();
    }
    ctx2.restore();

    // soft halo
    const halo = ctx2.createRadialGradient(sx, sy, 0, sx, sy, 112 * S * pulse);
    halo.addColorStop(0, 'rgba(255, 247, 221, 0.92)');
    halo.addColorStop(0.14, 'rgba(255, 229, 168, 0.62)');
    halo.addColorStop(0.42, 'rgba(238, 186, 102, 0.2)');
    halo.addColorStop(1, 'rgba(230, 176, 90, 0)');
    ctx2.fillStyle = halo;
    ctx2.beginPath();
    ctx2.arc(sx, sy, 112 * S * pulse, 0, TAU);
    ctx2.fill();

    // star rays
    ctx2.save();
    ctx2.translate(sx, sy);
    ctx2.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 12; i++) {
      const a = i * (TAU / 12) + t * 0.045;
      const long = i % 3 === 0;
      const len = (long ? 44 : 24) * S * (0.85 + 0.15 * Math.sin(t * 1.7 + i));
      const ray = ctx2.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
      ray.addColorStop(0, 'rgba(255, 244, 214, 0.66)');
      ray.addColorStop(1, 'rgba(255, 226, 166, 0)');
      ctx2.strokeStyle = ray;
      ctx2.lineWidth = long ? 1.4 : 0.85;
      ctx2.beginPath();
      ctx2.moveTo(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42);
      ctx2.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx2.stroke();
    }
    ctx2.restore();

    // five-point star
    const points = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * (Math.PI / 5);
      const rr = i % 2 === 1 ? r * 0.46 : r;
      points.push([sx + Math.cos(a) * rr, sy + Math.sin(a) * rr]);
    }
    const fill = ctx2.createLinearGradient(sx - r, sy - r, sx + r, sy + r);
    fill.addColorStop(0, '#fffbe8');
    fill.addColorStop(0.45, '#ffe7a9');
    fill.addColorStop(1, '#e8aa55');
    ctx2.fillStyle = fill;
    ctx2.strokeStyle = 'rgba(255, 247, 219, 0.7)';
    ctx2.lineWidth = 0.75;
    ctx2.beginPath();
    points.forEach(([px, py], idx) => (idx ? ctx2.lineTo(px, py) : ctx2.moveTo(px, py)));
    ctx2.closePath();
    ctx2.fill();
    ctx2.stroke();

    // inner light
    ctx2.fillStyle = 'rgba(255, 255, 243, 0.85)';
    ctx2.beginPath();
    ctx2.arc(sx - r * 0.12, sy - r * 0.14, r * 0.2, 0, TAU);
    ctx2.fill();

    ctx2.restore();
  }

  function drawTwinkleStars(t) {
    if (!twinkleStars.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of twinkleStars) {
      const tw = 0.5 + 0.5 * Math.sin(t * s.sp + s.p);
      const slow = 0.86 + 0.14 * Math.sin(t * 0.6 + s.p * 1.9);
      const a = Math.min(1, s.a * (0.26 + 0.74 * tw) * slow);
      const rgb = s.warm ? '255, 227, 186' : '207, 228, 255';
      if (s.bright) {
        const rad = s.r * 7.4;
        const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rad);
        g.addColorStop(0, `rgba(255, 251, 238, ${(a * 0.95).toFixed(3)})`);
        g.addColorStop(0.3, `rgba(${rgb}, ${(a * 0.34).toFixed(3)})`);
        g.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(s.x, s.y, rad, 0, TAU);
        ctx.fill();
        const ray = rad * (0.64 + 0.46 * tw);
        ctx.strokeStyle = `rgba(255, 250, 235, ${(a * 0.6).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.55, 0.8 * Math.max(0.75, S));
        ctx.beginPath();
        ctx.moveTo(s.x - ray, s.y);
        ctx.lineTo(s.x + ray, s.y);
        ctx.moveTo(s.x, s.y - ray * 0.72);
        ctx.lineTo(s.x, s.y + ray * 0.72);
        ctx.stroke();
      } else {
        ctx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, Math.max(0.28, s.r * (0.72 + 0.45 * tw)), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawCrystals(t) {
    if (!crystalFlakes.length) return;
    ctx.save();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (const f of crystalFlakes) {
      const yNorm = (((f.y + t * (0.007 + f.d * 0.016) * f.sp) % 1) + 1) % 1;
      const xBase = f.x * W + Math.sin(t * 0.2 * f.sp + f.p) * (10 + f.d * 28) * Math.max(0.72, S);
      const x = ((xBase % W) + W) % W;
      const y = yNorm * H;
      const edge = Math.min(1, yNorm * 10) * Math.min(1, (1 - yNorm) * 10);
      const a = f.alpha * edge * (0.72 + 0.28 * Math.sin(t * 0.7 + f.p));
      if (a < 0.008) continue;
      const r = f.r * (0.82 + 0.15 * Math.sin(t * 0.4 + f.p));
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(f.rot + t * f.spin);
      ctx.strokeStyle = `rgba(204, 227, 255, ${a.toFixed(3)})`;
      ctx.lineWidth = Math.max(0.5, 0.7 * Math.max(0.72, S));
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = i * (TAU / 6);
        const dx = Math.cos(ang) * r;
        const dy = Math.sin(ang) * r;
        ctx.moveTo(0, 0);
        ctx.lineTo(dx, dy);
        for (const fk of [0.45, 0.74]) {
          const bx = dx * fk;
          const by = dy * fk;
          const bl = r * 0.23;
          for (const side of [-1, 1]) {
            const ba = ang + side * 0.62;
            ctx.moveTo(bx, by);
            ctx.lineTo(bx - Math.cos(ba) * bl, by - Math.sin(ba) * bl);
          }
        }
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function spawnMeteor(t) {
    const dir = Math.random() < 0.68 ? 1 : -1;
    const angle = ((22 + Math.random() * 16) * Math.PI) / 180;
    const speed = (380 + Math.random() * 250) * Math.max(0.76, Math.min(1.22, S + 0.32));
    const startX = dir > 0 ? (-0.06 + Math.random() * 0.62) * W : (1.06 - Math.random() * 0.62) * W;
    const startY = (0.03 + Math.random() * 0.27) * H;
    meteors.push({
      x: startX,
      y: startY,
      vx: Math.cos(angle) * speed * dir,
      vy: Math.sin(angle) * speed,
      t0: t,
      life: 0.86 + Math.random() * 0.48,
      len: (68 + Math.random() * 84) * Math.max(0.72, S),
      warm: Math.random() < 0.35,
    });
    nextMeteorAt = t + 4.1 + Math.random() * 5.2;
  }

  function drawMeteors(t) {
    if (t >= nextMeteorAt) spawnMeteor(t);
    if (!meteors.length) return;
    ctx.save();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      const age = t - m.t0;
      if (age < 0) continue;
      if (age > m.life) {
        meteors.splice(i, 1);
        continue;
      }
      const k = age / m.life;
      const headX = m.x + m.vx * age;
      const headY = m.y + m.vy * age;
      const sp = Math.hypot(m.vx, m.vy) || 1;
      const ux = m.vx / sp;
      const uy = m.vy / sp;
      const tailX = headX - ux * m.len;
      const tailY = headY - uy * m.len;
      const fade = Math.min(1, k * 5) * Math.pow(1 - k, 1.15);
      const rgb = m.warm ? '255, 235, 206' : '210, 232, 255';
      const g = ctx.createLinearGradient(headX, headY, tailX, tailY);
      g.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * fade).toFixed(3)})`);
      g.addColorStop(0.15, `rgba(${rgb}, ${(0.62 * fade).toFixed(3)})`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.strokeStyle = g;
      ctx.lineWidth = (1.15 + 0.75 * (1 - k)) * Math.max(0.72, S);
      ctx.beginPath();
      ctx.moveTo(headX, headY);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();
      const hr = 2.3 * Math.max(0.72, S);
      const hg = ctx.createRadialGradient(headX, headY, 0, headX, headY, hr * 3.6);
      hg.addColorStop(0, `rgba(255, 255, 255, ${(0.9 * fade).toFixed(3)})`);
      hg.addColorStop(0.38, `rgba(${rgb}, ${(0.34 * fade).toFixed(3)})`);
      hg.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(headX, headY, hr * 3.6, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function frame(now) {
    if (!running) return;
    const t = reduceMotion ? 0 : (now - startTime) / 1000;
    elapsed = t;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(bgCanvas, 0, 0, W, H);
    drawTwinkleStars(t);
    if (!reduceMotion) drawMeteors(t);

    // tree
    if (treeCanvas) ctx.drawImage(treeCanvas, treeDx, treeDy, treeDw, treeDh);

    // glints and bulbs
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const gl of glints) {
      const sx = OX + (cx + gl.x) * S;
      const sy = OY + (starY + gl.y) * S;
      let tw;
      if (gl.bulb) {
        tw = 0.45 + 0.55 * Math.max(0, Math.sin(t * gl.speed + gl.phase));
      } else {
        const s = Math.sin(t * gl.speed + gl.phase);
        tw = Math.pow(Math.max(0, s), 7);
        if (tw < 0.15) continue;
      }
      const rr = gl.r * S * (gl.bulb ? 2.4 : 2.8);
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, rr);
      g.addColorStop(0, gl.bulb ? 'rgba(255, 255, 245, 0.95)' : 'rgba(240, 250, 255, 0.92)');
      g.addColorStop(0.25, gl.bulb ? 'rgba(255, 225, 162, 0.5)' : 'rgba(200, 228, 255, 0.35)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.globalAlpha = Math.min(1, tw);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, rr, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // snow
    ctx.save();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    for (const f of snow) {
      const depth = f.d;
      const yNorm = (f.y + t * (0.012 + depth * 0.03) * f.sp) % 1;
      const x = (f.x * W + Math.sin(t * 0.32 * f.sp + f.p + yNorm * 3.4) * (6 + 13 * depth) * Math.max(0.7, S)) % W;
      const y = yNorm * H;
      const rr = (0.55 + Math.pow(depth, 3) * 2.8) * Math.max(0.72, S);
      const alpha = (0.18 + depth * 0.45) * Math.min(1, yNorm * 12) * Math.min(1, (1 - yNorm) * 12);
      if (depth > 0.9) {
        const gr = ctx.createRadialGradient(x, y, 0, x, y, rr * 2.8);
        gr.addColorStop(0, `rgba(232, 241, 255, ${(alpha * 0.7).toFixed(3)})`);
        gr.addColorStop(0.6, `rgba(190, 214, 246, ${(alpha * 0.28).toFixed(3)})`);
        gr.addColorStop(1, 'rgba(170, 200, 240, 0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(x, y, rr * 2.8, 0, TAU);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(224, 238, 255, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.35, rr), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();

    drawCrystals(t);

    // the golden star (always on top)
    drawStar(t);

    raf = requestAnimationFrame(frame);
  }

  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!running) return;
      build();
    }, 120);
  }

  function handleStarKey(e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (starButton) starButton.click();
    }
  }

  build();
  startTime = performance.now();
  running = true;
  if (reduceMotion) {
    // render a single frame for a calm, static scene
    const once = (now) => {
      frameStatic(now);
    };
    frameStatic(performance.now());
  } else {
    raf = requestAnimationFrame(frame);
  }

  function frameStatic(now) {
    const t = 0;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bgCanvas, 0, 0, W, H);
    drawTwinkleStars(0);
    if (treeCanvas) ctx.drawImage(treeCanvas, treeDx, treeDy, treeDw, treeDh);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const gl of glints) {
      if (!gl.bulb) continue;
      const sx = OX + (cx + gl.x) * S;
      const sy = OY + (starY + gl.y) * S;
      const rr = gl.r * S * 2.2;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, rr);
      g.addColorStop(0, 'rgba(255, 255, 245, 0.8)');
      g.addColorStop(0.3, 'rgba(255, 225, 162, 0.32)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, rr, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    for (const f of snow) {
      const x = f.x * W;
      const y = f.y * H;
      const rr = (0.5 + Math.pow(f.d, 3) * 2.2) * Math.max(0.7, S);
      const alpha = 0.14 + f.d * 0.38;
      ctx.fillStyle = `rgba(224, 238, 255, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.3, rr), 0, TAU);
      ctx.fill();
    }
    drawCrystals(0);
    drawStar(0);
  }

  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  if (starButton) starButton.addEventListener('keydown', handleStarKey);

  return {
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      if (starButton) starButton.removeEventListener('keydown', handleStarKey);
    },
    rebuild() {
      if (!running) return;
      build();
      if (reduceMotion) frameStatic(performance.now());
    },
    getStarPoint() {
      return { x: starPx.x, y: starPx.y };
    },
  };
}
