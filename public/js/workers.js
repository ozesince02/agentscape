// Worker characters: one per Claude Code session (and per subagent).
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { toonMat, withOutline, hashString, heightAt, easeOutBack } from './util.js';

export const JACKETS = [0xd64541, 0x2e86de, 0xf1c40f, 0x16a085, 0xe67e22, 0x8e44ad, 0xe84393, 0x27ae60];
const SKIN = [0xe8b48a, 0xd9a074, 0xc68a5e, 0xf0c49e];
const CAPS = [0xf2efe6, 0x2b3a67, 0xb83b3b, 0x3e7c59, 0xe0a030];
const SPEED = 2.3;
const WORKISH = new Set(['work', 'pile', 'table', 'lookout']);

export const ACTIVITY = {
  build: { spot: 'work', pose: 'hammer', icon: '🔨' },
  command: { spot: 'pile', pose: 'pick', icon: '⛏️' },
  read: { spot: 'table', pose: 'read', icon: '📜' },
  web: { spot: 'lookout', pose: 'binoc', icon: '🔭' },
  delegate: { spot: 'work', pose: 'think', icon: '📣' },
  other: { spot: 'table', pose: 'read', icon: '⚙️' },
};

export function shortTool(t) {
  if (!t) return '';
  const parts = t.split('__');
  return parts[parts.length - 1];
}

const hex = (c) => '#' + c.toString(16).padStart(6, '0');

// Shared geometries
const G = {
  leg: new THREE.CapsuleGeometry(0.085, 0.26, 3, 6),
  boot: new THREE.BoxGeometry(0.16, 0.1, 0.24),
  torso: new THREE.CapsuleGeometry(0.24, 0.22, 4, 8),
  pack: new THREE.BoxGeometry(0.34, 0.38, 0.18),
  roll: new THREE.CylinderGeometry(0.08, 0.08, 0.38, 8),
  head: new THREE.SphereGeometry(0.25, 12, 10),
  eye: new THREE.SphereGeometry(0.034, 6, 6),
  cap: new THREE.SphereGeometry(0.265, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
  brim: new THREE.TorusGeometry(0.255, 0.045, 6, 16),
  pom: new THREE.SphereGeometry(0.075, 8, 6),
  arm: new THREE.CapsuleGeometry(0.072, 0.24, 3, 6),
  hand: new THREE.SphereGeometry(0.075, 8, 6),
  handle: new THREE.CylinderGeometry(0.025, 0.025, 0.42, 6),
  hammerHead: new THREE.BoxGeometry(0.17, 0.09, 0.09),
  longHandle: new THREE.CylinderGeometry(0.025, 0.025, 0.75, 6),
  pickHead: new THREE.BoxGeometry(0.5, 0.05, 0.06),
  scroll: new THREE.BoxGeometry(0.42, 0.3, 0.01),
  scrollRoll: new THREE.CylinderGeometry(0.03, 0.03, 0.34, 6),
  binoc: new THREE.CylinderGeometry(0.04, 0.045, 0.14, 8),
};
const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1d1612 });

