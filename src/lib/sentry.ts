import * as Sentry from '@sentry/react-native';

import { SentryEnvSchema } from '@/schemas/monitoring';

// Privacy-safe defaults: no PII, no tracing/profiling/replay/logs. Only preview and production builds report (D1, D2, D4).
export function buildSentryOptions(input: { dsn?: string; environment?: string; isDev: boolean }) {
  const parsed = SentryEnvSchema.safeParse({ dsn: input.dsn || undefined, environment: input.environment });
  if (!parsed.success) {
    console.warn('Sentry disabled: invalid configuration');
    return { enabled: false, sendDefaultPii: false } as const;
  }
  const { dsn, environment } = parsed.data;
  return { dsn, environment, sendDefaultPii: false, enabled: dsn !== undefined && environment !== 'development' && !input.isDev };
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
