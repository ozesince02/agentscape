// Overlay panels: progress, clock + sky phase, location, crew list, connection.
import { LOCATIONS, sunTimes } from './sun.js';
import { phaseName } from './sky.js';
import { ACTIVITY, shortTool } from './workers.js';

const $ = (sel) => document.querySelector(sel);
const fmt = (d) => (d ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--');
const STORAGE_KEY = 'agentscape.location';

export class Hud {
  constructor({ teahouse, workers }) {
    this.teahouse = teahouse;
    this.workers = workers;
    this.stones = 0;
    this.previewMinutes = null;
    this.lastCrewKey = '';
    this.timesKey = '';

    const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('himal-camp.location');
    this.location = LOCATIONS.find((l) => l.id === saved) || LOCATIONS[0];

    const sel = $('#location');
    sel.innerHTML = LOCATIONS.map((l) => `<option value="${l.id}">${l.name}</option>`).join('');
    sel.value = this.location.id;
    sel.addEventListener('change', () => {
      this.location = LOCATIONS.find((l) => l.id === sel.value) || LOCATIONS[0];
      localStorage.setItem(STORAGE_KEY, this.location.id);
      this.timesKey = '';
    });

    const slider = $('#preview-slider');
    $('#preview-toggle').addEventListener('click', () => this.togglePreview());
    $('#preview-live').addEventListener('click', () => this.togglePreview(false));
    slider.addEventListener('input', () => { this.previewMinutes = Number(slider.value); });
    window.addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() === 't' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLSelectElement)) this.togglePreview();
    });
  }

  togglePreview(force) {
    const panel = $('#preview');
    const open = force ?? panel.hidden;
    panel.hidden = !open;
    if (open) {
      const now = new Date();
      const slider = $('#preview-slider');
      slider.value = now.getHours() * 60 + now.getMinutes();
      this.previewMinutes = Number(slider.value);
    } else {
      this.previewMinutes = null;
    }
  }

  currentDate() {
    if (this.previewMinutes == null) return new Date();
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return new Date(d.getTime() + this.previewMinutes * 60000);
  }

  setConnected(ok) {
    const el = $('#conn');
    el.classList.toggle('ok', ok);
    el.querySelector('.text').textContent = ok ? 'live' : 'offline · run npm start';
  }

  setStones(n) { this.stones = n; }

  update(env, date) {
    // Clock and sky
    const phase = phaseName(env, date);
    $('#clock').textContent = fmt(date);
    $('#phase').textContent = phase.name;
    $('#phase-note').textContent = phase.note;
    $('#preview-label').textContent = fmt(date);
    $('#time-card').classList.toggle('previewing', this.previewMinutes != null);

    const key = `${this.location.id}-${date.toDateString()}`;
    if (key !== this.timesKey) {
      this.timesKey = key;
      const t = sunTimes(date, this.location.lat, this.location.lng);
      $('#sun-times').textContent = `☀ ${fmt(t.sunrise)} – ${fmt(t.sunset)}`;
    }

    // Progress
    const p = this.teahouse.progress(this.stones);
    $('#stage').textContent = p.stage;
    $('#stage-count').textContent = `${p.done} / ${p.of}`;
    $('#bar-fill').style.width = `${Math.min(100, (p.done / p.of) * 100)}%`;
    $('#stones').textContent = `${this.stones} ${this.stones === 1 ? 'task' : 'tasks'} finished`;

    // Crew
    const crew = this.workers.list();
    const rows = crew.map((c) => {
      let text = 'resting by the fire', cls = '';
      if (c.carrying) text = 'placing a stone';
      else if (c.state === 'thinking') text = 'thinking';
      else if (c.state === 'working') text = `${(ACTIVITY[c.activity] || ACTIVITY.other).icon} ${shortTool(c.tool)}`;
      else if (c.state === 'waiting') { text = 'needs you'; cls = 'urgent'; }
      return { ...c, text, cls };
    });
    const crewKey = JSON.stringify(rows.map((r) => [r.id, r.name, r.text, r.cls]));
    if (crewKey !== this.lastCrewKey) {
      this.lastCrewKey = crewKey;
      $('#crew-count').textContent = crew.filter((c) => !c.parentId).length;
      $('#crew-list').innerHTML = rows
        .map((r) => `<li class="${r.parentId ? 'sub' : ''} ${r.cls}"><span class="dot" style="background:${r.color}"></span><span class="who">${escapeHtml(r.parentId ? r.name + ' · helper' : r.name)}</span><span class="what">${escapeHtml(r.text)}</span></li>`)
        .join('');
      $('#empty').hidden = crew.length > 0;
      $('#crew').hidden = crew.length === 0;
      const waiting = rows.filter((r) => r.cls === 'urgent').length;
      document.title = waiting ? `(${waiting}❗) Agentscape` : 'Agentscape';
    }
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
