import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { fetchAppWeather } from '@/data/app-weather';
import { WeatherFetchError } from '@/data/weather';
import { useWeather } from '@/hooks/useWeather';
import type { WeatherHour, WeatherResponse } from '@/schemas';
import { setNetwork } from '@/test/mock-network';

jest.mock('@/data/app-weather', () => ({ fetchAppWeather: jest.fn() }));
// Home is "focused" while the hook is mounted.
let mockFocus: (() => void) | undefined; // lets a test fire "Home gained focus" by hand
jest.mock('expo-router', () => ({
  useFocusEffect: (callback: () => void) => {
    mockFocus = callback;
    jest.requireActual('react').useEffect(callback, [callback]);
  },
}));

const MIN = 60_000;
const START = '2026-11-03';
const END = '2026-11-15';
const trip = { destination: 'BKK', startDate: START, endDate: END };
// 12:00 in Bangkok (UTC+7), during the trip.
const DURING = new Date('2026-11-10T05:00:00Z');

const bangkok = (ms: number) => `${new Date(ms + 7 * 3_600_000).toISOString().slice(0, 13)}:00:00+07:00`;
function response(fromMs: number, temperatureC = 31): WeatherResponse {
  const hours: WeatherHour[] = Array.from({ length: 24 }, (_, i) => ({
    time: bangkok(fromMs + i * 3_600_000),
    temperatureC,
    feelsLikeC: temperatureC + 3,
    condition: 'clear',
    isDaytime: true,
    rainChance: 0,
  }));
  return { hours, fetchedAt: '2026-11-10T05:00:00+00:00' };
}

const fetchMock = jest.mocked(fetchAppWeather);
let client: QueryClient;
let appStateHandler: ((state: AppStateStatus) => void) | undefined;

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const render = (props: typeof trip = trip) => renderHook((p: typeof trip) => useWeather(p), { wrapper, initialProps: props });
// Long enough for the mocked answer (LATENCY) to arrive.
const LATENCY = 2000;
const flush = () => act(async () => void (await jest.advanceTimersByTimeAsync(LATENCY + 100)));
// One minute per act: the hook plans its next wake-up after each render, so a single big jump would skip them.
async function advance(ms: number) {
  for (let left = ms; left > 0; left -= MIN) await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(MIN, left))));
}
const cached = () => client.getQueryCache().findAll({ queryKey: ['weather'] }).filter((q) => q.state.data !== undefined);

