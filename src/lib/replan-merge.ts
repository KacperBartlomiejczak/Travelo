import type { PlanSlot, StoredPlanDay, StoredPlanItem } from '../schemas/trip-plan.ts';

export const SLOT_ORDER: Record<PlanSlot, number> = { morning: 0, afternoon: 1, evening: 2 };

// Keeps the day's items before fromSlot and replaces the rest with the replanned items.
export function mergeReplannedDay(
  days: StoredPlanDay[],
  date: string,
  fromSlot: PlanSlot,
  items: StoredPlanItem[],
): StoredPlanDay[] {
  if (!days.some((d) => d.date === date)) throw new Error(`mergeReplannedDay: no day for ${date}`);
  return days.map((d) => {
    if (d.date !== date) return d;
    const kept = d.items.filter((i) => SLOT_ORDER[i.slot] < SLOT_ORDER[fromSlot]);
    // Array.prototype.sort is stable, so kept items stay ahead of new ones within a slot.
    const merged = [...kept, ...items].sort((a, b) => SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot]);
    return { ...d, items: merged };
  });
}
