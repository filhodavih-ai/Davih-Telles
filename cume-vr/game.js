// Cume VR – escalada em VR em montanhas reais (WebXR + three.js)
// Relevo real: AWS Terrain Tiles (formato Terrarium). Satélite: Sentinel-2 cloudless (EOX).
import * as THREE from 'three';
import { Sky } from './lib/Sky.js';

// ---------------------------------------------------------------------------
// Montanhas (coordenadas reais; o jogo procura o ponto mais alto perto delas)
// ---------------------------------------------------------------------------
const LOCATIONS = [
  { id: 'pao-de-acucar', name: 'Pão de Açúcar', region: 'Rio de Janeiro, Brasil', lat: -22.9486, lon: -43.1572, zoom: 15, search: 250, route: 32, snow: 1e9, tree: 1e9, sea: true, granite: true,
    desc: 'Domo de granito de 396 m sobre a Baía de Guanabara.' },
  { id: 'pedra-da-gavea', name: 'Pedra da Gávea', region: 'Rio de Janeiro, Brasil', lat: -22.9975, lon: -43.2847, zoom: 15, search: 350, route: 36, snow: 1e9, tree: 1e9, sea: true, granite: true,
    desc: 'Um dos maiores monólitos à beira-mar do mundo, 844 m.' },
  { id: 'half-dome', name: 'Half Dome', region: 'Yosemite, EUA', lat: 37.7459, lon: -119.5332, zoom: 15, search: 300, route: 40, snow: 3200, tree: 2600, granite: true,
    desc: 'A famosa meia-cúpula de granito, 2.694 m.' },
  { id: 'el-capitan', name: 'El Capitan', region: 'Yosemite, EUA', lat: 37.7342, lon: -119.6377, zoom: 15, search: 300, routeSearch: 700, below: 80, route: 40, snow: 3200, tree: 2600, granite: true,
    desc: 'O paredão mais famoso da escalada, 2.307 m.' },
  { id: 'tre-cime', name: 'Tre Cime di Lavaredo', region: 'Dolomitas, Itália', lat: 46.6186, lon: 12.3047, zoom: 15, search: 250, route: 38, snow: 2850, tree: 2000,
    desc: 'Três torres de dolomita, Cima Grande com 2.999 m.' },
  { id: 'matterhorn', name: 'Matterhorn', region: 'Alpes, Suíça / Itália', lat: 45.9763, lon: 7.6586, zoom: 14, search: 300, route: 40, snow: 3000, tree: 2100,
    desc: 'A pirâmide dos Alpes, 4.478 m.' },
  { id: 'fitz-roy', name: 'Monte Fitz Roy', region: 'Patagônia, Argentina', lat: -49.2714, lon: -73.0431, zoom: 14, search: 500, route: 40, snow: 1900, tree: 1000,
    desc: 'Agulha de granito da Patagônia, 3.405 m.' },
  { id: 'everest', name: 'Monte Everest', region: 'Himalaia, Nepal / China', lat: 27.9881, lon: 86.9250, zoom: 13, search: 700, route: 42, snow: 5300, tree: 4000,
    desc: 'O teto do mundo, 8.849 m.' },
];

const DIFFS = {
  facil:   { name: 'Fácil',   spacing: [0.40, 0.58], drain: 0.020, grab: 0.17, crumble: 0.04, wet: 0.04, ck: 9 },
  normal:  { name: 'Normal',  spacing: [0.50, 0.74], drain: 0.038, grab: 0.14, crumble: 0.10, wet: 0.10, ck: 12 },
  dificil: { name: 'Difícil', spacing: [0.62, 0.90], drain: 0.058, grab: 0.12, crumble: 0.18, wet: 0.16, ck: 16 },
};

const settings = Object.assign({ loc: 'pao-de-acucar', diff: 'normal', free: false, snap: true, vignette: true, tool: 'piolet' },
  JSON.parse(localStorage.getItem('cume_settings') || '{}'));
const saveSettings = () => localStorage.setItem('cume_settings', JSON.stringify(settings));

const TERRAIN_URL = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
const SAT_LAYERS = ['s2cloudless-2023_3857', 's2cloudless-2021_3857', 's2cloudless-2020_3857'];
const SAT_URL = (z, x, y, k = 0) => `https://tiles.maps.eox.at/wmts/1.0.0/${SAT_LAYERS[k]}/default/g/${z}/${y}/${x}.jpg`;

const MAX_WALK = 42;      // graus: acima disso o jogador escorrega
const D2R = Math.PI / 180;
const isDesktopForced = new URLSearchParams(location.search).has('pc');
const noRender = new URLSearchParams(location.search).has('norender');
let simPaused = false;

// ---------------------------------------------------------------------------
// Ruído e aleatório
// ---------------------------------------------------------------------------
function hash2(ix, iy) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, period = 0) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  let x0 = ix, x1 = ix + 1, y0 = iy, y1 = iy + 1;
  if (period) { x0 = ((x0 % period) + period) % period; x1 = ((x1 % period) + period) % period; y0 = ((y0 % period) + period) % period; y1 = ((y1 % period) + period) % period; }
  const a = hash2(x0, y0), b = hash2(x1, y0), c = hash2(x0, y1), d = hash2(x1, y1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x, y, oct = 4, period = 0) {
  let a = 0.5, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f, period ? period * f : 0); n += a; a *= 0.5; f *= 2; }
  return s / n;
}
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const fmtTime = (t) => { const m = Math.floor(t / 60), s = Math.floor(t % 60); return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; };

// ---------------------------------------------------------------------------
// Renderizador, cena, câmera
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.62;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xb4c6da, 0.00005);
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.06, 60000);
const rig = new THREE.Group();
rig.add(camera);
camera.position.set(0, 1.65, 0);
scene.add(rig);

const hemi = new THREE.HemisphereLight(0xd6e6ff, 0x6b5a48, 1.5);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 3.4);
scene.add(sun);
scene.add(sun.target);

const lightU = {
  sunDir: { value: new THREE.Vector3(0.4, 0.6, 0.3).normalize() },
  sunColor: { value: new THREE.Color(1.0, 0.93, 0.82).multiplyScalar(2.9) },
  skyColor: { value: new THREE.Color(0.55, 0.68, 0.9).multiplyScalar(0.95) },
  groundColor: { value: new THREE.Color(0.38, 0.32, 0.26).multiplyScalar(0.7) },
  fogColor: { value: new THREE.Color(0xb4c6da) },
  fogDensity: { value: 0.00005 },
};

const sky = new Sky();
sky.scale.setScalar(45000);
const skyU = sky.material.uniforms;
skyU.turbidity.value = 3.5; skyU.rayleigh.value = 1.2; skyU.mieCoefficient.value = 0.004; skyU.mieDirectionalG.value = 0.8;
skyU.cloudCoverage.value = 0.32; skyU.cloudDensity.value = 0.45; skyU.cloudElevation.value = 0.55;
scene.add(sky);
const sunDir = new THREE.Vector3(0.4, 0.6, 0.3).normalize();
function setSun(dir) {
  sunDir.copy(dir).normalize();
  skyU.sunPosition.value.copy(sunDir);
  lightU.sunDir.value.copy(sunDir);
  sun.position.copy(sunDir).multiplyScalar(1000);
  sun.target.position.set(0, 0, 0);
}
setSun(sunDir);

// Tela preta para transições
const fadeMesh = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
fadeMesh.renderOrder = 1000;
camera.add(fadeMesh);
const fade = { a: 0, target: 0, cb: null };
function fadeOutIn(cb) { fade.target = 1; fade.cb = cb; }

// Túnel de conforto
const vignette = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  uniforms: { strength: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform float strength; varying vec2 vUv; void main(){ float r=length(vUv-.5)*2.; float a=smoothstep(.45,.9,r)*strength; gl_FragColor=vec4(0.,0.,0.,a); }',
}));
vignette.position.set(0, 0, -0.12);
vignette.renderOrder = 999;
camera.add(vignette);

// ---------------------------------------------------------------------------
// Áudio sintetizado (vento, agarrar, desmoronar...)
// ---------------------------------------------------------------------------
const audio = { ctx: null, noise: null, windGain: null, windFilter: null };
function initAudio() {
  if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const ctx = new AC();
  audio.ctx = ctx;
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  audio.noise = buf;
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.5;
  const g = ctx.createGain(); g.gain.value = 0.0;
  src.connect(f); f.connect(g); g.connect(ctx.destination); src.start();
  audio.windGain = g; audio.windFilter = f;
}
function noiseBurst(dur, type, freq, vol, q = 0.7) {
  const ctx = audio.ctx; if (!ctx) return;
  const t = ctx.currentTime;
  const s = ctx.createBufferSource(); s.buffer = audio.noise;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(ctx.destination);
  s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
function tone(freq, start, dur, vol, type = 'sine', toFreq = 0) {
  const ctx = audio.ctx; if (!ctx) return;
  const t = ctx.currentTime + start;
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (toFreq) o.frequency.exponentialRampToValueAtTime(toFreq, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur + 0.05);
}
function sfx(name) {
  if (!audio.ctx) return;
  switch (name) {
    case 'grab': noiseBurst(0.07, 'highpass', 1800, 0.35); break;
    case 'release': noiseBurst(0.05, 'bandpass', 900, 0.12); break;
    case 'chalk': noiseBurst(0.3, 'bandpass', 3500, 0.18, 0.4); break;
    case 'crumble': noiseBurst(0.7, 'lowpass', 500, 0.7); noiseBurst(0.25, 'bandpass', 1500, 0.3); break;
    case 'slip': tone(520, 0, 0.3, 0.25, 'triangle', 160); break;
    case 'checkpoint': tone(660, 0, 0.18, 0.25); tone(990, 0.12, 0.3, 0.25); break;
    case 'crystal': tone(1046, 0, 0.12, 0.2); tone(1318, 0.08, 0.12, 0.2); tone(1568, 0.16, 0.3, 0.2); break;
    case 'win': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, i * 0.14, 0.6, 0.22, 'triangle')); break;
    case 'land': noiseBurst(0.18, 'lowpass', 220, 0.6); break;
    case 'fall': noiseBurst(0.9, 'bandpass', 700, 0.35, 0.3); break;
    case 'click': tone(880, 0, 0.06, 0.15, 'square'); break;
    case 'jump': noiseBurst(0.1, 'bandpass', 600, 0.2); break;
    case 'thunk': noiseBurst(0.09, 'lowpass', 380, 0.9); noiseBurst(0.05, 'bandpass', 2600, 0.35); tone(150, 0, 0.12, 0.3, 'triangle', 70); break;
    case 'tink': tone(2400, 0, 0.09, 0.12, 'triangle', 1900); noiseBurst(0.03, 'highpass', 4000, 0.15); break;
    case 'ice': noiseBurst(0.12, 'bandpass', 1400, 0.5, 1.2); noiseBurst(0.08, 'lowpass', 300, 0.6); break;
  }
}

// ---------------------------------------------------------------------------
// Texturas procedurais
// ---------------------------------------------------------------------------
function makeRockDetailTexture() {
  const S = 256;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = fbm(x / 32, y / 32, 5, 8);
    const r = 1 - Math.abs(vnoise(x / 18 + 3.1, y / 9 + 7.7, 0) * 2 - 1);
    const strata = 0.5 + 0.5 * Math.sin((y / S) * Math.PI * 2 * 6 + n * 5);
    let v = 0.3 + n * 0.62 + strata * 0.06;
    if (r > 0.97) v *= 0.8;
    v = clamp(v, 0, 1) * 255;
    const i = (y * S + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
const rockDetail = makeRockDetailTexture();

function makeTerrainMaterial(map, detailStrength) {
  const m = new THREE.MeshLambertMaterial({ map });
  m.userData.detailStrength = { value: detailStrength };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.detailMap = { value: rockDetail };
    sh.uniforms.detailStrength = m.userData.detailStrength;
    sh.vertexShader = 'attribute vec2 duv;\nvarying vec2 vDuv;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vDuv = duv;');
    sh.fragmentShader = 'uniform sampler2D detailMap;\nuniform float detailStrength;\nvarying vec2 vDuv;\n' + sh.fragmentShader.replace('#include <map_fragment>',
      `#include <map_fragment>
       float dtl = texture2D(detailMap, vDuv).r;
       float dtl2 = texture2D(detailMap, vDuv * 0.21 + 0.37).r;
       diffuseColor.rgb *= mix(1.0, (0.42 + dtl * 0.95) * (0.72 + dtl2 * 0.56), detailStrength);`);
  };
  return m;
}

