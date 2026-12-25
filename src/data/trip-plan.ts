import { FunctionsFetchError, FunctionsHttpError, type SupabaseClient } from '@supabase/supabase-js';

import {
  AdjustPlanErrorSchema,
  GenerateTripPlanRequestSchema,
  GenerateTripPlanResponseSchema,
  PlaceDetailsRequestSchema,
  PlaceDetailsResponseSchema,
  ReplanDayApplyResponseSchema,
  ReplanDayApplySchema,
  ReplanDayProposeResponseSchema,
  ReplanDayProposeSchema,
  TripPlanSchema,
  type GenerateTripPlanRequest,
  type GenerateTripPlanResponse,
  type PlaceDetailsRequest,
  type PlaceDetails,
  type ReplanDayApply,
  type ReplanDayPropose,
  type ReplanDayProposeResponse,
  type TripPlan,
} from '@/schemas';

import type { Database } from './database.types';

/** What the screen switches on; `failed` also covers an invalid answer. */
export type TripPlanErrorKind = 'offline' | 'limit_reached' | 'no_places' | 'trip_too_long' | 'forbidden' | 'pro_required' | 'not_found' | 'unauthorized' | 'failed';

export class TripPlanCallError extends Error {
  constructor(
    readonly kind: TripPlanErrorKind,
    message: string,
  ) {
    super(message);
  }
}

/** The client stopped waiting for generation; the server may still save the plan. */
export class TripPlanTimeoutError extends TripPlanCallError {
  constructor(message: string) {
    super('failed', message);
  }
}

/**
 * A required place is unknown, too far from the trip or does not fit (`generate-trip-plan` only). `failed` to every
 * screen that does not ask for this class.
 */
export class TripPlanPlaceUnavailableError extends TripPlanCallError {
  constructor(message: string) {
    super('failed', message);
  }
}

/** A picked town is unknown, not a town or too far from the trip (`generate-trip-plan` only); `failed` elsewhere. */
export class TripPlanTownUnavailableError extends TripPlanCallError {
  constructor(message: string) {
    super('failed', message);
  }
}

const PLACE_DETAILS_CHUNK = 40;

/** The error code the Edge Function put in its body, or null when there is none or it is unreadable. */
async function serverCode(response: Response): Promise<string | null> {
  try {
    // The adjust-plan codes are a superset of the trip-plan ones.
    const body = AdjustPlanErrorSchema.safeParse(await response.json());
    return body.success ? body.data.error : null;
  } catch {
    return null;
  }
}

/** Calls an Edge Function and throws `TripPlanCallError`; `ownError` answers first for codes only one function has. */
export async function invoke(
  supabase: SupabaseClient<Database>,
  name: string,
  body: object,
  ownError?: (status: number, code: string | null, message: string) => Error | null,
): Promise<unknown> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return data;
  // `FunctionsFetchError` wraps the original fetch error: an AbortError is the withTimeout limit (server reachable but slow), not offline.
  if (error instanceof FunctionsFetchError) {
    const aborted = (error.context as { name?: string } | null)?.name === 'AbortError';
    if (aborted && name === 'generate-trip-plan') throw new TripPlanTimeoutError(error.message);
    throw new TripPlanCallError(aborted ? 'failed' : 'offline', error.message);
  }
  if (error instanceof FunctionsHttpError) {
    const code = await serverCode(error.context);
    const status = error.context.status;
    const own = ownError?.(status, code, error.message);
    if (own) throw own;
    if (status === 429 && code === 'limit_reached') throw new TripPlanCallError('limit_reached', error.message);
    if (status === 422 && code === 'no_places') throw new TripPlanCallError('no_places', error.message);
    if (status === 422 && code === 'trip_too_long') throw new TripPlanCallError('trip_too_long', error.message);
    if (status === 422 && code === 'place_unavailable') throw new TripPlanPlaceUnavailableError(error.message);
    if (status === 422 && code === 'town_unavailable') throw new TripPlanTownUnavailableError(error.message);
    if (status === 403 && code === 'pro_required') throw new TripPlanCallError('pro_required', error.message);
    if (status === 404) throw new TripPlanCallError('not_found', error.message);
    if (status === 403 && code === 'forbidden') throw new TripPlanCallError('forbidden', error.message);
    if (status === 401 || code === 'unauthorized') throw new TripPlanCallError('unauthorized', error.message);
  }
  throw new TripPlanCallError('failed', error.message);
}

