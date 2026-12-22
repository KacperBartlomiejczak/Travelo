import { migrateLocalDb } from '@/data/local-db';
import { createLocalStore, currentUserEpoch, type LocalStore } from '@/data/local-store';
import { TripPlanCallError, type TripPlanErrorKind } from '@/data/trip-plan';
import { keepPlaceLocations, keepChangedTripPlan, keepTripPlan, readTripPlan, storedPlaceLocations } from '@/data/trip-plan-offline';
import type { PlaceDetails, TripPlan } from '@/schemas';
import { expoNetworkMock, setNetwork } from '@/test/mock-network';
import { openTestDb } from '@/test/node-sqlite';

const TRIP_ID = '00000000-0000-4000-8000-0000000000a1';
const plan: TripPlan = {
  tripId: TRIP_ID,
  model: 'm',
  createdAt: '2026-11-14T10:00:00+00:00',
  days: [{ date: '2026-12-01', cityIata: 'LIS', items: [{ placeId: 'p1', slot: 'morning', reason: 'r', forPeople: ['owner'] }] }],
};
const newer: TripPlan = { ...plan, createdAt: '2026-11-15T10:00:00+00:00' };
const location = { latitude: 38.7, longitude: -9.1 };
const place = (placeId: string, at: PlaceDetails['location'] = location): PlaceDetails => ({
  placeId,
  name: 'Secret Name',
  address: 'Secret Street',
  googleMapsUri: 'https://maps.google.com/?cid=1',
  websiteUri: null,
  location: at,
});
const offline = () => Promise.reject(new TripPlanCallError('offline', 'no network'));

let store: LocalStore;
const local = async () => store;
const broken = () => Promise.reject(new Error('sqlite locked'));

beforeEach(async () => {
  const db = openTestDb();
  await migrateLocalDb(db);
  store = createLocalStore(db);
});
afterEach(() => jest.useRealTimers());

