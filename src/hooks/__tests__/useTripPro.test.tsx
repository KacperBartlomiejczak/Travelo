import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import type { PurchasesPackage } from 'react-native-purchases';

import { fetchAppTripUnlocked, unlockAppTrip } from '@/data/app-trip-unlock';
import { startNewUserEpoch } from '@/data/local-store';
import { buyPackage, buySubscription, fetchProPackages } from '@/data/purchases';
import { TripPlanCallError, type TripPlanErrorKind } from '@/data/trip-plan';
import { tripUnlockKey, useBuyTripPro, useProPackages, useSubscribe, useTripPro, type SubscribeOutcome, type TripProOutcome } from '@/hooks/useTripPro';
import type { UnlockTripResponse } from '@/schemas';
import { monthlyPackageFixture, oneTripPackageFixture, yearlyPackageFixture } from '@/test/mock-purchases';
import { reopenUserEpoch } from '@/test/user-epoch';

jest.mock('@/data/app-trip-unlock', () => ({ fetchAppTripUnlocked: jest.fn(), unlockAppTrip: jest.fn() }));
jest.mock('@/data/purchases', () => ({ fetchProPackages: jest.fn(), buyPackage: jest.fn(), buySubscription: jest.fn() }));
let mockOffline = false;
jest.mock('@/providers/BudgetSync', () => ({ useIsOffline: () => mockOffline }));
// The RevenueCat status: null until it answered for this session.
let mockPro: boolean | null = false;
let mockConfirmed = true;
jest.mock('@/providers/Purchases', () => ({ useIsPro: () => mockPro === true, useProStatus: () => mockPro, useIsProIdentityConfirmed: () => mockConfirmed }));

const TRIP_ID = '9d3c1b2a-0f4e-4d5c-8b6a-7e8f9a0b1c2d';
const OTHER_TRIP_ID = '22222222-2222-4222-8222-222222222222';
const THIRD_TRIP_ID = '33333333-3333-4333-8333-333333333333';

const readMock = jest.mocked(fetchAppTripUnlocked);
const unlockMock = jest.mocked(unlockAppTrip);
const packagesMock = jest.mocked(fetchProPackages);
const storeMock = jest.mocked(buyPackage);
const subscribeMock = jest.mocked(buySubscription);
const PACKAGES = { oneTrip: oneTripPackageFixture, monthly: monthlyPackageFixture, yearly: yearlyPackageFixture };

type Status = UnlockTripResponse['status'];
const failure = (kind: TripPlanErrorKind) => new TripPlanCallError(kind, 'boom');
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const advance = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
/** useTripPro and useBuyTripPro of one trip, as the trip screen and its sheet use them. */
const render = (tripId = TRIP_ID) =>
  renderHook(({ id }: { id: string }) => ({ pro: useTripPro(id), purchase: useBuyTripPro(id) }), { wrapper, initialProps: { id: tripId } });
type Rendered = Awaited<ReturnType<typeof render>>;
const buy = async (rendered: Rendered, pkg: PurchasesPackage | null = oneTripPackageFixture) => {
  let outcome: TripProOutcome | undefined;
  await act(async () => {
    outcome = await rendered.result.current.purchase.buy(pkg);
  });
  return outcome;
};
/** Server answers in order; after the last one, 'no_purchase'. */
const unlockAnswers = (...answers: (Status | Error)[]) =>
  answers.forEach((answer) => (answer instanceof Error ? unlockMock.mockRejectedValueOnce(answer) : unlockMock.mockResolvedValueOnce(answer)));
const unlockTrips = () => unlockMock.mock.calls.map(([tripId]) => tripId);

beforeEach(() => {
  jest.useFakeTimers();
  // Library defaults (retry 3, refetch on focus/reconnect, gc 5 min): the hooks must set their own.
  client = new QueryClient();
  mockOffline = false;
  mockPro = false;
  mockConfirmed = true;
  readMock.mockReset().mockResolvedValue(false);
  unlockMock.mockReset().mockResolvedValue('no_purchase');
  packagesMock.mockReset().mockResolvedValue(PACKAGES);
  storeMock.mockReset().mockResolvedValue('purchased');
  subscribeMock.mockReset().mockResolvedValue('purchased');
});
afterEach(async () => {
  await cleanup();
  client.clear();
  await advance(0);
  jest.useRealTimers();
});

