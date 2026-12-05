import 'dotenv/config';
import { spawn, spawnSync } from 'node:child_process';

const required = [
  'DISCORD_TOKEN',
  'DISCORD_CLIENT_ID',
  'DISCORD_CLIENT_SECRET',
  'DISCORD_REDIRECT_URI',
  'DATABASE_URL',
  'SESSION_SECRET'
];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`[NEXUS] Missing required environment variables: ${missing.join(', ')}`);
  process.exit(1);
}
if (process.env.SESSION_SECRET.length < 32) {
  console.error('[NEXUS] SESSION_SECRET must contain at least 32 characters.');
  process.exit(1);
}

console.log('[NEXUS] Running database migrations before starting services...');
const migration = spawnSync(process.execPath, ['database/migrate.js'], {
  stdio: 'inherit',
  env: process.env
});
if (migration.error) {
  console.error('[NEXUS] Could not start database migration:', migration.error);
  process.exit(1);
}
if (migration.status !== 0) {
  console.error(`[NEXUS] Database migration failed (exit ${migration.status ?? 'unknown'}). Services were not started.`);
  process.exit(migration.status || 1);
}

const children = new Map();
let stopping = false;
let exitCode = 0;

function stopAll(signal = 'SIGTERM', code = 0) {
  if (stopping) return;
  stopping = true;
  exitCode = code;
  console.log(`[NEXUS] Stopping services (${signal})...`);
  for (const child of children.keys()) {
    if (child.exitCode === null && !child.killed) child.kill(signal);
  }
  const forceExit = setTimeout(() => {
    for (const child of children.keys()) {
      if (child.exitCode === null) child.kill('SIGKILL');
    }
    process.exit(exitCode);
  }, 8000);
  forceExit.unref();
  if (children.size === 0) process.exit(exitCode);
}

function launch(name, file) {
  const child = spawn(process.execPath, [file], {
    stdio: 'inherit',
    env: process.env
  });
  children.set(child, name);
  child.once('error', (error) => {
    console.error(`[NEXUS] ${name} failed to launch:`, error);
    stopAll('SIGTERM', 1);
  });
  child.once('exit', (code, signal) => {
    children.delete(child);
    if (!stopping) {
      console.error(`[NEXUS] ${name} exited unexpectedly (code=${code}, signal=${signal}). Stopping the other service.`);
      stopAll('SIGTERM', code && code !== 0 ? code : 1);
    } else if (children.size === 0) {
      process.exit(exitCode);
    }
  });
  return child;
}

process.once('SIGTERM', () => stopAll('SIGTERM', 0));
process.once('SIGINT', () => stopAll('SIGINT', 0));

console.log('[NEXUS] Starting API and Discord bot...');
launch('API', 'dashboard/api/server.js');
launch('Discord bot', 'bot/index.js');
