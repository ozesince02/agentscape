// The "noise", "bump" and "shine" pictures. They are calculated at startup from
// random numbers, so there is nothing to download.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';

const SIZE = 512;

// Smooth random values that repeat without a seam.
function layer(freq, seed) {
  const rnd = mulberry32(seed);
  const grid = new Float32Array(freq * freq);
  for (let i = 0; i < grid.length; i++) grid[i] = rnd();
  const out = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    const gy = (y / SIZE) * freq, y0 = Math.floor(gy), ty = gy - y0, sy = ty * ty * (3 - 2 * ty);
    const r0 = (y0 % freq) * freq, r1 = ((y0 + 1) % freq) * freq;
    for (let x = 0; x < SIZE; x++) {
      const gx = (x / SIZE) * freq, x0 = Math.floor(gx), tx = gx - x0, sx = tx * tx * (3 - 2 * tx);
      const a = x0 % freq, b = (x0 + 1) % freq;
      const top = grid[r0 + a] + (grid[r0 + b] - grid[r0 + a]) * sx;
      const bot = grid[r1 + a] + (grid[r1 + b] - grid[r1 + a]) * sx;
      out[y * SIZE + x] = top + (bot - top) * sy;
    }
  }
  return out;
}

function fbm(freqs, seed, ridged = false) {
  const out = new Float32Array(SIZE * SIZE);
  let amp = 0.5, sum = 0;
  freqs.forEach((fr, i) => {
    const l = layer(fr, seed + i * 17);
    for (let k = 0; k < out.length; k++) out[k] += amp * (ridged ? 1 - Math.abs(l[k] * 2 - 1) : l[k]);
    sum += amp;
    amp *= 0.55;
  });
  for (let k = 0; k < out.length; k++) out[k] /= sum;
  return out;
}

function texture(data) {
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

export function makeTextures() {
  const soft = fbm([4, 9, 19, 41, 83], 7);
  const ridge = fbm([5, 11, 23, 53, 109], 91, true);
  const patch = fbm([6, 13, 29, 61], 301);
  const n = SIZE * SIZE;
  const height = new Float32Array(n);
  for (let i = 0; i < n; i++) height[i] = soft[i] * 0.55 + ridge[i] * 0.45;

  // R: height, G: shine pattern, B: fine grain
  const noise = new Uint8Array(n * 4);
  // A normal map stores which way each point leans as a color.
  const normal = new Uint8Array(n * 4);
  const at = (x, y) => height[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x, k = i * 4;
      noise[k] = height[i] * 255;
      noise[k + 1] = Math.min(255, Math.max(0, (patch[i] - 0.5) * 2.2 + 0.5) * 255);
      noise[k + 2] = ridge[i] * 255;
      noise[k + 3] = 255;
      const dx = (at(x - 1, y) - at(x + 1, y)) * 16, dy = (at(x, y - 1) - at(x, y + 1)) * 16;
      const l = Math.hypot(dx, dy, 1);
      normal[k] = (dx / l) * 127.5 + 127.5;
      normal[k + 1] = (dy / l) * 127.5 + 127.5;
      normal[k + 2] = (1 / l) * 127.5 + 127.5;
      normal[k + 3] = 255;
    }
  }
  return { noise: texture(noise), normal: texture(normal), data: { noise, normal } };
}

// Small previews for the Look Lab, so people can see the pictures being used.
export function swatch(data, kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const img = g.createImageData(128, 128);
  const src = kind === 'normal' ? data.normal : data.noise;
  const ch = kind === 'rough' ? 1 : 0;
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const s = (y * 2 * SIZE + x * 2) * 4, d = (y * 128 + x) * 4;
      for (let j = 0; j < 3; j++) img.data[d + j] = kind === 'normal' ? src[s + j] : src[s + ch];
      img.data[d + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}
