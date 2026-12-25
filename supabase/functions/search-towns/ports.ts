// The real ports of the town search handler. No Deno globals: the Supabase client, `fetch`, airports and the secrets
// are injected. Never log keys, tokens or the typed query.
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { TOWN_SEARCH_FIELD_MASK } from '../../../src/lib/town-search.ts';
import type { Airport } from '../../../src/schemas/airport.ts';
import { createIsTripPro, quotaPorts } from '../replan-day/ports.ts';
import type { SearchTownsPorts } from './handler.ts';

const AUTOCOMPLETE_URL = 'https://places.googleapis.com/v1/places:autocomplete';
const AUTOCOMPLETE_TIMEOUT_MS = 5_000;
const TripRowSchema = z.object({ owner_id: z.string(), destination: z.string() });

export interface PortsConfig {
  admin: SupabaseClient;
  fetch: typeof fetch;
  airports: readonly Airport[];
  env: { placesApiKey: string; revenueCatSecretKey: string };
}

export function createPorts({ admin, fetch, airports, env }: PortsConfig): SearchTownsPorts {
  return {
    airports,
    async authenticate(jwt) {
      const { data, error } = await admin.auth.getUser(jwt);
      if (data.user) return { kind: 'user', id: data.user.id };
      // Only a rejected token is invalid; rate limits, 5xx and network errors are failures.
      if (error?.status === 401 || error?.status === 403) return { kind: 'invalid' };
      throw error ?? new Error('getUser returned no user');
    },
    async loadTrip(tripId) {
      const { data, error } = await admin.from('trips').select('owner_id,destination').eq('id', tripId).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const row = TripRowSchema.parse(data);
      return { ownerId: row.owner_id, destination: row.destination };
    },
    isPro: createIsTripPro({ admin, fetch, revenueCatSecretKey: env.revenueCatSecretKey }),
    consumeQuota: quotaPorts(admin, 'town_search').consumeQuota,
    async autocomplete(body) {
      const res = await fetch(AUTOCOMPLETE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': env.placesApiKey, 'X-Goog-FieldMask': TOWN_SEARCH_FIELD_MASK },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(AUTOCOMPLETE_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`Places autocomplete failed: ${res.status}`);
      return res.json();
    },
  };
}
