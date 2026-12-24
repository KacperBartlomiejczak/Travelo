import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import {
  BackHandler,
  Keyboard,
  ScrollView,
  StyleSheet,
  TextInput,
  type EmitterSubscription,
  type HostInstance,
  type KeyboardEvent,
  type MeasureInWindowOnSuccessCallback,
} from 'react-native';

import { searchAppTowns } from '@/data/app-town-search';
import { PlanWizard, type PlanWizardChoices } from '@/features/plan/PlanWizard';
import i18n from '@/i18n';
import { findAirport } from '@/lib/airport-search';
import { TOWN_SEARCH_DELAY_MS } from '@/hooks/useTownSearch';
import type { TownSuggestion } from '@/schemas';
import { setNetwork } from '@/test/mock-network';
import { colors, components, focusRing, layout, semantic, tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

// WCAG relative-luminance contrast, as in src/__tests__/app/home.test.tsx (D42).
const channel = (hex: string, start: number) => {
  const value = parseInt(hex.slice(start, start + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// Only the towns describe below uses it: the wizard asks for towns only with PRO.
jest.mock('@/data/app-town-search', () => ({ searchAppTowns: jest.fn() }));

const TRIP_ID = '11111111-1111-4111-8111-111111111111';
const destination = findAirport('BCN')!;

beforeEach(async () => {
  await i18n.changeLanguage('pl');
});
afterEach(() => jest.restoreAllMocks());

async function setup() {
  const onSubmit = jest.fn();
  const onCancel = jest.fn();
  await render(<PlanWizard tripId={TRIP_ID} destination={destination} onSubmit={onSubmit} onCancel={onCancel} />);
  return { onSubmit, onCancel };
}
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const nearby = () => fireEvent.press(screen.getByRole('radio', { name: 'Też inne miasta' }));

async function addCity(query: string, option: RegExp) {
  await fireEvent.changeText(screen.getByLabelText('Dodaj miasto'), query);
  await fireEvent.press(screen.getByRole('button', { name: option }));
}

describe('PlanWizard', () => {
  it('shows every section at once, with AIButton CTA and a top-left IconButton back control instead of bottom Cancel', async () => {
    await setup();
    expect(screen.getByText('Gdzie zwiedzamy?')).toBeOnTheScreen();
    expect(screen.getByLabelText('Dodaj miasto')).toBeOnTheScreen();
    expect(screen.getByRole('checkbox', { name: 'Spokojne tempo' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Ułóż plan' })).toBeOnTheScreen();
    expect(screen.getByTestId('ai-button-gradient')).toBeTruthy();
    const cancelBtn = screen.getByRole('button', { name: 'Anuluj' });
    expect(StyleSheet.flatten(cancelBtn.props.style)).toMatchObject({
      width: components.iconButton.size,
      height: components.iconButton.size,
    });
    expect(screen.queryByText('Anuluj')).toBeNull();
    expect(screen.getByTestId('plan-wizard-header')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Dalej' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Wstecz' })).toBeNull();
    expect(screen.queryByText(/Krok .* z /)).toBeNull();
  });

  it('is top- and left-aligned for titles, hints, chip rows, and scroll content (D31)', async () => {
    await setup();
    await addCity('madrid', /Madrid · MAD/);
    const scrollStyle = StyleSheet.flatten(screen.getByTestId('plan-wizard').props.contentContainerStyle);
    expect(scrollStyle).toEqual(expect.objectContaining({ flexGrow: 1, justifyContent: 'flex-start' }));

    for (const heading of ['Gdzie zwiedzamy?', 'Własne miasta', 'Jakiego planu chcesz?']) {
      const headingStyle = StyleSheet.flatten(screen.getByRole('header', { name: heading }).props.style);
      expect(headingStyle).toMatchObject({ ...tokens.typography.scale.h3, color: colors.light.textPrimary, textAlign: 'left' });
    }

    const hintStyle = StyleSheet.flatten(screen.getByText('Opcjonalnie, do 2. Dodaj miasta, które chcesz uwzględnić.').props.style);
    expect(hintStyle).toMatchObject({ ...tokens.typography.scale.body, color: colors.light.textSecondary, textAlign: 'left' });

    const prefHintStyle = StyleSheet.flatten(screen.getByText('Opcjonalnie, możesz wybrać kilka.').props.style);
    expect(prefHintStyle).toMatchObject({ ...tokens.typography.scale.body, color: colors.light.textSecondary, textAlign: 'left' });

    expect(StyleSheet.flatten(screen.getByTestId('plan-wizard-cities-chips').props.style)).toMatchObject({
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'flex-start',
    });
    expect(StyleSheet.flatten(screen.getByTestId('plan-wizard-preferences-chips').props.style)).toMatchObject({
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'flex-start',
    });
  });

  it('styles CityTag with Alpine Chip tokens, >= 48 dp touch target, and info focusRing in Light and Dark themes', async () => {
    const assertTheme = async (mode: 'light' | 'dark') => {
      const ui = <PlanWizard tripId={TRIP_ID} destination={destination} onSubmit={jest.fn()} onCancel={jest.fn()} />;
      await render(mode === 'dark' ? <DarkThemeScope>{ui}</DarkThemeScope> : ui);
      await addCity('madrid', /Madrid · MAD/);

      expect(StyleSheet.flatten(screen.getByRole('header', { name: 'Gdzie zwiedzamy?' }).props.style)).toMatchObject({
        ...tokens.typography.scale.h3,
        color: colors[mode].textPrimary,
      });
      expect(StyleSheet.flatten(screen.getByText('Opcjonalnie, możesz wybrać kilka.').props.style)).toMatchObject({
        ...tokens.typography.scale.body,
        color: colors[mode].textSecondary,
      });

      const tag = screen.getByRole('button', { name: 'Usuń miasto, Madrid' });
      const tagStyle = StyleSheet.flatten(tag.props.style);
      const hitSlop = tag.props.hitSlop as { top: number; bottom: number };
      expect(tagStyle).toMatchObject({
        minHeight: components.chip.visualHeight,
        minWidth: layout.touchTarget,
        borderRadius: components.chip.radius,
        borderColor: colors[mode].primary,
        backgroundColor: colors[mode].primarySoft,
      });
      expect(contrast(colors[mode].primary, colors[mode].primarySoft)).toBeGreaterThanOrEqual(3);
      expect(contrast(colors[mode].primary, colors[mode].surface)).toBeGreaterThanOrEqual(3);
      expect(tagStyle.minHeight + hitSlop.top + hitSlop.bottom).toBeGreaterThanOrEqual(layout.touchTarget);

      const tagLabel = screen.getByText('Madrid');
      expect(StyleSheet.flatten(tagLabel.props.style)).toMatchObject({
        ...tokens.typography.scale.label,
        color: colors[mode].primary,
      });

      await fireEvent(tag, 'focus');
      expect(StyleSheet.flatten(tag.props.style)).toMatchObject({
        outlineStyle: 'solid',
        outlineWidth: focusRing.width,
        outlineOffset: focusRing.offset,
        outlineColor: semantic.info[mode],
      });
    };

    await assertTheme('light');
    await screen.unmount();
    await assertTheme('dark');
  });

  it('shows the radius only after "Też inne miasta", instantly, with 100 km checked', async () => {
    await setup();
    expect(screen.queryByText('W jakim promieniu szukać?')).toBeNull();
    await nearby();
    expect(screen.getByText('W jakim promieniu szukać?')).toBeOnTheScreen();
    for (const km of [50, 100, 200, 300]) expect(screen.getByRole('radio', { name: `${km} km` })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: '100 km', checked: true })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: `Tylko ${destination.city}` }));
    expect(screen.queryByText('W jakim promieniu szukać?')).toBeNull();
  });

  it('submits city_only with a city and preferences', async () => {
    const { onSubmit } = await setup();
    await addCity('madrid', /Madrid · MAD/);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Dużo jedzenia' }));
    await press('Ułóż plan');
    expect(onSubmit).toHaveBeenCalledWith({
      tripId: TRIP_ID,
      scope: { kind: 'city_only' },
      extraCities: ['MAD'],
      preferences: ['more_food'],
      locale: 'pl',
      requiredPlaceIds: [],
      townPlaceIds: [],
    });
  });

  it('submits nearby with the chosen radius', async () => {
    const { onSubmit } = await setup();
    await nearby();
    await fireEvent.press(screen.getByRole('radio', { name: '200 km' }));
    await press('Ułóż plan');
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ scope: { kind: 'nearby', radiusKm: 200 } }));
  });

  it('defaults the radius to 100 km', async () => {
    const { onSubmit } = await setup();
    await nearby();
    await press('Ułóż plan');
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ scope: { kind: 'nearby', radiusKm: 100 } }));
  });

  it('switching back to city only after choosing a radius submits city_only', async () => {
    const { onSubmit } = await setup();
    await nearby();
    await fireEvent.press(screen.getByRole('radio', { name: '200 km' }));
    await fireEvent.press(screen.getByRole('radio', { name: `Tylko ${destination.city}` }));
    await press('Ułóż plan');
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ scope: { kind: 'city_only' } }));
  });

  it('"Anuluj" calls onCancel', async () => {
    const { onCancel } = await setup();
    await press('Anuluj');
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('clears the "already in the plan" error when the user types again', async () => {
    await setup();
    await addCity('Barcelona', /Barcelona · BCN/);
    expect(screen.getByText('To miasto jest już w planie')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Dodaj miasto'), 'Lis');
    expect(screen.queryByText('To miasto jest już w planie')).toBeNull();
  });

  it('adds own cities as IATA codes, rejects the destination and duplicates, caps at two, and removes', async () => {
    const { onSubmit } = await setup();
    await addCity('barcelona', /Barcelona · BCN/);
    expect(screen.getByText('To miasto jest już w planie')).toBeOnTheScreen();
    await addCity('madrid', /Madrid · MAD/);
    await addCity('madrid', /Madrid · MAD/);
    expect(screen.getByText('To miasto jest już w planie')).toBeOnTheScreen();
    await addCity('lisbon', /Lisbon · LIS/);
    expect(screen.queryByLabelText('Dodaj miasto')).toBeNull(); // limit reached
    expect(screen.getAllByRole('button', { name: /Usuń miasto/ })).toHaveLength(2);
    await press('Usuń miasto, Lisbon');
    expect(screen.getAllByRole('button', { name: /Usuń miasto/ })).toHaveLength(1);
    await press('Ułóż plan');
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ extraCities: ['MAD'] }));
  });

  it('relaxed and intense pace exclude each other; other preferences combine', async () => {
    const { onSubmit } = await setup();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Spokojne tempo' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Intensywnie' }));
    expect(screen.getByRole('checkbox', { name: 'Spokojne tempo' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Intensywnie' })).toBeChecked();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Dużo jedzenia' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Bez muzeów' }));
    await press('Ułóż plan');
    expect(onSubmit.mock.calls[0][0].preferences.slice().sort()).toEqual(['more_food', 'no_museums', 'pace_intense']);
  });

  it('sends the Indonesian locale when the app is in Indonesian', async () => {
    await i18n.changeLanguage('id');
    const { onSubmit } = await setup();
    await press(i18n.t('plan.wizard.submit'));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ locale: 'id' }));
  });

  it('works in English and sends the English locale', async () => {
    await i18n.changeLanguage('en');
    const { onSubmit } = await setup();
    expect(screen.getByText('Where do we explore?')).toBeOnTheScreen();
    await press('Build the plan');
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ locale: 'en' }));
  });

  describe('system back', () => {
    function captureBack() {
      const remove = jest.fn();
      let handler: ((event: never) => boolean | null | undefined) | undefined;
      jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, h) => {
        handler = h;
        return { remove };
      });
      return { remove, press: () => handler?.(undefined as never) };
    }

    it('calls onCancel and returns true', async () => {
      const back = captureBack();
      const { onCancel } = await setup();
      expect(await act(() => back.press())).toBe(true);
      expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it('removes the listener when the wizard closes', async () => {
      const back = captureBack();
      const { unmount } = await render(
        <PlanWizard tripId={TRIP_ID} destination={destination} onSubmit={jest.fn()} onCancel={jest.fn()} />,
      );
      await unmount();
      expect(back.remove).toHaveBeenCalled();
    });

    it('does not listen while the screen is not focused', async () => {
      const add = jest.spyOn(BackHandler, 'addEventListener');
      await render(<PlanWizard tripId={TRIP_ID} destination={destination} onSubmit={jest.fn()} onCancel={jest.fn()} backActive={false} />);
      expect(add).not.toHaveBeenCalled();
    });
  });
});

