import Purchases from 'react-native-purchases';

import { buyPackage, buySubscription, fetchProPackages, restorePro } from '@/data/purchases';
import {
  customerInfoFixture,
  monthlyPackageFixture,
  oneTripPackageFixture,
  offeringFixture,
  offeringsFixture,
  PURCHASES_ERROR_CODE,
  purchaseAnswer,
  purchasesError,
  yearlyPackageFixture,
} from '@/test/mock-purchases';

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

describe('fetchProPackages', () => {
  const offerings = jest.mocked(Purchases.getOfferings);

  it("'trip' reads the trip offering: one-time, monthly and yearly (annual)", async () => {
    await expect(fetchProPackages('trip')).resolves.toEqual({ oneTrip: oneTripPackageFixture, monthly: monthlyPackageFixture, yearly: yearlyPackageFixture });
    expect(offerings).toHaveBeenCalledTimes(1);
  });

  it("'settings' reads the current offering: monthly and yearly, never one-time", async () => {
    await expect(fetchProPackages('settings')).resolves.toEqual({ oneTrip: null, monthly: monthlyPackageFixture, yearly: yearlyPackageFixture });
  });

  it("'settings' has no one-time package even when its offering holds a one_trip one", async () => {
    const current = offeringFixture('default', { oneTrip: oneTripPackageFixture, monthly: monthlyPackageFixture, annual: yearlyPackageFixture });
    offerings.mockResolvedValueOnce(offeringsFixture({ current }));
    await expect(fetchProPackages('settings')).resolves.toMatchObject({ oneTrip: null });
  });

  it("'trip' ignores the current offering, 'settings' ignores the trip one", async () => {
    const current = offeringFixture('default', { monthly: { ...monthlyPackageFixture, identifier: 'current_monthly' } as never, annual: yearlyPackageFixture });
    offerings.mockResolvedValue(offeringsFixture({ current }));
    await expect(fetchProPackages('trip')).resolves.toMatchObject({ monthly: monthlyPackageFixture });
    await expect(fetchProPackages('settings')).resolves.toMatchObject({ monthly: expect.objectContaining({ identifier: 'current_monthly' }) });
  });

  it('picks exactly the package with the identifier one_trip', async () => {
    const lookalike = { ...oneTripPackageFixture, identifier: 'one_trip_old' } as never;
    offerings.mockResolvedValueOnce(
      offeringsFixture({ trip: { ...offeringFixture('trip', { monthly: monthlyPackageFixture, annual: yearlyPackageFixture }), availablePackages: [lookalike, monthlyPackageFixture, yearlyPackageFixture] } }),
    );
    await expect(fetchProPackages('trip')).resolves.toMatchObject({ oneTrip: null });
    offerings.mockResolvedValueOnce(
      offeringsFixture({ trip: { ...offeringFixture('trip', { monthly: monthlyPackageFixture }), availablePackages: [lookalike, oneTripPackageFixture, monthlyPackageFixture] } }),
    );
    await expect(fetchProPackages('trip')).resolves.toMatchObject({ oneTrip: oneTripPackageFixture });
  });

  it.each([
    ['one-time', { monthly: monthlyPackageFixture, annual: yearlyPackageFixture }, { oneTrip: null, monthly: monthlyPackageFixture, yearly: yearlyPackageFixture }],
    ['monthly', { oneTrip: oneTripPackageFixture, annual: yearlyPackageFixture }, { oneTrip: oneTripPackageFixture, monthly: null, yearly: yearlyPackageFixture }],
    ['yearly', { oneTrip: oneTripPackageFixture, monthly: monthlyPackageFixture }, { oneTrip: oneTripPackageFixture, monthly: monthlyPackageFixture, yearly: null }],
    ['every', {}, { oneTrip: null, monthly: null, yearly: null }],
  ])('a missing %s package is null, the others stay', async (_label, packages, expected) => {
    offerings.mockResolvedValueOnce(offeringsFixture({ trip: offeringFixture('trip', packages) }));
    await expect(fetchProPackages('trip')).resolves.toEqual(expected);
  });

  it("is null when the offering is missing: no 'trip' offering, no current offering", async () => {
    offerings.mockResolvedValueOnce(offeringsFixture({ trip: null }));
    await expect(fetchProPackages('trip')).resolves.toBeNull();
    offerings.mockResolvedValueOnce(offeringsFixture({ current: null }));
    await expect(fetchProPackages('settings')).resolves.toBeNull();
  });

  it('passes an SDK error on', async () => {
    const failure = purchasesError(PURCHASES_ERROR_CODE.NETWORK_ERROR);
    offerings.mockRejectedValueOnce(failure);
    await expect(fetchProPackages('trip')).rejects.toBe(failure);
  });
});