// ---------------------------------------------------------------------------
// Texturas reais (Poly Haven, CC0) e modelo de pedra
// ---------------------------------------------------------------------------
const texLoader = new THREE.TextureLoader();
function loadTex(url, srgb) {
  return new Promise((res) => texLoader.load(url, (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    res(t);
  }, undefined, () => res(null)));
}
const assets = {};
const assetsReady = (async () => {
  const [rock, rockN, snow, snowN, grass, grassN] = await Promise.all([
    loadTex('assets/tex/rock_face_03_diff.jpg', true), loadTex('assets/tex/rock_face_03_nor_gl.jpg', false),
    loadTex('assets/tex/snow_02_diff.jpg', true), loadTex('assets/tex/snow_02_nor_gl.jpg', false),
    loadTex('assets/tex/grass_path_2_diff.jpg', true), loadTex('assets/tex/grass_path_2_nor_gl.jpg', false),
  ]);
  Object.assign(assets, { rock, rockN, snow, snowN, grass, grassN });
  try {
    // pedra real escaneada (Poly Haven), simplificada para 600 triângulos para rodar leve no Quest
    const [js, rMap, rNor] = await Promise.all([
      fetch('assets/rock_09/rock_09_low.json').then(r => r.json()),
      loadTex('assets/rock_09/textures/rock_09_diff_1k.jpg', true), loadTex('assets/rock_09/textures/rock_09_nor_gl_1k.jpg', false),
    ]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(js.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(js.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(js.T, 2));
    g.setIndex(js.I);
    g.computeBoundingBox();
    const bb = g.boundingBox, c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
    g.translate(-c.x, -c.y, -c.z);
    const m = 1 / Math.max(sz.x, sz.y, sz.z);
    g.scale(m, m, m);                       // cabe num cubo de 1 m
    if (rMap && rNor) {
      rMap.flipY = false; rNor.flipY = false;   // UVs no padrão glTF
      assets.rockGeo = g; assets.rockMap = rMap; assets.rockMapN = rNor;
    }
  } catch (e) { console.warn('modelo de pedra não carregou', e); }
  // fallback se algo falhar
  const blank = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); blank.needsUpdate = true;
  for (const k of ['rockN', 'snowN', 'grassN']) if (!assets[k]) assets[k] = blank;
  for (const k of ['rock', 'snow', 'grass']) if (!assets[k]) assets[k] = rockDetail;
})();


const TERRAIN_VS = `
  varying vec2 vUv; varying vec3 vWorld; varying vec3 vNormal;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const TERRAIN_FS = `
  uniform sampler2D macroMap, macroNormal;
  uniform float useMacroNormal, hasMacroNormal;
  uniform sampler2D rockMap, rockNor, snowMap, snowNor, grassMap, grassNor;
  uniform vec3 sunDir, sunColor, skyColor, groundColor, fogColor;
  uniform float fogDensity, refElev, snowLine, detailDist, granite;
  varying vec2 vUv; varying vec3 vWorld; varying vec3 vNormal;
  void main() {
    vec3 macro = texture2D(macroMap, vUv).rgb;
    vec3 N = normalize(vNormal);
    vec3 Nm = hasMacroNormal > 0.5 ? normalize(texture2D(macroNormal, vUv).xyz * 2.0 - 1.0) : N;
    if (useMacroNormal > 0.5) N = Nm;
    float dist = length(vWorld - cameraPosition);
    vec3 col = macro;
    vec3 Nd = N;
    float lum = dot(macro, vec3(0.299, 0.587, 0.114));
    float flatness = smoothstep(0.55, 0.86, Nm.y) * smoothstep(0.3, 0.55, N.y);
    float altSnow = smoothstep(snowLine - 80.0, snowLine + 120.0, vWorld.y + refElev);
    float snowW = clamp(max(smoothstep(0.5, 0.72, lum), altSnow) * flatness, 0.0, 1.0);
    float green = macro.g - max(macro.r, macro.b);
    float grassW = clamp(smoothstep(0.55, 0.8, Nm.y) * smoothstep(0.3, 0.55, N.y) * smoothstep(-0.01, 0.05, green) * (1.0 - snowW), 0.0, 1.0);
    float rockW = max(0.0, 1.0 - snowW - grassW);
    // camada de rocha em escala grande: mantém fissuras e estratos visíveis de longe
    {
      vec3 w0 = pow(abs(N), vec3(3.0)); w0 /= (w0.x + w0.y + w0.z);
      vec3 p0 = vWorld * 0.021;
      float fr = dot(texture2D(rockMap, p0.zy).rgb * w0.x + texture2D(rockMap, p0.xz).rgb * w0.y + texture2D(rockMap, p0.xy).rgb * w0.z, vec3(0.333));
      vec3 p1 = vWorld * 0.0047;
      float fr2 = dot(texture2D(rockMap, p1.zy).rgb * w0.x + texture2D(rockMap, p1.xz).rgb * w0.y + texture2D(rockMap, p1.xy).rgb * w0.z, vec3(0.333));
      float k = rockW * (1.0 - smoothstep(2500.0, 7000.0, dist));
      col *= mix(1.0, clamp(0.35 + fr * 1.45, 0.5, 1.5) * clamp(0.55 + fr2 * 1.0, 0.7, 1.3), k * 0.85);
    }
#ifndef NO_DETAIL
    float df = 1.0 - smoothstep(detailDist * 0.45, detailDist, dist);
    if (df > 0.001) {
      vec3 w = pow(abs(N), vec3(4.0)); w /= (w.x + w.y + w.z);
      vec3 p = vWorld * 0.33;
      vec3 rA = texture2D(rockMap, p.zy).rgb * w.x + texture2D(rockMap, p.xz).rgb * w.y + texture2D(rockMap, p.xy).rgb * w.z;
      vec3 tX = texture2D(rockNor, p.zy).xyz * 2.0 - 1.0;
      vec3 tY = texture2D(rockNor, p.xz).xyz * 2.0 - 1.0;
      vec3 tZ = texture2D(rockNor, p.xy).xyz * 2.0 - 1.0;
      tX = vec3(tX.xy + N.zy, abs(tX.z) * N.x);
      tY = vec3(tY.xy + N.xz, abs(tY.z) * N.y);
      tZ = vec3(tZ.xy + N.xy, abs(tZ.z) * N.z);
      vec3 rN = normalize(tX.zyx * w.x + tY.xzy * w.y + tZ.xyz * w.z);
      // tom da rocha vem do satélite, com textura real por cima
      vec3 tint = mix(vec3(1.0), clamp(macro / max(lum, 0.05), 0.4, 1.8), 0.35);
      vec3 rockC = rA * tint * (granite > 0.5 ? vec3(1.08, 1.06, 1.05) : vec3(1.0));
      vec2 q = vWorld.xz * 0.22;
      vec3 sA = texture2D(snowMap, q).rgb;
      vec3 sn = texture2D(snowNor, q).xyz * 2.0 - 1.0;
      vec3 sN = normalize(vec3(sn.x + N.x, abs(sn.z) * N.y, sn.y + N.z));
      vec2 g2 = vWorld.xz * 0.3;
      vec3 gA = texture2D(grassMap, g2).rgb * mix(vec3(1.0), clamp(macro / max(lum, 0.05), 0.4, 1.8), 0.5);
      vec3 gn = texture2D(grassNor, g2).xyz * 2.0 - 1.0;
      vec3 gN = normalize(vec3(gn.x + N.x, abs(gn.z) * N.y, gn.y + N.z));
      vec3 det = rockC * rockW + sA * 1.05 * snowW + gA * grassW;
      vec3 detN = normalize(rN * rockW + sN * snowW + gN * grassW + 1e-4);
      col = mix(col, det, df);
      Nd = normalize(mix(N, detN, df));
    }
#endif
    float ndl = max(dot(Nd, sunDir), 0.0);
    // sombra suave nas faces viradas contra o sol
    float wrap = max(dot(N, sunDir) * 0.5 + 0.5, 0.0);
    vec3 hemi = mix(groundColor, skyColor, Nd.y * 0.5 + 0.5);
    vec3 lit = col * (sunColor * ndl * smoothstep(0.0, 0.25, wrap) + hemi);
    float fogF = 1.0 - exp(-fogDensity * fogDensity * dist * dist);
    lit = mix(lit, fogColor, fogF);
    gl_FragColor = vec4(lit, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function makeTerrainShader(macroMap, macroNormal, loc, refElev, opts = {}) {
  const m = new THREE.ShaderMaterial({
    vertexShader: TERRAIN_VS, fragmentShader: TERRAIN_FS,
    defines: opts.noDetail ? { NO_DETAIL: '' } : {},
    uniforms: {
      macroMap: { value: macroMap }, macroNormal: { value: macroNormal },
      useMacroNormal: { value: macroNormal && !opts.geomNormal ? 1 : 0 }, hasMacroNormal: { value: macroNormal ? 1 : 0 },
      rockMap: { value: assets.rock }, rockNor: { value: assets.rockN },
      snowMap: { value: assets.snow }, snowNor: { value: assets.snowN },
      grassMap: { value: assets.grass }, grassNor: { value: assets.grassN },
      refElev: { value: refElev }, snowLine: { value: loc.snow }, detailDist: { value: opts.detailDist || 420 },
      granite: { value: loc.granite ? 1 : 0 },
      ...lightU,
    },
  });
  return m;
}

// mapa de normais a partir do relevo (detalhe de luz em cada pixel do terreno)
function makeNormalTexture(H, G, mpp) {
  const data = new Uint8Array(G * G * 4);
  for (let y = 0; y < G; y++) {
    const y0 = Math.max(0, y - 1), y1 = Math.min(G - 1, y + 1);
    for (let x = 0; x < G; x++) {
      const x0 = Math.max(0, x - 1), x1 = Math.min(G - 1, x + 1);
      const dx = (H[y * G + x1] - H[y * G + x0]) / ((x1 - x0) * mpp);
      const dz = (H[y1 * G + x] - H[y0 * G + x]) / ((y1 - y0) * mpp);
      let nx = -dx, ny = 1, nz = -dz;
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const i = ((G - 1 - y) * G + x) * 4;
      data[i] = (nx * 0.5 + 0.5) * 255; data[i + 1] = (ny * 0.5 + 0.5) * 255; data[i + 2] = (nz * 0.5 + 0.5) * 255; data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, G, G, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------------------
// Download do relevo real
// ---------------------------------------------------------------------------
const tileCache = new Map();
function fetchHeightTile(z, x, y) {
  const n = 2 ** z; x = ((x % n) + n) % n;
  const url = TERRAIN_URL(z, x, y);
  if (tileCache.has(url)) return tileCache.get(url);
  const p = (async () => {
    let lastErr;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await fetch(url, { mode: 'cors' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const blob = await r.blob();
        const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
        const c = document.createElement('canvas'); c.width = c.height = 256;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(bmp, 0, 0);
        const d = ctx.getImageData(0, 0, 256, 256).data;
        const out = new Float32Array(65536);
        for (let i = 0; i < 65536; i++) out[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
        return out;
      } catch (e) { lastErr = e; await new Promise(r => setTimeout(r, 400 * (attempt + 1))); }
    }
    tileCache.delete(url);
    throw lastErr;
  })();
  tileCache.set(url, p);
  return p;
}

async function loadHeightGrid(z, tx0, ty0, N, onTile, sea = false) {
  const G = N * 256;
  const H = new Float32Array(G * G);
  let ok = 0;
  const jobs = [];
  for (let ty = 0; ty < N; ty++) for (let tx = 0; tx < N; tx++) {
    jobs.push(fetchHeightTile(z, tx0 + tx, ty0 + ty).then(tile => {
      for (let y = 0; y < 256; y++) H.set(tile.subarray(y * 256, y * 256 + 256), (ty * 256 + y) * G + tx * 256);
      ok++; onTile && onTile();
    }).catch(() => {}));
  }
  await Promise.all(jobs);
  // limpa picos/buracos de dados e mar profundo
  for (let i = 0; i < H.length; i++) { if (H[i] < -3) H[i] = -3; if (sea && H[i] < 1.2) H[i] = -30; }
  for (let y = 1; y < G - 1; y++) for (let x = 1; x < G - 1; x++) {
    const i = y * G + x;
    const m = (H[i - 1] + H[i + 1] + H[i - G] + H[i + G]) * 0.25;
    if (Math.abs(H[i] - m) > 120) H[i] = m;
  }
  return { H, G, ok, total: N * N };
}

function proceduralHeights(G, mpp) {
  // usado só se não houver internet: uma montanha genérica
  const H = new Float32Array(G * G);
  const c = G / 2;
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const dx = (x - c) * mpp, dz = (y - c) * mpp;
    const r = Math.hypot(dx, dz);
    const ridge = 1 - Math.abs(fbm(x / 60, y / 60, 4) * 2 - 1);
    H[y * G + x] = 1200 + 1500 * Math.exp(-((r / 900) ** 2)) + ridge * 250 + fbm(x / 20, y / 20, 3) * 60;
  }
  return H;
}

// Colore o terreno (usado por baixo do satélite, ou sozinho se ele falhar)
function bakeTerrainCanvas(H, G, mpp, loc) {
  const c = document.createElement('canvas'); c.width = c.height = G;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(G, G);
  const d = img.data;
  const rockA = loc.granite ? [138, 134, 128] : [118, 108, 98];
  const rockB = loc.granite ? [104, 100, 96] : [86, 80, 74];
  for (let y = 0; y < G; y++) {
    const y0 = Math.max(0, y - 1), y1 = Math.min(G - 1, y + 1);
    for (let x = 0; x < G; x++) {
      const x0 = Math.max(0, x - 1), x1 = Math.min(G - 1, x + 1);
      const e = H[y * G + x];
      const gx = (H[y * G + x1] - H[y * G + x0]) / ((x1 - x0) * mpp);
      const gz = (H[y1 * G + x] - H[y0 * G + x]) / ((y1 - y0) * mpp);
      const slope = Math.atan(Math.hypot(gx, gz)) / D2R;
      const n = fbm(x * 0.045, y * 0.045, 3);
      const n2 = fbm(x * 0.12 + 5, y * 0.12, 2);
      // vegetação
      let r, g, b;
      if (e < loc.tree) { r = 52 + n * 30; g = 78 + n * 35; b = 38 + n * 15; }
      else if (e < loc.tree + 450) { const t = (e - loc.tree) / 450; r = lerp(80, 118, t) + n * 20; g = lerp(100, 110, t) + n * 20; b = lerp(55, 92, t) + n * 10; }
      else { r = 120 + n * 25; g = 114 + n * 25; b = 104 + n * 25; }
      // rocha nas encostas íngremes
      const rw = smoothstep(26, 42, slope + (n - 0.5) * 14);
      const m2 = smoothstep(0.3, 0.7, n2 * 0.4 + n * 0.6);
      const rr0 = lerp(rockB[0], rockA[0], m2), rg0 = lerp(rockB[1], rockA[1], m2), rb0 = lerp(rockB[2], rockA[2], m2);
      r = lerp(r, rr0 + (n - 0.5) * 30, rw); g = lerp(g, rg0 + (n - 0.5) * 30, rw); b = lerp(b, rb0 + (n - 0.5) * 30, rw);
      // neve
      const sw = smoothstep(loc.snow - 120, loc.snow + 150, e + (n - 0.5) * 200) * (1 - smoothstep(30, 50, slope + (n - 0.5) * 16));
      r = lerp(r, 238, sw); g = lerp(g, 243, sw); b = lerp(b, 248, sw);
      // praia / mar
      if (loc.sea && e < -10) { r = 40; g = 70; b = 80; }
      const i = (y * G + x) * 4;
      d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function overlaySatellite(canvas, tex, z, tx0, ty0, N, onDone) {
  const ctx = canvas.getContext('2d');
  let loaded = 0, failed = 0;
  for (let ty = 0; ty < N; ty++) for (let tx = 0; tx < N; tx++) {
    let k = 0;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => { ctx.drawImage(img, tx * 256, ty * 256, 256, 256); tex.needsUpdate = true; loaded++; onDone && onDone(loaded, failed); };
    img.onerror = () => {
      if (++k < SAT_LAYERS.length) { img.src = SAT_URL(z, tx0 + tx, ty0 + ty, k); return; }
      failed++; onDone && onDone(loaded, failed);
    };
    img.src = SAT_URL(z, tx0 + tx, ty0 + ty, 0);
  }
}

// ---------------------------------------------------------------------------
// Construção do mundo de uma montanha
// ---------------------------------------------------------------------------
function buildGridGeometry(cols, rows, fn, skipCell) {
  const pos = new Float32Array(cols * rows * 3);
  const uv = new Float32Array(cols * rows * 2);
  const duv = new Float32Array(cols * rows * 2);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i;
    const v = fn(i, j);
    pos[k * 3] = v[0]; pos[k * 3 + 1] = v[1]; pos[k * 3 + 2] = v[2];
    uv[k * 2] = v[3]; uv[k * 2 + 1] = v[4];
    duv[k * 2] = v[5]; duv[k * 2 + 1] = v[6];
  }
  const idx = [];
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    if (skipCell && skipCell(i, j)) continue;
    const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('duv', new THREE.BufferAttribute(duv, 2));
  g.setIndex(cols * rows > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeVertexNormals();
  return g;
}

async function buildWorld(loc, diffKey, progress) {
  const diff = DIFFS[diffKey];
  const z = loc.zoom, N = 5, TS = 256;
  const n = 2 ** z;
  const latR = loc.lat * D2R;
  const gpx = (loc.lon + 180) / 360 * n * TS;
  const gpy = (1 - Math.log(Math.tan(latR) + 1 / Math.cos(latR)) / Math.PI) / 2 * n * TS;
  const tx0 = Math.floor(gpx / TS) - 2, ty0 = Math.floor(gpy / TS) - 2;
  let mpp = 40075016.686 * Math.cos(latR) / (n * TS);

  await assetsReady;
  progress('Baixando relevo real…');
  let done = 0;
  let grid = await loadHeightGrid(z, tx0, ty0, N, () => progress(`Baixando relevo real… ${++done}/${N * N}`), loc.sea);
  let offline = false;
  if (grid.ok < 9) { offline = true; grid.H = proceduralHeights(grid.G, mpp); }
  const { H, G } = grid;

  // ponto mais alto perto da coordenada
  const lpx = gpx - tx0 * TS, lpy = gpy - ty0 * TS;
  let sx = Math.round(lpx), sy = Math.round(lpy), best = -1e9;
  const R = Math.ceil((offline ? 400 : loc.search) / mpp);
  for (let y = Math.max(0, sy - R); y < Math.min(G, sy + R); y++) for (let x = Math.max(0, sx - R); x < Math.min(G, sx + R); x++) {
    if ((x - lpx) ** 2 + (y - lpy) ** 2 > R * R) continue;
    if (H[y * G + x] > best) { best = H[y * G + x]; sx = x; sy = y; }
  }
  if (offline) { sx = G / 2; sy = G / 2; best = H[sy * G + sx]; }
  const summitElev = best;
  const refElev = summitElev - loc.route;   // y = 0 perto do começo da via

  // amostragem
  const sampleH = (px, py) => {
    px = clamp(px, 0, G - 1.001); py = clamp(py, 0, G - 1.001);
    const x0 = Math.floor(px), y0 = Math.floor(py), fx = px - x0, fy = py - y0;
    const i = y0 * G + x0;
    return lerp(lerp(H[i], H[i + 1], fx), lerp(H[i + G], H[i + G + 1], fx), fy);
  };
  const hFine = (x, z) => sampleH(sx + x / mpp, sy + z / mpp) - refElev;
  const C = 4, CG = G / C;
  const CV = new Float32Array(CG * CG);
  for (let j = 0; j < CG; j++) for (let i = 0; i < CG; i++) CV[j * CG + i] = H[(j * C) * G + i * C] - refElev;
  const hCoarse = (x, z) => {
    const ci = clamp((sx + x / mpp) / C, 0, CG - 1.001), cj = clamp((sy + z / mpp) / C, 0, CG - 1.001);
    const i0 = Math.floor(ci), j0 = Math.floor(cj), fx = ci - i0, fy = cj - j0, k = j0 * CG + i0;
    return lerp(lerp(CV[k], CV[k + 1], fx), lerp(CV[k + CG], CV[k + CG + 1], fx), fy);
  };

  // via: o trecho mais íngreme perto do cume (paredão), depois a crista até o cume
  progress('Traçando a via de escalada…');
  const hS = hFine(0, 0);
  let route = null;
  const Rm = Math.min(offline ? 300 : (loc.routeSearch || loc.search), 720);
  const cstep = Math.max(mpp * 1.5, 4);
  for (let tz = -Rm; tz <= Rm; tz += cstep) for (let tx = -Rm; tx <= Rm; tx += cstep) {
    if (tx * tx + tz * tz > Rm * Rm) continue;
    const hT = hFine(tx, tz);
    const below = hS - hT;
    if (below > (loc.below || 25)) continue;
    const penalty = below * 0.6 + Math.hypot(tx, tz) * 0.03;
    if (route && penalty >= route.score) continue;
    for (let a = 0; a < 360; a += 10) {
      const dx = Math.sin(a * D2R), dz = -Math.cos(a * D2R);
      for (let d = 3; d < 200; d += 1.5) {
        if (route && d + penalty >= route.score) break;
        if (hT - hFine(tx + dx * d, tz + dz * d) >= loc.route) { route = { d, dx, dz, tx, tz, score: d + penalty }; break; }
      }
    }
  }
  if (!route) route = { d: 120, dx: 0, dz: 1, tx: 0, tz: 0 };
  const top2 = new THREE.Vector2(route.tx, route.tz);
  const start = new THREE.Vector2(route.tx + route.dx * route.d, route.tz + route.dz * route.d);
  const pts = [start, top2];
  if (top2.length() > 3) pts.push(new THREE.Vector2(0, 0));
  const segs = [];
  let routeLen = 0;
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1], len = a.distanceTo(b);
    const dir = b.clone().sub(a).normalize();
    segs.push({ a, len, s0: routeLen, dir, side: new THREE.Vector2(-dir.y, dir.x) });
    routeLen += len;
  }
  const segAt = (s) => { for (const g of segs) if (s <= g.s0 + g.len) return g; return segs[segs.length - 1]; };
  const up2 = segs[0].dir.clone();                         // direção morro acima (horizontal)
  const side2 = segs[0].side.clone();

  // região de detalhe (patch) em volta da via, alinhada à grade grossa
  const cellM = C * mpp;
  const minX = Math.min(...pts.map(q => q.x), 0) - 45, maxX = Math.max(...pts.map(q => q.x), 0) + 45;
  const minZ = Math.min(...pts.map(q => q.y), 0) - 45, maxZ = Math.max(...pts.map(q => q.y), 0) + 45;
  const toCi = (x) => (sx + x / mpp) / C, toCj = (z) => (sy + z / mpp) / C;
  const pi0 = Math.floor(toCi(minX)), pi1 = Math.ceil(toCi(maxX));
  const pj0 = Math.floor(toCj(minZ)), pj1 = Math.ceil(toCj(maxZ));
  const px0 = (pi0 * C - sx) * mpp, px1 = (pi1 * C - sx) * mpp;
  const pz0 = (pj0 * C - sy) * mpp, pz1 = (pj1 * C - sy) * mpp;
  const blend = Math.min(12, cellM * 2);
  const patchW = (x, z) => {
    const m = Math.min(x - px0, px1 - x, z - pz0, pz1 - z);
    return m <= 0 ? 0 : smoothstep(0, blend, m);
  };
  const rockNoise = (x, z) => (fbm(x * 0.3 + 11.3, z * 0.3 - 7.1, 3) - 0.5) * 1.1 + (1 - Math.abs(vnoise(x * 0.9 + 3.3, z * 0.9) * 2 - 1)) * 0.45 + (vnoise(x * 2.2, z * 2.2 + 9) - 0.5) * 0.18;
  const groundH = (x, z) => {
    const hc = hCoarse(x, z);
    const w = patchW(x, z);
    if (w <= 0) return hc;
    return hc + (hFine(x, z) + rockNoise(x, z) - hc) * w;
  };
  const normalAt = (x, z, out = new THREE.Vector3()) => {
    const e = 0.25;
    const dx = groundH(x + e, z) - groundH(x - e, z);
    const dz = groundH(x, z + e) - groundH(x, z - e);
    return out.set(-dx, 2 * e, -dz).normalize();
  };

  const group = new THREE.Group();
  const disposables = [];

  // ---- terreno principal
  progress('Montando o terreno…');
  await new Promise(r => setTimeout(r, 0));
  const baked = bakeTerrainCanvas(H, G, mpp, loc);
  const tex = new THREE.CanvasTexture(baked);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  disposables.push(tex);
  if (!offline) overlaySatellite(baked, tex, z, tx0, ty0, N);
  const terrainGeo = buildGridGeometry(CG, CG, (i, j) => {
    const x = (i * C - sx) * mpp, zz = (j * C - sy) * mpp;
    return [x, CV[j * CG + i], zz, (i * C + 0.5) / G, 1 - (j * C + 0.5) / G, x / 7, (zz - CV[j * CG + i] * 0.6) / 7];
  }, (i, j) => i >= pi0 && i < pi1 && j >= pj0 && j < pj1);
  const macroN = makeNormalTexture(H, G, mpp); disposables.push(macroN);
  const terrainMat = makeTerrainShader(tex, macroN, loc, refElev);
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  group.add(terrain);
  disposables.push(terrainGeo, terrainMat);

  // ---- patch detalhado da parede
  const pw = px1 - px0, pd = pz1 - pz0;
  const res = Math.max(0.5, Math.max(pw, pd) / 300);
  const pc = Math.ceil(pw / res) + 1, pr = Math.ceil(pd / res) + 1;
  const patchGeo = buildGridGeometry(pc, pr, (i, j) => {
    const x = px0 + pw * i / (pc - 1), zz = pz0 + pd * j / (pr - 1);
    const y = groundH(x, zz);
    const along = x * up2.x + zz * up2.y, across = x * side2.x + zz * side2.y;
    return [x, y, zz, (sx + x / mpp + 0.5) / G, 1 - (sy + zz / mpp + 0.5) / G, across / 2.6, (y + along) / 2.6];
  });
  const patchMat = makeTerrainShader(tex, macroN, loc, refElev, { geomNormal: true });
  const patch = new THREE.Mesh(patchGeo, patchMat);
  group.add(patch);
  disposables.push(patchGeo, patchMat);

  // ---- anel distante (vista de dezenas de km)
  if (!offline && z >= 11) {
    progress('Baixando montanhas ao redor…');
    const zo = z - 3, N2 = 3;
    const gsx = tx0 * TS + sx, gsy = ty0 * TS + sy;            // cume em pixels globais (zoom z)
    const otx0 = Math.floor(gsx / 8 / TS) - 1, oty0 = Math.floor(gsy / 8 / TS) - 1;
    const g2 = await loadHeightGrid(zo, otx0, oty0, N2, null, loc.sea);
    if (g2.ok >= 4) {
      const G2 = g2.G, H2 = g2.H, step = 6, OC = Math.floor(G2 / step);
      const innerX0 = (0 - sx) * mpp + cellM * 2, innerX1 = ((CG - 1) * C - sx) * mpp - cellM * 2;
      const innerZ0 = (0 - sy) * mpp + cellM * 2, innerZ1 = ((CG - 1) * C - sy) * mpp - cellM * 2;
      const baked2 = bakeTerrainCanvas(H2, G2, mpp * 8, loc);
      const tex2 = new THREE.CanvasTexture(baked2); tex2.colorSpace = THREE.SRGBColorSpace;
      overlaySatellite(baked2, tex2, zo, otx0, oty0, N2);
      const outerGeo = buildGridGeometry(OC, OC, (i, j) => {
        const p = i * step, q = j * step;
        const x = ((otx0 * TS + p) * 8 - gsx) * mpp, zz = ((oty0 * TS + q) * 8 - gsy) * mpp;
        let y = H2[q * G2 + p] - refElev;
        if (x > innerX0 && x < innerX1 && zz > innerZ0 && zz < innerZ1) y -= 80;
        return [x, y, zz, (p + 0.5) / G2, 1 - (q + 0.5) / G2, 0, 0];
      });
      const macroN2 = makeNormalTexture(H2, G2, mpp * 8); disposables.push(macroN2);
      const outerMat = makeTerrainShader(tex2, macroN2, loc, refElev, { noDetail: true });
      group.add(new THREE.Mesh(outerGeo, outerMat));
      disposables.push(outerGeo, outerMat, tex2);
    }
  }

  // ---- mar
  if (loc.sea) {
    const wg = new THREE.PlaneGeometry(90000, 90000); wg.rotateX(-Math.PI / 2);
    const wm = new THREE.MeshPhongMaterial({ color: 0x1f5f80, specular: 0x8fb8d8, shininess: 70 });
    const water = new THREE.Mesh(wg, wm); water.position.y = -refElev + 0.6;
    group.add(water); disposables.push(wg, wm);
  }

  // ---- via: agarras, platôs, cristais
  progress('Colocando as agarras…');
  const rnd = mulberry32(Math.floor((loc.lat * 1000 + loc.lon * 7) * 1000) ^ diffKey.length * 7919);
  const surf = (x, zz) => new THREE.Vector3(x, groundH(x, zz), zz);
  const pathAt = (s) => { const g = segAt(s); return g.a.clone().addScaledVector(g.dir, clamp(s - g.s0, 0, g.len)); };
  const sideAt = (s) => segAt(s).side;
  const upAt = (s) => segAt(s).dir;
  const slopeAt = (x, zz) => Math.acos(clamp(normalAt(x, zz).y, -1, 1)) / D2R;

  // acampamento base
  const baseTop = groundH(start.x, start.y) + 0.05;
  const tanStart = Math.max(0.2, (groundH(start.x + up2.x * 2, start.y + up2.y * 2) - groundH(start.x, start.y)) / 2);
  const campEdge = clamp(0.9 / tanStart - 0.3, 0, 0.7);      // quanto o platô avança além do pé da parede
  const baseC = new THREE.Vector3(start.x - up2.x * (1.95 - campEdge), baseTop, start.y - up2.y * (1.95 - campEdge));
  const platforms = [];
  const slabMap = assets.rock.clone(); slabMap.repeat.set(3, 1); slabMap.needsUpdate = true;
  const slabNor = assets.rockN.clone(); slabNor.repeat.set(3, 1); slabNor.needsUpdate = true;
  disposables.push(slabMap, slabNor);
  const ledgeMat = new THREE.MeshLambertMaterial({ map: slabMap, normalMap: slabNor, color: loc.granite ? 0xd8d4cf : 0xc8beb2 });
  disposables.push(ledgeMat);
  const makeRockSlab = (r, h) => {
    const g = new THREE.CylinderGeometry(r, r * 0.55, h, 14, 3);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y > h / 2 - 0.001) continue;      // topo plano
      const ang = Math.atan2(p.getZ(i), p.getX(i));
      const k = 1 + (vnoise(ang * 2 + 5, y * 2) - 0.5) * 0.35;
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    disposables.push(g);
    return g;
  };
  {
    const m = new THREE.Mesh(makeRockSlab(2.0, 5), ledgeMat);
    m.position.set(baseC.x, baseTop - 2.5, baseC.z);
    group.add(m);
    platforms.push({ c: baseC.clone(), r: 1.95, top: baseTop, ledge: null, base: true });
    // barraca e mochila
    const tentG = new THREE.ConeGeometry(0.85, 1.15, 4); const tentM = new THREE.MeshLambertMaterial({ color: 0xe0662a });
    const tent = new THREE.Mesh(tentG, tentM);
    tent.position.set(baseC.x + side2.x * 1.0 - up2.x * 0.5, baseTop + 0.57, baseC.z + side2.y * 1.0 - up2.y * 0.5);
    tent.rotation.y = Math.atan2(up2.x, up2.y) + Math.PI / 4;
    group.add(tent); disposables.push(tentG, tentM);
    const bagG = new THREE.BoxGeometry(0.32, 0.5, 0.22); const bagM = new THREE.MeshLambertMaterial({ color: 0x2f6fb0 });
    const bag = new THREE.Mesh(bagG, bagM);
    bag.position.set(baseC.x - side2.x * 1.1, baseTop + 0.25, baseC.z - side2.y * 1.1);
    group.add(bag); disposables.push(bagG, bagM);
  }

  // geometria das agarras
  const holdGeos = [];
  for (let v = 0; v < 6; v++) {
    const g = new THREE.IcosahedronGeometry(1, 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), zz = p.getZ(i);
      const k = 0.78 + vnoise(x * 2.3 + v * 9, zz * 2.3 + y * 1.7) * 0.45;
      p.setXYZ(i, x * k * (0.07 + v * 0.005), Math.max(y, -0.2) * k * 0.048, zz * k * (0.055 + (v % 3) * 0.007));
    }
    g.computeVertexNormals();
    holdGeos.push(g); disposables.push(g);
  }
  const hm = (color, emissive) => assets.rockGeo
    ? new THREE.MeshLambertMaterial({ map: assets.rockMap, normalMap: assets.rockMapN, color, emissive })
    : new THREE.MeshLambertMaterial({ color, emissive });
  const holdMats = {
    normal: hm(assets.rockGeo ? new THREE.Color(1.85, 1.8, 1.72) : 0xfff2dc, 0x1c160e),          // pedra com marcas de magnésio
    crumble: hm(assets.rockGeo ? new THREE.Color(2.2, 1.15, 0.6) : 0xd8834e, 0x2a1006),
    wet: assets.rockGeo
      ? new THREE.MeshPhongMaterial({ map: assets.rockMap, normalMap: assets.rockMapN, color: new THREE.Color(1.1, 1.5, 2.0), emissive: 0x0b1a28, shininess: 120, specular: 0xffffff })
      : new THREE.MeshPhongMaterial({ color: 0x6d9ec6, emissive: 0x0b1a28, shininess: 110, specular: 0xffffff }),
  };
  if (assets.rockGeo) { holdGeos.length = 0; holdGeos.push(assets.rockGeo); }
  Object.values(holdMats).forEach(m => disposables.push(m));

  const holds = [];
  const yUp = new THREE.Vector3(0, 1, 0);
  const addHold = (p, type, s) => {
    const nrm = normalAt(p.x, p.z);
    const mesh = new THREE.Mesh(holdGeos[Math.floor(rnd() * holdGeos.length)], holdMats[type]);
    mesh.quaternion.setFromUnitVectors(yUp, nrm);
    mesh.rotateY(rnd() * Math.PI * 2);
    const pos = p.clone().addScaledVector(nrm, 0.02);
    mesh.position.copy(pos);
    const s3 = 0.9 + rnd() * 0.35;
    if (assets.rockGeo) mesh.scale.set(0.17 * s3, 0.085 * s3, 0.13 * s3); else mesh.scale.setScalar(s3);
    group.add(mesh);
    const h = { mesh, pos: pos.clone().addScaledVector(nrm, 0.035), base: pos.clone(), normal: nrm, type, s, broken: false, crumbleT: 0, respawnT: 0, gripCount: 0 };
    holds.push(h);
    return h;
  };

  // acha o ponto da parede numa altura y, deslocado 'lat' metros para o lado da via
  // (em paredes quase verticais isso é bem mais estável do que andar na horizontal)
  const solveAt = (y, lat, s0 = 0) => {
    const f = (t) => { const pa = pathAt(t), sd = sideAt(t); return groundH(pa.x + sd.x * lat, pa.y + sd.y * lat) - y; };
    let t0 = Math.max(0, s0), f0 = f(t0);
    if (f0 >= 0) { t0 = 0; f0 = f(0); if (f0 >= 0) return null; }
    for (let t1 = t0 + 0.2; t1 <= routeLen + 0.2; t1 += 0.2) {
      const f1 = f(Math.min(t1, routeLen));
      if (f1 >= 0) {
        let lo = t0, hi = Math.min(t1, routeLen);
        for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (f(m) >= 0) hi = m; else lo = m; }
        const pa = pathAt(hi), sd = sideAt(hi);
        const x = pa.x + sd.x * lat, zz = pa.y + sd.y * lat;
        return { p: new THREE.Vector3(x, groundH(x, zz), zz), s: hi };
      }
      t0 = t1;
    }
    return null;
  };
  const summitY0 = groundH(0, 0);
  let last = null, sideSign = 1, sLast = 0;
  const randSp = () => lerp(diff.spacing[0], diff.spacing[1], rnd());
  let spacing = randSp();
  const mainHolds = [];
  let lat = sideSign * (0.16 + rnd() * 0.22);
  for (let y = baseTop + 0.5; y < summitY0 - 0.6; y += 0.04) {
    const r = solveAt(y, lat, sLast - 2);
    if (!r) continue;
    if (slopeAt(r.p.x, r.p.z) < 34) { last = null; continue; }
    if (!last || r.p.distanceTo(last) >= spacing) {
      mainHolds.push(r);
      last = r.p; sLast = r.s; sideSign *= -1; spacing = randSp();
      lat = sideSign * (0.16 + rnd() * 0.22);
    }
  }
  // tipos especiais (nunca dois seguidos)
  let prevSpecial = true;
  for (let i = 0; i < mainHolds.length; i++) {
    let type = 'normal';
    const r = rnd();
    if (i > 3 && !prevSpecial) {
      if (r < diff.crumble) type = 'crumble';
      else if (r < diff.crumble + diff.wet) type = 'wet';
    }
    prevSpecial = type !== 'normal';
    const h = addHold(mainHolds[i].p, type, mainHolds[i].s);
    // agarras alternativas para escolher caminho
    if (rnd() < 0.25) {
      const r = solveAt(h.pos.y + (rnd() - 0.5) * 0.4, (rnd() < 0.5 ? -1 : 1) * (0.55 + rnd() * 0.35), h.s - 2);
      if (r) addHold(r.p, rnd() < 0.15 ? 'wet' : 'normal', r.s);
    }
  }

  // platôs de descanso / checkpoints
  const ledges = [];
  const flagGeo = new THREE.ConeGeometry(0.06, 0.16, 8); disposables.push(flagGeo);
  const boltGeo = new THREE.TorusGeometry(0.045, 0.012, 6, 14); disposables.push(boltGeo);
  const boltMat = new THREE.MeshPhongMaterial({ color: 0xc9d1d9, shininess: 90 }); disposables.push(boltMat);
  let lastCkY = baseTop;
  const summitY = groundH(0, 0);
  for (const h of holds) {
    if (h.type !== 'normal') continue;
    if (h.pos.y - lastCkY < diff.ck || summitY - h.pos.y < 6) continue;
    const rr = solveAt(h.pos.y - 0.3, 0, h.s - 2);
    if (!rr) continue;
    const pa = pathAt(rr.s);
    if (slopeAt(pa.x, pa.y) < 55) continue;
    const top = rr.p.y;
    const u2 = upAt(rr.s);
    const c = new THREE.Vector3(pa.x - u2.x * 0.5, top, pa.y - u2.y * 0.5);
    const m = new THREE.Mesh(makeRockSlab(0.62, 0.9), ledgeMat);
    m.position.set(c.x, top - 0.45, c.z);
    group.add(m);
    const flagMat = new THREE.MeshBasicMaterial({ color: 0xff8a3d });
    disposables.push(flagMat);
    const fr = solveAt(top + 1.25, 0, rr.s - 1), br = solveAt(top + 0.95, 0, rr.s - 1);
    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.position.copy(fr ? fr.p.addScaledVector(normalAt(fr.p.x, fr.p.z), 0.08) : c.clone().add(new THREE.Vector3(0, 1.2, 0)));
    group.add(flag);
    if (br) {
      const bolt = new THREE.Mesh(boltGeo, boltMat);
      bolt.position.copy(br.p);
      bolt.lookAt(bolt.position.clone().add(normalAt(br.p.x, br.p.z)));
      group.add(bolt);
    }
    const ledge = { c, r: 0.62, top, mesh: m, flag, active: false, yaw: Math.atan2(-u2.x, -u2.y) };
    ledges.push(ledge);
    platforms.push({ c, r: 0.62, top, ledge });
    lastCkY = top;
  }
  // tira agarras que ficaram dentro dos platôs
  for (let i = holds.length - 1; i >= 0; i--) {
    const h = holds[i];
    for (const p of platforms) {
      const depth = p.top - h.pos.y;
      const rad = p.r * (1 - 0.45 * clamp(depth / 0.9, 0, 1));
      if (Math.hypot(h.pos.x - p.c.x, h.pos.z - p.c.z) < rad + 0.04 && depth > -0.08 && depth < 0.9) {
        group.remove(h.mesh); holds.splice(i, 1); break;
      }
    }
  }

  // cristais escondidos
  const crystals = [];
  const crysGeo = new THREE.OctahedronGeometry(0.07); disposables.push(crysGeo);
  const crysMat = new THREE.MeshBasicMaterial({ color: 0x6ff3ff }); disposables.push(crysMat);
  const normalHolds = holds.filter(h => h.type === 'normal');
  const nCrys = Math.min(4, Math.floor(normalHolds.length / 12));
  for (let k = 0; k < nCrys; k++) {
    const h = normalHolds[Math.floor((k + 0.5 + (rnd() - 0.5) * 0.6) / nCrys * normalHolds.length)];
    if (!h) continue;
    const lat = (rnd() < 0.5 ? -1 : 1) * (0.95 + rnd() * 0.3);
    const r = solveAt(h.pos.y + 0.1, lat, h.s - 2);
    const r2 = solveAt(h.pos.y - 0.15, lat * 0.6, h.s - 2);
    if (!r || !r2) continue;
    const p = r.p.clone().addScaledVector(normalAt(r.p.x, r.p.z), 0.16);
    const m = new THREE.Mesh(crysGeo, crysMat);
    m.position.copy(p);
    group.add(m);
    addHold(r2.p, 'normal', r2.s);   // agarra extra para alcançar o cristal
    crystals.push({ mesh: m, pos: p, got: false });
  }

  // cume: bandeira e marco de pedras
  const summit = new THREE.Vector3(0, summitY, 0);
  {
    const poleG = new THREE.CylinderGeometry(0.025, 0.03, 2.4, 8); const poleM = new THREE.MeshLambertMaterial({ color: 0xdddddd });
    const pole = new THREE.Mesh(poleG, poleM); pole.position.set(0, summitY + 1.2, 0); group.add(pole);
    const flagG = new THREE.PlaneGeometry(0.9, 0.55, 8, 1); const flagM = new THREE.MeshLambertMaterial({ color: 0xff8a3d, side: THREE.DoubleSide });
    const flag = new THREE.Mesh(flagG, flagM); flag.position.set(0.46, summitY + 2.1, 0); group.add(flag);
    disposables.push(poleG, poleM, flagG, flagM);
    for (let k = 0; k < 9; k++) {
      const st = new THREE.Mesh(holdGeos[k % holdGeos.length], ledgeMat);
      const a = k * 2.4, r = 0.25 + (k % 3) * 0.12;
      st.position.set(Math.cos(a) * r, groundH(Math.cos(a) * r, Math.sin(a) * r) + 0.05 + (k > 5 ? 0.1 : 0), Math.sin(a) * r);
      st.scale.setScalar(assets.rockGeo ? 0.45 - k * 0.025 : 2.2 - k * 0.12);
      group.add(st);
    }
    group.userData.summitFlag = flag;
  }

  // ---- cenário: rochas soltas, árvores, nuvens e pássaros
  progress('Montando o cenário…');
  {
    const srnd = mulberry32(12345 + Math.floor(loc.lon * 100));
    // pedregulhos (modelo real de pedra)
    if (assets.rockGeo) {
      const bm = new THREE.MeshLambertMaterial({ map: assets.rockMap, normalMap: assets.rockMapN, color: loc.granite ? new THREE.Color(1.75, 1.72, 1.68) : new THREE.Color(1.6, 1.5, 1.38) });
      const NB = 140;
      const boulders = new THREE.InstancedMesh(assets.rockGeo, bm, NB);
      const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
      let k = 0;
      for (let tries = 0; tries < 3000 && k < NB; tries++) {
        const a = srnd() * Math.PI * 2, r = 4 + srnd() * 170;
        const base = tries % 3 === 0 ? baseC : new THREE.Vector3(srnd() * start.x, 0, srnd() * start.y);
        const x = base.x + Math.cos(a) * r, zz = base.z + Math.sin(a) * r;
        if (Math.hypot(x - baseC.x, zz - baseC.z) < 3.5) continue;
        const sl = slopeAt(x, zz);
        if (sl > 38) continue;
        if (loc.sea && groundH(x, zz) + refElev < 2) continue;
        const size = 0.4 + Math.pow(srnd(), 3) * 3.2;
        pos.set(x, groundH(x, zz) + size * 0.15, zz);
        q.setFromEuler(new THREE.Euler(srnd() * 0.6, srnd() * 6.28, srnd() * 0.6));
        sc.set(size * (0.8 + srnd() * 0.5), size * (0.5 + srnd() * 0.4), size * (0.8 + srnd() * 0.5));
        boulders.setMatrixAt(k++, mtx.compose(pos, q, sc));
      }
      boulders.count = k;
      group.add(boulders); disposables.push(bm);
    }
    // árvores: pinheiros nas montanhas frias, copas redondas na Mata Atlântica
    const tropical = loc.sea;
    const treeGeo = tropical ? new THREE.IcosahedronGeometry(1, 1) : new THREE.ConeGeometry(1, 1, 7);
    if (!tropical) treeGeo.translate(0, 0.5, 0);
    const trunkGeo = new THREE.CylinderGeometry(0.12, 0.16, 1, 5); trunkGeo.translate(0, 0.5, 0);
    const treeMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x4a3626 });
    const NT = 2600;
    const trees = new THREE.InstancedMesh(treeGeo, treeMat, NT);
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, NT);
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), col = new THREE.Color();
    let k = 0;
    for (let tries = 0; tries < 30000 && k < NT; tries++) {
      const r = 40 + Math.sqrt(srnd()) * 1700, a = srnd() * Math.PI * 2;
      const x = Math.cos(a) * r + start.x * 0.5, zz = Math.sin(a) * r + start.y * 0.5;
      const y = groundH(x, zz), e = y + refElev;
      if (e > loc.tree - 40 * srnd() || (loc.sea && e < 15)) continue;
      const nn = normalAt(x, zz);
      if (nn.y < (tropical ? 0.72 : 0.8)) continue;
      if (Math.hypot(x - baseC.x, zz - baseC.z) < 15) continue;
      if (fbm(x * 0.004 + 3, zz * 0.004, 2) < (tropical ? 0.35 : 0.45)) continue;   // clareiras
      const h = tropical ? 4 + srnd() * 5 : 9 + srnd() * 12;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), srnd() * 6.28);
      if (tropical) { pos.set(x, y + h * 0.75, zz); sc.set(h * 0.6, h * 0.45, h * 0.6); }
      else { pos.set(x, y + h * 0.15, zz); sc.set(h * 0.3, h * 0.88, h * 0.3); }
      trees.setMatrixAt(k, mtx.compose(pos, q, sc));
      col.setHSL(tropical ? 0.27 + srnd() * 0.06 : 0.33 + srnd() * 0.05, 0.45, 0.13 + srnd() * 0.08);
      trees.setColorAt(k, col);
      pos.set(x, y - 0.3, zz); sc.set(1, tropical ? h * 0.5 : h * 0.2, 1);
      trunks.setMatrixAt(k, mtx.compose(pos, q, sc));
      k++;
    }
    trees.count = k; trunks.count = k;
    if (k) { group.add(trees); group.add(trunks); }
    disposables.push(treeGeo, trunkGeo, treeMat, trunkMat);

    // nuvens (mar de nuvens abaixo dos picos altos)
    const cc = document.createElement('canvas'); cc.width = cc.height = 128;
    const cx2 = cc.getContext('2d'); const img = cx2.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const dx = (x - 64) / 64, dy = (y - 64) / 64, r = Math.hypot(dx, dy * 1.6);
      const a = clamp((1 - r) * 1.6, 0, 1) * clamp(fbm(x / 22, y / 22, 4) * 1.8 - 0.35, 0, 1);
      const i = (y * 128 + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = a * 255;
    }
    cx2.putImageData(img, 0, 0);
    const ct = new THREE.CanvasTexture(cc); ct.colorSpace = THREE.SRGBColorSpace;
    const cm = new THREE.SpriteMaterial({ map: ct, transparent: true, depthWrite: false, opacity: 0.9, fog: true });
    disposables.push(ct, cm);
    const high = summitElev > 1500;
    for (let c = 0; c < 70; c++) {
      const sp = new THREE.Sprite(cm);
      const a = srnd() * Math.PI * 2, r = (high ? 250 : 900) + srnd() * 7000;
      const y = high ? baseTop - 120 - srnd() * 500 : summitY0 + 250 + srnd() * 600;
      sp.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      const s = 250 + srnd() * 900; sp.scale.set(s * 1.6, s * 0.55, 1);
      group.add(sp);
    }

    // pássaros planando em volta do cume
    const birdGeo = new THREE.BufferGeometry();
    birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.3, -1, 0.15, 0.1, 0, 0, 0.3,  0, 0, -0.3, 0, 0, 0.3, 1, 0.15, 0.1], 3));
    birdGeo.computeVertexNormals();
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x1d1d1f, side: THREE.DoubleSide });
    disposables.push(birdGeo, birdMat);
    group.userData.birds = [];
    for (let b = 0; b < 4; b++) {
      const bird = new THREE.Mesh(birdGeo, birdMat);
      bird.scale.setScalar(0.9);
      bird.userData = { r: 25 + srnd() * 45, h: summitY0 + 8 + srnd() * 35, sp: 0.15 + srnd() * 0.1, ph: srnd() * 6.28 };
      group.add(bird); group.userData.birds.push(bird);
    }
  }

  // sol iluminando a face da via
  const out = new THREE.Vector3(-up2.x, 0, -up2.y);
  const sd = out.clone().applyAxisAngle(yUp, 0.6).multiplyScalar(Math.cos(38 * D2R)); sd.y = Math.sin(38 * D2R);

  const startYaw = Math.atan2(-up2.x, -up2.y);
  return {
    loc, diffKey, diff, group, disposables, groundH, normalAt, hFine, refElev, summitElev, summit, holds, ledges, crystals, platforms,
    start: baseC, startYaw, up2, side2, offline, sunDir: sd, routeLen, mpp,
  };
}

