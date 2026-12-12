import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Dummy variables, set before any test file loads: AppModule validates the environment when it is imported,
    // ahead of anything a spec sets in its body. Nothing here reaches a database, Supabase or OpenRouter.
    env: {
      DATABASE_URL: 'postgresql://user:pass@127.0.0.1:1/none',
      SUPABASE_URL: 'https://dummy.supabase.co',
      OPENROUTER_API_KEY: 'dummy',
      SUPABASE_PUBLISHABLE_KEY: 'dummy',
      JWT_SECRET: 'j'.repeat(32),
      INTERNAL_API_SECRET: 'i'.repeat(32),
    },
  },
});
