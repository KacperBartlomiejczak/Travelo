import type { SupabaseClient } from '@supabase/supabase-js';

import { UnlockTripRequestSchema, UnlockTripResponseSchema, type UnlockTripResponse } from '@/schemas';

import type { Database } from './database.types';
import { invoke, TripPlanCallError } from './trip-plan';

/** Whether the trip was unlocked with a one-time PRO purchase. */
export async function fetchTripUnlocked(supabase: SupabaseClient<Database>, tripId: string, signal?: AbortSignal): Promise<boolean> {
  const query = supabase.from('trip_unlocks').select('trip_id').eq('trip_id', tripId);
  if (signal) query.abortSignal(signal).retry(false);
  const { data, error, status } = await query.maybeSingle();
  if (error) throw new TripPlanCallError(status === 0 ? 'offline' : 'failed', error.message);
  return data !== null;
}

/** Asks `unlock-trip` to unlock the trip with the user's oldest unused PRO purchase. */
export async function unlockTrip(supabase: SupabaseClient<Database>, tripId: string): Promise<UnlockTripResponse['status']> {
  const body = UnlockTripRequestSchema.safeParse({ tripId });
  if (!body.success) throw new TripPlanCallError('failed', body.error.message);
  const response = UnlockTripResponseSchema.safeParse(await invoke(supabase, 'unlock-trip', body.data));
  if (!response.success) throw new TripPlanCallError('failed', response.error.message);
  return response.data.status;
}
