// Place details for saved trip plans (ai-trip-plan plan, step 6). Google ToS lets us store only placeId, so names,
// addresses and maps links are resolved at view time. No Deno globals: everything outside goes through
// `PlaceDetailsPorts`, so Jest tests it with fakes. index.ts wires the real ones.
import type { Locale } from '../../../src/schemas/common.ts';
import { PlaceDetailsRequestSchema, PlaceDetailsResponseSchema, PlaceDetailsSchema } from '../../../src/schemas/trip-plan.ts';
import type { PlaceDetails, PlaceDetailsResponse, TripPlanError } from '../../../src/schemas/trip-plan.ts';

export type AuthResult = { kind: 'user'; id: string } | { kind: 'invalid' };

/** Every port throws on an unexpected failure. */
export interface PlaceDetailsPorts {
  authenticate(jwt: string): Promise<AuthResult>;
  placeDetails(placeId: string, locale: Locale): Promise<PlaceDetails>;
  /** Remaining calls today, or null when the limit was already reached. */
  consumeQuota(userId: string, limit: number): Promise<number | null>;
  refundQuota(userId: string): Promise<void>;
}

/** A failed Google lookup: `status` is the HTTP status, or null for a timeout / network error. */
export class PlaceDetailsUpstreamError extends Error {
  constructor(readonly status: number | null) {
    super(`Place Details failed: ${status ?? 'network'}`);
    this.name = 'PlaceDetailsUpstreamError';
  }
}

// Only a Google outage is refunded; a 4xx (e.g. made-up placeIds) must not buy free calls (P9).
const isOutage = (e: unknown) => e instanceof PlaceDetailsUpstreamError && (e.status === null || e.status >= 500);

/** One call counts as 1 regardless of how many placeIds it carries (#91). */
export const PLACE_DETAILS_PER_DAY = 100;

export interface PlaceDetailsHttpRequest {
  method: string;
  authorization: string | null;
  body: unknown;
}

export interface HandlerResponse {
  status: number;
  body: PlaceDetailsResponse | TripPlanError;
}

const fail = (status: number, error: TripPlanError['error']): HandlerResponse => ({ status, body: { error } });

export async function handlePlaceDetails(
  { method, authorization, body }: PlaceDetailsHttpRequest,
  ports: PlaceDetailsPorts,
): Promise<HandlerResponse> {
  if (method !== 'POST') return fail(405, 'invalid_input');
  const jwt = /^Bearer (\S+)$/.exec(authorization ?? '')?.[1];
  if (!jwt) return fail(401, 'unauthorized');
  let auth: AuthResult;
  try {
    auth = await ports.authenticate(jwt);
  } catch {
    return fail(500, 'upstream_failed');
  }
  if (auth.kind === 'invalid') return fail(401, 'unauthorized');

  const input = PlaceDetailsRequestSchema.safeParse(body);
  if (!input.success) return fail(400, 'invalid_input');

  let remainingToday: number | null;
  try {
    remainingToday = await ports.consumeQuota(auth.id, PLACE_DETAILS_PER_DAY);
  } catch {
    return fail(500, 'upstream_failed');
  }
  if (remainingToday === null) return fail(429, 'limit_reached');

  const failRefunded = async (status: number, event: string): Promise<HandlerResponse> => {
    console.error(event);
    try {
      await ports.refundQuota(auth.id);
    } catch {
      console.error('refund_failed');
    }
    return fail(status, 'upstream_failed');
  };

  const lookup = async (): Promise<HandlerResponse> => {
    // A failed or malformed lookup is dropped; one aggregated warning, no ids or names.
    const settled = await Promise.allSettled(
      input.data.placeIds.map(async (id) => PlaceDetailsSchema.parse(await ports.placeDetails(id, input.data.locale))),
    );
    const places = settled.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    const failed = settled.length - places.length;
    if (failed > 0) console.warn('details_failed', { count: failed });
    if (places.length === 0) {
      // Nothing was delivered: give the call back only when every failure was a Google outage.
      if (settled.every((r) => r.status === 'rejected' && isOutage(r.reason))) {
        return failRefunded(502, 'details_all_failed');
      }
      console.error('details_all_failed_client');
      return fail(502, 'upstream_failed');
    }
    const response = PlaceDetailsResponseSchema.safeParse({ places });
    if (!response.success) return failRefunded(502, 'response_invalid');
    return { status: 200, body: response.data };
  };

  // Any unexpected throw after the quota was spent still gives it back.
  try {
    return await lookup();
  } catch {
    return failRefunded(500, 'unexpected_failed');
  }
}
