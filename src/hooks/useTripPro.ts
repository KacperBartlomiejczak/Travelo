import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { PurchasesPackage } from 'react-native-purchases';

import { fetchAppTripUnlocked, unlockAppTrip } from '@/data/app-trip-unlock';
import { currentUserEpoch, isEpochCurrent } from '@/data/local-store';
import { buyPackage, buySubscription, fetchProPackages } from '@/data/purchases';
import { TripPlanCallError } from '@/data/trip-plan';
import { useIsOffline } from '@/providers/BudgetSync';
import { useIsProIdentityConfirmed, useProStatus } from '@/providers/Purchases';

import { useRefetchOnReconnect } from './useRefetchOnReconnect';

export const tripUnlockKey = (tripId: string) => ['trip-unlock', tripId] as const;
const packagesKey = (source: 'trip' | 'settings') => ['pro-packages', source] as const;
// One flag per user, not per trip: any unlock uses up the oldest unused payment. It lists the trips that payment may have been used
// for (empty = none waiting): the trip it was bought for, and any trip whose first unlock call failed meanwhile (the server may have
// used the payment and the answer been lost). Invariant: every listed trip was known to be LOCKED while the payment already waited
// (the bought-for trip: the server had just said no_purchase; any other: read as locked before its first unlock call), so a listed
// trip that reads unlocked later proves the payment went there. In the cache, so the session's clear() forgets it; `skipToken`: never fetched, so an
// invalidation cannot wipe it.
const paymentWaitingKey = ['trip-pro-payment-waiting'] as const;

// Module-level, not per hook: a paywall closed and opened again during a run must not start a second payment. Tied to the user
// epoch: the run of a user who signed out is neither joined nor waited for by the next one.
let running: { tripId: string; epoch: number; promise: Promise<TripProOutcome> } | null = null;
let subscription: { epoch: number; promise: Promise<SubscribeOutcome> } | null = null;

