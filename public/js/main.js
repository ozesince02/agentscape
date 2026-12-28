import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { Sky } from './sky.js';
import { World } from './world.js';
import { Teahouse } from './teahouse.js';
import { Nav } from './nav.js';
import { Workers } from './workers.js';
import { Hud } from './hud.js';
import { connect } from './net.js';
import { Look } from './look/look.js';
import { Lab } from './look/lab.js';

const container = document.getElementById('scene');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
container.appendChild(renderer.domElement);

const labels = new CSS2DRenderer();
labels.setSize(window.innerWidth, window.innerHeight);
labels.domElement.className = 'labels';
container.appendChild(labels.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.5, 2600);
camera.position.set(27.3, 13.7, 28.3);

// Lens shift: keep the camp in the lower part of the frame so the sky and
// peaks show above it. Looking from higher up, the camp moves back to the middle.
let lensKey = '';
let centered = 0; // 1 in the Look Lab close-ups, where the subject belongs in the middle
function updateLens(dt) {
  centered += ((lab.shot ? 1 : 0) - centered) * (1 - Math.exp(-dt * 4));
  const pitch = Math.PI / 2 - controls.getPolarAngle();
  const t = THREE.MathUtils.clamp((pitch - 0.25) / (0.9 - 0.25), 0, 1);
  const f = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.7, 0.54, t), 0.48, centered); // where the target sits, from the top
  const w = window.innerWidth, h = window.innerHeight;
  const key = `${f.toFixed(3)}-${w}-${h}`;
  if (key === lensKey) return;
  lensKey = key;
  camera.setViewOffset(w, h * 2 * f, 0, 0, w, h);
}

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.4, -1);
controls.enableDamping = true;
controls.enablePan = false;
controls.minDistance = 22;
controls.maxDistance = 80;
controls.minPolarAngle = 0.3;
controls.maxPolarAngle = 1.38;
controls.rotateSpeed = 0.5;
controls.autoRotateSpeed = 0.18;
// Narrow windows: start further back so the whole camp fits.
const fit = Math.max(1, 1.6 / camera.aspect);
camera.position.sub(controls.target).multiplyScalar(fit).add(controls.target);
let lastInput = performance.now();
controls.addEventListener('start', () => { lastInput = performance.now(); controls.autoRotate = false; });

const sky = new Sky(scene);
const world = new World(scene);
const teahouse = new Teahouse(scene, world);
const nav = new Nav([...world.obstacles, teahouse.rect, ...teahouse.cairnRects]);
const workers = new Workers({ scene, nav, world, teahouse, camera });
const hud = new Hud({ teahouse, workers });
const look = new Look({ renderer, scene, camera, sky, world, teahouse });
const lab = new Lab({ look, hud, controls, camera });

connect(
  (msg) => {
    if (msg.type === 'snapshot') { workers.sync(msg); hud.setStones(msg.stones); }
    else if (msg.type === 'task_done') workers.taskDone(msg);
  },
  (ok) => hud.setConnected(ok),
);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  labels.setSize(window.innerWidth, window.innerHeight);
  look.resize();
});

const clock = new THREE.Clock();
let hudTimer = 0;
let simTime = 0;

// Advance the camp by `elapsed` seconds, in small steps so walking stays smooth.
function simulate(elapsed) {
  if (elapsed <= 0) return;
  let left = Math.min(elapsed, 30);
  let env;
  const date = hud.currentDate();
  do {
    const dt = Math.min(left, 0.1);
    left -= dt;
    simTime += dt;
    env = sky.update(date, hud.location.lat, hud.location.lng, camera);
    world.update(dt, simTime, env);
    teahouse.update(dt, simTime, env);
    workers.update(dt, simTime);
    hudTimer -= dt;
  } while (left > 1e-6);
  look.update(Math.min(elapsed, 0.5), simTime, env, hud.location.id);
  if (hudTimer <= 0) { hud.update(env, date); hudTimer = 0.25; }
}

function render(dt) {
  // Drift slowly around the camp after two idle minutes.
  if (!lab.shot && !controls.autoRotate && performance.now() - lastInput > 120000) controls.autoRotate = true;
  lab.update(dt);
  controls.update();
  updateLens(dt);
  camera.updateMatrixWorld();
  look.render(dt);
  labels.render(scene, camera);
}

// On slower graphics cards, draw fewer pixels until it runs smoothly.
const SHARPNESS = [2, 1.5, 1.25, 1, 0.8].filter((s, i, a) => s <= Math.min(window.devicePixelRatio, 2) || i === a.length - 1);
let sharp = -1, slow = 0, seen = 0;
function keepSmooth(real, limit) {
  if (real > 0.25) return; // coming back from a hidden tab
  seen++;
  if (seen < 90) return; // the first frames are always slow
  slow = slow * 0.97 + (real > limit ? 0.03 : 0);
  if (slow < 0.7) return;
  if (sharp + 1 >= SHARPNESS.length) return;
  sharp++;
  if (SHARPNESS[sharp] >= renderer.getPixelRatio()) sharp++;
  if (sharp >= SHARPNESS.length) return;
  renderer.setPixelRatio(SHARPNESS[sharp]);
  look.resize();
  slow = 0;
  seen = 0;
}

// Full speed while someone is using the page, about 30 frames a second when it
// is just sitting there, so it can stay open all day without heating the laptop.
let lastUse = performance.now();
for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown']) window.addEventListener(type, () => { lastUse = performance.now(); }, { passive: true });
let lastDraw = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const idle = now - lastUse > 8000 && !lab.shot && !lab.move;
  if (now - lastDraw < (idle ? 30 : 14)) return;
  lastDraw = now;
  const real = clock.getDelta();
  const dt = Math.min(real, 0.1);
  simulate(dt);
  render(dt);
  keepSmooth(real, idle ? 1 / 24 : 1 / 34);
}
requestAnimationFrame(frame);

// Browsers pause animation frames in hidden tabs and minimized windows.
// Keep the camp going (about once a second) so stones still get placed.
setInterval(() => {
  if (!document.hidden) return;
  const real = clock.getDelta();
  simulate(real);
  render(real);
}, 1000);
document.addEventListener('visibilitychange', () => clock.getDelta());

// Handy for debugging in the browser console.
window.__camp = { scene, camera, controls, sky, world, teahouse, workers, hud, renderer, look, lab, tick: (s = 0.1) => { simulate(s); render(s); } };
