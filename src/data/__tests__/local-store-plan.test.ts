import { migrateLocalDb } from '@/data/local-db';
import { createLocalStore, currentUserEpoch, PLACE_LOCATION_MAX_AGE_MS } from '@/data/local-store';
import type { PlaceLocation, TripList, TripPlan } from '@/schemas';
import { openTestDb } from '@/test/node-sqlite';

// plan-offline step 2: the phone's copy of a trip plan and the 30-day copy of place coordinates.

const TRIP_ID = '0b9e7c4e-6a43-4c4b-9a55-2f6f0f7e1a01';
const OTHER_TRIP_ID = '1c0f8d5f-7b54-4d5c-8b66-3a7f1f8f2b02';

const planOf = (tripId: string, placeId: string): TripPlan => ({
  tripId,
  days: [{ date: '2026-11-02', cityIata: 'BCN', items: [{ placeId, slot: 'morning', reason: 'Good start', forPeople: ['owner'] }] }],
  model: 'gemini-test',
  createdAt: '2026-10-04T12:00:00+00:00',
});
const plan = planOf(TRIP_ID, 'place-a');
const otherPlan = planOf(OTHER_TRIP_ID, 'place-b');

const HERE: PlaceLocation = { latitude: 41.4, longitude: 2.17 };
const THERE: PlaceLocation = { latitude: 41.9, longitude: 12.5 };
const CACHED_AT = '2026-11-01T12:00:00.000Z';
const DAY_30 = '2026-12-01T12:00:00.000Z';
const PAST_DAY_30 = '2026-12-01T12:00:00.001Z';

async function store() {
  const db = openTestDb();
  await migrateLocalDb(db);
  return { db, local: createLocalStore(db) };
}

const rows = (db: ReturnType<typeof openTestDb>, table: string) => db.getAllAsync(`select * from ${table}`, []);

describe('trip plan copy', () => {
  it('is empty at first', async () => {
    const { local } = await store();
    await expect(local.cachedPlan(TRIP_ID)).resolves.toBeNull();
  });

  it('gives back the plan, a newer one replaces it, and trips do not mix', async () => {
    const { local } = await store();
    await local.cachePlan(plan, CACHED_AT);
    await local.cachePlan(otherPlan, CACHED_AT);
    await expect(local.cachedPlan(TRIP_ID)).resolves.toEqual({ ...plan, savedAt: CACHED_AT });
    await expect(local.cachedPlan(OTHER_TRIP_ID)).resolves.toEqual({ ...otherPlan, savedAt: CACHED_AT });

    const newer = planOf(TRIP_ID, 'place-c');
    await local.cachePlan(newer, CACHED_AT);
    await expect(local.cachedPlan(TRIP_ID)).resolves.toEqual({ ...newer, savedAt: CACHED_AT });
  });

  it('keeps the match of an item', async () => {
    const { local } = await store();
    const match = { group: 'food' as const, count: 3, total: 4 };
    const matched: TripPlan = { ...plan, days: [{ ...plan.days[0]!, items: [{ ...plan.days[0]!.items[0]!, match }] }] };
    await local.cachePlan(matched, CACHED_AT);
    await expect(local.cachedPlan(TRIP_ID)).resolves.toEqual({ ...matched, savedAt: CACHED_AT });
  });

  // The casts here and below add fields the types forbid, to prove they are not stored.
  it('keeps savedAt and fromCopy out of the stored JSON', async () => {
    const { db, local } = await store();
    await local.cachePlan({ ...plan, savedAt: CACHED_AT, fromCopy: true } as TripPlan, CACHED_AT);
    await expect(db.getFirstAsync('select plan_json from trip_plan_cache', [])).resolves.toEqual({ plan_json: expect.any(String) });
    const row = await db.getFirstAsync<{ plan_json: string }>('select plan_json from trip_plan_cache', []);
    expect(JSON.parse(row!.plan_json)).toStrictEqual(plan);
  });

  it.each(['not json', '{"tripId":"old-shape"}'])('reads %s as no copy', async (json) => {
    const { db, local } = await store();
    await db.runAsync('insert into trip_plan_cache (trip_id, plan_json, cached_at) values (?, ?, ?)', [TRIP_ID, json, CACHED_AT]);
    await expect(local.cachedPlan(TRIP_ID)).resolves.toBeNull();
  });

  it('never writes Google names, addresses or links', async () => {
    const { db, local } = await store();
    const dirty = {
      ...plan,
      name: 'Sagrada Familia',
      days: [{ ...plan.days[0], items: [{ ...plan.days[0].items[0], name: 'Sagrada Familia', address: 'Carrer de Mallorca', googleMapsUri: 'https://maps.google.com/x' }] }],
    };
    await local.cachePlan(dirty, CACHED_AT);
    const raw = JSON.stringify(await rows(db, 'trip_plan_cache'));
    expect(raw).toContain('place-a');
    expect(raw).not.toMatch(/Sagrada|Mallorca|maps\.google|address|googleMapsUri/);
  });

  it('refuses an invalid plan', async () => {
    const { db, local } = await store();
    await expect(local.cachePlan({ ...plan, days: [] }, CACHED_AT)).rejects.toThrow();
    await expect(rows(db, 'trip_plan_cache')).resolves.toEqual([]);
  });

  it('forgets one plan only', async () => {
    const { local } = await store();
    await local.cachePlan(plan, CACHED_AT);
    await local.cachePlan(otherPlan, CACHED_AT);
    await local.forgetPlan(TRIP_ID);
    await expect(local.cachedPlan(TRIP_ID)).resolves.toBeNull();
    await expect(local.cachedPlan(OTHER_TRIP_ID)).resolves.toEqual({ ...otherPlan, savedAt: CACHED_AT });
  });
});

