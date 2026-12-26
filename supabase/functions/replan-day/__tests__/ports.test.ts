import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { PLAN_NEARBY_FIELD_MASK } from '../../../../src/lib/place-types';
import { REPLAN_DAY_TIMEOUT_MS } from '../../../../src/data/fetch-timeout';
import type { StoredPlanDay } from '../../../../src/schemas/trip-plan';
import { PLACES_TIMEOUT_MS } from '../../generate-trip-plan/ports';
import { createIsPro, createIsTripPro, createReplanPorts, isTripUnlocked, REPLAN_GEMINI_TIMEOUT_MS, REVENUECAT_TIMEOUT_MS } from '../ports';

const env = { placesApiKey: 'p', geminiApiKey: 'g', geminiModel: 'm', revenueCatSecretKey: 'rc-secret' };
const ok = (json: unknown) => ({ ok: true, status: 200, json: async () => json }) as Response;
const bad = (status: number) => ({ ok: false, status, json: async () => ({}) }) as Response;
const withEntitlements = (entitlements: unknown) => ok({ subscriber: { entitlements } });

/** A fake `from('trip_unlocks').select(..).eq(..).maybeSingle()` answering from a set of unlocked trip ids. */
function unlocksAdmin(unlocked = new Set<string>(), error: unknown = null) {
  const calls: unknown[][] = [];
  const from = (table: string) => {
    calls.push(['from', table]);
    let tripId: unknown;
    const chain = {
      select: (...args: unknown[]) => (calls.push(['select', ...args]), chain),
      eq: (column: string, value: unknown) => (calls.push(['eq', column, value]), (tripId = value), chain),
      maybeSingle: async () =>
        error ? { data: null, error } : { data: unlocked.has(String(tripId)) ? { trip_id: tripId } : null, error: null },
    };
    return chain;
  };
  return { admin: { from } as unknown as SupabaseClient, calls, unlocked };
}

function setup(fetchImpl: (url: string, init?: RequestInit) => Promise<Response>, admin = unlocksAdmin().admin) {
  const fetchMock = jest.fn(fetchImpl);
  const ports = createReplanPorts({
    admin,
    fetch: fetchMock as unknown as typeof fetch,
    env,
    airports: [],
  });
  return { ports, fetchMock };
}
const isPro = (response: Response) => setup(async () => response).ports.isPro('user 1/x', 't1');

