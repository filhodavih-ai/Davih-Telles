// FEMBOY CLOSET – monte o look do seu personagem num quarto-closet fofo, em VR (Quest) ou no PC.
import * as THREE from 'three';

const V3 = THREE.Vector3;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------
// Opções do guarda-roupa
// ---------------------------------------------------------------------------
const PALETTE = ['#ffffff', '#2a2733', '#9a98a6', '#fbd3e1', '#f58fb4', '#cdb4f5', '#8b6fd6', '#b9ddfb', '#2f3e6b', '#a8e6cf', '#fff1a8', '#e8505b', '#e9d7bd', '#8a5a44'];
const HAIR_COLORS = ['#2b2024', '#6b4a3a', '#c48a5a', '#f2d07e', '#f6f0e8', '#f7a8c8', '#b79cf0', '#8ec9f5', '#9be0c2', '#e8505b'];
const SKINS = ['#ffe3d3', '#f6cfb4', '#e7b08e', '#c98d66', '#9b6446', '#6e4430'];
const EYES = ['#8f6ad8', '#3f8fd8', '#3aa676', '#b5742c', '#5a3a2a', '#e0567f'];
const CATS = [
  { id: 'hair', icon: '💇', name: 'Cabelo', items: [['curto', 'Curtinho'], ['chanel', 'Chanel'], ['longo', 'Longo'], ['rabo', 'Rabo de cavalo'], ['coques', 'Coquinhos']], colors: HAIR_COLORS },
  { id: 'top', icon: '👕', name: 'Blusa', items: [['moletom', 'Moletom'], ['sueter', 'Suéter'], ['listrado', 'Suéter listrado'], ['camiseta', 'Camiseta'], ['marinheiro', 'Marinheiro']], colors: PALETTE },
  { id: 'bottom', icon: '👗', name: 'Saia e short', items: [['pregas', 'Saia pregueada'], ['xadrez', 'Saia xadrez'], ['short', 'Short'], ['calca', 'Calça']], colors: PALETTE },
  { id: 'socks', icon: '🧦', name: 'Meias', items: [['nada', 'Sem meia'], ['soquete', 'Soquete'], ['media', '3/4'], ['longa', 'Meia longa'], ['listrada', 'Listrada']], colors: PALETTE },
  { id: 'shoes', icon: '👟', name: 'Sapatos', items: [['tenis', 'Tênis'], ['bota', 'Bota'], ['sapatilha', 'Sapatilha'], ['pantufa', 'Pantufa']], colors: PALETTE },
  { id: 'acc', icon: '🎀', name: 'Acessórios', multi: true, items: [['gato', 'Orelhas de gato'], ['laco', 'Laço'], ['oculos', 'Óculos'], ['fone', 'Fone'], ['cachecol', 'Cachecol'], ['presilhas', 'Presilhas']], colors: PALETTE },
  { id: 'body', icon: '🎨', name: 'Pele e olhos' },
  { id: 'pose', icon: '💃', name: 'Pose', items: [['parado', 'Parado'], ['tchau', 'Tchauzinho'], ['fofo', 'Fofo'], ['cintura', 'Mão na cintura'], ['paz', 'Paz e amor']] },
];
const DEFAULT_LOOK = { hair: 'chanel', hairColor: '#6b4a3a', top: 'moletom', topColor: '#fbd3e1', bottom: 'pregas', bottomColor: '#2f3e6b', socks: 'longa', socksColor: '#ffffff',
  shoes: 'tenis', shoesColor: '#ffffff', acc: ['gato'], accColor: '#2a2733', skin: '#ffe3d3', eyes: '#8f6ad8', pose: 'parado' };
let look = Object.assign({}, DEFAULT_LOOK);
try { Object.assign(look, JSON.parse(localStorage.getItem('closet_look') || '{}')); } catch (e) { /* ignora */ }
const saveLook = () => { try { localStorage.setItem('closet_look', JSON.stringify(look)); } catch (e) { /* ignora */ } };

// ---------------------------------------------------------------------------
// Cena
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(0.5);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#f4e6f4');
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.02, 60);
const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

scene.add(new THREE.HemisphereLight('#fff6fb', '#d8c6ea', 1.6));
const key = new THREE.DirectionalLight('#fff1e6', 2.0);
key.position.set(1.2, 3.2, 1.4); key.target.position.set(0, 0.9, -1.6);
key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 1.2, bottom: -1.2, near: 0.5, far: 6 });
key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02;
scene.add(key, key.target);
const fill = new THREE.PointLight('#ffb3d9', 6, 6, 1.6); fill.position.set(-1.6, 2.2, -0.6); scene.add(fill);

const std = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0 }, o));
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
function mesh(geo, mat, pos, parent, rot, scale) {
  const m = new THREE.Mesh(geo, mat); if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); if (scale) m.scale.set(...scale);
  m.castShadow = true; m.receiveShadow = true; (parent || scene).add(m); return m;
}

