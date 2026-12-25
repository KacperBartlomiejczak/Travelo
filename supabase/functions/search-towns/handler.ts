// Town autocomplete for the AI plan form (plan-towns plan, step 2). The typed text goes only to Google Autocomplete:
// never to Gemini and never to logs. No Deno globals: everything is injected through the ports.
import type { Airport } from '../../../src/schemas/airport.ts';
import {
  TOWN_SEARCHES_PER_DAY,
  TownSearchRequestSchema,
  type TownSearchError,
  type TownSearchResponse,
  type TownSuggestion,
} from '../../../src/schemas/town.ts';
import { buildTownSearchBody, parseTownSearch, type TownSearchBody } from '../../../src/lib/town-search.ts';

export type AuthResult = { kind: 'user'; id: string } | { kind: 'invalid' };

export interface SearchTownsPorts {
  airports: readonly Airport[];
  authenticate(jwt: string): Promise<AuthResult>;
  loadTrip(tripId: string): Promise<{ ownerId: string; destination: string } | null>;
  isPro(ownerId: string, tripId: string): Promise<boolean>;
  consumeQuota(userId: string, limit: number): Promise<number | null>;
  autocomplete(body: TownSearchBody): Promise<unknown>;
}

export interface SearchTownsHttpRequest {
  method: string;
  authorization: string | null;
  body: unknown;
}

export interface HandlerResponse {
  status: number;
  body: TownSearchResponse | TownSearchError;
}

const fail = (status: number, error: TownSearchError['error']): HandlerResponse => ({ status, body: { error } });

export async function handleSearchTowns({ method, authorization, body }: SearchTownsHttpRequest, ports: SearchTownsPorts): Promise<HandlerResponse> {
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
  const userId = auth.id;

  const input = TownSearchRequestSchema.safeParse(body);
  if (!input.success) return fail(400, 'invalid_input');
  const { tripId, query, locale } = input.data;

  let trip: Awaited<ReturnType<SearchTownsPorts['loadTrip']>>;
  try {
    trip = await ports.loadTrip(tripId);
  } catch {
    return fail(500, 'upstream_failed');
  }
  // A missing trip and someone else's trip look the same, so trip ids cannot be probed.
  if (!trip || trip.ownerId !== userId) return fail(403, 'forbidden');

  try {
    if (!(await ports.isPro(userId, tripId))) return fail(403, 'pro_required');
  } catch {
    return fail(503, 'upstream_failed');
  }

  const { destination } = trip;
  const airport = ports.airports.find((a) => a.iata === destination);
  if (!airport) return fail(502, 'upstream_failed');

  // Spent before Google and never refunded on purpose: 100 a day is generous and keeps the cost cap simple.
  let left: number | null;
  try {
    left = await ports.consumeQuota(userId, TOWN_SEARCHES_PER_DAY);
  } catch {
    return fail(500, 'upstream_failed');
  }
  if (left === null) return fail(429, 'limit_reached');

  let towns: TownSuggestion[];
  try {
    towns = parseTownSearch(await ports.autocomplete(buildTownSearchBody({ query, latitude: airport.latitude, longitude: airport.longitude, locale })));
  } catch {
    console.error('search_towns_google_failed'); // event name only: the error may carry the query
    return fail(502, 'upstream_failed');
  }
  return { status: 200, body: { towns } };
}
