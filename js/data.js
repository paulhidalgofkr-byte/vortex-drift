'use strict';
/* VORTEX DRIFT — datos: naves, zonas, enemigos, jefes, mejoras, fusiones, reliquias, salas y eventos. */

// Cada nave evoluciona dos veces (MK II y MK III) al subir de nivel: cambia de aspecto y gana un rasgo propio.
const EVO_LEVELS = [6, 16];
const SHIPS = {
  falcon: { name: 'Halcón', img: 'ship', tiers: ['ship', 'ship_t2', 'ship_t3'], size: 72, desc: 'Equilibrada. Empieza con +1 cambio de mejoras.', hp: 100, shield: 0, dmg: 10, rate: 5, multi: 1, pierce: 0, crit: 0.05,
    follow: 16, hitR: 0.55, engine: '70,235,255', bullet: '80,220,255', engines: [-7, 7], armor: 0, dodge: 0, reroll: 1, bars: [3, 3, 3],
    evo: [{ desc: '+1 cañón · +15% daño · +20 vida', fx: s => { s.multi += 1; } }, { desc: 'Balas perforantes · +20% cadencia · +15% daño', fx: s => { s.pierce += 1; s.rate *= 1.2; } }] },
  bastion: { name: 'Bastión', img: 'ship_heavy', tiers: ['ship_heavy', 'ship_heavy_t2', 'ship_heavy_t3'], size: 82, desc: 'Lenta y blindada. Doble cañón, +30 escudo y -25% daño recibido.', hp: 150, shield: 30, dmg: 11, rate: 3.6, multi: 2, pierce: 0, crit: 0.05,
    follow: 10, hitR: 0.62, engine: '255,160,60', bullet: '255,190,90', engines: [-10, 10], armor: 0.25, dodge: 0, reroll: 0, bars: [5, 3, 1],
    evo: [{ desc: '+40 escudo · blindaje reforzado · +15% daño', fx: (s, p) => { p.maxShield += 40; p.shield = p.maxShield; s.armor += 0.08; } }, { desc: '+1 cañón · pulso nova · +15% daño', fx: s => { s.multi += 1; s.nova += 1; } }] },
  specter: { name: 'Espectro', img: 'ship_stealth', tiers: ['ship_stealth', 'ship_stealth_t2', 'ship_stealth_t3'], size: 70, desc: 'Frágil y veloz. Balas perforantes, 20% crítico y 15% de esquiva.', hp: 70, shield: 0, dmg: 8.5, rate: 6.5, multi: 1, pierce: 1, crit: 0.2,
    follow: 24, hitR: 0.42, engine: '255,80,220', bullet: '255,120,240', engines: [0], armor: 0, dodge: 0.15, reroll: 0, bars: [1, 4, 5],
    evo: [{ desc: '+10% crítico · +15% cadencia · +15% daño', fx: s => { s.crit += 0.1; s.rate *= 1.15; } }, { desc: 'Arco voltaico · +10% esquiva · +15% daño', fx: s => { s.chain += 1; s.dodge += 0.1; s.pierce += 1; } }] },
};

const ZONES = [
  { name: 'Cinturón Cobalto', bg: 'bg1', core: '120,230,255', halo: '60,150,255', ring: '#4fe3ff', streak: ['120,190,255', '80,230,255'], grad: ['#1a4f8f', '#0d2d5a', '#061630'], asts: ['asteroid', 'ast_ice'], ebullet: '255,90,160', explode: '255,140,50' },
  { name: 'Nebulosa Violeta', bg: 'bg2', core: '255,180,240', halo: '170,80,255', ring: '#ff7ae6', streak: ['200,140,255', '255,120,220'], grad: ['#4a2a8a', '#2a1550', '#120828'], asts: ['ast_crystal', 'asteroid', 'ast_ice'], ebullet: '120,255,200', explode: '220,120,255' },
  { name: 'Corona Carmesí', bg: 'bg3', core: '255,225,160', halo: '255,90,40', ring: '#ffb040', streak: ['255,150,90', '255,210,120'], grad: ['#8a3020', '#4a1410', '#1a0606'], asts: ['ast_lava', 'ast_lava', 'asteroid'], ebullet: '255,240,120', explode: '255,120,40' },
  { name: 'Colmena Esmeralda', bg: 'bg4', core: '215,255,160', halo: '50,200,90', ring: '#8dff5a', streak: ['130,255,130', '210,255,100'], grad: ['#1f6a3a', '#0d3a26', '#04140e'], asts: ['ast_toxic', 'ast_toxic', 'asteroid'], ebullet: '255,120,255', explode: '170,255,80' },
  { name: 'Umbral del Vacío', bg: 'bg5', core: '255,240,200', halo: '210,160,60', ring: '#ffd76a', streak: ['255,220,140', '190,190,255'], grad: ['#3a3020', '#15121c', '#050408'], asts: ['ast_void', 'ast_void', 'ast_crystal'], ebullet: '255,90,90', explode: '255,220,120' },
];
const AST_COL = { ast_ice: '170,230,255', ast_crystal: '220,120,255', ast_lava: '255,150,40', ast_toxic: '150,255,80', ast_void: '255,210,110', asteroid: '255,140,50' };

