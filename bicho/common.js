// BICHARADA – partes comuns ao modo 3D e ao modo 2D:
// bichos, chapéus, modificadores, configuração salva, regras do pega-pega e som.

export const ANIMALS = [
  { id: 'macaco',  name: 'Macaco',  emoji: '🐵', color: '#8a5a3b', face: '#e8c39e', ears: 'side' },
  { id: 'gato',    name: 'Gato',    emoji: '🐱', color: '#f0913a', face: '#fff1e0', ears: 'tri' },
  { id: 'coelho',  name: 'Coelho',  emoji: '🐰', color: '#e9e4ef', face: '#ffffff', ears: 'long' },
  { id: 'urso',    name: 'Urso',    emoji: '🐻', color: '#6b4a32', face: '#b88d6a', ears: 'round' },
  { id: 'sapo',    name: 'Sapo',    emoji: '🐸', color: '#5bbf4a', face: '#c9ef9b', ears: 'eyes' },
  { id: 'pinguim', name: 'Pinguim', emoji: '🐧', color: '#2a2f3a', face: '#ffffff', ears: 'none', beak: true },
  { id: 'porco',   name: 'Porco',   emoji: '🐷', color: '#f4a3b5', face: '#f8c3cf', ears: 'tri', snout: true },
  { id: 'raposa',  name: 'Raposa',  emoji: '🦊', color: '#e2662a', face: '#ffffff', ears: 'tri' },
];
export const HATS = [
  { id: 'nada', name: 'Sem chapéu' },
  { id: 'bone', name: 'Boné' },
  { id: 'coroa', name: 'Coroa' },
  { id: 'cartola', name: 'Cartola' },
  { id: 'flor', name: 'Flor' },
];
export const MODS = [
  { id: 'lua',     name: 'Gravidade da Lua', desc: 'pulos bem mais altos' },
  { id: 'turbo',   name: 'Turbo',            desc: 'todo mundo mais rápido' },
  { id: 'gelo',    name: 'Chão de gelo',     desc: 'tudo escorrega' },
  { id: 'neblina', name: 'Neblina',          desc: 'só dá para ver de perto' },
  { id: 'gigante', name: 'Pegador gigante',  desc: 'quem pega fica enorme' },
  { id: 'mini',    name: 'Mini',             desc: 'você fica pequenininho' },
];
export const BOT_NAMES = ['Tico', 'Juju', 'Bolota', 'Pipoca', 'Zeca', 'Lili', 'Nino', 'Fofa', 'Bidu', 'Mel', 'Teco', 'Dudu'];

const DEFAULT_CFG = { animal: 'macaco', color: '', hat: 'nada', name: 'Você', mode: 'classico', bots: 5, minutes: 2, mods: [], turn: 'passo', light: true };
export function loadCfg() {
  let c = {};
  try { c = JSON.parse(localStorage.getItem('bicho_cfg') || '{}'); } catch (e) { /* ignora */ }
  return Object.assign({}, DEFAULT_CFG, c);
}
export function saveCfg(c) { try { localStorage.setItem('bicho_cfg', JSON.stringify(c)); } catch (e) { /* ignora */ } }
export const animalById = (id) => ANIMALS.find((a) => a.id === id) || ANIMALS[0];
export const hasMod = (cfg, id) => cfg.mods.includes(id);

// Física comum (os dois modos usam os mesmos números)
export function physics(cfg) {
  const lua = hasMod(cfg, 'lua'), turbo = hasMod(cfg, 'turbo'), gelo = hasMod(cfg, 'gelo');
  return {
    gravity: lua ? 3.6 : 9.8,
    speed: turbo ? 1.4 : 1,
    grip: gelo ? 0.12 : 1,      // 1 = mão gruda, perto de 0 = escorrega
    accel: gelo ? 2 : 12,        // aceleração dos bots no chão
  };
}

