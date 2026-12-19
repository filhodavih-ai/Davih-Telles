// SUBIDA – escalada em VR numa rampa cheia de formas.
// Só as mãos: agarre as formas, puxe o corpo e chegue ao botão do topo.
import * as THREE from 'three';

const V3 = THREE.Vector3;
const qs = new URLSearchParams(location.search);
const noRender = qs.has('norender');

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
function mulberry32(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rnd = mulberry32(20261219);
const rr = (a, b) => a + rnd() * (b - a);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
function fmt(t) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
}
const settings = Object.assign({ snap: true, claws: true }, JSON.parse(localStorage.getItem('subida_settings') || '{}'));
const saveSettings = () => localStorage.setItem('subida_settings', JSON.stringify(settings));
let best = parseFloat(localStorage.getItem('subida_best') || '0');

// ---------------------------------------------------------------------------
// Cena
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const SKY = 0xcfe8ff;
const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 45, 160);

// céu em degradê
const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 12), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color(0x6fb6ff) }, bottom: { value: new THREE.Color(0xf3f8ff) } },
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform vec3 top, bottom; varying vec3 vP; void main(){ gl_FragColor = vec4(mix(bottom, top, smoothstep(-0.05, 0.6, vP.y)), 1.0); }',
}));
scene.add(skyMesh);

scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa7b8, 1.7));
const sun = new THREE.DirectionalLight(0xffffff, 2.1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 60 });
sun.shadow.bias = -0.0008;
scene.add(sun, sun.target);
const SUN_OFF = new V3(6, 14, 8);

const rig = new THREE.Group();
scene.add(rig);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.03, 500);
camera.rotation.order = 'YXZ';
rig.add(camera);
camera.position.set(0, 1.6, 0);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------------------------------------------------------------------------
// Rampa e formas (cada forma tem uma função de distância para colisão e agarre)
// ---------------------------------------------------------------------------
const ANG = 28 * Math.PI / 180, SA = Math.sin(ANG), CA = Math.cos(ANG);
const U = new V3(0, SA, -CA);        // subindo a rampa
const N = new V3(0, CA, SA);         // normal da rampa
const W = 7;                          // largura
const rampQ = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), ANG);
const S = (s, x, h = 0) => new V3(x, s * SA, -s * CA).addScaledVector(N, h);
const qY = (a) => new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), a);
const qZ = (a) => new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), a);
const qR = (...qs2) => qs2.reduce((acc, q) => acc.multiply(q), rampQ.clone());

const shapes = [];
const movers = [];
function shapeGeo(type, P) {
  switch (type) {
    case 'box': return new THREE.BoxGeometry(P.x * 2, P.y * 2, P.z * 2);
    case 'sphere': return new THREE.SphereGeometry(P.r, 32, 20);
    case 'cyl': return new THREE.CylinderGeometry(P.r, P.r, P.h * 2, 28);
    case 'torus': return new THREE.TorusGeometry(P.R, P.r, 16, 40);
    case 'capsule': return new THREE.CapsuleGeometry(P.r, P.h * 2, 8, 20);
    case 'octa': return new THREE.OctahedronGeometry(P.s);
    case 'prism': {
      const h = P.h, sh = new THREE.Shape();
      sh.moveTo(0, h); sh.lineTo(-0.866 * h, -h / 2); sh.lineTo(0.866 * h, -h / 2); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: P.d * 2, bevelEnabled: false });
      g.translate(0, 0, -P.d); return g;
    }
  }
}
function boundR(type, P) {
  switch (type) {
    case 'box': return Math.hypot(P.x, P.y, P.z);
    case 'sphere': return P.r;
    case 'cyl': return Math.hypot(P.r, P.h);
    case 'torus': return P.R + P.r;
    case 'capsule': return P.h + P.r;
    case 'octa': return P.s;
    case 'prism': return Math.hypot(P.h, P.d);
  }
}
function addShape(type, P, pos, quat, color, opts = {}) {
  const flat = type === 'octa' || type === 'prism';
  const mat = opts.mat || new THREE.MeshLambertMaterial({ color, flatShading: flat });
  const mesh = new THREE.Mesh(opts.geo || shapeGeo(type, P), mat);
  mesh.position.copy(pos); mesh.quaternion.copy(quat);
  mesh.castShadow = opts.shadow !== false; mesh.receiveShadow = true;
  scene.add(mesh);
  mesh.updateMatrixWorld(true);
  const sh = { type, P, mesh, inv: mesh.matrixWorld.clone().invert(), br: boundR(type, P),
    grab: opts.grab !== false, solid: opts.solid !== false, floor: !!opts.floor, slip: !!opts.slip, press: opts.press || null };
  shapes.push(sh);
  return sh;
}
function refreshShape(sh) { sh.mesh.updateMatrixWorld(true); sh.inv.copy(sh.mesh.matrixWorld).invert(); }

const _p = new V3();
function sdfShape(sh, wp) {
  const p = _p.copy(wp).applyMatrix4(sh.inv), P = sh.P;
  switch (sh.type) {
    case 'box': {
      const qx = Math.abs(p.x) - P.x, qy = Math.abs(p.y) - P.y, qz = Math.abs(p.z) - P.z;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0);
    }
    case 'sphere': return p.length() - P.r;
    case 'cyl': {
      const dx = Math.hypot(p.x, p.z) - P.r, dy = Math.abs(p.y) - P.h;
      return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
    }
    case 'torus': return Math.hypot(Math.hypot(p.x, p.y) - P.R, p.z) - P.r;
    case 'capsule': { const y = p.y - clamp(p.y, -P.h, P.h); return Math.hypot(p.x, y, p.z) - P.r; }
    case 'octa': return (Math.abs(p.x) + Math.abs(p.y) + Math.abs(p.z) - P.s) * 0.57735;
    case 'prism': return Math.max(Math.abs(p.z) - P.d, Math.max(Math.abs(p.x) * 0.866025 + p.y * 0.5, -p.y) - P.h * 0.5);
  }
  return Infinity;
}
function sceneSDF(p, maxR, filter) {
  let d = Infinity, sh = null;
  for (const s of shapes) {
    if (filter && !filter(s)) continue;
    if (p.distanceTo(s.mesh.position) - s.br > Math.min(d, maxR)) continue;
    const v = sdfShape(s, p);
    if (v < d) { d = v; sh = s; }
  }
  return { d, sh };
}
const _e = new V3();
function normalOf(sh, p, out = new V3()) {
  const e = 0.002;
  const f = (x, y, z) => sdfShape(sh, _e.set(p.x + x, p.y + y, p.z + z));
  out.set(f(e, 0, 0) - f(-e, 0, 0), f(0, e, 0) - f(0, -e, 0), f(0, 0, e) - f(0, 0, -e));
  return out.lengthSq() > 1e-12 ? out.normalize() : out.set(0, 1, 0);
}

