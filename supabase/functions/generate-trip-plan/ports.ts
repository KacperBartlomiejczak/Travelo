// The real ports of the trip plan handler. No Deno globals: the Supabase client, `fetch`, the secrets and the airport
// list are injected, so Jest tests it with fakes. Never log keys, tokens, prompts or request bodies.
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { CITY_FIELD_MASK, NEARBY_FIELD_MASK, TEXT_SEARCH_FIELD_MASK } from '../../../src/lib/place-types.ts';
import { parseTownDetails, TOWN_DETAILS_FIELD_MASK } from '../../../src/lib/town-search.ts';
import type { Airport } from '../../../src/schemas/airport.ts';
import { GeminiContentSchema } from '../../../src/schemas/gemini.ts';
import { InterestTagSchema } from '../../../src/schemas/interests.ts';
import { GooglePlaceDetailsSchema } from '../../../src/schemas/place.ts';
import { CityPickSchema, GeneratedPlanSchema } from '../../../src/schemas/trip-plan.ts';
import { PLACES_TIMEOUT_MS, type GeneratePlanPorts, type PlanTrip } from './handler.ts';

// Two Places stages in a row (city search, then the parallel Nearby Searches), 10 s each. Defined in the handler,
// which also budgets tool rounds with it.
export { PLACES_TIMEOUT_MS };
// The short Gemini call that picks the towns, between the two Places stages.
export const CITY_PICK_TIMEOUT_MS = 15_000;
// The app waits 120 s: 2 x Places (10 s) + city pick (15 s) + Gemini (80 s) = 115 s + DB stay under it, so the refund
// and the error reach the app. The plan's tool loop shares one 80 s deadline (handler TOOL_LOOP_BUDGET_MS); this is
// the default timeout of the single structured calls (replan-day).
export const GEMINI_TIMEOUT_MS = 80_000;
const QUOTA_KIND = 'trip_plan';

export interface PortsConfig {
  admin: SupabaseClient;
  fetch: typeof fetch;
  env: { placesApiKey: string; geminiApiKey: string; geminiModel: string };
  airports: readonly Airport[];
  /** adjust-plan has a tighter time budget. */
  nearbyTimeoutMs?: number;
}

const { $schema: _pickMarker, ...cityPickJsonSchema } = z.toJSONSchema(CityPickSchema);

// Pro SKU at most: what verifying a required place and showing it need.
const DETAILS_FIELD_MASK = 'id,displayName,types,location,formattedAddress,googleMapsUri';
const RequiredPlaceSchema = GooglePlaceDetailsSchema.extend({ types: z.array(z.string()).default([]) });

const interests = z.array(InterestTagSchema);
const TripRowSchema = z.object({
  owner_id: z.string(),
  destination: z.string(),
  start_date: z.string(),
  end_date: z.string(),
});
const MemberRowsSchema = z.array(z.object({ id: z.string(), role: z.string(), interests }));
const SegmentRowsSchema = z.array(
  z.object({
    direction: z.enum(['outbound', 'return', 'internal']),
    position: z.number(),
    from_iata: z.string(),
    to_iata: z.string(),
    depart_at: z.string(),
    depart_tz: z.string(),
    arrive_at: z.string(),
    arrive_tz: z.string(),
  }),
);
const ProfileRowSchema = z.object({ interests });
// A Google API error: an `API_KEY_*` reason in `details[]` names a cause on our side.
const PlacesErrorSchema = z.object({
  error: z.object({ details: z.array(z.object({ reason: z.string().optional() })).optional() }),
});
// Gemini HTTP envelopes: only the fields read here; content itself is parsed by GeminiContentSchema.
const GeminiEnvelopeSchema = z.object({ candidates: z.array(z.object({ content: z.unknown() })).optional() });
const GeminiErrorSchema = z.object({
  error: z.object({ status: z.string().optional(), message: z.string().optional() }).optional(),
});

/** One structured-output Gemini call; returns the model's JSON text. Shared with replan-day. */
export async function generateJsonWithGemini(
  {
    fetch,
    apiKey,
    model,
    jsonSchema,
    timeoutMs = GEMINI_TIMEOUT_MS,
  }: { fetch: typeof globalThis.fetch; apiKey: string; model: string; jsonSchema: unknown; timeoutMs?: number },
  { systemInstruction, data }: { systemInstruction: string; data: string },
): Promise<string> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: 'user', parts: [{ text: data }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: jsonSchema,
          thinkingConfig: { thinkingLevel: 'low' }, // Gemini 3 defaults to high, which timed out
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  if (!res.ok) {
    // Google's error body carries only code/status/message, no secrets.
    const detail = (await res.json().catch(() => ({}))) as { error?: { status?: string; message?: string } };
    const parts = ['Gemini failed:', res.status, detail.error?.status, detail.error?.message];
    throw new Error(parts.filter(Boolean).join(' '));
  }
  const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof text !== 'string') throw new Error('Gemini returned no text');
  return text;
}

