// The real ports of the trip unlock handler. No Deno globals: the Supabase client, `fetch` and the secrets are injected.
// Never log the secret, the token, the user id or a transaction id.
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { TRIP_PRO_PRODUCT_ID } from '../../../src/schemas/trip-unlock.ts';
import { REVENUECAT_TIMEOUT_MS } from '../replan-day/ports.ts';
import type { SaveUnlockResult, UnlockTripPorts } from './handler.ts';

const TripRowSchema = z.object({ owner_id: z.string() });
// Only the trip_pro entries are validated, so another product's shape cannot break the unlock.
const SubscriberSchema = z.object({ subscriber: z.object({ non_subscriptions: z.record(z.string(), z.unknown()) }) });
const PurchasesSchema = z.array(z.object({ id: z.string().min(1), is_sandbox: z.boolean(), purchase_date: z.string() }));

export interface PortsConfig {
  admin: SupabaseClient;
  fetch: typeof fetch;
  env: { revenueCatSecretKey: string; allowSandbox: boolean };
}

export function createPorts({ admin, fetch, env }: PortsConfig): UnlockTripPorts {
  return {
    allowSandbox: env.allowSandbox,
    async authenticate(jwt) {
      const { data, error } = await admin.auth.getUser(jwt);
      if (data.user) return { kind: 'user', id: data.user.id };
      // Only a rejected token is invalid; rate limits, 5xx and network errors are failures.
      if (error?.status === 401 || error?.status === 403) return { kind: 'invalid' };
      throw error ?? new Error('getUser returned no user');
    },
    async tripOwner(tripId) {
      const { data, error } = await admin.from('trips').select('owner_id').eq('id', tripId).maybeSingle();
      if (error) throw error;
      return data ? TripRowSchema.parse(data).owner_id : null;
    },
    async isUnlocked(tripId) {
      const { data, error } = await admin.from('trip_unlocks').select('trip_id').eq('trip_id', tripId).maybeSingle();
      if (error) throw error;
      return data !== null;
    },
    // Not cached: a purchase made a second ago must be seen.
    async listPurchases(userId) {
      const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
        headers: { Authorization: `Bearer ${env.revenueCatSecretKey}` },
        signal: AbortSignal.timeout(REVENUECAT_TIMEOUT_MS),
      });
      if (res.status === 404) return [];
      if (!res.ok) throw new Error(`RevenueCat subscriber failed: ${res.status}`);
      const products = SubscriberSchema.parse(await res.json()).subscriber.non_subscriptions;
      const entries = PurchasesSchema.parse(products[TRIP_PRO_PRODUCT_ID] ?? []);
      return entries.map((e) => ({ id: e.id, isSandbox: e.is_sandbox, purchasedAt: e.purchase_date }));
    },
    async saveUnlock({ transactionId, tripId, userId, isSandbox }): Promise<SaveUnlockResult> {
      const { error } = await admin
        .from('trip_unlocks')
        .insert({ transaction_id: transactionId, trip_id: tripId, user_id: userId, is_sandbox: isSandbox });
      if (!error) return 'saved';
      // Constraint names are asserted in supabase/tests/trip_unlocks.sql.
      if (error.code === '23505' && error.message.includes('"trip_unlocks_pkey"')) return 'transaction_used';
      if (error.code === '23505' && error.message.includes('"trip_unlocks_trip_id_key"')) return 'trip_unlocked';
      if (error.code === '23503') return 'trip_gone';
      throw error;
    },
  };
}
