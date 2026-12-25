import { z } from 'zod';

// Deno resolves relative imports only with an explicit extension (allowImportingTsExtensions is on).
import { AirportSchema } from './airport.ts';
import { IataCodeSchema, IsoDateSchema, IsoDateTimeSchema, LocaleSchema } from './common.ts';
import { InterestGroupSchema, InterestTagSchema } from './interests.ts';
import { WebsiteUriSchema, PlaceLocationSchema } from './place.ts';

// AI trip plan (ai-trip-plan plan, step 1). Imported by the Deno Edge Functions too.

export const PLAN_RADII_KM = [50, 100, 200, 300] as const;
// Used by the generate Edge Function to cap the cities in a plan.
export const MAX_PLAN_CITIES = 6;
// Towns Gemini may pick from the Google city list.
export const MAX_PICKED_CITIES = 10;
// Cap on Google Places calls and on candidates sent to the model per plan.
export const MAX_PLACES_CALLS_PER_PLAN = 33;
export const MAX_PLAN_CANDIDATES = 200;
// Used by the rate limit in step 2 and the remaining-count UI in step 5.
export const PLANS_PER_DAY = 3;
// Extra IATA cities the organizer may add on top of the destination.
export const MAX_EXTRA_CITIES = 2;
// Sightseeing during a long layover (plan-extras D1).
export const LAYOVER_MIN_HOURS = 8;
export const MAX_PLAN_LAYOVERS = 2;
export const MAX_LAYOVER_ITEMS = 3;
// Places from Discover that a recalculated plan must contain.
export const MAX_REQUIRED_PLACES = 10;
// Requested ones plus those kept from the current plan.
export const MAX_TOTAL_REQUIRED_PLACES = 20;
// Towns the organizer picked from Google suggestions (placeIds only, never free text).
export const MAX_PLAN_TOWNS = 3;

const isUnique = (items: readonly unknown[]) => new Set(items).size === items.length;

const TownPlaceIdsSchema = z.array(z.string().min(1).max(300)).max(MAX_PLAN_TOWNS).refine(isUnique, 'duplicate towns');

export const PlanScopeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('city_only') }),
  z.object({ kind: z.literal('nearby'), radiusKm: z.union(PLAN_RADII_KM.map((km) => z.literal(km))) }),
]);
export type PlanScope = z.infer<typeof PlanScopeSchema>;

export const PlanPreferenceSchema = z.enum(['pace_relaxed', 'pace_intense', 'more_food', 'no_museums']);
export type PlanPreference = z.infer<typeof PlanPreferenceSchema>;

export const GenerateTripPlanRequestSchema = z.object({
  tripId: z.uuid(),
  scope: PlanScopeSchema,
  // IATA codes only: free text would reach the prompt (prompt-injection defence).
  extraCities: z.array(IataCodeSchema).max(MAX_EXTRA_CITIES).refine(isUnique, 'duplicate cities'),
  preferences: z
    .array(PlanPreferenceSchema)
    .max(4)
    .refine(isUnique, 'duplicate preferences')
    .refine((p) => !(p.includes('pace_relaxed') && p.includes('pace_intense')), 'conflicting pace'),
  locale: LocaleSchema,
  requiredPlaceIds: z.array(z.string().min(1).max(300)).max(MAX_REQUIRED_PLACES).refine(isUnique, 'duplicate places').default([]),
  townPlaceIds: TownPlaceIdsSchema.default([]),
});
// The input type: this is what the app builds, so `requiredPlaceIds` may be left out.
export type GenerateTripPlanRequest = z.input<typeof GenerateTripPlanRequestSchema>;

// The wizard choices kept with a plan, to recalculate it later.
export const PlanSettingsSchema = GenerateTripPlanRequestSchema.pick({ scope: true, extraCities: true, preferences: true }).extend({
  // No default: settings saved before towns parse to exactly what they were.
  townPlaceIds: TownPlaceIdsSchema.optional(),
});
export type PlanSettings = z.infer<typeof PlanSettingsSchema>;