const EDEF = {
  drone: { r: 22, hp: 26, cry: 2, xp: 3, size: 62, col: '255,80,200' },
  gunship: { r: 34, hp: 110, cry: 5, xp: 9, size: 92, col: '255,90,60' },
  interceptor: { r: 20, hp: 18, cry: 2, xp: 3, size: 58, col: '150,255,90' },
  swarm: { r: 14, hp: 8, cry: 1, xp: 1, size: 42, col: '255,190,60' },
  miner: { r: 30, hp: 70, cry: 4, xp: 7, size: 82, col: '60,230,200' },
  sniper: { r: 22, hp: 42, cry: 3, xp: 6, size: 72, col: '255,70,70' },
  tank: { r: 40, hp: 200, cry: 8, xp: 14, size: 112, col: '90,200,255' },
  kamikaze: { r: 22, hp: 28, cry: 2, xp: 4, size: 62, col: '255,120,40' },
  mine: { r: 12, hp: 5, cry: 0, xp: 0, col: '255,80,80' },
  spitter: { r: 28, hp: 80, cry: 4, xp: 7, size: 84, col: '170,255,80' },
  bulb: { r: 28, hp: 60, cry: 3, xp: 5, size: 80, col: '190,255,100' },
  larva: { r: 12, hp: 9, cry: 0, xp: 1, size: 38, col: '200,255,90' },
  wraith: { r: 24, hp: 70, cry: 4, xp: 8, size: 84, col: '230,220,255' },
  obelisk: { r: 30, hp: 190, cry: 7, xp: 13, size: 90, col: '255,215,110' },
  healer: { r: 24, hp: 60, cry: 4, xp: 8, size: 76, col: '90,255,170' },
};
// [tipo, coste de amenaza, peso] por zona: con esto se componen las oleadas de cada sala
const POOLS = [
  [['drone', 1, 4], ['swarm', 2, 3], ['interceptor', 1.5, 3], ['gunship', 3, 1]],
  [['drone', 1, 2], ['swarm', 2, 2], ['interceptor', 1.5, 2], ['gunship', 3, 2], ['miner', 3, 2], ['sniper', 2.5, 3], ['tank', 5, 1]],
  [['gunship', 3, 2], ['kamikaze', 2, 4], ['tank', 5, 2], ['sniper', 2.5, 2], ['miner', 3, 2], ['healer', 3, 1.5], ['interceptor', 1.5, 2], ['swarm', 2, 1]],
  [['spitter', 3, 4], ['bulb', 2.5, 3], ['larva', 1.5, 3], ['kamikaze', 2, 2], ['swarm', 2, 2], ['healer', 3, 1.5], ['tank', 5, 1.5]],
  [['wraith', 3, 4], ['obelisk', 4.5, 2.5], ['sniper', 2.5, 2], ['kamikaze', 2, 2], ['tank', 5, 2], ['healer', 3, 1.5], ['spitter', 3, 1.5], ['gunship', 3, 1]],
];

