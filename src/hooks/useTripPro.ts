import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { fetchAppTripUnlocked, unlockAppTrip } from '@/data/app-trip-unlock';
import { buyTripPro, fetchTripProProduct } from '@/data/purchases';
import { TripPlanCallError } from '@/data/trip-plan';
import { useIsOffline } from '@/providers/BudgetSync';
import { useIsProIdentityConfirmed, useProStatus } from '@/providers/Purchases';

import { useRefetchOnReconnect } from './useTripPlan';

export const tripUnlockKey = (tripId: string) => ['trip-unlock', tripId] as const;
const productKey = ['trip-pro-product'] as const;
// One flag per user, not per trip: any unlock uses up the oldest unused payment. It holds the trip the payment was made for
// (null = none). In the cache, so the session's clear() forgets it; `skipToken`: never fetched, so an invalidation cannot wipe it.
const paymentWaitingKey = ['trip-pro-payment-waiting'] as const;

// Module-level, not per hook: a sheet closed and opened again during a run must not start a second payment.
let running: { tripId: string; promise: Promise<TripProOutcome> } | null = null;

export type TripProOutcome = 'unlocked' | 'cancelled' | 'pending' | 'unrecorded' | 'unavailable' | 'offline' | 'unconfirmed' | 'failed';

/**
 * Whether the trip was unlocked by a purchase (`unlocked` is undefined while not known; `loading` is true only while the first
 * read runs, so a failed read is "not known" but no longer loading). Read whatever the subscription says: a subscriber
 * can own a purchased trip too, which the delete warning needs. An unlock, once read, is final; a locked trip is read again on mount.
 */
export function useTripUnlocked(tripId: string, enabled = true): { unlocked: boolean | undefined; loading: boolean } {
  useRefetchOnReconnect(tripUnlockKey(tripId), true);
  const { data, isLoading } = useQuery({
    queryKey: tripUnlockKey(tripId),
    queryFn: ({ signal }) => fetchAppTripUnlocked(tripId, signal),
    enabled,
    networkMode: 'always',
    retry: false,
    staleTime: (query) => (query.state.data === true ? Infinity : 0),
  });
  return { unlocked: data, loading: isLoading };
}

/**
 * PRO for this trip: a subscriber, or the trip was unlocked. 'unknown' while not known (loading, offline, RevenueCat
 * not answered yet), so neither a subscriber nor an unlocked trip ever shows locks.
 */
export function useTripPro(tripId: string): 'pro' | 'free' | 'unknown' {
  const subscriber = useProStatus();
  // A subscriber needs no read to be "pro".
  const { unlocked } = useTripUnlocked(tripId, subscriber !== true);
  if (subscriber === true || unlocked === true) return 'pro';
  return subscriber === false && unlocked === false ? 'free' : 'unknown';
}

/** The store product of PRO for one trip (null = the store does not know it), for its price. Read only while `enabled`. */
export function useTripProProduct(enabled = true) {
  useRefetchOnReconnect(productKey, true);
  return useQuery({ queryKey: productKey, queryFn: fetchTripProProduct, networkMode: 'always', retry: false, enabled });
}

/** Buys PRO for the trip. `buy` never rejects; a tap for the same trip joins its run, a tap for another trip waits for it. */
export function useBuyTripPro(tripId: string) {
  const queryClient = useQueryClient();
  const offline = useIsOffline();
  const confirmed = useIsProIdentityConfirmed();
  const { data: waitingFor } = useQuery<string | null>({ queryKey: paymentWaitingKey, queryFn: skipToken, initialData: null, staleTime: Infinity, gcTime: Infinity });
  const [buying, setBuying] = useState(false);

  const waiting = () => queryClient.getQueryData<string | null>(paymentWaitingKey) ?? null;
  const setWaiting = (trip: string | null) => queryClient.setQueryData<string | null>(paymentWaitingKey, trip);
  const unlocked = async (status: 'unlocked' | 'already_unlocked'): Promise<TripProOutcome> => {
    // 'already_unlocked' used no payment, unless it is this trip's own payment whose answer was lost.
    if (status === 'unlocked' || waiting() === tripId) setWaiting(null);
    // An older read still in flight must not overwrite the unlock with "false".
    await queryClient.cancelQueries({ queryKey: tripUnlockKey(tripId), exact: true });
    queryClient.setQueryData(tripUnlockKey(tripId), true);
    return 'unlocked';
  };

  const run = async (): Promise<TripProOutcome> => {
    if (offline) return 'offline';
    if (!confirmed) return 'unconfirmed';
    // The server first: an earlier payment may be unused. If it cannot be asked, no payment starts that could not be recorded.
    let status;
    try {
      status = await unlockAppTrip(tripId);
    } catch (error) {
      return error instanceof TripPlanCallError && error.kind === 'offline' ? 'offline' : 'failed';
    }
    if (status !== 'no_purchase') return unlocked(status);
    // Paid but not recorded yet: never a second payment.
    if (waiting() !== null) return 'unrecorded';
    let product;
    try {
      product = await queryClient.ensureQueryData({ queryKey: productKey, queryFn: fetchTripProProduct });
    } catch {
      return 'failed';
    }
    if (!product) return 'unavailable';
    let bought;
    try {
      bought = await buyTripPro(product);
    } catch {
      return 'failed';
    }
    if (bought !== 'purchased') return bought;
    // Remembered before the call, so a failed call cannot lead to paying again.
    setWaiting(tripId);
    try {
      const recorded = await unlockAppTrip(tripId);
      if (recorded !== 'no_purchase') return unlocked(recorded);
    } catch {
      // The payment stays waiting; the next tap asks the server again.
    }
    return 'unrecorded';
  };

  const buy = (): Promise<TripProOutcome> => {
    let promise: Promise<TripProOutcome>;
    if (running?.tripId === tripId) promise = running.promise;
    else {
      const before = running?.promise;
      const mine: Promise<TripProOutcome> = (async () => {
        await before;
        return run();
      })().finally(() => {
        if (running?.promise === mine) running = null;
      });
      running = { tripId, promise: mine };
      promise = mine;
    }
    setBuying(true);
    void promise.finally(() => setBuying(false));
    return promise;
  };

  return { buy, buying, paymentWaiting: waitingFor !== null };
}
