import { GeneratedLayoverItemSchema, GeneratedPlanSchema, LayoverIdSchema, MAX_LAYOVER_ITEMS } from '../schemas/trip-plan.ts';
import type {
  GeneratedLayoverItem,
  GeneratedPlan,
  PlanCity,
  PlanPersonRef,
  StoredLayover,
  StoredLayoverItem,
  StoredPlanDay,
} from '../schemas/trip-plan.ts';
import type { PlanLayover } from './plan-layovers.ts';

// Matches internal person ids (P1..P99) as whole words, so "Porto", "PPP", "MP3", "P0" pass.
const PERSON_ID = /\bP[1-9]\d?\b/;

export function mentionsPersonId(reason: string): boolean {
  return PERSON_ID.test(reason);
}

const PlanDaysSchema = GeneratedPlanSchema.omit({ layovers: true });

// Strict about the days, lenient about the optional layovers: malformed blocks and items are dropped, so they never
// fail an otherwise valid trip plan. Null when the days do not match the schema.
export function parseGeneratedPlan(raw: unknown): GeneratedPlan | null {
  const plan = PlanDaysSchema.safeParse(raw);
  if (!plan.success) return null;
  const blocks = (raw as { layovers?: unknown }).layovers;
  const layovers = (Array.isArray(blocks) ? (blocks as unknown[]) : []).flatMap((block) => {
    const { layoverId, items } = (block ?? {}) as { layoverId?: unknown; items?: unknown };
    const id = LayoverIdSchema.safeParse(layoverId);
    if (!id.success || !Array.isArray(items)) return [];
    const valid = (items as unknown[]).flatMap((item) => {
      const parsed = GeneratedLayoverItemSchema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    });
    return valid.length > 0 ? [{ layoverId: id.data, items: valid }] : [];
  });
  return { days: plan.data.days, layovers };
}

export type ValidatePlanResult = { ok: true; days: StoredPlanDay[] } | { ok: false; error: string };

// Filters the model output down to real candidates and maps person ids to stored refs.
export function validateGeneratedPlan(input: {
  plan: GeneratedPlan;
  placesByCity: Record<string, ReadonlySet<string>>;
  cities: readonly PlanCity[];
  dates: readonly string[];
  refs: Record<string, PlanPersonRef>;
  /** Layovers of the trip; their allowed places are in placesByCity under the layoverId. */
  layovers?: readonly PlanLayover[];
}): ValidatePlanResult {
  const { plan, placesByCity, cities, dates, refs, layovers = [] } = input;
  if (plan.days.length !== dates.length || plan.days.some((d, i) => d.date !== dates[i])) {
    return { ok: false, error: 'dates_mismatch' };
  }
  if (plan.days.some((d) => !cities.some((c) => c.cityId === d.cityId))) return { ok: false, error: 'unknown_city' };

  const seen = new Set<string>();
  // Null when the place is not allowed or already used, or when no known person is left.
  const accept = (item: GeneratedLayoverItem, allowed: ReadonlySet<string> | undefined): StoredLayoverItem | null => {
    if (!allowed?.has(item.placeId) || seen.has(item.placeId)) return null;
    const forPeople = item.forPeople.flatMap((id) => (Object.hasOwn(refs, id) ? [refs[id]!] : []));
    if (forPeople.length === 0) return null;
    seen.add(item.placeId);
    return { placeId: item.placeId, reason: mentionsPersonId(item.reason) ? '' : item.reason, forPeople };
  };
  const days: StoredPlanDay[] = plan.days.map((day) => {
    // Safe: cities was checked above, so cityId is a known key.
    const allowed = placesByCity[day.cityId];
    const items: StoredPlanDay['items'] = [];
    for (const item of day.items) {
      const accepted = accept(item, allowed);
      if (accepted) items.push({ ...accepted, slot: item.slot });
    }
    const isAirport = cities.find((c) => c.cityId === day.cityId)!.kind === 'airport';
    return isAirport ? { date: day.date, cityIata: day.cityId, items } : { date: day.date, cityPlaceId: day.cityId, items };
  });

  if (days.every((d) => d.items.length === 0)) return { ok: false, error: 'empty_plan' };

  // After the days, so a trip day wins a place that both use.
  for (const layover of layovers) {
    const items: StoredLayoverItem[] = [];
    for (const item of plan.layovers?.find((l) => l.layoverId === layover.layoverId)?.items ?? []) {
      if (items.length === MAX_LAYOVER_ITEMS) break;
      const accepted = accept(item, placesByCity[layover.layoverId]);
      if (accepted) items.push(accepted);
    }
    if (items.length === 0) continue;
    const day = days[layover.direction === 'outbound' ? 0 : days.length - 1]!;
    const block: StoredLayover = { airportIata: layover.airport.iata, direction: layover.direction, start: layover.start, end: layover.end, items };
    day.layovers = [...(day.layovers ?? []), block];
  }
  return { ok: true, days };
}
