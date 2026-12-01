/* 3D museum — Three.js is loaded on demand from a CDN, so there is no build step. */
(() => {
  'use strict';
  const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
  let THREE = null, current = null;

  async function start(opts) {
    if (current) current.dispose();
    const host = document.getElementById('museum');
    host.hidden = false;
    host.innerHTML = '<div class="m-load">Opening the museum… ✨</div>';
    try { THREE = THREE || await import(THREE_URL); }
    catch (e) {
      host.innerHTML = '<div class="m-load"><div>Could not load the 3D engine.<br>Please check your internet connection.</div><button class="primary" id="mFail">Back</button></div>';
      host.querySelector('#mFail').onclick = () => { host.hidden = true; host.innerHTML = ''; if (opts.onExit) opts.onExit(); };
      return;
    }
    current = build(opts, host);
  }
  function stop() { if (current) current.dispose(); }
  window.Museum = { start, stop };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerpAngle = (a, b, k) => { const d = ((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return a + d * k; };

  function build(opts, host) {
    const { role, herName, hisName, photos = [], emotes = [], store, solo = false, onExit } = opts;
    const otherRole = role === 'admin' ? 'gf' : 'admin';
    const meKind = role === 'admin' ? 'him' : 'her', otherKind = meKind === 'him' ? 'her' : 'him';
    const meName = meKind === 'him' ? hisName : herName, otherName = meKind === 'him' ? herName : hisName;
    const q = s => host.querySelector(s);

    host.innerHTML = `
      <canvas id="mCanvas"></canvas>
      <div class="m-hud"><button class="ghost" id="mExit">← Leave</button><div id="mStatus"></div></div>
      <div class="m-hint" id="mHint">Move: W A S D / arrow keys or the joystick · Look around: drag</div>
      <div class="m-emotes" id="mEmotes"></div>
      <div class="m-stick" id="mStick"><div class="m-knob" id="mKnob"></div></div>
      <div class="m-banner" id="mBanner" hidden></div>`;
    const canvas = q('#mCanvas');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1b1026);
    scene.fog = new THREE.Fog(0x1b1026, 28, 70);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 120);
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    function resize() {
      const w = host.clientWidth || innerWidth, hh = host.clientHeight || innerHeight;
      renderer.setSize(w, hh, false); camera.aspect = w / hh; camera.updateProjectionMatrix();
    }
    resize(); window.addEventListener('resize', resize);

    /* ---------- textures ---------- */
    const canvasTex = (w, h, draw) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t;
    };
    const placeholderTex = i => canvasTex(384, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, `hsl(${(i * 47) % 360} 75% 65%)`); gr.addColorStop(1, `hsl(${(i * 47 + 45) % 360} 70% 48%)`);
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.font = '150px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('💖', w / 2, h / 2 - 20);
      g.font = '700 28px sans-serif'; g.fillStyle = 'rgba(255,255,255,.9)'; g.fillText('Your photo here', w / 2, h / 2 + 100);
    });
    const labelSprite = (text, scale = 1) => {
      const t = canvasTex(512, 128, (g, w, h) => {
        g.fillStyle = 'rgba(20,6,26,.65)'; const r = 40; g.beginPath(); g.moveTo(r, 8); g.arcTo(w - 8, 8, w - 8, h - 8, r); g.arcTo(w - 8, h - 8, 8, h - 8, r); g.arcTo(8, h - 8, 8, 8, r); g.arcTo(8, 8, w - 8, 8, r); g.fill();
        g.font = '700 58px "Quicksand",sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 3);
      });
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
      s.scale.set(2.2 * scale, 0.55 * scale, 1); return s;
    };
    const noteTex = canvasTex(64, 64, g => { g.font = '46px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🎵', 32, 36); });
    const heartTex = canvasTex(64, 64, g => { g.font = '48px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('💖', 32, 36); });

    /* ---------- hall ---------- */
    const W = 36, D = 28, H = 7;
    const floorTex = canvasTex(256, 256, (g, w, h) => {
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? '#e9dbe4' : '#c9a7ba'; g.fillRect(x * w / 2, y * h / 2, w / 2, h / 2); }
    });
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(W / 4, D / 4);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: floorTex, roughness: .35, metalness: .05 }));
    floor.rotation.x = -Math.PI / 2; scene.add(floor);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: 0x241334, roughness: 1 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = H; scene.add(ceil);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x6a2c52, roughness: .9 });
    const wall = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat); m.position.set(x, y, z); scene.add(m); };
    wall(W + 1, H, .5, 0, H / 2, -D / 2 - .25); wall(W + 1, H, .5, 0, H / 2, D / 2 + .25);
    wall(.5, H, D, -W / 2 - .25, H / 2, 0); wall(.5, H, D, W / 2 + .25, H / 2, 0);
    // skirting + carpet
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: .35, metalness: .7 });
    const carpet = new THREE.Mesh(new THREE.PlaneGeometry(6, D - 4), new THREE.MeshStandardMaterial({ color: 0x8e1f4a, roughness: 1 }));
    carpet.rotation.x = -Math.PI / 2; carpet.position.y = .01; scene.add(carpet);
    // fairy lights
    const pts = [];
    for (let i = 0; i < 260; i++) {
      const e = i % 2, t = Math.random();
      pts.push(e ? (Math.random() - .5) * W : (Math.random() < .5 ? -1 : 1) * (W / 2 - .3), H - .3 - Math.random() * .6, e ? (Math.random() < .5 ? -1 : 1) * (D / 2 - .3) : (Math.random() - .5) * D);
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    scene.add(new THREE.Points(lg, new THREE.PointsMaterial({ color: 0xffd9a8, size: .22, sizeAttenuation: true })));
    // lights
    scene.add(new THREE.AmbientLight(0xffffff, .85));
    scene.add(new THREE.HemisphereLight(0xffe6f0, 0x3a1840, .9));
    [[-9, -6], [9, -6], [-9, 6], [9, 6], [0, 0]].forEach(([x, z]) => { const p = new THREE.PointLight(0xffe2c4, 55, 32, 2); p.position.set(x, H - 1.2, z); scene.add(p); });

    /* ---------- photo frames ---------- */
    const loader = new THREE.TextureLoader();
    function addFrame(src, idx, x, z, ry) {
      const g = new THREE.Group(); g.position.set(x, 3.4, z); g.rotation.y = ry;
      const fw = 3.1, fh = 4.1;
      g.add(new THREE.Mesh(new THREE.BoxGeometry(fw + .35, fh + .35, .16), gold));
      const mat = new THREE.MeshBasicMaterial({ map: placeholderTex(idx) });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), mat); plane.position.z = .09; g.add(plane);
      if (src) loader.load(src, tex => {
        tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
        const ar = tex.image.width / tex.image.height; let w = fw, h = fh;
        if (ar > fw / fh) h = fw / ar; else w = fh * ar;
        plane.scale.set(w / fw, h / fh, 1); mat.map = tex; mat.needsUpdate = true;
      }, undefined, () => { /* keep placeholder */ });
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(fw * .7, .07, .22), new THREE.MeshBasicMaterial({ color: 0xfff1c9 }));
      lamp.position.set(0, fh / 2 + .5, .18); g.add(lamp);
      scene.add(g);
    }
    let fi = 0; const pick = () => { const s = photos.length ? photos[fi % photos.length] : ''; return [s, fi++]; };
    for (let x = -14; x <= 14.1; x += 4.7) { const [s, i] = pick(); addFrame(s, i, x, -D / 2 + .12, 0); }
    for (let x = -14; x <= 14.1; x += 4.7) { const [s, i] = pick(); addFrame(s, i, x, D / 2 - .12, Math.PI); }
    for (let z = -9; z <= 9.1; z += 4.5) { const [s, i] = pick(); addFrame(s, i, -W / 2 + .12, z, Math.PI / 2); }
    for (let z = -9; z <= 9.1; z += 4.5) { const [s, i] = pick(); addFrame(s, i, W / 2 - .12, z, -Math.PI / 2); }

    /* ---------- centrepiece ---------- */
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, .9, 32), new THREE.MeshStandardMaterial({ color: 0xf4e6ee, roughness: .4 }));
    ped.position.y = .45; scene.add(ped);
    const hs = new THREE.Shape();
    for (let i = 0; i <= 64; i++) {
      const t = i / 64 * Math.PI * 2;
      const x = 16 * Math.pow(Math.sin(t), 3), y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      if (i === 0) hs.moveTo(x / 16, y / 16); else hs.lineTo(x / 16, y / 16);
    }
    const hg = new THREE.ExtrudeGeometry(hs, { depth: .35, bevelEnabled: true, bevelThickness: .12, bevelSize: .12, bevelSegments: 4 });
    hg.translate(0, 0, -.17);
    const heart = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ color: 0xff3d77, emissive: 0x7a0f33, roughness: .3, metalness: .2 }));
    heart.scale.setScalar(1.15); heart.position.y = 2.3; scene.add(heart);
    const sign = labelSprite(`Happy Birthday ${herName}`, 1.9); sign.position.set(0, 4.3, 0); scene.add(sign);

    /* ---------- dance music (optional file set in config.js -> danceSong) ---------- */
    let musicEl = null;
    try {
      const song = (window.CONFIG || {}).danceSong;
      if (song) { musicEl = new Audio(song); musicEl.loop = true; musicEl.volume = .85; musicEl.preload = 'auto'; musicEl.onerror = () => { musicEl = null; }; }
    } catch (e) { musicEl = null; }
    function syncMusic(on) {
      if (!musicEl) return;
      if (on && musicEl.paused) { const pr = musicEl.play(); if (pr && pr.catch) pr.catch(() => { }); }
      else if (!on && !musicEl.paused) musicEl.pause();
    }

    /* ---------- characters ---------- */
    function makeChar(kind, name) {
      const std = (c, r = .7) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
      const her = kind === 'her';
      const skin = std(0xf3cba5), hairM = std(her ? 0x2a1710 : 0x1b1a1d), topM = std(her ? 0xff4f8b : 0x3568b8),
        botM = std(her ? 0xff4f8b : 0x23262e), shoeM = std(0x222222);
      const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.27, .5, 6, 14), topM); torso.position.y = 1.28; body.add(torso);
      const head = new THREE.Group(); head.position.y = 1.98; body.add(head);
      head.add(new THREE.Mesh(new THREE.SphereGeometry(.27, 24, 20), skin));
      const cap = new THREE.Mesh(new THREE.SphereGeometry(.295, 24, 20, 0, Math.PI * 2, 0, Math.PI * .58), hairM);
      cap.position.y = .02; cap.rotation.x = -.25; head.add(cap);
      if (her) { const lh = new THREE.Mesh(new THREE.CapsuleGeometry(.2, .55, 6, 12), hairM); lh.position.set(0, -.28, -.13); head.add(lh); }
      const dark = new THREE.MeshBasicMaterial({ color: 0x111111 });
      [-1, 1].forEach(s => {
        const e = new THREE.Mesh(new THREE.SphereGeometry(.032, 10, 8), dark); e.position.set(s * .095, .02, .25); head.add(e);
        if (her) { const c = new THREE.Mesh(new THREE.SphereGeometry(.045, 10, 8), std(0xff8fa6)); c.scale.z = .5; c.position.set(s * .15, -.06, .21); head.add(c); }
      });
      const smile = new THREE.Mesh(new THREE.TorusGeometry(.06, .01, 6, 16, Math.PI), new THREE.MeshBasicMaterial({ color: 0x8a2036 }));
      smile.rotation.z = Math.PI; smile.position.set(0, -.07, .26); head.add(smile);
      const mkArm = s => {
        const p = new THREE.Group(); p.position.set(s * .37, 1.58, 0);
        const m = new THREE.Mesh(new THREE.CapsuleGeometry(.085, .42, 4, 10), topM); m.position.y = -.3; p.add(m);
        const hand = new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 10), skin); hand.position.y = -.64; p.add(hand);
        body.add(p); return p;
      };
      const mkLeg = s => {
        const p = new THREE.Group(); p.position.set(s * .14, .98, 0);
        const m = new THREE.Mesh(new THREE.CapsuleGeometry(.105, .55, 4, 10), her ? skin : botM); m.position.y = -.42; p.add(m);
        const shoe = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 10), shoeM); shoe.scale.set(1, .6, 1.5); shoe.position.set(0, -.86, .05); p.add(shoe);
        body.add(p); return p;
      };
      const armL = mkArm(-1), armR = mkArm(1), legL = mkLeg(-1), legR = mkLeg(1);
      if (her) {
        const dm = new THREE.MeshStandardMaterial({ color: 0xff4f8b, roughness: .8, side: THREE.DoubleSide });
        const sk = new THREE.Mesh(new THREE.CylinderGeometry(.28, .62, .62, 28, 1, true), dm); sk.position.y = .95; body.add(sk);
      }
      const ring = new THREE.Group(); ring.visible = false; ring.position.set(0, -.7, .06);
      ring.add(new THREE.Mesh(new THREE.TorusGeometry(.06, .015, 8, 20), gold));
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.04), new THREE.MeshStandardMaterial({ color: 0x9be7ff, emissive: 0x2a8fb0 }));
      gem.position.y = .085; ring.add(gem); armR.add(ring);
      const label = labelSprite(name, .9); label.position.y = 2.8; root.add(label);
      return { root, body, head, armL, armR, legL, legR, ring, cur: {} };
    }
    function poseChar(c, st, t, dt) {
      let spin = 0; const T = { aLx: 0, aLz: -.12, aRx: 0, aRz: .12, lLx: 0, lRx: 0, by: 0, brz: 0, bry: 0, brx: 0, hz: 0 };
      if (st === 'walk') {
        const s = Math.sin(t * 9);
        T.lLx = -.7 * s; T.lRx = .7 * s; T.aLx = .6 * s; T.aRx = -.6 * s; T.by = Math.abs(s) * .05;
      } else if (st === 'party') {
        // choreography: 5 moves, 3 seconds each, looping
        const mv = Math.floor(t / 3) % 5, fr = (t % 3) / 3, s = Math.sin(t * 7), s2 = Math.sin(t * 3.5), b = Math.sin(t * 10);
        if (mv === 0) {            // arms up party
          T.aLz = -(2.3 + .4 * s); T.aRz = 2.3 - .4 * s; T.aLx = .25 * s2; T.aRx = -.25 * s2;
          T.lLx = -.5 * s; T.lRx = .5 * s; T.by = Math.abs(s) * .14; T.brz = .1 * s; T.bry = .55 * s2; T.hz = .18 * s;
        } else if (mv === 1) {     // disco point
          const p = Math.sin(t * 6) > 0;
          T.aRz = p ? 2.5 : .3; T.aRx = p ? -.3 : 0; T.aLz = p ? -.3 : -2.5; T.aLx = 0;
          T.lLx = p ? -.55 : .1; T.lRx = p ? .1 : -.55; T.brz = p ? -.18 : .18; T.by = Math.abs(b) * .05; T.hz = p ? .2 : -.2;
        } else if (mv === 2) {     // hip sway, hands on hips
          T.aLz = -.7; T.aRz = .7; T.aLx = -.4; T.aRx = -.4; T.brz = .22 * Math.sin(t * 4); T.bry = .4 * Math.sin(t * 4 + 1);
          T.lLx = -.25 * Math.sin(t * 4); T.lRx = .25 * Math.sin(t * 4); T.by = -.04 + Math.abs(Math.sin(t * 4)) * .05; T.hz = -.15 * Math.sin(t * 4);
        } else if (mv === 3) {     // jump + clap overhead
          const j = Math.abs(Math.sin(t * 5));
          T.by = j * .35; T.aLz = -2.6; T.aRz = 2.6; T.aLx = -.2 * j; T.aRx = -.2 * j; T.lLx = -.4 * j; T.lRx = .4 * j; T.hz = .1 * Math.sin(t * 5);
        } else {                   // twirl with a bow-in
          T.aLz = -1.6; T.aRz = 1.6; T.by = Math.sin(fr * Math.PI) * .12; T.lLx = -.3 * s; T.lRx = .3 * s; T.brx = .05;
          spin = (fr < .15 ? 0 : fr > .9 ? 1 : (fr - .15) / .75);
          spin = spin * spin * (3 - 2 * spin) * Math.PI * 4;
        }
      } else if (st === 'dance') {
        // Snowman dance: a synchronized 8-beat performance (side sway, hand taps, steps, turn).
        const CF = window.CONFIG || {}, bpm = CF.danceBpm || 76;
        const bt = (musicEl && !musicEl.paused ? musicEl.currentTime : Date.now() / 1000) * bpm / 60;
        const beat = bt % 8;
        const quarter = (beat % 1);
        const ease = quarter * quarter * (3 - 2 * quarter);
        const sway = Math.sin(beat * Math.PI);
        const pulse = Math.sin(bt * Math.PI);
        const side = Math.sin(bt * Math.PI);

        if (beat < 2) { // wide side sway
          T.aLz = -.95 - .35 * ease; T.aRz = .95 + .35 * ease;
          T.aLx = -.55 + .25 * side; T.aRx = -.55 - .25 * side;
          T.brz = -.16 * sway; T.bry = .42 * sway; T.hz = -.12 * sway;
          T.lLx = -.18 * sway; T.lRx = .18 * sway;
          T.by = -.04 + Math.abs(pulse) * .06;
        } else if (beat < 4) { // reach and alternate chest/hand taps
          const f = ((Math.floor(beat) % 2) === 0) ? pulse > 0 : pulse < 0;
          T.aLx = f ? -1.35 : -.45; T.aRx = f ? -.45 : -1.35;
          T.aLz = f ? -.18 : -.75; T.aRz = f ? -.75 : .18;
          T.brz = f ? -.15 : .15; T.hz = f ? .16 : -.16;
          T.lLx = f ? -.42 : .12; T.lRx = f ? .12 : -.42;
          T.by = -.06 + Math.abs(pulse) * .05;
        } else if (beat < 6) { // low slide and partner-point
          const f = beat < 5;
          T.aLz = f ? -2.05 : -.25; T.aRz = f ? .25 : 2.05;
          T.aLx = f ? -.7 : .05; T.aRx = f ? .05 : -.7;
          T.brz = f ? -.19 : .19; T.bry = f ? -.12 : .12;
          T.hz = f ? -.18 : .18;
          T.lLx = f ? -.48 : .18; T.lRx = f ? .18 : -.48;
          T.by = -.09 + Math.sin((beat - 4) * Math.PI / 2) * .09;
        } else { // hop into a full turn
          const fr = (beat - 6) / 2;
          const turn = fr * fr * (3 - 2 * fr);
          spin = turn * Math.PI * 2;
          T.aLz = -1.25 + .35 * fr; T.aRz = 1.25 - .35 * fr;
          T.aLx = -.45; T.aRx = -.45;
          T.lLx = -.35 + .7 * fr; T.lRx = .35 - .7 * fr;
          T.by = Math.sin(fr * Math.PI) * .16;
          T.brz = .12 * Math.sin(fr * Math.PI);
          T.hz = -.1 * Math.sin(fr * Math.PI);
        }
      } else if (st === 'propose') {
        T.by = -.55; T.lRx = -1.2; T.lLx = 1.2; T.aRx = -1.4; T.aRz = .12; T.aLx = -.95; T.aLz = .45; T.brx = .12;
      } else {
        T.by = Math.sin(t * 2) * .012; T.aLx = Math.sin(t * 1.6) * .04; T.aRx = -T.aLx;
      }
      const k = 1 - Math.pow(.0005, dt), u = c.cur;
      for (const key in T) u[key] = (u[key] || 0) + (T[key] - (u[key] || 0)) * k;
      c.armL.rotation.set(u.aLx, 0, u.aLz); c.armR.rotation.set(u.aRx, 0, u.aRz);
      c.legL.rotation.x = u.lLx; c.legR.rotation.x = u.lRx;
      c.body.position.y = u.by; c.body.rotation.set(u.brx, u.bry + spin, u.brz); c.head.rotation.z = u.hz;
      c.ring.visible = st === 'propose';
    }

    const me = { pos: new THREE.Vector3(role === 'admin' ? 2 : -2, 0, 9), ry: Math.PI, char: makeChar(meKind, meName), st: 'idle' };
    me.char.root.position.copy(me.pos); me.char.root.rotation.y = me.ry; scene.add(me.char.root);
    const other = { target: { x: 0, z: 9, ry: Math.PI, st: 'idle' }, char: makeChar(otherKind, otherName), seen: 0, lastTs: null, shown: false };
    other.char.root.visible = false; scene.add(other.char.root);

    /* ---------- hearts ---------- */
    const hearts = [];
    function spawnHeart(x, y, z, tex) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex || heartTex, transparent: true, depthWrite: false }));
      s.scale.setScalar(.5 + Math.random() * .4); s.position.set(x + (Math.random() - .5) * .8, y, z + (Math.random() - .5) * .8);
      s.userData.v = .8 + Math.random() * .8; scene.add(s); hearts.push(s);
    }

    /* ---------- input ---------- */
    const keys = {}; let joy = { x: 0, y: 0 }, yaw = 0, pitch = .38;
    const onKey = (e, d) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys[k] = d; if (d && k.startsWith('Arrow')) e.preventDefault(); };
    const kd = e => onKey(e, true), ku = e => onKey(e, false);
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    let drag = null;
    const pd = e => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); };
    const pm = e => { if (!drag || drag.id !== e.pointerId) return; yaw -= (e.clientX - drag.x) * .006; pitch = clamp(pitch + (e.clientY - drag.y) * .004, .1, 1.1); drag.x = e.clientX; drag.y = e.clientY; };
    const pu = e => { if (drag && drag.id === e.pointerId) drag = null; };
    canvas.addEventListener('pointerdown', pd); canvas.addEventListener('pointermove', pm); canvas.addEventListener('pointerup', pu); canvas.addEventListener('pointercancel', pu);
    const stick = q('#mStick'), knob = q('#mKnob'); let stickId = null;
    const sm = e => {
      if (e.pointerId !== stickId) return;
      const r = stick.getBoundingClientRect(); let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const m = Math.hypot(dx, dy), lim = 46; if (m > lim) { dx = dx / m * lim; dy = dy / m * lim; }
      knob.style.transform = `translate(${dx}px,${dy}px)`; joy = { x: dx / lim, y: dy / lim };
    };
    stick.addEventListener('pointerdown', e => { stickId = e.pointerId; stick.setPointerCapture(e.pointerId); sm(e); });
    stick.addEventListener('pointermove', sm);
    const se = e => { if (e.pointerId === stickId) { stickId = null; joy = { x: 0, y: 0 }; knob.style.transform = ''; } };
    stick.addEventListener('pointerup', se); stick.addEventListener('pointercancel', se);

    /* ---------- emotes ---------- */
    let emote = null;
    const EM = { dance: ['⛄', 'Snowman dance'], party: ['💃', 'Party dance'], propose: ['💍', 'Propose'] };
    const emBox = q('#mEmotes');
    emotes.filter(id => EM[id]).forEach(id => {
      const b = document.createElement('button'); b.className = 'm-btn'; b.dataset.id = id;
      b.innerHTML = `${EM[id][0]}<span>${EM[id][1]}</span>`;
      b.onclick = () => {
        emote = emote === id ? null : id;
        if (emote === 'propose' && !solo) {
          store.set('museum/answer', null).catch(() => { });
          store.set('museum/proposal', { by: role, ts: Date.now() }).catch(() => { });
        }
        emBox.querySelectorAll('.m-btn').forEach(x => x.classList.toggle('active', x.dataset.id === emote));
      };
      emBox.append(b);
    });

    /* ---------- networking ---------- */
    const banner = q('#mBanner');
    let stopWatch = null, stopAns = null, stopProp = null, baseAns = undefined, lastSend = 0, proposal = false;
    if (!solo && role === 'admin') store.remove('museum/proposal').catch(() => { });  // clear any old proposal
    function celebrate() {
      if (window.Confetti) window.Confetti.burst(innerWidth / 2, innerHeight / 3, 160);
      for (let i = 0; i < 40; i++) setTimeout(() => spawnHeart(me.pos.x, 1 + Math.random() * 2, me.pos.z), i * 60);
      banner.hidden = false; banner.innerHTML = '<div>She said yes! 💖💖💖</div>'; setTimeout(() => { banner.hidden = true; }, 6000);
    }
    if (!solo) {
      stopWatch = store.watch('museum/' + otherRole, v => {
        if (!v || typeof v !== 'object') return;
        if (v.ts !== other.lastTs) { other.lastTs = v.ts; other.seen = performance.now(); }
        other.target = { x: +v.x || 0, z: +v.z || 0, ry: +v.ry || 0, st: v.st || 'idle' };
      }, 500);
      stopProp = store.watch('museum/proposal', v => { proposal = !!(v && v.by); }, 700);
      stopAns = store.watch('museum/answer', v => {
        if (baseAns === undefined) { baseAns = JSON.stringify(v); return; }
        if (JSON.stringify(v) !== baseAns && v && v.yes) { baseAns = JSON.stringify(v); celebrate(); }
        else baseAns = JSON.stringify(v);
      }, 1000);
    }
    let bannerFor = false;
    function updateBanner() {
      const want = !solo && role === 'gf' && proposal;   // stays until she answers
      if (want && !bannerFor) {
        bannerFor = true; banner.hidden = false;
        banner.innerHTML = `<div>💍 ${hisName} is proposing to you…</div><button class="primary" id="mYes">Yes! 💖</button>`;
        q('#mYes').onclick = () => {
          store.set('museum/answer', { yes: true, by: role, ts: Date.now() }).catch(() => { });
          store.remove('museum/proposal').catch(() => { });
          proposal = false; bannerFor = false; banner.hidden = true; celebrate();
        };
      } else if (!want && bannerFor) { bannerFor = false; banner.hidden = true; }
    }

    /* ---------- main loop ---------- */
    const status = q('#mStatus');
    let raf = 0, last = performance.now(), t = 0, heartTimer = 0, statusTimer = 0, dead = false;
    const camPos = new THREE.Vector3(me.pos.x, 4, me.pos.z + 7);
    const want = new THREE.Vector3();
    function loop(now) {
      if (dead) return;
      raf = requestAnimationFrame(loop);
      const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt;

      // input
      let ix = (keys.d || keys.ArrowRight ? 1 : 0) - (keys.a || keys.ArrowLeft ? 1 : 0) + joy.x;
      let iy = (keys.s || keys.ArrowDown ? 1 : 0) - (keys.w || keys.ArrowUp ? 1 : 0) + joy.y;
      const mag = Math.hypot(ix, iy); if (mag > 1) { ix /= mag; iy /= mag; }
      const moving = mag > .12;
      if (moving && emote) { emote = null; emBox.querySelectorAll('.m-btn').forEach(x => x.classList.remove('active')); }
      if (moving) {
        const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
        const dx = fx * -iy + rx * ix, dz = fz * -iy + rz * ix, sp = 4.2 * Math.min(1, mag);
        me.pos.x += dx * sp * dt; me.pos.z += dz * sp * dt;
        me.ry = lerpAngle(me.ry, Math.atan2(dx, dz), 1 - Math.pow(.0005, dt));
      }
      me.pos.x = clamp(me.pos.x, -W / 2 + 1.2, W / 2 - 1.2); me.pos.z = clamp(me.pos.z, -D / 2 + 1.2, D / 2 - 1.2);
      const pr = Math.hypot(me.pos.x, me.pos.z);
      if (pr < 2.5) { const k = 2.5 / (pr || 1); me.pos.x = pr ? me.pos.x * k : 2.5; me.pos.z *= pr ? k : 1; }
      me.st = emote || (moving ? 'walk' : 'idle');
      const aliveNow = performance.now() - other.seen < 7000;
      if (me.st === 'dance' && aliveNow) me.ry = lerpAngle(me.ry, Math.atan2(other.char.root.position.x - me.pos.x, other.char.root.position.z - me.pos.z), 1 - Math.pow(.005, dt));
      syncMusic(me.st === 'dance' || (aliveNow && other.target.st === 'dance'));
      me.char.root.position.copy(me.pos); me.char.root.rotation.y = me.ry;
      poseChar(me.char, me.st, t, dt);

      // other player
      const alive = performance.now() - other.seen < 7000;
      other.char.root.visible = alive;
      if (alive) {
        const o = other.char.root, k = 1 - Math.pow(.001, dt);
        if (!other.shown) { o.position.set(other.target.x, 0, other.target.z); o.rotation.y = other.target.ry; other.shown = true; }
        o.position.x += (other.target.x - o.position.x) * k; o.position.z += (other.target.z - o.position.z) * k;
        o.rotation.y = lerpAngle(o.rotation.y, other.target.ry, k);
        poseChar(other.char, other.target.st, t, dt);
      } else other.shown = false;

      // heart pedestal + hearts
      heart.rotation.y += dt * .8; heart.position.y = 2.3 + Math.sin(t * 1.6) * .12;
      heartTimer -= dt;
      if (heartTimer <= 0) {
        heartTimer = .3;
        if (me.st === 'propose') spawnHeart(me.pos.x, 2.2, me.pos.z);
        if (alive && other.target.st === 'propose') spawnHeart(other.char.root.position.x, 2.2, other.char.root.position.z);
        if (me.st === 'dance' || me.st === 'party') spawnHeart(me.pos.x, 2.4, me.pos.z, noteTex);
        if (alive && (other.target.st === 'dance' || other.target.st === 'party')) spawnHeart(other.char.root.position.x, 2.4, other.char.root.position.z, noteTex);
      }
      for (let i = hearts.length - 1; i >= 0; i--) {
        const s = hearts[i]; s.position.y += s.userData.v * dt; s.material.opacity -= dt * .4;
        if (s.material.opacity <= 0) { scene.remove(s); s.material.dispose(); hearts.splice(i, 1); }
      }

      // camera
      const d = me.st === 'propose' ? 4.6 : 6.8, ch = Math.cos(pitch);
      want.set(me.pos.x + Math.sin(yaw) * d * ch, 1.6 + Math.sin(pitch) * d, me.pos.z + Math.cos(yaw) * d * ch);
      want.x = clamp(want.x, -W / 2 + .6, W / 2 - .6); want.z = clamp(want.z, -D / 2 + .6, D / 2 - .6); want.y = clamp(want.y, .8, H - .6);
      camPos.lerp(want, 1 - Math.pow(.0001, dt)); camera.position.copy(camPos); camera.lookAt(me.pos.x, 1.5, me.pos.z);

      // network + hud
      if (!solo && now - lastSend > 450) {
        lastSend = now;
        store.set('museum/' + role, { x: +me.pos.x.toFixed(2), z: +me.pos.z.toFixed(2), ry: +me.ry.toFixed(2), st: me.st, ts: Date.now() }).catch(() => { });
      }
      updateBanner();
      statusTimer -= dt;
      if (statusTimer <= 0) { statusTimer = .5; status.textContent = solo ? 'Preview mode (just you)' : alive ? `${otherName} is here 💕` : `Waiting for ${otherName}…`; }
      if (t > 8) q('#mHint').style.opacity = 0;
      renderer.render(scene, camera);
    }
    raf = requestAnimationFrame(loop);

    /* ---------- cleanup ---------- */
    function dispose() {
      if (dead) return; dead = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
      if (stopWatch) stopWatch(); if (stopAns) stopAns(); if (stopProp) stopProp();
      if (!solo) store.remove('museum/' + role).catch(() => { });
      scene.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); }
      });
      renderer.dispose();
      host.hidden = true; host.innerHTML = '';
      if (current && current.dispose === dispose) current = null;
    }
    q('#mExit').onclick = () => { dispose(); if (onExit) onExit(); };
    return { dispose };
  }
})();