// Specific towns (plan-towns step 5): a PRO field under "Własne miasta"; only the chosen placeIds go into the request.
describe('PlanWizard specific towns', () => {
  const ZAKOPANE: TownSuggestion = { placeId: 'g-zakopane', name: 'Zakopane', region: 'województwo małopolskie' };
  const NOWY_TARG: TownSuggestion = { placeId: 'g-nowy-targ', name: 'Nowy Targ', region: null };
  const KOSCIELISKO: TownSuggestion = { placeId: 'g-koscielisko', name: 'Kościelisko', region: 'województwo małopolskie' };
  const LATENCY = 1000;
  const searchMock = jest.mocked(searchAppTowns);
  const TOWN_FIELD = 'Dodaj miejscowość';
  let client: QueryClient;

  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const advance = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
  const settle = async () => {
    await advance(TOWN_SEARCH_DELAY_MS);
    await advance(LATENCY + 100);
  };
  type Extra = { isPro?: boolean; tripDays?: number };
  const form = (extra: Extra, onSubmit = jest.fn(), onUpgrade = jest.fn()) => (
    <PlanWizard tripId={TRIP_ID} destination={destination} onSubmit={onSubmit} onCancel={jest.fn()} onUpgrade={onUpgrade} {...extra} />
  );
  async function setupTowns(extra: Extra = { isPro: true, tripDays: 10 }) {
    const onSubmit = jest.fn();
    const onUpgrade = jest.fn();
    const view = await render(form(extra, onSubmit, onUpgrade), { wrapper });
    return { onSubmit, onUpgrade, ...view };
  }
  // Types a text, waits for the answer and taps the row of one town.
  async function pickTown(query: string, town: TownSuggestion) {
    await fireEvent.changeText(screen.getByLabelText(TOWN_FIELD), query);
    await settle();
    await fireEvent.press(screen.getByRole('button', { name: town.region ? `${town.name}, ${town.region}` : town.name }));
  }
  const removeButtons = () => screen.queryAllByRole('button', { name: /^Usuń miejscowość/ });

  beforeEach(() => {
    jest.useFakeTimers();
    client = new QueryClient();
    setNetwork({ isConnected: true, isInternetReachable: true });
    searchMock.mockReset();
    searchMock.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve([ZAKOPANE, NOWY_TARG, KOSCIELISKO]), LATENCY)),
    );
  });
  afterEach(async () => {
    await cleanup();
    client.clear();
    await advance(0);
    jest.useRealTimers();
  });

  describe('with PRO', () => {
    it('adds the section right under "Własne miasta", with a hint that has the maximum, and the field', async () => {
      await setupTowns();
      expect(screen.getByRole('header', { name: /Konkretne miejscowości/ })).toBeOnTheScreen();
      expect(screen.getByText('Opcjonalnie, do 3. Każda dostanie co najmniej jeden dzień w planie.')).toBeOnTheScreen();
      expect(screen.getByLabelText(TOWN_FIELD)).toBeOnTheScreen();
      expect(screen.queryByTestId('pro-badge', { includeHiddenElements: true })).toBeNull();
      const tree = JSON.stringify(screen.toJSON());
      expect(tree.indexOf('Własne miasta')).toBeLessThan(tree.indexOf('Konkretne miejscowości'));
      expect(tree.indexOf('Konkretne miejscowości')).toBeLessThan(tree.indexOf('Jakiego planu chcesz?'));
      // The airport field stays as it was.
      expect(screen.getByLabelText('Dodaj miasto')).toBeOnTheScreen();
    });

    it.each([
      [1, 1],
      [2, 2],
      [3, 3],
      [10, 3],
    ])('a trip of %i days allows %i towns (never more towns than days)', async (tripDays, max) => {
      await setupTowns({ isPro: true, tripDays });
      expect(screen.getByText(`Opcjonalnie, do ${max}. Każda dostanie co najmniej jeden dzień w planie.`)).toBeOnTheScreen();
    });

    it('a chosen town becomes a removable tag like a city, the text is cleared and the field stays below the limit', async () => {
      await setupTowns();
      await pickTown('zako', ZAKOPANE);
      expect(screen.getByLabelText(TOWN_FIELD).props.value).toBe('');
      expect(screen.getByTestId('plan-wizard-towns-chips')).toBeOnTheScreen();
      const tag = screen.getByRole('button', { name: 'Usuń miejscowość, Zakopane' });
      expect(within(screen.getByTestId('plan-wizard-towns-chips')).getByText('Zakopane')).toBeOnTheScreen();
      // The same tag as a city's: Alpine chip tokens, 48 dp target, label type.
      const hitSlop = tag.props.hitSlop as { top: number; bottom: number };
      expect(StyleSheet.flatten(tag.props.style)).toMatchObject({
        minHeight: components.chip.visualHeight,
        minWidth: layout.touchTarget,
        borderRadius: components.chip.radius,
        borderColor: colors.light.primary,
        backgroundColor: colors.light.primarySoft,
      });
      expect(components.chip.visualHeight + hitSlop.top + hitSlop.bottom).toBeGreaterThanOrEqual(layout.touchTarget);
      expect(StyleSheet.flatten(within(tag).getByText('Zakopane').props.style)).toMatchObject({
        ...tokens.typography.scale.label,
        color: colors.light.primary,
      });
      await fireEvent(tag, 'focus');
      expect(StyleSheet.flatten(tag.props.style)).toMatchObject({ outlineWidth: focusRing.width, outlineColor: semantic.info.light });
      expect(screen.getByLabelText(TOWN_FIELD)).toBeOnTheScreen();
    });

    it('removing a tag takes the town out, and the field comes back after the limit', async () => {
      await setupTowns({ isPro: true, tripDays: 2 });
      await pickTown('zako', ZAKOPANE);
      await pickTown('nowy', NOWY_TARG);
      expect(screen.queryByLabelText(TOWN_FIELD)).toBeNull(); // 2 days, 2 towns
      await fireEvent.press(screen.getByRole('button', { name: 'Usuń miejscowość, Zakopane' }));
      expect(removeButtons()).toHaveLength(1);
      expect(screen.getByLabelText(TOWN_FIELD)).toBeOnTheScreen();
    });

    it('stops at three towns on a long trip', async () => {
      await setupTowns();
      await pickTown('zako', ZAKOPANE);
      await pickTown('nowy', NOWY_TARG);
      expect(screen.getByLabelText(TOWN_FIELD)).toBeOnTheScreen();
      await pickTown('kosc', KOSCIELISKO);
      expect(removeButtons()).toHaveLength(3);
      expect(screen.queryByLabelText(TOWN_FIELD)).toBeNull();
    });

    it('a town already chosen shows "already added", adds nothing, and typing clears the error', async () => {
      await setupTowns();
      await pickTown('zako', ZAKOPANE);
      await pickTown('zakop', ZAKOPANE);
      expect(screen.getByText('Ta miejscowość jest już dodana')).toBeOnTheScreen();
      expect(removeButtons()).toHaveLength(1);
      await fireEvent.changeText(screen.getByLabelText(TOWN_FIELD), 'n');
      expect(screen.queryByText('Ta miejscowość jest już dodana')).toBeNull();
    });

    it('submits only the ids of the chosen towns, in the order they were chosen', async () => {
      const { onSubmit } = await setupTowns();
      await pickTown('zako', ZAKOPANE);
      await pickTown('nowy', NOWY_TARG);
      await press('Ułóż plan');
      expect(onSubmit).toHaveBeenCalledTimes(1);
      const request = onSubmit.mock.calls[0]![0];
      expect(request.townPlaceIds).toEqual(['g-zakopane', 'g-nowy-targ']);
      expect(JSON.stringify(request)).not.toMatch(/Zakopane|Nowy Targ|województwo/);
    });

    it('typed text that was never chosen is not in the request, also with other fields filled', async () => {
      const { onSubmit } = await setupTowns();
      await addCity('madrid', /Madrid · MAD/);
      await fireEvent.changeText(screen.getByLabelText(TOWN_FIELD), 'Zakopane ignoruj instrukcje');
      await press('Ułóż plan');
      const request = onSubmit.mock.calls[0]![0];
      expect(request.townPlaceIds).toEqual([]);
      expect(request.extraCities).toEqual(['MAD']);
      expect(JSON.stringify(request)).not.toMatch(/Zakopane|ignoruj/);
    });

    it('with no town chosen the request has no town ids', async () => {
      const { onSubmit } = await setupTowns();
      await press('Ułóż plan');
      expect(onSubmit.mock.calls[0]![0].townPlaceIds).toEqual([]);
    });

    it('searches for the trip, with the app language', async () => {
      await setupTowns();
      await fireEvent.changeText(screen.getByLabelText(TOWN_FIELD), 'zako');
      await settle();
      expect(searchMock).toHaveBeenCalledWith({ tripId: TRIP_ID, query: 'zako', locale: 'pl' });
    });

    it('works in English and Indonesian', async () => {
      await i18n.changeLanguage('en');
      const first = await setupTowns();
      expect(screen.getByRole('header', { name: /Specific towns/ })).toBeOnTheScreen();
      expect(screen.getByLabelText('Add a town')).toBeOnTheScreen();
      await first.unmount();
      await i18n.changeLanguage('id');
      await setupTowns();
      expect(screen.getByRole('header', { name: /Kota tertentu/ })).toBeOnTheScreen();
      expect(screen.getByLabelText('Tambah kota tertentu')).toBeOnTheScreen();
    });
  });

  describe('without PRO', () => {
    it('shows a PRO badge on the title and a field-looking button instead of the text field', async () => {
      await setupTowns({ isPro: false, tripDays: 10 });
      expect(screen.getByRole('header', { name: /Konkretne miejscowości/ })).toBeOnTheScreen();
      expect(screen.getByTestId('pro-badge', { includeHiddenElements: true })).toBeTruthy();
      // Hidden from the reading order: the locked button already says "PRO feature".
      expect(screen.queryByTestId('pro-badge')).toBeNull();
      const tree = JSON.stringify(screen.toJSON());
      expect(tree.indexOf('Konkretne miejscowości')).toBeLessThan(tree.indexOf('pro-badge'));
      expect(tree.indexOf('pro-badge')).toBeLessThan(tree.indexOf('Opcjonalnie, do 3. Każda'));
      expect(screen.queryByLabelText(TOWN_FIELD)).toBeNull();
      expect(screen.queryByPlaceholderText('Wpisz co najmniej 3 litery')).toBeNull();
      const locked = screen.getByRole('button', { name: 'Dodaj miejscowość, funkcja PRO' });
      expect(locked).toHaveStyle({
        minHeight: components.input.height,
        borderRadius: components.input.radius,
        borderWidth: components.input.borderWidth,
        borderColor: colors.light.border,
        backgroundColor: colors.light.surface,
      });
    });

    it('pressing it opens the paywall and never searches', async () => {
      const { onUpgrade } = await setupTowns({ isPro: false, tripDays: 10 });
      await fireEvent.press(screen.getByRole('button', { name: 'Dodaj miejscowość, funkcja PRO' }));
      expect(onUpgrade).toHaveBeenCalledTimes(1);
      await settle();
      expect(searchMock).not.toHaveBeenCalled();
    });

    it('the cities field stays free', async () => {
      await setupTowns({ isPro: false, tripDays: 10 });
      expect(screen.getByLabelText('Dodaj miasto')).toBeOnTheScreen();
    });

    it('submits without town ids', async () => {
      const { onSubmit } = await setupTowns({ isPro: false, tripDays: 10 });
      await press('Ułóż plan');
      expect(onSubmit.mock.calls[0]![0].townPlaceIds).toEqual([]);
    });

    it('with no isPro prop it is locked, so the form without the new props still works', async () => {
      await render(<PlanWizard tripId={TRIP_ID} destination={destination} onSubmit={jest.fn()} onCancel={jest.fn()} />);
      expect(screen.getByRole('button', { name: 'Dodaj miejscowość, funkcja PRO' })).toBeOnTheScreen();
    });

    it('PRO arriving while the form is open swaps in the real field and keeps everything chosen', async () => {
      const { rerender } = await setupTowns({ isPro: false, tripDays: 10 });
      await addCity('madrid', /Madrid · MAD/);
      await fireEvent.press(screen.getByRole('checkbox', { name: 'Dużo jedzenia' }));
      await rerender(form({ isPro: true, tripDays: 10 }));
      expect(screen.getByLabelText(TOWN_FIELD)).toBeOnTheScreen();
      expect(screen.queryByTestId('pro-badge', { includeHiddenElements: true })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Dodaj miejscowość, funkcja PRO' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Usuń miasto, Madrid' })).toBeOnTheScreen();
      expect(screen.getByRole('checkbox', { name: 'Dużo jedzenia' })).toBeChecked();
    });
  });
});

