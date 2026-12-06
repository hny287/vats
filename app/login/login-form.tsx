'use client';

import { useActionState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { login, setupAdmin } from '@/lib/server/auth-actions';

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

export function LoginForm({ mode, next }: { mode: 'login' | 'setup'; next: string }) {
  const [state, action, pending] = useActionState(mode === 'login' ? login : setupAdmin, { error: '' });
  const setup = mode === 'setup';
  return (
    <div className="w-full max-w-sm">
      <section>
        <h1 className="text-4xl leading-tight">{setup ? 'Create the admin account' : 'Sign in to VATS'}</h1>
        <p className="mt-2 text-muted-foreground">{setup ? 'No users yet. This first account becomes the admin.' : 'Voice Agent Test Simulator.'}</p>
        <form action={action} className="relative mt-8 grid gap-5">
          <input type="hidden" name="next" value={next} />
          {setup && <Field id="name" label="Your name" autoComplete="name" />}
          <Field id="email" label="Email" type="email" autoComplete="email" />
          <Field id="password" label="Password" type="password" autoComplete={setup ? 'new-password' : 'current-password'} minLength={setup ? 12 : undefined}
            hint={setup ? 'At least 12 characters. Stored as an Argon2id hash.' : undefined} />
          {setup && <Field id="confirm" label="Confirm password" type="password" autoComplete="new-password" minLength={12} />}
          {state?.error && <p role="alert" className="rounded-[10px] border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">{state.error}</p>}
          <Button type="submit" disabled={pending} className="mt-1 h-12 rounded-[10px] text-base">
            {pending ? 'One moment…' : setup ? 'Create account and sign in' : <>Sign in <ArrowRight data-icon="inline-end" /></>}
          </Button>
        </form>
      </section>
    </div>
  );
}
