// BICHARADA 2D – o mesmo pega-pega, visto de lado. Corre, pula e escala paredes com os braços.
import { physics, hasMod, makeRoster, createMatch, sfx, clamp, rr, rnd, fmtTime, drawAnimal2D } from './common.js';

export function start2D(cfg, ui) {
  const PH = physics(cfg);
  const gigante = hasMod(cfg, 'gigante'), mini = hasMod(cfg, 'mini'), neblina = hasMod(cfg, 'neblina'), turbo = hasMod(cfg, 'turbo');
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;touch-action:none';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');
  let W = 0, H = 0, DPR = 1;
  function resize() { DPR = cfg.light ? 1 : Math.min(devicePixelRatio, 2); W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; }
  resize(); addEventListener('resize', resize);

  // ---------------------------------------------------------------------------
  // Mapa (metros; y para cima). Retângulos: x, y (base), largura, altura
  // ---------------------------------------------------------------------------
  const MAPW = 64;
  const solids = [
    [-2, -30, MAPW + 4, 30, 'chao'],
    [-1, 0, 1, 14, 'cerca'], [MAPW, 0, 1, 14, 'cerca'],
    [6, 2.2, 5, 0.4, 'tabua'], [13, 4.2, 4, 0.4, 'tabua'], [3, 5.5, 4, 0.4, 'tabua'],
    [20, 0, 1.4, 7.5, 'tronco'], [17, 7.5, 7.4, 0.5, 'copa'], [21.4, 3.5, 3, 0.4, 'tabua'],
    [27, 0, 4, 2.5, 'caixa'], [29, 2.5, 2, 2, 'caixa'], [33, 3, 6, 0.4, 'tabua'],
    [40, 0, 5, 4.5, 'casa'], [46, 2, 3, 0.4, 'tabua'], [50, 0, 1, 6, 'muro'], [52, 4, 5, 0.4, 'tabua'],
    [57, 0, 2, 1.5, 'caixa'], [36, 6.5, 6, 0.4, 'tabua'], [9, 8.2, 5, 0.4, 'tabua'], [45, 8, 6, 0.4, 'tabua'],
  ].map(([x, y, w, h, k]) => ({ x, y, w, h, k }));
  const COLORS = { chao: '#6fbf5c', cerca: '#b07a45', tabua: '#c58641', tronco: '#8b5a2b', copa: '#3e9a48', caixa: '#d59a55', casa: '#e05a4f', muro: '#b9a6d9' };

  // ---------------------------------------------------------------------------
  // Jogadores
  // ---------------------------------------------------------------------------
  const roster = makeRoster(cfg);
  const you = roster[0];
  const BW = 0.8, BH = 0.9;
  const bodies = roster.map((p) => ({ p, x: 0, y: 0, vx: 0, vy: 0, onGround: false, wall: 0, face: 1, phase: rr(0, 6), think: 0, goalX: 0, chase: null, scale: 1, jumpCd: 0, climbing: false }));
  for (const b of bodies) b.p.body = b;
  const me = bodies[0];
  const sizeOf = (b) => (b.p.you && mini ? 0.6 : 1) * b.scale;

  function spawnAll() {
    const xs = [3, 10, 15, 24, 30, 36, 43, 48, 55, 60, 8, 33];
    xs.sort(() => rnd() - 0.5);
    bodies.forEach((b, i) => { b.x = xs[i % xs.length]; b.y = 10; b.vx = b.vy = 0; });
  }

  function overlap(b, s) { const w = BW * sizeOf(b), h = BH * sizeOf(b); return b.x - w / 2 < s.x + s.w && b.x + w / 2 > s.x && b.y < s.y + s.h && b.y + h > s.y; }
  function moveBody(b, wishX, dt, jump, climb) {
    const acc = b.onGround ? PH.accel : 3;
    b.vx += (wishX - b.vx) * Math.min(1, acc * dt);
    b.vy -= PH.gravity * dt;
    if (jump) {
      const jv = Math.sqrt(2 * PH.gravity * 2.2) * (turbo ? 1.15 : 1);
      if (b.onGround) { b.vy = jv; sfx.jump(); }
      else if (b.wall) { b.vy = jv * 0.9; b.vx = -b.wall * 5 * PH.speed; sfx.jump(); }
    }
    b.climbing = !!(climb && b.wall);
    if (b.climbing) b.vy = Math.max(b.vy, 3.4 * PH.speed);
    else if (b.wall && b.vy < -2) b.vy = -2;   // escorrega devagar na parede
    const w = BW * sizeOf(b), h = BH * sizeOf(b);
    b.x += b.vx * dt; b.wall = 0;
    for (const s of solids) if (overlap(b, s)) {
      if (b.vx > 0 || b.x < s.x) { b.x = s.x - w / 2 - 0.001; b.wall = 1; } else { b.x = s.x + s.w + w / 2 + 0.001; b.wall = -1; }
      b.vx = 0;
    }
    b.y += b.vy * dt; b.onGround = false;
    for (const s of solids) if (overlap(b, s)) {
      if (b.vy <= 0) { b.y = s.y + s.h; b.onGround = true; } else b.y = s.y - h - 0.001;
      b.vy = 0;
    }
    if (b.onGround) b.wall = b.wall && Math.abs(wishX) > 0.1 ? b.wall : 0;
    if (b.y < -5) { b.x = 5; b.y = 10; b.vx = b.vy = 0; }
  }

  // ---------------------------------------------------------------------------
  // Partida
  // ---------------------------------------------------------------------------
  let msgLines = [], msgUntil = 0, restartAt = 0;
  const say = (lines, secs = 2.2) => { msgLines = Array.isArray(lines) ? lines : [lines]; msgUntil = performance.now() + secs * 1000; };
  const match = createMatch(cfg, roster, {
    onStart(first) { say([first.you ? 'Você começa pegando!' : `${first.name} começa pegando!`, cfg.mode === 'infeccao' ? 'Modo infecção' : 'Pega-pega clássico'], 3); },
    onTag(a, b) {
      if (b.you) { sfx.tagged(); say(['Você foi pego!', cfg.mode === 'classico' ? 'Agora você é o pegador' : 'Ajude a pegar os outros']); navigator.vibrate?.(200); }
      else if (a.you) { sfx.tag(); say(`Pegou ${b.name}!`, 1.5); }
      else sfx.beep();
    },
    onEnd(r) { (r.youWon ? sfx.win : sfx.lose)(); say([r.title, r.sub, ...r.lines.slice(0, 5)], 8); restartAt = performance.now() + 8000; },
  });

  // ---------------------------------------------------------------------------
  // Controles: teclado e botões na tela (celular)
  // ---------------------------------------------------------------------------
  const keys = new Set(), touch = { l: false, r: false, j: false };
  const onKey = (e) => { if (e.type === 'keydown') { keys.add(e.code); if (e.code === 'Escape') ui.onExit?.(); } else keys.delete(e.code); };
  addEventListener('keydown', onKey); addEventListener('keyup', onKey);
  const pad = document.createElement('div');
  pad.innerHTML = '<button data-k="l">◀</button><button data-k="r">▶</button><button data-k="j">⤒</button>';
  pad.style.cssText = 'position:fixed;left:0;right:0;bottom:14px;display:flex;justify-content:space-between;padding:0 14px;pointer-events:none';
  pad.querySelectorAll('button').forEach((bt) => {
    bt.style.cssText = 'pointer-events:auto;width:76px;height:76px;border-radius:50%;border:0;background:rgba(20,24,36,.45);color:#fff;font-size:30px;margin:0 4px;touch-action:none';
    const k = bt.dataset.k;
    bt.addEventListener('pointerdown', (e) => { e.preventDefault(); touch[k] = true; });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) bt.addEventListener(ev, () => (touch[k] = false));
  });
  const left = document.createElement('div'); left.append(pad.children[0], pad.children[0]); pad.prepend(left);
  if (matchMedia('(pointer: coarse)').matches) document.body.appendChild(pad);

  function stepYou(dt) {
    const l = keys.has('KeyA') || keys.has('ArrowLeft') || touch.l, r = keys.has('KeyD') || keys.has('ArrowRight') || touch.r;
    const j = keys.has('KeyW') || keys.has('ArrowUp') || keys.has('Space') || touch.j;
    const dir = (r ? 1 : 0) - (l ? 1 : 0);
    const jumpNow = j && !me.jWas; me.jWas = j;
    const climb = dir !== 0 && me.wall === dir && j;  // segurando pulo contra a parede: escala
    moveBody(me, dir * 5 * PH.speed, dt, jumpNow && !(me.wall === dir && !me.onGround), climb);
    if (dir) me.face = dir;
  }
  function stepBot(b, dt) {
    const p = b.p, frozen = match.startDelay > 0 || match.clock < p.freezeUntil || match.over;
    let wish = 0, jump = false, climb = false;
    if (!frozen) {
      b.think -= dt;
      if (b.think <= 0) {
        b.think = rr(0.25, 0.5);
        if (p.it) {
          let best = null, bd = 1e9;
          for (const q of bodies) { if (q === b || q.p.it || match.clock < q.p.immuneUntil) continue; const d = Math.hypot(q.x - b.x, q.y - b.y); if (d < bd) { bd = d; best = q; } }
          b.chase = best;
        } else {
          b.chase = null;
          let th = null, td = 1e9;
          for (const q of bodies) { if (q === b || !q.p.it) continue; const d = Math.hypot(q.x - b.x, q.y - b.y); if (d < td) { td = d; th = q; } }
          if (th && td < 10) {
            b.goalX = b.x + Math.sign(b.x - th.x || 1) * 8;
            if (b.goalX < 2 || b.goalX > MAPW - 2) b.goalX = th.x + Math.sign(th.x - b.x) * 10; // encurralado: passa por cima
          } else if (Math.abs(b.goalX - b.x) < 1 || rnd() < 0.08) b.goalX = rr(2, MAPW - 2);
        }
      }
      const tx = b.chase ? b.chase.x : b.goalX, ty = b.chase ? b.chase.y : b.y;
      const dx = tx - b.x;
      if (Math.abs(dx) > 0.3) wish = Math.sign(dx) * (p.it ? 4.4 : 4.1) * PH.speed;
      climb = b.wall !== 0 && b.wall === Math.sign(dx) && (ty > b.y - 0.5 || !p.it);
      b.jumpCd -= dt;
      if (b.onGround && b.jumpCd <= 0 && ((ty > b.y + 1 && Math.abs(dx) < 5) || (!p.it && Math.abs(dx) < 1.5 && b.chase === null && rnd() < 0.05) || rnd() < 0.006)) { jump = true; b.jumpCd = 0.8; }
    }
    moveBody(b, wish, dt, jump, climb);
    if (Math.abs(b.vx) > 0.2) b.face = Math.sign(b.vx);
  }
  function checkTags() {
    for (const a of bodies) for (const b of bodies) {
      if (a === b || !a.p.it || b.p.it) continue;
      const sa = sizeOf(a), sb = sizeOf(b);
      const dx = Math.abs(a.x - b.x), dy = Math.abs((a.y + BH * sa / 2) - (b.y + BH * sb / 2));
      if (dx < (BW * (sa + sb)) / 2 + 0.15 && dy < (BH * (sa + sb)) / 2 + 0.1) match.tag(a.p, b.p);
    }
  }

  // ---------------------------------------------------------------------------
  // Desenho
  // ---------------------------------------------------------------------------
  const clouds = Array.from({ length: 8 }, () => ({ x: rr(0, MAPW), y: rr(9, 14), s: rr(1, 2) }));
  const cam = { x: 0, y: 0 };
  function draw() {
    const S = H / 13 * DPR;  // pixels por metro
    cam.x += (clamp(me.x, W * DPR / S / 2 - 1, MAPW + 1 - W * DPR / S / 2) - cam.x) * 0.15;
    cam.y += (clamp(me.y + 2.5, 5.6, 30) - cam.y) * 0.1;
    if (W * DPR / S > MAPW + 2) cam.x = MAPW / 2;
    const X = (x) => (x - cam.x) * S + cv.width / 2, Y = (y) => cv.height / 2 - (y - cam.y) * S;
    const sky = g.createLinearGradient(0, 0, 0, cv.height); sky.addColorStop(0, '#7cc4ff'); sky.addColorStop(1, '#dff1ff');
    g.fillStyle = sky; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = 'rgba(255,255,255,.9)';
    for (const c of clouds) { const cx = X(c.x * 0.6 + cam.x * 0.4), cy = Y(c.y); for (const [ox, oy, r] of [[0, 0, 0.8], [0.8, 0.2, 0.6], [-0.8, 0.2, 0.6]]) { g.beginPath(); g.arc(cx + ox * c.s * S, cy + oy * c.s * S, r * c.s * S, 0, 7); g.fill(); } }
    g.fillStyle = '#9fd39a';
    for (let i = -2; i < 12; i++) { const hx = X(i * 8 + cam.x * 0.5), hy = Y(0); g.beginPath(); g.ellipse(hx, hy, 6 * S, 3.5 * S, 0, Math.PI, 0); g.fill(); }
    for (const s of solids) {
      g.fillStyle = COLORS[s.k]; g.fillRect(X(s.x), Y(s.y + s.h), s.w * S + 1, s.h * S + 1);
      if (s.k === 'chao' || s.k === 'tabua' || s.k === 'caixa' || s.k === 'casa') { g.fillStyle = s.k === 'chao' ? '#5aa94e' : 'rgba(0,0,0,.12)'; g.fillRect(X(s.x), Y(s.y + s.h), s.w * S + 1, Math.min(0.15, s.h) * S); if (s.k === 'chao') { g.fillStyle = '#8a6a48'; g.fillRect(X(s.x), Y(s.y + s.h - 0.6), s.w * S + 1, 30 * S); } }
      if (s.k === 'copa') { g.fillStyle = '#3e9a48'; g.beginPath(); g.ellipse(X(s.x + s.w / 2), Y(s.y + 1), s.w / 2 * S * 1.1, 1.6 * S, 0, 0, 7); g.fill(); }
      if (s.k === 'casa') { g.fillStyle = '#8c3b33'; g.beginPath(); g.moveTo(X(s.x - 0.4), Y(s.y + s.h)); g.lineTo(X(s.x + s.w / 2), Y(s.y + s.h + 1.8)); g.lineTo(X(s.x + s.w + 0.4), Y(s.y + s.h)); g.fill(); g.fillStyle = '#ffe9a8'; g.fillRect(X(s.x + 1), Y(s.y + 3), S * 1.2, S); }
    }
    const t = performance.now() / 1000;
    for (const b of bodies) {
      const sz = sizeOf(b), s = BH * sz / 2.2 * S, cx = X(b.x), cy = Y(b.y) - 0.82 * s;
      const sp = Math.abs(b.vx); b.phase += 0.016 * (2 + sp * 2.5);
      let arms;
      if (b.climbing) arms = [[0.95 * b.face, -0.9 + Math.sin(t * 12) * 0.35], [0.95 * b.face, -0.9 - Math.sin(t * 12) * 0.35]];
      else if (!b.onGround) arms = [[-1.1, -0.9], [1.1, -0.9]];
      else { const k = Math.min(1, sp / 3); arms = [0, Math.PI].map((o) => [(0.3 + Math.sin(b.phase + o) * 0.7 * k) * b.face, 0.78 - Math.max(0, Math.cos(b.phase + o)) * 0.3 * k]); }
      g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(cx, Y(b.y), s * 0.8, s * 0.15, 0, 0, 7); g.fill();
      drawAnimal2D(g, cx, cy + (b.onGround ? -Math.abs(Math.sin(b.phase)) * s * 0.08 : 0), s, b.p, b.face, arms, b.p.it);
      g.font = `bold ${Math.round(12 * DPR)}px system-ui`; g.textAlign = 'center'; g.fillStyle = b.p.you ? '#fff36b' : '#fff';
      g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 3 * DPR; g.strokeText(b.p.name, cx, cy - 2.6 * s); g.fillText(b.p.name, cx, cy - 2.6 * s);
    }
    if (neblina) {
      const fx = X(me.x), fy = Y(me.y + 0.5), fog = g.createRadialGradient(fx, fy, S * 2, fx, fy, S * 7);
      fog.addColorStop(0, 'rgba(200,210,220,0)'); fog.addColorStop(1, 'rgba(200,210,220,0.97)');
      g.fillStyle = fog; g.fillRect(0, 0, cv.width, cv.height);
    }
    // HUD
    const status = match.startDelay > 0 ? `Começa em ${Math.ceil(match.startDelay)}` : you.it ? 'VOCÊ É O PEGADOR' : 'FUJA!';
    const its = roster.filter((p) => p.it).length;
    g.textAlign = 'center';
    g.fillStyle = you.it ? 'rgba(200,40,40,.9)' : 'rgba(18,22,34,.8)';
    const bw = 430 * DPR, bh = 64 * DPR; roundRect(cv.width / 2 - bw / 2, 10 * DPR, bw, bh, 16 * DPR); g.fill();
    g.fillStyle = '#fff'; g.font = `bold ${26 * DPR}px system-ui`; g.fillText(`${fmtTime(match.time)}  ·  ${status}`, cv.width / 2, 40 * DPR);
    g.font = `${14 * DPR}px system-ui`; g.fillText(`pegadores: ${its}/${roster.length}   ·   Esc = menu`, cv.width / 2, 62 * DPR);
    if (msgLines.length) {
      const lh = 34 * DPR, h = msgLines.length * lh + 30 * DPR, w = Math.min(cv.width - 20 * DPR, 520 * DPR), y0 = cv.height * 0.32 - h / 2;
      g.fillStyle = 'rgba(18,22,34,.85)'; roundRect(cv.width / 2 - w / 2, y0, w, h, 20 * DPR); g.fill();
      g.fillStyle = '#fff';
      msgLines.forEach((tx, i) => { g.font = i === 0 ? `bold ${30 * DPR}px system-ui` : `${20 * DPR}px system-ui`; g.fillText(tx, cv.width / 2, y0 + 42 * DPR + i * lh); });
    }
  }
  function roundRect(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  // ---------------------------------------------------------------------------
  // Laço: física a cada quadro, desenho a 30 quadros por segundo no modo leve
  // ---------------------------------------------------------------------------
  let last = performance.now(), drawAcc = 1, lastSec = -1, paused = false;
  function step(dt) {
    match.update(dt);
    stepYou(dt);
    for (const b of bodies) if (!b.p.you) stepBot(b, dt);
    for (const b of bodies) { const ts = gigante && b.p.it ? 1.5 : 1; b.scale += (ts - b.scale) * Math.min(1, 4 * dt); }
    checkTags();
    if (match.startDelay > 0 && Math.ceil(match.startDelay) !== lastSec) { lastSec = Math.ceil(match.startDelay); sfx.beep(); if (lastSec === 1) setTimeout(sfx.start, 900); }
    const now = performance.now();
    if (match.over && restartAt && now > restartAt) { restartAt = 0; match.start(); spawnAll(); }
    if (msgLines.length && now > msgUntil) msgLines = [];
  }
  function loop() {
    const now = performance.now();
    let dt = Math.min((now - last) / 1000, 0.1); last = now;
    if (!paused) while (dt > 0) { const d = Math.min(dt, 1 / 60); step(d); dt -= d; }
    drawAcc += (now - (loop.prev || now)) / 1000; loop.prev = now;
    if (!cfg.light || drawAcc >= 1 / 31) { drawAcc = 0; draw(); }
    requestAnimationFrame(loop);
  }
  match.start(); spawnAll();
  requestAnimationFrame(loop);
  const api = { bodies, match, roster, solids, step, draw, pause(v) { paused = v; } };
  window.__b = api;
  return api;
}
