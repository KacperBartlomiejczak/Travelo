import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AccessibilityInfo, Platform, StyleSheet } from 'react-native';

import { TownField } from '@/components/TownField';
import { searchAppTowns } from '@/data/app-town-search';
import { TripPlanCallError, type TripPlanErrorKind } from '@/data/trip-plan';
import { TOWN_SEARCH_DELAY_MS } from '@/hooks/useTownSearch';
import i18n from '@/i18n';
import { MAX_TOWN_DISTANCE_KM, type TownSearchRequest, type TownSuggestion } from '@/schemas';
import { setNetwork } from '@/test/mock-network';
import { lightTheme } from '@/theme/theme';
import { partnerBrand, semantic, tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

// Same timer handling as src/hooks/__tests__/useTownSearch.test.tsx.
jest.mock('@/data/app-town-search', () => ({ searchAppTowns: jest.fn() }));

const TRIP_ID = '9d3c1b2a-0f4e-4d5c-8b6a-7e8f9a0b1c2d';
const LABEL = 'Dodaj miejscowość';
const LATENCY = 1000;
const { input, listRow } = tokens.components;
const { scale } = tokens.typography;

const ZAKOPANE: TownSuggestion = { placeId: 'g-zakopane', name: 'Zakopane', region: 'województwo małopolskie' };
const SINTRA: TownSuggestion = { placeId: 'g-sintra', name: 'Sintra', region: null };
const TOWNS = [ZAKOPANE, SINTRA];

const searchMock = jest.mocked(searchAppTowns);
let client: QueryClient;

const advance = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
// Two acts: the request starts only once the debounce's state update is flushed at the end of the first.
const settle = async () => {
  await advance(TOWN_SEARCH_DELAY_MS);
  await advance(LATENCY + 100);
};
const failWith = (kind: TripPlanErrorKind) => searchMock.mockImplementationOnce(() => Promise.reject(new TripPlanCallError(kind, 'boom')));

function Wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
function DarkWrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={client}>
      <DarkThemeScope>{children}</DarkThemeScope>
    </QueryClientProvider>
  );
}

async function setup(props: { error?: string; dark?: boolean } = {}) {
  const onSelect = jest.fn();
  const onUpgrade = jest.fn();
  const onQueryChange = jest.fn();
  await render(
    <TownField tripId={TRIP_ID} label={LABEL} onSelect={onSelect} onUpgrade={onUpgrade} onQueryChange={onQueryChange} error={props.error} />,
    { wrapper: props.dark ? DarkWrapper : Wrapper },
  );
  return { onSelect, onUpgrade, onQueryChange };
}
const field = () => screen.getByLabelText(LABEL);
const type = (text: string) => fireEvent.changeText(field(), text);
const list = () => screen.getByTestId('town-field-list');
const retryButton = () => screen.queryByRole('button', { name: 'Spróbuj ponownie' });