// Seções da subida
const SECTIONS = [
  { name: 'Blocos', len: 14, step: [0.85, 1.05], drift: 0.7, colors: [0xff8a3d, 0xffb547, 0xff6b3d], kinds: ['box', 'box', 'step', 'prism'] },
  { name: 'Bolas', len: 13, step: [0.95, 1.15], drift: 0.7, colors: [0x3d8bff, 0x5fc0ff, 0x2f64e0], kinds: ['sphere', 'sphere', 'octa'] },
  { name: 'Barras', len: 13, step: [1.0, 1.2], drift: 0.6, colors: [0x2ecc71, 0x6ee69a, 0x1fa35a], kinds: ['bar', 'capsule', 'bar'] },
  { name: 'Anéis', len: 13, step: [1.0, 1.2], drift: 0.6, colors: [0xa461ff, 0xc792ff, 0x7b3fe0], kinds: ['ring', 'ring', 'prism', 'octa'] },
  { name: 'Movimento', len: 14, step: [0.95, 1.15], drift: 0.6, colors: [0xff4d7d, 0xff86a8, 0xe0335f], kinds: ['spin', 'slider', 'sphere', 'spin'] },
];
const XMAX = W / 2 - 0.7;

function placeKind(kind, s, x, color) {
  switch (kind) {
    case 'box': {
      const P = { x: rr(0.22, 0.42), y: rr(0.18, 0.32), z: rr(0.16, 0.28) };
      return addShape('box', P, S(s, x, P.y * 0.55), qR(qY(rr(-0.6, 0.6))), color);
    }
    case 'step': {   // degrau na vertical: dá para ficar em pé em cima
      const P = { x: rr(0.4, 0.6), y: 0.35, z: 0.3 };
      return addShape('box', P, S(s, x, 0.1).add(new V3(0, 0.22, 0)), new THREE.Quaternion(), color);
    }
    case 'prism': {
      const P = { h: rr(0.3, 0.42), d: rr(0.3, 0.5) };
      return addShape('prism', P, S(s, x, 0.08), qR(qY(Math.PI / 2 + rr(-0.4, 0.4))), color);
    }
    case 'sphere': {
      const P = { r: rr(0.22, 0.4) };
      return addShape('sphere', P, S(s, x, P.r * 0.45), new THREE.Quaternion(), color);
    }
    case 'octa': {
      const P = { s: rr(0.32, 0.45) };
      return addShape('octa', P, S(s, x, P.s * 0.35), qR(qY(rr(0, 3))), color);
    }
    case 'bar': {
      const P = { r: 0.065, h: rr(0.5, 1.0) };
      return addShape('cyl', P, S(s, x, rr(0.35, 0.5)), qR(qZ(Math.PI / 2), qY(0)), color);
    }
    case 'capsule': {
      const P = { r: rr(0.09, 0.12), h: rr(0.25, 0.45) };
      return addShape('capsule', P, S(s, x, 0.12), qR(qY(rr(-1, 1)), qZ(Math.PI / 2)), color);
    }
    case 'ring': {
      const P = { R: rr(0.28, 0.36), r: 0.06 };
      return addShape('torus', P, S(s, x, P.R * 0.75), qR(qY(rr(-0.5, 0.5))), color);
    }
    case 'spin': {   // barra girando em volta de um pino
      const P = { r: 0.07, h: rr(0.7, 0.95) };
      const hub = addShape('sphere', { r: 0.13 }, S(s, x, 0.38), new THREE.Quaternion(), 0xffffff);
      const sh = addShape('cyl', P, S(s, x, 0.38), qR(qZ(Math.PI / 2)), color);
      const w = (rnd() < 0.5 ? -1 : 1) * rr(0.5, 0.85), ph = rr(0, 6.28);
      sh.update = (t) => { sh.mesh.quaternion.copy(qR(qY(ph + w * t), qZ(Math.PI / 2))); };
      movers.push(sh);
      return hub;
    }
    case 'slider': {  // bloco que desliza de um lado para o outro
      const P = { x: 0.32, y: 0.2, z: 0.26 };
      const sh = addShape('box', P, S(s, x, 0.15), rampQ.clone(), color);
      const amp = Math.min(1.1, XMAX - Math.abs(x) + 0.6), w = rr(0.6, 0.9), ph = rr(0, 6.28);
      sh.update = (t) => { sh.mesh.position.copy(S(s, clamp(x + amp * Math.sin(ph + w * t), -XMAX, XMAX), 0.15)); };
      movers.push(sh);
      return sh;
    }
  }
}

// barras de largada: logo na frente da plataforma, na altura do peito
for (const [s0, h0] of [[0.35, 1.0], [1.15, 1.05], [1.95, 1.0]]) {
  addShape('cyl', { r: 0.06, h: 1.3 }, S(s0, 0, h0), qR(qZ(Math.PI / 2)), 0xffd23f);
  for (const px of [-1.25, 1.25]) addShape('cyl', { r: 0.04, h: h0 / 2 }, S(s0, px, h0 / 2), rampQ.clone(), 0xffd23f);
}
let sCur = 2.7, xCur = 0;
const sectionStarts = [];
for (const sec of SECTIONS) {
  sectionStarts.push({ s: sCur - 0.5, sec });
  const end = sCur + sec.len;
  while (sCur < end) {
    xCur = clamp(xCur + rr(-sec.drift, sec.drift), -XMAX + 0.3, XMAX - 0.3);
    placeKind(pick(sec.kinds), sCur, xCur, pick(sec.colors));
    // formas extras espalhadas pela largura
    const extra = rnd() < 0.75 ? (rnd() < 0.35 ? 2 : 1) : 0;
    for (let k = 0; k < extra; k++) {
      let x2 = 0, tries = 0;
      do { x2 = rr(-XMAX, XMAX); } while (Math.abs(x2 - xCur) < 1.3 && ++tries < 20);
      if (tries < 20) placeKind(pick(sec.kinds), sCur + rr(-0.3, 0.3), x2, pick(sec.colors));
    }
    sCur += rr(sec.step[0], sec.step[1]);
  }
}
const L = sCur + 0.4;   // comprimento da rampa
const TOP_Y = L * SA, TOP_Z = -L * CA;

