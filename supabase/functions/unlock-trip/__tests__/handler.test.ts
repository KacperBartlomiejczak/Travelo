import { UnlockTripErrorSchema, UnlockTripResponseSchema } from '../../../../src/schemas/trip-unlock';
import { handleUnlockTrip, parseSandboxStores, type SaveUnlockResult, type TripPurchase, type UnlockTripPorts } from '../handler';

const TRIP_A = '11111111-1111-4111-8111-111111111111';
const TRIP_B = '22222222-2222-4222-8222-222222222222';
const P1: TripPurchase = { id: 'tx-1', isSandbox: false, store: 'app_store', purchasedAt: '2026-12-20T10:00:00Z' };
const P2: TripPurchase = { id: 'tx-2', isSandbox: false, store: 'app_store', purchasedAt: '2026-12-21T10:00:00Z' };
const SANDBOX: TripPurchase = { id: 'tx-sb', isSandbox: true, store: 'app_store', purchasedAt: '2026-12-19T10:00:00Z' };
const TEST_STORE: TripPurchase = { id: 'tx-ts', isSandbox: true, store: 'test_store', purchasedAt: '2026-12-18T10:00:00Z' };

type SaveInput = Parameters<UnlockTripPorts['saveUnlock']>[0];

function makePorts(overrides: Partial<UnlockTripPorts> = {}) {
  const calls: string[] = [];
  const saved: SaveInput[] = [];
  const ports: UnlockTripPorts = {
    sandboxStores: [],
    authenticate: async () => (calls.push('authenticate'), { kind: 'user', id: 'u1' }),
    tripOwner: async (tripId) => (calls.push(`tripOwner:${tripId}`), 'u1'),
    isUnlocked: async () => (calls.push('isUnlocked'), false),
    listPurchases: async (userId) => (calls.push(`listPurchases:${userId}`), [P1]),
    saveUnlock: async (input) => (calls.push(`saveUnlock:${input.transactionId}`), saved.push(input), 'saved'),
    ...overrides,
  };
  return { ports, calls, saved };
}

const req = (body: unknown = { tripId: TRIP_A }, overrides: Partial<{ method: string; authorization: string | null }> = {}) => ({
  method: 'POST',
  authorization: 'Bearer jwt',
  body,
  ...overrides,
});
const boom = async (): Promise<never> => {
  throw new Error('down');
};

/** A store that enforces both unique rules of trip_unlocks, with a yield so parallel calls interleave. */
function fakeStore() {
  const byTransaction = new Map<string, string>();
  const unlockedTrips = new Set<string>();
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  return {
    byTransaction,
    isUnlocked: async (tripId: string) => (await tick(), unlockedTrips.has(tripId)),
    saveUnlock: async ({ transactionId, tripId }: SaveInput): Promise<SaveUnlockResult> => {
      await tick();
      if (byTransaction.has(transactionId)) return 'transaction_used';
      if (unlockedTrips.has(tripId)) return 'trip_unlocked';
      byTransaction.set(transactionId, tripId);
      unlockedTrips.add(tripId);
      return 'saved';
    },
  };
}

describe('handleUnlockTrip — gate', () => {
  it('rejects a non-POST with 405 before anything else', async () => {
    const { ports, calls } = makePorts();
    expect(await handleUnlockTrip(req(undefined, { method: 'GET' }), ports)).toEqual({ status: 405, body: { error: 'invalid_input' } });
    expect(calls).toEqual([]);
  });

  it.each([null, 'jwt', 'Basic jwt', 'Bearer '])('rejects authorization %p with 401', async (authorization) => {
    const { ports, calls } = makePorts();
    expect(await handleUnlockTrip(req(undefined, { authorization }), ports)).toEqual({ status: 401, body: { error: 'unauthorized' } });
    expect(calls).toEqual([]);
  });

  it('401 for an invalid token, 500 when authentication fails', async () => {
    expect(await handleUnlockTrip(req(), makePorts({ authenticate: async () => ({ kind: 'invalid' }) }).ports)).toEqual({
      status: 401,
      body: { error: 'unauthorized' },
    });
    expect(await handleUnlockTrip(req(), makePorts({ authenticate: boom }).ports)).toEqual({ status: 500, body: { error: 'upstream_failed' } });
  });

  it.each([undefined, {}, { tripId: 'nope' }])('rejects body %j with 400', async (body) => {
    const { ports, calls } = makePorts();
    expect(await handleUnlockTrip({ ...req(), body }, ports)).toEqual({ status: 400, body: { error: 'invalid_input' } });
    expect(calls).toEqual(['authenticate']);
  });

  it('500 when the trip lookup fails', async () => {
    expect(await handleUnlockTrip(req(), makePorts({ tripOwner: boom }).ports)).toEqual({ status: 500, body: { error: 'upstream_failed' } });
  });

  it("someone else's trip and a missing trip give identical answers and never reach RevenueCat", async () => {
    const other = makePorts({ tripOwner: async () => 'u2' });
    const missing = makePorts({ tripOwner: async () => null });
    const a = await handleUnlockTrip(req(), other.ports);
    const b = await handleUnlockTrip(req(), missing.ports);
    expect(a).toEqual({ status: 403, body: { error: 'forbidden' } });
    expect(b).toEqual(a);
    for (const { calls } of [other, missing]) {
      expect(calls.some((c) => c.startsWith('listPurchases') || c.startsWith('saveUnlock') || c === 'isUnlocked')).toBe(false);
    }
  });
});

