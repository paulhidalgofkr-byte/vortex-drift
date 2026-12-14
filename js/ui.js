'use strict';
/* VORTEX DRIFT — interfaz: pantallas, mejoras, reliquias, tienda, eventos, entrada y arranque. */

const OVERLAYS = ['menu', 'select', 'hangar', 'help', 'upgrade', 'shop', 'event', 'pause', 'over'];
function show(id) { OVERLAYS.forEach(o => $('#' + o).classList.toggle('hidden', o !== id)); }
function setState(s) {
  state = s;
  const inGame = ['play', 'dying'].includes(s);
  $('#btnPause').classList.toggle('hidden', !inGame);
  if (inGame) show(null);
}
function resumePlay() { player.inv = Math.max(player.inv, 0.8); setState('play'); last = performance.now(); }
function refreshMute() { const t = 'SONIDO: ' + (save.muted ? 'NO' : 'SÍ'); $('#btnMuteMenu').textContent = t; $('#btnMutePause').textContent = t; }

function goMenu() {
  run = null; player = null; warpTarget = 1; setZone(0);
  $('#menuDust').textContent = save.dust;
  $('#menuBest').textContent = save.wins ? `★ Grieta cerrada ×${save.wins}` : save.bestFloor ? `Mejor: piso ${save.bestFloor}` : '';
  refreshMute(); setState('menu'); show('menu');
}

function cardHTML({ ico, name, desc, tag, price, pips }) {
  const pp = pips ? `<div class="pips">${'<i class="on"></i>'.repeat(pips[0])}${'<i></i>'.repeat(Math.max(0, pips[1] - pips[0]))}</div>` : '';
  return `<div class="ico">${ico}</div><div class="body"><div class="t">${name}</div><div class="d">${desc}</div>${tag ? `<div class="r">${tag}</div>` : ''}${pp}</div>${price != null ? `<div class="price">${price}</div>` : ''}`;
}

function openSelect() {
  setState('select');
  const box = $('#shipList'); box.innerHTML = '';
  const labels = ['VIDA', 'DAÑO', 'VELOCIDAD'];
  for (const [id, s] of Object.entries(SHIPS)) {
    const c = document.createElement('button'); c.className = 'card ship-card' + (save.ship === id ? ' sel' : '');
    c.style.setProperty('--rc', `rgb(${s.engine})`);
    c.innerHTML = `<img src="assets/${s.img}.png" alt=""><div class="info"><div class="t">${s.name}</div><div class="d">${s.desc}</div>
      <div class="bars">${s.bars.map((v, i) => `<div><span>${labels[i]}</span><i style="--v:${v * 20}%"></i></div>`).join('')}</div>
      <div class="evo"><img src="assets/${s.tiers[1]}.png" alt=""><img src="assets/${s.tiers[2]}.png" alt=""><span>Evoluciona en nivel ${EVO_LEVELS[0]} y ${EVO_LEVELS[1]}</span></div></div>`;
    c.onclick = () => { Sound.ui(); newRun(id); };
    box.appendChild(c);
  }
  show('select');
}