function part(geo, color, parent, x, y, z, outline = 1.12) {
  const m = new THREE.Mesh(geo, toonMat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  if (outline) withOutline(m, outline);
  parent.add(m);
  return m;
}

function buildModel(jacket, seed) {
  const skin = SKIN[seed % SKIN.length];
  const capColor = CAPS[(seed >> 3) % CAPS.length];
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const legs = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.11 * s, 0.5, 0);
    body.add(pivot);
    part(G.leg, 0x3b3f4a, pivot, 0, -0.22, 0);
    part(G.boot, 0x4a3426, pivot, 0, -0.45, 0.03, 1.15);
    return pivot;
  });
  part(G.torso, jacket, body, 0, 0.78, 0, 1.08);
  part(G.pack, 0x7a5a3a, body, 0, 0.82, -0.25, 1.1);
  part(G.roll, 0x4f7a5a, body, 0, 1.06, -0.25).rotation.z = Math.PI / 2;

  const head = new THREE.Group();
  head.position.set(0, 1.18, 0);
  body.add(head);
  part(G.head, skin, head, 0, 0, 0, 1.07);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(G.eye, eyeMat);
    e.position.set(0.09 * s, 0.01, 0.228);
    head.add(e);
  }
  part(G.cap, capColor, head, 0, 0.04, 0, 1.06);
  part(G.brim, 0xf2efe6, head, 0, 0.05, 0, 0).rotation.x = Math.PI / 2;
  part(G.pom, 0xf2efe6, head, 0, 0.32, 0, 1.15);

  const arms = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.3 * s, 0.96, 0);
    body.add(pivot);
    part(G.arm, jacket, pivot, 0, -0.18, 0);
    part(G.hand, 0x5a4636, pivot, 0, -0.38, 0, 1.15); // gloves
    return pivot;
  });

  // Tools
  const hammer = new THREE.Group();
  part(G.handle, 0x8a6240, hammer, 0, 0, 0.17, 0).rotation.x = Math.PI / 2;
  part(G.hammerHead, 0x50545c, hammer, 0, 0, 0.38, 1.1);
  hammer.position.set(0, -0.4, 0);
  arms[1].add(hammer);

  const pick = new THREE.Group();
  part(G.longHandle, 0x8a6240, pick, 0, 0, 0.3, 0).rotation.x = Math.PI / 2;
  const ph = part(G.pickHead, 0x50545c, pick, 0, 0, 0.66, 1.1);
  ph.rotation.y = Math.PI / 2;
  pick.position.set(0, -0.4, 0);
  arms[1].add(pick);

  const scroll = new THREE.Group();
  part(G.scroll, 0xf3ead2, scroll, 0, 0, 0, 0);
  for (const s of [-1, 1]) part(G.scrollRoll, 0xc9b98f, scroll, 0.21 * s, 0, 0, 0);
  scroll.position.set(0, 0.9, 0.42);
  scroll.rotation.x = -0.6;
  body.add(scroll);

  const binoc = new THREE.Group();
  for (const s of [-1, 1]) part(G.binoc, 0x2a2a30, binoc, 0.06 * s, 0, 0, 0).rotation.x = Math.PI / 2;
  binoc.position.set(0, 0.02, 0.3);
  head.add(binoc);

  return { root, body, legs, arms, head, tools: { hammer, pick, scroll, binoc } };
}

class Worker {
  constructor(mgr, data, slot, colorIdx, spawnAt) {
    this.mgr = mgr;
    this.id = data.id;
    this.slot = slot;
    this.colorIdx = colorIdx;
    this.color = JACKETS[colorIdx % JACKETS.length];
    this.data = data;
    this.seed = hashString(data.id);
    this.m = buildModel(this.color, this.seed);
    this.root = this.m.root;
    this.size = data.parentId ? 0.78 : 1;
    this.appear = 0;
    this.root.scale.setScalar(0.001);
    this.pos = spawnAt.clone();
    this.heading = Math.atan2(-this.pos.x, -this.pos.z);
    this.path = [];
    this.goalKey = null;
    this.goal = null;
    this.arrivedAt = -10;
    this.queue = [];
    this.task = null;
    this.leaving = false;
    this.dead = false;
    this.action = 'stand';
    this.j = { lLeg: 0, rLeg: 0, lArm: 0, rArm: 0, lArmZ: -0.08, rArmZ: 0.08, bodyY: 0, lean: 0, headX: 0, headY: 0 };

    // Name tag + speech bubble
    const el = document.createElement('div');
    el.className = 'worker-tag' + (data.parentId ? ' sub' : '');
    el.innerHTML = `<div class="bubble"></div><div class="name"><span class="dot"></span><span class="label"></span></div>`;
    el.querySelector('.dot').style.background = hex(this.color);
    this.el = el;
    this.bubbleEl = el.querySelector('.bubble');
    this.labelEl = el.querySelector('.label');
    this.tag = new CSS2DObject(el);
    this.tag.position.set(0, 2.05, 0);
    this.root.add(this.tag);
    this.bubbleText = null;

    this.root.position.copy(this.pos);
    mgr.scene.add(this.root);
    this.setData(data);
  }