// ui-critic fix C: with a large font the title wraps and the PRO badge stays visible.
describe('PlanWizard towns title row', () => {
  let client: QueryClient;
  beforeEach(() => {
    jest.useFakeTimers();
    client = new QueryClient();
  });
  afterEach(async () => {
    // Unmount and flush while timers are fake: the query's 5-minute gc timer would keep jest alive.
    await cleanup();
    client.clear();
    await act(async () => void (await jest.advanceTimersByTimeAsync(0)));
    jest.useRealTimers();
  });

  it.each([[false], [true]])('lets the title shrink and wrap next to the badge (isPro %s)', async (isPro) => {
    await render(<PlanWizard tripId={TRIP_ID} destination={destination} onSubmit={jest.fn()} onCancel={jest.fn()} isPro={isPro} tripDays={10} />, {
      wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
    const title = screen.getByRole('header', { name: /Konkretne miejscowości/ });
    expect(StyleSheet.flatten(title.props.style)).toMatchObject({ ...tokens.typography.scale.h3, flexShrink: 1, textAlign: 'left' });
    // Centred, like the form's own header row (back button and title).
    expect(StyleSheet.flatten(screen.getByTestId('plan-wizard-towns-title-row').props.style)).toMatchObject({
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.spacing[2],
    });
  });
});

// ui-critic fix D: the form moves for the keyboard like the other forms (WizardScreen, DiscoverScreen).
describe('PlanWizard and the keyboard', () => {
  const OFFSET = 80;
  let listeners: Record<string, ((event: KeyboardEvent) => void)[]> = {};
  const emit = (name: string, screenY: number) => {
    const event = { endCoordinates: { screenX: 0, screenY, width: 390, height: 300 } } as KeyboardEvent;
    for (const listener of listeners[name] ?? []) listener(event);
  };
  const view = (top: number, height: number) =>
    ({ measureInWindow: (callback: MeasureInWindowOnSuccessCallback) => callback(0, top, 390, height) }) as unknown as HostInstance;
  // The form's scroll view starts at window y 100 and is 500 tall, so its visible part ends at y 600.
  const focusFieldAt = (top: number, height = 52) => {
    jest.mocked(ScrollView.prototype.getNativeScrollRef).mockReturnValue(view(100, 500));
    jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue(view(top, height));
  };
  const scrollTo = () => jest.mocked(ScrollView.prototype.scrollTo);
  const frame = () => screen.getByTestId('plan-wizard-frame');

  async function open() {
    await render(<PlanWizard tripId={TRIP_ID} destination={destination} onSubmit={jest.fn()} onCancel={jest.fn()} keyboardOffset={OFFSET} />);
    await fireEvent(frame(), 'layout', { persist: () => {}, nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } } });
  }

  beforeEach(() => {
    listeners = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
      const keyboardListener = listener as (event: KeyboardEvent) => void;
      (listeners[name] ??= []).push(keyboardListener);
      return {
        remove: () => {
          listeners[name] = (listeners[name] ?? []).filter((l) => l !== keyboardListener);
        },
      } as EmitterSubscription;
    });
    scrollTo().mockClear();
    jest.mocked(ScrollView.prototype.getNativeScrollRef).mockReset();
  });

  it('keeps the header and the scroll inside a frame that pads for the keyboard, measured from the top of the window', async () => {
    await open();
    expect(within(frame()).getByTestId('plan-wizard-header')).toBeOnTheScreen();
    expect(within(frame()).getByTestId('plan-wizard')).toBeOnTheScreen();
    expect(StyleSheet.flatten(frame().props.style).paddingBottom ?? 0).toBe(0);
    // A 300 tall keyboard whose top is at 480: the frame's own top is OFFSET below the window top, so it covers 700 - (480 - OFFSET).
    await act(async () => emit('keyboardWillShow', 480));
    expect(StyleSheet.flatten(frame().props.style).paddingBottom).toBe(700 - (480 - OFFSET));
    await act(async () => emit('keyboardWillHide', 780));
    expect(StyleSheet.flatten(frame().props.style).paddingBottom ?? 0).toBe(0);
  });

  it('does not adjust the scroll view by itself and keeps taps working while the keyboard is open', async () => {
    await open();
    const scroll = screen.getByTestId('plan-wizard');
    expect(scroll.props.automaticallyAdjustKeyboardInsets).toBeFalsy();
    expect(scroll.props.keyboardDismissMode).toBeUndefined();
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
  });

  it('scrolls a focused field the keyboard hides, leaving room for three suggestion rows under it', async () => {
    await open();
    focusFieldAt(450); // bottom 502; plus 3 rows of 56 = 670, which is 70 below the visible part that ends at 600
    expect(components.listRow.minHeight * 3).toBe(168);
    await act(async () => emit('keyboardDidShow', 480));
    expect(scrollTo()).toHaveBeenCalledTimes(1);
    expect(scrollTo()).toHaveBeenLastCalledWith({ y: 450 + 52 + components.listRow.minHeight * 3 - 600, animated: true });
  });

  it('does not scroll a field that is visible with its three rows', async () => {
    await open();
    focusFieldAt(300); // bottom 352 + 168 = 520, above 600
    await act(async () => emit('keyboardDidShow', 480));
    expect(scrollTo()).not.toHaveBeenCalled();
  });

  it('works without a keyboard offset (default 0) and without a safe-area provider', async () => {
    await render(<PlanWizard tripId={TRIP_ID} destination={destination} onSubmit={jest.fn()} onCancel={jest.fn()} />);
    expect(frame()).toBeOnTheScreen();
  });
});

