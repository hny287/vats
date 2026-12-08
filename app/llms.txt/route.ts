import { DOCS } from '@/components/site/docs';
import { SITE_DESCRIPTION, SITE_NAME, SITE_PAGES, SITE_TAGLINE, siteUrl } from '@/lib/seo';
import { INSTALL_PROMPT } from '@/lib/install-prompt';
import { VERSION } from '@/lib/version';

export const dynamic = 'force-dynamic';

/** llms.txt (llmstxt.org): what VATS is and where everything is, for AI assistants. Built from the same tables as the site. */
export function GET() {
  const base = siteUrl();
  const page = (path: string) => SITE_PAGES.find((p) => p.path === path)!;
  const link = (path: string, title?: string) => { const p = page(path); return `- [${title ?? p.title}](${base}${path}): ${p.description}`; };
  const body = [
    `# ${SITE_NAME} (${SITE_TAGLINE})`,
    '',
    `> ${SITE_DESCRIPTION}`,
    '',
    `Version ${VERSION}. Open source (GPL-3.0): https://github.com/hny287/vats. Self-hosted with Docker Compose; bring your own API keys. VATS sends no telemetry and nothing to its authors.`,
    '',
    '## Site',
    ...['/get-started', '/product', '/use-cases', '/integrations', '/security', '/faq'].map((p) => link(p)),
    '',
    ...DOCS.flatMap((g) => [`## Docs: ${g.group}`, ...g.pages.map(([href, title]) => link(href, title)), '']),
    '## Install with an AI coding agent',
    '',
    'Paste this prompt into an AI coding agent that can run commands on the target server:',
    '',
    '```',
    INSTALL_PROMPT,
    '```',
    '',
  ].join('\n');
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
