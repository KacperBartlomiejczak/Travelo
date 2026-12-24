import { z } from 'zod';

import { LocaleSchema } from './common.ts';
import { PlaceLocationSchema } from './place.ts';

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

/** Suggestions farther than this from the destination airport are dropped (plan P2). */
export const MAX_TOWN_DISTANCE_KM = 300;

/** The raw Places Autocomplete (New) answer, only the fields in TOWN_SEARCH_FIELD_MASK. */
export const GoogleAutocompleteResponseSchema = z.object({
  suggestions: z
    .array(
      z.object({
        placePrediction: z.object({
          placeId: z.string(),
          structuredFormat: z.object({
            mainText: z.object({ text: z.string() }),
            secondaryText: z.object({ text: z.string() }).optional(),
          }),
          distanceMeters: z.number().optional(),
        }),
      }),
    )
    .default([]),
});
export type GoogleAutocompleteResponse = z.infer<typeof GoogleAutocompleteResponseSchema>;

/** The raw Place Details answer for a picked town, only the fields in TOWN_DETAILS_FIELD_MASK. */
export const GoogleTownDetailsSchema = z.object({
  types: z.array(z.string()).default([]),
  location: PlaceLocationSchema,
  formattedAddress: z.string().optional(),
  addressComponents: z.array(z.object({ longText: z.string(), types: z.array(z.string()).default([]) })).default([]),
});
export type GoogleTownDetails = z.infer<typeof GoogleTownDetailsSchema>;
