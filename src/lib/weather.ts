// Weather helpers shared by the `weather` Edge Function and the app (home-weather plan). Deno imports this file.

const NO_DATA = new Set(['CN', 'CU', 'IR', 'KP', 'SY', 'VN']);
const SHORT_RANGE = new Set(['JP', 'KR']);

/** Days of hourly forecast Google Weather offers in a country, counting today; 0 = no data. */
export function forecastDays(countryCode: string): number {
  if (NO_DATA.has(countryCode)) return 0;
  return SHORT_RANGE.has(countryCode) ? 3 : 10;
}
