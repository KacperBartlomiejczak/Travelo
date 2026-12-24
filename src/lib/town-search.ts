// Town autocomplete for the AI plan form (plan-towns plan). Shared with Deno: relative imports with .ts.
import type { Locale } from '../schemas/common.ts';
import {
  GoogleAutocompleteResponseSchema,
  MAX_TOWN_DISTANCE_KM,
  MAX_TOWN_SUGGESTIONS,
  TownSuggestionSchema,
  type TownSuggestion,
} from '../schemas/town.ts';

// Explicit instead of "(cities)", whose contents Google does not document; a picked place is verified against the same list.
export const TOWN_TYPES = ['locality', 'postal_town', 'administrative_area_level_3'] as const;
export const TOWN_SEARCH_FIELD_MASK =
  'suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat.mainText.text,suggestions.placePrediction.structuredFormat.secondaryText.text,suggestions.placePrediction.distanceMeters';

const EARTH_KM = 6371;
const toDeg = (r: number) => (r * 180) / Math.PI;
const normLon = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;

/** The Autocomplete body: no sessionToken (cost decision in the plan), restricted to a rectangle around the 300 km circle. */
export function buildTownSearchBody({ query, latitude, longitude, locale }: { query: string; latitude: number; longitude: number; locale: Locale }) {
  const d = MAX_TOWN_DISTANCE_KM / EARTH_KM;
  const dLat = toDeg(d);
  const dLon = toDeg(Math.asin(Math.min(1, Math.sin(d) / Math.cos((latitude * Math.PI) / 180))));
  return {
    input: query,
    includedPrimaryTypes: [...TOWN_TYPES],
    languageCode: locale,
    origin: { latitude, longitude },
    locationRestriction: {
      rectangle: {
        // Across 180° low.longitude > high.longitude, which Google accepts.
        low: { latitude: Math.max(-90, latitude - dLat), longitude: normLon(longitude - dLon) },
        high: { latitude: Math.min(90, latitude + dLat), longitude: normLon(longitude + dLon) },
      },
    },
  };
}
export type TownSearchBody = ReturnType<typeof buildTownSearchBody>;

/** Throws on a wrong shape. The rectangle's corners reach past the circle, so far towns are dropped here. */
export function parseTownSearch(raw: unknown): TownSuggestion[] {
  return GoogleAutocompleteResponseSchema.parse(raw)
    .suggestions.filter(({ placePrediction: p }) => p.distanceMeters === undefined || p.distanceMeters <= MAX_TOWN_DISTANCE_KM * 1000)
    .map(({ placePrediction: p }) =>
      TownSuggestionSchema.safeParse({ placeId: p.placeId, name: p.structuredFormat.mainText.text, region: p.structuredFormat.secondaryText?.text ?? null }),
    )
    .flatMap((r) => (r.success ? [r.data] : []))
    .slice(0, MAX_TOWN_SUGGESTIONS);
}
