// The floating mountain slab, the peaks around it, the sea of clouds and the camp props.
import * as THREE from 'three';
import { mulberry32, hash2, heightAt, edgeRadius, flatMat, Smoke, softTexture, smoothstep } from './util.js';
import { surface } from './look/surface.js';
import { U } from './look/uniforms.js';
import { Lake, lakeDistance } from './look/lake.js';

const rnd = mulberry32(42);
const R = (a, b) => a + rnd() * (b - a);
const V = (x, z, y = null) => new THREE.Vector3(x, y ?? heightAt(x, z), z);

// ---------- Geometry helpers ----------
function triGeometry(positions, colors) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

function pushTri(pos, col, a, b, c, color, wantUp = null) {
  // Optionally fix the winding so the face points the way we want.
  if (wantUp) {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    if (n.dot(wantUp) < 0) [b, c] = [c, b];
  }
  pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  for (let i = 0; i < 3; i++) col.push(color.r, color.g, color.b);
}

// ---------- Slab ----------
function buildSlab() {
  const SEG = 72, RINGS = 11;
  const grid = [];
  for (let i = 0; i <= RINGS; i++) {
    grid.push([]);
    for (let j = 0; j < SEG; j++) {
      const th = (j / SEG) * Math.PI * 2;
      const Rr = edgeRadius(th);
      const r = (Rr * i) / RINGS;
      const jit = i > 0 && i < RINGS ? 0.35 : 0;
      const x = Math.cos(th) * r + (hash2(i, j) - 0.5) * jit;
      const z = Math.sin(th) * r + (hash2(j, i) - 0.5) * jit;
      grid[i].push(new THREE.Vector3(x, heightAt(x, z), z));
    }
  }
  const pos = [], col = [];
  const up = new THREE.Vector3(0, 1, 0);
  const grassA = new THREE.Color(0x8c9a58), grassB = new THREE.Color(0x9f9a5e), dirt = new THREE.Color(0xa38862), snow = new THREE.Color(0xf2f5fa);
  const c = new THREE.Color();
  for (let i = 0; i < RINGS; i++) {
    for (let j = 0; j < SEG; j++) {
      const j2 = (j + 1) % SEG;
      const a = grid[i][j], b = grid[i][j2], cc = grid[i + 1][j], d = grid[i + 1][j2];
      for (const [p, q, r] of [[a, cc, d], [a, d, b]]) {
        const mx = (p.x + q.x + r.x) / 3, mz = (p.z + q.z + r.z) / 3;
        const rr = Math.hypot(mx, mz) / edgeRadius(Math.atan2(mz, mx));
        const h = hash2(mx * 1.3, mz * 1.7);
        c.copy(grassA).lerp(grassB, h);
        c.lerp(dirt, smoothstep(0.75, 1.0, rr) * 0.6);
        if (rr > 0.72 && hash2(Math.floor(mx / 2.5), Math.floor(mz / 2.5)) > 0.8) c.copy(snow);
        // A bare earth patch where the camp works.
        if (rr < 0.45 && h > 0.55) c.lerp(dirt, 0.35);
        pushTri(pos, col, p, q, r, c, up);
      }
    }
  }
  // Rocky underside, tapering to a point.
  const layers = [
    { f: 1.0, y: null }, { f: 0.95, y: -1.4 }, { f: 0.8, y: -3.8 }, { f: 0.58, y: -6.8 }, { f: 0.33, y: -10 }, { f: 0.0, y: -14 },
  ];
  const ring = layers.map((L, k) =>
    Array.from({ length: SEG }, (_, j) => {
      if (k === 0) return grid[RINGS][j];
      const th = (j / SEG) * Math.PI * 2;
      const r = edgeRadius(th) * L.f * (1 + (hash2(j, k * 3.1) - 0.5) * 0.12);
      return new THREE.Vector3(Math.cos(th) * r, L.y + (hash2(k, j) - 0.5) * 1.2, Math.sin(th) * r);
    }),
  );
  const rocks = [0x80746a, 0x6f655b, 0x8d8172, 0x5f564d, 0x4e463f].map((h) => new THREE.Color(h));
  for (let k = 0; k < layers.length - 1; k++) {
    for (let j = 0; j < SEG; j++) {
      const j2 = (j + 1) % SEG;
      const a = ring[k][j], b = ring[k][j2], cc = ring[k + 1][j], d = ring[k + 1][j2];
      const out = new THREE.Vector3(a.x + b.x, 0, a.z + b.z).normalize();
      c.copy(rocks[Math.min(k + Math.floor(hash2(j, k) * 2), rocks.length - 1)]);
      pushTri(pos, col, a, cc, d, c, out);
      if (k < layers.length - 2) pushTri(pos, col, a, d, b, c, out);
      else pushTri(pos, col, a, d, b, c, out);
    }
  }
  const mesh = new THREE.Mesh(triGeometry(pos, col), surface({ vertexColors: true }, 'ground'));
  mesh.receiveShadow = true;
  return mesh;
}

