import { createAuthClient } from 'better-auth/react';

// Browser side of Better Auth, only for social sign-in redirects; everything else goes through server actions.
export const authClient = createAuthClient();
