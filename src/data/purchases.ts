import Purchases, { type PurchasesStoreProduct } from 'react-native-purchases';

import { RevenueCatConfigSchema, TRIP_PRO_PRODUCT_ID } from '@/schemas';

let configured = false;

/** Configures the RevenueCat SDK once per app run; repeat calls do nothing. Throws naming the variable (never its value) if the key is invalid. */
export function configurePurchases(): void {
  if (configured) return;
  // Expo inlines EXPO_PUBLIC_* only for static `process.env.NAME` access.
  const config = RevenueCatConfigSchema.safeParse({ apiKey: process.env.EXPO_PUBLIC_REVENUECAT_API_KEY });
  if (!config.success) throw new Error('Invalid RevenueCat env variable: EXPO_PUBLIC_REVENUECAT_API_KEY');
  Purchases.configure({ apiKey: config.data.apiKey });
  configured = true;
}

/** The store product of PRO for one trip, or null when the store does not know it. */
export async function fetchTripProProduct(): Promise<PurchasesStoreProduct | null> {
  const products = await Purchases.getProducts([TRIP_PRO_PRODUCT_ID], Purchases.PRODUCT_CATEGORY.NON_SUBSCRIPTION);
  return products.find((product) => product.identifier === TRIP_PRO_PRODUCT_ID) ?? null;
}

/** Opens the store for the product; any error other than the mapped codes is rethrown. */
export async function buyTripPro(product: PurchasesStoreProduct): Promise<'purchased' | 'cancelled' | 'pending'> {
  try {
    await Purchases.purchaseStoreProduct(product);
    return 'purchased';
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    if (code === Purchases.PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) return 'cancelled';
    if (code === Purchases.PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) return 'pending';
    // Android: paid earlier but not consumed yet; the server can still use that payment.
    if (code === Purchases.PURCHASES_ERROR_CODE.PRODUCT_ALREADY_PURCHASED_ERROR) return 'purchased';
    throw error;
  }
}
