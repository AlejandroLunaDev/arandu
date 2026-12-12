// Fake by design: these values only satisfy the environment's validation; no test reaches the services they name.
export const TEST_ENV = {
  DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/test_only',
  SUPABASE_URL: 'https://test-only.supabase.co/',
  OPENROUTER_API_KEY: 'test-only-not-a-secret',
  SUPABASE_PUBLISHABLE_KEY: 'test-only-not-a-secret',
  JWT_SECRET: 'test-only-not-a-secret-jwt-32-chars-min',
  INTERNAL_API_SECRET: 'test-only-not-a-secret-internal-32-chars',
};