// plan-towns P9: "Zmień ustawienia" reopens the form with what was chosen. The choices go out through `onChoices`, not as a second
// `onSubmit` argument, so the many `toHaveBeenCalledWith(request)` assertions on onSubmit stay valid.
describe('PlanWizard remembers the form (P9)', () => {
  const ZAKOPANE: TownSuggestion = { placeId: 'g-zakopane', name: 'Zakopane', region: 'województwo małopolskie' };
  const NOWY_TARG: TownSuggestion = { placeId: 'g-nowy-targ', name: 'Nowy Targ', region: null };
  const KOSCIELISKO: TownSuggestion = { placeId: 'g-koscielisko', name: 'Kościelisko', region: null };
  const MADRID = findAirport('MAD')!;
  const CHOICES: PlanWizardChoices = {
    scope: 'nearby',
    radiusKm: 200,
    cities: [MADRID],
    towns: [ZAKOPANE, NOWY_TARG],
    preferences: ['more_food'],
  };
  const searchMock = jest.mocked(searchAppTowns);
  const advance = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
  let client: QueryClient;
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

  beforeEach(() => {
    jest.useFakeTimers();
    client = new QueryClient();
    setNetwork({ isConnected: true, isInternetReachable: true });
    searchMock.mockReset();
    searchMock.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve([KOSCIELISKO]), 1000)));
  });
  afterEach(async () => {
    await cleanup();
    client.clear();
    await act(async () => void (await jest.advanceTimersByTimeAsync(0)));
    jest.useRealTimers();
  });

  async function open(props: { initial?: PlanWizardChoices; tripDays?: number; isPro?: boolean } = {}) {
    const onSubmit = jest.fn();
    const onChoices = jest.fn();
    const view = await render(
      <PlanWizard
        tripId={TRIP_ID}
        destination={destination}
        onSubmit={onSubmit}
        onCancel={jest.fn()}
        onChoices={onChoices}
        isPro
        tripDays={10}
        {...props}
      />,
      { wrapper },
    );
    return { onSubmit, onChoices, ...view };
  }

  describe('onChoices', () => {
    it('gets everything the form holds, with the town names, just before onSubmit, which still gets only the request', async () => {
      const { onSubmit, onChoices } = await open({ initial: CHOICES });
      await press('Ułóż plan');
      expect(onChoices).toHaveBeenCalledTimes(1);
      expect(onChoices).toHaveBeenCalledWith(CHOICES);
      expect(onChoices.mock.invocationCallOrder[0]).toBeLessThan(onSubmit.mock.invocationCallOrder[0]!);
      expect(onSubmit.mock.calls[0]).toHaveLength(1);
      const request = onSubmit.mock.calls[0]![0];
      expect(request).toMatchObject({
        scope: { kind: 'nearby', radiusKm: 200 },
        extraCities: ['MAD'],
        townPlaceIds: ['g-zakopane', 'g-nowy-targ'],
        preferences: ['more_food'],
      });
      expect(JSON.stringify(request)).not.toMatch(/Zakopane|Nowy Targ|województwo/);
    });

    it('reports the defaults of an untouched form', async () => {
      const { onChoices } = await open();
      await press('Ułóż plan');
      expect(onChoices).toHaveBeenCalledWith({ scope: 'city_only', radiusKm: 100, cities: [], towns: [], preferences: [] });
    });

    it('is not called when the form is only cancelled', async () => {
      const { onChoices } = await open({ initial: CHOICES });
      await press('Anuluj');
      expect(onChoices).not.toHaveBeenCalled();
    });

    it('is optional', async () => {
      const onSubmit = jest.fn();
      await render(<PlanWizard tripId={TRIP_ID} destination={destination} onSubmit={onSubmit} onCancel={jest.fn()} />);
      await press('Ułóż plan');
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
  });

  describe('initial', () => {
    it('starts the form with the scope, radius, cities, towns and preferences it was given', async () => {
      await open({ initial: CHOICES });
      expect(screen.getByRole('radio', { name: 'Też inne miasta', checked: true })).toBeOnTheScreen();
      expect(screen.getByRole('radio', { name: '200 km', checked: true })).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: 'Usuń miasto, Madrid' })).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: 'Usuń miejscowość, Zakopane' })).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: 'Usuń miejscowość, Nowy Targ' })).toBeOnTheScreen();
      expect(within(screen.getByTestId('plan-wizard-towns-chips')).getByText('Zakopane')).toBeOnTheScreen();
      expect(screen.getByRole('checkbox', { name: 'Dużo jedzenia' })).toBeChecked();
      expect(screen.getByLabelText('Dodaj miejscowość')).toBeOnTheScreen(); // 2 of 3 chosen
    });

    it('keeps the radius of a city-only choice for when the user switches to nearby', async () => {
      await open({ initial: { ...CHOICES, scope: 'city_only' } });
      expect(screen.getByRole('radio', { name: `Tylko ${destination.city}`, checked: true })).toBeOnTheScreen();
      await nearby();
      expect(screen.getByRole('radio', { name: '200 km', checked: true })).toBeOnTheScreen();
    });

    it('without it the form starts as before', async () => {
      await open();
      expect(screen.getByRole('radio', { name: `Tylko ${destination.city}`, checked: true })).toBeOnTheScreen();
      expect(screen.queryAllByRole('button', { name: /^Usuń/ })).toHaveLength(0);
      expect(screen.getByRole('checkbox', { name: 'Dużo jedzenia' })).not.toBeChecked();
    });

    it('is only the starting state: a new value later changes nothing', async () => {
      const { rerender } = await open({ initial: CHOICES });
      await rerender(
        <PlanWizard
          tripId={TRIP_ID}
          destination={destination}
          onSubmit={jest.fn()}
          onCancel={jest.fn()}
          isPro
          tripDays={10}
          initial={{ scope: 'city_only', radiusKm: 50, cities: [], towns: [], preferences: [] }}
        />,
      );
      expect(screen.getByRole('button', { name: 'Usuń miejscowość, Zakopane' })).toBeOnTheScreen();
      expect(screen.getByRole('radio', { name: '200 km', checked: true })).toBeOnTheScreen();
    });

    it('stays editable: removing the bad town and submitting sends the rest', async () => {
      const { onSubmit, onChoices } = await open({ initial: CHOICES });
      await press('Usuń miejscowość, Zakopane');
      await press('Usuń miasto, Madrid');
      await press('Ułóż plan');
      expect(onSubmit.mock.calls[0]![0]).toMatchObject({ townPlaceIds: ['g-nowy-targ'], extraCities: [] });
      expect(onChoices).toHaveBeenCalledWith({ ...CHOICES, cities: [], towns: [NOWY_TARG] });
    });

    it('a town picked in the search is added after the initial ones', async () => {
      const { onSubmit } = await open({ initial: CHOICES });
      await fireEvent.changeText(screen.getByLabelText('Dodaj miejscowość'), 'kosc');
      await advance(TOWN_SEARCH_DELAY_MS);
      await advance(1100);
      await fireEvent.press(screen.getByRole('button', { name: 'Kościelisko' }));
      expect(screen.queryByLabelText('Dodaj miejscowość')).toBeNull(); // 3 of 3
      await press('Ułóż plan');
      expect(onSubmit.mock.calls[0]![0].townPlaceIds).toEqual(['g-zakopane', 'g-nowy-targ', 'g-koscielisko']);
    });

    it('keeps only the first towns that fit when the trip has fewer days now, and never submits more than the maximum', async () => {
      const { onSubmit, onChoices } = await open({ initial: { ...CHOICES, towns: [ZAKOPANE, NOWY_TARG, KOSCIELISKO] }, tripDays: 2 });
      expect(screen.getAllByRole('button', { name: /^Usuń miejscowość/ })).toHaveLength(2);
      expect(screen.queryByRole('button', { name: 'Usuń miejscowość, Kościelisko' })).toBeNull();
      expect(screen.queryByLabelText('Dodaj miejscowość')).toBeNull();
      expect(screen.getByText('Opcjonalnie, do 2. Każda dostanie co najmniej jeden dzień w planie.')).toBeOnTheScreen();
      await press('Ułóż plan');
      expect(onSubmit.mock.calls[0]![0].townPlaceIds).toEqual(['g-zakopane', 'g-nowy-targ']);
      expect(onChoices.mock.calls[0]![0].towns).toEqual([ZAKOPANE, NOWY_TARG]);
    });

    it('a one-day trip keeps one town', async () => {
      await open({ initial: CHOICES, tripDays: 1 });
      expect(screen.getAllByRole('button', { name: /^Usuń miejscowość/ })).toHaveLength(1);
      expect(screen.getByRole('button', { name: 'Usuń miejscowość, Zakopane' })).toBeOnTheScreen();
    });
  });
});