// textura de faixas na rampa (dá noção de escala e inclinação)
function rampTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#e9eef5'; x.fillRect(0, 0, 256, 256);
  x.fillStyle = '#dde4ee'; x.fillRect(0, 0, 128, 128); x.fillRect(128, 128, 128, 128);
  x.strokeStyle = '#cfd8e4'; x.lineWidth = 4; x.strokeRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const rTex = rampTexture(); rTex.repeat.set(W / 2, L / 2);
addShape('box', { x: W / 2, y: 0.5, z: L / 2 }, S(L / 2, 0, -0.5), rampQ.clone(), 0xffffff,
  { mat: new THREE.MeshLambertMaterial({ map: rTex }), grab: false, slip: true, shadow: false, floor: true });
// faixas coloridas no começo de cada seção
for (const { s, sec } of sectionStarts) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.14), new THREE.MeshLambertMaterial({ color: sec.colors[0] }));
  m.position.copy(S(s, 0, 0.005)); m.quaternion.copy(rampQ).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), -Math.PI / 2));
  m.receiveShadow = true; scene.add(m);
}
// bordas laterais baixas
for (const sx of [-1, 1]) addShape('box', { x: 0.08, y: 0.12, z: L / 2 }, S(L / 2, sx * (W / 2 + 0.08), 0.02), rampQ.clone(), 0xb8c4d4, { grab: true, shadow: false });

// plataforma de saída
const START = new V3(0, 0, 0.75);
addShape('box', { x: W / 2 + 1, y: 0.5, z: 2.6 }, new V3(0, -0.5, 2.6), new THREE.Quaternion(), 0xffffff,
  { mat: new THREE.MeshLambertMaterial({ color: 0xf6f7fb }), grab: false, shadow: false, floor: true });
// plataforma do topo
addShape('box', { x: W / 2 + 1, y: 0.6, z: 3.2 }, new V3(0, TOP_Y - 0.6, TOP_Z - 3.2 + 0.02), new THREE.Quaternion(), 0xffffff,
  { mat: new THREE.MeshLambertMaterial({ color: 0xfff3c4 }), shadow: false, floor: true });

// barra de chegada na beirada do topo (agarre e solte para subir)
addShape('cyl', { r: 0.06, h: W / 2 - 0.2 }, new V3(0, TOP_Y + 0.3, TOP_Z - 0.25), new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), Math.PI / 2), 0xffd23f);
for (const px of [-W / 2 + 0.3, 0, W / 2 - 0.3]) addShape('cyl', { r: 0.04, h: 0.15 }, new V3(px, TOP_Y + 0.15, TOP_Z - 0.25), new THREE.Quaternion(), 0xffd23f);
// botões no topo
const BTN_Z = TOP_Z - 2.6;
addShape('cyl', { r: 0.28, h: 0.45 }, new V3(0, TOP_Y + 0.45, BTN_Z), new THREE.Quaternion(), 0x46505e, { grab: false });
const stopBtn = addShape('cyl', { r: 0.2, h: 0.05 }, new V3(0, TOP_Y + 0.95, BTN_Z), new THREE.Quaternion(), 0xff2b2b,
  { grab: false, press: () => finishRun() });
addShape('cyl', { r: 0.2, h: 0.4 }, new V3(1.6, TOP_Y + 0.4, BTN_Z + 0.4), new THREE.Quaternion(), 0x46505e, { grab: false });
const againBtn = addShape('cyl', { r: 0.15, h: 0.045 }, new V3(1.6, TOP_Y + 0.85, BTN_Z + 0.4), new THREE.Quaternion(), 0x2bd46a,
  { grab: false, press: () => { if (run.finished) resetRun(); } });
const BUTTONS = [stopBtn, againBtn];
stopBtn.baseY = stopBtn.mesh.position.y; againBtn.baseY = againBtn.mesh.position.y;

// chão distante e formas gigantes de enfeite
const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshLambertMaterial({ color: 0xa9dcb0 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -8; scene.add(ground);
{
  const deco = mulberry32(99), cols = [0xffd166, 0xef476f, 0x06d6a0, 0x118ab2, 0xc792ff, 0xff9f68];
  const geos = [new THREE.SphereGeometry(1, 24, 14), new THREE.BoxGeometry(1.6, 1.6, 1.6), new THREE.OctahedronGeometry(1.2), new THREE.TorusGeometry(1, 0.3, 12, 30), new THREE.ConeGeometry(1, 1.8, 24)];
  for (let k = 0; k < 40; k++) {
    const a = deco() * Math.PI * 2, r = 25 + deco() * 90, sc = 2 + deco() * 7;
    const m = new THREE.Mesh(geos[k % geos.length], new THREE.MeshLambertMaterial({ color: cols[k % cols.length], flatShading: k % 5 === 2 }));
    m.position.set(Math.cos(a) * r, -8 + sc * (0.6 + deco() * 2.5), Math.sin(a) * r - 25);
    m.rotation.set(deco() * 3, deco() * 3, deco() * 3); m.scale.setScalar(sc);
    scene.add(m);
  }
}

// ---------------------------------------------------------------------------
// Placas com texto
// ---------------------------------------------------------------------------
function makeBoard(w, h, worldW) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(worldW, worldW * h / w), new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false }));
  scene.add(mesh);
  return { c, x: c.getContext('2d'), tex, mesh };
}
function boardText(b, lines) {
  const { x, c } = b;
  x.clearRect(0, 0, c.width, c.height);
  x.fillStyle = 'rgba(20,28,40,0.88)';
  x.beginPath(); x.roundRect(0, 0, c.width, c.height, 40); x.fill();
  let y = 30;
  for (const [txt, size, color] of lines) {
    y += size * 1.25;
    x.font = `800 ${size}px system-ui, sans-serif`; x.fillStyle = color || '#fff'; x.textAlign = 'center';
    x.fillText(txt, c.width / 2, y);
  }
  b.tex.needsUpdate = true;
}
const startBoard = makeBoard(1024, 640, 2.4);
startBoard.mesh.position.set(-3.3, 1.9, 1.2); startBoard.mesh.rotation.y = 0.75;
function drawStartBoard() {
  boardText(startBoard, [
    ['SUBIDA', 110, '#ffb547'],
    ['Suba a rampa só com as mãos', 44],
    ['Encoste a garra numa forma: ela engancha sozinha.', 36, '#cfe3ff'],
    ['Puxe para subir. Puxão para trás: solta.', 36, '#cfe3ff'],
    ['Aperte o BOTÃO VERMELHO no topo.', 36, '#ff8080'],
    ['Segure B ou Y para recomeçar', 32, '#9fb2c3'],
    [`Melhor tempo: ${best ? fmt(best) : '--:--'}`, 52, '#6ee69a'],
  ]);
}
drawStartBoard();
const topBoard = makeBoard(1024, 512, 2.6);
topBoard.mesh.position.set(0, TOP_Y + 2.3, BTN_Z - 1.2);
function drawTopBoard() {
  if (run.finished) boardText(topBoard, [['CHEGOU!', 100, '#ffb547'], [`Tempo: ${fmt(run.time)}`, 70], [`Melhor: ${fmt(best)}${run.record ? '  RECORDE!' : ''}`, 48, '#6ee69a'], ['Botão verde: subir de novo', 36, '#9fb2c3']]);
  else boardText(topBoard, [['TOPO', 100, '#ffb547'], ['Aperte o botão vermelho', 56], ['para parar o tempo', 56]]);
}
// relógio que flutua sobre a mão esquerda
const watch = makeBoard(256, 80, 0.17);
let watchStr = '';

