// Day replan (day-replan plan, step 4). Same shape as generate-trip-plan: no Deno globals, everything outside goes
// through `ReplanPorts`, so Jest tests it with fakes. Logs carry event names only: never prompts, names or ids.
import { placeCategory } from '../../../src/lib/plan-categories.ts';
import { withPlanMatch } from '../../../src/lib/plan-match.ts';
import { planPeople } from '../../../src/lib/plan-people.ts';
import { buildNearbySearchBody, parseNearbySearch } from '../../../src/lib/place-types.ts';
import { mergeReplannedDay } from '../../../src/lib/replan-merge.ts';
import { buildReplanData, buildReplanSystemInstruction } from '../../../src/lib/replan-prompt.ts';
import { validateGeneratedReplan } from '../../../src/lib/replan-validate.ts';
import type { Airport } from '../../../src/schemas/airport.ts';
import {
  GeneratedReplanSchema,
  REPLANS_PER_DAY,
  ReplanDayApplyResponseSchema,
  ReplanDayProposeResponseSchema,
  ReplanDayRequestSchema,
} from '../../../src/schemas/day-replan.ts';
import type { ReplanDayApply, ReplanDayPropose, ReplanDayProposeResponse } from '../../../src/schemas/day-replan.ts';
import { PlanSlotSchema } from '../../../src/schemas/trip-plan.ts';
import type {
  PlaceDetails,
  PlanSlot,
  StoredPlanDay,
  StoredPlanItem,
  TripPlan,
  TripPlanError,
} from '../../../src/schemas/trip-plan.ts';
import type { AuthResult, PlanTrip } from '../generate-trip-plan/handler.ts';

export interface ReplanDraft {
  id: string;
  date: string;
  fromSlot: PlanSlot;
  items: StoredPlanItem[];
}

export interface LoadedPlan {
  plan: TripPlan;
  version: string;
}

/** Every port throws on an unexpected failure. */
export interface ReplanPorts {
  airports: readonly Airport[];
  authenticate(jwt: string): Promise<AuthResult>;
  loadTrip(tripId: string): Promise<PlanTrip | null>;
  loadPlan(tripId: string): Promise<LoadedPlan | null>;
  /** The organizer's `travelo_pro` subscription is active, or this trip is unlocked (trip_unlocks). */
  isPro(ownerId: string, tripId: string): Promise<boolean>;
  /** Remaining replans today, or null when the limit was already reached. */
  consumeQuota(userId: string, limit: number): Promise<number | null>;
  refundQuota(userId: string): Promise<void>;
  nearbySearch(body: unknown): Promise<unknown>;
  generateWithGemini(input: { systemInstruction: string; data: string }): Promise<string>;
  /** Upsert per (trip, user); returns the draft id, or null when the trip or the account was deleted meanwhile. */
  saveDraft(draft: Omit<ReplanDraft, 'id'> & { tripId: string; userId: string }): Promise<string | null>;
  /** Null unless the draft belongs to this trip and user. */
  loadDraft(draftId: string, tripId: string, userId: string): Promise<ReplanDraft | null>;
  savePlanDays(tripId: string, days: StoredPlanDay[], expectedVersion: string, nextCreatedAt: string): Promise<boolean>;
  deleteDraft(draftId: string): Promise<void>;
}

export interface ReplanDayHttpRequest {
  method: string;
  authorization: string | null;
  body: unknown;
}

export interface HandlerResponse {
  status: number;
  body: ReplanDayProposeResponse | TripPlan | TripPlanError;
}

const fail = (status: number, error: TripPlanError['error']): HandlerResponse => ({ status, body: { error } });

export async function handleReplanDay(
  { method, authorization, body }: ReplanDayHttpRequest,
  ports: ReplanPorts,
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

  const input = ReplanDayRequestSchema.safeParse(body);
  if (!input.success) return fail(400, 'invalid_input');
  const request = input.data;

  let trip: PlanTrip | null;
  try {
    trip = await ports.loadTrip(request.tripId);
  } catch {
    return fail(500, 'upstream_failed');
  }
  // A missing trip and someone else's trip look the same; linked members cannot replan.
  if (!trip || trip.ownerId !== userId) return fail(403, 'forbidden');

  return request.action === 'apply'
    ? apply(request, userId, ports)
    : propose(request, trip, userId, ports);
}

async function apply(request: ReplanDayApply, userId: string, ports: ReplanPorts): Promise<HandlerResponse> {
  try {
    const draft = await ports.loadDraft(request.draftId, request.tripId, userId);
    const loaded = draft && (await ports.loadPlan(request.tripId));
    if (!draft || !loaded || !loaded.plan.days.some((d) => d.date === draft.date)) return fail(404, 'not_found');
    const days = mergeReplannedDay(loaded.plan.days, draft.date, draft.fromSlot, draft.items);
    const nextCreatedAt = new Date().toISOString();
    const response = ReplanDayApplyResponseSchema.parse({ ...loaded.plan, days, createdAt: nextCreatedAt });
    const saved = await ports.savePlanDays(request.tripId, days, loaded.version, nextCreatedAt);
    if (!saved) return fail(404, 'not_found');
    await ports.deleteDraft(draft.id);
    return { status: 200, body: response };
  } catch {
    console.error('apply_failed');
    return fail(500, 'upstream_failed');
  }
}

