// The stone-and-timber teahouse. Every finished agent task adds one "unit":
// wall stones first, then roof strips, the chimney, prayer flags, and after
// that small cairns around the camp.
import * as THREE from 'three';
import { mulberry32, heightAt, flatMat, Smoke, easeOutBack } from './util.js';
import { surface } from './look/surface.js';

const rnd = mulberry32(1234);
const R = (a, b) => a + rnd() * (b - a);

const L = 1.0;   // stone length
const H = 0.5;   // course height
const T = 0.5;   // wall thickness
const STONE_COLORS = [0x8d857a, 0xa0968a, 0x7a7268, 0xb2a796, 0x958a7a].map((c) => new THREE.Color(c));
const FLAG_COLORS = [0x2f6fd6, 0xf4f4f0, 0xd93b3b, 0x2f9e57, 0xf2c230];
const FRAME_COLOR = 0x2f7fbf;

export class Teahouse {
  constructor(scene, world) {
    this.world = world;
    this.group = new THREE.Group();
    this.center = new THREE.Vector3(0, 0, -3.5);
    this.group.position.copy(this.center);
    scene.add(this.group);

    this.W = 7; this.D = 5; this.courses = 6;
    this.baseY = 0.3;
    this.wallTop = this.baseY + this.courses * H;
    this.overhang = 0.45;
    this.ridgeH = 1.3;

    this.units = [];
    this.reveals = []; // { at, objects[] } shown once unit `at` is placed
    this.planWalls();
    this.planRoof();
    this.planChimney();
    this.planFlags();
    this.planCairns();
    this.total = this.units.length;
    this.mainTotal = this.units.findIndex((u) => u.kind === 'cairn');
    this.placed = new Uint8Array(this.total);
    this.anims = [];

    this.buildFoundation();
    this.buildStoneMesh();
    this.windowMat = surface({ color: 0x2a3140, emissive: 0xffb15a, emissiveIntensity: 0, flatShading: false }, 'glass');
    this.buildOpenings();

    this.smoke = new Smoke(scene, this.toWorld(this.chimneyTop.clone()), { count: 14, color: 0xe8e8e8, size: 0.9, rise: 4.5, life: 5 });
    this.smoke.enabled = false;
    this.houseLight = new THREE.PointLight(0xffb35a, 0, 9, 1.5);
    this.houseLight.position.set(0, 1.6, 0);
    this.group.add(this.houseLight);
  }

  toWorld(v) { return v.add(this.center); }

  // World rectangle covered by the house (for walking around it).
  get rect() {
    return { minX: this.center.x - this.W / 2, maxX: this.center.x + this.W / 2, minZ: this.center.z - this.D / 2, maxZ: this.center.z + this.D / 2 };
  }

  // ---------- Plans ----------
  planWalls() {
    const { W, D } = this;
    this.openings = {
      front: [{ u0: -0.6, u1: 0.6, c0: 0, c1: 3, kind: 'door' }, { u0: -2.7, u1: -1.5, c0: 2, c1: 3 }, { u0: 1.5, u1: 2.7, c0: 2, c1: 3 }],
      right: [{ u0: -0.6, u1: 0.6, c0: 2, c1: 3 }],
      back: [{ u0: -0.6, u1: 0.6, c0: 2, c1: 3 }],
      left: [{ u0: -0.6, u1: 0.6, c0: 2, c1: 3 }],
    };
    this.courseStart = [];
    for (let c = 0; c < this.courses; c++) {
      this.courseStart[c] = this.units.length;
      const even = c % 2 === 0;
      const y = this.baseY + c * H + H / 2;
      const walls = [
        { name: 'front', axis: 'x', fixed: D / 2 - T / 2, a: even ? -W / 2 : -W / 2 + T, b: even ? W / 2 : W / 2 - T, normal: new THREE.Vector3(0, 0, 1) },
        { name: 'right', axis: 'z', fixed: W / 2 - T / 2, a: even ? D / 2 - T : D / 2, b: even ? -D / 2 + T : -D / 2, normal: new THREE.Vector3(1, 0, 0) },
        { name: 'back', axis: 'x', fixed: -D / 2 + T / 2, a: even ? W / 2 : W / 2 - T, b: even ? -W / 2 : -W / 2 + T, normal: new THREE.Vector3(0, 0, -1) },
        { name: 'left', axis: 'z', fixed: -W / 2 + T / 2, a: even ? -D / 2 + T : -D / 2, b: even ? D / 2 - T : D / 2, normal: new THREE.Vector3(-1, 0, 0) },
      ];
      for (const w of walls) {
        const S = Math.abs(w.b - w.a);
        const dir = Math.sign(w.b - w.a);
        const n = Math.max(1, Math.round(S / L));
        const len = S / n;
        const pieces = c % 2 === 1 ? [len / 2, ...Array(n - 1).fill(len), len / 2] : Array(n).fill(len);
        let u = w.a;
        for (const l of pieces) {
          const mid = u + (dir * l) / 2;
          u += dir * l;
          const lo = mid - l / 2, hi = mid + l / 2;
          const blocked = this.openings[w.name].some((o) => c >= o.c0 && c <= o.c1 && Math.min(hi, o.u1) - Math.max(lo, o.u0) > l * 0.4);
          if (blocked) continue;
          const pos = w.axis === 'x' ? new THREE.Vector3(mid, y, w.fixed) : new THREE.Vector3(w.fixed, y, mid);
          this.units.push({
            kind: 'stone', pos, normal: w.normal, axis: w.axis, course: c,
            size: new THREE.Vector3(l * R(0.94, 0.98), H * R(0.9, 0.97), T * R(0.94, 1.04)),
            rotY: R(-0.035, 0.035), rotZ: R(-0.02, 0.02),
            color: STONE_COLORS[Math.floor(rnd() * STONE_COLORS.length)].clone().multiplyScalar(R(0.92, 1.06)),
          });
        }
      }
    }
    this.wallEnd = this.units.length;
  }