// ---------------------------------------------------------------------------
// Som
// ---------------------------------------------------------------------------
let actx = null;
function initAudio() { if (!actx) try { actx = new AudioContext(); } catch (e) { /* sem som */ } }
function tone(f, t0, dur, vol, type = 'sine', f2 = 0) {
  if (!actx) return;
  const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + t0;
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur);
}
const sfx = {
  grab: () => tone(420, 0, 0.08, 0.25, 'triangle', 220),
  release: () => tone(300, 0, 0.05, 0.08, 'sine', 500),
  fling: () => tone(200, 0, 0.25, 0.12, 'sawtooth', 700),
  land: () => tone(120, 0, 0.12, 0.25, 'sine', 60),
  press: () => tone(880, 0, 0.08, 0.2, 'square'),
  win: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, i * 0.12, 0.5, 0.18, 'triangle')),
  fall: () => tone(500, 0, 0.6, 0.15, 'sine', 90),
};

// ---------------------------------------------------------------------------
// Jogador e mãos
// ---------------------------------------------------------------------------
const BODY_R = 0.2;
const player = { vel: new V3(), grounded: false, groundN: new V3(0, 1, 0), groundSlip: false, wasGrounded: false };
const run = { time: 0, running: false, finished: false, record: false };

// Garra de alpinista (piolet): o cabo sai do punho para cima e a lâmina aponta para a frente
const CLAW_TIP = new V3(0, 0.355, -0.205);
function makeClaw(side) {
  const g = new THREE.Group();
  const steel = new THREE.MeshLambertMaterial({ color: 0xd9dee5 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2b2f35 });
  const shaftMat = new THREE.MeshLambertMaterial({ color: side === 'left' ? 0x1e6fd6 : 0xff7a1a });
  const add = (geo, mat, x, y, z, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; g.add(m); return m; };
  add(new THREE.CylinderGeometry(0.0125, 0.0145, 0.46, 10), shaftMat, 0, 0.17, 0);
  add(new THREE.CylinderGeometry(0.019, 0.017, 0.13, 10), dark, 0, 0.0, 0);
  add(new THREE.ConeGeometry(0.008, 0.04, 6), steel, 0, -0.11, 0.0, Math.PI);
  add(new THREE.BoxGeometry(0.03, 0.045, 0.05), dark, 0, 0.405, 0.0);
  const sh = new THREE.Shape();
  sh.moveTo(-0.012, 0.432);
  sh.bezierCurveTo(0.06, 0.435, 0.15, 0.405, 0.205, 0.355);
  for (const [x, y] of [[0.18, 0.366], [0.17, 0.372], [0.155, 0.374], [0.145, 0.381], [0.13, 0.383], [0.12, 0.39], [0.1, 0.392]]) sh.lineTo(x, y);
  sh.bezierCurveTo(0.06, 0.4, 0.02, 0.395, -0.012, 0.392);
  sh.lineTo(-0.012, 0.432);
  const pickG = new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: false, curveSegments: 10 });
  pickG.rotateY(Math.PI / 2); pickG.translate(-0.004, 0, 0);
  add(pickG, steel, 0, 0, 0);
  const az = new THREE.Shape();
  az.moveTo(0.01, 0.43); az.quadraticCurveTo(-0.05, 0.43, -0.085, 0.405); az.lineTo(-0.085, 0.398); az.quadraticCurveTo(-0.05, 0.415, 0.01, 0.412);
  const azG = new THREE.ExtrudeGeometry(az, { depth: 0.036, bevelEnabled: false, curveSegments: 6 });
  azG.rotateY(Math.PI / 2); azG.translate(-0.018, 0, 0);
  add(azG, steel, 0, 0, 0);
  // ponta brilhante para ver onde engancha
  add(new THREE.SphereGeometry(0.012, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), CLAW_TIP.x, CLAW_TIP.y, CLAW_TIP.z);
  return g;
}
const useClaws = () => settings.claws;
const handGeo = new THREE.SphereGeometry(0.045, 24, 16);
const outlineGeo = new THREE.SphereGeometry(0.052, 24, 16);
const hands = ['left', 'right'].map((side, i) => {
  const mesh = new THREE.Mesh(handGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
  const outline = new THREE.Mesh(outlineGeo, new THREE.MeshBasicMaterial({ color: 0x1d2633, side: THREE.BackSide, fog: false }));
  mesh.add(outline); scene.add(mesh);
  return { side, i, mesh, claw: makeClaw(side), hand: new V3(), ray: null, pos: new V3(), grip: null, gripDown: false, prevDown: false, gp: null, space: null,
    offset: new V3(), stick: new THREE.Vector2(), btnB: false, haptic: null };
});

for (let i = 0; i < 2; i++) {
  const gs = renderer.xr.getControllerGrip(i);
  rig.add(gs);
  const rs = renderer.xr.getController(i);
  rig.add(rs);
  gs.addEventListener('connected', (e) => {
    const h = e.data.handedness === 'left' ? hands[0] : hands[1];
    h.space = gs; h.gp = e.data.gamepad; h.ray = rs;
    rs.add(h.claw); h.claw.position.set(0, -0.02, 0.03); h.claw.quaternion.identity();
  });
  gs.addEventListener('disconnected', () => { for (const h of hands) if (h.space === gs) { h.space = null; h.gp = null; h.ray?.remove(h.claw); h.ray = null; } });
}
function pulse(h, v, ms) { try { h.gp?.hapticActuators?.[0]?.pulse(v, ms); } catch (e) { /* ignora */ } }

// teclado e mouse (modo de teste no PC)
const desk = { active: false, yaw: 0, pitch: 0, keys: new Set(), mouse: [false, false] };
addEventListener('keydown', (e) => { desk.keys.add(e.code); if (e.code === 'KeyR' && desk.active) resetRun(); if (e.code === 'Space' && desk.active) lunge(); });
addEventListener('keyup', (e) => desk.keys.delete(e.code));
renderer.domElement.addEventListener('mousedown', (e) => {
  if (!desk.active) return;
  if (document.pointerLockElement !== renderer.domElement) { renderer.domElement.requestPointerLock?.(); return; }
  if (e.button === 0) desk.mouse[0] = true; if (e.button === 2) desk.mouse[1] = true;
});
addEventListener('mouseup', (e) => { if (e.button === 0) desk.mouse[0] = false; if (e.button === 2) desk.mouse[1] = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (!desk.active || document.pointerLockElement !== renderer.domElement) return;
  desk.yaw -= e.movementX * 0.0025; desk.pitch = clamp(desk.pitch - e.movementY * 0.0025, -1.45, 1.45);
});
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && desk.active && !renderer.xr.isPresenting) showMenu(true); });