// ───────────────────────── mejoras y reliquias ─────────────────────────
function rollUpgrades(n, rareBoost, only) {
  const have = id => run.upgrades[id] || 0;
  const avail = UPGRADES.filter(u => have(u.id) < u.max && (only ? u.r === only : true) && (!u.need || Object.entries(u.need).every(([k, v]) => have(k) >= v)));
  const w = rareBoost ? { common: 30, rare: 50, epic: 22, fusion: 75 } : { common: 60, rare: 30, epic: 11, fusion: 60 };
  const out = [];
  while (out.length < n && avail.length) {
    const u = wpick(avail, x => w[x.r]);
    out.push(u); avail.splice(avail.indexOf(u), 1);
  }
  if (rareBoost && out.length && out.every(u => u.r === 'common')) { const rr = avail.filter(u => u.r !== 'common'); if (rr.length) out[0] = pick(rr); }
  return out;
}
function withPower(fn) { const p0 = power(); fn(); run.powerGain = power() - p0; run.powerPop = 2.2; }
function applyUpgrade(u) { withPower(() => { u.apply(run.stats, player); run.upgrades[u.id] = (run.upgrades[u.id] || 0) + 1; }); }
function applyRelic(r) {
  withPower(() => { r.apply(run.stats, player); run.relics.push(r.id); });
  if (r.id === 'scanner' && run.floor) revealFloor(true);
}
function giveRandom(r) { const u = rollUpgrades(1, false, r)[0] || rollUpgrades(1, true)[0]; if (!u) return addCry(30); applyUpgrade(u); return `Obtienes: ${u.ico} ${u.name}`; }
function giveRelic() { const r = pick(RELICS.filter(x => !run.relics.includes(x.id))); if (!r) return addCry(60); applyRelic(r); return `Reliquia: ${r.ico} ${r.name} — ${r.desc}`; }

let upMode = 'level';
function openUpgrade(mode) {
  upMode = mode || upMode;
  const relic = upMode === 'relic', epic = upMode === 'epic';
  let opts;
  if (relic) {
    opts = shuffle(RELICS.filter(r => !run.relics.includes(r.id))).slice(0, 3);
    if (!opts.length) { toast(addCry(60)); return; }
  } else if (epic) {
    // botín de minijefe: épicas (y fusiones disponibles); si no quedan, lo mejor que haya
    opts = rollUpgrades(3, true, 'epic');
    for (const u of rollUpgrades(3, true, 'fusion').concat(rollUpgrades(3, true))) if (opts.length < 3 && !opts.includes(u)) opts.push(u);
    if (!opts.length) { toast(addCry(60)); return; }
  } else {
    opts = rollUpgrades(run.stats.choices, run.level % 5 === 0);
    if (!opts.length) { run.pendingLv = 0; toast(addCry(25)); return; }
  }
  setState('upgrade');
  $('#upgrade').classList.toggle('relic-mode', relic || epic);
  $('#upTitle').textContent = relic ? 'RELIQUIA' : epic ? 'BOTÍN ÉPICO' : 'NIVEL ' + run.level;
  $('#upSub').textContent = relic ? 'Elige una. Las demás se pierden.' : epic ? 'El minijefe suelta su núcleo: elige una' : 'Elige una mejora';
  const box = $('#cards'); box.innerHTML = '';
  for (const u of opts) {
    const rar = RARITY[relic ? 'relic' : u.r], lv = run.upgrades[u.id] || 0;
    const c = document.createElement('button'); c.className = 'card' + (relic || u.r === 'fusion' ? ' shiny' : ''); c.style.setProperty('--rc', rar.color);
    c.innerHTML = cardHTML({ ico: u.ico, name: u.name, desc: u.desc, tag: rar.name + (u.r === 'fusion' ? ' · ' + Object.keys(u.need).map(k => UPG[k].name).join(' + ') : ''), pips: relic || u.max === 1 ? null : [lv + 1, u.max] });
    c.onclick = () => {
      if (relic) { applyRelic(u); Sound.relic(); } else if (epic) { applyUpgrade(u); Sound.relic(); } else { applyUpgrade(u); run.pendingLv = Math.max(0, run.pendingLv - 1); Sound.power(); }
      texts.push({ x: player.x, y: player.y - 60 - texts.filter(t => t.life > 1.55).length * 22, text: u.ico + ' ' + u.name.toUpperCase(), life: 1.6, color: rar.color, size: 16 });
      explode(player.x, player.y, relic ? '255,215,110' : ship.engine, 24, 260, 24);
      if (!relic && !epic && run.pendingLv > 0) openUpgrade('level'); else resumePlay();
    };
    box.appendChild(c);
  }
  const rb = $('#btnReroll'); rb.textContent = `CAMBIAR (${run.rerolls})`; rb.disabled = run.rerolls <= 0;
  show('upgrade');
}

