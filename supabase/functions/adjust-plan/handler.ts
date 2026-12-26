// Plan changes (plan-offline plan, step 7; D4-D8, D12). Same shape as replan-day: no Deno globals, everything outside
// goes through `AdjustPorts`, so Jest tests it with fakes. Logs carry event names only: never prompts, names or ids.
import { buildAdjustData, buildAdjustSystemInstruction, buildKeepData, buildKeepSystemInstruction } from '../../../src/lib/adjust-prompt.ts';
import {
  isTargetUnchanged,
  keptItems,
  mergeChange,
  planPlaceIds,
  scopeItems,
  turnedDownPlaceIds,
  type ScopeTarget,
} from '../../../src/lib/adjust-scope.ts';
import { placeCategory } from '../../../src/lib/plan-categories.ts';
import { withPlanMatch } from '../../../src/lib/plan-match.ts';
import { planPeople } from '../../../src/lib/plan-people.ts';
import { waitingPlaces } from '../../../src/lib/plan-waiting-places.ts';
import { buildNearbySearchBody, parseNearbySearch } from '../../../src/lib/place-types.ts';
import { validateGeneratedReplan } from '../../../src/lib/replan-validate.ts';
import { GeneratedReplanSchema } from '../../../src/schemas/day-replan.ts';
import {
  AdjustPlanAcceptResponseSchema,
  AdjustPlanProposeResponseSchema,
  AdjustPlanRejectResponseSchema,
  AdjustPlanRequestSchema,
  AdjustPlanSendResponseSchema,
  GeneratedKeepSchema,
  PLAN_ADJUSTS_PER_DAY,
  PlanChangeRequestSchema,
} from '../../../src/schemas/plan-adjust.ts';
import type {
  AdjustPlanAccept,
  AdjustPlanAcceptResponse,
  AdjustPlanError,
  AdjustPlanPropose,
  AdjustPlanProposeResponse,
  AdjustPlanRejectResponse,
  AdjustPlanSendResponse,
  PlanAdjustReason,
  PlanChangeRequest,
  PlanChangeStatus,
} from '../../../src/schemas/plan-adjust.ts';
import type { PlaceLocation, Place } from '../../../src/schemas/place.ts';
import { MAX_REQUIRED_PLACES, PlanSlotSchema } from '../../../src/schemas/trip-plan.ts';
import type { PlaceDetails, StoredPlanDay, StoredPlanItem } from '../../../src/schemas/trip-plan.ts';
import type { AuthResult, PlanTrip } from '../generate-trip-plan/handler.ts';
import type { LoadedPlan, ReplanPorts } from '../replan-day/handler.ts';

const NEAR_RADIUS_METERS = 5000;
// Below this many usable places nearby, search once more with the normal radius.
const MIN_NEARBY_CANDIDATES = 5;
const ACCEPT_ATTEMPTS = 3;
const MAX_DAY_ITEMS = 6;

export interface PromptInput {
  systemInstruction: string;
  data: string;
}