const tmp = new V3(), tmp2 = new V3(), tmp3 = new V3();
const headPos = (out = new V3()) => camera.getWorldPosition(out);

function readInputs() {
  const vr = renderer.xr.isPresenting;
  for (const h of hands) {
    h.prevDown = h.gripDown;
    if (vr) {
      const gp = h.gp;
      if (gp) {
        const v = Math.max(gp.buttons[0]?.value || 0, gp.buttons[1]?.value || 0);
        h.gripDown = v > (h.prevDown ? 0.3 : 0.55);
        h.btnB = !!gp.buttons[5]?.pressed;
        const ax = gp.axes.length >= 4 ? gp.axes[2] : 0, ay = gp.axes.length >= 4 ? gp.axes[3] : 0;
        h.stick.set(Math.abs(ax) > 0.2 ? ax : 0, Math.abs(ay) > 0.2 ? ay : 0);
      } else { h.gripDown = false; h.stick.set(0, 0); h.btnB = false; }
    } else {
      h.gripDown = desk.mouse[h.i] || desk.keys.has(h.i ? 'KeyE' : 'KeyQ');
      h.btnB = false; h.stick.set(0, 0);
    }
  }
}

function computeHands() {
  const vr = renderer.xr.isPresenting;
  rig.updateMatrixWorld(true);
  const head = headPos(tmp);
  for (const h of hands) {
    if (vr) {
      if (h.space) h.hand.setFromMatrixPosition(h.space.matrixWorld);
      if (useClaws() && h.ray) { h.claw.updateMatrixWorld(true); h.pos.copy(CLAW_TIP).applyMatrix4(h.claw.matrixWorld); }
      else h.pos.copy(h.hand);
      continue;
    }
    else if (h.grip) h.pos.copy(head).add(h.offset);
    else {
      const fwd = camera.getWorldDirection(tmp2);
      const right = tmp3.set(-fwd.z, 0, fwd.x).normalize();
      h.pos.copy(head).addScaledVector(fwd, 0.5).addScaledVector(right, (h.i ? 1 : -1) * (useClaws() ? 0.3 : 0.2)).y -= 0.12;
    }
    h.hand.copy(h.pos);
  }
}

// PC: raio da mira até 1,4 m
function rayHit(maxT = 1.6) {
  const head = headPos(new V3()), fwd = camera.getWorldDirection(new V3());
  const p = new V3();
  for (let t = 0.1; t < maxT;) {
    p.copy(head).addScaledVector(fwd, t);
    const r = sceneSDF(p, 2, (s) => s.grab || s.press);
    if (r.d < 0.012) return { p, sh: r.sh };
    t += Math.max(r.d, 0.01);
  }
  return null;
}

function grabShape(h, sh, point) {
  h.grip = { sh, local: point.clone().applyMatrix4(sh.inv) };
  if (!renderer.xr.isPresenting) h.offset.copy(point).sub(headPos(tmp));
  sfx.grab(); pulse(h, 0.5, 40);
  if (!run.running && !run.finished) startRun();
}
function tryGrab(h) {
  if (renderer.xr.isPresenting) {
    const r = sceneSDF(h.pos, 0.3, (s) => s.grab);
    if (r.sh && r.d < (useClaws() ? 0.08 : 0.06)) { grabShape(h, r.sh, h.pos); return true; }
    return false;
  }
  const hit = rayHit();
  if (!hit) return false;
  if (hit.sh.press) { pressButton(hit.sh); return false; }
  grabShape(h, hit.sh, hit.p);
  return true;
}
// VR: a garra engancha sozinha ao encostar numa forma, sem botão.
// Solta quando você dá um puxão para fora da forma, quando a outra garra está presa e você
// leva esta mão para longe (para alcançar a próxima forma), ou apertando o grip/gatilho.
function autoHook(h, dt) {
  // velocidade da mão em relação ao corpo
  const lp = rig.worldToLocal(tmp3.copy(h.pos));
  if (h.velReset || !h.prevLocal) { h.prevLocal = lp.clone(); h.velReset = false; h.vel = new V3(); }
  const raw = lp.clone().sub(h.prevLocal).divideScalar(Math.max(dt, 1e-3)).applyQuaternion(rig.quaternion);
  h.vel.lerp(raw, 0.5); h.prevLocal.copy(lp);
  if (h.grip) {
    const anchor = tmp.copy(h.grip.local).applyMatrix4(h.grip.sh.mesh.matrixWorld);
    const n = normalOf(h.grip.sh, anchor, tmp2);
    const out = h.vel.dot(n);
    const others = hands.filter(o => o !== h && o.grip).length;
    if ((h.gripDown && !h.prevDown) || out > 1.8 || (others && h.residual > 0.2)) unhook(h);
    return;
  }
  const r = sceneSDF(h.pos, 0.4, (sh) => sh.grab);
  if (h.lock) { if (!r.sh || r.d > 0.1) h.lock = false; return; }
  if (r.sh && r.d < 0.03) grabShape(h, r.sh, h.pos);
}
function unhook(h) { release(h); h.lock = true; h.residual = 0; pulse(h, 0.25, 20); }
function release(h) {
  if (!h.grip) return;
  const was = h.grip;
  h.grip = null;
  if (!hands.some(o => o.grip)) {
    // subir na borda (mantle): soltou a mão apoiada em cima de uma superfície plana abaixo da cabeça
    const gp = new V3().copy(was.local).applyMatrix4(was.sh.mesh.matrixWorld);
    const n = normalOf(was.sh, gp.clone().addScaledVector(new V3(0, 1, 0), 0.01));
    const head = headPos(new V3());
    if (!renderer.xr.isPresenting && was.sh.solid && n.y > 0.75 && gp.y < head.y - 0.15 && gp.y > rig.position.y - 0.3 && gp.distanceTo(head) < 2.0) {
      const fwd = new V3(gp.x - head.x, 0, gp.z - head.z);
      if (fwd.lengthSq() < 1e-4) camera.getWorldDirection(fwd).setY(0);
      fwd.normalize();
      rig.position.x += gp.x - head.x + fwd.x * 0.25; rig.position.z += gp.z - head.z + fwd.z * 0.25;
      rig.position.y = gp.y + 0.03;
      player.vel.set(0, 0, 0);
      sfx.land();
      return;
    }
    player.vel.clampLength(0, 7);
    if (player.vel.length() > 3) sfx.fling(); else sfx.release();
  }
}
function lunge() {   // PC: soltar com impulso
  if (!hands.some(h => h.grip)) return;
  for (const h of hands) h.grip = null;
  player.vel.copy(U).multiplyScalar(3.2).add(new V3(0, 2.2, 0));
  sfx.fling();
}

