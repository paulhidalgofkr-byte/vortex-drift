'use strict';
/* VORTEX DRIFT — núcleo: utilidades, lienzo, guardado, imágenes y sonido.
   Los archivos de js/ son scripts clásicos que comparten el ámbito global, cargados en orden desde index.html. */

const $ = s => document.querySelector(s);
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const irand = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const d2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const wpick = (items, wf) => { let t = 0; for (const i of items) t += wf(i); let r = Math.random() * t; for (const i of items) { r -= wf(i); if (r <= 0) return i; } return items[items.length - 1]; };
function segDist2(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy;
  const t = l ? clamp(((px - x1) * dx + (py - y1) * dy) / l, 0, 1) : 0;
  return d2(px, py, x1 + t * dx, y1 + t * dy);
}

const canvas = $('#game');
const ctx = canvas.getContext('2d');
const W = 540;
let H = 960, scale = 1, safeTop = 0;
const vp = { x: W / 2, y: 250 }; // la grieta al fondo de cada sala

// ───────────────────────── guardado ─────────────────────────
const SAVE_KEY = 'vortexdrift_save_v1';
const save = (() => {
  const def = { dust: 0, meta: { hull: 0, guns: 0, magnet: 0, shield: 0, reroll: 0, xp: 0, relic: 0 }, bestFloor: 0, wins: 0, muted: false, ship: 'falcon' };
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s) return { ...def, ...s, meta: { ...def.meta, ...(s.meta || {}) } }; } catch (e) {}
  return def;
})();
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} };

// ───────────────────────── imágenes ─────────────────────────
const IMG = {};
const loadImg = (n, file) => { const i = new Image(); i.onload = () => { IMG[n] = i; }; i.src = 'assets/' + file; };
['ship', 'ship_t2', 'ship_t3', 'ship_heavy', 'ship_heavy_t2', 'ship_heavy_t3', 'ship_stealth', 'ship_stealth_t2', 'ship_stealth_t3',
  'drone', 'gunship', 'interceptor', 'miner', 'sniper', 'swarm', 'tank', 'kamikaze', 'spitter', 'bulb', 'larva', 'wraith', 'obelisk', 'healer',
  'boss', 'boss2', 'boss3', 'boss4', 'mb_sentinel', 'mb_weaver', 'mb_forger', 'mb_incubator', 'mb_herald',
  'asteroid', 'ast_ice', 'ast_crystal', 'ast_lava', 'ast_toxic', 'ast_void',
  'merchant', 'station', 'pedestal', 'chest', 'mini1', 'mini2', 'mini3', 'mini4', 'mini5', 'altar', 'forge', 'roulette', 'wreck', 'gate',
  'prop_planet', 'prop_ringed', 'prop_station', 'prop_bones', 'prop_crystals', 'prop_debris'].forEach(n => loadImg(n, n + '.png'));
['bg1', 'bg2', 'bg3', 'bg4', 'bg5'].forEach(n => loadImg(n, n + '.jpg'));

