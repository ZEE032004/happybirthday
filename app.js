import { signIn, signOutUser, watchAuth } from './supabase-auth.js';
import './store.js';
import { codedPortrait } from './coded-portrait.js';

(() => {
  'use strict';
  const C = window.CONFIG, S = window.Store;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const NS = 'http://www.w3.org/2000/svg';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fill = s => String(s).replace(/\{her\}/g, C.herName).replace(/\{him\}/g, C.hisName);
  const norm = s => String(s).trim().toLowerCase().replace(/\s+/g, ' ');

  function h(tag, props = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') e.className = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(k));
    return e;
  }
  function sv(tag, props = {}, parent) {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
    if (parent) parent.append(e);
    return e;
  }
  let toastT;
  function toast(msg, ms = 3000) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
  }
  const show = id => $$('.screen').forEach(s => s.classList.toggle('active', s.id === id));

  /* ---------------- floating background ---------------- */
  (function bokeh() {
    const bg = $('#bg');
    for (let i = 0; i < 16; i++) {
      const s = 30 + Math.random() * 90;
      const e = h('i'); e.style.cssText = `left:${Math.random() * 100}%;width:${s}px;height:${s}px;animation-duration:${14 + Math.random() * 18}s;animation-delay:${-Math.random() * 30}s`;
      bg.append(e);
    }
  })();

  /* ---------------- confetti ---------------- */
  const Confetti = (() => {
    const cv = $('#confetti'), cx = cv.getContext('2d');
    let ps = [], raf = 0, raining = false, W = 0, H = 0;
    const cols = ['#ff5c8a', '#ffd166', '#06d6a0', '#4cc9f0', '#b388ff', '#ffffff'];
    const size = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; };
    addEventListener('resize', size); size();
    const add = (x, y, vx, vy) => ps.push({ x, y, vx, vy, r: 5 + Math.random() * 6, c: cols[(Math.random() * cols.length) | 0], a: Math.random() * 6.28, va: (Math.random() - .5) * .3, heart: Math.random() < .25 });
    function loop() {
      cx.clearRect(0, 0, W, H);
      if (raining && Math.random() < .6) add(Math.random() * W, -12, (Math.random() - .5) * 2, 2 + Math.random() * 3);
      for (const p of ps) {
        p.vy += .16; p.vx *= .992; p.x += p.vx; p.y += p.vy; p.a += p.va;
        cx.save(); cx.translate(p.x, p.y); cx.rotate(p.a); cx.fillStyle = p.c;
        if (p.heart) { cx.font = `${p.r * 3}px sans-serif`; cx.textAlign = 'center'; cx.fillText('♥', 0, 0); }
        else cx.fillRect(-p.r / 2, -p.r / 3, p.r, p.r * .6);
        cx.restore();
      }
      ps = ps.filter(p => p.y < H + 30);
      if (ps.length || raining) raf = requestAnimationFrame(loop); else { raf = 0; cx.clearRect(0, 0, W, H); }
    }
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
    return {
      burst(x = innerWidth / 2, y = innerHeight / 3, n = 120) {
        for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = 4 + Math.random() * 9; add(x, y, Math.cos(a) * s, Math.sin(a) * s - 6); }
        kick();
      },
      rain(on) { raining = !!on; if (on) kick(); },
      stop() { raining = false; ps = []; }
    };
  })();
  window.Confetti = Confetti;

  /* ---------------- session state ---------------- */
  let role = null;           // 'gf' | 'admin'
  let prog = { blown: false, cuts: 0 };
  const progKey = () => 'bday:prog:' + role;
  const loadProg = () => { try { prog = Object.assign({ blown: false, cuts: 0 }, JSON.parse(localStorage.getItem(progKey()) || '{}')); } catch (e) { prog = { blown: false, cuts: 0 }; } };
  const saveProg = () => { try { localStorage.setItem(progKey(), JSON.stringify(prog)); } catch (e) { /* ignore */ } };
  const names = () => role === 'admin' ? { me: C.hisName, other: C.herName } : { me: C.herName, other: C.hisName };
  const GATE_TTL = 4 * 3600 * 1000;
  const fresh = (g, k) => !!(g && g[k] && Date.now() - g[k].ts < GATE_TTL);

  let hb = null, stopGateWatch = null, gateState = {};
  function startPresence() {
    const beat = () => S.set('presence/' + role, Date.now()).catch(() => {});
    beat(); hb = setInterval(beat, 15000);
    stopGateWatch = S.watch('gate', g => { gateState = g || {}; updateLock(); }, 3000);
  }
  function stopPresence() { clearInterval(hb); hb = null; if (stopGateWatch) stopGateWatch(); stopGateWatch = null; }

  /* ---------------- login ---------------- */
  $('#loginTitle').textContent = `A surprise for ${C.herName}`;
  let activeUid = null;
  const emailsFor = allowed => Array.isArray(allowed) ? allowed : [allowed];
    $('#loginForm').addEventListener('submit', async event => {
    event.preventDefault();
    const err = $('#loginErr');
    const status = $('#loginStatus');
    err.textContent = '';
    status.textContent = '';
    const email = $('#loginEmail').value.trim().toLowerCase();
    const isAllowed = Object.values(C.supabase.allowedUsers)
      .some(allowed => emailsFor(allowed).some(address => address.toLowerCase() === email));
    if (!isAllowed) {
      err.textContent = 'Enter one of the approved email addresses.';
      return;
    }
    const button = $('#lgEmail');
    button.disabled = true;
    try {
      await signIn(email);
      status.textContent = 'Check your inbox for the sign-in link. Also check your spam folder.';
    } catch (e) {
      err.textContent = e.message || 'Could not send the sign-in link. Please try again.';
    } finally {
      button.disabled = false;
    }
  });
  watchAuth(async user => {
    const err = $('#loginErr');
    if (!user) {
      if (activeUid) clearSession();
      return;
    }
    const email = (user.email || '').trim().toLowerCase();
    const match = Object.entries(C.supabase.allowedUsers).find(([, allowed]) => emailsFor(allowed).some(address => address.toLowerCase() === email));
    if (!match) {
      err.textContent = 'This email address is not allowed to use this surprise.';
      try { await signOutUser(); } catch (e) { err.textContent = 'Could not sign out this unapproved account. Refresh and try again.'; }
      return;
    }
    if (activeUid === user.uid) return;
    activeUid = user.uid;
    err.textContent = '';
    enter(match[0]);
  });

  function enter(r) {
    role = r; loadProg(); startPresence();
    $('#who').textContent = r === 'admin' ? `Admin · ${C.hisName}` : `Hi, ${C.herName} 💖`;
    $('#stageTitle').textContent = `Happy Birthday ${C.herName}! 🎂`;
    $('#btnDash').hidden = r !== 'admin';
    $('#adminNav').hidden = r !== 'admin';
    buildCake(); show('stage'); refreshStage();
  }
  function clearSession() {
    closePanel(true); Confetti.stop();
    if (window.Museum) window.Museum.stop();
    if (dashStop) { dashStop(); dashStop = null; }
    stopPresence(); role = null; activeUid = null;
    show('login');
  }
  async function logout() {
    try {
      await signOutUser();
      clearSession();
    } catch (e) {
      toast('Could not sign out. Please try again.');
    }
  }
  $('#btnLogout').onclick = logout;
  $('#dashLogout').onclick = logout;
  $('#btnDash').onclick = showDash;
  $('#dashBack').onclick = () => { if (dashStop) { dashStop(); dashStop = null; } show('stage'); refreshStage(); };
  $$('#adminNav button').forEach(b => b.onclick = () => openPart(+b.dataset.part));

  /* ---------------- the cake ---------------- */
  // 3/4 view: top ellipse rx150 ry90, side thickness 46. Six equal cake slices.
  const WEDGES = [
    { sx: 1, sy: -1, ang: -60, icon: '🎂', start: -90, end: -30 },   // 1: Happy Birthday
    { sx: 1, sy: 0, ang: 0, icon: '📸', start: -30, end: 30 },        // 2: Photos
    { sx: 1, sy: 1, ang: 60, icon: '📜', start: 30, end: 90 },        // 3: Poetry
    { sx: 0, sy: 1, ang: 120, icon: '💌', start: 90, end: 150 },      // 4: Best Wishes
    { sx: -1, sy: 1, ang: 180, icon: '🎙️', start: 150, end: 210 },  // 5: Message / Voice Reply
    { sx: -1, sy: -1, ang: 240, icon: '🔒', start: 210, end: 270 }    // 6: Museum
  ];
  const DRAW_ORDER = [5, 4, 3, 2, 1, 0]; // back wedges first
  const KNIFE_IDLE = 150;
  let wedgeEls = [], knifeEl = null, candlePos = [], busy = false;

  function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function cakeArt(parent, uid) {
    const rnd = mulberry(11);
    const g = sv('g', {}, parent);
    sv('rect', { x: -150, y: 0, width: 300, height: 46, fill: 'url(#gSponge)' }, g);
    sv('ellipse', { cx: 0, cy: 46, rx: 150, ry: 90, fill: 'url(#gSponge)' }, g);
    sv('path', { d: 'M -150 23 A 150 90 0 0 0 150 23', fill: 'none', stroke: '#fff3e0', 'stroke-width': 7, 'stroke-linecap': 'round' }, g);
    sv('ellipse', { cx: 0, cy: 0, rx: 150, ry: 90, fill: 'url(#gFrost)' }, g);
    for (let i = 0; i < 32; i++) {
      const a = i / 32 * Math.PI * 2;
      sv('circle', { cx: Math.cos(a) * 141, cy: Math.sin(a) * 85, r: 8.5, fill: '#fff7fb', stroke: '#ffb6d2', 'stroke-width': 1.2 }, g);
    }
    sv('ellipse', { cx: 0, cy: 0, rx: 124, ry: 74, fill: 'url(#gFrost2)', stroke: '#ffc2da', 'stroke-width': 1.5 }, g);
    // strawberries on the back arc
    for (let k = 0; k < 5; k++) {
      const a = (205 + k * 32.5) * Math.PI / 180, x = Math.cos(a) * 108, y = Math.sin(a) * 64;
      const s = sv('g', { transform: `translate(${x.toFixed(1)},${y.toFixed(1)})` }, g);
      sv('ellipse', { cx: 0, cy: 0, rx: 10, ry: 9, fill: '#e8284f' }, s);
      sv('ellipse', { cx: -3, cy: -3, rx: 3, ry: 2, fill: '#ff8fa6', opacity: .8 }, s);
      sv('path', { d: 'M -6 -7 L 0 -11 L 6 -7 L 0 -5 Z', fill: '#2fa84f' }, s);
    }
    // sprinkles
    const pal = ['#ffd166', '#06d6a0', '#4cc9f0', '#b388ff', '#ff5c8a', '#ffffff'];
    for (let i = 0; i < 60; i++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd());
      const x = Math.cos(a) * r * 112, y = Math.sin(a) * r * 62;
      if (y > 16) continue;
      sv('rect', { x: -3, y: -1, width: 6, height: 2.2, rx: 1, fill: pal[(rnd() * pal.length) | 0], transform: `translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${(rnd() * 180) | 0})` }, g);
    }
    // her name on the front of the cake
    sv('path', { id: 'np' + uid, d: 'M -100 -4 A 100 62 0 0 0 100 -4', fill: 'none' }, g);
    const name = C.herName;
    const fs = Math.max(18, Math.min(38, 38 - Math.max(0, name.length - 7) * 2.6));
    const t = sv('text', { 'font-family': "'Dancing Script',cursive", 'font-size': fs, 'font-weight': 700, fill: '#c2185b', 'text-anchor': 'middle', stroke: '#fff', 'stroke-width': 0.6, 'paint-order': 'stroke' }, g);
    const tp = sv('textPath', { startOffset: '50%' }, t);
    tp.setAttribute('href', '#np' + uid); tp.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', '#np' + uid);
    tp.textContent = name;
  }

  function buildCandles(parent) {
    const n = Math.max(1, Math.min(24, C.candles | 0 || 5));
    const rings = n <= 10 ? [[n, 78, 40]] : [[Math.ceil(n * .6), 100, 50], [n - Math.ceil(n * .6), 50, 24]];
    const list = [];
    rings.forEach(([cnt, rx, ry], ri) => {
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * Math.PI * 2 + (ri ? Math.PI / cnt : 0);
        list.push({ x: Math.cos(a) * rx, y: -20 + Math.sin(a) * ry });
      }
    });
    list.sort((a, b) => a.y - b.y);
    candlePos = list;
    const cols = ['#ff8fb3', '#7fd8ff', '#ffe08a', '#b9a3ff'];
    list.forEach((p, i) => {
      const g = sv('g', { transform: `translate(${p.x.toFixed(1)},${p.y.toFixed(1)})` }, parent);
      sv('ellipse', { cx: 0, cy: 1, rx: 7, ry: 3, fill: 'rgba(0,0,0,.18)' }, g);
      sv('rect', { x: -4.5, y: -36, width: 9, height: 36, rx: 2, fill: cols[i % cols.length] }, g);
      for (let k = 0; k < 3; k++) sv('rect', { x: -4.5, y: -30 + k * 11, width: 9, height: 4, fill: 'rgba(255,255,255,.55)' }, g);
      sv('line', { x1: 0, y1: -36, x2: 0, y2: -41, stroke: '#3a2a2a', 'stroke-width': 1.4 }, g);
      const f = sv('g', { class: 'flame', 'data-i': i, style: `animation-delay:${(-Math.random() * .4).toFixed(2)}s` }, g);
      sv('circle', { class: 'glow', cx: 0, cy: -50, r: 15, fill: 'url(#gGlow)' }, f);
      sv('path', { d: 'M 0 -64 C 7 -56 8 -47 0 -41 C -8 -47 -7 -56 0 -64 Z', fill: 'url(#gFlame)' }, f);
      sv('ellipse', { cx: 0, cy: -46, rx: 2.6, ry: 4.4, fill: '#fffbe0' }, f);
    });
  }

  function buildKnife(parent) {
    const k = sv('g', { class: 'knife', id: 'knife', style: 'display:none' }, parent);
    const b = sv('g', { class: 'kn-bob' }, k);
    sv('rect', { x: -10, y: -26, width: 190, height: 52, fill: 'transparent' }, b);              // big tap target
    sv('path', { d: 'M 0 0 C 14 -12 40 -11 104 -9 L 104 8 L 8 8 Z', fill: 'url(#gSteel)', stroke: '#9aa3ad', 'stroke-width': 1 }, b);
    sv('rect', { x: 104, y: -11, width: 7, height: 21, rx: 2, fill: '#6b7380' }, b);
    sv('rect', { x: 111, y: -9, width: 52, height: 17, rx: 8, fill: '#5b2a1a' }, b);
    [122, 137, 152].forEach(x => sv('circle', { cx: x, cy: -0.5, r: 2.3, fill: '#d9b36b' }, b));
    knifeEl = k;
    k.addEventListener('click', () => wedgeClick(prog.cuts));
  }
  function setKnife(i, r) {
    const w = WEDGES[Math.min(i, 3)];
    knifeEl.setAttribute('transform', `rotate(${w.ang}) translate(${r},0)${Math.abs(w.ang) > 90 ? ' scale(1,-1)' : ''}`);
  }
  function animate(from, to, ms, fn, ease = p => p) {
    return new Promise(res => {
      const t0 = performance.now();
      (function f(now) {
        const p = Math.min(1, (now - t0) / ms);
        fn(from + (to - from) * ease(p));
        p < 1 ? requestAnimationFrame(f) : res();
      })(t0);
    });
  }

  function buildCake() {
    const svg = $('#cake'); svg.innerHTML = ''; wedgeEls = []; busy = false;
    svg.setAttribute('viewBox', '0 0 640 420');
    svg.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
    const defs = sv('defs', {}, svg);
    const lg = (id, stops, x2 = 0, y2 = 1) => { const g = sv('linearGradient', { id, x1: 0, y1: 0, x2, y2 }, defs); stops.forEach(([o, c]) => sv('stop', { offset: o, 'stop-color': c }, g)); };
    const rg = (id, stops) => { const g = sv('radialGradient', { id }, defs); stops.forEach(([o, c, op]) => sv('stop', { offset: o, 'stop-color': c, 'stop-opacity': op == null ? 1 : op }, g)); };
    lg('gFrost', [[0, '#ffd3e5'], [1, '#ff9cc2']]);
    rg('gFrost2', [[0, '#fff2f8'], [1, '#ffc9de']]);
    lg('gSponge', [[0, '#f9d29a'], [1, '#df9450']]);
    rg('gPlate', [[0, '#ffffff'], [1, '#e7dbe8']]);
    rg('gFlame', [[0, '#fff6bf'], [.5, '#ffb42e'], [1, '#ff6a00']]);
    rg('gGlow', [[0, '#ffd27a', .9], [1, '#ffd27a', 0]]);
    lg('gSteel', [[0, '#f4f6f8'], [.5, '#cfd5db'], [1, '#aab2ba']]);
    WEDGES.forEach((w, i) => {
      const cp = sv('clipPath', { id: 'clip' + i }, defs);
      const a1 = w.start * Math.PI / 180, a2 = w.end * Math.PI / 180;
      const p1 = `${(Math.cos(a1) * 400).toFixed(1)},${(Math.sin(a1) * 400).toFixed(1)}`;
      const p2 = `${(Math.cos(a2) * 400).toFixed(1)},${(Math.sin(a2) * 400).toFixed(1)}`;
      sv('path', { d: `M 0 0 L ${p1} A 400 400 0 0 1 ${p2} Z` }, cp);
    });

    const scene = sv('g', { id: 'scene', transform: 'translate(320,195)' }, svg);
    sv('ellipse', { cx: 0, cy: 38, rx: 215, ry: 130, fill: 'rgba(0,0,0,.22)' }, scene);
    sv('ellipse', { cx: 0, cy: 34, rx: 205, ry: 124, fill: 'url(#gPlate)', stroke: '#d9c9d8', 'stroke-width': 2 }, scene);
    sv('ellipse', { cx: 0, cy: 30, rx: 186, ry: 111, fill: 'none', stroke: '#e6d6e4', 'stroke-width': 2, 'stroke-dasharray': '4 6' }, scene);

    DRAW_ORDER.forEach(i => {
      const w = WEDGES[i];
      const wg = sv('g', { class: 'wedge', 'data-i': i, style: `--tx:${w.sx * 26}px;--ty:${w.sy * 15}px` }, scene);
      const art = sv('g', { 'clip-path': `url(#clip${i})` }, wg);
      cakeArt(art, i);
      const bd = sv('g', { class: 'badge', transform: `translate(${w.sx * 66},${w.sy * 32 + (w.sy > 0 ? 6 : 0)})` }, wg);
      sv('circle', { r: 22, fill: 'rgba(255,255,255,.95)', stroke: '#ff5c8a', 'stroke-width': 3 }, bd);
      const tx = sv('text', { 'text-anchor': 'middle', 'font-size': 22, dy: '.35em' }, bd); tx.textContent = w.icon;
      wg.addEventListener('click', () => wedgeClick(i));
      wedgeEls[i] = wg;
    });

    const cg = sv('g', { id: 'candles' }, scene); buildCandles(cg);
    sv('g', { id: 'smoke' }, scene);
    buildKnife(scene);
    // restore progress
    for (let i = 0; i < prog.cuts; i++) wedgeEls[i].classList.add('cut', 'instant');
    if (prog.blown) { cg.style.display = 'none'; }
    requestAnimationFrame(() => wedgeEls.forEach(w => w.classList.remove('instant')));
  }

  function hint(t) { $('#stageHint').textContent = t; }
  function refreshStage() {
    if (!role) return;
    $('#blowBtn').hidden = prog.blown;
    if (knifeEl) {
      const showKnife = prog.blown && prog.cuts < 6;
      knifeEl.style.display = showKnife ? '' : 'none';
      if (showKnife) setKnife(prog.cuts, KNIFE_IDLE);
    }
    updateLock();
  }
  function lockedForMe() { return role === 'gf' && !fresh(gateState, 'admin'); }
  function updateLock() {
    if (!role || !wedgeEls[5]) return;
    const txt = $('.badge text', wedgeEls[5]);
    if (txt) txt.textContent = lockedForMe() ? '🔒' : '🔓';
    if (!prog.blown) hint('Make a wish, then blow out the candles 🌠');
    else if (prog.cuts < 5) hint(`Tap the knife to cut slice ${prog.cuts + 1} 🔪`);
    else if (prog.cuts === 5) hint(lockedForMe() ? "The museum slice is locked 🔒 It opens when we're both here 💞" : 'The museum slice is unlocked 💖 Tap the knife!');
    else hint('All six slices are open. Tap any slice to visit it again 💕');
  }

  $('#blowBtn').onclick = async () => {
    if (prog.blown || busy) return; busy = true;
    $('#blowBtn').hidden = true; hint('Make a wish… 🌠');
    const fl = $$('.flame');
    fl.forEach((f, i) => setTimeout(() => {
      f.classList.add('out');
      const p = candlePos[+f.dataset.i];
      const c = sv('circle', { class: 'puff', cx: p.x, cy: p.y - 46, r: 4, fill: 'rgba(210,210,220,.8)' }, $('#smoke'));
      setTimeout(() => c.remove(), 1800);
    }, i * 140));
    await sleep(fl.length * 140 + 900);
    Confetti.burst(innerWidth / 2, innerHeight * .4, 100);
    await sleep(1400);
    const cg = $('#candles'); cg.classList.add('gone');
    await sleep(850); cg.style.display = 'none';
    prog.blown = true; saveProg(); busy = false; refreshStage();
  };

  function wedgeClick(i) {
    if (busy || !role) return;
    if (!prog.blown) { toast('Blow out the candles first 🕯️'); return; }
    if (i < prog.cuts) { openPart(i + 1); return; }
    if (i === prog.cuts) { cutWedge(i); return; }
    toast(`Slice ${prog.cuts + 1} comes first 💕`);
  }

  async function cutWedge(i) {
    if (i === 5) {
      let g = gateState;
      try { g = (await S.get('gate')) || {}; gateState = g; } catch (e) { /* use cache */ }
      updateLock();
      if (role === 'gf' && !fresh(g, 'admin')) {
        wedgeEls[5].classList.add('shake'); setTimeout(() => wedgeEls[5].classList.remove('shake'), 600);
        toast("The museum slice is locked 🔒 It opens when he joins you");
        return;
      }
    }
    busy = true; hint('');
    knifeEl.classList.add('busy');
    await animate(KNIFE_IDLE, 38, 480, r => setKnife(i, r), p => p * p);
    await sleep(80);
    wedgeEls[i].classList.add('cut');
    prog.cuts = i + 1; saveProg();
    const bb = wedgeEls[i].getBoundingClientRect();
    Confetti.burst(bb.left + bb.width / 2, bb.top + bb.height / 2, 50);
    await animate(38, 330, 320, r => setKnife(i, r), p => p);
    knifeEl.style.display = 'none'; knifeEl.classList.remove('busy');
    await sleep(500);
    busy = false;
    openPart(i + 1);
  }

  /* ---------------- panel ---------------- */
  let cleanup = null;
  function openPanel(builder, wide) {
    closePanel(true);
    const body = $('#panelBody'); body.innerHTML = '';
    $('.card', $('#panel')).classList.toggle('wide', !!wide);
    $('#panel').hidden = false; document.body.classList.add('noscroll');
    $('#panel').scrollTop = 0;
    cleanup = builder(body) || null;
  }
  function closePanel(silent) {
    if (typeof cleanup === 'function') { try { cleanup(); } catch (e) { /* ignore */ } }
    cleanup = null;
    $('#panel').hidden = true; document.body.classList.remove('noscroll');
    $$('.balloons,.lightbox').forEach(e => e.remove());
    Confetti.stop();
    if (!silent) refreshStage();
  }
  $('#panelClose').onclick = () => closePanel();
  $('#panel').addEventListener('click', e => { if (e.target.id === 'panel') closePanel(); });

  function openPart(n) {
    if (n === 1) openPanel(part5);
    else if (n === 2) openPanel(part2, true);
    else if (n === 3) openPanel(part6);
    else if (n === 4) openPanel(part1);
    else if (n === 5) openPanel(part3);
    else if (n === 6) openPanel(part4);
  }

  /* ---- slice 1: best wishes ---- */
  function part1(body) {
    let dead = false;
    const W = C.wishes;
    const frame = h('div', { class: 'frame' });
    const ph = () => frame.append(h('div', { class: 'frame-ph' }, '💖'));
    if (C.photos.wish) frame.append(h('img', { src: C.photos.wish, alt: '', onerror: e => { e.target.remove(); ph(); } })); else ph();
    const box = h('div', { class: 'typed' });
    body.append(frame, h('h2', {}, fill(W.title)), box);
    const ps = W.lines.map(l => h('p', {}, fill(l)));
    ps.forEach(p => box.append(p));
    const sig = h('div', { class: 'signature', style: 'opacity:0;transition:opacity 1s' }, fill(W.signature));
    const back = h('button', { class: 'primary', style: 'margin-top:1.2rem', onclick: () => closePanel() }, 'Back to the cake 🎂');
    back.style.opacity = 0; back.style.transition = 'opacity 1s';
    body.append(sig, back);
    Confetti.burst(innerWidth / 2, innerHeight / 3, 80);
    (async () => {
      await sleep(500);
      for (const p of ps) { if (dead) return; p.classList.add('in'); await sleep(1700); }
      if (dead) return; sig.style.opacity = 1; back.style.opacity = 1;
    })();
    return () => { dead = true; };
  }

  /* ---- slice 2: gallery + birthday animation ---- */
  function part2(body) {
    Confetti.rain(true);
    const bal = h('div', { class: 'balloons' });
    ['🎈', '🎈', '🎀', '🎈', '💖', '🎈', '🎉', '🎈', '💗', '🎈'].forEach((b, i) => {
      const s = h('span', {}, b); s.style.cssText = `left:${(i * 10 + Math.random() * 8)}%;animation-duration:${8 + Math.random() * 8}s;animation-delay:${-Math.random() * 10}s`; bal.append(s);
    });
    document.body.append(bal);
    const banner = h('div', { class: 'banner' });
    [...`Happy Birthday ${C.herName}`].forEach((ch, i) => { const s = h('span', {}, ch === ' ' ? ' ' : ch); s.style.animationDelay = (i * .08) + 's'; banner.append(s); });
    const grid = h('div', { class: 'gallery' });
    const list = (C.photos.gallery && C.photos.gallery.length) ? C.photos.gallery : Array.from({ length: 8 }, () => '');
    const hues = i => `linear-gradient(135deg,hsl(${(i * 47) % 360} 75% 62%),hsl(${(i * 47 + 40) % 360} 70% 50%))`;
    const phNode = i => h('div', { class: 'ph', style: `background:${hues(i)}` }, h('div', {}, '💖', h('small', {}, `Photo ${i + 1}`)));
    list.forEach((src, i) => {
      const g = h('div', { class: 'g', style: `animation-delay:${i * .12}s` });
      const name = C.photos.galleryNames && C.photos.galleryNames[i];
      const nameButton = name ? h('button', {
        class: 'gallery-name',
        type: 'button',
        'aria-label': `Translate ${name.latin} into English`,
        'aria-pressed': 'false'
      }, name.latin) : null;
      if (nameButton) {
        nameButton.addEventListener('click', e => {
          e.stopPropagation();
          const translated = nameButton.getAttribute('aria-pressed') !== 'true';
          nameButton.textContent = translated ? name.english : name.latin;
          nameButton.setAttribute('aria-pressed', String(translated));
          nameButton.setAttribute('aria-label', translated ? `Show ${name.latin} in Latin` : `Translate ${name.latin} into English`);
        });
      }
      const open = () => {
        const lb = h('div', { class: 'lightbox', onclick: () => lb.remove() });
        if (src && !g.dataset.broken) lb.append(h('img', { src, alt: '' })); else { const p = phNode(i); lb.append(p); }
        document.body.append(lb);
      };
      if (src) g.append(h('img', { src, loading: 'lazy', alt: '', onerror: e => { g.dataset.broken = 1; e.target.remove(); g.prepend(phNode(i)); } }));
      else g.append(phNode(i));
      if (nameButton) g.append(nameButton);
      g.addEventListener('click', open);
      grid.append(g);
    });
    body.append(banner, grid, h('button', { class: 'primary', style: 'margin-top:1rem', onclick: () => closePanel() }, 'Back to the cake 🎂'));
    return () => { bal.remove(); };
  }

  /* ---- slice 3: her reply (text and/or voice) ---- */
  const blobToDataURL = b => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = rej; f.readAsDataURL(b); });
  function part3(body) {
    const { other } = names();
    body.append(h('h2', {}, `Tell ${other} how today felt 💌`), h('p', { class: 'sub center' }, 'Write a message, record a voice note, or send both.'));
    const ta = h('textarea', { rows: 5, maxlength: 3000, placeholder: 'Type your message here…' });
    const recBtn = h('button', { class: 'rec', type: 'button' }, '🎙️ Record a voice note');
    const timer = h('span', { class: 'timer' });
    const player = h('div', { class: 'player' });
    const sendBtn = h('button', { class: 'primary', type: 'button' }, 'Send 💖');
    const status = h('p', { class: 'status' });
    body.append(ta, h('div', { class: 'rec-row' }, recBtn, timer), player, sendBtn, status);

    let mr = null, stream = null, chunks = [], blob = null, t0 = 0, tick = 0, dur = 0, objUrl = null;
    const MAX = 90;
    const stopTracks = () => { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
    function discard() { blob = null; dur = 0; if (objUrl) URL.revokeObjectURL(objUrl); objUrl = null; player.innerHTML = ''; timer.textContent = ''; }
    function stopRec() { clearInterval(tick); if (mr && mr.state !== 'inactive') mr.stop(); recBtn.classList.remove('on'); recBtn.textContent = '🎙️ Record a voice note'; }
    recBtn.onclick = async () => {
      if (mr && mr.state === 'recording') { stopRec(); return; }
      discard();
      if (!(navigator.mediaDevices && window.MediaRecorder)) { toast('Voice notes are not supported on this browser. Please type instead 💌'); return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      catch (e) { toast('Microphone blocked. You can type your message instead 💌'); return; }
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported(t)) || '';
      mr = new MediaRecorder(stream, Object.assign({ audioBitsPerSecond: 32000 }, mime ? { mimeType: mime } : {}));
      chunks = [];
      mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      mr.onstop = () => {
        stopTracks(); if (!chunks.length) return;
        blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
        dur = Math.round((Date.now() - t0) / 1000);
        objUrl = URL.createObjectURL(blob);
        player.innerHTML = '';
        player.append(h('audio', { controls: '', src: objUrl }), h('button', { class: 'ghost', type: 'button', onclick: discard }, '🗑 Discard'));
        timer.textContent = `${dur}s recorded`;
      };
      mr.start(); t0 = Date.now();
      recBtn.classList.add('on'); recBtn.textContent = '⏹ Stop recording';
      tick = setInterval(() => { const s = Math.round((Date.now() - t0) / 1000); timer.textContent = `${s}s / ${MAX}s`; if (s >= MAX) stopRec(); }, 250);
    };
    sendBtn.onclick = async () => {
      if (mr && mr.state === 'recording') { toast('Stop the recording first ⏹'); return; }
      const text = ta.value.trim();
      if (!text && !blob) { status.textContent = 'Write something or record a voice note first 💕'; return; }
      sendBtn.disabled = true; status.textContent = 'Sending…';
      try {
        const id = 'r' + S.uid();
        let hasAudio = false;
        if (blob) { await S.set('audio/' + id, await blobToDataURL(blob)); hasAudio = true; }
        await S.set('replies/' + id, { id, from: role, text, hasAudio, dur, ts: Date.now() });
        ta.value = ''; discard();
        status.textContent = `Sent! ${other} will love this 💖`;
        Confetti.burst();
      } catch (e) { status.textContent = 'Could not send. Check your connection and try again.'; }
      sendBtn.disabled = false;
    };
    return () => { clearInterval(tick); if (mr && mr.state === 'recording') { mr.onstop = null; mr.stop(); } stopTracks(); if (objUrl) URL.revokeObjectURL(objUrl); };
  }

  /* ---- slice 1: happy birthday message ---- */
  function part5(body) {
    const data = C.birthday || {};
    body.append(h('h2', {}, fill(data.title || `Happy Birthday, ${C.herName}! 🎂`)));
    const portrait = h('div', { id: 'portrait', style: 'max-width:480px;margin:0 auto;width:100%' });
    body.append(
      h('div', { class: 'gate' },
        portrait,
        h('p', { class: 'portrait-caption' }, 'Happy Birthday')
      ),
      h('button', { class: 'primary', onclick: () => closePanel() }, 'Back to the cake 🎂')
    );
    const portraitEffect = codedPortrait(portrait, 'images/me.jpg', {
      zoom: 1.3,
      focus: [0.5, 0.35],
      contrast: 1.5,
      cols: 120,
      chars: '01',
      aspect: 1.25,
    });
    Confetti.burst(innerWidth / 2, innerHeight / 3, 100);
    return () => portraitEffect && portraitEffect.destroy();
  }

  /* ---- slice 3: poetry and timed song ---- */
  function part6(body) {
    const data = C.poetry || {};
    body.append(h('h2', {}, fill(data.title || 'A little poem for you')));
    const poem = h('div', { class: 'poetry' });
    (data.lines || []).forEach(line => poem.append(h('p', {}, fill(line))));
    const song = data.song || {};
    const lyrics = song.lyrics || [];
    const audio = song.src ? h('audio', {
      class: 'song-audio',
      controls: '',
      preload: 'metadata',
      src: song.src,
      'aria-label': 'Birthday song'
    }) : null;
    const lyric = h('p', { class: 'song-lyric', role: 'status', 'aria-live': 'polite' }, 'Press play to hear the song and see the lyrics.');
    let lyricIndex = -1;
    let lyricFrame = 0;
    const syncLyric = () => {
      let next = -1;
      for (let i = 0; i < lyrics.length; i++) {
        if (audio.currentTime >= lyrics[i].time) next = i;
        else break;
      }
      if (next === lyricIndex) return;
      lyricIndex = next;
      lyric.textContent = next < 0 ? 'Press play to hear the song and see the lyrics.' : lyrics[next].text;
      lyric.classList.remove('lyric-in');
      if (next >= 0) {
        void lyric.offsetWidth;
        lyric.classList.add('lyric-in');
      }
    };
    const trackLyrics = () => {
      syncLyric();
      if (!audio.paused && !audio.ended) lyricFrame = requestAnimationFrame(trackLyrics);
    };
    const startLyricTracking = () => {
      cancelAnimationFrame(lyricFrame);
      trackLyrics();
    };
    const stopLyricTracking = () => {
      cancelAnimationFrame(lyricFrame);
      lyricFrame = 0;
    };
    const songBox = audio && lyrics.length ? h('div', { class: 'song-box' },
      h('h3', {}, 'A song for you 💖'),
      audio,
      lyric
    ) : null;
    if (songBox) {
      audio.addEventListener('play', startLyricTracking);
      audio.addEventListener('timeupdate', syncLyric);
      audio.addEventListener('seeked', syncLyric);
      audio.addEventListener('pause', () => { stopLyricTracking(); syncLyric(); });
      audio.addEventListener('ended', stopLyricTracking);
      audio.addEventListener('error', () => {
        stopLyricTracking();
        lyric.textContent = 'The song could not be loaded.';
        lyric.classList.remove('lyric-in');
      });
    }
    body.append(
      poem,
      ...(songBox ? [songBox] : []),
      h('button', { class: 'primary', style: 'margin-top:1.2rem', onclick: () => closePanel() }, 'Back to the cake 💖')
    );
    return () => {
      if (audio) {
        stopLyricTracking();
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
    };
  }

  /* ---- slice 6: locked until both are here, then the 3D museum ---- */
  const herOK = v => [C.herName, C.users.gf.loginName].map(norm).includes(norm(v));
  const hisOK = v => [C.hisName, C.users.admin.loginName].map(norm).includes(norm(v));

  function part4(body) {
    const otherRole = role === 'admin' ? 'gf' : 'admin';
    const { other } = names();
    let alive = true, lastKey = '', stopW = null;
    const view = key => {
      body.innerHTML = '';
      const g = h('div', { class: 'gate' }); body.append(g);
      if (key === 'locked') {
        g.append(h('div', { class: 'big-emoji' }, '🔒'), h('h2', {}, 'Almost…'),
          h('p', { class: 'sub' }, `This slice is locked until ${other} opens it too. Stay on this page, it will unlock by itself.`),
          h('p', { class: 'dots' }, 'Waiting'));
      } else if (key === 'form') {
        const n1 = h('input', { placeholder: 'Your name', autocomplete: 'off' });
        const n2 = h('input', { placeholder: `${other}'s name`, autocomplete: 'off' });
        const err = h('p', { class: 'err' });
        const go = h('button', { class: 'primary', type: 'submit' }, 'Unlock together 💞');
        const f = h('form', { class: 'row' }, n1, n2, go, err);
        f.addEventListener('submit', async e => {
          e.preventDefault();
          const ok = role === 'admin' ? (hisOK(n1.value) && herOK(n2.value)) : (herOK(n1.value) && hisOK(n2.value));
          if (!ok) { err.textContent = "Hmm, those names don't match 💭"; return; }
          go.disabled = true;
          try { await S.set('gate/' + role, { ts: Date.now() }); poll(); } catch (x) { err.textContent = 'Could not connect. Try again.'; go.disabled = false; }
        });
        g.append(h('div', { class: 'big-emoji' }, '💞'), h('h2', {}, 'The last slice'),
          h('p', { class: 'sub' }, `Both of us enter our names to open the museum of ${C.herName}.`), f);
        n1.focus();
      } else if (key === 'waiting') {
        g.append(h('div', { class: 'big-emoji' }, '⏳'), h('h2', {}, `Waiting for ${other}`),
          h('p', { class: 'sub' }, `Your name is in. The museum opens as soon as ${other} enters theirs.`), h('p', { class: 'dots' }, 'Waiting'));
        if (role === 'admin') g.append(h('button', { class: 'ghost', onclick: () => { closePanel(true); launchMuseum({ solo: true }); } }, 'Preview the museum alone'));
      } else {
        g.append(h('div', { class: 'big-emoji' }, '🏛️'), h('h2', {}, 'Opening the museum…'));
      }
    };
    async function poll() {
      if (!alive) return;
      let g = {};
      try { g = (await S.get('gate')) || {}; } catch (e) { return; }
      gateState = g;
      const key = (role === 'gf' && !fresh(g, 'admin')) ? 'locked' : !fresh(g, role) ? 'form' : !fresh(g, otherRole) ? 'waiting' : 'ready';
      if (key === lastKey) return;
      lastKey = key; view(key);
      if (key === 'ready') setTimeout(() => { if (alive) { closePanel(true); launchMuseum({}); } }, 900);
    }
    poll();
    const id = setInterval(poll, 2500);
    return () => { alive = false; clearInterval(id); if (stopW) stopW(); };
  }

  function launchMuseum({ solo = false } = {}) {
    if (!window.Museum) { toast('Museum failed to load'); return; }
    window.Museum.start({
      role, solo, store: S,
      herName: C.herName, hisName: C.hisName,
      photos: C.photos.museum || [],
      emotes: (C.emotes && C.emotes[role]) || ['dance'],
      onExit: () => { refreshStage(); }
    });
  }

  /* ---------------- admin dashboard ---------------- */
  let dashStop = null;
  function showDash() {
    if (role !== 'admin') return;
    show('dash');
    const body = $('#dashBody'); body.innerHTML = '';
    const stat = h('div', { class: 'panel-box' });
    const actions = h('div', { class: 'panel-box' });
    const repBox = h('div', { class: 'panel-box' });
    body.append(stat, actions, repBox);
    if (S.mode === 'local') body.prepend(h('div', { class: 'warn' }, '⚠️ Supabase is not configured, so data is stored only in this browser. Replies from her phone will NOT reach this dashboard until you add your Supabase project settings in config.js (see README).'));

    let presence = {}, gate = {};
    const ago = ts => { if (!ts) return 'never'; const s = Math.max(0, Math.round((Date.now() - ts) / 1000)); return s < 45 ? 'online now 🟢' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(ts).toLocaleString(); };
    const renderStat = () => {
      stat.innerHTML = '';
      stat.append(h('h3', {}, 'Status'), h('div', { class: 'stat-row' },
        h('span', {}, `${C.herName} last seen: `, h('b', {}, ago(presence.gf))),
        h('span', {}, 'Slice 4 · you: ', h('b', {}, fresh(gate, 'admin') ? '✅ entered' : '— not yet')),
        h('span', {}, 'her: ', h('b', {}, fresh(gate, 'gf') ? '✅ entered' : '— not yet'))));
    };
    actions.append(h('h3', {}, 'Actions'), h('div', { class: 'btn-row' },
      h('button', { class: 'primary', onclick: () => launchMuseum({ solo: true }) }, '🏛️ Preview museum (solo)'),
      h('button', { class: 'ghost', onclick: async () => { if (!confirm('Reset slice 4 / museum session for both of you?')) return; await S.remove('gate'); await S.remove('museum'); gate = {}; gateState = {}; renderStat(); toast('Session reset ✔'); } }, '♻️ Reset slice 4 session'),
      h('button', { class: 'ghost', onclick: () => { localStorage.removeItem('bday:prog:gf'); localStorage.removeItem('bday:prog:admin'); toast('Cake progress reset on THIS device ✔'); } }, '🎂 Reset cake on this device')));

    const seen = new Set(); let first = true;
    const renderReplies = map => {
      const list = Object.values(map || {}).sort((a, b) => b.ts - a.ts);
      if (!first) list.forEach(r => { if (!seen.has(r.id) && r.from === 'gf') { toast('💌 New reply from her!'); Confetti.burst(); } });
      list.forEach(r => seen.add(r.id)); first = false;
      repBox.innerHTML = '';
      repBox.append(h('h3', {}, `Her replies (${list.length})`));
      if (!list.length) repBox.append(h('p', { class: 'sub' }, 'Nothing yet. When she answers on slice 3, it appears here.'));
      list.forEach(r => {
        const card = h('div', { class: 'reply' });
        card.append(h('div', { class: 'meta' }, h('span', {}, r.from === 'gf' ? h('span', { class: 'tag' }, C.herName) : h('span', { class: 'tag test' }, 'your test')), h('span', {}, new Date(r.ts).toLocaleString())));
        if (r.text) card.append(h('div', { class: 'txt' }, r.text));
        const acts = h('div', { class: 'acts' });
        if (r.hasAudio) {
          const pb = h('button', { class: 'ghost', onclick: async () => {
            pb.textContent = 'Loading…';
            try { const url = await S.get('audio/' + r.id); if (!url) throw 0; pb.replaceWith(h('audio', { controls: '', autoplay: '', src: url })); }
            catch (e) { pb.textContent = '▶ Could not load, retry'; }
          } }, `▶ Play voice note${r.dur ? ` (${r.dur}s)` : ''}`);
          acts.append(pb);
        }
        acts.append(h('button', { class: 'ghost', onclick: async () => { if (!confirm('Delete this reply?')) return; await S.remove('replies/' + r.id); await S.remove('audio/' + r.id); card.remove(); } }, '🗑 Delete'));
        card.append(acts); repBox.append(card);
      });
    };
    renderStat();
    const stops = [
      S.watch('replies', renderReplies, 4000),
      S.watch('presence', p => { presence = p || {}; renderStat(); }, 4000),
      S.watch('gate', g => { gate = g || {}; renderStat(); }, 4000)
    ];
    const clock = setInterval(renderStat, 10000);
    dashStop = () => { stops.forEach(s => s()); clearInterval(clock); };
  }

})();
