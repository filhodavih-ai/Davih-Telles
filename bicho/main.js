// Menu da Bicharada: escolhe o bicho, a partida e o modo (VR, 3D no PC ou 2D)
import { ANIMALS, HATS, MODS, loadCfg, saveCfg, animalById, drawAnimal2D, initAudio } from './common.js';
import { start2D } from './game2d.js';

const cfg = loadCfg();
const $ = (id) => document.getElementById(id);
const game3d = import('./game3d.js');   // já vai carregando o 3D enquanto você escolhe

// bichos
const grid = $('animals');
for (const a of ANIMALS) {
  const b = document.createElement('button');
  b.innerHTML = `${a.emoji}<small>${a.name}</small>`; b.dataset.id = a.id;
  b.onclick = () => { cfg.animal = a.id; cfg.color = ''; sync(); };
  grid.appendChild(b);
}
for (const h of HATS) $('hat').add(new Option(h.name, h.id));
for (let n = 1; n <= 9; n++) $('bots').add(new Option(`${n + 1} (você + ${n})`, n));
for (const m of MODS) {
  const l = document.createElement('label');
  l.innerHTML = `<input type="checkbox" value="${m.id}"><span>${m.name}<small>${m.desc}</small></span>`;
  l.querySelector('input').onchange = (e) => { cfg.mods = cfg.mods.filter((x) => x !== m.id); if (e.target.checked) cfg.mods.push(m.id); saveCfg(cfg); };
  $('mods').appendChild(l);
}
$('color').oninput = (e) => { cfg.color = e.target.value; sync(); };
$('colorReset').onclick = () => { cfg.color = ''; sync(); };
$('hat').onchange = (e) => { cfg.hat = e.target.value; sync(); };
$('name').oninput = (e) => { cfg.name = e.target.value.trim() || 'Você'; saveCfg(cfg); };
for (const k of ['mode', 'bots', 'minutes', 'turn', 'light']) $(k).onchange = (e) => {
  const v = e.target.value; cfg[k] = k === 'bots' || k === 'minutes' ? +v : k === 'light' ? v === '1' : v; saveCfg(cfg);
};

function sync() {
  const a = animalById(cfg.animal);
  grid.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.id === a.id));
  $('color').value = cfg.color || a.color; $('hat').value = cfg.hat; $('name').value = cfg.name === 'Você' ? '' : cfg.name;
  $('name').placeholder = 'Você';
  $('mode').value = cfg.mode; $('bots').value = cfg.bots; $('minutes').value = cfg.minutes; $('turn').value = cfg.turn; $('light').value = cfg.light ? '1' : '0';
  $('mods').querySelectorAll('input').forEach((i) => (i.checked = cfg.mods.includes(i.value)));
  saveCfg(cfg);
}
// prévia animada do bicho
const pv = $('preview').getContext('2d');
function preview(t) {
  const a = animalById(cfg.animal), look = { animal: a, color: cfg.color || a.color, hat: cfg.hat };
  pv.clearRect(0, 0, 240, 280);
  pv.fillStyle = '#5aa94e'; pv.fillRect(0, 236, 240, 44);
  const ph = t / 300, arms = [0, Math.PI].map((o) => [0.3 + Math.sin(ph + o) * 0.6, 0.78 - Math.max(0, Math.cos(ph + o)) * 0.3]);
  drawAnimal2D(pv, 112, 236 - 0.82 * 52 - Math.abs(Math.sin(ph)) * 4, 52, look, 1, arms);
  if (document.body.classList.contains('playing')) return;
  requestAnimationFrame(preview);
}
sync(); requestAnimationFrame(preview);

// ---------------------------------------------------------------------------
// Começar
// ---------------------------------------------------------------------------
const hud = $('hud'), pause = $('pause');
function enterGame() { document.body.classList.add('playing'); $('menu').style.display = 'none'; initAudio(); scrollTo(0, 0); }
const backToMenu = () => location.reload();
$('toMenu').onclick = backToMenu;

$('btn2D').onclick = () => { enterGame(); start2D(cfg, { onExit: backToMenu }); };
$('btn3D').onclick = async () => {
  const mod = await game3d; enterGame(); hud.style.display = 'block';
  const g = mod.start3D(cfg, { hud: (t) => (hud.textContent = t), onPause: (p) => { pause.style.display = p ? 'flex' : 'none'; g.pause(p); } });
  $('resume').onclick = () => g.renderer.domElement.requestPointerLock?.();
};

const SITE = 'https://filhodavih-ai.github.io/Davih-Telles/bicho/';
const statusEl = $('status');
const isQuest = /OculusBrowser|Quest|Oculus/i.test(navigator.userAgent);
function vrProblem() {
  if (!window.isSecureContext) return `O VR só funciona por https. Abra no navegador do Quest: ${SITE}`;
  if (!navigator.xr) return isQuest ? 'Abra no app "Navegador" do Quest (Meta Quest Browser).' : `Aqui não tem VR. No Quest, abra o Navegador e entre em: ${SITE}  (ou jogue em 2D / 3D no PC)`;
  return '';
}
$('btnVR').onclick = async () => {
  initAudio();
  const prob = vrProblem();
  if (prob) { statusEl.textContent = prob; return; }
  statusEl.textContent = 'Abrindo o VR…';
  let session = null, err = null;
  for (const o of [{ optionalFeatures: ['local-floor', 'bounded-floor'] }, { optionalFeatures: ['local-floor'] }, {}]) {
    try { session = await navigator.xr.requestSession('immersive-vr', o); break; } catch (e) { err = e; }
  }
  if (!session) { statusEl.textContent = `O VR não abriu. Feche outras abas em VR e tente de novo. (${err?.name || 'erro'})`; return; }
  const mod = await game3d;
  enterGame(); statusEl.textContent = '';
  mod.start3D(cfg, { session });
  session.addEventListener('end', backToMenu);
};
(async () => {
  if (vrProblem()) { $('btnVR').textContent = 'Entrar no VR (abra no Quest)'; return; }
  try { if (!(await navigator.xr.isSessionSupported('immersive-vr')) && !isQuest) $('btnVR').textContent = 'Entrar no VR (abra no Quest)'; } catch (e) { /* tenta ao tocar */ }
})();
