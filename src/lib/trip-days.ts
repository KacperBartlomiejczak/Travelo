const DAY_MS = 86_400_000;

/** Calendar days of a trip, counting the first and the last day (2026-11-03…2026-11-15 → 13). */
export function tripDayCount(startDate: string, endDate: string): number {
  if (!startDate || !endDate) return 0;
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.round((end - start) / DAY_MS) + 1;
}
