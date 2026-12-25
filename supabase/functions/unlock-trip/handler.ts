// Unlocks PRO for one trip with an unused trip_pro store purchase (trip-pro plan, step 2).
// No Deno globals: everything is injected through the ports.
import {
  UnlockTripRequestSchema,
  type UnlockTripError,
  type UnlockTripResponse,
} from '../../../src/schemas/trip-unlock.ts';

export type AuthResult = { kind: 'user'; id: string } | { kind: 'invalid' };
export interface TripPurchase { id: string; isSandbox: boolean; store: string; purchasedAt: string }

/** RevenueCat's own test store: anyone with the public test key can buy there, so it is never production. */
export const TEST_STORE = 'test_store';

/** SANDBOX_PURCHASE_STORES, e.g. "app_store" or "test_store": comma separated, spaces and empty items ignored. */
export function parseSandboxStores(value: string | undefined): string[] {
  return (value ?? '').split(',').map((s) => s.trim()).filter((s) => s.length > 0);
}
export type SaveUnlockResult = 'saved' | 'transaction_used' | 'trip_unlocked' | 'trip_gone';

export interface UnlockTripPorts {
  /** Stores whose sandbox (test) purchases are accepted; empty = none. */
  sandboxStores: string[];
  authenticate(jwt: string): Promise<AuthResult>;
  tripOwner(tripId: string): Promise<string | null>;
  isUnlocked(tripId: string): Promise<boolean>;
  listPurchases(userId: string): Promise<TripPurchase[]>;
  saveUnlock(input: { transactionId: string; tripId: string; userId: string; isSandbox: boolean }): Promise<SaveUnlockResult>;
}

export interface UnlockTripHttpRequest {
  method: string;
  authorization: string | null;
  body: unknown;
}

export interface HandlerResponse {
  status: number;
  body: UnlockTripResponse | UnlockTripError;
}

const fail = (status: number, error: UnlockTripError['error']): HandlerResponse => ({ status, body: { error } });
const done = (status: UnlockTripResponse['status']): HandlerResponse => ({ status: 200, body: { status } });

export async function handleUnlockTrip({ method, authorization, body }: UnlockTripHttpRequest, ports: UnlockTripPorts): Promise<HandlerResponse> {
  if (method !== 'POST') return fail(405, 'invalid_input');
  const jwt = /^Bearer (\S+)$/.exec(authorization ?? '')?.[1];
  if (!jwt) return fail(401, 'unauthorized');
  let auth: AuthResult;
  try {
    auth = await ports.authenticate(jwt);
  } catch {
    return fail(500, 'upstream_failed');
  }
  if (auth.kind === 'invalid') return fail(401, 'unauthorized');
  const userId = auth.id; // always from the token, never from the body

  const input = UnlockTripRequestSchema.safeParse(body);
  if (!input.success) return fail(400, 'invalid_input');
  const { tripId } = input.data;

  try {
    // A missing trip and someone else's trip look the same, so trip ids cannot be probed.
    if ((await ports.tripOwner(tripId)) !== userId) return fail(403, 'forbidden');
    if (await ports.isUnlocked(tripId)) return done('already_unlocked');
  } catch {
    return fail(500, 'upstream_failed');
  }

  let purchases: TripPurchase[];
  try {
    purchases = await ports.listPurchases(userId);
  } catch {
    return fail(503, 'upstream_failed');
  }
  const usable = purchases
    .filter((p) => (!p.isSandbox && p.store !== TEST_STORE) || ports.sandboxStores.includes(p.store))
    .sort((a, b) => Date.parse(a.purchasedAt) - Date.parse(b.purchasedAt));

  try {
    for (const purchase of usable) {
      const result = await ports.saveUnlock({ transactionId: purchase.id, tripId, userId, isSandbox: purchase.isSandbox });
      if (result === 'saved') return done('unlocked');
      if (result === 'trip_unlocked') return done('already_unlocked');
      if (result === 'trip_gone') return fail(403, 'forbidden');
    }
    // A parallel call for the same trip may have just used the only purchase.
    return done((await ports.isUnlocked(tripId)) ? 'already_unlocked' : 'no_purchase');
  } catch {
    return fail(500, 'upstream_failed');
  }
}