// ───────────────────────── eventos, tienda ─────────────────────────
function openEvent(given, ico) {
  setState('event');
  $('#event .ev-ico').textContent = ico || '?';
  const ev = given || pick(EVENTS);
  $('#evTitle').textContent = ev.title; $('#evText').textContent = ev.text;
  const box = $('#evBtns'); box.innerHTML = '';
  for (const o of ev.opts) {
    const b = document.createElement('button'); b.className = 'btn'; b.textContent = o.label;
    if ((o.need && run.crystals < o.need) || (o.needKey && run.keys < o.needKey) || (o.cond && !o.cond())) b.disabled = true;
    b.onclick = () => {
      Sound.power();
      $('#evText').textContent = o.fx(); box.innerHTML = '';
      const c = document.createElement('button'); c.className = 'btn primary'; c.textContent = 'CONTINUAR'; c.onclick = () => { Sound.ui(); resumePlay(); };
      box.appendChild(c);
    };
    box.appendChild(b);
  }
  show('event');
}

let shopRoom = null;
function openShop(room) {
  shopRoom = room;
  if (!room.offers) {
    const price = { common: 22, rare: 40, epic: 65, fusion: 80 }, infl = Math.pow(1.33, run.sector - 1);
    room.offers = rollUpgrades(2, true).map(u => ({ u, cost: Math.round(price[u.r] * infl) }));
    const rel = shuffle(RELICS.filter(r => !run.relics.includes(r.id)))[0];
    if (rel && Math.random() < 0.5) room.offers.push({ relic: rel, cost: Math.round(130 * infl) });
    room.offers.push({ heal: true, cost: Math.round(15 * infl) }, { key: true, cost: Math.round(28 * infl) });
  }
  setState('shop'); renderShop(); show('shop');
}
function renderShop() {
  $('#shopCry').textContent = run.crystals;
  const box = $('#shopList'); box.innerHTML = '';
  for (const of of shopRoom.offers) {
    const cost = Math.round(of.cost * run.stats.discount), price = of.sold ? 'VENDIDO' : '◆ ' + cost;
    const c = document.createElement('button'); c.className = 'card';
    if (of.heal) { c.style.setProperty('--rc', '#3ef0a0'); c.innerHTML = cardHTML({ ico: '✚', name: 'Reparación', desc: 'Repara 40 de vida', price: '◆ ' + cost }); }
    else if (of.key) { c.style.setProperty('--rc', '#ffd76a'); c.innerHTML = cardHTML({ ico: '⚷', name: 'Llave', desc: 'Abre una cámara de reliquia', price: '◆ ' + cost }); }
    else if (of.relic) { c.classList.add('shiny'); c.style.setProperty('--rc', RARITY.relic.color); c.innerHTML = cardHTML({ ico: of.relic.ico, name: of.relic.name, desc: of.relic.desc, tag: 'RELIQUIA', price }); }
    else { c.style.setProperty('--rc', RARITY[of.u.r].color); c.innerHTML = cardHTML({ ico: of.u.ico, name: of.u.name, desc: of.u.desc, tag: RARITY[of.u.r].name, price, pips: of.u.max === 1 ? null : [(run.upgrades[of.u.id] || 0) + (of.sold ? 0 : 1), of.u.max] }); }
    if (of.sold || run.crystals < cost || (of.heal && player.hp >= player.maxHp)) c.classList.add('disabled');
    c.onclick = () => {
      if (run.crystals < cost || of.sold) return;
      run.crystals -= cost; Sound.power();
      if (of.heal) player.hp = Math.min(player.maxHp, player.hp + 40);
      else if (of.key) run.keys++;
      else if (of.relic) { applyRelic(of.relic); of.sold = true; Sound.relic(); }
      else { applyUpgrade(of.u); of.sold = true; }
      renderShop();
    };
    box.appendChild(c);
  }
}

let toastT = null;
function toast(msg) {
  let el = $('#toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; $('#wrap').appendChild(el); }
  el.textContent = msg; el.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => (el.style.display = 'none'), 2200);
}