function startRun() { run.running = true; run.time = 0; run.finished = false; run.record = false; drawTopBoard(); }
function finishRun() {
  if (!run.running) return;
  run.running = false; run.finished = true;
  run.record = !best || run.time < best;
  if (run.record) { best = run.time; localStorage.setItem('subida_best', String(best)); }
  drawTopBoard(); drawStartBoard(); updateHtmlBest();
  sfx.win(); confetti(stopBtn.mesh.position);
  for (const h of hands) pulse(h, 1, 200);
}
function resetRun() {
  for (const h of hands) h.grip = null;
  run.running = false; run.finished = false; run.time = 0; run.record = false;
  placePlayer(START, 0);
  drawTopBoard();
}
function placePlayer(pos, yaw) {
  for (const h of hands) { h.velReset = true; h.lock = true; }
  rig.rotation.set(0, yaw, 0);
  rig.position.copy(pos);
  if (renderer.xr.isPresenting) {   // vira o jogador para a rampa e centraliza a cabeça no ponto de saída
    rig.updateMatrixWorld(true);
    const d = camera.getWorldDirection(tmp2);
    if (Math.hypot(d.x, d.z) > 0.1) { rig.rotation.y += yaw - Math.atan2(-d.x, -d.z); rig.updateMatrixWorld(true); }
    const hp = headPos(tmp);
    rig.position.x += pos.x - hp.x; rig.position.z += pos.z - hp.z;
  }
  player.vel.set(0, 0, 0);
  desk.yaw = yaw; desk.pitch = 0;
}

let pressCool = 0;
function pressButton(sh) {
  if (pressCool > 0) return;
  pressCool = 0.6;
  sh.mesh.position.y = sh.baseY - 0.035; refreshShape(sh);
  setTimeout(() => { sh.mesh.position.y = sh.baseY; refreshShape(sh); }, 200);
  sfx.press(); sh.press();
}

// ---------------------------------------------------------------------------
// Física
// ---------------------------------------------------------------------------
function physics(dt) {
  const gripping = hands.filter(h => h.grip);
  if (gripping.length) {
    const d = new V3();
    for (const h of gripping) {
      const target = tmp.copy(h.grip.local).applyMatrix4(h.grip.sh.mesh.matrixWorld);
      d.add(target.sub(h.pos));
    }
    d.divideScalar(gripping.length).clampLength(0, 0.4);
    for (const h of gripping) h.residual = tmp.copy(h.grip.local).applyMatrix4(h.grip.sh.mesh.matrixWorld).sub(h.pos).sub(d).length();
    rig.position.add(d);
    for (const h of hands) { h.pos.add(d); h.hand.add(d); }
    player.vel.lerp(tmp2.copy(d).divideScalar(dt), 0.4);
  } else {
    player.vel.y -= 9.81 * dt;
    if (player.grounded) {
      const n = player.groundN;
      const vn = player.vel.dot(n);
      if (vn < 0) player.vel.addScaledVector(n, -vn);
      if (player.groundSlip || n.y < 0.8) {
        const sp = player.vel.length();
        if (sp > 0) player.vel.multiplyScalar(Math.max(0, sp - 1.2 * dt) / sp);   // pouco atrito: escorrega
      } else {
        player.vel.multiplyScalar(Math.exp(-14 * dt));
        // andar com o analógico esquerdo / WASD em superfícies planas
        const mv = new THREE.Vector2(hands[0].stick.x, hands[0].stick.y);
        if (desk.active) { if (desk.keys.has('KeyW')) mv.y -= 1; if (desk.keys.has('KeyS')) mv.y += 1; if (desk.keys.has('KeyA')) mv.x -= 1; if (desk.keys.has('KeyD')) mv.x += 1; }
        if (mv.lengthSq() > 0) {
          const fwd = camera.getWorldDirection(tmp2); fwd.y = 0; fwd.normalize();
          const right = tmp3.set(-fwd.z, 0, fwd.x);
          const dir = fwd.multiplyScalar(-mv.y).addScaledVector(right, mv.x);
          if (dir.lengthSq() > 1) dir.normalize();
          rig.position.addScaledVector(dir, 2.0 * dt);
        }
      }
    }
    player.vel.clampLength(0, 30);
    rig.position.addScaledVector(player.vel, dt);
  }
  collide();
  if (player.grounded && !player.wasGrounded && player.vel.length() > 2.5) sfx.land();
  player.wasGrounded = player.grounded;
}

