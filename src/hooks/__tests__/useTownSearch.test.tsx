import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { searchAppTowns } from '@/data/app-town-search';
import { TripPlanCallError, type TripPlanErrorKind } from '@/data/trip-plan';
import { TOWN_SEARCH_DELAY_MS, useTownSearch } from '@/hooks/useTownSearch';
import type { Locale, TownSearchRequest, TownSuggestion } from '@/schemas';
import { setNetwork } from '@/test/mock-network';

jest.mock('@/data/app-town-search', () => ({ searchAppTowns: jest.fn() }));

const TRIP_ID = '9d3c1b2a-0f4e-4d5c-8b6a-7e8f9a0b1c2d';
const OTHER_TRIP_ID = '22222222-2222-4222-8222-222222222222';
const LATENCY = 1000;
const MIN = 60_000;

type Props = { tripId: string; text: string; locale: Locale; enabled: boolean };
const PROPS: Props = { tripId: TRIP_ID, text: '', locale: 'pl', enabled: true };

const townsFor = (query: string): TownSuggestion[] => [{ placeId: `id-${query}`, name: query, region: null }];
const searchMock = jest.mocked(searchAppTowns);
let client: QueryClient;

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const render = (props: Partial<Props> = {}) => renderHook((p: Props) => useTownSearch(p), { wrapper, initialProps: { ...PROPS, ...props } });
const advance = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
// Two acts: the request starts only once the debounce's state update is flushed at the end of the first.
const settle = async () => {
  await advance(TOWN_SEARCH_DELAY_MS);
  await advance(LATENCY + 100);
};
const queries = () => searchMock.mock.calls.map(([request]) => request.query);
const failWith = (kind: TripPlanErrorKind) => searchMock.mockImplementationOnce(() => Promise.reject(new TripPlanCallError(kind, 'boom')));

