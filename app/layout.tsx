import type { Metadata } from 'next';
import { IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google';
import { SITE_FONTS } from '@/components/site/style';
import { ThemeProvider } from 'next-themes';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/sonner';
import './globals.css';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, liveSiteUrl } from '@/lib/seo';

const sans = IBM_Plex_Sans({ subsets: ['latin'], weight: ['300', '400', '500', '600'], variable: '--font-plex', display: 'swap' });
const mono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-plex-mono', display: 'swap' });

// Absolute URLs (canonical, share previews) use this install's own PUBLIC_URL, read at request time.
export async function generateMetadata(): Promise<Metadata> {
  const base = await liveSiteUrl();
  return {
    ...(base && { metadataBase: new URL(base) }),
    title: { default: `${SITE_NAME}: ${SITE_TAGLINE}`, template: `%s · ${SITE_NAME}` },
    description: SITE_DESCRIPTION,
    applicationName: SITE_NAME,
    keywords: ['voice agent testing', 'voice AI testing', 'voice agent QA', 'conversational AI testing', 'Vapi testing', 'LLM judge', 'self-hosted', 'open source'],
    openGraph: { siteName: SITE_NAME, type: 'website', title: `${SITE_NAME}: ${SITE_TAGLINE}`, description: SITE_DESCRIPTION, images: [{ url: '/og.png', width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image', images: ['/og.png'] },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${sans.variable} ${mono.variable} ${SITE_FONTS}`}>
      <body>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <TooltipProvider>{children}</TooltipProvider>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
