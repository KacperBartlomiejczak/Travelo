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

// Privacy-safe defaults: no PII, no tracing/profiling/replay/logs. Only preview and production builds report (D1, D2, D4).
export function buildSentryOptions(input: { dsn?: string; environment?: string; isDev: boolean }) {
  const parsed = SentryEnvSchema.safeParse({ dsn: input.dsn || undefined, environment: input.environment });
  if (!parsed.success) {
    console.warn('Sentry disabled: invalid configuration');
    return { enabled: false, sendDefaultPii: false } as const;
  }
  const { dsn, environment } = parsed.data;
  // Native iOS HTTP breadcrumbs bypass the JS beforeBreadcrumb (http.query would leak); JS fetch/XHR breadcrumbs remain and are scrubbed.
  return { dsn, environment, sendDefaultPii: false, enableNetworkBreadcrumbs: false, beforeBreadcrumb: scrubBreadcrumb, enabled: dsn !== undefined && environment !== 'development' && !input.isDev };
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
