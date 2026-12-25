// The real ports of the day replan handler. Auth, trip loading and Places come from generate-trip-plan's ports;
// the Supabase client, `fetch` and the secrets are injected. Never log keys, tokens, prompts or request bodies.
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Airport } from '../../../src/schemas/airport.ts';
import { GeneratedReplanSchema } from '../../../src/schemas/day-replan.ts';
import { PLAN_NEARBY_FIELD_MASK } from '../../../src/lib/place-types.ts';
import { PlanSlotSchema, StoredPlanItemSchema, TripPlanSchema } from '../../../src/schemas/trip-plan.ts';
import { createPorts as createPlanPorts, generateJsonWithGemini } from '../generate-trip-plan/ports.ts';
import type { ReplanPorts } from './handler.ts';

const QUOTA_KIND = 'day_replan';
export const REVENUECAT_TIMEOUT_MS = 5_000;
// The app waits 60 s (REPLAN_DAY_TIMEOUT_MS): RevenueCat (5 s) + Places (10 s) + Gemini (40 s) = 55 s stay under it.
export const REPLAN_GEMINI_TIMEOUT_MS = 40_000;
const PRO_ENTITLEMENT = 'travelo_pro';
// How long a RevenueCat answer is reused. "No" is short, so someone who has just bought Pro does not wait.
const PRO_TTL_MS = 60_000;
const NOT_PRO_TTL_MS = 10_000;

export interface ReplanPortsConfig {
  admin: SupabaseClient;
  fetch: typeof fetch;
  env: { placesApiKey: string; geminiApiKey: string; geminiModel: string; revenueCatSecretKey: string };
  airports: readonly Airport[];
  nearbyTimeoutMs?: number;
}

/** The daily AI quota of one kind, in ai_usage. Shared with adjust-plan. */
export function quotaPorts(admin: SupabaseClient, kind: string): Pick<ReplanPorts, 'consumeQuota' | 'refundQuota'> {
  return {
    async consumeQuota(userId, limit) {
      const { data, error } = await admin.rpc('consume_ai_quota', { p_user_id: userId, p_limit: limit, p_kind: kind });
      if (error) throw error;
      return z.number().int().nonnegative().nullable().parse(data);
    },
    async refundQuota(userId) {
      const { error } = await admin.rpc('refund_ai_quota', { p_user_id: userId, p_kind: kind });
      if (error) throw error;
    },
  };
}

const { $schema: _marker, ...replanJsonSchema } = z.toJSONSchema(GeneratedReplanSchema);

const PlanRowSchema = z.object({ days: TripPlanSchema.shape.days, model: z.string(), created_at: z.string() });
const DraftRowSchema = z.object({ id: z.string(), date: z.string(), from_slot: PlanSlotSchema, items: z.array(StoredPlanItemSchema) });
// Only the fields we read; RevenueCat sends many more.
const SubscriberSchema = z.object({
  subscriber: z.object({
    entitlements: z.record(z.string(), z.object({ expires_date: z.string().nullable().optional() })),
  }),
});

export interface IsProConfig {
  fetch: typeof fetch;
  revenueCatSecretKey: string;
}

/** The RevenueCat Pro check with a short per-instance cache. Used by createIsTripPro. */
export function createIsPro({ fetch, revenueCatSecretKey }: IsProConfig): (userId: string) => Promise<boolean> {
  // shortcut: one entry per user for as long as the function instance lives; evict if instances ever live for days.
  const proCache = new Map<string, { pro: boolean; until: number }>();
  const readPro = async (userId: string): Promise<{ pro: boolean; expires?: string | null }> => {
    const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
      headers: { Authorization: `Bearer ${revenueCatSecretKey}` },
      signal: AbortSignal.timeout(REVENUECAT_TIMEOUT_MS),
    });
    if (res.status === 404) return { pro: false }; // unknown subscriber: never bought anything
    if (!res.ok) throw new Error(`RevenueCat failed: ${res.status}`);
    const entitlement = SubscriberSchema.parse(await res.json()).subscriber.entitlements[PRO_ENTITLEMENT];
    if (!entitlement) return { pro: false };
    return { pro: !entitlement.expires_date || Date.parse(entitlement.expires_date) > Date.now(), expires: entitlement.expires_date };
  };

  return async (userId) => {
    const hit = proCache.get(userId);
    if (hit && Date.now() < hit.until) return hit.pro;
    const { pro, expires } = await readPro(userId); // a failure throws and is never cached
    const until = Date.now() + (pro ? PRO_TTL_MS : NOT_PRO_TTL_MS);
    proCache.set(userId, { pro, until: pro && expires ? Math.min(until, Date.parse(expires)) : until });
    return pro;
  };
}

