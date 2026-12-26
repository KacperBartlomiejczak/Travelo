import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Linking, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ReplanDaySheet } from '@/features/plan/ReplanDaySheet';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import i18n from '@/i18n';
import type { PlanSlot, PlaceDetails, PlanPersonRef, StoredPlanItem } from '@/schemas';
import { tokens } from '@/theme/tokens';

// The stock Reanimated mock keeps no builder state, so record what the component asks for.
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated/mock');
  class Keyframe {
    durationV?: number;
    delayV?: number;
    definitions: unknown;
    constructor(definitions: unknown) {
      this.definitions = definitions;
    }
    duration(ms: number) {
      this.durationV = ms;
      return this;
    }
    delay(ms: number) {
      this.delayV = ms;
      return this;
    }
  }
  const fade = { duration: (ms: number) => ({ durationV: ms }) };
  return { ...actual, Keyframe, FadeIn: fade, FadeOut: fade };
});
jest.mock('@/hooks/useReduceMotion');
const mockReduceMotion = jest.mocked(useReduceMotion);

const items: StoredPlanItem[] = [
  { placeId: 'a', slot: 'afternoon', reason: 'Indoor museum', forPeople: ['owner'] },
  { placeId: 'b', slot: 'evening', reason: 'Cozy bar', forPeople: ['owner'] },
];
const places: PlaceDetails[] = [
  { placeId: 'a', name: 'Museu Picasso', address: null, googleMapsUri: 'https://maps.google.com/?cid=1', websiteUri: null, location: null },
  { placeId: 'b', name: 'Bar Pinotxo', address: null, googleMapsUri: 'https://maps.google.com/?cid=2', websiteUri: null, location: null },
];
const resolvePeople = (_: readonly PlanPersonRef[]) => [{ key: 'owner', name: 'Kasia' }];

type Overrides = Partial<Parameters<typeof ReplanDaySheet>[0]>;
const setup = async (o: Overrides = {}) => {
  const props = {
    visible: true,
    onClose: jest.fn(),
    slots: ['afternoon', 'evening'] as PlanSlot[],
    status: 'form' as const,
    isOffline: false,
    errorCode: null,
    resolvePeople,
    onPropose: jest.fn(),
    onApply: jest.fn(),
    onUpgrade: jest.fn(),
    ...o,
  };
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ReplanDaySheet {...props}  />
    </SafeAreaProvider>,
  );
  return props;
};
const submit = () => screen.getByRole('button', { name: 'Pokaż propozycję' });
const chip = (name: string) => screen.getByRole('checkbox', { name });

beforeEach(async () => {
  await i18n.changeLanguage('pl');
  mockReduceMotion.mockReturnValue(false);
});