/** Every port throws on an unexpected failure. */
export interface AdjustPorts
  extends Pick<ReplanPorts, 'airports' | 'authenticate' | 'loadTrip' | 'loadPlan' | 'isPro' | 'nearbySearch' | 'consumeQuota' | 'refundQuota'> {
  /** A friend with an account linked to the trip (the rule of private.is_trip_viewer). */
  isViewer(tripId: string, userId: string): Promise<boolean>;
  /** Today's remaining count, without consuming. */
  remainingQuota(userId: string, limit: number): Promise<number>;
  /** Place Details, location only; null when Google has no such place or no location. */
  placeLocation(placeId: string): Promise<PlaceLocation | null>;
  generateReplacement(input: PromptInput): Promise<string>;
  generateKeep(input: PromptInput): Promise<string>;
  listRequests(tripId: string, statuses: readonly PlanChangeStatus[]): Promise<PlanChangeRequest[]>;
  loadRequest(requestId: string, tripId: string): Promise<PlanChangeRequest | null>;
  /**
   * Replaces the user's draft of this trip in one write. `gone`: the trip or the account was deleted. `conflict`: another
   * call took the draft meanwhile. Throws only when the database fails.
   */
  saveDraft(request: PlanChangeRequest): Promise<'ok' | 'conflict' | 'gone'>;
  /** Conditional on the current status; `duplicate` when the target already has a pending request. */
  setStatus(requestId: string, from: PlanChangeStatus, to: PlanChangeStatus): Promise<'ok' | 'conflict' | 'duplicate'>;
  /** Member id per linked user of the trip. */
  friendMemberIds(tripId: string): Promise<Record<string, string>>;
  /**
   * Inserts a pending place request, atomically: `duplicate` when the place already waits (pending, or accepted and not
   * among `settledIds`), `limit_reached` when the friend already has `limit` pending places in the trip.
   */
  addPlaceProposal(request: PlanChangeRequest, settledIds: string[], limit: number): Promise<'ok' | 'duplicate' | 'limit_reached'>;
  /** Accepts a pending place request unless `limit` accepted places (not among `settledIds`) already wait. */
  acceptPlace(tripId: string, requestId: string, settledIds: string[], limit: number): Promise<'accepted' | 'not_pending' | 'limit_reached'>;
  acceptChange(
    tripId: string,
    requestId: string,
    days: StoredPlanDay[],
    expectedVersion: string,
    nextCreatedAt: string,
  ): Promise<'accepted' | 'not_pending' | 'plan_changed'>;
}

export interface AdjustPlanHttpRequest {
  method: string;
  authorization: string | null;
  body: unknown;
}

export interface HandlerResponse {
  status: number;
  body:
    | AdjustPlanProposeResponse
    | AdjustPlanSendResponse
    | AdjustPlanRejectResponse
    | AdjustPlanAcceptResponse
    | AdjustPlanError;
}

type ScopedRequest = PlanChangeRequest & { target: ScopeTarget };
type ScopedPropose = AdjustPlanPropose & { target: ScopeTarget; reason: PlanAdjustReason };
// Everything but a Discover place: those never touch the plan here.
const isScoped = (request: PlanChangeRequest): request is ScopedRequest => request.target.kind !== 'place';

const isEmptyPlan = (days: readonly StoredPlanDay[]) => days.every((d) => d.items.length === 0);
const fail = (status: number, error: AdjustPlanError['error']): HandlerResponse => ({ status, body: { error } });
const notFound = () => fail(404, 'not_found');
const expired = () => fail(409, 'expired');
const alreadyInPlan = () => fail(409, 'already_in_plan');
// The characters of a Google place id, as the Details port checks them: it goes into a URL.
const PLACE_ID = /^[A-Za-z0-9_-]+$/;

export async function handleAdjustPlan(
  { method, authorization, body }: AdjustPlanHttpRequest,
  ports: AdjustPorts,
): Promise<HandlerResponse> {
  if (method !== 'POST') return fail(405, 'invalid_input');
  const jwt = /^Bearer (\S+)$/.exec(authorization ?? '')?.[1];
  if (!jwt) return fail(401, 'unauthorized');
  try {
    const auth: AuthResult = await ports.authenticate(jwt);
    if (auth.kind === 'invalid') return fail(401, 'unauthorized');
    const userId = auth.id;

    const input = AdjustPlanRequestSchema.safeParse(body);
    if (!input.success) return fail(400, 'invalid_input');
    const request = input.data;
    if (request.action === 'propose' && request.target.kind === 'place' && !PLACE_ID.test(request.target.placeId)) {
      return fail(400, 'invalid_input');
    }

    const trip = await ports.loadTrip(request.tripId);
    // A missing trip and someone else's trip look the same.
    const isOwner = trip?.ownerId === userId;
    if (!trip || (!isOwner && !(await ports.isViewer(request.tripId, userId)))) return fail(403, 'forbidden');

    switch (request.action) {
      case 'propose':
        if (request.target.kind === 'place') {
          // The organizer adds places in the app; only friends propose them.
          return isOwner ? fail(400, 'invalid_input') : await proposePlace(request.tripId, request.target.placeId, trip, userId, ports);
        }
        // The target is not a place, so the schema guarantees a reason.
        return await propose(request as ScopedPropose, trip, userId, ports);
      case 'send':
        return isOwner ? fail(403, 'forbidden') : await send(request.tripId, request.requestId, userId, ports);
      case 'accept':
        return isOwner ? await accept(request, trip, userId, ports) : fail(403, 'forbidden');
      case 'reject':
        return isOwner ? await reject(request.tripId, request.requestId, ports) : fail(403, 'forbidden');
    }
  } catch {
    console.error('request_failed');
    return fail(500, 'upstream_failed');
  }
}