describe('place coordinates copy (at most 30 days)', () => {
  it('keeps them for 30 days', () => {
    expect(PLACE_LOCATION_MAX_AGE_MS).toBe(30 * 24 * 60 * 60 * 1000);
  });

  it('gives back the asked places that are stored', async () => {
    const { local } = await store();
    await local.cachePlaceLocations({ 'place-a': HERE, 'place-b': THERE }, CACHED_AT);
    await expect(local.cachedPlaceLocations(['place-a', 'unknown'], CACHED_AT)).resolves.toEqual({ 'place-a': HERE });
    await expect(local.cachedPlaceLocations([], CACHED_AT)).resolves.toEqual({});
  });

  it('writes only the coordinates, and refuses invalid ones', async () => {
    const { db, local } = await store();
    await local.cachePlaceLocations({ 'place-a': { ...HERE, name: 'Sagrada' } as PlaceLocation }, CACHED_AT);
    expect(await rows(db, 'place_location_cache')).toEqual([{ place_id: 'place-a', ...HERE, cached_at: CACHED_AT }]);
    await expect(local.cachePlaceLocations({ 'place-b': { latitude: 91, longitude: 0 } }, CACHED_AT)).rejects.toThrow();
    await expect(local.cachePlaceLocations({ 'place-b': THERE }, 'yesterday')).rejects.toThrow();
    await expect(rows(db, 'place_location_cache')).resolves.toHaveLength(1);
  });

  it('skips a stored row that is not a coordinate any more', async () => {
    const { db, local } = await store();
    await db.runAsync("insert into place_location_cache (place_id, latitude, longitude, cached_at) values ('place-a', 500, 0, ?)", [CACHED_AT]);
    await expect(local.cachedPlaceLocations(['place-a'], CACHED_AT)).resolves.toEqual({});
  });

  it('returns them on day 30 and never after it, even without a purge', async () => {
    const { local } = await store();
    await local.cachePlaceLocations({ 'place-a': HERE }, CACHED_AT);
    await expect(local.cachedPlaceLocations(['place-a'], DAY_30)).resolves.toEqual({ 'place-a': HERE });
    await expect(local.cachedPlaceLocations(['place-a'], PAST_DAY_30)).resolves.toEqual({});
  });

  it('deletes expired rows on purge and keeps the others', async () => {
    const { db, local } = await store();
    await local.cachePlaceLocations({ 'place-a': HERE }, CACHED_AT);
    await local.cachePlaceLocations({ 'place-b': THERE }, '2026-11-20T12:00:00.000Z');
    await local.purgeExpiredPlaceLocations(DAY_30);
    await expect(rows(db, 'place_location_cache')).resolves.toHaveLength(2);
    await local.purgeExpiredPlaceLocations(PAST_DAY_30);
    expect(await rows(db, 'place_location_cache')).toEqual([expect.objectContaining({ place_id: 'place-b' })]);
  });

  it('starts the 30 days again on a fresh write', async () => {
    const { local } = await store();
    await local.cachePlaceLocations({ 'place-a': HERE }, CACHED_AT);
    await local.cachePlaceLocations({ 'place-a': THERE }, '2026-11-20T12:00:00.000Z');
    await local.purgeExpiredPlaceLocations(PAST_DAY_30);
    await expect(local.cachedPlaceLocations(['place-a'], PAST_DAY_30)).resolves.toEqual({ 'place-a': THERE });
  });

  it('compares instants, not strings, across time offsets', async () => {
    const { local } = await store();
    // 2026-11-01T23:00Z, written with an offset that makes the string look a day later.
    await local.cachePlaceLocations({ 'place-a': HERE }, '2026-11-02T01:00:00+02:00');
    // Exactly 30 days later (2026-12-01T23:00Z), written so that the string looks a day earlier or later.
    await expect(local.cachedPlaceLocations(['place-a'], '2026-12-01T13:00:00-10:00')).resolves.toEqual({ 'place-a': HERE });
    await expect(local.cachedPlaceLocations(['place-a'], '2026-12-02T01:00:01+02:00')).resolves.toEqual({});
    await local.purgeExpiredPlaceLocations('2026-12-01T13:00:01-10:00');
    await expect(local.cachedPlaceLocations(['place-a'], CACHED_AT)).resolves.toEqual({});
  });
});

