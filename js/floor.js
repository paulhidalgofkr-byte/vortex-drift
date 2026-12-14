'use strict';
/* VORTEX DRIFT — pisos: laberinto de salas, encuentros, rarezas, aspecto propio de cada sala, portales y minimapa. */

const DIRS = { N: [0, -1, 'S'], S: [0, 1, 'N'], W: [-1, 0, 'E'], E: [1, 0, 'W'] };
const FONT = '"Segoe UI", Roboto, sans-serif';
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',');

function makeWaves(n, challenge, types, mult = 1) {
  const z = zoneOfSector(n), nw = 3 + (challenge ? 1 : 0), out = [];
  let pool = POOLS[z];
  if (types) { const f = pool.filter(p => types.includes(p[0])); if (f.length) pool = f; }
  const cheapest = pool.reduce((a, b) => (a[1] <= b[1] ? a : b));
  for (let w = 0; w < nw; w++) {
    let budget = (4.5 + n * 1.9) * (challenge ? 1.3 : 1) * (0.8 + w * 0.2) * mult, g = 0;
    const wave = [];
    while (budget > 0.9 && g++ < 30) {
      const opts = pool.filter(p => p[1] <= budget + 0.5 && !(n === 1 && p[0] === 'gunship' && w === 0 && pool.length > 1));
      if (!opts.length) break;
      const c = wpick(opts, p => p[2]); wave.push(c[0]); budget -= c[1];
    }
    if (!wave.length) wave.push(cheapest[0]);
    out.push(wave);
  }
  return out;
}

// ───────────────────────── aspecto de cada sala ─────────────────────────
const HUES = ['90,170,255', '170,110,255', '255,120,200', '255,150,80', '120,230,160', '80,220,230', '255,210,110', '200,205,225'];
const PROPS = ['prop_planet', 'prop_ringed', 'prop_station', 'prop_bones', 'prop_crystals', 'prop_debris'];
const TYPE_LOOK = {
  start: { ta: 0, props: 0 }, boss: { ta: 0, vs: 1.25, props: 0 },
  treasure: { hue: '255,205,90', ta: 0.45, amb: 'motes', vs: 0.6 },
  shop: { hue: '70,220,255', ta: 0.4, amb: 'motes', vs: 0.7 },
  repair: { hue: '70,240,160', ta: 0.45, amb: 'motes', vs: 0.7 },
  event: { hue: '190,120,255', ta: 0.5, amb: 'fog' },
  secret: { hue: '255,255,255', ta: 0.75, amb: 'motes', vs: 0.5, vstyle: 1 },
  challenge: { hue: '255,60,90', ta: 0.5, amb: 'embers' },
  mini: { ta: 0.5, amb: 'storm', vstyle: 2, vs: 1.2, dark: 0.8, props: 0 },
  shrine: { hue: '255,50,60', ta: 0.65, amb: 'embers', vstyle: 2, dark: 0.8 },
  forge: { hue: '255,140,50', ta: 0.55, amb: 'embers' },
  gamble: { hue: '230,110,255', ta: 0.5, amb: 'motes' },
  wreck: { hue: '150,170,190', ta: 0.7, amb: 'dust', prop: 'prop_debris' },
  armory: { hue: '120,200,255', ta: 0.45, amb: 'motes' },
  vault: { hue: '255,120,230', ta: 0.55, amb: 'motes', prop: 'prop_crystals' },
};
function makeLook(r, n, hues) {
  const T = TYPE_LOOK[r.type] || {}, E = (r.enc && ENCOUNTERS[r.enc.id]) || {};
  const fight = r.type === 'combat' || r.type === 'challenge' || r.type === 'mini' || r.type === 'boss';
  const fixed = r.type === 'start' || r.type === 'boss';
  const L = {
    flip: !fixed && Math.random() < 0.5, zoom: fixed ? 1 : rand(1, 1.45), ox: fixed ? 0.5 : Math.random(), oy: fixed ? 0 : Math.random(),
    hue: T.hue || E.hue || hues.pop() || pick(HUES), ta: T.ta != null ? T.ta : rand(0.35, 0.6),
    vx: fixed ? 0 : rand(-0.3, 0.3), vy: fixed ? 0.27 : rand(0.25, 0.36), vs: T.vs || rand(0.55, 1.05),
    vstyle: fixed ? 0 : T.vstyle != null ? T.vstyle : pick([0, 0, 1, 2, 3]), vrot: rand(-0.5, 0.5),
    amb: T.amb || E.amb || pick(['motes', 'fog', 'dust', 'none', 'embers', 'spores']), dark: T.dark || rand(0.4, 0.65),
    warp: E.warp || (fight ? rand(0.7, 1.4) : 0.35), props: [], seed: rand(0, 100),
  };
  if (r.type === 'mini') L.hue = MINIBOSSES[zoneOfSector(n)].col;
  const names = T.props === 0 ? [] : shuffle(PROPS.slice()).slice(0, pick([0, 1, 1, 2]));
  if (T.prop && !names.includes(T.prop)) { names.unshift(T.prop); names.length = Math.min(names.length, 2); }
  let side = Math.random() < 0.5 ? 0 : 1;
  for (const img of names) {
    L.props.push({ img, x: side ? rand(0.78, 1.04) : rand(-0.04, 0.22), y: rand(0.3, 0.92), size: rand(0.42, 0.78), rot: rand(-0.5, 0.5), a: rand(0.32, 0.55) });
    side = 1 - side;
  }
  return L;
}
function applyLook() {
  if (typeof run === 'undefined' || !run || !run.room || !run.room.look) return;
  const L = run.room.look; vp.x = W / 2 + L.vx * W; vp.y = H * L.vy;
}
const roomLook = () => (run && run.room && run.room.look && !['menu', 'hangar', 'help', 'select'].includes(state) ? run.room.look : null);