/** PRO of the organizer or of this trip, never the caller's; null when the answer is PRO. */
async function proFailure(ownerId: string, tripId: string, ports: AdjustPorts): Promise<HandlerResponse | null> {
  try {
    return (await ports.isPro(ownerId, tripId)) ? null : fail(403, 'pro_required');
  } catch {
    console.error('pro_check_failed');
    return fail(503, 'upstream_failed');
  }
}

// Pending requests are judged against the plan read after listing them: one made for a newer plan must not expire.
const latestDays = async (tripId: string, known: StoredPlanDay[], ports: AdjustPorts): Promise<StoredPlanDay[]> =>
  (await ports.loadPlan(tripId))?.plan.days ?? known;

/**
 * True when a request still waits for this target. One whose scope no longer matches the plan is expired instead, so
 * it cannot block a new one.
 */
async function isAlreadyPending(tripId: string, target: ScopeTarget, days: StoredPlanDay[], ports: AdjustPorts): Promise<boolean> {
  // Zod writes the keys in schema order, so equal targets give equal strings.
  const key = JSON.stringify(target);
  const same = (await ports.listRequests(tripId, ['pending'])).filter(isScoped).filter((r) => JSON.stringify(r.target) === key);
  if (same.length === 0) return false;
  const now = await latestDays(tripId, days, ports);
  let waiting = false;
  for (const other of same) {
    if (isTargetUnchanged(now, other)) waiting = true;
    else await ports.setStatus(other.id, 'pending', 'expired');
  }
  return waiting;
}

async function send(tripId: string, requestId: string, userId: string, ports: AdjustPorts): Promise<HandlerResponse> {
  const request = await ports.loadRequest(requestId, tripId);
  if (!request || !isScoped(request) || request.status !== 'draft' || request.requestedBy !== userId) return notFound();
  const loaded = await ports.loadPlan(tripId);
  if (!loaded || !isTargetUnchanged(loaded.plan.days, request)) {
    await ports.setStatus(requestId, 'draft', 'expired');
    return expired();
  }
  const response = AdjustPlanSendResponseSchema.parse({ request: { ...request, status: 'pending' } });
  let result = await ports.setStatus(requestId, 'draft', 'pending');
  // The one in the way may be stale: expire it and try once more.
  if (result === 'duplicate' && !(await isAlreadyPending(tripId, request.target, loaded.plan.days, ports))) {
    result = await ports.setStatus(requestId, 'draft', 'pending');
  }
  if (result === 'duplicate') return fail(409, 'already_pending');
  return result === 'ok' ? { status: 200, body: response } : notFound();
}

/** The accepted place requests of the trip that wait no longer: in the plan already, or turned down since. */
async function settledPlaceIds(tripId: string, days: StoredPlanDay[], ports: AdjustPorts): Promise<string[]> {
  const requests = await ports.listRequests(tripId, ['accepted']);
  const waiting = new Set(waitingPlaces(requests, days).map((w) => w.requestId));
  return requests.filter((r) => !isScoped(r) && !waiting.has(r.id)).map((r) => r.id);
}

// No AI, no Google and no quota: the place waits for the organizer at once (D15: also without a plan).
async function proposePlace(tripId: string, placeId: string, trip: PlanTrip, userId: string, ports: AdjustPorts): Promise<HandlerResponse> {
  const noPro = await proFailure(trip.ownerId, tripId, ports);
  if (noPro) return noPro;
  const days = (await ports.loadPlan(tripId))?.plan.days ?? [];
  if (planPlaceIds(days).includes(placeId)) return alreadyInPlan();
  const response = AdjustPlanProposeResponseSchema.parse({
    request: {
      id: crypto.randomUUID(),
      tripId,
      requestedBy: userId,
      target: { kind: 'place', placeId },
      reason: null,
      replacement: [],
      replacedPlaceIds: [],
      status: 'pending',
      createdAt: new Date().toISOString(),
    },
    places: [],
    remainingToday: await ports.remainingQuota(userId, PLAN_ADJUSTS_PER_DAY),
  });
  const result = await ports.addPlaceProposal(response.request, await settledPlaceIds(tripId, days, ports), MAX_REQUIRED_PLACES);
  if (result === 'duplicate') return fail(409, 'already_pending');
  return result === 'ok' ? { status: 200, body: response } : fail(429, 'limit_reached');
}

