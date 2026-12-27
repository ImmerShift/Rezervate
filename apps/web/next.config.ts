import path from 'node:path';
import type { NextConfig } from 'next';

const root = path.join(import.meta.dirname, '../..');

const config: NextConfig = {
  // Makes a small folder to run on the server.
  output: 'standalone',
  outputFileTracingRoot: root,
  turbopack: { root },
  transpilePackages: ['@rezervate/domain', '@rezervate/i18n', '@rezervate/ui'],
  // The browser calls the server on the same web address, so the cookie belongs to the hotel's address.
  // The build reads API_URL, so set it before `pnpm build`.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${process.env.API_URL ?? 'http://127.0.0.1:3001'}/:path*` }];
  },
  poweredByHeader: false,
  devIndicators: false,
  // In development, each hotel has an address such as hotel-a.localhost.
  allowedDevOrigins: ['*.localhost'],
  // Stops `next dev` from writing its own AGENTS.md. The shared rules are in /AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