// ---------- Peaks ----------
function buildPeaks() {
  const rockPos = [], rockCol = [], snowPos = [], snowCol = [];
  const rockC = [0x6f6b78, 0x7b7684, 0x625f6c].map((h) => new THREE.Color(h));
  const white = new THREE.Color(0xffffff);
  const m = new THREE.Matrix4();

  function peak(x, z, radius, height, baseY, seed) {
    const segs = 7 + (seed % 3);
    const g = new THREE.ConeGeometry(radius, height, segs, 5, true);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      const k = (vy + height / 2) / height; // 0 bottom .. 1 top
      const n = hash2(Math.round(vx * 10) + seed, Math.round(vz * 10) + Math.round(vy * 10));
      const n2 = hash2(Math.round(vz * 10) - seed, Math.round(vy * 7));
      if (k < 0.99) {
        p.setX(i, vx * (0.8 + n * 0.45) + (n2 - 0.5) * radius * 0.15);
        p.setZ(i, vz * (0.8 + n2 * 0.45) + (n - 0.5) * radius * 0.15);
        p.setY(i, vy + (n - 0.5) * height * 0.06);
      } else {
        p.setX(i, vx + (n - 0.5) * radius * 0.2);
      }
    }
    const ng = g.toNonIndexed();
    m.makeTranslation(x, baseY + height / 2, z);
    ng.applyMatrix4(m);
    const q = ng.attributes.position;
    const snowLine = baseY + height * (0.5 + (seed % 5) * 0.04);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < q.count; i += 3) {
      a.fromBufferAttribute(q, i); b.fromBufferAttribute(q, i + 1); c.fromBufferAttribute(q, i + 2);
      const cy = (a.y + b.y + c.y) / 3;
      const jag = (hash2(a.x + i, c.z) - 0.5) * height * 0.18;
      if (cy > snowLine + jag) {
        pushTri(snowPos, snowCol, a, b, c, white.clone().multiplyScalar(0.92 + hash2(i, seed) * 0.08));
      } else {
        pushTri(rockPos, rockCol, a, b, c, rockC[(i / 3 + seed) % 3]);
      }
    }
  }

  let seed = 1;
  function cluster(angle, dist, height, baseY, width = 1) {
    const x = Math.cos(angle) * dist, z = Math.sin(angle) * dist;
    peak(x, z, height * 0.42 * width, height, baseY, seed++);
    const n = 1 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const a2 = angle + R(-0.12, 0.12), d2 = dist + R(-12, 12);
      const h2 = height * R(0.45, 0.75);
      peak(Math.cos(a2) * d2, Math.sin(a2) * d2, h2 * 0.5, h2, baseY, seed++);
    }
  }
  // Near ring
  for (let i = 0; i < 18; i++) cluster((i / 18) * Math.PI * 2 + R(-0.08, 0.08), R(125, 165), R(38, 60), -26);
  // Far ring, taller
  for (let i = 0; i < 16; i++) cluster((i / 16) * Math.PI * 2 + 0.2 + R(-0.08, 0.08), R(250, 320), R(75, 110), -36);
  // A tall, pointed hero peak behind the camp (north).
  peak(-60, -215, 26, 98, -30, 99);
  peak(-30, -230, 22, 74, -30, 98);

  const rock = new THREE.Mesh(triGeometry(rockPos, rockCol), surface({ vertexColors: true }, 'cliff'));
  const snowMat = surface({ vertexColors: true, emissive: 0x000000 }, 'snow');
  const snow = new THREE.Mesh(triGeometry(snowPos, snowCol), snowMat);
  const group = new THREE.Group();
  group.add(rock, snow);
  return { group, snowMat };
}

