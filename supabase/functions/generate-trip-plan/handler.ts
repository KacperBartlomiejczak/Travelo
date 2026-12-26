// AI trip plan (ai-trip-plan plan, step 5). No Deno globals: everything outside goes through `GeneratePlanPorts`, so
// Jest tests it with fakes. index.ts wires the real ones. Logs carry event names only: never prompts, names or ids.
import type { Locale } from '../../../src/schemas/common.ts';
import { placeCategory } from '../../../src/lib/plan-categories.ts';
import {
  cityPickList,
  distanceKm,
  owningTownId,
  pickNearbyCities,
  planCandidateCities,
  townSearchRadiusMeters,
} from '../../../src/lib/plan-cities.ts';
import { planLayovers } from '../../../src/lib/plan-layovers.ts';
import { withPlanMatch } from '../../../src/lib/plan-match.ts';
import { planPeople } from '../../../src/lib/plan-people.ts';
import { assignRequiredCities, isHeldByTown, keptPlanItems, withRequiredTowns } from '../../../src/lib/plan-required.ts';
import { planPlaceIds, turnedDownPlaceIds } from '../../../src/lib/adjust-scope.ts';
import { tripDayCount } from '../../../src/lib/trip-days.ts';
import { waitingPlaces } from '../../../src/lib/plan-waiting-places.ts';
import {
  buildCityPickData,
  buildCityPickInstruction,
  buildMissingPlacesText,
  buildMissingTownsText,
  buildPlanData,
  buildSystemInstruction,
  localTime,
  type PlanDataInput,
} from '../../../src/lib/plan-prompt.ts';
import { mentionsPersonId, parseGeneratedPlan, townsWithoutDay, validateGeneratedPlan } from '../../../src/lib/plan-validate.ts';
import {
  buildCitySearchBodies,
  buildNearbySearchBody,
  buildTextSearchBody,
  LAYOVER_RADIUS_METERS,
  parseCitySearches,
  parseNearbySearch,
  parseTextSearch,
  PLAN_NEARBY_FIELD_MASK,
  planSearchGroups,
  INTEREST_PLACE_TYPES,
  SEARCH_RADIUS_METERS,
  textSearchTypeFor,
} from '../../../src/lib/place-types.ts';
import { fold } from '../../../src/lib/text.ts';
import type { Airport } from '../../../src/schemas/airport.ts';
import type { GeminiContent, GeminiPart } from '../../../src/schemas/gemini.ts';
import type { GoogleCity, Place } from '../../../src/schemas/place.ts';
import { MAX_TOWN_DISTANCE_KM } from '../../../src/schemas/town.ts';
import {
  CityPickSchema,
  GenerateTripPlanRequestSchema,
  GenerateTripPlanResponseSchema,
  MAX_PLACES_CALLS_PER_PLAN,
  MAX_PLAN_CANDIDATES,
  MAX_PLAN_DAYS,
  MAX_TOOL_CALLS,
  MAX_TOOL_CALLS_PER_ROUND,
  MAX_TOOL_RESULTS,
  MAX_TOOL_ROUNDS,
  MAX_TOTAL_REQUIRED_PLACES,
  PLANS_PER_DAY,
  SearchPlacesArgsSchema,
  planResponseJsonSchema,
  searchPlacesParametersJsonSchema,
  SearchPlacesResultSchema,
} from '../../../src/schemas/trip-plan.ts';
import type {
  GenerateTripPlanResponse,
  PlaceDetails,
  PlanTrip,
  SearchPlacesArgs,
  SearchPlacesResult,
  StoredPlanDay,
  StoredPlanItem,
  TripPlan,
  TripPlanError,
} from '../../../src/schemas/trip-plan.ts';
import type { AdjustPorts } from '../adjust-plan/handler.ts';
import type { ReplanPorts } from '../replan-day/handler.ts';
import type { GenerateWithToolsInput } from './ports.ts';

export type AuthResult = { kind: 'user'; id: string } | { kind: 'invalid' };

export type { PlanTrip };

export type RequiredPlace = Pick<Place, 'name' | 'types' | 'location' | 'address' | 'googleMapsUri'>;