const MAX_SECTOR = 10; // pisos: 2 por zona
const zoneOfSector = n => Math.min(ZONES.length - 1, Math.floor((n - 1) / 2));
// Un guardián por piso. Los pares cierran cada zona con un jefe mayor.
const BOSSES = [null,
  { kind: 'sentinel', name: 'CENTINELA', img: 'mb_sentinel', size: 170, r: 54, hp: 1300, col: '120,200,255', pats: ['aim3', 'ring', 'aim3', 'drones'] },
  { kind: 'mother', name: 'NAVE NODRIZA', img: 'boss', size: 250, r: 82, hp: 3000, col: '255,150,50', pats: ['ring', 'aimed', 'spiral', 'drones'] },
  { kind: 'weaver', name: 'TEJEDORA', img: 'mb_weaver', size: 185, r: 58, hp: 4450, col: '255,110,220', pats: ['shards', 'claws', 'swarm', 'rain'] },
  { kind: 'leviathan', name: 'LEVIATÁN DE CRISTAL', img: 'boss2', size: 275, r: 88, hp: 10300, col: '255,110,220', pats: ['rain', 'claws', 'shards', 'charge', 'swarm'] },
  { kind: 'forger', name: 'MARTILLO DE FORJA', img: 'mb_forger', size: 195, r: 62, hp: 15200, col: '255,140,50', pats: ['heavy', 'rocks', 'ring', 'charge'] },
  { kind: 'forge', name: 'FORJA SOLAR', img: 'boss3', size: 285, r: 92, hp: 35000, col: '255,190,70', pats: ['flare', 'sunbeam', 'rocks', 'spiral', 'kamis'] },
  { kind: 'incubator', name: 'INCUBADORA', img: 'mb_incubator', size: 195, r: 62, hp: 52000, col: '190,255,90', pats: ['bulbs', 'spit', 'brood', 'aim3'] },
  { kind: 'queen', name: 'REINA DE LA COLMENA', img: 'boss4', size: 290, r: 92, hp: 105000, col: '255,120,255', pats: ['spit', 'brood', 'charge', 'rain', 'bulbs'] },
  { kind: 'herald', name: 'HERALDO DEL VACÍO', img: 'mb_herald', size: 195, r: 60, hp: 150000, col: '255,225,150', pats: ['blink', 'beam', 'ring', 'shards'] },
  { kind: 'rift', name: 'LA GRIETA VIVA', hp: 330000 },
];

const RARITY = { common: { name: 'COMÚN', color: '#7fc8ff' }, rare: { name: 'RARA', color: '#b77bff' }, epic: { name: 'ÉPICA', color: '#ffb340' },
  fusion: { name: 'FUSIÓN', color: '#ff5d7a' }, relic: { name: 'RELIQUIA', color: '#ffd76a' } };
