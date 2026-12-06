import type { NextConfig } from 'next';

// The dev server accepts requests for PUBLIC_URL's host (e.g. behind a reverse proxy).
const publicHost = process.env.PUBLIC_URL ? new URL(process.env.PUBLIC_URL).hostname : null;

const nextConfig: NextConfig = { devIndicators: false, allowedDevOrigins: publicHost ? [publicHost] : [] };

export default nextConfig;
