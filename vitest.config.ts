import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts so tests run in plain Node, without the Cloudflare plugin.
export default defineConfig({ test: { include: ['test/**/*.test.ts'], testTimeout: 20_000, hookTimeout: 60_000 } });
