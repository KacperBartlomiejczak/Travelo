import Purchases from 'react-native-purchases';

import { buyTripPro, fetchTripProProduct } from '@/data/purchases';
import { PURCHASES_ERROR_CODE, purchasesError, tripProProductFixture } from '@/test/mock-purchases';

const KEY = 'test_abc123';

function load(apiKey?: string) {
  if (apiKey === undefined) delete process.env.EXPO_PUBLIC_REVENUECAT_API_KEY;
  else process.env.EXPO_PUBLIC_REVENUECAT_API_KEY = apiKey;
  let mod!: typeof import('@/data/purchases');
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('@/data/purchases');
  });
  return mod;
}

describe('configurePurchases', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('configures the SDK once with the key, even when called twice', () => {
    const { configurePurchases } = load(KEY);
    configurePurchases();
    configurePurchases();
    expect(Purchases.configure).toHaveBeenCalledTimes(1);
    expect(Purchases.configure).toHaveBeenCalledWith({ apiKey: KEY });
  });

  it('names the missing variable', () => {
    const { configurePurchases } = load(undefined);
    expect(() => configurePurchases()).toThrow('EXPO_PUBLIC_REVENUECAT_API_KEY');
    expect(Purchases.configure).not.toHaveBeenCalled();
  });

  it('refuses an invalid key without echoing its value', () => {
    const { configurePurchases } = load('sb_publishable_x');
    expect(() => configurePurchases()).toThrow('EXPO_PUBLIC_REVENUECAT_API_KEY');
    expect(() => configurePurchases()).toThrow(expect.not.stringContaining('sb_publishable_x'));
    expect(Purchases.configure).not.toHaveBeenCalled();
  });
});

describe('fetchTripProProduct', () => {
  it('asks the store for trip_pro as a one-time product and returns it', async () => {
    await expect(fetchTripProProduct()).resolves.toBe(tripProProductFixture);
    expect(jest.mocked(Purchases.getProducts).mock.calls).toEqual([[['trip_pro'], 'NON_SUBSCRIPTION']]);
  });

  it('picks exactly trip_pro among the products', async () => {
    const other = { ...tripProProductFixture, identifier: 'trip_pro_old' };
    jest.mocked(Purchases.getProducts).mockResolvedValueOnce([other, tripProProductFixture]);
    await expect(fetchTripProProduct()).resolves.toBe(tripProProductFixture);
  });

  it('is null when the store does not know the product', async () => {
    jest.mocked(Purchases.getProducts).mockResolvedValueOnce([]);
    await expect(fetchTripProProduct()).resolves.toBeNull();
  });

  it('is null when the store answers only a different product', async () => {
    jest.mocked(Purchases.getProducts).mockResolvedValueOnce([{ ...tripProProductFixture, identifier: 'trip_pro_x' }]);
    await expect(fetchTripProProduct()).resolves.toBeNull();
  });

  it('passes an SDK error on', async () => {
    const failure = purchasesError(PURCHASES_ERROR_CODE.NETWORK_ERROR);
    jest.mocked(Purchases.getProducts).mockRejectedValueOnce(failure);
    await expect(fetchTripProProduct()).rejects.toBe(failure);
  });
});

describe('buyTripPro', () => {
  it('buys exactly the given product; a completed purchase is "purchased"', async () => {
    await expect(buyTripPro(tripProProductFixture)).resolves.toBe('purchased');
    expect(jest.mocked(Purchases.purchaseStoreProduct).mock.calls).toEqual([[tripProProductFixture]]);
  });

  it.each([
    [PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR, 'cancelled'],
    [PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR, 'pending'],
    // Android: paid earlier, not handed over yet: the server can still use it.
    [PURCHASES_ERROR_CODE.PRODUCT_ALREADY_PURCHASED_ERROR, 'purchased'],
  ])('SDK error code %s is "%s"', async (code, outcome) => {
    jest.mocked(Purchases.purchaseStoreProduct).mockRejectedValueOnce(purchasesError(code));
    await expect(buyTripPro(tripProProductFixture)).resolves.toBe(outcome);
  });

  it('does not trust the deprecated userCancelled flag', async () => {
    const failure = Object.assign(purchasesError(PURCHASES_ERROR_CODE.STORE_PROBLEM_ERROR), { userCancelled: true });
    jest.mocked(Purchases.purchaseStoreProduct).mockRejectedValueOnce(failure);
    await expect(buyTripPro(tripProProductFixture)).rejects.toBe(failure);
  });

  it.each([[PURCHASES_ERROR_CODE.STORE_PROBLEM_ERROR], [PURCHASES_ERROR_CODE.NETWORK_ERROR]])('any other code (%s) is rethrown', async (code) => {
    const failure = purchasesError(code);
    jest.mocked(Purchases.purchaseStoreProduct).mockRejectedValueOnce(failure);
    await expect(buyTripPro(tripProProductFixture)).rejects.toBe(failure);
  });

  it('an error without a code is rethrown', async () => {
    const failure = new Error('native crash');
    jest.mocked(Purchases.purchaseStoreProduct).mockRejectedValueOnce(failure);
    await expect(buyTripPro(tripProProductFixture)).rejects.toBe(failure);
  });
});
