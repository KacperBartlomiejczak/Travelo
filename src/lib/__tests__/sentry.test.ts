import * as Sentry from '@sentry/react-native';

import { buildSentryOptions, initSentry, scrubBreadcrumb } from '@/lib/sentry';

jest.mock('@sentry/react-native', () => ({ init: jest.fn(), wrap: (c: unknown) => c }));

const DSN = 'https://k@o1.ingest.de.sentry.io/2';

describe('scrubBreadcrumb', () => {
  const signed = 'https://x.supabase.co/storage/v1/object/sign/a.jpg';

  it('strips query and fragment from data.url', () => {
    const b = scrubBreadcrumb({ category: 'fetch', data: { url: `${signed}?token=abc#f`, method: 'GET' } });
    expect(b.data).toEqual({ url: signed, method: 'GET' });
  });
  it('drops http.query and http.fragment and keeps the other data keys', () => {
    const b = scrubBreadcrumb({
      category: 'http',
      data: { url: `${signed}?a=1`, method: 'GET', status_code: 200, 'http.query': 'select=*&id=eq.1', 'http.fragment': 'f', reason: 'no error' },
    });
    expect(b.data).toEqual({ url: signed, method: 'GET', status_code: 200, reason: 'no error' });
  });
  it('leaves data without http.query or http.fragment unchanged', () => {
    expect(scrubBreadcrumb({ category: 'http', data: { method: 'GET', status_code: 200 } }).data).toEqual({ method: 'GET', status_code: 200 });
  });
  it('does not mutate the input when dropping http.query', () => {
    const input = { category: 'http', data: { url: `${signed}?a=1`, 'http.query': 'a=1' } };
    scrubBreadcrumb(input);
    expect(input.data).toEqual({ url: `${signed}?a=1`, 'http.query': 'a=1' });
  });
  it('drops http.query from console breadcrumbs too', () => {
    expect(scrubBreadcrumb({ category: 'console', data: { 'http.query': 'a=1', logger: 'console' } }).data).toEqual({ logger: 'console' });
  });
  it('leaves a URL without query unchanged', () => {
    expect(scrubBreadcrumb({ data: { url: signed } }).data?.url).toBe(signed);
  });
  it('leaves a breadcrumb without data unchanged', () => {
    const b = { category: 'ui.click', message: 'x' };
    expect(scrubBreadcrumb(b)).toEqual({ category: 'ui.click', message: 'x' });
  });
  it('scrubs relative and invalid URLs without throwing', () => {
    expect(scrubBreadcrumb({ data: { url: '/trips/1?token=abc' } }).data?.url).toBe('/trips/1');
    expect(scrubBreadcrumb({ data: { url: 'not a url?token=abc#f' } }).data?.url).toBe('not a url');
  });
  it('scrubs navigation from/to', () => {
    const b = scrubBreadcrumb({ category: 'navigation', data: { from: '/a?x=1', to: 'travelo://b?t=2#h' } });
    expect(b.data).toEqual({ from: '/a', to: 'travelo://b' });
  });
  it('does not scrub from/to for other categories', () => {
    expect(scrubBreadcrumb({ category: 'console', data: { from: '/a?x=1' } }).data?.from).toBe('/a?x=1');
  });
  it('drops console arguments and keeps only the first string argument as message', () => {
    const b = scrubBreadcrumb({
      category: 'console',
      message: 'Skipped damaged expense 7 [object]',
      data: { arguments: ['Skipped damaged expense 7', new Error('title: Pizza')], logger: 'console' },
    });
    expect(b.data).toEqual({ logger: 'console' });
    expect(b.message).toBe('Skipped damaged expense 7');
  });
  it('removes the console message when the first argument is not a string', () => {
    const b = scrubBreadcrumb({ category: 'console', message: '[object]', data: { arguments: [{ title: 'Pizza' }], logger: 'console' } });
    expect(b).not.toHaveProperty('message');
    expect(b.data).toEqual({ logger: 'console' });
  });
  it('leaves a console breadcrumb without data unchanged', () => {
    expect(scrubBreadcrumb({ category: 'console', message: 'x' })).toEqual({ category: 'console', message: 'x' });
  });
  it('keeps data.arguments for other categories', () => {
    expect(scrubBreadcrumb({ category: 'fetch', data: { arguments: [1] } }).data).toEqual({ arguments: [1] });
  });
  it('does not mutate the input', () => {
    const input = { category: 'console', message: 'a b', data: { arguments: ['a', 'b'], logger: 'console' } };
    scrubBreadcrumb(input);
    expect(input).toEqual({ category: 'console', message: 'a b', data: { arguments: ['a', 'b'], logger: 'console' } });
  });
});

describe('beforeBreadcrumb option', () => {
  it('applies scrubBreadcrumb', () => {
    const o = buildSentryOptions({ dsn: DSN, environment: 'production', isDev: false });
    const out = 'beforeBreadcrumb' in o ? o.beforeBreadcrumb?.({ data: { url: 'https://a.b/c?t=1' } }) : undefined;
    expect(out?.data?.url).toBe('https://a.b/c');
  });
});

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
  it.each(['preview', 'production'])('disables native network breadcrumbs in %s', (environment) => {
    expect(buildSentryOptions({ dsn: DSN, environment, isDev: false })).toMatchObject({ enableNetworkBreadcrumbs: false });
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