export const PlanSlotSchema = z.enum(['morning', 'afternoon', 'evening']);
export type PlanSlot = z.infer<typeof PlanSlotSchema>;

export const PlaceCategorySchema = z.enum(['food', 'nightlife', 'museum', 'outdoor', 'other']);
export type PlaceCategory = z.infer<typeof PlaceCategorySchema>;

export const PlanPersonIdSchema = z.string().regex(/^P[1-9]\d?$/);
export type PlanPersonId = z.infer<typeof PlanPersonIdSchema>;

// Model output (Gemini structured output).
export const GeneratedPlanItemSchema = z.object({
  placeId: z.string().min(1),
  slot: PlanSlotSchema,
  reason: z.string().max(200),
  forPeople: z.array(PlanPersonIdSchema).min(1),
});
export type GeneratedPlanItem = z.infer<typeof GeneratedPlanItemSchema>;

export const GeneratedPlanDaySchema = z.object({
  date: IsoDateSchema,
  // IATA code or a Google place id (nearby cities).
  cityId: z.string().min(1).max(300),
  items: z.array(GeneratedPlanItemSchema).max(6),
});
export type GeneratedPlanDay = z.infer<typeof GeneratedPlanDaySchema>;

// Gemini's answer to the city pick: short ids (C1..Cn) from the list in DATA, most important first.
export const CityPickSchema = z.object({ cityIds: z.array(z.string().min(1).max(300)).max(MAX_PICKED_CITIES) });
export type CityPick = z.infer<typeof CityPickSchema>;

// Short layover ids; also extra `cityId` values of the search_places tool.
export const LayoverIdSchema = z.enum(['L1', 'L2']);
export type LayoverId = z.infer<typeof LayoverIdSchema>;

// A layover long enough for sightseeing, as computed by planLayovers(); start/end bound the sightseeing window.
export const PlanLayoverSchema = z.object({
  layoverId: LayoverIdSchema,
  direction: z.enum(['outbound', 'return']),
  airport: AirportSchema,
  start: IsoDateTimeSchema,
  end: IsoDateTimeSchema,
});
export type PlanLayover = z.infer<typeof PlanLayoverSchema>;

export const GeneratedLayoverItemSchema = GeneratedPlanItemSchema.omit({ slot: true });
export type GeneratedLayoverItem = z.infer<typeof GeneratedLayoverItemSchema>;

export const GeneratedLayoverSchema = z.object({
  layoverId: LayoverIdSchema,
  items: z.array(GeneratedLayoverItemSchema).max(MAX_LAYOVER_ITEMS),
});
export type GeneratedLayover = z.infer<typeof GeneratedLayoverSchema>;

export const GeneratedPlanSchema = z.object({
  days: z.array(GeneratedPlanDaySchema).min(1),
  layovers: z.array(GeneratedLayoverSchema).max(MAX_PLAN_LAYOVERS).optional(),
});
export type GeneratedPlan = z.infer<typeof GeneratedPlanSchema>;

// Stored plan: only placeId is kept long-term (Google ToS); people are 'owner' or a member uuid.
export const PlanPersonRefSchema = z.union([z.literal('owner'), z.uuid()]);
export type PlanPersonRef = z.infer<typeof PlanPersonRefSchema>;

// Why the place suits the group: `count` of `total` people like something of `group`. Set by the server, not the model.
export const PlanMatchSchema = z
  .object({ group: InterestGroupSchema, count: z.int().min(1), total: z.int().min(1) })
  .refine((m) => m.count <= m.total, 'count over total');
export type PlanMatch = z.infer<typeof PlanMatchSchema>;