/** Every port throws on an unexpected failure. */
export interface GeneratePlanPorts
  extends Pick<ReplanPorts, 'isPro' | 'loadPlan'>,
    Pick<AdjustPorts, 'listRequests' | 'friendMemberIds'> {
  /** Place Details of a required place; null when Google has no such place or no location. */
  placeDetails(placeId: string, locale: Locale): Promise<RequiredPlace | null>;
  /** Place Details of a town people picked; null when Google has no such place or it is not a town. */
  townDetails(placeId: string, locale: Locale): Promise<GoogleCity | null>;
  /** The Gemini model id from env; stored with the plan. */
  model: string;
  airports: readonly Airport[];
  authenticate(jwt: string): Promise<AuthResult>;
  /** Service-role read; null when the trip does not exist. */
  loadTrip(tripId: string): Promise<PlanTrip | null>;
  /** Remaining plans today, or null when the limit was already reached. */
  consumeQuota(userId: string, limit: number): Promise<number | null>;
  refundQuota(userId: string): Promise<void>;
  /** Google Nearby Search (localities) (cities near the destination), raw response. */
  citySearch(body: unknown): Promise<unknown>;
  nearbySearch(body: unknown, fieldMask: string): Promise<unknown>;
  /** Google Text Search; the handler builds the body, the location never comes from the model. */
  textSearch(body: unknown): Promise<unknown>;
  /** One plan model turn; the content is sent back unchanged (Gemini 3 thought signatures). */
  generateWithTools(input: GenerateWithToolsInput): Promise<GeminiContent>;
  /** Clock for the tool loop deadline; tests inject it. Defaults to Date.now. */
  now?(): number;
  /** The model's JSON text of the short city pick call. */
  pickCitiesWithGemini(input: { systemInstruction: string; data: string }): Promise<string>;
  /**
   * Upsert per trip. With `expectedVersion` only over the plan of that version, else `conflict` (changed, or gone with the
   * trip); with `null` only when the trip has no plan, else `conflict`. `gone`: the trip was deleted. Throws only when the
   * database fails.
   */
  savePlan(plan: TripPlan, expectedVersion?: string | null): Promise<'saved' | 'conflict' | 'gone'>;
}

export interface GenerateTripPlanRequest {
  method: string;
  authorization: string | null;
  body: unknown;
}

export interface HandlerResponse {
  status: number;
  body: GenerateTripPlanResponse | TripPlanError;
}

// Same as the former single Gemini timeout, capped by REQUEST_BUDGET_MS when earlier stages were slow; the reserve keeps room for the final call.
const TOOL_LOOP_BUDGET_MS = 80_000;
// The app stops waiting after 120 s: Gemini must be done 110 s after the request started, however long the earlier stages took.
const REQUEST_BUDGET_MS = 110_000;
// Per Places request (ports use it as the fetch timeout); a tool round needs this much before the reserve.
export const PLACES_TIMEOUT_MS = 10_000;
const FINAL_CALL_RESERVE_MS = 25_000;
const MAX_LAYOVER_CANDIDATES = 15;
// Required places and picked towns add the Pro check (5 s). It comes out of the tool loop with 5 s more, so that at least 10 s of the
// app's 120 s stay for start-up and the database.
const REQUIRED_RESERVE_MS = 10_000;
const MAX_DAY_ITEMS = 6;
// A picked town this close to an airport city of the plan may be that city: an airport can lie far from its centre.
const SAME_CITY_KM = 60;
// A few meals for a town with nothing else, so it never stays empty, without crowding the plan.
const MAX_FALLBACK_RESTAURANTS = 4;
const SEARCH_PLACES = 'search_places';
const SEARCH_PLACES_DESCRIPTION =
  'Searches Google Places in one of the trip cities. Use only places returned here or in the candidates list; never name a place you did not get.';
const NO_TOOLS = { functionCallingConfig: { mode: 'NONE' } };

// The plan text: every non-thought text part.
const textOf = (content: GeminiContent) =>
  content.parts.map((p: GeminiPart) => (p.thought === true ? '' : (p.text ?? ''))).join('');

const fail = (status: number, error: TripPlanError['error']): HandlerResponse => ({ status, body: { error } });

// Every calendar date from start to end, inclusive (UTC arithmetic, no time zones involved).
function datesBetween(start: string, end: string): string[] {
  const dates: string[] = [];
  for (let t = Date.parse(start); t <= Date.parse(end); t += 86_400_000) {
    dates.push(new Date(t).toISOString().slice(0, 10));
  }
  return dates;
}

