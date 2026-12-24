// Shared with the Deno Edge Function: import only zod and schema files with explicit .ts extensions.
import type { Locale } from '../schemas/common.ts';
import type { InterestTag } from '../schemas/interests.ts';
import {
  GoogleCitySearchResponseSchema,
  GoogleNearbySearchResponseSchema,
  MAX_PLACE_PHOTOS,
  TextSearchExtrasSchema,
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
// Layover sights can be further from the airport (the Forbidden City is about 25 km from PEK).
export const LAYOVER_RADIUS_METERS = 40000;

// rating + userRatingCount make this Nearby Search Enterprise SKU (D7, verified 2026-11-07); photos is Pro.
// No other Enterprise fields (opening hours, reviews, price level).
export const NEARBY_FIELD_MASK =
  'places.id,places.displayName,places.formattedAddress,places.location,places.types,places.googleMapsUri,places.primaryType,places.primaryTypeDisplayName,places.photos,places.rating,places.userRatingCount';

// The plan shows no photos or ratings, so its Nearby Search stays Pro SKU (plan-nearby-cities P2).
export const PLAN_NEARBY_FIELD_MASK =
  'places.id,places.displayName,places.formattedAddress,places.location,places.types,places.googleMapsUri,places.primaryType,places.primaryTypeDisplayName';

// Enterprise SKU by owner decision D5, more context for Gemini (the search_places tool only; the plan's Nearby pool stays Pro).
export const TEXT_SEARCH_FIELD_MASK = `${PLAN_NEARBY_FIELD_MASK},places.rating,places.priceLevel,places.currentOpeningHours.openNow`;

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
  locale: Locale;
  types?: string[];
  radiusMeters?: number;
}) => ({
  includedTypes: input.types ?? placeTypesFor(input.interests),
  maxResultCount: 20,
  languageCode: input.locale,
  locationRestriction: {
    circle: {
      center: { latitude: input.latitude, longitude: input.longitude },
      radius: input.radiusMeters ?? SEARCH_RADIUS_METERS,
    },
  },
});

// Text Search takes a single includedType and no strictTypeFiltering.
export const textSearchTypeFor = (interest: InterestTag): string | undefined => INTEREST_PLACE_TYPES[interest][0];

const METERS_PER_DEGREE = 111_320;

// Text Search locationRestriction accepts only a rectangle: the bounding box of the search circle.
// Across the antimeridian low.longitude > high.longitude, the crossing form Google accepts.
export const buildTextSearchBody = (input: {
  latitude: number;
  longitude: number;
  query: string;
  includedType?: string;
  locale: Locale;
  radiusMeters?: number;
}) => {
  const radius = input.radiusMeters ?? SEARCH_RADIUS_METERS;
  const dLat = radius / METERS_PER_DEGREE;
  const dLng = radius / (METERS_PER_DEGREE * Math.cos((input.latitude * Math.PI) / 180));
  const clamp = (lat: number) => Math.max(-90, Math.min(90, lat));
  const wrap = (lng: number) => (lng > 180 ? lng - 360 : lng < -180 ? lng + 360 : lng);
  // Near a pole the box spans the whole globe.
  const [west, east] = dLng >= 180 ? [-180, 180] : [wrap(input.longitude - dLng), wrap(input.longitude + dLng)];
  return {
    textQuery: input.query,
    ...(input.includedType === undefined ? {} : { includedType: input.includedType }),
    pageSize: 10,
    languageCode: input.locale,
    locationRestriction: {
      rectangle: {
        low: { latitude: clamp(input.latitude - dLat), longitude: west },
        high: { latitude: clamp(input.latitude + dLat), longitude: east },
      },
    },
  };
};

export const parseTextSearch = (raw: unknown): { place: Place; priceLevel?: string; openNow?: boolean }[] => {
  const places = parseNearbySearch(raw);
  const extras = new Map(TextSearchExtrasSchema.parse(raw).places.map((p) => [p.id, p]));
  return places.map((place) => {
    const extra = extras.get(place.placeId);
    return { place, priceLevel: extra?.priceLevel, openNow: extra?.currentOpeningHours?.openNow };
  });
};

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

const EARTH_RADIUS_KM = 6371;
const MAX_CITY_CIRCLE_KM = 50; // Nearby Search (New) caps the circle radius at 50 000 m.
const MAX_RING_CIRCLES = 8;
const RING_COVERAGE_KM = 90; // arc length one 50 km circle is trusted to cover on the ring

// Spherical destination point; latitude clamped to +-90, longitude normalised to [-180, 180].
const destination = (lat: number, lon: number, bearing: number, distanceKm: number) => {
  const rad = Math.PI / 180;
  const d = distanceKm / EARTH_RADIUS_KM;
  const lat1 = lat * rad;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(bearing));
  const lon2 =
    lon * rad +
    Math.atan2(Math.sin(bearing) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return {
    latitude: Math.max(-90, Math.min(90, lat2 / rad)),
    longitude: ((((lon2 / rad + 180) % 360) + 360) % 360) - 180,
  };
};

// Nearby Search (New) takes circles only (max 50 km): one at the destination plus, for a larger radius, a ring around it.
export const buildCitySearchBodies = (input: {
  latitude: number;
  longitude: number;
  radiusKm: number;
  locale: Locale;
}) => {
  const body = (center: { latitude: number; longitude: number }, radiusKm: number) => ({
    includedTypes: ['locality'],
    maxResultCount: 20,
    rankPreference: 'POPULARITY',
    languageCode: input.locale,
    locationRestriction: { circle: { center, radius: Math.round(radiusKm * 1000) } },
  });
  const origin = { latitude: input.latitude, longitude: input.longitude };
  const bodies = [body(origin, Math.min(MAX_CITY_CIRCLE_KM, input.radiusKm))];
  if (input.radiusKm > MAX_CITY_CIRCLE_KM) {
    const ringKm = 0.6 * input.radiusKm;
    const count = Math.min(MAX_RING_CIRCLES, Math.ceil((2 * Math.PI * ringKm) / RING_COVERAGE_KM));
    for (let i = 0; i < count; i++) {
      const center = destination(input.latitude, input.longitude, (2 * Math.PI * i) / count, ringKm);
      bodies.push(body(center, MAX_CITY_CIRCLE_KM));
    }
  }
  return bodies;
};

// Round-robin across the responses (so every circle is represented), deduped by id keeping the first.
export const parseCitySearches = (raws: unknown[]): GoogleCity[] => {
  const lists = raws.map((raw) => {
    const parsed = GoogleCitySearchResponseSchema.safeParse(raw);
    if (!parsed.success) throw new Error(`Invalid city search response: ${parsed.error.message}`);
    return parsed.data.places;
  });
  const byId = new Map<string, GoogleCity>();
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest; i++) {
    for (const list of lists) {
      const city = list[i];
      if (city && !byId.has(city.id)) byId.set(city.id, city);
    }
  }
  return [...byId.values()];
};