export const StoredPlanItemSchema = z.object({
  placeId: z.string().min(1),
  slot: PlanSlotSchema,
  reason: z.string().max(200),
  forPeople: z.array(PlanPersonRefSchema).min(1),
  // A match this version cannot read (a newer group) drops the line, never the plan.
  match: PlanMatchSchema.optional().catch(undefined),
  // Who added the place from Discover; absent means the AI chose it.
  addedBy: PlanPersonRefSchema.optional().catch(undefined),
});
export type StoredPlanItem = z.infer<typeof StoredPlanItemSchema>;

export const StoredLayoverItemSchema = StoredPlanItemSchema.omit({ slot: true });
export type StoredLayoverItem = z.infer<typeof StoredLayoverItemSchema>;

// Sightseeing window of a layover: outbound ones sit on the first plan day, return ones on the last.
export const StoredLayoverSchema = z.object({
  airportIata: IataCodeSchema,
  start: IsoDateTimeSchema,
  end: IsoDateTimeSchema,
  items: z.array(StoredLayoverItemSchema).min(1).max(MAX_LAYOVER_ITEMS),
  direction: z.enum(['outbound', 'return']),
});
export type StoredLayover = z.infer<typeof StoredLayoverSchema>;

// A day has either cityIata (rows saved before nearby cities) or cityPlaceId. Plain objects keep stripping unknown keys.
const storedDayBase = {
  date: IsoDateSchema,
  items: z.array(StoredPlanItemSchema).max(6),
  layovers: z.array(StoredLayoverSchema).max(MAX_PLAN_LAYOVERS).optional(), // absent in older rows
};
export const StoredPlanDaySchema = z.union([
  z.object({ ...storedDayBase, cityIata: IataCodeSchema, cityPlaceId: z.undefined().optional() }),
  z.object({ ...storedDayBase, cityPlaceId: z.string().min(1).max(300), cityIata: z.undefined().optional() }),
]);
export type StoredPlanDay = z.infer<typeof StoredPlanDaySchema>;

export const TripPlanSchema = z.object({
  tripId: z.uuid(),
  days: z.array(StoredPlanDaySchema).min(1),
  model: z.string().min(1),
  createdAt: IsoDateTimeSchema,
  // Absent in older plans and from older functions, null when none were saved; unreadable ones are dropped.
  settings: PlanSettingsSchema.nullable().optional().catch(undefined),
});
export type TripPlan = z.infer<typeof TripPlanSchema>;

export const PlaceDetailsRequestSchema = z.object({
  placeIds: z.array(z.string().min(1)).min(1).max(40).refine(isUnique, 'duplicate placeIds'),
  locale: LocaleSchema,
});
export type PlaceDetailsRequest = z.infer<typeof PlaceDetailsRequestSchema>;

export const PlaceDetailsSchema = z.object({
  placeId: z.string().min(1),
  name: z.string().min(1),
  address: z.string().nullable(),
  googleMapsUri: z.url(),
  // Null when Google has none, or when an older deployed function does not send the key.
  websiteUri: WebsiteUriSchema.nullable().default(null),
  location: PlaceLocationSchema.nullable().default(null),
});
export type PlaceDetails = z.infer<typeof PlaceDetailsSchema>;

export const PlaceDetailsResponseSchema = z.object({ places: z.array(PlaceDetailsSchema) });
export type PlaceDetailsResponse = z.infer<typeof PlaceDetailsResponseSchema>;

export const GenerateTripPlanResponseSchema = z.object({
  plan: TripPlanSchema,
  places: z.array(PlaceDetailsSchema),
  remainingToday: z.int().nonnegative(),
});
export type GenerateTripPlanResponse = z.infer<typeof GenerateTripPlanResponseSchema>;

// The model must write every day within its 80 s; longer trips would fail and refund paid Places/Gemini runs.
export const MAX_PLAN_DAYS = 30;

export const TripPlanErrorSchema = z.object({
  error: z.enum(['invalid_input', 'unauthorized', 'forbidden', 'limit_reached', 'no_places', 'upstream_failed', 'pro_required', 'not_found', 'place_unavailable', 'trip_too_long', 'town_unavailable']),
});
export type TripPlanError = z.infer<typeof TripPlanErrorSchema>;