beforeEach(() => {
  jest.useFakeTimers();
  // Library defaults (retry 3, refetch on focus/reconnect): the hook must turn them off itself.
  client = new QueryClient();
  searchMock.mockReset();
  searchMock.mockImplementation(
    (request: TownSearchRequest) => new Promise((resolve) => setTimeout(() => resolve(townsFor(request.query)), LATENCY)),
  );
});
afterEach(async () => {
  // Unmount and flush while timers are fake: the unmount, and a cancelled in-flight request settling a microtask later,
  // schedule the query's 5-minute gc timer, which would keep jest alive.
  await cleanup();
  client.clear();
  await advance(0);
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('useTownSearch idle', () => {
  it('exports a 400 ms delay', () => {
    expect(TOWN_SEARCH_DELAY_MS).toBe(400);
  });

  it.each([[''], ['ab'], ['  ab  '], ['   ']])('text %j is idle and asks nothing', async (text) => {
    const { result } = await render({ text });
    expect(result.current.status).toBe('idle');
    expect(result.current.towns).toEqual([]);
    await settle();
    expect(result.current.status).toBe('idle');
    expect(searchMock).not.toHaveBeenCalled();
  });

  it('disabled is idle and asks nothing', async () => {
    const { result } = await render({ text: 'Sintra', enabled: false });
    await settle();
    expect(result.current.status).toBe('idle');
    expect(result.current.towns).toEqual([]);
    expect(searchMock).not.toHaveBeenCalled();
  });

  it('longer than 60 characters is idle and asks nothing', async () => {
    const { result } = await render({ text: 'a'.repeat(61) });
    await settle();
    expect(result.current.status).toBe('idle');
    expect(searchMock).not.toHaveBeenCalled();
  });
});

describe('useTownSearch search', () => {
  it('asks once, 400 ms after the last change, with the trimmed text; loading until the answer', async () => {
    const { result, rerender } = await render({ text: 'Sin' });
    expect(result.current.status).toBe('loading');
    await advance(200);
    await rerender({ ...PROPS, text: 'Sint' });
    await advance(200);
    await rerender({ ...PROPS, text: '  Sintra ' });
    await advance(TOWN_SEARCH_DELAY_MS - 1);
    expect(searchMock).not.toHaveBeenCalled();
    expect(result.current.status).toBe('loading');
    await advance(1);
    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(searchMock).toHaveBeenCalledWith({ tripId: TRIP_ID, query: 'Sintra', locale: 'pl' });
    expect(result.current.status).toBe('loading');
    expect(result.current.towns).toEqual([]);
    await advance(LATENCY + 10);
    expect(result.current.status).toBe('results');
    expect(result.current.towns).toEqual(townsFor('Sintra'));
  });

  it('no towns found is "empty"', async () => {
    searchMock.mockImplementationOnce(() => Promise.resolve([]));
    const { result } = await render({ text: 'Xyzzy' });
    await settle();
    expect(result.current.status).toBe('empty');
    expect(result.current.towns).toEqual([]);
  });

  it('never shows the previous query\'s towns while the next one waits or runs', async () => {
    const { result, rerender } = await render({ text: 'Sintra' });
    await settle();
    expect(result.current.towns).toEqual(townsFor('Sintra'));
    await rerender({ ...PROPS, text: 'Cascais' });
    expect(result.current.status).toBe('loading');
    expect(result.current.towns).toEqual([]);
    await advance(TOWN_SEARCH_DELAY_MS + 10);
    expect(result.current.status).toBe('loading');
    expect(result.current.towns).toEqual([]);
    await advance(LATENCY + 10);
    expect(result.current.towns).toEqual(townsFor('Cascais'));
  });

  it('a late answer to an older text never replaces the newer one', async () => {
    searchMock.mockImplementationOnce((request) => new Promise((resolve) => setTimeout(() => resolve(townsFor(request.query)), 5000)));
    const { result, rerender } = await render({ text: 'Sintra' });
    await advance(TOWN_SEARCH_DELAY_MS + 10); // the slow request for Sintra is running
    await rerender({ ...PROPS, text: 'Cascais' });
    await settle(); // Cascais answered
    expect(result.current.towns).toEqual(townsFor('Cascais'));
    await advance(5000); // Sintra answers late
    expect(result.current.status).toBe('results');
    expect(result.current.towns).toEqual(townsFor('Cascais'));
  });

  it.each([[''], ['Si']])('text changed to %j during the wait: idle at once, no request', async (text) => {
    const { result, rerender } = await render({ text: 'Sintra' });
    await advance(200);
    await rerender({ ...PROPS, text });
    expect(result.current.status).toBe('idle');
    expect(result.current.towns).toEqual([]);
    await settle();
    expect(searchMock).not.toHaveBeenCalled();
    expect(result.current.status).toBe('idle');
  });

  it('only outer spaces added or removed sends nothing new', async () => {
    const { result, rerender } = await render({ text: 'Sintra' });
    await settle();
    await rerender({ ...PROPS, text: 'Sintra ' });
    await settle();
    await rerender({ ...PROPS, text: '  Sintra' });
    await settle();
    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('results');
    expect(result.current.towns).toEqual(townsFor('Sintra'));
  });

  it('the same text again within 5 minutes comes from memory', async () => {
    const { result, rerender } = await render({ text: 'Sintra' });
    await settle();
    await rerender({ ...PROPS, text: 'Cascais' });
    await settle();
    await advance(3 * MIN);
    await rerender({ ...PROPS, text: 'Sintra' });
    await settle();
    expect(queries()).toEqual(['Sintra', 'Cascais']);
    expect(result.current.status).toBe('results');
    expect(result.current.towns).toEqual(townsFor('Sintra'));
  });

  it('the same text after more than 5 minutes asks again', async () => {
    const { rerender } = await render({ text: 'Sintra' });
    await settle();
    await rerender({ ...PROPS, text: 'Cascais' });
    await settle();
    await advance(5 * MIN + 1000);
    await rerender({ ...PROPS, text: 'Sintra' });
    await settle();
    expect(queries()).toEqual(['Sintra', 'Cascais', 'Sintra']);
  });

  it('another trip or locale is another search', async () => {
    const { rerender } = await render({ text: 'Sintra' });
    await settle();
    await rerender({ ...PROPS, text: 'Sintra', locale: 'en' });
    await settle();
    await rerender({ ...PROPS, text: 'Sintra', locale: 'en', tripId: OTHER_TRIP_ID });
    await settle();
    expect(searchMock.mock.calls.map(([request]) => request)).toEqual([
      { tripId: TRIP_ID, query: 'Sintra', locale: 'pl' },
      { tripId: TRIP_ID, query: 'Sintra', locale: 'en' },
      { tripId: OTHER_TRIP_ID, query: 'Sintra', locale: 'en' },
    ]);
  });

  it('never logs the typed text', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) => jest.spyOn(console, level).mockImplementation(() => {}));
    failWith('failed');
    const { rerender } = await render({ text: 'Secretville' });
    await settle();
    await rerender({ ...PROPS, text: 'Secrettown' });
    await settle();
    for (const spy of spies) expect(JSON.stringify(spy.mock.calls)).not.toMatch(/Secret/);
  });
});