  setData(d) {
    if (d.state !== 'waiting') this.waitPos = null;
    this.data = d;
    this.labelEl.textContent = d.parentId ? `${d.name} · helper` : d.name;
  }

  leave() {
    this.leaving = true;
    this.leaveTarget = this.data.parentId ? this.pos.clone() : this.mgr.world.entry.clone();
  }

  // Where this worker wants to be right now.
  desiredGoal() {
    const m = this.mgr;
    if (this.task) return this.taskGoal();
    if (this.leaving) return { key: 'leave', pos: this.leaveTarget, look: null, action: 'stand' };
    const d = this.data;
    if (d.state === 'resting') {
      const s = m.seatFor(this.slot);
      return { key: 'rest', pos: s.pos, look: s.look, action: s.seat ? 'sit' : 'stand' };
    }
    if (d.state === 'thinking') {
      const s = m.spot('work', this.slot);
      return { key: 'work', pos: s.pos, look: s.look, action: 'think' };
    }
    if (d.state === 'working') {
      const A = ACTIVITY[d.activity] || ACTIVITY.other;
      const s = m.spot(A.spot, this.slot);
      return { key: A.spot, pos: s.pos, look: s.look, action: A.pose };
    }
    // waiting: stop where you are and wave at the camera
    this.waitPos ||= this.path.length ? this.pos.clone() : (this.goal?.pos || this.pos).clone();
    return { key: 'wait', pos: this.waitPos, look: 'camera', action: 'wave' };
  }

  taskGoal() {
    const t = this.task;
    if (t.phase === 'toPile' || t.phase === 'pickup') {
      const s = this.mgr.spot('pile', this.slot);
      return { key: `task-pile-${t.i}`, pos: s.pos, look: s.look, action: 'pickup' };
    }
    const info = this.mgr.teahouse.unitInfo(t.i);
    return { key: `task-site-${t.i}`, pos: info.stand, look: info.look, action: t.phase === 'cheer' ? 'cheer' : 'place' };
  }

  setGoal(g, now) {
    this.goalKey = g.key;
    this.goal = g;
    const dist = Math.hypot(g.pos.x - this.pos.x, g.pos.z - this.pos.z);
    this.path = dist < 0.05 ? [] : this.mgr.nav.path(this.pos, g.pos);
    if (!this.path.length) this.arrivedAt = now;
  }

  snapToGoal(now) {
    const g = this.desiredGoal();
    this.pos.set(g.pos.x, heightAt(g.pos.x, g.pos.z), g.pos.z);
    this.setGoal(g, now);
    this.appear = 0.6;
  }

  get arrived() { return this.path.length === 0; }

  updateTask(dt, now) {
    const t = this.task;
    if (!t) {
      if (this.queue.length) this.task = { i: this.queue.shift(), phase: 'toPile', t: 0 };
      return;
    }
    if (!this.arrived) return;
    t.t += dt;
    if (t.phase === 'toPile') { t.phase = 'pickup'; t.t = 0; }
    else if (t.phase === 'pickup' && t.t > 0.7) {
      this.carry = this.mgr.teahouse.makeCarry(t.i);
      this.carry.position.set(0, 1.66, 0.05);
      this.m.body.add(this.carry);
      t.phase = 'toSite'; t.t = 0;
    } else if (t.phase === 'toSite') { t.phase = 'place'; t.t = 0; }
    else if (t.phase === 'place') {
      if (!t.fly && t.t > 0.25 && this.carry) {
        const from = new THREE.Vector3();
        this.carry.getWorldPosition(from);
        this.mgr.scene.attach(this.carry);
        t.fly = { mesh: this.carry, from, to: this.mgr.teahouse.unitInfo(t.i).target, k: 0 };
        this.carry = null;
      }
      if (t.fly) {
        t.fly.k = Math.min(1, t.fly.k + dt / 0.55);
        const k = t.fly.k;
        t.fly.mesh.position.lerpVectors(t.fly.from, t.fly.to, k);
        t.fly.mesh.position.y += Math.sin(Math.PI * k) * 0.9;
        t.fly.mesh.rotation.y += dt * 4;
        if (k >= 1) {
          this.mgr.scene.remove(t.fly.mesh);
          t.fly.mesh.geometry.dispose();
          this.mgr.placed(t.i);
          t.phase = 'cheer'; t.t = 0; t.fly = null;
        }
      }
    } else if (t.phase === 'cheer' && t.t > 0.9) {
      this.task = null;
    }
  }