const UPGRADES = [
  { id: 'dmg', name: 'Plasma sobrecargado', desc: '+15% de daño', ico: '✸', r: 'common', max: 6, apply: s => { s.dmg *= 1.15; } },
  { id: 'rate', name: 'Ciclo rápido', desc: '+12% cadencia de disparo', ico: '≫', r: 'common', max: 6, apply: s => { s.rate *= 1.12; } },
  { id: 'hp', name: 'Blindaje extra', desc: '+25 vida máxima y repara 25', ico: '✚', r: 'common', max: 6, apply: (s, p) => { p.maxHp += 25; p.hp = Math.min(p.maxHp, p.hp + 25); } },
  { id: 'crit', name: 'Óptica de precisión', desc: '+8% probabilidad de crítico', ico: '◎', r: 'common', max: 6, apply: s => { s.crit += 0.08; } },
  { id: 'magnet', name: 'Imán gravitatorio', desc: '+60 alcance de recolección', ico: '⊛', r: 'common', max: 4, apply: s => { s.magnet += 60; } },
  { id: 'velo', name: 'Aceleradores', desc: 'Balas +20% velocidad y +15% tamaño', ico: '➶', r: 'common', max: 4, apply: s => { s.bspeed *= 1.2; s.bsize *= 1.15; } },
  { id: 'luck', name: 'Fortuna', desc: '+30% de cristales', ico: '◆', r: 'common', max: 3, apply: s => { s.luck += 0.3; } },
  { id: 'thorns', name: 'Casco espinoso', desc: 'Al chocar haces x3 daño y recibes la mitad', ico: '✹', r: 'common', max: 1, apply: s => { s.thorns = 1; } },
  { id: 'overdrive', name: 'Sobrecarga', desc: 'Con menos del 40% de vida: +50% cadencia', ico: '⚡', r: 'common', max: 1, apply: s => { s.overdrive = 1; } },
  { id: 'multi', name: 'Cañón múltiple', desc: '+1 proyectil por disparo', ico: '⋔', r: 'rare', max: 3, apply: s => { s.multi += 1; } },
  { id: 'side', name: 'Cañones laterales', desc: 'Disparos diagonales adicionales', ico: '⋎', r: 'rare', max: 2, apply: s => { s.side += 1; } },
  { id: 'pierce', name: 'Núcleo perforante', desc: 'Las balas atraviesan +1 enemigo', ico: '➹', r: 'rare', max: 3, apply: s => { s.pierce += 1; } },
  { id: 'shield', name: 'Escudo deflector', desc: '+30 escudo regenerable', ico: '⬡', r: 'rare', max: 4, apply: (s, p) => { p.maxShield += 30; p.shield = Math.max(p.shield, p.maxShield); } },
  { id: 'critdmg', name: 'Impacto letal', desc: '+60% daño crítico', ico: '✦', r: 'rare', max: 4, apply: s => { s.critMult += 0.6; } },
  { id: 'vamp', name: 'Nanobots', desc: '+20% de reparar 2 de vida al eliminar un enemigo', ico: '♥', r: 'rare', max: 3, apply: s => { s.vamp += 1; } },
  { id: 'regen', name: 'Autorreparación', desc: 'Regenera 1 de vida por segundo', ico: '↻', r: 'rare', max: 3, apply: s => { s.regen += 1; } },
  { id: 'chain', name: 'Arco voltaico', desc: '15% de que el impacto salte a 2 enemigos', ico: 'ϟ', r: 'rare', max: 3, apply: s => { s.chain += 1; } },
  { id: 'freeze', name: 'Criogenia', desc: 'Los impactos ralentizan a los enemigos', ico: '❄', r: 'rare', max: 1, apply: s => { s.freeze = 1; } },
  { id: 'burn', name: 'Plasma incendiario', desc: 'Los impactos queman a los enemigos', ico: '♨', r: 'rare', max: 3, apply: s => { s.burn += 1; } },
  { id: 'missile', name: 'Misiles buscadores', desc: '+1 misil teledirigido cada 1.4 s', ico: '➤', r: 'epic', max: 4, apply: s => { s.missiles += 1; } },
  { id: 'drone', name: 'Dron orbital', desc: '+1 dron que dispara a tus enemigos', ico: '◉', r: 'epic', max: 3, apply: s => { s.drones += 1; } },
  { id: 'nova', name: 'Pulso nova', desc: 'Onda expansiva periódica que destruye balas', ico: '✺', r: 'epic', max: 3, apply: s => { s.nova += 1; } },
  { id: 'hole', name: 'Singularidad', desc: 'Crea un agujero negro que atrae y tritura', ico: '◐', r: 'epic', max: 2, apply: s => { s.hole += 1; } },
  // Fusiones: solo aparecen cuando ya tienes las dos mejoras que las forman.
  { id: 'thermal', name: 'Choque térmico', desc: 'Los enemigos en llamas estallan al morir y dañan a los cercanos', ico: '✺', r: 'fusion', max: 1, need: { burn: 1, freeze: 1 }, apply: s => { s.thermal = 1; } },
  { id: 'tesla', name: 'Misiles tesla', desc: 'Cada misil descarga un rayo en cadena al explotar', ico: 'ϟ', r: 'fusion', max: 1, need: { missile: 1, chain: 1 }, apply: s => { s.tesla = 1; } },
  { id: 'squad', name: 'Escuadrón', desc: 'Los drones disparan al doble de velocidad y perforan', ico: '◉', r: 'fusion', max: 1, need: { drone: 1, multi: 1 }, apply: s => { s.squad = 1; } },
  { id: 'reactive', name: 'Nova reactiva', desc: 'Al recibir daño liberas una nova que barre las balas', ico: '⬡', r: 'fusion', max: 1, need: { nova: 1, shield: 1 }, apply: s => { s.reactive = 1; } },
  { id: 'executor', name: 'Ejecutor', desc: 'Los críticos rematan a enemigos con menos del 25% de vida · +10% crítico', ico: '☠', r: 'fusion', max: 1, need: { crit: 2, critdmg: 1 }, apply: s => { s.executor = 1; s.crit += 0.1; } },
  { id: 'horizon', name: 'Horizonte de sucesos', desc: 'Singularidades un 40% mayores y el doble de dañinas', ico: '◐', r: 'fusion', max: 1, need: { hole: 1, magnet: 1 }, apply: s => { s.horizon = 1; } },
  { id: 'storm', name: 'Tormenta de plasma', desc: 'Cada 6ª ráfaga dispara un abanico de 9 balas perforantes', ico: '✸', r: 'fusion', max: 1, need: { multi: 2, rate: 3 }, apply: s => { s.storm = 1; } },
];
const UPG = Object.fromEntries(UPGRADES.map(u => [u.id, u]));

