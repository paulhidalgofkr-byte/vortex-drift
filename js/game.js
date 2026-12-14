'use strict';
/* (Este archivo se edita a mano; el script que lo generó está archivado en backup/.) */
/* VORTEX DRIFT — juego: fondo, entidades, IA, combate, bucle y render. */

// ───────────────────────── fondo: zonas + grieta + estelas ─────────────────────────
const streaks = [], stars = [];
let warp = 1, warpTarget = 1, curZone = 0, prevZone = 0, zoneFade = 1;
const newStreak = init => ({ a: rand(0, TAU), d: init ? rand(10, 900) : rand(5, 40), s: rand(0.5, 1.5), w: rand(1, 3.5), l: rand(30, 140), c: Math.random() < 0.7 ? 0 : 1 });
for (let i = 0; i < 60; i++) streaks.push(newStreak(true));
for (let i = 0; i < 90; i++) stars.push({ a: rand(0, TAU), d: rand(0, 900), s: rand(0.2, 0.6), z: rand(0.5, 1.8) });
function setZone(z) { if (z === curZone) return; prevZone = curZone; curZone = z; zoneFade = 0; Sound.setZone(z); }

function updateBg(dt) {
  warp += (warpTarget - warp) * Math.min(1, dt * 2);
  zoneFade = Math.min(1, zoneFade + dt * 0.6);
  const maxD = Math.hypot(W, H);
  for (let i = 0; i < streaks.length; i++) {
    const s = streaks[i]; s.d += dt * (40 + s.d * 1.4) * s.s * warp;
    if (s.d > maxD) streaks[i] = newStreak(false);
  }
  for (const s of stars) { s.d += dt * (10 + s.d * 0.35) * s.s * warp; if (s.d > maxD) { s.d = rand(0, 30); s.a = rand(0, TAU); } }
}
function drawZoneBg(zi, alpha) {
  const z = ZONES[zi], im = IMG[z.bg];
  ctx.globalAlpha = alpha;
  if (im) {
    const k = Math.max(W / im.width, H / im.height), iw = im.width * k, ih = im.height * k;
    ctx.drawImage(im, (W - iw) / 2, Math.min(0, vp.y - ih * 0.3), iw, ih);
  } else {
    const g = ctx.createRadialGradient(vp.x, vp.y, 10, vp.x, vp.y, H * 0.95);
    g.addColorStop(0, z.grad[0]); g.addColorStop(0.35, z.grad[1]); g.addColorStop(1, z.grad[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  ctx.globalAlpha = 1;
}
function drawBg() {
  // dentro de una partida cada sala tiene su propio fondo, su grieta y su ambiente
  const L = roomLook();
  if (L) { vp.x = W / 2 + L.vx * W; vp.y = H * L.vy; ctx.drawImage(roomBackdrop(), 0, 0, W, H); }
  else {
    vp.x = W / 2; vp.y = H * 0.26;
    ctx.fillStyle = '#040b18'; ctx.fillRect(0, 0, W, H);
    if (zoneFade < 1) { drawZoneBg(prevZone, 1); drawZoneBg(curZone, zoneFade); } else drawZoneBg(curZone, 1);
  }
  const z = ZONES[curZone];
  const v = ctx.createRadialGradient(vp.x, vp.y, 60, vp.x, H * 0.5, H * 0.9);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,4,12,${L ? L.dark : 0.55})`);
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#e6f2ff';
  for (const s of stars) {
    const x = vp.x + Math.cos(s.a) * s.d, y = vp.y + Math.sin(s.a) * s.d;
    ctx.globalAlpha = Math.min(1, s.d / 200) * 0.8; const sz = s.z * (0.5 + s.d / 600);
    ctx.fillRect(x, y, sz, sz);
  }
  ctx.globalAlpha = 1;
  ctx.lineCap = 'round';
  for (const s of streaks) {
    const k = 1 + s.d / 250, l = s.l * k * (0.6 + Math.min(2.5, warp) * 0.4);
    const c = Math.cos(s.a), sn = Math.sin(s.a);
    ctx.strokeStyle = `rgba(${z.streak[s.c]},${Math.min(1, s.d / 260) * 0.3})`;
    ctx.lineWidth = s.w * (0.3 + s.d / 450);
    ctx.beginPath(); ctx.moveTo(vp.x + c * s.d, vp.y + sn * s.d); ctx.lineTo(vp.x + c * (s.d + l), vp.y + sn * (s.d + l)); ctx.stroke();
  }
  drawVortex(z, L);
  if (L) drawAmbient(L);
}

// ───────────────────────── estado ─────────────────────────
let state = 'menu', time = 0, run = null, player = null, ship = SHIPS[save.ship] || SHIPS.falcon;
let enemies = [], pBullets = [], eBullets = [], particles = [], pickups = [], texts = [], missiles = [], rings = [], beams = [], bolts = [], wells = [];
let shake = 0, flash = 0, flashColor = '255,60,60', stateT = 0, drag = null, last = 0;
const keys = {};
const xpFor = lv => Math.round(14 + lv * 12 + lv * lv * 0.6);

function newRun(shipId) {
  ship = SHIPS[shipId]; save.ship = shipId; persist();
  const m = save.meta;
  player = { x: W / 2, y: H * 0.72, tx: W / 2, ty: H * 0.72, r: 20, vx: 0, maxHp: ship.hp + m.hull * 15, hp: 0, maxShield: ship.shield + m.shield * 15, shield: 0,
    shieldDelay: 0, inv: 0, fireT: 0, missileT: 1, novaT: 3, holeT: 4, droneAng: 0, droneFire: 0, tilt: 0, rapidT: 0, sideToggle: 0, reactT: 0, volley: 0 };
  player.hp = player.maxHp; player.shield = player.maxShield;
  run = { sector: 1, node: 'start', floor: null, room: null, crystals: 0, totalCrystals: 0, kills: 0, keys: 1, rerolls: m.reroll + ship.reroll, upgrades: {}, relics: [],
    level: 1, xp: 0, xpNeed: xpFor(1), pendingLv: 0, lvDelay: 0, lvShown: false, tier: 0, roomsCleared: 0, roomsTotal: 0,
    sectorT: 0, astT: 0, waveT: 0, queue: [], queueT: 0, boss: null, bossSpawned: false, banner: null, elapsed: 0, clearAt: 0, vacuumT: 0, trans: null, doorArmed: true, powerPop: 0, powerGain: 0,
    stats: { dmg: ship.dmg * (1 + 0.08 * m.guns), rate: ship.rate, bspeed: 950, multi: ship.multi, pierce: ship.pierce, bsize: 4, crit: ship.crit, critMult: 2,
      magnet: 90 + m.magnet * 25, missiles: 0, drones: 0, nova: 0, vamp: 0, regen: 0, side: 0, chain: 0, freeze: 0, burn: 0, overdrive: 0, luck: 0, thorns: 0, hole: 0,
      armor: ship.armor, dodge: ship.dodge, follow: ship.follow, shieldRegen: 1, ebSlow: 1, xpMult: 1 + 0.1 * m.xp, choices: 3, discount: 1, revive: 0, bounce: 0,
      rage: 0, scanner: 0, thermal: 0, tesla: 0, squad: 0, reactive: 0, executor: 0, horizon: 0, storm: 0 } };
  clearField();
  if (m.relic) applyRelic(pick(RELICS));
  enterFloor(1);
  setState('play');
}
function clearField() { enemies = []; pBullets = []; eBullets = []; pickups = []; missiles = []; rings = []; texts = []; beams = []; bolts = []; wells = []; }
const zone = () => zoneOfSector(run.sector);
const diff = () => Math.pow(1.8, run.sector - 1) * (run.node === 'elite' ? 1.3 : 1);
const upgCount = () => Object.values(run.upgrades).reduce((a, b) => a + b, 0) + run.relics.length;
// Índice de poder: resume el daño por segundo y el aguante de la nave en un número que el jugador ve crecer.
function power() {
  const s = run.stats;
  const dps = s.dmg * s.rate * (s.multi + s.side * 0.6) * (1 + s.crit * (s.critMult - 1)) * (1 + s.pierce * 0.15) + s.missiles * 40 + s.drones * 30 + s.nova * 35 + s.hole * 45;
  return Math.round(dps * (0.6 + (player.maxHp + player.maxShield) / 250));
}

// ───────────────────────── experiencia, niveles y evolución ─────────────────────────
function gainXp(n, raw) {
  if (!run || player.hp <= 0) return;
  run.xp += raw ? n : n * run.stats.xpMult;
  while (run.xp >= run.xpNeed) { run.xp -= run.xpNeed; run.level++; run.xpNeed = xpFor(run.level); run.pendingLv++; }
}
function levelUpFx() {
  run.lvDelay = 0.6; player.inv = Math.max(player.inv, 1.3);
  rings.push({ x: player.x, y: player.y, r: 10, max: 260, dmg: 0, hit: [], col: '255,225,130' });
  texts.push({ x: player.x, y: player.y - 50, text: '¡NIVEL ' + run.level + '!', life: 1.2, color: '#ffd76a', size: 24 });
  flash = 0.22; flashColor = '255,225,130'; Sound.levelup();
  const t = EVO_LEVELS.filter(l => run.level >= l).length;
  if (t > run.tier) evolveShip(run.tier + 1);
}
function evolveShip(t) {
  const s = run.stats, e = ship.evo[t - 1];
  run.tier = t; s.dmg *= 1.15; player.maxHp += 20; player.hp = Math.min(player.maxHp, player.hp + 40);
  e.fx(s, player);
  run.banner = { text: ship.name.toUpperCase() + (t === 1 ? ' MK II' : ' MK III'), sub: '¡EVOLUCIÓN! · ' + e.desc.toUpperCase(), t: 2.8 };
  explode(player.x, player.y, ship.engine, 80, 520, 30); explode(player.x, player.y, '255,255,255', 40, 300, 20);
  rings.push({ x: player.x, y: player.y, r: 10, max: 620, dmg: 60 * t + s.dmg * 4, hit: [], col: '255,255,255' });
  shake = 16; flash = 0.6; flashColor = '255,255,255'; Sound.evo(); run.lvDelay = 1.8; player.inv = 2.4;
}

// ───────────────────────── creación de entidades ─────────────────────────
function spawnAsteroid(fast) {
  const a = rand(0.25, Math.PI - 0.25);
  const size = rand(24, 42);
  const img = pick(ZONES[zone()].asts);
  enemies.push({ type: 'ast', img, x: vp.x + Math.cos(a) * 30, y: vp.y + Math.sin(a) * 30, a, sp: rand(70, 120) * (0.9 + run.sector * 0.04) * (fast ? 1.8 : 1), z: 0.1,
    size, r: size * 0.1, hp: 18 * diff() * (size / 32) * (img === 'ast_lava' ? 1.3 : 1), maxHp: 1, rot: rand(0, TAU), vr: rand(-1.5, 1.5), radial: true, flash: 0, t: 0 });
}
function spawnRock(x, y, size, vx, vy, img) {
  enemies.push({ type: 'ast', img, x, y, a: 0, vx, vy, z: 1, size, r: size, hp: 10 * diff(), rot: rand(0, TAU), vr: rand(-3, 3), radial: false, flash: 0, t: 0 });
}
function spawnEnemy(type, extra = {}) {
  const def = EDEF[type], elite = run.node === 'elite' && Math.random() < 0.45;
  const e = { type, x: rand(50, W - 50), y: -50, t: 0, flash: 0, ty: rand(H * 0.1, H * 0.32) + safeTop, r: def.r, cry: def.cry, elite, slowT: 0, burnT: 0, burnTick: 0, ...extra };
  e.hp = e.maxHp = def.hp * diff() * (elite ? 1.6 : 1);
  if (type === 'drone') { e.fireT = rand(1, 2.5); e.bx = e.x; e.life = rand(9, 13); }
  if (type === 'gunship') { e.fireT = rand(1.2, 2); e.tx = e.x; }
  if (type === 'interceptor') { e.phase = 'enter'; e.ang = Math.PI / 2; e.vx = 0; e.vy = 0; }
  if (type === 'miner') { e.ty = rand(H * 0.08, H * 0.2) + safeTop; e.vx = Math.random() < 0.5 ? -70 : 70; e.dropT = 1.2; }
  if (type === 'sniper') { e.ty = rand(H * 0.07, H * 0.18) + safeTop; e.phase = 'move'; e.cd = rand(0.8, 1.6); e.ang = Math.PI / 2; e.tx = e.x; }
  if (type === 'tank') { e.shield = e.shieldMax = 90 * diff(); e.fireT = 1.5; e.volley = 0; e.tx = e.x; e.ty = rand(H * 0.1, H * 0.22) + safeTop; }
  if (type === 'kamikaze') { e.phase = 'enter'; e.ang = Math.PI / 2; e.sp = 0; e.ty = rand(H * 0.1, H * 0.2) + safeTop; }
  if (type === 'mine') { e.armT = 0.6; e.fuse = 0; e.life = 12; }
  if (type === 'spitter') { e.fireT = rand(1, 2); e.tx = e.x; e.ty = rand(H * 0.1, H * 0.24) + safeTop; }
  if (type === 'bulb') { e.ty = rand(H * 0.14, H * 0.34) + safeTop; }
  if (type === 'larva') { e.sp = 130 + run.sector * 5 + rand(-15, 15); e.ang = Math.PI / 2; e.elite = false; }
  if (type === 'wraith') { e.cd = rand(1.2, 2); e.fade = 0; e.shot = false; }
  if (type === 'obelisk') { e.fireT = 1.5; e.shots = 0; e.rot = rand(0, TAU); e.ty = rand(H * 0.12, H * 0.26) + safeTop; }
  if (type === 'healer') { e.tx = e.x; e.ty = rand(H * 0.06, H * 0.14) + safeTop; }
  enemies.push(e);
  return e;
}
function spawnSwarm() {
  const n = irand(5, 7 + zone()), bx = rand(90, W - 90), ph = rand(0, TAU), amp = rand(50, 110);
  for (let i = 0; i < n; i++) spawnEnemy('swarm', { x: bx, y: -40 - i * 34, bx, ph: ph + i * 0.5, amp, vy: 150 + run.sector * 6 });
}
function spawnByName(t) {
  if (t === 'swarm') spawnSwarm();
  else if (t === 'larva') { const bx = rand(80, W - 80); for (let i = 0; i < 4; i++) spawnEnemy('larva', { x: bx + (i - 1.5) * 26, y: -30 - i * 12 }); }
  else spawnEnemy(t);
}
function spawnBoss(mini) {
  const def = mini ? MINIBOSSES[zone()] : BOSSES[run.sector], hp = (mini ? 520 * Math.pow(1.8, run.sector - 1) : def.hp) * (1 + 0.06 * save.meta.guns);
  let b;
  if (def.kind === 'rift') b = { type: 'rift', x: vp.x, y: vp.y, r: 62, patT: 2.5, grow: 0, sweep: null };
  else b = { type: 'boss', kind: def.kind, def, img: def.img, size: def.size, x: W / 2, y: -170, r: def.r, patT: 2.2, dash: null, off: 0 };
  Object.assign(b, { boss: true, mini: !!mini, name: def.name, hp, maxHp: hp, t: 0, enter: true, pat: 0, spiralT: 0, spiralFire: 0, flash: 0, cry: mini ? 12 + run.sector * 4 : 30 + run.sector * 8, slowT: 0, burnT: 0, burnTick: 0 });
  run.boss = b; enemies.push(b);
  run.banner = { text: def.name, sub: mini ? 'MINIJEFE · SUELTA UNA MEJORA ÉPICA' : 'DESTRÚYELO PARA ABRIR LA GRIETA', t: 2.6 };
  shake = 14; Sound.boom(true); flash = 0.3; flashColor = ZONES[zone()].halo;
}

const ebColor = () => ZONES[zone()].ebullet;
function enemyShot(x, y, ang, sp, r = 6, color = ebColor(), extra) {
  sp *= run.stats.ebSlow;
  const b = { x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r, color, t: 0 };
  if (extra) Object.assign(b, extra);
  eBullets.push(b); return b;
}
const angTo = (e, t) => Math.atan2(t.y - e.y, t.x - e.x);

// ───────────────────────── IA de enemigos ─────────────────────────
function updateEnemy(e, dt) {
  e.t += dt; e.flash = Math.max(0, e.flash - dt);
  const bspd = 230 + run.sector * 16;
  switch (e.type) {
    case 'ast':
      if (e.radial) {
        e.z = Math.min(1, e.z + dt * 0.5);
        const sp = e.sp * (0.35 + e.z * 1.5);
        e.x += Math.cos(e.a) * sp * dt; e.y += Math.sin(e.a) * sp * dt; e.r = e.size * e.z;
      } else { e.x += e.vx * dt; e.y += e.vy * dt; }
      e.rot += e.vr * dt;
      if (e.img === 'ast_lava' && Math.random() < 0.3) particles.push({ x: e.x + rand(-e.r, e.r) * 0.5, y: e.y + rand(-e.r, e.r) * 0.5, vx: 0, vy: -30, life: 0.5, max: 0.5, size: 4, c: '255,140,40', glow: true });
      if (e.y > H + 80 || e.x < -80 || e.x > W + 80) e.gone = true;
      break;
    case 'drone':
      if (e.t < 1.4) e.y += (e.ty - e.y) * Math.min(1, dt * 2.5);
      e.x = e.bx + Math.sin(e.t * 1.6) * 70;
      e.fireT -= dt;
      if (e.fireT <= 0 && e.y > 0) {
        e.fireT = rand(1.8, 2.8) / Math.min(1.6, diff() * 0.8);
        const a = angTo(e, player);
        if (zone() >= 1) { enemyShot(e.x, e.y + 14, a - 0.12, bspd); enemyShot(e.x, e.y + 14, a + 0.12, bspd); } else enemyShot(e.x, e.y + 14, a, bspd);
      }
      
      
      break;
    case 'gunship':
      e.y += (e.ty - e.y) * Math.min(1, dt * 0.8);
      if (Math.abs(e.tx - e.x) < 5) e.tx = rand(60, W - 60);
      e.x += Math.sign(e.tx - e.x) * 50 * dt;
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT = 2.4 / Math.min(1.7, 0.6 + diff() * 0.4);
        const a = angTo(e, player), n = zone() >= 2 ? 2 : 1;
        for (let i = -n; i <= n; i++) enemyShot(e.x + i * 10, e.y + 20, a + i * 0.2, bspd * 0.9, 7, '255,200,60');
      }
      break;
    case 'interceptor':
      if (e.phase === 'enter') { e.y += (e.ty - e.y) * Math.min(1, dt * 3); if (e.t > 1) { e.phase = 'aim'; e.t = 0; } }
      else if (e.phase === 'aim') { e.ang = angTo(e, player); if (e.t > 0.75) { e.phase = 'dash'; const sp = 640 + run.sector * 20; e.vx = Math.cos(e.ang) * sp; e.vy = Math.sin(e.ang) * sp; } }
      else { e.x += e.vx * dt; e.y += e.vy * dt; if (e.y > H + 60 || e.x < -60 || e.x > W + 60 || e.y < -80) { e.phase = 'enter'; e.t = 0; e.x = rand(50, W - 50); e.y = -50; e.ty = rand(H * 0.1, H * 0.32) + safeTop; }
        if (Math.random() < 0.6) particles.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.3, max: 0.3, size: 5, c: '150,255,90', glow: true }); }
      break;
    case 'swarm':
      e.y += e.vy * dt; e.x = e.bx + Math.sin(e.t * 3 + e.ph) * e.amp;
      if (e.y > H + 40) e.y = -40;
      break;
    case 'miner':
      e.y += (e.ty - e.y) * Math.min(1, dt * 1.5);
      e.x += e.vx * dt; if (e.x < 50 || e.x > W - 50) { e.vx *= -1; e.x = clamp(e.x, 50, W - 50); }
      e.dropT -= dt;
      if (e.dropT <= 0 && e.t > 1) { e.dropT = rand(1.5, 2.2); spawnEnemy('mine', { x: e.x, y: e.y + 20, ty: 0 }); }
      
      
      break;
    case 'mine':
      if (!e.still) e.y += 28 * dt;
      e.armT -= dt; e.life -= dt;
      if (e.fuse > 0) { e.fuse -= dt; if (e.fuse <= 0) detonateMine(e, true); }
      else if (e.armT <= 0 && player.hp > 0 && d2(e.x, e.y, player.x, player.y) < 85 * 85) { e.fuse = 0.45; Sound.charge(); }
      if (e.life <= 0 && !e.dead) detonateMine(e, true);
      if (e.y > H + 30) e.gone = true;
      break;
    case 'sniper':
      e.y += (e.ty - e.y) * Math.min(1, dt * 2);
      if (e.phase === 'move') { e.x += (e.tx - e.x) * Math.min(1, dt * 1.2); e.cd -= dt; if (e.cd <= 0 && e.t > 1) { e.phase = 'aim'; e.pt = 0; Sound.charge(); } }
      else if (e.phase === 'aim') { e.pt += dt; e.ang = angTo(e, player); if (e.pt > 1.1) { e.phase = 'lock'; e.pt = 0; } }
      else if (e.phase === 'lock') { e.pt += dt; if (e.pt > 0.35) { e.phase = 'move'; e.cd = rand(2, 3) / Math.min(1.5, diff() * 0.7); e.tx = rand(60, W - 60);
        beams.push({ x: e.x, y: e.y + 20, ang: e.ang, w: 14, t: 0, warn: 0, dur: 0.22, color: '255,60,60', dmg: 16 + run.sector * 2 }); Sound.laser(); } }
      break;
    case 'tank':
      e.y += (e.ty - e.y) * Math.min(1, dt * 0.6);
      if (Math.abs(e.tx - e.x) < 5) e.tx = rand(70, W - 70);
      e.x += Math.sign(e.tx - e.x) * 35 * dt;
      e.fireT -= dt;
      if (e.fireT <= 0 && e.t > 1.5) {
        e.fireT = 1.7; e.volley++;
        const a = angTo(e, player);
        if (e.volley % 3 === 0) for (let i = -2; i <= 2; i++) enemyShot(e.x, e.y + 30, a + i * 0.18, bspd * 0.85, 7, '120,220,255');
        else { enemyShot(e.x - 12, e.y + 20, a, bspd, 6, '120,220,255'); enemyShot(e.x + 12, e.y + 20, a, bspd, 6, '120,220,255'); }
      }
      break;
    case 'kamikaze':
      if (e.phase === 'enter') { e.y += (e.ty - e.y) * Math.min(1, dt * 2.5); if (e.t > 0.9) { e.phase = 'hunt'; e.sp = 120; Sound.charge(); } }
      else {
        e.sp = Math.min(520 + run.sector * 10, e.sp + dt * 380);
        let da = angTo(e, player) - e.ang; da = Math.atan2(Math.sin(da), Math.cos(da));
        e.ang += clamp(da, -2.2 * dt, 2.2 * dt);
        e.x += Math.cos(e.ang) * e.sp * dt; e.y += Math.sin(e.ang) * e.sp * dt;
        particles.push({ x: e.x - Math.cos(e.ang) * 20, y: e.y - Math.sin(e.ang) * 20, vx: 0, vy: 0, life: 0.35, max: 0.35, size: 7, c: '255,120,30', glow: true });
        if (e.t > 7 || e.y > H + 60 || e.x < -60 || e.x > W + 60) e.gone = true;
      }
      break;
    case 'spitter':
      e.y += (e.ty - e.y) * Math.min(1, dt * 1.2);
      if (Math.abs(e.tx - e.x) < 5) e.tx = rand(60, W - 60);
      e.x += Math.sign(e.tx - e.x) * 40 * dt;
      e.fireT -= dt;
      if (e.fireT <= 0 && e.t > 1) { e.fireT = 2.7; const a = angTo(e, player); for (const o of [-0.25, 0.25]) enemyShot(e.x, e.y + 20, a + o, bspd * 0.6, 11, '190,255,80', { splitAt: rand(0.9, 1.3) }); }
      break;
    case 'bulb':
      e.y += (e.ty - e.y) * Math.min(1, dt * 0.9);
      if (e.t > 7) killEnemy(e);
      break;
    case 'larva':
      e.ang = angTo(e, player);
      e.x += Math.cos(e.ang) * e.sp * dt + Math.cos(e.t * 9) * 30 * dt; e.y += Math.sin(e.ang) * e.sp * dt;
      break;
    case 'wraith':
      e.y += (e.ty - e.y) * Math.min(1, dt * 2);
      if (e.fade > 0) {
        e.fade -= dt;
        if (e.fade <= 0) { e.x = rand(60, W - 60); e.ty = e.y = rand(H * 0.1, H * 0.36) + safeTop; e.cd = 1.7; e.shot = false; explode(e.x, e.y, '230,220,255', 10, 160, 12); }
      } else {
        e.cd -= dt;
        if (!e.shot && e.cd < 1 && e.t > 1) { e.shot = true; const a = angTo(e, player); for (let i = -2; i <= 2; i++) enemyShot(e.x, e.y + 14, a + i * 0.17, bspd * 0.95, 6, '235,225,255'); }
        if (e.cd <= 0) { e.fade = 0.9; explode(e.x, e.y, '230,220,255', 8, 140, 12); }
      }
      break;
    case 'obelisk':
      e.y += (e.ty - e.y) * Math.min(1, dt * 0.8); e.rot += dt * 0.55;
      e.fireT -= dt;
      if (e.fireT <= 0 && e.t > 1.5) { e.fireT = 0.24; if (e.shots++ % 16 < 8) for (let i = 0; i < 4; i++) enemyShot(e.x, e.y, e.rot + i * TAU / 4, bspd * 0.7, 6, '255,220,120'); }
      break;
    case 'healer': {
      e.y += (e.ty - e.y) * Math.min(1, dt * 1.5);
      if (Math.abs(e.tx - e.x) < 8) e.tx = rand(60, W - 60);
      e.x += Math.sign(e.tx - e.x) * 45 * dt;
      let best = null, bf = 0.98;
      for (const o of enemies) if (o !== e && !o.dead && !o.boss && o.type !== 'ast' && o.type !== 'mine' && o.type !== 'healer' && o.hp / o.maxHp < bf && d2(e.x, e.y, o.x, o.y) < 340 * 340) { bf = o.hp / o.maxHp; best = o; }
      if (best) best.hp = Math.min(best.maxHp, best.hp + best.maxHp * 0.12 * dt);
      e.heal = best;
      break; }
    case 'boss': updateBoss(e, dt, bspd); break;
    
    case 'rift': updateRift(e, dt, bspd); break;
  }
}

function detonateMine(e, armed) {
  if (e.dead) return;
  e.dead = true;
  explode(e.x, e.y, '255,90,60', 18, 260, 14); Sound.boom(false);
  if (armed && player.hp > 0 && d2(e.x, e.y, player.x, player.y) < 90 * 90) hurtPlayer(16 + run.sector * 1.6);
  if (zone() >= 2 || run.node === 'elite') for (let i = 0; i < 8; i++) enemyShot(e.x, e.y, i * TAU / 8, 180, 5, '255,120,80');
  rings.push({ x: e.x, y: e.y, r: 10, max: 90, dmg: 0, hit: [], col: '255,120,80', enemy: true });
}

// Guardianes con sprite: un solo controlador y una tabla de patrones (BOSSES[n].pats) por jefe.
const BOSS_PATS = {
  ring: (b, rage, sp, c) => { const n = 16 + (rage ? 6 : 0), off = rand(0, TAU); for (let i = 0; i < n; i++) enemyShot(b.x, b.y, off + i * TAU / n, sp * 0.8, 7, c); },
  flare: (b, rage, sp, c) => burst(b, rage ? 4 : 3, 420, k => { const n = 18; for (let i = 0; i < n; i++) enemyShot(b.x, b.y, k * 0.17 + i * TAU / n, sp * 0.78, 7, c); }),
  aim3: (b, rage, sp, c) => burst(b, rage ? 3 : 2, 300, () => { const a = angTo(b, player); for (let i = -1; i <= 1; i++) enemyShot(b.x, b.y + 30, a + i * 0.2, sp * 1.05, 6, c); }),
  aimed: (b, rage, sp) => burst(b, rage ? 3 : 2, 260, () => { const a = angTo(b, player); for (let i = -2; i <= 2; i++) enemyShot(b.x, b.y + 30, a + i * 0.16, sp * 1.15, 6, '255,220,80'); }),
  spiral: b => { b.spiralT = 1.9; },
  drones: (b, rage) => { for (let i = 0; i < (rage ? 3 : 2); i++) { const d = spawnEnemy('drone'); d.x = d.bx = b.x + (i - 0.5) * 120; d.y = b.y; } },
  kamis: (b, rage) => { for (let i = 0; i < (rage ? 3 : 2); i++) spawnEnemy('kamikaze', { x: rand(80, W - 80) }); },
  swarm: () => spawnSwarm(),
  bulbs: b => { for (const s of [-1, 1]) spawnEnemy('bulb', { x: clamp(b.x + s * 130, 50, W - 50), y: b.y }); },
  brood: (b, rage) => { for (let i = 0; i < (rage ? 7 : 5); i++) spawnEnemy('larva', { x: b.x + rand(-60, 60), y: b.y + rand(20, 70) }); },
  rain: (b, rage, sp, c) => { const n = rage ? 22 : 15; for (let i = 0; i < n; i++) setTimeout(() => { if (state === 'play' && !b.dead) enemyShot(rand(20, W - 20), -10, Math.PI / 2 + rand(-0.15, 0.15), sp * rand(0.7, 1.1), 7, c); }, i * 70); },
  claws: (b, rage, sp, c) => burst(b, rage ? 3 : 2, 300, () => { for (const s of [-1, 1]) { const cx = b.x + s * 70, cy = b.y + 60, a = Math.atan2(player.y - cy, player.x - cx); for (let i = -3; i <= 3; i++) enemyShot(cx, cy, a + i * 0.12, sp * 1.05, 6, c); } }),
  shards: (b, rage, sp, c) => { const n = rage ? 12 : 8; for (let i = 0; i < n; i++) enemyShot(b.x, b.y, i * TAU / n, 260, 8, c, { stopAt: 0.45, launchAt: 1.1, launchSp: sp * 1.35 }); },
  charge: b => { b.dash = { t: 0, tx: clamp(player.x, 90, W - 90), ty: clamp(player.y - 40, H * 0.4, H * 0.75) }; Sound.charge(); run.banner = { text: '¡CUIDADO!', sub: '', t: 0.8 }; },
  heavy: (b, rage, sp, c) => burst(b, rage ? 4 : 3, 380, () => enemyShot(b.x, b.y + 40, angTo(b, player) + rand(-0.12, 0.12), sp * 0.7, 13, c, { splitAt: rand(0.8, 1.2) })),
  spit: (b, rage, sp) => { const a = angTo(b, player), n = rage ? 3 : 2; for (let i = -n; i <= n; i++) enemyShot(b.x, b.y + 40, a + i * 0.3, sp * 0.6, 11, '190,255,80', { splitAt: rand(0.8, 1.4) }); },
  rocks: (b, rage) => { for (let i = 0; i < 5 + (rage ? 3 : 0); i++) spawnAsteroid(true); },
  sunbeam: (b, rage) => {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const mk = (a0, d) => beams.push({ x: b.x, y: b.y, ang: a0, av: d * (rage ? 1.05 : 0.85), w: 22, t: 0, warn: 0.9, dur: 2.2, color: '255,170,50', dmg: 20 + run.sector * 2, owner: b });
    mk(dir > 0 ? 0.2 : Math.PI - 0.2, dir); if (rage) mk(dir > 0 ? Math.PI - 0.2 : 0.2, -dir);
    Sound.charge(); b.patT += 1.3;
  },
  beam: (b, rage) => { const a = angTo(b, player); for (const o of rage ? [-0.4, 0, 0.4] : [0]) beams.push({ x: b.x, y: b.y, ang: a + o, w: 20, t: 0, warn: 0.85, dur: 0.5, color: '255,225,150', dmg: 20 + run.sector * 2, owner: b }); Sound.charge(); },
  blink: (b, rage, sp, c) => { explode(b.x, b.y, c, 30, 300, 40); b.off = rand(-0.26, 0.26) * W; b.t += rand(0, 3); Sound.zap(); setTimeout(() => { if (state === 'play' && !b.dead) BOSS_PATS.ring(b, rage, sp, c); }, 350); },
};
function updateBoss(b, dt, bspd) {
  const rage = b.hp < b.maxHp * 0.5, homeY = H * 0.17 + safeTop, c = b.def.col;
  if (b.enter) { b.y += (homeY - b.y) * Math.min(1, dt * 1.2); if (b.t > 2.3) b.enter = false; return; }
  if (b.dash) {
    const d = b.dash; d.t += dt;
    if (d.t < 0.6) { b.x += (d.tx - b.x) * Math.min(1, dt * 4); if (Math.random() < 0.5) particles.push({ x: b.x + rand(-60, 60), y: b.y - 60, vx: 0, vy: -80, life: 0.4, max: 0.4, size: 8, c, glow: true }); }
    else if (d.t < 1.3) b.y += (d.ty - b.y) * Math.min(1, dt * 6);
    else { b.y += (homeY - b.y) * Math.min(1, dt * 2.5); if (d.t > 2.6) { b.dash = null; b.patT = 1; b.off = b.x - W / 2 - Math.sin(b.t * 0.5) * W * 0.24; } }
    return;
  }
  b.off *= 1 - Math.min(1, dt * 0.25);
  b.x = clamp(W / 2 + b.off + Math.sin(b.t * 0.5) * W * 0.24, 70, W - 70); b.y = homeY + Math.sin(b.t * 1.2) * 14;
  if (b.spiralT > 0) {
    b.spiralT -= dt; b.spiralFire -= dt;
    if (b.spiralFire <= 0) { b.spiralFire = rage ? 0.05 : 0.075; const a = b.t * 4.2; enemyShot(b.x, b.y, a, bspd * 0.85, 7, c); enemyShot(b.x, b.y, a + Math.PI, bspd * 0.85, 7, c); }
  }
  b.patT -= dt;
  if (b.patT <= 0) { const p = b.def.pats[b.pat++ % b.def.pats.length]; b.patT = (rage ? 1.9 : 2.7) * (b.mini ? 1.15 : 1); BOSS_PATS[p](b, rage, bspd, c); }
}

function updateRift(b, dt, bspd) {
  const hpf = b.hp / b.maxHp, phase = hpf < 0.33 ? 2 : hpf < 0.66 ? 1 : 0;
  b.x = vp.x; b.y = vp.y;
  if (b.enter) { b.grow = Math.min(1, b.t / 2.5); if (b.t > 2.5) b.enter = false; return; }
  if (b.sweep) {
    const s = b.sweep; s.t += dt;
    if (s.t > s.warn + s.dur) b.sweep = null;
  }
  if (b.spiralT > 0) {
    b.spiralT -= dt; b.spiralFire -= dt;
    if (b.spiralFire <= 0) { b.spiralFire = 0.09 - phase * 0.015; const arms = 3 + phase; for (let i = 0; i < arms; i++) enemyShot(b.x, b.y, b.t * 2.2 + i * TAU / arms, bspd * 0.75, 6, '255,200,90'); }
  }
  b.patT -= dt;
  if (b.patT <= 0) {
    const p = ['ring', 'sweep', 'meteor', 'spiral', 'summon'][b.pat++ % 5];
    b.patT = 2.6 - phase * 0.4;
    if (p === 'ring') burst(b, 2 + phase, 380, k => { const n = 20, off = k * 0.15; for (let i = 0; i < n; i++) enemyShot(b.x, b.y, off + i * TAU / n, bspd * 0.75, 7, '255,160,60'); });
    if (p === 'sweep') {
      const dir = Math.random() < 0.5 ? 1 : -1;
      const mk = (a0, d) => beams.push({ x: b.x, y: b.y, ang: a0, av: d * (0.9 + phase * 0.2), w: 22, t: 0, warn: 0.9, dur: 2.2, color: '255,90,40', dmg: 24 + run.sector, owner: b });
      mk(dir > 0 ? 0.15 : Math.PI - 0.15, dir);
      if (phase === 2) mk(dir > 0 ? Math.PI - 0.15 : 0.15, -dir);
      Sound.charge(); b.patT += 1.2;
    }
    if (p === 'meteor') for (let i = 0; i < 5 + phase * 2; i++) spawnAsteroid(true);
    if (p === 'spiral') b.spiralT = 2.2;
    if (p === 'summon') { spawnEnemy('kamikaze', { x: rand(80, W - 80) }); if (phase >= 1) spawnEnemy('kamikaze', { x: rand(80, W - 80) }); spawnSwarm(); }
  }
}

function burst(owner, n, gap, fn) { for (let k = 0; k < n; k++) setTimeout(() => { if (!owner.dead && state === 'play') fn(k); }, k * gap); }

// ───────────────────────── daño y efectos ─────────────────────────
function damageEnemy(e, dmg, crit, onHit) {
  if (e.dead) return;
  if (e.type === 'tank' && e.shield > 0) {
    e.shield -= dmg; e.shieldHit = 0.12;
    if (e.shield <= 0) { explode(e.x, e.y + 35, '120,220,255', 16, 220, 20); texts.push({ x: e.x, y: e.y + 40, text: 'ESCUDO ROTO', life: 0.9, color: '#9fe6ff', size: 14 }); Sound.zap(); }
    dmg *= 0.2;
  }
  e.hp -= dmg; e.flash = 0.08;
  if (crit) texts.push({ x: e.x + rand(-10, 10), y: e.y - e.r * 0.5, text: Math.round(dmg) + '!', life: 0.6, color: '#ffd76a', size: 22 });
  if (crit && run.stats.executor && !e.boss && e.type !== 'ast' && e.hp > 0 && e.hp < e.maxHp * 0.25) { e.hp = 0; texts.push({ x: e.x, y: e.y - e.r, text: 'EJECUTADO', life: 0.7, color: '#ff5d7a', size: 15 }); }
  if (onHit && run) {
    const s = run.stats;
    if (s.freeze) e.slowT = 1.4;
    if (s.burn) { e.burnT = 2.2; e.burnDps = s.dmg * 0.35 * s.burn; }
    if (s.chain && Math.random() < 0.15 * s.chain) chainFrom(e, s.dmg * 0.6);
  }
  if (e.hp <= 0) killEnemy(e);
  else Sound.hit();
}
function chainFrom(src, dmg) {
  let from = src; const hit = [src];
  for (let k = 0; k < 2; k++) {
    let best = null, bd = 170 * 170;
    for (const o of enemies) { if (o.dead || hit.includes(o) || (o.type === 'ast' && o.z < 0.6)) continue; const dd = d2(from.x, from.y, o.x, o.y); if (dd < bd) { bd = dd; best = o; } }
    if (!best) break;
    bolts.push({ x1: from.x, y1: from.y, x2: best.x, y2: best.y, life: 0.18 });
    hit.push(best); damageEnemy(best, dmg, false, false); from = best;
  }
  Sound.zap();
}

function killEnemy(e) {
  if (e.dead) return;
  e.dead = true;
  if (e.type === 'mine') { detonateMine(Object.assign(e, { dead: false }), false); return; }
  run.kills++;
  gainXp(e.type === 'ast' ? 1 : e.mini ? 14 + run.sector * 6 : e.boss ? 30 + run.sector * 12 : (EDEF[e.type].xp || 2) * (e.elite ? 2 : 1));
  if (run.stats.thermal && e.burnT > 0 && !e.boss) { rings.push({ x: e.x, y: e.y, r: 10, max: 125, dmg: run.stats.dmg * 3, hit: [e], col: '255,150,60' }); explode(e.x, e.y, '255,150,60', 14, 300, e.r); }
  if (e.type === 'bulb') for (let i = 0; i < 3; i++) spawnEnemy('larva', { x: e.x + rand(-24, 24), y: e.y + rand(-24, 24) });
  const big = !!e.boss;
  const col = e.type === 'ast' ? (AST_COL[e.img] || '255,140,50')
    : big ? ZONES[zone()].explode : EDEF[e.type].col;
  explode(e.x, e.y, col, big ? 110 : e.type === 'ast' ? 14 : e.type === 'swarm' ? 10 : 24, big ? 560 : 260, e.r);
  Sound.boom(big || e.type === 'gunship' || e.type === 'tank' || e.type === 'kamikaze');
  shake = Math.max(shake, big ? 24 : (e.type === 'gunship' || e.type === 'tank') ? 7 : 3);
  const mult = (run.node === 'elite' ? 2 : 1);
  let n = e.geode ? irand(6, 9) : e.type === 'ast' ? (e.size > 28 ? irand(1, 2) : irand(0, 1)) : e.cry * (e.elite ? 2 : 1);
  n *= 0.6 * (1 + run.stats.luck); n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
  for (let i = 0; i < n; i++) dropCrystal(e.x, e.y, e.geode ? 2 : mult);
  const pc = (e.type === 'gunship' || e.type === 'tank' || e.type === 'miner') ? 0.14 : e.elite ? 0.12 : 0.03;
  if (!big && Math.random() < pc) dropPower(e.x, e.y);
  if (e.type === 'kamikaze') {
    if (d2(e.x, e.y, player.x, player.y) < 80 * 80) hurtPlayer(14);
    if (zone() >= 2) for (let i = 0; i < 6; i++) enemyShot(e.x, e.y, i * TAU / 6 + 0.3, 200, 6, '255,150,60');
  }
  if (e.type === 'ast' && !e.geode && e.size > 28 && e.z > 0.6) for (let i = 0; i < 2; i++) { const a = rand(0, TAU); spawnRock(e.x, e.y, e.size * 0.5, Math.cos(a) * 90 + (e.radial ? Math.cos(e.a) * 60 : 0), Math.sin(a) * 90 + 60, e.img); }
  if (run.stats.vamp && player.hp > 0 && Math.random() < 0.2 * run.stats.vamp) player.hp = Math.min(player.maxHp, player.hp + 2);
  if (big) {
    flash = 0.7; flashColor = '255,235,200'; run.boss = null; eBullets.length = 0; beams.length = 0;
    for (const o of enemies) if (o !== e && !o.dead) { o.dead = true; explode(o.x, o.y, '255,140,80', 10, 200, o.r); }
    for (let k = 1; k <= 4; k++) setTimeout(() => { explode(e.x + rand(-80, 80), e.y + rand(-50, 50), col, 40, 380, 40); Sound.boom(true); shake = 18; }, k * 180);
    run.clearAt = run.elapsed + 1.6;
  }
}

function dropCrystal(x, y, val) { pickups.push({ kind: 'cry', x: x + rand(-8, 8), y: y + rand(-8, 8), vx: rand(-120, 120), vy: rand(-160, 40), val, t: 0 }); }
const POWERS = { heart: { c: '62,240,160', ico: '✚', w: 3 }, rapid: { c: '255,220,80', ico: '≫', w: 2 }, orb: { c: '90,170,255', ico: '⬡', w: 2 }, vacuum: { c: '69,230,255', ico: '⊛', w: 1 }, key: { c: '255,215,110', ico: '⚷', w: 0 } };
function dropPower(x, y) { const k = wpick(Object.keys(POWERS), k => POWERS[k].w); pickups.push({ kind: k, x, y, vx: rand(-40, 40), vy: rand(-80, 0), t: 0 }); }

function explode(x, y, rgb, n, sp, r = 10) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), s = rand(0.2, 1) * sp;
    particles.push({ x: x + Math.cos(a) * r * 0.3, y: y + Math.sin(a) * r * 0.3, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.3, 0.8), max: 0.8, size: rand(3, 8), c: rgb, glow: true });
  }
  for (let i = 0; i < n / 3; i++) particles.push({ x, y, vx: rand(-60, 60), vy: rand(-60, 60), life: rand(0.5, 1), max: 1, size: rand(8, 16), c: '120,140,170', glow: false, smoke: true });
  particles.push({ x, y, vx: 0, vy: 0, life: 0.25, max: 0.25, size: r * 3, c: '255,255,255', glow: true, flashP: true });
}

function hurtPlayer(dmg, contact) {
  if (player.inv > 0 || player.hp <= 0) return;
  if (run.stats.dodge && Math.random() < run.stats.dodge) { player.inv = 0.35; texts.push({ x: player.x, y: player.y - 40, text: 'ESQUIVA', life: 0.7, color: '#ff9cf0', size: 16 }); return; }
  dmg *= (0.8 + 0.2 * run.sector) * (1 - run.stats.armor);
  if (contact && run.stats.thorns) dmg *= 0.5;
  player.shieldDelay = 4;
  if (player.shield > 0) { const ab = Math.min(player.shield, dmg); player.shield -= ab; dmg -= ab; }
  player.hp -= dmg; player.inv = 0.9;
  if (run.stats.reactive && player.reactT <= 0) { player.reactT = 2.5; rings.push({ x: player.x, y: player.y, r: 10, max: 230, dmg: 30 + run.stats.dmg * 3, hit: [], col: '140,240,255' }); Sound.nova(); }
  if (player.hp <= 0 && run.stats.revive > 0) {
    run.stats.revive--; player.hp = Math.round(player.maxHp * 0.5); player.inv = 2.6; eBullets.length = 0; flash = 0.8; flashColor = '255,200,120';
    rings.push({ x: player.x, y: player.y, r: 10, max: 520, dmg: 80 + run.stats.dmg * 5, hit: [], col: '255,190,90' });
    texts.push({ x: player.x, y: player.y - 50, text: '¡PLUMA DE FÉNIX!', life: 1.6, color: '#ffb340', size: 22 }); Sound.evo(); shake = 18;
  }
  shake = Math.max(shake, 10); flash = 0.35; flashColor = '255,60,60';
  Sound.hurt();
  if (player.hp <= 0) {
    player.hp = 0;
    explode(player.x, player.y, ship.engine, 70, 420, 30); explode(player.x, player.y, '255,255,255', 30, 250, 20);
    Sound.boom(true); shake = 25;
    setState('dying'); stateT = 1.8;
  }
}

// ───────────────────────── armas del jugador ─────────────────────────
function rollDmg(mult = 1) {
  const s = run.stats; const crit = Math.random() < s.crit;
  const rage = s.rage ? 1 + Math.min(0.6, 0.05 * run.roomsCleared) : 1;
  return { dmg: s.dmg * rage * mult * (crit ? s.critMult : 1), crit };
}
function playerFire() {
  const s = run.stats, n = s.multi;
  const mk = (x, y, a, mult = 1) => pBullets.push({ x, y, vx: Math.cos(a) * s.bspeed, vy: Math.sin(a) * s.bspeed, r: s.bsize, pierce: s.pierce, hit: [], mult, bounce: s.bounce });
  for (let i = 0; i < n; i++) { const off = i - (n - 1) / 2; mk(player.x + off * (ship === SHIPS.bastion ? 14 : 9), player.y - 26, -Math.PI / 2 + off * 0.085); }
  if (s.side && (player.sideToggle = (player.sideToggle + 1) % 2) === 0) {
    for (const d of [-1, 1]) { mk(player.x + d * 14, player.y - 10, -Math.PI / 2 + d * 0.45, 0.8); if (s.side > 1) mk(player.x + d * 18, player.y - 4, -Math.PI / 2 + d * 0.85, 0.8); }
  }
  if (s.storm && (player.volley = (player.volley + 1) % 6) === 0) for (let i = -4; i <= 4; i++) { const a = -Math.PI / 2 + i * 0.14; pBullets.push({ x: player.x, y: player.y - 20, vx: Math.cos(a) * s.bspeed, vy: Math.sin(a) * s.bspeed, r: s.bsize * 1.25, pierce: s.pierce + 2, hit: [], mult: 1.2, storm: true }); }
  Sound.shoot();
}
function nearestEnemy(x, y, maxD = 1e9) {
  let best = null, bd = maxD * maxD;
  for (const e of enemies) { if (e.dead || e.type === 'mine' || (e.type === 'wraith' && e.fade > 0) || (e.type === 'ast' && e.z < 0.6) || e.y < -20) continue; const d = d2(x, y, e.x, e.y); if (d < bd) { bd = d; best = e; } }
  return best;
}
const hittable = e => !e.dead && !(e.type === 'ast' && e.z < 0.55) && !(e.type === 'rift' && e.enter) && !(e.type === 'wraith' && e.fade > 0);

// ───────────────────────── bucle de juego ─────────────────────────
function updatePlay(dt) {
  const s = run.stats;
  run.elapsed += dt;
  if (run.clearAt && run.elapsed >= run.clearAt && state === 'play') { run.clearAt = 0; if (run.room.type === 'mini') miniClear(); else bossClear(); if (state !== 'play') return; }
  if (run.banner) { run.banner.t -= dt; if (run.banner.t <= 0) run.banner = null; }

  // movimiento jugador
  const kx = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
  const ky = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0);
  if (kx || ky) { const l = Math.hypot(kx, ky), sp = 300 + s.follow * 15; player.tx += kx / l * sp * dt; player.ty += ky / l * sp * dt; }
  player.tx = clamp(player.tx, 24, W - 24); player.ty = clamp(player.ty, run.room.cleared ? safeTop + 100 : H * 0.3, H - 40);
  const px = player.x, k = 1 - Math.exp(-dt * s.follow);
  player.x += (player.tx - player.x) * k; player.y += (player.ty - player.y) * k;
  player.vx = (player.x - px) / Math.max(dt, 0.001);
  player.tilt += (clamp(player.vx / 900, -0.35, 0.35) - player.tilt) * Math.min(1, dt * 10);
  player.inv = Math.max(0, player.inv - dt);
  player.rapidT = Math.max(0, player.rapidT - dt); player.reactT = Math.max(0, player.reactT - dt);
  run.vacuumT = Math.max(0, run.vacuumT - dt);
  if (s.regen) player.hp = Math.min(player.maxHp, player.hp + s.regen * dt);
  player.shieldDelay -= dt;
  if (player.shieldDelay <= 0 && player.shield < player.maxShield) player.shield = Math.min(player.maxShield, player.shield + 9 * s.shieldRegen * dt);
  if (player.hp > 0) {
    const tier = upgCount();
    for (const o of ship.engines) if (Math.random() < 0.9) particles.push({ x: player.x + o + rand(-2, 2), y: player.y + 26, vx: rand(-20, 20), vy: rand(220, 320), life: 0.25 + Math.min(0.2, tier * 0.02), max: 0.45, size: rand(4, 7) + Math.min(4, tier * 0.3), c: ship.engine, glow: true });
    if (tier >= 5 && Math.random() < 0.7) for (const o of [-26, 26]) particles.push({ x: player.x + o, y: player.y + 14, vx: 0, vy: 260, life: 0.3, max: 0.3, size: 3, c: tier >= 10 ? '255,215,110' : ship.engine, glow: true });
  }

  // armas
  if (state === 'play' && player.hp > 0 && !run.trans && (!run.room.cleared || enemies.length)) {
    let rate = s.rate * (player.rapidT > 0 ? 1.8 : 1) * (s.overdrive && player.hp < player.maxHp * 0.4 ? 1.5 : 1);
    player.fireT -= dt;
    if (player.fireT <= 0) { player.fireT = 1 / rate; playerFire(); }
    if (s.missiles) { player.missileT -= dt; if (player.missileT <= 0) { player.missileT = 1.4; for (let i = 0; i < s.missiles; i++) { const a = -Math.PI / 2 + (i - (s.missiles - 1) / 2) * 0.6 + rand(-0.1, 0.1); missiles.push({ x: player.x, y: player.y - 10, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300, life: 3, target: null }); } Sound.missile(); } }
    if (s.drones) {
      player.droneAng += dt * 2.2; player.droneFire -= dt;
      if (player.droneFire <= 0) { player.droneFire = s.squad ? 0.38 : 0.75; for (let i = 0; i < s.drones; i++) { const a = player.droneAng + i * TAU / s.drones, dx = player.x + Math.cos(a) * 48, dy = player.y + Math.sin(a) * 48; const t = nearestEnemy(dx, dy, 600); if (t) { const an = Math.atan2(t.y - dy, t.x - dx); pBullets.push({ x: dx, y: dy, vx: Math.cos(an) * 800, vy: Math.sin(an) * 800, r: 3.5, pierce: s.squad ? 1 : 0, hit: [], mult: 0.6, drone: true }); } } }
    }
    if (s.nova) { player.novaT -= dt; if (player.novaT <= 0) { player.novaT = Math.max(3.2, 7.5 - s.nova * 1.2); rings.push({ x: player.x, y: player.y, r: 10, max: 190 + Math.min(4, s.nova) * 30, dmg: 25 * s.nova + s.dmg * 2, hit: [], col: '140,240,255' }); Sound.nova(); } }
    if (s.hole) { player.holeT -= dt; if (player.holeT <= 0) { player.holeT = Math.max(4.5, 10 - s.hole * 2); wells.push({ x: clamp(player.x, 80, W - 80), y: Math.max(H * 0.25, player.y - 260), t: 0, dur: 3.2, r: (150 + s.hole * 25) * (s.horizon ? 1.4 : 1), dps: (18 * s.hole + s.dmg * 1.5) * (s.horizon ? 2 : 1) }); Sound.nova(); } }
  }


  // oleadas de la sala actual
  const room = run.room;
  if (state === 'play' && !room.cleared && !run.trans) {
    run.sectorT += dt;
    if (room.type === 'boss' || room.type === 'mini') {
      const mini = room.type === 'mini';
      if (!run.bossSpawned && run.sectorT > (mini ? 1.2 : 1.6)) { run.bossSpawned = true; spawnBoss(mini); }
      if (!mini && run.sector < 5 && run.bossSpawned) { run.astT -= dt; if (run.astT <= 0) { run.astT = rand(2.6, 3.8); spawnAsteroid(); } }
    } else if (room.timer) updateTimedRoom(room, dt);
    else {
      if (room.astRate) { run.astT -= dt; if (run.astT <= 0) { run.astT = room.astRate > 1 ? rand(0.8, 1.3) : rand(2.2, 3.4); spawnAsteroid(); } }
      if (run.queue.length) { run.queueT -= dt; if (run.queueT <= 0) { run.queueT = 0.32; spawnByName(run.queue.shift()); } }
      else {
        const ships = enemies.reduce((n, e) => n + (!e.dead && e.type !== 'ast' && e.type !== 'mine' ? 1 : 0), 0);
        run.waveT -= dt;
        if (room.waveI < room.waves.length) { if ((ships <= 1 && run.waveT <= 0) || run.waveT < -14) { run.queue = room.waves[room.waveI++].slice(); run.waveT = 1.2; run.queueT = 0; } }
        else if (!ships) roomClear();
      }
    }
  }

  // enemigos (con estados alterados)
  for (const e of enemies) {
    if (e.dead) continue;
    if (e.burnT > 0) { e.burnT -= dt; e.burnTick -= dt; if (Math.random() < 0.4) particles.push({ x: e.x + rand(-e.r, e.r) * 0.6, y: e.y + rand(-e.r, e.r) * 0.6, vx: 0, vy: -50, life: 0.4, max: 0.4, size: 5, c: '255,130,40', glow: true });
      if (e.burnTick <= 0) { e.burnTick = 0.4; damageEnemy(e, e.burnDps * 0.4, false, false); if (e.dead) continue; } }
    if (e.slowT > 0) e.slowT -= dt;
    if (e.shieldHit > 0) e.shieldHit -= dt;
    const haste = 1 + 0.035 * (run.sector - 1);
    updateEnemy(e, haste * (e.slowT > 0 ? dt * (e.boss ? 0.85 : 0.55) : dt));
  }

  // balas jugador
  for (const b of pBullets) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.bounce && (b.x < 6 || b.x > W - 6)) { b.vx *= -1; b.x = clamp(b.x, 6, W - 6); b.bounce--; }
    if (b.bounce && b.y < safeTop + 86) { b.vy *= -1; b.y = safeTop + 86; b.bounce--; }
    if (b.y < -20 || b.y > H + 20 || b.x < -20 || b.x > W + 20) { b.dead = true; continue; }
    for (const e of enemies) {
      if (!hittable(e) || b.hit.includes(e)) continue;
      const rr = e.r + b.r;
      if (d2(b.x, b.y, e.x, e.y) < rr * rr) {
        const { dmg, crit } = rollDmg(b.mult);
        damageEnemy(e, dmg, crit, true);
        particles.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 0.12, max: 0.12, size: 14, c: ship.bullet, glow: true });
        b.hit.push(e);
        if (b.pierce-- <= 0) { b.dead = true; break; }
      }
    }
  }
  // misiles
  for (const mi of missiles) {
    mi.life -= dt;
    if (!mi.target || mi.target.dead) mi.target = nearestEnemy(mi.x, mi.y);
    const sp = Math.hypot(mi.vx, mi.vy) + dt * 500, cur = Math.atan2(mi.vy, mi.vx);
    let na = cur;
    if (mi.target) { let dA = Math.atan2(mi.target.y - mi.y, mi.target.x - mi.x) - cur; dA = Math.atan2(Math.sin(dA), Math.cos(dA)); na = cur + clamp(dA, -6 * dt, 6 * dt); }
    const v = Math.min(sp, 620); mi.vx = Math.cos(na) * v; mi.vy = Math.sin(na) * v;
    mi.x += mi.vx * dt; mi.y += mi.vy * dt;
    particles.push({ x: mi.x, y: mi.y, vx: 0, vy: 0, life: 0.35, max: 0.35, size: 5, c: '255,180,80', glow: true });
    if (mi.life <= 0 || mi.y < -40 || mi.y > H + 40) { mi.dead = true; continue; }
    for (const e of enemies) {
      if (!hittable(e)) continue;
      if (d2(mi.x, mi.y, e.x, e.y) < (e.r + 6) ** 2) {
        mi.dead = true;
        explode(mi.x, mi.y, '255,170,60', 10, 180, 10);
        if (s.tesla) chainFrom(e, s.dmg * 1.5);
        for (const o of enemies) if (hittable(o) && d2(mi.x, mi.y, o.x, o.y) < (55 + o.r) ** 2) { const { dmg, crit } = rollDmg(2.2); damageEnemy(o, dmg, crit, true); }
        break;
      }
    }
  }
  // ondas
  for (const r of rings) {
    r.r += dt * (r.enemy ? 380 : 520);
    if (!r.enemy) {
      for (const e of enemies) if (hittable(e) && !r.hit.includes(e) && d2(r.x, r.y, e.x, e.y) < (r.r + e.r) ** 2) { r.hit.push(e); damageEnemy(e, r.dmg, false, false); }
      for (const b of eBullets) if (d2(r.x, r.y, b.x, b.y) < r.r * r.r) { b.dead = true; particles.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 0.2, max: 0.2, size: 8, c: '160,240,255', glow: true }); }
    }
    if (r.r > r.max) r.dead = true;
  }
  // agujeros negros
  for (const w of wells) {
    w.t += dt;
    for (const e of enemies) {
      if (!hittable(e)) continue;
      const dd = d2(w.x, w.y, e.x, e.y);
      if (dd < w.r * w.r) {
        const boss = e.boss;
        if (!boss) { const a = Math.atan2(w.y - e.y, w.x - e.x), f = 160 * dt; e.x += Math.cos(a) * f; e.y += Math.sin(a) * f; if (e.bx !== undefined) e.bx += Math.cos(a) * f; }
        e.wellTick = (e.wellTick || 0) - dt;
        if (e.wellTick <= 0) { e.wellTick = 0.3; damageEnemy(e, w.dps * 0.3, false, false); }
      }
    }
    for (const b of eBullets) if (d2(w.x, w.y, b.x, b.y) < (w.r * 0.6) ** 2) b.dead = true;
    if (Math.random() < 0.8) { const a = rand(0, TAU); particles.push({ x: w.x + Math.cos(a) * w.r, y: w.y + Math.sin(a) * w.r, vx: -Math.cos(a) * w.r * 1.8, vy: -Math.sin(a) * w.r * 1.8, life: 0.5, max: 0.5, size: 3, c: '200,140,255', glow: true }); }
    if (w.t > w.dur) w.dead = true;
  }

  // balas enemigas
  const hitR = player.r * ship.hitR;
  for (const b of eBullets) {
    b.t += dt;
    if (b.splitAt && b.t > b.splitAt) { b.dead = true; for (let i = 0; i < 5; i++) enemyShot(b.x, b.y, i * TAU / 5 + b.t, 190, 5, b.color); continue; }
    if (b.stopAt && !b.stopped && b.t > b.stopAt) { b.stopped = true; b.vx = 0; b.vy = 0; }
    if (b.launchAt && !b.launched && b.t > b.launchAt) { b.launched = true; const a = Math.atan2(player.y - b.y, player.x - b.x); b.vx = Math.cos(a) * b.launchSp; b.vy = Math.sin(a) * b.launchSp; }
    if (!b.stopped || b.launched) { b.x += b.vx * dt; b.y += b.vy * dt; }
    if (b.y < -30 || b.y > H + 30 || b.x < -30 || b.x > W + 30) { b.dead = true; continue; }
    if (state === 'play' && d2(b.x, b.y, player.x, player.y) < (hitR + b.r) ** 2) { b.dead = true; hurtPlayer(9 + run.sector * 1.6); }
  }
  // rayos
  for (const bm of beams) {
    bm.t += dt;
    if (bm.owner) { bm.x = bm.owner.x; bm.y = bm.owner.y; if (bm.owner.dead) bm.dead = true; }
    if (bm.av && bm.t > bm.warn) bm.ang += bm.av * dt;
    if (bm.t > bm.warn && state === 'play') {
      const x2 = bm.x + Math.cos(bm.ang) * 1500, y2 = bm.y + Math.sin(bm.ang) * 1500;
      if (segDist2(player.x, player.y, bm.x, bm.y, x2, y2) < (bm.w * 0.5 + hitR) ** 2) hurtPlayer(bm.dmg);
    }
    if (bm.t > bm.warn + bm.dur) bm.dead = true;
  }
  // colisión cuerpo a cuerpo
  if (state === 'play') for (const e of enemies) {
    if (e.dead || e.geode || e.type === 'rift' || e.type === 'mine' || (e.type === 'wraith' && e.fade > 0) || (e.type === 'ast' && e.z < 0.7)) continue;
    if (d2(e.x, e.y, player.x, player.y) < (e.r * 0.85 + player.r * 0.7) ** 2) {
      if (e.type === 'boss') { hurtPlayer(22 + run.sector * 1.5, true); continue; }
      hurtPlayer(e.type === 'larva' ? 8 + run.sector : e.type === 'ast' ? 14 + run.sector : e.type === 'kamikaze' ? 28 + run.sector * 1.5 : 18 + run.sector * 1.5, true);
      damageEnemy(e, e.type === 'ast' || e.type === 'kamikaze' || e.type === 'swarm' || e.type === 'larva' ? 9999 : 60 * (s.thorns ? 3 : 1), false, false);
    }
  }

  // recolectables
  const magR = state === 'clearing' || run.vacuumT > 0 ? 9999 : s.magnet;
  for (const p of pickups) {
    p.t += dt;
    const dd = d2(p.x, p.y, player.x, player.y);
    if (p.t > 0.35 && (dd < magR * magR && (p.kind === 'cry' || dd < s.magnet * s.magnet || state === 'clearing'))) { const a = Math.atan2(player.y - p.y, player.x - p.x), sp = 520 + p.t * 200; p.vx += (Math.cos(a) * sp - p.vx) * Math.min(1, dt * 8); p.vy += (Math.sin(a) * sp - p.vy) * Math.min(1, dt * 8); }
    else if (!p.still) { p.vx *= 1 - dt * 2; p.vy += (70 - p.vy) * dt * 2; if (p.y > H - 60 && p.vy > 0) p.vy = 0; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (dd < (player.r + 14) ** 2 && player.hp > 0) { p.dead = true; collect(p); }
    if (p.y > H + 30) p.dead = true;
  }

  if (state === 'play' && !run.trans && player.hp > 0) updateRoomLogic(dt);

  enemies = enemies.filter(e => !e.dead && !e.gone);
  pBullets = pBullets.filter(b => !b.dead);
  eBullets = eBullets.filter(b => !b.dead);
  missiles = missiles.filter(m => !m.dead);
  rings = rings.filter(r => !r.dead);
  pickups = pickups.filter(p => !p.dead);
  beams = beams.filter(b => !b.dead);
  wells = wells.filter(w => !w.dead);
}

function collect(p) {
  const say = (text, color) => texts.push({ x: player.x, y: player.y - 34, text, life: 0.9, color, size: 17 });
  if (p.kind === 'cry') { run.crystals += p.val; run.totalCrystals += p.val; Sound.pickup(); return; }
  Sound.power();
  if (p.kind === 'heart') { const h = 15 + run.sector * 2; player.hp = Math.min(player.maxHp, player.hp + h); say('+' + h + ' VIDA', '#3ef0a0'); }
  if (p.kind === 'rapid') { player.rapidT = 6; say('¡RÁFAGA!', '#ffd76a'); }
  if (p.kind === 'orb') { player.shield += 40; player.shieldDelay = 0; say('+40 ESCUDO', '#8fc8ff'); }
  if (p.kind === 'vacuum') { run.vacuumT = 2; say('¡IMÁN TOTAL!', '#45e6ff'); }
  if (p.kind === 'key') { run.keys++; say('+1 LLAVE', '#ffd76a'); }
}

function updateParticles(dt) {
  for (const p of particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt * 2.5; p.vy *= 1 - dt * 2.5; }
  particles = particles.filter(p => p.life > 0);
  if (particles.length > 800) particles.splice(0, particles.length - 800);
  for (const t of texts) { t.life -= dt; t.y -= 40 * dt; }
  texts = texts.filter(t => t.life > 0);
  for (const b of bolts) b.life -= dt;
  bolts = bolts.filter(b => b.life > 0);
}

function update(dt) {
  time += dt;
  updateBg(dt);
  if (state === 'paused') return;
  shake = Math.max(0, shake - dt * 30); flash = Math.max(0, flash - dt);
  if (run && run.powerPop > 0) run.powerPop -= dt;
  if (state === 'play' || state === 'dying') updatePlay(dt);
  if (state === 'play') {
    const t = run.trans;
    if (t) {
      t.t += dt;
      if (!t.swapped && t.t >= 0.16) { t.swapped = true; if (t.floor) enterFloor(t.floor); else enterRoom(run.floor.rooms[t.to], t.dir); }
      if (t.t >= 0.46) run.trans = null;
    } else if (run.pendingLv > 0 && player.hp > 0 && !run.clearAt) {
      if (!run.lvShown) { run.lvShown = true; levelUpFx(); }
      run.lvDelay -= dt;
      if (run.lvDelay <= 0) { run.lvShown = false; openUpgrade('level'); }
    } else if (player.hp > 0 && run.tier < EVO_LEVELS.filter(l => run.level >= l).length) {
      // evolución pendiente (niveles ganados mientras se elegían mejoras)
      run.evoWait = (run.evoWait || 0) + dt;
      if (run.evoWait > 0.5) { run.evoWait = 0; evolveShip(run.tier + 1); }
    }
  }
  if (state === 'dying') { stateT -= dt; if (stateT <= 0) gameOver(false); }
  updateParticles(dt);
}

// ───────────────────────── render ─────────────────────────
function sprite(name, x, y, size, rot = 0, alpha = 1) {
  const im = IMG[name]; if (!im) return false;
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.globalAlpha = alpha;
  ctx.drawImage(im, -size / 2, -size / 2, size, size); ctx.restore(); return true;
}
function fallbackShape(e, color) {
  ctx.fillStyle = color; ctx.beginPath();
  for (let i = 0; i < 7; i++) { const a = (e.rot || 0) + i * TAU / 7, rr = e.r * (0.8 + ((i * 37) % 5) / 12); ctx.lineTo(e.x + Math.cos(a) * rr, e.y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
}
function drawEnemy(e) {
  const hitFlash = e.flash > 0;
  if (e.type === 'ast') {
    const al = Math.min(1, e.z * 1.6);
    if (e.img !== 'asteroid' && e.img !== 'ast_ice') additive(() => { ctx.globalAlpha = 0.7; drawGlow(AST_COL[e.img], e.x, e.y, e.r * 1.6 * al); ctx.globalAlpha = 1; });
    if (!sprite(e.img, e.x, e.y, e.r * 2.4, e.rot, al)) fallbackShape(e, '#ff8a3c');
    if (hitFlash) additive(() => drawGlow('255,200,150', e.x, e.y, e.r * 1.2));
    return;
  }
  if (e.type === 'mine') {
    const blink = e.fuse > 0 ? Math.floor(time * 20) % 2 : Math.floor(time * 3) % 2;
    additive(() => drawGlow(blink ? '255,60,60' : '255,150,60', e.x, e.y, e.fuse > 0 ? 34 : 20));
    ctx.fillStyle = '#2a1820'; ctx.beginPath(); ctx.arc(e.x, e.y, 10, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ff7060'; ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + time; ctx.beginPath(); ctx.moveTo(e.x + Math.cos(a) * 10, e.y + Math.sin(a) * 10); ctx.lineTo(e.x + Math.cos(a) * 15, e.y + Math.sin(a) * 15); ctx.stroke(); }
    if (e.armT <= 0 && e.fuse <= 0) { ctx.strokeStyle = 'rgba(255,80,80,.18)'; ctx.beginPath(); ctx.arc(e.x, e.y, 85, 0, TAU); ctx.stroke(); }
    return;
  }
  if (e.type === 'rift') { drawRift(e); return; }
  // auras: élite en rojo, zonas avanzadas en su color
  if (e.elite) additive(() => drawGlow('255,40,60', e.x, e.y, e.r * 2.2));
  else if (zone() >= 1 && !e.boss) additive(() => { ctx.globalAlpha = 0.45; drawGlow(ZONES[zone()].halo, e.x, e.y, e.r * 1.8); ctx.globalAlpha = 1; });
  if (e.type === 'interceptor' && e.phase === 'aim') warnLine(e.x, e.y, e.ang, '255,70,70', 2);
  if (e.type === 'sniper' && (e.phase === 'aim' || e.phase === 'lock')) {
    warnLine(e.x, e.y + 20, e.ang, '255,50,50', e.phase === 'lock' ? 4 : 1.5);
    additive(() => drawGlow('255,60,60', e.x, e.y + 30, 10 + e.pt * 14));
  }
  if (e.type === 'kamikaze' && e.phase === 'enter' && e.t > 0.4) additive(() => drawGlow('255,60,30', e.x, e.y, 30 + Math.sin(time * 30) * 8));
  const size = e.size || EDEF[e.type].size;
  const name = e.img || e.type;
  const rot = e.type === 'obelisk' ? e.rot : e.type === 'larva' || (e.type === 'interceptor' && e.phase !== 'enter') || (e.type === 'kamikaze' && e.phase === 'hunt') ? e.ang - Math.PI / 2 : 0;
  if (e.type === 'healer' && e.heal && !e.heal.dead) additive(() => { ctx.strokeStyle = 'rgba(90,255,170,0.7)'; ctx.lineWidth = 3 + Math.sin(time * 20); ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.heal.x, e.heal.y); ctx.stroke(); drawGlow('90,255,170', e.heal.x, e.heal.y, e.heal.r * 1.5); });
  if (e.type === 'bulb') additive(() => drawGlow('190,255,100', e.x, e.y, e.r * (1.2 + e.t / 7 + Math.sin(time * 8) * 0.15)));
  if (!sprite(name, e.x, e.y, size, rot, e.type === 'wraith' && e.fade > 0 ? 0.2 : 1)) fallbackShape(e, '#d04aff');
  if (e.type === 'tank' && e.shield > 0) {
    ctx.strokeStyle = `rgba(120,220,255,${0.45 + (e.shieldHit > 0 ? 0.5 : 0.25 * Math.sin(time * 6))})`; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(e.x, e.y + 6, e.r + 14, 0.25, Math.PI - 0.25); ctx.stroke();
  }
  if (e.slowT > 0) additive(() => { ctx.globalAlpha = 0.5; drawGlow('140,200,255', e.x, e.y, e.r * 1.3); ctx.globalAlpha = 1; });
  if (hitFlash) additive(() => drawGlow('255,255,255', e.x, e.y, e.r * 1.3));
  if (!e.boss && e.hp < e.maxHp && e.maxHp > 40) {
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(e.x - 22, e.y - e.r - 12, 44, 4);
    ctx.fillStyle = '#ff6a5a'; ctx.fillRect(e.x - 22, e.y - e.r - 12, 44 * Math.max(0, e.hp / e.maxHp), 4);
  }
}
function warnLine(x, y, ang, rgb, w) {
  ctx.strokeStyle = `rgba(${rgb},${0.25 + 0.35 * Math.abs(Math.sin(time * 20))})`; ctx.lineWidth = w; ctx.setLineDash([6, 8]);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ang) * 1500, y + Math.sin(ang) * 1500); ctx.stroke(); ctx.setLineDash([]);
}
function drawRift(b) {
  const g = b.enter ? b.grow : 1, hpf = b.hp / b.maxHp;
  additive(() => { drawGlow('255,60,30', b.x, b.y, 200 * g); drawGlow('255,180,80', b.x, b.y, 110 * g); });
  ctx.save(); ctx.translate(b.x, b.y);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(time * (0.6 + i * 0.3) * (i % 2 ? -1 : 1));
    ctx.strokeStyle = i % 2 ? '#ffb040' : '#ff5a3a'; ctx.lineWidth = 6 - i;
    ctx.setLineDash([30 + i * 10, 14 + i * 6]);
    ctx.beginPath(); ctx.arc(0, 0, (70 + i * 22) * g, 0, TAU); ctx.stroke();
  }
  ctx.restore(); ctx.setLineDash([]);
  // ojo
  const look = Math.atan2(player.y - b.y, player.x - b.x);
  ctx.fillStyle = '#1a0505'; ctx.beginPath(); ctx.ellipse(b.x, b.y, 54 * g, 38 * g, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = hpf < 0.33 ? '#ff3020' : '#ff8a30'; ctx.beginPath(); ctx.ellipse(b.x, b.y, 46 * g, 30 * g, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff3c0'; ctx.beginPath(); ctx.ellipse(b.x + Math.cos(look) * 14 * g, b.y + Math.sin(look) * 8 * g, 8 * g, 24 * g, 0, 0, TAU); ctx.fill();
  if (b.flash > 0) additive(() => drawGlow('255,255,255', b.x, b.y, 80));
}
function drawPlayer() {
  if (player.hp <= 0) return;
  if (player.inv > 0 && Math.floor(time * 20) % 2 === 0) return;
  const tier = upgCount();
  additive(() => {
    for (const o of ship.engines) drawGlow(ship.engine, player.x + o, player.y + 30, 18 + Math.random() * 6 + Math.min(10, tier));
    if (tier >= 10) { ctx.globalAlpha = 0.35 + 0.15 * Math.sin(time * 4); drawGlow('255,215,110', player.x, player.y, 70); ctx.globalAlpha = 1; }
    else if (tier >= 5) { ctx.globalAlpha = 0.3; drawGlow(ship.engine, player.x, player.y, 55); ctx.globalAlpha = 1; }
    if (player.rapidT > 0) { ctx.globalAlpha = 0.5; drawGlow('255,220,80', player.x, player.y - 20, 40); ctx.globalAlpha = 1; }
  });
  ctx.save(); ctx.translate(player.x, player.y); ctx.scale(1 - Math.abs(player.tilt) * 0.5, 1); ctx.rotate(player.tilt * 0.3);
  const im = IMG[ship.tiers[run.tier]] || IMG[ship.img], sz = ship.size * (1 + run.tier * 0.14);
  if (im) ctx.drawImage(im, -sz / 2, -sz / 2, sz, sz);
  else { ctx.fillStyle = '#eef4fa'; ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(26, 24); ctx.lineTo(0, 14); ctx.lineTo(-26, 24); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  if (player.shield > 0) {
    ctx.strokeStyle = `rgba(80,200,255,${0.25 + 0.5 * Math.min(1, player.shield / Math.max(1, player.maxShield))})`; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(player.x, player.y, 42 + Math.sin(time * 5) * 1.5, 0, TAU); ctx.stroke();
  }
  const s = run.stats;
  for (let i = 0; i < s.drones; i++) {
    const a = player.droneAng + i * TAU / s.drones, dx = player.x + Math.cos(a) * 48, dy = player.y + Math.sin(a) * 48;
    additive(() => drawGlow('120,255,200', dx, dy, 16));
    ctx.fillStyle = '#e8fff8'; ctx.beginPath(); ctx.arc(dx, dy, 5, 0, TAU); ctx.fill();
  }
}

function render() {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  if (shake > 0) ctx.translate(rand(-shake, shake) * 0.5, rand(-shake, shake) * 0.5);
  drawBg();
  if (!run || !player || ['menu', 'hangar', 'help', 'select'].includes(state)) return;

  drawPortals(); drawObjs();

  // agujeros negros
  for (const w of wells) {
    const a = Math.min(1, w.t * 3, (w.dur - w.t) * 3);
    ctx.globalAlpha = a;
    const g = ctx.createRadialGradient(w.x, w.y, 0, w.x, w.y, w.r);
    g.addColorStop(0, 'rgba(0,0,0,0.95)'); g.addColorStop(0.25, 'rgba(30,0,50,0.8)'); g.addColorStop(1, 'rgba(120,60,200,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#c89bff'; ctx.lineWidth = 2; ctx.setLineDash([10, 14]); ctx.lineDashOffset = -time * 80;
    ctx.beginPath(); ctx.arc(w.x, w.y, w.r * 0.35, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  // recolectables
  for (const p of pickups) {
    if (p.kind === 'cry') {
      additive(() => drawGlow('69,230,255', p.x, p.y, 14));
      ctx.fillStyle = '#c8f9ff'; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(time * 3 + p.x); ctx.fillRect(-4, -4, 8, 8); ctx.restore();
    } else {
      const pw = POWERS[p.kind], bob = Math.sin(time * 5 + p.x) * 2;
      additive(() => drawGlow(pw.c, p.x, p.y + bob, 26));
      ctx.strokeStyle = `rgb(${pw.c})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y + bob, 13, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(pw.ico, p.x, p.y + bob + 1);
    }
  }
  // enemigos (asteroides y minas primero, por profundidad)
  for (const e of enemies) if (e.type === 'ast' || e.type === 'rift') drawEnemy(e);
  for (const e of enemies) if (e.type !== 'ast' && e.type !== 'rift') drawEnemy(e);
  // rayos
  for (const bm of beams) {
    if (bm.t < bm.warn) { warnLine(bm.x, bm.y, bm.ang + (bm.av ? 0 : 0), bm.color, 2); continue; }
    const x2 = bm.x + Math.cos(bm.ang) * 1500, y2 = bm.y + Math.sin(bm.ang) * 1500, f = 1 - (bm.t - bm.warn) / bm.dur * 0.3;
    additive(() => { ctx.strokeStyle = `rgba(${bm.color},0.45)`; ctx.lineWidth = bm.w * 2.2 * f; ctx.beginPath(); ctx.moveTo(bm.x, bm.y); ctx.lineTo(x2, y2); ctx.stroke(); });
    ctx.strokeStyle = '#fff4ec'; ctx.lineWidth = bm.w * 0.45; ctx.beginPath(); ctx.moveTo(bm.x, bm.y); ctx.lineTo(x2, y2); ctx.stroke();
  }
  // ondas
  for (const r of rings) { ctx.strokeStyle = `rgba(${r.col},${1 - r.r / r.max})`; ctx.lineWidth = r.enemy ? 3 : 6; ctx.beginPath(); ctx.arc(r.x, r.y, Math.max(0, r.r), 0, TAU); ctx.stroke(); }
  drawPlayer();
  // partículas + balas (aditivo)
  for (const p of particles) if (p.smoke) { ctx.globalAlpha = (p.life / p.max) * 0.35; ctx.fillStyle = `rgb(${p.c})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.5 - p.life / p.max), 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  const overd = run.stats.overdrive && player.hp < player.maxHp * 0.4, pw = Math.min(1, (run.upgrades.dmg || 0) / 8 + run.tier * 0.25);
  additive(() => {
    for (const p of particles) if (!p.smoke) { ctx.globalAlpha = Math.max(0, p.life / p.max); const sz = p.flashP ? p.size * (1.4 - p.life / p.max) : p.size; drawGlow(p.c, p.x, p.y, sz); }
    ctx.globalAlpha = 1;
    for (const b of pBullets) { drawGlow(b.drone ? '120,255,200' : b.storm ? '255,255,255' : overd ? '255,110,80' : player.rapidT > 0 ? '255,220,90' : ship.bullet, b.x, b.y, b.r * (4 + pw * 3)); if (run.tier === 2 && !b.drone) drawGlow('255,225,150', b.x, b.y, b.r * 2.4); }
    for (const m of missiles) drawGlow('255,190,90', m.x, m.y, 14);
    for (const b of eBullets) drawGlow(b.color, b.x, b.y, b.r * 3.2);
    ctx.strokeStyle = '#c8f4ff'; ctx.lineWidth = 2.5;
    for (const bo of bolts) {
      ctx.beginPath(); ctx.moveTo(bo.x1, bo.y1);
      for (let i = 1; i < 6; i++) { const t = i / 6; ctx.lineTo(bo.x1 + (bo.x2 - bo.x1) * t + rand(-10, 10), bo.y1 + (bo.y2 - bo.y1) * t + rand(-10, 10)); }
      ctx.lineTo(bo.x2, bo.y2); ctx.stroke();
    }
  });
  ctx.fillStyle = '#ffffff';
  for (const b of pBullets) { ctx.beginPath(); ctx.ellipse(b.x, b.y, b.r * 0.6, b.r * 1.8, Math.atan2(b.vy, b.vx) + Math.PI / 2, 0, TAU); ctx.fill(); }
  for (const b of eBullets) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.6, 0, TAU); ctx.fill(); }
  // textos
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const t of texts) { ctx.globalAlpha = Math.min(1, t.life * 2); ctx.font = `800 ${t.size}px "Segoe UI", Roboto, sans-serif`; ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y); }
  ctx.globalAlpha = 1;

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  if (flash > 0) { ctx.fillStyle = `rgba(${flashColor},${flash * 0.5})`; ctx.fillRect(0, 0, W, H); }
  drawHUD();
  if (run.trans) {
    // salto por el portal: la pantalla se oscurece y un anillo de luz se abre desde el portal (y desde la nave al llegar)
    const tr = run.trans, t = tr.t, a = clamp(t < 0.16 ? t / 0.16 : 1 - (t - 0.16) / 0.3, 0, 1), rgb = tr.rgb || '255,255,255';
    const cx = tr.swapped ? player.x : (tr.x == null ? player.x : tr.x), cy = tr.swapped ? player.y : (tr.y == null ? player.y : tr.y);
    ctx.fillStyle = `rgba(2,6,14,${a})`; ctx.fillRect(0, 0, W, H);
    const k = clamp(t / 0.46, 0, 1), R = 30 + Math.hypot(W, H) * 0.75 * (tr.swapped ? k : k * 0.6);
    additive(() => { ctx.globalAlpha = Math.min(1, a * 1.3); drawGlow(rgb, cx, cy, 90 + R * 0.5); drawGlow('255,255,255', cx, cy, 40 + R * 0.12); ctx.globalAlpha = 1; });
    ctx.strokeStyle = `rgba(${rgb},${a * 0.9})`; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(cx, cy, R * 0.55, 0, TAU); ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${a * 0.6})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R * 0.38, 0, TAU); ctx.stroke();
  }

}

function bar(x, y, w, h, frac, c1, c2) {
  ctx.fillStyle = 'rgba(4,14,30,.65)'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, c1); g.addColorStop(1, c2);
  ctx.fillStyle = g; ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
}
function drawHUD() {
  const top = safeTop + 14, F = '"Segoe UI", Roboto, sans-serif';
  ctx.textBaseline = 'middle';
  bar(16, top + 4, 170, 13, player.hp / player.maxHp, '#20c9a0', '#3ef0c8');
  if (player.maxShield > 0 || player.shield > 0) bar(16, top + 24, 170 * Math.min(1, 0.3 + Math.max(player.maxShield, player.shield) / 150), 5, player.shield / Math.max(1, player.maxShield, player.shield), '#3a8cff', '#7fd0ff');
  ctx.font = `700 12px ${F}`; ctx.textAlign = 'left'; ctx.fillStyle = '#ffffff';
  ctx.fillText(Math.ceil(player.hp) + ' / ' + player.maxHp, 22, top + 11);
  // nivel, experiencia y poder
  const ly = top + 44, pop = run.powerPop > 0;
  bar(62, ly - 3, 124, 6, run.xp / run.xpNeed, '#b77bff', '#ffd76a');
  ctx.font = `800 13px ${F}`; ctx.fillStyle = run.lvShown ? '#ffffff' : '#ffd76a'; ctx.fillText('NV ' + run.level, 16, ly);
  ctx.font = `700 ${pop ? 13 : 11}px ${F}`; ctx.fillStyle = pop ? '#ffffff' : '#9fd0ff';
  ctx.fillText('⚡ PODER ' + power() + (pop && run.powerGain > 0 ? '  ▲ +' + run.powerGain : ''), 16, ly + 18);
  if (player.rapidT > 0) { ctx.font = `700 12px ${F}`; ctx.fillStyle = '#ffd76a'; ctx.fillText('≫ RÁFAGA ' + player.rapidT.toFixed(1), 16, ly + 36); }
  // piso y zona
  ctx.textAlign = 'center';
  ctx.font = `300 15px ${F}`; ctx.fillStyle = '#dff1ff';
  ctx.fillText('PISO ' + run.sector + '/' + MAX_SECTOR, W / 2 + 22, top + 6);
  ctx.font = `700 10px ${F}`; ctx.fillStyle = ZONES[zone()].ring;
  ctx.fillText(ZONES[zone()].name.toUpperCase(), W / 2 + 22, top + 22);
  const lab = roomLabel(); if (lab) { ctx.fillStyle = run.room.cleared ? 'rgba(223,241,255,.6)' : '#ffffff'; ctx.fillText(lab, W / 2 + 22, top + 37); }
  // cristales, llaves y minimapa
  ctx.textAlign = 'right'; ctx.font = `700 16px ${F}`; ctx.fillStyle = '#45e6ff';
  ctx.fillText('◆ ' + run.crystals, W - 66, top + 4);
  ctx.font = `700 14px ${F}`; ctx.fillStyle = '#ffd76a'; ctx.fillText('⚷ ' + run.keys, W - 66, top + 25);
  drawMinimap(W - 12, top + 52);
  // reliquias
  ctx.textAlign = 'center'; ctx.font = `14px ${F}`;
  run.relics.forEach((id, i) => {
    const x = 20 + (i % 10) * 21, y = H - 18 - Math.floor(i / 10) * 21;
    ctx.fillStyle = 'rgba(255,215,110,.18)'; ctx.fillRect(x - 9, y - 9, 18, 18);
    ctx.fillStyle = '#ffd76a'; ctx.fillText(REL[id].ico, x, y + 1);
  });
  if (run.boss) {
    const b = run.boss;
    ctx.textAlign = 'center'; ctx.font = `700 11px ${F}`; ctx.fillStyle = '#ffd9a0';
    ctx.fillText(b.name, W / 2, H - 72);
    bar(40, H - 62, W - 80, 9, b.hp / b.maxHp, '#ff6a2a', '#ffcf4a');
  }
  if (run.banner) {
    const bn = run.banner, a = Math.min(1, bn.t * 2, (2.8 - bn.t) * 3);
    ctx.globalAlpha = Math.max(0, a); ctx.textAlign = 'center';
    ctx.font = `200 ${bn.text.length > 16 ? 30 : 40}px ${F}`; ctx.fillStyle = '#ffffff';
    ctx.fillText(bn.text, W / 2, H * 0.365);
    if (bn.sub) { ctx.font = `700 ${bn.sub.length > 40 ? 10 : 13}px ${F}`; ctx.fillStyle = ZONES[zone()].ring; ctx.fillText(bn.sub, W / 2, H * 0.365 + 26); }
    ctx.globalAlpha = 1;
  }
}