// Sem corpo: só os pés encostam. No chão (rampa e plataformas) sempre; nas formas só quando
// você não está enganchado e mal encostou nelas (para poder ficar em pé em cima).
const FOOT_R = 0.1;
function collide() {
  player.grounded = false;
  const hooked = hands.some(h => h.grip);
  const p = new V3(), n = new V3(), q = new V3();
  for (let it = 0; it < 3; it++) {
    rig.updateMatrixWorld(true);
    const head = headPos(tmp);
    p.set(head.x, rig.position.y + FOOT_R, head.z);
    const r = sceneSDF(p, FOOT_R + 1.5, (sh) => sh.floor || (!hooked && sh.solid && sdfShape(sh, p) > -0.12));
    if (!r.sh || r.d >= FOOT_R) break;
    normalOf(r.sh, p, n);
    let up = -1;
    if (r.sh.floor && n.y < 0.55) {   // pés dentro da beirada da plataforma: sobe em cima dela
      for (let k = 1; k <= 14; k++) { q.copy(p).y += k * 0.1; if (sdfShape(r.sh, q) >= FOOT_R) { up = k * 0.1; break; } }
    }
    if (up > 0) { rig.position.y += up; n.set(0, 1, 0); }
    else rig.position.addScaledVector(n, FOOT_R - r.d + 0.001);
    const vn = player.vel.dot(n);
    if (vn < 0) player.vel.addScaledVector(n, -vn);
    if (n.y > 0.55) { player.grounded = true; player.groundN.copy(n); player.groundSlip = r.sh.slip; }
  }
  if (!player.grounded) {
    const head = headPos(tmp);
    p.set(head.x, rig.position.y + FOOT_R - 0.03, head.z);
    const r = sceneSDF(p, FOOT_R + 0.5, (sh) => sh.floor || (!hooked && sh.solid));
    if (r.sh && r.d < FOOT_R) { normalOf(r.sh, p, n); if (n.y > 0.55) { player.grounded = true; player.groundN.copy(n); player.groundSlip = r.sh.slip; } }
  }
}

// giro (analógico direito / teclas)
let snapReady = true;
function updateTurn(dt) {
  let x = hands[1].stick.x;
  if (!renderer.xr.isPresenting) return;
  if (settings.snap) {
    if (Math.abs(x) > 0.7 && snapReady) { turnAroundHead(-Math.sign(x) * Math.PI / 6); snapReady = false; }
    if (Math.abs(x) < 0.3) snapReady = true;
  } else if (x) turnAroundHead(-x * 2.2 * dt);
}
function turnAroundHead(a) {
  for (const h of hands) h.velReset = true;
  rig.updateMatrixWorld(true);
  const hp = headPos(new V3());
  rig.rotation.y += a;
  rig.updateMatrixWorld(true);
  const hp2 = headPos(new V3());
  rig.position.x += hp.x - hp2.x; rig.position.z += hp.z - hp2.z;
}

// ---------------------------------------------------------------------------
// Confete
// ---------------------------------------------------------------------------
const CONF = 160;
const confMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.05, 0.03), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONF);
confMesh.frustumCulled = false; confMesh.visible = false; scene.add(confMesh);
const conf = Array.from({ length: CONF }, () => ({ p: new V3(), v: new V3(), r: new THREE.Euler() }));
let confT = 0;
{ const c = new THREE.Color(), cols = [0xff4d7d, 0xffb547, 0x2ecc71, 0x3d8bff, 0xa461ff]; for (let i = 0; i < CONF; i++) confMesh.setColorAt(i, c.set(cols[i % 5])); }
function confetti(at) {
  confT = 4; confMesh.visible = true;
  for (const c of conf) { c.p.copy(at).y += 0.2; c.v.set(rr(-2, 2), rr(3, 6), rr(-2, 2)); c.r.set(rr(0, 6), rr(0, 6), rr(0, 6)); }
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _one = new V3(1, 1, 1);
function updateConfetti(dt) {
  if (confT <= 0) return;
  confT -= dt;
  conf.forEach((c, i) => {
    c.v.y -= 4 * dt; c.v.multiplyScalar(Math.exp(-1.2 * dt)); c.p.addScaledVector(c.v, dt);
    c.r.x += dt * 5; c.r.y += dt * 3;
    confMesh.setMatrixAt(i, _m.compose(c.p, _q.setFromEuler(c.r), _one));
  });
  confMesh.instanceMatrix.needsUpdate = true;
  if (confT <= 0) confMesh.visible = false;
}

// ---------------------------------------------------------------------------
// Laço principal
// ---------------------------------------------------------------------------
let simT = 0, resetHold = 0, playing = false;
function step(dt) {
  simT += dt;
  pressCool -= dt;
  for (const sh of movers) { sh.update(simT); refreshShape(sh); }
  readInputs();
  if (desk.active && !renderer.xr.isPresenting) {
    camera.rotation.set(desk.pitch, desk.yaw, 0);
    // PC: com a mão agarrada, W/S/A/D movem a mão e o corpo vai junto
    const g = hands.filter(h => h.grip);
    if (g.length) {
      const right = tmp3.set(1, 0, 0).applyAxisAngle(new V3(0, 1, 0), desk.yaw);
      const mv = new V3();
      if (desk.keys.has('KeyW')) mv.addScaledVector(U, -1); if (desk.keys.has('KeyS')) mv.addScaledVector(U, 1);
      if (desk.keys.has('KeyA')) mv.addScaledVector(right, 1); if (desk.keys.has('KeyD')) mv.addScaledVector(right, -1);
      for (const h of g) h.offset.addScaledVector(mv, 1.6 * dt).clampLength(0, 1.4);
    }
  }
  updateTurn(dt);
  computeHands();
  for (const h of hands) {
    if (renderer.xr.isPresenting) { autoHook(h, dt); continue; }
    if (h.gripDown && !h.prevDown && !h.grip) tryGrab(h);
    if (!h.gripDown && h.grip) release(h);
  }
  physics(dt);

  // botões: encostar a mão
  if (renderer.xr.isPresenting) for (const b of BUTTONS) {
    tmp.copy(b.mesh.position); tmp.y += b.P.h;
    for (const h of hands) if (h.pos.distanceTo(tmp) < 0.12) pressButton(b);
  }
  // começa a contar ao sair da plataforma
  if (!run.running && !run.finished && rig.position.z < -0.4 && rig.position.y > -1) startRun();
  if (run.running) run.time += dt;
  // segurar B/Y para recomeçar
  if (hands.some(h => h.btnB)) { resetHold += dt; if (resetHold > 0.8) { resetHold = -99; resetRun(); } } else resetHold = 0;
  // caiu da rampa
  if (rig.position.y < -5) { sfx.fall(); for (const h of hands) h.grip = null; placePlayer(START, 0); }
  updateVisuals(dt);
}

function updateVisuals(dt) {
  const head = headPos(tmp);
  skyMesh.position.copy(head);
  sun.position.copy(head).add(SUN_OFF); sun.target.position.copy(head);
  const vr = renderer.xr.isPresenting;
  for (const h of hands) {
    h.mesh.visible = vr ? !!h.space : desk.active;
    h.claw.visible = useClaws() && (vr ? !!h.ray : desk.active);
    if (!vr && useClaws()) {
      if (h.claw.parent !== scene) scene.add(h.claw);
      const q = camera.getWorldQuaternion(new THREE.Quaternion());
      h.claw.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.15, h.i ? 0.75 : -0.75, h.i ? -0.2 : 0.2)));
      const tipP = h.grip ? tmp2.copy(h.grip.local).applyMatrix4(h.grip.sh.mesh.matrixWorld) : tmp2.copy(h.pos);
      h.claw.position.copy(tipP).sub(tmp3.copy(CLAW_TIP).applyQuaternion(h.claw.quaternion));
      h.mesh.position.copy(h.claw.position);
    } else if (useClaws()) h.mesh.position.copy(h.hand);
    else if (h.grip) h.mesh.position.copy(tmp2.copy(h.grip.local).applyMatrix4(h.grip.sh.mesh.matrixWorld));
    else h.mesh.position.copy(h.pos);
    h.mesh.scale.setScalar(h.grip ? 0.85 : h.gripDown ? 0.92 : 1);
  }
  // relógio na mão esquerda
  const s = fmt(run.time), key = s + run.finished + best;
  if (key !== watchStr) {
    watchStr = key;
    const { x, c } = watch;
    x.clearRect(0, 0, c.width, c.height);
    x.fillStyle = run.finished ? 'rgba(30,120,60,0.9)' : 'rgba(20,28,40,0.85)'; x.beginPath(); x.roundRect(0, 0, c.width, c.height, 24); x.fill();
    x.font = '800 56px system-ui, sans-serif'; x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, c.width / 2, c.height / 2 + 2);
    watch.tex.needsUpdate = true;
    hudEl.textContent = `${s}${run.finished ? '  CHEGOU!' : ''}   melhor ${best ? fmt(best) : '--:--'}`;
  }
  watch.mesh.visible = vr && !!hands[0].space;
  if (watch.mesh.visible) { watch.mesh.position.copy(hands[0].mesh.position).y += 0.09; watch.mesh.lookAt(head); }
  updateConfetti(dt);
}

