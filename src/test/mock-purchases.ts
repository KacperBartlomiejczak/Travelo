import type { CustomerInfo, MakePurchaseResult, PurchasesOffering, PurchasesOfferings, PurchasesPackage, PurchasesStoreProduct } from 'react-native-purchases';

type Listener = (customerInfo: CustomerInfo) => void;

const listeners = new Set<Listener>();

/** A CustomerInfo with or without an active `travelo_pro` entitlement. */
export function customerInfoFixture({ pro }: { pro: boolean }): CustomerInfo {
  const entitlement = {
    identifier: 'travelo_pro',
    isActive: true,
    willRenew: true,
    productIdentifier: 'travelo_pro_monthly',
  };
  return {
    entitlements: { all: pro ? { travelo_pro: entitlement } : {}, active: pro ? { travelo_pro: entitlement } : {}, verification: 'NOT_REQUESTED' },
    activeSubscriptions: pro ? ['travelo_pro_monthly'] : [],
    allPurchasedProductIdentifiers: [],
    latestExpirationDate: null,
    firstSeen: '2026-01-01T00:00:00Z',
    originalAppUserId: 'test-user',
    requestDate: '2026-01-01T00:00:00Z',
    allExpirationDates: {},
    allPurchaseDates: {},
    originalApplicationVersion: null,
    originalPurchaseDate: null,
    managementURL: null,
    nonSubscriptionTransactions: [],
    subscriptionsByProductIdentifier: {},
  } as unknown as CustomerInfo;
}

const storeProduct = (fields: Record<string, unknown>) =>
  ({
    description: 'PRO',
    title: 'Travelo PRO',
    introPrice: null,
    discounts: null,
    subscriptionOptions: null,
    defaultOption: null,
    presentedOfferingIdentifier: null,
    presentedOfferingContext: null,
    pricePerWeek: null,
    pricePerYear: null,
    pricePerWeekString: null,
    pricePerYearString: null,
    ...fields,
  }) as unknown as PurchasesStoreProduct;

/** The store product of PRO for one trip (`trip_pro`), as the SDK returns it. */
export const tripProProductFixture = storeProduct({
  identifier: 'trip_pro',
  price: 5.99,
  priceString: '5,99 $',
  currencyCode: 'USD',
  productCategory: 'NON_SUBSCRIPTION',
  productType: 'CONSUMABLE',
  subscriptionPeriod: null,
  pricePerMonth: null,
  pricePerMonthString: null,
});

const monthlyProductFixture = storeProduct({
  identifier: 'travelo_pro_monthly',
  price: 9.99,
  priceString: '9,99 $',
  currencyCode: 'USD',
  productCategory: 'SUBSCRIPTION',
  productType: 'AUTO_RENEWABLE_SUBSCRIPTION',
  subscriptionPeriod: 'P1M',
  pricePerMonth: 9.99,
  pricePerMonthString: '9,99 $',
});

const yearlyProductFixture = storeProduct({
  identifier: 'travelo_pro_yearly',
  price: 79.99,
  priceString: '79,99 $',
  currencyCode: 'USD',
  productCategory: 'SUBSCRIPTION',
  productType: 'AUTO_RENEWABLE_SUBSCRIPTION',
  subscriptionPeriod: 'P1Y',
  pricePerMonth: 6.67,
  pricePerMonthString: '6,67 $',
});

const packageFixture = (identifier: string, packageType: string, product: PurchasesStoreProduct) =>
  ({ identifier, packageType, product, offeringIdentifier: 'trip', presentedOfferingContext: null, webCheckoutUrl: null }) as unknown as PurchasesPackage;

/** The package of PRO for one trip (identifier `one_trip`, in the `trip` offering only). */
export const oneTripPackageFixture = packageFixture('one_trip', 'CUSTOM', tripProProductFixture);
export const monthlyPackageFixture = packageFixture('$rc_monthly', 'MONTHLY', monthlyProductFixture);
export const yearlyPackageFixture = packageFixture('$rc_annual', 'ANNUAL', yearlyProductFixture);

/** An offering with the given packages (null or left out = the offering has none of that kind). */
export function offeringFixture(identifier: string, packages: { oneTrip?: PurchasesPackage | null; monthly?: PurchasesPackage | null; annual?: PurchasesPackage | null }): PurchasesOffering {
  const { oneTrip = null, monthly = null, annual = null } = packages;
  return {
    identifier,
    serverDescription: identifier,
    metadata: {},
    availablePackages: [oneTrip, monthly, annual].filter((pkg): pkg is PurchasesPackage => pkg !== null),
    lifetime: null,
    annual,
    sixMonth: null,
    threeMonth: null,
    twoMonth: null,
    monthly,
    weekly: null,
  } as unknown as PurchasesOffering;
}

