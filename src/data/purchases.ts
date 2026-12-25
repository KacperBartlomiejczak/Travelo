import Purchases, { type PurchasesPackage } from 'react-native-purchases';

import { hasPro } from '@/lib/pro';
import { RevenueCatConfigSchema } from '@/schemas';

// The package of PRO for one trip in the `trip` offering (RevenueCat dashboard).
const ONE_TRIP_PACKAGE_ID = 'one_trip';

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

export type ProPackages = { oneTrip: PurchasesPackage | null; monthly: PurchasesPackage | null; yearly: PurchasesPackage | null };

/**
 * The packages of a paywall: 'trip' (a lock in a trip, with one-time PRO) reads the `trip` offering, 'settings' the current one.
 * Null when the offering is missing. A missing package is null.
 */
export async function fetchProPackages(source: 'trip' | 'settings'): Promise<ProPackages | null> {
  const offerings = await Purchases.getOfferings();
  const offering = source === 'trip' ? offerings.all.trip : offerings.current;
  if (!offering) return null;
  const oneTrip = source === 'trip' ? (offering.availablePackages.find((pkg) => pkg.identifier === ONE_TRIP_PACKAGE_ID) ?? null) : null;
  return { oneTrip, monthly: offering.monthly, yearly: offering.annual };
}

/** Opens the store for the package; any error other than the mapped codes is rethrown. */
export async function buyPackage(pkg: PurchasesPackage): Promise<'purchased' | 'cancelled' | 'pending'> {
  try {
    await Purchases.purchasePackage(pkg);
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

/** Asks the store for the user's earlier purchases; whether PRO is active after that. */
export async function restorePro(): Promise<boolean> {
  return hasPro(await Purchases.restorePurchases());
}
