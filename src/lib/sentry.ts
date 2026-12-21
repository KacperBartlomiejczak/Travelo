import * as Sentry from '@sentry/react-native';

import { SentryEnvSchema } from '@/schemas/monitoring';

function stripQuery(url: string): string {
  try {
    const u = new URL(url);
    u.search = '';
    u.hash = '';
    return u.toString();
  } catch {
    // Relative or invalid URL: cut at the first ? or #.
    return url.split(/[?#]/)[0];
  }
}

// Signed URLs and deep links carry tokens in the query string; keep only the path.
export function scrubBreadcrumb(breadcrumb: Sentry.Breadcrumb): Sentry.Breadcrumb {
  if (!breadcrumb.data) return breadcrumb;
  // Native HTTP breadcrumbs carry the query string and fragment in separate keys.
  const { 'http.query': _query, 'http.fragment': _fragment, ...data } = breadcrumb.data;
  if (breadcrumb.category === 'console') {
    // Console arguments (errors, objects) may quote user-entered text; keep only a leading string label.
    const { arguments: args, ...rest } = data;
    const { message: _dropped, ...crumb } = breadcrumb;
    const first: unknown = Array.isArray(args) ? args[0] : undefined;
    return { ...crumb, ...(typeof first === 'string' && { message: first }), data: rest };
  }
  const keys = breadcrumb.category === 'navigation' ? ['url', 'from', 'to'] : ['url'];
  const scrubbed = { ...data };
  for (const k of keys) if (typeof scrubbed[k] === 'string') scrubbed[k] = stripQuery(scrubbed[k]);
  return { ...breadcrumb, data: scrubbed };
}

type SpanJSON = NonNullable<Sentry.ReactNativeOptions['beforeSendSpan']> extends (span: infer S) => unknown ? S : never;

function scrubData<T extends Record<string, unknown>>(data: T): T {
  const { 'http.query': _q, 'http.fragment': _f, 'url.query': _uq, 'url.fragment': _uf, ...rest } = data;
  const out: Record<string, unknown> = rest;
  for (const k of ['url', 'http.url', 'url.full']) if (typeof out[k] === 'string') out[k] = stripQuery(out[k]);
  return out as T;
}

// Span data and descriptions carry request URLs (Supabase filters, signed links); keep only the path.
export function scrubSpan(span: SpanJSON): SpanJSON {
  const { description, data, ...rest } = span;
  return {
    ...rest,
    ...(description !== undefined && { description: description.replace(/https?:\/\/\S+/g, stripQuery) }),
    ...(data && { data: scrubData(data) }),
  };
}

function scrubTransaction(event: Sentry.TransactionEvent): Sentry.TransactionEvent {
  const trace = event.contexts?.trace;
  return {
    ...event,
    ...(event.spans && { spans: event.spans.map(scrubSpan) }),
    ...(trace?.data && { contexts: { ...event.contexts, trace: { ...trace, data: scrubData(trace.data) } } }),
  };
}

// Shared by init and the root layout; creates the navigation transactions that spans and profiles attach to (D18). Route params stay out while sendDefaultPii is false.
export const navigationIntegration = Sentry.reactNavigationIntegration();

// Privacy-safe defaults: no PII, replay or logs. Tracing and profiling report in preview and production only (D1, D2, D4, D17, D18).
export function buildSentryOptions(input: { dsn?: string; environment?: string; isDev: boolean }) {
  const parsed = SentryEnvSchema.safeParse({ dsn: input.dsn || undefined, environment: input.environment });
  if (!parsed.success) {
    console.warn('Sentry disabled: invalid configuration');
    return { enabled: false, sendDefaultPii: false } as const;
  }
  const { dsn, environment } = parsed.data;
  // Native iOS HTTP breadcrumbs bypass the JS beforeBreadcrumb (http.query would leak); JS fetch breadcrumbs/spans come from Sentry's fetch wrapper (Supabase reads fetch per call) and are scrubbed.
  const enabled = dsn !== undefined && environment !== 'development' && !input.isDev;
  return {
    dsn,
    environment,
    sendDefaultPii: false,
    enableNetworkBreadcrumbs: false,
    beforeBreadcrumb: scrubBreadcrumb,
    enabled,
    // Disabled Sentry carries no tracing options. No Sentry backend behind Supabase/Google, so no sentry-trace/baggage headers (D17).
    ...(enabled && {
      integrations: [navigationIntegration],
      tracePropagationTargets: [],
      tracesSampleRate: environment === 'production' ? 0.2 : 1.0,
      profilesSampleRate: 1.0,
      beforeSendSpan: scrubSpan,
      beforeSendTransaction: scrubTransaction,
    }),
  };
}

export function initSentry() {
  Sentry.init(
    buildSentryOptions({
      dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
      // Set per EAS build profile in eas.json; absent (dev) means development, so disabled.
      environment: process.env.EXPO_PUBLIC_APP_ENV ?? 'development',
      isDev: __DEV__,
    }),
  );
}