// El fondo de la sala (imagen de zona recortada, decorados y tinte) se pinta una vez en un lienzo aparte.
let backdropC = null, backdropKey = '';
function roomBackdrop() {
  const room = run.room, L = room.look, z = ZONES[zone()], im = IMG[z.bg];
  const key = [run.sector, room.id, W, H, im ? 1 : 0, L.props.map(p => (IMG[p.img] ? 1 : 0)).join('')].join('|');
  if (key === backdropKey && backdropC) return backdropC;
  const s = Math.min(scale, 1.5), c = backdropC || (backdropC = document.createElement('canvas')), g = c.getContext('2d');
  c.width = Math.round(W * s); c.height = Math.round(H * s); g.setTransform(s, 0, 0, s, 0, 0);
  g.fillStyle = '#040b18'; g.fillRect(0, 0, W, H);
  if (im) {
    const k = Math.max(W / im.width, H / im.height) * L.zoom, iw = im.width * k, ih = im.height * k;
    g.save(); if (L.flip) { g.translate(W, 0); g.scale(-1, 1); }
    g.drawImage(im, (W - iw) * L.ox, (H - ih) * L.oy, iw, ih); g.restore();
  } else {
    const gr = g.createRadialGradient(W / 2, H * 0.26, 10, W / 2, H * 0.26, H * 0.95);
    gr.addColorStop(0, z.grad[0]); gr.addColorStop(0.35, z.grad[1]); gr.addColorStop(1, z.grad[2]);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }
  for (const p of L.props) {
    const pi = IMG[p.img]; if (!pi) continue;
    const sz = p.size * W;
    g.save(); g.globalAlpha = p.a; g.translate(p.x * W, p.y * H); g.rotate(p.rot); g.drawImage(pi, -sz / 2, -sz / 2, sz, sz); g.restore();
  }
  if (L.ta > 0) {
    g.globalCompositeOperation = 'color'; g.globalAlpha = L.ta; g.fillStyle = `rgb(${L.hue})`; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  backdropKey = key;
  return c;
}

function drawVortex(z, L) {
  const st = L ? L.vstyle : 0, zs = (1 + curZone * 0.12) * (L ? L.vs : 1), x = vp.x, y = vp.y;
  const pulse = (1 + Math.sin(time * 3) * 0.04) * zs;
  additive(() => { drawGlow(z.halo, x, y, 210 * zs); drawGlow(z.core, x, y, 80 * zs); });
  if (st === 1) { // estrella lejana: sin anillos, con destellos
    ctx.fillStyle = '#fff8f0'; ctx.beginPath(); ctx.arc(x, y, 15 * pulse, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(${z.core},0.55)`; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) { const a = time * 0.15 + i * Math.PI / 4, l = (i % 2 ? 60 : 120) * zs; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * l, y - Math.sin(a) * l); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke(); }
    return;
  }
  ctx.save(); ctx.translate(x, y);
  if (st === 2) { // agujero negro con disco de acreción
    ctx.save(); ctx.rotate(L.vrot); ctx.scale(1, 0.3); ctx.strokeStyle = z.ring; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(0, 0, 76 * pulse, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#fff4e0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 60 * pulse, 0, TAU); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#02040a'; ctx.beginPath(); ctx.arc(0, 0, 30 * pulse, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#fff4e0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 31 * pulse, 0, TAU); ctx.stroke();
  } else {
    if (st === 3) { ctx.rotate(L.vrot); ctx.scale(1, 0.42); } // galaxia inclinada
    ctx.fillStyle = '#fff8f0'; ctx.beginPath(); ctx.arc(0, 0, 24 * pulse, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = z.ring; ctx.lineWidth = 4;
  ctx.setLineDash([22, 12]); ctx.lineDashOffset = -time * 40 * (1 + curZone * 0.5);
  ctx.beginPath(); ctx.arc(0, 0, 42 * pulse, 0, TAU); ctx.stroke();
  ctx.lineWidth = 2.5; ctx.setLineDash([8, 16]); ctx.lineDashOffset = time * 60;
  ctx.beginPath(); ctx.arc(0, 0, 56 * pulse, 0, TAU); ctx.stroke();
  if (curZone >= 1) { ctx.lineWidth = 1.5; ctx.setLineDash([3, 10]); ctx.lineDashOffset = -time * 90; ctx.beginPath(); ctx.arc(0, 0, 72 * pulse, 0, TAU); ctx.stroke(); }
  if (curZone >= 2) { ctx.lineWidth = 3; ctx.setLineDash([40, 30]); ctx.lineDashOffset = time * 120; ctx.beginPath(); ctx.arc(0, 0, 90 * pulse, 0, TAU); ctx.stroke(); }
  if (curZone >= 3) { ctx.lineWidth = 2; ctx.setLineDash([4, 22]); ctx.lineDashOffset = -time * 150; ctx.beginPath(); ctx.arc(0, 0, 108 * pulse, 0, TAU); ctx.stroke(); }
  if (curZone >= 4) { ctx.lineWidth = 5; ctx.setLineDash([70, 50]); ctx.lineDashOffset = time * 60; ctx.beginPath(); ctx.arc(0, 0, 126 * pulse, 0, TAU); ctx.stroke(); }
  ctx.setLineDash([]); ctx.restore();
}

// Ambiente: partículas baratas que dependen solo del tiempo (motas, ascuas, esporas, polvo, niebla, tormenta).
function drawAmbient(L) {
  const k = L.amb; if (!k || k === 'none') return;
  const rnd = i => { const v = Math.sin(i * 127.1 + L.seed * 311.7) * 43758.5453; return v - Math.floor(v); };
  if (k === 'fog') {
    additive(() => {
      for (let i = 0; i < 5; i++) { const x = (rnd(i) * W + time * (8 + rnd(i + 9) * 10)) % (W + 400) - 200; ctx.globalAlpha = 0.1 + 0.04 * Math.sin(time * 0.5 + i); drawGlow(L.hue, x, rnd(i + 20) * H, 240 + rnd(i + 40) * 120); }
      ctx.globalAlpha = 1;
    });
    return;
  }
  if (k === 'dust') {
    ctx.lineCap = 'round'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 34; i++) {
      const sp = 0.5 + rnd(i + 100), x = (rnd(i) * W + time * 150 * sp) % (W + 60) - 30, y = (rnd(i + 50) * H + time * 210 * sp) % (H + 60) - 30;
      ctx.strokeStyle = `rgba(210,210,220,${0.12 + 0.2 * rnd(i + 7)})`; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 7 * sp, y - 10 * sp); ctx.stroke();
    }
    return;
  }
  if (k === 'storm') {
    const per = 3.4, t = (time + L.seed) % per, n = Math.floor((time + L.seed) / per);
    if (t < 0.24) {
      const a = 1 - t / 0.24; ctx.fillStyle = `rgba(${L.hue},${0.1 * a})`; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = `rgba(255,255,255,${0.8 * a})`; ctx.lineWidth = 2; ctx.beginPath();
      let x = rnd(n) * W, y = safeTop + 80; ctx.moveTo(x, y);
      for (let i = 0; i < 7; i++) { x += (rnd(n * 9 + i) - 0.5) * 90; y += H * 0.07; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  }
  const col = k === 'embers' ? '255,150,60' : k === 'spores' ? '170,255,110' : L.hue, N = k === 'storm' ? 14 : 26;
  additive(() => {
    for (let i = 0; i < N; i++) {
      let x = rnd(i) * W, y = rnd(i + 50) * H; const sp = 0.5 + rnd(i + 100);
      if (k === 'embers') { y = H - ((y + time * 45 * sp) % (H + 40)); x += Math.sin(time * 1.3 + i) * 14; }
      else if (k === 'spores') { y = (y + time * 12 * sp) % (H + 40) - 20; x += Math.sin(time * 0.7 + i * 2) * 26; }
      else { x += Math.sin(time * 0.4 + i) * 20; y += Math.cos(time * 0.3 + i * 1.7) * 20; }
      ctx.globalAlpha = 0.45 * (0.5 + 0.5 * Math.sin(time * 2 + i * 3));
      drawGlow(col, x, y, 6 + rnd(i + 150) * 8);
    }
    ctx.globalAlpha = 1;
  });
}

// ───────────────────────── generación del piso ─────────────────────────
// Reparte los encuentros sin repetir dentro del piso: cada sala de combate es de un tipo distinto.
function assignEncounters(rooms, n, dist) {
  const z = zoneOfSector(n), types = POOLS[z].map(p => p[0]);
  const ok = id => { const e = ENCOUNTERS[id]; return (e.min || 1) <= n && (!e.req || e.req.some(t => types.includes(t))) && (!e.types || e.types.some(t => types.includes(t))); };
  const combats = rooms.filter(r => r.type === 'combat').sort((a, b) => dist.get(b) - dist.get(a));
  if (combats.length > 2 && Math.random() < (n === 1 ? 0.5 : 0.85)) {
    const m = combats.shift(); m.type = 'mini'; m.enc = { id: 'mini', name: MINIBOSSES[z].name, sub: '' };
  }
  let bag = [];
  const monoLeft = shuffle(types.slice());
  for (const r of shuffle(combats)) {
    if (!bag.length) bag = Object.keys(ENCOUNTERS).filter(ok);
    const id = wpick(bag, k => ENCOUNTERS[k].w), E = ENCOUNTERS[id];
    bag.splice(bag.indexOf(id), 1);
    r.enc = { id, name: E.name, sub: E.sub };
    if (id === 'mono') { const t = monoLeft.pop() || pick(types); r.enc.name = 'Escuadrón de ' + ENAME[t]; r.waves = makeWaves(n, false, [t], 1.1); }
    else if (E.timer) { r.timer = E.timer + (id === 'survive' ? Math.min(8, n) : 0); r.waves = []; }
    else r.waves = makeWaves(n, false, E.types, E.mult || 1);
    if (id === 'mines') r.mineN = 8 + Math.min(6, n);
    r.astRate = id === 'patrol' ? pick([0, 1, 1, 2]) : id === 'mono' ? pick([0, 0, 1]) : 0;
  }
}

// Laberinto en árbol sobre una cuadrícula: cada sala nueva toca exactamente a una ya existente,
// así las salas adyacentes siempre están conectadas y los extremos sirven para las salas especiales.
function genFloor(n) {
  const target = Math.min(16, 9 + n);
  let rooms, leaves, dist;
  const at = (x, y) => rooms.find(r => r.gx === x && r.gy === y);
  const nbs = (x, y) => Object.values(DIRS).map(d => at(x + d[0], y + d[1])).filter(Boolean);
  for (let attempt = 0; attempt < 60; attempt++) {
    rooms = [{ id: 0, gx: 0, gy: 0 }];
    let guard = 0;
    while (rooms.length < target && guard++ < 600) {
      const base = pick(rooms), d = pick(Object.values(DIRS)), x = base.gx + d[0], y = base.gy + d[1];
      if (Math.abs(x) > 3 || Math.abs(y) > 3 || at(x, y) || nbs(x, y).length > 1) continue;
      rooms.push({ id: rooms.length, gx: x, gy: y });
    }
    dist = new Map([[rooms[0], 0]]);
    const q = [rooms[0]];
    while (q.length) { const r = q.shift(); for (const o of nbs(r.gx, r.gy)) if (!dist.has(o)) { dist.set(o, dist.get(r) + 1); q.push(o); } }
    leaves = rooms.filter(r => r.id && nbs(r.gx, r.gy).length === 1);
    if (rooms.length === target && leaves.length >= 3) break;
  }
  for (const r of rooms) Object.assign(r, { type: 'combat', doors: {}, objs: [], pickups: [], visited: false, seen: false, cleared: false, waveI: 0 });
  rooms[0].type = 'start';
  leaves.sort((a, b) => dist.get(b) - dist.get(a));
  const boss = leaves.shift(); boss.type = 'boss';
  // salas especiales: las fijas de cada piso y una o dos rarezas distintas cada vez
  const wanted = ['treasure', 'shop'];
  const rares = shuffle(RARE_ROOMS.slice()).slice(0, n >= 3 ? 2 : 1);
  wanted.push(rares.shift());
  if (n >= 2) wanted.push('repair');
  wanted.push('event');
  if (rares.length) wanted.push(rares.shift());
  if (n >= 2) wanted.push('challenge');
  if (n >= 5) wanted.push('event');
  const spots = shuffle(leaves).concat(shuffle(rooms.filter(r => r.type === 'combat' && !leaves.includes(r))));
  for (const t of wanted) {
    const r = spots.shift();
    if (!r || rooms.filter(o => o.type === 'combat').length <= 4) break;
    r.type = t; r.leaf = leaves.includes(r);
  }
  // portales
  for (const r of rooms) for (const k in DIRS) { const o = at(r.gx + DIRS[k][0], r.gy + DIRS[k][1]); if (o) r.doors[k] = { to: o.id }; }
  // la cámara de reliquia se cierra con llave a partir del piso 2 (solo si es un extremo, para no bloquear el camino)
  if (n >= 2) for (const r of rooms) if (r.type === 'treasure' && r.leaf) { const k = Object.keys(r.doors)[0], o = rooms[r.doors[k].to]; o.doors[DIRS[k][2]].lock = true; r.doors[k].lock = true; }
  // sala secreta: una celda vacía pegada a varias salas, con los portales ocultos
  let best = null, bn = 0;
  for (let x = -4; x <= 4; x++) for (let y = -4; y <= 4; y++) {
    if (at(x, y)) continue;
    const ns = nbs(x, y);
    if (!ns.length || ns.some(o => o.type === 'boss')) continue;
    const score = ns.length + Math.random() * 0.9;
    if (score > bn) { bn = score; best = [x, y]; }
  }
  if (best) {
    const s = { id: rooms.length, gx: best[0], gy: best[1], type: 'secret', doors: {}, objs: [], pickups: [], visited: false, seen: false, cleared: true, waveI: 0 };
    rooms.push(s);
    for (const k in DIRS) { const o = at(s.gx + DIRS[k][0], s.gy + DIRS[k][1]); if (o && o !== s) { s.doors[k] = { to: o.id }; o.doors[DIRS[k][2]] = { to: s.id, hidden: true }; } }
  }
  // contenido
  assignEncounters(rooms, n, dist);
  const OBJ = { treasure: ['pedestal', 0.5], shop: ['merchant', 0.42], repair: ['station', 0.46], event: ['anomaly', 0.46], shrine: ['altar', 0.46], forge: ['forge', 0.46], gamble: ['roulette', 0.46], wreck: ['wreck', 0.44] };
  const hues = shuffle(HUES.slice());
  for (const r of rooms) {
    if (r.type === 'challenge') { r.waves = makeWaves(n, true); r.astRate = pick([0, 1, 2]); r.enc = { id: 'challenge', name: 'Desafío', sub: 'ENEMIGOS DE ÉLITE · COFRE ASEGURADO' }; }
    else if (r.type !== 'combat' && r.type !== 'boss' && r.type !== 'mini') r.cleared = true;
    if (OBJ[r.type]) r.objs.push({ kind: OBJ[r.type][0], x: W / 2, fy: OBJ[r.type][1] });
    if (r.type === 'secret') r.objs.push({ kind: 'chest', x: W / 2, fy: 0.46, rich: true, secret: true });
    r.look = makeLook(r, n, hues);
  }
  return { n, rooms };
}

function revealFloor(secrets) {
  for (const r of run.floor.rooms) {
    if (r.type === 'secret' && !secrets) continue;
    r.seen = true;
    if (r.type === 'secret') for (const o of run.floor.rooms) for (const k in o.doors) if (o.doors[k].to === r.id) o.doors[k].hidden = false;
  }
}

function doorPos(dir) {
  if (dir === 'N') return { x: W / 2, y: safeTop + 134 };
  if (dir === 'S') return { x: W / 2, y: H - 64 };
  return { x: dir === 'W' ? 50 : W - 50, y: H * 0.6 };
}

function enterFloor(n) {
  const prevZone = run.floor ? zoneOfSector(run.sector) : -1;
  run.sector = n; run.floor = genFloor(n); run.roomsCleared = 0; run.room = null;
  if (run.stats.scanner) revealFloor(true);
  setZone(zone());
  enterRoom(run.floor.rooms[0], null);
  player.x = player.tx = W / 2; player.y = player.ty = H * 0.72;
  const z = zone();
  run.banner = z !== prevZone ? { text: 'ZONA ' + (z + 1), sub: ZONES[z].name.toUpperCase() + ' · PISO ' + n, t: 2.8 } : { text: 'PISO ' + n, sub: ZONES[z].name.toUpperCase(), t: 2.4 };
}

const ROOM_SUB = { secret: '¡LA HAS ENCONTRADO!', shrine: 'PODER A CAMBIO DE VIDA', forge: 'REFUERZA TUS MEJORAS', gamble: 'PRUEBA TU SUERTE', wreck: 'BOTÍN… O TRAMPA',
  armory: 'ELIGE UNA · LAS DEMÁS SE PIERDEN', vault: 'DISPARA A LAS GEODAS', treasure: 'ELIGE UNA RELIQUIA', repair: 'REPARA TU CASCO' };

function enterRoom(room, fromDir) {
  if (run.room) run.room.pickups = pickups.filter(p => !p.dead);
  clearField();
  run.room = room; room.seen = true;
  const first = !room.visited; room.visited = true;
  for (const k in room.doors) { const d = room.doors[k]; if (!d.hidden) run.floor.rooms[d.to].seen = true; }
  pickups = room.pickups; room.pickups = [];
  run.node = room.type === 'challenge' ? 'elite' : room.type;
  run.queue = []; run.queueT = 0; run.waveT = 0.9; run.sectorT = 0; run.astT = 1; run.boss = null; run.bossSpawned = false; run.clearAt = 0;
  run.doorArmed = false; run.portalK = room.cleared ? 1 : 0;
  applyLook(); warpTarget = room.look.warp;
  if (fromDir) {
    const back = DIRS[fromDir][2], p = doorPos(back);
    if (room.doors[back]) room.doors[back].hidden = false;
    player.x = p.x + (back === 'W' ? 90 : back === 'E' ? -90 : 0); player.y = p.y + (back === 'N' ? 90 : back === 'S' ? -90 : 0);
    player.tx = player.x; player.ty = player.y;
    if (drag) { drag.sx = player.x; drag.sy = player.y; drag.px = drag.lx; drag.py = drag.ly; }
  }
  player.inv = Math.max(player.inv, 0.9);
  for (const o of room.objs) o.armed = false;
  if (!room.cleared) {
    Sound.door();
    if (room.enc && room.type !== 'mini') run.banner = { text: room.enc.name.toUpperCase(), sub: room.enc.sub, t: 1.9 };
    if (room.timer) { room.tLeft = room.timer; room.thr = 3; room.next = wpick(POOLS[zone()], p => p[2]); }
    if (room.mineN) for (let i = 0, g = 0; i < room.mineN && g < 200; g++) {
      const x = rand(40, W - 40), y = rand(safeTop + 150, H * 0.84);
      if (d2(x, y, player.x, player.y) < 150 * 150) continue;
      const m = spawnEnemy('mine', { x, y }); m.life = 999; m.armT = 1.2; m.still = true; i++;
    }
  } else if (first && room.type !== 'start') {
    run.banner = { text: ROOMS[room.type].name.toUpperCase(), sub: ROOM_SUB[room.type] || '', t: 1.8 };
    if (room.type === 'secret') { Sound.relic(); for (let i = 0; i < 14; i++) pickups.push({ kind: 'cry', x: W / 2 + rand(-130, 130), y: H * 0.46 + rand(-120, 120), vx: 0, vy: 0, val: 2, t: 0, still: true }); }
    if (room.type === 'armory') {
      const us = rollUpgrades(3, true);
      us.forEach((u, i) => room.objs.push({ kind: 'offer', u, x: W * (0.5 + (i - (us.length - 1) / 2) * 0.31), fy: 0.42 }));
    }
    if (room.type === 'vault') for (let i = 0; i < 9; i++) {
      spawnRock(W * (0.16 + (i % 5) * 0.17 + (i >= 5 ? 0.085 : 0)), H * (i >= 5 ? 0.5 : 0.38) + rand(-14, 14), rand(26, 34), 0, 0, 'ast_crystal');
      const g = enemies[enemies.length - 1]; g.geode = true; g.vr = rand(-0.4, 0.4); g.hp = 34 * diff();
    }
  }
}

// salas contrarreloj (lluvia de asteroides, emboscada): los enemigos llegan sin parar hasta que se agota el tiempo
function updateTimedRoom(room, dt) {
  const n = run.sector, belt = room.enc.id === 'belt';
  room.tLeft -= dt;
  run.astT -= dt;
  if (run.astT <= 0) { run.astT = belt ? rand(0.3, 0.55) : rand(2.5, 3.5); spawnAsteroid(belt && Math.random() < 0.35); }
  const ships = enemies.reduce((k, e) => k + (!e.dead && e.type !== 'ast' && e.type !== 'mine' ? 1 : 0), 0);
  if (ships < 9 + n) room.thr += (4.5 + n * 1.9) / (belt ? 30 : 11) * dt;
  if (room.thr >= room.next[1]) { room.thr -= room.next[1]; spawnByName(room.next[0]); room.next = wpick(POOLS[zone()], p => p[2]); }
  if (room.tLeft <= 0) roomClear();
}

function roomLabel() {
  const room = run.room, e = room.enc;
  if (room.type === 'start' || room.type === 'boss') return '';
  if (room.cleared) return ((e && room.type !== 'mini' ? e.name : ROOMS[room.type].name) + ' ✓').toUpperCase();
  if (!e) return '';
  if (room.timer) return `${e.name.toUpperCase()} · ${Math.max(0, Math.ceil(room.tLeft))} s`;
  if (room.type === 'mini') return 'MINIJEFE';
  return `${e.name.toUpperCase()} · OLEADA ${Math.max(1, Math.min(room.waveI, room.waves.length))}/${room.waves.length}`;
}

function roomClear() {
  const room = run.room;
  if (room.cleared) return;
  room.cleared = true; run.roomsCleared++; run.portalK = 0;
  for (const e of enemies) if (!e.dead) { e.dead = true; explode(e.x, e.y, '255,150,70', 8, 160, e.r); }
  eBullets.length = 0; beams.length = 0;
  run.vacuumT = 2.5; Sound.door(); Sound.power();
  texts.push({ x: W / 2, y: H * 0.42, text: 'SALA DESPEJADA', life: 1.3, color: '#dff6ff', size: 22 });
  gainXp(3 + run.sector * 2);
  const cx = W / 2, cy = H * 0.45, E = room.enc && ENCOUNTERS[room.enc.id];
  if (room.type === 'challenge' || room.ambush) { room.ambush = false; room.objs.push({ kind: 'chest', x: cx, fy: room.type === 'wreck' ? 0.64 : 0.45, rich: true, armed: false }); }
  else if (E && E.chest) room.objs.push({ kind: 'chest', x: cx, fy: 0.45, armed: false });
  else {
    const r = Math.random();
    if (r < 0.14) pickups.push({ kind: 'heart', x: cx, y: cy, vx: 0, vy: 0, t: 0, still: true });
    else if (r < 0.23) pickups.push({ kind: 'key', x: cx, y: cy, vx: 0, vy: 0, t: 0, still: true });
    else if (r < 0.33) room.objs.push({ kind: 'chest', x: cx, fy: 0.45, armed: false });
  }
}

function miniClear() {
  const room = run.room;
  room.cleared = true; run.roomsCleared++; run.vacuumT = 3; run.portalK = 0; Sound.door();
  run.banner = { text: 'MINIJEFE DERROTADO', sub: 'ELIGE TU MEJORA ÉPICA', t: 2.2 };
  pickups.push({ kind: 'heart', x: W / 2, y: H * 0.4, vx: 0, vy: 0, t: 0, still: true });
  openUpgrade('epic');
}

function bossClear() {
  const room = run.room;
  room.cleared = true; run.roomsCleared++; run.portalK = 0;
  run.vacuumT = 4;
  if (run.sector >= MAX_SECTOR) { gameOver(true); return; }
  room.objs.push({ kind: 'portal', x: vp.x, fy: vp.y / H, armed: true });
  run.banner = { text: 'GUARDIÁN DERROTADO', sub: 'ENTRA EN LA GRIETA PARA DESCENDER', t: 2.8 };
  // los jefes mayores (pisos pares) dejan una reliquia; los menores, un cofre
  if (run.sector % 2 === 0) openUpgrade('relic');
  else room.objs.push({ kind: 'chest', x: W / 2, fy: 0.62, rich: true, armed: false });
}

// el pecio puede ser una trampa: la sala se sella y hay que sobrevivir a dos oleadas
function triggerAmbush() {
  const room = run.room;
  room.cleared = false; room.ambush = true; room.waves = makeWaves(run.sector, false).slice(0, 2); room.waveI = 0;
  room.enc = { id: 'ambush', name: 'Emboscada', sub: '' };
  run.queue = []; run.waveT = 1.2; run.sectorT = 0; run.portalK = 0;
}

function useObj(o) {
  const ox = o.x, oy = o.fy * H;
  if (o.kind === 'pedestal') { o.used = true; openUpgrade('relic'); }
  else if (o.kind === 'merchant') openShop(run.room);
  else if (o.kind === 'anomaly') { o.used = true; openEvent(); }
  else if (o.kind === 'altar' || o.kind === 'forge' || o.kind === 'wreck') { o.used = true; openEvent(RARE_EVENTS[o.kind](o), ROOMS[run.room.type].ico); }
  else if (o.kind === 'roulette') openEvent(RARE_EVENTS.roulette(o), ROOMS.gamble.ico);
  else if (o.kind === 'offer') {
    for (const q of run.room.objs) if (q.kind === 'offer') q.used = true;
    o.taken = true; applyUpgrade(o.u); Sound.relic(); explode(ox, oy, hexRgb(RARITY[o.u.r].color), 30, 280, 24); shake = 6;
    texts.push({ x: ox, y: oy - 50, text: o.u.ico + ' ' + o.u.name.toUpperCase(), life: 1.6, color: RARITY[o.u.r].color, size: 16 });
  } else if (o.kind === 'station') {
    o.used = true;
    const heal = Math.round(player.maxHp * 0.4); player.hp = Math.min(player.maxHp, player.hp + heal); player.shield = Math.max(player.shield, player.maxShield);
    Sound.power(); explode(ox, oy, '62,240,160', 30, 260, 30); toast(`Casco reparado +${heal}`);
  } else if (o.kind === 'chest') {
    o.used = true; Sound.relic(); explode(ox, oy, '255,215,110', 26, 240, 20); shake = 6;
    const n = irand(10, 18) + run.sector * 2 + (o.rich ? 12 : 0);
    for (let i = 0; i < n / 2; i++) dropCrystal(ox, oy, 2);
    const r = Math.random();
    if (o.secret && r < 0.45) { toast('¡Reliquia en el cofre!'); setTimeout(() => { if (state === 'play') openUpgrade('relic'); }, 500); }
    else if (o.rich) { toast(giveRandom(r < 0.5 ? 'epic' : 'rare')); pickups.push({ kind: 'heart', x: ox, y: oy, vx: rand(-60, 60), vy: -120, t: 0 }); }
    else if (r < 0.3) pickups.push({ kind: 'key', x: ox, y: oy, vx: rand(-60, 60), vy: -120, t: 0 });
    else if (r < 0.75) pickups.push({ kind: 'heart', x: ox, y: oy, vx: rand(-60, 60), vy: -120, t: 0 });
    else for (let i = 0; i < 8; i++) dropCrystal(ox, oy, 2);
  } else if (o.kind === 'portal') { o.used = true; run.trans = { t: 0, floor: run.sector + 1, swapped: false, x: ox, y: oy, rgb: '255,255,255' }; Sound.evo(); warpTarget = 5; }
}

function updateRoomLogic(dt) {
  const room = run.room;
  if (room.cleared) run.portalK = Math.min(1, (run.portalK || 0) + dt * 2);
  // objetos: se activan al volar sobre ellos (hay que salir y volver a entrar para repetir)
  if (room.cleared) for (const o of room.objs) {
    if (o.used) continue;
    const near = d2(player.x, player.y, o.x, o.fy * H) < (o.kind === 'portal' || o.kind === 'offer' ? 50 * 50 : 60 * 60);
    if (!near) { o.armed = true; continue; }
    if (o.armed) { o.armed = false; useObj(o); if (state !== 'play' || run.trans || !room.cleared) return; }
  }
  // portales
  let nearAny = false;
  for (const dir in room.doors) {
    const d = room.doors[dir], p = doorPos(dir);
    if (d2(player.x, player.y, p.x, p.y) > 46 * 46) { d.dwell = 0; continue; }
    nearAny = true;
    if (!room.cleared || !run.doorArmed) continue;
    d.dwell = (d.dwell || 0) + dt;
    if (d.hidden) {
      if (d.dwell > 0.5) { d.hidden = false; d.dwell = 0; run.floor.rooms[d.to].seen = true; explode(p.x, p.y, '255,255,255', 30, 300, 20); shake = 10; Sound.boom(false); toast('¡Un portal oculto! Sala secreta'); }
      continue;
    }
    if (d.dwell < 0.2) continue;
    if (d.lock) {
      if (run.keys > 0) { run.keys--; d.lock = false; const o = run.floor.rooms[d.to]; for (const k in o.doors) if (o.doors[k].to === room.id) o.doors[k].lock = false; Sound.relic(); explode(p.x, p.y, '255,215,110', 20, 220, 16); toast('Portal abierto con una llave'); }
      else if (!d.warned || time - d.warned > 2.5) { d.warned = time; toast('Necesitas una llave ⚷'); }
      d.dwell = 0; continue;
    }
    run.trans = { dir, to: d.to, t: 0, swapped: false, x: p.x, y: p.y, rgb: portalRgb(run.floor.rooms[d.to]) }; Sound.door();
    explode(p.x, p.y, run.trans.rgb, 18, 240, 14);
    return;
  }
  if (!nearAny) run.doorArmed = true;
}

// ───────────────────────── dibujo de sala ─────────────────────────
const portalRgb = dest => (dest.type === 'combat' || dest.type === 'start' ? ZONES[zone()].core : hexRgb(ROOMS[dest.type].color));

// Los pasos entre salas son portales flotantes: sellados durante el combate, se abren en espiral al despejar.
function drawPortals() {
  const room = run.room, zc = ZONES[zone()], k = run.portalK == null ? 1 : run.portalK, open = 1 - (1 - k) * (1 - k);
  ctx.strokeStyle = `rgba(${zc.halo},0.14)`; ctx.lineWidth = 2;
  ctx.strokeRect(5, safeTop + 84, W - 10, H - safeTop - 90);
  for (const dir in room.doors) {
    const d = room.doors[dir], p = doorPos(dir), ph = p.x * 0.05 + p.y * 0.03;
    if (d.hidden) {
      if (room.cleared) additive(() => { ctx.globalAlpha = 0.16 + 0.12 * Math.sin(time * 3 + ph); drawGlow('255,255,255', p.x + Math.sin(time * 2 + ph) * 5, p.y, 15); ctx.globalAlpha = 1; });
      continue;
    }
    const dest = run.floor.rooms[d.to], info = ROOMS[dest.type], shut = !room.cleared;
    const rgb = shut ? '150,165,195' : d.lock ? '255,215,110' : portalRgb(dest);
    const R = shut ? 15 : 15 + 23 * open, near = !shut && d2(player.x, player.y, p.x, p.y) < 110 * 110;
    if (!shut) additive(() => { ctx.globalAlpha = 0.5 + 0.2 * Math.sin(time * 4 + ph); drawGlow(rgb, p.x, p.y, R * (near ? 3.2 : 2.6)); ctx.globalAlpha = 1; });
    sprite('gate', p.x, p.y, R * 3.05, shut ? ph : time * 0.3 + ph, shut ? 0.4 : 1);
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, R);
    g.addColorStop(0, shut ? 'rgba(6,8,16,0.8)' : 'rgba(3,5,14,0.96)'); g.addColorStop(0.72, `rgba(${rgb},${shut ? 0.1 : 0.4})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, TAU); ctx.fill();
    if (shut) {
      ctx.strokeStyle = `rgba(${rgb},0.45)`; ctx.lineWidth = 1.5; ctx.setLineDash([4, 5]); ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    } else {
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a0 = time * (2.4 + i * 0.9) * (i % 2 ? -1 : 1) + ph + i * 2;
        ctx.strokeStyle = `rgba(${rgb},${0.95 - i * 0.22})`; ctx.lineWidth = 3.2 - i * 0.7;
        ctx.beginPath(); ctx.arc(p.x, p.y, R * (0.9 - i * 0.24), a0, a0 + 2.3); ctx.stroke();
      }
      additive(() => { for (let i = 0; i < 4; i++) { const a = time * 1.6 + i * TAU / 4 + ph; drawGlow(rgb, p.x + Math.cos(a) * R * 1.3, p.y + Math.sin(a) * R * 1.3, 7); } });
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `700 ${shut ? 11 : 17}px ${FONT}`; ctx.fillStyle = shut ? `rgba(${rgb},0.7)` : '#ffffff';
    if (shut) ctx.fillText('✕', p.x, p.y + 1);
    else if (d.lock) ctx.fillText('⚷', p.x, p.y + 1);
    else if (info.ico && open > 0.6) ctx.fillText(info.ico, p.x, p.y + 1);
    // nombre del destino cuando se conoce
    if (!shut && open > 0.9) {
      const name = d.lock ? 'NECESITA LLAVE' : dest.type === 'combat' ? (dest.visited ? (dest.cleared ? 'DESPEJADA' : '') : '') : dest.type === 'start' ? 'ENTRADA' : info.name.toUpperCase();
      if (name) {
        ctx.font = `700 10px ${FONT}`; ctx.fillStyle = `rgba(${rgb},${dest.visited ? 0.6 : 1})`;
        ctx.textAlign = dir === 'W' ? 'left' : dir === 'E' ? 'right' : 'center';
        const lx = dir === 'W' ? 8 : dir === 'E' ? W - 8 : p.x, ly = p.y + (dir === 'S' ? -R - 16 : R + 16);
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(2,6,14,0.85)'; ctx.lineJoin = 'round'; ctx.strokeText(name, lx, ly);
        ctx.fillText(name, lx, ly);
      }
    }
  }
}

function wrapText(text, x, y, maxW, lh, maxLines) {
  const words = text.split(' '); let line = '', n = 0;
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, y + n * lh); line = w; if (++n >= maxLines) return; }
    else line = t;
  }
  if (line) ctx.fillText(line, x, y + n * lh);
}