beforeEach(() => {
  jest.useFakeTimers({ now: DURING });
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  fetchMock.mockReset();
  fetchMock.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(response(Date.now())), LATENCY)));
  appStateHandler = undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
    appStateHandler = handler as (state: AppStateStatus) => void;
    return { remove: jest.fn() };
  });
});
afterEach(() => {
  client.clear();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('useWeather period', () => {
  it('after the trip: nothing to show and no request', async () => {
    const { result } = await render({ ...trip, endDate: '2026-11-09' });
    await flush();
    expect(result.current.status).toBe('none');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('country without data: nothing to show and no request', async () => {
    const { result } = await render({ ...trip, destination: 'SGN' });
    await flush();
    expect(result.current.status).toBe('none');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('too early: "early" and no request', async () => {
    const { result } = await render({ destination: 'BKK', startDate: '2026-12-20', endDate: '2026-12-30' });
    await flush();
    expect(result.current.status).toBe('early');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('before the trip: asks for the first day', async () => {
    const { result } = await render({ destination: 'BKK', startDate: '2026-11-12', endDate: '2026-11-20' });
    await flush();
    expect(fetchMock).toHaveBeenCalledWith({ airport: 'BKK', date: '2026-11-12' });
    expect(result.current.status).toBe('data');
  });
});

describe('useWeather data', () => {
  it('during the trip: loading, then data for the next 24 hours', async () => {
    const { result } = await render();
    expect(result.current.status).toBe('loading');
    await flush();
    expect(fetchMock).toHaveBeenCalledWith({ airport: 'BKK', date: null });
    expect(result.current.status).toBe('data');
    expect(result.current.card?.headline.temperatureC).toBe(31);
    expect(result.current.savedAt).toBe(DURING.getTime() + LATENCY); // the phone's receive time
  });

  it('offline: no request, "offline"; back online it asks once', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    const { result } = await render();
    await flush();
    expect(result.current.status).toBe('offline');
    expect(fetchMock).not.toHaveBeenCalled();
    await act(() => setNetwork({ isConnected: true, isInternetReachable: true }));
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('data');
  });

  it('offline with data under an hour old keeps showing it and does not ask', async () => {
    const { result } = await render();
    await flush();
    await act(() => setNetwork({ isConnected: false, isInternetReachable: false }));
    await advance(40 * MIN);
    expect(result.current.status).toBe('data');
    expect(result.current.offline).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('data reaching 60 minutes offline disappears and leaves the cache', async () => {
    const { result } = await render();
    await flush();
    await act(() => setNetwork({ isConnected: false, isInternetReachable: false }));
    await advance(59 * MIN);
    expect(result.current.status).toBe('data');
    await advance(MIN);
    await flush(); // the cache notifies listeners on a timer
    expect(result.current.status).toBe('offline');
    expect(cached()).toHaveLength(0);
  });

  it('data reaching 60 minutes online (refreshes failing) disappears from the cache and is refetched', async () => {
    const { result } = await render();
    await flush();
    fetchMock.mockRejectedValue(new WeatherFetchError('failed', 'boom'));
    await advance(31 * MIN);
    await act(async () => appStateHandler?.('active')); // a real refresh, 30+ minutes old
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('data'); // a failed refresh keeps data under an hour old
    await advance(27 * MIN); // about 59 minutes since the data arrived
    expect(result.current.status).toBe('data');
    await advance(2 * MIN);
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(3); // the expired data is dropped and asked for once more
    expect(result.current.status).toBe('error');
    expect(cached()).toHaveLength(0);
  });

  it('measures age with the phone clock at receipt, not the server fetchedAt', async () => {
    fetchMock.mockImplementation(async () => ({ ...response(Date.now()), fetchedAt: '2020-01-01T00:00:00+00:00' }));
    const { result } = await render();
    await flush();
    expect(result.current.status).toBe('data');
  });
});

describe('useWeather refresh', () => {
  it('does not ask on focus while data is under 30 minutes old, asks after', async () => {
    const { result, rerender } = await render();
    await flush();
    await advance(29 * MIN);
    await act(() => appStateHandler?.('active'));
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await advance(2 * MIN);
    await act(() => appStateHandler?.('active'));
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('data');
    await rerender(trip);
  });

  it('asks again on returning to the foreground after 30 minutes', async () => {
    await render();
    await flush();
    jest.setSystemTime(Date.now() + 31 * MIN);
    await act(() => appStateHandler?.('active'));
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('never polls on its own: a quiet hour sends no extra request', async () => {
    await render();
    await flush();
    await advance(29 * MIN);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('a failing server does not cause a request loop', async () => {
    fetchMock.mockRejectedValue(new WeatherFetchError('failed', 'boom'));
    const { result } = await render();
    await flush();
    await advance(3 * 3_600_000);
    expect(result.current.status).toBe('error');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retry asks again and recovers', async () => {
    fetchMock.mockRejectedValueOnce(new WeatherFetchError('failed', 'boom'));
    const { result } = await render();
    await flush();
    expect(result.current.status).toBe('error');
    await act(() => result.current.retry());
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('data');
  });

  it('daily limit gets its own status', async () => {
    fetchMock.mockRejectedValue(new WeatherFetchError('limit_reached', 'limit'));
    const { result } = await render();
    await flush();
    expect(result.current.status).toBe('limit');
  });
});

describe('useWeather clock', () => {
  it('today moves on at midnight at the destination: the trip ends and the card goes away', async () => {
    const { result } = await render({ ...trip, startDate: '2026-11-03', endDate: '2026-11-10' });
    await flush();
    expect(result.current.status).toBe('data');
    await advance(12 * 3_600_000); // 00:00 on 11 Nov in Bangkok
    expect(result.current.status).toBe('none');
  });

  it('the headline hour moves on with the clock', async () => {
    const { result } = await render();
    await flush();
    const first = result.current.card?.headline.time;
    await advance(61 * MIN);
    expect(result.current.card?.headline.time).not.toBe(first);
  });

  it('never shows another trip\'s weather after switching', async () => {
    fetchMock.mockImplementation(async ({ airport }) => response(Date.now(), airport === 'BKK' ? 31 : 12));
    const { result, rerender } = await render();
    await flush();
    expect(result.current.card?.headline.temperatureC).toBe(31);
    fetchMock.mockImplementation(() => new Promise(() => {}));
    await rerender({ ...trip, destination: 'DPS' });
    expect(result.current.status).toBe('loading');
    expect(result.current.card).toBeNull();
  });
});

// The answer arrives later than the hook's last clock reading, as on a real network.
describe('useWeather with a real network delay', () => {
  const slowOk = () => fetchMock.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(response(Date.now())), LATENCY)));
  const slowFail = () => fetchMock.mockImplementation(() => new Promise((_, reject) => setTimeout(() => reject(new WeatherFetchError('failed', 'x')), LATENCY)));

  it('one request, then data', async () => {
    slowOk();
    const { result } = await render();
    await advance(LATENCY + 500);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('data');
  });

  it('a refresh after 30 minutes is one more request and shows data', async () => {
    slowOk();
    const { result } = await render();
    await advance(LATENCY + 500);
    await advance(30 * MIN);
    await act(async () => appStateHandler?.('active'));
    await advance(LATENCY + 500);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('data');
  });

  it('reconnecting is one request and shows data', async () => {
    slowOk();
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    const { result } = await render();
    await act(async () => setNetwork({ isConnected: true, isInternetReachable: true }));
    await advance(LATENCY + 500);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('data');
  });

  it('retry is one more request and shows data', async () => {
    fetchMock.mockRejectedValueOnce(new WeatherFetchError('failed', 'x'));
    const { result } = await render();
    await flush();
    slowOk();
    await act(async () => result.current.retry());
    await advance(LATENCY + 500);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('data');
  });

  it.each([
    ['success', slowOk],
    ['failure', slowFail],
  ])('29 minutes on screen after a slow %s: one request in total', async (_name, arrange) => {
    arrange();
    await render();
    await advance(29 * MIN);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('a phone clock set back past the data does not keep it beyond the limit', async () => {
    slowOk();
    const { result } = await render();
    await advance(LATENCY + 500);
    jest.setSystemTime(Date.now() - 3 * 3_600_000);
    await act(async () => appStateHandler?.('active'));
    await advance(LATENCY + 500);
    expect(cached().every((query) => Date.now() - query.state.dataUpdatedAt >= 0)).toBe(true);
    expect(result.current.status).toBe('data'); // refetched under the new clock
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('focus and foreground together with a request already running send one request', async () => {
    slowOk();
    await render();
    await advance(LATENCY + 500);
    await advance(31 * MIN);
    await act(async () => {
      appStateHandler?.('active');
      mockFocus?.();
    });
    await advance(LATENCY + 500);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retry mid-hour: the headline moves to the next hour at the right time', async () => {
    slowOk();
    const { result } = await render();
    await advance(LATENCY + 500);
    await advance(30 * MIN - LATENCY - 500); // 12:30, the last clock tick
    await advance(29 * MIN); // 12:59
    await act(async () => result.current.retry());
    await advance(LATENCY + 500); // the answer lands around 12:59
    await advance(2 * MIN); // 13:01
    expect(result.current.card?.headline.time.slice(11, 13)).toBe('13');
  });

  it('a network failure while the phone says online is "unreachable" and can be retried', async () => {
    fetchMock.mockRejectedValue(new WeatherFetchError('offline', 'no route'));
    const { result } = await render();
    await advance(LATENCY + 500);
    expect(result.current.status).toBe('unreachable');
  });
});