async function propose(
  request: ReplanDayPropose,
  trip: PlanTrip,
  userId: string,
  ports: ReplanPorts,
): Promise<HandlerResponse> {
  let loaded: LoadedPlan | null;
  try {
    loaded = await ports.loadPlan(request.tripId);
  } catch {
    return fail(500, 'upstream_failed');
  }
  const plan = loaded?.plan ?? null;
  const day = plan?.days.find((d) => d.date === request.date);
  if (!plan || !day) return fail(404, 'not_found');
  const city = ports.airports.find((a) => a.iata === day.cityIata);
  if (!city) return fail(500, 'upstream_failed');

  // Pro is checked before the quota: a RevenueCat outage must not spend a replan (D7).
  let pro: boolean;
  try {
    pro = await ports.isPro(userId, request.tripId);
  } catch {
    console.error('pro_check_failed');
    return fail(503, 'upstream_failed');
  }
  if (!pro) return fail(403, 'pro_required');

  let remainingToday: number | null;
  try {
    remainingToday = await ports.consumeQuota(userId, REPLANS_PER_DAY);
  } catch {
    return fail(500, 'upstream_failed');
  }
  if (remainingToday === null) return fail(429, 'limit_reached');

  const failRefunded = async (status: number, error: TripPlanError['error'], event: string) => {
    console.error(event);
    try {
      await ports.refundQuota(userId);
    } catch {
      console.error('refund_failed');
    }
    return fail(status, error);
  };

  const generate = async (): Promise<HandlerResponse> => {
    const slots = PlanSlotSchema.options.slice(PlanSlotSchema.options.indexOf(request.fromSlot));
    const keptItems = day.items.filter((i) => !slots.includes(i.slot));
    const usedPlaceIds = new Set(
      plan.days.flatMap((d) => [...d.items, ...(d.layovers ?? []).flatMap((l) => l.items)].map((i) => i.placeId)),
    );
    const keptIds = new Set(keptItems.map((i) => i.placeId));
    const { people, refs } = planPeople({ interests: trip.ownerInterests }, trip.members);
    const interests = [...new Set(people.flatMap((p) => p.interests))];

    let places;
    try {
      places = parseNearbySearch(
        await ports.nearbySearch(
          buildNearbySearchBody({
            latitude: city.latitude,
            longitude: city.longitude,
            interests,
            locale: request.locale,
          }),
        ),
      ).filter((p) => !usedPlaceIds.has(p.placeId));
    } catch {
      return failRefunded(502, 'upstream_failed', 'places_failed');
    }
    // Google answered, so the attempt counts (D23); only outages give it back.
    if (places.length === 0) {
      console.error('no_candidates');
      return fail(422, 'no_places');
    }

    let text: string;
    try {
      text = await ports.generateWithGemini({
        systemInstruction: buildReplanSystemInstruction(request.locale),
        data: buildReplanData({
          date: request.date,
          reasons: request.reasons,
          otherText: request.otherText,
          slots,
          keptItems,
          excludedPlaceIds: [...usedPlaceIds].filter((id) => !keptIds.has(id)),
          people,
          candidates: places.map((p) => ({
            placeId: p.placeId,
            name: p.name,
            category: placeCategory(p.types),
            types: p.types,
          })),
        }),
      });
    } catch {
      return failRefunded(502, 'upstream_failed', 'gemini_failed');
    }

    let generated;
    try {
      generated = GeneratedReplanSchema.safeParse(JSON.parse(text));
    } catch {
      return failRefunded(502, 'upstream_failed', 'replan_invalid');
    }
    if (!generated.success) return failRefunded(502, 'upstream_failed', 'replan_invalid');
    const validated = validateGeneratedReplan(generated.data, {
      candidatePlaceIds: new Set(places.map((p) => p.placeId)),
      slots,
      excludedPlaceIds: usedPlaceIds,
      refs,
      placeNames: places.map((p) => p.name),
    });
    if (!validated.ok) return failRefunded(502, 'upstream_failed', 'replan_invalid');
    const items = validated.items.map((item) =>
      withPlanMatch(item, places.find((p) => p.placeId === item.placeId)?.types ?? [], people),
    );

    // websiteUri is not requested here (Pro SKU); the app loads links through place-details.
    const details: PlaceDetails[] = items.flatMap((item) => {
      const place = places.find((p) => p.placeId === item.placeId);
      return place
        ? [{ placeId: place.placeId, name: place.name, address: place.address ?? null, googleMapsUri: place.googleMapsUri, websiteUri: null, location: place.location }]
        : [];
    });

    let draftId: string | null;
    try {
      draftId = await ports.saveDraft({
        tripId: request.tripId,
        userId,
        date: request.date,
        fromSlot: request.fromSlot,
        items,
      });
    } catch {
      return failRefunded(502, 'upstream_failed', 'save_failed');
    }
    // Deleted while we worked: it counts, or deleting would buy free calls.
    if (draftId === null) {
      console.error('save_gone');
      return fail(502, 'upstream_failed');
    }
    const response = ReplanDayProposeResponseSchema.safeParse({ draftId, items, places: details, remainingToday });
    if (!response.success) return failRefunded(502, 'upstream_failed', 'response_invalid');
    return { status: 200, body: response.data };
  };

  // Any unexpected throw after the quota was spent still gives it back.
  try {
    return await generate();
  } catch {
    return failRefunded(500, 'upstream_failed', 'unexpected_failed');
  }
}