  planRoof() {
    const { W, D, overhang: o, ridgeH, wallTop } = this;
    const hd = D / 2 + o;
    const eaveY = wallTop - 0.12;
    const ridgeY = wallTop + ridgeH;
    const N = 6;
    const slopeLen = Math.hypot(hd, ridgeY - eaveY);
    const angle = Math.atan2(ridgeY - eaveY, hd);
    this.ridgeY = ridgeY;
    this.roofStart = this.units.length;
    for (let k = 0; k < N; k++) {
      const t = (k + 0.5) / N;
      const strips = [1, -1].map((side) => ({
        pos: new THREE.Vector3(0, eaveY + (ridgeY - eaveY) * t + 0.06, side * hd * (1 - t)),
        rotX: side * angle,
        size: new THREE.Vector3(W + o * 2, 0.12, slopeLen / N + 0.02),
      }));
      this.units.push({ kind: 'roof', strips, k, last: k === N - 1 });
    }
  }

  planChimney() {
    this.chimneyStart = this.units.length;
    const x = 2.1, z = -1.0;
    const roofY = this.wallTop + this.ridgeH * (1 - Math.abs(z) / (this.D / 2 + this.overhang));
    for (let k = 0; k < 4; k++) {
      this.units.push({ kind: 'chimney', pos: new THREE.Vector3(x, roofY - 0.5 + k * 0.42 + 0.21, z), k });
    }
    this.chimneyTop = new THREE.Vector3(x, roofY - 0.5 + 4 * 0.42 + 0.2, z);
  }

  planFlags() {
    const starts = [
      new THREE.Vector3(-this.W / 2 - this.overhang, this.ridgeY, 0),
      new THREE.Vector3(this.W / 2 + this.overhang, this.ridgeY, 0),
      new THREE.Vector3(0.6, this.ridgeY, 0),
    ];
    this.flagLines = [];
    const PER = 9;
    starts.forEach((s, li) => {
      const a = s.clone().add(this.center);
      const b = this.world.poleTops[li].clone();
      const line = { a, b, flags: [], index: li };
      this.flagLines.push(line);
      for (let k = 0; k < PER; k++) {
        const t = (k + 1) / (PER + 1);
        const p = a.clone().lerp(b, t);
        p.y -= Math.sin(Math.PI * t) * 0.9;
        this.units.push({ kind: 'flag', line: li, k, t, pos: p, color: FLAG_COLORS[k % 5] });
      }
    });
  }

  planCairns() {
    const spots = [[7.8, -2.4], [-8.6, -3.8], [-5.4, 8.6], [8.6, 8.4], [-9.6, 4.4], [-1.0, 9.8], [5.8, -8.4], [-6.0, -8.8]];
    for (const [x, z] of spots) {
      const base = new THREE.Vector3(x, heightAt(x, z), z);
      let y = base.y;
      for (let k = 0; k < 9; k++) {
        const s = 0.42 - k * 0.035;
        y += s * 0.55;
        this.units.push({ kind: 'cairn', pos: new THREE.Vector3(x + R(-0.05, 0.05), y, z + R(-0.05, 0.05)), s, base, rot: rnd() * 3 });
        y += s * 0.45;
      }
    }
    this.cairnRects = spots.map(([x, z]) => ({ minX: x - 0.4, maxX: x + 0.4, minZ: z - 0.4, maxZ: z + 0.4 }));
  }