describe('buyPackage', () => {
  it('buys exactly the given package; a completed purchase is "purchased"', async () => {
    await expect(buyPackage(yearlyPackageFixture)).resolves.toBe('purchased');
    expect(jest.mocked(Purchases.purchasePackage).mock.calls).toEqual([[yearlyPackageFixture]]);
  });

  it.each([
    [PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR, 'cancelled'],
    [PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR, 'pending'],
    // Android: paid earlier, not handed over yet: the server can still use it.
    [PURCHASES_ERROR_CODE.PRODUCT_ALREADY_PURCHASED_ERROR, 'purchased'],
  ])('SDK error code %s is "%s"', async (code, outcome) => {
    jest.mocked(Purchases.purchasePackage).mockRejectedValueOnce(purchasesError(code));
    await expect(buyPackage(oneTripPackageFixture)).resolves.toBe(outcome);
  });

  it('does not trust the deprecated userCancelled flag', async () => {
    const failure = Object.assign(purchasesError(PURCHASES_ERROR_CODE.STORE_PROBLEM_ERROR), { userCancelled: true });
    jest.mocked(Purchases.purchasePackage).mockRejectedValueOnce(failure);
    await expect(buyPackage(oneTripPackageFixture)).rejects.toBe(failure);
  });

  it.each([[PURCHASES_ERROR_CODE.STORE_PROBLEM_ERROR], [PURCHASES_ERROR_CODE.NETWORK_ERROR]])('any other code (%s) is rethrown', async (code) => {
    const failure = purchasesError(code);
    jest.mocked(Purchases.purchasePackage).mockRejectedValueOnce(failure);
    await expect(buyPackage(oneTripPackageFixture)).rejects.toBe(failure);
  });

  it('an error without a code is rethrown', async () => {
    const failure = new Error('native crash');
    jest.mocked(Purchases.purchasePackage).mockRejectedValueOnce(failure);
    await expect(buyPackage(oneTripPackageFixture)).rejects.toBe(failure);
  });
});

describe('buyPackage: the one-time purchase needs no entitlement', () => {
  it('is "purchased" although the answer has no travelo_pro entitlement (a consumable never has one)', async () => {
    jest.mocked(Purchases.purchasePackage).mockResolvedValueOnce(purchaseAnswer(oneTripPackageFixture, { pro: false }));
    await expect(buyPackage(oneTripPackageFixture)).resolves.toBe('purchased');
  });
});

describe('buySubscription', () => {
  it('buys exactly the given package; "purchased" when the answer carries an active travelo_pro entitlement', async () => {
    jest.mocked(Purchases.purchasePackage).mockResolvedValueOnce(purchaseAnswer(yearlyPackageFixture, { pro: true }));
    await expect(buySubscription(yearlyPackageFixture)).resolves.toBe('purchased');
    expect(jest.mocked(Purchases.purchasePackage).mock.calls).toEqual([[yearlyPackageFixture]]);
  });

  it('is "inactive" when the purchase went through but the answer has no entitlement', async () => {
    jest.mocked(Purchases.purchasePackage).mockResolvedValueOnce(purchaseAnswer(yearlyPackageFixture, { pro: false }));
    await expect(buySubscription(yearlyPackageFixture)).resolves.toBe('inactive');
  });

  // The Google account may own the subscription through another Travelo account: the store refuses, this account has no PRO.
  it('PRODUCT_ALREADY_PURCHASED_ERROR is "inactive", never "purchased"', async () => {
    jest.mocked(Purchases.purchasePackage).mockRejectedValueOnce(purchasesError(PURCHASES_ERROR_CODE.PRODUCT_ALREADY_PURCHASED_ERROR));
    await expect(buySubscription(monthlyPackageFixture)).resolves.toBe('inactive');
  });

  it.each([
    [PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR, 'cancelled'],
    [PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR, 'pending'],
  ])('SDK error code %s is "%s", as for the one-time purchase', async (code, outcome) => {
    jest.mocked(Purchases.purchasePackage).mockRejectedValueOnce(purchasesError(code));
    await expect(buySubscription(yearlyPackageFixture)).resolves.toBe(outcome);
  });

  it.each([[PURCHASES_ERROR_CODE.STORE_PROBLEM_ERROR], [PURCHASES_ERROR_CODE.NETWORK_ERROR]])('any other code (%s) is rethrown', async (code) => {
    const failure = purchasesError(code);
    jest.mocked(Purchases.purchasePackage).mockRejectedValueOnce(failure);
    await expect(buySubscription(yearlyPackageFixture)).rejects.toBe(failure);
  });

  it('an error without a code is rethrown', async () => {
    const failure = new Error('native crash');
    jest.mocked(Purchases.purchasePackage).mockRejectedValueOnce(failure);
    await expect(buySubscription(yearlyPackageFixture)).rejects.toBe(failure);
  });
});

describe('restorePro', () => {
  it('is true when the restored customer has the PRO entitlement', async () => {
    jest.mocked(Purchases.restorePurchases).mockResolvedValueOnce(customerInfoFixture({ pro: true }));
    await expect(restorePro()).resolves.toBe(true);
    expect(Purchases.restorePurchases).toHaveBeenCalledTimes(1);
  });

  it('is false when nothing active was found', async () => {
    jest.mocked(Purchases.restorePurchases).mockResolvedValueOnce(customerInfoFixture({ pro: false }));
    await expect(restorePro()).resolves.toBe(false);
  });

  it('passes an SDK error on', async () => {
    const failure = purchasesError(PURCHASES_ERROR_CODE.NETWORK_ERROR);
    jest.mocked(Purchases.restorePurchases).mockRejectedValueOnce(failure);
    await expect(restorePro()).rejects.toBe(failure);
  });
});
