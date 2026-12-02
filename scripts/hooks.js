#!/usr/bin/env node
// Adds (or removes) the Claude Code hooks that send events to Agentscape.
//   npm run hooks:install     -> adds hooks to ~/.claude/settings.json (backup made first)
//   npm run hooks:uninstall   -> removes only the hooks this script added
//
// Each hook is a single curl call to the local server. If Agentscape isn't
// running, curl fails instantly and `|| true` keeps Claude Code unaffected.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_PORT } from '../src/server.js';

const MARKER = 'src=agentscape';
const OLD_MARKERS = ['src=himal-camp']; // hooks from before the rename are cleaned up too
const port = Number(process.env.PORT) || DEFAULT_PORT;
const COMMAND = `curl -s -m 2 -o /dev/null -X POST -H "Content-Type: application/json" --data-binary @- "http://127.0.0.1:${port}/api/event?${MARKER}" || true`;

// Events with tool matchers get "*"; the rest take no matcher.
const TOOL_EVENTS = ['PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PermissionRequest'];
const OTHER_EVENTS = ['SessionStart', 'SessionEnd', 'UserPromptSubmit', 'Notification', 'Stop', 'SubagentStart', 'SubagentStop'];

const settingsPath = path.join(os.homedir(), '.claude', 'settings.json');
const mode = process.argv[2];

function readSettings() {
  if (!fs.existsSync(settingsPath)) return {};
  const text = fs.readFileSync(settingsPath, 'utf8');
  try {
    return text.trim() ? JSON.parse(text) : {};
  } catch {
    console.error(`Could not parse ${settingsPath}. Fix it or add the hooks by hand (see README). Nothing was changed.`);
    process.exit(1);
  }
}

function isOurs(group) {
  return Array.isArray(group?.hooks) && group.hooks.some((h) => typeof h.command === 'string' && [MARKER, ...OLD_MARKERS].some((m) => h.command.includes(m)));
}

function strip(settings) {
  if (!settings.hooks) return settings;
  for (const ev of Object.keys(settings.hooks)) {
    settings.hooks[ev] = (settings.hooks[ev] || []).filter((g) => !isOurs(g));
    if (settings.hooks[ev].length === 0) delete settings.hooks[ev];
  }
  if (Object.keys(settings.hooks).length === 0) delete settings.hooks;
  return settings;
}

function write(settings) {
  fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
  if (fs.existsSync(settingsPath)) {
    const backup = `${settingsPath}.agentscape-backup-${Date.now()}`;
    fs.copyFileSync(settingsPath, backup);
    console.log(`Backup saved: ${backup}`);
  }
  fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + '\n');
}

if (mode === 'install') {
  const settings = strip(readSettings());
  settings.hooks ||= {};
  const hook = { type: 'command', command: COMMAND, timeout: 5 };
  for (const ev of TOOL_EVENTS) (settings.hooks[ev] ||= []).push({ matcher: '*', hooks: [hook] });
  for (const ev of OTHER_EVENTS) (settings.hooks[ev] ||= []).push({ hooks: [hook] });
  write(settings);
  console.log(`Agentscape hooks added to ${settingsPath}.`);
  console.log('New Claude Code sessions will now show up as workers. Sessions already open pick them up after a restart.');
} else if (mode === 'uninstall') {
  write(strip(readSettings()));
  console.log(`Agentscape hooks removed from ${settingsPath}.`);
} else {
  console.log('Usage: node scripts/hooks.js install|uninstall');
  process.exit(1);
}