describe('useTripPro', () => {
  it('keys the read by trip', () => {
    expect(tripUnlockKey(TRIP_ID)).toEqual(['trip-unlock', TRIP_ID]);
  });

  it('a subscriber is "pro" without asking the database', async () => {
    mockPro = true;
    const { result } = await render();
    await advance(0);
    expect(result.current.pro).toBe('pro');
    expect(readMock).not.toHaveBeenCalled();
  });

  it('a locked trip is "unknown" while RevenueCat has not answered, then follows its answer', async () => {
    mockPro = null;
    const rendered = await render();
    await advance(0);
    expect(rendered.result.current.pro).toBe('unknown');
    mockPro = true;
    await rendered.rerender({ id: TRIP_ID });
    expect(rendered.result.current.pro).toBe('pro');
    mockPro = false;
    await rendered.rerender({ id: TRIP_ID });
    await advance(0);
    expect(rendered.result.current.pro).toBe('free');
  });

  it('an unlocked trip is "pro" while RevenueCat has not answered', async () => {
    mockPro = null;
    readMock.mockResolvedValue(true);
    const { result } = await render();
    await advance(0);
    expect(result.current.pro).toBe('pro');
  });

  it('an unlocked trip is "pro", a locked one "free"', async () => {
    readMock.mockImplementation(async (tripId: string) => tripId === TRIP_ID);
    const a = await render(TRIP_ID);
    const b = await render(OTHER_TRIP_ID);
    await advance(0);
    expect(a.result.current.pro).toBe('pro');
    expect(b.result.current.pro).toBe('free');
    expect(readMock.mock.calls.map(([tripId]) => tripId).sort()).toEqual([TRIP_ID, OTHER_TRIP_ID].sort());
  });

  it('is "unknown" while reading, so an unlocked trip never flashes locks', async () => {
    readMock.mockReturnValue(new Promise(() => {}));
    const { result } = await render();
    await advance(1000);
    expect(result.current.pro).toBe('unknown');
  });

  it.each([['offline'], ['failed']] as const)('a failed read (%s) is "unknown" and is not retried by itself', async (kind) => {
    readMock.mockRejectedValue(failure(kind));
    const { result } = await render();
    await advance(10_000);
    expect(result.current.pro).toBe('unknown');
    expect(readMock).toHaveBeenCalledTimes(1);
  });

  it('a "free" answer is read again on mount and kept when that read fails', async () => {
    const first = await render();
    await advance(0);
    expect(first.result.current.pro).toBe('free');
    await first.unmount();
    readMock.mockRejectedValue(failure('offline'));
    const second = await render();
    await advance(0);
    expect(readMock).toHaveBeenCalledTimes(2);
    expect(second.result.current.pro).toBe('free');
  });

  it('a "pro" answer is never read again', async () => {
    readMock.mockResolvedValue(true);
    const first = await render();
    await advance(0);
    await first.unmount();
    const second = await render();
    await advance(0);
    expect(second.result.current.pro).toBe('pro');
    expect(readMock).toHaveBeenCalledTimes(1);
  });

  it('an unlocked trip is not read again on reconnect', async () => {
    readMock.mockResolvedValue(true);
    const rendered = await render();
    await advance(0);
    mockOffline = true;
    await rendered.rerender({ id: TRIP_ID });
    mockOffline = false;
    await rendered.rerender({ id: TRIP_ID });
    await advance(0);
    expect(rendered.result.current.pro).toBe('pro');
    expect(readMock).toHaveBeenCalledTimes(1);
  });

  it('reads again when the connection comes back', async () => {
    mockOffline = true;
    readMock.mockRejectedValueOnce(failure('offline')).mockResolvedValue(true);
    const rendered = await render();
    await advance(0);
    expect(rendered.result.current.pro).toBe('unknown');
    mockOffline = false;
    await rendered.rerender({ id: TRIP_ID });
    await advance(0);
    expect(readMock).toHaveBeenCalledTimes(2);
    expect(rendered.result.current.pro).toBe('pro');
  });
});

describe('useProPackages', () => {
  const renderPackages = (source: 'trip' | 'settings' = 'trip', enabled = true) =>
    renderHook(({ on }: { on: boolean }) => useProPackages(source, on), { wrapper, initialProps: { on: enabled } });

  it('gives the packages of the source, for their prices', async () => {
    const { result } = await renderPackages('trip');
    await advance(0);
    expect(result.current.data).toBe(PACKAGES);
    expect(packagesMock.mock.calls).toEqual([['trip']]);
  });

  it('reads the Settings offering separately from the trip one', async () => {
    const settings = { oneTrip: null, monthly: monthlyPackageFixture, yearly: yearlyPackageFixture };
    packagesMock.mockImplementation(async (source) => (source === 'trip' ? PACKAGES : settings));
    const trip = await renderPackages('trip');
    const account = await renderPackages('settings');
    await advance(0);
    expect(trip.result.current.data).toBe(PACKAGES);
    expect(account.result.current.data).toBe(settings);
  });

  it('is null when the store has no such offering', async () => {
    packagesMock.mockResolvedValue(null);
    const { result } = await renderPackages();
    await advance(0);
    expect(result.current.data).toBeNull();
  });

  it('reads nothing while not enabled, and reads once enabled', async () => {
    const rendered = await renderPackages('trip', false);
    await advance(1000);
    expect(packagesMock).not.toHaveBeenCalled();
    await rendered.rerender({ on: true });
    await advance(0);
    expect(packagesMock).toHaveBeenCalledTimes(1);
  });

  it('a failure is not retried by itself, but again when the connection comes back', async () => {
    mockOffline = true;
    packagesMock.mockRejectedValueOnce(new Error('network')).mockResolvedValue(PACKAGES);
    const rendered = await renderPackages();
    await advance(10_000);
    expect(packagesMock).toHaveBeenCalledTimes(1);
    expect(rendered.result.current.data).toBeUndefined();
    expect(rendered.result.current.isError).toBe(true);
    mockOffline = false;
    await rendered.rerender({ on: true });
    await advance(0);
    expect(packagesMock).toHaveBeenCalledTimes(2);
    expect(rendered.result.current.data).toBe(PACKAGES);
  });

  it('is read even while the phone says it is offline (the SDK decides)', async () => {
    mockOffline = true;
    await renderPackages();
    await advance(0);
    expect(packagesMock).toHaveBeenCalledTimes(1);
  });

  it('packages already read are not read again on reconnect', async () => {
    const rendered = await renderPackages();
    await advance(0);
    mockOffline = true;
    await rendered.rerender({ on: true });
    mockOffline = false;
    await rendered.rerender({ on: true });
    await advance(0);
    expect(packagesMock).toHaveBeenCalledTimes(1);
  });
});

