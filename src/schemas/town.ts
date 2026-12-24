import { z } from 'zod';

import { LocaleSchema } from './common.ts';

// Town autocomplete for the AI plan form (plan-towns plan): only the picked placeId reaches the plan generator.
export const TOWN_SEARCHES_PER_DAY = 100; // per user per UTC day
export const MAX_TOWN_SUGGESTIONS = 5;

export const TownSearchRequestSchema = z.object({
  tripId: z.uuid(),
  query: z.string().trim().min(3).max(60),
  locale: LocaleSchema,
});
export type TownSearchRequest = z.infer<typeof TownSearchRequestSchema>;

export const TownSuggestionSchema = z.object({
  placeId: z.string().min(1).max(300),
  name: z.string().min(1),
  region: z.string().nullable(),
});
export type TownSuggestion = z.infer<typeof TownSuggestionSchema>;

export const TownSearchResponseSchema = z.object({
  towns: z.array(TownSuggestionSchema).max(MAX_TOWN_SUGGESTIONS),
});
export type TownSearchResponse = z.infer<typeof TownSearchResponseSchema>;

export const TownSearchErrorSchema = z.object({
  error: z.enum(['invalid_input', 'unauthorized', 'forbidden', 'pro_required', 'limit_reached', 'upstream_failed']),
});
export type TownSearchError = z.infer<typeof TownSearchErrorSchema>;
