// The real ports of the plan change handler. Auth, trip and plan loading, Pro, quota and Places search come from
// replan-day's ports; the Supabase client, `fetch` and the secrets are injected. Never log keys, tokens or prompts.
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { GeneratedReplanSchema } from '../../../src/schemas/day-replan.ts';
import { GooglePlaceDetailsSchema } from '../../../src/schemas/place.ts';
import { GeneratedKeepSchema, PlanChangeRequestSchema, type PlanChangeRequest } from '../../../src/schemas/plan-adjust.ts';
import { generateJsonWithGemini } from '../generate-trip-plan/ports.ts';
import { createReplanPorts, quotaPorts, REVENUECAT_TIMEOUT_MS, type ReplanPortsConfig } from '../replan-day/ports.ts';
import type { AdjustPorts, PromptInput } from './handler.ts';

const QUOTA_KIND = 'plan_adjust';
// The app waits 60 s, as for replan-day. Worst case: RevenueCat (5 s) + 2 x Place Details (3 s: the place, then the
// day's town) + 2 x Nearby Search (6 s) + Gemini (30 s) = 53 s, under 55 s, so the refund and the error reach the app.
export const PLAN_ADJUST_TIMEOUTS_MS = {
  revenueCat: REVENUECAT_TIMEOUT_MS,
  placeDetails: 3_000,
  nearbySearch: 6_000,
  gemini: 30_000,
};

const jsonSchema = (schema: z.ZodType) => {
  const { $schema: _marker, ...json } = z.toJSONSchema(schema);
  return json;
};

const COLUMNS = 'id,trip_id,requested_by,target,reason,replacement,replaced_place_ids,status,created_at';
const LocationSchema = GooglePlaceDetailsSchema.pick({ location: true });
const RowsSchema = z.array(z.unknown());

// The schema checks the content; this only maps the column names.
function parseRequest(data: unknown): PlanChangeRequest {
  const row = z.record(z.string(), z.unknown()).parse(data);
  return PlanChangeRequestSchema.parse({
    id: row.id,
    tripId: row.trip_id,
    requestedBy: row.requested_by,
    target: row.target,
    reason: row.reason,
    replacement: row.replacement,
    replacedPlaceIds: row.replaced_place_ids,
    status: row.status,
    createdAt: new Date(z.string().parse(row.created_at)).toISOString(),
  });
}

