import type { GeneratedReplan } from '../schemas/day-replan.ts';
import type { PlanPersonRef, PlanSlot, StoredPlanItem } from '../schemas/trip-plan.ts';
import { mentionsLink, mentionsPersonId, placeNameMatcher } from './plan-validate.ts';

const MAX_ITEMS = 6;

export type ValidateReplanResult = { ok: true; items: StoredPlanItem[] } | { ok: false; error: string };

// Strict: any bad item rejects the whole replan (unlike the full plan, which filters).
export function validateGeneratedReplan(
  generated: GeneratedReplan,
  ctx: {
    candidatePlaceIds: ReadonlySet<string>;
    slots: readonly PlanSlot[];
    excludedPlaceIds: ReadonlySet<string>;
    refs: Record<string, PlanPersonRef>;
    /** Names of every candidate; a reason that repeats one is emptied. */
    placeNames: readonly string[];
  },
): ValidateReplanResult {
  if (generated.items.length > MAX_ITEMS) return { ok: false, error: 'too_many_items' };
  const namesPlace = placeNameMatcher(ctx.placeNames);
  const seen = new Set<string>();
  const items: StoredPlanItem[] = [];
  for (const item of generated.items) {
    if (!ctx.candidatePlaceIds.has(item.placeId)) return { ok: false, error: 'unknown_place' };
    if (ctx.excludedPlaceIds.has(item.placeId)) return { ok: false, error: 'excluded_place' };
    if (seen.has(item.placeId)) return { ok: false, error: 'duplicate_place' };
    if (!ctx.slots.includes(item.slot)) return { ok: false, error: 'slot_not_allowed' };
    if (item.forPeople.some((id) => !Object.hasOwn(ctx.refs, id))) return { ok: false, error: 'unknown_person' };
    seen.add(item.placeId);
    const forPeople = item.forPeople.map((id) => ctx.refs[id]!);
    const reason = mentionsPersonId(item.reason) || mentionsLink(item.reason) || namesPlace(item.reason) ? '' : item.reason;
    items.push({ placeId: item.placeId, slot: item.slot, reason, forPeople });
  }
  return { ok: true, items };
}