const glowCache = {};
function glowTex(rgb) {
  if (glowCache[rgb]) return glowCache[rgb];
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.3, `rgba(${rgb},0.5)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (glowCache[rgb] = c);
}
const drawGlow = (rgb, x, y, r) => ctx.drawImage(glowTex(rgb), x - r, y - r, r * 2, r * 2);
const additive = fn => { ctx.globalCompositeOperation = 'lighter'; fn(); ctx.globalCompositeOperation = 'source-over'; };

// ───────────────────────── audio (sintetizado) ─────────────────────────
const Sound = (() => {
  let ac = null, master, sfx, mus, noiseBuf, nextNote = 0, step = 0, lastShot = 0, zoneIdx = 0;
  const PROG = [[45, 41, 48, 43], [42, 38, 45, 40], [40, 36, 43, 38], [43, 39, 46, 41], [38, 41, 36, 39]];
  const TEMPO = [0.15, 0.14, 0.13, 0.125, 0.115];
  const ARP = [[0, 3, 7, 10, 12, 10, 7, 3], [0, 5, 7, 12, 15, 12, 7, 5], [0, 3, 6, 10, 12, 15, 12, 6], [0, 2, 7, 9, 12, 14, 9, 7], [0, 1, 7, 8, 12, 13, 8, 7]];
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = save.muted ? 0 : 0.7; master.connect(ac.destination);
      sfx = ac.createGain(); sfx.gain.value = 0.55; sfx.connect(master);
      mus = ac.createGain(); mus.gain.value = 0.16; mus.connect(master);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      nextNote = ac.currentTime + 0.1;
      setInterval(schedule, 60);
    } catch (e) { ac = null; }
  }
  function schedule() {
    if (!ac || save.muted || document.hidden) { if (ac) nextNote = ac.currentTime + 0.1; return; }
    while (nextNote < ac.currentTime + 0.25) {
      const bar = Math.floor(step / 16) % 4, root = PROG[zoneIdx][bar], arp = ARP[zoneIdx];
      if (step % 8 === 0) note(mtof(root), 0.9, 'sawtooth', 0.22, nextNote, 400 + zoneIdx * 120);
      if (zoneIdx >= 1 && step % 4 === 2) note(mtof(root + 12), 0.1, 'square', 0.05, nextNote, 1200);
      if (zoneIdx >= 3 && step % 8 === 4) note(mtof(root + 7), 0.3, 'sawtooth', 0.08, nextNote, 700);
      note(mtof(root + 24 + arp[step % 8]), 0.16, 'triangle', step % 4 === 0 ? 0.12 : 0.07, nextNote, 3000);
      nextNote += TEMPO[zoneIdx]; step++;
    }
  }
  function note(f, dur, type, vol, t, cutoff) {
    const o = ac.createOscillator(), g = ac.createGain(), fl = ac.createBiquadFilter();
    o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(mus); o.start(t); o.stop(t + dur + 0.05);
  }
  function tone(f, dur, type, vol, slide) {
    if (!ac || save.muted) return;
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(sfx); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, freq) {
    if (!ac || save.muted) return;
    const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(60, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(sfx); s.start(t, Math.random() * 0.5); s.stop(t + dur);
  }
  const seq = (notes, gap, dur, type, vol) => notes.forEach((n, i) => setTimeout(() => tone(mtof(n), dur, type, vol), i * gap));
  return {
    init,
    setZone(z) { zoneIdx = clamp(z, 0, PROG.length - 1); },
    setMuted(m) { save.muted = m; persist(); if (master) master.gain.value = m ? 0 : 0.7; },
    shoot() { if (!ac) return; const t = ac.currentTime; if (t - lastShot < 0.08) return; lastShot = t; tone(1100, 0.05, 'square', 0.03, 0.4); },
    hit() { tone(260, 0.05, 'square', 0.035, 0.6); },
    boom(big) { noise(big ? 0.9 : 0.35, big ? 0.6 : 0.3, big ? 900 : 1600); if (big) tone(90, 0.6, 'sine', 0.4, 0.4); },
    pickup() { tone(1300 + Math.random() * 300, 0.07, 'sine', 0.06, 1.6); },
    hurt() { noise(0.3, 0.45, 500); tone(140, 0.3, 'sawtooth', 0.14, 0.5); },
    ui() { tone(700, 0.06, 'triangle', 0.12, 1.3); },
    power() { seq([72, 76, 79, 84], 70, 0.18, 'triangle', 0.14); },
    levelup() { seq([67, 71, 74, 79, 83], 60, 0.22, 'triangle', 0.16); },
    relic() { seq([60, 67, 72, 79], 110, 0.5, 'sine', 0.17); },
    evo() { seq([55, 62, 67, 71, 74, 79, 86], 75, 0.35, 'sawtooth', 0.09); noise(0.6, 0.2, 5000); },
    door() { noise(0.35, 0.16, 1800); tone(220, 0.3, 'sine', 0.1, 2.5); },
    missile() { noise(0.15, 0.12, 2500); },
    nova() { tone(200, 0.6, 'sine', 0.3, 4); noise(0.5, 0.2, 3000); },
    laser() { tone(1800, 0.35, 'sawtooth', 0.08, 0.2); noise(0.3, 0.15, 4000); },
    charge() { tone(300, 0.5, 'sine', 0.06, 3); },
    zap() { tone(2400, 0.08, 'square', 0.04, 0.3); },
  };
})();

// ───────────────────────── layout ─────────────────────────
function resize() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const a = vh / vw;
  let cw, ch;
  if (a >= 1.45) { H = Math.round(clamp(W * a, 820, 1240)); cw = vw; ch = vw * H / W; if (ch > vh) { ch = vh; cw = vh * W / H; } }
  else { H = 960; ch = vh; cw = vh * W / H; if (cw > vw) { cw = vw; ch = vw * H / W; } }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const wrap = $('#wrap'); wrap.style.width = cw + 'px'; wrap.style.height = ch + 'px';
  canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
  canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
  scale = canvas.width / W;
  vp.x = W / 2; vp.y = H * 0.26;
  if (typeof applyLook === 'function') applyLook();
  safeTop = ($('#safeProbe').getBoundingClientRect().height || 0) * W / cw;
  const touchLandscape = ('ontouchstart' in window) && vw > vh && vh < 520;
  $('#rotate').classList.toggle('hidden', !touchLandscape);
  if (player) { player.x = clamp(player.x, 24, W - 24); player.y = clamp(player.y, safeTop + 96, H - 40); player.tx = player.x; player.ty = player.y; }
}
