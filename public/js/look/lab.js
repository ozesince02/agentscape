// The Look Lab panel: switches, plain-words explanations, "show me" views and
// the "describe it in your own words" box.
import * as THREE from 'three';
import { EFFECTS, BY_ID, MOODS, readMood } from './effects.js';
import { GRADES } from './grades.js';
import { swatch } from './textures.js';
import { sunPosition } from '../sun.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const DEG = Math.PI / 180;
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

export class Lab {
  constructor({ look, hud, controls, camera, env }) {
    Object.assign(this, { look, hud, controls, camera, env });
    this.rows = {};
    this.shot = null; // the "show me" view that is open
    this.move = null; // camera on its way somewhere
    this.build();
    this.refresh();
  }

  // ---------- Panel ----------
  build() {
    const box = $('#lab-list');
    let group = '';
    for (const e of EFFECTS) {
      if (e.group !== group) { group = e.group; box.append(el('h3', '', group)); }
      const row = el('div', 'fx');
      const head = el('div', 'fx-head');
      const open = el('button', 'fx-name');
      open.type = 'button';
      open.setAttribute('aria-expanded', 'false');
      open.append(el('span', 'fx-title', e.title), el('span', 'fx-term', e.term));
      const sw = el('input', 'switch');
      sw.type = 'checkbox';
      sw.setAttribute('role', 'switch');
      sw.setAttribute('aria-label', e.title);
      sw.addEventListener('change', () => { this.look.on[e.id] = sw.checked; this.look.save(); this.refresh(); });
      head.append(open, sw);

      const body = el('div', 'fx-body');
      body.hidden = true;
      const text = el('div', 'fx-text');
      text.append(el('p', '', e.what));
      if (e.note) text.append(el('p', 'muted', e.note));
      if (e.swatch) {
        const c = swatch(this.look.pictures, e.swatch);
        c.title = 'The actual picture used for this effect';
        const pic = el('div', 'fx-pic');
        pic.append(c, text);
        body.append(pic);
      } else body.append(text);

      if (e.id === 'grade') {
        const chips = el('div', 'chips');
        this.gradeChips = {};
        for (const [id, g] of Object.entries(GRADES)) {
          const b = el('button', 'chip', g.name);
          b.type = 'button';
          b.addEventListener('click', () => { this.look.grade = id; this.look.on.grade = true; this.look.save(); this.refresh(); });
          chips.append(b);
          this.gradeChips[id] = b;
        }
        body.append(chips);
      }

      const amount = el('label', 'amount');
      const range = el('input');
      range.type = 'range'; range.min = 5; range.max = 100; range.step = 5;
      range.addEventListener('input', () => { this.look.strength[e.id] = range.value / 100; this.look.on[e.id] = true; this.look.save(); this.refresh(); });
      amount.append(el('span', '', 'Subtle'), range, el('span', '', 'Strong'));
      range.setAttribute('aria-label', `${e.title}: strength`);
      body.append(amount);

      const say = el('div', 'say');
      say.append(el('span', 'muted', 'To ask for it, say'), el('q', '', e.say));
      const acts = el('div', 'acts');
      const show = el('button', 'main', 'Show me the difference');
      show.type = 'button';
      show.addEventListener('click', () => this.show(e.id));
      const copy = el('button', '', 'Copy sentence');
      copy.type = 'button';
      copy.addEventListener('click', () => this.copy(e.say, copy, 'Copy sentence'));
      acts.append(show, copy);
      body.append(say, acts);

      open.addEventListener('click', () => { body.hidden = !body.hidden; row.classList.toggle('open', !body.hidden); open.setAttribute('aria-expanded', String(!body.hidden)); });
      row.append(head, body);
      box.append(row);
      this.rows[e.id] = { row, sw, range };
    }

    $('#lab-toggle').addEventListener('click', () => this.toggle());
    $('#lab-close').addEventListener('click', () => this.toggle(false));
    $('#lab-original').addEventListener('click', () => { this.look.setAll(false); this.refresh(); });
    $('#lab-all').addEventListener('click', () => { this.look.setAll(true); this.refresh(); });
    $('#lab-compare').addEventListener('click', () => this.setCompare(this.look.compare ? null : 'all'));
    $('#lab-tour').addEventListener('click', () => this.show(EFFECTS[0].id));

    // Describe it
    const chips = $('#mood-chips');
    for (const m of MOODS.slice(0, 7)) {
      const b = el('button', 'chip', m.label);
      b.type = 'button';
      b.addEventListener('click', () => { $('#mood-text').value = m.label; this.describe(m.label); });
      chips.append(b);
    }
    $('#mood').addEventListener('submit', (ev) => { ev.preventDefault(); this.describe($('#mood-text').value); });
    $('#mood-copy').addEventListener('click', () => this.copy($('#mood-say').textContent, $('#mood-copy'), 'Copy request'));

    // Show-me bar
    $('#show-prev').addEventListener('click', () => this.step(-1));
    $('#show-next').addEventListener('click', () => this.step(1));
    $('#show-done').addEventListener('click', () => this.endShow());

    // Divider
    const wipe = $('#wipe');
    const set = (x) => { this.look.split = THREE.MathUtils.clamp(x, 0.03, 0.97); this.placeWipe(); };
    wipe.addEventListener('pointerdown', (ev) => { wipe.setPointerCapture(ev.pointerId); ev.preventDefault(); wipe.focus(); });
    wipe.addEventListener('pointermove', (ev) => { if (wipe.hasPointerCapture(ev.pointerId)) set(ev.clientX / window.innerWidth); });
    wipe.addEventListener('keydown', (ev) => {
      if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
      ev.preventDefault(); ev.stopPropagation();
      set(this.look.split + (ev.key === 'ArrowLeft' ? -0.03 : 0.03));
    });

    window.addEventListener('keydown', (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const t = ev.target;
      if (t instanceof HTMLSelectElement || (t instanceof HTMLInputElement && t.type === 'text')) return;
      if (ev.key.toLowerCase() === 'l') this.toggle();
      else if (ev.key === 'Escape') { if (this.shot) this.endShow(); else if (this.look.compare) this.setCompare(null); else this.toggle(false); }
      else if (this.shot && !(t instanceof HTMLInputElement) && ev.key === 'ArrowRight') this.step(1);
      else if (this.shot && !(t instanceof HTMLInputElement) && ev.key === 'ArrowLeft') this.step(-1);
    });
  }

