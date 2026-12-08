import type { Metadata } from 'next';
import { connection } from 'next/server';
import { DOCS } from '@/components/site/docs';

/**
 * One table for every public page: its title and description feed the page's <head>, the sitemap and /llms.txt.
 * Absolute URLs come from this install's PUBLIC_URL at request time (no address is written in the code).
 */
export const SITE_NAME = 'VATS';
export const SITE_TAGLINE = 'Voice Agent Test Simulator';
export const SITE_DESCRIPTION = 'Open-source, self-hosted testing for voice AI agents. A tester agent calls your agent on Vapi, Bolna or your own stack, every word and silence is measured from the audio, and a judge scores each case against your rubric. Your data never leaves your server.';

export const siteUrl = () => (process.env.PUBLIC_URL ?? '').replace(/\/$/, '');

/** Page paths as served: the static export puts each page in its own folder, so its address ends in a slash. */
export const pagePath = (path: string) => (process.env.VATS_STATIC && path !== '/' ? `${path}/` : path);

/** The site URL, read per request on a server (each install's own address); fixed at build time in the static export. */
export async function liveSiteUrl() {
  if (!process.env.VATS_STATIC) await connection();
  return siteUrl();
}

export const SITE_PAGES: { path: string; title: string; description: string }[] = [
  { path: '/', title: `${SITE_NAME}: ${SITE_TAGLINE}`, description: SITE_DESCRIPTION },
  { path: '/get-started', title: 'Get started', description: 'Install VATS on your own server with Docker Compose in about ten minutes, or paste one prompt into your AI coding agent and let it set everything up.' },
  { path: '/product', title: 'Product', description: 'How VATS tests voice agents: tester characters, test suites, measured latency and interruptions from the audio, rubric scoring, regressions and run reports.' },
  { path: '/use-cases', title: 'Use cases', description: 'Where teams use VATS: regression testing before every prompt change, comparing models and voices, CI gates, and checking agents follow policy.' },
  { path: '/integrations', title: 'Integrations', description: 'Voice platforms, judge models and speech-to-text providers VATS works with, and the status of each connector. Bring your own keys.' },
  { path: '/security', title: 'Security', description: 'VATS sends nothing to its authors or anyone else: no telemetry, no analytics, no account. Keys encrypted at rest, roles, API keys and an audit log.' },
  { path: '/faq', title: 'FAQ', description: 'Common questions about VATS: what it tests, what it costs, which platforms and models it supports, and where your data goes.' },
  { path: '/docs', title: 'Docs', description: 'VATS documentation: install, configure, connect voice platforms, create tester agents, run and score tests, and use the REST API.' },
  { path: '/docs/quickstart', title: 'Quickstart', description: 'From a fresh VATS install to your first scored voice agent test run.' },
  { path: '/docs/testers', title: 'Tester agents', description: 'Create the tester agent that plays the caller: persona, tonality, behaviour and voice, created on your own platform account.' },
  { path: '/docs/install', title: 'Installation', description: 'Install VATS with Docker Compose, on a laptop with the bundled test agents, or without Docker.' },
  { path: '/docs/configuration', title: 'Configuration', description: 'The environment variables VATS needs, and what is configured in the app instead.' },
  { path: '/docs/deploy', title: 'Production deployment', description: 'Run VATS in production on one Linux server with HTTPS, LiveKit and PostgreSQL.' },
  { path: '/docs/upgrading', title: 'Upgrades and backups', description: 'Upgrade VATS safely and back up the database, recordings and secrets.' },
  { path: '/docs/privacy', title: 'Privacy and your data', description: 'Everything VATS stores stays on your server. Every outbound connection, and exactly what it sends.' },
  { path: '/docs/architecture', title: 'Architecture', description: 'How VATS fits together: the Next.js web app, the run worker, PostgreSQL and a self-hosted LiveKit server.' },
  { path: '/docs/runs', title: 'Run lifecycle', description: 'What happens between starting a test run and reading its report.' },
  { path: '/docs/measurement', title: 'Measurement', description: 'How VATS measures latency, interruptions and silences from the call audio.' },
  { path: '/docs/scoring', title: 'Scoring and judging', description: 'Scoring sheets, rubrics, weights and the LLM judge: how a run gets its score out of 100.' },
  { path: '/docs/platforms', title: 'Voice platforms', description: 'Connect Vapi, Bolna and other voice platforms, and use their agents as targets or testers.' },
  { path: '/docs/custom-agent', title: 'Custom WebSocket agents', description: 'Test any voice agent that speaks WebSocket with the VATS protocol.' },
  { path: '/docs/models', title: 'LLM and STT providers', description: 'Judge models and speech-to-text providers: Anthropic, OpenAI, Azure, OpenRouter, Groq, Ollama, vLLM, Deepgram and more.' },
  { path: '/docs/extending', title: 'Writing an adapter', description: 'Add a new voice platform connector to VATS in one file.' },
  { path: '/docs/api', title: 'REST API', description: 'Start test runs and read results from CI or scripts with the VATS REST API.' },
  { path: '/docs/webhooks', title: 'Webhooks and notifications', description: 'Signed webhooks, Slack and email when runs finish, fail or raise a regression.' },
  { path: '/docs/cli', title: 'Scripts and CLI', description: 'The scripts that come with VATS: migrations, users, smoke tests and test agents.' },
  { path: '/docs/data-model', title: 'Data model', description: 'The PostgreSQL tables behind VATS, grouped by purpose.' },
  { path: '/docs/troubleshooting', title: 'Troubleshooting', description: 'Fixes for common VATS problems: calls that don’t connect, silent audio, scoring errors.' },
];

// Every docs page in the sidebar must have an entry here (checked at build by the type of this lookup's callers).
const byPath = new Map(SITE_PAGES.map((p) => [p.path, p]));
for (const g of DOCS) for (const [href] of g.pages) if (!byPath.has(href)) throw new Error(`lib/seo.ts: no entry for ${href}`);

/** Metadata for a public page: title, description, canonical link and share preview. */
export function pageMeta(path: string): Metadata {
  const p = byPath.get(path);
  if (!p) throw new Error(`lib/seo.ts: no entry for ${path}`);
  const title = path === '/' ? { absolute: p.title } : path.startsWith('/docs/') ? `${p.title} · Docs` : p.title;
  return {
    title, description: p.description,
    alternates: { canonical: pagePath(path) },
    openGraph: { title: path === '/' ? p.title : `${p.title} · ${SITE_NAME}`, description: p.description, url: pagePath(path), siteName: SITE_NAME, type: 'website', images: [{ url: '/og.png', width: 1200, height: 630, alt: `${SITE_NAME}: ${SITE_TAGLINE}` }] },
    twitter: { card: 'summary_large_image', images: ['/og.png'], title: path === '/' ? p.title : `${p.title} · ${SITE_NAME}`, description: p.description },
  };
}
