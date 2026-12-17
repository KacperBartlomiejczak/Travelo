import * as Sentry from '@sentry/react-native';

import { buildSentryOptions, initSentry } from '@/lib/sentry';

jest.mock('@sentry/react-native', () => ({ init: jest.fn(), wrap: (c: unknown) => c }));

const DSN = 'https://k@o1.ingest.de.sentry.io/2';

describe('buildSentryOptions', () => {
  it('is enabled with a DSN outside dev, with no PII', () => {
    const o = buildSentryOptions({ dsn: DSN, environment: 'production', isDev: false });
    expect(o).toMatchObject({ dsn: DSN, environment: 'production', sendDefaultPii: false, enabled: true });
  });
  it('is disabled without a DSN', () => {
    expect(buildSentryOptions({ environment: 'preview', isDev: false }).enabled).toBe(false);
  });
  it('is disabled in dev', () => {
    expect(buildSentryOptions({ dsn: DSN, environment: 'preview', isDev: true }).enabled).toBe(false);
  });
  it('is disabled for an invalid DSN or environment, without throwing', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(buildSentryOptions({ dsn: 'nope', environment: 'preview', isDev: false }).enabled).toBe(false);
    expect(buildSentryOptions({ dsn: DSN, environment: 'staging', isDev: false }).enabled).toBe(false);
    warn.mockRestore();
  });
  it('sets no tracing, profiling or logs', () => {
    const o = buildSentryOptions({ dsn: DSN, environment: 'production', isDev: false });
    expect(o).not.toHaveProperty('tracesSampleRate');
    expect(o).not.toHaveProperty('profilesSampleRate');
    expect(o).not.toHaveProperty('enableLogs');
    expect(o).not.toHaveProperty('integrations');
  });
});

describe('initSentry', () => {
  it('calls Sentry.init exactly once', () => {
    initSentry();
    expect(Sentry.init).toHaveBeenCalledTimes(1);
  });
});