describe('handleUnlockTrip — already unlocked', () => {
  it('answers already_unlocked without asking RevenueCat', async () => {
    const { ports, calls } = makePorts({ isUnlocked: async () => true });
    expect(await handleUnlockTrip(req(), ports)).toEqual({ status: 200, body: { status: 'already_unlocked' } });
    expect(calls.some((c) => c.startsWith('listPurchases'))).toBe(false);
  });

  it('500 when the unlock lookup fails', async () => {
    expect(await handleUnlockTrip(req(), makePorts({ isUnlocked: boom }).ports)).toEqual({ status: 500, body: { error: 'upstream_failed' } });
  });
});

describe('handleUnlockTrip — purchases', () => {
  it('unlocks with the purchase, user id from the token', async () => {
    const { ports, calls, saved } = makePorts();
    expect(await handleUnlockTrip(req(), ports)).toEqual({ status: 200, body: { status: 'unlocked' } });
    expect(saved).toEqual([{ transactionId: 'tx-1', tripId: TRIP_A, userId: 'u1', isSandbox: false }]);
    expect(calls).toContain('listPurchases:u1');
  });

  it('ignores a userId in the body', async () => {
    const { ports, calls, saved } = makePorts();
    await handleUnlockTrip(req({ tripId: TRIP_A, userId: 'attacker' }), ports);
    expect(calls).toContain('listPurchases:u1');
    expect(calls.join()).not.toContain('attacker');
    expect(saved[0]!.userId).toBe('u1');
  });

  it('no purchase → no_purchase after checking the unlock again', async () => {
    const { ports, calls } = makePorts({ listPurchases: async () => [] });
    expect(await handleUnlockTrip(req(), ports)).toEqual({ status: 200, body: { status: 'no_purchase' } });
    expect(calls.filter((c) => c === 'isUnlocked')).toHaveLength(2);
  });

  it('only used purchases → no_purchase', async () => {
    const { ports, calls } = makePorts({
      listPurchases: async () => [P1, P2],
      saveUnlock: async (input) => (calls.push(`saveUnlock:${input.transactionId}`), 'transaction_used'),
    });
    expect(await handleUnlockTrip(req(), ports)).toEqual({ status: 200, body: { status: 'no_purchase' } });
    expect(calls.filter((c) => c.startsWith('saveUnlock'))).toEqual(['saveUnlock:tx-1', 'saveUnlock:tx-2']);
  });

  it('first used, second free → the second is saved', async () => {
    const saved: string[] = [];
    const { ports } = makePorts({
      listPurchases: async () => [P1, P2],
      saveUnlock: async ({ transactionId }) => (saved.push(transactionId), transactionId === 'tx-1' ? 'transaction_used' : 'saved'),
    });
    expect(await handleUnlockTrip(req(), ports)).toEqual({ status: 200, body: { status: 'unlocked' } });
    expect(saved).toEqual(['tx-1', 'tx-2']);
  });

  it('uses the oldest purchase first even when the list is unordered', async () => {
    const { ports, saved } = makePorts({ listPurchases: async () => [P2, P1] });
    await handleUnlockTrip(req(), ports);
    expect(saved.map((s) => s.transactionId)).toEqual(['tx-1']);
  });

  it('trip_unlocked → already_unlocked and stops', async () => {
    const tried: string[] = [];
    const { ports } = makePorts({ listPurchases: async () => [P1, P2], saveUnlock: async (i) => (tried.push(i.transactionId), 'trip_unlocked') });
    expect(await handleUnlockTrip(req(), ports)).toEqual({ status: 200, body: { status: 'already_unlocked' } });
    expect(tried).toEqual(['tx-1']);
  });

  it('trip_gone → 403 forbidden and stops', async () => {
    const tried: string[] = [];
    const { ports } = makePorts({ listPurchases: async () => [P1, P2], saveUnlock: async (i) => (tried.push(i.transactionId), 'trip_gone') });
    expect(await handleUnlockTrip(req(), ports)).toEqual({ status: 403, body: { error: 'forbidden' } });
    expect(tried).toEqual(['tx-1']);
  });

  it('500 when saving fails', async () => {
    expect(await handleUnlockTrip(req(), makePorts({ saveUnlock: boom }).ports)).toEqual({ status: 500, body: { error: 'upstream_failed' } });
  });

  it('500 when the final unlock check fails', async () => {
    let n = 0;
    const { ports } = makePorts({
      listPurchases: async () => [],
      isUnlocked: async () => {
        n += 1;
        if (n === 2) throw new Error('down');
        return false;
      },
    });
    expect(await handleUnlockTrip(req(), ports)).toEqual({ status: 500, body: { error: 'upstream_failed' } });
  });

  it('final check true → already_unlocked', async () => {
    let n = 0;
    const { ports } = makePorts({ listPurchases: async () => [], isUnlocked: async () => (n += 1) === 2 });
    expect(await handleUnlockTrip(req(), ports)).toEqual({ status: 200, body: { status: 'already_unlocked' } });
  });

  it('RevenueCat outage → 503 with nothing saved, then a retry succeeds', async () => {
    let down = true;
    const { ports, saved } = makePorts({
      listPurchases: async () => {
        if (down) throw new Error('rc down');
        return [P1];
      },
    });
    expect(await handleUnlockTrip(req(), ports)).toEqual({ status: 503, body: { error: 'upstream_failed' } });
    expect(saved).toEqual([]);
    down = false;
    expect(await handleUnlockTrip(req(), ports)).toEqual({ status: 200, body: { status: 'unlocked' } });
  });
});