let last = performance.now();
renderer.setAnimationLoop((t) => {
  const now = performance.now();
  const dt = Math.min((now - last) / 1000, 1 / 30); last = now;
  if (playing && !paused) step(dt);
  if (!noRender) renderer.render(scene, camera);
});
let paused = false;

// ---------------------------------------------------------------------------
// Menu HTML
// ---------------------------------------------------------------------------
const menuEl = document.getElementById('menu');
const hudEl = document.getElementById('hud');
const crossEl = document.getElementById('cross');
const btnVR = document.getElementById('btnVR');
const btnPC = document.getElementById('btnPC');
const optSnap = document.getElementById('optSnap');
function updateHtmlBest() { document.getElementById('best').textContent = best ? `Seu melhor tempo: ${fmt(best)}` : 'Ainda sem tempo registrado.'; }
function syncOpts() { optSnap.textContent = settings.snap ? 'Giro em passos' : 'Giro suave'; optClaws.textContent = settings.claws ? 'Garras de alpinista: SIM' : 'Garras de alpinista: NÃO (só as mãos)'; }
optSnap.onclick = () => { settings.snap = !settings.snap; saveSettings(); syncOpts(); };
const optClaws = document.getElementById('optClaws');
optClaws.onclick = () => { settings.claws = !settings.claws; saveSettings(); syncOpts(); for (const h of hands) h.grip = null; };
function showMenu(v) { menuEl.style.display = v ? 'flex' : 'none'; crossEl.style.display = v ? 'none' : 'block'; hudEl.style.display = v ? 'none' : 'block'; if (v) { desk.active = false; playing = false; } }
updateHtmlBest(); syncOpts(); drawTopBoard();
placePlayer(START, 0);
camera.lookAt(S(8, 0, 1));

btnPC.onclick = () => {
  initAudio();
  desk.active = true; playing = true; showMenu(false);
  renderer.domElement.requestPointerLock?.();
};
const SITE = 'https://filhodavih-ai.github.io/Davih-Telles/subida-vr/';
const statusEl = document.getElementById('status');
const isQuest = /OculusBrowser|Quest|Oculus/i.test(navigator.userAgent);
function vrProblem() {
  if (!window.isSecureContext) return `O VR só funciona por um endereço https. Abra no navegador do Quest: ${SITE}`;
  if (!navigator.xr) return isQuest
    ? 'Este navegador do Quest não liberou o WebXR. Abra no app "Navegador" (Meta Quest Browser), não dentro de outro app.'
    : `Você está fora do Quest (celular ou PC). Coloque o Quest, abra o app "Navegador" e entre em: ${SITE}`;
  return '';
}
async function startXR() {
  const opts = [{ optionalFeatures: ['local-floor', 'bounded-floor'] }, { optionalFeatures: ['local-floor'] }, {}];
  let err = null;
  for (const o of opts) { try { return await navigator.xr.requestSession('immersive-vr', o); } catch (e) { err = e; } }
  throw err;
}
btnVR.onclick = async () => {
  initAudio();
  const prob = vrProblem();
  if (prob) { statusEl.textContent = prob; return; }
  statusEl.textContent = 'Abrindo o VR…';
  try {
    const session = await startXR();
    await renderer.xr.setSession(session);
    statusEl.textContent = '';
    camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0);
    desk.active = false; playing = true; menuEl.style.display = 'none';
    resetRun(); setTimeout(() => placePlayer(START, 0), 700);
    session.addEventListener('end', () => { camera.position.set(0, 1.6, 0); showMenu(true); placePlayer(START, 0); });
  } catch (e) {
    statusEl.textContent = (isQuest
      ? 'O Quest recusou o VR. Feche outras abas em VR, recarregue a página e toque em Entrar no VR de novo.'
      : 'Este aparelho não tem VR. Abra no navegador do Quest: ' + SITE) + ` (${e.name || 'erro'}: ${e.message})`;
  }
};
(async () => {
  // o botão fica sempre ativo: ao tocar, ele tenta entrar ou explica o motivo
  const prob = vrProblem();
  if (prob) { statusEl.textContent = prob; return; }
  try {
    const ok = await navigator.xr.isSessionSupported('immersive-vr');
    if (!ok && !isQuest) statusEl.textContent = 'Este aparelho não tem VR. Abra no navegador do Quest: ' + SITE;
  } catch (e) { /* tenta mesmo assim ao tocar */ }
})();

// API de teste
window.__g = {
  shapes, hands, player, run, rig, camera, desk, U, N, S, L, TOP_Y, TOP_Z, stopBtn, againBtn,
  step, tryGrab, release, lunge, autoHook, resetRun, placePlayer, sceneSDF, sdfShape, normalOf, finishRun, pressButton, headPos,
  grabAt(h, sh, point) { grabShape(h, sh, point); },
  pause(v) { paused = v; }, start() { desk.active = true; playing = true; showMenu(false); },
};
