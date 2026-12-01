/**
 * coded-portrait.js  (no dependencies, works in any project)
 *
 * Usage:
 *   import { codedPortrait } from './coded-portrait.js';
 *   codedPortrait('#portrait', '/me.jpg');
 *
 * HTML:
 *   <div id="portrait" style="max-width:480px"></div>
 *
 * The image must be on the same site (or served with CORS headers),
 * otherwise the browser blocks reading its pixels.
 */
export function codedPortrait(target, src, opts = {}) {
  const o = Object.assign({
    cols: 110,            // detail: higher = sharper, heavier
    contrast: 1.4,
    chars: '01',
    aspect: 5 / 4,        // height / width of the canvas
    width: 720,
    repelRadius: 90,
    background: '#000',
    playOnVisible: true,
    zoom: 1,              // 1 = whole photo, 1.5 = zoom in 50%
    focus: [0.5, 0.4],    // [x, y] 0-1: the point to zoom toward (put it on the face)
    crop: null,           // optional exact [x, y, w, h] fractions; overrides zoom/focus
    dropBright: 1,        // skip pixels brighter than this (0.9 removes white sky). 1 = off
    vignette: 0.55,       // 0-1, fades characters toward the edges to focus the face. 0 = off
  }, opts);

  const host = typeof target === 'string' ? document.querySelector(target) : target;
  if (!host) return;
  const W = o.width, H = Math.round(o.width * o.aspect);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  cv.style.cssText = 'display:block;width:100%;height:auto;touch-action:pan-y;background:' + o.background;
  host.appendChild(cv);
  const ctx = cv.getContext('2d');

  let P = [], t0 = 0, started = false, raf = 0;
  const mouse = { x: -999, y: -999, on: false };

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => { build(); if (!o.playOnVisible) start(); };
  img.src = src;

  function build() {
    const cols = o.cols;
    const cell = W / cols;
    const rows = Math.floor(H / (cell * 1.15));
    const rowH = H / rows;
    const s = document.createElement('canvas');
    s.width = cols; s.height = rows;
    const sc = s.getContext('2d', { willReadFrequently: true });
    if (o.crop) {
      const [cx, cy, cw, ch] = o.crop;
      sc.drawImage(img, cx * img.width, cy * img.height, cw * img.width, ch * img.height, 0, 0, cols, rows);
    } else {
      // largest rectangle with the grid's aspect, shrunk by zoom, centred on focus
      const ta = cols / rows, ia = img.width / img.height;
      let bw = ia > ta ? img.height * ta : img.width;
      let bh = ia > ta ? img.height : img.width / ta;
      bw /= o.zoom; bh /= o.zoom;
      const sx = Math.min(img.width - bw, Math.max(0, o.focus[0] * img.width - bw / 2));
      const sy = Math.min(img.height - bh, Math.max(0, o.focus[1] * img.height - bh / 2));
      sc.drawImage(img, sx, sy, bw, bh, 0, 0, cols, rows);
    }
    const d = sc.getImageData(0, 0, cols, rows).data;
    P = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4;
      let r = d[i], g = d[i + 1], b = d[i + 2];
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const l = Math.min(1, Math.max(0, (lum - 0.5) * o.contrast + 0.5));
      if (l < 0.06 || lum > o.dropBright) continue;
      const nx = (x / cols - 0.5) * 2, ny = (y / rows - 0.5) * 2;
      const vg = 1 - o.vignette * Math.min(1, Math.pow(Math.hypot(nx, ny) / 1.25, 2.2));
      r = Math.min(255, r * 1.1 * vg); g = Math.min(255, g * 1.1 * vg); b = Math.min(255, b * 1.1 * vg);
      const a = Math.random() * Math.PI * 2, rad = 200 + Math.random() * 700;
      P.push({
        tx: x * cell + cell / 2, ty: y * rowH + rowH / 2,
        x: W / 2 + Math.cos(a) * rad, y: H / 2 + Math.sin(a) * rad,
        vx: 0, vy: 0,
        ch: o.chars[(Math.random() * o.chars.length) | 0],
        col: `rgb(${r | 0},${g | 0},${b | 0})`,
        s: Math.max(5, cell * (0.7 + l * 0.5)),
        delay: Math.random() * 0.9,
      });
    }
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    ctx.fillStyle = o.background; ctx.fillRect(0, 0, W, H);
    const t = (now - t0) / 1000;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let lastS = 0;
    for (const p of P) {
      const k = Math.min(1, Math.max(0, (t - p.delay) / 1.4));
      const e = 1 - Math.pow(1 - k, 3);
      if (k < 1) {
        p.x += (p.tx - p.x) * (0.04 + e * 0.12);
        p.y += (p.ty - p.y) * (0.04 + e * 0.12);
      } else {
        const dx = p.x - mouse.x, dy = p.y - mouse.y, d2 = dx * dx + dy * dy, R = o.repelRadius;
        if (mouse.on && d2 < R * R) {
          const dist = Math.sqrt(d2) || 1, f = (1 - dist / R) * 6;
          p.vx += dx / dist * f; p.vy += dy / dist * f;
        }
        p.vx += (p.tx - p.x) * 0.08; p.vy += (p.ty - p.y) * 0.08;
        p.vx *= 0.82; p.vy *= 0.82;
        p.x += p.vx; p.y += p.vy;
      }
      if (p.s !== lastS) { ctx.font = p.s + 'px ui-monospace,Menlo,Consolas,monospace'; lastS = p.s; }
      ctx.globalAlpha = k;
      ctx.fillStyle = p.col;
      ctx.fillText(p.ch, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  function start() {
    if (started) return;
    started = true; t0 = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function pos(e) {
    const r = cv.getBoundingClientRect(), pt = e.touches ? e.touches[0] : e;
    mouse.x = (pt.clientX - r.left) * W / r.width;
    mouse.y = (pt.clientY - r.top) * H / r.height;
    mouse.on = true;
  }
  cv.addEventListener('mousemove', pos);
  cv.addEventListener('touchmove', pos, { passive: true });
  cv.addEventListener('touchstart', pos, { passive: true });
  ['mouseleave', 'touchend'].forEach(n => cv.addEventListener(n, () => (mouse.on = false)));

  if (o.playOnVisible && 'IntersectionObserver' in window) {
    new IntersectionObserver((en, ob) => {
      if (en[0].isIntersecting) { start(); ob.disconnect(); }
    }, { threshold: 0.3 }).observe(cv);
  }

  return { replay() { build(); started = false; cancelAnimationFrame(raf); start(); },
           destroy() { cancelAnimationFrame(raf); cv.remove(); } };
}