export type TripProOutcome = 'unlocked' | 'cancelled' | 'pending' | 'unrecorded' | 'unavailable' | 'offline' | 'unconfirmed' | 'failed';
export type SubscribeOutcome = 'subscribed' | 'cancelled' | 'pending' | 'inactive' | 'offline' | 'unconfirmed' | 'failed';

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
  const { data: waitingFor } = useQuery<string[]>({ queryKey: paymentWaitingKey, queryFn: skipToken, initialData: [], staleTime: Infinity, gcTime: Infinity });
  const [buying, setBuying] = useState(false);

  const waiting = () => queryClient.getQueryData<string[]>(paymentWaitingKey) ?? [];
  const setWaiting = (trips: string[]) => queryClient.setQueryData<string[]>(paymentWaitingKey, trips);
  // `epoch` is the user's at the tap; a run of a user who has gone writes nothing and starts nothing.
  const unlocked = async (id: string, status: 'unlocked' | 'already_unlocked', epoch: number): Promise<TripProOutcome> => {
    // 'unlocked' used the payment; 'already_unlocked' used none, unless the payment may have been used for this trip.
    if (status === 'unlocked' || waiting().includes(id)) setWaiting([]);
    // An older read still in flight must not overwrite the unlock with "false".
    await queryClient.cancelQueries({ queryKey: tripUnlockKey(id), exact: true });
    if (!isEpochCurrent(epoch)) return 'failed';
    queryClient.setQueryData(tripUnlockKey(id), true);
    return 'unlocked';
  };

  // The server says "no payment" for this trip while one waits. If the payment was in fact used for a listed trip whose answer was
  // lost (that trip now reads as unlocked), nothing waits any more. Never a new payment on doubt, and never in this same tap:
  // the button promised there would be none.
  const usedElsewhere = async (id: string, epoch: number): Promise<TripProOutcome> => {
    const others = waiting().filter((trip) => trip !== id);
    const reads = await Promise.all(others.map((trip) => fetchAppTripUnlocked(trip).catch(() => false)));
    const used = others.filter((_, index) => reads[index]);
    await Promise.all(used.map((trip) => queryClient.cancelQueries({ queryKey: tripUnlockKey(trip), exact: true })));
    if (!isEpochCurrent(epoch)) return 'failed';
    if (used.length === 0) return 'unrecorded';
    setWaiting([]);
    used.forEach((trip) => queryClient.setQueryData(tripUnlockKey(trip), true));
    return 'cancelled';
  };

  const run = async (id: string, pkg: PurchasesPackage | null, epoch: number): Promise<TripProOutcome> => {
    if (!isEpochCurrent(epoch)) return 'failed';
    if (offline) return 'offline';
    if (!confirmed) return 'unconfirmed';
    const callFailed = (error: unknown): TripProOutcome => (error instanceof TripPlanCallError && error.kind === 'offline' ? 'offline' : 'failed');
    // A payment waits and this trip is not listed: only a trip read as locked may join the list, so an already unlocked trip
    // (another phone, a stale screen) must not look like the place the payment went.
    if (waiting().length > 0 && !waiting().includes(id)) {
      let known;
      try {
        known = await fetchAppTripUnlocked(id);
      } catch (error) {
        return isEpochCurrent(epoch) ? callFailed(error) : 'failed';
      }
      if (!isEpochCurrent(epoch)) return 'failed';
      if (known) return unlocked(id, 'already_unlocked', epoch);
    }
    // The server first: an earlier payment may be unused. If it cannot be asked, no payment starts that could not be recorded.
    let status;
    try {
      status = await unlockAppTrip(id);
    } catch (error) {
      if (!isEpochCurrent(epoch)) return 'failed';
      // The server may have used the waiting payment for this trip and the answer been lost.
      const waitingNow = waiting();
      if (waitingNow.length > 0 && !waitingNow.includes(id)) setWaiting([...waitingNow, id]);
      return callFailed(error);
    }
    if (!isEpochCurrent(epoch)) return 'failed';
    if (status !== 'no_purchase') return unlocked(id, status, epoch);
    // Paid but not recorded yet: never a second payment.
    if (waiting().length > 0) return usedElsewhere(id, epoch);
    if (!pkg) return 'unavailable';
    let bought;
    try {
      bought = await buyPackage(pkg);
    } catch {
      return 'failed';
    }
    if (!isEpochCurrent(epoch)) return 'failed';
    if (bought !== 'purchased') return bought;
    // Remembered before the call, so a failed call cannot lead to paying again.
    setWaiting([id]);
    try {
      const recorded = await unlockAppTrip(id);
      if (!isEpochCurrent(epoch)) return 'failed';
      if (recorded !== 'no_purchase') return unlocked(id, recorded, epoch);
    } catch {
      // The payment stays waiting; the next tap asks the server again.
    }
    return isEpochCurrent(epoch) ? 'unrecorded' : 'failed';
  };

  const buy = (pkg: PurchasesPackage | null): Promise<TripProOutcome> => {
    if (tripId === undefined) return Promise.resolve('failed');
    const epoch = currentUserEpoch();
    let promise: Promise<TripProOutcome>;
    if (running?.tripId === tripId && running.epoch === epoch) promise = running.promise;
    else {
      const before = running?.epoch === epoch ? running.promise : undefined;
      const mine: Promise<TripProOutcome> = (async () => {
        await before;
        return run(tripId, pkg, epoch);
      })().finally(() => {
        if (running?.promise === mine) running = null;
      });
      running = { tripId, epoch, promise: mine };
      promise = mine;
    }
    setBuying(true);
    void promise.finally(() => setBuying(false));
    return promise;
  };

  return { buy, buying, paymentWaiting: tripId !== undefined && (waitingFor?.length ?? 0) > 0 };
}

/** Buys a subscription package. `subscribe` never rejects; a second tap joins the purchase that is running. */
export function useSubscribe() {
  const offline = useIsOffline();
  const confirmed = useIsProIdentityConfirmed();
  const [subscribing, setSubscribing] = useState(false);

  const subscribe = (pkg: PurchasesPackage): Promise<SubscribeOutcome> => {
    const epoch = currentUserEpoch();
    let current = subscription?.epoch === epoch ? subscription : null;
    if (!current) {
      const mine: Promise<SubscribeOutcome> = (async (): Promise<SubscribeOutcome> => {
        if (!isEpochCurrent(epoch)) return 'failed';
        if (offline) return 'offline';
        if (!confirmed) return 'unconfirmed';
        try {
          const bought = await buySubscription(pkg);
          if (!isEpochCurrent(epoch)) return 'failed';
          return bought === 'purchased' ? 'subscribed' : bought;
        } catch {
          return 'failed';
        }
      })().finally(() => {
        if (subscription?.promise === mine) subscription = null;
      });
      current = subscription = { epoch, promise: mine };
    }
    const { promise } = current;
    setSubscribing(true);
    void promise.finally(() => setSubscribing(false));
    return promise;
  };

  return { subscribe, subscribing };
}