beforeEach(async () => {
  jest.useFakeTimers();
  client = new QueryClient();
  setNetwork({ isConnected: true, isInternetReachable: true });
  searchMock.mockReset();
  searchMock.mockImplementation(
    (_request: TownSearchRequest) => new Promise((resolve) => setTimeout(() => resolve(TOWNS), LATENCY)),
  );
  await i18n.changeLanguage('pl');
});
afterEach(async () => {
  // Unmount and flush while timers are fake: the query's 5-minute gc timer would keep jest alive.
  await cleanup();
  client.clear();
  await advance(0);
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('TownField idle', () => {
  it('shows the labelled input with the placeholder and nothing below it', async () => {
    await setup();
    expect(field()).toBeOnTheScreen();
    expect(screen.getByPlaceholderText('Wpisz co najmniej 3 litery')).toBe(field());
    expect(screen.queryByTestId('town-field-list')).toBeNull();
  });

  it('too short text shows nothing and asks nothing', async () => {
    const { onQueryChange } = await setup();
    await type('Za');
    await settle();
    expect(screen.queryByTestId('town-field-list')).toBeNull();
    expect(searchMock).not.toHaveBeenCalled();
    expect(onQueryChange).toHaveBeenCalledWith('Za');
  });

  it('calls onQueryChange on every keystroke', async () => {
    const { onQueryChange } = await setup();
    await type('Z');
    await type('Za');
    await type('Zak');
    expect(onQueryChange.mock.calls.map(([text]) => text)).toEqual(['Z', 'Za', 'Zak']);
  });

  it('draws the input like AirportField: 52dp, surface, 1dp border, bodyLG, primary cursor and 2dp primary border on focus', async () => {
    await setup();
    expect(field()).toHaveStyle({
      minHeight: input.height,
      backgroundColor: lightTheme.surface,
      borderWidth: input.borderWidth,
      borderColor: lightTheme.border,
      borderRadius: input.radius,
      ...scale.bodyLarge,
      color: lightTheme.textPrimary,
    });
    expect(field().props.placeholderTextColor).toBe(lightTheme.textTertiary);
    expect(field().props.cursorColor).toBe(lightTheme.primary);
    await fireEvent(field(), 'focus');
    expect(field()).toHaveStyle({ borderWidth: input.focusBorderWidth, borderColor: lightTheme.primary });
  });

  it('shows an error under the field with an error border and as the accessibility hint', async () => {
    await setup({ error: 'Ta miejscowość jest już dodana' });
    expect(screen.getByText('Ta miejscowość jest już dodana')).toBeOnTheScreen();
    expect(field().props.accessibilityHint).toBe('Ta miejscowość jest już dodana');
    expect(field()).toHaveStyle({ borderColor: semantic.error.light });
  });
});

describe('TownField loading', () => {
  it('shows a busy line while the search runs, and the request carries the trip, trimmed text and locale', async () => {
    await setup();
    await type('  Zako ');
    await advance(TOWN_SEARCH_DELAY_MS);
    expect(searchMock).toHaveBeenCalledWith({ tripId: TRIP_ID, query: 'Zako', locale: 'pl' });
    const line = screen.getByLabelText('Szukamy miejscowości…');
    expect(line.props.accessibilityState).toEqual(expect.objectContaining({ busy: true }));
    expect(within(list()).getByText('Szukamy miejscowości…')).toBeOnTheScreen();
    expect(screen.queryByText('Google Maps')).toBeNull();
    await advance(LATENCY + 100);
    expect(screen.queryByLabelText('Szukamy miejscowości…')).toBeNull();
  });
});

describe('TownField results', () => {
  it('lists one row per town, name first and the region below when there is one', async () => {
    await setup();
    await type('Zako');
    await settle();
    const rows = within(list()).getAllByRole('button');
    expect(rows).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Zakopane, województwo małopolskie' })).toBe(rows[0]);
    expect(screen.getByRole('button', { name: 'Sintra' })).toBe(rows[1]);
    const first = within(rows[0]!).getAllByText(/./);
    expect(first.map((node) => node.props.children)).toEqual(['Zakopane', 'województwo małopolskie']);
    expect(first[0]).toHaveStyle({ ...scale.bodyMedium, color: lightTheme.textPrimary });
    expect(first[1]).toHaveStyle({ ...scale.caption, color: lightTheme.textSecondary });
    expect(within(rows[1]!).getAllByText(/./)).toHaveLength(1);
  });

  it('draws the rows like AirportField rows: 56dp minimum, 16/12 padding, dividers from the text column, surface list box', async () => {
    await setup();
    await type('Zako');
    await settle();
    const rows = within(list()).getAllByRole('button');
    expect(list()).toHaveStyle({ borderColor: lightTheme.border, borderRadius: input.radius, backgroundColor: lightTheme.surface });
    expect(rows[0]).toHaveStyle({
      minHeight: listRow.minHeight,
      paddingHorizontal: listRow.horizontalPadding,
      paddingVertical: tokens.spacing[3],
      backgroundColor: lightTheme.surface,
    });
    expect(within(rows[0]!).queryByTestId('town-option-divider')).toBeNull();
    expect(within(rows[1]!).getByTestId('town-option-divider')).toHaveStyle({
      position: 'absolute',
      top: 0,
      left: listRow.horizontalPadding,
      right: 0,
      height: input.borderWidth,
      backgroundColor: lightTheme.divider,
    });
  });

  it('shows a row pressed as surfaceSecondary and focused as a 2dp inset primary border', async () => {
    await setup();
    await type('Zako');
    await settle();
    const row = within(list()).getAllByRole('button')[0]!;
    await fireEvent(row, 'responderGrant', { nativeEvent: { timestamp: Date.now() }, persist: jest.fn() });
    expect(row).toHaveStyle({ backgroundColor: lightTheme.surfaceSecondary });
    await fireEvent(row, 'responderRelease', { nativeEvent: { timestamp: Date.now() }, persist: jest.fn() });
    await fireEvent(row, 'focus');
    expect(row).toHaveStyle({
      borderWidth: input.focusBorderWidth,
      borderColor: lightTheme.primary,
      paddingHorizontal: listRow.horizontalPadding - input.focusBorderWidth,
      paddingVertical: tokens.spacing[3] - input.focusBorderWidth,
    });
    await fireEvent(row, 'blur');
    expect(row).not.toHaveStyle({ borderColor: lightTheme.primary });
  });

  it('tapping a town calls onSelect with it, clears the text and closes the list', async () => {
    const { onSelect } = await setup();
    await type('Zako');
    await settle();
    await fireEvent.press(screen.getByRole('button', { name: 'Zakopane, województwo małopolskie' }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(ZAKOPANE);
    expect(field().props.value).toBe('');
    expect(screen.queryByTestId('town-field-list')).toBeNull();
  });

  it('typed text alone never selects anything, also not on submit from the keyboard', async () => {
    const { onSelect } = await setup();
    await type('Zakopane');
    await fireEvent(field(), 'submitEditing', { nativeEvent: { text: 'Zakopane' } });
    expect(onSelect).not.toHaveBeenCalled();
    await settle();
    await fireEvent(field(), 'submitEditing', { nativeEvent: { text: 'Zakopane' } });
    await fireEvent(field(), 'endEditing', { nativeEvent: { text: 'Zakopane' } });
    expect(onSelect).not.toHaveBeenCalled();
    expect(field().props.value).toBe('Zakopane');
  });
});

describe('TownField "Google Maps" attribution (Google requires it)', () => {
  it('sits in the list box right under the last row, as plain text on one line', async () => {
    await setup();
    await type('Zako');
    await settle();
    const attribution = within(list()).getByText('Google Maps');
    expect(attribution.props.numberOfLines).toBe(1);
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('Google Maps')).toBeGreaterThan(tree.indexOf('"Sintra"'));
    // Text, not a control: only the two rows are buttons.
    expect(within(list()).getAllByRole('button')).toHaveLength(2);
  });

  it('is grey on the light theme, 12-16 dp, regular weight', async () => {
    await setup();
    await type('Zako');
    await settle();
    const attribution = screen.getByText('Google Maps');
    expect(attribution).toHaveStyle({ color: partnerBrand.google.attribution.light, fontWeight: '400' });
    const { fontSize } = StyleSheet.flatten(attribution.props.style);
    expect(fontSize).toBeGreaterThanOrEqual(12);
    expect(fontSize).toBeLessThanOrEqual(16);
  });

  it('is white on the dark theme', async () => {
    await setup({ dark: true });
    await type('Zako');
    await settle();
    expect(screen.getByText('Google Maps')).toHaveStyle({ color: partnerBrand.google.attribution.dark });
  });

  it.each(['en', 'id'])('is never translated (%s)', async (language) => {
    await i18n.changeLanguage(language);
    await setup();
    await type('Zako');
    await settle();
    expect(screen.getByText('Google Maps')).toBeOnTheScreen();
  });

  it.each<[string, () => void]>([
    ['loading', () => undefined],
    ['empty', () => searchMock.mockImplementationOnce(() => Promise.resolve([]))],
    ['error', () => failWith('failed')],
    ['limit', () => failWith('limit_reached')],
  ])('is not shown without results (%s)', async (state, arrange) => {
    arrange();
    await setup();
    await type('Zako');
    if (state === 'loading') await advance(TOWN_SEARCH_DELAY_MS);
    else await settle();
    expect(screen.queryByText('Google Maps')).toBeNull();
  });
});

describe('TownField other states', () => {
  it('empty: says nothing was found and how far it searches', async () => {
    searchMock.mockImplementationOnce(() => Promise.resolve([]));
    await setup();
    await type('Qqqqq');
    await settle();
    expect(within(list()).getByText('Nie znaleźliśmy takiej miejscowości')).toHaveStyle({ ...scale.bodyMedium, color: lightTheme.textPrimary });
    expect(within(list()).getByText(`Sprawdź pisownię. Szukamy do ${MAX_TOWN_DISTANCE_KM} km od celu podróży.`)).toHaveStyle({
      ...scale.body,
      color: lightTheme.textSecondary,
    });
    expect(retryButton()).toBeNull();
  });

  it('offline: says searching needs the internet, asks nothing and has no retry button', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    await setup();
    await type('Zako');
    await settle();
    expect(screen.getByText('Wyszukiwanie miejscowości wymaga internetu.')).toBeOnTheScreen();
    expect(retryButton()).toBeNull();
    expect(searchMock).not.toHaveBeenCalled();
  });

  it('offline call with the phone online again: same message, and "Spróbuj ponownie" searches again', async () => {
    failWith('offline');
    await setup();
    await type('Zako');
    await settle();
    expect(screen.getByText('Wyszukiwanie miejscowości wymaga internetu.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    await advance(LATENCY + 100);
    expect(searchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Zakopane, województwo małopolskie' })).toBeOnTheScreen();
  });

  it('limit: tells to come back tomorrow, no retry button', async () => {
    failWith('limit_reached');
    await setup();
    await type('Zako');
    await settle();
    expect(screen.getByText('Wykorzystano dzisiejszy limit wyszukiwań. Spróbuj jutro.')).toBeOnTheScreen();
    expect(retryButton()).toBeNull();
  });

  it('error: says it failed without blaming the user, and "Spróbuj ponownie" searches again', async () => {
    failWith('failed');
    await setup();
    await type('Zako');
    await settle();
    expect(screen.getByText('Nie udało się wyszukać miejscowości.')).toBeOnTheScreen();
    expect(searchMock).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    await advance(LATENCY + 100);
    expect(searchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Nie udało się wyszukać miejscowości.')).toBeNull();
    expect(screen.getByText('Google Maps')).toBeOnTheScreen();
  });

  it('pro_required: says it is a PRO feature and "Zobacz PRO" calls onUpgrade', async () => {
    failWith('pro_required');
    const { onUpgrade } = await setup();
    await type('Zako');
    await settle();
    expect(screen.getByText('Wybór miejscowości to funkcja PRO.')).toBeOnTheScreen();
    expect(retryButton()).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Zobacz PRO' }));
    expect(onUpgrade).toHaveBeenCalledTimes(1);
  });

  it('pro_required: after buying PRO, "Spróbuj ponownie" searches the same text and shows the towns', async () => {
    failWith('pro_required');
    await setup();
    await type('Zako');
    await settle();
    expect(searchMock).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    await advance(LATENCY + 100);
    expect(searchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Wybór miejscowości to funkcja PRO.')).toBeNull();
    expect(screen.getByRole('button', { name: 'Zakopane, województwo małopolskie' })).toBeOnTheScreen();
  });

  it('each message sits in the list box under the field', async () => {
    failWith('failed');
    await setup();
    await type('Zako');
    await settle();
    expect(within(list()).getByText('Nie udało się wyszukać miejscowości.')).toBeOnTheScreen();
  });
});

describe('TownField copy', () => {
  const COPY: Record<string, Record<string, string>> = {
    pl: {
      title: 'Konkretne miejscowości',
      hint: 'Opcjonalnie, do 3. Każda dostanie co najmniej jeden dzień w planie.',
      field: 'Dodaj miejscowość',
      placeholder: 'Wpisz co najmniej 3 litery',
      loading: 'Szukamy miejscowości…',
      empty: 'Nie znaleźliśmy takiej miejscowości',
      emptyHint: 'Sprawdź pisownię. Szukamy do 300 km od celu podróży.',
      offline: 'Wyszukiwanie miejscowości wymaga internetu.',
      limit: 'Wykorzystano dzisiejszy limit wyszukiwań. Spróbuj jutro.',
      error: 'Nie udało się wyszukać miejscowości.',
      pro: 'Wybór miejscowości to funkcja PRO.',
      duplicate: 'Ta miejscowość jest już dodana',
      remove: 'Usuń miejscowość, Zakopane',
    },
    en: {
      title: 'Specific towns',
      hint: 'Optional, up to 3. Each one gets at least one day in the plan.',
      field: 'Add a town',
      placeholder: 'Type at least 3 letters',
      loading: 'Looking for towns…',
      empty: "We couldn't find this town",
      emptyHint: 'Check the spelling. We search up to 300 km from the destination.',
      offline: 'Searching for towns requires an internet connection.',
      limit: "You've used today's search limit. Try again tomorrow.",
      error: "Couldn't search for towns.",
      pro: 'Choosing towns is a PRO feature.',
      duplicate: 'This town is already added',
      remove: 'Remove town, Zakopane',
    },
    id: {
      title: 'Kota tertentu',
      hint: 'Opsional, maksimal 3. Setiap kota mendapat minimal satu hari dalam rencana.',
      field: 'Tambah kota tertentu',
      placeholder: 'Ketik minimal 3 huruf',
      loading: 'Mencari kota…',
      empty: 'Kota ini tidak ditemukan',
      emptyHint: 'Periksa ejaannya. Kami mencari hingga 300 km dari tujuan.',
      offline: 'Pencarian kota memerlukan koneksi internet.',
      limit: 'Batas pencarian hari ini sudah habis. Coba lagi besok.',
      error: 'Pencarian kota gagal.',
      pro: 'Memilih kota adalah fitur PRO.',
      duplicate: 'Kota ini sudah ditambahkan',
      remove: 'Hapus kota, Zakopane',
    },
  };
  const PLAN_ERROR: Record<string, { townUnavailable: string; changeSettings: string }> = {
    pl: {
      townUnavailable: 'Nie udało się dodać wybranej miejscowości do planu. Zmień ustawienia i spróbuj ponownie.',
      changeSettings: 'Zmień ustawienia',
    },
    en: { townUnavailable: "Couldn't add a chosen town to the plan. Change the settings and try again.", changeSettings: 'Change settings' },
    id: {
      townUnavailable: 'Kota yang dipilih tidak dapat ditambahkan ke rencana. Ubah pengaturan dan coba lagi.',
      changeSettings: 'Ubah pengaturan',
    },
  };

  it.each(['pl', 'en', 'id'])('has the agreed wording in %s', async (language) => {
    await i18n.changeLanguage(language);
    const t = i18n.t.bind(i18n);
    const copy = COPY[language]!;
    expect(t('plan.wizard.towns.title')).toBe(copy.title);
    expect(t('plan.wizard.towns.hint', { max: 3 })).toBe(copy.hint);
    expect(t('plan.wizard.towns.field')).toBe(copy.field);
    expect(t('plan.wizard.towns.placeholder')).toBe(copy.placeholder);
    expect(t('plan.wizard.towns.loading')).toBe(copy.loading);
    expect(t('plan.wizard.towns.empty')).toBe(copy.empty);
    expect(t('plan.wizard.towns.emptyHint', { km: MAX_TOWN_DISTANCE_KM })).toBe(copy.emptyHint);
    expect(t('plan.wizard.towns.offline')).toBe(copy.offline);
    expect(t('plan.wizard.towns.limit')).toBe(copy.limit);
    expect(t('plan.wizard.towns.error')).toBe(copy.error);
    expect(t('plan.wizard.towns.pro')).toBe(copy.pro);
    expect(t('plan.wizard.towns.duplicate')).toBe(copy.duplicate);
    expect(t('plan.wizard.towns.remove', { town: 'Zakopane' })).toBe(copy.remove);
    expect(t('plan.error.townUnavailable')).toBe(PLAN_ERROR[language]!.townUnavailable);
    expect(t('plan.error.changeSettings')).toBe(PLAN_ERROR[language]!.changeSettings);
  });

  it('shows the English placeholder and empty state in English', async () => {
    await i18n.changeLanguage('en');
    searchMock.mockImplementationOnce(() => Promise.resolve([]));
    const onSelect = jest.fn();
    await render(<TownField tripId={TRIP_ID} label="Add a town" onSelect={onSelect} onUpgrade={jest.fn()} />, { wrapper: Wrapper });
    expect(screen.getByPlaceholderText('Type at least 3 letters')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Add a town'), 'Qqqqq');
    await settle();
    expect(searchMock).toHaveBeenCalledWith({ tripId: TRIP_ID, query: 'Qqqqq', locale: 'en' });
    expect(screen.getByText("We couldn't find this town")).toBeOnTheScreen();
  });
});

// ui-critic fix A: while a new text is waiting or searching, the rows already shown stay, so the box does not collapse.
describe('TownField keeps the previous rows while the next search runs', () => {
  const NOWY_TARG: TownSuggestion = { placeId: 'g-nowy-targ', name: 'Nowy Targ', region: null };
  const answer = (towns: TownSuggestion[]) => () => new Promise<TownSuggestion[]>((resolve) => setTimeout(() => resolve(towns), LATENCY));
  const zakopaneRow = () => screen.queryByRole('button', { name: 'Zakopane, województwo małopolskie' });
  const busy = () => (list().props.accessibilityState as { busy?: boolean } | undefined)?.busy;

  // Results for "Zako" are on screen; the next call is whatever the test queued before.
  async function withResults() {
    searchMock.mockImplementationOnce(answer(TOWNS));
    const fns = await setup();
    await type('Zako');
    await settle();
    expect(zakopaneRow()).toBeOnTheScreen();
    return fns;
  }

  it('keeps the rows and "Google Maps" from the moment of typing until the new answer, with a spinner and a busy box', async () => {
    await withResults();
    searchMock.mockImplementationOnce(answer([NOWY_TARG]));
    expect(busy()).toBeFalsy();
    expect(screen.queryByTestId('town-field-refreshing')).toBeNull();
    await type('Zakop');
    for (const phase of ['waiting', 'searching']) {
      if (phase === 'searching') await advance(TOWN_SEARCH_DELAY_MS);
      expect(zakopaneRow()).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: 'Sintra' })).toBeOnTheScreen();
      expect(within(list()).getByText('Google Maps')).toBeOnTheScreen();
      expect(within(list()).getByTestId('town-field-refreshing')).toBeOnTheScreen();
      expect(busy()).toBe(true);
      expect(screen.queryByText('Szukamy miejscowości…')).toBeNull();
    }
  });

  it('puts the new rows in place of the old ones when the answer comes, and the spinner and busy state go', async () => {
    await withResults();
    searchMock.mockImplementationOnce(answer([NOWY_TARG]));
    await type('Nowy');
    await settle();
    expect(zakopaneRow()).toBeNull();
    expect(screen.getByRole('button', { name: 'Nowy Targ' })).toBeOnTheScreen();
    expect(screen.queryByTestId('town-field-refreshing')).toBeNull();
    expect(busy()).toBeFalsy();
  });

  it('a kept row can be tapped and selects exactly the town it names', async () => {
    const { onSelect } = await withResults();
    searchMock.mockImplementationOnce(answer([NOWY_TARG]));
    await type('Nowy');
    await advance(TOWN_SEARCH_DELAY_MS);
    await fireEvent.press(screen.getByRole('button', { name: 'Sintra' }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(SINTRA);
    expect(field().props.value).toBe('');
    expect(screen.queryByTestId('town-field-list')).toBeNull();
  });

  it.each<[string, () => void, string]>([
    ['empty', () => searchMock.mockImplementationOnce(answer([])), 'Nie znaleźliśmy takiej miejscowości'],
    ['error', () => failWith('failed'), 'Nie udało się wyszukać miejscowości.'],
    ['limit', () => failWith('limit_reached'), 'Wykorzystano dzisiejszy limit wyszukiwań. Spróbuj jutro.'],
    ['pro_required', () => failWith('pro_required'), 'Wybór miejscowości to funkcja PRO.'],
  ])('%s replaces the kept rows', async (_status, arrange, text) => {
    await withResults();
    arrange();
    await type('Qqqqq');
    await settle();
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(zakopaneRow()).toBeNull();
    expect(screen.queryByText('Google Maps')).toBeNull();
    expect(screen.queryByTestId('town-field-refreshing')).toBeNull();
  });

  it('offline replaces the kept rows', async () => {
    await withResults();
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    await type('Qqqqq');
    await settle();
    expect(screen.getByText('Wyszukiwanie miejscowości wymaga internetu.')).toBeOnTheScreen();
    expect(zakopaneRow()).toBeNull();
  });

  it('short text clears the rows, and typing again shows the normal loading line, never old rows', async () => {
    await withResults();
    await type('Za');
    expect(screen.queryByTestId('town-field-list')).toBeNull();
    searchMock.mockImplementationOnce(answer([NOWY_TARG]));
    await type('Nowy');
    await advance(TOWN_SEARCH_DELAY_MS);
    expect(screen.getByLabelText('Szukamy miejscowości…').props.accessibilityState).toEqual(expect.objectContaining({ busy: true }));
    expect(zakopaneRow()).toBeNull();
    expect(screen.queryByText('Google Maps')).toBeNull();
    expect(screen.queryByTestId('town-field-refreshing')).toBeNull();
  });

  it('after choosing a town, typing again shows the loading line, never old rows', async () => {
    await withResults();
    await fireEvent.press(zakopaneRow()!);
    searchMock.mockImplementationOnce(answer([NOWY_TARG]));
    await type('Nowy');
    await advance(TOWN_SEARCH_DELAY_MS);
    expect(screen.getByText('Szukamy miejscowości…')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Sintra' })).toBeNull();
    expect(screen.queryByTestId('town-field-refreshing')).toBeNull();
  });

  it('the first search has no spinner on the rows, only the loading line', async () => {
    await setup();
    await type('Zako');
    await advance(TOWN_SEARCH_DELAY_MS);
    expect(screen.getByLabelText('Szukamy miejscowości…')).toBeOnTheScreen();
    expect(screen.queryByTestId('town-field-refreshing')).toBeNull();
  });
});

// ui-critic fix B: iOS has no live regions, so the field announces what appears under it (never the loading line).
describe('TownField announces for the screen reader', () => {
  let announce: jest.SpyInstance;
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    announce.mockClear();
  });
  const said = () => announce.mock.calls.map(([text]) => text as string);

  it('says the town names, joined with ", ", when results arrive, and nothing while loading', async () => {
    await setup();
    await type('Zako');
    await advance(TOWN_SEARCH_DELAY_MS);
    expect(said()).toEqual([]);
    await advance(LATENCY + 100);
    expect(said()).toEqual(['Zakopane, Sintra']);
  });

  it('does not say loading for the letters typed one after another', async () => {
    await setup();
    for (const text of ['Zak', 'Zako', 'Zakop']) await type(text);
    await settle();
    expect(said()).not.toContain('Szukamy miejscowości…');
  });

  it.each<[string, () => void, string]>([
    ['empty', () => searchMock.mockImplementationOnce(() => Promise.resolve([])), 'Nie znaleźliśmy takiej miejscowości'],
    ['offline', () => failWith('offline'), 'Wyszukiwanie miejscowości wymaga internetu.'],
    ['limit', () => failWith('limit_reached'), 'Wykorzystano dzisiejszy limit wyszukiwań. Spróbuj jutro.'],
    ['error', () => failWith('failed'), 'Nie udało się wyszukać miejscowości.'],
    ['pro_required', () => failWith('pro_required'), 'Wybór miejscowości to funkcja PRO.'],
  ])('says the %s message once', async (_status, arrange, text) => {
    arrange();
    await setup();
    await type('Zako');
    await settle();
    expect(said()).toEqual([text]);
  });

  it('says nothing on Android, where the live region does it', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    failWith('failed');
    await setup();
    await type('Zako');
    await settle();
    expect(announce).not.toHaveBeenCalled();
  });

  describe('on Android (TalkBack)', () => {
    beforeEach(() => jest.replaceProperty(Platform, 'OS', 'android'));

    it('says the town names once when results arrive, and nothing while loading', async () => {
      await setup();
      await type('Zako');
      await advance(TOWN_SEARCH_DELAY_MS);
      expect(said()).toEqual([]);
      await advance(LATENCY + 100);
      expect(said()).toEqual(['Zakopane, Sintra']);
    });

    it('does not say a failure message through the announcement, its live region does', async () => {
      failWith('limit_reached');
      await setup();
      await type('Zako');
      await settle();
      expect(announce).not.toHaveBeenCalled();
    });
  });

  it('gives the empty title a polite live region like the other messages', async () => {
    searchMock.mockImplementationOnce(() => Promise.resolve([]));
    await setup();
    await type('Qqqqq');
    await settle();
    expect(screen.getByText('Nie znaleźliśmy takiej miejscowości').props.accessibilityLiveRegion).toBe('polite');
  });
});
