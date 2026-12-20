// BICHARADA 3D – pega-pega em VR sem pernas: você anda empurrando o chão com os braços.
// Também roda no PC (teclado e mouse) para testar.
import * as THREE from 'three';
import { physics, hasMod, makeRoster, createMatch, sfx, clamp, rr, rnd, fmtTime, shade } from './common.js';

const V3 = THREE.Vector3;

export function start3D(cfg, ui) {
  const vr = !!ui.session;
  const PH = physics(cfg);
  const turbo = hasMod(cfg, 'turbo'), gigante = hasMod(cfg, 'gigante'), mini = hasMod(cfg, 'mini');

  // ---------------------------------------------------------------------------
  // Renderizador leve: sem sombras, sem antialias, resolução um pouco menor no VR
  // ---------------------------------------------------------------------------
  const renderer = new THREE.WebGLRenderer({ antialias: !cfg.light, powerPreference: 'high-performance' });
  renderer.setPixelRatio(cfg.light ? 1 : Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  renderer.xr.setFramebufferScaleFactor(cfg.light ? 0.8 : 1);
  renderer.xr.setFoveation(1);
  document.body.appendChild(renderer.domElement);

  const SKY = 0xa8dcff;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(hasMod(cfg, 'neblina') ? 0xc9d3dc : SKY);
  scene.fog = hasMod(cfg, 'neblina') ? new THREE.Fog(0xc9d3dc, 3, 16) : new THREE.Fog(SKY, 35, 90);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6f8a5a, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(8, 15, 6); scene.add(sun);

  const rig = new THREE.Group(); scene.add(rig);
  const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.03, 200);
  camera.rotation.order = 'YXZ';
  rig.add(camera);
  if (mini) rig.scale.setScalar(0.55);
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

  const mats = new Map();
  const mat = (c) => { const k = String(c); if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color: c })); return mats.get(k); };

  // ---------------------------------------------------------------------------
  // Mapa: parquinho com árvore, torres, ponte, casinha, caixas, pedras e barras.
  // Cada peça tem uma função de distância (para as mãos grudarem e para os bots).
  // ---------------------------------------------------------------------------
  const cols = [];
  const geoFor = (type, P) => type === 'box' ? new THREE.BoxGeometry(P.x * 2, P.y * 2, P.z * 2)
    : type === 'sphere' ? new THREE.SphereGeometry(P.r, 14, 10) : new THREE.CylinderGeometry(P.r, P.r, P.h * 2, 14);
  function add(type, P, pos, color, rot = [0, 0, 0], visible = true) {
    const mesh = new THREE.Mesh(geoFor(type, P), mat(color));
    mesh.position.set(...pos); mesh.rotation.set(...rot); mesh.visible = visible;
    scene.add(mesh); mesh.updateMatrixWorld(true);
    const br = type === 'box' ? Math.hypot(P.x, P.y, P.z) : type === 'sphere' ? P.r : Math.hypot(P.r, P.h);
    const c = { type, P, mesh, inv: mesh.matrixWorld.clone().invert(), c: mesh.position.clone(), br };
    cols.push(c); return c;
  }
  const box = (x, y, z, sx, sy, sz, color, rot) => add('box', { x: sx / 2, y: sy / 2, z: sz / 2 }, [x, y, z], color, rot);
  const GROUND = 0x7cc46a, WOOD = 0xb07a45, WOOD2 = 0x8b5a2b, STONE = 0x9aa3ad;
  const HALF = 22;
  add('box', { x: HALF + 2, y: 0.5, z: HALF + 2 }, [0, -0.5, 0], GROUND);
  for (const [x, z, sx, sz] of [[0, -HALF, HALF * 2, 0.3], [0, HALF, HALF * 2, 0.3], [-HALF, 0, 0.3, HALF * 2], [HALF, 0, 0.3, HALF * 2]]) box(x, 1.25, z, sx, 2.5, sz, WOOD);
  // árvore no meio
  add('cyl', { r: 0.9, h: 4.5 }, [0, 4.5, 0], WOOD2);
  add('sphere', { r: 3.4 }, [0, 10, 0], 0x3e9a48);
  for (let i = 0; i < 5; i++) { const a = i * 1.37, h = 1.8 + i * 1.3; box(Math.cos(a) * 1.9, h, Math.sin(a) * 1.9, 2.2, 0.25, 1.1, WOOD, [0, -a, 0]); }
  // torres e ponte
  box(-12, 2.25, -9, 4, 4.5, 4, 0xe8b04a);
  box(-12, 2.25, 7, 4, 4.5, 4, 0x5aa0e0);
  box(-12, 4.4, -1, 1.6, 0.25, 12, WOOD);
  box(-12, 1.45, -14.2, 2.2, 0.3, 6.2, WOOD, [-0.72, 0, 0]);   // rampa
  // casinha com telhado
  box(12, 1.5, -10, 6, 3, 5, 0xe05a4f);
  box(12, 3.65, -11.25, 6.6, 0.25, 3.0, 0x8c3b33, [0.6, 0, 0]);
  box(12, 3.65, -8.75, 6.6, 0.25, 3.0, 0x8c3b33, [-0.6, 0, 0]);
  // caixas
  for (const [x, z, n] of [[6, 4, 2], [7.2, 4, 1], [-5, 10, 3], [-4, 10, 1], [15, 9, 2], [3, -16, 1], [-17, -1, 1], [9, 15, 1]]) for (let k = 0; k < n; k++) box(x, 0.5 + k, z, 1, 1, 1, k % 2 ? 0xd59a55 : 0xc58641);
  // pedras e troncos
  add('sphere', { r: 1.3 }, [5, -0.2, 11], STONE);
  add('sphere', { r: 0.9 }, [-7, -0.1, 16], STONE);
  add('sphere', { r: 1.6 }, [17, -0.4, 2], STONE);
  add('cyl', { r: 0.4, h: 2.5 }, [-6, 0.4, -4], WOOD2, [0, 0.4, Math.PI / 2]);
  add('cyl', { r: 0.4, h: 2 }, [16, 0.4, 16], WOOD2, [0, -0.8, Math.PI / 2]);
  // barras de macaco
  for (const x of [1, 7]) for (const z of [-11, -13]) add('cyl', { r: 0.08, h: 1.4 }, [x, 1.4, z], 0x4a77d4);
  for (let i = 0; i <= 8; i++) add('cyl', { r: 0.05, h: 1.05 }, [1 + i * 0.75, 2.8, -12], 0xf2c94c, [Math.PI / 2, 0, 0]);
  add('cyl', { r: 0.06, h: 3 }, [4, 2.8, -11], 0x4a77d4, [0, 0, Math.PI / 2]);
  add('cyl', { r: 0.06, h: 3 }, [4, 2.8, -13], 0x4a77d4, [0, 0, Math.PI / 2]);
  // muro de escalada
  box(-17, 2, 14, 0.5, 4, 6, 0xb9a6d9);
  for (let i = 0; i < 14; i++) add('sphere', { r: 0.12 }, [-16.7, 0.5 + (i % 7) * 0.5, 11.8 + Math.floor(i / 7) * 2.5 + (i % 2) * 0.6], [0xff6b6b, 0xffd23f, 0x4ecdc4][i % 3]);
  // flores e grama de enfeite (sem colisão)
  const deco = new THREE.InstancedMesh(new THREE.ConeGeometry(0.08, 0.35, 4), mat(0x5aa94e), 160);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 160; i++) { m4.makeTranslation(rr(-HALF + 1, HALF - 1), 0.15, rr(-HALF + 1, HALF - 1)); deco.setMatrixAt(i, m4); }
  scene.add(deco);
  // morros ao longe
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2, r = 45 + rr(0, 10);
    const hill = new THREE.Mesh(new THREE.ConeGeometry(rr(8, 14), rr(6, 14), 6), mat(i % 2 ? 0x6bb35e : 0x5a9e52));
    hill.position.set(Math.cos(a) * r, 2, Math.sin(a) * r); scene.add(hill);
  }

  const _p = new V3();
  function sdfOne(c, wp) {
    const p = _p.copy(wp).applyMatrix4(c.inv), P = c.P;
    if (c.type === 'box') {
      const qx = Math.abs(p.x) - P.x, qy = Math.abs(p.y) - P.y, qz = Math.abs(p.z) - P.z;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0);
    }
    if (c.type === 'sphere') return p.length() - P.r;
    const dx = Math.hypot(p.x, p.z) - P.r, dy = Math.abs(p.y) - P.h;
    return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  }
  function sdf(p, maxR = 1) {
    let d = 1e9;
    for (const c of cols) {
      if (c.c.distanceTo(p) - c.br > maxR) continue;
      const v = sdfOne(c, p); if (v < d) d = v;
    }
    return d;
  }
  const _n = new V3(), _q = new V3();
  function normalAt(p, out) {
    const e = 0.004;
    out.set(
      sdf(_q.copy(p).setX(p.x + e)) - sdf(_q.copy(p).setX(p.x - e)),
      sdf(_q.copy(p).setY(p.y + e)) - sdf(_q.copy(p).setY(p.y - e)),
      sdf(_q.copy(p).setZ(p.z + e)) - sdf(_q.copy(p).setZ(p.z - e)));
    return out.lengthSq() > 0 ? out.normalize() : out.set(0, 1, 0);
  }
  // empurra uma esfera para fora das peças; devolve a normal do último contato (ou null)
  function pushOut(p, r, nOut) {
    let hit = null;
    for (let it = 0; it < 3; it++) {
      const d = sdf(p, r + 0.5);
      if (d >= r) break;
      normalAt(p, nOut); p.addScaledVector(nOut, r - d + 0.001); hit = nOut;
    }
    return hit;
  }
  function groundBelow(x, y, z) {
    const p = new V3(x, y, z);
    for (let i = 0; i < 24; i++) { const d = sdf(p, 2); if (d < 0.02) break; p.y -= Math.max(d, 0.05); if (p.y < -0.5) return 0; }
    return p.y;
  }
  const SPAWNS = [[0, 6], [5, -4], [-6, 3], [8, 8], [-8, -14], [14, 0], [-3, -8], [3, 15], [-15, 3], [16, -16], [-18, -18], [10, -2]];

  // ---------------------------------------------------------------------------
  // Bichos em 3D (formas simples)
  // ---------------------------------------------------------------------------
  const sph = new THREE.SphereGeometry(1, 14, 10), cone = new THREE.ConeGeometry(1, 1, 8), cylG = new THREE.CylinderGeometry(1, 1, 1, 8);
  function part(g, color, s, pos, parent) { const m = new THREE.Mesh(g, mat(color)); m.scale.set(...s); m.position.set(...pos); parent.add(m); return m; }
  function nameSprite(text) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const g = c.getContext('2d'); g.font = 'bold 40px system-ui'; g.textAlign = 'center';
    g.fillStyle = 'rgba(20,24,36,0.65)'; const w = g.measureText(text).width + 30; g.fillRect(128 - w / 2, 6, w, 52);
    g.fillStyle = '#fff'; g.fillText(text, 128, 46);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false }));
    s.scale.set(0.8, 0.2, 1); return s;
  }
  function makeAvatar(look) {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const a = look.animal, col = look.color, dark = shade(col, -0.25);
    part(sph, col, [0.32, 0.3, 0.29], [0, 0, 0], body);
    if (a.id === 'pinguim') part(sph, 0xffffff, [0.24, 0.24, 0.12], [0, -0.02, 0.2], body);
    const head = new THREE.Group(); head.position.set(0, 0.38, 0.06); body.add(head);
    part(sph, col, [0.23, 0.22, 0.22], [0, 0, 0], head);
    part(sph, a.face, [0.16, 0.13, 0.1], [0, -0.03, 0.16], head);
    const eyeY = a.ears === 'eyes' ? 0.19 : 0.06;
    for (const sx of [-1, 1]) {
      part(sph, 0xffffff, [0.055, 0.055, 0.04], [sx * 0.08, eyeY, 0.18], head);
      part(sph, 0x1b1b24, [0.028, 0.028, 0.02], [sx * 0.08, eyeY, 0.215], head);
      if (a.ears === 'tri') { const e = part(cone, col, [0.07, 0.15, 0.05], [sx * 0.13, 0.21, 0], head); e.rotation.z = -sx * 0.3; }
      if (a.ears === 'long') { const e = part(sph, col, [0.05, 0.2, 0.035], [sx * 0.08, 0.36, -0.02], head); e.rotation.z = -sx * 0.12; }
      if (a.ears === 'round') part(sph, col, [0.07, 0.07, 0.04], [sx * 0.16, 0.17, 0], head);
      if (a.ears === 'side') part(sph, col, [0.04, 0.08, 0.08], [sx * 0.23, 0.02, 0], head);
      if (a.ears === 'eyes') part(sph, col, [0.08, 0.08, 0.08], [sx * 0.08, 0.17, 0.12], head);
    }
    if (a.beak) { const b = part(cone, 0xf5a623, [0.05, 0.12, 0.04], [0, -0.02, 0.27], head); b.rotation.x = Math.PI / 2; }
    else if (a.snout) { const s = part(cylG, shade(col, -0.12), [0.07, 0.06, 0.05], [0, -0.03, 0.25], head); s.rotation.x = Math.PI / 2; }
    else part(sph, 0x1b1b24, [0.03, 0.025, 0.02], [0, 0, 0.26], head);
    // chapéu
    if (look.hat === 'bone') { part(sph, 0xe63946, [0.2, 0.1, 0.2], [0, 0.17, 0], head); part(cylG, 0xe63946, [0.12, 0.015, 0.12], [0, 0.17, 0.17], head); }
    if (look.hat === 'coroa') for (let i = 0; i < 5; i++) { const ang = i / 5 * Math.PI * 2; part(cone, 0xffd23f, [0.04, 0.1, 0.04], [Math.cos(ang) * 0.1, 0.25, Math.sin(ang) * 0.1], head); }
    if (look.hat === 'cartola') { part(cylG, 0x22222c, [0.2, 0.02, 0.2], [0, 0.19, 0], head); part(cylG, 0x22222c, [0.12, 0.2, 0.12], [0, 0.3, 0], head); }
    if (look.hat === 'flor') part(sph, 0xff7eb6, [0.07, 0.07, 0.03], [0.12, 0.18, 0.08], head);
    // braços: cilindro do ombro até a mão
    const arms = [-1, 1].map((sx) => ({ sx, arm: part(cylG, dark, [0.055, 1, 0.055], [0, 0, 0], body), paw: part(sph, dark, [0.08, 0.07, 0.08], [0, 0, 0], body), sh: new V3(sx * 0.24, 0.1, 0.05) }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 20), new THREE.MeshBasicMaterial({ color: 0xff3030 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.95; ring.visible = false; root.add(ring);
    const tag = nameSprite(look.name); tag.position.y = 1.2; root.add(tag);
    return { root, body, arms, ring, tag };
  }
  const _v = new V3(), _up = new V3(0, 1, 0), _qa = new THREE.Quaternion();
  function setArm(a, hand) {
    a.paw.position.copy(hand);
    _v.copy(hand).sub(a.sh); const len = Math.max(_v.length(), 0.01);
    a.arm.position.copy(a.sh).addScaledVector(_v, 0.5);
    a.arm.scale.y = len; a.arm.quaternion.setFromUnitVectors(_up, _v.divideScalar(len));
  }

  // ---------------------------------------------------------------------------
  // Jogadores
  // ---------------------------------------------------------------------------
  const roster = makeRoster(cfg);
  const you = roster[0];
  const BOT_R = 0.33;
  const agents = roster.slice(1).map((p) => {
    const av = makeAvatar(p); scene.add(av.root);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.35, 12), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.25, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; scene.add(shadow);
    return { p, av, shadow, pos: new V3(), vel: new V3(), onGround: false, yaw: rr(0, 6.28), think: 0, goal: new V3(), wall: null, phase: rr(0, 6), jumpCd: 0, scale: 1 };
  });
  for (const a of agents) a.p.agent = a;

  // você: no VR o "corpo" é a cabeça e as duas mãos
  const HEAD_R = 0.2, HAND_R = 0.06;
  const me = { vel: new V3(), hist: [], touching: false, ground: false, slide: new V3() };
  const pawGeo = new THREE.SphereGeometry(1, 14, 10);
  const pawMat = new THREE.MeshLambertMaterial({ color: you.color });
  const hands = ['left', 'right'].map((side) => {
    const mesh = new THREE.Mesh(pawGeo, pawMat); mesh.scale.set(0.055, 0.045, 0.07);
    scene.add(mesh); mesh.visible = false;
    return { side, mesh, ctrl: null, gp: null, pos: new V3(), lock: new V3(), n: new V3(0, 1, 0), touching: false, target: new V3(), lastTouchT: 0 };
  });
  if (vr) for (let i = 0; i < 2; i++) {
    const g = renderer.xr.getControllerGrip(i); rig.add(g);
    g.addEventListener('connected', (e) => { const h = e.data.handedness === 'left' ? hands[0] : hands[1]; h.ctrl = g; h.gp = e.data.gamepad; h.mesh.visible = true; });
    g.addEventListener('disconnected', () => { for (const h of hands) if (h.ctrl === g) { h.ctrl = null; h.gp = null; h.mesh.visible = false; } });
  }
  const pulse = (h, v, ms) => { try { h.gp?.hapticActuators?.[0]?.pulse(v, ms); } catch (e) { /* ignora */ } };

  const headW = new V3();
  const headPos = (out = headW) => camera.getWorldPosition(out);
  const sc = () => rig.scale.x;

  // modo PC: corpo de bot controlado pelo teclado
  const desk = { pos: new V3(), vel: new V3(), yaw: 0, pitch: 0, onGround: false, keys: new Set(), swipe: 0, phase: 0, wall: null };
  const deskPaws = [0, 1].map(() => { const m = new THREE.Mesh(pawGeo, pawMat); m.scale.set(0.05, 0.04, 0.06); camera.add(m); return m; });
  if (vr) deskPaws.forEach((m) => (m.visible = false));

  // ---------------------------------------------------------------------------
  // Painéis de texto (relógio no pulso e recado na frente dos olhos)
  // ---------------------------------------------------------------------------
  function textPanel(w, h, pw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, pw * h / w), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, fog: false }));
    m.renderOrder = 10; return { c, g: c.getContext('2d'), tex, m, last: '' };
  }
  const wrist = textPanel(256, 128, 0.14);
  scene.add(wrist.m);
  const msg = textPanel(512, 320, 0.9);
  msg.m.position.set(0, -0.05, -1.4); camera.add(msg.m);
  let msgUntil = 0, msgLines = [];
  function say(lines, secs = 2.2) { msgLines = Array.isArray(lines) ? lines : [lines]; msgUntil = performance.now() + secs * 1000; drawMsg(); }
  function drawMsg() {
    const { g, c } = msg; g.clearRect(0, 0, c.width, c.height);
    if (!msgLines.length) { msg.tex.needsUpdate = true; return; }
    const lh = 44, h = msgLines.length * lh + 40;
    g.fillStyle = 'rgba(18,22,34,0.82)'; roundRect(g, 10, (c.height - h) / 2, c.width - 20, h, 26); g.fill();
    g.textAlign = 'center'; g.fillStyle = '#fff';
    msgLines.forEach((t, i) => { g.font = i === 0 ? 'bold 40px system-ui' : '28px system-ui'; g.fillText(t, c.width / 2, (c.height - h) / 2 + 52 + i * lh); });
    msg.tex.needsUpdate = true;
    ui.hud?.(msgLines.join(' · '));
  }
  function drawWrist() {
    const status = match.startDelay > 0 ? `Começa em ${Math.ceil(match.startDelay)}` : (you.it ? 'VOCÊ É O PEGADOR' : 'FUJA!');
    const key = fmtTime(match.time) + status + roster.filter((p) => p.it).length;
    if (key === wrist.last) return; wrist.last = key;
    const { g, c } = wrist; g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = you.it ? 'rgba(200,40,40,0.9)' : 'rgba(18,22,34,0.85)'; roundRect(g, 4, 4, 248, 120, 22); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center';
    g.font = 'bold 48px system-ui'; g.fillText(fmtTime(match.time), 128, 58);
    g.font = 'bold 22px system-ui'; g.fillText(status, 128, 98);
    wrist.tex.needsUpdate = true;
    if (!vr) ui.hud?.(`${fmtTime(match.time)} · ${status} · pegadores: ${roster.filter((p) => p.it).length}/${roster.length}`);
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  // ---------------------------------------------------------------------------
  // Partida
  // ---------------------------------------------------------------------------
  let restartAt = 0;
  const match = createMatch(cfg, roster, {
    onStart(first) { say([first.you ? 'Você começa pegando!' : `${first.name} começa pegando!`, cfg.mode === 'infeccao' ? 'Modo infecção: pegou, vira pegador' : 'Encoste para passar o pega'], 3); },
    onTag(a, b) {
      if (b.you) { sfx.tagged(); say(cfg.mode === 'classico' ? ['Você foi pego!', 'Agora você é o pegador'] : ['Você foi pego!', 'Agora ajude a pegar os outros']); hands.forEach((h) => pulse(h, 1, 300)); }
      else if (a.you) { sfx.tag(); say(`Pegou ${b.name}!`, 1.5); hands.forEach((h) => pulse(h, 0.8, 150)); }
      else sfx.beep();
    },
    onEnd(r) { (r.youWon ? sfx.win : sfx.lose)(); say([r.title, r.sub, ...r.lines.slice(0, 4)], 8); restartAt = performance.now() + 8000; },
  });
  function spawnAll() {
    const sp = SPAWNS.slice().sort(() => rnd() - 0.5);
    agents.forEach((a, i) => { const [x, z] = sp[i % sp.length]; a.pos.set(x, groundBelow(x, 12, z) + BOT_R + 0.05, z); a.vel.set(0, 0, 0); });
    const [x, z] = sp[sp.length - 1];
    placeMe(x, z);
  }
  function placeMe(x, z) {
    const gy = groundBelow(x, 12, z);
    if (vr) { headPos(); const hx = headW.x - rig.position.x, hz = headW.z - rig.position.z; rig.position.set(x - hx, gy, z - hz); }
    else { desk.pos.set(x, gy + BOT_R + 0.05, z); desk.vel.set(0, 0, 0); }
    me.vel.set(0, 0, 0); me.hist.length = 0; for (const h of hands) h.touching = false;
  }

  // ---------------------------------------------------------------------------
  // Locomoção com os braços (VR)
  // Mão encostada numa superfície fica presa ali; mexer a mão move o corpo ao contrário.
  // Ao soltar, o corpo sai com a velocidade do movimento (é assim que se "pula").
  // ---------------------------------------------------------------------------
  const tmp = new V3(), tmp2 = new V3(), move = new V3();
  function ctrlWorld(h, out) { return h.ctrl.getWorldPosition(out); }
  function stepVR(dt) {
    rig.updateMatrixWorld(true);
    const s = sc(), hr = HAND_R * s, jumpMul = 1.1 * (turbo ? 1.3 : 1), maxV = 6.5 * (turbo ? 1.35 : 1) * Math.sqrt(s);
    // 1) mãos presas puxam o corpo
    move.set(0, 0, 0); let n = 0;
    for (const h of hands) {
      if (!h.ctrl || !h.touching) continue;
      ctrlWorld(h, h.target);
      // afastou a mão da superfície: solta
      if (sdf(h.target, 0.3) > hr + 0.012 * s) { h.touching = false; continue; }
      tmp.copy(h.lock).sub(h.target);
      if (PH.grip < 1) { const vn = tmp.dot(h.n); tmp2.copy(h.n).multiplyScalar(vn); tmp.sub(tmp2).multiplyScalar(0.3).add(tmp2); }
      move.add(tmp); n++;
    }
    const wasTouching = me.touching;
    me.touching = n > 0;
    if (n > 0) {
      move.divideScalar(n);
      if (move.length() > 0.5) move.setLength(0.5);
      rig.position.add(move);
      if (PH.grip < 1 && me.ground) { rig.position.addScaledVector(me.slide, dt); me.slide.multiplyScalar(Math.pow(0.6, dt)); }
    } else {
      if (wasTouching) { me.vel.copy(velEstimate()).multiplyScalar(jumpMul); if (me.vel.length() > maxV) me.vel.setLength(maxV); if (me.vel.y > 2) sfx.jump(); }
      me.vel.y -= PH.gravity * dt;
      rig.position.addScaledVector(me.vel, dt);
    }
    rig.updateMatrixWorld(true);
    // 2) cabeça não entra nas peças
    headPos(tmp);
    const before = tmp.clone();
    const hitN = pushOut(tmp, HEAD_R * s, _n);
    if (hitN) { rig.position.add(tmp.sub(before)); const vn = me.vel.dot(hitN); if (vn < 0) me.vel.addScaledVector(hitN, -vn); rig.updateMatrixWorld(true); }
    // 3) mãos: vão até o controle, mas param na superfície
    me.ground = false;
    for (const h of hands) {
      if (!h.ctrl) continue;
      ctrlWorld(h, h.target);
      if (h.pos.distanceTo(h.target) > 1.2 * s) { h.pos.copy(h.target); h.touching = false; }
      // evita atravessar peças finas com a mão rápida
      tmp.copy(h.target).sub(h.pos); const dist = tmp.length(), steps = Math.min(8, Math.ceil(dist / hr));
      let p = h.target;
      if (h.touching) p = h.lock;
      else if (steps > 1) for (let i = 1; i <= steps; i++) { tmp2.copy(h.pos).addScaledVector(tmp, i / steps); if (sdf(tmp2, hr + 0.5) < hr) { p = tmp2; break; } }
      h.pos.copy(p);
      const d = sdf(h.pos, hr + 0.5);
      if (d < hr) {
        normalAt(h.pos, h.n); h.pos.addScaledVector(h.n, hr - d);
        if (!h.touching) {
          const now = performance.now(), sp = me.vel.length();
          h.touching = true; h.lastTouchT = now;
          if (!me.touching) me.slide.copy(velEstimate()).setY(0);
          pulse(h, clamp(0.2 + sp * 0.1, 0.2, 0.8), 40); sfx.tap(0.3 + sp * 0.15);
        }
        h.lock.copy(h.pos);
        if (h.n.y > 0.6) me.ground = true;
      } else if (!h.touching) h.lock.copy(h.pos);
      h.mesh.position.copy(h.pos); h.ctrl.getWorldQuaternion(h.mesh.quaternion);
      h.mesh.scale.set(0.055 * s, 0.045 * s, 0.07 * s);
    }
    if (hands.some((h) => h.touching)) me.vel.set(0, 0, 0);
    // histórico para a velocidade de saída
    me.hist.push({ p: rig.position.clone(), dt });
    if (me.hist.length > 6) me.hist.shift();
    // girar com o analógico direito / respawn no B ou Y
    const gpR = hands[1].gp, gpL = hands[0].gp;
    const sx = gpR?.axes?.[2] ?? 0;
    if (cfg.turn === 'suave') { if (Math.abs(sx) > 0.2) turn(-sx * 2.2 * dt); }
    else { if (Math.abs(sx) > 0.7 && !me.turned) { turn(-Math.sign(sx) * Math.PI / 4); me.turned = true; } if (Math.abs(sx) < 0.3) me.turned = false; }
    const bDown = !!(gpR?.buttons?.[5]?.pressed || gpL?.buttons?.[5]?.pressed);
    if (bDown && !me.bWas) { const [x, z] = SPAWNS[Math.floor(rnd() * SPAWNS.length)]; placeMe(x, z); say('Voltou para o começo', 1.2); }
    me.bWas = bDown;
    if (rig.position.y < -6) placeMe(0, 6);
    // relógio no pulso esquerdo
    const L = hands[0];
    wrist.m.visible = !!L.ctrl;
    if (L.ctrl) { wrist.m.position.copy(L.pos).y += 0.1 * s; wrist.m.lookAt(headPos(tmp)); wrist.m.scale.setScalar(s); }
    pawMat.color.set(you.it ? 0xff4a3d : you.color);
  }
  function velEstimate() {
    if (me.hist.length < 2) return tmp.set(0, 0, 0);
    let t = 0; for (let i = 1; i < me.hist.length; i++) t += me.hist[i].dt;
    return tmp.copy(me.hist[me.hist.length - 1].p).sub(me.hist[0].p).divideScalar(Math.max(t, 1e-3));
  }
  function turn(a) {
    headPos(tmp); const before = tmp.clone();
    rig.rotation.y += a; rig.updateMatrixWorld(true);
    headPos(tmp); rig.position.add(before.sub(tmp));
  }

  // ---------------------------------------------------------------------------
  // Corpo simples (bots e você no PC): bola que corre, pula e escala paredes
  // ---------------------------------------------------------------------------
  const nTmp = new V3();
  function moveBody(b, wish, dt, wantJump, wantClimb, r) {
    const acc = b.onGround ? PH.accel : 2.5;
    b.vel.x += (wish.x - b.vel.x) * Math.min(1, acc * dt);
    b.vel.z += (wish.z - b.vel.z) * Math.min(1, acc * dt);
    b.vel.y -= PH.gravity * dt;
    if (wantJump && b.onGround) { b.vel.y = Math.sqrt(2 * PH.gravity * 1.3) * (turbo ? 1.15 : 1); sfx.jump(); }
    if (wantClimb && b.wall) b.vel.y = Math.max(b.vel.y, 3.2 * PH.speed);
    b.pos.addScaledVector(b.vel, dt);
    b.onGround = false; b.wall = null;
    for (let it = 0; it < 3; it++) {
      const d = sdf(b.pos, r + 0.5); if (d >= r) break;
      normalAt(b.pos, nTmp); b.pos.addScaledVector(nTmp, r - d + 0.001);
      const vn = b.vel.dot(nTmp); if (vn < 0) b.vel.addScaledVector(nTmp, -vn);
      if (nTmp.y > 0.55) b.onGround = true; else if (Math.abs(nTmp.y) < 0.5) b.wall = nTmp.clone();
    }
    if (b.pos.y < -5) { const [x, z] = SPAWNS[Math.floor(rnd() * SPAWNS.length)]; b.pos.set(x, groundBelow(x, 12, z) + r + 0.05, z); b.vel.set(0, 0, 0); }
  }

  function bodyPoint(p, out) { // onde está o "corpo" de cada jogador
    if (p.you) { if (vr) { headPos(out); return out.addScaledVector(_up, -0.3 * sc()); } return out.copy(desk.pos); }
    return out.copy(p.agent.pos);
  }
  const wish = new V3(), tgt = new V3(), tP = new V3();
  function stepBot(a, dt) {
    const p = a.p, frozen = match.startDelay > 0 || match.clock < p.freezeUntil || match.over;
    a.think -= dt;
    let climb = false, jump = false;
    wish.set(0, 0, 0);
    if (!frozen) {
      if (a.think <= 0) {
        a.think = rr(0.3, 0.6);
        if (p.it) {
          let best = null, bd = 1e9;
          for (const q of roster) { if (q === p || q.it || match.clock < q.immuneUntil) continue; const d = bodyPoint(q, tP).distanceTo(a.pos); if (d < bd) { bd = d; best = q; } }
          a.chase = best;
        } else {
          a.chase = null;
          let th = null, td = 1e9;
          for (const q of roster) { if (!q.it || q === p) continue; const d = bodyPoint(q, tP).distanceTo(a.pos); if (d < td) { td = d; th = q; } }
          if (th && td < 11) {
            bodyPoint(th, tP); tgt.copy(a.pos).sub(tP).setY(0).normalize();
            tgt.applyAxisAngle(_up, rr(-0.7, 0.7)).multiplyScalar(6).add(a.pos);
            a.goal.copy(tgt);
          } else if (a.goal.distanceTo(a.pos) < 1.5 || rnd() < 0.1) a.goal.set(rr(-HALF + 2, HALF - 2), 0, rr(-HALF + 2, HALF - 2));
          // não encurrala na cerca
          a.goal.x = clamp(a.goal.x, -HALF + 2, HALF - 2); a.goal.z = clamp(a.goal.z, -HALF + 2, HALF - 2);
        }
      }
      if (a.chase) bodyPoint(a.chase, a.goal);
      tgt.copy(a.goal).sub(a.pos); const dy = tgt.y; tgt.y = 0;
      const dist = tgt.length();
      const sp = (p.it ? 4.1 : 3.7) * PH.speed;
      if (dist > 0.3) wish.copy(tgt).multiplyScalar(sp / dist);
      climb = !!a.wall && (p.it ? dy > -0.5 : rnd() < 0.5) && wish.dot(a.wall) < 0;
      a.jumpCd -= dt;
      if (a.onGround && a.jumpCd <= 0 && ((a.chase && dy > 0.8 && dist < 3) || rnd() < (p.it ? 0.004 : 0.008))) { jump = true; a.jumpCd = 1; }
    }
    moveBody(a, wish, dt, jump, climb, BOT_R * a.scale);
    // visual
    const hs = Math.hypot(a.vel.x, a.vel.z);
    if (hs > 0.3) a.yaw = lerpAngle(a.yaw, Math.atan2(a.vel.x, a.vel.z), Math.min(1, 8 * dt));
    const targetScale = gigante && p.it ? 1.6 : 1;
    a.scale += (targetScale - a.scale) * Math.min(1, 4 * dt);
    a.av.root.position.copy(a.pos); a.av.root.rotation.y = a.yaw; a.av.root.scale.setScalar(a.scale);
    a.phase += dt * (2 + hs * 2.2);
    animArms(a.av, a.phase, hs, a.onGround, !!a.wall && climb);
    a.av.ring.visible = p.it; a.av.ring.rotation.z += dt * 3;
    a.av.body.position.y = a.onGround ? Math.abs(Math.sin(a.phase)) * 0.05 : 0;
    const gy = groundBelow(a.pos.x, a.pos.y, a.pos.z);
    a.shadow.position.set(a.pos.x, gy + 0.02, a.pos.z); a.shadow.scale.setScalar(a.scale);
  }
  const hv = new V3();
  function animArms(av, ph, speed, ground, climbing) {
    for (const arm of av.arms) {
      const o = arm.sx > 0 ? 0 : Math.PI;
      if (climbing) hv.set(arm.sx * 0.22, 0.35 + Math.sin(ph * 2 + o) * 0.15, 0.3);
      else if (!ground) hv.set(arm.sx * 0.45, 0.35, 0.05);
      else { const sw = Math.sin(ph + o) * Math.min(1, speed / 3); hv.set(arm.sx * 0.3, -0.25 + Math.max(0, Math.cos(ph + o)) * 0.12 * Math.min(1, speed), 0.15 + sw * 0.3); }
      setArm(arm, hv);
    }
  }
  const lerpAngle = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

  // ---------------------------------------------------------------------------
  // Quem encostou em quem
  // ---------------------------------------------------------------------------
  const pts = [new V3(), new V3(), new V3()];
  function myPoints() { // cabeça e mãos (VR) ou corpo e patas (PC)
    if (vr) { headPos(pts[0]); hands.forEach((h, i) => pts[i + 1].copy(h.ctrl ? h.pos : pts[0])); }
    else { pts[0].copy(desk.pos); deskPaws.forEach((m, i) => m.getWorldPosition(pts[i + 1])); }
    return pts;
  }
  function checkTags() {
    if (match.over || match.startDelay > 0) return;
    const mine = myPoints(), s = sc();
    for (const a of agents) {
      const reach = 0.42 * a.scale + (gigante && (a.p.it || you.it) ? 0.2 : 0);
      let touch = false;
      for (let i = 0; i < 3; i++) if (mine[i].distanceTo(a.pos) < reach + (i === 0 ? HEAD_R * s : HAND_R * s + 0.05)) touch = true;
      if (touch) { if (you.it) match.tag(you, a.p); else if (a.p.it) match.tag(a.p, you); }
    }
    for (const a of agents) for (const b of agents) {
      if (a === b || !a.p.it || b.p.it) continue;
      if (a.pos.distanceTo(b.pos) < 0.75 * Math.max(a.scale, b.scale)) match.tag(a.p, b.p);
    }
  }

  // ---------------------------------------------------------------------------
  // Teclado e mouse (modo PC)
  // ---------------------------------------------------------------------------
  const onKey = (e) => { if (e.type === 'keydown') desk.keys.add(e.code); else desk.keys.delete(e.code); };
  addEventListener('keydown', onKey); addEventListener('keyup', onKey);
  renderer.domElement.addEventListener('mousedown', () => {
    if (vr) return;
    if (document.pointerLockElement !== renderer.domElement) { renderer.domElement.requestPointerLock?.(); return; }
    desk.swipe = 0.3;
  });
  addEventListener('mousemove', (e) => {
    if (vr || document.pointerLockElement !== renderer.domElement) return;
    desk.yaw -= e.movementX * 0.0025; desk.pitch = clamp(desk.pitch - e.movementY * 0.0025, -1.4, 1.4);
  });
  document.addEventListener('pointerlockchange', () => { if (!vr) ui.onPause?.(document.pointerLockElement !== renderer.domElement); });
  function stepDesk(dt) {
    const k = desk.keys, f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    const r = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const sp = 4.4 * PH.speed * (mini ? 0.8 : 1);
    wish.set(-Math.sin(desk.yaw) * f + Math.cos(desk.yaw) * r, 0, -Math.cos(desk.yaw) * f - Math.sin(desk.yaw) * r);
    if (wish.lengthSq() > 0) wish.setLength(sp);
    const climb = f > 0 && !!desk.wall && wish.dot(desk.wall) < 0;
    moveBody(desk, wish, dt, k.has('Space'), climb, BOT_R * (mini ? 0.6 : 1));
    if (k.has('KeyR')) { k.delete('KeyR'); const [x, z] = SPAWNS[Math.floor(rnd() * SPAWNS.length)]; placeMe(x, z); }
    rig.position.copy(desk.pos).y -= mini ? 0.1 : 0;
    camera.position.set(0, (mini ? 0.25 : 0.45) / sc(), 0);
    camera.rotation.set(desk.pitch, desk.yaw, 0);
    // patas balançando na frente da câmera
    desk.phase += dt * (2 + Math.hypot(desk.vel.x, desk.vel.z) * 2);
    desk.swipe = Math.max(0, desk.swipe - dt);
    deskPaws.forEach((m, i) => {
      const sx = i ? 1 : -1, ph = desk.phase + (i ? Math.PI : 0);
      m.position.set(sx * 0.22, -0.28 + Math.max(0, Math.cos(ph)) * 0.05, -0.45 - Math.sin(ph) * 0.06 - (desk.swipe > 0 ? 0.35 : 0) * (i ? 1 : 0.3));
    });
    pawMat.color.set(you.it ? 0xff4a3d : you.color);
  }

  // ---------------------------------------------------------------------------
  // Laço principal
  // ---------------------------------------------------------------------------
  let last = performance.now(), paused = false, lastSec = -1;
  function frame() {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 1 / 30); last = now;
    if (!paused) {
      match.update(dt);
      if (vr) stepVR(dt); else stepDesk(dt);
      for (const a of agents) stepBot(a, dt);
      checkTags();
      if (match.startDelay > 0 && Math.ceil(match.startDelay) !== lastSec) { lastSec = Math.ceil(match.startDelay); sfx.beep(); if (lastSec === 1) setTimeout(sfx.start, 900); }
      if (match.over && restartAt && now > restartAt) { restartAt = 0; match.start(); spawnAll(); }
    }
    if (msgLines.length && now > msgUntil) { msgLines = []; drawMsg(); }
    drawWrist();
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(frame);

  match.start();
  if (vr) {
    renderer.xr.setSession(ui.session).then(() => {
      camera.position.set(0, 0, 0);
      setTimeout(spawnAll, 400);
    });
  } else { spawnAll(); renderer.domElement.requestPointerLock?.(); }

  const api = { scene, rig, camera, agents, roster, match, hands, desk, me, sdf, cols, stepBot, stepVR, renderer,
    pause(v) { paused = v; }, spawnAll, placeMe, say, frame, checkTags };
  window.__b = api;
  return api;
}