// The plan is not changed: the organizer recalculates it later (D14).
async function acceptPlace(request: PlanChangeRequest, placeId: string, ports: AdjustPorts): Promise<HandlerResponse> {
  const { tripId, id } = request;
  const days = (await ports.loadPlan(tripId))?.plan.days ?? [];
  if (planPlaceIds(days).includes(placeId)) {
    await ports.setStatus(id, 'pending', 'expired');
    return alreadyInPlan();
  }
  const response = AdjustPlanAcceptResponseSchema.parse({ request: { ...request, status: 'accepted' } });
  const result = await ports.acceptPlace(tripId, id, await settledPlaceIds(tripId, days, ports), MAX_REQUIRED_PLACES);
  if (result === 'limit_reached') return fail(429, 'limit_reached');
  return result === 'accepted' ? { status: 200, body: response } : notFound();
}

// A change the plan has moved on from expires instead: the friend must not read that the organizer refused, and its
// places are not barred later.
async function reject(tripId: string, requestId: string, ports: AdjustPorts): Promise<HandlerResponse> {
  const request = await ports.loadRequest(requestId, tripId);
  // An accepted place can still be taken off the list, until it is in the plan.
  const open = request?.status === 'pending' || (request?.status === 'accepted' && request.target.kind === 'place');
  if (!request || !open) return notFound();
  const loaded = await ports.loadPlan(tripId);
  let stale: boolean;
  if (isScoped(request)) {
    stale = !loaded || !isTargetUnchanged(loaded.plan.days, request);
  } else {
    stale = request.target.kind === 'place' && planPlaceIds(loaded?.plan.days ?? []).includes(request.target.placeId);
    if (stale && request.status === 'accepted') return alreadyInPlan();
  }
  const status = stale ? 'expired' : 'rejected';
  const response = AdjustPlanRejectResponseSchema.parse({ request: { ...request, status } });
  return (await ports.setStatus(requestId, request.status, status)) === 'ok' ? { status: 200, body: response } : notFound();
}

async function accept(
  { tripId, requestId }: AdjustPlanAccept,
  trip: PlanTrip,
  userId: string,
  ports: AdjustPorts,
): Promise<HandlerResponse> {
  const request = await ports.loadRequest(requestId, tripId);
  // The owner's own draft needs no approval (D6).
  const waiting = request?.status === 'pending' || (request?.status === 'draft' && request.requestedBy === userId);
  if (!request || !waiting) return notFound();
  const noPro = await proFailure(trip.ownerId, tripId, ports);
  if (noPro) return noPro;
  // A place request is never a draft, so it is pending here.
  if (request.target.kind === 'place') return acceptPlace(request, request.target.placeId, ports);
  if (!isScoped(request)) return notFound();

  for (let attempt = 0; attempt < ACCEPT_ATTEMPTS; attempt++) {
    const loaded = await ports.loadPlan(tripId);
    if (!loaded || !isTargetUnchanged(loaded.plan.days, request)) {
      await ports.setStatus(requestId, request.status, 'expired');
      return expired();
    }
    const days = mergeChange(loaded.plan.days, request.target, request.replacement);
    // A plan with nothing in it is not a plan: the change can never be accepted.
    if (isEmptyPlan(days)) {
      await ports.setStatus(requestId, request.status, 'expired');
      return expired();
    }
    const nextCreatedAt = new Date().toISOString();
    const response = AdjustPlanAcceptResponseSchema.parse({
      request: { ...request, status: 'accepted' },
      plan: { ...loaded.plan, days, createdAt: nextCreatedAt },
    });
    const result = await ports.acceptChange(tripId, requestId, days, loaded.version, nextCreatedAt);
    if (result === 'not_pending') return notFound();
    if (result === 'accepted') {
      await expireStale(tripId, days, ports);
      return { status: 200, body: response };
    }
  }
  console.error('plan_kept_changing');
  return fail(500, 'upstream_failed');
}

