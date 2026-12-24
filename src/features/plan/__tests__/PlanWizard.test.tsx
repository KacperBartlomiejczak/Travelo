import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler, StyleSheet } from 'react-native';

import { PlanWizard } from '@/features/plan/PlanWizard';
import i18n from '@/i18n';
import { findAirport } from '@/lib/airport-search';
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
