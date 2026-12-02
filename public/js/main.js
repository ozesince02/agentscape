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

const container = document.getElementById('scene');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
function updateLens() {
  const pitch = Math.PI / 2 - controls.getPolarAngle();
  const t = THREE.MathUtils.clamp((pitch - 0.25) / (0.9 - 0.25), 0, 1);
  const f = THREE.MathUtils.lerp(0.7, 0.54, t); // where the target sits, from the top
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
});

const clock = new THREE.Clock();
let hudTimer = 0;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;
  const date = hud.currentDate();
  const env = sky.update(date, hud.location.lat, hud.location.lng, camera);
  world.update(dt, t, env);
  teahouse.update(dt, t, env);
  workers.update(dt, t);
  hudTimer -= dt;
  if (hudTimer <= 0) { hud.update(env, date); hudTimer = 0.25; }
  // Drift slowly around the camp after two idle minutes.
  if (!controls.autoRotate && performance.now() - lastInput > 120000) controls.autoRotate = true;
  controls.update();
  updateLens();
  renderer.render(scene, camera);
  labels.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();

// Handy for debugging in the browser console.
window.__camp = { scene, camera, controls, sky, world, teahouse, workers, hud, renderer };
