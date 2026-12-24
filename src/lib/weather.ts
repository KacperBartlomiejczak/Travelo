// Weather helpers shared by the `weather` Edge Function and the app (home-weather plan). Deno imports this file.

const NO_DATA = new Set(['CN', 'CU', 'IR', 'KP', 'SY', 'VN']);
const SHORT_RANGE = new Set(['JP', 'KR']);

/** Days of hourly forecast Google Weather offers in a country, counting today; 0 = no data. */
export function forecastDays(countryCode: string): number {
  if (NO_DATA.has(countryCode)) return 0;
  return SHORT_RANGE.has(countryCode) ? 3 : 10;
}

export type WeatherPeriod = { kind: 'none' } | { kind: 'early' } | { kind: 'during'; date: null } | { kind: 'before'; date: string };

const HOUR_MS = 3_600_000;
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/** Which weather the Home card shows; `today` is the ISO date at the destination. `date` is the request date. */
export function weatherPeriod(trip: { startDate: string; endDate: string; countryCode: string; today: string }): WeatherPeriod {
  const days = forecastDays(trip.countryCode);
  if (days === 0 || trip.today > trip.endDate) return { kind: 'none' };
  if (trip.today >= trip.startDate) return { kind: 'during', date: null };
  return daysBetween(trip.today, trip.startDate) <= days - 1 ? { kind: 'before', date: trip.startDate } : { kind: 'early' };
}

type Hour = { time: string; temperatureC: number; rainChance: number };

export type WeatherCard<H extends Hour> = {
  headline: H;
  points: H[];
  maxC: number;
  minC: number;
  /** Destination-local HH:MM; end is exclusive (last rainy hour + 1 h). */
  rain: { start: string; end: string } | null;
};

// The wall clock comes from the hour's own offset, never from the phone's zone.
const localHour = (h: Hour) => h.time.slice(11, 13);
const localHHMM = (h: Hour) => h.time.slice(11, 16);
const follows = (a: Hour, b: Hour | undefined) => b !== undefined && Date.parse(b.time) - Date.parse(a.time) === HOUR_MS;

function firstRain(hours: Hour[]): WeatherCard<Hour>['rain'] {
  const start = hours.findIndex((h) => h.rainChance >= 50);
  if (start < 0) return null;
  let end = start;
  while (follows(hours[end]!, hours[end + 1]) && hours[end + 1]!.rainChance >= 50) end++;
  const last = hours[end]!;
  const next = hours[end + 1];
  // shortcut: when the next hour is missing from the data, +1 h on the wall clock ignores a DST jump right after the run; upgrade if a DST-day end time is ever reported wrong.
  const endText = follows(last, next) ? localHHMM(next!) : `${String((Number(localHour(last)) + 1) % 24).padStart(2, '0')}:00`;
  return { start: localHHMM(hours[start]!), end: endText };
}

const BEFORE_HOURS = ['07', '10', '13', '16', '19', '22'];

/** The card's content: `during` = from the current hour on, `before` = the trip's first day. Null when nothing is left. */
export function weatherCard<H extends Hour>(hours: H[], period: 'during' | 'before', now: Date): WeatherCard<H> | null {
  const rest = period === 'during' ? hours.filter((h) => Date.parse(h.time) + HOUR_MS > now.getTime()) : hours;
  const points =
    period === 'during'
      ? rest.filter((_, i) => i % 3 === 0).slice(0, 6)
      : BEFORE_HOURS.map((hh) => rest.find((h) => localHour(h) === hh)).filter((h): h is H => h !== undefined);
  const headline = period === 'during' ? points[0] : (points.find((h) => localHour(h) === '13') ?? points[0]);
  if (!headline) return null;
  const temps = rest.map((h) => h.temperatureC);
  return { headline, points, maxC: Math.max(...temps), minC: Math.min(...temps), rain: firstRain(rest) };
}
