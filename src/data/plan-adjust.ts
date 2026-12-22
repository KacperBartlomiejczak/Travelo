import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';

import {
  AdjustPlanAcceptResponseSchema,
  AdjustPlanAcceptSchema,
  AdjustPlanProposeResponseSchema,
  AdjustPlanProposeSchema,
  AdjustPlanRejectResponseSchema,
  AdjustPlanRejectSchema,
  AdjustPlanSendResponseSchema,
  AdjustPlanSendSchema,
  PlanChangeRequestSchema,
  type AdjustPlanAccept,
  type AdjustPlanAcceptResponse,
  type AdjustPlanPropose,
  type AdjustPlanProposeResponse,
  type AdjustPlanReject,
  type AdjustPlanRejectResponse,
  type AdjustPlanSend,
  type AdjustPlanSendResponse,
  type PlanChangeRequest,
} from '@/schemas';

import type { Database } from './database.types';
import { invoke, TripPlanCallError, type TripPlanErrorKind } from './trip-plan';

/**
 * `expired`: the target changed in the plan meanwhile. `already_pending`: the same target already waits for the organizer
 * (or a place was accepted and not yet added). `already_in_plan`: the plan already has that place.
 */
export type PlanAdjustErrorKind = TripPlanErrorKind | 'expired' | 'already_pending' | 'already_in_plan';

export class PlanAdjustCallError extends Error {
  constructor(
    readonly kind: PlanAdjustErrorKind,
    message: string,
  ) {
    super(message);
  }
}

const conflict = (status: number, code: string | null, message: string) =>
  status === 409 && (code === 'expired' || code === 'already_pending' || code === 'already_in_plan') ? new PlanAdjustCallError(code, message) : null;

async function call<T>(supabase: SupabaseClient<Database>, request: z.ZodType<object>, response: z.ZodType<T>, input: object): Promise<T> {
  const body = request.safeParse(input);
  if (!body.success) throw new PlanAdjustCallError('failed', body.error.message);
  let data: unknown;
  try {
    data = await invoke(supabase, 'adjust-plan', body.data, conflict);
  } catch (error) {
    if (error instanceof TripPlanCallError) throw new PlanAdjustCallError(error.kind, error.message);
    throw error;
  }
  const answer = response.safeParse(data);
  if (!answer.success) throw new PlanAdjustCallError('failed', answer.error.message);
  return answer.data;
}

/**
 * A new draft for the target (the organizer needs Pro; may cost one daily proposal). A Discover place (friends only) is
 * free and waits for the organizer at once. The plan is untouched.
 */
export const proposePlanChange = (supabase: SupabaseClient<Database>, input: AdjustPlanPropose): Promise<AdjustPlanProposeResponse> =>
  call(supabase, AdjustPlanProposeSchema, AdjustPlanProposeResponseSchema, input);
/** A friend sends the draft to the organizer. */
export const sendPlanChange = (supabase: SupabaseClient<Database>, input: AdjustPlanSend): Promise<AdjustPlanSendResponse> =>
  call(supabase, AdjustPlanSendSchema, AdjustPlanSendResponseSchema, input);
/** The organizer puts the change into the plan and gets the whole updated plan; a Discover place only gets on the list (no plan). */
export const acceptPlanChange = (supabase: SupabaseClient<Database>, input: AdjustPlanAccept): Promise<AdjustPlanAcceptResponse> =>
  call(supabase, AdjustPlanAcceptSchema, AdjustPlanAcceptResponseSchema, input);
export const rejectPlanChange = (supabase: SupabaseClient<Database>, input: AdjustPlanReject): Promise<AdjustPlanRejectResponse> =>
  call(supabase, AdjustPlanRejectSchema, AdjustPlanRejectResponseSchema, input);

/** The proposals of a trip the user may see (RLS), newest first, without unsent drafts. A row that cannot be read is skipped. */
export async function fetchPlanChangeRequests(supabase: SupabaseClient<Database>, tripId: string, signal?: AbortSignal): Promise<PlanChangeRequest[]> {
  const query = supabase
    .from('plan_change_requests')
    .select('id, trip_id, requested_by, target, reason, replacement, replaced_place_ids, status, created_at')
    .eq('trip_id', tripId)
    .neq('status', 'draft')
    .order('created_at', { ascending: false });
  if (signal) query.abortSignal(signal).retry(false);
  const { data, error, status } = await query;
  if (error) throw new PlanAdjustCallError(status === 0 ? 'offline' : 'failed', error.message);
  return (data ?? []).flatMap((row) => {
    const request = PlanChangeRequestSchema.safeParse({
      id: row.id,
      tripId: row.trip_id,
      requestedBy: row.requested_by,
      target: row.target,
      reason: row.reason,
      replacement: row.replacement,
      replacedPlaceIds: row.replaced_place_ids,
      status: row.status,
      createdAt: row.created_at,
    });
    return request.success ? [request.data] : [];
  });
}
