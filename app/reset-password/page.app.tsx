'use client';

import { use, useActionState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { resetPassword } from '@/lib/server/auth-actions';

export default function ResetPassword({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = use(searchParams);
  const [state, action, pending] = useActionState(resetPassword, {});
  const field = 'h-12 rounded-[10px] border bg-background px-4';
  return (
    <main className="grid min-h-svh place-items-center px-6">
      <div className="w-full max-w-sm">
        <h1 className="text-3xl">Choose a new password</h1>
        {!token || error ? (
          <p className="mt-4 text-muted-foreground">This reset link is invalid or has expired. <Link href="/forgot-password" className="underline">Ask for a new one</Link>.</p>
        ) : (
          <form action={action} className="mt-6 grid gap-4">
            <input type="hidden" name="token" value={token} />
            <label htmlFor="password" className="text-sm font-medium">New password</label>
            <input id="password" name="password" type="password" required minLength={12} autoComplete="new-password" className={field} />
            <label htmlFor="confirm" className="text-sm font-medium">Confirm it</label>
            <input id="confirm" name="confirm" type="password" required minLength={12} autoComplete="new-password" className={field} />
            {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
            <Button type="submit" disabled={pending} className="h-12 rounded-[10px]">{pending ? 'Saving…' : 'Set password'}</Button>
          </form>
        )}
      </div>
    </main>
  );
}