// ---------- Sea of clouds ----------
function buildClouds() {
  const group = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1400, 48), surface({ color: 0xdfe5ee, flatShading: false }, 'cloud'));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -24;
  group.add(floor);

  const geo = new THREE.IcosahedronGeometry(1, 1);
  const mat = surface({ color: 0xe9eef5 }, 'cloud');
  const count = 300;
  const puffs = new THREE.InstancedMesh(geo, mat, count);
  const o = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    const d = 24 + Math.pow(rnd(), 0.7) * 300;
    o.position.set(Math.cos(a) * d, R(-25, -20), Math.sin(a) * d);
    const s = R(2.5, 6) * (1 + d / 150);
    o.scale.set(s * R(1, 1.8), s * R(0.35, 0.6), s * R(1, 1.6));
    o.rotation.y = rnd() * Math.PI;
    o.updateMatrix();
    puffs.setMatrixAt(i, o.matrix);
  }
  group.add(puffs);
  return group;
}

// ---------- Props ----------
function pine(x, z, h) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, h * 0.3, 5), flatMat(0x6b4a33, 'wood'));
  trunk.position.y = h * 0.15;
  g.add(trunk);
  const greens = [0x2f5a3c, 0x376843, 0x2a5236];
  for (let i = 0; i < 3; i++) {
    const r = h * (0.36 - i * 0.08);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h * 0.42, 6), flatMat(greens[i], 'leaf'));
    cone.position.y = h * (0.38 + i * 0.2);
    cone.rotation.y = rnd() * 3;
    cone.castShadow = true;
    g.add(cone);
  }
  trunk.castShadow = true;
  g.position.copy(V(x, z));
  return g;
}

function rhodo(x, z, s) {
  const g = new THREE.Group();
  const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7 * s, 0), flatMat(0x3f6b3a, 'leaf'));
  bush.position.y = 0.45 * s;
  bush.scale.y = 0.8;
  bush.castShadow = true;
  g.add(bush);
  const blooms = [0xd6336c, 0xe8597f, 0xc92a5a];
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13 * s, 0), flatMat(blooms[i % 3], 'leaf'));
    const v = new THREE.Vector3().randomDirection();
    v.y = Math.abs(v.y) * 0.8 + 0.2;
    b.position.copy(v.multiplyScalar(0.62 * s)).add(new THREE.Vector3(0, 0.45 * s, 0));
    g.add(b);
  }
  g.position.copy(V(x, z));
  return g;
}