/** What `Purchases.getOfferings()` answers: `current` (Settings) with monthly and yearly, `all.trip` (a lock) with one-trip too. */
export function offeringsFixture(overrides: Partial<{ current: PurchasesOffering | null; trip: PurchasesOffering | null }> = {}): PurchasesOfferings {
  const current = 'current' in overrides ? overrides.current! : offeringFixture('default', { monthly: monthlyPackageFixture, annual: yearlyPackageFixture });
  const trip = 'trip' in overrides ? overrides.trip : offeringFixture('trip', { oneTrip: oneTripPackageFixture, monthly: monthlyPackageFixture, annual: yearlyPackageFixture });
  return { current, all: { ...(current ? { default: current } : {}), ...(trip ? { trip } : {}) } } as unknown as PurchasesOfferings;
}

/**
 * What `Purchases.purchasePackage` answers. `pro`: whether the answer carries an active `travelo_pro` entitlement; a subscription
 * has it by default, a one-time purchase does not need it.
 */
export function purchaseAnswer(pkg: PurchasesPackage, { pro = pkg.product.productCategory === 'SUBSCRIPTION' }: { pro?: boolean } = {}): MakePurchaseResult {
  return {
    productIdentifier: pkg.product.identifier,
    customerInfo: customerInfoFixture({ pro }),
    transaction: { transactionIdentifier: 'tx-1', productIdentifier: pkg.product.identifier, purchaseDate: '2026-12-25T10:00:00Z', purchaseToken: null, originalJson: null, signature: null },
  };
}

// Same values as the real enum (@revenuecat/purchases-typescript-internal); not jest mocks, so the reset leaves them alone.
export const PURCHASES_ERROR_CODE = {
  PURCHASE_CANCELLED_ERROR: '1',
  STORE_PROBLEM_ERROR: '2',
  PRODUCT_ALREADY_PURCHASED_ERROR: '6',
  NETWORK_ERROR: '10',
  PAYMENT_PENDING_ERROR: '20',
} as const;

/** An SDK error with the given `PURCHASES_ERROR_CODE`. */
export const purchasesError = (code: string) => Object.assign(new Error(`purchases error ${code}`), { code });

export const purchasesMock = {
  configure: jest.fn(),
  logIn: jest.fn(),
  logOut: jest.fn(),
  getCustomerInfo: jest.fn(),
  getAppUserID: jest.fn(),
  addCustomerInfoUpdateListener: jest.fn(),
  removeCustomerInfoUpdateListener: jest.fn(),
  getOfferings: jest.fn(),
  purchasePackage: jest.fn(),
  restorePurchases: jest.fn(),
  // The SDK's statics on its default export.
  PURCHASES_ERROR_CODE,
};

// Default behaviour; also re-applied on every reset so once-queues (mockReturnValueOnce) never leak between tests.
function applyPurchasesDefaults() {
  purchasesMock.logIn.mockImplementation(async () => ({ customerInfo: customerInfoFixture({ pro: false }), created: false }));
  purchasesMock.logOut.mockImplementation(async () => customerInfoFixture({ pro: false }));
  purchasesMock.getCustomerInfo.mockImplementation(async () => customerInfoFixture({ pro: false }));
  // An anonymous SDK user: differs from every Supabase user id.
  purchasesMock.getAppUserID.mockImplementation(async () => '$RCAnonymousID:test');
  purchasesMock.addCustomerInfoUpdateListener.mockImplementation((listener: Listener) => {
    listeners.add(listener);
  });
  purchasesMock.removeCustomerInfoUpdateListener.mockImplementation((listener: Listener) => listeners.delete(listener));
  purchasesMock.getOfferings.mockImplementation(async () => offeringsFixture());
  purchasesMock.purchasePackage.mockImplementation(async (pkg: PurchasesPackage) => purchaseAnswer(pkg));
  purchasesMock.restorePurchases.mockImplementation(async () => customerInfoFixture({ pro: false }));
}
applyPurchasesDefaults();

export const purchasesUiMock = {
  presentCustomerCenter: jest.fn(),
};

/** Delivers a customer-info update to every listener registered through the mock. */
export function emitCustomerInfo(customerInfo: CustomerInfo) {
  listeners.forEach((listener) => listener(customerInfo));
}

export function resetPurchasesMocks() {
  listeners.clear();
  Object.values(purchasesMock).forEach((value) => {
    if (jest.isMockFunction(value)) value.mockReset();
  });
  applyPurchasesDefaults();
  Object.values(purchasesUiMock).forEach((fn) => fn.mockClear());
}