describe('handleUnlockTrip — sandbox', () => {
  it('ignores a sandbox purchase by default', async () => {
    const { ports, saved } = makePorts({ listPurchases: async () => [SANDBOX] });
    expect(await handleUnlockTrip(req(), ports)).toEqual({ status: 200, body: { status: 'no_purchase' } });
    expect(saved).toEqual([]);
  });

  it('uses a sandbox purchase when allowed and passes is_sandbox through', async () => {
    const { ports, saved } = makePorts({ sandboxStores: ['app_store'], listPurchases: async () => [SANDBOX] });
    expect(await handleUnlockTrip(req(), ports)).toEqual({ status: 200, body: { status: 'unlocked' } });
    expect(saved).toEqual([{ transactionId: 'tx-sb', tripId: TRIP_A, userId: 'u1', isSandbox: true }]);
  });

  it('accepts a production purchase with an empty list', async () => {
    const { ports, saved } = makePorts({ sandboxStores: [], listPurchases: async () => [P1] });
    expect(await handleUnlockTrip(req(), ports)).toEqual({ status: 200, body: { status: 'unlocked' } });
    expect(saved.map((s) => s.transactionId)).toEqual(['tx-1']);
  });

  it.each([[[]], [['test_store']]])('rejects an app_store sandbox purchase with list %j', async (sandboxStores) => {
    const { ports, saved } = makePorts({ sandboxStores, listPurchases: async () => [SANDBOX] });
    expect(await handleUnlockTrip(req(), ports)).toEqual({ status: 200, body: { status: 'no_purchase' } });
    expect(saved).toEqual([]);
  });

  it('rejects a test_store purchase with only app_store on the list, accepts it with test_store', async () => {
    const appOnly = makePorts({ sandboxStores: ['app_store'], listPurchases: async () => [TEST_STORE] });
    expect(await handleUnlockTrip(req(), appOnly.ports)).toEqual({ status: 200, body: { status: 'no_purchase' } });
    expect(appOnly.saved).toEqual([]);
    const testStore = makePorts({ sandboxStores: ['test_store'], listPurchases: async () => [TEST_STORE] });
    expect(await handleUnlockTrip(req(), testStore.ports)).toEqual({ status: 200, body: { status: 'unlocked' } });
    expect(testStore.saved).toEqual([{ transactionId: 'tx-ts', tripId: TRIP_A, userId: 'u1', isSandbox: true }]);
  });

  it('rejects a test_store purchase marked not sandbox when the list is empty', async () => {
    const { ports, saved } = makePorts({ listPurchases: async () => [{ ...TEST_STORE, isSandbox: false }] });
    expect(await handleUnlockTrip(req(), ports)).toEqual({ status: 200, body: { status: 'no_purchase' } });
    expect(saved).toEqual([]);
  });

  it('a mix takes the production purchase by default, even when the sandbox one is older', async () => {
    const { ports, saved } = makePorts({ listPurchases: async () => [SANDBOX, P1] });
    await handleUnlockTrip(req(), ports);
    expect(saved.map((s) => s.transactionId)).toEqual(['tx-1']);
  });
});