// Inputs of the plan prompt and the trip as the Edge Function loads it (shared with the Deno function).
export const PlanCityKindSchema = z.enum(['airport', 'place']);
export type PlanCityKind = z.infer<typeof PlanCityKindSchema>;

export const PlanCitySchema = z
  .object({
    kind: PlanCityKindSchema,
    cityId: z.string().min(1).max(300),
    name: z.string(),
    distanceKm: z.number(),
    latitude: z.number(),
    longitude: z.number(),
  })
  .refine((c) => c.kind !== 'airport' || IataCodeSchema.safeParse(c.cityId).success, {
    message: 'airport cityId must be an IATA code',
    path: ['cityId'],
  });
export type PlanCity = z.infer<typeof PlanCitySchema>;

export const PlanPersonSchema = z.object({ personId: PlanPersonIdSchema, interests: z.array(InterestTagSchema) });
export type PlanPerson = z.infer<typeof PlanPersonSchema>;

export const PlanTripSchema = z.object({
  ownerId: z.string(),
  destination: IataCodeSchema,
  startDate: IsoDateSchema,
  endDate: IsoDateSchema,
  ownerInterests: z.array(InterestTagSchema),
  /** Friends of the organizer (the organizer's own member row is excluded). */
  members: z.array(z.object({ id: z.string(), interests: z.array(InterestTagSchema) })),
  segments: z.array(
    z.object({
      direction: z.enum(['outbound', 'return', 'internal']),
      order: z.number(),
      fromIata: IataCodeSchema,
      toIata: IataCodeSchema,
      departAt: z.string(),
      departTz: z.string(),
      arriveAt: z.string(),
      arriveTz: z.string(),
    }),
  ),
});
export type PlanTrip = z.infer<typeof PlanTripSchema>;

// Gemini function-calling tool `search_places` (Places Text Search), limits per plan D3.
export const MAX_TOOL_ROUNDS = 3;
export const MAX_TOOL_CALLS_PER_ROUND = 4;
export const MAX_TOOL_CALLS = 8;
export const MAX_TOOL_RESULTS = 10;

export const SearchPlacesArgsSchema = z.object({
  cityId: z.string(), // checked against the request's picked cities in the handler
  interest: InterestTagSchema.optional(),
  query: z.string().trim().min(2).max(80),
  forPersonIds: z.array(PlanPersonIdSchema).max(20).optional(),
});
export type SearchPlacesArgs = z.infer<typeof SearchPlacesArgsSchema>;

export const SearchPlacesResultSchema = z.object({
  places: z
    .array(
      z.object({
        placeId: z.string(),
        name: z.string(),
        primaryType: z.string().optional(),
        rating: z.number().optional(),
        priceLevel: z.string().optional(),
        openNow: z.boolean().optional(),
      }),
    )
    .max(MAX_TOOL_RESULTS),
  error: z.enum(['bad_args', 'places_failed', 'limit_reached']).optional(),
});
export type SearchPlacesResult = z.infer<typeof SearchPlacesResultSchema>;

// Fresh object per call (toJSONSchema builds a new one), so cityId enums never leak between requests.
export function searchPlacesParametersJsonSchema(cityIds: readonly string[]): object {
  const { $schema: _marker, ...schema } = z.toJSONSchema(SearchPlacesArgsSchema);
  return { ...schema, properties: { ...schema.properties, cityId: { type: 'string', enum: [...cityIds] } } };
}

// Gemini response schema per request: days[].cityId only from the plan's cities (layover ids stay out).
export function planResponseJsonSchema(cityIds: readonly string[]): object {
  const day = GeneratedPlanDaySchema.extend({ cityId: z.enum(cityIds) });
  const { $schema: _marker, ...schema } = z.toJSONSchema(GeneratedPlanSchema.extend({ days: z.array(day).min(1) }));
  return schema;
}