describe('ReplanDaySheet', () => {
  it('tells the user when opening a previewed place fails and keeps the preview', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no maps'));
    await setup({ status: 'preview', items, places });
    await fireEvent.press(screen.getAllByRole('button', { name: /Otwórz w Mapach Google/ })[0]);
    expect(await screen.findByText('Nie udało się otworzyć linku. Spróbuj ponownie.')).toBeOnTheScreen();
    expect(screen.getByText('Museu Picasso')).toBeOnTheScreen();
  });

  it('shows the title and the slots that will change', async () => {
    await setup();
    expect(screen.getByRole('header', { name: 'Przebuduj resztę dnia' })).toBeOnTheScreen();
    expect(screen.getByText('Zmienimy: popołudnie i wieczór')).toBeOnTheScreen();
  });

  it.each([
    ['pl', ['evening'], 'Zmienimy: wieczór'],
    ['pl', ['morning', 'afternoon', 'evening'], 'Zmienimy: rano, popołudnie i wieczór'],
    ['en', ['evening'], 'We’ll change: evening'],
    ['en', ['afternoon', 'evening'], 'We’ll change: afternoon and evening'],
    ['en', ['morning', 'afternoon', 'evening'], 'We’ll change: morning, afternoon and evening'],
  ] as const)('lists the slots naturally (%s, %j)', async (lng, slots, copy) => {
    await i18n.changeLanguage(lng);
    await setup({ slots: [...slots] });
    expect(screen.getByText(copy)).toBeOnTheScreen();
  });

  it('keeps submit disabled until a reason is picked, then proposes it', async () => {
    const p = await setup();
    expect(submit()).toBeDisabled();
    await fireEvent.press(chip('Deszcz / zła pogoda'));
    expect(chip('Deszcz / zła pogoda')).toBeChecked();
    await fireEvent.press(chip('Grupa zmęczona'));
    await fireEvent.press(submit());
    expect(p.onPropose).toHaveBeenCalledWith({ reasons: ['rain', 'tired'] });
  });

  it('reveals the other field on "Inne" and requires a non-blank text', async () => {
    const p = await setup();
    expect(screen.queryByPlaceholderText('Opisz krótko, co się stało')).toBeNull();
    await fireEvent.press(chip('Inne'));
    const field = screen.getByPlaceholderText('Opisz krótko, co się stało');
    expect(field.props.maxLength).toBe(120);
    expect(submit()).toBeDisabled();
    await fireEvent.changeText(field, '   ');
    expect(submit()).toBeDisabled();
    await fireEvent.changeText(field, ' Muzeum w remoncie ');
    await fireEvent.press(submit());
    expect(p.onPropose).toHaveBeenCalledWith({ reasons: ['other'], otherText: 'Muzeum w remoncie' });
  });

  it('drops the other text once "Inne" is unchecked', async () => {
    const p = await setup();
    await fireEvent.press(chip('Inne'));
    await fireEvent.changeText(screen.getByPlaceholderText('Opisz krótko, co się stało'), 'x');
    await fireEvent.press(chip('Inne'));
    await fireEvent.press(chip('Za gorąco'));
    await fireEvent.press(submit());
    expect(p.onPropose).toHaveBeenCalledWith({ reasons: ['heat'] });
  });

  it('disables submit offline and says why', async () => {
    await setup({ isOffline: true });
    await fireEvent.press(chip('Za gorąco'));
    expect(submit()).toBeDisabled();
    expect(screen.getByText('Potrzebujesz internetu, aby przebudować dzień.')).toBeOnTheScreen();
  });

  it('locks the chips while loading', async () => {
    await setup({ status: 'loading' });
    expect(chip('Za gorąco')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Myślę…' })).toBeOnTheScreen();
  });

  it('previews the new items under slot labels; accept applies, keep only closes', async () => {
    const p = await setup({ status: 'preview', items, places });
    expect(screen.getByText('Nowa reszta dnia')).toBeOnTheScreen();
    expect(screen.getByText('Museu Picasso')).toBeOnTheScreen();
    expect(screen.getByText('Bar Pinotxo')).toBeOnTheScreen();
    expect(screen.getByText('Popołudnie')).toBeOnTheScreen();
    expect(screen.queryByRole('checkbox', { name: 'Za gorąco' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Zostaw stary' }));
    expect(p.onClose).toHaveBeenCalled();
    expect(p.onApply).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Zamień' }));
    expect(p.onApply).toHaveBeenCalled();
  });

  it.each([
    ['quota', 'Wykorzystano 5 przebudów na dziś. Spróbuj jutro.'],
    ['no_places', 'Nie znaleźliśmy innych miejsc w okolicy.'],
  ] as const)('shows the %s error without a retry', async (errorCode, copy) => {
    await setup({ errorCode });
    expect(screen.getByText(copy)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).toBeNull();
  });

  it('shows the generic error and retries with the same values', async () => {
    const p = await setup({ errorCode: 'generic' });
    expect(screen.getByText('Nie udało się przygotować propozycji.')).toBeOnTheScreen();
    await fireEvent.press(chip('Za gorąco'));
    await fireEvent.press(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    expect(p.onPropose).toHaveBeenCalledWith({ reasons: ['heat'] });
  });

  it('shows a busy Zamień and a disabled Zostaw stary while applying', async () => {
    await setup({ status: 'applying', items, places });
    expect(screen.getByRole('button', { name: 'Zostaw stary' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Zamień' })).toBeBusy();
  });

  it('shows an apply failure and lets Zamień retry', async () => {
    const p = await setup({ status: 'preview', items, places, applyError: true });
    expect(screen.getByText('Nie udało się zamienić planu. Spróbuj ponownie.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Zamień' }));
    expect(p.onApply).toHaveBeenCalled();
  });

  it('disables Zamień offline in the preview and says why', async () => {
    await setup({ status: 'preview', items, places, isOffline: true });
    expect(screen.getByRole('button', { name: 'Zamień' })).toBeDisabled();
    expect(screen.getByText('Potrzebujesz internetu, aby przebudować dzień.')).toBeOnTheScreen();
  });

  it('sends pro_required to the paywall', async () => {
    const p = await setup({ errorCode: 'pro_required' });
    await fireEvent.press(screen.getByRole('button', { name: 'Zobacz PRO' }));
    expect(p.onUpgrade).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).toBeNull();
  });

  describe('motion', () => {
    it('slides the other field and the preview in with translateY 8 and staggers the items', async () => {
      await setup();
      await fireEvent.press(chip('Inne'));
      const other = screen.getByTestId('replan-other').props.entering;
      expect(other.durationV).toBe(tokens.motion.duration.fast);
      expect(other.definitions[0]).toEqual(expect.objectContaining({ opacity: 0, transform: [{ translateY: 8 }] }));
      await setup({ status: 'preview', items, places });
      const preview = screen.getByTestId('replan-preview').props.entering;
      expect(preview.durationV).toBe(tokens.motion.duration.standard);
      expect(screen.getByTestId('replan-item-1').props.entering.delayV).toBeGreaterThan(0);
    });

    it('only fades under reduced motion, no translation or stagger', async () => {
      mockReduceMotion.mockReturnValue(true);
      await setup();
      await fireEvent.press(chip('Inne'));
      const other = screen.getByTestId('replan-other').props.entering;
      expect(other.definitions).toBeUndefined();
      expect(other.durationV).toBeLessThanOrEqual(tokens.motion.reducedMaxDuration);
      await setup({ status: 'preview', items, places });
      expect(screen.getByTestId('replan-preview').props.entering.definitions).toBeUndefined();
      expect(screen.getByTestId('replan-item-1').props.entering.delayV).toBeUndefined();
    });
  });

  it('speaks English', async () => {
    await i18n.changeLanguage('en');
    await setup();
    expect(screen.getByText('What changed?')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Show suggestion' })).toBeOnTheScreen();
  });
});

describe('ReplanDaySheet match line (plan-offline step 4c)', () => {
  it('shows the line in the proposal above the reason, only where the item has a match', async () => {
    await setup({ status: 'preview', items: [{ ...items[0], match: { group: 'culture', count: 2, total: 3 } }, items[1]], places });
    const texts = screen.getAllByText(/^(2 z 3 osób lubi kulturę|Indoor museum)$/).map((n) => n.props.children);
    expect(texts).toEqual(['2 z 3 osób lubi kulturę', 'Indoor museum']);
    expect(screen.getAllByText(/lubi|Lubisz/)).toHaveLength(1);
  });
});

describe('ReplanDaySheet avatar label (plan-offline step 4c)', () => {
  it('labels the avatars of each proposed card', async () => {
    await setup({ status: 'preview', items, places });
    expect(screen.getAllByText('Wybrane dla', { includeHiddenElements: true })).toHaveLength(2);
  });
});

// The PRO sheet (trip-pro step 5) is rendered by the host and handed in, so it sits inside this sheet's modal: iOS cannot show two sibling modals.
it('renders the PRO sheet it is given inside its own sheet', async () => {
  await setup({ errorCode: 'pro_required', proSheet: <Text testID="pro-sheet-stand-in">PRO sheet</Text> });
  expect(within(screen.getByTestId('bottom-sheet')).getByTestId('pro-sheet-stand-in', { includeHiddenElements: true })).toBeTruthy();
});

it('renders nothing extra without a PRO sheet', async () => {
  await setup({ errorCode: 'pro_required' });
  expect(screen.queryByTestId('pro-sheet-stand-in', { includeHiddenElements: true })).toBeNull();
});
