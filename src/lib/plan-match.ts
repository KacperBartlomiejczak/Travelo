// Why a place suits the group (plan-offline D10): computed from the place's Google types and the people's interests,
// never by the model. Shared with the Deno Edge Functions.
import { INTEREST_GROUPS, InterestGroupSchema } from '../schemas/interests.ts';
import type { PlanMatch, PlanPerson } from '../schemas/trip-plan.ts';
import { INTEREST_PLACE_TYPES } from './place-types.ts';

const MAPPED_TYPES = new Set(Object.values(INTEREST_PLACE_TYPES).flat());
const GENERIC_TYPE = 'tourist_attraction';

/** `types` are the Google types of the place, most specific first. */
export function planMatch(types: readonly string[], people: readonly PlanPerson[]): PlanMatch | undefined {
  const mapped = types.filter((t) => MAPPED_TYPES.has(t));
  const type = mapped.find((t) => t !== GENERIC_TYPE) ?? mapped[0];
  if (type === undefined) return undefined;

  let best: PlanMatch | undefined;
  for (const group of InterestGroupSchema.options) {
    const tags = INTEREST_GROUPS[group];
    // Someone must like this very kind of place: a viewpoint is not "relax" just because somebody likes spas.
    const liked = tags.some((tag) => INTEREST_PLACE_TYPES[tag].includes(type) && people.some((p) => p.interests.includes(tag)));
    if (!liked) continue;
    const count = people.filter((p) => p.interests.some((tag) => tags.includes(tag))).length;
    if (!best || count > best.count) best = { group, count, total: people.length };
  }
  return best;
}

/** The item with its match, or unchanged (no `match` key) when the place suits no group. */
export function withPlanMatch<T extends object>(
  item: T,
  types: readonly string[],
  people: readonly PlanPerson[],
): T & { match?: PlanMatch } {
  const match = planMatch(types, people);
  return match ? { ...item, match } : item;
}