function disposeWorld(w) {
  scene.remove(w.group);
  w.disposables.forEach(d => d.dispose && d.dispose());
}

// ---------------------------------------------------------------------------
// Luvas (mãos)
// ---------------------------------------------------------------------------
function makeRingMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, toneMapped: false, depthWrite: false,
    uniforms: { value: { value: 1 }, color: { value: new THREE.Color(0x55d17a) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float value; uniform vec3 color; varying vec2 vUv;
      void main(){ vec2 p=vUv*2.-1.; float r=length(p); if(r>1.||r<.62) discard;
        float a=atan(p.x,p.y)/6.2831853+.5; vec3 c = a<value ? color : vec3(.12);
        gl_FragColor=vec4(c,.95); }`,
  });
}
function makeGlove(side) {
  const g = new THREE.Group();
  const inner = new THREE.Group();
  inner.rotation.z = side === 'left' ? Math.PI / 2 : -Math.PI / 2;
  g.add(inner);
  const mat = new THREE.MeshLambertMaterial({ color: 0x30363e });
  const acc = new THREE.MeshLambertMaterial({ color: 0xff8a3d });
  const chalkMat = new THREE.MeshLambertMaterial({ color: 0xf2f2f2 });
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.03, 0.095), mat);
  inner.add(palm);
  const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.04, 0.05), acc);
  cuff.position.set(0, 0.002, 0.07); inner.add(cuff);
  const chalkPatch = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.004, 0.07), chalkMat);
  chalkPatch.position.set(0, -0.017, -0.005); inner.add(chalkPatch);
  const fingers = [];
  const segG = new THREE.BoxGeometry(0.019, 0.02, 0.045);
  for (let k = 0; k < 4; k++) {
    const p1 = new THREE.Group(); p1.position.set(-0.031 + k * 0.0205, 0, -0.047);
    const s1 = new THREE.Mesh(segG, mat); s1.position.z = -0.022; p1.add(s1);
    const p2 = new THREE.Group(); p2.position.z = -0.045; p1.add(p2);
    const s2 = new THREE.Mesh(segG, mat); s2.scale.z = 0.8; s2.position.z = -0.018; p2.add(s2);
    inner.add(p1); fingers.push([p1, p2]);
  }
  const th = new THREE.Group(); th.position.set(side === 'left' ? 0.045 : -0.045, -0.005, -0.01);
  th.rotation.y = side === 'left' ? -0.6 : 0.6;
  const ts = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.05), mat); ts.position.z = -0.025; th.add(ts);
  inner.add(th);
  // anel de energia nas costas da mão
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.06), makeRingMaterial());
  ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.017, 0.005);
  inner.add(ring);
  return { group: g, inner, fingers, thumb: th, ring, chalkPatch };
}
function setGloveCurl(glove, v) {
  for (const [p1, p2] of glove.fingers) { p1.rotation.x = -0.25 - v * 1.2; p2.rotation.x = -0.2 - v * 1.3; }
  glove.thumb.rotation.x = -v * 0.8;
}

// Piolet (machado de gelo técnico): o cabo sai do punho para cima e a lâmina aponta para a frente
const AXE_TIP = new THREE.Vector3(0, 0.355, -0.205);
function makeAxe(side) {
  const g = new THREE.Group();
  const steel = new THREE.MeshPhongMaterial({ color: 0x9aa3ad, specular: 0xffffff, shininess: 90 });
  const dark = new THREE.MeshPhongMaterial({ color: 0x2b2f35, specular: 0x777777, shininess: 40 });
  const shaftMat = new THREE.MeshPhongMaterial({ color: side === 'left' ? 0x1e6fd6 : 0xff7a1a, specular: 0xffffff, shininess: 70 });
  const rubber = new THREE.MeshLambertMaterial({ color: 0x15171a });
  const add = (geo, mat, x, y, z, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; g.add(m); return m; };
  // cabo levemente curvo (dois segmentos)
  add(new THREE.CylinderGeometry(0.0125, 0.0145, 0.46, 10), shaftMat, 0, 0.17, 0);
  add(new THREE.CylinderGeometry(0.019, 0.017, 0.13, 10), rubber, 0, 0.0, 0);                   // empunhadura
  add(new THREE.BoxGeometry(0.03, 0.03, 0.05), dark, 0, -0.075, 0.012);                          // apoio do dedo
  add(new THREE.ConeGeometry(0.008, 0.04, 6), steel, 0, -0.11, 0.01, Math.PI);                   // ponta inferior
  add(new THREE.BoxGeometry(0.03, 0.045, 0.05), dark, 0, 0.405, 0.0);                             // cabeça
  // lâmina (pick) curvada para baixo, com dentes
  // perfil no plano (−z, y): borda de cima curva até a ponta, borda de baixo com dentes
  const sh = new THREE.Shape();
  sh.moveTo(-0.012, 0.432);
  sh.bezierCurveTo(0.06, 0.435, 0.15, 0.405, 0.205, 0.355);
  const teeth = [[0.18, 0.366], [0.17, 0.372], [0.155, 0.374], [0.145, 0.381], [0.13, 0.383], [0.12, 0.39], [0.1, 0.392]];
  for (const [x, y] of teeth) sh.lineTo(x, y);
  sh.bezierCurveTo(0.06, 0.4, 0.02, 0.395, -0.012, 0.392);
  sh.lineTo(-0.012, 0.432);
  const pickG = new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: false, curveSegments: 10 });
  pickG.rotateY(Math.PI / 2); pickG.translate(-0.003, 0, 0);
  add(pickG, steel, 0, 0, 0);
  // enxó (adze) para trás
  const az = new THREE.Shape();
  az.moveTo(0.01, 0.43); az.quadraticCurveTo(-0.05, 0.43, -0.085, 0.405); az.lineTo(-0.085, 0.398); az.quadraticCurveTo(-0.05, 0.415, 0.01, 0.412);
  const azG = new THREE.ExtrudeGeometry(az, { depth: 0.036, bevelEnabled: false, curveSegments: 6 });
  azG.rotateY(Math.PI / 2); azG.translate(-0.018, 0, 0);
  add(azG, steel, 0, 0, 0);
  g.traverse(o => { if (o.isMesh) o.castShadow = false; });
  return g;
}
const hands = ['left', 'right'].map((side, i) => ({
  side, i, glove: makeGlove(side), pos: new THREE.Vector3(), prevPos: new THREE.Vector3(), grip: null,
  gripVal: 0, gripDown: false, prevGripDown: false, triggerVal: 0, btnA: false, prevA: false, btnB: false, prevB: false,
  stick: new THREE.Vector2(), gamepad: null, source: null, gripSpace: null, raySpace: null,
  stamina: 1, chalk: 1, warnT: 0, slipLock: false, dOffset: new THREE.Vector3(), tracked: false,
  axe: makeAxe(side), local: new THREE.Vector3(), prevLocal: new THREE.Vector3(), swing: 0, tinkT: 0,
}));
const useAxe = () => settings.tool === 'piolet';
const SWING_MIN = { facil: 0.8, normal: 1.3, dificil: 1.8 };
const HAND_LOCAL = new THREE.Vector3(0, 0, -0.025);

// Controles XR
for (let i = 0; i < 2; i++) {
  const gs = renderer.xr.getControllerGrip(i);
  const rs = renderer.xr.getController(i);
  rig.add(gs); rig.add(rs);
  const laser = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]),
    new THREE.LineBasicMaterial({ color: 0xffb070 }));
  laser.visible = false; rs.add(laser); rs.userData.laser = laser;
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  dot.visible = false; scene.add(dot); rs.userData.dot = dot;
  gs.addEventListener('connected', (e) => {
    const src = e.data;
    const h = src.handedness === 'left' ? hands[0] : hands[1];
    h.source = src; h.gamepad = src.gamepad; h.gripSpace = gs; h.raySpace = rs; h.tracked = true;
    gs.add(h.glove.group);
    h.glove.group.position.set(0, 0, 0); h.glove.group.quaternion.identity(); h.glove.group.visible = true;
    rs.add(h.axe); h.axe.position.set(0, -0.02, 0.03); h.axe.quaternion.identity();
  });
  gs.addEventListener('disconnected', () => {
    for (const h of hands) if (h.gripSpace === gs) { h.tracked = false; h.gamepad = null; gs.remove(h.glove.group); h.raySpace?.remove(h.axe); }
  });
}

// ---------------------------------------------------------------------------
// Painéis em VR (menu, relógio, avisos)
// ---------------------------------------------------------------------------
class Panel {
  constructor(w, h, worldW) {
    this.w = w; this.h = h;
    this.canvas = document.createElement('canvas'); this.canvas.width = w; this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(worldW, worldW * h / w),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, toneMapped: false, fog: false, depthTest: true }));
    this.buttons = []; this.hover = null;
  }
  begin(bg = 'rgba(14,24,34,0.94)') {
    const c = this.ctx; c.clearRect(0, 0, this.w, this.h);
    c.fillStyle = bg; roundRect(c, 0, 0, this.w, this.h, 36); c.fill();
    this.buttons = [];
  }
  text(t, x, y, size = 32, color = '#e9eef3', align = 'left', weight = '600') {
    const c = this.ctx; c.font = `${weight} ${size}px system-ui, sans-serif`; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(t, x, y);
  }
  button(id, label, x, y, w, h, on = false, sub = '') {
    const c = this.ctx;
    const hov = this.hover === id;
    c.fillStyle = on ? '#3a2c1f' : hov ? '#2b4256' : '#1c2c3a';
    roundRect(c, x, y, w, h, 16); c.fill();
    c.lineWidth = 4; c.strokeStyle = on ? '#ff8a3d' : hov ? '#7fa3c2' : '#2f4558'; c.stroke();
    if (sub) { this.text(label, x + w / 2, y + h / 2 - 14, 30, '#fff', 'center'); this.text(sub, x + w / 2, y + h / 2 + 20, 21, '#9fb2c3', 'center', '500'); }
    else this.text(label, x + w / 2, y + h / 2, 30, '#fff', 'center');
    this.buttons.push({ id, x, y, w, h });
  }
  end() { this.tex.needsUpdate = true; }
  hit(uv) {
    const px = uv.x * this.w, py = (1 - uv.y) * this.h;
    for (const b of this.buttons) if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return b.id;
    return null;
  }
}
function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

const menu = new Panel(1100, 1000, 1.35);
menu.mesh.visible = false;
scene.add(menu.mesh);
let menuOpen = false, menuMode = 'main', loadingMsg = '';

function drawMenu() {
  const p = menu;
  p.begin();
  if (menuMode === 'loading') {
    p.text('Cume VR', 550, 300, 70, '#ff8a3d', 'center', '800');
    p.text(loadingMsg, 550, 470, 40, '#e9eef3', 'center');
    p.text('Os dados de relevo vêm da internet.', 550, 560, 28, '#9fb2c3', 'center', '500');
    p.end(); return;
  }
  if (menuMode === 'win' && world) {
    p.text('CUME ALCANÇADO!', 550, 110, 72, '#ff8a3d', 'center', '800');
    p.text(world.loc.name, 550, 200, 46, '#fff', 'center');
    p.text(`${Math.round(world.summitElev)} m de altitude`, 550, 255, 32, '#9fb2c3', 'center', '500');
    p.text(`Tempo: ${fmtTime(player.time)}`, 550, 350, 44, '#fff', 'center');
    const best = getBest(world.loc.id, settings.diff);
    p.text(`Melhor (${DIFFS[settings.diff].name}): ${best ? fmtTime(best) : '--:--'}${player.newRecord ? '  NOVO RECORDE!' : ''}`, 550, 410, 32, '#55d17a', 'center');
    p.text(`Quedas: ${player.falls}    Cristais: ${player.crystals}/${world.crystals.length}`, 550, 470, 32, '#e9eef3', 'center', '500');
    p.button('next', 'Próxima montanha', 150, 580, 800, 100);
    p.button('restart', 'Escalar de novo', 150, 700, 800, 100);
    p.button('close', 'Ficar no cume e curtir a vista', 150, 820, 800, 100);
    p.end(); return;
  }
  p.text('Cume VR', 50, 60, 56, '#ff8a3d', 'left', '800');
  p.text(world ? `${world.loc.name} – ${world.loc.region}` : '', 1050, 60, 28, '#9fb2c3', 'right', '500');
  LOCATIONS.forEach((L, k) => {
    const col = k % 2, row = Math.floor(k / 2);
    const best = getBest(L.id, settings.diff);
    p.button('loc:' + L.id, L.name, 50 + col * 510, 115 + row * 105, 490, 92, settings.loc === L.id, L.region + (best ? `  •  ${fmtTime(best)}` : ''));
  });
  p.text('Dificuldade', 50, 560, 28, '#9fb2c3');
  ['facil', 'normal', 'dificil'].forEach((d, k) => p.button('diff:' + d, DIFFS[d].name, 50 + k * 340, 585, 320, 78, settings.diff === d));
  p.button('tog:tool', useAxe() ? 'Piolets' : 'Mãos', 50, 685, 245, 78, useAxe(), 'ferramenta');
  p.button('tog:free', 'Livre: ' + (settings.free ? 'SIM' : 'NÃO'), 315, 685, 245, 78, settings.free, 'qualquer rocha');
  p.button('tog:snap', settings.snap ? 'Em passos' : 'Suave', 580, 685, 245, 78, false, 'giro');
  p.button('tog:vig', 'Túnel: ' + (settings.vignette ? 'SIM' : 'NÃO'), 845, 685, 245, 78, settings.vignette, 'conforto');
  p.button('restart', 'Recomeçar', 50, 790, 320, 88);
  p.button('checkpoint', 'Último checkpoint', 390, 790, 320, 88);
  p.button('close', 'Fechar (Y)', 730, 790, 320, 88);
  p.text(useAxe() ? 'Segure o grip e golpeie a parede para cravar o piolet • B: pular • Analógicos: andar e girar'
    : 'Grip/gatilho: agarrar • A/X: magnésio • B: pular • Analógicos: andar e girar', 550, 940, 25, '#9fb2c3', 'center', '500');
  p.end();
}
function openMenu(mode = 'main') {
  menuMode = mode; menuOpen = true;
  const head = camera.getWorldPosition(new THREE.Vector3());
  const dir = camera.getWorldDirection(new THREE.Vector3()); dir.y = 0;
  if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1);
  dir.normalize();
  menu.mesh.position.copy(head).addScaledVector(dir, 1.25); menu.mesh.position.y = head.y - 0.1;
  menu.mesh.lookAt(head.x, menu.mesh.position.y, head.z);
  menu.mesh.visible = renderer.xr.isPresenting;
  drawMenu();
}
function closeMenu() { menuOpen = false; menu.mesh.visible = false; }

function menuAction(id) {
  sfx('click');
  if (id.startsWith('loc:')) { settings.loc = id.slice(4); saveSettings(); loadLocation(settings.loc); return; }
  if (id.startsWith('diff:')) { settings.diff = id.slice(5); saveSettings(); loadLocation(settings.loc); return; }
  if (id === 'tog:free') settings.free = !settings.free;
  if (id === 'tog:tool') { settings.tool = useAxe() ? 'maos' : 'piolet'; for (const h of hands) releaseHand(h, true); }
  if (id === 'tog:snap') settings.snap = !settings.snap;
  if (id === 'tog:vig') settings.vignette = !settings.vignette;
  saveSettings(); syncHtmlOptions();
  if (id === 'restart') { resetRun(); closeMenu(); return; }
  if (id === 'checkpoint') { respawn(false); closeMenu(); return; }
  if (id === 'close') { closeMenu(); return; }
  if (id === 'next') {
    const k = LOCATIONS.findIndex(l => l.id === settings.loc);
    settings.loc = LOCATIONS[(k + 1) % LOCATIONS.length].id; saveSettings(); loadLocation(settings.loc); return;
  }
  drawMenu();
}

// relógio no pulso esquerdo
const watch = new Panel(320, 200, 0.1);
watch.mesh.rotation.x = -Math.PI / 2;
watch.mesh.position.set(0, 0.032, 0.09);
watch.mesh.material.depthTest = true;
hands[0].glove.inner.add(watch.mesh);
watch.mesh.rotation.z = Math.PI / 2;
let watchT = 0;
function drawWatch() {
  const p = watch; p.begin('rgba(10,16,22,0.92)');
  if (world) {
    const head = camera.getWorldPosition(tmpV);
    p.text(world.loc.name, 160, 28, 24, '#ff8a3d', 'center', '700');
    p.text(`${Math.round(head.y - 1.5 + world.refElev)} m`, 160, 78, 46, '#fff', 'center', '800');
    p.text(`faltam ${Math.max(0, Math.round(world.summit.y - (rig.position.y)))} m`, 160, 120, 24, '#9fb2c3', 'center', '500');
    p.text(`${fmtTime(player.time)}   ◆ ${player.crystals}/${world.crystals.length}`, 160, 165, 28, '#e9eef3', 'center');
  }
  p.end();
}

// aviso flutuante
const toastPanel = new Panel(700, 120, 0.5);
toastPanel.mesh.position.set(0, -0.12, -0.85);
toastPanel.mesh.visible = false;
toastPanel.mesh.renderOrder = 998;
toastPanel.mesh.material.depthTest = false;
camera.add(toastPanel.mesh);
let toastT = 0;
const toastEl = document.getElementById('toast');
function toast(msg) {
  toastT = 2.2;
  toastPanel.begin('rgba(0,0,0,0.6)'); toastPanel.text(msg, 350, 60, 44, '#fff', 'center', '700'); toastPanel.end();
  toastPanel.mesh.visible = renderer.xr.isPresenting;
  toastEl.textContent = msg; toastEl.style.display = renderer.xr.isPresenting ? 'none' : 'block';
}

// ---------------------------------------------------------------------------
// Partículas (magnésio, pedras caindo, confete)
// ---------------------------------------------------------------------------
const PMAX = 600;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(PMAX * 3), pCol = new Float32Array(PMAX * 3);
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.035, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }));
particles.frustumCulled = false;
scene.add(particles);
const pData = Array.from({ length: PMAX }, () => ({ life: 0, v: new THREE.Vector3(), g: 0 }));
let pNext = 0;
function emit(pos, count, color, speed, gravity, life, spread = 1) {
  const c = new THREE.Color(color);
  for (let k = 0; k < count; k++) {
    const i = pNext; pNext = (pNext + 1) % PMAX;
    const d = pData[i];
    d.life = life * (0.6 + Math.random() * 0.6); d.g = gravity;
    d.v.set((Math.random() - 0.5) * spread, Math.random() * 0.6 + 0.2, (Math.random() - 0.5) * spread).normalize().multiplyScalar(speed * (0.4 + Math.random()));
    pPos[i * 3] = pos.x; pPos[i * 3 + 1] = pos.y; pPos[i * 3 + 2] = pos.z;
    const cc = Array.isArray(color) ? new THREE.Color(color[k % color.length]) : c;
    pCol[i * 3] = cc.r; pCol[i * 3 + 1] = cc.g; pCol[i * 3 + 2] = cc.b;
  }
}
function updateParticles(dt) {
  for (let i = 0; i < PMAX; i++) {
    const d = pData[i];
    if (d.life <= 0) { pPos[i * 3 + 1] = -1e6; continue; }
    d.life -= dt; d.v.y -= d.g * dt; d.v.multiplyScalar(1 - 0.8 * dt);
    pPos[i * 3] += d.v.x * dt; pPos[i * 3 + 1] += d.v.y * dt; pPos[i * 3 + 2] += d.v.z * dt;
  }
  pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// Estado do jogador
// ---------------------------------------------------------------------------
let world = null, loading = false, loadToken = 0;
const player = {
  vel: new THREE.Vector3(), bodyVel: new THREE.Vector3(), grounded: false, sliding: false, lastSafeY: 0, platform: null,
  checkpoint: null, timerOn: false, time: 0, falls: 0, crystals: 0, won: false, newRecord: false, moving: 0, smoothYaw: 0,
};
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3();

function getBest(id, d) { const v = localStorage.getItem(`cume_best_${id}_${d}`); return v ? parseFloat(v) : 0; }

function headPos(out = new THREE.Vector3()) { return camera.getWorldPosition(out); }

function setPlayerAt(pos, yaw) {
  for (const h of hands) releaseHand(h, true);
  rig.rotation.set(0, yaw, 0);
  rig.position.set(0, 0, 0);
  rig.updateMatrixWorld(true);
  const hp = headPos(tmpV);
  rig.position.set(pos.x - hp.x, pos.y, pos.z - hp.z);
  rig.updateMatrixWorld(true);
  player.vel.set(0, 0, 0); player.bodyVel.set(0, 0, 0);
  player.grounded = true; player.sliding = false; player.lastSafeY = pos.y;
  for (const h of hands) { h.stamina = 1; h.slipLock = false; }
  desk.yaw = yaw; desk.pitch = 0;
}

function resetRun() {
  if (!world) return;
  player.checkpoint = null; player.time = 0; player.timerOn = false; player.falls = 0; player.crystals = 0; player.won = false; player.newRecord = false;
  for (const l of world.ledges) { l.active = false; l.flag.material.color.set(0xff8a3d); }
  for (const c of world.crystals) { c.got = false; c.mesh.visible = true; }
  for (const h of world.holds) restoreHold(h);
  for (const h of hands) h.chalk = 1;
  setPlayerAt(world.start, world.startYaw);
}

function respawn(countFall = true) {
  if (!world) return;
  if (countFall) { player.falls++; sfx('fall'); }
  fadeOutIn(() => {
    const cp = player.checkpoint;
    if (cp) setPlayerAt(cp.c, cp.yaw); else setPlayerAt(world.start, world.startYaw);
    toast(cp ? 'Voltou ao checkpoint' : 'Voltou ao acampamento');
  });
  player.vel.set(0, 0, 0);
}

async function loadLocation(id) {
  const loc = LOCATIONS.find(l => l.id === id) || LOCATIONS[0];
  const token = ++loadToken;
  loading = true;
  loadingMsg = `Carregando ${loc.name}…`;
  if (renderer.xr.isPresenting) openMenu('loading');
  setStatus(loadingMsg);
  const progress = (m) => { if (token !== loadToken) return; loadingMsg = `${loc.name}: ${m}`; setStatus(loadingMsg); if (menuOpen && menuMode === 'loading') drawMenu(); };
  let w;
  try { w = await buildWorld(loc, settings.diff, progress); }
  catch (e) { console.error(e); setStatus('Erro ao carregar: ' + e.message); loading = false; return; }
  if (token !== loadToken) { w.disposables.forEach(d => d.dispose && d.dispose()); return; }
  if (world) disposeWorld(world);
  world = w;
  scene.add(world.group);
  setSun(world.sunDir);
  scene.fog.density = loc.zoom >= 15 ? 0.00007 : loc.zoom === 14 ? 0.00005 : 0.000035;
  lightU.fogDensity.value = scene.fog.density; lightU.fogColor.value.copy(scene.fog.color);
  resetRun();
  loading = false;
  if (menuOpen) closeMenu();
  setStatus(`${loc.name} pronto! ${world.holds.length} agarras, ${Math.round(world.summit.y - world.start.y)} m de escalada até o cume (${Math.round(world.summitElev)} m).` + (world.offline ? ' (sem internet: montanha genérica)' : ''));
  toast(`${loc.name} – ${Math.round(world.summitElev)} m`);
  if (window.__cumeOnLoad) window.__cumeOnLoad(world);
}

// ---------------------------------------------------------------------------
// Entrada: PC (teclado e mouse)
// ---------------------------------------------------------------------------
const desk = { active: false, keys: new Set(), yaw: 0, pitch: 0, mouse: [false, false], locked: false };
const cross = document.getElementById('cross');
const hudEl = document.getElementById('hud');
addEventListener('keydown', (e) => {
  desk.keys.add(e.code);
  if (e.code === 'KeyQ') desk.mouse[0] = true;
  if (e.code === 'KeyE') desk.mouse[1] = true;
  if (e.code === 'KeyC' && desk.active) { for (const h of hands) chalkHand(h); }
  if (e.code === 'KeyR' && desk.active) respawn(false);
});
addEventListener('keyup', (e) => {
  desk.keys.delete(e.code);
  if (e.code === 'KeyQ') desk.mouse[0] = false;
  if (e.code === 'KeyE') desk.mouse[1] = false;
});
renderer.domElement.addEventListener('mousedown', (e) => {
  if (!desk.active) return;
  if (!desk.locked) { renderer.domElement.requestPointerLock?.(); return; }
  if (e.button === 0) desk.mouse[0] = true;
  if (e.button === 2) desk.mouse[1] = true;
});
addEventListener('mouseup', (e) => { if (e.button === 0) desk.mouse[0] = false; if (e.button === 2) desk.mouse[1] = false; });
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (!desk.active || !desk.locked) return;
  desk.yaw -= e.movementX * 0.0022;
  desk.pitch = clamp(desk.pitch - e.movementY * 0.0022, -1.45, 1.45);
});
document.addEventListener('pointerlockchange', () => {
  desk.locked = document.pointerLockElement === renderer.domElement;
  if (!desk.locked && desk.active && !renderer.xr.isPresenting) showHtmlMenu(true);
});

// ---------------------------------------------------------------------------
// Mecânicas de escalada
// ---------------------------------------------------------------------------
function haptic(h, v, ms) { try { h.gamepad?.hapticActuators?.[0]?.pulse(v, ms); } catch (e) { /* ignora */ } }

function chalkHand(h) {
  if (h.grip) return;
  h.chalk = 1;
  emit(h.pos, 30, 0xffffff, 0.5, 0.4, 0.9, 1.5);
  sfx('chalk'); haptic(h, 0.2, 60);
}

function tryGrab(h) {
  if (!world || h.slipLock) return false;
  const vr = renderer.xr.isPresenting;
  const radius = vr ? world.diff.grab : 0.32;
  let best = null, bd = radius;
  if (vr) {
    for (const hold of world.holds) {
      if (hold.broken) continue;
      const d = hold.pos.distanceTo(h.pos);
      if (d < bd) { bd = d; best = hold; }
    }
  } else {
    // PC: pega a agarra mais perto da mira (até 0,9 m da cabeça)
    const head = headPos(new THREE.Vector3());
    const fwd = camera.getWorldDirection(new THREE.Vector3());
    const v = new THREE.Vector3();
    bd = 0.2;
    for (const hold of world.holds) {
      if (hold.broken) continue;
      v.copy(hold.pos).sub(head);
      const along = v.dot(fwd), dist = v.length();
      if (dist > 1.3 || along <= 0) continue;
      const perp = Math.sqrt(Math.max(0, dist * dist - along * along));
      if (perp < bd) { bd = perp; best = hold; }
    }
  }
  let type = null, point = null, hold = null;
  if (best) { type = best.type; hold = best; point = vr ? h.pos.clone() : best.pos.clone(); }
  if (!type && !vr) {
    // PC: mirar no topo do platô
    const head = headPos(new THREE.Vector3());
    const fwd = camera.getWorldDirection(new THREE.Vector3());
    for (const p of world.platforms) {
      if (Math.abs(fwd.y) < 1e-3) break;
      const t = (p.top - head.y) / fwd.y;
      if (t <= 0 || t > 1.1) continue;
      const q = head.clone().addScaledVector(fwd, t);
      if (Math.hypot(q.x - p.c.x, q.z - p.c.z) < p.r + 0.1) { type = 'ledge'; point = q; break; }
    }
  }
  if (!type) {
    // borda dos platôs também serve de agarra
    for (const p of world.platforms) {
      const dh = Math.hypot(h.pos.x - p.c.x, h.pos.z - p.c.z);
      if (dh < p.r + 0.08 && dh > p.r - 0.35 && Math.abs(h.pos.y - p.top) < (vr ? 0.12 : 0.3)) { type = 'ledge'; point = vr ? h.pos.clone() : new THREE.Vector3(h.pos.x, p.top, h.pos.z); break; }
    }
  }
  if (!type && settings.free) {
    const gy = world.groundH(h.pos.x, h.pos.z);
    const n = world.normalAt(h.pos.x, h.pos.z, tmpV3);
    const dist = (h.pos.y - gy) * n.y;
    if (dist < (vr ? 0.12 : 0.35) && dist > -0.4 && n.y < 0.9) {
      type = 'rock';
      point = vr ? h.pos.clone() : new THREE.Vector3(h.pos.x, gy, h.pos.z).addScaledVector(n, 0.05);
    }
  }
  if (!type && useAxe()) {
    const r = axeContact(h, vr);
    if (r) { type = 'axe'; point = r.point; }
  }
  if (!type) return false;
  h.grip = { point, hold, type };
  if (hold) hold.gripCount++;
  if (!renderer.xr.isPresenting) h.dOffset.copy(point).sub(headPos(tmpV));
  if (!player.timerOn && !player.won) player.timerOn = true;
  if (type === 'axe') {
    const snowy = point.y + world.refElev > world.loc.snow - 150;
    sfx(snowy ? 'ice' : 'thunk'); haptic(h, 0.85, 60);
    emit(point, 14, snowy ? 0xf4f8ff : 0x8a7d6c, 0.9, 2.5, 0.7, 1.2);
  } else {
    sfx('grab'); haptic(h, 0.55, 45);
    if (h.chalk > 0.3) emit(point, 6, 0xffffff, 0.25, 0.3, 0.6);
  }
  return true;
}

// O piolet crava se a ponta bater na rocha/gelo com velocidade suficiente
function axeContact(h, vr) {
  if (vr) {
    const gy = world.groundH(h.pos.x, h.pos.z);
    const n = world.normalAt(h.pos.x, h.pos.z, tmpV3);
    const dist = (h.pos.y - gy) * n.y;
    if (dist > 0.025 || dist < -0.35 || n.y > 0.94) return null;
    if (h.swing < SWING_MIN[world.diffKey]) {
      if (h.tinkT <= 0) { sfx('tink'); haptic(h, 0.25, 25); h.tinkT = 0.35; }
      return null;
    }
    return { point: h.pos.clone().addScaledVector(n, -dist - 0.015) };
  }
  // PC: raio da mira até 1,3 m
  const head = headPos(new THREE.Vector3());
  const fwd = camera.getWorldDirection(new THREE.Vector3());
  const q = new THREE.Vector3();
  for (let t = 0.15; t <= 1.3; t += 0.02) {
    q.copy(head).addScaledVector(fwd, t);
    if (q.y <= world.groundH(q.x, q.z)) {
      const n = world.normalAt(q.x, q.z, tmpV3);
      if (n.y > 0.94) return null;
      return { point: q.clone().addScaledVector(n, -0.01) };
    }
  }
  return null;
}

function releaseHand(h, silent = false) {
  if (!h.grip) return;
  if (h.grip.hold) h.grip.hold.gripCount = Math.max(0, h.grip.hold.gripCount - 1);
  const was = h.grip;
  h.grip = null;
  if (!hands.some(o => o.grip)) {
    player.vel.copy(player.bodyVel).clampLength(0, 5.5);
    player.grounded = false;
    if (!silent) sfx('release');
    // subir no platô (mantle): soltou a borda do platô com o corpo perto do topo
    if (!silent && was.type === 'ledge' && world) {
      for (const p of world.platforms) {
        const hp = headPos(new THREE.Vector3());
        if (Math.hypot(was.point.x - p.c.x, was.point.z - p.c.z) < p.r + 0.15 && rig.position.y > p.top - 1.15 && Math.abs(was.point.y - p.top) < 0.4) {
          rig.position.x += p.c.x - hp.x; rig.position.z += p.c.z - hp.z; rig.position.y = p.top;
          rig.updateMatrixWorld(true);
          player.vel.set(0, 0, 0); player.grounded = true; player.sliding = false; player.platform = p; player.lastSafeY = p.top;
          break;
        }
      }
    }
  }
}

function restoreHold(hold) {
  hold.broken = false; hold.crumbleT = 0; hold.respawnT = 0; hold.gripCount = 0;
  hold.mesh.visible = true; hold.mesh.position.copy(hold.base);
}

function groundAt(x, z, feetY) {
  let y = world.groundH(x, z);
  let platform = null;
  for (const p of world.platforms) {
    if (Math.hypot(x - p.c.x, z - p.c.z) < p.r && feetY >= p.top - 0.6 && p.top >= y - 0.01) { y = p.top; platform = p; }
  }
  return { y, platform };
}

// ---------------------------------------------------------------------------
// Laço principal
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();
const raycaster = new THREE.Raycaster();
let elapsed = 0;

function readInputs() {
  const vr = renderer.xr.isPresenting;
  for (const h of hands) {
    h.prevGripDown = h.gripDown; h.prevA = h.btnA; h.prevB = h.btnB; h.prevTrig = h.trigDown;
    if (vr) {
      const gp = h.gamepad;
      if (gp) {
        const trig = gp.buttons[0]?.value || 0, sq = gp.buttons[1]?.value || 0;
        h.triggerVal = trig;
        h.gripVal = Math.max(trig, sq);
        h.gripDown = h.gripVal > (h.prevGripDown ? 0.35 : 0.6);
        h.trigDown = trig > 0.6;
        h.btnA = !!gp.buttons[4]?.pressed; h.btnB = !!gp.buttons[5]?.pressed;
        const ax = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0] || 0, ay = gp.axes.length >= 4 ? gp.axes[3] : gp.axes[1] || 0;
        h.stick.set(Math.abs(ax) > 0.15 ? ax : 0, Math.abs(ay) > 0.15 ? ay : 0);
      } else { h.gripDown = false; h.gripVal = 0; h.stick.set(0, 0); }
    } else {
      h.gripDown = desk.mouse[h.i]; h.gripVal = h.gripDown ? 1 : 0; h.btnA = false; h.btnB = false; h.trigDown = h.gripDown;
    }
  }
}

function computeHandPositions() {
  const vr = renderer.xr.isPresenting;
  rig.updateMatrixWorld(true);
  const head = headPos(tmpV);
  for (const h of hands) {
    h.prevPos.copy(h.pos);
    if (vr) {
      if (useAxe() && h.raySpace && h.tracked) { h.axe.updateMatrixWorld(true); h.pos.copy(AXE_TIP).applyMatrix4(h.axe.matrixWorld); }
      else if (h.gripSpace && h.tracked) h.pos.copy(HAND_LOCAL).applyMatrix4(h.gripSpace.matrixWorld);
    } else {
      if (h.grip) h.pos.copy(head).add(h.dOffset);
      else {
        const fwd = camera.getWorldDirection(tmpV2);
        const right = tmpV3.set(-fwd.z, 0, fwd.x).normalize();
        h.pos.copy(head).addScaledVector(fwd, 0.55).addScaledVector(right, (h.side === 'left' ? -1 : 1) * (useAxe() ? 0.3 : 0.17)).y -= 0.05;
      }
    }
  }
}

function updateGame(dt) {
  const vr = renderer.xr.isPresenting;
  computeHandPositions();
  for (const h of hands) {
    h.prevLocal.copy(h.local); h.local.copy(h.pos); rig.worldToLocal(h.local);
    const sp = dt > 0 ? h.local.distanceTo(h.prevLocal) / dt : 0;
    h.swing = Math.max(sp < 12 ? sp : 0, h.swing * Math.exp(-dt * 10));
    h.tinkT -= dt;
  }

  // menu (Y) e magnésio (A/X)
  if (vr && hands[0].btnB && !hands[0].prevB) { openMenu('main'); return; }
  for (const h of hands) if (vr && h.btnA && !h.prevA) chalkHand(h);

  // agarrar / soltar
  for (const h of hands) {
    if (!h.gripDown) h.slipLock = false;
    if (h.gripDown && !h.grip) tryGrab(h);
    if (!h.gripDown && h.grip) releaseHand(h);
  }

  const gripping = hands.filter(h => h.grip);
  if (!vr && gripping.length) {
    // PC: WASD move a mão em relação ao corpo (o corpo vai no sentido contrário)
    const fwd = camera.getWorldDirection(tmpV2); fwd.y = 0; fwd.normalize();
    const right = tmpV3.set(-fwd.z, 0, fwd.x);
    const k = 1.1 * dt;
    const dv = new THREE.Vector3();
    // W/S puxam ao longo da parede (subindo pela encosta), não só na vertical
    const gp = gripping[0].grip.point;
    const n = world.normalAt(gp.x, gp.z);
    const tUp = new THREE.Vector3(0, 1, 0).addScaledVector(n, -n.y);
    if (tUp.lengthSq() < 1e-4) tUp.set(0, 1, 0); tUp.normalize();
    if (desk.keys.has('KeyW')) dv.addScaledVector(tUp, -k);
    if (desk.keys.has('KeyS')) dv.addScaledVector(tUp, k);
    if (desk.keys.has('KeyA')) dv.addScaledVector(right, k);
    if (desk.keys.has('KeyD')) dv.addScaledVector(right, -k);
    for (const h of gripping) {
      h.dOffset.add(dv);
      h.dOffset.y = clamp(h.dOffset.y, -0.95, 0.75);
      if (h.dOffset.length() > 0.9) h.dOffset.setLength(0.9);
      h.pos.copy(headPos(tmpV)).add(h.dOffset);
    }
    if (desk.keys.has('Space')) {
      // lunge
      for (const h of hands) releaseHand(h, true);
      const f = camera.getWorldDirection(tmpV2);
      player.vel.set(f.x * 0.6, 4.6, f.z * 0.6);
      desk.keys.delete('Space'); sfx('jump');
    }
  }

  if (gripping.length && hands.some(h => h.grip)) {
    const delta = new THREE.Vector3();
    let n = 0;
    for (const h of hands) if (h.grip) { delta.add(tmpV.copy(h.grip.point).sub(h.pos)); n++; }
    delta.multiplyScalar(1 / n);
    rig.position.add(delta);
    for (const h of hands) h.pos.add(delta);
    player.bodyVel.lerp(tmpV.copy(delta).multiplyScalar(1 / Math.max(dt, 1e-3)), 0.35);
    player.vel.set(0, 0, 0);
    player.grounded = false; player.sliding = false;
    player.lastSafeY = rig.position.y;
    player.moving = 0;
  } else {
    player.bodyVel.multiplyScalar(0.8);
    physics(dt);
  }
  rig.updateMatrixWorld(true);
  pushHeadOut();

  // energia das mãos
  const nGrip = hands.filter(h => h.grip).length;
  for (const h of hands) {
    if (h.grip) {
      const tm = { normal: 1, crumble: 1, wet: 2.3, rock: 1.5, ledge: 0.25, axe: 0.9 }[h.grip.type] || 1;
      const mult = (nGrip === 1 ? 2.0 : 1.0) * tm * (h.chalk < 0.25 ? 1.5 : 1);
      h.stamina -= world.diff.drain * mult * dt;
      h.chalk = Math.max(0, h.chalk - 0.016 * dt);
      if (h.stamina <= 0) {
        h.stamina = 0; releaseHand(h); h.slipLock = true;
        sfx('slip'); haptic(h, 1, 250); toast('A mão escorregou! Use magnésio (A/X)');
      } else if (h.stamina < 0.25) {
        h.warnT -= dt; if (h.warnT <= 0) { haptic(h, 0.35, 40); h.warnT = 0.25 + h.stamina * 2; }
      }
    } else {
      h.stamina = Math.min(1, h.stamina + ((player.grounded && !player.sliding) ? 0.5 : 0.24) * dt);
    }
  }

  // agarras que desmoronam
  for (const hold of world.holds) {
    if (hold.broken) {
      hold.respawnT -= dt;
      if (hold.respawnT <= 0) restoreHold(hold);
      continue;
    }
    if (hold.type !== 'crumble') continue;
    if (hold.gripCount > 0) hold.crumbleT += dt;
    if (hold.crumbleT > 0) {
      const a = Math.min(0.012, hold.crumbleT * 0.008);
      hold.mesh.position.copy(hold.base).add(tmpV.set((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, (Math.random() - 0.5) * a));
      if (hold.gripCount > 0 && Math.random() < dt * 4) emit(hold.pos, 2, 0x8a6a4a, 0.3, 4, 0.8);
      if (hold.crumbleT > 1.5) {
        hold.broken = true; hold.respawnT = 7; hold.mesh.visible = false;
        for (const h of hands) if (h.grip && h.grip.hold === hold) { releaseHand(h); h.slipLock = true; haptic(h, 1, 300); }
        emit(hold.pos, 40, [0x8a6a4a, 0x6b5440, 0xa08060], 1.2, 9.8, 2.0, 2);
        sfx('crumble'); toast('A pedra quebrou!');
      }
    }
  }

  // checkpoints
  if (player.grounded && player.platform && player.platform.ledge) activateLedge(player.platform.ledge);
  // pontos de descanso naturais (terreno plano) também salvam o progresso
  if (player.grounded && !player.sliding && !player.platform && rig.position.y > (player.checkpoint ? player.checkpoint.top : world.start.y) + 4) {
    const hp = headPos(new THREE.Vector3());
    const yaw = Math.atan2(-world.up2.x, -world.up2.y);
    activateLedge({ c: new THREE.Vector3(hp.x, rig.position.y, hp.z), top: rig.position.y, yaw, natural: true });
  }
  for (const h of hands) if (h.grip && h.grip.type === 'ledge') {
    for (const l of world.ledges) if (Math.hypot(h.pos.x - l.c.x, h.pos.z - l.c.z) < l.r + 0.2 && Math.abs(h.pos.y - l.top) < 0.4) activateLedge(l);
  }

  // cristais
  const head = headPos(tmpV2);
  for (const c of world.crystals) {
    if (c.got) continue;
    if (c.pos.distanceTo(head) < 0.4 || hands.some(h => h.pos.distanceTo(c.pos) < 0.2)) {
      c.got = true; c.mesh.visible = false; player.crystals++;
      emit(c.pos, 40, [0x6ff3ff, 0xffffff, 0xb0f8ff], 1.0, 0.5, 1.2, 2);
      sfx('crystal'); toast(`Cristal ${player.crystals}/${world.crystals.length}`);
      for (const h of hands) haptic(h, 0.4, 80);
    }
  }

  // cume
  if (!player.won && Math.hypot(head.x - world.summit.x, head.z - world.summit.z) < 3 && rig.position.y > world.summit.y - 1.3) win();

  // queda
  if (!hands.some(h => h.grip) && rig.position.y < player.lastSafeY - 7 && fade.target === 0) respawn(true);

  if (player.timerOn && !player.won) player.time += dt;
}

function activateLedge(l) {
  if (player.checkpoint === l) return;
  player.checkpoint = l;
  for (const o of world.ledges) o.flag.material.color.set(o === l ? 0x55d17a : (o.active ? 0x3a8a50 : 0xff8a3d));
  l.active = true;
  sfx('checkpoint'); toast(l.natural ? 'Ponto de descanso salvo' : 'Checkpoint salvo');
  emit(l.flag ? l.flag.position : l.c, 25, 0x55d17a, 0.8, 0.5, 1.0, 2);
}

function win() {
  player.won = true; player.timerOn = false;
  const key = `cume_best_${world.loc.id}_${settings.diff}`;
  const best = getBest(world.loc.id, settings.diff);
  player.newRecord = !best || player.time < best;
  if (player.newRecord) localStorage.setItem(key, String(player.time));
  sfx('win');
  for (let k = 0; k < 4; k++) emit(world.summit.clone().add(new THREE.Vector3(0, 2.5, 0)), 60, [0xff8a3d, 0xffd23d, 0x55d17a, 0x6ff3ff, 0xffffff], 3, 2.5, 3, 2);
  for (const h of hands) haptic(h, 0.8, 300);
  toast('CUME ALCANÇADO!');
  if (renderer.xr.isPresenting) openMenu('win');
  else setTimeout(() => { if (desk.active) { document.exitPointerLock?.(); } updateHtmlMenu(); setStatus(`Cume do ${world.loc.name} em ${fmtTime(player.time)}! Quedas: ${player.falls}, cristais: ${player.crystals}/${world.crystals.length}`); }, 2500);
  renderHtmlLocs();
}

function physics(dt) {
  const vr = renderer.xr.isPresenting;
  // andar
  let sx = 0, sy = 0;
  if (vr) { sx = hands[0].stick.x; sy = hands[0].stick.y; }
  else {
    if (desk.keys.has('KeyW')) sy -= 1; if (desk.keys.has('KeyS')) sy += 1;
    if (desk.keys.has('KeyA')) sx -= 1; if (desk.keys.has('KeyD')) sx += 1;
  }
  const fwd = camera.getWorldDirection(tmpV2); fwd.y = 0;
  if (fwd.lengthSq() < 1e-5) fwd.set(0, 0, -1);
  fwd.normalize();
  const right = tmpV3.set(-fwd.z, 0, fwd.x);
  const speed = desk.keys.has('ShiftLeft') ? 4 : 2.3;
  const mv = new THREE.Vector3().addScaledVector(fwd, -sy).addScaledVector(right, sx);
  if (mv.lengthSq() > 1) mv.normalize();
  mv.multiplyScalar(speed);
  player.moving = mv.length() / speed;

  const jump = vr ? (hands[1].btnB && !hands[1].prevB) : desk.keys.has('Space');
  if (jump && player.grounded && !player.sliding) { player.vel.y = 3.8; player.grounded = false; sfx('jump'); if (!vr) desk.keys.delete('Space'); }

  if (player.grounded && !player.sliding) {
    const before = rig.position.clone();
    const hp0 = headPos(new THREE.Vector3());
    const g0 = groundAt(hp0.x, hp0.z, rig.position.y).y;
    rig.position.x += mv.x * dt; rig.position.z += mv.z * dt;
    rig.updateMatrixWorld(true);
    const hp = headPos(tmpV);
    const g1 = groundAt(hp.x, hp.z, rig.position.y + 0.4);
    const n = world.normalAt(hp.x, hp.z);
    const slope = Math.acos(clamp(n.y, -1, 1)) / D2R;
    if (!g1.platform && slope > MAX_WALK && g1.y > g0 + 0.02) { rig.position.x = before.x; rig.position.z = before.z; }
  } else if (!player.sliding) {
    player.vel.x += mv.x * dt * 1.2; player.vel.z += mv.z * dt * 1.2;
  }

  player.vel.y -= 9.81 * dt;
  if (player.vel.y < -40) player.vel.y = -40;
  rig.position.addScaledVector(player.vel, dt);
  rig.updateMatrixWorld(true);
  const hp = headPos(tmpV);
  const g = groundAt(hp.x, hp.z, rig.position.y);
  const wasGrounded = player.grounded;
  if (rig.position.y <= g.y || (wasGrounded && !player.sliding && rig.position.y - g.y < 0.35 && player.vel.y <= 0)) {
    if (player.vel.y < -6) { sfx('land'); for (const h of hands) haptic(h, 0.6, 80); }
    rig.position.y = g.y;
    const n = world.normalAt(hp.x, hp.z);
    const slope = Math.acos(clamp(n.y, -1, 1)) / D2R;
    player.platform = g.platform;
    if (g.platform || slope < MAX_WALK) {
      player.grounded = true; player.sliding = false;
      player.vel.set(0, 0, 0);
      player.lastSafeY = rig.position.y;
    } else {
      // escorregando pela encosta
      player.grounded = false; player.sliding = true;
      const down = new THREE.Vector3(n.x, 0, n.z).normalize();
      const sinT = Math.sin(slope * D2R), cosT = Math.cos(slope * D2R);
      const a = 9.81 * Math.max(0.15, sinT - 0.35 * cosT);
      player.vel.y = 0;
      player.vel.x += down.x * a * dt; player.vel.z += down.z * a * dt;
    }
  } else {
    if (player.sliding && rig.position.y - g.y > 0.4) player.sliding = false;
    player.grounded = false; player.platform = null;
  }
}

function pushHeadOut() {
  if (!world) return;
  const hp = headPos(tmpV);
  const gy = world.groundH(hp.x, hp.z);
  const minClear = 0.28;
  if (hp.y < gy + minClear) {
    const n = world.normalAt(hp.x, hp.z, tmpV2);
    const pen = (gy + minClear - hp.y) * Math.max(n.y, 0.2);
    rig.position.addScaledVector(n, pen);
    rig.updateMatrixWorld(true);
  }
}

// giro (analógico direito)
let snapReady = true;
function updateTurn(dt) {
  const vr = renderer.xr.isPresenting;
  if (!vr) { rig.rotation.y = desk.yaw; camera.rotation.set(desk.pitch, 0, 0); return; }
  const x = hands[1].stick.x;
  let ang = 0;
  if (settings.snap) {
    if (Math.abs(x) > 0.7 && snapReady) { ang = -Math.sign(x) * Math.PI / 6; snapReady = false; }
    if (Math.abs(x) < 0.3) snapReady = true;
  } else ang = -x * 2.2 * dt;
  if (ang) {
    const before = headPos(new THREE.Vector3());
    rig.rotation.y += ang;
    rig.updateMatrixWorld(true);
    const after = headPos(tmpV);
    rig.position.x += before.x - after.x; rig.position.z += before.z - after.z;
    rig.updateMatrixWorld(true);
    if (!settings.snap) player.moving = Math.max(player.moving, 0.6);
  }
}

function updateMenuPointer() {
  if (!menuOpen || !renderer.xr.isPresenting) {
    for (const h of hands) if (h.raySpace) { h.raySpace.userData.laser.visible = false; h.raySpace.userData.dot.visible = false; }
    return;
  }
  let hoverId = null;
  for (const h of hands) {
    if (!h.raySpace) continue;
    const rs = h.raySpace;
    const m = rs.matrixWorld;
    raycaster.ray.origin.setFromMatrixPosition(m);
    raycaster.ray.direction.set(0, 0, -1).transformDirection(m);
    const hit = raycaster.intersectObject(menu.mesh, false)[0];
    rs.userData.laser.visible = true;
    rs.userData.laser.scale.z = hit ? hit.distance : 3;
    rs.userData.dot.visible = !!hit;
    if (hit) {
      rs.userData.dot.position.copy(hit.point);
      const id = menu.hit(hit.uv);
      if (id) hoverId = id;
      const pressed = (h.gamepad?.buttons[0]?.value || 0) > 0.6;
      if (pressed && !h.menuPrev && id) { haptic(h, 0.3, 30); menuAction(id); }
      h.menuPrev = pressed;
    } else h.menuPrev = (h.gamepad?.buttons[0]?.value || 0) > 0.6;
  }
  if (hoverId !== menu.hover) { menu.hover = hoverId; drawMenu(); }
}

function updateVisuals(dt) {
  elapsed += dt;
  const head = headPos(tmpV);
  sky.position.copy(head);
  skyU.time.value = elapsed;
  for (const h of hands) {
    setGloveCurl(h.glove, h.grip ? 1 : h.gripVal * 0.8);
    const u = h.glove.ring.material.uniforms;
    u.value.value = h.stamina;
    u.color.value.setHSL(0.33 * h.stamina, 0.75, 0.5);
    h.glove.chalkPatch.visible = h.chalk > 0.25 && !useAxe();
    h.axe.visible = useAxe() && (renderer.xr.isPresenting || desk.active);
    h.glove.inner.rotation.z = renderer.xr.isPresenting ? (h.side === 'left' ? Math.PI / 2 : -Math.PI / 2) : 0;
    h.glove.inner.rotation.x = renderer.xr.isPresenting ? 0 : 0.35;
    if (!renderer.xr.isPresenting) {
      if (h.glove.group.parent !== scene) scene.add(h.glove.group);
      h.glove.group.position.copy(h.pos);
      h.glove.group.quaternion.copy(camera.getWorldQuaternion(tmpQ));
      h.glove.group.visible = desk.active;
      if (useAxe()) {
        if (h.axe.parent !== scene) scene.add(h.axe);
        h.axe.quaternion.copy(h.glove.group.quaternion).multiply(tmpQ2.setFromEuler(tmpE.set(-0.15, h.side === 'left' ? -0.75 : 0.75, h.side === 'left' ? 0.2 : -0.2)));
        h.axe.position.copy(h.pos).sub(tmpV4.copy(AXE_TIP).applyQuaternion(h.axe.quaternion));
        h.glove.group.position.copy(h.axe.position);
      }
    } else if (h.gripSpace && h.glove.group.parent !== h.gripSpace) { h.gripSpace.add(h.glove.group); h.glove.group.position.set(0, 0, 0); h.glove.group.quaternion.identity(); h.glove.group.visible = true; }
  }
  if (world) {
    for (const c of world.crystals) if (!c.got) { c.mesh.rotation.y += dt * 2; c.mesh.position.y = c.pos.y + Math.sin(elapsed * 2 + c.pos.x) * 0.02; }
    for (const b of world.group.userData.birds || []) {
      const u = b.userData, a = elapsed * u.sp + u.ph;
      b.position.set(Math.cos(a) * u.r, u.h + Math.sin(a * 2.3) * 3, Math.sin(a) * u.r);
      b.rotation.set(0, -a, Math.sin(elapsed * 1.3 + u.ph) * 0.25);
      b.scale.y = 0.9 + Math.sin(elapsed * 7 + u.ph) * 0.6;
    }
    const f = world.group.userData.summitFlag;
    if (f) f.rotation.y = Math.sin(elapsed * 1.7) * 0.25;
    if (audio.windGain) {
      const alt = clamp((head.y + world.refElev) / 5000, 0, 1);
      const gust = 0.5 + 0.5 * Math.sin(elapsed * 0.37) * Math.sin(elapsed * 0.13 + 1);
      audio.windGain.gain.value = 0.03 + 0.06 * alt + 0.05 * gust;
      audio.windFilter.frequency.value = 300 + gust * 400;
    }
  }
  // fade
  if (fade.a !== fade.target) {
    fade.a += Math.sign(fade.target - fade.a) * dt * 4;
    if ((fade.target === 1 && fade.a >= 1) || (fade.target === 0 && fade.a <= 0)) {
      fade.a = fade.target;
      if (fade.target === 1) { const cb = fade.cb; fade.cb = null; cb && cb(); fade.target = 0; }
    }
  }
  fadeMesh.material.opacity = fade.a;
  fadeMesh.visible = fade.a > 0.001;
  vignette.material.uniforms.strength.value = lerp(vignette.material.uniforms.strength.value, settings.vignette && renderer.xr.isPresenting ? player.moving * 0.9 : 0, Math.min(1, dt * 8));
  vignette.visible = vignette.material.uniforms.strength.value > 0.01;
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) { toastPanel.mesh.visible = false; toastEl.style.display = 'none'; } }
  watchT -= dt;
  if (watchT <= 0) { watchT = 0.25; drawWatch(); updateHud(); }
  updateParticles(dt);
}
const tmpQ = new THREE.Quaternion(), tmpQ2 = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV4 = new THREE.Vector3();

function updateHud() {
  if (!desk.active || !world || renderer.xr.isPresenting) { hudEl.style.display = 'none'; return; }
  hudEl.style.display = 'block';
  const head = headPos(tmpV);
  const bar = (v) => '█'.repeat(Math.round(v * 10)).padEnd(10, '·');
  hudEl.textContent = `${world.loc.name}  ${Math.round(head.y - 1.6 + world.refElev)} m   faltam ${Math.max(0, Math.round(world.summit.y - rig.position.y))} m\n` +
    `Tempo ${fmtTime(player.time)}   Quedas ${player.falls}   Cristais ${player.crystals}/${world.crystals.length}\n` +
    `Mão esq. ${bar(hands[0].stamina)}  ${hands[0].grip ? 'AGARRADA' : ''}\nMão dir. ${bar(hands[1].stamina)}  ${hands[1].grip ? 'AGARRADA' : ''}\n` +
    `${player.sliding ? 'ESCORREGANDO!' : player.grounded ? 'no chão' : hands.some(h => h.grip) ? 'pendurado' : 'no ar'}`;
}

function frame(t, xrFrame) {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (simPaused) return;
  if (renderer.xr.isPresenting && renderer.xr.updateCamera) renderer.xr.updateCamera(camera);
  readInputs();
  if (world && !loading && (renderer.xr.isPresenting || desk.active)) {
    if (renderer.xr.isPresenting && menuOpen) {
      if (hands[0].btnB && !hands[0].prevB && menuMode !== 'loading') closeMenu();
    } else {
      updateTurn(dt);
      if (fade.target === 0 && fade.a === 0) updateGame(dt); else { computeHandPositions(); }
    }
  } else if (!renderer.xr.isPresenting) {
    // vista de apresentação no menu
    if (world) {
      const a = elapsed * 0.05;
      const r = 26;
      rig.rotation.set(0, 0, 0); camera.rotation.set(0, 0, 0);
      const c = world.start.clone().lerp(world.summit, 0.45);
      rig.position.set(c.x + Math.sin(a) * r, c.y + 4, c.z + Math.cos(a) * r);
      camera.position.set(0, 1.65, 0);
      camera.lookAt(c.x, c.y, c.z);
      camera.updateMatrixWorld();
    }
  }
  updateMenuPointer();
  updateVisuals(dt);
  if (!noRender) renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------------------------------------------------------------------------
// Menu HTML e entrada no VR
// ---------------------------------------------------------------------------
const htmlMenu = document.getElementById('menu');
const statusEl = document.getElementById('status');
const btnVR = document.getElementById('btnVR');
const btnPC = document.getElementById('btnPC');
function setStatus(m) { statusEl.textContent = m; }
function showHtmlMenu(v) {
  htmlMenu.classList.toggle('hidden', !v);
  cross.style.display = v ? 'none' : (desk.active ? 'block' : 'none');
  if (v) { desk.active = false; for (const h of hands) releaseHand(h, true); desk.mouse = [false, false]; renderHtmlLocs(); }
}
function updateHtmlMenu() { showHtmlMenu(true); }
function renderHtmlLocs() {
  const box = document.getElementById('locs');
  box.innerHTML = '';
  for (const L of LOCATIONS) {
    const d = document.createElement('div');
    d.className = 'loc' + (settings.loc === L.id ? ' sel' : '');
    const best = getBest(L.id, settings.diff);
    d.innerHTML = `<b>${L.name}</b><div class="r">${L.region}</div><div class="d">${L.desc}</div>${best ? `<div class="best">Recorde (${DIFFS[settings.diff].name}): ${fmtTime(best)}</div>` : ''}`;
    d.onclick = () => { if (settings.loc === L.id && world && world.loc.id === L.id) return; settings.loc = L.id; saveSettings(); renderHtmlLocs(); loadLocation(L.id); };
    box.appendChild(d);
  }
}
function syncHtmlOptions() {
  document.querySelectorAll('#diff button').forEach(b => b.classList.toggle('on', b.dataset.d === settings.diff));
  document.getElementById('optFree').classList.toggle('on', settings.free);
  document.getElementById('optSnap').classList.toggle('on', settings.snap);
  document.getElementById('optSnap').textContent = settings.snap ? 'Giro em passos (snap)' : 'Giro suave';
  document.getElementById('optVig').classList.toggle('on', settings.vignette);
  const ot = document.getElementById('optTool');
  ot.classList.toggle('on', useAxe());
  ot.textContent = useAxe() ? 'Piolets (golpeie a parede para cravar)' : 'Mãos nuas (só agarras)';
}
document.querySelectorAll('#diff button').forEach(b => b.onclick = () => { settings.diff = b.dataset.d; saveSettings(); syncHtmlOptions(); renderHtmlLocs(); loadLocation(settings.loc); });
document.getElementById('optFree').onclick = () => { settings.free = !settings.free; saveSettings(); syncHtmlOptions(); };
document.getElementById('optSnap').onclick = () => { settings.snap = !settings.snap; saveSettings(); syncHtmlOptions(); };
document.getElementById('optTool').onclick = () => { settings.tool = useAxe() ? 'maos' : 'piolet'; saveSettings(); syncHtmlOptions(); };
document.getElementById('optVig').onclick = () => { settings.vignette = !settings.vignette; saveSettings(); syncHtmlOptions(); };

btnPC.onclick = () => {
  initAudio();
  if (!world) { setStatus('Espere a montanha carregar…'); return; }
  desk.active = true;
  showHtmlMenu(false);
  cross.style.display = 'block';
  if (player.won) resetRun(); else setPlayerAt(player.checkpoint ? player.checkpoint.c : world.start, player.checkpoint ? player.checkpoint.yaw : world.startYaw);
  renderer.domElement.requestPointerLock?.();
};

let xrSession = null;
async function enterVR() {
  initAudio();
  if (xrSession) return;
  try {
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
    xrSession = session;
    session.addEventListener('end', () => {
      xrSession = null;
      camera.position.set(0, 1.65, 0); camera.rotation.set(0, 0, 0);
      menu.mesh.visible = false; toastPanel.mesh.visible = false;
      showHtmlMenu(true);
    });
    await renderer.xr.setSession(session);
    try { renderer.xr.setFoveation(0.6); } catch (e) { /* ignora */ }
    desk.active = false;
    htmlMenu.classList.add('hidden'); cross.style.display = 'none'; hudEl.style.display = 'none';
    camera.rotation.set(0, 0, 0);
    if (world) { if (player.won) resetRun(); else setPlayerAt(world.start, world.startYaw); closeMenu(); }
    else openMenu('loading');
  } catch (e) {
    console.error(e); setStatus('Não foi possível entrar no VR: ' + e.message);
  }
}
btnVR.onclick = enterVR;

(async () => {
  syncHtmlOptions();
  renderHtmlLocs();
  if (navigator.xr && !isDesktopForced) {
    try {
      const ok = await navigator.xr.isSessionSupported('immersive-vr');
      btnVR.disabled = !ok;
      if (!ok) btnVR.textContent = 'VR indisponível neste navegador';
    } catch (e) { btnVR.disabled = true; }
  } else { btnVR.textContent = 'VR indisponível (use o navegador do Quest)'; }
  await loadLocation(settings.loc);
})();

// API de depuração (usada nos testes automáticos)
window.__cume = {
  get world() { return world; }, player, hands, rig, camera, desk, settings, LOCATIONS, renderer, scene,
  loadLocation, setPlayerAt, tryGrab, releaseHand, respawn, menuAction, openMenu, drawMenu, axeContact,
  stepSim(dt) { readInputs(); updateTurn(dt); if (fade.target === 0 && fade.a === 0) updateGame(dt); else computeHandPositions(); updateVisuals(dt); },
  get menuOpen() { return menuOpen; },
  pause(v) { simPaused = v; },
};
