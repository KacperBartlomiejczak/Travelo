import { z } from 'zod';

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
import { fold } from './text.ts';

// Matches internal person ids (P1..P99) as whole words, so "Porto", "PPP", "MP3", "P0" pass.
const PERSON_ID = /\bP[1-9]\d?\b/;

export function mentionsPersonId(reason: string): boolean {
  return PERSON_ID.test(reason);
}

// A link in a reason could only come from injected text: the app never needs one.
export const mentionsLink = (reason: string): boolean => /https?:|(?<![\p{L}\p{N}])www\./iu.test(reason);

const wordsOf = (text: string): string[] => text.normalize('NFC').match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const phraseOf = (words: readonly string[]) => ` ${words.map(fold).join(' ')} `;
// Diacritics folded, capitalisation kept.
const foldKeepingCase = (word: string) =>
  [...word].map((c) => (c === c.toLowerCase() ? fold(c) : fold(c).toUpperCase())).join('');

// Whole words only. A one-word name ("Bistro") must also match in capitalisation, so the ordinary word stays.
// shortcut: inflected Polish forms and shortened names are not caught; the prompt covers them.
export function placeNameMatcher(names: readonly string[]): (reason: string) => boolean {
  const phrases: string[] = [];
  const singles = new Set<string>();
  for (const words of names.map(wordsOf)) {
    if (words.length === 1) singles.add(foldKeepingCase(words[0]!));
    else if (words.length > 1) phrases.push(phraseOf(words));
  }
  return (reason) => {
    const words = wordsOf(reason);
    const phrase = phraseOf(words);
    return words.some((word) => singles.has(foldKeepingCase(word))) || phrases.some((name) => phrase.includes(name));
  };
}

// Strict about the days, lenient about the optional layovers: malformed blocks and items are dropped one by one, so
// they never fail an otherwise valid trip plan.
const LenientPlanSchema = GeneratedPlanSchema.extend({ layovers: z.array(z.unknown()).catch([]) });
const LenientLayoverSchema = z.object({ layoverId: LayoverIdSchema, items: z.array(z.unknown()) });

// Null when the days do not match the schema.
export function parseGeneratedPlan(raw: unknown): GeneratedPlan | null {
  const plan = LenientPlanSchema.safeParse(raw);
  if (!plan.success) return null;
  const layovers = plan.data.layovers.flatMap((block) => {
    const parsed = LenientLayoverSchema.safeParse(block);
    if (!parsed.success) return [];
    const items = parsed.data.items.flatMap((item) => {
      const valid = GeneratedLayoverItemSchema.safeParse(item);
      return valid.success ? [valid.data] : [];
    });
    return items.length > 0 ? [{ layoverId: parsed.data.layoverId, items }] : [];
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
  /** Names of every place the model saw; a reason that repeats one is emptied. */
  placeNames: readonly string[];
  /** Layovers of the trip; their allowed places are in placesByCity under the layoverId. */
  layovers?: readonly PlanLayover[];
}): ValidatePlanResult {
  const { plan, placesByCity, cities, dates, refs, layovers = [] } = input;
  if (plan.days.length !== dates.length || plan.days.some((d, i) => d.date !== dates[i])) {
    return { ok: false, error: 'dates_mismatch' };
  }
  if (plan.days.some((d) => !cities.some((c) => c.cityId === d.cityId))) return { ok: false, error: 'unknown_city' };

  const namesPlace = placeNameMatcher(input.placeNames);
  const seen = new Set<string>();
  // Null when the place is not allowed or already used, or when no known person is left.
  const accept = (item: GeneratedLayoverItem, allowed: ReadonlySet<string> | undefined): StoredLayoverItem | null => {
    if (!allowed?.has(item.placeId) || seen.has(item.placeId)) return null;
    const forPeople = item.forPeople.flatMap((id) => (Object.hasOwn(refs, id) ? [refs[id]!] : []));
    if (forPeople.length === 0) return null;
    seen.add(item.placeId);
    const reason = mentionsPersonId(item.reason) || mentionsLink(item.reason) || namesPlace(item.reason) ? '' : item.reason;
    return { placeId: item.placeId, reason, forPeople };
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

// Separate from validateGeneratedPlan: its failures are refunded, a town left out counts (plan P4).
export const townsWithoutDay = (days: readonly StoredPlanDay[], townIds: readonly string[]): string[] =>
  townIds.filter((id) => !days.some((d) => d.cityPlaceId === id || d.cityIata === id));