function rock(x, z, s, color = 0x8a8278) {
  const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), flatMat(color, 'stone'));
  m.position.copy(V(x, z)).add(new THREE.Vector3(0, s * 0.35, 0));
  m.scale.set(1, R(0.5, 0.8), R(0.8, 1.2));
  m.rotation.set(rnd(), rnd() * 3, rnd());
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.group.add(buildSlab());
    const peaks = buildPeaks();
    this.snowMat = peaks.snowMat;
    scene.add(peaks.group);
    this.clouds = buildClouds();
    scene.add(this.clouds);

    // Key places on the slab.
    this.firePos = V(5.6, 5.2);
    this.pilePos = V(-6.6, 2.4);
    this.tablePos = V(-3.0, 4.4);
    this.lookoutPos = V(9.6, -5.4);
    this.tentPos = V(-7.3, 6.2);
    this.entry = V(2.6, 13.0);
    this.poles = [V(-10.6, 0.6), V(11.0, 1.4), V(1.8, -11.4)];

    this.obstacles = [];
    this.addCampfire();
    this.addStonePile();
    this.addTable();
    this.addLookout();
    this.addTrail();
    this.addPoles();
    this.addNature();
    this.addTent();
    this.lake = new Lake(this.group);
    this.rect(U.uLake.value.x, U.uLake.value.y, U.uLake.value.z - 0.1, U.uLake.value.w - 0.1);
    this.buildSpots();
  }

  rect(cx, cz, hw, hd) {
    this.obstacles.push({ minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd });
  }

  addCampfire() {
    const g = new THREE.Group();
    g.position.copy(this.firePos);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), flatMat(0x77706a, 'stone'));
      s.position.set(Math.cos(a) * 0.55, 0.1, Math.sin(a) * 0.55);
      s.castShadow = true;
      g.add(s);
    }
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.9, 5), flatMat(0x5a3b26, 'wood'));
      log.rotation.z = Math.PI / 2;
      log.rotation.y = (i / 3) * Math.PI;
      log.position.y = 0.12;
      g.add(log);
    }
    const flameMat1 = new THREE.MeshBasicMaterial({ color: 0xff7a1a });
    const flameMat2 = new THREE.MeshBasicMaterial({ color: 0xffd23f });
    this.flames = [];
    for (const [r, h, mat, x, z] of [[0.32, 0.9, flameMat1, 0, 0], [0.2, 0.6, flameMat2, 0.05, 0.03], [0.18, 0.55, flameMat1, -0.15, 0.1], [0.15, 0.5, flameMat1, 0.14, -0.12]]) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), mat);
      f.position.set(x, 0.15 + h / 2, z);
      f.userData.h = h;
      g.add(f);
      this.flames.push(f);
    }
    this.fireLight = new THREE.PointLight(0xff8a3a, 0, 16, 1.6);
    this.fireLight.position.set(0, 1.0, 0);
    g.add(this.fireLight);
    // Log benches
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const bench = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.5, 6), flatMat(0x7a5536, 'wood'));
      bench.rotation.z = Math.PI / 2;
      bench.rotation.y = -a;
      bench.position.set(Math.cos(a) * 2.05, 0.18, Math.sin(a) * 2.05);
      bench.castShadow = true;
      g.add(bench);
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture(), color: 0xff8a3a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    glow.scale.setScalar(4);
    glow.position.y = 0.6;
    g.add(glow);
    this.fireGlow = glow;
    this.group.add(g);
    this.fireSmoke = new Smoke(this.group, this.firePos.clone().add(new THREE.Vector3(0, 1.0, 0)), { count: 10, color: 0xbbbbbb, size: 0.7, rise: 3, life: 3.5 });
    this.rect(this.firePos.x, this.firePos.z, 0.8, 0.8);
  }

  addStonePile() {
    const g = new THREE.Group();
    g.position.copy(this.pilePos);
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const colors = [0x948b7f, 0xa39a8c, 0x857c71, 0xb0a594];
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Mesh(geo, flatMat(colors[i % 4], 'stone'));
      const layer = i < 14 ? 0 : i < 22 ? 1 : 2;
      const a = rnd() * Math.PI * 2, d = rnd() * (1.1 - layer * 0.35);
      s.scale.set(R(0.6, 0.9), 0.4, R(0.4, 0.5));
      s.position.set(Math.cos(a) * d, 0.2 + layer * 0.38, Math.sin(a) * d);
      s.rotation.set(R(-0.1, 0.1), rnd() * 3, R(-0.1, 0.1));
      s.castShadow = s.receiveShadow = true;
      g.add(s);
    }
    // A chisel block and a wheelbarrow-ish crate
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.6, 0.8), flatMat(0x6e6660, 'stone'));
    block.position.set(1.5, 0.3, -0.6);
    block.castShadow = true;
    g.add(block);
    this.group.add(g);
    this.rect(this.pilePos.x, this.pilePos.z, 1.3, 1.3);
  }

  addTable() {
    const g = new THREE.Group();
    g.position.copy(this.tablePos);
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.8), flatMat(0x8a6240, 'wood'));
    top.position.y = 0.8;
    top.castShadow = true;
    g.add(top);
    for (const [x, z] of [[-0.6, -0.32], [0.6, -0.32], [-0.6, 0.32], [0.6, 0.32]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 0.08), flatMat(0x6b4a30, 'wood'));
      leg.position.set(x, 0.4, z);
      g.add(leg);
    }
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.01, 0.6), flatMat(0xf3ead2));
    paper.position.y = 0.85;
    paper.rotation.y = 0.1;
    g.add(paper);
    const lines = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.012, 0.3), flatMat(0x5c7fb8));
    lines.position.set(-0.05, 0.856, 0.02);
    lines.rotation.y = 0.1;
    g.add(lines);
    const weight = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), flatMat(0x77706a, 'stone'));
    weight.position.set(0.32, 0.9, -0.18);
    g.add(weight);
    this.group.add(g);
    this.rect(this.tablePos.x, this.tablePos.z, 0.75, 0.45);
  }

  addLookout() {
    const big = rock(this.lookoutPos.x, this.lookoutPos.z, 1.1, 0x8c8479);
    this.group.add(big);
    this.rect(this.lookoutPos.x, this.lookoutPos.z, 0.9, 0.9);
  }

  addTrail() {
    const pts = [];
    const a = this.firePos.clone().add(new THREE.Vector3(-1.5, 0, 2.2));
    const b = this.entry;
    for (let i = 0; i <= 9; i++) {
      const t = i / 9;
      const x = THREE.MathUtils.lerp(a.x, b.x, t) + Math.sin(t * 5) * 0.5;
      const z = THREE.MathUtils.lerp(a.z, b.z, t);
      const s = new THREE.Mesh(new THREE.CylinderGeometry(R(0.28, 0.4), 0.42, 0.12, 6), flatMat(0x9d958a, 'stone'));
      s.position.copy(V(x, z)).add(new THREE.Vector3(0, 0.04, 0));
      s.rotation.y = rnd() * 3;
      s.receiveShadow = true;
      this.group.add(s);
      pts.push(s.position);
    }
  }

  addPoles() {
    this.poleTops = [];
    for (const p of this.poles) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.6, 6), flatMat(0x6b4a30, 'wood'));
      pole.position.copy(p).add(new THREE.Vector3(0, 2.3, 0));
      pole.castShadow = true;
      this.group.add(pole);
      const base = rock(p.x, p.z, 0.35, 0x7e776e);
      this.group.add(base);
      this.poleTops.push(p.clone().add(new THREE.Vector3(0, 4.5, 0)));
      this.rect(p.x, p.z, 0.25, 0.25);
    }
  }

  // Ground already used by the lake or the tent.
  taken(x, z) {
    return lakeDistance(x, z) < 1.45 || Math.hypot(x - this.tentPos.x, z - this.tentPos.z) < 2.3;
  }

  // A trekking tent with a lamp inside.
  addTent() {
    const g = new THREE.Group();
    const w = 1.05, h = 1.5, d = 1.35;
    const tri = (pts) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
      geo.computeVertexNormals();
      return geo;
    };
    const fly = surface({ color: 0xf0982a, side: THREE.DoubleSide }, 'cloth');
    const ends = surface({ color: 0xd9672a, side: THREE.DoubleSide }, 'cloth');
    const A = [0, h, d], B = [0, h, -d];
    for (const s of [-1, 1]) {
      const foot = [s * w, 0, d + 0.05], back = [s * w, 0, -d - 0.05];
      const mid = [s * w * 0.46, h * 0.5, 0]; // the cloth sags a little
      const side = new THREE.Mesh(tri([A, foot, mid, foot, back, mid, back, B, mid, B, A, mid]), fly);
      side.castShadow = true;
      g.add(side);
      // Front flaps, pulled open at the bottom.
      g.add(new THREE.Mesh(tri([A, foot, [s * 0.3, 0, d + 0.12]]), ends));
      g.add(new THREE.Mesh(tri([B, back, [0, 0, -d - 0.05]]), ends));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, h + 0.2, 5), flatMat(0x6b4a30, 'wood'));
      pole.position.set(0, h / 2, s * d);
      g.add(pole);
    }
    const mat = new THREE.Mesh(new THREE.BoxGeometry(w * 1.8, 0.04, d * 2), flatMat(0x3d4a6b, 'cloth'));
    mat.position.y = 0.02;
    g.add(mat);
    this.tentLamp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 1), new THREE.MeshBasicMaterial({ color: 0x5a4630 }));
    this.tentLamp.position.set(0, 0.85, 0.1);
    g.add(this.tentLamp);
    g.position.copy(this.tentPos);
    g.rotation.y = 0.75;
    this.group.add(g);
    g.updateMatrixWorld(true);
    this.tentLamp.getWorldPosition(U.uLampPos.value);
    this.rect(this.tentPos.x, this.tentPos.z, 1.35, 1.35);
  }

  addNature() {
    const free = (x, z, d = 1.6) => {
      const pts = [this.firePos, this.pilePos, this.tablePos, this.lookoutPos, this.entry, ...this.poles];
      if (pts.some((p) => Math.hypot(p.x - x, p.z - z) < d + 1.2)) return false;
      if (x > -5 && x < 5 && z > -8 && z < 1) return false; // teahouse
      if (Math.abs(x - 3) < 1.5 && z > 6) return false; // trail
      return true;
    };
    // Pines at the back and sides, rhododendrons and rocks scattered near the rim.
    let placed = 0;
    for (let i = 0; i < 400 && placed < 26; i++) {
      const a = rnd() * Math.PI * 2;
      const er = edgeRadius(a);
      const d = R(er * 0.7, er * 0.9);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (x > -3 && z > -2) continue; // keep the side facing the camera open
      if (!free(x, z)) continue;
      const tree = pine(x, z, R(2.2, 4.2));
      if (!this.taken(x, z)) this.group.add(tree);
      placed++;
    }
    placed = 0;
    for (let i = 0; i < 300 && placed < 12; i++) {
      const a = rnd() * Math.PI * 2;
      const d = R(8.5, edgeRadius(a) * 0.85);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!free(x, z)) continue;
      const bush = rhodo(x, z, R(0.8, 1.2));
      if (!this.taken(x, z)) this.group.add(bush);
      placed++;
    }
    placed = 0;
    for (let i = 0; i < 300 && placed < 22; i++) {
      const a = rnd() * Math.PI * 2;
      const d = R(7.5, edgeRadius(a) * 0.95);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!free(x, z, 0.8)) continue;
      const stone = rock(x, z, R(0.25, 0.7));
      if (!this.taken(x, z)) this.group.add(stone);
      placed++;
    }
  }

  buildSpots() {
    const ring = (center, n, radius, start = 0) =>
      Array.from({ length: n }, (_, i) => {
        const a = start + (i / n) * Math.PI * 2;
        const p = V(center.x + Math.cos(a) * radius, center.z + Math.sin(a) * radius);
        return { pos: p, look: center.clone() };
      });
    // Seats on the benches around the fire.
    this.seats = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      for (const off of [-0.4, 0.4]) {
        const along = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(off);
        const p = this.firePos.clone().add(new THREE.Vector3(Math.cos(a) * 1.75, 0, Math.sin(a) * 1.75)).add(along);
        p.y = heightAt(p.x, p.z);
        this.seats.push({ pos: p, look: this.firePos.clone() });
      }
    }
    this.extraRest = ring(this.firePos, 10, 3.1, 0.2);
    this.pileSpots = ring(this.pilePos, 7, 1.85, 0.4);
    this.tableSpots = [
      { pos: V(this.tablePos.x - 0.3, this.tablePos.z + 0.95), look: this.tablePos.clone() },
      { pos: V(this.tablePos.x + 0.4, this.tablePos.z + 0.95), look: this.tablePos.clone() },
      { pos: V(this.tablePos.x - 0.3, this.tablePos.z - 0.95), look: this.tablePos.clone() },
      { pos: V(this.tablePos.x + 0.4, this.tablePos.z - 0.95), look: this.tablePos.clone() },
      { pos: V(this.tablePos.x - 1.2, this.tablePos.z), look: this.tablePos.clone() },
      { pos: V(this.tablePos.x + 1.25, this.tablePos.z), look: this.tablePos.clone() },
    ];
    const out = this.lookoutPos.clone().setY(0).normalize();
    const side = new THREE.Vector3(-out.z, 0, out.x);
    this.lookoutSpots = [-1.2, 0, 1.2, 2.4].map((s) => {
      const p = this.lookoutPos.clone().addScaledVector(out, -1.3).addScaledVector(side, s);
      p.y = heightAt(p.x, p.z);
      return { pos: p, look: p.clone().addScaledVector(out, 50).setY(8) };
    });
  }

  update(dt, t, env) {
    const dark = env.dark ?? 0;
    for (const f of this.flames) {
      const s = 0.85 + Math.sin(t * 13 + f.userData.h * 20) * 0.1 + Math.sin(t * 7.3 + f.position.x * 9) * 0.08;
      f.scale.set(1, s, 1);
      f.rotation.y = t * 2;
    }
    this.fireLight.intensity = (0.6 + dark * 9) * (0.85 + Math.sin(t * 11) * 0.08 + Math.sin(t * 17) * 0.05);
    this.fireGlow.material.opacity = 0.15 + dark * 0.5;
    this.tentLamp.material.color.setRGB(0.12 + dark * 1.6, 0.09 + dark * 1.0, 0.05 + dark * 0.45);
    U.uLampCol.value.setRGB(1.5, 0.95, 0.5).multiplyScalar(dark * 1.15);
    this.fireSmoke.update(dt, 0.6, dark);
    this.clouds.rotation.y = t * 0.002;
    // Alpenglow: the snow lights up when the sun is near the horizon.
    this.snowMat.emissive.copy(env.alpenColor).multiplyScalar(env.alpenI * 0.55);
  }
}