describe('useBuyTripPro: before any payment', () => {
  it('logs no error when it mounts (the waiting flag has no query function)', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    await render();
    await advance(0);
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it.each([
    ['offline', (): void => void (mockOffline = true)],
    ['unconfirmed', (): void => void (mockConfirmed = false)],
  ] as const)('is "%s" without calling the server or the store', async (outcome, arrange) => {
    arrange();
    const rendered = await render();
    expect(await buy(rendered)).toBe(outcome);
    expect(unlockMock).not.toHaveBeenCalled();
    expect(packagesMock).not.toHaveBeenCalled();
    expect(storeMock).not.toHaveBeenCalled();
  });

  it.each([['unlocked'], ['already_unlocked']] as const)('an earlier payment the server uses (%s) unlocks without the store', async (status) => {
    unlockAnswers(status);
    const rendered = await render();
    expect(await buy(rendered)).toBe('unlocked');
    expect(unlockTrips()).toEqual([TRIP_ID]);
    expect(storeMock).not.toHaveBeenCalled();
    expect(rendered.result.current.pro).toBe('pro');
  });

  it.each([
    ['offline', 'offline'],
    ['failed', 'failed'],
    ['unauthorized', 'failed'],
    ['forbidden', 'failed'],
  ] as const)('a first server call failing with %s is "%s" and never opens the store', async (kind, outcome) => {
    unlockAnswers(failure(kind));
    const rendered = await render();
    expect(await buy(rendered)).toBe(outcome);
    expect(packagesMock).not.toHaveBeenCalled();
    expect(storeMock).not.toHaveBeenCalled();
    expect(rendered.result.current.purchase.paymentWaiting).toBe(false);
  });
});

describe('useBuyTripPro: the store', () => {
  it('buys exactly the package the user saw, and reads no packages itself', async () => {
    const seen = { ...oneTripPackageFixture, identifier: 'seen' } as PurchasesPackage;
    const rendered = await render();
    await buy(rendered, seen);
    expect(storeMock.mock.calls).toEqual([[seen]]);
    expect(packagesMock).not.toHaveBeenCalled();
  });

  it('with no package is "unavailable" when the server also has no payment, and the store stays shut', async () => {
    const rendered = await render();
    expect(await buy(rendered, null)).toBe('unavailable');
    expect(unlockMock).toHaveBeenCalledTimes(1);
    expect(storeMock).not.toHaveBeenCalled();
    expect(rendered.result.current.purchase.paymentWaiting).toBe(false);
  });

  it('with no package a payment the server uses still unlocks (a waiting payment needs no package)', async () => {
    unlockAnswers('unlocked');
    const rendered = await render();
    expect(await buy(rendered, null)).toBe('unlocked');
    expect(storeMock).not.toHaveBeenCalled();
    expect(rendered.result.current.pro).toBe('pro');
  });

  it('with no package and a payment waiting: "unrecorded" while the server has none, "unlocked" once it records it', async () => {
    unlockAnswers('no_purchase', 'no_purchase', 'no_purchase', 'unlocked');
    const rendered = await render();
    expect(await buy(rendered)).toBe('unrecorded');
    expect(await buy(rendered, null)).toBe('unrecorded');
    expect(await buy(rendered, null)).toBe('unlocked');
    expect(storeMock).toHaveBeenCalledTimes(1);
    expect(rendered.result.current.purchase.paymentWaiting).toBe(false);
  });

  it.each([['cancelled'], ['pending']] as const)('a %s purchase is that outcome and calls the server no more', async (outcome) => {
    storeMock.mockResolvedValue(outcome);
    const rendered = await render();
    expect(await buy(rendered)).toBe(outcome);
    expect(unlockMock).toHaveBeenCalledTimes(1);
    expect(rendered.result.current.purchase.paymentWaiting).toBe(false);
    expect(rendered.result.current.pro).toBe('free');
  });

  it('a store error is "failed"', async () => {
    storeMock.mockRejectedValue(new Error('store problem'));
    const rendered = await render();
    expect(await buy(rendered)).toBe('failed');
    expect(unlockMock).toHaveBeenCalledTimes(1);
  });
});

describe('useBuyTripPro: after paying', () => {
  it('calls the server, then the store, then the server, and unlocks', async () => {
    unlockAnswers('no_purchase', 'unlocked');
    const rendered = await render();
    expect(await buy(rendered)).toBe('unlocked');
    expect(unlockTrips()).toEqual([TRIP_ID, TRIP_ID]);
    const [first, second] = unlockMock.mock.invocationCallOrder;
    const store = storeMock.mock.invocationCallOrder[0];
    expect(first).toBeLessThan(store!);
    expect(store).toBeLessThan(second!);
    expect(rendered.result.current.pro).toBe('pro');
    expect(rendered.result.current.purchase.paymentWaiting).toBe(false);
  });

  it.each([
    ['the server call fails', failure('offline')],
    ['the server sees no payment', 'no_purchase'],
  ] as const)('paid but not recorded when %s: the payment waits', async (_label, answer) => {
    unlockAnswers('no_purchase', answer);
    const rendered = await render();
    expect(await buy(rendered)).toBe('unrecorded');
    expect(rendered.result.current.purchase.paymentWaiting).toBe(true);
    expect(rendered.result.current.pro).toBe('free');
  });

  it('remembers the payment before the server is asked to record it', async () => {
    const record = deferred<Status>();
    unlockMock.mockResolvedValueOnce('no_purchase').mockReturnValueOnce(record.promise);
    const rendered = await render();
    let outcome: Promise<TripProOutcome> | undefined;
    await act(async () => {
      outcome = rendered.result.current.purchase.buy(oneTripPackageFixture);
    });
    // TanStack delivers the product read and cache updates on setTimeout(0), a fake timer here.
    await advance(0);
    expect(unlockMock).toHaveBeenCalledTimes(2);
    expect(rendered.result.current.purchase.paymentWaiting).toBe(true);
    await act(async () => record.resolve('unlocked'));
    await expect(outcome).resolves.toBe('unlocked');
    expect(rendered.result.current.purchase.paymentWaiting).toBe(false);
  });

  it('a waiting payment is never paid twice: the next tap asks the server only', async () => {
    unlockAnswers('no_purchase', 'no_purchase');
    const rendered = await render();
    expect(await buy(rendered)).toBe('unrecorded');
    expect(await buy(rendered)).toBe('unrecorded');
    expect(unlockMock).toHaveBeenCalledTimes(3);
    expect(storeMock).toHaveBeenCalledTimes(1);
  });

  it('the waiting payment survives closing the sheet', async () => {
    unlockAnswers('no_purchase', 'no_purchase');
    const first = await render();
    await buy(first);
    await first.unmount();
    await advance(60 * 60_000);
    const second = await render();
    expect(second.result.current.purchase.paymentWaiting).toBe(true);
    expect(await buy(second)).toBe('unrecorded');
    expect(unlockMock).toHaveBeenCalledTimes(3);
    expect(storeMock).toHaveBeenCalledTimes(1);
  });

  it('the waiting payment blocks the store for another trip too', async () => {
    unlockAnswers('no_purchase', 'no_purchase');
    const first = await render(TRIP_ID);
    await buy(first);
    const other = await render(OTHER_TRIP_ID);
    expect(other.result.current.purchase.paymentWaiting).toBe(true);
    expect(await buy(other)).toBe('unrecorded');
    expect(unlockTrips()).toEqual([TRIP_ID, TRIP_ID, OTHER_TRIP_ID]);
    expect(storeMock).toHaveBeenCalledTimes(1);
  });

  it('the waiting payment, once used, frees the store for the next trip', async () => {
    unlockAnswers('no_purchase', 'no_purchase', 'unlocked', 'no_purchase', 'unlocked');
    const first = await render(TRIP_ID);
    await buy(first);
    const other = await render(OTHER_TRIP_ID);
    expect(await buy(other)).toBe('unlocked');
    expect(storeMock).toHaveBeenCalledTimes(1);
    expect(other.result.current.purchase.paymentWaiting).toBe(false);
    expect(first.result.current.pro).toBe('free');
    const third = await render(THIRD_TRIP_ID);
    expect(await buy(third)).toBe('unlocked');
    expect(storeMock).toHaveBeenCalledTimes(2);
    expect(unlockTrips()).toEqual([TRIP_ID, TRIP_ID, OTHER_TRIP_ID, THIRD_TRIP_ID, THIRD_TRIP_ID]);
  });

  it('an already unlocked trip uses no payment, so the payment keeps waiting', async () => {
    unlockAnswers('no_purchase', 'no_purchase', 'already_unlocked', 'no_purchase');
    const first = await render(TRIP_ID);
    await buy(first);
    const other = await render(OTHER_TRIP_ID);
    expect(await buy(other)).toBe('unlocked');
    expect(other.result.current.purchase.paymentWaiting).toBe(true);
    const third = await render(THIRD_TRIP_ID);
    expect(await buy(third)).toBe('unrecorded');
    expect(storeMock).toHaveBeenCalledTimes(1);
  });

  it('a payment recorded for its own trip but answered too late is no longer waiting', async () => {
    unlockAnswers('no_purchase', failure('offline'), 'already_unlocked', 'no_purchase', 'unlocked');
    const paid = await render(TRIP_ID);
    expect(await buy(paid)).toBe('unrecorded');
    expect(await buy(paid)).toBe('unlocked');
    expect(paid.result.current.purchase.paymentWaiting).toBe(false);
    const later = await render(THIRD_TRIP_ID);
    expect(await buy(later)).toBe('unlocked');
    expect(storeMock).toHaveBeenCalledTimes(2);
  });

  it('the waiting payment survives the cache being marked stale', async () => {
    unlockAnswers('no_purchase', 'no_purchase');
    const rendered = await render();
    await buy(rendered);
    await act(async () => client.invalidateQueries());
    await advance(0);
    expect(rendered.result.current.purchase.paymentWaiting).toBe(true);
    expect(await buy(rendered)).toBe('unrecorded');
    expect(storeMock).toHaveBeenCalledTimes(1);
  });

  it('the waiting payment is forgotten with the cache (the next user)', async () => {
    unlockAnswers('no_purchase', 'no_purchase');
    const first = await render();
    await buy(first);
    await first.unmount();
    await act(async () => client.clear());
    const second = await render();
    expect(second.result.current.purchase.paymentWaiting).toBe(false);
    unlockAnswers('no_purchase', 'unlocked');
    expect(await buy(second)).toBe('unlocked');
    expect(storeMock).toHaveBeenCalledTimes(2);
  });
});

describe('useBuyTripPro: a payment that another trip may have used', () => {
  // The server uses the oldest unused payment for ANY unlock, so a lost answer for trip B can hide that A's payment is gone.
  it('B\'s lost answer: the retry for B says already_unlocked and the payment is no longer waiting, so the store opens again', async () => {
    unlockAnswers('no_purchase', failure('offline'), failure('failed'), 'already_unlocked', 'no_purchase', 'unlocked');
    const tripA = await render(TRIP_ID);
    expect(await buy(tripA)).toBe('unrecorded');
    const tripB = await render(OTHER_TRIP_ID);
    expect(await buy(tripB)).toBe('failed');
    expect(tripB.result.current.purchase.paymentWaiting).toBe(true);
    expect(await buy(tripB)).toBe('unlocked');
    expect(tripB.result.current.purchase.paymentWaiting).toBe(false);
    const tripC = await render(THIRD_TRIP_ID);
    expect(await buy(tripC)).toBe('unlocked');
    expect(storeMock).toHaveBeenCalledTimes(2);
  });

  it('A paid, the answer was lost; then B\'s call fails; then A answers already_unlocked: no longer waiting', async () => {
    unlockAnswers('no_purchase', failure('offline'), failure('failed'), 'already_unlocked');
    const tripA = await render(TRIP_ID);
    await buy(tripA);
    const tripB = await render(OTHER_TRIP_ID);
    await buy(tripB);
    expect(await buy(tripA)).toBe('unlocked');
    expect(tripA.result.current.purchase.paymentWaiting).toBe(false);
  });

  it('"unlocked" for any trip uses the payment up, whatever the list holds', async () => {
    unlockAnswers('no_purchase', failure('offline'), failure('failed'), 'unlocked');
    const tripA = await render(TRIP_ID);
    await buy(tripA);
    const tripB = await render(OTHER_TRIP_ID);
    await buy(tripB);
    const tripC = await render(THIRD_TRIP_ID);
    expect(await buy(tripC)).toBe('unlocked');
    expect(tripC.result.current.purchase.paymentWaiting).toBe(false);
  });

  it('already_unlocked for a trip whose first call never failed leaves the payment waiting, and never leads to a second payment', async () => {
    unlockAnswers('no_purchase', failure('offline'), failure('failed'), 'already_unlocked', 'no_purchase');
    const tripA = await render(TRIP_ID);
    await buy(tripA);
    const tripB = await render(OTHER_TRIP_ID);
    await buy(tripB);
    const tripC = await render(THIRD_TRIP_ID);
    expect(await buy(tripC)).toBe('unlocked');
    expect(tripC.result.current.purchase.paymentWaiting).toBe(true);
    expect(await buy(tripC)).toBe('unrecorded');
    expect(storeMock).toHaveBeenCalledTimes(1);
  });

  describe('the payment was used for a listed trip whose answer was lost', () => {
    const WAITING_KEY = ['trip-pro-payment-waiting'];
    // A paid and the server recorded it, but the answer was lost: the list is [A]. B is another trip the user taps.
    const paidForA = async () => {
      unlockAnswers('no_purchase', failure('offline'));
      const tripA = await render(TRIP_ID);
      expect(await buy(tripA)).toBe('unrecorded');
      return tripA;
    };

    it('A now reads as unlocked: a tap on B is "cancelled", the flag is gone, no store opens; the next tap buys for B once', async () => {
      const tripA = await paidForA();
      readMock.mockImplementation(async (tripId: string) => tripId === TRIP_ID);
      const tripB = await render(OTHER_TRIP_ID);
      unlockAnswers('no_purchase');
      expect(await buy(tripB)).toBe('cancelled');
      expect(tripB.result.current.purchase.paymentWaiting).toBe(false);
      expect(client.getQueryData(tripUnlockKey(TRIP_ID))).toBe(true);
      expect(storeMock).toHaveBeenCalledTimes(1);
      unlockAnswers('no_purchase', 'unlocked');
      expect(await buy(tripB)).toBe('unlocked');
      expect(storeMock).toHaveBeenCalledTimes(2);
      expect(tripB.result.current.pro).toBe('pro');
      await advance(0); // TanStack tells A's observer on a zero-delay timer, a fake one here
      expect(tripA.result.current.pro).toBe('pro');
    });

    it('A reads as locked: "unrecorded", the flag stays, no store opens', async () => {
      await paidForA();
      const tripB = await render(OTHER_TRIP_ID);
      unlockAnswers('no_purchase');
      expect(await buy(tripB)).toBe('unrecorded');
      expect(tripB.result.current.purchase.paymentWaiting).toBe(true);
      expect(client.getQueryData(WAITING_KEY)).toEqual([TRIP_ID]);
      expect(storeMock).toHaveBeenCalledTimes(1);
    });

    it('the read of A fails: the same, never a second payment on doubt', async () => {
      await paidForA();
      // Only A's read fails: B's own read, which a waiting payment now asks for first, answers "locked".
      readMock.mockImplementation(async (tripId: string) => {
        if (tripId === TRIP_ID) throw new Error('read failed');
        return false;
      });
      const tripB = await render(OTHER_TRIP_ID);
      unlockAnswers('no_purchase');
      expect(await buy(tripB)).toBe('unrecorded');
      expect(client.getQueryData(WAITING_KEY)).toEqual([TRIP_ID]);
      expect(storeMock).toHaveBeenCalledTimes(1);
    });

    it('the user changes during the read: "failed", and nothing is written', async () => {
      await paidForA();
      const read = deferred<boolean>();
      readMock.mockReturnValue(read.promise);
      const tripB = await render(OTHER_TRIP_ID);
      unlockAnswers('no_purchase');
      let outcome!: Promise<TripProOutcome>;
      await act(async () => {
        outcome = tripB.result.current.purchase.buy(oneTripPackageFixture);
      });
      await advance(0);
      await act(async () => {
        startNewUserEpoch();
        await reopenUserEpoch();
      });
      await act(async () => read.resolve(true));
      await expect(outcome).resolves.toBe('failed');
      expect(client.getQueryData(WAITING_KEY)).toEqual([TRIP_ID]);
      expect(client.getQueryData(tripUnlockKey(TRIP_ID))).not.toBe(true);
      expect(storeMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('only a trip read as locked may join the list', () => {
    const WAITING_KEY = ['trip-pro-payment-waiting'];
    // The payment was bought for B and its answer was lost: the list is [B]. C is another trip.
    const paidForB = async () => {
      unlockAnswers('no_purchase', failure('offline'));
      const tripB = await render(OTHER_TRIP_ID);
      expect(await buy(tripB)).toBe('unrecorded');
      return tripB;
    };

    it('C was unlocked long ago: a tap on C is "unlocked" without calling unlock-trip, the list stays [B], and B never leads to a second payment', async () => {
      const tripB = await paidForB();
      readMock.mockImplementation(async (tripId: string) => tripId === THIRD_TRIP_ID);
      const tripC = await render(THIRD_TRIP_ID);
      expect(await buy(tripC)).toBe('unlocked');
      expect(unlockTrips()).toEqual([OTHER_TRIP_ID, OTHER_TRIP_ID]);
      expect(client.getQueryData(WAITING_KEY)).toEqual([OTHER_TRIP_ID]);
      expect(client.getQueryData(tripUnlockKey(THIRD_TRIP_ID))).toBe(true);
      unlockAnswers('no_purchase');
      expect(await buy(tripB)).toBe('unrecorded');
      expect(storeMock).toHaveBeenCalledTimes(1);
    });

    it('C reads as locked and its first unlock call fails: C is listed', async () => {
      await paidForB();
      const tripC = await render(THIRD_TRIP_ID);
      unlockAnswers(failure('failed'));
      expect(await buy(tripC)).toBe('failed');
      expect(client.getQueryData(WAITING_KEY)).toEqual([OTHER_TRIP_ID, THIRD_TRIP_ID]);
    });

    it('the read of C fails: "offline", nothing is listed and unlock-trip is not called', async () => {
      await paidForB();
      readMock.mockImplementation(async (tripId: string) => {
        if (tripId === THIRD_TRIP_ID) throw failure('offline');
        return false;
      });
      const tripC = await render(THIRD_TRIP_ID);
      expect(await buy(tripC)).toBe('offline');
      expect(client.getQueryData(WAITING_KEY)).toEqual([OTHER_TRIP_ID]);
      expect(unlockTrips()).toEqual([OTHER_TRIP_ID, OTHER_TRIP_ID]);
    });

    it('nothing waits: the run makes no read of its own', async () => {
      const tripB = await render(OTHER_TRIP_ID);
      await advance(0);
      readMock.mockClear();
      unlockAnswers('unlocked');
      expect(await buy(tripB)).toBe('unlocked');
      expect(readMock).not.toHaveBeenCalled();
    });
  });

  it('a failing first call while nothing waits remembers nothing: a later already_unlocked changes nothing', async () => {
    unlockAnswers(failure('offline'), 'already_unlocked');
    const tripB = await render(OTHER_TRIP_ID);
    expect(await buy(tripB)).toBe('offline');
    expect(await buy(tripB)).toBe('unlocked');
    expect(tripB.result.current.purchase.paymentWaiting).toBe(false);
  });
});

describe('useBuyTripPro: one run at a time', () => {
  it('a tap after the sheet was closed and opened again joins the running purchase', async () => {
    const first = deferred<Status>();
    const second = deferred<Status>();
    unlockMock.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const closed = await render();
    let a: Promise<TripProOutcome> | undefined;
    await act(async () => {
      a = closed.result.current.purchase.buy(oneTripPackageFixture);
    });
    await closed.unmount();
    const reopened = await render();
    let b: Promise<TripProOutcome> | undefined;
    await act(async () => {
      b = reopened.result.current.purchase.buy(oneTripPackageFixture);
    });
    await act(async () => {
      first.resolve('no_purchase');
      second.resolve('no_purchase');
    });
    await advance(0);
    await expect(a).resolves.toBe('unrecorded');
    await expect(b).resolves.toBe('unrecorded');
    expect(unlockMock).toHaveBeenCalledTimes(2);
    expect(storeMock).toHaveBeenCalledTimes(1);
  });

  it('another trip waits for the running purchase and then sees its payment waiting', async () => {
    const first = deferred<Status>();
    unlockMock.mockReturnValueOnce(first.promise);
    const tripA = await render(TRIP_ID);
    const tripB = await render(OTHER_TRIP_ID);
    let a: Promise<TripProOutcome> | undefined;
    let b: Promise<TripProOutcome> | undefined;
    await act(async () => {
      a = tripA.result.current.purchase.buy(oneTripPackageFixture);
    });
    await act(async () => {
      b = tripB.result.current.purchase.buy(oneTripPackageFixture);
    });
    await act(async () => first.resolve('no_purchase'));
    await advance(0);
    await advance(0);
    await expect(a).resolves.toBe('unrecorded');
    await expect(b).resolves.toBe('unrecorded');
    expect(unlockTrips()).toEqual([TRIP_ID, TRIP_ID, OTHER_TRIP_ID]);
    expect(storeMock).toHaveBeenCalledTimes(1);
  });

  it('a double tap pays once and both taps get the same outcome', async () => {
    const store = deferred<'purchased' | 'cancelled' | 'pending'>();
    storeMock.mockReturnValue(store.promise);
    unlockAnswers('no_purchase', 'unlocked');
    const rendered = await render();
    let a: Promise<TripProOutcome> | undefined;
    let b: Promise<TripProOutcome> | undefined;
    await act(async () => {
      a = rendered.result.current.purchase.buy(oneTripPackageFixture);
      b = rendered.result.current.purchase.buy(oneTripPackageFixture);
    });
    expect(rendered.result.current.purchase.buying).toBe(true);
    await act(async () => store.resolve('purchased'));
    await expect(a).resolves.toBe('unlocked');
    await expect(b).resolves.toBe('unlocked');
    expect(storeMock).toHaveBeenCalledTimes(1);
    expect(unlockMock).toHaveBeenCalledTimes(2);
    expect(rendered.result.current.purchase.buying).toBe(false);
  });

  it.each([
    ['unlocked', () => unlockAnswers('unlocked')],
    ['offline', () => unlockAnswers(failure('offline'))],
    ['cancelled', () => storeMock.mockResolvedValue('cancelled')],
    ['failed', () => storeMock.mockRejectedValue(new Error('x'))],
    ['unrecorded', () => unlockAnswers('no_purchase', 'no_purchase')],
  ] as const)('is not buying before or after a run ending "%s", and can run again', async (outcome, arrange) => {
    arrange();
    const rendered = await render();
    expect(rendered.result.current.purchase.buying).toBe(false);
    expect(await buy(rendered)).toBe(outcome);
    expect(rendered.result.current.purchase.buying).toBe(false);
    const calls = unlockMock.mock.calls.length;
    await buy(rendered);
    expect(unlockMock.mock.calls.length).toBeGreaterThan(calls);
  });
});

describe('useBuyTripPro: the unlock shows at once', () => {
  it('a slower older read answering "false" does not undo the unlock', async () => {
    const read = deferred<boolean>();
    readMock.mockReturnValue(read.promise);
    unlockAnswers('no_purchase', 'unlocked');
    const rendered = await render();
    expect(rendered.result.current.pro).toBe('unknown');
    expect(await buy(rendered)).toBe('unlocked');
    expect(rendered.result.current.pro).toBe('pro');
    await act(async () => read.resolve(false));
    await advance(0);
    expect(rendered.result.current.pro).toBe('pro');
    expect(client.getQueryData(tripUnlockKey(TRIP_ID))).toBe(true);
  });

  it('another trip stays "free"', async () => {
    unlockAnswers('no_purchase', 'unlocked');
    const first = await render(TRIP_ID);
    const other = await render(OTHER_TRIP_ID);
    await advance(0);
    await buy(first);
    expect(first.result.current.pro).toBe('pro');
    expect(other.result.current.pro).toBe('free');
  });

  it('an unlocked trip is not read again later', async () => {
    unlockAnswers('unlocked');
    const first = await render();
    await advance(0);
    await buy(first);
    await first.unmount();
    const second = await render();
    await advance(0);
    expect(second.result.current.pro).toBe('pro');
    expect(readMock).toHaveBeenCalledTimes(1);
  });
});

describe('useSubscribe', () => {
  const renderSubscribe = () => renderHook(() => useSubscribe(), { wrapper });
  const subscribe = async (rendered: Awaited<ReturnType<typeof renderSubscribe>>, pkg: PurchasesPackage = yearlyPackageFixture) => {
    let outcome: SubscribeOutcome | undefined;
    await act(async () => {
      outcome = await rendered.result.current.subscribe(pkg);
    });
    return outcome;
  };

  it('buys exactly the package given; a completed purchase is "subscribed"', async () => {
    const rendered = await renderSubscribe();
    expect(await subscribe(rendered, monthlyPackageFixture)).toBe('subscribed');
    expect(subscribeMock.mock.calls).toEqual([[monthlyPackageFixture]]);
    expect(rendered.result.current.subscribing).toBe(false);
  });

  it('never asks the server about trips (a subscription unlocks no trip)', async () => {
    const rendered = await renderSubscribe();
    await subscribe(rendered);
    expect(unlockMock).not.toHaveBeenCalled();
  });

  it.each([['cancelled'], ['pending'], ['inactive']] as const)('a %s purchase is that outcome (inactive: the store answered but this account has no PRO)', async (outcome) => {
    subscribeMock.mockResolvedValue(outcome);
    const rendered = await renderSubscribe();
    expect(await subscribe(rendered)).toBe(outcome);
  });

  it('a store error is "failed", not a rejection', async () => {
    subscribeMock.mockRejectedValue(new Error('store problem'));
    const rendered = await renderSubscribe();
    expect(await subscribe(rendered)).toBe('failed');
    expect(rendered.result.current.subscribing).toBe(false);
  });

  it.each([
    ['offline', (): void => void (mockOffline = true)],
    ['unconfirmed', (): void => void (mockConfirmed = false)],
  ] as const)('is "%s" without opening the store', async (outcome, arrange) => {
    arrange();
    const rendered = await renderSubscribe();
    expect(await subscribe(rendered)).toBe(outcome);
    expect(subscribeMock).not.toHaveBeenCalled();
  });

  it('checks offline before the identity', async () => {
    mockOffline = true;
    mockConfirmed = false;
    const rendered = await renderSubscribe();
    expect(await subscribe(rendered)).toBe('offline');
  });

  it('is subscribing while the store is open, and a second tap joins the same purchase', async () => {
    const store = deferred<'purchased' | 'cancelled' | 'pending' | 'inactive'>();
    subscribeMock.mockReturnValue(store.promise);
    const rendered = await renderSubscribe();
    expect(rendered.result.current.subscribing).toBe(false);
    let a: Promise<SubscribeOutcome> | undefined;
    let b: Promise<SubscribeOutcome> | undefined;
    await act(async () => {
      a = rendered.result.current.subscribe(yearlyPackageFixture);
      b = rendered.result.current.subscribe(yearlyPackageFixture);
    });
    expect(rendered.result.current.subscribing).toBe(true);
    await act(async () => store.resolve('purchased'));
    await expect(a).resolves.toBe('subscribed');
    await expect(b).resolves.toBe('subscribed');
    expect(subscribeMock).toHaveBeenCalledTimes(1);
    expect(rendered.result.current.subscribing).toBe(false);
  });

  it('can subscribe again after a finished attempt', async () => {
    subscribeMock.mockResolvedValueOnce('cancelled');
    const rendered = await renderSubscribe();
    expect(await subscribe(rendered)).toBe('cancelled');
    expect(await subscribe(rendered)).toBe('subscribed');
    expect(subscribeMock).toHaveBeenCalledTimes(2);
  });
});

// Sign-out and sign-in of another user while a purchase of the first one is still running (a store sheet left open, a slow server).
describe('another user on the same phone', () => {
  const WAITING_KEY = ['trip-pro-payment-waiting'];
  const signOut = () =>
    act(async () => {
      startNewUserEpoch();
      await reopenUserEpoch();
    });
  const start = async (rendered: Rendered, pkg: PurchasesPackage | null = oneTripPackageFixture) => {
    let outcome!: Promise<TripProOutcome>;
    await act(async () => {
      outcome = rendered.result.current.purchase.buy(pkg);
    });
    return { outcome }; // wrapped: returning the promise itself would make `await start()` wait for the purchase to finish
  };
  const renderSubscribe = () => renderHook(() => useSubscribe(), { wrapper });
  const startSubscribe = async (rendered: Awaited<ReturnType<typeof renderSubscribe>>) => {
    let outcome!: Promise<SubscribeOutcome>;
    await act(async () => {
      outcome = rendered.result.current.subscribe(yearlyPackageFixture);
    });
    return { outcome };
  };

  it('does not join the run of the same trip of the previous user, and asks the server itself', async () => {
    const first = deferred<Status>();
    unlockMock.mockReturnValueOnce(first.promise).mockResolvedValueOnce('unlocked');
    const { outcome: a } = await start(await render(TRIP_ID));
    await signOut();
    const { outcome: b } = await start(await render(TRIP_ID));
    await advance(0);
    expect(unlockTrips()).toEqual([TRIP_ID, TRIP_ID]);
    await expect(b).resolves.toBe('unlocked');
    await act(async () => first.resolve('unlocked'));
    await expect(a).resolves.toBe('failed');
  });

  it('does not wait for the run of another trip of the previous user', async () => {
    const first = deferred<Status>();
    unlockMock.mockReturnValueOnce(first.promise).mockResolvedValueOnce('unlocked');
    const { outcome: a } = await start(await render(TRIP_ID));
    await signOut();
    const { outcome: b } = await start(await render(OTHER_TRIP_ID));
    await advance(0);
    expect(unlockTrips()).toEqual([TRIP_ID, OTHER_TRIP_ID]);
    await expect(b).resolves.toBe('unlocked');
    await act(async () => first.resolve('unlocked'));
    await expect(a).resolves.toBe('failed');
  });

  it('a run that finishes late is "failed" and writes neither the unlock nor the waiting flag of the new user', async () => {
    const first = deferred<Status>();
    unlockMock.mockReturnValueOnce(first.promise);
    const { outcome: a } = await start(await render(TRIP_ID));
    await signOut();
    await act(async () => void client.setQueryData(WAITING_KEY, [THIRD_TRIP_ID])); // the new user's own waiting payment
    await act(async () => first.resolve('unlocked'));
    await expect(a).resolves.toBe('failed');
    expect(client.getQueryData(tripUnlockKey(TRIP_ID))).not.toBe(true);
    expect(client.getQueryData(WAITING_KEY)).toEqual([THIRD_TRIP_ID]);
  });

  it('opens no store after the change, even when the server found no payment', async () => {
    const first = deferred<Status>();
    unlockMock.mockReturnValueOnce(first.promise);
    const { outcome: a } = await start(await render(TRIP_ID));
    await signOut();
    await act(async () => first.resolve('no_purchase'));
    await expect(a).resolves.toBe('failed');
    expect(storeMock).not.toHaveBeenCalled();
    expect(unlockMock).toHaveBeenCalledTimes(1);
  });

  it('asks the server no second time after the store, and remembers no payment for the new user', async () => {
    const store = deferred<'purchased'>();
    storeMock.mockReturnValueOnce(store.promise);
    unlockAnswers('no_purchase');
    const { outcome: a } = await start(await render(TRIP_ID));
    await advance(0);
    expect(storeMock).toHaveBeenCalledTimes(1);
    await signOut();
    await act(async () => store.resolve('purchased'));
    await expect(a).resolves.toBe('failed');
    expect(unlockMock).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(WAITING_KEY)).toEqual([]);
  });

  it('a purchase that finishes late does not end the new user\'s run: a second tap still joins it', async () => {
    const first = deferred<Status>();
    const second = deferred<Status>();
    unlockMock.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { outcome: a } = await start(await render(TRIP_ID));
    await signOut();
    const user = await render(TRIP_ID);
    const { outcome: b } = await start(user);
    await act(async () => first.resolve('no_purchase'));
    await expect(a).resolves.toBe('failed');
    const { outcome: again } = await start(user);
    await advance(0);
    expect(unlockMock).toHaveBeenCalledTimes(2);
    await act(async () => second.resolve('unlocked'));
    await expect(b).resolves.toBe('unlocked');
    await expect(again).resolves.toBe('unlocked');
  });

  it('a subscribe tap does not join the previous user\'s purchase; that one ends "failed"', async () => {
    const store = deferred<'purchased'>();
    subscribeMock.mockReturnValueOnce(store.promise).mockResolvedValueOnce('purchased');
    const { outcome: a } = await startSubscribe(await renderSubscribe());
    await signOut();
    const { outcome: b } = await startSubscribe(await renderSubscribe());
    await advance(0);
    expect(subscribeMock).toHaveBeenCalledTimes(2);
    await expect(b).resolves.toBe('subscribed');
    await act(async () => store.resolve('purchased'));
    await expect(a).resolves.toBe('failed');
  });

  it('a subscription that finishes late does not end the new user\'s purchase: a second tap still joins it', async () => {
    const first = deferred<'purchased'>();
    const second = deferred<'purchased'>();
    subscribeMock.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { outcome: a } = await startSubscribe(await renderSubscribe());
    await signOut();
    const user = await renderSubscribe();
    const { outcome: b } = await startSubscribe(user);
    await act(async () => first.resolve('purchased'));
    await expect(a).resolves.toBe('failed');
    const { outcome: again } = await startSubscribe(user);
    expect(subscribeMock).toHaveBeenCalledTimes(2);
    await act(async () => second.resolve('purchased'));
    await expect(b).resolves.toBe('subscribed');
    await expect(again).resolves.toBe('subscribed');
  });

  it('a payment made just as the user changed: the second server call failing is "failed", not "unrecorded"', async () => {
    const record = deferred<Status>();
    unlockMock.mockResolvedValueOnce('no_purchase').mockReturnValueOnce(record.promise);
    const { outcome: a } = await start(await render(TRIP_ID));
    await advance(0);
    expect(unlockMock).toHaveBeenCalledTimes(2);
    await signOut();
    await act(async () => record.reject(failure('offline')));
    await expect(a).resolves.toBe('failed');
  });
});

describe('without a trip (the paywall opened from Settings)', () => {
  const renderNoTrip = () => renderHook(() => ({ pro: useTripPro(), purchase: useBuyTripPro() }), { wrapper });

  it('PRO is the subscription alone: "pro", "free" or "unknown", and no trip is ever read', async () => {
    mockPro = null;
    const rendered = await renderNoTrip();
    await advance(0);
    expect(rendered.result.current.pro).toBe('unknown');
    mockPro = true;
    await rendered.rerender({});
    expect(rendered.result.current.pro).toBe('pro');
    mockPro = false;
    await rendered.rerender({});
    await advance(0);
    expect(rendered.result.current.pro).toBe('free');
    expect(readMock).not.toHaveBeenCalled();
  });

  it('a waiting payment is never "waiting" here, and buy answers "failed" without calling anything', async () => {
    unlockAnswers('no_purchase', 'no_purchase');
    const first = await render();
    await buy(first);
    expect(first.result.current.purchase.paymentWaiting).toBe(true);
    unlockMock.mockClear();
    storeMock.mockClear();
    const rendered = await renderNoTrip();
    expect(rendered.result.current.purchase.paymentWaiting).toBe(false);
    let outcome: TripProOutcome | undefined;
    await act(async () => {
      outcome = await rendered.result.current.purchase.buy(oneTripPackageFixture);
    });
    expect(outcome).toBe('failed');
    expect(unlockMock).not.toHaveBeenCalled();
    expect(storeMock).not.toHaveBeenCalled();
    expect(rendered.result.current.purchase.buying).toBe(false);
  });
});
