import type { PlanSlot } from '@/schemas/trip-plan';

/** Slots still ahead today, by device-local hour. */
export function slotsFrom(now: Date): PlanSlot[] {
  const hour = now.getHours();
  if (hour < 12) return ['morning', 'afternoon', 'evening'];
  if (hour < 17) return ['afternoon', 'evening'];
  return ['evening'];
}
