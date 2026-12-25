import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import type { PurchasesStoreProduct } from 'react-native-purchases';

import { fetchAppTripUnlocked, unlockAppTrip } from '@/data/app-trip-unlock';
import { buyTripPro, fetchTripProProduct } from '@/data/purchases';
import { TripPlanCallError, type TripPlanErrorKind } from '@/data/trip-plan';
import { tripUnlockKey, useBuyTripPro, useTripPro, useTripProProduct, type TripProOutcome } from '@/hooks/useTripPro';
import type { UnlockTripResponse } from '@/schemas';
import { tripProProductFixture } from '@/test/mock-purchases';

jest.mock('@/data/app-trip-unlock', () => ({ fetchAppTripUnlocked: jest.fn(), unlockAppTrip: jest.fn() }));
// useRefetchOnReconnect lives in useTripPlan, whose app modules build the Supabase client.
jest.mock('@/data/app-trip-plan', () => ({}));
jest.mock('@/data/app-local-store', () => ({ appLocalStore: jest.fn() }));
jest.mock('@/data/purchases', () => ({ fetchTripProProduct: jest.fn(), buyTripPro: jest.fn() }));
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
const productMock = jest.mocked(fetchTripProProduct);
const storeMock = jest.mocked(buyTripPro);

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
const buy = async (rendered: Rendered) => {
  let outcome: TripProOutcome | undefined;
  await act(async () => {
    outcome = await rendered.result.current.purchase.buy();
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
  productMock.mockReset().mockResolvedValue(tripProProductFixture);
  storeMock.mockReset().mockResolvedValue('purchased');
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

describe('useTripProProduct', () => {
  const renderProduct = () => renderHook(() => useTripProProduct(), { wrapper });

  it('gives the store product, for its price', async () => {
    const { result } = await renderProduct();
    await advance(0);
    expect(result.current.data?.priceString).toBe(tripProProductFixture.priceString);
    expect(client.getQueryData(['trip-pro-product'])).toBe(tripProProductFixture);
  });

  it('is null when the store does not know the product', async () => {
    productMock.mockResolvedValue(null);
    const { result } = await renderProduct();
    await advance(0);
    expect(result.current.data).toBeNull();
  });

  it('a failure is not retried by itself, but again when the connection comes back', async () => {
    mockOffline = true;
    productMock.mockRejectedValueOnce(new Error('network')).mockResolvedValue(tripProProductFixture);
    const rendered = await renderProduct();
    await advance(10_000);
    expect(productMock).toHaveBeenCalledTimes(1);
    expect(rendered.result.current.data).toBeUndefined();
    mockOffline = false;
    await rendered.rerender({});
    await advance(0);
    expect(productMock).toHaveBeenCalledTimes(2);
    expect(rendered.result.current.data).toBe(tripProProductFixture);
  });

  it('a product already read is not read again on reconnect', async () => {
    const rendered = await renderProduct();
    await advance(0);
    mockOffline = true;
    await rendered.rerender({});
    mockOffline = false;
    await rendered.rerender({});
    await advance(0);
    expect(productMock).toHaveBeenCalledTimes(1);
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
    expect(productMock).not.toHaveBeenCalled();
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
    expect(productMock).not.toHaveBeenCalled();
    expect(storeMock).not.toHaveBeenCalled();
    expect(rendered.result.current.purchase.paymentWaiting).toBe(false);
  });
});

describe('useBuyTripPro: the store', () => {
  it('buys the product the user saw, already read for its price', async () => {
    const seen = { ...tripProProductFixture, priceString: 'seen' } as PurchasesStoreProduct;
    productMock.mockResolvedValueOnce(seen).mockResolvedValue(tripProProductFixture);
    const product = await renderHook(() => useTripProProduct(), { wrapper });
    await advance(0);
    expect(product.result.current.data).toBe(seen);
    const rendered = await render();
    await buy(rendered);
    expect(productMock).toHaveBeenCalledTimes(1);
    expect(storeMock.mock.calls).toEqual([[seen]]);
  });

  it('reads the product when it was not read yet', async () => {
    const rendered = await render();
    await buy(rendered);
    expect(productMock).toHaveBeenCalledTimes(1);
    expect(storeMock.mock.calls).toEqual([[tripProProductFixture]]);
  });

  it('is "unavailable" when the store does not know the product', async () => {
    productMock.mockResolvedValue(null);
    const rendered = await render();
    expect(await buy(rendered)).toBe('unavailable');
    expect(storeMock).not.toHaveBeenCalled();
  });

  it('is "failed" when the product cannot be read', async () => {
    productMock.mockRejectedValue(new Error('store'));
    const rendered = await render();
    expect(await buy(rendered)).toBe('failed');
    expect(storeMock).not.toHaveBeenCalled();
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
      outcome = rendered.result.current.purchase.buy();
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

describe('useBuyTripPro: one run at a time', () => {
  it('a tap after the sheet was closed and opened again joins the running purchase', async () => {
    const first = deferred<Status>();
    const second = deferred<Status>();
    unlockMock.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const closed = await render();
    let a: Promise<TripProOutcome> | undefined;
    await act(async () => {
      a = closed.result.current.purchase.buy();
    });
    await closed.unmount();
    const reopened = await render();
    let b: Promise<TripProOutcome> | undefined;
    await act(async () => {
      b = reopened.result.current.purchase.buy();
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
      a = tripA.result.current.purchase.buy();
    });
    await act(async () => {
      b = tripB.result.current.purchase.buy();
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
      a = rendered.result.current.purchase.buy();
      b = rendered.result.current.purchase.buy();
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
