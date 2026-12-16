// One command to present: builds the web app (unless --no-build), starts the SSR server and the
// game API on this machine's LAN address so phones on the same Wi-Fi can join.
// Usage: npm run live            (from the repo root)
import { spawn, spawnSync } from 'node:child_process';
import { networkInterfaces } from 'node:os';

const WEB_PORT = process.env.WEB_PORT ?? '4000';
const API_PORT = '3000';
const ip = Object.values(networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal)?.address ?? 'localhost';

if (!process.argv.includes('--no-build')) {
  console.log('Building the web app…');
  const b = spawnSync('npx', ['ng', 'build'], { cwd: 'apps/web', stdio: 'inherit' });
  if (b.status !== 0) process.exit(b.status ?? 1);
}

const env = { ...process.env, NG_ALLOWED_HOSTS: [ip, 'localhost', '127.0.0.1'].join(','), PUBLIC_WEB_URL: `http://${ip}:${WEB_PORT}` };
// Each server is restarted automatically if it crashes. Live games are saved to apps/api/data,
// so a restart resumes them: the presenter screen and the phones reconnect on their own.
let stopping = false;
const procs = [];
function supervise(name, cmd, args, cwd, port) {
  const start = () => {
    const p = spawn(cmd, args, { cwd, stdio: 'inherit', env: { ...env, PORT: port } });
    procs.push(p);
    p.on('exit', (code) => {
      procs.splice(procs.indexOf(p), 1);
      if (stopping) return;
      console.error(`\n⚠ ${name} stopped (code ${code}). Restarting in 1 s — games in progress are kept.\n`);
      setTimeout(start, 1000);
    });
  };
  start();
}
supervise('Web server', 'node', ['dist/web/server/server.mjs'], 'apps/web', WEB_PORT);
supervise('Game API', 'node', ['--import', 'tsx', 'src/main.ts'], 'apps/api', API_PORT);

setTimeout(() => {
  console.log(`
  ┌──────────────────────────────────────────────────────────┐
    Presenter (this computer):  http://localhost:${WEB_PORT}/host
    Phones (same Wi-Fi):        http://${ip}:${WEB_PORT}/join
    Practice alone:             http://localhost:${WEB_PORT}/practice
  └──────────────────────────────────────────────────────────┘
  If phones can't connect: allow incoming connections for "node" in macOS Firewall,
  and make sure the phones are on the same Wi-Fi (not guest network).`);
}, 2500);

const stop = () => {
  stopping = true;
  procs.forEach((p) => p.kill('SIGTERM'));
  setTimeout(() => process.exit(0), 1500);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
