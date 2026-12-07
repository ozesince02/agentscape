#!/usr/bin/env node
// Run Agentscape as a local web page: `npm start`, or `npm run open` to also open the browser.
import { exec } from 'node:child_process';
import { startServer, DEFAULT_PORT } from '../src/server.js';

process.title = 'Agentscape - close this window to stop';
const port = Number(process.env.PORT) || DEFAULT_PORT;

try {
  const { url, camp } = await startServer({ port });
  console.log(`\n  🏔  Agentscape is running at ${url}\n`);
  console.log(`  Progress: ${camp.stones} tasks finished (saved in ${camp.dataDir})\n`);
  console.log('  Leave this window open. Your Claude Code hooks send events here.');
  console.log('  To close Agentscape, press Ctrl+C in this window (or just close it).');
  console.log('  Try it without Claude: open another terminal and run  npm run demo\n');
  if (process.argv.includes('--open')) {
    const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
    exec(cmd);
  }
} catch (err) {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n  Port ${port} is already in use. Agentscape may already be running: open http://127.0.0.1:${port}/\n`);
  } else {
    console.error(err);
  }
  process.exit(1);
}
