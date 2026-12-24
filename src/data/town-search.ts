import type { SupabaseClient } from '@supabase/supabase-js';

import { TownSearchRequestSchema, TownSearchResponseSchema, type TownSearchRequest, type TownSuggestion } from '@/schemas';

import type { Database } from './database.types';
import { invoke, TripPlanCallError } from './trip-plan';

/** Town suggestions from `search-towns` (Pro, costs one daily town search). Memory only (Google terms). */
export async function searchTowns(supabase: SupabaseClient<Database>, request: TownSearchRequest): Promise<TownSuggestion[]> {
  const body = TownSearchRequestSchema.safeParse(request);
  if (!body.success) throw new TripPlanCallError('failed', body.error.message);
  const response = TownSearchResponseSchema.safeParse(await invoke(supabase, 'search-towns', body.data));
  if (!response.success) throw new TripPlanCallError('failed', response.error.message);
  return response.data.towns;
}
