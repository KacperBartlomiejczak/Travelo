import { z } from 'zod';

export const SentryEnvSchema = z.object({
  dsn: z.url().optional(),
  environment: z.enum(['development', 'preview', 'production']),
});
export type SentryEnv = z.infer<typeof SentryEnvSchema>;