/** Asks the `generate-trip-plan` Edge Function (waits up to 120 s, see `GENERATE_TRIP_PLAN_TIMEOUT_MS`). Costs one daily request. */
export async function generateTripPlan(supabase: SupabaseClient<Database>, request: GenerateTripPlanRequest): Promise<GenerateTripPlanResponse> {
  const body = GenerateTripPlanRequestSchema.safeParse(request);
  if (!body.success) throw new TripPlanCallError('failed', body.error.message);
  const response = GenerateTripPlanResponseSchema.safeParse(await invoke(supabase, 'generate-trip-plan', body.data));
  if (!response.success) throw new TripPlanCallError('failed', response.error.message);
  return response.data;
}

/** Asks `replan-day` for a new rest of the day (Pro only, costs one daily replan); nothing is saved to the plan yet. */
export async function proposeDayReplan(supabase: SupabaseClient<Database>, input: ReplanDayPropose): Promise<ReplanDayProposeResponse> {
  const body = ReplanDayProposeSchema.safeParse(input);
  if (!body.success) throw new TripPlanCallError('failed', body.error.message);
  const response = ReplanDayProposeResponseSchema.safeParse(await invoke(supabase, 'replan-day', body.data));
  if (!response.success) throw new TripPlanCallError('failed', response.error.message);
  return response.data;
}

/** Swaps the proposed draft into the saved plan and returns the whole updated plan. */
export async function applyDayReplan(supabase: SupabaseClient<Database>, input: ReplanDayApply): Promise<TripPlan> {
  const body = ReplanDayApplySchema.safeParse(input);
  if (!body.success) throw new TripPlanCallError('failed', body.error.message);
  const response = ReplanDayApplyResponseSchema.safeParse(await invoke(supabase, 'replan-day', body.data));
  if (!response.success) throw new TripPlanCallError('failed', response.error.message);
  return response.data;
}

/** The saved plan of a trip, or null when none was generated yet. */
export async function fetchTripPlan(supabase: SupabaseClient<Database>, tripId: string, signal?: AbortSignal): Promise<TripPlan | null> {
  const query = supabase.from('trip_plans').select('trip_id, days, model, created_at, settings').eq('trip_id', tripId);
  if (signal) query.abortSignal(signal).retry(false);
  const { data, error, status } = await query.maybeSingle();
  if (error) throw new TripPlanCallError(status === 0 ? 'offline' : 'failed', error.message);
  if (!data) return null;
  const plan = TripPlanSchema.safeParse({
    tripId: data.trip_id,
    days: data.days,
    model: data.model,
    createdAt: data.created_at,
    settings: data.settings,
  });
  if (!plan.success) throw new TripPlanCallError('failed', plan.error.message);
  return plan.data;
}

/** Names and Maps links for stored place ids. Kept in memory only (Google ToS): no caching or persistence here. */
export async function fetchPlaceDetails(supabase: SupabaseClient<Database>, placeIds: string[], locale: PlaceDetailsRequest['locale']): Promise<Record<string, PlaceDetails>> {
  const unique = [...new Set(placeIds)];
  const result: Record<string, PlaceDetails> = {};
  for (let i = 0; i < unique.length; i += PLACE_DETAILS_CHUNK) {
    const body = PlaceDetailsRequestSchema.safeParse({ placeIds: unique.slice(i, i + PLACE_DETAILS_CHUNK), locale });
    if (!body.success) throw new TripPlanCallError('failed', body.error.message);
    const response = PlaceDetailsResponseSchema.safeParse(await invoke(supabase, 'place-details', body.data));
    if (!response.success) throw new TripPlanCallError('failed', response.error.message);
    for (const place of response.data.places) result[place.placeId] = place;
  }
  return result;
}