let rndState = (Date.now() & 0xffffffff) >>> 0;
export function rnd() { rndState = (rndState + 0x6D2B79F5) | 0; let t = Math.imul(rndState ^ (rndState >>> 15), 1 | rndState); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
export const rr = (a, b) => a + rnd() * (b - a);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const fmtTime = (t) => { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

// Monta a lista de jogadores: você + bots com bichos e cores sorteados
export function makeRoster(cfg) {
  const you = { id: 0, name: cfg.name || 'Você', you: true, animal: animalById(cfg.animal), color: cfg.color || animalById(cfg.animal).color, hat: cfg.hat };
  const list = [you];
  const names = BOT_NAMES.slice().sort(() => rnd() - 0.5);
  for (let i = 0; i < cfg.bots; i++) {
    const a = ANIMALS[Math.floor(rnd() * ANIMALS.length)];
    list.push({ id: i + 1, name: names[i % names.length], you: false, animal: a, color: a.color, hat: HATS[Math.floor(rnd() * HATS.length)].id });
  }
  return list;
}

// ---------------------------------------------------------------------------
// Regras do pega-pega
//  clássico: um pegador; quem é pego vira o pegador (sem pegar de volta logo em seguida)
//  infecção: quem é pego também vira pegador; os pegadores ganham se pegarem todo mundo
// ---------------------------------------------------------------------------
export function createMatch(cfg, players, events = {}) {
  const m = {
    mode: cfg.mode, players, time: cfg.minutes * 60, over: false, result: null, clock: 0, startDelay: 3,
    start() {
      m.over = false; m.result = null; m.time = cfg.minutes * 60; m.clock = 0; m.startDelay = 3;
      for (const p of players) { p.it = false; p.itTime = 0; p.immuneUntil = 0; p.freezeUntil = 0; p.caught = 0; }
      const first = players[Math.floor(rnd() * players.length)];
      first.it = true; first.freezeUntil = 3;
      events.onStart?.(first);
    },
    canTag(a, b) {
      return !m.over && m.startDelay <= 0 && a.it && !b.it && m.clock >= a.freezeUntil && m.clock >= b.immuneUntil;
    },
    tag(a, b) {
      if (!m.canTag(a, b)) return false;
      b.it = true; b.freezeUntil = m.clock + 1.5; a.caught++;
      if (m.mode === 'classico') { a.it = false; a.immuneUntil = m.clock + 2.5; }
      events.onTag?.(a, b);
      if (m.mode === 'infeccao' && players.every((p) => p.it)) m.finish('todos');
      return true;
    },
    update(dt) {
      if (m.over) return;
      if (m.startDelay > 0) { m.startDelay -= dt; return; }
      m.clock += dt; m.time -= dt;
      for (const p of players) if (p.it) p.itTime += dt;
      if (m.time <= 0) m.finish('tempo');
    },
    finish(why) {
      if (m.over) return;
      m.over = true;
      let lines, youWon;
      if (m.mode === 'classico') {
        const sorted = players.slice().sort((x, y) => x.itTime - y.itTime);
        youWon = sorted[0].you;
        lines = sorted.map((p, i) => `${i + 1}. ${p.name}  –  ${Math.round(p.itTime)}s pegador`);
        m.result = { title: youWon ? 'Você venceu!' : `${sorted[0].name} venceu!`, sub: 'Ganha quem ficou menos tempo como pegador', lines, youWon };
      } else {
        const survivors = players.filter((p) => !p.it);
        const you = players.find((p) => p.you);
        youWon = why === 'todos' ? you.it : !you.it;
        lines = survivors.length ? survivors.map((p) => `Escapou: ${p.name}`) : ['Todo mundo foi pego!'];
        m.result = { title: why === 'todos' ? 'Os pegadores venceram!' : 'Os fujões venceram!', sub: youWon ? 'Seu time ganhou' : 'Seu time perdeu', lines, youWon };
      }
      events.onEnd?.(m.result);
    },
  };
  return m;
}

// ---------------------------------------------------------------------------
// Som sintetizado (nada para baixar)
// ---------------------------------------------------------------------------
let actx = null;
export function initAudio() { if (!actx) try { actx = new AudioContext(); } catch (e) { /* sem som */ } if (actx?.state === 'suspended') actx.resume(); }
function tone(f, t0, dur, vol, type = 'sine', f2 = 0) {
  if (!actx) return;
  const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + t0;
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur);
}
let lastTap = 0;
export const sfx = {
  tap(v = 1) { const n = performance.now(); if (n - lastTap < 60) return; lastTap = n; tone(140 + rnd() * 40, 0, 0.07, 0.12 * clamp(v, 0.2, 1), 'triangle', 70); },
  jump: () => tone(300, 0, 0.15, 0.08, 'sine', 600),
  tag: () => { tone(880, 0, 0.12, 0.2, 'square'); tone(660, 0.12, 0.2, 0.2, 'square'); },
  tagged: () => { tone(330, 0, 0.18, 0.25, 'sawtooth', 220); tone(220, 0.18, 0.3, 0.2, 'sawtooth', 160); },
  start: () => { tone(1200, 0, 0.12, 0.15, 'square'); tone(1200, 0.18, 0.35, 0.15, 'square', 1500); },
  beep: () => tone(700, 0, 0.08, 0.12, 'square'),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.12, 0.4, 0.15, 'triangle')),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.16, 0.4, 0.15, 'triangle')),
};