const OBJ_INFO = {
  pedestal: { glow: '255,215,110', size: 120, label: 'RELIQUIA' }, merchant: { glow: '69,230,255', size: 150, label: 'MERCADER' },
  station: { glow: '62,240,160', size: 150, label: 'REPARAR' }, anomaly: { glow: '200,139,255', size: 0, label: 'ANOMALÍA' },
  chest: { glow: '255,215,110', size: 74, label: 'COFRE' }, altar: { glow: '255,70,80', size: 140, label: 'ALTAR' },
  forge: { glow: '255,150,60', size: 156, label: 'FORJA' }, roulette: { glow: '230,120,255', size: 146, label: 'RULETA' },
  wreck: { glow: '150,190,220', size: 200, label: 'PECIO' },
};
function drawObjs() {
  for (const o of run.room.objs) {
    const x = o.x, y = o.fy * H + Math.sin(time * 2 + x) * 4, dim = o.used ? 0.35 : 1;
    if (o.kind === 'portal') {
      additive(() => { drawGlow('255,255,255', x, y, 70 + Math.sin(time * 6) * 10); });
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.setLineDash([14, 10]); ctx.lineDashOffset = time * 90;
      ctx.beginPath(); ctx.arc(x, y, 104 + Math.sin(time * 3) * 6, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.textAlign = 'center'; ctx.font = `700 12px ${FONT}`; ctx.fillStyle = '#ffffff'; ctx.fillText('▼ DESCENDER ▼', x, y + 128);
      continue;
    }
    if (o.kind === 'offer') {
      if (o.used && !o.taken) continue;
      const rc = RARITY[o.u.r].color, rgb = hexRgb(rc);
      if (!o.used) additive(() => { ctx.globalAlpha = 0.55 + 0.2 * Math.sin(time * 3 + x); drawGlow(rgb, x, y, 62); ctx.globalAlpha = 1; });
      sprite('pedestal', x, y, 84, 0, dim);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha = dim;
      ctx.font = `700 24px ${FONT}`; ctx.fillStyle = '#ffffff'; ctx.fillText(o.u.ico, x, y - 2);
      if (!o.used) {
        ctx.font = `700 11px ${FONT}`; ctx.fillStyle = rc; wrapText(o.u.name.toUpperCase(), x, y + 56, 150, 13, 2);
        ctx.font = `600 10px ${FONT}`; ctx.fillStyle = 'rgba(225,240,255,0.92)'; wrapText(o.u.desc, x, y + 86, 150, 12, 4);
      }
      ctx.globalAlpha = 1;
      continue;
    }
    const I = OBJ_INFO[o.kind], glow = I.glow;
    if (!o.used) additive(() => { ctx.globalAlpha = 0.5 + 0.2 * Math.sin(time * 3); drawGlow(glow, x, y, o.kind === 'chest' ? 60 : 95); ctx.globalAlpha = 1; });
    if (o.kind === 'anomaly') {
      ctx.globalAlpha = dim; ctx.strokeStyle = '#c88bff'; ctx.lineWidth = 3; ctx.setLineDash([10, 8]); ctx.lineDashOffset = time * 40;
      ctx.beginPath(); ctx.arc(x, y, 34, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = `300 40px ${FONT}`; ctx.fillStyle = '#e6ccff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', x, y + 2); ctx.globalAlpha = 1;
    } else {
      const rot = o.kind === 'station' ? time * 0.15 : o.kind === 'roulette' ? time * (o.used ? 0.1 : 0.7) : o.kind === 'wreck' ? Math.sin(time * 0.3) * 0.08 : 0;
      if (!sprite(o.kind, x, y, I.size, rot, dim)) { ctx.fillStyle = `rgba(${glow},${dim})`; ctx.fillRect(x - 24, y - 24, 48, 48); }
      if (o.kind === 'pedestal' && !o.used) { additive(() => drawGlow('255,240,190', x, y - 6, 26 + Math.sin(time * 5) * 5)); ctx.font = `700 26px ${FONT}`; ctx.fillStyle = '#fff6d8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('☀', x, y - 6); }
    }
    if (!o.used) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `700 11px ${FONT}`; ctx.fillStyle = `rgba(${glow},0.9)`;
      ctx.fillText(I.label, x, y + (o.kind === 'chest' ? 50 : o.kind === 'wreck' ? 104 : 88));
    }
  }
}

function drawMinimap(x0, y0) {
  const rooms = run.floor.rooms.filter(r => r.seen || r.visited);
  if (!rooms.length) return;
  const cw = 17, ch = 12;
  let minX = 9, maxX = -9, minY = 9, maxY = -9;
  for (const r of rooms) { minX = Math.min(minX, r.gx); maxX = Math.max(maxX, r.gx); minY = Math.min(minY, r.gy); maxY = Math.max(maxY, r.gy); }
  const wd = (maxX - minX + 1) * cw, ht = (maxY - minY + 1) * ch, ox = x0 - wd, oy = y0;
  ctx.fillStyle = 'rgba(4,14,30,.55)'; ctx.fillRect(ox - 4, oy - 4, wd + 6, ht + 6);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `700 9px ${FONT}`;
  for (const r of rooms) {
    const x = ox + (r.gx - minX) * cw, y = oy + (r.gy - minY) * ch, info = ROOMS[r.type], cur = r === run.room;
    ctx.fillStyle = cur ? '#ffffff' : r.visited ? (r.cleared ? 'rgba(120,190,255,.75)' : 'rgba(255,110,110,.8)') : 'rgba(90,120,160,.35)';
    ctx.fillRect(x, y, cw - 2, ch - 2);
    if (!r.visited) { ctx.strokeStyle = info.color; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, cw - 3, ch - 3); }
    if (info.ico) { ctx.fillStyle = cur ? '#04203a' : r.visited ? '#04203a' : info.color; ctx.fillText(info.ico, x + (cw - 2) / 2, y + (ch - 2) / 2 + 0.5); }
  }
}