  toggle(force) {
    if (this.shot) this.endShow();
    const p = $('#lab');
    p.hidden = !(force ?? p.hidden);
    $('#lab-toggle').setAttribute('aria-expanded', String(!p.hidden));
    if (!p.hidden) p.style.top = `${Math.round($('#time-card').getBoundingClientRect().bottom + 10)}px`;
    document.body.classList.toggle('lab-open', !p.hidden);
    if (p.hidden) this.setCompare(null);
  }

  refresh() {
    let n = 0;
    for (const e of EFFECTS) {
      const r = this.rows[e.id], on = this.look.on[e.id];
      r.sw.checked = on;
      r.range.value = Math.round(this.look.strength[e.id] * 100);
      r.row.classList.toggle('off', !on);
      if (on) n++;
    }
    for (const [id, b] of Object.entries(this.gradeChips)) b.setAttribute('aria-pressed', String(this.look.on.grade && this.look.grade === id));
    $('#lab-count').textContent = `${n} of ${EFFECTS.length} on`;
    $('#lab-original').setAttribute('aria-pressed', String(n === 0));
    $('#lab-all').setAttribute('aria-pressed', String(n === EFFECTS.length));
  }

  async copy(text, button, label) {
    try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; } catch { button.textContent = 'Copy failed'; }
    clearTimeout(button.timer);
    button.timer = setTimeout(() => { button.textContent = label; }, 1500);
  }

  // ---------- Before and after ----------
  setCompare(what) {
    this.look.compare = what;
    const on = !!what;
    $('#wipe').hidden = !on;
    $('#lab-compare').setAttribute('aria-pressed', String(what === 'all'));
    if (on) {
      $('#wipe .left').textContent = what === 'all' ? 'Original' : 'Without';
      $('#wipe .right').textContent = what === 'all' ? 'Your look' : 'With';
      this.placeWipe();
    }
  }
  placeWipe() { $('#wipe').style.left = `${this.look.split * 100}%`; $('#wipe').setAttribute('aria-valuenow', String(Math.round(this.look.split * 100))); }

  // ---------- Your own words ----------
  describe(text) {
    const out = $('#mood-result');
    out.hidden = false;
    const r = text.trim() ? readMood(text) : { found: false };
    $('#mood-ask').hidden = !r.found;
    if (!r.found) {
      $('#mood-why').textContent = text.trim()
        ? 'I only know a limited set of words, and none of those matched. Try words for weather, mood or time, like “misty”, “cozy”, “freezing” or “like a movie”.'
        : 'Type how you want it to feel, then press Try it.';
      return;
    }
    const { look } = this;
    // A whole mood starts from the normal settings, so the result never depends
    // on what was tried before. Naming single effects only changes those.
    if (r.moods.length) for (const e of EFFECTS) { look.on[e.id] = !r.only; look.strength[e.id] = e.strength; }
    for (const [id, v] of Object.entries(r.on)) { look.on[id] = true; look.strength[id] = v; }
    for (const id of r.off) look.on[id] = false;
    if (r.grade) look.grade = r.grade;
    if (r.sun) this.setSun(r.sun);
    look.save();
    this.refresh();

    const on = Object.keys(r.on).map((id) => BY_ID[id]), off = r.off.map((id) => BY_ID[id]);
    const parts = [];
    const why = [...new Set(r.moods.slice(0, 2).flatMap((m) => m.why.filter(([id]) => !r.off.includes(id)).map(([, t]) => t)))];
    if (why.length) parts.push(`I read that as ${list(why)}.`);
    if (on.length) parts.push(`${r.only ? 'Left on' : 'Turned up'}: ${list(on.map((e) => e.title.toLowerCase()))}.`);
    if (off.length) parts.push(`Turned off: ${list(off.map((e) => e.title.toLowerCase()))}.`);
    $('#mood-why').textContent = parts.join(' ');

    const time = r.sun ? (r.sun.alt < 0 ? 'just after sunset' : r.sun.alt < 10 ? (r.sun.evening ? 'with a low evening sun' : 'just after sunrise') : 'in daylight') : '';
    const mood = r.moods.length ? `It should feel ${list(r.moods.slice(0, 2).map((m) => m.feel))}${time ? `, ${time}` : ''}. ` : '';
    const terms = on.map((e) => e.term.toLowerCase().replace('hdri', 'HDRI') + (e.id === 'grade' && r.grade ? ` (${GRADES[r.grade].name.toLowerCase()})` : ''));
    const use = r.only ? 'Keep it flat and simple, with clean shapes and no heavy effects.' : terms.length ? `Use ${list(terms)}.` : '';
    const avoid = off.length ? ` Leave out ${list(off.map((e) => e.term.toLowerCase()))}.` : '';
    $('#mood-say').textContent = `${mood}${use}${avoid}`.trim();
  }

  // ---------- Time of day ----------
  // Minutes after midnight when the sun is at this height today.
  minutesFor({ alt, evening = false }) {
    const { lat, lng } = this.hud.location;
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    let best = 720, err = Infinity;
    for (let m = 0; m < 1440; m += 3) {
      const s = sunPosition(new Date(day.getTime() + m * 60000), lat, lng);
      if ((Math.sin(s.azimuth) > 0) !== evening) continue;
      const d = Math.abs(s.altitude / DEG - alt);
      if (d < err) { err = d; best = m; }
    }
    return best;
  }
  setSun(sun) {
    if ($('#preview').hidden && !this.shot) this.hud.togglePreview(true);
    this.hud.previewMinutes = this.minutesFor(sun);
    $('#preview-slider').value = this.hud.previewMinutes;
  }

  // ---------- Show me ----------
  view() {
    const s = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
    return { target: this.controls.target.clone(), theta: s.theta, phi: s.phi, dist: s.radius };
  }

  step(d) {
    const i = EFFECTS.findIndex((e) => e.id === this.shot);
    this.show(EFFECTS[(i + d + EFFECTS.length) % EFFECTS.length].id);
  }

  show(id) {
    const e = BY_ID[id], c = this.controls;
    if (!this.shot && !this.returning) {
      this.back = { view: this.view(), minutes: this.hud.previewMinutes, min: c.minDistance, max: c.maxDistance, split: this.look.split };
      c.minDistance = 4;
      c.maxDistance = 140;
    }
    this.returning = false;
    this.shot = id;
    document.body.classList.add('showing');
    this.hud.previewMinutes = this.minutesFor(e.shot);
    this.look.split = 0.5;
    this.setCompare(id);
    $('#show').hidden = false;
    $('#show-title').textContent = e.title;
    $('#show-term').textContent = e.term;
    $('#show-what').textContent = e.what;
    $('#show-look').textContent = `Look at: ${e.look.charAt(0).toLowerCase()}${e.look.slice(1)}`;
    $('#show-step').textContent = `${EFFECTS.indexOf(e) + 1} / ${EFFECTS.length}`;

    // Some effects only show when you face the sun, or when it shines from the side.
    const { lat, lng } = this.hud.location;
    const day = new Date();
    day.setHours(0, this.hud.previewMinutes, 0, 0);
    const az = sunPosition(day, lat, lng).azimuth;
    const sunTheta = Math.atan2(-Math.sin(az), Math.cos(az)); // direction of the sun seen from the camp
    let theta = (e.shot.az ?? 0) * DEG;
    if (e.shot.intoSun) theta = sunTheta + Math.PI + 0.2;
    if (e.shot.side) theta = sunTheta + 1.25;
    this.go({ target: new THREE.Vector3(...e.shot.target), theta, phi: Math.PI / 2 - e.shot.pitch * DEG, dist: e.shot.dist * Math.max(1, 1.35 / this.camera.aspect) }, !!e.shot.swing);
  }

  endShow() {
    if (!this.shot) return;
    this.shot = null;
    document.body.classList.remove('showing');
    $('#show').hidden = true;
    this.hud.previewMinutes = this.back.minutes;
    this.look.split = this.back.split;
    this.setCompare(null);
    this.returning = true;
    this.go(this.back.view, false, () => { this.returning = false; this.controls.minDistance = this.back.min; this.controls.maxDistance = this.back.max; });
  }

  go(to, swing, done) {
    const from = this.view();
    const dTheta = Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta)); // the short way round
    this.move = { from, to, dTheta, t: 0, swing, done, time: 0 };
    this.controls.enabled = false;
    this.controls.autoRotate = false;
  }

  update(dt) {
    const m = this.move;
    if (!m) return;
    m.t = Math.min(1, m.t + dt / 1.3);
    const k = m.t * m.t * (3 - 2 * m.t);
    let theta = m.from.theta + m.dTheta * k;
    if (m.swing && m.t >= 1) { m.time += dt; theta += Math.sin(m.time * 1.5) * 0.75; }
    const s = new THREE.Spherical(THREE.MathUtils.lerp(m.from.dist, m.to.dist, k), THREE.MathUtils.lerp(m.from.phi, m.to.phi, k), theta);
    this.controls.target.lerpVectors(m.from.target, m.to.target, k);
    this.camera.position.setFromSpherical(s).add(this.controls.target);
    this.camera.lookAt(this.controls.target);
    if (m.t >= 1 && !m.swing) { this.move = null; this.controls.enabled = true; m.done?.(); }
  }
}