// Reliquias: objetos únicos que solo se consiguen explorando (salas de reliquia, secretas, cofres, jefes, mercader).
const RELICS = [
  { id: 'core', name: 'Núcleo estelar', desc: '+25% de daño', ico: '☀', apply: s => { s.dmg *= 1.25; } },
  { id: 'coil', name: 'Bobina taquiónica', desc: '+20% cadencia de disparo', ico: '≫', apply: s => { s.rate *= 1.2; } },
  { id: 'titan', name: 'Corazón de titanio', desc: '+50 vida máxima y reparación completa', ico: '♥', apply: (s, p) => { p.maxHp += 50; p.hp = p.maxHp; } },
  { id: 'lens', name: 'Lente del vacío', desc: '+15% crítico y +50% daño crítico', ico: '◎', apply: s => { s.crit += 0.15; s.critMult += 0.5; } },
  { id: 'twin', name: 'Gemelo cuántico', desc: '+1 proyectil por disparo', ico: '⋔', apply: s => { s.multi += 1; } },
  { id: 'prism', name: 'Prisma', desc: 'Las balas atraviesan +2 enemigos', ico: '◇', apply: s => { s.pierce += 2; } },
  { id: 'ricochet', name: 'Espejo de neutrones', desc: 'Tus balas rebotan en las paredes de la sala', ico: '⟐', apply: s => { s.bounce = 1; } },
  { id: 'giant', name: 'Munición colosal', desc: 'Balas un 70% más grandes y +20% daño', ico: '⬤', apply: s => { s.bsize *= 1.7; s.dmg *= 1.2; } },
  { id: 'phoenix', name: 'Pluma de fénix', desc: 'Revives una vez con la mitad de la vida', ico: '❂', apply: s => { s.revive += 1; } },
  { id: 'thruster', name: 'Propulsor fantasma', desc: 'Nave más ágil y +12% de esquiva', ico: '➶', apply: s => { s.follow *= 1.35; s.dodge += 0.12; } },
  { id: 'aegis', name: 'Égida', desc: '+50 escudo que se recarga el doble de rápido', ico: '⬡', apply: (s, p) => { p.maxShield += 50; p.shield = p.maxShield; s.shieldRegen *= 2; } },
  { id: 'clock', name: 'Reloj roto', desc: 'Las balas enemigas van un 22% más lentas', ico: '◔', apply: s => { s.ebSlow *= 0.78; } },
  { id: 'rage', name: 'Furia acumulada', desc: '+5% de daño por cada sala despejada en el piso', ico: '♨', apply: s => { s.rage = 1; } },
  { id: 'codex', name: 'Códice antiguo', desc: '+40% de experiencia', ico: '✧', apply: s => { s.xpMult *= 1.4; } },
  { id: 'clover', name: 'Trébol de cuatro hojas', desc: 'Una opción más al subir de nivel', ico: '♣', apply: s => { s.choices += 1; } },
  { id: 'greed', name: 'Bolsa sin fondo', desc: '+60% de cristales y la tienda cuesta un 25% menos', ico: '◆', apply: s => { s.luck += 0.6; s.discount *= 0.75; } },
  { id: 'scanner', name: 'Escáner de grietas', desc: 'Revela el mapa de cada piso, salas secretas incluidas', ico: '⌖', apply: s => { s.scanner = 1; } },
  { id: 'orbit', name: 'Satélites gemelos', desc: '+2 drones orbitales', ico: '◉', apply: s => { s.drones += 2; } },
  { id: 'keyring', name: 'Llavero maestro', desc: '+3 llaves', ico: '⚷', apply: () => { run.keys += 3; } },
  { id: 'scope', name: 'Mira telescópica', desc: 'Balas un 35% más rápidas y +20% de daño', ico: '⊕', apply: s => { s.bspeed *= 1.35; s.dmg *= 1.2; } },
  { id: 'plates', name: 'Placas reactivas', desc: '-15% de daño recibido', ico: '▣', apply: s => { s.armor += 0.15; } },
  { id: 'overclock', name: 'Sobrerreloj', desc: '+12% de daño y +12% de cadencia', ico: '⚡', apply: s => { s.dmg *= 1.12; s.rate *= 1.12; } },
  { id: 'pod', name: 'Lanzadera', desc: '+2 misiles buscadores', ico: '➤', apply: s => { s.missiles += 2; } },
  { id: 'shard', name: 'Fragmento de la grieta', desc: '+1 singularidad', ico: '◐', apply: s => { s.hole += 1; } },
  { id: 'battery', name: 'Batería nova', desc: '+1 pulso nova', ico: '✺', apply: s => { s.nova += 1; } },
  { id: 'catalyst', name: 'Catalizador', desc: 'Tus impactos queman y saltan entre enemigos', ico: '♨', apply: s => { s.burn += 1; s.chain += 1; } },
  { id: 'leech', name: 'Sifón', desc: '40% de reparar 2 de vida al eliminar y +1 de regeneración', ico: '↻', apply: s => { s.vamp += 2; s.regen += 1; } },
];
const REL = Object.fromEntries(RELICS.map(r => [r.id, r]));

