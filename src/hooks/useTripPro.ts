import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { PurchasesPackage } from 'react-native-purchases';

import { fetchAppTripUnlocked, unlockAppTrip } from '@/data/app-trip-unlock';
import { buyPackage, fetchProPackages } from '@/data/purchases';
import { TripPlanCallError } from '@/data/trip-plan';
import { useIsOffline } from '@/providers/BudgetSync';
import { useIsProIdentityConfirmed, useProStatus } from '@/providers/Purchases';

import { useRefetchOnReconnect } from './useRefetchOnReconnect';

export const tripUnlockKey = (tripId: string) => ['trip-unlock', tripId] as const;
const packagesKey = (source: 'trip' | 'settings') => ['pro-packages', source] as const;
// One flag per user, not per trip: any unlock uses up the oldest unused payment. It holds the trip the payment was made for
// (null = none). In the cache, so the session's clear() forgets it; `skipToken`: never fetched, so an invalidation cannot wipe it.
const paymentWaitingKey = ['trip-pro-payment-waiting'] as const;

// Module-level, not per hook: a paywall closed and opened again during a run must not start a second payment.
let running: { tripId: string; promise: Promise<TripProOutcome> } | null = null;
let subscription: Promise<SubscribeOutcome> | null = null;

export type TripProOutcome = 'unlocked' | 'cancelled' | 'pending' | 'unrecorded' | 'unavailable' | 'offline' | 'unconfirmed' | 'failed';
export type SubscribeOutcome = 'subscribed' | 'cancelled' | 'pending' | 'offline' | 'unconfirmed' | 'failed';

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
 * PRO for this trip, or for the account when there is no trip: a subscriber, or the trip was unlocked. 'unknown' while not known
 * (loading, offline, RevenueCat not answered yet), so neither a subscriber nor an unlocked trip ever shows locks.
 */
export function useTripPro(tripId?: string): 'pro' | 'free' | 'unknown' {
  const subscriber = useProStatus();
  // A subscriber needs no read to be "pro".
  const { unlocked } = useTripUnlocked(tripId ?? '', tripId !== undefined && subscriber !== true);
  if (subscriber === true || unlocked === true) return 'pro';
  return subscriber === false && (tripId === undefined || unlocked === false) ? 'free' : 'unknown';
}

/** The packages of a paywall (null = the store has no such offering), for their prices. Read only while `enabled`. */
export function useProPackages(source: 'trip' | 'settings', enabled = true) {
  useRefetchOnReconnect(packagesKey(source), true);
  return useQuery({ queryKey: packagesKey(source), queryFn: () => fetchProPackages(source), networkMode: 'always', retry: false, enabled });
}

/**
 * Buys PRO for the trip with the package the user saw (null = none: only a payment already made can unlock). `buy` never
 * rejects; a tap for the same trip joins its run, a tap for another trip waits for it. Without a trip it answers 'failed'
 * and does nothing.
 */
export function useBuyTripPro(tripId?: string) {
  const queryClient = useQueryClient();
  const offline = useIsOffline();
  const confirmed = useIsProIdentityConfirmed();
  const { data: waitingFor } = useQuery<string | null>({ queryKey: paymentWaitingKey, queryFn: skipToken, initialData: null, staleTime: Infinity, gcTime: Infinity });
  const [buying, setBuying] = useState(false);

  const waiting = () => queryClient.getQueryData<string | null>(paymentWaitingKey) ?? null;
  const setWaiting = (trip: string | null) => queryClient.setQueryData<string | null>(paymentWaitingKey, trip);
  const unlocked = async (id: string, status: 'unlocked' | 'already_unlocked'): Promise<TripProOutcome> => {
    // 'already_unlocked' used no payment, unless it is this trip's own payment whose answer was lost.
    if (status === 'unlocked' || waiting() === id) setWaiting(null);
    // An older read still in flight must not overwrite the unlock with "false".
    await queryClient.cancelQueries({ queryKey: tripUnlockKey(id), exact: true });
    queryClient.setQueryData(tripUnlockKey(id), true);
    return 'unlocked';
  };

  const run = async (id: string, pkg: PurchasesPackage | null): Promise<TripProOutcome> => {
    if (offline) return 'offline';
    if (!confirmed) return 'unconfirmed';
    // The server first: an earlier payment may be unused. If it cannot be asked, no payment starts that could not be recorded.
    let status;
    try {
      status = await unlockAppTrip(id);
    } catch (error) {
      return error instanceof TripPlanCallError && error.kind === 'offline' ? 'offline' : 'failed';
    }
    if (status !== 'no_purchase') return unlocked(id, status);
    // Paid but not recorded yet: never a second payment.
    if (waiting() !== null) return 'unrecorded';
    if (!pkg) return 'unavailable';
    let bought;
    try {
      bought = await buyPackage(pkg);
    } catch {
      return 'failed';
    }
    if (bought !== 'purchased') return bought;
    // Remembered before the call, so a failed call cannot lead to paying again.
    setWaiting(id);
    try {
      const recorded = await unlockAppTrip(id);
      if (recorded !== 'no_purchase') return unlocked(id, recorded);
    } catch {
      // The payment stays waiting; the next tap asks the server again.
    }
    return 'unrecorded';
  };

  const buy = (pkg: PurchasesPackage | null): Promise<TripProOutcome> => {
    if (tripId === undefined) return Promise.resolve('failed');
    let promise: Promise<TripProOutcome>;
    if (running?.tripId === tripId) promise = running.promise;
    else {
      const before = running?.promise;
      const mine: Promise<TripProOutcome> = (async () => {
        await before;
        return run(tripId, pkg);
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

  return { buy, buying, paymentWaiting: tripId !== undefined && waitingFor !== null };
}

/** Buys a subscription package. `subscribe` never rejects; a second tap joins the purchase that is running. */
export function useSubscribe() {
  const offline = useIsOffline();
  const confirmed = useIsProIdentityConfirmed();
  const [subscribing, setSubscribing] = useState(false);

  const subscribe = (pkg: PurchasesPackage): Promise<SubscribeOutcome> => {
    if (!subscription) {
      const mine: Promise<SubscribeOutcome> = (async (): Promise<SubscribeOutcome> => {
        if (offline) return 'offline';
        if (!confirmed) return 'unconfirmed';
        try {
          const bought = await buyPackage(pkg);
          return bought === 'purchased' ? 'subscribed' : bought;
        } catch {
          return 'failed';
        }
      })().finally(() => {
        if (subscription === mine) subscription = null;
      });
      subscription = mine;
    }
    const promise = subscription;
    setSubscribing(true);
    void promise.finally(() => setSubscribing(false));
    return promise;
  };

  return { subscribe, subscribing };
}