export function createAdjustPorts(config: ReplanPortsConfig): AdjustPorts {
  const { admin, fetch, env } = config;
  const { airports, authenticate, loadTrip, loadPlan, isPro, nearbySearch } = createReplanPorts({
    ...config,
    nearbyTimeoutMs: PLAN_ADJUST_TIMEOUTS_MS.nearbySearch,
  });
  const gemini = (schema: z.ZodType) => {
    const options = {
      fetch,
      apiKey: env.geminiApiKey,
      model: env.geminiModel,
      jsonSchema: jsonSchema(schema),
      timeoutMs: PLAN_ADJUST_TIMEOUTS_MS.gemini,
    };
    return (input: PromptInput) => generateJsonWithGemini(options, input);
  };
  const requests = () => admin.from('plan_change_requests');

  return {
    airports,
    authenticate,
    loadTrip,
    loadPlan,
    isPro,
    nearbySearch,
    ...quotaPorts(admin, QUOTA_KIND),
    generateReplacement: gemini(GeneratedReplanSchema),
    generateKeep: gemini(GeneratedKeepSchema),
    // The rule of private.is_trip_viewer: any member row of the trip linked to the user.
    async isViewer(tripId, userId) {
      const { data, error } = await admin.from('trip_members').select('id').eq('trip_id', tripId).eq('user_id', userId).limit(1);
      if (error) throw error;
      return RowsSchema.parse(data).length > 0;
    },
    async remainingQuota(userId, limit) {
      const { data, error } = await admin
        .from('ai_usage')
        .select('count')
        .eq('user_id', userId)
        .eq('kind', QUOTA_KIND)
        // The same UTC day as consume_ai_quota.
        .eq('day', new Date().toISOString().slice(0, 10))
        .maybeSingle();
      if (error) throw error;
      const used = z.object({ count: z.int().nonnegative() }).nullable().parse(data)?.count ?? 0;
      return Math.max(0, limit - used);
    },
    async placeLocation(placeId) {
      // Location only: the cheapest Place Details field mask.
      const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
        headers: { 'X-Goog-Api-Key': env.placesApiKey, 'X-Goog-FieldMask': 'location' },
        signal: AbortSignal.timeout(PLAN_ADJUST_TIMEOUTS_MS.placeDetails),
      });
      if (res.status === 404) return null; // a placeId Google has dropped
      if (!res.ok) throw new Error(`Place Details failed: ${res.status}`);
      return LocationSchema.parse(await res.json()).location ?? null;
    },
    async listRequests(tripId, statuses) {
      const { data, error } = await requests().select(COLUMNS).eq('trip_id', tripId).in('status', [...statuses]);
      if (error) throw error;
      return RowsSchema.parse(data).map(parseRequest);
    },
    async loadRequest(requestId, tripId) {
      const { data, error } = await requests().select(COLUMNS).eq('id', requestId).eq('trip_id', tripId).maybeSingle();
      if (error) throw error;
      return data ? parseRequest(data) : null;
    },
    async saveDraft(request) {
      const row = {
        id: request.id,
        trip_id: request.tripId,
        requested_by: request.requestedBy,
        target: request.target,
        reason: request.reason,
        replacement: request.replacement,
        replaced_place_ids: request.replacedPlaceIds,
        status: request.status,
        created_at: request.createdAt,
      };
      // One draft per trip and user (a partial unique index, which upsert cannot name): overwrite it, else insert.
      const overwrite = async () => {
        const { data, error } = await requests()
          .update(row)
          .eq('trip_id', request.tripId)
          .eq('requested_by', request.requestedBy)
          .eq('status', 'draft')
          .select('id');
        if (error) throw error;
        return RowsSchema.parse(data).length > 0;
      };
      if (await overwrite()) return 'ok';
      const { error } = await requests().insert(row);
      if (!error) return 'ok';
      if (error.code === '23503') return 'gone';
      if (error.code !== '23505') throw error;
      // A parallel call inserted first; its draft may be sent by now.
      return (await overwrite()) ? 'ok' : 'conflict';
    },
    async setStatus(requestId, from, to) {
      const { data, error } = await requests().update({ status: to }).eq('id', requestId).eq('status', from).select('id');
      if (error?.code === '23505') return 'duplicate';
      if (error) throw error;
      return RowsSchema.parse(data).length > 0 ? 'ok' : 'conflict';
    },
    async friendMemberIds(tripId) {
      const { data, error } = await admin.from('trip_members').select('id,user_id').eq('trip_id', tripId);
      if (error) throw error;
      const members = z.array(z.object({ id: z.string(), user_id: z.string().nullable() })).parse(data);
      return Object.fromEntries(members.flatMap((m) => (m.user_id ? [[m.user_id, m.id] as const] : [])));
    },
    async addPlaceProposal({ id, tripId, requestedBy, target }, settledIds, limit) {
      const { data, error } = await admin.rpc('add_place_proposal', {
        p_id: id,
        p_trip_id: tripId,
        p_user_id: requestedBy,
        p_place_id: target.kind === 'place' ? target.placeId : null,
        p_settled: settledIds,
        p_limit: limit,
      });
      if (error) throw error;
      return z.enum(['ok', 'duplicate', 'limit_reached']).parse(data);
    },
    async acceptPlace(tripId, requestId, settledIds, limit) {
      const { data, error } = await admin.rpc('accept_place_proposal', {
        p_trip_id: tripId,
        p_request_id: requestId,
        p_settled: settledIds,
        p_limit: limit,
      });
      if (error) throw error;
      return z.enum(['accepted', 'not_pending', 'limit_reached']).parse(data);
    },
    async acceptChange(tripId, requestId, days, expectedVersion, nextCreatedAt) {
      const { data, error } = await admin.rpc('accept_plan_change', {
        p_trip_id: tripId,
        p_request_id: requestId,
        p_days: days,
        p_expected_version: expectedVersion,
        p_next_created_at: nextCreatedAt,
      });
      if (error) throw error;
      return z.enum(['accepted', 'not_pending', 'plan_changed']).parse(data);
    },
  };
}
