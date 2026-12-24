import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { fetchAppWeather } from '@/data/app-weather';
import { WeatherFetchError } from '@/data/weather';
import { findAirport } from '@/lib/airport-search';
import { isoToLocal } from '@/lib/time';
import { weatherCard, weatherPeriod } from '@/lib/weather';
import { useIsOffline } from '@/providers/BudgetSync';

const MINUTE_MS = 60_000;
const REFRESH_MS = 30 * MINUTE_MS;
// Google's terms: hourly forecasts may be kept for one hour at most.
const MAX_AGE_MS = 2 * REFRESH_MS;

// The phone's clock right now; named so effects can read it without the compiler taking it for a render-time read.
const readClock = () => Date.now();

type Trip = { destination: string; startDate: string; endDate: string };

/**
 * The Home weather card's data (home-weather): memory only, refreshed after 30 minutes on focus and on returning to
 * the foreground, never shown or kept past one hour. Age is the phone's receive time, so its clock cannot lie to us.
 */
export function useWeather(trip: Trip) {
  const queryClient = useQueryClient();
  const offline = useIsOffline();
  const airport = findAirport(trip.destination);
  const timeZone = airport?.timezone ?? 'UTC';
  const [now, setNow] = useState(readClock);

  const today = isoToLocal(new Date(now).toISOString(), timeZone).slice(0, 10);
  const period = airport
    ? weatherPeriod({ startDate: trip.startDate, endDate: trip.endDate, countryCode: airport.countryCode, today })
    : ({ kind: 'none' } as const);
  const request = period.kind === 'during' || period.kind === 'before' ? { airport: trip.destination, date: period.date } : null;
  const queryKey = ['weather', request?.airport ?? null, request?.date ?? null] as const;

  const query = useQuery({
    queryKey,
    queryFn: () => fetchAppWeather(request!),
    enabled: request !== null && !offline,
    networkMode: 'always',
    retry: false,
    staleTime: REFRESH_MS,
    gcTime: 0, // not kept once nobody shows it: the one-hour limit then needs no timer
    refetchOnWindowFocus: false,
  });
  const { data, dataUpdatedAt } = query;

  // `now` is state and may be older than data that just arrived, so only a full hour counts as expired here.
  const expired = data !== undefined && now - dataUpdatedAt >= MAX_AGE_MS;
  useEffect(() => {
    // The phone's clock is read right now: data "from the future" means it was set back, so it cannot be trusted either.
    const age = readClock() - dataUpdatedAt;
    // Online this refetches (the query is enabled); offline it only clears.
    if (data !== undefined && (age >= MAX_AGE_MS || age < 0)) void queryClient.resetQueries({ queryKey, exact: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- queryKey is rebuilt every render; `now` re-checks after every clock reading
  }, [data, dataUpdatedAt, now, queryClient, request?.airport, request?.date]);

  // Wakes the hook at the next half hour (midnight and the hour change at the destination, also in :30 zones) and when the data expires.
  // The delay comes from the clock read now, not from `now`, which may be older than the data that just arrived.
  useEffect(() => {
    const current = readClock();
    const boundary = (Math.floor(current / REFRESH_MS) + 1) * REFRESH_MS;
    const expiry = dataUpdatedAt + MAX_AGE_MS;
    const wakeAt = data !== undefined && expiry > current ? Math.min(boundary, expiry) : boundary;
    const timer = setTimeout(() => setNow(readClock()), wakeAt - current);
    return () => clearTimeout(timer);
  }, [now, data, dataUpdatedAt]);

  const enabled = request !== null && !offline;
  const refreshIfDue = useCallback(() => {
    const current = readClock();
    setNow(current);
    if (!enabled) return;
    const state = queryClient.getQueryState(queryKey);
    if (current - Math.max(state?.dataUpdatedAt ?? 0, state?.errorUpdatedAt ?? 0) >= REFRESH_MS) {
      void queryClient.refetchQueries({ queryKey, exact: true }, { cancelRefetch: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- queryKey is rebuilt every render; its parts are the deps
  }, [enabled, queryClient, request?.airport, request?.date]);
  useFocusEffect(refreshIfDue);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && refreshIfDue());
    return () => subscription.remove();
  }, [refreshIfDue]);

  const card = data && !expired && (period.kind === 'during' || period.kind === 'before') ? weatherCard(data.hours, period.kind, new Date(now)) : null;
  const failure = query.error instanceof WeatherFetchError ? query.error.kind : query.isError ? 'failed' : null;

  const status =
    period.kind === 'none'
      ? 'none'
      : period.kind === 'early'
        ? 'early'
        : card
          ? 'data'
          : offline
            ? 'offline'
            : failure === 'limit_reached'
              ? 'limit'
              : failure === 'offline'
                ? 'unreachable' // the phone says online but the call found no network; nothing refetches by itself
                : failure || (data && !expired)
                  ? 'error'
                  : 'loading';

  return {
    status,
    period,
    card,
    timeZone,
    offline,
    /** When the phone received the data, for "Saved 08:10". */
    savedAt: dataUpdatedAt,
    retry: () => {
      setNow(readClock());
      void query.refetch();
    },
  } as const;
}
