'use client';

import { useActionState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { login, setupAdmin, verifyTwoFactor, type LoginState } from '@/lib/server/auth-actions';
import { authClient } from '@/lib/auth-client';

// Plain inputs (no data-slot), so the app's IBM field styles don't apply here.
function Field({ id, label, hint, ...p }: { id: string; label: string; hint?: string } & React.ComponentProps<'input'>) {
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <input id={id} name={id} required {...p}
        className="h-12 w-full rounded-[10px] border border-black/15 bg-background px-4 text-base outline-none transition-colors placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/30 dark:border-white/15 dark:bg-transparent" />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function TwoFactorForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(verifyTwoFactor, { twoFactor: true, next } as LoginState);
  return (
    <form action={action} className="relative mt-8 grid gap-5">
      <input type="hidden" name="next" value={next} />
      <Field id="code" label="Code from your authenticator app" inputMode="numeric" autoComplete="one-time-code" autoFocus hint="Or one of your backup codes." />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="trust" /> Trust this device for 30 days</label>
      {state?.error && <p role="alert" className="rounded-[10px] border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">{state.error}</p>}
      <Button type="submit" disabled={pending} className="mt-1 h-12 rounded-[10px] text-base">{pending ? 'Checking…' : 'Verify'}</Button>
    </form>
  );
}

function Social({ social, next }: { social: { google: boolean; microsoft: boolean }; next: string }) {
  const go = (provider: 'google' | 'microsoft') => void authClient.signIn.social({ provider, callbackURL: next, errorCallbackURL: '/login?error=sso' });
  if (!social.google && !social.microsoft) return null;
  return (
    <div className="mt-6 grid gap-3">
      <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" /></div>
      {social.google && <Button type="button" variant="outline" className="h-12 rounded-[10px]" onClick={() => go('google')}>Continue with Google</Button>}
      {social.microsoft && <Button type="button" variant="outline" className="h-12 rounded-[10px]" onClick={() => go('microsoft')}>Continue with Microsoft</Button>}
    </div>
  );
}

export function LoginForm({ mode, next, social, notice }: { mode: 'login' | 'setup'; next: string; social: { google: boolean; microsoft: boolean }; notice?: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(mode === 'login' ? login : (setupAdmin as never), {});
  const setup = mode === 'setup';
  return (
    <div className="w-full max-w-sm">
      <section>
        <h1 className="text-4xl leading-tight">{setup ? 'Create the admin account' : 'Sign in to VATS'}</h1>
        <p className="mt-2 text-muted-foreground">{setup ? 'No users yet. This first account becomes the admin.' : 'Voice Agent Test Simulator.'}</p>
        {notice && <p className="mt-6 rounded-[10px] border px-4 py-3 text-sm">{notice}</p>}
        {state?.twoFactor ? <TwoFactorForm next={state.next ?? next} /> : <>
        <form action={action} className="relative mt-8 grid gap-5">
          <input type="hidden" name="next" value={next} />
          {setup && <Field id="name" label="Your name" autoComplete="name" />}
          <Field id="email" label="Email" type="email" autoComplete="email" />
          <Field id="password" label="Password" type="password" autoComplete={setup ? 'new-password' : 'current-password'} minLength={setup ? 12 : undefined}
            hint={setup ? 'At least 12 characters.' : undefined} />
          {setup && <Field id="confirm" label="Confirm password" type="password" autoComplete="new-password" minLength={12} />}
          {state?.error && <p role="alert" className="rounded-[10px] border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">{state.error}</p>}
          <Button type="submit" disabled={pending} className="mt-1 h-12 rounded-[10px] text-base">
            {pending ? 'One moment…' : setup ? 'Create account and sign in' : <>Sign in <ArrowRight data-icon="inline-end" /></>}
          </Button>
          {!setup && <Link href="/forgot-password" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">Forgot your password?</Link>}
        </form>
        {!setup && <Social social={social} next={next} />}
        </>}
      </section>
    </div>
  );
}
