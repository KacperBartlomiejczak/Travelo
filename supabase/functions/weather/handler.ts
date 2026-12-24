// Hourly weather at a trip's destination airport (home-weather plan, step 2). Coordinates come from airports.json,
// never from the client, so this is no general "weather anywhere" proxy. No Deno globals: everything outside goes
// through `WeatherPorts`, so Jest tests it with fakes. index.ts wires the real ones.
import { isoToLocal, zonedLocalToDate } from '../../../src/lib/time.ts';
import { forecastDays } from '../../../src/lib/weather.ts';
import type { Airport } from '../../../src/schemas/airport.ts';
import {
  GoogleForecastHoursSchema,
  WeatherRequestSchema,
  WeatherResponseSchema,
  type GoogleForecastHours,
  type WeatherCondition,
  type WeatherError,
  type WeatherHour,
  type WeatherResponse,
} from '../../../src/schemas/weather.ts';

export type AuthResult = { kind: 'user'; id: string } | { kind: 'invalid' };

export interface ForecastQuery {
  latitude: number;
  longitude: number;
  hours: number;
  pageToken?: string;
}

/** Every port throws on an unexpected failure. */
export interface WeatherPorts {
  airports: readonly Airport[];
  now(): Date;
  authenticate(jwt: string): Promise<AuthResult>;
  /** One raw page of forecast/hours:lookup; the handler validates it. `signal` is the overall deadline. */
  forecastPage(query: ForecastQuery, signal: AbortSignal): Promise<unknown>;
  /** Remaining calls today, or null when the limit was already reached. */
  consumeQuota(userId: string, limit: number): Promise<number | null>;
  refundQuota(userId: string): Promise<void>;
}

/** A failed Google lookup: `status` is the HTTP status, or null for a timeout / network error. */
export class WeatherUpstreamError extends Error {
  constructor(readonly status: number | null) {
    super(`Weather lookup failed: ${status ?? 'network'}`);
    this.name = 'WeatherUpstreamError';
  }
}

// Only a Google outage is refunded; a 4xx (e.g. API not enabled) must not buy free calls.
const isOutage = (e: WeatherUpstreamError) => e.status === null || e.status >= 500;

/** One request counts as 1 regardless of how many Google pages it needs. */
export const WEATHER_PER_DAY = 50;
const DEADLINE_MS = 15_000;
const MAX_PAGES = 10;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export interface WeatherHttpRequest {
  method: string;
  authorization: string | null;
  body: unknown;
}

export interface HandlerResponse {
  status: number;
  body: WeatherResponse | WeatherError;
}

const fail = (status: number, error: WeatherError['error']): HandlerResponse => ({ status, body: { error } });

/** Google's weather type → our group, by words, because Japan and Korea have their own type names. */
export function conditionOf(type: string): WeatherCondition {
  if (type.includes('SNOW')) return 'snow';
  if (type.includes('THUNDER')) return 'thunderstorm';
  if (/RAIN|SHOWER|HAIL/.test(type)) return 'rain';
  if (type.includes('WIND')) return 'wind';
  if (type === 'CLEAR' || type === 'MOSTLY_CLEAR') return 'clear';
  if (type.includes('PARTLY_CLOUDY')) return 'partly_cloudy';
  return 'cloudy';
}

/** Google's utcOffset duration ("-28800s") → ISO offset ("-08:00"). */
export function offsetOf(utcOffset: string): string {
  const minutes = Math.round(Number(utcOffset.slice(0, -1)) / 60);
  const abs = Math.abs(minutes);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${minutes < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

type GoogleHour = GoogleForecastHours['forecastHours'][number];
const pad2 = (n: number) => String(n).padStart(2, '0');
const localDate = ({ displayDateTime: d }: GoogleHour) => `${d.year}-${pad2(d.month)}-${pad2(d.day)}`;
const toHour = (h: GoogleHour): WeatherHour => ({
  time: `${localDate(h)}T${pad2(h.displayDateTime.hours)}:00:00${offsetOf(h.displayDateTime.utcOffset)}`,
  temperatureC: h.temperature.degrees,
  feelsLikeC: h.feelsLikeTemperature.degrees,
  condition: conditionOf(h.weatherCondition.type),
  isDaytime: h.isDaytime,
  rainChance: Math.round(h.precipitation.probability.percent),
});

export async function handleWeather(
  { method, authorization, body }: WeatherHttpRequest,
  ports: WeatherPorts,
  { deadlineMs = DEADLINE_MS }: { deadlineMs?: number } = {},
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

  const input = WeatherRequestSchema.safeParse(body);
  if (!input.success) return fail(400, 'invalid_input');
  const { date } = input.data;
  const airport = ports.airports.find((a) => a.iata === input.data.airport);
  const days = airport ? forecastDays(airport.countryCode) : 0;
  if (!airport || days === 0) return fail(400, 'invalid_input');

  const now = ports.now();
  // The forecast starts at the current hour.
  const startMs = Math.floor(now.getTime() / HOUR_MS) * HOUR_MS;
  let hours = 24;
  if (date !== null) {
    const today = isoToLocal(now.toISOString(), airport.timezone).slice(0, 10);
    const ahead = (Date.parse(date) - Date.parse(today)) / DAY_MS;
    if (ahead < 0 || ahead > days - 1) return fail(400, 'invalid_input');
    const nextDay = new Date(Date.parse(date) + DAY_MS).toISOString().slice(0, 10);
    const endMs = zonedLocalToDate(`${nextDay}T00:00`, airport.timezone).getTime();
    hours = Math.min(Math.ceil((endMs - startMs) / HOUR_MS), days * 24, 240);
  }

  let remainingToday: number | null;
  try {
    remainingToday = await ports.consumeQuota(auth.id, WEATHER_PER_DAY);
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
    const signal = AbortSignal.timeout(deadlineMs);
    const base = { latitude: airport.latitude, longitude: airport.longitude, hours };
    const found: GoogleHour[] = [];
    let pageToken: string | undefined;
    for (let page = 0; page < MAX_PAGES; page++) {
      let raw: unknown;
      try {
        raw = await ports.forecastPage(pageToken ? { ...base, pageToken } : base, signal);
      } catch (e) {
        if (!(e instanceof WeatherUpstreamError)) throw e;
        if (isOutage(e)) return failRefunded(502, 'weather_outage');
        console.error('weather_rejected', { status: e.status });
        return fail(502, 'upstream_failed');
      }
      const parsed = GoogleForecastHoursSchema.safeParse(raw);
      if (!parsed.success) {
        console.error('weather_malformed');
        return fail(502, 'upstream_failed');
      }
      const { forecastHours, nextPageToken } = parsed.data;
      if (date === null) {
        found.push(...forecastHours);
        break;
      }
      found.push(...forecastHours.filter((h) => localDate(h) === date));
      const complete = forecastHours.some((h) => localDate(h) > date || (localDate(h) === date && h.displayDateTime.hours === 23));
      if (complete || !nextPageToken) break;
      pageToken = nextPageToken;
    }
    if (found.length === 0) {
      console.error('weather_no_hours');
      return fail(502, 'upstream_failed');
    }
    // shortcut: a 25-hour fall-back day keeps its first 24 (23:00 dropped), and a 241-hour window capped at 240 also loses 23:00; fine while the card stops at 22:00, upgrade when the card shows 23:00.
    const response = WeatherResponseSchema.safeParse({ hours: found.slice(0, 24).map(toHour), fetchedAt: now.toISOString() });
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
