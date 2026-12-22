// AI trip plan (ai-trip-plan plan, step 5). No Deno globals: everything outside goes through `GeneratePlanPorts`, so
// Jest tests it with fakes. index.ts wires the real ones. Logs carry event names only: never prompts, names or ids.
import { placeCategory } from '../../../src/lib/plan-categories.ts';
import { cityPickList, distanceKm, pickNearbyCities, planCandidateCities } from '../../../src/lib/plan-cities.ts';
import { planLayovers } from '../../../src/lib/plan-layovers.ts';
import { withPlanMatch } from '../../../src/lib/plan-match.ts';
import { planPeople } from '../../../src/lib/plan-people.ts';
import {
  buildCityPickData,
  buildCityPickInstruction,
  buildPlanData,
  buildSystemInstruction,
  localTime,
  type PlanDataInput,
} from '../../../src/lib/plan-prompt.ts';
import { mentionsPersonId, parseGeneratedPlan, validateGeneratedPlan } from '../../../src/lib/plan-validate.ts';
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
  SEARCH_RADIUS_METERS,
  textSearchTypeFor,
} from '../../../src/lib/place-types.ts';
import type { Airport } from '../../../src/schemas/airport.ts';
import type { GeminiContent, GeminiPart } from '../../../src/schemas/gemini.ts';
import type { GoogleCity, Place } from '../../../src/schemas/place.ts';
import {
  CityPickSchema,
  GenerateTripPlanRequestSchema,
  GenerateTripPlanResponseSchema,
  MAX_PLACES_CALLS_PER_PLAN,
  MAX_PLAN_CANDIDATES,
  MAX_TOOL_CALLS,
  MAX_TOOL_CALLS_PER_ROUND,
  MAX_TOOL_RESULTS,
  MAX_TOOL_ROUNDS,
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
  TripPlan,
  TripPlanError,
} from '../../../src/schemas/trip-plan.ts';
import type { GenerateWithToolsInput } from './ports.ts';

export type AuthResult = { kind: 'user'; id: string } | { kind: 'invalid' };

export type { PlanTrip };

/** Every port throws on an unexpected failure. */
export interface GeneratePlanPorts {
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
  /** Upsert per trip. */
  savePlan(plan: TripPlan): Promise<void>;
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

// Same as the former single Gemini timeout, so the 120 s app budget holds; the reserve keeps room for the final call.
const TOOL_LOOP_BUDGET_MS = 80_000;
// Per Places request (ports use it as the fetch timeout); a tool round needs this much before the reserve.
export const PLACES_TIMEOUT_MS = 10_000;
const FINAL_CALL_RESERVE_MS = 25_000;
const MAX_LAYOVER_CANDIDATES = 15;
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

  // The quota is spent before Google is called (cost cap); every later failure gives it back (D9).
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

    // Gemini picks the towns that matter to tourists; any failure keeps the Google order.
    let picked = 0;
    const pickList = cityPickList({
      origin: airportCities[0]!,
      radiusKm: request.scope.kind === 'nearby' ? request.scope.radiusKm : 0,
      airportCities,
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
        console.warn('city_pick_failed');
      }
    }

    const cities = nearbyCities.length > 0 ? planCandidateCities({ ...cityInput, nearbyCities }) : airportCities;
    const googleCityById = new Map(nearbyCities.map((c) => [c.id, c]));

    const { people, refs } = planPeople({ interests: trip.ownerInterests }, trip.members);
    const interests = [...new Set(people.flatMap((p) => p.interests))];

