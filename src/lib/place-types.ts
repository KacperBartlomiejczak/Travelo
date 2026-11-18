// Shared with the Deno Edge Function: import only zod and schema files with explicit .ts extensions.
import type { InterestTag } from '../schemas/interests.ts';
import {
  GoogleCitySearchResponseSchema,
  GoogleNearbySearchResponseSchema,
  MAX_PLACE_PHOTOS,
  type GoogleCity,
  type Place,
} from '../schemas/place.ts';
import type { PlaceCategory } from '../schemas/trip-plan.ts';
import { placeCategory } from './plan-categories.ts';

// Google Places (New) Table A types, verified 2026-11-06.
export const INTEREST_PLACE_TYPES: Record<InterestTag, readonly string[]> = {
  nightlife: ['bar', 'night_club', 'pub'],
  theme_parks: ['amusement_park', 'water_park'],
  concerts_festivals: ['concert_hall', 'live_music_venue', 'amphitheatre', 'performing_arts_theater'],
  mountains_hiking: ['hiking_area', 'mountain_peak', 'national_park'],
  beaches: ['beach'],
  nature_parks: ['park', 'national_park', 'botanical_garden', 'nature_preserve'],
  museums: ['museum', 'art_museum', 'history_museum'],
  landmarks: ['tourist_attraction', 'historical_landmark', 'monument', 'castle'],
  art_galleries: ['art_gallery', 'art_museum'],
  local_cuisine: ['restaurant'],
  cafes_desserts: ['cafe', 'bakery', 'dessert_shop', 'ice_cream_shop'],
  street_food: ['food_court', 'snack_bar', 'kebab_shop', 'hot_dog_stand'],
  water_sports: ['marina', 'beach'],
  cycling: ['cycling_park', 'park'],
  spa_wellness: ['spa', 'sauna', 'wellness_center'],
  shopping: ['shopping_mall', 'market'],
  photography: ['observation_deck', 'scenic_spot', 'tourist_attraction'],
};

// City coordinates come from the city's airport, which can be far from the centre.
export const SEARCH_RADIUS_METERS = 20000;

// rating + userRatingCount make this Nearby Search Enterprise SKU (D7, verified 2026-11-07); photos is Pro.
// No other Enterprise fields (opening hours, reviews, price level).
export const NEARBY_FIELD_MASK =
  'places.id,places.displayName,places.formattedAddress,places.location,places.types,places.googleMapsUri,places.primaryType,places.primaryTypeDisplayName,places.photos,places.rating,places.userRatingCount';

// The plan shows no photos or ratings, so its Nearby Search stays Pro SKU (plan-nearby-cities P2).
export const PLAN_NEARBY_FIELD_MASK =
  'places.id,places.displayName,places.formattedAddress,places.location,places.types,places.googleMapsUri,places.primaryType,places.primaryTypeDisplayName';

// Google caps includedTypes at 50.
export const placeTypesFor = (interests: InterestTag[]): string[] =>
  [...new Set(interests.flatMap((tag) => INTEREST_PLACE_TYPES[tag]))].slice(0, 50);

const GROUP_ORDER: PlaceCategory[] = ['food', 'museum', 'outdoor', 'nightlife', 'other'];

// Up to 3 days: one search with all types (labelled 'other', the label is not meaningful there).
// Longer trips: one search per category so each category gets its own 20 results.
export const planSearchGroups = (
  interests: InterestTag[],
  dayCount: number,
): { category: PlaceCategory; types: string[] }[] => {
  const types = placeTypesFor(interests);
  if (types.length === 0) return [];
  if (dayCount <= 3) return [{ category: 'other', types }];
  return GROUP_ORDER.map((category) => ({
    category,
    types: types.filter((type) => placeCategory([type]) === category),
  })).filter((group) => group.types.length > 0);
};

export const buildNearbySearchBody = (input: {
  latitude: number;
  longitude: number;
  interests: InterestTag[];
  locale: 'pl' | 'en';
  types?: string[];
}) => ({
  includedTypes: input.types ?? placeTypesFor(input.interests),
  maxResultCount: 20,
  languageCode: input.locale,
  locationRestriction: {
    circle: { center: { latitude: input.latitude, longitude: input.longitude }, radius: SEARCH_RADIUS_METERS },
  },
});

export const parseNearbySearch = (raw: unknown): Place[] => {
  const parsed = GoogleNearbySearchResponseSchema.safeParse(raw);
  if (!parsed.success) throw new Error(`Invalid Nearby Search response: ${parsed.error.message}`);
  const byId = new Map<string, Place>();
  for (const g of parsed.data.places) {
    if (byId.has(g.id)) continue;
    byId.set(g.id, {
      placeId: g.id,
      name: g.displayName.text,
      typeLabel: g.primaryTypeDisplayName?.text,
      address: g.formattedAddress,
      types: g.types,
      location: g.location,
      googleMapsUri: g.googleMapsUri,
      rating: g.rating,
      ratingCount: g.userRatingCount,
      photoRefs: g.photos.slice(0, MAX_PLACE_PHOTOS).map((photo) => ({
        name: photo.name,
        width: photo.widthPx,
        height: photo.heightPx,
        authors: photo.authorAttributions.map((a) => ({ name: a.displayName, uri: a.uri })),
      })),
    });
  }
  return [...byId.values()];
};

// Pro SKU fields only (no ratings).
export const CITY_FIELD_MASK =
  'places.id,places.displayName,places.location,places.types,places.formattedAddress,places.googleMapsUri';

const KM_PER_DEGREE = 111.32;
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

// Text Search (New) accepts only a rectangle as locationRestriction: this one encloses the circle.
export const buildCitySearchBody = (input: {
  latitude: number;
  longitude: number;
  radiusKm: number;
  locale: 'pl' | 'en';
}) => {
  const latDelta = input.radiusKm / KM_PER_DEGREE;
  // shortcut: near the poles cos(lat) -> 0, so the longitude span just clamps to the whole globe.
  const cos = Math.max(Math.cos((clamp(input.latitude, 90) * Math.PI) / 180), 1e-6);
  const lonDelta = latDelta / cos;
  return {
    textQuery: 'city',
    includedType: 'locality',
    strictTypeFiltering: true,
    pageSize: 20,
    languageCode: input.locale,
    locationRestriction: {
      rectangle: {
        low: { latitude: clamp(input.latitude - latDelta, 90), longitude: clamp(input.longitude - lonDelta, 180) },
        high: { latitude: clamp(input.latitude + latDelta, 90), longitude: clamp(input.longitude + lonDelta, 180) },
      },
    },
  };
};

export const parseCitySearch = (raw: unknown): GoogleCity[] => {
  const parsed = GoogleCitySearchResponseSchema.safeParse(raw);
  if (!parsed.success) throw new Error(`Invalid city search response: ${parsed.error.message}`);
  const byId = new Map<string, GoogleCity>();
  for (const city of parsed.data.places) if (!byId.has(city.id)) byId.set(city.id, city);
  return [...byId.values()];
};
