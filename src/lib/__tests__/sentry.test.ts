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
  const env = { dsn: process.env.EXPO_PUBLIC_SENTRY_DSN, appEnv: process.env.EXPO_PUBLIC_APP_ENV };
  const wasDev = __DEV__;
  const init = Sentry.init as jest.Mock;

  beforeEach(() => {
    init.mockClear();
    process.env.EXPO_PUBLIC_SENTRY_DSN = DSN;
    delete process.env.EXPO_PUBLIC_APP_ENV;
    (globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;
  });
  afterEach(() => {
    for (const [k, v] of [['EXPO_PUBLIC_SENTRY_DSN', env.dsn], ['EXPO_PUBLIC_APP_ENV', env.appEnv]] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    (globalThis as unknown as { __DEV__: boolean }).__DEV__ = wasDev;
  });

  it('calls Sentry.init exactly once', () => {
    initSentry();
    expect(init).toHaveBeenCalledTimes(1);
  });
  it('is disabled when EXPO_PUBLIC_APP_ENV is unset', () => {
    initSentry();
    expect(init.mock.calls[0][0]).toMatchObject({ enabled: false });
  });
  it('is disabled for an invalid EXPO_PUBLIC_APP_ENV', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    process.env.EXPO_PUBLIC_APP_ENV = 'staging';
    initSentry();
    expect(init.mock.calls[0][0]).toMatchObject({ enabled: false });
    warn.mockRestore();
  });
  it('is enabled in production with a DSN outside dev', () => {
    process.env.EXPO_PUBLIC_APP_ENV = 'production';
    initSentry();
    expect(init.mock.calls[0][0]).toMatchObject({ enabled: true, environment: 'production' });
  });
});
