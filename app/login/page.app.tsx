import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, AudioLines } from 'lucide-react';
import { currentUser, hasUsers } from '@/lib/server/auth';
import { AsciiBg } from '@/components/site/ascii-bg';
import { ThemeToggle } from '@/components/site/nav';
import { SITE_THEME } from '@/components/site/style';
import { RunTimeline } from '@/components/site/visuals';
import { SOCIAL } from '@/lib/server/better-auth';
import { LoginForm } from './login-form';
import { VERSION } from '@/lib/version';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sign in · VATS' };

const Logo = () => <Link href="/" className="flex items-center gap-2 font-medium"><AudioLines className="size-5 text-primary" aria-hidden /> VATS</Link>;

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string; error?: string }> }) {
  if (await currentUser()) redirect('/');
  const { next, reset, error } = await searchParams;
  const notice = reset ? 'Password changed. Sign in with the new one.' : error ? 'That account isn’t set up for this sign-in. Ask an admin to add you first.' : undefined;
  return (
    <div className={`${SITE_THEME} grid lg:grid-cols-[1.15fr_1fr]`}>
      {/* brand side: headline on top, the example run over the glow below. Hidden on phones. */}
      <aside className="relative isolate hidden min-h-svh flex-col justify-between gap-10 overflow-hidden border-r p-10 lg:flex xl:p-14">
        <AsciiBg variant="hero" className="top-[-30%]" />
        <Logo />
        <div className="max-w-xl">
          <h2 className="text-4xl leading-[1.08] xl:text-5xl">Let a voice agent test your voice agent.</h2>
          <p className="mt-4 text-lg text-muted-foreground">A tester agent calls yours, works through your test cases out loud, and VATS scores every turn.</p>
        </div>
        <RunTimeline />
      </aside>

      {/* form side */}
      <main className="flex min-h-svh flex-col">
        <header className="flex h-16 items-center justify-between px-6 lg:justify-end">
          <span className="lg:hidden"><Logo /></span>
          <div className="flex items-center gap-2">
            <Link href="/" className="inline-flex items-center gap-2 px-2 py-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" aria-hidden /> Back to the site</Link>
            <ThemeToggle />
          </div>
        </header>
        <div className="grid flex-1 place-items-center px-6 pb-16">
          <LoginForm mode={(await hasUsers()) ? 'login' : 'setup'} next={next ?? '/'} social={SOCIAL} notice={notice} />
        </div>
        <p className="pb-6 text-center font-mono text-xs text-muted-foreground">VATS v{VERSION}</p>
      </main>
    </div>
  );
}