  update(dt, now) {
    if (this.dead) return;
    this.updateTask(dt, now);

    let g = this.desiredGoal();
    if (g.key !== this.goalKey) {
      const holding = WORKISH.has(this.goalKey) && WORKISH.has(g.key) && this.arrived && now - this.arrivedAt < 3.5;
      if (!holding) this.setGoal(g, now);
    } else {
      this.goal.action = g.action;
      this.goal.look = g.look;
    }
    g = this.goal;

    // Walk along the path.
    let targetHeading = this.heading;
    if (this.path.length) {
      const wp = this.path[0];
      const dx = wp.x - this.pos.x, dz = wp.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      const step = SPEED * dt * (this.carry ? 0.8 : 1) * (this.data.parentId ? 1.1 : 1);
      if (dist <= step) {
        this.pos.x = wp.x; this.pos.z = wp.z;
        this.path.shift();
        if (!this.path.length) this.arrivedAt = now;
      } else {
        this.pos.x += (dx / dist) * step;
        this.pos.z += (dz / dist) * step;
      }
      if (dist > 0.01) targetHeading = Math.atan2(dx, dz);
      this.action = this.carry ? 'carry' : 'walk';
    } else {
      this.action = this.carry && g.action === 'pickup' ? 'carry' : g.action;
      let look = g.look;
      if (look === 'camera') look = this.mgr.camera.position;
      if (look) targetHeading = Math.atan2(look.x - this.pos.x, look.z - this.pos.z);
    }
    this.pos.y = heightAt(this.pos.x, this.pos.z);
    let dh = targetHeading - this.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    this.heading += dh * Math.min(1, dt * 8);

    // Appear / disappear
    if (this.leaving && !this.task && this.arrived && this.goalKey === 'leave') {
      this.appear -= dt / 0.5;
      if (this.appear <= 0) { this.dead = true; return; }
    } else if (this.appear < 1) {
      this.appear = Math.min(1, this.appear + dt / 0.6);
    }
    const s = this.size * Math.max(0.001, this.leaving && this.appear < 1 && !this.task ? this.appear : easeOutBack(this.appear));
    this.root.scale.setScalar(s);
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.heading;
    this.el.style.opacity = this.appear > 0.5 ? '1' : '0';

    this.animate(dt, now);
    this.updateBubble();
  }