describe('plan copy and the other clean-ups', () => {
  async function filled() {
    const { db, local } = await store();
    await local.cachePlan(plan, CACHED_AT);
    await local.cachePlan(otherPlan, CACHED_AT);
    await local.cachePlaceLocations({ 'place-a': HERE }, CACHED_AT);
    return { db, local };
  }

  it('a list read drops the plans of trips that are gone, not the coordinates', async () => {
    const { db, local } = await filled();
    const list: TripList = [
      { id: OTHER_TRIP_ID, name: 'Rome', coverImageUri: 'preset:bali', destination: 'FCO', flights: [], startDate: '2026-12-01', endDate: '2026-12-05' },
    ];
    await local.cacheList(list, CACHED_AT);
    await expect(local.cachedPlan(TRIP_ID)).resolves.toBeNull();
    await expect(local.cachedPlan(OTHER_TRIP_ID)).resolves.toEqual({ ...otherPlan, savedAt: CACHED_AT });
    await expect(rows(db, 'place_location_cache')).resolves.toHaveLength(1);
  });

  it('forgetTrip drops that trip plan only', async () => {
    const { db, local } = await filled();
    await local.forgetTrip(TRIP_ID);
    await expect(local.cachedPlan(TRIP_ID)).resolves.toBeNull();
    await expect(local.cachedPlan(OTHER_TRIP_ID)).resolves.toEqual({ ...otherPlan, savedAt: CACHED_AT });
    await expect(rows(db, 'place_location_cache')).resolves.toHaveLength(1);
  });

  it('clearUserData drops every plan and coordinate', async () => {
    const { db, local } = await filled();
    await local.clearUserData();
    await expect(rows(db, 'trip_plan_cache')).resolves.toEqual([]);
    await expect(rows(db, 'place_location_cache')).resolves.toEqual([]);
  });

  it('refuses writes that started before a clear', async () => {
    const { db, local } = await filled();
    const epoch = currentUserEpoch();
    await local.clearUserData();
    await local.cachePlan(plan, CACHED_AT, epoch);
    await local.cachePlaceLocations({ 'place-a': HERE }, CACHED_AT, epoch);
    await expect(rows(db, 'trip_plan_cache')).resolves.toEqual([]);
    await expect(rows(db, 'place_location_cache')).resolves.toEqual([]);

    await local.cachePlan(plan, CACHED_AT, currentUserEpoch());
    await local.forgetPlan(TRIP_ID, epoch);
    await expect(local.cachedPlan(TRIP_ID)).resolves.toEqual({ ...plan, savedAt: CACHED_AT });
  });
});