describe('useTownSearch errors and retry', () => {
  it.each([
    ['limit_reached', 'limit'],
    ['pro_required', 'pro_required'],
    ['offline', 'offline'],
    ['failed', 'error'],
    ['forbidden', 'error'],
    ['unauthorized', 'error'],
  ] as const)('%s becomes "%s"', async (kind, status) => {
    failWith(kind);
    const { result } = await render({ text: 'Sintra' });
    await settle();
    expect(result.current.status).toBe(status);
    expect(result.current.towns).toEqual([]);
  });

  it('a failure is not retried by itself, nor on reconnect', async () => {
    failWith('failed');
    const { result } = await render({ text: 'Sintra' });
    await settle();
    await advance(MIN);
    await act(() => setNetwork({ isConnected: false, isInternetReachable: false }));
    await act(() => setNetwork({ isConnected: true, isInternetReachable: true }));
    await settle();
    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('error');
  });

  it('an answered query is not asked again on reconnect', async () => {
    const { result } = await render({ text: 'Sintra' });
    await settle();
    await act(() => setNetwork({ isConnected: false, isInternetReachable: false }));
    await act(() => setNetwork({ isConnected: true, isInternetReachable: true }));
    await settle();
    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('results');
  });

  it('retry() asks once more for the current text at once', async () => {
    failWith('offline');
    const { result } = await render({ text: ' Sintra ' });
    await settle();
    expect(result.current.status).toBe('offline');
    await act(() => result.current.retry());
    expect(searchMock).toHaveBeenCalledTimes(2);
    expect(searchMock).toHaveBeenLastCalledWith({ tripId: TRIP_ID, query: 'Sintra', locale: 'pl' });
    await advance(0);
    expect(result.current.status).toBe('loading');
    await advance(LATENCY + 10);
    expect(result.current.status).toBe('results');
    expect(result.current.towns).toEqual(townsFor('Sintra'));
  });
});

describe('useTownSearch offline', () => {
  it('offline with a searchable text: "offline", no request; back online it searches by itself', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    const { result } = await render({ text: 'Sintra' });
    await settle();
    expect(result.current.status).toBe('offline');
    expect(searchMock).not.toHaveBeenCalled();
    await act(() => setNetwork({ isConnected: true, isInternetReachable: true }));
    await settle();
    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('results');
  });

  it('offline with a short text stays idle', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    const { result } = await render({ text: 'Si' });
    expect(result.current.status).toBe('idle');
  });
});

describe('useTownSearch memory is not asked again by itself', () => {
  it('answered, offline for more than 5 minutes, online again: no new search, the towns stay', async () => {
    const { result } = await render({ text: 'Sintra' });
    await settle();
    await act(() => setNetwork({ isConnected: false, isInternetReachable: false }));
    await advance(5 * MIN + 1000);
    await act(() => setNetwork({ isConnected: true, isInternetReachable: true }));
    await settle();
    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('results');
    expect(result.current.towns).toEqual(townsFor('Sintra'));
  });

  it('answered, disabled for more than 5 minutes while mounted, enabled again: no new search, the towns stay', async () => {
    const { result, rerender } = await render({ text: 'Sintra' });
    await settle();
    await rerender({ ...PROPS, text: 'Sintra', enabled: false });
    expect(result.current.status).toBe('idle');
    await advance(5 * MIN + 1000);
    await rerender({ ...PROPS, text: 'Sintra', enabled: true });
    await settle();
    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('results');
    expect(result.current.towns).toEqual(townsFor('Sintra'));
  });
});

describe('useTownSearch retry() only after a failure', () => {
  it('during the wait of a new text it sends nothing; the single request still goes out after the delay', async () => {
    const { result } = await render({ text: 'Sintra' });
    await advance(200);
    await act(() => result.current.retry());
    await advance(0);
    expect(searchMock).not.toHaveBeenCalled();
    await settle();
    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('results');
  });

  it('after "results" it sends nothing', async () => {
    const { result } = await render({ text: 'Sintra' });
    await settle();
    await act(() => result.current.retry());
    await settle();
    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('results');
  });

  it('after "empty" it sends nothing', async () => {
    searchMock.mockImplementationOnce(() => Promise.resolve([]));
    const { result } = await render({ text: 'Xyzzy' });
    await settle();
    expect(result.current.status).toBe('empty');
    await act(() => result.current.retry());
    await settle();
    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('empty');
  });

  it('while a request runs it sends nothing more', async () => {
    const { result } = await render({ text: 'Sintra' });
    await advance(TOWN_SEARCH_DELAY_MS + 10);
    expect(searchMock).toHaveBeenCalledTimes(1);
    await act(() => result.current.retry());
    await settle();
    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('results');
    expect(result.current.towns).toEqual(townsFor('Sintra'));
  });

  it('after an "offline" failure and the phone back online: nothing by itself, then retry() works', async () => {
    failWith('offline');
    const { result } = await render({ text: 'Sintra' });
    await settle();
    expect(result.current.status).toBe('offline');
    await act(() => setNetwork({ isConnected: false, isInternetReachable: false }));
    await act(() => setNetwork({ isConnected: true, isInternetReachable: true }));
    await settle();
    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('offline');
    await act(() => result.current.retry());
    await advance(LATENCY + 10);
    expect(searchMock).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('results');
  });
});
