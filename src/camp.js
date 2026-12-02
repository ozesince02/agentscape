// Camp state: turns Claude Code hook events into worker states.
// No browser or Electron code here, so the same logic runs in `npm start`
// and inside a future Windows app.

import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';

const MIN = 60 * 1000;

// Which animation/location a tool maps to.
export function classifyTool(tool = '') {
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) return 'build';
  if (/^(Bash|PowerShell|BashOutput|KillShell|Monitor)$/.test(tool)) return 'command';
  if (/^(Read|Grep|Glob|LS|NotebookRead)$/.test(tool)) return 'read';
  if (/^(WebFetch|WebSearch)$/.test(tool) || /browser|chrome/i.test(tool)) return 'web';
  if (/^(Task|Agent)$/.test(tool)) return 'delegate';
  return 'other';
}

function projectName(cwd) {
  if (!cwd) return 'agent';
  const base = path.basename(cwd.replace(/[\\/]+$/, ''));
  if (/^scratch-/.test(base)) return 'scratch';
  return base || 'agent';
}

export class Camp extends EventEmitter {
  constructor({ dataDir }) {
    super();
    this.dataDir = dataDir;
    this.file = path.join(dataDir, 'camp-state.json');
    this.agents = new Map();
    this.stones = 0;
    this.load();
    this.sweepTimer = setInterval(() => this.sweep(), 30 * 1000);
    this.sweepTimer.unref?.();
  }

  load() {
    try {
      const saved = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.stones = Number(saved.stones) || 0;
    } catch { /* first run */ }
  }

  save() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try {
        fs.mkdirSync(this.dataDir, { recursive: true });
        fs.writeFileSync(this.file, JSON.stringify({ stones: this.stones, savedAt: new Date().toISOString() }, null, 2));
      } catch (err) {
        console.error('[camp] could not save state:', err.message);
      }
    }, 300);
  }

  snapshot() {
    return {
      type: 'snapshot',
      stones: this.stones,
      agents: [...this.agents.values()].map((a) => ({
        id: a.id,
        parentId: a.parentId,
        name: a.name,
        project: a.project,
        state: a.state,
        tool: a.tool,
        activity: a.activity,
        since: a.since,
      })),
    };
  }

  ensure(id, { cwd, parentId = null, label } = {}) {
    let a = this.agents.get(id);
    if (!a) {
      const project = projectName(cwd);
      let name = label || project;
      if (!parentId) {
        // Two sessions in the same folder get "#2", "#3"...
        const same = [...this.agents.values()].filter((x) => !x.parentId && x.project === project).length;
        if (same > 0) name = `${project} #${same + 1}`;
      }
      a = { id, parentId, project, name, state: 'resting', tool: null, activity: null, since: Date.now(), last: Date.now() };
      this.agents.set(id, a);
    }
    a.last = Date.now();
    return a;
  }

  setState(a, state, tool = null) {
    if (a.state !== state) a.since = Date.now();
    a.state = state;
    a.tool = tool;
    a.activity = tool ? classifyTool(tool) : null;
  }

  finishTask(a) {
    const stoneIndex = this.stones++;
    this.emit('message', { type: 'task_done', agentId: a.id, stoneIndex });
    this.save();
  }

  remove(id) {
    if (!this.agents.has(id)) return;
    this.agents.delete(id);
    for (const [cid, c] of this.agents) if (c.parentId === id) this.agents.delete(cid);
  }

  // Returns true if the payload was understood.
  handleHook(p) {
    const ev = p?.hook_event_name;
    const sid = p?.session_id;
    if (!ev || !sid) return false;

    // Tool calls made inside a subagent carry agent_id: give them their own worker.
    const isSub = Boolean(p.agent_id) && !['SessionStart', 'SessionEnd', 'SubagentStart', 'SubagentStop'].includes(ev);
    const id = isSub ? `${sid}:${p.agent_id}` : sid;
    if (isSub) this.ensure(sid, { cwd: p.cwd });
    const opts = isSub ? { cwd: p.cwd, parentId: sid, label: p.agent_type || 'helper' } : { cwd: p.cwd };

    switch (ev) {
      case 'SessionStart': {
        const a = this.ensure(sid, opts);
        if (a.state !== 'resting') this.setState(a, 'resting');
        break;
      }
      case 'UserPromptSubmit': {
        this.setState(this.ensure(sid, opts), 'thinking');
        break;
      }
      case 'PreToolUse': {
        this.setState(this.ensure(id, opts), 'working', p.tool_name || 'Tool');
        break;
      }
      case 'PostToolUse':
      case 'PostToolUseFailure': {
        this.setState(this.ensure(id, opts), 'thinking');
        break;
      }
      case 'PermissionRequest': {
        this.setState(this.ensure(id, opts), 'waiting', p.tool_name || null);
        break;
      }
      case 'Notification': {
        const a = this.ensure(sid, opts);
        const type = p.notification_type || '';
        if (type === 'permission_prompt' || (!type && /permission/i.test(p.message || ''))) {
          this.setState(a, 'waiting', a.tool);
        }
        break;
      }
      case 'Stop': {
        const a = this.ensure(sid, opts);
        if (a.state !== 'resting') this.finishTask(a);
        this.setState(a, 'resting');
        break;
      }
      case 'SubagentStart': {
        const subId = `${sid}:${p.agent_id || 'helper'}`;
        this.ensure(sid, { cwd: p.cwd });
        this.setState(this.ensure(subId, { cwd: p.cwd, parentId: sid, label: p.agent_type || 'helper' }), 'thinking');
        break;
      }
      case 'SubagentStop': {
        const subId = p.agent_id ? `${sid}:${p.agent_id}` : null;
        const a = subId && this.agents.get(subId);
        if (a) {
          this.finishTask(a);
          this.remove(subId);
        }
        break;
      }
      case 'SessionEnd': {
        this.remove(sid);
        break;
      }
      default:
        return false;
    }
    this.emit('message', this.snapshot());
    return true;
  }

  // Clean up workers whose sessions vanished without a SessionEnd.
  sweep() {
    const now = Date.now();
    let changed = false;
    for (const [id, a] of this.agents) {
      const quiet = now - a.last;
      if (a.parentId && quiet > 30 * MIN) { this.agents.delete(id); changed = true; }
      else if ((a.state === 'working' || a.state === 'thinking') && quiet > 15 * MIN) { this.setState(a, 'resting'); changed = true; }
      else if (a.state === 'waiting' && quiet > 120 * MIN) { this.setState(a, 'resting'); changed = true; }
      else if (quiet > 8 * 60 * MIN) { this.agents.delete(id); changed = true; }
    }
    if (changed) this.emit('message', this.snapshot());
  }

  close() {
    clearInterval(this.sweepTimer);
  }
}
