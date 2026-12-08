import { DOCS } from '@/components/site/docs';
import { SITE_DESCRIPTION, SITE_NAME, SITE_PAGES, SITE_TAGLINE, liveSiteUrl, pagePath } from '@/lib/seo';
import { INSTALL_PROMPT } from '@/lib/install-prompt';
import { VERSION } from '@/lib/version';

// Required by the static export. On a server, liveSiteUrl() still makes this run per request.
export const revalidate = false;

/** llms.txt (llmstxt.org): what VATS is and where everything is, for AI assistants. Built from the same tables as the site. */
export async function GET() {
  const base = await liveSiteUrl();
  const page = (path: string) => SITE_PAGES.find((p) => p.path === path)!;
  const link = (path: string, title?: string) => { const p = page(path); return `- [${title ?? p.title}](${base}${pagePath(path)}): ${p.description}`; };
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
