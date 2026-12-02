#!/usr/bin/env node
// Sends pretend Claude Code hook events to a running Himal Camp, so you can
// watch the workers without real agents.   npm run demo   (add -- --loop to repeat)

import { DEFAULT_PORT } from '../src/server.js';

const port = Number(process.env.PORT) || DEFAULT_PORT;
const URL = `http://127.0.0.1:${port}/api/event`;
const loop = process.argv.includes('--loop');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);

async function send(session, event, extra = {}) {
  const body = { session_id: session.id, cwd: session.cwd, hook_event_name: event, ...extra };
  try {
    await fetch(URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    console.error(`Could not reach Himal Camp at ${URL}. Start it first with: npm start`);
    process.exit(1);
  }
}

const sessions = [
  { id: 'demo-trek', cwd: 'C:/code/trek-planner' },
  { id: 'demo-blog', cwd: 'C:/code/photo-blog' },
  { id: 'demo-api', cwd: 'C:/code/weather-api' },
];

const TOOLS = ['Read', 'Grep', 'Edit', 'Edit', 'Write', 'Bash', 'Bash', 'WebSearch', 'Glob', 'Edit'];

async function task(s, { steps = 6, ask = false, helper = false } = {}) {
  await send(s, 'UserPromptSubmit', { prompt: 'demo task' });
  await sleep(rand(1500, 3000));
  for (let i = 0; i < steps; i++) {
    const tool = TOOLS[Math.floor(Math.random() * TOOLS.length)];
    await send(s, 'PreToolUse', { tool_name: tool });
    if (ask && i === 2) {
      await send(s, 'PermissionRequest', { tool_name: 'Bash' });
      console.log(`  ${s.cwd.split('/').pop()} is waiting for permission...`);
      await sleep(6000);
    }
    await sleep(rand(2500, 5000));
    await send(s, 'PostToolUse', { tool_name: tool });
    await sleep(rand(600, 1500));
    if (helper && i === 1) {
      const sub = { agent_id: `helper-${Date.now()}`, agent_type: 'Explore' };
      await send(s, 'PreToolUse', { tool_name: 'Agent' });
      await send(s, 'SubagentStart', sub);
      for (let k = 0; k < 3; k++) {
        await send(s, 'PreToolUse', { tool_name: k === 1 ? 'Grep' : 'Read', ...sub });
        await sleep(rand(2000, 3500));
        await send(s, 'PostToolUse', { tool_name: 'Read', ...sub });
      }
      await send(s, 'SubagentStop', sub);
      await send(s, 'PostToolUse', { tool_name: 'Agent' });
    }
  }
  await send(s, 'Stop');
  console.log(`  ${s.cwd.split('/').pop()} finished a task (+1 stone)`);
}

async function run() {
  console.log('Demo: three agents arrive at camp...');
  for (const s of sessions) { await send(s, 'SessionStart', { source: 'startup' }); await sleep(1500); }
  await sleep(3000);
  await Promise.all([
    task(sessions[0], { steps: 5 }).then(() => sleep(4000)).then(() => task(sessions[0], { steps: 4, helper: true })),
    sleep(2500).then(() => task(sessions[1], { steps: 7, ask: true })),
    sleep(9000).then(() => task(sessions[2], { steps: 4 })).then(() => sleep(3000)).then(() => task(sessions[2], { steps: 3 })),
  ]);
  await sleep(5000);
  if (!loop) {
    for (const s of sessions) { await send(s, 'SessionEnd'); await sleep(1200); }
    console.log('Demo done. The workers walked home; the stones they placed stay.');
  }
}

do { await run(); } while (loop);
