import 'server-only';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { hashRawSync } from '@node-rs/argon2';

// Keys at rest: AES-256-GCM, with the encryption key derived from APP_SECRET by Argon2id.
// Format enc:a2:base64(salt16 | iv12 | tag16 | body). Changing APP_SECRET makes stored keys unreadable.
const PREFIX = 'enc:a2:';
const ARGON2ID = 2; // Algorithm.Argon2id (const enum, not importable with isolatedModules)
const KDF = { algorithm: ARGON2ID, memoryCost: 64 * 1024, timeCost: 3, parallelism: 1, outputLen: 32 };

const secret = () => {
  const s = process.env.APP_SECRET;
  if (!s || s.length < 16) throw new Error('APP_SECRET (16+ characters) must be set to store keys.');
  return s;
};
// ponytail: one salt per process with cached keys, so Argon2id runs once per salt rather than per value.
const processSalt = randomBytes(16);
const keys = new Map<string, Buffer>();
function keyFor(salt: Buffer) {
  const id = `${createHash('sha256').update(secret()).digest('hex')}:${salt.toString('hex')}`;
  let k = keys.get(id);
  if (!k) keys.set(id, (k = hashRawSync(secret(), { ...KDF, salt })));
  return k;
}

export function seal(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', keyFor(processSalt), iv);
  const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return PREFIX + Buffer.concat([processSalt, iv, c.getAuthTag(), body]).toString('base64');
}

export function unseal(sealed: string): string | null {
  if (!sealed.startsWith(PREFIX)) return null;
  try {
    const raw = Buffer.from(sealed.slice(PREFIX.length), 'base64');
    const d = createDecipheriv('aes-256-gcm', keyFor(raw.subarray(0, 16)), raw.subarray(16, 28));
    d.setAuthTag(raw.subarray(28, 44));
    return Buffer.concat([d.update(raw.subarray(44)), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export const sealAll = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'string' && v.trim()).map(([k, v]) => [k, seal(v.trim())]));
/** Which credential fields are stored, never their values. */
export const storedFields = (o: unknown) => Object.keys(o && typeof o === 'object' ? o : {}).sort();
