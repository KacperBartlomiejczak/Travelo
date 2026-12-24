import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Moon, Sun } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { AccessibilityInfo, Dimensions, StyleSheet } from 'react-native';
import { Easing } from 'react-native-reanimated';

import { fetchAppWeather } from '@/data/app-weather';
import { WeatherFetchError } from '@/data/weather';
import i18n from '@/i18n';
import type { WeatherHour, WeatherResponse } from '@/schemas';
import { setNetwork } from '@/test/mock-network';
import { partnerBrand, tokens } from '@/theme/tokens';

import { WeatherCard } from '../WeatherCard';

// The Reanimated mock finishes every animation at once, makes new shared values on every render and renders styles only once.
// These stand-ins record each timing, let a test hold back its end, keep shared values alive and evaluate styles when read.
type Config = { duration?: number; easing?: unknown };
type Done = ((finished?: boolean) => void) | undefined;
const finishAtOnce = (toValue: number, _config?: object, done?: Done) => {
  done?.(true);
  return toValue;
};
const mockWithTiming = jest.fn(finishAtOnce);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (toValue: number, config?: object, done?: Done) => mockWithTiming(toValue, config, done),
  useSharedValue: (init: number) => {
    const { useRef } = jest.requireActual<typeof import('react')>('react');
    const shared = useRef<{ value: number; get: () => number; set: (next: number) => void } | null>(null);
    shared.current ??= {
      value: init,
      get() {
        return this.value;
      },
      set(next: number) {
        this.value = next;
      },
    };
    return shared.current;
  },
  useAnimatedStyle: (updater: () => Record<string, unknown>) => {
    const live = {};
    for (const key of Object.keys(updater())) Object.defineProperty(live, key, { enumerable: true, get: () => updater()[key] });
    return live;
  },
}));

jest.mock('@/data/app-weather', () => ({ fetchAppWeather: jest.fn() }));
jest.mock('expo-router', () => ({ useFocusEffect: (callback: () => void) => jest.requireActual('react').useEffect(callback, [callback]) }));

const NOW = new Date('2026-11-10T05:00:00Z'); // 12:00 in Bangkok
const trip = { destination: 'BKK', startDate: '2026-11-03', endDate: '2026-11-15' };
const fetchMock = jest.mocked(fetchAppWeather);
let client: QueryClient;

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const flush = () => act(async () => void (await jest.advanceTimersByTimeAsync(0)));

type Patch = Partial<WeatherHour> | ((index: number) => Partial<WeatherHour>);
function forecast(patch: Patch = {}, offset = '+07:00'): WeatherResponse {
  const hours = Array.from({ length: 24 }, (_, i): WeatherHour => {
    const local = new Date(NOW.getTime() + (i + 7) * 3_600_000).toISOString().slice(0, 13);
    return {
      time: `${local}:00:00${offset}`,
      temperatureC: 31 - i,
      feelsLikeC: 36 - i,
      condition: 'partly_cloudy',
      isDaytime: true,
      rainChance: 10,
      ...(typeof patch === 'function' ? patch(i) : patch),
    };
  });
  return { hours, fetchedAt: '2026-11-10T05:00:00+00:00' };
}

async function show(props = trip) {
  await render(<WeatherCard trip={props} />, { wrapper });
  await flush();
}
const header = () => screen.getByTestId('home-weather-header');
const open = async () => {
  await fireEvent.press(header());
  await flush();
};

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => forecast());
  mockWithTiming.mockClear().mockImplementation(finishAtOnce);
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  await i18n.changeLanguage('pl');
});
afterEach(() => {
  jest.restoreAllMocks();
  client.clear();
  jest.useRealTimers();
});