// Best effort: the accept already happened.
async function expireStale(tripId: string, days: StoredPlanDay[], ports: AdjustPorts): Promise<void> {
  try {
    const pending = (await ports.listRequests(tripId, ['pending'])).filter(isScoped);
    if (pending.length === 0) return;
    const now = await latestDays(tripId, days, ports);
    for (const other of pending) {
      if (!isTargetUnchanged(now, other)) await ports.setStatus(other.id, 'pending', 'expired');
    }
  } catch {
    console.error('expire_failed');
  }
}

async function propose(
  { tripId, target, reason, locale }: ScopedPropose,
  trip: PlanTrip,
  userId: string,
  ports: AdjustPorts,
): Promise<HandlerResponse> {
  const loaded: LoadedPlan | null = await ports.loadPlan(tripId);
  const days = loaded?.plan.days ?? [];
  const day = days.find((d) => d.date === target.date);
  const scope = scopeItems(days, target);
  if (!day || scope.length === 0) return notFound();

  const noPro = await proFailure(trip.ownerId, tripId, ports);
  if (noPro) return noPro;

  if (userId !== trip.ownerId && (await isAlreadyPending(tripId, target, days, ports))) return fail(409, 'already_pending');

  const draftOf = (replacement: StoredPlanItem[]) =>
    PlanChangeRequestSchema.parse({
      id: crypto.randomUUID(),
      tripId,
      requestedBy: userId,
      target,
      reason,
      replacement,
      replacedPlaceIds: scope.map((i) => i.placeId),
      status: 'draft',
      createdAt: new Date().toISOString(),
    });
  const save = async (replacement: StoredPlanItem[], places: PlaceDetails[], remainingToday: number): Promise<HandlerResponse> => {
    const response = AdjustPlanProposeResponseSchema.parse({ request: draftOf(replacement), places, remainingToday });
    const saved = await ports.saveDraft(response.request);
    if (saved === 'ok') return { status: 200, body: response };
    // Not an outage, so no refund: deleting the trip mid-run must not buy the paid calls back.
    console.error(`save_${saved}`);
    return fail(502, 'upstream_failed');
  };

  const thinning = reason === 'too_packed';
  // Thinning a single place out means removing it: nothing to ask the model about.
  if (thinning && (target.kind === 'item' || scope.length === 1)) {
    // Accept would refuse it: a plan with nothing in it is not a plan.
    if (isEmptyPlan(mergeChange(days, target, []))) return fail(422, 'no_places');
    return save([], [], await ports.remainingQuota(userId, PLAN_ADJUSTS_PER_DAY));
  }

  const remaining = await ports.consumeQuota(userId, PLAN_ADJUSTS_PER_DAY);
  if (remaining === null) return fail(429, 'limit_reached');

  const failRefunded = async (status: number, error: AdjustPlanError['error'], event: string) => {
    console.error(event);
    try {
      await ports.refundQuota(userId);
    } catch {
      console.error('refund_failed');
    }
    return fail(status, error);
  };
  // Google answered and nothing fits: the attempt counts (D23).
  const failCounted = (event: string) => {
    console.error(event);
    return fail(422, 'no_places');
  };
  const invalidAnswer = () => failRefunded(502, 'upstream_failed', 'answer_invalid');
  const saveRefunded = async (replacement: StoredPlanItem[], places: PlaceDetails[]) => {
    try {
      return await save(replacement, places, remaining);
    } catch {
      return failRefunded(502, 'upstream_failed', 'save_failed');
    }
  };

  const { people, refs } = planPeople({ interests: trip.ownerInterests }, trip.members);

  const thin = async (): Promise<HandlerResponse> => {
    const personIds = new Map(Object.entries(refs).map(([personId, ref]) => [ref, personId]));
    let text: string;
    try {
      text = await ports.generateKeep({
        systemInstruction: buildKeepSystemInstruction(),
        data: buildKeepData({
          count: { min: 1, max: scope.length - 1 },
          people,
          items: scope.map((i) => ({ ...i, forPeople: i.forPeople.flatMap((ref) => personIds.get(ref) ?? []) })),
        }),
      });
    } catch {
      return failRefunded(502, 'upstream_failed', 'gemini_failed');
    }
    const generated = GeneratedKeepSchema.safeParse(parseJson(text));
    const kept = generated.success ? keptItems(scope, generated.data.keep) : null;
    return kept ? saveRefunded(kept, []) : invalidAnswer();
  };

  const replace = async (): Promise<HandlerResponse> => {
    const turnedDown = turnedDownPlaceIds(await ports.listRequests(tripId, ['accepted', 'rejected']));
    const excluded = new Set([...planPlaceIds(days), ...turnedDown]);
    const interests = [...new Set(people.flatMap((p) => p.interests))];

    let places: Place[];
    try {
      // For "too far", search around what stays in the day; a whole day that is too far moves to the day's city.
      const tooFar = reason === 'too_far';
      const anchor = tooFar && target.kind === 'day' ? undefined : (tooFar && day.items.find((i) => !scope.includes(i))) || scope[0];
      let centre: PlaceLocation | null = anchor ? await ports.placeLocation(anchor.placeId) : null;
      if (!centre && day.cityPlaceId !== undefined) centre = await ports.placeLocation(day.cityPlaceId);
      else if (!centre) {
        const airport = ports.airports.find((a) => a.iata === day.cityIata);
        if (!airport) return failRefunded(500, 'upstream_failed', 'unknown_city');
        centre = { latitude: airport.latitude, longitude: airport.longitude };
      }
      if (!centre) return failCounted('no_centre');

      const { latitude, longitude } = centre;
      const search = async (radiusMeters?: number) =>
        parseNearbySearch(
          await ports.nearbySearch(buildNearbySearchBody({ latitude, longitude, interests, locale, radiusMeters })),
        ).filter((p) => !excluded.has(p.placeId));
      places = await search(NEAR_RADIUS_METERS);
      if (places.length < MIN_NEARBY_CANDIDATES) {
        const near = new Set(places.map((p) => p.placeId));
        places = [...places, ...(await search()).filter((p) => !near.has(p.placeId))];
      }
    } catch {
      return failRefunded(502, 'upstream_failed', 'places_failed');
    }
    if (places.length === 0) return failCounted('no_candidates');

    const slots = target.kind === 'day' ? PlanSlotSchema.options : [target.slot];
    const max = target.kind === 'item' ? 1 : target.kind === 'slot' ? scope.length : MAX_DAY_ITEMS;
    let text: string;
    try {
      text = await ports.generateReplacement({
        systemInstruction: buildAdjustSystemInstruction(locale),
        data: buildAdjustData({
          date: target.date,
          slots,
          count: { min: 1, max },
          reason,
          people,
          candidates: places.map((p) => ({ placeId: p.placeId, name: p.name, category: placeCategory(p.types), types: p.types })),
        }),
      });
    } catch {
      return failRefunded(502, 'upstream_failed', 'gemini_failed');
    }
    const generated = GeneratedReplanSchema.safeParse(parseJson(text));
    if (!generated.success || generated.data.items.length > max) return invalidAnswer();
    const validated = validateGeneratedReplan(generated.data, {
      candidatePlaceIds: new Set(places.map((p) => p.placeId)),
      slots,
      excludedPlaceIds: excluded,
      refs,
      placeNames: places.map((p) => p.name),
    });
    if (!validated.ok) return invalidAnswer();

    const chosen = validated.items.map((item) => ({ item, place: places.find((p) => p.placeId === item.placeId)! }));
    return saveRefunded(
      chosen.map(({ item, place }) => withPlanMatch(item, place.types, people)),
      // websiteUri is not requested here (Pro SKU); the app loads links through place-details.
      chosen.map(({ place: { placeId, name, address, googleMapsUri, location } }) => ({
        placeId,
        name,
        address: address ?? null,
        googleMapsUri,
        websiteUri: null,
        location,
      })),
    );
  };

  // Any unexpected throw after the quota was spent still gives it back.
  try {
    return await (thinning ? thin() : replace());
  } catch {
    return failRefunded(500, 'upstream_failed', 'unexpected_failed');
  }
}

/** Undefined for text that is not JSON; every schema rejects it. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