  animate(dt, t) {
    const A = this.action;
    const ph = t + (this.seed % 100) * 0.13;
    const j = { lLeg: 0, rLeg: 0, lArm: 0, rArm: 0, lArmZ: -0.08, rArmZ: 0.08, bodyY: Math.sin(ph * 2) * 0.01, lean: 0, headX: 0, headY: 0 };
    const walkLegs = (speed) => {
      const s = Math.sin(ph * speed);
      j.lLeg = s * 0.7; j.rLeg = -s * 0.7;
      j.bodyY = Math.abs(Math.cos(ph * speed)) * 0.05;
      return s;
    };
    switch (A) {
      case 'walk': { const s = walkLegs(9); j.lArm = -s * 0.6; j.rArm = s * 0.6; break; }
      case 'carry': { walkLegs(7.5); j.lArm = j.rArm = -2.9; j.lArmZ = 0.25; j.rArmZ = -0.25; break; }
      case 'sit': { j.lLeg = j.rLeg = -1.45; j.bodyY = -0.17; j.lArm = j.rArm = -0.55; j.headX = 0.15 + Math.sin(ph * 0.7) * 0.06; break; }
      case 'hammer': {
        const k = Math.max(0, Math.sin(ph * 7));
        j.rArm = -2.5 + k * 1.5; j.lArm = -0.8; j.lean = 0.12 + k * 0.06; j.headX = 0.15; break;
      }
      case 'pick': {
        const k = 0.5 + 0.5 * Math.sin(ph * 3.6);
        j.rArm = j.lArm = -2.9 + k * 2.0; j.lArmZ = 0.3; j.rArmZ = -0.1; j.lean = k * 0.25; break;
      }
      case 'read': { j.lArm = j.rArm = -1.1; j.lArmZ = 0.3; j.rArmZ = -0.3; j.headX = 0.4 + Math.sin(ph * 1.5) * 0.05; j.headY = Math.sin(ph * 0.8) * 0.15; break; }
      case 'binoc': { j.lArm = j.rArm = -2.2; j.lArmZ = 0.55; j.rArmZ = -0.55; j.headX = -0.2; j.headY = Math.sin(ph * 0.5) * 0.35; j.lean = -0.05; break; }
      case 'think': { j.rArm = -2.5; j.rArmZ = 0.5; j.lArm = -0.3; j.headY = Math.sin(ph * 1.1) * 0.25; j.headX = -0.1; break; }
      case 'wave': {
        j.rArmZ = 2.5 + Math.sin(ph * 10) * 0.4; j.lArm = -0.2;
        j.bodyY = Math.max(0, Math.sin(ph * 4)) * 0.12; j.headX = -0.15; break;
      }
      case 'pickup': { j.lArm = j.rArm = -1.3; j.lean = 0.45; j.headX = 0.3; break; }
      case 'place': { j.lArm = j.rArm = -2.4; j.lArmZ = 0.2; j.rArmZ = -0.2; j.lean = -0.05; break; }
      case 'cheer': { j.lArmZ = -2.6; j.rArmZ = 2.6; j.bodyY = Math.abs(Math.sin(ph * 8)) * 0.15; break; }
      default: { j.lArm = Math.sin(ph * 1.3) * 0.05; j.rArm = -j.lArm; }
    }
    const k = 1 - Math.exp(-dt * 14);
    for (const key in j) this.j[key] += (j[key] - this.j[key]) * k;
    const J = this.j, M = this.m;
    M.legs[0].rotation.x = J.lLeg; M.legs[1].rotation.x = J.rLeg;
    M.arms[0].rotation.x = J.lArm; M.arms[1].rotation.x = J.rArm;
    M.arms[0].rotation.z = J.lArmZ; M.arms[1].rotation.z = J.rArmZ;
    M.body.position.y = J.bodyY;
    M.body.rotation.x = J.lean;
    M.head.rotation.x = J.headX; M.head.rotation.y = J.headY;
    M.tools.hammer.visible = A === 'hammer';
    M.tools.pick.visible = A === 'pick';
    M.tools.scroll.visible = A === 'read';
    M.tools.binoc.visible = A === 'binoc';
  }

  updateBubble() {
    const d = this.data;
    let text = '', cls = '';
    if (this.task) text = this.task.phase === 'cheer' ? '✨' : '🪨';
    else if (this.leaving) text = '👋';
    else if (d.state === 'thinking') text = '💭';
    else if (d.state === 'working') { const A = ACTIVITY[d.activity] || ACTIVITY.other; text = `${A.icon} ${shortTool(d.tool)}`; }
    else if (d.state === 'waiting') { text = '❗ needs you'; cls = 'urgent'; }
    else if (d.state === 'resting' && Date.now() - d.since > 20000) text = '💤';
    const key = text + cls;
    if (key === this.bubbleText) return;
    this.bubbleText = key;
    this.bubbleEl.textContent = text;
    this.bubbleEl.className = 'bubble' + (text ? ' show' : '') + (cls ? ' ' + cls : '');
  }

  dispose() {
    this.mgr.scene.remove(this.root);
    if (this.carry) this.carry.geometry.dispose();
  }
}