const META = [
  { id: 'hull', name: 'Casco reforzado', desc: '+15 vida máxima inicial', ico: '✚', max: 5, cost: l => 40 + l * 40 },
  { id: 'guns', name: 'Cañones calibrados', desc: '+8% daño base', ico: '✸', max: 5, cost: l => 50 + l * 45 },
  { id: 'magnet', name: 'Imán de cristales', desc: '+25 alcance de recolección', ico: '⊛', max: 3, cost: l => 30 + l * 30 },
  { id: 'shield', name: 'Escudo inicial', desc: '+15 escudo regenerable', ico: '⬡', max: 3, cost: l => 60 + l * 60 },
  { id: 'reroll', name: 'Recalibrador', desc: '+1 cambio de mejoras por partida', ico: '⟲', max: 2, cost: l => 80 + l * 80 },
  { id: 'xp', name: 'Academia de vuelo', desc: '+10% de experiencia', ico: '✧', max: 3, cost: l => 70 + l * 70 },
  { id: 'relic', name: 'Herencia', desc: 'Empiezas cada partida con una reliquia al azar', ico: '☀', max: 1, cost: () => 350 },
];

// Tipos de sala de cada piso
const ROOMS = {
  start: { name: 'Entrada', ico: '', color: '#7fc8ff' },
  combat: { name: 'Combate', ico: '', color: '#7fc8ff' },
  challenge: { name: 'Desafío', ico: '☠', color: '#ff5d7a' },
  treasure: { name: 'Cámara de reliquia', ico: '☀', color: '#ffd76a' },
  shop: { name: 'Mercader', ico: '◆', color: '#45e6ff' },
  repair: { name: 'Astillero', ico: '✚', color: '#3ef0a0' },
  event: { name: 'Anomalía', ico: '?', color: '#c88bff' },
  secret: { name: 'Sala secreta', ico: '✧', color: '#ffffff' },
  boss: { name: 'Guardián', ico: '♛', color: '#ff9a3c' },
  mini: { name: 'Minijefe', ico: '✪', color: '#ffb340' },
  shrine: { name: 'Altar de sangre', ico: '†', color: '#ff4d5e' },
  forge: { name: 'Forja estelar', ico: '⚒', color: '#ff9a3c' },
  gamble: { name: 'Ruleta del vacío', ico: '❖', color: '#e07bff' },
  wreck: { name: 'Pecio', ico: '☄', color: '#9fb4c8' },
  armory: { name: 'Arsenal', ico: '⚔', color: '#7fd0ff' },
  vault: { name: 'Veta de cristal', ico: '◈', color: '#ff8cf0' },
};
const RARE_ROOMS = ['shrine', 'forge', 'gamble', 'wreck', 'armory', 'vault'];

// Encuentros: cada sala de combate de un piso es de un tipo distinto (enemigos, reglas y ambiente propios).
const ENAME = { drone: 'drones', gunship: 'cañoneras', interceptor: 'interceptores', swarm: 'enjambres', miner: 'minadores', sniper: 'francotiradores', tank: 'acorazados',
  kamikaze: 'kamikazes', spitter: 'escupidores', bulb: 'bulbos', larva: 'larvas', wraith: 'espectros', obelisk: 'obeliscos', healer: 'sanadores' };
const ENCOUNTERS = {
  patrol: { name: 'Patrulla', sub: 'FUERZAS MIXTAS', w: 3 },
  nest: { name: 'Nido', sub: 'MUCHOS ENEMIGOS PEQUEÑOS', types: ['swarm', 'larva', 'drone'], mult: 1.3, w: 3, hue: '150,230,90', amb: 'spores', warp: 0.6 },
  battery: { name: 'Batería de artillería', sub: 'FUEGO A DISTANCIA', types: ['sniper', 'gunship', 'spitter', 'obelisk'], w: 3, hue: '255,120,90', amb: 'none', warp: 0.5 },
  rush: { name: 'Asalto relámpago', sub: 'ENEMIGOS VELOCES', types: ['kamikaze', 'interceptor', 'larva'], mult: 1.15, w: 3, hue: '255,170,60', amb: 'dust', warp: 2 },
  fortress: { name: 'Fortaleza', sub: 'BLINDADOS Y APOYO', types: ['tank', 'healer', 'obelisk', 'miner'], req: ['tank', 'obelisk'], w: 3, hue: '110,170,255', amb: 'fog', warp: 0.4 },
  mono: { name: 'Escuadrón', sub: 'UN SOLO TIPO DE ENEMIGO', w: 4 },
  mines: { name: 'Campo de minas', sub: 'VUELA CON CUIDADO · COFRE AL FINAL', min: 2, mult: 0.75, chest: true, w: 2.5, hue: '255,70,70', amb: 'embers', warp: 0.3 },
  belt: { name: 'Lluvia de asteroides', sub: 'RESISTE · MUCHOS CRISTALES', timer: 22, w: 2.5, hue: '190,160,120', amb: 'dust', warp: 1.8 },
  survive: { name: 'Emboscada', sub: 'RESISTE HASTA QUE SE ABRAN LOS PORTALES', min: 2, timer: 26, chest: true, w: 2.5, hue: '255,90,140', amb: 'storm', warp: 1.3 },
};
// Minijefes de sala (uno por zona): sueltan una mejora épica a elegir.
const MINIBOSSES = [
  { kind: 'corsair', name: 'CAPITÁN CORSARIO', img: 'mini1', size: 150, r: 46, col: '120,220,255', pats: ['aim3', 'drones', 'ring'] },
  { kind: 'reaper', name: 'SEGADORA DE CRISTAL', img: 'mini2', size: 160, r: 48, col: '255,110,220', pats: ['claws', 'shards', 'charge'] },
  { kind: 'colossus', name: 'COLOSO DE MAGMA', img: 'mini3', size: 165, r: 52, col: '255,150,50', pats: ['heavy', 'rocks', 'ring'] },
  { kind: 'brood', name: 'MADRE DE CRÍA', img: 'mini4', size: 165, r: 52, col: '190,255,90', pats: ['brood', 'spit', 'bulbs'] },
  { kind: 'watcher', name: 'VIGÍA DEL VACÍO', img: 'mini5', size: 160, r: 48, col: '255,215,110', pats: ['beam', 'blink', 'shards'] },
];