describe('replan-day ports: RevenueCat Pro check', () => {
  it('GETs the URL-encoded subscriber with the secret as Bearer and a timeout', async () => {
    const { ports, fetchMock } = setup(async () => withEntitlements({}));
    await ports.isPro('user 1/x', 't1');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.revenuecat.com/v1/subscribers/user%201%2Fx');
    expect(init?.method ?? 'GET').toBe('GET');
    expect(init?.headers).toEqual({ Authorization: 'Bearer rc-secret' });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('active travelo_pro without expiry or with a future expiry is Pro', async () => {
    expect(await isPro(withEntitlements({ travelo_pro: { expires_date: null } }))).toBe(true);
    const future = new Date(Date.now() + 86_400_000).toISOString();
    expect(await isPro(withEntitlements({ travelo_pro: { expires_date: future } }))).toBe(true);
  });

  it('expired or missing travelo_pro is not Pro', async () => {
    const past = new Date(Date.now() - 86_400_000).toISOString();
    expect(await isPro(withEntitlements({ travelo_pro: { expires_date: past } }))).toBe(false);
    expect(await isPro(withEntitlements({ other: { expires_date: null } }))).toBe(false);
  });

  it('an unknown subscriber (404) is not Pro, not a failure', async () => {
    expect(await isPro(bad(404))).toBe(false);
  });

  it('throws on non-2xx, a malformed body or a timeout (handler answers 503)', async () => {
    await expect(isPro(bad(500))).rejects.toThrow();
    await expect(isPro(bad(401))).rejects.toThrow();
    await expect(isPro(ok({ nope: true }))).rejects.toThrow();
    await expect(isPro(withEntitlements({ travelo_pro: { expires_date: 5 } }))).rejects.toThrow();
    const timeout = Object.assign(new Error('timed out'), { name: 'TimeoutError' });
    await expect(setup(async () => Promise.reject(timeout)).ports.isPro('u', 't1')).rejects.toThrow('timed out');
  });
});

function createAdminPorts(admin: { from: (table: string) => unknown }) {
  return createReplanPorts({
    admin: admin as unknown as SupabaseClient,
    fetch: jest.fn() as unknown as typeof fetch,
    env,
    airports: [],
  });
}

describe('replan-day ports: saveDraft', () => {
  it('passes a fresh UUID id on upsert with onConflict trip_id,user_id and rotates it across calls', async () => {
    interface DraftUpsertPayload {
      id?: string;
      trip_id: string;
      user_id: string;
      date: string;
      from_slot: string;
      items: unknown;
      created_at: string;
    }
    const fallbackId = '55555555-5555-4555-8555-555555555555';
    const payloads: DraftUpsertPayload[] = [];
    const single = jest.fn(async () => ({
      data: { id: payloads[payloads.length - 1]?.id ?? fallbackId },
      error: null,
    }));
    const select = jest.fn((_cols: string) => ({ single }));
    const upsert = jest.fn((payload: DraftUpsertPayload, _options: { onConflict: string }) => {
      payloads.push(payload);
      return { select };
    });
    const from = jest.fn((_table: string) => ({ upsert }));
    const ports = createAdminPorts({ from });

    const draftInput = {
      tripId: '22222222-2222-4222-8222-222222222222',
      userId: '11111111-1111-4111-8111-111111111111',
      date: '2026-12-02',
      fromSlot: 'afternoon' as const,
      items: [{ placeId: 'ChIJ-1', slot: 'afternoon' as const, reason: 'Indoors.', forPeople: ['owner' as const] }],
    };

    const firstId = await ports.saveDraft(draftInput);
    const secondId = await ports.saveDraft(draftInput);

    expect(from).toHaveBeenCalledWith('trip_plan_drafts');
    expect(upsert).toHaveBeenCalledTimes(2);
    expect(upsert.mock.calls[0]?.[1]).toEqual({ onConflict: 'trip_id,user_id' });
    expect(upsert.mock.calls[1]?.[1]).toEqual({ onConflict: 'trip_id,user_id' });
    expect(select).toHaveBeenCalledWith('id');
    expect(z.uuid().safeParse(payloads[0]?.id).success).toBe(true);
    expect(z.uuid().safeParse(payloads[1]?.id).success).toBe(true);
    expect(payloads[0]?.id).not.toBe(payloads[1]?.id);
    expect(firstId).toBe(payloads[0]?.id);
    expect(secondId).toBe(payloads[1]?.id);
  });
});

describe('replan-day ports: loadPlan', () => {
  const tripId = '22222222-2222-4222-8222-222222222222';
  const days: StoredPlanDay[] = [
    {
      date: '2026-12-01',
      cityIata: 'LIS',
      items: [{ placeId: 'ChIJ-1', slot: 'morning', reason: 'Coffee.', forPeople: ['owner'] }],
    },
  ];

  function setupLoadPlan(result: { data: unknown; error: Error | null }) {
    const maybeSingle = jest.fn(async () => result);
    const eq = jest.fn((_col: string, _val: string) => ({ maybeSingle }));
    const select = jest.fn((_cols: string) => ({ eq }));
    const from = jest.fn((_table: string) => ({ select }));
    return { ports: createAdminPorts({ from }), from, select, eq, maybeSingle };
  }

  it('returns { plan, version } preserving microsecond created_at in version while normalizing plan.createdAt', async () => {
    const rawCreatedAt = '2026-12-11T10:00:00.123456+00:00';
    const { ports, from, select, eq } = setupLoadPlan({
      data: { days, model: 'gemini-m', created_at: rawCreatedAt },
      error: null,
    });

    const loaded = await ports.loadPlan(tripId);

    expect(from).toHaveBeenCalledWith('trip_plans');
    expect(select).toHaveBeenCalledWith('days,model,created_at');
    expect(eq).toHaveBeenCalledWith('trip_id', tripId);
    expect(loaded).toEqual({
      plan: {
        tripId,
        days,
        model: 'gemini-m',
        createdAt: '2026-12-11T10:00:00.123Z',
      },
      version: rawCreatedAt,
    });
  });

  it('returns null when the plan row is missing', async () => {
    const { ports } = setupLoadPlan({ data: null, error: null });
    expect(await ports.loadPlan(tripId)).toBeNull();
  });
});

describe('replan-day ports: savePlanDays', () => {
  const tripId = '22222222-2222-4222-8222-222222222222';
  const days: StoredPlanDay[] = [
    {
      date: '2026-12-01',
      cityIata: 'LIS',
      items: [{ placeId: 'ChIJ-1', slot: 'morning', reason: 'Coffee.', forPeople: ['owner'] }],
    },
  ];
  const expectedVersion = '2026-12-11T10:00:00.123456+00:00';
  const nextCreatedAt = '2026-12-11T10:05:00.000Z';

  function setupSavePlanDays(result: { data: { trip_id: string } | null; error: Error | null }) {
    const maybeSingle = jest.fn(async () => result);
    const select = jest.fn((_cols: string) => ({ maybeSingle }));
    const eqVersion = jest.fn((_col: string, _val: string) => ({ select }));
    const eqTrip = jest.fn((_col: string, _val: string) => ({ eq: eqVersion }));
    const update = jest.fn((_values: { days: StoredPlanDay[]; created_at: string }) => ({ eq: eqTrip }));
    const from = jest.fn((_table: string) => ({ update }));
    return { ports: createAdminPorts({ from }), from, update, eqTrip, eqVersion, select, maybeSingle };
  }

  it('updates days and created_at conditioned on trip_id and expectedVersion and returns true when data is non-null', async () => {
    const { ports, from, update, eqTrip, eqVersion, select, maybeSingle } = setupSavePlanDays({
      data: { trip_id: tripId },
      error: null,
    });

    const saved = await ports.savePlanDays(tripId, days, expectedVersion, nextCreatedAt);

    expect(saved).toBe(true);
    expect(from).toHaveBeenCalledWith('trip_plans');
    expect(update).toHaveBeenCalledWith({ days, created_at: nextCreatedAt });
    expect(eqTrip).toHaveBeenCalledWith('trip_id', tripId);
    expect(eqVersion).toHaveBeenCalledWith('created_at', expectedVersion);
    expect(select).toHaveBeenCalledWith('trip_id');
    expect(maybeSingle).toHaveBeenCalledTimes(1);
  });

  it('leaves the saved wizard settings alone', async () => {
    const { ports, update } = setupSavePlanDays({ data: { trip_id: tripId }, error: null });
    await ports.savePlanDays(tripId, days, expectedVersion, nextCreatedAt);
    expect(update.mock.calls[0]![0]).not.toHaveProperty('settings');
  });

  it('returns false when data is null (stale expectedVersion)', async () => {
    const { ports } = setupSavePlanDays({ data: null, error: null });
    expect(await ports.savePlanDays(tripId, days, expectedVersion, nextCreatedAt)).toBe(false);
  });

  it('throws on database error', async () => {
    const { ports } = setupSavePlanDays({ data: null, error: new Error('db failure') });
    await expect(ports.savePlanDays(tripId, days, expectedVersion, nextCreatedAt)).rejects.toThrow('db failure');
  });
});

describe('replan-day ports: generateWithGemini', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('keeps RevenueCat (5 s) + Places (10 s) + Gemini (40 s) under the 60 s client timeout', () => {
    expect(REVENUECAT_TIMEOUT_MS).toBe(5_000);
    expect(PLACES_TIMEOUT_MS).toBe(10_000);
    expect(REPLAN_GEMINI_TIMEOUT_MS).toBe(40_000);
    expect(REPLAN_DAY_TIMEOUT_MS).toBe(60_000);
    expect(REVENUECAT_TIMEOUT_MS + PLACES_TIMEOUT_MS + REPLAN_GEMINI_TIMEOUT_MS).toBeLessThan(REPLAN_DAY_TIMEOUT_MS);
  });

  it('calls Gemini with a 40 s AbortSignal instead of inheriting the 80 s plan timeout', async () => {
    const signal = new AbortController().signal;
    const timeoutSpy = jest.spyOn(AbortSignal, 'timeout').mockReturnValue(signal);
    const { ports, fetchMock } = setup(async () =>
      ok({ candidates: [{ content: { parts: [{ text: '{"items":[]}' }] } }] }),
    );

    const text = await ports.generateWithGemini({ systemInstruction: 'RULES', data: 'DATA {}' });

    expect(text).toBe('{"items":[]}');
    expect(timeoutSpy).toHaveBeenCalledTimes(1);
    expect(timeoutSpy).toHaveBeenCalledWith(40_000);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/m:generateContent');
    expect(init?.signal).toBe(signal);
  });
});

describe('replan-day ports: cached Pro answers', () => {
  const PRO = withEntitlements({ travelo_pro: { expires_date: null } });
  let now = Date.parse('2026-12-22T10:00:00Z');
  beforeEach(() => jest.spyOn(Date, 'now').mockImplementation(() => now));
  afterEach(() => jest.restoreAllMocks());

  const cached = async (response: Response, ttlMs: number) => {
    const { ports, fetchMock } = setup(async () => response);
    const first = await ports.isPro('u', 't1');
    now += ttlMs - 1;
    expect(await ports.isPro('u', 't1')).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    now += 1;
    await ports.isPro('u', 't1');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  };

  it('keeps a positive answer for 60 s', () => cached(PRO, 60_000));

  it('keeps a negative answer for 10 s only', async () => {
    await cached(bad(404), 10_000);
    await cached(withEntitlements({}), 10_000);
  });

  it('never keeps a positive answer past the expiry', () =>
    cached(withEntitlements({ travelo_pro: { expires_date: new Date(now + 5_000).toISOString() } }), 5_000));

  it('keeps each user apart and never keeps an error', async () => {
    const { ports, fetchMock } = setup(async () => PRO);
    fetchMock.mockResolvedValueOnce(bad(500));
    await expect(ports.isPro('u', 't1')).rejects.toThrow();
    expect(await ports.isPro('u', 't1')).toBe(true);
    await ports.isPro('other', 't1');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

it('nearby search of a replan and a plan change asks for the plan fields only (no photos or ratings)', async () => {
  const { ports, fetchMock } = setup(async () => ok({ places: [] }));
  await ports.nearbySearch({});
  expect(fetchMock.mock.calls[0]![1]!.headers).toMatchObject({ 'X-Goog-FieldMask': PLAN_NEARBY_FIELD_MASK });
});

it('saveDraft answers null when the trip is gone, and throws on any other database error', async () => {
  const save = (error: unknown) => {
    const admin = { from: () => ({ upsert: () => ({ select: () => ({ single: async () => ({ data: null, error }) }) }) }) };
    const ports = createReplanPorts({ admin: admin as unknown as SupabaseClient, fetch, env, airports: [] });
    return ports.saveDraft({ tripId: 't', userId: 'u', date: '2026-12-01', fromSlot: 'morning', items: [] });
  };
  await expect(save({ code: '23503' })).resolves.toBeNull();
  await expect(save({ code: '08006' })).rejects.toBeDefined();
});

it.each([
  ['Pro', withEntitlements({ travelo_pro: { expires_date: null } })],
  ['not Pro', bad(404)],
])('createIsPro alone answers like ports.isPro (%s)', async (_name, response) => {
  const fetchMock = jest.fn(async () => response);
  const isProAlone = createIsPro({ fetch: fetchMock as unknown as typeof fetch, revenueCatSecretKey: 'rc-secret' });
  expect(await isProAlone('user 1/x')).toBe(await isPro(response));
  expect(fetchMock).toHaveBeenCalledWith('https://api.revenuecat.com/v1/subscribers/user%201%2Fx', {
    headers: { Authorization: 'Bearer rc-secret' },
    signal: expect.any(AbortSignal),
  });
});

describe('replan-day ports: PRO for one trip', () => {
  const PRO = withEntitlements({ travelo_pro: { expires_date: null } });

  it('isTripUnlocked: row, no row, error', async () => {
    const { admin, calls } = unlocksAdmin(new Set(['t1']));
    expect(await isTripUnlocked(admin, 't1')).toBe(true);
    expect(calls).toEqual([['from', 'trip_unlocks'], ['select', 'trip_id'], ['eq', 'trip_id', 't1']]);
    expect(await isTripUnlocked(admin, 't2')).toBe(false);
    await expect(isTripUnlocked(unlocksAdmin(new Set(), new Error('db')).admin, 't1')).rejects.toThrow('db');
  });

  it('an unlocked trip is PRO without asking RevenueCat, even when RevenueCat fails', async () => {
    const { admin, calls } = unlocksAdmin(new Set(['t1']));
    const { ports, fetchMock } = setup(async () => bad(500), admin);
    expect(await ports.isPro('u', 't1')).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(calls).toEqual([['from', 'trip_unlocks'], ['select', 'trip_id'], ['eq', 'trip_id', 't1']]);
  });

  it('another trip of the same owner without an unlock or a subscription is not PRO', async () => {
    const { ports } = setup(async () => bad(404), unlocksAdmin(new Set(['t1'])).admin);
    expect(await ports.isPro('u', 't2')).toBe(false);
  });

  it('a subscribed owner is PRO on a trip that is not unlocked', async () => {
    expect(await setup(async () => PRO).ports.isPro('u', 't2')).toBe(true);
  });

  it('not unlocked and RevenueCat fails → throws', async () => {
    await expect(setup(async () => bad(500)).ports.isPro('u', 't2')).rejects.toThrow();
  });

  it('a database error throws and RevenueCat is not asked', async () => {
    const { ports, fetchMock } = setup(async () => PRO, unlocksAdmin(new Set(), new Error('db')).admin);
    await expect(ports.isPro('u', 't1')).rejects.toThrow('db');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('an unlock right after a "not PRO" answer counts on the next call; every call asks the database', async () => {
    const store = unlocksAdmin();
    const { ports, fetchMock } = setup(async () => bad(404), store.admin);
    expect(await ports.isPro('u', 't1')).toBe(false);
    store.unlocked.add('t1');
    expect(await ports.isPro('u', 't1')).toBe(true);
    expect(store.calls.filter(([kind]) => kind === 'from')).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('createIsTripPro alone answers like ports.isPro', async () => {
    const fetchMock = jest.fn(async () => PRO);
    const isTripPro = createIsTripPro({ admin: unlocksAdmin().admin, fetch: fetchMock as unknown as typeof fetch, revenueCatSecretKey: 'rc-secret' });
    expect(await isTripPro('u', 't1')).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
