import * as THREE from 'three';
import { surface } from './look/surface.js';

export function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
export const easeOutBack = (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

// ---- The floating slab of mountain ground ----
export const SLAB_R = 15;

export function edgeRadius(theta) {
  return SLAB_R + 1.3 * Math.sin(3 * theta + 1.1) + 0.8 * Math.sin(5 * theta + 0.3) + 0.5 * Math.sin(9 * theta + 2.0);
}

// Ground height. Flat where people walk, hummocky near the rim, higher at the back.
export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  const R = edgeRadius(Math.atan2(z, x));
  const t = smoothstep(R * 0.62, R * 0.98, r);
  if (t <= 0) return 0;
  const bumps = 0.5 * Math.sin(x * 0.7 + 1.3) * Math.cos(z * 0.6 + 0.4) + 0.35 * Math.sin(x * 1.7 + z * 1.3);
  const back = Math.max(0, -z / R) * 1.6;
  return t * (0.35 + back + bumps * 0.45);
}

// ---- Materials ----
let gradientMap = null;
export function toonGradient() {
  if (!gradientMap) {
    const data = new Uint8Array([90, 170, 255]);
    gradientMap = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
    gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter;
    gradientMap.needsUpdate = true;
  }
  return gradientMap;
}

const toonCache = new Map();
export function toonMat(color) {
  if (!toonCache.has(color)) toonCache.set(color, new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() }));
  return toonCache.get(color);
}

const flatCache = new Map();
export function flatMat(color, kind = 'plain') {
  const key = `${kind}-${color}`;
  if (!flatCache.has(key)) flatCache.set(key, surface({ color }, kind));
  return flatCache.get(key);
}

const outlineMat = new THREE.MeshBasicMaterial({ color: 0x2b1d18, side: THREE.BackSide });
export function withOutline(mesh, scale = 1.12) {
  const o = new THREE.Mesh(mesh.geometry, outlineMat);
  o.scale.setScalar(scale);
  o.raycast = () => {};
  mesh.add(o);
  return mesh;
}

// Soft round sprite texture for smoke and glows.
let softTex = null;
export function softTexture() {
  if (!softTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.5, 'rgba(255,255,255,0.45)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    softTex = new THREE.CanvasTexture(c);
    softTex.colorSpace = THREE.SRGBColorSpace;
  }
  return softTex;
}

// Rising smoke puffs from a point.
export class Smoke {
  constructor(parent, origin, { count = 14, color = 0xdddddd, size = 0.9, rise = 3.5, spread = 0.5, life = 4 } = {}) {
    this.origin = origin.clone();
    this.opts = { size, rise, spread, life };
    this.enabled = true;
    this.color = new THREE.Color(color);
    this.puffs = [];
    for (let i = 0; i < count; i++) {
      const m = new THREE.SpriteMaterial({ map: softTexture(), color, transparent: true, depthWrite: false, opacity: 0 });
      const s = new THREE.Sprite(m);
      s.userData.age = (i / count) * life;
      s.userData.seed = Math.random() * 10;
      parent.add(s);
      this.puffs.push(s);
    }
  }
  // dark: 0 by day, 1 at night. Smoke does not shine by itself.
  update(dt, strength = 1, dark = 0) {
    const { size, rise, spread, life } = this.opts;
    for (const s of this.puffs) {
      s.userData.age += dt;
      if (s.userData.age > life) { s.userData.age -= life; s.userData.seed = Math.random() * 10; }
      const k = s.userData.age / life;
      const sd = s.userData.seed;
      s.position.set(
        this.origin.x + Math.sin(sd + k * 3) * spread * k + k * 0.8,
        this.origin.y + k * rise,
        this.origin.z + Math.cos(sd * 1.3 + k * 2) * spread * k,
      );
      s.scale.setScalar(size * (0.4 + k * 1.6));
      s.material.color.copy(this.color).multiplyScalar(1 - dark * 0.75);
      s.material.opacity = this.enabled ? Math.sin(Math.PI * k) * 0.55 * strength : 0;
    }
  }
}