// ---------------------------------------------------------------------------
// Quarto-closet: piso de madeira, papel de parede, tapete, janela, arara de roupas,
// estante com pelúcias, plantas, varal de luzinhas e coração neon
// ---------------------------------------------------------------------------
const ROOM = { w: 6, d: 6, h: 2.9 };
const MIRROR_Z = -1.2 + ROOM.d / 2, MIRROR = { w: 1.6, y0: 0.1, y1: 2.45 };
{
  const floorTex = canvasTex(512, 512, (g, w, h) => {
    for (let i = 0; i < 8; i++) {
      const y = i * 64, off = (i % 2) * 180;
      for (let x = -off; x < w; x += 360) {
        const l = 70 + ((i * 7 + x) % 5) * 4;
        g.fillStyle = `hsl(30, 45%, ${l}%)`; g.fillRect(x, y, 360, 64);
        g.strokeStyle = 'rgba(120,80,50,.25)'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, 358, 62);
        g.strokeStyle = 'rgba(150,100,60,.08)'; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(x, y + 10 + k * 13); g.bezierCurveTo(x + 120, y + 4 + k * 13, x + 240, y + 20 + k * 13, x + 360, y + 10 + k * 13); g.stroke(); }
      }
    }
  }, [3, 3]);
  mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d), std('#ffffff', { map: floorTex, roughness: 0.7 }), [0, 0, -1.2], null, [-Math.PI / 2, 0, 0]).castShadow = false;
  const wallTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#f3dcf0'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f8e8f5'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 16, h);
    g.fillStyle = '#eec3e3';
    const heart = (x, y, s) => { g.beginPath(); g.moveTo(x, y + s * 0.3); g.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3); g.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s); g.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3); g.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3); g.fill(); };
    heart(64, 40, 22); heart(192, 168, 22);
  }, [6, 3]);
  const wallMat = std('#ffffff', { map: wallTex, roughness: 0.95 });
  const panelMat = std('#fbf3f9', { roughness: 0.9 });
  const walls = [[0, -1.2 - ROOM.d / 2, 0], [-ROOM.w / 2, -1.2, Math.PI / 2], [ROOM.w / 2, -1.2, -Math.PI / 2]];
  for (const [x, z, ry] of walls) {
    const wl = new THREE.Group(); wl.position.set(x, 0, z); wl.rotation.y = ry; scene.add(wl);
    mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.h), wallMat, [0, ROOM.h / 2, 0], wl).castShadow = false;
    mesh(new THREE.BoxGeometry(ROOM.w, 0.9, 0.03), panelMat, [0, 0.45, 0.015], wl);       // lambri
    mesh(new THREE.BoxGeometry(ROOM.w, 0.05, 0.05), std('#ffffff'), [0, 0.92, 0.03], wl);
    mesh(new THREE.BoxGeometry(ROOM.w, 0.1, 0.04), std('#ffffff'), [0, 0.05, 0.03], wl);
  }
  mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d), std('#fff8fc'), [0, ROOM.h, -1.2], null, [Math.PI / 2, 0, 0]).castShadow = false;
  // parede da frente com o ESPELHO: um buraco na parede que mostra o quarto refletido atrás dela
  {
    const fw = new THREE.Group(); fw.position.set(0, 0, MIRROR_Z); fw.rotation.y = Math.PI; fw.userData.noMirror = true; scene.add(fw);
    const sh = new THREE.Shape(); sh.moveTo(-ROOM.w / 2, 0); sh.lineTo(ROOM.w / 2, 0); sh.lineTo(ROOM.w / 2, ROOM.h); sh.lineTo(-ROOM.w / 2, ROOM.h); sh.closePath();
    const hole = new THREE.Path(); hole.moveTo(-MIRROR.w / 2, MIRROR.y0); hole.lineTo(MIRROR.w / 2, MIRROR.y0); hole.lineTo(MIRROR.w / 2, MIRROR.y1); hole.lineTo(-MIRROR.w / 2, MIRROR.y1); hole.closePath();
    sh.holes.push(hole);
    const g = new THREE.ShapeGeometry(sh), uv = g.attributes.uv, pos = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + ROOM.w / 2) / ROOM.w, pos.getY(i) / ROOM.h);
    mesh(g, wallMat, [0, 0, 0], fw).castShadow = false;
    const side = (ROOM.w - MIRROR.w) / 2, cx = MIRROR.w / 2 + side / 2;
    for (const s of [-1, 1]) {
      mesh(new THREE.BoxGeometry(side, 0.9, 0.03), panelMat, [s * cx, 0.45, 0.015], fw);
      mesh(new THREE.BoxGeometry(side, 0.05, 0.05), std('#ffffff'), [s * cx, 0.92, 0.03], fw);
      mesh(new THREE.BoxGeometry(side, 0.1, 0.04), std('#ffffff'), [s * cx, 0.05, 0.03], fw);
    }
    // moldura dourada com laço em cima
    const gold = std('#e8c070', { metalness: 0.75, roughness: 0.25 }), mw = MIRROR.w, mh = MIRROR.y1 - MIRROR.y0, my = (MIRROR.y0 + MIRROR.y1) / 2;
    for (const [x, y, w, h] of [[0, MIRROR.y1 + 0.04, mw + 0.16, 0.08], [0, MIRROR.y0 - 0.04, mw + 0.16, 0.08], [-mw / 2 - 0.04, my, 0.08, mh], [mw / 2 + 0.04, my, 0.08, mh]]) mesh(new THREE.BoxGeometry(w, h, 0.06), gold, [x, y, 0.03], fw);
    const bowM = std('#f58fb4', { roughness: 0.5 });
    for (const s of [-1, 1]) mesh(new THREE.ConeGeometry(0.09, 0.16, 16), bowM, [s * 0.08, MIRROR.y1 + 0.1, 0.07], fw, [0, 0, s * Math.PI / 2], [1, 1, 0.45]);
    mesh(new THREE.SphereGeometry(0.04, 12, 10), bowM, [0, MIRROR.y1 + 0.1, 0.08], fw);
    // vidro levemente rosado
    const glass = mesh(new THREE.PlaneGeometry(mw, mh), new THREE.MeshBasicMaterial({ color: '#ffe6f2', transparent: true, opacity: 0.07, depthWrite: false }), [0, my, 0.002], fw);
    glass.castShadow = glass.receiveShadow = false;
  }
  // tapete redondo felpudo
  const rugTex = canvasTex(512, 512, (g, w) => {
    for (let r = 256; r > 0; r -= 26) { g.fillStyle = (r / 26 | 0) % 2 ? '#f7b6d2' : '#fbd3e1'; g.beginPath(); g.arc(256, 256, r, 0, TAU); g.fill(); }
    for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.15})`; g.fillRect(Math.random() * w, Math.random() * w, 2, 2); }
  });
  mesh(new THREE.CircleGeometry(1.25, 48), std('#ffffff', { map: rugTex, roughness: 1 }), [0, 0.005, -1.6], null, [-Math.PI / 2, 0, 0]).castShadow = false;
  // janela com céu, nuvens e cortinas
  const skyTex = canvasTex(256, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#9fd4ff'); gr.addColorStop(1, '#ffe2f1'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y, s] of [[60, 80, 26], [90, 86, 20], [180, 150, 30], [210, 156, 22]]) { g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill(); g.beginPath(); g.arc(x + s, y + 6, s * 0.8, 0, TAU); g.fill(); }
  });
  const win = new THREE.Group(); win.position.set(1.3, 1.55, -4.18); scene.add(win);
  mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: skyTex }), [0, 0, 0], win).castShadow = false;
  const frameM = std('#ffffff');
  for (const [x, y, w, h] of [[0, 0.57, 1.2, 0.06], [0, -0.57, 1.2, 0.06], [-0.57, 0, 0.06, 1.2], [0.57, 0, 0.06, 1.2], [0, 0, 0.03, 1.1], [0, 0, 1.1, 0.03]]) mesh(new THREE.BoxGeometry(w, h, 0.05), frameM, [x, y, 0.02], win);
  const curtain = (side) => {
    const g = new THREE.PlaneGeometry(0.5, 1.5, 24, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 40) * 0.025 + 0.03);
    g.computeVertexNormals();
    mesh(g, std('#f7a8c8', { side: THREE.DoubleSide, roughness: 1 }), [side * 0.68, -0.1, 0.05], win);
  };
  curtain(-1); curtain(1);
  mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.8, 8), std('#e8c070', { metalness: 0.6, roughness: 0.3 }), [0, 0.68, 0.06], win, [0, 0, Math.PI / 2]);
  // arara de roupas com cabides
  const rack = new THREE.Group(); rack.position.set(-2.4, 0, -2.4); rack.rotation.y = Math.PI / 2; scene.add(rack);
  const metal = std('#e8c070', { metalness: 0.7, roughness: 0.3 });
  for (const x of [-0.75, 0.75]) { mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.6, 8), metal, [x, 0.8, 0], rack); mesh(new THREE.BoxGeometry(0.04, 0.02, 0.45), metal, [x, 0.01, 0], rack); }
  mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.55, 8), metal, [0, 1.6, 0], rack, [0, 0, Math.PI / 2]);
  const shirtShape = new THREE.Shape();
  shirtShape.moveTo(-0.12, 0); shirtShape.lineTo(-0.12, 0.38); shirtShape.lineTo(-0.2, 0.3); shirtShape.lineTo(-0.25, 0.36); shirtShape.lineTo(-0.14, 0.5);
  shirtShape.lineTo(-0.05, 0.52); shirtShape.quadraticCurveTo(0, 0.47, 0.05, 0.52); shirtShape.lineTo(0.14, 0.5); shirtShape.lineTo(0.25, 0.36); shirtShape.lineTo(0.2, 0.3); shirtShape.lineTo(0.12, 0.38); shirtShape.lineTo(0.12, 0); shirtShape.closePath();
  const shirtGeo = new THREE.ExtrudeGeometry(shirtShape, { depth: 0.03, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 });
  const dressShape = new THREE.Shape();
  dressShape.moveTo(-0.24, 0); dressShape.lineTo(-0.1, 0.45); dressShape.lineTo(-0.12, 0.62); dressShape.lineTo(-0.05, 0.66); dressShape.quadraticCurveTo(0, 0.62, 0.05, 0.66); dressShape.lineTo(0.12, 0.62); dressShape.lineTo(0.1, 0.45); dressShape.lineTo(0.24, 0); dressShape.closePath();
  const dressGeo = new THREE.ExtrudeGeometry(dressShape, { depth: 0.03, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 });
  ['#f58fb4', '#cdb4f5', '#b9ddfb', '#ffffff', '#a8e6cf', '#fff1a8', '#2f3e6b', '#fbd3e1'].forEach((c, i) => {
    const x = -0.6 + i * 0.17, hang = new THREE.Group(); hang.position.set(x, 1.6, 0); hang.rotation.y = Math.PI / 2 + (i % 2 ? 0.15 : -0.1); rack.add(hang);
    mesh(new THREE.TorusGeometry(0.03, 0.005, 6, 12, Math.PI * 1.3), metal, [0, 0.02, 0], hang, [0, Math.PI / 2, 0]);
    const isDress = i % 3 === 1, g = isDress ? dressGeo : shirtGeo;
    mesh(g, std(c), [0, isDress ? -0.66 : -0.52, -0.015], hang);
  });
  // estante com pelúcias e caixinhas
  const shelf = new THREE.Group(); shelf.position.set(2.75, 0, -2.6); shelf.rotation.y = -Math.PI / 2; scene.add(shelf);
  const white = std('#ffffff', { roughness: 0.6 });
  for (const y of [0.02, 0.55, 1.1, 1.65]) mesh(new THREE.BoxGeometry(1.2, 0.04, 0.35), white, [0, y, 0], shelf);
  for (const x of [-0.6, 0.6]) mesh(new THREE.BoxGeometry(0.04, 1.7, 0.35), white, [x, 0.85, 0], shelf);
  const plush = (x, y, c, ears) => {
    const g = new THREE.Group(); g.position.set(x, y, 0); shelf.add(g);
    const m = std(c, { roughness: 1 });
    mesh(new THREE.SphereGeometry(0.1, 20, 14), m, [0, 0.1, 0], g, null, [1, 0.95, 0.9]);
    mesh(new THREE.SphereGeometry(0.08, 20, 14), m, [0, 0.25, 0.02], g);
    for (const s of [-1, 1]) {
      if (ears === 'round') mesh(new THREE.SphereGeometry(0.03, 12, 8), m, [s * 0.06, 0.31, 0], g);
      else mesh(new THREE.CapsuleGeometry(0.018, 0.08, 4, 8), m, [s * 0.035, 0.36, 0], g, [0, 0, -s * 0.15]);
      mesh(new THREE.SphereGeometry(0.011, 8, 6), std('#2a2733'), [s * 0.028, 0.26, 0.09], g);
    }
    mesh(new THREE.SphereGeometry(0.03, 12, 8), std('#ffffff'), [0, 0.235, 0.085], g, null, [1, 0.7, 0.6]);
  };
  plush(-0.3, 0.04, '#c79a76', 'round'); plush(0.25, 0.57, '#ffffff', 'long'); plush(-0.2, 1.12, '#f7b6d2', 'round');
  ['#f58fb4', '#cdb4f5', '#a8e6cf'].forEach((c, i) => mesh(new THREE.BoxGeometry(0.22, 0.16, 0.22), std(c), [0.25 - i * 0.02, 0.14 + i * 0.16, 0], shelf, [0, i * 0.3, 0]));
  ['#fff1a8', '#b9ddfb', '#fbd3e1', '#e9d7bd'].forEach((c, i) => mesh(new THREE.BoxGeometry(0.04, 0.24, 0.18), std(c), [-0.45 + i * 0.05, 1.79, 0], shelf));
  // plantinhas
  const plant = (x, z, s) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); scene.add(g);
    mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.3, 20), std('#ffffff', { roughness: 0.5 }), [0, 0.15, 0], g);
    const leaf = std('#7cc48f', { roughness: 0.8 });
    for (let i = 0; i < 9; i++) { const a = i * 2.4, l = mesh(new THREE.SphereGeometry(0.09, 10, 8), leaf, [Math.cos(a) * 0.08, 0.42 + (i % 3) * 0.09, Math.sin(a) * 0.08], g, [0.5, a, 0.4], [0.6, 1.6, 0.35]); l.castShadow = false; }
  };
  plant(-2.5, -3.9, 1.2); plant(2.4, -0.6, 1); plant(-2.5, 0.9, 0.9);
  // varal de luzinhas
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff2b0' }), 40);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 40; i++) { const t = i / 39, x = -2.8 + t * 5.6; m4.makeTranslation(x, 2.65 - Math.sin(t * Math.PI * 3) ** 2 * 0.22, -4.15); bulbs.setMatrixAt(i, m4); }
  scene.add(bulbs);
  // coração neon
  const heartPts = [];
  for (let i = 0; i <= 80; i++) { const t = i / 80 * TAU; heartPts.push(new V3(16 * Math.sin(t) ** 3, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t), 0).multiplyScalar(0.016)); }
  const neon = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(heartPts, true), 120, 0.012, 8, true), new THREE.MeshBasicMaterial({ color: '#ff6fb5' }));
  neon.position.set(-0.9, 1.85, -4.17); scene.add(neon);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.45, 32), new THREE.MeshBasicMaterial({ color: '#ff8cc6', transparent: true, opacity: 0.18, depthWrite: false }));
  glow.position.set(-0.9, 1.82, -4.175); scene.add(glow);
}

// palco redondo onde fica o personagem
const STAGE = new V3(0, 0, -1.6);
const stage = new THREE.Group(); stage.position.copy(STAGE); scene.add(stage);
mesh(new THREE.CylinderGeometry(0.55, 0.58, 0.12, 48), std('#ffffff', { roughness: 0.35 }), [0, 0.06, 0], stage);
mesh(new THREE.TorusGeometry(0.565, 0.012, 8, 64), std('#e8c070', { metalness: 0.7, roughness: 0.3 }), [0, 0.12, 0], stage, [Math.PI / 2, 0, 0]);
const turntable = new THREE.Group(); turntable.name = 'turntable'; turntable.position.y = 0.12; stage.add(turntable);
const roomRoot = new THREE.Group();
for (const o of [...scene.children]) if (!o.isLight && o !== rig && o !== key.target) roomRoot.add(o);
scene.add(roomRoot);

// ---------------------------------------------------------------------------
// Personagem
// ---------------------------------------------------------------------------
// (a mesma fábrica monta o personagem do palco e o reflexo dele no espelho)
function lathe(profile, seg = 40) { return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg); }
const TORSO = [[0.001, 0.78], [0.09, 0.79], [0.128, 0.85], [0.132, 0.9], [0.112, 0.99], [0.106, 1.04], [0.118, 1.13], [0.132, 1.22], [0.142, 1.28], [0.1, 1.325], [0.04, 1.34], [0.001, 1.342]];
function shade(hex, amt) {
  const c = new THREE.Color(hex);
  if (amt < 0) c.multiplyScalar(1 + amt); else c.lerp(new THREE.Color('#ffffff'), amt);
  return '#' + c.getHexString();
}
const texCache = new Map();
function patternTex(kind, color) {
  const k = kind + color; if (texCache.has(k)) return texCache.get(k);
  let t;
  if (kind === 'listras') t = canvasTex(64, 64, (g) => { g.fillStyle = color; g.fillRect(0, 0, 64, 64); g.fillStyle = shade(color, color === '#ffffff' ? -0.25 : 0.65); g.fillRect(0, 0, 64, 20); g.fillRect(0, 32, 64, 20); }, [1, 4]);
  if (kind === 'meia') t = canvasTex(64, 64, (g) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64); g.fillStyle = color === '#ffffff' ? '#f58fb4' : color; g.fillRect(0, 0, 64, 32); }, [1, 6]);
  if (kind === 'xadrez') t = canvasTex(128, 128, (g) => {
    g.fillStyle = color; g.fillRect(0, 0, 128, 128);
    g.fillStyle = shade(color, -0.35); g.globalAlpha = 0.55; g.fillRect(0, 40, 128, 48); g.fillRect(40, 0, 48, 128);
    g.globalAlpha = 0.8; g.fillStyle = shade(color, color === '#ffffff' ? -0.4 : 0.7); g.fillRect(0, 62, 128, 4); g.fillRect(62, 0, 4, 128); g.globalAlpha = 1;
  }, [6, 2]);
  if (kind === 'trico') t = canvasTex(64, 64, (g) => { g.fillStyle = color; g.fillRect(0, 0, 64, 64); g.fillStyle = shade(color, -0.08); for (let x = 0; x < 64; x += 8) g.fillRect(x, 0, 3, 64); }, [14, 3]);
  texCache.set(k, t); return t;
}
const disposeTree = (g) => { for (const c of [...g.children]) { c.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); g.remove(c); } };
const scaleProfile = (p, k, add = 0) => p.map(([r, y]) => [r * k + add, y]);

const POSES = {
  parado:  { L: [0, 0.12, 0, -0.15, 0], R: [0, 0.12, 0, -0.15, 0], head: 0.05, face: 'aberto' },
  tchau:   { L: [0, 0.12, 0, -0.15, 0], R: [0, 2.5, 0, 0, -1.2], head: 0.12, face: 'feliz', wave: true },
  fofo:    { L: [-0.75, -0.18, 0.5, -1.9, 0], R: [-0.75, -0.18, 0.5, -1.9, 0], head: 0.22, face: 'feliz' },
  cintura: { L: [0.15, 0.55, 0, -0.3, 1.7], R: [0.15, 0.55, 0, -0.3, 1.7], head: -0.1, face: 'aberto' },
  paz:     { L: [0, 0.12, 0, -0.15, 0], R: [-0.9, 0.55, 0, -2.0, 0.3], head: 0.18, face: 'feliz' },
};
let spin = 0;
function makeCharacter(parent) {
const char = new THREE.Group(); parent.add(char);
const skinMat = std(look.skin, { roughness: 0.55 });
const body = new THREE.Group(); char.add(body);          // tudo que respira junto
const outfit = new THREE.Group(); body.add(outfit);
const head = new THREE.Group(); head.position.set(0, 1.5, 0); body.add(head);
const hairG = new THREE.Group(); head.add(hairG);
const accHead = new THREE.Group(); head.add(accHead);

mesh(lathe(TORSO), skinMat, [0, 0, 0], body, null, [1, 1, 0.74]);
mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.12, 16), skinMat, [0, 1.38, 0], body);
// cabeça com rosto desenhado
mesh(new THREE.SphereGeometry(0.115, 40, 28), skinMat, [0, 0, 0], head, null, [1, 1.04, 0.98]);
for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.022, 12, 8), skinMat, [s * 0.112, -0.01, -0.005], head, null, [0.6, 1, 1]);
const FACE = { phi0: Math.PI / 2 - 0.8, phiL: 1.6, th0: 0.95, thL: 1.2 };
const faceCanvas = document.createElement('canvas'); faceCanvas.width = 512; faceCanvas.height = 384;
const faceTex = new THREE.CanvasTexture(faceCanvas); faceTex.colorSpace = THREE.SRGBColorSpace; faceTex.anisotropy = 4;
const faceMesh = mesh(new THREE.SphereGeometry(0.1158, 40, 24, FACE.phi0, FACE.phiL, FACE.th0, FACE.thL),
  new THREE.MeshStandardMaterial({ map: faceTex, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }), [0, 0, 0], head, null, [1, 1.04, 0.98]);
faceMesh.castShadow = false;
function drawFace(mode = 'aberto') {
  const g = faceCanvas.getContext('2d'), W = 512;
  g.clearRect(0, 0, W, 384);
  const ex = [256 - 118, 256 + 118], ey = 206;
  // bochechas
  for (const x of [256 - 175, 256 + 175]) { const gr = g.createRadialGradient(x, 268, 0, x, 268, 46); gr.addColorStop(0, 'rgba(255,120,150,.55)'); gr.addColorStop(1, 'rgba(255,120,150,0)'); g.fillStyle = gr; g.fillRect(x - 50, 220, 100, 100); }
  g.lineCap = 'round'; g.lineJoin = 'round';
  // sobrancelhas
  g.strokeStyle = shade(look.hairColor, -0.2); g.lineWidth = 7;
  for (const [i, x] of ex.entries()) { const s = i ? 1 : -1; g.beginPath(); g.moveTo(x - 30 * s, 128); g.quadraticCurveTo(x, 112, x + 32 * s, 124); g.stroke(); }
  for (const [i, x] of ex.entries()) {
    const s = i ? 1 : -1;
    if (mode === 'fechado' || mode === 'feliz') {
      g.strokeStyle = '#2a2030'; g.lineWidth = 9; g.beginPath();
      if (mode === 'feliz') { g.moveTo(x - 42, ey + 10); g.quadraticCurveTo(x, ey - 34, x + 42, ey + 10); } else { g.moveTo(x - 42, ey + 4); g.quadraticCurveTo(x, ey + 24, x + 42, ey + 4); }
      g.stroke(); continue;
    }
    // branco do olho
    g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(x, ey + 6, 50, 60, 0, 0, TAU); g.fill();
    // íris com degradê
    const gr = g.createLinearGradient(0, ey - 46, 0, ey + 56); gr.addColorStop(0, shade(look.eyes, -0.45)); gr.addColorStop(0.6, look.eyes); gr.addColorStop(1, shade(look.eyes, 0.45));
    g.fillStyle = gr; g.beginPath(); g.ellipse(x + 2 * s, ey + 10, 40, 53, 0, 0, TAU); g.fill();
    g.fillStyle = shade(look.eyes, -0.7); g.beginPath(); g.ellipse(x + 2 * s, ey + 8, 15, 22, 0, 0, TAU); g.fill();
    // brilhos
    g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(x + 14 * s - 4, ey - 12, 12, 15, 0, 0, TAU); g.fill();
    g.beginPath(); g.arc(x - 12 * s, ey + 30, 6, 0, TAU); g.fill();
    // cílios de cima
    g.strokeStyle = '#2a2030'; g.lineWidth = 10; g.beginPath(); g.moveTo(x - 56, ey - 4); g.quadraticCurveTo(x - 6 * s, ey - 72, x + 56, ey - 16); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.moveTo(x + 48 * s, ey - 10 - (s > 0 ? 4 : 0)); g.lineTo(x + 62 * s, ey - 24); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.moveTo(x - 30, ey + 58); g.quadraticCurveTo(x, ey + 66, x + 30, ey + 58); g.stroke();
  }
  // boca
  g.strokeStyle = '#8a3a4a'; g.lineWidth = 6;
  g.beginPath();
  if (mode === 'feliz') { g.fillStyle = '#c4566c'; g.moveTo(232, 318); g.quadraticCurveTo(256, 352, 280, 318); g.closePath(); g.fill(); }
  else { g.moveTo(240, 322); g.quadraticCurveTo(248, 332, 256, 324); g.quadraticCurveTo(264, 332, 272, 322); g.stroke(); }
  faceTex.needsUpdate = true;
}

// braços com ombro e cotovelo
const arms = [-1, 1].map((s) => {
  const sh = new THREE.Group(); sh.position.set(s * 0.15, 1.285, 0); body.add(sh);
  mesh(new THREE.SphereGeometry(0.036, 16, 12), skinMat, [0, 0, 0], sh);
  mesh(new THREE.CapsuleGeometry(0.032, 0.22, 6, 14), skinMat, [0, -0.13, 0], sh);
  const el = new THREE.Group(); el.position.set(0, -0.26, 0); sh.add(el);
  mesh(new THREE.CapsuleGeometry(0.028, 0.2, 6, 14), skinMat, [0, -0.11, 0], el);
  const hand = mesh(new THREE.SphereGeometry(0.035, 16, 12), skinMat, [0, -0.245, 0.005], el, null, [0.85, 1.15, 0.6]);
  mesh(new THREE.CapsuleGeometry(0.011, 0.025, 4, 8), skinMat, [-s * 0.03, -0.23, 0.018], el, [0, 0, s * 0.7]);   // polegar
  const upper = new THREE.Group(), lower = new THREE.Group(); sh.add(upper); el.add(lower);
  return { s, sh, el, hand, upper, lower, rot: { sx: 0, sz: s * 0.12, sy: 0, ex: 0, ez: 0 } };
});
// pernas
for (const s of [-1, 1]) {
  const x = s * 0.072;
  mesh(new THREE.CylinderGeometry(0.064, 0.05, 0.4, 20), skinMat, [x, 0.63, 0], body);
  mesh(new THREE.SphereGeometry(0.05, 16, 12), skinMat, [x, 0.43, 0], body);
  mesh(new THREE.CylinderGeometry(0.048, 0.034, 0.36, 20), skinMat, [x, 0.25, 0], body);
  mesh(new THREE.SphereGeometry(0.035, 12, 10), skinMat, [x, 0.07, 0], body);
}

// ---------------------------------------------------------------------------
// Roupas (refeitas a cada troca)
// ---------------------------------------------------------------------------
function buildOutfit() {
  disposeTree(outfit); disposeTree(hairG); disposeTree(accHead);
  for (const a of arms) { disposeTree(a.upper); disposeTree(a.lower); }
  skinMat.color.set(look.skin);
  const topM = look.top === 'listrado' ? std('#ffffff', { map: patternTex('listras', look.topColor), roughness: 0.95 })
    : look.top === 'sueter' ? std('#ffffff', { map: patternTex('trico', look.topColor), roughness: 0.95 }) : std(look.topColor, { roughness: 0.92 });
  const botM = look.bottom === 'xadrez' ? std('#ffffff', { map: patternTex('xadrez', look.bottomColor) }) : std(look.bottomColor, { roughness: 0.85, side: THREE.DoubleSide });

  // --- parte de baixo ---
  if (look.bottom === 'pregas' || look.bottom === 'xadrez') {
    const g = lathe([[0.136, 0.98], [0.155, 0.9], [0.19, 0.76], [0.212, 0.66], [0.213, 0.645]], 96);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), t = Math.max(0, (0.98 - y) / 0.33);
      const k = 1 + Math.sign(Math.sin(a * 16)) * Math.pow(Math.abs(Math.sin(a * 16)), 0.4) * 0.055 * t;
      p.setX(i, x * k); p.setZ(i, z * k);
    }
    g.computeVertexNormals(); botM.side = THREE.DoubleSide;
    mesh(g, botM, [0, 0, 0], outfit, null, [1, 1, 0.82]);
    mesh(new THREE.TorusGeometry(0.136, 0.012, 8, 40), botM, [0, 0.98, 0], outfit, [Math.PI / 2, 0, 0], [1, 0.82, 1]);
  } else {
    mesh(lathe([[0.134, 0.98], [0.15, 0.9], [0.15, 0.8], [0.06, 0.78]]), botM, [0, 0, 0], outfit, null, [1, 1, 0.82]);
    mesh(new THREE.TorusGeometry(0.134, 0.012, 8, 40), botM, [0, 0.98, 0], outfit, [Math.PI / 2, 0, 0], [1, 0.82, 1]);
    for (const s of [-1, 1]) {
      if (look.bottom === 'short') mesh(new THREE.CylinderGeometry(0.076, 0.07, 0.16, 20, 1, true), botM, [s * 0.074, 0.74, 0], outfit);
      else { mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.42, 20, 1, true), botM, [s * 0.072, 0.62, 0], outfit); mesh(new THREE.CylinderGeometry(0.058, 0.054, 0.36, 20, 1, true), botM, [s * 0.072, 0.24, 0], outfit); mesh(new THREE.SphereGeometry(0.058, 12, 8), botM, [s * 0.072, 0.43, 0], outfit); }
    }
  }
  // --- meias ---
  if (look.socks !== 'nada' && look.bottom !== 'calca') {
    const top = { soquete: 0.15, media: 0.47, longa: 0.68, listrada: 0.68 }[look.socks];
    const sm = look.socks === 'listrada' ? std('#ffffff', { map: patternTex('meia', look.socksColor) }) : std(look.socksColor, { roughness: 0.95 });
    for (const s of [-1, 1]) {
      const x = s * 0.072;
      const shinTop = Math.min(top, 0.43);
      const rAt = (y) => (y > 0.43 ? 0.05 + (y - 0.43) / 0.4 * 0.014 : 0.034 + (y - 0.07) / 0.36 * 0.014) + 0.004;
      mesh(new THREE.CylinderGeometry(rAt(shinTop), rAt(0.07), shinTop - 0.07, 20, 1, true), sm, [x, (shinTop + 0.07) / 2, 0], outfit);
      mesh(new THREE.SphereGeometry(0.039, 12, 10), sm, [x, 0.07, 0], outfit);
      if (top > 0.43) { mesh(new THREE.SphereGeometry(0.054, 14, 10), sm, [x, 0.43, 0], outfit); mesh(new THREE.CylinderGeometry(rAt(top), rAt(0.43), top - 0.43, 20, 1, true), sm, [x, (top + 0.43) / 2, 0], outfit); }
      mesh(new THREE.TorusGeometry(rAt(top) - 0.001, 0.006, 6, 24), sm, [x, top, 0], outfit, [Math.PI / 2, 0, 0]);
    }
  }
  // --- sapatos ---
  const shM = std(look.shoesColor, { roughness: look.shoes === 'sapatilha' ? 0.35 : 0.8 });
  for (const s of [-1, 1]) {
    const x = s * 0.074;
    if (look.shoes === 'pantufa') {
      const pm = std(look.shoesColor, { roughness: 1 });
      mesh(new THREE.SphereGeometry(0.06, 16, 12), pm, [x, 0.045, 0.03], outfit, null, [1, 0.75, 1.55]);
      for (const e of [-1, 1]) mesh(new THREE.CapsuleGeometry(0.012, 0.05, 4, 8), pm, [x + e * 0.022, 0.1, 0.1], outfit, [0.5, 0, e * 0.2]);
      mesh(new THREE.SphereGeometry(0.008, 8, 6), std('#2a2733'), [x - 0.018, 0.075, 0.115], outfit); mesh(new THREE.SphereGeometry(0.008, 8, 6), std('#2a2733'), [x + 0.018, 0.075, 0.115], outfit);
      continue;
    }
    mesh(new THREE.SphereGeometry(0.05, 16, 12), shM, [x, 0.04, 0.035], outfit, null, [0.95, 0.75, 1.65]);
    mesh(new THREE.BoxGeometry(0.095, 0.02, 0.18), std(look.shoes === 'bota' ? '#3a2b2b' : '#ffffff'), [x, 0.01, 0.03], outfit);
    if (look.shoes === 'tenis') { mesh(new THREE.TorusGeometry(0.02, 0.005, 6, 12), std(shade(look.shoesColor, look.shoesColor === '#ffffff' ? -0.15 : 0.5)), [x, 0.07, 0.07], outfit, [1.2, 0, 0]); }
    if (look.shoes === 'bota') mesh(new THREE.CylinderGeometry(0.048, 0.046, 0.2, 18), shM, [x, 0.12, 0], outfit);
    if (look.shoes === 'sapatilha') { mesh(new THREE.TorusGeometry(0.042, 0.005, 6, 20, Math.PI), shM, [x, 0.075, 0.02], outfit, [0, Math.PI / 2, 0]); mesh(new THREE.SphereGeometry(0.012, 8, 6), std('#f58fb4'), [x, 0.06, 0.11], outfit, null, [1.6, 1, 0.6]); }
  }
  // --- blusa ---
  const sleeve = (a, r1, len1, r2, len2) => {
    mesh(new THREE.SphereGeometry(r1 + 0.004, 16, 12), topM, [0, 0, 0], a.upper);
    mesh(new THREE.CylinderGeometry(r1, r1 * 0.95, len1, 18, 1, true), topM, [0, -len1 / 2, 0], a.upper);
    if (len2) {
      mesh(new THREE.SphereGeometry(r1 * 0.95, 14, 10), topM, [0, -0.26, 0], a.upper);
      mesh(new THREE.CylinderGeometry(r2, r2 * 1.05, len2, 18, 1, true), topM, [0, -len2 / 2, 0], a.lower);
      mesh(new THREE.TorusGeometry(r2 * 1.02, 0.008, 6, 20), topM, [0, -len2, 0], a.lower, [Math.PI / 2, 0, 0]);
    }
  };
  if (look.top === 'moletom') {
    mesh(lathe([[0.205, 0.8], [0.205, 0.84], [0.178, 0.95], [0.163, 1.12], [0.176, 1.25], [0.12, 1.33], [0.05, 1.355], [0.001, 1.357]]), topM, [0, 0, 0], outfit, null, [1, 1, 0.8]);
    mesh(new THREE.TorusGeometry(0.205, 0.018, 8, 40), topM, [0, 0.805, 0], outfit, [Math.PI / 2, 0, 0], [1, 0.8, 1]);
    const hood = mesh(new THREE.SphereGeometry(0.1, 20, 14, 0, TAU, 0, Math.PI / 2), topM, [0, 1.33, -0.07], outfit, [-1.9, 0, 0], [1.15, 0.7, 0.9]);
    hood.material = topM.clone(); hood.material.side = THREE.DoubleSide;
    mesh(new THREE.BoxGeometry(0.2, 0.1, 0.02), topM, [0, 0.9, 0.135], outfit, [-0.12, 0, 0]);
    for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 6), std('#ffffff'), [s * 0.03, 1.22, 0.112], outfit, [0.2, 0, 0]);
    for (const a of arms) sleeve(a, 0.05, 0.27, 0.046, 0.21);
  } else if (look.top === 'camiseta') {
    mesh(lathe([[0.122, 0.95]].concat(scaleProfile(TORSO.filter(([, y]) => y >= 0.98), 1.0, 0.012)).concat([[0.001, 1.35]])), topM, [0, 0, 0], outfit, null, [1, 1, 0.78]);
    for (const a of arms) sleeve(a, 0.045, 0.11);
  } else {
    mesh(lathe([[0.123, 0.95]].concat(scaleProfile(TORSO.filter(([, y]) => y >= 0.98), 1.0, 0.013)).concat([[0.001, 1.352]])), topM, [0, 0, 0], outfit, null, [1, 1, 0.78]);
    mesh(new THREE.CylinderGeometry(0.044, 0.05, 0.05, 18, 1, true), topM, [0, 1.35, 0], outfit);
    for (const a of arms) sleeve(a, 0.043, 0.27, 0.038, 0.2);
    if (look.top === 'marinheiro') {
      const wm = std(look.topColor === '#2f3e6b' ? '#ffffff' : '#2f3e6b', { side: THREE.DoubleSide });
      mesh(new THREE.BoxGeometry(0.26, 0.15, 0.008), wm, [0, 1.25, -0.112], outfit, [0.25, 0, 0]);
      for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.035, 0.17, 0.008), wm, [s * 0.05, 1.27, 0.104], outfit, [-0.25, 0, s * 0.5]);
      const bow = std('#e8505b');
      for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.028, 12, 8), bow, [s * 0.03, 1.2, 0.112], outfit, [0, 0, s * 0.4], [1.2, 0.7, 0.35]);
      mesh(new THREE.SphereGeometry(0.014, 10, 8), bow, [0, 1.2, 0.117], outfit);
      for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.018, 0.07, 0.005), bow, [s * 0.014, 1.16, 0.112], outfit, [-0.2, 0, s * 0.25]);
    }
  }
  buildHair();
  buildAcc();
  drawFace();
}

function buildHair() {
  const hm = std(look.hairColor, { roughness: 0.55, side: THREE.DoubleSide });
  const style = look.hair;
  // topo da cabeça
  mesh(new THREE.SphereGeometry(0.124, 40, 20, 0, TAU, 0, 1.05), hm, [0, 0.008, -0.004], hairG, null, [1, 1.04, 1]);
  // laterais e nuca (deixa o rosto livre)
  const backLen = { curto: 0.85, chanel: 1.15, longo: 1.2, rabo: 0.8, coques: 0.85 }[style];
  mesh(new THREE.SphereGeometry(0.127, 40, 16, Math.PI / 2 + 0.95, TAU - 1.9, 0.95, backLen), hm, [0, 0.006, -0.006], hairG, null, [1.02, 1.04, 1]);
  // franja: mechas pontudas
  const strand = (phi, th, len, w, tilt = 0) => {
    const g = new THREE.ConeGeometry(w, len, 8); g.translate(0, -len / 2, 0);
    const m = mesh(g, hm, [0, 0, 0], hairG);
    const r = 0.122, n = new V3(-Math.cos(phi) * Math.sin(th), Math.cos(th), Math.sin(phi) * Math.sin(th));
    m.position.copy(n).multiplyScalar(r).y += 0.008;
    m.lookAt(m.position.clone().add(n)); m.rotateX(Math.PI / 2 + 0.25); m.rotateZ(tilt);
    m.scale.z = 0.45;
  };
  const bangs = style === 'curto' ? 9 : 7;
  for (let i = 0; i < bangs; i++) {
    const t = i / (bangs - 1), phi = Math.PI / 2 + (t - 0.5) * 1.75;
    strand(phi, 0.95, 0.075 + Math.sin(t * Math.PI) * 0.035, 0.032, (t - 0.5) * -0.6);
  }
  for (const s of [-1, 1]) strand(Math.PI / 2 + s * 1.05, 1.1, style === 'curto' ? 0.08 : 0.15, 0.03, s * -0.1);   // mechas do lado do rosto
  if (style === 'curto') for (let i = 0; i < 10; i++) { const phi = Math.PI / 2 + 1.2 + i / 9 * (TAU - 2.4); strand(phi, 1.4, 0.08, 0.035); }
  if (style === 'longo') {
    const g = new THREE.TorusGeometry(0.118, 0.022, 10, 40, TAU - 1.9); g.rotateZ(Math.PI / 2 + 0.95); g.rotateX(Math.PI / 2);
    mesh(g, hm, [0, -0.04 - (style === 'longo' ? 0 : 0.01), -0.008], hairG, null, [1.05, 1, 1.02]);
  }
  if (style === 'longo') {
    mesh(new THREE.CapsuleGeometry(0.105, 0.22, 8, 20), hm, [0, -0.2, -0.065], hairG, [0.12, 0, 0], [1, 1, 0.42]);
    for (const s of [-1, 1]) mesh(new THREE.CapsuleGeometry(0.03, 0.2, 6, 10), hm, [s * 0.1, -0.15, 0.01], hairG, [0.05, 0, s * 0.12]);
  }
  if (style === 'rabo') {
    mesh(new THREE.TorusGeometry(0.03, 0.012, 8, 16), std('#f58fb4'), [0, 0.06, -0.12], hairG, [0.6, 0, 0]);
    const tail = new THREE.CatmullRomCurve3([new V3(0, 0.06, -0.13), new V3(0, 0.0, -0.18), new V3(0, -0.12, -0.17), new V3(0.01, -0.22, -0.14)]);
    const g = new THREE.TubeGeometry(tail, 20, 0.035, 12), p = g.attributes.position;
    mesh(g, hm, [0, 0, 0], hairG);
    mesh(new THREE.ConeGeometry(0.035, 0.06, 12), hm, [0.01, -0.25, -0.135], hairG, [Math.PI + 0.25, 0, 0]);
    void p;
  }
  if (style === 'coques') for (const s of [-1, 1]) { mesh(new THREE.SphereGeometry(0.05, 20, 14), hm, [s * 0.085, 0.1, -0.03], hairG); mesh(new THREE.TorusGeometry(0.035, 0.009, 8, 16), std('#f58fb4'), [s * 0.075, 0.075, -0.03], hairG, [Math.PI / 2, s * 0.4, 0]); }
}

function buildAcc() {
  const am = std(look.accColor, { roughness: 0.6 });
  const on = (id) => look.acc.includes(id);
  if (on('gato')) {
    mesh(new THREE.TorusGeometry(0.128, 0.006, 6, 40, Math.PI), am, [0, 0.02, 0.0], accHead, [0, 0, 0], [1, 1.05, 1]);
    for (const s of [-1, 1]) {
      const ear = new THREE.Group(); ear.position.set(s * 0.075, 0.12, -0.005); ear.rotation.set(-0.1, 0, -s * 0.35); accHead.add(ear);
      mesh(new THREE.ConeGeometry(0.042, 0.075, 4), am, [0, 0.03, 0], ear, [0, Math.PI / 4, 0], [1, 1, 0.45]);
      mesh(new THREE.ConeGeometry(0.026, 0.05, 4), std('#f7a8c8'), [0, 0.025, 0.012], ear, [0, Math.PI / 4, 0], [1, 1, 0.3]);
    }
  }
  if (on('laco')) {
    const b = new THREE.Group(); b.position.set(0.075, 0.09, -0.06); b.rotation.set(0, 0.5, -0.5); accHead.add(b);
    const bm = std(look.accColor === '#2a2733' ? '#f58fb4' : look.accColor, { roughness: 0.5 });
    for (const s of [-1, 1]) mesh(new THREE.ConeGeometry(0.035, 0.06, 12), bm, [s * 0.03, 0, 0], b, [0, 0, s * Math.PI / 2], [1, 1, 0.5]);
    mesh(new THREE.SphereGeometry(0.016, 10, 8), bm, [0, 0, 0], b);
  }
  if (on('oculos')) {
    const gm = std('#2a2733', { roughness: 0.4 });
    for (const s of [-1, 1]) mesh(new THREE.TorusGeometry(0.03, 0.004, 6, 24), gm, [s * 0.045, -0.002, 0.118], accHead);
    mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.03, 6), gm, [0, 0.008, 0.12], accHead, [0, 0, Math.PI / 2]);
    for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.11, 6), gm, [s * 0.1, 0, 0.065], accHead, [Math.PI / 2, 0, 0]);
  }
  if (on('fone')) {
    mesh(new THREE.TorusGeometry(0.133, 0.009, 8, 40, Math.PI), am, [0, 0, -0.01], accHead, [0, 0, 0], [1.02, 1.08, 1]);
    for (const s of [-1, 1]) { mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 20), am, [s * 0.128, -0.01, -0.01], accHead, [0, 0, Math.PI / 2]); mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 20), std('#f7a8c8'), [s * 0.146, -0.01, -0.01], accHead, [0, 0, Math.PI / 2]); }
  }
  if (on('presilhas')) for (const [i, c] of ['#fff1a8', '#a8e6cf'].entries()) mesh(new THREE.BoxGeometry(0.035, 0.008, 0.006), std(c), [-0.07 - i * 0.012, 0.05 + i * 0.02, 0.095], accHead, [0, 0.6, 0.5 + i * 0.2]);
  if (on('cachecol')) {
    const cm = std('#ffffff', { map: patternTex('listras', look.accColor === '#2a2733' ? '#e8505b' : look.accColor), roughness: 1 });
    mesh(new THREE.TorusGeometry(0.06, 0.03, 10, 24), cm, [0, 1.36, 0.005], outfit, [Math.PI / 2, 0, 0], [1, 0.8, 1]);
    mesh(new THREE.BoxGeometry(0.06, 0.22, 0.02), cm, [0.045, 1.23, 0.1], outfit, [-0.15, 0, 0.08]);
  }
}

// ---------------------------------------------------------------------------
// Poses e animação
// ---------------------------------------------------------------------------
let blinkT = 2, faceState = '';
function animate(t, dt, driven) {
  const P = POSES[look.pose] || POSES.parado;
  if (!driven) for (const a of arms) {
    const r = a.s < 0 ? P.R : P.L, k = Math.min(1, dt * 6);
    // [frente(x), abrir(z), girar(y), cotovelo x, cotovelo z]; z e y espelhados para cada lado
    a.sh.rotation.x += (r[0] - a.sh.rotation.x) * k;
    a.sh.rotation.z += (a.s * r[1] - a.sh.rotation.z) * k;
    a.sh.rotation.y += (-a.s * r[2] - a.sh.rotation.y) * k;
    const wave = P.wave && a.s < 0 ? Math.sin(t * 7) * 0.45 : 0;
    a.el.rotation.x += (r[3] - a.el.rotation.x) * k;
    a.el.rotation.z += (-a.s * r[4] + wave - a.el.rotation.z) * k;
  }
  body.scale.y = 1 + Math.sin(t * 2.2) * 0.004;
  body.position.y = Math.sin(t * 2.2) * 0.002;
  if (!driven) { head.rotation.z += (P.head + Math.sin(t * 0.9) * 0.03 - head.rotation.z) * Math.min(1, dt * 4); head.rotation.x = Math.sin(t * 0.7) * 0.03; }
  // piscar
  blinkT -= dt;
  let want = P.face;
  if (blinkT < 0) { want = 'fechado'; if (blinkT < -0.12) blinkT = 2 + Math.random() * 3; }
  if (want !== faceState) { faceState = want; drawFace(want); }
}

return { char, body, head, arms, buildOutfit, drawFace, animate, get face() { return faceState; }, setFace(f) { faceState = f; drawFace(f); } };
}

const A = makeCharacter(turntable);      // o personagem de verdade
let mirrorRoot = null, twin = null;     // o quarto refletido e o reflexo do personagem
function buildOutfit() { A.buildOutfit(); if (twin) twin.buildOutfit(); }
function refreshFace() { A.setFace('-'); if (twin) twin.setFace('-'); }

// ---------------------------------------------------------------------------
// Painel do guarda-roupa (tela flutuante que você aponta e clica)
// ---------------------------------------------------------------------------
const PW = 1024, PH = 768;
const panelCanvas = document.createElement('canvas'); panelCanvas.width = PW; panelCanvas.height = PH;
const pg = panelCanvas.getContext('2d');
const panelTex = new THREE.CanvasTexture(panelCanvas); panelTex.colorSpace = THREE.SRGBColorSpace; panelTex.anisotropy = 8;
const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.75), new THREE.MeshBasicMaterial({ map: panelTex, transparent: true }));
panel.position.set(-0.78, 1.32, -1.05); panel.rotation.y = 0.62; scene.add(panel);
let tab = 'hair', buttons = [], hover = [null, null, null];
const FONT = '"Fredoka", "Nunito", system-ui, sans-serif';
function rr(x, y, w, h, r) { pg.beginPath(); pg.moveTo(x + r, y); pg.arcTo(x + w, y, x + w, y + h, r); pg.arcTo(x + w, y + h, x, y + h, r); pg.arcTo(x, y + h, x, y, r); pg.arcTo(x, y, x + w, y, r); pg.closePath(); }
function btn(x, y, w, h, id, onClick) { buttons.push({ x, y, w, h, id, onClick }); return hover.includes(id); }
function drawPanel() {
  buttons = [];
  pg.clearRect(0, 0, PW, PH);
  pg.fillStyle = 'rgba(255,255,255,0.94)'; rr(0, 0, PW, PH, 44); pg.fill();
  pg.strokeStyle = '#f7b6d2'; pg.lineWidth = 6; rr(3, 3, PW - 6, PH - 6, 42); pg.stroke();
  pg.fillStyle = '#ff7eb6'; pg.font = `600 44px ${FONT}`; pg.textBaseline = 'middle'; pg.fillText('Guarda-roupa ♡', 40, 54);
  // abas
  CATS.forEach((c, i) => {
    const y = 100 + i * 76, on = tab === c.id, hov = btn(24, y, 250, 66, 'tab:' + c.id, () => { tab = c.id; });
    pg.fillStyle = on ? '#ff7eb6' : hov ? '#ffe1ee' : '#fdf0f6'; rr(24, y, 250, 66, 22); pg.fill();
    pg.fillStyle = on ? '#ffffff' : '#7a4a63'; pg.font = `500 30px ${FONT}`; pg.fillText(`${c.icon}  ${c.name}`, 44, y + 34);
  });
  const cat = CATS.find((c) => c.id === tab);
  const X0 = 300, CW = 690;
  pg.fillStyle = '#7a4a63'; pg.font = `600 32px ${FONT}`; pg.fillText(cat.name, X0, 122);
  let y = 150;
  const swatches = (label, list, cur, set, y0) => {
    pg.fillStyle = '#a07890'; pg.font = `500 24px ${FONT}`; pg.fillText(label, X0, y0 + 14);
    list.forEach((col, i) => {
      const cx = X0 + 24 + (i % 10) * 66, cy = y0 + 64 + Math.floor(i / 10) * 66, hov = btn(cx - 28, cy - 28, 56, 56, 'col:' + label + col, () => set(col));
      pg.fillStyle = col; pg.beginPath(); pg.arc(cx, cy, hov ? 27 : 24, 0, TAU); pg.fill();
      pg.strokeStyle = col === cur ? '#ff3d8f' : 'rgba(0,0,0,.12)'; pg.lineWidth = col === cur ? 6 : 2; pg.beginPath(); pg.arc(cx, cy, col === cur ? 30 : 24, 0, TAU); pg.stroke();
    });
    return y0 + 40 + Math.ceil(list.length / 10) * 66;
  };
  if (cat.items) {
    cat.items.forEach(([id, name], i) => {
      const bx = X0 + (i % 3) * 230, by = y + Math.floor(i / 3) * 82;
      const sel = cat.multi ? look.acc.includes(id) : look[cat.id] === id;
      const hov = btn(bx, by, 218, 70, 'it:' + id, () => {
        if (cat.multi) look.acc = sel ? look.acc.filter((a) => a !== id) : [...look.acc, id];
        else if (cat.id === 'pose') look.pose = id;
        else look[cat.id] = id;
        if (cat.id !== 'pose') buildOutfit();
      });
      pg.fillStyle = sel ? '#ffd1e5' : hov ? '#fff0f7' : '#faf6fb'; rr(bx, by, 218, 70, 20); pg.fill();
      pg.strokeStyle = sel ? '#ff7eb6' : '#eadcea'; pg.lineWidth = sel ? 5 : 2; rr(bx, by, 218, 70, 20); pg.stroke();
      pg.fillStyle = '#5c3a4e'; pg.font = `500 27px ${FONT}`; pg.textAlign = 'center'; pg.fillText((sel && cat.multi ? '✓ ' : '') + name, bx + 109, by + 36); pg.textAlign = 'left';
    });
    y += Math.ceil(cat.items.length / 3) * 82 + 10;
    if (cat.colors) {
      const keyC = cat.id === 'hair' ? 'hairColor' : cat.id + 'Color';
      y = swatches('Cor', cat.colors, look[keyC], (c) => { look[keyC] = c; buildOutfit(); }, y);
    }
    if (cat.id === 'pose') {
      const hov = btn(X0, y, 330, 70, 'spin', () => { spin = !spin; if (!spin) turntable.rotation.y = 0; });
      pg.fillStyle = spin ? '#ffd1e5' : hov ? '#fff0f7' : '#faf6fb'; rr(X0, y, 330, 70, 20); pg.fill();
      pg.fillStyle = '#5c3a4e'; pg.font = `500 27px ${FONT}`; pg.fillText(spin ? '⏸  Parar de girar' : '🔄  Girar no palco', X0 + 24, y + 36);
    }
  } else {
    y = swatches('Tom de pele', SKINS, look.skin, (c) => { look.skin = c; buildOutfit(); }, y);
    y = swatches('Cor dos olhos', EYES, look.eyes, (c) => { look.eyes = c; refreshFace(); }, y + 10);
  }
  // rodapé
  const foot = [['📸 Foto', 'foto', () => { wantPhoto = true; }], [mirrorMode ? '🎭 Palco' : '🪞 Espelho', 'mirror', () => setMirror(!mirrorMode)],
    ['🎲 Sortear', 'rand', randomLook], ['↺ Resetar', 'reset', () => { look = Object.assign({}, DEFAULT_LOOK); buildOutfit(); }]];
  foot.forEach(([label, id, fn], i) => {
    const bx = X0 + i * 174, by = PH - 100, hov = btn(bx, by, 164, 72, id, fn);
    pg.fillStyle = i === 0 ? (hov ? '#ff5aa3' : '#ff7eb6') : i === 1 ? (hov ? '#9a7ee6' : '#b59cf0') : hov ? '#e8dcff' : '#f1eaff'; rr(bx, by, 164, 72, 24); pg.fill();
    pg.fillStyle = i < 2 ? '#ffffff' : '#5a4a7a'; pg.font = `500 26px ${FONT}`; pg.textAlign = 'center'; pg.fillText(label, bx + 82, by + 37); pg.textAlign = 'left';
  });
  panelTex.needsUpdate = true;
  saveLook();
}
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function randomLook() {
  for (const c of CATS) if (c.items && c.id !== 'pose' && !c.multi) look[c.id] = pick(c.items)[0];
  look.hairColor = pick(HAIR_COLORS); for (const k of ['top', 'bottom', 'socks', 'shoes', 'acc']) look[k + 'Color'] = pick(PALETTE);
  look.acc = CATS.find((c) => c.id === 'acc').items.filter(() => Math.random() < 0.3).map((i) => i[0]);
  look.eyes = pick(EYES);
  buildOutfit();
}
function clickPanel(uv, who) {
  const x = uv.x * PW, y = (1 - uv.y) * PH;
  const b = buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  if (b) { b.onClick(); sfx.click(); drawPanel(); return true; }
  return false;
}
function setHover(i, uv) {
  let id = null;
  if (uv) { const x = uv.x * PW, y = (1 - uv.y) * PH; id = buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)?.id || null; }
  if (hover[i] !== id) { hover[i] = id; drawPanel(); if (id && i < 2) pulse(ctrls[i], 0.15, 15); }
}

// ---------------------------------------------------------------------------
// Fotos: renderiza o personagem e pendura o quadro na parede (as 3 últimas)
// ---------------------------------------------------------------------------
let wantPhoto = false;
const photoCam = new THREE.PerspectiveCamera(30, 0.8, 0.1, 20);
const frames = [];
for (let i = 0; i < 3; i++) {
  const g = new THREE.Group(); g.position.set(ROOM.w / 2 - 0.02, 1.55, -0.6 - i * 0.62); g.rotation.y = -Math.PI / 2; roomRoot.add(g);
  mesh(new THREE.BoxGeometry(0.46, 0.56, 0.03), std('#ffffff', { roughness: 0.4 }), [0, 0, 0], g);
  const rt = new THREE.WebGLRenderTarget(400, 500, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.5), new THREE.MeshBasicMaterial({ color: '#fbe7f1' }));
  pic.position.z = 0.017; pic.name = 'pic' + i; g.add(pic);
  frames.push({ rt, pic });
}
let nextFrame = 0, flash = 0;
function takePhoto() {
  const f = frames[nextFrame % 3]; nextFrame++;
  if (mirrorMode) {   // selfie no espelho: a câmera fica nos seus olhos olhando o reflexo
    A.head.getWorldPosition(photoCam.position); photoCam.fov = 44;
    photoCam.lookAt(photoCam.position.x * 0.5, photoCam.position.y * 0.72, MIRROR_Z);
  } else { photoCam.fov = 30; photoCam.position.set(STAGE.x + 0.15, 1.15, STAGE.z + 1.9); photoCam.lookAt(STAGE.x, 0.95, STAGE.z); }
  photoCam.updateProjectionMatrix();
  const xrOn = renderer.xr.enabled; renderer.xr.enabled = false;
  panel.visible = false;
  renderer.setRenderTarget(f.rt); renderer.render(scene, photoCam); renderer.setRenderTarget(null);
  panel.visible = true; renderer.xr.enabled = xrOn;
  f.pic.material.dispose(); f.pic.material = new THREE.MeshBasicMaterial({ map: f.rt.texture, toneMapped: false });
  const twinPic = mirrorRoot?.getObjectByName(f.pic.name); if (twinPic) twinPic.material = f.pic.material;
  flash = 1; sfx.photo();
  if (!renderer.xr.isPresenting) photoDownload(f.rt);
}
function photoDownload(rt) {
  const w = rt.width, h = rt.height, buf = new Uint8Array(w * h * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) img.data.set(buf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  g.putImageData(img, 0, 0);
  const a = document.getElementById('lastPhoto'); if (a) { a.href = c.toDataURL('image/png'); a.style.display = 'block'; }
}
const flashMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthTest: false }));
flashMesh.position.z = -0.3; flashMesh.renderOrder = 99; camera.add(flashMesh);

// ---------------------------------------------------------------------------
// Som
// ---------------------------------------------------------------------------
let actx = null;
export function initAudio() { if (!actx) try { actx = new AudioContext(); } catch (e) { /* sem som */ } }
function tone(f, t0, dur, vol, type = 'sine', f2 = 0) {
  if (!actx) return;
  const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + t0;
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur);
}
const sfx = { click: () => { tone(880, 0, 0.06, 0.12, 'sine', 1320); }, photo: () => { tone(2000, 0, 0.04, 0.15, 'square'); tone(600, 0.05, 0.12, 0.1, 'triangle', 300); } };

// ---------------------------------------------------------------------------
// Controles: VR (laser + gatilho) e PC (mouse)
// ---------------------------------------------------------------------------
const ray = new THREE.Raycaster();
const ctrls = [0, 1].map((i) => {
  const c = renderer.xr.getController(i); rig.add(c);
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 1, 6), new THREE.MeshBasicMaterial({ color: '#ff7eb6', transparent: true, opacity: 0.7 }));
  line.geometry.translate(0, -0.5, 0); line.rotation.x = Math.PI / 2; c.add(line);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff3d8f' })); scene.add(dot); dot.visible = false;
  const grip = renderer.xr.getControllerGrip(i); rig.add(grip);
  const handM = mesh(new THREE.SphereGeometry(0.04, 16, 12), std(look.skin, { roughness: 0.6 }), [0, 0, 0.02], grip, null, [0.8, 0.55, 1.1]);
  const st = { c, line, dot, grip, handM, gp: null, uv: null };
  grip.addEventListener('connected', (e) => { st.gp = e.data.gamepad; st.hand = e.data.handedness; });
  grip.addEventListener('disconnected', () => { st.hand = null; });
  c.addEventListener('select', () => { if (st.uv) clickPanel(st.uv, i); });
  return st;
});
function pulse(st, v, ms) { try { st?.gp?.hapticActuators?.[0]?.pulse(v, ms); } catch (e) { /* ignora */ } }
const tmpM = new THREE.Matrix4();
function updateVRPointers() {
  for (const [i, st] of ctrls.entries()) {
    tmpM.identity().extractRotation(st.c.matrixWorld);
    ray.ray.origin.setFromMatrixPosition(st.c.matrixWorld); ray.ray.direction.set(0, 0, -1).applyMatrix4(tmpM);
    const hit = ray.intersectObject(panel)[0];
    st.uv = hit ? hit.uv : null;
    st.line.scale.y = hit ? hit.distance : 0.6; st.line.material.opacity = hit ? 0.9 : 0.25;
    st.dot.visible = !!hit; if (hit) st.dot.position.copy(hit.point);
    setHover(i, st.uv);
    // analógico gira o palco
    const ax = st.gp?.axes?.[2] ?? 0;
    if (Math.abs(ax) > 0.25 && !mirrorMode) turntable.rotation.y += ax * 0.04;
    st.handM.material.color.set(look.skin);
  }
}
// mouse
const mouse = new THREE.Vector2(), orbit = { yaw: 0, pitch: 0.12, dist: 2.3, drag: false, moved: 0, active: false };
const ORBIT_T = new V3(STAGE.x - 0.25, 1.05, STAGE.z + 0.25);
function mouseUV(e) {
  mouse.set(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1);
  ray.setFromCamera(mouse, camera);
  return ray.intersectObject(panel)[0]?.uv || null;
}
renderer.domElement.addEventListener('pointerdown', (e) => { if (!orbit.active) return; orbit.drag = true; orbit.moved = 0; renderer.domElement.setPointerCapture(e.pointerId); });
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!orbit.active) return;
  if (orbit.drag) { orbit.moved += Math.abs(e.movementX) + Math.abs(e.movementY); if (orbit.moved > 6) { orbit.yaw -= e.movementX * 0.006; orbit.pitch = Math.max(-0.3, Math.min(0.8, orbit.pitch + e.movementY * 0.004)); if (mirrorMode) { orbit.yaw = Math.max(-1.2, Math.min(1.2, orbit.yaw)); orbit.pitch = Math.max(-0.6, Math.min(0.5, orbit.pitch)); } } }
  setHover(2, mouseUV(e));
});
renderer.domElement.addEventListener('pointerup', (e) => { if (!orbit.active) return; orbit.drag = false; if (orbit.moved <= 6) { const uv = mouseUV(e); if (uv) clickPanel(uv, 2); } });
renderer.domElement.addEventListener('wheel', (e) => { if (orbit.active && !mirrorMode) orbit.dist = Math.max(1.2, Math.min(3.2, orbit.dist + e.deltaY * 0.002)); }, { passive: true });
function updateOrbit() {
  if (mirrorMode) return;
  camera.rotation.order = 'XYZ';
  const y = orbit.yaw, p = orbit.pitch;
  camera.position.set(ORBIT_T.x + Math.sin(y) * Math.cos(p) * orbit.dist, ORBIT_T.y + Math.sin(p) * orbit.dist, ORBIT_T.z + Math.cos(y) * Math.cos(p) * orbit.dist);
  camera.lookAt(ORBIT_T);
}

// ---------------------------------------------------------------------------
// Modo espelho: você vira o personagem. A cabeça segue o óculos, os braços seguem
// os controles (IK de dois ossos) e o espelho da parede mostra seu reflexo.
// ---------------------------------------------------------------------------
const SPOT = new V3(0, 0, MIRROR_Z - 1.35);
const PANEL_STAGE = { p: panel.position.clone(), ry: panel.rotation.y };
let mirrorMode = false, bodyYaw = 0, standH = 1.5;
function setMirror(on) {
  mirrorMode = on;
  spin = 0; turntable.rotation.y = 0;
  if (on) { scene.add(A.char); A.char.position.copy(SPOT); A.char.rotation.set(0, 0, 0); bodyYaw = 0; orbit.yaw = 0.38; orbit.pitch = -0.08; }
  else { turntable.add(A.char); A.char.position.set(0, 0, 0); A.char.rotation.set(0, 0, 0); A.char.scale.setScalar(1); A.head.rotation.set(0, 0, 0); orbit.yaw = 0; orbit.pitch = 0.12; }
  A.head.visible = !on;
  for (const c of ctrls) c.handM.visible = !on;
  if (on) { panel.position.set(SPOT.x + 0.95, 1.32, SPOT.z + 0.72); panel.lookAt(SPOT.x, 1.32, SPOT.z); }
  else { panel.position.copy(PANEL_STAGE.p); panel.rotation.set(0, PANEL_STAGE.ry, 0); }
  if (renderer.xr.isPresenting) placePlayer();
  drawPanel();
}
function placePlayer() {
  rig.rotation.set(0, mirrorMode ? Math.PI : 0, 0); rig.position.set(0, 0, 0); rig.updateMatrixWorld(true);
  const h = camera.getWorldPosition(new V3()), target = mirrorMode ? SPOT : new V3(0, 0, 0);
  rig.position.x += target.x - h.x; rig.position.z += target.z - h.z;
}
const hp = new V3(), hq = new THREE.Quaternion(), tq = new THREE.Quaternion(), fwd = new V3(), tgt = new V3();
const qPi = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.PI);
const DOWN = new V3(0, -1, 0);
const _S = new V3(), _E = new V3(), _d = new V3(), _pole = new V3(), _side = new V3(), _back = new V3(), _l = new V3();
function ik(arm, T, sc) {
  const a = 0.26 * sc, b = 0.245 * sc;
  arm.sh.getWorldPosition(_S);
  _d.copy(T).sub(_S); const dist = Math.min(Math.max(_d.length(), 0.02), (a + b) * 0.995); _d.normalize();
  A.body.getWorldQuaternion(tq);
  _side.set(arm.s, 0, 0).applyQuaternion(tq); _back.set(0, 0, -1).applyQuaternion(tq);
  _pole.set(0, -1, 0).addScaledVector(_side, 0.7).addScaledVector(_back, 0.4);
  _pole.addScaledVector(_d, -_pole.dot(_d)).normalize();
  const cosA = Math.min(1, Math.max(-1, (a * a + dist * dist - b * b) / (2 * a * dist))), sinA = Math.sqrt(1 - cosA * cosA);
  _E.copy(_S).addScaledVector(_d, a * cosA).addScaledVector(_pole, a * sinA);
  _l.copy(_E).sub(_S).applyQuaternion(tq.invert()).normalize();
  arm.sh.quaternion.setFromUnitVectors(DOWN, _l);
  arm.sh.updateMatrixWorld(true);
  _l.copy(T); arm.sh.worldToLocal(_l); _l.sub(arm.el.position).normalize();
  arm.el.quaternion.setFromUnitVectors(DOWN, _l);
}
function driveVR(dt) {
  camera.getWorldPosition(hp); camera.getWorldQuaternion(hq);
  fwd.set(0, 0, -1).applyQuaternion(hq);
  const yaw = Math.atan2(fwd.x, fwd.z);
  let d = Math.atan2(Math.sin(yaw - bodyYaw), Math.cos(yaw - bodyYaw));
  if (Math.abs(d) > 0.6) { bodyYaw += d - Math.sign(d) * 0.6; d = Math.sign(d) * 0.6; }
  bodyYaw += d * Math.min(1, dt * 1.2);
  if (hp.y > standH) standH = hp.y; else standH = Math.max(1.0, standH - dt * 0.004);
  const sc = THREE.MathUtils.clamp(standH / 1.52, 0.6, 1.35);
  A.char.scale.setScalar(sc);
  A.char.rotation.set(0, bodyYaw, 0);
  A.char.position.set(hp.x - Math.sin(bodyYaw) * 0.07 * sc, hp.y - 1.5 * sc, hp.z - Math.cos(bodyYaw) * 0.07 * sc);
  A.char.updateMatrixWorld(true);
  A.body.getWorldQuaternion(tq).invert();
  A.head.quaternion.copy(tq).multiply(hq).multiply(qPi);
  for (const st of ctrls) {
    if (!st.hand || st.hand === 'none') continue;
    st.grip.getWorldPosition(tgt);
    ik(A.arms[st.hand === 'right' ? 0 : 1], tgt, sc);
  }
}
function drivePC() {
  A.char.scale.setScalar(1); A.char.position.copy(SPOT); A.char.rotation.set(0, orbit.yaw * 0.6, 0);
  A.head.rotation.set(-orbit.pitch, orbit.yaw * 0.4, 0);
  A.char.updateMatrixWorld(true);
  A.head.localToWorld(camera.position.set(0, 0.015, 0.07));
  camera.rotation.order = 'YXZ'; camera.rotation.set(orbit.pitch, Math.PI + orbit.yaw, 0);
}
function updateCharacters(t, dt) {
  const vrDriven = mirrorMode && renderer.xr.isPresenting;
  A.animate(t, dt, vrDriven);
  if (spin && !mirrorMode) turntable.rotation.y += dt * 0.8;
  if (mirrorMode) { if (renderer.xr.isPresenting) driveVR(dt); else if (orbit.active) drivePC(); }
  // o reflexo copia o personagem (o pai dele tem escala z = -1, então vira imagem de espelho)
  A.char.updateMatrixWorld(true);
  twin.char.matrix.copy(A.char.matrixWorld); twin.char.matrixWorldNeedsUpdate = true;
  twin.body.position.copy(A.body.position); twin.body.scale.copy(A.body.scale);
  twin.head.quaternion.copy(A.head.quaternion);
  for (let i = 0; i < 2; i++) { twin.arms[i].sh.quaternion.copy(A.arms[i].sh.quaternion); twin.arms[i].el.quaternion.copy(A.arms[i].el.quaternion); }
  if (twin.face !== A.face) twin.setFace(A.face);
}

// o quarto refletido: uma cópia espelhada atrás da parede, vista pelo buraco do espelho
mirrorRoot = roomRoot.clone();
{
  const drop = [];
  mirrorRoot.traverse((o) => { if (o.userData.noMirror) drop.push(o); });
  for (const o of drop) o.removeFromParent();
  mirrorRoot.getObjectByName('turntable').clear();
}
mirrorRoot.position.z = 2 * MIRROR_Z; mirrorRoot.scale.z = -1;
scene.add(mirrorRoot);
twin = makeCharacter(mirrorRoot); twin.char.matrixAutoUpdate = false;

// ---------------------------------------------------------------------------
// Laço
// ---------------------------------------------------------------------------
const clock = new THREE.Timer();
renderer.setAnimationLoop(() => {
  clock.update(); const dt = Math.min(clock.getDelta(), 0.05), t = clock.getElapsed();
  updateCharacters(t, dt);
  if (renderer.xr.isPresenting) updateVRPointers(); else updateOrbit();
  if (wantPhoto) { wantPhoto = false; takePhoto(); }
  flash = Math.max(0, flash - dt * 3); flashMesh.material.opacity = flash * 0.8; flashMesh.visible = flash > 0;
  renderer.render(scene, camera);
});

buildOutfit(); drawPanel();
if (document.fonts) document.fonts.ready.then(() => drawPanel());

// ---------------------------------------------------------------------------
// Entrada pelo menu HTML
// ---------------------------------------------------------------------------
export function playPC(mirror = false) { orbit.active = true; if (mirror !== mirrorMode) setMirror(mirror); }
export async function playVR(session) {
  await renderer.xr.setSession(session);
  orbit.active = false;
  camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0); camera.rotation.order = 'XYZ';
  rig.position.set(0, 0, 0);
  if (!mirrorMode) setMirror(true);      // no VR você começa sendo o personagem
  setTimeout(placePlayer, 400);
}
export const onSessionEnd = () => { rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); if (mirrorMode) setMirror(false); };
window.__c = { A, twin, setMirror, ik, ORBIT_T, panel, look, buildOutfit, drawPanel, clickPanel, setTab: (t) => { tab = t; drawPanel(); }, setLook: (o) => { Object.assign(look, o); buildOutfit(); drawPanel(); }, orbit, camera, takePhoto: () => { wantPhoto = true; }, turntable, renderer, buttons: () => buttons };
updateOrbit();
