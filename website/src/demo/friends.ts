// Logic of the "add a friend" demo. Nothing here is stored or sent anywhere.
export const GROUPS = {
  fun: ['nightlife', 'theme_parks', 'concerts_festivals'],
  nature: ['mountains_hiking', 'beaches', 'nature_parks'],
  culture: ['museums', 'landmarks', 'art_galleries'],
  food: ['local_cuisine', 'cafes_desserts', 'street_food'],
  active: ['water_sports', 'cycling'],
  relax: ['spa_wellness', 'shopping', 'photography'],
} as const;

export type GroupId = keyof typeof GROUPS;
export type TagId = (typeof GROUPS)[GroupId][number];

export const GROUP_IDS = Object.keys(GROUPS) as GroupId[];
export const TAG_IDS: TagId[] = GROUP_IDS.flatMap((g) => [...GROUPS[g]]);

// Interest colour of each group (the design's tone names)
export const TONE: Record<GroupId, string> = {
  fun: 'nightlife',
  nature: 'nature',
  culture: 'culture',
  food: 'food',
  active: 'adventure',
  relax: 'chill',
};

export const NAME_MAX = 24;
export const CODE_MAX = 6;
// A made-up code: it belongs to nobody
export const DEMO_CODE = 'K7MX4Q';

export type Traveller = { id: string; name: string; you?: boolean; groups: readonly GroupId[] };
// The four other travellers: made-up people with fixed interests
export const TRAVELLERS: readonly Traveller[] = [
  { id: 'kuba', name: 'Kuba', you: true, groups: ['nature', 'active'] },
  { id: 'anna', name: 'Anna', groups: ['culture', 'food'] },
  { id: 'marek', name: 'Marek', groups: ['food', 'active'] },
  { id: 'tomek', name: 'Tomek', groups: ['relax'] },
];

export const cleanName = (raw: string) => raw.slice(0, NAME_MAX);
export const cleanCode = (raw: string) => raw.toUpperCase().slice(0, CODE_MAX);
export const shownName = (raw: string, fallback: string) => raw.trim() || fallback;
export const initialOf = (name: string) => (Array.from(name)[0] ?? '').toUpperCase();

export const toggleTag = (picked: readonly TagId[], tag: TagId): TagId[] =>
  picked.includes(tag) ? picked.filter((t) => t !== tag) : [...picked, tag];

export function summarize(picked: readonly TagId[]) {
  const has = {} as Record<GroupId, boolean>;
  const counts = {} as Record<GroupId, number>;
  for (const g of GROUP_IDS) {
    has[g] = GROUPS[g].some((t) => picked.includes(t));
    counts[g] = TRAVELLERS.filter((t) => t.groups.includes(g)).length + (has[g] ? 1 : 0);
  }
  // Most shared first; Array.sort is stable, so ties keep the group order
  const ranked = GROUP_IDS.filter((g) => counts[g] > 0).sort((a, b) => counts[b] - counts[a]);
  // The fixed travellers always share something, so ranked is never empty; 'fun' only satisfies the types
  const top: GroupId = ranked[0] ?? 'fun';
  return { has, counts, ranked, top };
}
