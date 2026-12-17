import { SentryEnvSchema } from '@/schemas/monitoring';

describe('SentryEnvSchema', () => {
  it('accepts a valid DSN and a known environment', () => {
    expect(SentryEnvSchema.safeParse({ dsn: 'https://k@o1.ingest.de.sentry.io/2', environment: 'preview' }).success).toBe(true);
  });
  it('allows a missing DSN', () => {
    expect(SentryEnvSchema.safeParse({ environment: 'production' }).success).toBe(true);
  });
  it('rejects a malformed DSN and an unknown environment', () => {
    expect(SentryEnvSchema.safeParse({ dsn: 'nope', environment: 'preview' }).success).toBe(false);
    expect(SentryEnvSchema.safeParse({ environment: 'staging' }).success).toBe(false);
  });
});
