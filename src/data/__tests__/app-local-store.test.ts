const mockDb = { name: 'db' };
jest.mock('@/data/local-db', () => ({ openLocalDb: jest.fn(async () => mockDb) }));
const mockPurge = jest.fn(async (_now: string) => {});
jest.mock('@/data/local-store', () => ({
  createLocalStore: jest.fn((db: unknown) => ({ store: db, purgeExpiredPlaceLocations: mockPurge })),
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const load = () => require('@/data/app-local-store') as typeof import('@/data/app-local-store');
const opened = () => (require('@/data/local-db') as typeof import('@/data/local-db')).openLocalDb;
/* eslint-enable @typescript-eslint/no-require-imports */

// The store is a module-level singleton: every test starts with a fresh module.
beforeEach(() => {
  jest.resetModules();
  mockPurge.mockClear();
});

describe('appLocalStore', () => {
  it('is the SQLite store of the device, opened once for the whole app', async () => {
    const first = load().appLocalStore();
    const second = load().appLocalStore();

    expect(second).toBe(first);
    await expect(first).resolves.toEqual({ store: mockDb, purgeExpiredPlaceLocations: expect.any(Function) });
    expect(opened()).toHaveBeenCalledTimes(1);
  });

  it('does not keep a failed open: the next call opens again (a locked or full disk can recover)', async () => {
    jest.mocked(opened()).mockRejectedValueOnce(new Error('database is locked'));

    const failed = load().appLocalStore();
    await expect(failed).rejects.toThrow('database is locked');

    const retried = load().appLocalStore();
    expect(retried).not.toBe(failed);
    await expect(retried).resolves.toEqual({ store: mockDb, purgeExpiredPlaceLocations: expect.any(Function) });
    expect(load().appLocalStore()).toBe(retried);
    expect(opened()).toHaveBeenCalledTimes(2);
  });

  it('purges expired place coordinates once, when the store is opened (plan-offline)', async () => {
    await load().appLocalStore();
    await load().appLocalStore();

    expect(mockPurge).toHaveBeenCalledTimes(1);
    expect(Date.parse(mockPurge.mock.calls[0][0])).not.toBeNaN();
  });

  it('opens the store even when the purge fails (plan-offline)', async () => {
    mockPurge.mockRejectedValueOnce(new Error('disk I/O error'));

    await expect(load().appLocalStore()).resolves.toEqual({ store: mockDb, purgeExpiredPlaceLocations: expect.any(Function) });
  });
});