describe('parseSandboxStores', () => {
  it.each([
    [undefined, []],
    ['', []],
    ['   ', []],
    [' app_store ', ['app_store']],
    ['app_store, test_store', ['app_store', 'test_store']],
    [' ,app_store,, test_store , ', ['app_store', 'test_store']],
  ])('%p → %j', (value, expected) => {
    expect(parseSandboxStores(value)).toEqual(expected);
  });
});

describe('handleUnlockTrip — concurrency', () => {
  const run = (store: ReturnType<typeof fakeStore>, purchases: TripPurchase[], tripIds: string[]) => {
    const { ports } = makePorts({ listPurchases: async () => purchases, isUnlocked: store.isUnlocked, saveUnlock: store.saveUnlock });
    return Promise.all(tripIds.map((tripId) => handleUnlockTrip(req({ tripId }), ports)));
  };
  const statuses = (results: { body: unknown }[]) => results.map((r) => (r.body as { status: string }).status).sort();

  it('two trips, one purchase → one unlocked, one no_purchase', async () => {
    const store = fakeStore();
    expect(statuses(await run(store, [P1], [TRIP_A, TRIP_B]))).toEqual(['no_purchase', 'unlocked']);
    expect(store.byTransaction.size).toBe(1);
  });

  it('the same trip twice, one purchase → one unlocked, one already_unlocked', async () => {
    expect(statuses(await run(fakeStore(), [P1], [TRIP_A, TRIP_A]))).toEqual(['already_unlocked', 'unlocked']);
  });

  it('the same trip twice, two purchases → only one purchase spent', async () => {
    const store = fakeStore();
    expect(statuses(await run(store, [P1, P2], [TRIP_A, TRIP_A]))).toEqual(['already_unlocked', 'unlocked']);
    expect([...store.byTransaction.keys()]).toEqual(['tx-1']);
  });

  it('two trips, two purchases → both unlocked', async () => {
    const store = fakeStore();
    expect(statuses(await run(store, [P1, P2], [TRIP_A, TRIP_B]))).toEqual(['unlocked', 'unlocked']);
    expect(new Set(store.byTransaction.values())).toEqual(new Set([TRIP_A, TRIP_B]));
  });
});

describe('handleUnlockTrip — response contract', () => {
  const cases: [string, Parameters<typeof handleUnlockTrip>[0], Partial<UnlockTripPorts>][] = [
    ['unlocked', req(), {}],
    ['already_unlocked', req(), { isUnlocked: async () => true }],
    ['no_purchase', req(), { listPurchases: async () => [] }],
    ['405', req(undefined, { method: 'GET' }), {}],
    ['401', req(undefined, { authorization: null }), {}],
    ['400', req({}), {}],
    ['403', req(), { tripOwner: async () => null }],
    ['500', req(), { saveUnlock: boom }],
    ['503', req(), { listPurchases: boom }],
  ];

  it.each(cases)('%s body matches the schema of its status', async (_, request, overrides) => {
    const { status, body } = await handleUnlockTrip(request, makePorts(overrides).ports);
    const schema = status === 200 ? UnlockTripResponseSchema : UnlockTripErrorSchema;
    expect(schema.safeParse(body).success).toBe(true);
  });
});