  // ---------- Meshes ----------
  buildFoundation() {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(this.W + 0.3, this.baseY, this.D + 0.3), flatMat(0x6c655d, 'stone'));
    plinth.position.y = this.baseY / 2;
    plinth.receiveShadow = plinth.castShadow = true;
    this.group.add(plinth);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(this.W - T * 2, 0.02, this.D - T * 2), flatMat(0x8a6a48, 'wood'));
    floor.position.y = this.baseY + 0.01;
    floor.receiveShadow = true;
    this.group.add(floor);
    // A doorstep
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 0.6), flatMat(0x7a736a, 'stone'));
    step.position.set(0, 0.09, this.D / 2 + 0.4);
    step.receiveShadow = true;
    this.group.add(step);
  }

  buildStoneMesh() {
    const stones = this.units.filter((u) => u.kind === 'stone' || u.kind === 'cairn');
    this.stoneMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), surface({}, 'stone'), stones.length);
    this.stoneMesh.castShadow = this.stoneMesh.receiveShadow = true;
    this.stoneMesh.frustumCulled = false;
    this.cairnMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), surface({}, 'stone'), this.units.length - this.mainTotal);
    this.cairnMesh.castShadow = true;
    this.cairnMesh.frustumCulled = false;
    let si = 0, ci = 0;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const u of this.units) {
      if (u.kind === 'stone') {
        u.instance = si++;
        this.stoneMesh.setMatrixAt(u.instance, zero);
        this.stoneMesh.setColorAt(u.instance, u.color);
      } else if (u.kind === 'cairn') {
        u.instance = ci++;
        this.cairnMesh.setMatrixAt(u.instance, zero);
        this.cairnMesh.setColorAt(u.instance, STONE_COLORS[ci % STONE_COLORS.length]);
      }
    }
    this.stoneMesh.count = si;
    this.group.add(this.stoneMesh);
    this.world.scene.add(this.cairnMesh);

    // Roof strips, chimney blocks and flags are individual meshes, hidden until placed.
    const tin = [0x3f8a8f, 0x4a979b];
    for (const u of this.units) {
      if (u.kind === 'roof') {
        u.meshes = u.strips.map((s, i) => {
          const m = new THREE.Mesh(new THREE.BoxGeometry(s.size.x, s.size.y, s.size.z), flatMat(tin[(u.k + i) % 2], 'metal'));
          m.position.copy(s.pos);
          m.rotation.x = s.rotX;
          m.castShadow = m.receiveShadow = true;
          m.visible = false;
          this.group.add(m);
          return m;
        });
      } else if (u.kind === 'chimney') {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.62), flatMat(u.k % 2 ? 0x8a8175 : 0x9a9083, 'stone'));
        m.position.copy(u.pos);
        m.castShadow = true;
        m.visible = false;
        this.group.add(m);
        u.meshes = [m];
      } else if (u.kind === 'flag') {
        const line = this.flagLines[u.line];
        const dir = line.b.clone().sub(line.a).normalize();
        const pivot = new THREE.Group();
        pivot.position.copy(u.pos);
        pivot.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(dir.x, 0, dir.z).normalize());
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.5), surface({ color: u.color, side: THREE.DoubleSide, flatShading: false }, 'cloth'));
        flag.position.y = -0.27;
        const swing = new THREE.Group();
        swing.add(flag);
        pivot.add(swing);
        pivot.visible = false;
        pivot.userData.phase = u.k * 0.7 + u.line;
        this.world.scene.add(pivot);
        u.meshes = [pivot];
        u.pivot = pivot;
      }
    }
    // Gable triangles + ridge cap appear with the first/last roof strip.
    const shape = new THREE.Shape();
    shape.moveTo(-this.D / 2, 0); shape.lineTo(this.D / 2, 0); shape.lineTo(0, this.ridgeH); shape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false });
    gableGeo.translate(0, 0, -T / 2);
    gableGeo.rotateY(Math.PI / 2);
    const gables = [-1, 1].map((s) => {
      const g = new THREE.Mesh(gableGeo, flatMat(0x8d857a, 'stone'));
      g.position.set(s * (this.W / 2 - T / 2), this.wallTop, 0);
      g.castShadow = true;
      g.visible = false;
      this.group.add(g);
      return g;
    });
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(this.W + this.overhang * 2 + 0.1, 0.16, 0.3), flatMat(0x2f6d72, 'metal'));
    ridge.position.set(0, this.ridgeY + 0.1, 0);
    ridge.visible = false;
    this.group.add(ridge);
    this.reveals.push({ at: this.roofStart, objects: gables });
    this.reveals.push({ at: this.chimneyStart - 1, objects: [ridge] });

    // Rope for each flag line, shown with its first flag.
    for (const line of this.flagLines) {
      const pts = [];
      for (let i = 0; i <= 20; i++) {
        const t = i / 20;
        const p = line.a.clone().lerp(line.b, t);
        p.y -= Math.sin(Math.PI * t) * 0.9;
        pts.push(p);
      }
      const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x3a2a20 }));
      rope.visible = false;
      this.world.scene.add(rope);
      const first = this.units.findIndex((u) => u.kind === 'flag' && u.line === line.index);
      this.reveals.push({ at: first, objects: [rope] });
    }
  }

  buildOpenings() {
    const { D, W } = this;
    const add = (wall, o) => {
      const top = this.baseY + (o.c1 + 1) * H;
      const bottom = this.baseY + o.c0 * H;
      const w = o.u1 - o.u0, h = top - bottom, mid = (o.u0 + o.u1) / 2;
      const g = new THREE.Group();
      const frameMat = flatMat(o.kind === 'door' ? 0x7a4a2a : FRAME_COLOR, 'wood');
      const bar = (sx, sy, x, y) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, T + 0.06), frameMat);
        m.position.set(x, y, 0);
        m.castShadow = true;
        g.add(m);
      };
      bar(w + 0.3, 0.16, 0, h / 2 + 0.08);    // lintel
      bar(0.1, h, -w / 2 - 0.02, 0);
      bar(0.1, h, w / 2 + 0.02, 0);
      if (o.kind === 'door') {
        const door = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, h - 0.04, 0.08), flatMat(0x8b5a33, 'wood'));
        door.position.z = 0.05;
        g.add(door);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), flatMat(0xe0b040, 'metal'));
        knob.position.set(w / 2 - 0.2, -0.1, 0.12);
        g.add(knob);
      } else {
        bar(w + 0.1, 0.1, 0, -h / 2 - 0.02); // sill
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.windowMat);
        g.add(pane);
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.06), frameMat);
        g.add(cross);
        const cross2 = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.06), frameMat);
        g.add(cross2);
      }
      const y = bottom + h / 2;
      if (wall === 'front') { g.position.set(mid, y, D / 2 - T / 2); }
      if (wall === 'back') { g.position.set(mid, y, -D / 2 + T / 2); g.rotation.y = Math.PI; }
      if (wall === 'right') { g.position.set(W / 2 - T / 2, y, -mid); g.rotation.y = Math.PI / 2; }
      if (wall === 'left') { g.position.set(-W / 2 + T / 2, y, mid); g.rotation.y = -Math.PI / 2; }
      g.visible = false;
      this.group.add(g);
      const c = Math.min(o.c1 + 1, this.courses - 1);
      this.reveals.push({ at: this.courseStart[c], objects: [g] });
    };
    for (const [wall, list] of Object.entries(this.openings)) for (const o of list) add(wall, o);
  }

  // ---------- Placement ----------
  setInstance(u, scale = 1) {
    const m = new THREE.Matrix4();
    if (u.kind === 'stone') {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, u.rotY + (u.axis === 'z' ? Math.PI / 2 : 0), u.rotZ));
      m.compose(u.pos, q, u.size.clone().multiplyScalar(scale));
      this.stoneMesh.setMatrixAt(u.instance, m);
      this.stoneMesh.instanceMatrix.needsUpdate = true;
    } else if (u.kind === 'cairn') {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, u.rot, 0));
      m.compose(u.pos, q, new THREE.Vector3(u.s, u.s * 0.55, u.s * 0.9).multiplyScalar(scale));
      this.cairnMesh.setMatrixAt(u.instance, m);
      this.cairnMesh.instanceMatrix.needsUpdate = true;
    } else {
      for (const mesh of u.meshes) { mesh.visible = scale > 0; mesh.scale.setScalar(Math.max(scale, 0.001)); }
    }
  }

  isPlaced(i) { return i < this.total && this.placed[i] === 1; }

  place(i, animate = true) {
    if (i >= this.total || this.placed[i]) return;
    this.placed[i] = 1;
    const u = this.units[i];
    if (animate) this.anims.push({ u, t: 0 });
    this.setInstance(u, animate ? 0.01 : 1);
    for (const r of this.reveals) if (r.at === i) for (const o of r.objects) o.visible = true;
    if (u.kind === 'chimney' && u.k === 3) this.smoke.enabled = true;
  }

  placeAllBelow(n, skip = new Set()) {
    for (let i = 0; i < Math.min(n, this.total); i++) if (!skip.has(i)) this.place(i, false);
  }

  // Where a worker stands to place unit i, and where the piece goes (world space).
  unitInfo(i) {
    const u = this.units[Math.min(i, this.total - 1)];
    const C = this.center;
    if (u.kind === 'stone') {
      const target = u.pos.clone().add(C);
      const stand = target.clone().addScaledVector(u.normal, 1.0);
      stand.y = heightAt(stand.x, stand.z);
      return { target, stand, look: target.clone(), kind: u.kind };
    }
    if (u.kind === 'roof') {
      const target = u.strips[0].pos.clone().add(C);
      const stand = new THREE.Vector3(C.x - 2 + (u.k % 3) * 2, 0, C.z + this.D / 2 + 1.2);
      return { target, stand, look: target.clone(), kind: u.kind };
    }
    if (u.kind === 'chimney') {
      const target = u.pos.clone().add(C);
      const stand = new THREE.Vector3(C.x + this.W / 2 + 1.1, 0, C.z - 1.0);
      return { target, stand, look: target.clone(), kind: u.kind };
    }
    if (u.kind === 'flag') {
      const pole = this.world.poles[u.line];
      const toHouse = C.clone().sub(pole).setY(0).normalize();
      const stand = pole.clone().addScaledVector(toHouse, 1.1);
      stand.y = heightAt(stand.x, stand.z);
      return { target: u.pos.clone(), stand, look: u.pos.clone(), kind: u.kind };
    }
    const toCenter = u.base.clone().setY(0).negate().normalize();
    const stand = u.base.clone().addScaledVector(toCenter, 0.9);
    stand.y = heightAt(stand.x, stand.z);
    return { target: u.pos.clone(), stand, look: u.pos.clone(), kind: u.kind };
  }

  // A small mesh the worker carries for unit i.
  makeCarry(i) {
    const u = this.units[Math.min(i, this.total - 1)];
    if (u.kind === 'stone') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(u.size.x, u.size.y, u.size.z), surface({ color: u.color }, 'stone'));
      m.castShadow = true;
      return m;
    }
    if (u.kind === 'roof') return new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.5), flatMat(0x3f8a8f, 'metal'));
    if (u.kind === 'chimney') return new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.5), flatMat(0x8a8175, 'stone'));
    if (u.kind === 'flag') return new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.08), surface({ color: u.color }, 'cloth'));
    return new THREE.Mesh(new THREE.DodecahedronGeometry(u.s * 0.8, 0), flatMat(0x948b7f, 'stone'));
  }

  progress(n) {
    const walls = this.wallEnd;
    const roof = this.chimneyStart;
    const chim = this.chimneyStart + 4;
    const flags = this.mainTotal;
    if (n < walls) return { stage: 'Stone walls', done: n, of: walls };
    if (n < roof) return { stage: 'Roof', done: n - walls, of: roof - walls };
    if (n < chim) return { stage: 'Chimney', done: n - roof, of: 4 };
    if (n < flags) return { stage: 'Prayer flags', done: n - chim, of: flags - chim };
    return { stage: 'Teahouse complete · building cairns', done: n - flags, of: this.total - flags };
  }

  update(dt, t, env) {
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i];
      a.t += dt / 0.45;
      const s = a.t >= 1 ? 1 : easeOutBack(Math.min(a.t, 1));
      this.setInstance(a.u, s);
      if (a.t >= 1) this.anims.splice(i, 1);
    }
    const dark = env.dark ?? 0;
    const roofDone = this.isPlaced(this.roofStart);
    this.windowMat.emissiveIntensity = dark * (roofDone ? 1.6 : 0.9);
    this.houseLight.intensity = dark * (roofDone ? 4 : 2) * (this.isPlaced(this.courseStart[3]) ? 1 : 0);
    this.smoke.update(dt, 0.8, dark);
    for (const u of this.units) {
      if (u.kind === 'flag' && u.pivot.visible) {
        const swing = u.pivot.children[0];
        swing.rotation.x = Math.sin(t * 2.4 + u.pivot.userData.phase) * 0.45;
        swing.children[0].rotation.y = Math.sin(t * 1.7 + u.pivot.userData.phase) * 0.2;
      }
    }
  }
}
