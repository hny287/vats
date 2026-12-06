import { hash, verify } from '@node-rs/argon2';

const ARGON2ID = 2; // Algorithm.Argon2id (const enum, not importable with isolatedModules)
const PW = { algorithm: ARGON2ID, memoryCost: 19 * 1024, timeCost: 2, parallelism: 1 }; // OWASP minimum for Argon2id
export const MIN_PASSWORD = 12;

export const hashPassword = (pw: string) => hash(pw, PW);
export const verifyPassword = async (h: string, pw: string) => { try { return await verify(h, pw); } catch { return false; } };