    // One search per (city, group). Trimmed to the Places cap: the destination keeps every group, the other cities
    // lose the last groups first (group by group across cities, so every city gets food before any gets museums).
    const layovers = planLayovers(trip.segments, ports.airports);
    const groups = planSearchGroups(interests, dates.length);
    const typeLists = groups.length > 0 ? groups.map((g) => g.types) : [[]];
    const [home, ...others] = cities;
    const searches = [
      ...typeLists.map((types) => ({ city: home!, types })),
      ...typeLists.flatMap((types) => others.map((city) => ({ city, types }))),
    ].slice(0, MAX_PLACES_CALLS_PER_PLAN - citySearchCalls - layovers.length);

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
          return parseNearbySearch(raw).slice(0, MAX_LAYOVER_CANDIDATES);
        } catch {
          console.warn('layover_search_failed');
          return [];
        }
      }),
    );

    const candidates: PlanDataInput['candidates'][number][] = [];
    const placesById = new Map<string, Place>();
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
              }),
              PLAN_NEARBY_FIELD_MASK,
            ),
          ),
        ),
      );
      // Round-robin over the lists up to the candidate cap; the first list keeps a place that several return.
      const cap = Math.min(MAX_PLAN_CANDIDATES, dates.length * 4);
      const next = lists.map(() => 0);
      for (let progress = true; progress && candidates.length < cap; ) {
        progress = false;
        lists.forEach((places, i) => {
          while (next[i]! < places.length && candidates.length < cap) {
            const place = places[next[i]!++]!;
            if (placesById.has(place.placeId)) continue;
            placesById.set(place.placeId, place);
            candidates.push({
              placeId: place.placeId,
              cityId: searches[i]!.city.cityId,
              name: place.name,
              category: placeCategory(place.types),
              types: place.types,
            });
            progress = true;
            break;
          }
        });
      }
    } catch {
      return failRefunded(502, 'upstream_failed', 'places_failed');
    }
    if (candidates.length === 0) return failRefunded(422, 'no_places', 'no_candidates');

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
    for (const c of candidates) placesByCity[c.cityId]!.add(c.placeId);
    layovers.forEach(({ layoverId }, i) => {
      placesByCity[layoverId] = new Set(layoverPlaces[i]!.map((p) => p.placeId));
    });
    // Where search_places may look: the trip cities, plus the layovers with their wider radius.
    const searchAreas = [
      ...cities.map(({ cityId, latitude, longitude }) => ({ cityId, latitude, longitude, radiusMeters: SEARCH_RADIUS_METERS })),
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
          .filter(({ place }) => distanceKm(area, place.location) * 1000 <= area.radiusMeters)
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

    const now = () => ports.now?.() ?? Date.now();
    const deadline = now() + TOOL_LOOP_BUDGET_MS;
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
    const systemInstruction = buildSystemInstruction(request.locale, { hasLayovers: layovers.length > 0 });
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

    let text = '';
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
          text = textOf(content);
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

    let generated;
    try {
      generated = parseGeneratedPlan(JSON.parse(text));
    } catch {
      return failRefunded(502, 'upstream_failed', 'plan_invalid');
    }
    if (!generated) return failRefunded(502, 'upstream_failed', 'plan_invalid');

    const validated = validateGeneratedPlan({
      plan: generated,
      placesByCity,
      cities,
      dates,
      refs,
      layovers,
      placeNames: [...placesById.values()].map((p) => p.name),
    });
    if (!validated.ok) return failRefunded(502, 'upstream_failed', 'plan_invalid');
    if (citySearchOk) {
      // Counts only: diagnoses why nearby plans stay in the destination city.
      console.info('city_search_result', {
        returned: googleCityCount,
        picked,
        candidates: cities.filter((c) => c.kind === 'place').length,
        used: new Set(validated.days.flatMap((d) => ('cityPlaceId' in d && d.cityPlaceId ? [d.cityPlaceId] : []))).size,
      });
    }

    const matched = <T extends { placeId: string }>(item: T) =>
      withPlanMatch(item, placesById.get(item.placeId)?.types ?? [], people);
    const plan: TripPlan = {
      tripId: request.tripId,
      days: validated.days.map((d) => ({
        ...d,
        items: d.items.map(matched),
        ...(d.layovers && { layovers: d.layovers.map((l) => ({ ...l, items: l.items.map(matched) })) }),
      })),
      model: ports.model,
      createdAt: new Date().toISOString(),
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

    try {
      await ports.savePlan(plan); // D15: overwrites the trip's previous plan
    } catch {
      return failRefunded(502, 'upstream_failed', 'save_failed');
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
