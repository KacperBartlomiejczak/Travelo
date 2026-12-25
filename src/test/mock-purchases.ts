import type { CustomerInfo, PurchasesStoreProduct } from 'react-native-purchases';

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

/** The store product of PRO for one trip (`trip_pro`), as the SDK returns it. */
export const tripProProductFixture = {
  identifier: 'trip_pro',
  description: 'PRO for one trip',
  title: 'Trip PRO',
  price: 20,
  priceString: '20,00 zł',
  currencyCode: 'PLN',
  introPrice: null,
  discounts: null,
  productCategory: 'NON_SUBSCRIPTION',
  productType: 'CONSUMABLE',
  subscriptionPeriod: null,
  defaultOption: null,
  subscriptionOptions: null,
  presentedOfferingIdentifier: null,
  presentedOfferingContext: null,
  pricePerWeek: null,
  pricePerMonth: null,
  pricePerYear: null,
  pricePerWeekString: null,
  pricePerMonthString: null,
  pricePerYearString: null,
} as unknown as PurchasesStoreProduct;

// Same values as the real enums (@revenuecat/purchases-typescript-internal); not jest mocks, so the reset leaves them alone.
export const PRODUCT_CATEGORY = { SUBSCRIPTION: 'SUBSCRIPTION', NON_SUBSCRIPTION: 'NON_SUBSCRIPTION' } as const;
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
  getProducts: jest.fn(),
  purchaseStoreProduct: jest.fn(),
  // The SDK's statics on its default export.
  PRODUCT_CATEGORY,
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
  purchasesMock.getProducts.mockImplementation(async () => [tripProProductFixture]);
  purchasesMock.purchaseStoreProduct.mockImplementation(async (product: PurchasesStoreProduct) => ({
    productIdentifier: product.identifier,
    customerInfo: customerInfoFixture({ pro: false }),
    transaction: { transactionIdentifier: 'tx-1', productIdentifier: product.identifier, purchaseDate: '2026-12-25T10:00:00Z' },
  }));
}
applyPurchasesDefaults();

export const purchasesUiMock = {
  presentPaywall: jest.fn(),
  presentCustomerCenter: jest.fn(),
};

// Same values as the real PAYWALL_RESULT enum (@revenuecat/purchases-typescript-internal).
export const PAYWALL_RESULT = {
  NOT_PRESENTED: 'NOT_PRESENTED',
  ERROR: 'ERROR',
  CANCELLED: 'CANCELLED',
  PURCHASED: 'PURCHASED',
  RESTORED: 'RESTORED',
} as const;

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
