// The real ports of the weather handler. No Deno globals: the Supabase client, `fetch`, airports and the secret are
// injected, so Jest tests it with fakes. Never log keys, tokens or coordinates.
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Airport } from '../../../src/schemas/airport.ts';
import { WeatherUpstreamError, type WeatherPorts } from './handler.ts';

const PAGE_TIMEOUT_MS = 10_000;
const QUOTA_KIND = 'weather';
const URL_BASE = 'https://weather.googleapis.com/v1/forecast/hours:lookup';

export interface PortsConfig {
  admin: SupabaseClient;
  fetch: typeof fetch;
  airports: readonly Airport[];
  env: { placesApiKey: string };
}

export function createPorts({ admin, fetch, airports, env }: PortsConfig): WeatherPorts {
  return {
    airports,
    now: () => new Date(),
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
    async forecastPage({ latitude, longitude, hours, pageToken }, signal) {
      const params = new URLSearchParams({
        'location.latitude': String(latitude),
        'location.longitude': String(longitude),
        hours: String(hours),
        pageSize: '24',
        unitsSystem: 'METRIC',
      });
      if (pageToken) params.set('pageToken', pageToken);
      // A timeout (per page or the overall deadline) or network error is an outage (status null).
      const res = await fetch(`${URL_BASE}?${params}`, {
        headers: { 'X-Goog-Api-Key': env.placesApiKey },
        signal: AbortSignal.any([AbortSignal.timeout(PAGE_TIMEOUT_MS), signal]),
      }).catch(() => {
        throw new WeatherUpstreamError(null);
      });
      if (!res.ok) throw new WeatherUpstreamError(res.status);
      // Only a body that is not JSON becomes undefined (malformed); an abort or drop while reading is an outage.
      return res.json().catch((e: unknown) => {
        if (e instanceof SyntaxError) return undefined;
        throw new WeatherUpstreamError(null);
      });
    },
  };
}