// ---------------------------------------------------------------------------
// Desenho do bicho em 2D (usado no modo 2D e na prévia do menu)
// x,y = centro do corpo; s = escala (raio do corpo em px); face = 1 direita / -1 esquerda
// arms = [[dx,dy],[dx,dy]] posição das mãos relativa ao corpo, em unidades de s
// ---------------------------------------------------------------------------
export function drawAnimal2D(g, x, y, s, look, face = 1, arms = null, it = false) {
  const a = look.animal, col = look.color, dark = shade(col, -0.25);
  arms = arms || [[-0.9, 0.9], [0.9, 0.9]];
  g.save(); g.translate(x, y); g.lineCap = 'round'; g.lineJoin = 'round';
  // braços atrás
  const shoulder = [[-0.55, -0.15], [0.55, -0.15]];
  g.strokeStyle = dark; g.lineWidth = s * 0.32;
  for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(shoulder[i][0] * s, shoulder[i][1] * s); g.lineTo(arms[i][0] * s, arms[i][1] * s); g.stroke(); }
  g.fillStyle = dark;
  for (let i = 0; i < 2; i++) { g.beginPath(); g.arc(arms[i][0] * s, arms[i][1] * s, s * 0.24, 0, 7); g.fill(); }
  // corpo
  g.fillStyle = col; g.beginPath(); g.ellipse(0, 0.1 * s, s * 0.8, s * 0.72, 0, 0, 7); g.fill();
  if (a.id === 'pinguim') { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0.1 * s * face, 0.2 * s, s * 0.45, s * 0.5, 0, 0, 7); g.fill(); }
  // cabeça
  const hx = 0.15 * s * face, hy = -0.85 * s, hr = s * 0.55;
  g.fillStyle = col;
  const ear = (ex, ey, kind) => {
    g.save(); g.translate(hx + ex * hr, hy + ey * hr);
    if (kind === 'tri') { g.beginPath(); g.moveTo(-0.3 * hr, 0.2 * hr); g.lineTo(0, -0.55 * hr); g.lineTo(0.3 * hr, 0.2 * hr); g.closePath(); g.fill(); }
    else if (kind === 'long') { g.beginPath(); g.ellipse(0, -0.6 * hr, 0.2 * hr, 0.65 * hr, ex * 0.3, 0, 7); g.fill(); g.fillStyle = '#f7b8c8'; g.beginPath(); g.ellipse(0, -0.6 * hr, 0.09 * hr, 0.45 * hr, ex * 0.3, 0, 7); g.fill(); g.fillStyle = col; }
    else if (kind === 'round') { g.beginPath(); g.arc(0, 0, 0.28 * hr, 0, 7); g.fill(); }
    else if (kind === 'side') { g.beginPath(); g.arc(0, 0, 0.3 * hr, 0, 7); g.fill(); g.fillStyle = a.face; g.beginPath(); g.arc(0, 0, 0.16 * hr, 0, 7); g.fill(); g.fillStyle = col; }
    else if (kind === 'eyes') { g.beginPath(); g.arc(0, 0, 0.3 * hr, 0, 7); g.fill(); }
    g.restore();
  };
  if (a.ears === 'tri') { ear(-0.55, -0.7, 'tri'); ear(0.55, -0.7, 'tri'); }
  if (a.ears === 'long') { ear(-0.35, -0.75, 'long'); ear(0.35, -0.75, 'long'); }
  if (a.ears === 'round') { ear(-0.7, -0.7, 'round'); ear(0.7, -0.7, 'round'); }
  if (a.ears === 'side') { ear(-1.0, -0.1, 'side'); ear(1.0, -0.1, 'side'); }
  if (a.ears === 'eyes') { ear(-0.45, -0.75, 'eyes'); ear(0.45, -0.75, 'eyes'); }
  g.beginPath(); g.arc(hx, hy, hr, 0, 7); g.fill();
  // rosto
  g.fillStyle = a.face; g.beginPath(); g.ellipse(hx + 0.18 * hr * face, hy + 0.2 * hr, hr * 0.62, hr * 0.55, 0, 0, 7); g.fill();
  const eyeY = a.ears === 'eyes' ? hy - 0.75 * hr : hy - 0.12 * hr;
  for (const ex of [-0.28, 0.42]) {
    const exx = hx + ex * hr * face + (a.ears === 'eyes' ? (ex < 0 ? -0.15 : -0.05) * hr * face : 0);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(exx, eyeY, hr * 0.2, 0, 7); g.fill();
    g.fillStyle = '#1b1b24'; g.beginPath(); g.arc(exx + 0.06 * hr * face, eyeY, hr * 0.11, 0, 7); g.fill();
  }
  if (a.beak) { g.fillStyle = '#f5a623'; g.beginPath(); g.moveTo(hx + 0.4 * hr * face, hy + 0.1 * hr); g.lineTo(hx + 0.95 * hr * face, hy + 0.25 * hr); g.lineTo(hx + 0.4 * hr * face, hy + 0.4 * hr); g.fill(); }
  else if (a.snout) { g.fillStyle = shade(col, -0.1); g.beginPath(); g.ellipse(hx + 0.55 * hr * face, hy + 0.3 * hr, hr * 0.28, hr * 0.2, 0, 0, 7); g.fill(); g.fillStyle = '#9b4b5c'; for (const d of [-0.1, 0.1]) { g.beginPath(); g.arc(hx + (0.55 + d) * hr * face, hy + 0.3 * hr, hr * 0.05, 0, 7); g.fill(); } }
  else { g.fillStyle = '#1b1b24'; g.beginPath(); g.arc(hx + 0.62 * hr * face, hy + 0.22 * hr, hr * 0.09, 0, 7); g.fill(); }
  g.strokeStyle = '#1b1b24'; g.lineWidth = hr * 0.07; g.beginPath(); g.arc(hx + 0.4 * hr * face, hy + 0.38 * hr, hr * 0.16, 0.2, 2.6); g.stroke();
  drawHat2D(g, hx, hy - hr * 0.8, hr, look.hat, face);
  if (it) { // marcador de pegador: seta vermelha em cima
    g.fillStyle = '#ff3b3b'; g.strokeStyle = '#fff'; g.lineWidth = s * 0.06;
    const ty = hy - hr * 2.1;
    g.beginPath(); g.moveTo(hx - hr * 0.45, ty - hr * 0.5); g.lineTo(hx + hr * 0.45, ty - hr * 0.5); g.lineTo(hx, ty + hr * 0.1); g.closePath(); g.fill(); g.stroke();
  }
  g.restore();
}
function drawHat2D(g, x, y, r, hat, face) {
  g.save(); g.translate(x, y);
  if (hat === 'bone') { g.fillStyle = '#e63946'; g.beginPath(); g.arc(0, 0.15 * r, r * 0.62, Math.PI, 0); g.fill(); g.fillRect(0, 0.05 * r, r * 0.95 * face, r * 0.14); }
  if (hat === 'coroa') { g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(-0.5 * r, 0.15 * r); g.lineTo(-0.5 * r, -0.35 * r); g.lineTo(-0.25 * r, -0.1 * r); g.lineTo(0, -0.45 * r); g.lineTo(0.25 * r, -0.1 * r); g.lineTo(0.5 * r, -0.35 * r); g.lineTo(0.5 * r, 0.15 * r); g.closePath(); g.fill(); }
  if (hat === 'cartola') { g.fillStyle = '#22222c'; g.fillRect(-0.7 * r, 0, 1.4 * r, 0.15 * r); g.fillRect(-0.42 * r, -0.8 * r, 0.84 * r, 0.85 * r); g.fillStyle = '#e63946'; g.fillRect(-0.42 * r, -0.2 * r, 0.84 * r, 0.14 * r); }
  if (hat === 'flor') { g.fillStyle = '#ff7eb6'; for (let i = 0; i < 5; i++) { const a = i * 1.2566; g.beginPath(); g.arc(Math.cos(a) * 0.22 * r + 0.3 * r, Math.sin(a) * 0.22 * r, 0.16 * r, 0, 7); g.fill(); } g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(0.3 * r, 0, 0.12 * r, 0, 7); g.fill(); }
  g.restore();
}
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, gg = (n >> 8) & 255, b = n & 255;
  const f = (c) => Math.round(clamp(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt, 0, 255));
  return '#' + ((1 << 24) | (f(r) << 16) | (f(gg) << 8) | f(b)).toString(16).slice(1);
}
