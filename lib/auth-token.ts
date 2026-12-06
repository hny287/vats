// Signed session token, verified the same way in middleware (Edge) and on the server: uid.version.expiry.signature
export const SESSION_COOKIE = 'vats_session';
export const SESSION_DAYS = 7;

const enc = new TextEncoder();
const b64url = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function hmac(data: string) {
  const s = process.env.APP_SECRET;
  if (!s || s.length < 16) throw new Error('APP_SECRET is not set.');
  const key = await crypto.subtle.importKey('raw', enc.encode(`session:${s}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

export async function signSession(uid: string, version: number) {
  const body = `${uid}.${version}.${Date.now() + SESSION_DAYS * 86_400_000}`;
  return `${body}.${await hmac(body)}`;
}

export async function verifySession(token: string | undefined): Promise<{ uid: string; version: number } | null> {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [uid, ver, exp, sig] = parts;
  const expected = await hmac(`${uid}.${ver}.${exp}`);
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0 || Number(exp) < Date.now()) return null;
  return { uid, version: Number(ver) };
}
