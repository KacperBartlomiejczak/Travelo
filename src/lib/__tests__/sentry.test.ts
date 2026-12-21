import * as Sentry from '@sentry/react-native';

import { buildSentryOptions, initSentry, navigationIntegration, scrubBreadcrumb, scrubSpan } from '@/lib/sentry';

type SpanJSON = Parameters<typeof scrubSpan>[0];

jest.mock('@sentry/react-native', () => ({ init: jest.fn(), wrap: (c: unknown) => c, reactNavigationIntegration: () => ({ name: 'ReactNavigation', registerNavigationContainer: jest.fn() }) }));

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
  it('sets no logs or replay', () => {
    const o = buildSentryOptions({ dsn: DSN, environment: 'production', isDev: false });
    expect(o).not.toHaveProperty('enableLogs');
    expect(o).not.toHaveProperty('replaysSessionSampleRate');
    expect(o).not.toHaveProperty('replaysOnErrorSampleRate');
  });
  it.each(['preview', 'production'])('adds only the navigation integration in %s (D18)', (environment) => {
    const o = buildSentryOptions({ dsn: DSN, environment, isDev: false });
    expect(o).toMatchObject({ integrations: [navigationIntegration] });
  });
  it.each([['preview', 1.0], ['production', 0.2]])('traces %s at %s, profiles at 1.0 and propagates to no targets', (environment, rate) => {
    expect(buildSentryOptions({ dsn: DSN, environment, isDev: false })).toMatchObject({ tracesSampleRate: rate, profilesSampleRate: 1.0, tracePropagationTargets: [] });
  });
  it.each([
    ['no DSN', { environment: 'preview', isDev: false }],
    ['dev build', { dsn: DSN, environment: 'preview', isDev: true }],
    ['development environment', { dsn: DSN, environment: 'development', isDev: false }],
  ])('sets no tracing options when disabled (%s)', (_name, input) => {
    const o = buildSentryOptions(input);
    expect(o.enabled).toBe(false);
    for (const k of ['tracesSampleRate', 'profilesSampleRate', 'tracePropagationTargets', 'beforeSendSpan', 'beforeSendTransaction', 'integrations']) expect(o).not.toHaveProperty(k);
  });
  it('sets no sample rates for an invalid configuration', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const o = buildSentryOptions({ dsn: 'nope', environment: 'preview', isDev: false });
    expect(o).not.toHaveProperty('tracesSampleRate');
    expect(o).not.toHaveProperty('profilesSampleRate');
    expect(o).not.toHaveProperty('integrations');
    warn.mockRestore();
  });
});

const span = (over: Partial<SpanJSON> = {}): SpanJSON => ({ span_id: 's', trace_id: 't', start_timestamp: 1, data: {}, ...over });

describe('scrubSpan', () => {
  const base = 'https://x.supabase.co/rest/v1/trips';

  it('cleans an http.client span and keeps the other data keys', () => {
    const out = scrubSpan(
      span({
        op: 'http.client',
        description: `GET ${base}?token=abc`,
        data: { url: `${base}?token=abc#x`, 'http.url': `${base}?token=abc`, 'http.query': 'token=abc', 'http.fragment': 'x', 'url.query': 'token=abc', 'url.fragment': 'x', 'url.full': `${base}?token=abc#x`, 'http.method': 'GET', 'http.response.status_code': 200 },
      }),
    );
    expect(out.data).toEqual({ url: base, 'http.url': base, 'url.full': base, 'http.method': 'GET', 'http.response.status_code': 200 });
    expect(out.description).toBe(`GET ${base}`);
    expect(out.op).toBe('http.client');
  });
  it('does not mutate the input', () => {
    const input = span({ description: `GET ${base}?id=eq.1`, data: { url: `${base}?a=1`, 'http.query': 'a=1' } });
    scrubSpan(input);
    expect(input).toEqual(span({ description: `GET ${base}?id=eq.1`, data: { url: `${base}?a=1`, 'http.query': 'a=1' } }));
  });
  it('scrubs only the description when the span has no data', () => {
    const input = { span_id: 's', trace_id: 't', start_timestamp: 1, description: `GET ${base}?id=eq.1` } as unknown as SpanJSON;
    const out = scrubSpan(input);
    expect(out).toEqual({ span_id: 's', trace_id: 't', start_timestamp: 1, description: `GET ${base}` });
    expect(out).not.toHaveProperty('data');
  });
  it('leaves a description without a URL unchanged', () => {
    expect(scrubSpan(span({ description: 'app start cold' })).description).toBe('app start cold');
  });
});

describe('beforeSendSpan option', () => {
  it('is scrubSpan', () => {
    expect(buildSentryOptions({ dsn: DSN, environment: 'production', isDev: false })).toMatchObject({ beforeSendSpan: scrubSpan });
  });
});

describe('beforeSendTransaction option', () => {
  const run = (event: Sentry.TransactionEvent) => {
    const o = buildSentryOptions({ dsn: DSN, environment: 'production', isDev: false });
    return 'beforeSendTransaction' in o ? o.beforeSendTransaction?.(event) : undefined;
  };
  const tx = (over: Partial<Sentry.TransactionEvent> = {}): Sentry.TransactionEvent => ({ type: 'transaction', ...over });

  it('scrubs every span and the trace context data without mutating the input', () => {
    const url = 'https://x.supabase.co/rest/v1/trips';
    const input = tx({
      contexts: { trace: { span_id: 's', trace_id: 't', data: { url: `${url}?a=1`, 'http.query': 'a=1' } } },
      spans: [span({ description: `GET ${url}?a=1`, data: { url: `${url}?a=1` } }), span({ data: { 'http.query': 'b=2' } })],
    });
    const copy = structuredClone(input);
    const out = run(input) as Sentry.TransactionEvent;
    expect(out.spans?.map((s) => [s.description, s.data])).toEqual([[`GET ${url}`, { url }], [undefined, {}]]);
    expect(out.contexts?.trace?.data).toEqual({ url });
    expect(input).toEqual(copy);
  });
  it('returns an event without spans unchanged', () => {
    const input = tx({ transaction: 'home' });
    expect(run(input)).toEqual({ type: 'transaction', transaction: 'home' });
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