// ───────────────────────── pausa, fin de partida, hangar ─────────────────────────
function mapHTML() {
  const rs = run.floor.rooms.filter(r => r.seen || r.visited);
  const xs = rs.map(r => r.gx), ys = rs.map(r => r.gy), x0 = Math.min(...xs), y0 = Math.min(...ys), cw = 34, ch = 24;
  return `<div class="pmap" style="width:${(Math.max(...xs) - x0 + 1) * cw}px;height:${(Math.max(...ys) - y0 + 1) * ch}px">` +
    rs.map(r => `<i class="${r.visited ? 'v' : ''}${r === run.room ? ' cur' : ''}${r.visited && !r.cleared ? ' hot' : ''}" style="left:${(r.gx - x0) * cw}px;top:${(r.gy - y0) * ch}px;--rc:${ROOMS[r.type].color}">${ROOMS[r.type].ico}</i>`).join('') + '</div>';
}
function pauseGame() {
  if (state !== 'play' || run.trans) return;
  state = 'paused';
  $('#btnPause').classList.add('hidden');
  const tier = ['', ' MK II', ' MK III'][run.tier];
  $('#pauseInfo').innerHTML = `<b style="color:rgb(${ship.engine})">${ship.name}${tier}</b> · Nivel <b>${run.level}</b> · ⚡ <b>${power()}</b><br>Piso ${run.sector}/${MAX_SECTOR} · ${ZONES[zone()].name}`;
  $('#pauseMap').innerHTML = mapHTML();
  $('#pauseBuild').innerHTML = run.relics.map(id => `<span class="rel" title="${REL[id].desc}">${REL[id].ico} ${REL[id].name}</span>`).join('') +
    (Object.entries(run.upgrades).map(([id, n]) => `<span class="${UPG[id].r}">${UPG[id].ico} ${UPG[id].name}${UPG[id].max > 1 ? ' ×' + n : ''}</span>`).join('') || (run.relics.length ? '' : '<span>Sin mejoras todavía</span>'));
  refreshMute(); show('pause');
}
function resumeGame() { setState('play'); last = performance.now(); }

function gameOver(win) {
  const earned = Math.floor(run.totalCrystals * 0.08 + (run.sector - 1) * 25 + run.kills * 0.05 + run.level * 3) + (win ? 300 : 0);
  save.dust += earned; save.bestFloor = Math.max(save.bestFloor || 0, run.sector); if (win) save.wins++;
  persist();
  setState('over');
  $('#overTitle').textContent = win ? 'GRIETA CERRADA' : 'NAVE DESTRUIDA';
  const mins = Math.floor(run.elapsed / 60), secs = String(Math.floor(run.elapsed % 60)).padStart(2, '0'), tier = ['', ' MK II', ' MK III'][run.tier];
  $('#overStats').innerHTML = `Nave: <b>${ship.name}${tier}</b> · Nivel <b>${run.level}</b><br>Piso alcanzado: <b>${run.sector}/${MAX_SECTOR}</b> · ${ZONES[zone()].name}<br>Enemigos destruidos: <b>${run.kills}</b><br>Mejoras: <b>${upgCount() - run.relics.length}</b> · Reliquias: <b>${run.relics.length}</b> · Poder: <b>${power()}</b><br>Cristales: <b>${run.totalCrystals}</b> · Tiempo: <b>${mins}:${secs}</b>` + (win ? '<br><span style="color:#ffd76a">¡Has cerrado la grieta!</span>' : '');
  $('#overDust').textContent = earned;
  show('over');
}