const addCry = n => { run.crystals += n; run.totalCrystals += n; return `+${n} cristales`; };
const EVENTS = [
  { title: 'Restos de un carguero', text: 'Encuentras un carguero destrozado flotando en silencio. Su bodega aún brilla.',
    opts: [{ label: 'Saquear la bodega', fx: () => addCry(irand(30, 55)) }] },
  { title: 'Altar de la grieta', text: 'Una estructura antigua susurra: “Entrega parte de tu casco y recibirás poder.”',
    opts: [{ label: 'Sacrificar 20 de vida máxima', fx: () => { player.maxHp = Math.max(30, player.maxHp - 20); player.hp = Math.min(player.hp, player.maxHp); return giveRandom('epic'); } },
      { label: 'Marcharse', fx: () => 'Te alejas del altar.' }] },
  { title: 'Tormenta iónica', text: 'Una tormenta eléctrica cruza la sala. Atravesarla dañará la nave, pero la carga podría mejorar tus sistemas.',
    opts: [{ label: 'Atravesar (-20 vida)', fx: () => { player.hp = Math.max(1, player.hp - 20); return giveRandom('rare'); } },
      { label: 'Esperar a que pase', fx: () => 'La tormenta se disipa sin más.' }] },
  { title: 'Nave a la deriva', text: 'Un piloto atrapado pide ayuda. A cambio, ofrece sus herramientas.',
    opts: [{ label: 'Ayudarle', fx: () => { player.hp = Math.min(player.maxHp, player.hp + 30); run.rerolls++; return '+30 vida y +1 cambio de mejoras'; } }] },
  { title: 'Mercado negro', text: 'Un contrabandista te ofrece tecnología prohibida por 40 cristales.',
    opts: [{ label: 'Pagar 40 ◆', need: 40, fx: () => { run.crystals -= 40; return giveRandom('epic'); } }, { label: 'Rechazar', fx: () => 'El contrabandista desaparece.' }] },
  { title: 'Cristal resonante', text: 'Un cristal gigante vibra al acercarte. Puedes absorber su energía o romperlo.',
    opts: [{ label: 'Absorber energía', fx: () => { player.maxShield += 20; player.shield = Math.max(player.shield, player.maxShield); return '+20 escudo máximo'; } },
      { label: 'Romperlo', fx: () => addCry(irand(15, 30)) }] },
  { title: 'Caja fuerte sellada', text: 'Una cápsula blindada flota entre los restos. La cerradura acepta una llave.',
    opts: [{ label: 'Usar 1 llave ⚷', needKey: 1, fx: () => { run.keys--; return giveRelic(); } }, { label: 'Dejarla', fx: () => 'Quizá en otra ocasión.' }] },
  { title: 'Cartógrafa errante', text: 'Una exploradora ha recorrido este piso. Vende sus mapas por 15 cristales, o te regala una llave si no puedes pagar.',
    opts: [{ label: 'Comprar el mapa (15 ◆)', need: 15, fx: () => { run.crystals -= 15; revealFloor(true); return 'El piso entero aparece en tu mapa, sala secreta incluida.'; } },
      { label: 'Pedir la llave', fx: () => { run.keys++; return '+1 llave ⚷'; } }] },
  { title: 'Banco de pruebas', text: 'Un laboratorio abandonado puede sobrecargar tu núcleo: sube un nivel al instante, pero el casco sufrirá.',
    opts: [{ label: 'Sobrecargar (-25% vida actual)', fx: () => { player.hp = Math.max(1, Math.round(player.hp * 0.75)); gainXp(run.xpNeed - run.xp + 0.01, true); return '¡Nivel ganado!'; } },
      { label: 'No tocar nada', fx: () => 'Sales del laboratorio.' }] },
];

