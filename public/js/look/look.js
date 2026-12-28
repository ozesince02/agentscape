// Keeps the state of every effect, applies it to the scene and draws the frame,
// including the split before/after view.
import * as THREE from 'three';
import { U } from './uniforms.js';
import { makeTextures } from './textures.js';
import { SkyLight } from './skylight.js';
import { Particles } from './particles.js';
import { Pipeline } from './pipeline.js';
import { EFFECTS, BY_ID } from './effects.js';
import { GRADES } from './grades.js';

const KEY = 'agentscape.look';
const IDS = EFFECTS.map((e) => e.id);
const zero = () => Object.fromEntries(IDS.map((id) => [id, 0]));

export class Look {
  constructor({ renderer, scene, camera, sky, world, teahouse }) {
    Object.assign(this, { renderer, scene, camera, sky, world, teahouse });
    const tex = makeTextures();
    U.uNoiseTex.value = tex.noise;
    U.uNormalTex.value = tex.normal;
    this.pictures = tex.data;
    this.skyLight = new SkyLight(renderer, scene, sky.uniforms);
    this.particles = new Particles(scene, world.firePos);
    this.pipeline = new Pipeline(renderer, scene, camera, sky.sun);

    this.on = {};
    this.strength = {};
    this.grade = 'film';
    for (const e of EFFECTS) { this.on[e.id] = true; this.strength[e.id] = e.strength; }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) this.on.blur = false;
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
      for (const id of IDS) {
        if (typeof saved.on?.[id] === 'boolean') this.on[id] = saved.on[id];
        if (saved.strength?.[id] >= 0 && saved.strength[id] <= 1) this.strength[id] = saved.strength[id];
      }
      if (GRADES[saved.grade]) this.grade = saved.grade;
    } catch { /* unreadable settings: keep the defaults */ }
    this.amt = zero();
    for (const id of IDS) this.amt[id] = this.goal(id);
    // null, 'all' (original against yours) or one effect id (without it against with it)
    this.compare = null;
    this.split = 0.5;
  }

  goal(id) { return this.on[id] ? this.strength[id] : 0; }
  save() { localStorage.setItem(KEY, JSON.stringify({ on: this.on, strength: this.strength, grade: this.grade })); }
  // Everything on also puts the strengths back to normal.
  setAll(v) {
    for (const id of IDS) { this.on[id] = v; if (v) this.strength[id] = BY_ID[id].strength; }
    this.save();
  }

  resize() { this.pipeline.setSize(); }

  // Put a set of strengths into the scene.
  apply(a) {
    U.uNoise.value = a.noise; U.uBump.value = a.bump; U.uRough.value = a.rough; U.uSss.value = a.sss;
    U.uSky.value = a.sky; U.uRefl.value = a.mirror; U.uParticles.value = a.drift;
    this.scene.environmentIntensity = a.sky;
    this.sky.sun.shadow.radius = 1 + a.shadows * 20;
    this.world.fireGlow.visible = a.beams < 0.05; // the real haze replaces the painted halo
    this.particles.points.visible = a.drift > 0.001;
  }

  update(dt, time, env, place) {
    U.uTime.value = time % 10000;
    const k = 1 - Math.exp(-dt * 7);
    for (const id of IDS) {
      const g = this.goal(id);
      this.amt[id] += (g - this.amt[id]) * k;
      if (Math.abs(g - this.amt[id]) < 0.004) this.amt[id] = g;
    }
    this.skyLight.update(env, place);
    const [fire, house, tent] = this.pipeline.glow;
    this.world.fireLight.getWorldPosition(fire.pos);
    fire.col.setRGB(1, 0.42, 0.13).multiplyScalar(this.world.fireLight.intensity * 0.007);
    this.teahouse.houseLight.getWorldPosition(house.pos);
    house.col.setRGB(1, 0.62, 0.28).multiplyScalar(this.teahouse.houseLight.intensity * 0.007);
    tent.pos.copy(U.uLampPos.value);
    tent.col.copy(U.uLampCol.value).multiplyScalar(0.011);
  }

  render(dt) {
    const r = this.renderer;
    this.particles.pixels.value = r.getDrawingBufferSize(new THREE.Vector2()).y / 2;
    const opts = { grade: this.grade, dt };
    if (!this.compare) {
      this.apply(this.amt);
      this.pipeline.render(this.amt, opts);
    } else {
      const one = this.compare !== 'all';
      const before = one ? { ...this.amt, [this.compare]: 0 } : zero();
      const after = one ? { ...this.amt, [this.compare]: Math.max(this.strength[this.compare], 0.3) } : this.amt;
      const w = window.innerWidth, h = window.innerHeight, x = Math.round(w * this.split);
      const post = (a) => a.ao + a.beams + a.blur + a.grade > 0.001;
      opts.through = post(before) || post(after);
      const auto = r.shadowMap.autoUpdate;
      r.setScissorTest(true);
      if (x > 0) {
        r.setScissor(0, 0, x, h);
        this.apply(before);
        this.pipeline.render(before, opts);
        r.shadowMap.autoUpdate = false; // same shadows for the other half
      }
      if (x < w) {
        r.setScissor(x, 0, w - x, h);
        this.apply(after);
        this.pipeline.render(after, opts);
      }
      r.shadowMap.autoUpdate = auto;
      r.setScissorTest(false);
    }
    this.pipeline.remember();
  }
}
