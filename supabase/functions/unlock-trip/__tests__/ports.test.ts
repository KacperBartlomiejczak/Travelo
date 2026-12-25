import type { SupabaseClient } from '@supabase/supabase-js';
import { REVENUECAT_TIMEOUT_MS } from '../../replan-day/ports';
import { createPorts } from '../ports';

const env = { revenueCatSecretKey: 'rc-secret', sandboxStores: [] as string[] };
const USER = 'user/with?odd#chars';
const ok = (json: unknown) => ({ ok: true, status: 200, json: async () => json }) as Response;
const bad = (status: number) => ({ ok: false, status, json: async () => ({}) }) as Response;
const rc = (onetime: unknown) => ok({ subscriber: { non_subscriptions: { trip_pro: onetime } } });

function setup(...responses: Response[]) {
  const fetchMock = jest.fn(async (_url: string, _init?: RequestInit) => responses.shift() ?? responses[0]!);
  const ports = createPorts({ admin: {} as SupabaseClient, fetch: fetchMock as unknown as typeof fetch, env });
  return { ports, fetchMock };
}
const withAdmin = (admin: unknown) => createPorts({ admin: admin as SupabaseClient, fetch, env });

/** A fake `from(table).select(..).eq(..).maybeSingle()` chain recording its calls. */
function selectAdmin(result: { data: unknown; error: unknown }) {
  const calls: unknown[][] = [];
  const chain = {
    select: (...args: unknown[]) => (calls.push(['select', ...args]), chain),
    eq: (...args: unknown[]) => (calls.push(['eq', ...args]), chain),
    maybeSingle: async () => result,
  };
  return { admin: { from: (table: string) => (calls.push(['from', table]), chain) }, calls };
}

/** A fake `from(table).insert(row)` recording its calls. */
function insertAdmin(error: unknown) {
  const calls: unknown[][] = [];
  return {
    admin: { from: (table: string) => (calls.push(['from', table]), { insert: async (row: unknown) => (calls.push(['insert', row]), { error }) }) },
    calls,
  };
}
const SAVE = { transactionId: 'tx-1', tripId: 't1', userId: 'u1', isSandbox: true };

