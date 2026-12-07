'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { requestReset } from '@/lib/server/auth-actions';

export default function ForgotPassword() {
  const [state, action, pending] = useActionState(requestReset, {});
  return (
    <main className="grid min-h-svh place-items-center px-6">
      <div className="w-full max-w-sm">
        <h1 className="text-3xl">Reset your password</h1>
        {state.sent ? (
          <p className="mt-4 text-muted-foreground">If that email has an account, a reset link is on its way. It works for an hour.</p>
        ) : (
          <form action={action} className="mt-6 grid gap-4">
            <label htmlFor="email" className="text-sm font-medium">Email</label>
            <input id="email" name="email" type="email" required autoComplete="email" className="h-12 rounded-[10px] border bg-background px-4" />
            {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
            <Button type="submit" disabled={pending} className="h-12 rounded-[10px]">{pending ? 'Sending…' : 'Send reset link'}</Button>
          </form>
        )}
        <Link href="/login" className="mt-6 inline-block text-sm text-muted-foreground hover:text-foreground">Back to sign in</Link>
      </div>
    </main>
  );
}