export interface GenerateWithToolsInput {
  systemInstruction: string;
  contents: unknown[];
  tools: unknown[];
  toolConfig?: unknown;
  /** Per-request plan schema (planResponseJsonSchema): days[].cityId limited to the plan's cities. */
  responseJsonSchema: object;
  timeoutMs: number;
}

// The Pro check, the saved plan and the change requests are added in required-ports.ts.
export type CreatedPlanPorts = Omit<GeneratePlanPorts, 'nearbySearch' | 'isPro' | 'loadPlan' | 'listRequests' | 'friendMemberIds'> & {
  // Optional fieldMask keeps replan-day (1-arg call) compatible alongside generate-trip-plan (explicit mask).
  nearbySearch(body: unknown, fieldMask?: string): Promise<unknown>;
};

export function createPorts({ admin, fetch, env, airports, nearbyTimeoutMs = PLACES_TIMEOUT_MS }: PortsConfig): CreatedPlanPorts {
  // Place Details JSON, or null when Google has no such place. A body that is not JSON throws.
  const detailsJson = async (placeId: string, locale: string, fieldMask: string): Promise<unknown> => {
    // The id comes from the client and goes into a URL that carries the API key.
    if (!/^[A-Za-z0-9_-]+$/.test(placeId)) return null;
    const res = await fetch(`https://places.googleapis.com/v1/places/${placeId}?languageCode=${locale}`, {
      headers: { 'X-Goog-Api-Key': env.placesApiKey, 'X-Goog-FieldMask': fieldMask },
      signal: AbortSignal.timeout(PLACES_TIMEOUT_MS),
    });
    if (res.status === 404) return null; // Google knows no such place
    if (res.status === 400) {
      // So does a 400, unless our key is at fault: that, or a body that is not JSON, throws, so the run is refunded.
      const failure = PlacesErrorSchema.safeParse(await res.json());
      if (!failure.data?.error.details?.some((d) => d.reason?.startsWith('API_KEY_'))) return null;
    }
    if (!res.ok) throw new Error(`Place Details failed: ${res.status}`);
    return res.json();
  };
  return {
    model: env.geminiModel,
    airports,
    async authenticate(jwt) {
      const { data, error } = await admin.auth.getUser(jwt);
      if (data.user) return { kind: 'user', id: data.user.id };
      // Only a rejected token is invalid; rate limits, 5xx and network errors are failures.
      if (error?.status === 401 || error?.status === 403) return { kind: 'invalid' };
      throw error ?? new Error('getUser returned no user');
    },
    async loadTrip(tripId): Promise<PlanTrip | null> {
      const trip = await admin
        .from('trips')
        .select('owner_id,destination,start_date,end_date')
        .eq('id', tripId)
        .maybeSingle();
      if (trip.error) throw trip.error;
      if (!trip.data) return null;
      const row = TripRowSchema.parse(trip.data);
      const [members, segments, profile] = await Promise.all([
        admin.from('trip_members').select('id,role,interests').eq('trip_id', tripId),
        admin
          .from('flight_segments')
          .select('direction,position,from_iata,to_iata,depart_at,depart_tz,arrive_at,arrive_tz')
          .eq('trip_id', tripId),
        admin.from('profiles').select('interests').eq('id', row.owner_id).maybeSingle(),
      ]);
      for (const result of [members, segments, profile]) if (result.error) throw result.error;
      return {
        ownerId: row.owner_id,
        destination: row.destination,
        startDate: row.start_date,
        endDate: row.end_date,
        ownerInterests: ProfileRowSchema.parse(profile.data).interests,
        members: MemberRowsSchema.parse(members.data)
          .filter((m) => m.role !== 'owner')
          .map((m) => ({ id: m.id, interests: m.interests })),
        segments: SegmentRowsSchema.parse(segments.data).map((s) => ({
          direction: s.direction,
          order: s.position,
          fromIata: s.from_iata,
          toIata: s.to_iata,
          departAt: s.depart_at,
          departTz: s.depart_tz,
          arriveAt: s.arrive_at,
          arriveTz: s.arrive_tz,
        })),
      };
    },
    async consumeQuota(userId, limit) {
      const { data, error } = await admin.rpc('consume_ai_quota', {
        p_user_id: userId,
        p_limit: limit,
        p_kind: QUOTA_KIND,
      });
      if (error) throw error;
      return z.number().int().nonnegative().nullable().parse(data); // invalid result throws -> upstream failure
    },
    async refundQuota(userId) {
      const { error } = await admin.rpc('refund_ai_quota', { p_user_id: userId, p_kind: QUOTA_KIND });
      if (error) throw error;
    },
    async citySearch(body) {
      const res = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': env.placesApiKey,
          'X-Goog-FieldMask': CITY_FIELD_MASK,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(PLACES_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`City search failed: ${res.status}`);
      return res.json();
    },
    async nearbySearch(body, fieldMask = NEARBY_FIELD_MASK) {
      const res = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': env.placesApiKey,
          'X-Goog-FieldMask': fieldMask,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(nearbyTimeoutMs),
      });
      if (!res.ok) throw new Error(`Nearby Search failed: ${res.status}`);
      return res.json();
    },
    async placeDetails(placeId, locale) {
      const raw = await detailsJson(placeId, locale, DETAILS_FIELD_MASK);
      if (raw === null) return null;
      // An answer we cannot use is an unavailable place, which counts (D30).
      const answer = RequiredPlaceSchema.safeParse(raw);
      if (!answer.success) return null;
      const { displayName, types, location, formattedAddress, googleMapsUri } = answer.data;
      return location ? { name: displayName.text, types, location, address: formattedAddress, googleMapsUri } : null;
    },
    async townDetails(placeId, locale) {
      const raw = await detailsJson(placeId, locale, TOWN_DETAILS_FIELD_MASK);
      return raw === null ? null : parseTownDetails(placeId, raw);
    },
    async textSearch(body) {
      const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': env.placesApiKey,
          'X-Goog-FieldMask': TEXT_SEARCH_FIELD_MASK,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(PLACES_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`Text Search failed: ${res.status}`);
      return res.json();
    },
    async generateWithTools({ systemInstruction, contents, tools, toolConfig, responseJsonSchema, timeoutMs }) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${env.geminiModel}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.geminiApiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents,
            tools,
            ...(toolConfig === undefined ? {} : { toolConfig }),
            generationConfig: {
              responseMimeType: 'application/json',
              responseJsonSchema,
              thinkingConfig: { thinkingLevel: 'low' },
            },
          }),
          signal: AbortSignal.timeout(timeoutMs),
        },
      );
      if (!res.ok) {
        const detail = GeminiErrorSchema.safeParse(await res.json().catch(() => null));
        const error = detail.success ? detail.data.error : undefined;
        const parts = ['Gemini failed:', res.status, error?.status, error?.message];
        throw new Error(parts.filter(Boolean).join(' '));
      }
      const content = GeminiEnvelopeSchema.parse(await res.json()).candidates?.[0]?.content;
      if (content === undefined) throw new Error('Gemini returned no content');
      return GeminiContentSchema.parse(content);
    },
    pickCitiesWithGemini: (input) =>
      generateJsonWithGemini(
        {
          fetch,
          apiKey: env.geminiApiKey,
          model: env.geminiModel,
          jsonSchema: cityPickJsonSchema,
          timeoutMs: CITY_PICK_TIMEOUT_MS,
        },
        input,
      ),
    async savePlan(plan, expectedVersion) {
      const row = {
        trip_id: plan.tripId,
        days: plan.days,
        model: plan.model,
        created_at: plan.createdAt,
        ...(plan.settings !== undefined && { settings: plan.settings }),
      };
      if (expectedVersion === undefined || expectedVersion === null) {
        const plans = admin.from('trip_plans');
        const { error } = await (expectedVersion === null ? plans.insert(row) : plans.upsert(row, { onConflict: 'trip_id' }));
        if (error?.code === '23503') return 'gone'; // the trip was deleted
        if (expectedVersion === null && error?.code === '23505') return 'conflict'; // another run saved a plan meanwhile
        if (error) throw error;
        return 'saved';
      }
      // The same version check as replan-day's savePlanDays.
      const { data, error } = await admin
        .from('trip_plans')
        .update(row)
        .eq('trip_id', plan.tripId)
        .eq('created_at', expectedVersion)
        .select('trip_id')
        .maybeSingle();
      if (error) throw error;
      return data ? 'saved' : 'conflict';
    },
  };
}
