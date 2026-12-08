/** The VATS version, from package.json (passed in at build time by next.config.ts). Shown in the footer, the app, the docs and /api/health. */
export const VERSION = process.env.NEXT_PUBLIC_VATS_VERSION ?? '0.0.0';