export class Workers {
  constructor({ scene, nav, world, teahouse, camera }) {
    Object.assign(this, { scene, nav, world, teahouse, camera });
    this.workers = new Map();
    this.pending = new Set();
    this.initialized = false;
    this.stones = 0;
    this.time = 0;

    // Spots around the teahouse walls, front ones first (they face the camera).
    const C = teahouse.center, W = teahouse.W, D = teahouse.D;
    const s = (x, z, lx, lz) => ({ pos: new THREE.Vector3(x, heightAt(x, z), z), look: new THREE.Vector3(lx, 1.2, lz) });
    const fz = C.z + D / 2 + 0.95, bz = C.z - D / 2 - 0.95, rx = C.x + W / 2 + 0.95, lx = C.x - W / 2 - 0.95;
    this.workSpots = [
      s(C.x - 2.2, fz, C.x - 2.2, fz - 2), s(C.x + 2.2, fz, C.x + 2.2, fz - 2),
      s(rx, C.z + 1.0, rx - 2, C.z + 1.0), s(lx, C.z + 1.0, lx + 2, C.z + 1.0),
      s(C.x - 1.0, fz, C.x - 1.0, fz - 2), s(C.x + 1.0, fz, C.x + 1.0, fz - 2),
      s(rx, C.z - 1.2, rx - 2, C.z - 1.2), s(lx, C.z - 1.2, lx + 2, C.z - 1.2),
      s(C.x - 1.6, bz, C.x - 1.6, bz + 2), s(C.x + 1.6, bz, C.x + 1.6, bz + 2),
    ];
  }

  spot(kind, slot) {
    const list = { work: this.workSpots, pile: this.world.pileSpots, table: this.world.tableSpots, lookout: this.world.lookoutSpots }[kind];
    return list[slot % list.length];
  }

  seatFor(slot) {
    const seats = this.world.seats;
    if (slot < seats.length) return { ...seats[slot], seat: true };
    const extra = this.world.extraRest;
    return { ...extra[(slot - seats.length) % extra.length], seat: false };
  }

  freeSlot() {
    const used = new Set([...this.workers.values()].map((w) => w.slot));
    let i = 0;
    while (used.has(i)) i++;
    return i;
  }

  colorFor(a) {
    const parent = a.parentId && this.workers.get(a.parentId);
    if (parent) return parent.colorIdx;
    const used = new Set([...this.workers.values()].filter((w) => !w.data.parentId).map((w) => w.colorIdx));
    const start = hashString(a.id) % JACKETS.length;
    for (let i = 0; i < JACKETS.length; i++) {
      const c = (start + i) % JACKETS.length;
      if (!used.has(c)) return c;
    }
    return start;
  }

  sync(snap) {
    const ids = new Set(snap.agents.map((a) => a.id));
    for (const a of snap.agents) {
      let w = this.workers.get(a.id);
      if (w && w.leaving) { w.dispose(); this.workers.delete(a.id); w = null; }
      if (!w) {
        let spawn = this.world.entry.clone();
        const parent = a.parentId && this.workers.get(a.parentId);
        if (parent) spawn = parent.pos.clone().add(new THREE.Vector3(0.8, 0, 0.6));
        w = new Worker(this, a, this.freeSlot(), this.colorFor(a), spawn);
        this.workers.set(a.id, w);
        if (!this.initialized) w.snapToGoal(this.time);
      } else {
        w.setData(a);
      }
    }
    for (const w of this.workers.values()) if (!ids.has(w.id) && !w.leaving) w.leave();
    this.stones = snap.stones;
    this.teahouse.placeAllBelow(snap.stones, this.pending);
    this.initialized = true;
  }

  taskDone({ agentId, stoneIndex }) {
    const w = this.workers.get(agentId);
    if (!w || w.dead) { this.teahouse.place(stoneIndex, true); return; }
    this.pending.add(stoneIndex);
    w.queue.push(stoneIndex);
  }

  placed(i) {
    this.pending.delete(i);
    this.teahouse.place(i, true);
  }

  update(dt, t) {
    this.time = t;
    for (const [id, w] of this.workers) {
      w.update(dt, t);
      if (w.dead) { w.dispose(); this.workers.delete(id); }
    }
  }

  list() {
    return [...this.workers.values()].filter((w) => !w.leaving).map((w) => ({
      id: w.id, name: w.data.name, parentId: w.data.parentId, state: w.data.state, tool: w.data.tool, activity: w.data.activity,
      color: hex(w.color), carrying: Boolean(w.task),
    }));
  }
}
