import { randomUUID } from 'node:crypto';
import { APIError, betterAuth } from 'better-auth';
import { nextCookies } from 'better-auth/next-js';
import { twoFactor } from 'better-auth/plugins';
import { apiKey } from '@better-auth/api-key';
import { db } from '@/lib/server/db';
import { hashPassword, verifyPassword } from '@/lib/password';
import { sendResetEmail } from '@/lib/server/auth-mail';
import { audit } from '@/lib/server/audit';
import { deviceName } from '@/lib/device';

/**
 * Authentication: Better Auth on our own Postgres (Kysely). It owns sign-in, sessions, two-factor, Google/Microsoft
 * sign-in, password reset and API keys. Authorisation (roles → permissions) stays ours: lib/permissions.ts plus the
 * `roles` table, checked in lib/server/auth.ts — Better Auth only supports runtime roles inside organizations.
 *
 * Tables: our existing `users` (mapped below); Better Auth's own tables keep its default column names.
 */
const env = process.env;
const base = (env.PUBLIC_URL ?? 'http://127.0.0.1:3200').replace(/\/$/, '');

export const auth = betterAuth({
  appName: 'VATS',
  telemetry: { enabled: false }, // never report usage (see lib/server/db.ts)
  baseURL: base,
  secret: env.BETTER_AUTH_SECRET ?? env.APP_SECRET,
  trustedOrigins: [base],
  database: { db, type: 'postgres' },
  advanced: {
    database: { generateId: () => randomUUID() },
    cookiePrefix: 'vats',
    // We sit behind nginx; take the client address from its headers.
    ipAddress: { ipAddressHeaders: ['x-forwarded-for', 'x-real-ip'] },
  },
  user: {
    modelName: 'users',
    fields: { emailVerified: 'email_verified', createdAt: 'created_at', updatedAt: 'updated_at', image: 'image' },
    additionalFields: {
      role: { type: 'string', required: false, input: false, defaultValue: 'viewer' },
      disabled: { type: 'boolean', required: false, input: false, defaultValue: false },
      lastLoginAt: { type: 'date', required: false, input: false, fieldName: 'last_login_at' },
    },
  },
  // The real limit is Settings → Security → session length (checked in currentUser); this is only the ceiling.
  session: { expiresIn: 30 * 86400, updateAge: 86400 },
  emailAndPassword: {
    enabled: true,
    disableSignUp: true, // people are added by an admin (Settings → Team) or `pnpm user:add`
    minPasswordLength: 12,
    password: { hash: hashPassword, verify: ({ hash, password }) => verifyPassword(hash, password) },
    resetPasswordTokenExpiresIn: 3600,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => { void sendResetEmail(user.email, user.name, url); },
  },
  account: { accountLinking: { enabled: true, trustedProviders: ['google', 'microsoft'] } },
  // Only providers with keys in .env are offered; both sign in existing people only (no sign-up from outside).
  socialProviders: {
    ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, disableSignUp: true, prompt: 'select_account' as const } } : {}),
    ...(env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET ? { microsoft: { clientId: env.MICROSOFT_CLIENT_ID, clientSecret: env.MICROSOFT_CLIENT_SECRET, tenantId: env.MICROSOFT_TENANT_ID ?? 'common', disableSignUp: true } } : {}),
  },
  databaseHooks: {
    session: {
      create: {
        // Disabled people never get a session, whatever way they sign in.
        before: async (s) => {
          const u = await db.selectFrom('users').select(['disabled', 'email']).where('id', '=', s.userId).executeTakeFirst();
          if (!u || u.disabled) throw new APIError('FORBIDDEN', { message: 'This account is disabled. Ask an admin.' });
          await audit({ id: s.userId, name: u.email }, 'auth.sign_in', `Signed in (${deviceName(s.userAgent ?? null)})`);
          await db.updateTable('users').set({ last_login_at: new Date().toISOString() }).where('id', '=', s.userId).execute();
          return { data: s };
        },
      },
    },
  },
  plugins: [
    twoFactor({ issuer: 'VATS', schema: { user: { fields: { twoFactorEnabled: 'two_factor_enabled' } } } }),
    apiKey({
      defaultPrefix: 'vats_live_',
      // Our API takes "Authorization: Bearer <key>"; x-api-key works too.
      customAPIKeyGetter: (ctx) => ctx.headers?.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1] ?? ctx.headers?.get('x-api-key') ?? null,
      rateLimit: { enabled: false },
      keyExpiration: { defaultExpiresIn: null, maxExpiresIn: 3650 },
    }),
    nextCookies(), // keep last: lets server actions set the session cookie
  ],
});

export const SOCIAL = { google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET), microsoft: !!(env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET) };