/** Whether this trip was unlocked with a one-trip purchase. Shared with unlock-trip. */
export async function isTripUnlocked(admin: SupabaseClient, tripId: string): Promise<boolean> {
  const { data, error } = await admin.from('trip_unlocks').select('trip_id').eq('trip_id', tripId).maybeSingle();
  if (error) throw error;
  return data !== null;
}

/** PRO for a trip: the trip is unlocked, or the organizer subscribes. Shared with search-towns. */
export function createIsTripPro({ admin, ...config }: IsProConfig & { admin: SupabaseClient }): (ownerId: string, tripId: string) => Promise<boolean> {
  const isPro = createIsPro(config);
  // The database first and uncached: a paid trip works through a RevenueCat outage, and an unlock counts at once
  // even while "not PRO" is cached.
  return async (ownerId, tripId) => (await isTripUnlocked(admin, tripId)) || isPro(ownerId);
}

export function createReplanPorts({ admin, fetch, env, airports, nearbyTimeoutMs }: ReplanPortsConfig): ReplanPorts {
  const { authenticate, loadTrip, nearbySearch } = createPlanPorts({ admin, fetch, env, airports, nearbyTimeoutMs });
  const isPro = createIsTripPro({ admin, fetch, revenueCatSecretKey: env.revenueCatSecretKey });

  return {
    airports,
    authenticate,
    loadTrip,
    // Neither a replan nor a plan change shows photos or ratings, so both use the cheaper fields.
    nearbySearch: (body) => nearbySearch(body, PLAN_NEARBY_FIELD_MASK),
    async loadPlan(tripId) {
      const { data, error } = await admin
        .from('trip_plans')
        .select('days,model,created_at')
        .eq('trip_id', tripId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const row = PlanRowSchema.parse(data);
      return {
        plan: TripPlanSchema.parse({
          tripId,
          days: row.days,
          model: row.model,
          createdAt: new Date(row.created_at).toISOString(),
        }),
        version: row.created_at,
      };
    },
    isPro,
    ...quotaPorts(admin, QUOTA_KIND),
    generateWithGemini: (input) =>
      generateJsonWithGemini(
        {
          fetch,
          apiKey: env.geminiApiKey,
          model: env.geminiModel,
          jsonSchema: replanJsonSchema,
          timeoutMs: REPLAN_GEMINI_TIMEOUT_MS,
        },
        input,
      ),
    async saveDraft({ tripId, userId, date, fromSlot, items }) {
      const { data, error } = await admin
        .from('trip_plan_drafts')
        .upsert(
          {
            id: crypto.randomUUID(),
            trip_id: tripId,
            user_id: userId,
            date,
            from_slot: fromSlot,
            items,
            created_at: new Date().toISOString(),
          },
          { onConflict: 'trip_id,user_id' },
        )
        .select('id')
        .single();
      if (error?.code === '23503') return null; // the trip or the account was deleted
      if (error) throw error;
      return z.object({ id: z.uuid() }).parse(data).id;
    },
    async loadDraft(draftId, tripId, userId) {
      const { data, error } = await admin
        .from('trip_plan_drafts')
        .select('id,date,from_slot,items')
        .eq('id', draftId)
        .eq('trip_id', tripId)
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const row = DraftRowSchema.parse(data);
      return { id: row.id, date: row.date, fromSlot: row.from_slot, items: row.items };
    },
    async savePlanDays(tripId, days, expectedVersion, nextCreatedAt) {
      const { data, error } = await admin
        .from('trip_plans')
        .update({ days, created_at: nextCreatedAt })
        .eq('trip_id', tripId)
        .eq('created_at', expectedVersion)
        .select('trip_id')
        .maybeSingle();
      if (error) throw error;
      return data !== null;
    },
    async deleteDraft(draftId) {
      const { error } = await admin.from('trip_plan_drafts').delete().eq('id', draftId);
      if (error) throw error;
    },
  };
}
