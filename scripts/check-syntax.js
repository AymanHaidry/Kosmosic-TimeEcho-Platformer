#!/usr/bin/env node
const { spawnSync } = require('node:child_process');
const files = [
  'config.js', 'supabase-client.js', 'auth.js', 'entities.js',
  'levels.js', 'renderer.js', 'sounds.js', 'game.js', 'ui.js',
  'studio-overhaul.js'
];
let failed = false;
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    failed = true;
    process.stderr.write(`FAIL ${file}\n${result.stderr}`);
  } else {
    process.stdout.write(`PASS ${file}\n`);
  }
}
if (failed) process.exitCode = 1;
