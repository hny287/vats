/**
 * Upgrade a from-source install in one step: pnpm vats:upgrade [--force]
 * Pulls, installs, migrates and rebuilds, then restarts the pm2 processes (VATS_PM2_WEB / VATS_PM2_WORKER, default
 * vats-web / vats-worker). Refuses while a call is in progress (it would end as error), unless --force.
 * If the build fails, the previous build is put back and the web app restarted, so the site stays up on the old version.
 * Docker Compose: `docker compose -f docker/compose.yml up -d --build` instead.
 */
import { execSync } from 'node:child_process';
import { cpSync, existsSync, rmSync } from 'node:fs';
import { db } from '@/lib/server/db';

const WEB = process.env.VATS_PM2_WEB ?? 'vats-web', WORKER = process.env.VATS_PM2_WORKER ?? 'vats-worker';
const run = (cmd: string) => { console.log(`\n$ ${cmd}`); execSync(cmd, { stdio: 'inherit' }); };
const fail = (m: string): never => { console.error(`\n${m}`); process.exit(1); };

const busy = await db.selectFrom('runs').select((e) => e.fn.countAll<number>().as('n')).where('status', 'in', ['queued', 'preparing', 'connecting', 'live', 'collecting', 'scoring']).executeTakeFirst();
const talks = await db.selectFrom('talk_sessions').select((e) => e.fn.countAll<number>().as('n')).where('status', 'in', ['queued', 'connecting', 'live']).executeTakeFirst();
await db.destroy();
const active = Number(busy?.n ?? 0) + Number(talks?.n ?? 0);
if (active && !process.argv.includes('--force')) fail(`${active} run(s) or Talk session(s) are queued or in progress. Wait for them to finish, or run again with --force (they end as error).`);
if (execSync('ps -eo args').toString().includes('next build')) fail('Another build is running. Wait for it to finish.');

run('git pull --ff-only');
run('pnpm install --frozen-lockfile');
run('pnpm db:migrate');

const backup = '.next.upgrade-backup';
rmSync(backup, { recursive: true, force: true });
if (existsSync('.next')) cpSync('.next', backup, { recursive: true });
run(`pm2 stop ${WEB}`);
try { run('pnpm build'); }
catch {
  if (existsSync(backup)) { rmSync('.next', { recursive: true, force: true }); cpSync(backup, '.next', { recursive: true }); }
  run(`pm2 restart ${WEB}`);
  fail('The build failed. The previous build is back and the web app restarted; the worker was not restarted. The update itself (git pull, install, migrations) stays applied.');
}
run(`pm2 restart ${WEB} ${WORKER}`);
rmSync(backup, { recursive: true, force: true });
console.log('\nUpgraded. Check /api/health for the version.');
