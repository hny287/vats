import { toNextJsHandler } from 'better-auth/next-js';
import { auth } from '@/lib/server/better-auth';

// Better Auth's own endpoints: social sign-in callbacks, password reset links, two-factor, sessions.
export const { GET, POST } = toNextJsHandler(auth);
