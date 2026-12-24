import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Moon, Sun } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { fetchAppWeather } from '@/data/app-weather';
import { WeatherFetchError } from '@/data/weather';
import i18n from '@/i18n';
import type { WeatherHour, WeatherResponse } from '@/schemas';
import { setNetwork } from '@/test/mock-network';
import { partnerBrand } from '@/theme/tokens';

import { WeatherCard } from '../WeatherCard';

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
  await i18n.changeLanguage('pl');
});
afterEach(() => {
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
    expect(screen.getByLabelText('Ładowanie pogody')).toBeOnTheScreen();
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
    expect(screen.getByRole('button', { expanded: false, name: /^Rozwiń/ })).toBe(header());
    expect(screen.getByLabelText('Rozwiń, pogoda, 31°, Google Maps')).toBe(header());
    await open();
    expect(screen.getByRole('button', { expanded: true, name: /^Zwiń/ })).toBe(header());
    expect(screen.getByLabelText('Zwiń, pogoda, 31°, Google Maps')).toBe(header());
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

  it('draws the attribution in the Google colour of the theme, at 12 sp or more, on one line', async () => {
    await show();
    const text = screen.getByText('Google Maps');
    expect(text).toHaveStyle({ color: partnerBrand.google.attribution.light });
    expect(StyleSheet.flatten(text.props.style).fontSize).toBeGreaterThanOrEqual(12);
    expect(text.props.numberOfLines).toBe(1);
  });
});