describe('WeatherCard states', () => {
  it('after the trip it is not rendered and nothing is requested', async () => {
    await show({ ...trip, endDate: '2026-11-09' });
    expect(screen.queryByTestId('home-weather')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('too early: "Wkrótce", the explanation when open, no request', async () => {
    await show({ ...trip, startDate: '2026-12-20', endDate: '2026-12-30' });
    expect(screen.getByText('Wkrótce')).toBeOnTheScreen();
    expect(screen.queryByText('Google Maps', { includeHiddenElements: true })).toBeNull();
    await open();
    expect(screen.getByText(/Prognozy jeszcze nie ma\./)).toBeOnTheScreen();
    expect(screen.getByText(/Pojawi się tutaj bliżej wyjazdu\./)).toBeOnTheScreen();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('loading: a skeleton in place of the temperature and a skeleton strip when open', async () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    await show();
    expect(header().props.accessibilityLabel).toBe('Ładowanie pogody');
    expect(header().props.accessibilityState).toMatchObject({ busy: true });
    expect(screen.getByTestId('home-weather-loading', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText('Google Maps', { includeHiddenElements: true })).toBeNull();
    await open();
    expect(screen.queryByTestId('home-weather-strip')).toBeNull();
  });

  it('data: the temperature with the attribution, then the day when open', async () => {
    await show();
    expect(screen.getByText('31°')).toBeOnTheScreen();
    expect(screen.getByText('Google Maps')).toBeOnTheScreen();
    expect(screen.queryByText(/Odczuwalna/)).toBeNull();
    await open();
    expect(screen.getByText('Google Maps')).toBeOnTheScreen();
    expect(screen.getByText('Bangkok · wt., 10 lis')).toBeOnTheScreen();
    expect(screen.getByText('Teraz · Częściowe zachmurzenie')).toBeOnTheScreen();
    expect(screen.getByText('Odczuwalna 36° · Maks. 31° · Min. 8°')).toBeOnTheScreen();
    expect(screen.getByLabelText('12:00, Częściowe zachmurzenie, 31°, 10% szans na deszcz')).toBeOnTheScreen();
    expect(screen.getAllByTestId(/home-weather-hour-/)).toHaveLength(6);
  });

  it('before the trip: the first day, from 13:00', async () => {
    fetchMock.mockImplementation(async () =>
      forecast((i) => ({ time: `2026-11-12T${String((i + 7) % 24).padStart(2, '0')}:00:00+07:00` })),
    );
    await show({ ...trip, startDate: '2026-11-12', endDate: '2026-11-20' });
    expect(fetchMock).toHaveBeenCalledWith({ airport: 'BKK', date: '2026-11-12' });
    await open();
    expect(screen.getByText('Bangkok · 1. dzień podróży, czw., 12 lis')).toBeOnTheScreen();
    expect(screen.getByText(/^13:00 · /)).toBeOnTheScreen();
  });

  it('the header is a button that says whether it is expanded', async () => {
    await show();
    expect(screen.getByRole('button', { expanded: false, name: /^Pogoda/ })).toBe(header());
    expect(screen.getByLabelText('Pogoda, 31°, Google Maps')).toBe(header());
    await open();
    expect(screen.getByRole('button', { expanded: true, name: /^Pogoda/ })).toBe(header());
    expect(screen.getByLabelText('Pogoda, 31°, Google Maps')).toBe(header());
    await open();
    expect(screen.queryByTestId('home-weather-strip')).toBeNull();
  });

  it('error: "Brak danych", then the message and a retry that works; the server text never shows', async () => {
    fetchMock.mockRejectedValueOnce(new WeatherFetchError('failed', 'SECRET upstream detail'));
    await show();
    expect(screen.getByText('Brak danych')).toBeOnTheScreen();
    expect(screen.queryByText('Google Maps', { includeHiddenElements: true })).toBeNull();
    await open();
    expect(screen.getByText(/Nie udało się pobrać pogody\./)).toBeOnTheScreen();
    expect(screen.getByText(/Reszta podróży działa normalnie\./)).toBeOnTheScreen();
    expect(screen.queryByText(/SECRET/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Google Maps')).toBeOnTheScreen();
    expect(screen.getByText('Teraz · Częściowe zachmurzenie')).toBeOnTheScreen();
  });

  it('a network failure while the phone says online shows the offline text with a retry that works', async () => {
    fetchMock.mockRejectedValueOnce(new WeatherFetchError('offline', 'SECRET no route'));
    await show();
    expect(screen.getByText('Brak danych')).toBeOnTheScreen();
    await open();
    expect(screen.getByText('Pogoda wymaga internetu.')).toBeOnTheScreen();
    expect(screen.queryByText(/Nie udało się/)).toBeNull();
    expect(screen.queryByText(/SECRET/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    await flush();
    expect(screen.getByText('Google Maps')).toBeOnTheScreen();
  });

  it('the daily limit looks like an error and offers a retry', async () => {
    fetchMock.mockRejectedValue(new WeatherFetchError('limit_reached', 'SECRET'));
    await show();
    expect(screen.getByText('Brak danych')).toBeOnTheScreen();
    await open();
    expect(screen.getByRole('button', { name: 'Spróbuj ponownie' })).toBeOnTheScreen();
    expect(screen.queryByText(/SECRET/)).toBeNull();
  });

  it('offline without fresh data: "Brak danych" and "Pogoda wymaga internetu.", no request, no retry', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    await show();
    expect(screen.getByText('Brak danych')).toBeOnTheScreen();
    await open();
    expect(screen.getByText('Pogoda wymaga internetu.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('offline with data under an hour old: the data and "Zapisano" in the phone\'s local time', async () => {
    await show();
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    await open();
    const saved = `${String(NOW.getHours()).padStart(2, '0')}:${String(NOW.getMinutes()).padStart(2, '0')}`;
    expect(screen.getByText(`Zapisano ${saved}`)).toBeOnTheScreen();
    expect(screen.getAllByText('31°').length).toBeGreaterThan(0);
    expect(screen.getByText('Google Maps')).toBeOnTheScreen();
  });

  it('data older than an hour offline is gone: no attribution, "Brak danych"', async () => {
    await show();
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    for (let minute = 0; minute < 61; minute++) await act(async () => void (await jest.advanceTimersByTimeAsync(60_000)));
    expect(screen.getByText('Brak danych')).toBeOnTheScreen();
    expect(screen.queryByText('Google Maps', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByText('31°')).toBeNull();
  });

  it('without data the header keeps the second title line, so its height does not change', async () => {
    fetchMock.mockRejectedValue(new WeatherFetchError('failed', 'x'));
    await show();
    expect(screen.getByText('\u00A0', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  describe('title centring', () => {
    const shift = () => StyleSheet.flatten(screen.getByText('Pogoda').props.style).transform?.[0]?.translateY;
    const half = (fontScale: number) => (tokens.typography.scale.label.lineHeight * fontScale) / 2;

    it('too early: the title moves down by half the credit line, level with the label', async () => {
      jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: 800, scale: 3, fontScale: 1 });
      await show({ ...trip, startDate: '2026-12-20', endDate: '2026-12-30' });
      expect(shift()).toBe(half(1));
    });

    it('no data: the title moves down by half the credit line, also at a larger font scale', async () => {
      jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: 800, scale: 3, fontScale: 1.3 });
      fetchMock.mockRejectedValue(new WeatherFetchError('failed', 'x'));
      await show();
      expect(shift()).toBe(half(1.3));
    });

    it('data leaves the title where it is', async () => {
      await show();
      expect(shift()).toBeUndefined();
    });

    it('loading leaves the title where it is', async () => {
      fetchMock.mockImplementation(() => new Promise(() => {}));
      await show();
      expect(shift()).toBeUndefined();
    });
  });
});

// The curve's dots, from the rendered SVG tree.
type Node = { type: string; props: Record<string, unknown>; children?: (Node | string)[] | null };
const dots = () => {
  const found: { cx: number; cy: number }[] = [];
  const walk = (node: Node | string | null) => {
    if (!node || typeof node === 'string') return;
    if (node.type === 'RNSVGCircle') found.push({ cx: Number(node.props.cx), cy: Number(node.props.cy) });
    node.children?.forEach(walk);
  };
  walk(screen.toJSON() as unknown as Node);
  return found;
};
const measure = async () => {
  await fireEvent(screen.getByTestId('home-weather-strip'), 'layout', { nativeEvent: { layout: { width: 316, height: 148, x: 0, y: 0 } } });
  await flush();
};

describe('WeatherCard curve', () => {
  it('draws six dots with the warmest hour highest', async () => {
    // Points are every third hour: 31, 28, 25, 22, 19, 16 degrees, so the first is the warmest.
    await show();
    await open();
    await measure();
    const points = dots();
    expect(points).toHaveLength(6);
    expect(points.map((dot) => dot.cx)).toEqual([26.333333333333332, 79, 131.66666666666666, 184.33333333333334, 237, 289.6666666666667].map((x) => expect.closeTo(x, 3)));
    const highest = points.reduce((best, dot) => (dot.cy < best.cy ? dot : best));
    expect(highest).toBe(points[0]);
    expect(points.every((dot) => Number.isFinite(dot.cy))).toBe(true);
  });

  it('draws a flat line when every temperature is equal', async () => {
    fetchMock.mockImplementation(async () => forecast({ temperatureC: 20 }));
    await show();
    await open();
    await measure();
    const points = dots();
    expect(points).toHaveLength(6);
    expect(new Set(points.map((dot) => dot.cy)).size).toBe(1);
    expect(points.every((dot) => Number.isFinite(dot.cy) && Number.isFinite(dot.cx))).toBe(true);
  });
});

describe('WeatherCard contents', () => {
  it('shows the Weathernews credit in Japan and Korea only, in their language, when open', async () => {
    await show({ ...trip, destination: 'NRT' });
    expect(screen.queryByText('気象データ提供：株式会社ウェザーニューズ')).toBeNull();
    await open();
    expect(screen.getByText('気象データ提供：株式会社ウェザーニューズ')).toBeOnTheScreen();
  });

  it('shows the Korean credit in English too', async () => {
    await i18n.changeLanguage('en');
    await show({ ...trip, destination: 'ICN' });
    await open();
    expect(screen.getByText('날씨 정보 제공: 웨더뉴스')).toBeOnTheScreen();
  });

  it('shows no Weathernews credit elsewhere', async () => {
    await show();
    await open();
    expect(screen.queryByText(/ウェザーニューズ|웨더뉴스/)).toBeNull();
  });

  it('rain chance shows from 30 %, not at 29 %', async () => {
    fetchMock.mockImplementation(async () => forecast((i) => ({ rainChance: i === 0 ? 29 : i === 3 ? 30 : 0 })));
    await show();
    await open();
    expect(screen.queryByText('29%')).toBeNull();
    expect(screen.getByText('30%')).toBeOnTheScreen();
  });

  it('the rain sentence appears only when an hour reaches 50 %', async () => {
    await show();
    await open();
    expect(screen.queryByTestId('home-weather-rain')).toBeNull();
    fetchMock.mockImplementation(async () => forecast((i) => ({ rainChance: i >= 3 && i <= 7 ? 60 : 0 })));
    await act(async () => void (await client.invalidateQueries()));
    await flush();
    expect(screen.getByText('Deszcz ok. 15:00–20:00')).toBeOnTheScreen();
  });

  it('rounds to whole degrees and never writes -0°', async () => {
    fetchMock.mockImplementation(async () => forecast({ temperatureC: -0.4, feelsLikeC: -0.4 }));
    await show();
    expect(screen.getByText('0°')).toBeOnTheScreen();
    expect(screen.queryByText('-0°')).toBeNull();
    await open();
    expect(screen.queryByText(/-0°/)).toBeNull();
  });

  it('uses night icons after dark', async () => {
    fetchMock.mockImplementation(async () => forecast((i) => ({ condition: 'clear', isDaytime: i !== 0 })));
    await show();
    await open();
    expect(screen.getByLabelText('12:00, Bezchmurnie, 31°, 10% szans na deszcz')).toBeOnTheScreen();
    // The icon's drawing: the path data of its rendered tree.
    const shape = (node: { children: unknown[] }) => JSON.stringify(node.children).match(/"d":"[^"]*"/g)?.join();
    const reference = async (Icon: typeof Sun) => {
      await render(<Icon testID="ref" />);
      return shape(screen.getByTestId('ref', { includeHiddenElements: true }) as never);
    };
    const night = screen.getByTestId('home-weather-icon-clear-night', { includeHiddenElements: true });
    const day = screen.getAllByTestId('home-weather-icon-clear-day', { includeHiddenElements: true })[0]!;
    expect(shape(night as never)).toBe(await reference(Moon));
    expect(shape(day as never)).toBe(await reference(Sun));
  });

  it('speaks English', async () => {
    await i18n.changeLanguage('en');
    await show();
    await open();
    expect(screen.getByText('Bangkok · Tue, Nov 10')).toBeOnTheScreen();
    expect(screen.getByText('Now · Partly cloudy')).toBeOnTheScreen();
    expect(screen.getByText('Feels like 36° · High 31° · Low 8°')).toBeOnTheScreen();
    expect(screen.getByLabelText('12:00, Partly cloudy, 31°, 10% chance of rain')).toBeOnTheScreen();
  });

  it('speaks Indonesian', async () => {
    await i18n.changeLanguage('id');
    await show();
    await open();
    expect(screen.getByText('Cuaca')).toBeOnTheScreen();
    expect(screen.getByText('Sekarang · Cerah berawan')).toBeOnTheScreen();
  });

  it('draws the attribution in the Google colour of the theme, at 12 sp or more, on one line', async () => {
    await show();
    const text = screen.getByText('Google Maps');
    expect(text).toHaveStyle({ color: partnerBrand.google.attribution.light });
    expect(StyleSheet.flatten(text.props.style).fontSize).toBeGreaterThanOrEqual(12);
    expect(text.props.numberOfLines).toBe(1);
  });
});

// ---- home-weather step 5: choosing an hour, the opening motion and keeping the card in view ----
const bodyStyle = () => StyleSheet.flatten(screen.getByTestId('home-weather-body', { includeHiddenElements: true }).props.style);
const timings = () => mockWithTiming.mock.calls.map(([to, config]) => ({ to, duration: (config as Config).duration }));
const durations = () => timings().map((call) => call.duration).sort();
const hour = (time: string) => screen.getByTestId(`home-weather-hour-${time}`);
const pickHour = async (time: string) => {
  await fireEvent.press(hour(time));
  await flush();
};
const body = () => screen.queryByTestId('home-weather-body', { includeHiddenElements: true });
const content = (height: number) =>
  fireEvent(screen.getByTestId('home-weather-content', { includeHiddenElements: true }), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 316, height } } });
// Holds back the end of every timing; `end(i, finished)` plays the callback of the i-th timing that has one.
const hold = () => {
  const ends: Done[] = [];
  mockWithTiming.mockImplementation((toValue, _config, done) => {
    if (done) ends.push(done);
    return toValue;
  });
  return ends;
};
// Plays the end of timings; the Reanimated mock hands the follow-up to the JS thread through a timer.
const finish = (ends: (Done | undefined)[], finished: boolean) =>
  act(async () => {
    ends.forEach((end) => end?.(finished));
    await jest.advanceTimersByTimeAsync(0);
  });
const at = (hours: number) => new Date(NOW.getTime() + (hours + 7) * 3_600_000).toISOString().slice(0, 13) + ':00:00+07:00';

describe('WeatherCard hour selection', () => {
  const storm = (i: number): Partial<WeatherHour> => (i === 3 ? { condition: 'thunderstorm' } : {});

  it('every hour is a button with its full label and a selected state', async () => {
    fetchMock.mockImplementation(async () => forecast(storm));
    await show();
    await open();
    const first = screen.getByRole('button', { name: '12:00, Częściowe zachmurzenie, 31°, 10% szans na deszcz' });
    const second = screen.getByRole('button', { name: '15:00, Burza, 28°, 10% szans na deszcz' });
    expect(first.props.accessibilityState).toMatchObject({ selected: true });
    expect(second.props.accessibilityState).toMatchObject({ selected: false });
    expect(StyleSheet.flatten(second.props.style).height).toBeGreaterThanOrEqual(tokens.layout.touchTarget);
  });

  it('choosing an hour changes the readout, the header temperature and the selected state; max and min stay', async () => {
    fetchMock.mockImplementation(async () => forecast(storm));
    await show();
    await open();
    await pickHour('15:00');
    expect(screen.getByText('15:00 · Burza')).toBeOnTheScreen();
    expect(screen.queryByText('Teraz · Częściowe zachmurzenie')).toBeNull();
    expect(screen.getByText('Odczuwalna 33° · Maks. 31° · Min. 8°')).toBeOnTheScreen();
    expect(header()).toBe(screen.getByLabelText('Pogoda, 28°, Google Maps'));
    expect(hour('15:00').props.accessibilityState).toMatchObject({ selected: true });
    expect(hour('12:00').props.accessibilityState).toMatchObject({ selected: false });
  });

  it('closing returns to the headline hour, and so does opening again', async () => {
    fetchMock.mockImplementation(async () => forecast(storm));
    await show();
    await open();
    await pickHour('15:00');
    await open();
    expect(header()).toBe(screen.getByLabelText('Pogoda, 31°, Google Maps'));
    await open();
    expect(screen.getByText('Teraz · Częściowe zachmurzenie')).toBeOnTheScreen();
    expect(hour('12:00').props.accessibilityState).toMatchObject({ selected: true });
  });

  it('the readout stays a polite live region', async () => {
    await show();
    await open();
    expect(screen.getByText('Teraz · Częściowe zachmurzenie').parent?.props.accessibilityLiveRegion).toBe('polite');
  });

  it('before the trip the headline hour is 13:00 and says so by its time, not "Teraz"', async () => {
    fetchMock.mockImplementation(async () => forecast((i) => ({ time: `2026-11-12T${String((i + 7) % 24).padStart(2, '0')}:00:00+07:00` })));
    await show({ ...trip, startDate: '2026-11-12', endDate: '2026-11-20' });
    await open();
    await pickHour('16:00');
    expect(screen.getByText(/^16:00 · /)).toBeOnTheScreen();
    await open();
    await open();
    expect(screen.getByText(/^13:00 · /)).toBeOnTheScreen();
    expect(hour('13:00').props.accessibilityState).toMatchObject({ selected: true });
  });

  it('a refresh keeps the chosen hour when it still exists, with its new values', async () => {
    await show();
    await open();
    await pickHour('15:00');
    fetchMock.mockImplementation(async () => forecast((i) => ({ temperatureC: 20 - i, feelsLikeC: 22 - i })));
    await act(async () => void (await client.invalidateQueries()));
    await flush();
    expect(hour('15:00').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByText('15:00 · Częściowe zachmurzenie')).toBeOnTheScreen();
    expect(screen.getByText('Odczuwalna 19° · Maks. 20° · Min. -3°')).toBeOnTheScreen();
  });

  it('a refresh without the chosen hour goes back to the headline', async () => {
    await show();
    await open();
    await pickHour('15:00');
    fetchMock.mockImplementation(async () => forecast((i) => ({ time: at(i + 1) })));
    await act(async () => void (await client.invalidateQueries()));
    await flush();
    expect(screen.queryByTestId('home-weather-hour-15:00')).toBeNull();
    expect(screen.getByText('Teraz · Częściowe zachmurzenie')).toBeOnTheScreen();
    expect(screen.getAllByRole('button', { selected: true }).filter((node) => node !== header())).toHaveLength(1);
  });

  it('changing the trip closes the card and clears the choice', async () => {
    const view = await render(<WeatherCard trip={trip} />, { wrapper });
    await flush();
    await open();
    await pickHour('15:00');
    await view.rerender(<WeatherCard trip={{ ...trip, endDate: '2026-11-16' }} />);
    await flush();
    expect(body()).toBeNull();
    expect(header()).toBe(screen.getByLabelText('Pogoda, 31°, Google Maps'));
    await open();
    expect(hour('12:00').props.accessibilityState).toMatchObject({ selected: true });
  });

  it('the highlight slides to the chosen hour with a 220 ms transform', async () => {
    await show();
    await open();
    await measure();
    mockWithTiming.mockClear();
    await pickHour('15:00');
    expect(timings()).toEqual([{ to: 1, duration: tokens.motion.duration.standard }]);
    const pill = screen.getByTestId('home-weather-pill', { includeHiddenElements: true });
    expect(StyleSheet.flatten(pill.props.style).transform).toEqual([{ translateX: expect.closeTo(316 / 6, 3) }]);
  });

  it('the highlight jumps under reduced motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await show();
    await open();
    await measure();
    mockWithTiming.mockClear();
    await pickHour('15:00');
    expect(timings()).toEqual([]);
    const pill = screen.getByTestId('home-weather-pill', { includeHiddenElements: true });
    expect(StyleSheet.flatten(pill.props.style).transform).toEqual([{ translateX: expect.closeTo(316 / 6, 3) }]);
  });

  it('pressing an hour gives the chip press feedback', async () => {
    await show();
    await open();
    mockWithTiming.mockClear();
    await fireEvent(hour('15:00'), 'pressIn');
    expect(timings()).toEqual([{ to: tokens.motion.press.chip, duration: tokens.motion.duration.instant }]);
  });
});

describe('WeatherCard opening motion', () => {
  it('opens in one gesture: height, opacity and chevron over 220 ms, height on the emphasis curve', async () => {
    const bezier = jest.spyOn(Easing, 'bezier');
    await show();
    mockWithTiming.mockClear();
    await open();
    expect(timings()).toEqual([
      { to: 1, duration: 220 },
      { to: 1, duration: 220 },
      { to: 1, duration: 220 },
    ]);
    expect(bezier).toHaveBeenCalledWith(...tokens.motion.easing.emphasis);
  });

  it('closes in one gesture: height and chevron 180 ms, opacity 120 ms', async () => {
    await show();
    await open();
    mockWithTiming.mockClear();
    await open();
    expect(durations()).toEqual([120, 180, 180]);
    expect(timings().every((call) => call.to === 0)).toBe(true);
  });

  it('turns the chevron half a turn when open', async () => {
    await show();
    const turn = () => StyleSheet.flatten(screen.getByTestId('home-weather-chevron', { includeHiddenElements: true }).props.style).transform;
    expect(turn()).toEqual([{ rotate: '0deg' }]);
    await open();
    expect(turn()).toEqual([{ rotate: '180deg' }]);
    await open();
    expect(turn()).toEqual([{ rotate: '0deg' }]);
  });

  it('keeps the body until the closing animation ends, hidden from screen readers and touch meanwhile, then removes it', async () => {
    await show();
    await open();
    const shown = screen.getByTestId('home-weather-body');
    expect(shown.props.accessibilityElementsHidden).toBe(false);
    expect(shown.props.importantForAccessibility).toBe('auto');
    expect(shown.props.pointerEvents).toBe('auto');
    const ends = hold();
    await open();
    const closing = screen.getByTestId('home-weather-body', { includeHiddenElements: true });
    expect(closing.props.accessibilityElementsHidden).toBe(true);
    expect(closing.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(closing.props.pointerEvents).toBe('none');
    expect(screen.queryByTestId('home-weather-strip')).toBeNull();
    expect(screen.queryByText('Teraz · Częściowe zachmurzenie')).toBeNull();
    await finish(ends.slice(-1), true);
    expect(body()).toBeNull();
  });

  it('a closed card has no body at all', async () => {
    await show();
    expect(body()).toBeNull();
    expect(screen.queryByTestId('home-weather-hour-12:00', { includeHiddenElements: true })).toBeNull();
  });

  it('open, close, open: the last tap wins and a late end of the closing does not remove the body', async () => {
    await show();
    const ends = hold();
    await open();
    await open();
    await open();
    expect(header().props.accessibilityState).toMatchObject({ expanded: true });
    await finish(ends, true);
    expect(body()).not.toBeNull();
    expect(screen.getByTestId('home-weather-strip')).toBeOnTheScreen();
  });

  it('five quick taps end open with the body there, four end closed with the body gone', async () => {
    await show();
    const ends = hold();
    for (let tap = 0; tap < 5; tap++) await open();
    await finish(ends.slice(0, -1), false);
    expect(body()).not.toBeNull();
    expect(header().props.accessibilityState).toMatchObject({ expanded: true });
    await open();
    await finish(ends.slice(-1), true);
    expect(body()).toBeNull();
    expect(header().props.accessibilityState).toMatchObject({ expanded: false });
  });

  it('the height follows the content: loading to data, then a taller content', async () => {
    await show();
    await open();
    await content(200);
    expect(bodyStyle().height).toBe(200);
    await content(260);
    expect(bodyStyle().height).toBe(260);
    await content(180);
    expect(bodyStyle().height).toBe(180);
  });

  it('the Google Maps credit is there collapsed, opening, open and closing', async () => {
    await show();
    expect(screen.getByText('Google Maps')).toBeOnTheScreen();
    const ends = hold();
    await open();
    expect(screen.getByText('Google Maps')).toBeOnTheScreen();
    await finish(ends, true);
    expect(screen.getByText('Google Maps')).toBeOnTheScreen();
    await open();
    expect(screen.getByText('Google Maps')).toBeOnTheScreen();
  });
});

describe('WeatherCard reduced motion', () => {
  it.each([true, null])('%s: no height, rotation or slide animation, only opacity within the reduced limit', async (reduced) => {
    jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockImplementation(() => (reduced === null ? new Promise<boolean>(() => {}) : Promise.resolve(reduced)));
    await show();
    mockWithTiming.mockClear();
    await open();
    expect(timings()).toEqual([{ to: 1, duration: tokens.motion.reducedMaxDuration }]);
    expect(StyleSheet.flatten(screen.getByTestId('home-weather-chevron', { includeHiddenElements: true }).props.style).transform).toEqual([{ rotate: '180deg' }]);
    await content(200);
    expect(bodyStyle().height).toBe(200);
    mockWithTiming.mockClear();
    const ends = hold();
    await open();
    expect(timings().every((call) => (call.duration ?? 0) <= tokens.motion.reducedMaxDuration)).toBe(true);
    expect(body()).not.toBeNull();
    await finish(ends.slice(-1), true);
    expect(body()).toBeNull();
  });

  it('false: the full motion', async () => {
    await show();
    mockWithTiming.mockClear();
    await open();
    expect(durations()).toEqual([220, 220, 220]);
  });
});

describe('WeatherCard keeping in view', () => {
  const layoutHeader = (height: number) => fireEvent(header(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 316, height } } });

  it('tells its owner the card height it opens to, once per opening and never on closing or refresh', async () => {
    const onReveal = jest.fn();
    await render(<WeatherCard trip={trip} onReveal={onReveal} />, { wrapper });
    await flush();
    await layoutHeader(62);
    await open();
    expect(onReveal).not.toHaveBeenCalled();
    await content(200);
    expect(onReveal).toHaveBeenCalledTimes(1);
    expect(onReveal).toHaveBeenCalledWith(expect.anything(), 262, expect.any(Number));
    await content(240);
    fetchMock.mockImplementation(async () => forecast({ temperatureC: 1 }));
    await act(async () => void (await client.invalidateQueries()));
    await flush();
    await open();
    expect(onReveal).toHaveBeenCalledTimes(1);
    await open();
    await content(200);
    expect(onReveal).toHaveBeenCalledTimes(2);
  });

  const resolvable = () => {
    let resolve: (value: WeatherResponse) => void = () => {};
    fetchMock.mockImplementation(() => new Promise<WeatherResponse>((done) => (resolve = done)));
    return (value: WeatherResponse) => resolve(value);
  };

  it('opened while loading it tells again when the data arrives, once, and not on later changes', async () => {
    const onReveal = jest.fn();
    const arrive = resolvable();
    await render(<WeatherCard trip={trip} onReveal={onReveal} />, { wrapper });
    await flush();
    await layoutHeader(62);
    await open();
    await content(148);
    expect(onReveal).toHaveBeenLastCalledWith(expect.anything(), 62 + 148, expect.any(Number));
    expect(onReveal).toHaveBeenCalledTimes(1);
    arrive(forecast());
    await flush();
    await content(260);
    expect(onReveal).toHaveBeenCalledTimes(2);
    expect(onReveal).toHaveBeenLastCalledWith(expect.anything(), 62 + 260, expect.any(Number));
    await content(300);
    expect(onReveal).toHaveBeenCalledTimes(2);
  });

  it('after "Spróbuj ponownie" it tells again when the data arrives', async () => {
    const onReveal = jest.fn();
    fetchMock.mockRejectedValueOnce(new WeatherFetchError('failed', 'x'));
    await render(<WeatherCard trip={trip} onReveal={onReveal} />, { wrapper });
    await flush();
    await layoutHeader(62);
    await open();
    await content(120);
    expect(onReveal).toHaveBeenCalledTimes(1);
    const arrive = resolvable();
    await fireEvent.press(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    await flush();
    await content(148);
    expect(onReveal).toHaveBeenCalledTimes(2);
    arrive(forecast());
    await flush();
    await content(260);
    expect(onReveal).toHaveBeenCalledTimes(3);
    expect(onReveal).toHaveBeenLastCalledWith(expect.anything(), 62 + 260, expect.any(Number));
    await content(280);
    expect(onReveal).toHaveBeenCalledTimes(3);
  });

  it('checks once more when the opening has ended, with the measured height, and not after closing', async () => {
    const onReveal = jest.fn();
    await render(<WeatherCard trip={trip} onReveal={onReveal} />, { wrapper });
    await flush();
    await layoutHeader(62);
    const ends = hold();
    await open();
    await content(200);
    expect(onReveal).toHaveBeenCalledTimes(1);
    await finish(ends, true);
    expect(onReveal).toHaveBeenCalledTimes(2);
    expect(onReveal).toHaveBeenLastCalledWith(expect.anything(), 262, expect.any(Number));
    await open();
    await finish(ends, true);
    expect(onReveal).toHaveBeenCalledTimes(2);
  });

  it('under reduced motion the second check follows the fade', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const onReveal = jest.fn();
    await render(<WeatherCard trip={trip} onReveal={onReveal} />, { wrapper });
    await flush();
    await layoutHeader(62);
    const ends = hold();
    await open();
    await content(200);
    await finish(ends, true);
    expect(onReveal).toHaveBeenCalledTimes(2);
    expect(onReveal).toHaveBeenLastCalledWith(expect.anything(), 262, expect.any(Number));
  });
});

describe('WeatherCard wrapper and period', () => {
  it('has no wrapper at all when there is nothing to show', async () => {
    await show({ ...trip, endDate: '2026-11-09' });
    expect(screen.queryByTestId('home-weather-reveal')).toBeNull();
  });

  it('comes back collapsed with no choice after the period was "none" while it was open', async () => {
    await show();
    await open();
    await pickHour('15:00');
    jest.setSystemTime(new Date('2026-11-20T05:00:00Z'));
    await act(async () => void (await jest.advanceTimersByTimeAsync(31 * 60_000)));
    expect(screen.queryByTestId('home-weather')).toBeNull();
    jest.setSystemTime(NOW);
    await act(async () => void (await jest.advanceTimersByTimeAsync(31 * 60_000)));
    await flush();
    expect(screen.getByTestId('home-weather')).toBeOnTheScreen();
    expect(body()).toBeNull();
    expect(header().props.accessibilityState).toMatchObject({ expanded: false });
    await open();
    expect(hour('12:00').props.accessibilityState).toMatchObject({ selected: true });
  });
});

describe('WeatherCard header label for screen readers', () => {
  it('is title and summary, the same open or closed; the state comes from accessibilityState', async () => {
    await show();
    expect(header().props.accessibilityLabel).toBe('Pogoda, 31°, Google Maps');
    await open();
    expect(header().props.accessibilityLabel).toBe('Pogoda, 31°, Google Maps');
    expect(header().props.accessibilityRole).toBe('button');
    expect(header().props.accessibilityState).toMatchObject({ expanded: true });
  });

  it('says what is missing after the title', async () => {
    fetchMock.mockRejectedValue(new WeatherFetchError('failed', 'x'));
    await show();
    expect(header().props.accessibilityLabel).toBe('Pogoda, Brak danych');
  });

  it('too early: title and "Wkrótce"', async () => {
    await show({ ...trip, startDate: '2026-12-20', endDate: '2026-12-30' });
    expect(header().props.accessibilityLabel).toBe('Pogoda, Wkrótce');
  });

  it('while loading it is just "Ładowanie pogody"', async () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    await show();
    expect(header().props.accessibilityLabel).toBe('Ładowanie pogody');
  });

  it('in English, and the old expand and collapse texts are gone', async () => {
    await i18n.changeLanguage('en');
    await show();
    expect(header().props.accessibilityLabel).toBe('Weather, 31°, Google Maps');
    for (const key of ['weather.expand', 'weather.collapse']) {
      expect(i18n.exists(key, { lng: 'en' })).toBe(false);
      expect(i18n.exists(key, { lng: 'pl' })).toBe(false);
    }
  });
});

// Large text: the strip's text lines grow with the system font scale, so its geometry must follow (ui-critic).
describe('WeatherCard strip at large text', () => {
  const { caption, scheduleTime } = tokens.typography.scale;
  const { spacing, iconography } = tokens;
  const showAt = async (fontScale: number, width: number) => {
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 800, scale: 3, fontScale });
    await show();
    await open();
    await measure();
  };
  const first = () => within(hour('12:00'));
  const geometry = (fontScale: number) => {
    const label = StyleSheet.flatten(first().getByText('31°').props.style) as { top: number };
    const curve = StyleSheet.flatten(screen.getByTestId('home-weather-curve', { includeHiddenElements: true }).props.style) as { top: number };
    const slot = StyleSheet.flatten(hour('12:00').props.style) as { height: number };
    // The icon sits under the hour's time line, which grows with the font scale.
    const iconBottom = spacing[2] + caption.lineHeight * fontScale + spacing[1] + iconography.size.sm;
    const dotTop = curve.top + 26 - 3.5;
    return { labelTop: label.top, iconGap: label.top - iconBottom, dotGap: dotTop - (label.top + scheduleTime.lineHeight * fontScale), curveTop: curve.top, slotHeight: slot.height };
  };

  it.each([
    [360, 1],
    [390, 1],
    [360, 1.3],
    [390, 1.3],
  ])('at %i dp and scale %s the warmest label clears its icon and sits as close to its dot as at scale 1', async (width, fontScale) => {
    await showAt(fontScale, width);
    const now = geometry(fontScale);
    expect(now.iconGap).toBeGreaterThanOrEqual(10);
    expect(now.dotGap).toBeCloseTo(4.5, 1);
    expect(now.slotHeight).toBeGreaterThanOrEqual(148);
    if (fontScale === 1) expect(now.slotHeight).toBe(148);
  });

  it('the temperature label stays on one line, with the padding that balances the degree sign', async () => {
    await showAt(1, 390);
    const label = first().getByText('31°');
    expect(label.props.numberOfLines).toBe(1);
    expect(StyleSheet.flatten(label.props.style).paddingLeft).toBe(spacing[1]);
  });

  it('draws the rain drop up to 1.15', async () => {
    fetchMock.mockImplementation(async () => forecast({ rainChance: 100 }));
    await showAt(1.15, 390);
    expect(screen.getAllByTestId('home-weather-drop', { includeHiddenElements: true }).length).toBeGreaterThan(0);
  });

  it('above 1.15 only the percent stays, and the hour label still carries the chance', async () => {
    fetchMock.mockImplementation(async () => forecast({ rainChance: 100 }));
    await showAt(1.3, 360);
    expect(screen.queryByTestId('home-weather-drop', { includeHiddenElements: true })).toBeNull();
    expect(first().getByText('100%')).toBeOnTheScreen();
    expect(hour('12:00').props.accessibilityLabel).toContain('100% szans na deszcz');
  });
});
