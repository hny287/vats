import { stdin, stdout } from 'node:process';
import { sql } from 'kysely';
import { db } from '@/lib/server/db';
import { MIN_PASSWORD, hashPassword } from '@/lib/password';

const usage = 'Usage: pnpm user:add <email> "<name>" [admin|member]\nThe password is asked for at a hidden prompt (or read from stdin when piped).';
const [email, name, role = 'admin'] = process.argv.slice(2);
const fail = (m: string): never => { console.error(m); process.exit(1); };
if (!email || !name) fail(usage);
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('That email does not look valid.');
if (role !== 'admin' && role !== 'member') fail('Role must be admin or member.');

function hidden(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    stdout.write(prompt);
    let buf = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (ch: string) => {
      for (const c of ch) {
        if (c === '\r' || c === '\n') { stdin.setRawMode(false); stdin.pause(); stdin.off('data', onData); stdout.write('\n'); return resolve(buf); }
        if (c === '\u0003') { stdout.write('\n'); process.exit(130); }
        if (c === '\u007f' || c === '\b') buf = buf.slice(0, -1);
        else buf += c;
      }
    };
    stdin.on('data', onData);
  });
}
async function piped(): Promise<string> {
  let s = '';
  for await (const chunk of stdin) s += chunk;
  return s.split(/\r?\n/)[0];
}

const existing = await db.selectFrom('users').select('id').where(sql`lower(email)`, '=', email.toLowerCase()).executeTakeFirst();
if (existing) { await db.destroy(); fail(`A user with ${email} already exists.`); }

let password: string;
if (stdin.isTTY) {
  password = await hidden(`Password for ${email} (${MIN_PASSWORD}+ characters): `);
  if (password !== (await hidden('Repeat password: '))) { await db.destroy(); fail('The passwords do not match.'); }
} else password = await piped();
if (password.length < MIN_PASSWORD) { await db.destroy(); fail(`Use at least ${MIN_PASSWORD} characters.`); }

await db.insertInto('users').values({ email: email.toLowerCase(), name, role, password_hash: await hashPassword(password) }).execute();
console.log(`Created ${role} ${name} <${email.toLowerCase()}>. Sign in at the app's /login page.`);
await db.destroy();
