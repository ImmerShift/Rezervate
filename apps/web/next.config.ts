import path from 'node:path';
import type { NextConfig } from 'next';

const root = path.join(import.meta.dirname, '../..');

const config: NextConfig = {
  // Makes a small folder to run on the server.
  output: 'standalone',
  outputFileTracingRoot: root,
  turbopack: { root },
  transpilePackages: ['@rezervate/i18n', '@rezervate/ui'],
  poweredByHeader: false,
  devIndicators: false,
  // Stops `next dev` from writing its own AGENTS.md. The shared rules are in /AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
