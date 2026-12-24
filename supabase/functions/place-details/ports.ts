// The real ports of the place details handler. No Deno globals: the Supabase client, `fetch` and the secret are
// injected, so Jest tests it with fakes. Never log keys or tokens.
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { GooglePlaceDetailsSchema } from '../../../src/schemas/place.ts';
import { PlaceDetailsUpstreamError, type PlaceDetailsPorts } from './handler.ts';

const TIMEOUT_MS = 10_000;
const QUOTA_KIND = 'place_details';
// websiteUri makes this the Place Details Enterprise SKU (plan-extras plan, D2).
const FIELD_MASK = 'id,displayName,formattedAddress,googleMapsUri,websiteUri,location';

export interface PortsConfig {
  admin: SupabaseClient;
  fetch: typeof fetch;
  env: { placesApiKey: string };
}

export function createPorts({ admin, fetch, env }: PortsConfig): PlaceDetailsPorts {
  return {
    async authenticate(jwt) {
      const { data, error } = await admin.auth.getUser(jwt);
      if (data.user) return { kind: 'user', id: data.user.id };
      // Only a rejected token is invalid; rate limits, 5xx and network errors are failures.
      if (error?.status === 401 || error?.status === 403) return { kind: 'invalid' };
      throw error ?? new Error('getUser returned no user');
    },
    async consumeQuota(userId, limit) {
      const { data, error } = await admin.rpc('consume_ai_quota', {
        p_user_id: userId,
        p_limit: limit,
        p_kind: QUOTA_KIND,
      });
      if (error) throw error;
      return z.number().int().nonnegative().nullable().parse(data);
    },
    async refundQuota(userId) {
      const { error } = await admin.rpc('refund_ai_quota', { p_user_id: userId, p_kind: QUOTA_KIND });
      if (error) throw error;
    },
    async placeDetails(placeId, locale) {
      // A timeout or network error is an outage (status null).
      const res = await fetch(
        `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=${locale}`,
        {
          headers: { 'X-Goog-Api-Key': env.placesApiKey, 'X-Goog-FieldMask': FIELD_MASK },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      ).catch(() => {
        throw new PlaceDetailsUpstreamError(null);
      });
      if (!res.ok) throw new PlaceDetailsUpstreamError(res.status);
      // A body that is not JSON is malformed, not an outage; an abort or drop while reading it is an outage.
      const body: unknown = await res.json().catch((e: unknown) => {
        throw e instanceof SyntaxError ? e : new PlaceDetailsUpstreamError(null);
      });
      const place = GooglePlaceDetailsSchema.parse(body);
      return {
        placeId: place.id,
        name: place.displayName.text,
        address: place.formattedAddress ?? null,
        googleMapsUri: place.googleMapsUri,
        websiteUri: place.websiteUri ?? null,
        location: place.location ?? null,
      };
    },
  };
}