export async function handleGenerateTripPlan(
  { method, authorization, body }: GenerateTripPlanRequest,
  ports: GeneratePlanPorts,
): Promise<HandlerResponse> {
  const now = () => ports.now?.() ?? Date.now();
  const requestStart = now();
  if (method !== 'POST') return fail(405, 'invalid_input');
  const jwt = /^Bearer (\S+)$/.exec(authorization ?? '')?.[1];
  if (!jwt) return fail(401, 'unauthorized');
  let auth: AuthResult;
  try {
    auth = await ports.authenticate(jwt);
  } catch {
    return fail(500, 'upstream_failed');
  }
  if (auth.kind === 'invalid') return fail(401, 'unauthorized');
  const userId = auth.id;

  const input = GenerateTripPlanRequestSchema.safeParse(body);
  if (!input.success) return fail(400, 'invalid_input');
  const request = input.data;

  let trip: PlanTrip | null;
  try {
    trip = await ports.loadTrip(request.tripId);
  } catch {
    return fail(500, 'upstream_failed');
  }
  // A missing trip and someone else's trip look the same: existence is not leaked. Linked members cannot generate.
  if (!trip || trip.ownerId !== userId) return fail(403, 'forbidden');
  if (tripDayCount(trip.startDate, trip.endDate) > MAX_PLAN_DAYS) return fail(422, 'trip_too_long');

  const requested = request.requiredPlaceIds;
  const hasRequired = requested.length > 0;
  const capacity = Math.min(MAX_TOTAL_REQUIRED_PLACES, datesBetween(trip.startDate, trip.endDate).length * MAX_DAY_ITEMS);
  if (requested.length > capacity) return fail(422, 'place_unavailable');
  const townIds = request.townPlaceIds;
  const hasTowns = townIds.length > 0;
  if (townIds.length > datesBetween(trip.startDate, trip.endDate).length) return fail(422, 'town_unavailable');
  // Required places and towns are a Pro feature (D13); checked before the quota, so an outage spends nothing. The caller is the owner.
  if (hasRequired || hasTowns) {
    let pro: boolean;
    try {
      pro = await ports.isPro(userId, request.tripId);
    } catch {
      console.error('pro_check_failed');
      return fail(503, 'upstream_failed');
    }
    if (!pro) return fail(403, 'pro_required');
  }

  // The quota is spent before Google is called (cost cap). Outages give it back (D9); an attempt that reached Google and
  // found nothing suitable counts (D23), or invented ids would buy unlimited paid calls.
  let remainingToday: number | null;
  try {
    remainingToday = await ports.consumeQuota(userId, PLANS_PER_DAY);
  } catch {
    return fail(500, 'upstream_failed');
  }
  if (remainingToday === null) return fail(429, 'limit_reached');

  const failRefunded = async (
    status: number,
    error: TripPlanError['error'],
    event: string,
  ): Promise<HandlerResponse> => {
    console.error(event);
    try {
      await ports.refundQuota(userId);
    } catch {
      console.error('refund_failed');
    }
    return fail(status, error);
  };

  // The current plan and the trip's decided changes, then every required place checked with Google.
  const verifyRequired = async () => {
    const [loaded, requests, memberIds] = await Promise.all([
      ports.loadPlan(request.tripId),
      ports.listRequests(request.tripId, ['accepted', 'rejected']),
      ports.friendMemberIds(request.tripId),
    ]);
    const days = loaded?.plan.days ?? [];
    const kept = keptPlanItems(days, requests);
    const ids = [...new Set([...requested, ...kept.map((i) => i.placeId)])].slice(0, capacity);
    // Only an unknown or unusable place (null) drops one: a failed call throws, so an outage never deletes an added place.
    const places = await Promise.all(
      ids.map(async (placeId) => ({ placeId, place: await ports.placeDetails(placeId, request.locale) })),
    );
    const stillWanted = new Set([...requested, ...planPlaceIds(days)]);
    return {
      version: loaded?.version,
      places,
      excluded: new Set(turnedDownPlaceIds(requests).filter((id) => !stillWanted.has(id))),
      // Who added each place: the author the plan already has, else the friend whose accepted proposal waited for this.
      authors: new Map([
        ...waitingPlaces(requests, days).map((w) => [w.placeId, memberIds[w.requestedBy] ?? 'owner'] as const),
        ...kept.flatMap((i) => (i.addedBy ? [[i.placeId, i.addedBy] as const] : [])),
      ]),
    };
  };

  const failCounted = (error: 'no_places' | 'place_unavailable' | 'town_unavailable', event: string): HandlerResponse => {
    console.error(event);
    return fail(422, error);
  };

  const generate = async (): Promise<HandlerResponse> => {
    const dates = datesBetween(trip.startDate, trip.endDate);
    const bySegment = (direction: 'outbound' | 'return') =>
      trip.segments.filter((s) => s.direction === direction).sort((a, b) => a.order - b.order);
    const outbound = bySegment('outbound');
    const lastOutbound = outbound[outbound.length - 1];
    const firstReturn = bySegment('return')[0];

    const cityInput = {
      destination: trip.destination,
      scope: request.scope,
      extraCities: request.extraCities,
      arrival: lastOutbound?.toIata,
      departure: firstReturn?.fromIata,
      dayCount: dates.length,
      airports: ports.airports,
    };
    const airportCities = planCandidateCities({ ...cityInput, nearbyCities: [] });
    if (airportCities.length === 0) return failRefunded(502, 'upstream_failed', 'cities_unknown');

    // Runs next to the city stages, so it adds no time of its own. Never rejects.
    const verifying = hasRequired ? verifyRequired().catch(() => null) : undefined;
    // Next to the city searches too; a failed call is an outage, a null an unusable town.
    const fetchingTowns = hasTowns
      ? Promise.all(townIds.map((id) => ports.townDetails(id, request.locale))).catch(() => 'failed' as const)
      : undefined;

    // Google cities near the destination airport (P8: a failed search just leaves the airport cities).
    let nearbyCities: GoogleCity[] = [];
    let citySearchCalls = 0;
    let citySearchOk = false;
    if (request.scope.kind === 'nearby' && dates.length > 1) {
      const bodies = buildCitySearchBodies({
        latitude: airportCities[0]!.latitude,
        longitude: airportCities[0]!.longitude,
        radiusKm: request.scope.radiusKm,
        locale: request.locale,
      });
      citySearchCalls = bodies.length;
      try {
        nearbyCities = parseCitySearches(await Promise.all(bodies.map((body) => ports.citySearch(body))));
        citySearchOk = true;
      } catch {
        console.warn('city_search_failed');
      }
    }
    const googleCityCount = nearbyCities.length;

    // Towns with a circle of their own in `cities`, and the distinct city ids people require (place ids or IATA codes).
    let userTowns: GoogleCity[] = [];
    let requiredCityIds: string[] = [];
    let townDetailsCalls = 0;
    if (fetchingTowns) {
      const found = await fetchingTowns;
      if (found === 'failed') return failRefunded(502, 'upstream_failed', 'town_failed');
      // Google measures on an ellipsoid, we on a sphere: the 1% keeps a town the search offered from being refused here.
      const tooFar = (t: GoogleCity | null) => !t || distanceKm(airportCities[0]!, t.location) > MAX_TOWN_DISTANCE_KM * 1.01;
      const verifiedTowns = found.flatMap((t) => (tooFar(t) ? [] : [t!]));
      if (verifiedTowns.length < found.length) return failCounted('town_unavailable', 'town_unavailable');
      // A town that is an airport city of the plan becomes that city; airport city names are English.
      const nearAirports = verifiedTowns.map((t) => airportCities.filter((a) => distanceKm(a, t.location) <= SAME_CITY_KM));
      let english: (GoogleCity | null)[];
      try {
        english = await Promise.all(
          verifiedTowns.map((t, i) =>
            request.locale === 'en' || nearAirports[i]!.length === 0 ? t : ports.townDetails(t.id, 'en'),
          ),
        );
      } catch {
        return failRefunded(502, 'upstream_failed', 'town_failed');
      }
      townDetailsCalls =
        found.length + (request.locale === 'en' ? 0 : nearAirports.filter((near) => near.length > 0).length);
      const airportIds = verifiedTowns.map((_, i) => {
        const name = english[i] && fold(english[i]!.displayName.text);
        return name ? nearAirports[i]!.find((a) => fold(a.name) === name)?.cityId : undefined;
      });
      userTowns = verifiedTowns.filter((_, i) => !airportIds[i]);
      requiredCityIds = [...new Set(verifiedTowns.map((t, i) => airportIds[i] ?? t.id))];
    }
    // Airport cities plus the picked towns: the base every later city stage builds on.
    const baseCities = hasTowns ? planCandidateCities({ ...cityInput, nearbyCities: [], towns: userTowns }) : airportCities;

    // Gemini picks the towns that matter to tourists; any failure keeps the Google order.
    let picked = 0;
    let pickFailed = false;
    const pickList = cityPickList({
      origin: airportCities[0]!,
      radiusKm: request.scope.kind === 'nearby' ? request.scope.radiusKm : 0,
      airportCities: baseCities,
      nearbyCities,
    });
    if (citySearchOk && pickList.length > 0) {
      try {
        const { cityIds } = CityPickSchema.parse(
          JSON.parse(
            await ports.pickCitiesWithGemini({
              systemInstruction: buildCityPickInstruction(),
              data: buildCityPickData(pickList),
            }),
          ),
        );
        const chosen = pickNearbyCities(pickList, cityIds);
        if (chosen.length === 0) throw new Error('no valid city id');
        nearbyCities = chosen;
        picked = chosen.length;
      } catch {
        pickFailed = true;
        console.warn('city_pick_failed');
      }
    }

    const verified = await verifying;
    if (verified === null) return failRefunded(502, 'upstream_failed', 'required_failed');
    const towns = pickList.map((entry) => entry.city);
    if (verified && picked > 0) {
      const locations = verified.places.flatMap(({ place }) => (place ? [place.location] : []));
      nearbyCities = withRequiredTowns(locations, towns, nearbyCities, baseCities);
    }

    const cities =
      nearbyCities.length > 0 ? planCandidateCities({ ...cityInput, nearbyCities, towns: userTowns }) : baseCities;
    const googleCityById = new Map([...userTowns, ...nearbyCities].map((c) => [c.id, c]));
    const townAreas = userTowns.map((t) => ({
      cityId: t.id,
      ...t.location,
      radiusMeters: townSearchRadiusMeters(t.location, cities.filter((c) => c.cityId !== t.id)),
    }));
    const radiusOf = (cityId: string) => townAreas.find((a) => a.cityId === cityId)?.radiusMeters ?? SEARCH_RADIUS_METERS;

    const { people, refs } = planPeople({ interests: trip.ownerInterests }, trip.members);
    const interests = [...new Set(people.flatMap((p) => p.interests))];

    // Without the nearby towns a place can look too far, or the search empty: that is an outage, not the user's choice.
    // A failed pick keeps the Google order, which can leave a town out the same way.
    const citySearchFailed = citySearchCalls > 0 && !citySearchOk;
    // An unknown id always counts, whatever else went wrong.
    if (verified?.places.some((p) => !p.place && requested.includes(p.placeId))) {
      return failCounted('place_unavailable', 'place_unavailable');
    }

    // Requested places first, then the kept ones; a kept place that cannot be used is dropped, a requested one fails.
    const required: { placeId: string; cityId: string; place: RequiredPlace }[] = [];
    // Every picked town needs a day, even without a required place in it.
    const perCity = new Map<string, number>(requiredCityIds.map((id) => [id, 0]));
    const found = (verified?.places ?? []).flatMap(({ placeId, place }) => (place ? [{ placeId, location: place.location }] : []));
    const assigned = assignRequiredCities(found.map((p) => p.location), cities);
    // A place in a picked town's circle belongs to the town, which would otherwise lose it to a nearby city.
    const cityByPlace = new Map(found.map((p, i) => [p.placeId, owningTownId(p.location, townAreas) ?? assigned[i]]));
    for (const { placeId, place } of verified?.places ?? []) {
      const cityId = cityByPlace.get(placeId);
      // Every city needs days of its own, six places each.
      const count = (perCity.get(cityId ?? '') ?? 0) + 1;
      const daysNeeded = [...new Map(perCity).set(cityId ?? '', count).values()].reduce(
        (sum, n) => sum + (Math.ceil(n / MAX_DAY_ITEMS) || 1),
        0,
      );
      if (place && cityId && required.length < capacity && daysNeeded <= dates.length) {
        perCity.set(cityId, count);
        required.push({ placeId, cityId, place });
        continue;
      }
      // Out of range only because a city search or pick failed: an outage, for a kept place too.
      if (place && !cityId && (citySearchFailed || (pickFailed && isHeldByTown(place.location, towns)))) {
        return failRefunded(502, 'upstream_failed', 'required_city_lost');
      }
      if (requested.includes(placeId)) return failCounted('place_unavailable', 'place_unavailable');
    }
    const requiredIds = required.map((r) => r.placeId);
    const excluded = verified?.excluded ?? new Set<string>();

    // One search per (city, group). Trimmed to the Places cap: the destination keeps every group, the other cities
    // lose the last groups first (group by group across cities, so every city gets food before any gets museums).
    const layovers = planLayovers(trip.segments, ports.airports);
    const groups = planSearchGroups(interests, dates.length);
    const typeLists = groups.length > 0 ? groups.map((g) => g.types) : [[]];
    const [home, ...others] = cities;
    // Order: the destination's first group, each required city's first, the destination's other groups, then the rest
    // group by group, so trimming hits a required city last. When every day goes to a required city, a search elsewhere
    // would be paid for nothing and take half of the candidate cap.
    const isRequiredCity = (c: (typeof cities)[number]) => requiredCityIds.includes(c.cityId);
    const onlyRequired = requiredCityIds.length === dates.length;
    const firstGroup = (city: (typeof cities)[number]) => ({ city, types: typeLists[0]! });
    const searches = [
      firstGroup(home!),
      ...others.filter(isRequiredCity).map(firstGroup),
      ...typeLists.slice(1).map((types) => ({ city: home!, types })),
      ...typeLists.flatMap((types, g) => others.filter((c) => g > 0 || !isRequiredCity(c)).map((city) => ({ city, types }))),
    ]
      .filter(({ city }) => !onlyRequired || isRequiredCity(city))
      .slice(
        0,
        Math.max(
          1,
          MAX_PLACES_CALLS_PER_PLAN -
            citySearchCalls -
            layovers.length -
            (verified?.places.length ?? 0) -
            townDetailsCalls -
            requiredCityIds.length, // one restaurant fallback call reserved per required city
        ),
      );

    // Runs next to the trip searches and never rejects: a failure leaves that layover without starting candidates.
    const layoverSearches = Promise.all(
      layovers.map(async ({ airport }): Promise<Place[]> => {
        try {
          const raw = await ports.nearbySearch(
            buildNearbySearchBody({
              latitude: airport.latitude,
              longitude: airport.longitude,
              interests,
              locale: request.locale,
              radiusMeters: LAYOVER_RADIUS_METERS,
            }),
            PLAN_NEARBY_FIELD_MASK,
          );
          return parseNearbySearch(raw)
            .filter((p) => !excluded.has(p.placeId) && !requiredIds.includes(p.placeId))
            .slice(0, MAX_LAYOVER_CANDIDATES);
        } catch {
          console.warn('layover_search_failed');
          return [];
        }
      }),
    );

    const candidates: PlanDataInput['candidates'][number][] = [];
    const placesById = new Map<string, Place>();
    const alsoIn: { placeId: string; cityId: string }[] = [];
    for (const { placeId, cityId, place } of required) {
      placesById.set(placeId, { ...place, placeId, photoRefs: [] });
      candidates.push({ placeId, cityId, name: place.name, category: placeCategory(place.types), types: place.types });
    }
    try {
      const lists = await Promise.all(
        searches.map(async ({ city, types }) =>
          parseNearbySearch(
            await ports.nearbySearch(
              buildNearbySearchBody({
                latitude: city.latitude,
                longitude: city.longitude,
                interests,
                locale: request.locale,
                types,
                radiusMeters: radiusOf(city.cityId),
              }),
              PLAN_NEARBY_FIELD_MASK,
            ),
          ),
        ),
      );
      // Round-robin over the lists up to the candidate cap; the first list keeps a place that several return.
      const cap = Math.min(MAX_PLAN_CANDIDATES, dates.length * 4 + required.length);
      const next = lists.map(() => 0);
      for (let progress = true; progress && candidates.length < cap; ) {
        progress = false;
        lists.forEach((places, i) => {
          while (next[i]! < places.length && candidates.length < cap) {
            const place = places[next[i]!++]!;
            if (placesById.has(place.placeId) || excluded.has(place.placeId)) continue;
            placesById.set(place.placeId, place);
            candidates.push({
              placeId: place.placeId,
              cityId: owningTownId(place.location, townAreas) ?? searches[i]!.city.cityId,
              name: place.name,
              category: placeCategory(place.types),
              types: place.types,
            });
            progress = true;
            break;
          }
        });
      }
      // A place a town owns stays allowed in every city whose search returned it, whichever list reached it first.
      const townOwned = new Set(candidates.filter((c) => townAreas.some((a) => a.cityId === c.cityId)).map((c) => c.placeId));
      lists.forEach((places, i) => {
        for (const p of places) if (townOwned.has(p.placeId)) alsoIn.push({ placeId: p.placeId, cityId: searches[i]!.city.cityId });
      });
      // P6: a required city with no candidate at all gets restaurants, even above the cap.
      const emptyCityIds = requiredCityIds.filter((id) => !candidates.some((c) => c.cityId === id));
      const restaurantLists = await Promise.all(
        emptyCityIds.map(async (cityId) => {
          const city = cities.find((c) => c.cityId === cityId)!;
          return parseNearbySearch(
            await ports.nearbySearch(
              buildNearbySearchBody({
                latitude: city.latitude,
                longitude: city.longitude,
                interests,
                locale: request.locale,
                types: [...INTEREST_PLACE_TYPES.local_cuisine],
                radiusMeters: radiusOf(cityId),
              }),
              PLAN_NEARBY_FIELD_MASK,
            ),
          );
        }),
      );
      emptyCityIds.forEach((cityId, i) => {
        const fresh = restaurantLists[i]!.filter((p) => !placesById.has(p.placeId) && !excluded.has(p.placeId));
        for (const place of fresh.slice(0, MAX_FALLBACK_RESTAURANTS)) {
          placesById.set(place.placeId, place);
          candidates.push({ placeId: place.placeId, cityId, name: place.name, category: placeCategory(place.types), types: place.types });
        }
      });
    } catch {
      return failRefunded(502, 'upstream_failed', 'places_failed');
    }
    if (candidates.length === 0) {
      return citySearchFailed || pickFailed
        ? failRefunded(502, 'upstream_failed', 'no_candidates_city_search_failed')
        : failCounted('no_places', 'no_candidates');
    }

    const layoverPlaces = await layoverSearches;
    for (const place of layoverPlaces.flat()) if (!placesById.has(place.placeId)) placesById.set(place.placeId, place);

    // A trip airport the city list dropped (same city, other airport) maps to the city that is in the list.
    const cityIdFor = (iata: string | undefined) => {
      if (!iata) return undefined;
      if (cities.some((c) => c.cityId === iata)) return iata;
      const name = ports.airports.find((a) => a.iata === iata)?.city;
      return cities.find((c) => c.name === name)?.cityId;
    };

    const placesByCity: Record<string, Set<string>> = Object.fromEntries(
      cities.map((c) => [c.cityId, new Set<string>()]),
    );
    for (const c of [...candidates, ...alsoIn]) placesByCity[c.cityId]!.add(c.placeId);
    layovers.forEach(({ layoverId }, i) => {
      placesByCity[layoverId] = new Set(layoverPlaces[i]!.map((p) => p.placeId));
    });
    // Where search_places may look: the trip cities, plus the layovers with their wider radius.
    const searchAreas = [
      ...cities.map(({ cityId, latitude, longitude }) => ({ cityId, latitude, longitude, radiusMeters: radiusOf(cityId) })),
      ...layovers.map(({ layoverId, airport: { latitude, longitude } }) => ({
        cityId: layoverId,
        latitude,
        longitude,
        radiusMeters: LAYOVER_RADIUS_METERS,
      })),
    ];

    const stats = { rounds: 0, calls: 0, placesFailed: 0, forced: false };
    // search_places: Text Search around the area's server-side coordinates; a pool place is never overwritten.
    const searchPlaces = async (area: (typeof searchAreas)[number], args: SearchPlacesArgs): Promise<SearchPlacesResult> => {
      try {
        const found = parseTextSearch(
          await ports.textSearch(
            buildTextSearchBody({
              latitude: area.latitude,
              longitude: area.longitude,
              radiusMeters: area.radiusMeters,
              query: args.query,
              includedType: args.interest ? textSearchTypeFor(args.interest) : undefined,
              locale: request.locale,
            }),
          ),
        )
          // The search box is larger than the city circle: its corners are dropped before the model sees them.
          .filter(({ place }) => !excluded.has(place.placeId) && distanceKm(area, place.location) * 1000 <= area.radiusMeters)
          .slice(0, MAX_TOOL_RESULTS);
        const result = SearchPlacesResultSchema.parse({
          places: found.map(({ place, priceLevel, openNow }) => ({
            placeId: place.placeId,
            name: place.name,
            primaryType: place.typeLabel ?? place.types[0],
            rating: place.rating,
            priceLevel,
            openNow,
          })),
        });
        for (const { place } of found) {
          if (!placesById.has(place.placeId)) placesById.set(place.placeId, place);
          placesByCity[area.cityId]!.add(place.placeId); // every area whose search returned it may use it
        }
        return result;
      } catch {
        stats.placesFailed++;
        return { places: [], error: 'places_failed' };
      }
    };

    const deadline = Math.min(
      now() + TOOL_LOOP_BUDGET_MS - (hasRequired || hasTowns ? REQUIRED_RESERVE_MS : 0),
      requestStart + REQUEST_BUDGET_MS,
    );
    const tools = [
      {
        functionDeclarations: [
          {
            name: SEARCH_PLACES,
            description: SEARCH_PLACES_DESCRIPTION,
            parametersJsonSchema: searchPlacesParametersJsonSchema(searchAreas.map((c) => c.cityId)),
          },
        ],
      },
    ];
    const responseJsonSchema = planResponseJsonSchema(cities.map((c) => c.cityId));
    const systemInstruction = buildSystemInstruction(request.locale, { hasLayovers: layovers.length > 0, hasRequired, hasTowns });
    const contents: unknown[] = [
      {
        role: 'user',
        parts: [
          {
            text: buildPlanData({
              dates,
              arriveLocalTime: lastOutbound && localTime(lastOutbound.arriveAt, lastOutbound.arriveTz),
              departLocalTime: firstReturn && localTime(firstReturn.departAt, firstReturn.departTz),
              destinationCityId: cities[0]!.cityId,
              arrivalCityId: cityIdFor(lastOutbound?.toIata),
              departureCityId: cityIdFor(firstReturn?.fromIata),
              cities,
              people,
              preferences: request.preferences,
              requiredPlaceIds: requiredIds,
              requiredCityIds,
              candidates,
              layovers: layovers.map(({ layoverId, airport, start, end }, i) => ({
                layoverId,
                city: airport.city,
                timeZone: airport.timezone,
                start,
                end,
                candidates: layoverPlaces[i]!.map(({ placeId, name, types }) => ({
                  placeId,
                  name,
                  category: placeCategory(types),
                  types,
                })),
              })),
            }),
          },
        ],
      },
    ];

    let answer: GeminiContent | undefined;
    try {
      for (let round = 1; ; round++) {
        const remaining = deadline - now();
        if (remaining <= 0) throw new Error('tool loop budget used up');
        // The first call may use the whole budget; the reserve matters only once a tool round has happened.
        const forced = round > MAX_TOOL_ROUNDS || (round > 1 && remaining <= FINAL_CALL_RESERVE_MS);
        let content: GeminiContent;
        try {
          content = await ports.generateWithTools({
            systemInstruction,
            contents,
            tools,
            responseJsonSchema,
            ...(forced ? { toolConfig: NO_TOOLS } : {}),
            // A later tool round leaves the reserve for the forced final call.
            timeoutMs: remaining - (forced || round === 1 ? 0 : FINAL_CALL_RESERVE_MS),
          });
        } catch (error) {
          if (forced) throw error;
          // Any non-final failure (timeout or not) falls through to the forced call; its failure still refunds.
          round = MAX_TOOL_ROUNDS;
          continue;
        }
        stats.rounds = round;
        stats.forced = forced;
        const calls = content.parts.flatMap((p: GeminiPart) => (p.functionCall ? [p.functionCall] : []));
        if (forced || calls.length === 0) {
          answer = content;
          break;
        }
        contents.push(content);
        const placesFit = deadline - now() - PLACES_TIMEOUT_MS >= FINAL_CALL_RESERVE_MS;
        const results = await Promise.all(
          calls.map((call, i): Promise<SearchPlacesResult> | SearchPlacesResult => {
            if (i >= MAX_TOOL_CALLS_PER_ROUND || stats.calls >= MAX_TOOL_CALLS || !placesFit) {
              return { places: [], error: 'limit_reached' };
            }
            const args = call.name === SEARCH_PLACES ? SearchPlacesArgsSchema.safeParse(call.args) : undefined;
            const area = args?.success ? searchAreas.find((c) => c.cityId === args.data.cityId) : undefined;
            if (!args?.success || !area || mentionsPersonId(args.data.query)) return { places: [], error: 'bad_args' };
            // Only a started Places search uses the plan-wide budget.
            stats.calls++;
            return searchPlaces(area, args.data);
          }),
        );
        contents.push({
          role: 'user',
          parts: calls.map((call, i) => ({
            functionResponse: { ...(call.id === undefined ? {} : { id: call.id }), name: call.name, response: results[i] },
          })),
        });
      }
    } catch {
      return failRefunded(502, 'upstream_failed', 'gemini_failed');
    } finally {
      console.info('tool_loop', stats); // counts only
    }

    // A required place may be placed only on a day in its own city.
    for (const allowed of Object.values(placesByCity)) for (const id of requiredIds) allowed.delete(id);
    for (const { placeId, cityId } of required) placesByCity[cityId]!.add(placeId);

    // Null when the answer cannot be used.
    const daysOf = (content: GeminiContent) => {
      let generated;
      try {
        generated = parseGeneratedPlan(JSON.parse(textOf(content)));
      } catch {
        return null;
      }
      if (!generated) return null;
      const result = validateGeneratedPlan({
        plan: generated,
        placesByCity,
        cities,
        dates,
        refs,
        layovers,
        placeNames: [...placesById.values()].map((p) => p.name),
      });
      return result.ok ? result.days : null;
    };
    const missingFrom = (days: StoredPlanDay[]) =>
      requiredIds.filter((id) => !days.some((d) => d.items.some((i) => i.placeId === id)));

    let days = daysOf(answer!);
    if (!days) return failRefunded(502, 'upstream_failed', 'plan_invalid');
    const missing = missingFrom(days);
    const townsMissing = townsWithoutDay(days, requiredCityIds);
    if (missing.length > 0 || townsMissing.length > 0) {
      if (missing.length > 0) console.warn('required_missing');
      if (townsMissing.length > 0) console.warn('towns_missing');
      // One follow-up turn covers both.
      const parts = [
        ...(missing.length > 0 ? [{ text: buildMissingPlacesText(missing) }] : []),
        ...(townsMissing.length > 0 ? [{ text: buildMissingTownsText(townsMissing) }] : []),
      ];
      contents.push(answer, { role: 'user', parts });
      const timeoutMs = deadline - now();
      // No time to ask again is not a failed service: it ends like a second answer without the places.
      days = null;
      if (timeoutMs > 0) {
        try {
          days = daysOf(
            await ports.generateWithTools({ systemInstruction, contents, tools, responseJsonSchema, toolConfig: NO_TOOLS, timeoutMs }),
          );
        } catch {
          return failRefunded(502, 'upstream_failed', 'gemini_failed');
        }
      }
      // D30: counts, or leaving places out would buy unlimited paid runs.
      if (!days ? missing.length > 0 : missingFrom(days).length > 0) return failCounted('place_unavailable', 'required_left_out');
      if (!days || townsWithoutDay(days, requiredCityIds).length > 0) return failCounted('town_unavailable', 'town_left_out');
    }
    if (citySearchOk) {
      // Counts only: diagnoses why nearby plans stay in the destination city.
      console.info('city_search_result', {
        returned: googleCityCount,
        picked,
        candidates: cities.filter((c) => c.kind === 'place').length,
        used: new Set(days.flatMap((d) => ('cityPlaceId' in d && d.cityPlaceId ? [d.cityPlaceId] : []))).size,
      });
    }

    const matched = <T extends { placeId: string }>(item: T) =>
      withPlanMatch(item, placesById.get(item.placeId)?.types ?? [], people);
    // The server, never the model, says who added a place: the previous author, else the organizer for a new request.
    const authored = (item: StoredPlanItem): StoredPlanItem => {
      const addedBy = verified?.authors.get(item.placeId) ?? (requested.includes(item.placeId) ? 'owner' : undefined);
      return addedBy === undefined ? item : { ...item, addedBy };
    };
    const { scope, extraCities, preferences } = request;
    const plan: TripPlan = {
      tripId: request.tripId,
      days: days.map((d) => ({
        ...d,
        items: d.items.map(matched).map(authored),
        ...(d.layovers && { layovers: d.layovers.map((l) => ({ ...l, items: l.items.map(matched) })) }),
      })),
      model: ports.model,
      createdAt: new Date().toISOString(),
      settings: { scope, extraCities, preferences, ...(townIds.length > 0 ? { townPlaceIds: townIds } : {}) },
    };
    // websiteUri is not requested here (Pro SKU); the app loads links through place-details.
    const details = (id: string): PlaceDetails[] => {
      const place = placesById.get(id);
      if (place) return [{ placeId: id, name: place.name, address: place.address ?? null, googleMapsUri: place.googleMapsUri, websiteUri: null, location: place.location }];
      const city = googleCityById.get(id);
      return city
        ? [{ placeId: id, name: city.displayName.text, address: city.formattedAddress ?? null, googleMapsUri: city.googleMapsUri, websiteUri: null, location: city.location }]
        : [];
    };
    const cityPlaceIds = plan.days.flatMap((d) => ('cityPlaceId' in d && d.cityPlaceId ? [d.cityPlaceId] : []));
    const places: PlaceDetails[] = [
      ...new Set([...plan.days.flatMap((d) => [...(d.layovers ?? []).flatMap((l) => l.items), ...d.items].map((i) => i.placeId)), ...cityPlaceIds]),
    ].flatMap(details);
    const response = GenerateTripPlanResponseSchema.safeParse({
      plan,
      places,
      remainingToday,
    });
    if (!response.success) return failRefunded(502, 'upstream_failed', 'response_invalid');

    let saved: 'saved' | 'conflict' | 'gone';
    try {
      // D15: overwrites the trip's previous plan. A plan rebuilt from required places must not undo a newer change.
      saved = await ports.savePlan(plan, verified ? (verified.version ?? null) : undefined);
    } catch {
      return failRefunded(502, 'upstream_failed', 'save_failed');
    }
    // Not an outage: something changed or deleted the trip while we worked. It counts, or deleting would buy free calls.
    if (saved !== 'saved') {
      console.error(`save_${saved}`);
      return fail(502, 'upstream_failed');
    }
    return { status: 200, body: response.data };
  };

  // Any unexpected throw after the quota was spent still gives it back.
  try {
    return await generate();
  } catch {
    return failRefunded(500, 'upstream_failed', 'unexpected_failed');
  }
}