describe('unlock-trip ports', () => {
  it('exposes sandboxStores', () => {
    expect(createPorts({ admin: {} as SupabaseClient, fetch, env }).sandboxStores).toEqual([]);
    expect(createPorts({ admin: {} as SupabaseClient, fetch, env: { ...env, sandboxStores: ['test_store'] } }).sandboxStores).toEqual(['test_store']);
  });

  it('authenticates via the admin client', async () => {
    const ports = withAdmin({ auth: { getUser: async () => ({ data: { user: { id: 'u' } }, error: null }) } });
    expect(await ports.authenticate('t')).toEqual({ kind: 'user', id: 'u' });
  });

  it.each([401, 403])('maps %i to invalid', async (status) => {
    const ports = withAdmin({ auth: { getUser: async () => ({ data: { user: null }, error: { status } }) } });
    expect(await ports.authenticate('t')).toEqual({ kind: 'invalid' });
  });

  it('throws on other auth failures', async () => {
    const ports = withAdmin({ auth: { getUser: async () => ({ data: { user: null }, error: { status: 500 } }) } });
    await expect(ports.authenticate('t')).rejects.toBeDefined();
  });

  it('tripOwner selects only owner_id of that trip', async () => {
    const { admin, calls } = selectAdmin({ data: { owner_id: 'u1' }, error: null });
    expect(await withAdmin(admin).tripOwner('t1')).toBe('u1');
    expect(calls).toEqual([['from', 'trips'], ['select', 'owner_id'], ['eq', 'id', 't1']]);
  });

  it('tripOwner returns null for a missing trip, throws on an error or a malformed row', async () => {
    expect(await withAdmin(selectAdmin({ data: null, error: null }).admin).tripOwner('t1')).toBeNull();
    await expect(withAdmin(selectAdmin({ data: null, error: new Error('db') }).admin).tripOwner('t1')).rejects.toThrow('db');
    await expect(withAdmin(selectAdmin({ data: { owner_id: 1 }, error: null }).admin).tripOwner('t1')).rejects.toThrow();
  });

  it('isUnlocked reads trip_unlocks by trip_id', async () => {
    const { admin, calls } = selectAdmin({ data: { trip_id: 't1' }, error: null });
    expect(await withAdmin(admin).isUnlocked('t1')).toBe(true);
    expect(calls).toEqual([['from', 'trip_unlocks'], ['select', 'trip_id'], ['eq', 'trip_id', 't1']]);
    expect(await withAdmin(selectAdmin({ data: null, error: null }).admin).isUnlocked('t1')).toBe(false);
    await expect(withAdmin(selectAdmin({ data: null, error: new Error('db') }).admin).isUnlocked('t1')).rejects.toThrow('db');
  });

  it('listPurchases GETs the subscriber with the secret and a timeout, and maps trip_pro purchases', async () => {
    const timeout = jest.spyOn(AbortSignal, 'timeout');
    const { ports, fetchMock } = setup(
      rc([{ id: 'cadba0c81b', is_sandbox: true, purchase_date: '2019-04-05T21:52:45Z', store: 'app_store' }]),
    );
    expect(await ports.listPurchases(USER)).toEqual([{ id: 'cadba0c81b', isSandbox: true, store: 'app_store', purchasedAt: '2019-04-05T21:52:45Z' }]);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(USER)}`);
    expect(init?.headers).toEqual({ Authorization: 'Bearer rc-secret' });
    expect(init?.method ?? 'GET').toBe('GET');
    expect(timeout).toHaveBeenCalledWith(REVENUECAT_TIMEOUT_MS);
    expect(init?.signal).toBe(timeout.mock.results[0]!.value);
    timeout.mockRestore();
  });

  it('listPurchases does not cache: two calls are two fetches', async () => {
    const { ports, fetchMock } = setup(rc([]), rc([{ id: 'tx-new', is_sandbox: false, purchase_date: '2026-12-25T10:00:00Z', store: 'test_store' }]));
    expect(await ports.listPurchases('u1')).toEqual([]);
    expect(await ports.listPurchases('u1')).toEqual([{ id: 'tx-new', isSandbox: false, store: 'test_store', purchasedAt: '2026-12-25T10:00:00Z' }]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('listPurchases: 404 or no trip_pro product → []', async () => {
    expect(await setup(bad(404)).ports.listPurchases('u1')).toEqual([]);
    expect(await setup(ok({ subscriber: { non_subscriptions: { other: [] } } })).ports.listPurchases('u1')).toEqual([]);
  });

  it.each([
    ['no subscriber', {}],
    ['entries not an array', { subscriber: { non_subscriptions: { trip_pro: {} } } }],
    ['empty id', { subscriber: { non_subscriptions: { trip_pro: [{ id: '', is_sandbox: false, purchase_date: '2026-12-25T10:00:00Z', store: 'app_store' }] } } }],
    ['missing is_sandbox', { subscriber: { non_subscriptions: { trip_pro: [{ id: 'x', purchase_date: '2026-12-25T10:00:00Z', store: 'app_store' }] } } }],
    ['missing purchase_date', { subscriber: { non_subscriptions: { trip_pro: [{ id: 'x', is_sandbox: false, store: 'app_store' }] } } }],
    ['missing store', { subscriber: { non_subscriptions: { trip_pro: [{ id: 'x', is_sandbox: false, purchase_date: '2026-12-25T10:00:00Z' }] } } }],
    ['empty store', { subscriber: { non_subscriptions: { trip_pro: [{ id: 'x', is_sandbox: false, purchase_date: '2026-12-25T10:00:00Z', store: '' }] } } }],
  ])('listPurchases throws on a malformed answer (%s)', async (_, json) => {
    await expect(setup(ok(json)).ports.listPurchases('u1')).rejects.toThrow();
  });

  it.each([401, 429, 500, 503])('listPurchases throws on %i with the status only', async (status) => {
    const err = await setup(bad(status)).ports.listPurchases(USER).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    const text = String((err as Error).message);
    expect(text).toContain(String(status));
    expect(text).not.toContain('rc-secret');
    expect(text).not.toContain(USER);
    expect(text).not.toContain(encodeURIComponent(USER));
  });

  it('saveUnlock inserts the row and returns saved', async () => {
    const { admin, calls } = insertAdmin(null);
    expect(await withAdmin(admin).saveUnlock(SAVE)).toBe('saved');
    expect(calls).toEqual([['from', 'trip_unlocks'], ['insert', { transaction_id: 'tx-1', trip_id: 't1', user_id: 'u1', is_sandbox: true }]]);
  });

  it.each([
    ['trip_unlocks_pkey', 'transaction_used'],
    ['trip_unlocks_trip_id_key', 'trip_unlocked'],
  ])('saveUnlock maps a 23505 on %s to %s', async (constraint, result) => {
    const error = { code: '23505', message: `duplicate key value violates unique constraint "${constraint}"` };
    expect(await withAdmin(insertAdmin(error).admin).saveUnlock(SAVE)).toBe(result);
  });

  it('saveUnlock maps 23503 to trip_gone', async () => {
    const error = { code: '23503', message: 'insert or update on table "trip_unlocks" violates foreign key constraint "trip_unlocks_trip_id_fkey"' };
    expect(await withAdmin(insertAdmin(error).admin).saveUnlock(SAVE)).toBe('trip_gone');
  });

  it.each([
    { code: '23505', message: 'duplicate key value violates unique constraint "something_else"' },
    { code: '42501', message: 'permission denied' },
    { code: 'PGRST000', message: 'down' },
  ])('saveUnlock throws on %j', async (error) => {
    await expect(withAdmin(insertAdmin(error).admin).saveUnlock(SAVE)).rejects.toBeDefined();
  });
});