describe('readTripPlan and the phone network', () => {
  const never = () => new Promise<TripPlan | null>(() => {});

  it.each([{ isConnected: false }, { isConnected: true, isInternetReachable: false }])('%o: the copy at once, the server is not asked', async (state) => {
    await store.cachePlan(plan, '2026-11-14T10:00:00Z');
    setNetwork(state);
    const fetch = jest.fn(never);
    await expect(readTripPlan(fetch, local, TRIP_ID)).resolves.toStrictEqual({ ...plan, savedAt: '2026-11-14T10:00:00Z', fromCopy: true });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('no network and no copy: the offline error at once', async () => {
    setNetwork({ isConnected: false });
    await expect(readTripPlan(never, local, TRIP_ID)).rejects.toMatchObject({ kind: 'offline' });
  });

  it('an unknown state asks the server first', async () => {
    await store.cachePlan(plan, '2026-11-14T10:00:00Z');
    setNetwork({});
    await expect(readTripPlan(async () => newer, local, TRIP_ID)).resolves.toEqual({ ...newer, savedAt: expect.any(String) });
  });

  it('a state that cannot be asked for asks the server first', async () => {
    await store.cachePlan(plan, '2026-11-14T10:00:00Z');
    expoNetworkMock.getNetworkStateAsync.mockRejectedValueOnce(new Error('unavailable'));
    await expect(readTripPlan(async () => newer, local, TRIP_ID)).resolves.toEqual({ ...newer, savedAt: expect.any(String) });
  });
});

describe('readTripPlan', () => {
  it('returns the server plan and keeps a copy', async () => {
    await expect(readTripPlan(async () => plan, local, TRIP_ID)).resolves.toEqual({ ...plan, savedAt: expect.any(String) });
    await expect(store.cachedPlan(TRIP_ID)).resolves.toEqual({ ...plan, savedAt: expect.any(String) });
  });

  it('keeps the wizard settings in the copy', async () => {
    const settings = { scope: { kind: 'city_only' as const }, extraCities: [], preferences: ['more_food' as const] };
    await readTripPlan(async () => ({ ...plan, settings }), local, TRIP_ID);
    await expect(readTripPlan(offline, local, TRIP_ID)).resolves.toMatchObject({ settings, fromCopy: true });
  });

  it('forgets the copy when the server has no plan', async () => {
    await store.cachePlan(plan, '2026-11-14T10:00:00Z');
    await expect(readTripPlan(async () => null, local, TRIP_ID)).resolves.toBeNull();
    await expect(store.cachedPlan(TRIP_ID)).resolves.toBeNull();
  });

  it('offline returns the copy, marked as one', async () => {
    await store.cachePlan(plan, '2026-11-14T10:00:00Z');
    await expect(readTripPlan(offline, local, TRIP_ID)).resolves.toStrictEqual({ ...plan, savedAt: '2026-11-14T10:00:00Z', fromCopy: true });
  });

  it('offline without a copy, or with an unreadable store, throws the offline error', async () => {
    const error = new TripPlanCallError('offline', 'no network');
    await expect(readTripPlan(() => Promise.reject(error), local, TRIP_ID)).rejects.toBe(error);
    await expect(readTripPlan(() => Promise.reject(error), broken, TRIP_ID)).rejects.toBe(error);
  });

  it.each<TripPlanErrorKind>(['forbidden', 'unauthorized', 'failed'])('%s never shows the copy', async (kind) => {
    await store.cachePlan(plan, '2026-11-14T10:00:00Z');
    const error = new TripPlanCallError(kind, 'x');
    await expect(readTripPlan(() => Promise.reject(error), local, TRIP_ID)).rejects.toBe(error);
  });

  it('a broken store does not break an online read', async () => {
    await expect(readTripPlan(async () => plan, broken, TRIP_ID)).resolves.toEqual({ ...plan, savedAt: expect.any(String) });
    // The cast: `broken` stands in for methods of another signature; only its rejection matters.
    const failingWrite = async () => ({ ...store, cachePlan: broken, forgetPlan: broken }) as unknown as LocalStore;
    await expect(readTripPlan(async () => plan, failingWrite, TRIP_ID)).resolves.toEqual({ ...plan, savedAt: expect.any(String) });
    await expect(readTripPlan(async () => null, failingWrite, TRIP_ID)).resolves.toBeNull();
  });

  it('does not write for a user who is gone', async () => {
    await readTripPlan(
      async () => {
        await store.clearUserData();
        return plan;
      },
      local,
      TRIP_ID,
    );
    await expect(store.cachedPlan(TRIP_ID)).resolves.toBeNull();
  });

  it.each([null, plan])('a read started before a newer save leaves that save alone (answer: %#)', async (answer) => {
    await readTripPlan(
      async () => {
        await keepTripPlan(local, newer, currentUserEpoch());
        return answer;
      },
      local,
      TRIP_ID,
    );
    await expect(store.cachedPlan(TRIP_ID)).resolves.toEqual({ ...newer, savedAt: expect.any(String) });
  });
});

describe('when the shown plan was saved', () => {
  const SAVED = '2026-11-14T10:00:00.000Z';
  const NOW = '2026-12-22T14:30:00.000Z';
  beforeEach(() => jest.useFakeTimers({ now: new Date(NOW) }));

  it('a copy gives the time it was written, not now', async () => {
    await store.cachePlan(plan, SAVED);
    await expect(readTripPlan(offline, local, TRIP_ID)).resolves.toStrictEqual({ ...plan, savedAt: SAVED, fromCopy: true });
  });

  it('a server plan gives its arrival time, the same one its copy keeps', async () => {
    const slowStore = async () => {
      jest.setSystemTime(new Date('2026-12-22T15:00:00Z'));
      return store;
    };
    await expect(readTripPlan(async () => plan, slowStore, TRIP_ID)).resolves.toStrictEqual({ ...plan, savedAt: NOW });
    await expect(store.cachedPlan(TRIP_ID)).resolves.toStrictEqual({ ...plan, savedAt: NOW });
  });

  it('a kept plan gives its time, also when the store fails', async () => {
    await expect(keepTripPlan(local, plan, currentUserEpoch())).resolves.toStrictEqual({ ...plan, savedAt: NOW });
    await expect(keepTripPlan(broken, plan, currentUserEpoch())).resolves.toStrictEqual({ ...plan, savedAt: NOW });
  });

  it.each(['x', '2026-11-14T10:00:00'])('an unreadable time (%s) keeps the plan without one', async (cachedAt) => {
    await store.cachePlan(plan, cachedAt);
    await expect(readTripPlan(offline, local, TRIP_ID)).resolves.toStrictEqual({ ...plan, fromCopy: true });
  });
});

describe('keepTripPlan', () => {
  it('writes the copy and never fails on a broken store', async () => {
    await keepTripPlan(local, plan, currentUserEpoch());
    await expect(store.cachedPlan(TRIP_ID)).resolves.toEqual({ ...plan, savedAt: expect.any(String) });
    await expect(keepTripPlan(broken, plan, currentUserEpoch())).resolves.toEqual({ ...plan, savedAt: expect.any(String) });
  });

  it('refuses a stale epoch', async () => {
    const epoch = currentUserEpoch();
    await store.clearUserData();
    await keepTripPlan(local, plan, epoch);
    await expect(store.cachedPlan(TRIP_ID)).resolves.toBeNull();
  });
});

describe('place locations', () => {
  it('stores the non-null coordinates with their arrival time and reads back valid ones only', async () => {
    jest.useFakeTimers({ now: new Date('2026-11-01T10:00:00Z') });
    await keepPlaceLocations(local, [place('p1'), place('p2', null)], currentUserEpoch());
    await expect(storedPlaceLocations(local, ['p1', 'p2', 'p3'])).resolves.toStrictEqual({ p1: location });
    jest.setSystemTime(new Date('2026-12-01T10:00:00Z'));
    await expect(storedPlaceLocations(local, ['p1'])).resolves.toStrictEqual({ p1: location });
    jest.setSystemTime(new Date('2026-12-01T10:00:01Z'));
    await expect(storedPlaceLocations(local, ['p1'])).resolves.toStrictEqual({});
  });

  it('purges expired rows on every write', async () => {
    await store.cachePlaceLocations({ old: location }, '2026-01-01T00:00:00Z');
    await keepPlaceLocations(local, [], currentUserEpoch());
    await expect(store.cachedPlaceLocations(['old'], '2026-01-01T00:00:00Z')).resolves.toStrictEqual({});
  });

  it('refuses a stale epoch and survives a broken store', async () => {
    const epoch = currentUserEpoch();
    await store.clearUserData();
    await keepPlaceLocations(local, [place('p1')], epoch);
    await expect(storedPlaceLocations(local, ['p1'])).resolves.toStrictEqual({});
    await expect(keepPlaceLocations(broken, [place('p1')], currentUserEpoch())).resolves.toBeUndefined();
    await expect(storedPlaceLocations(broken, ['p1'])).resolves.toStrictEqual({});
  });
});

describe('keepChangedTripPlan', () => {
  const settings = { scope: { kind: 'city_only' as const }, extraCities: [], preferences: [] };
  const other = { ...settings, preferences: ['more_food' as const] };
  const epoch = () => currentUserEpoch();

  it('takes the settings of the answer, then of the plan in memory, then of the copy', async () => {
    await keepTripPlan(local, { ...plan, settings: other }, epoch());
    expect((await keepChangedTripPlan(local, { ...newer, settings }, epoch(), { ...plan, settings: other })).settings).toEqual(settings);
    expect((await keepChangedTripPlan(local, newer, epoch(), { ...plan, settings: other })).settings).toEqual(other);
    expect((await keepChangedTripPlan(local, newer, epoch())).settings).toEqual(other);
  });

  it('null settings are an answer, not a gap', async () => {
    expect((await keepChangedTripPlan(local, { ...newer, settings: null }, epoch(), { ...plan, settings })).settings).toBeNull();
    expect((await keepChangedTripPlan(local, newer, epoch(), { ...plan, settings: null })).settings).toBeNull();
  });

  it('adds no settings when nothing has them, also with a broken store', async () => {
    expect(await keepChangedTripPlan(local, newer, epoch())).not.toHaveProperty('settings');
    expect(await keepChangedTripPlan(broken, newer, epoch(), null)).not.toHaveProperty('settings');
  });

  it('a freshly generated plan inherits no old settings', async () => {
    await keepTripPlan(local, { ...plan, settings }, epoch());
    await keepTripPlan(local, newer, epoch());
    expect((await store.cachedPlan(newer.tripId))?.settings).toBeUndefined();
  });
});