function openHangar() {
  setState('hangar');
  $('#hangarDust').textContent = save.dust;
  const box = $('#hangarList'); box.innerHTML = '';
  for (const m of META) {
    const lvl = save.meta[m.id], maxed = lvl >= m.max, cost = m.cost(lvl);
    const c = document.createElement('button'); c.className = 'card'; c.style.setProperty('--rc', maxed ? '#3ef0a0' : '#ffd76a');
    c.innerHTML = cardHTML({ ico: m.ico, name: m.name, desc: m.desc, tag: `NIVEL ${lvl}/${m.max}`, price: maxed ? 'MÁX' : '✦ ' + cost });
    if (maxed || save.dust < cost) c.classList.add('disabled');
    c.onclick = () => { if (save.dust < cost || maxed) return; save.dust -= cost; save.meta[m.id]++; persist(); Sound.power(); openHangar(); };
    box.appendChild(c);
  }
  show('hangar');
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  Sound.init(); Sound.ui();
  const act = b.dataset.act;
  if (act === 'play') openSelect();
  if (act === 'hangar') openHangar();
  if (act === 'help') { setState('help'); show('help'); }
  if (act === 'menu') goMenu();
  if (act === 'mute') { Sound.setMuted(!save.muted); refreshMute(); }
  if (act === 'resume') resumeGame();
  if (act === 'quit') gameOver(false);
  if (act === 'reroll' && run.rerolls > 0) { run.rerolls--; openUpgrade(); }
  if (act === 'shopDone') resumePlay();
});
$('#btnPause').addEventListener('click', () => { Sound.ui(); pauseGame(); });

// ───────────────────────── entrada ─────────────────────────
const toGame = ev => { const r = canvas.getBoundingClientRect(); return { x: (ev.clientX - r.left) * W / r.width, y: (ev.clientY - r.top) * H / r.height }; };
canvas.addEventListener('pointerdown', ev => {
  Sound.init();
  if (!player) return;
  const g = toGame(ev);
  drag = { id: ev.pointerId, px: g.x, py: g.y, lx: g.x, ly: g.y, sx: player.tx, sy: player.ty };
  try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
});
canvas.addEventListener('pointermove', ev => {
  if (!player || state !== 'play' || run.trans) return;
  const g = toGame(ev);
  if (ev.pointerType === 'mouse') { player.tx = g.x; player.ty = g.y - 30; return; }
  if (!drag || drag.id !== ev.pointerId) return;
  drag.lx = g.x; drag.ly = g.y;
  player.tx = drag.sx + (g.x - drag.px) * 1.3; player.ty = drag.sy + (g.y - drag.py) * 1.3;
});
const endDrag = ev => { if (drag && drag.id === ev.pointerId) drag = null; };
canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Escape' || e.code === 'KeyP') { if (state === 'paused') resumeGame(); else pauseGame(); }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; pauseGame(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
window.addEventListener('resize', resize);

const CapApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
if (CapApp) CapApp.addListener('backButton', () => {
  if (state === 'play') pauseGame();
  else if (state === 'paused') resumeGame();
  else if (['hangar', 'help', 'select'].includes(state)) goMenu();
  else if (state === 'menu') CapApp.exitApp();
});

// ───────────────────────── arranque ─────────────────────────
function frame(now) {
  // el bucle se vuelve a pedir primero: un error puntual en un fotograma no congela el juego
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.033); last = now;
  update(dt); render();
}
last = performance.now();
resize(); goMenu(); requestAnimationFrame(frame);

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

// ganchos de depuración (consola): __vd.floor(6), __vd.room('boss'), __vd.give('missile'), __vd.relic('core'), __vd.xp(200)
window.__vd = {
  get state() { return state; }, get run() { return run; }, get player() { return player; }, get enemies() { return enemies; },
  floor(n) { enterFloor(n); }, room(type) { const r = run.floor.rooms.find(x => x.type === type); if (r) enterRoom(r, null); return !!r; },
  spawn: t => spawnByName(t), give: id => applyUpgrade(UPG[id]), relic: id => applyRelic(REL[id]), xp: n => gainXp(n, true), event: () => openEvent(),
  clear() { for (const e of enemies.slice()) if (!e.dead) killEnemy(e); },
  step(n) { for (let i = 0; i < n; i++) update(1 / 60); render(); },
};