// Rarezas: hallazgos con una decisión propia (se abren al volar sobre el objeto de la sala).
const RARE_EVENTS = {
  altar: () => ({ title: 'Altar de sangre', text: 'La piedra negra late despacio. Pide una parte de tu nave a cambio de poder.', opts: [
    { label: 'Ofrecer 30 de vida → mejora rara', cond: () => player.hp > 35, fx: () => { player.hp -= 30; shake = 10; return giveRandom('rare'); } },
    { label: 'Ofrecer 25 de vida máxima → reliquia', cond: () => player.maxHp > 60, fx: () => { player.maxHp -= 25; player.hp = Math.min(player.hp, player.maxHp); shake = 14; return giveRelic(); } },
    { label: 'No tocar nada', fx: () => 'Te alejas. El altar sigue latiendo a tu espalda.' }] }),
  forge: () => {
    const cost = Math.round(45 * Math.pow(1.33, run.sector - 1));
    const owned = UPGRADES.filter(u => (run.upgrades[u.id] || 0) > 0 && run.upgrades[u.id] < u.max);
    return { title: 'Forja estelar', text: 'Un crisol de metal fundido gira entre dos martillos automáticos. Aún funciona.', opts: [
      { label: 'Reforjar: +1 rango a una mejora que ya tienes', cond: () => owned.length > 0, fx: () => { const u = pick(owned); applyUpgrade(u); return `Reforjada: ${u.ico} ${u.name} (rango ${run.upgrades[u.id]})`; } },
      { label: `Fundir ${cost} ◆ → mejora épica`, need: cost, fx: () => { run.crystals -= cost; return giveRandom('epic'); } },
      { label: 'Seguir de largo', fx: () => 'Dejas la forja encendida para el siguiente piloto.' }] };
  },
  roulette: o => {
    const cost = Math.round(15 * Math.pow(1.33, run.sector - 1)), left = 3 - (o.spins || 0);
    const spin = big => () => {
      const c = big ? cost * 3 : cost, r = Math.random(); run.crystals -= c; o.spins = (o.spins || 0) + 1; if (o.spins >= 3) o.used = true;
      const t = big ? [0.22, 0.45, 0.6, 0.85, 0.97] : [0.34, 0.6, 0.75, 0.86, 0.96];
      if (r < t[0]) return 'La ruleta se detiene en negro. Nada.';
      if (r < t[1]) return '¡Premio! ' + addCry(Math.round(c * (big ? 2 : 2.5)));
      if (r < t[2]) { player.hp = Math.min(player.maxHp, player.hp + 30); return 'Casilla verde: reparas 30 de vida.'; }
      if (r < t[3]) { if (big) return giveRandom('rare'); run.keys++; return 'Casilla dorada: ganas una llave ⚷.'; }
      if (r < t[4]) return giveRandom(big ? 'epic' : 'rare');
      return big ? '¡Pleno! ' + giveRelic() : '¡Pleno! ' + giveRandom('epic');
    };
    return { title: 'Ruleta del vacío', text: `Una rueda de luces gira sola. Quedan ${left} tirada${left === 1 ? '' : 's'}.`, opts: [
      { label: `Apostar ${cost} ◆`, need: cost, fx: spin(false) },
      { label: `Apuesta fuerte ${cost * 3} ◆ (mejores premios)`, need: cost * 3, fx: spin(true) },
      { label: 'Guardarte los cristales', fx: () => 'La rueda sigue girando, indiferente.' }] };
  },
  wreck: () => ({ title: 'Pecio a la deriva', text: 'Un carguero partido en dos. La bodega sigue cerrada… y algo se mueve entre los restos.', opts: [
    { label: 'Forzar la bodega (botín o emboscada)', fx: () => {
      if (Math.random() < 0.55) { const k = Math.random() < 0.4; if (k) run.keys++; return addCry(irand(30, 50) + run.sector * 5) + (k ? ' y una llave ⚷' : ''); }
      triggerAmbush(); return '¡Era una trampa! Los portales se sellan. Sobrevive y el botín será tuyo.'; } },
    { label: 'Desmontar blindaje: repara 30 de vida', fx: () => { player.hp = Math.min(player.maxHp, player.hp + 30); return 'Sueldas las planchas a tu casco. +30 de vida.'; } },
    { label: 'No arriesgarse', fx: () => 'Rodeas el pecio sin hacer ruido.' }] }),
};
