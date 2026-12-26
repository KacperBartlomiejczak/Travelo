import { useFonts } from 'expo-font';
import { useRouter } from 'expo-router';
import { fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';

import TabsLayout from '@/app/(drawer)/(tabs)/_layout';
import HomeScreen from '@/app/(drawer)/(tabs)/index';
import DrawerLayout from '@/app/(drawer)/_layout';
import RootLayout from '@/app/_layout';
import BudgetStep from '@/app/trips/new/budget';
import FlightsStep from '@/app/trips/new/index';
import FriendsStep from '@/app/trips/new/friends';
import NewTripLayout from '@/app/trips/new/_layout';
import SummaryStep from '@/app/trips/new/summary';
import { emptyFriend, emptySegment, withCompanionCount } from '@/features/trip-create/draft';
import { useTripDraft } from '@/features/trip-create/TripDraftContext';
import i18n from '@/i18n';
import { inDays } from '@/test/fixtures';
import { darkTheme, lightTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: jest.fn() }));
jest.mocked(useFonts).mockReturnValue([true, null]);
// The ticket import hook builds the Supabase client, which needs env variables tests do not have.
jest.mock('@/data/supabase', () => ({ supabase: {} }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('crypto').randomUUID() }));

let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));
let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
}));

const { scale } = tokens.typography;

// The Alpine look of the wizard shell and step 1 (alpine-redesign step 12, mockup 2A NewTrip1.dc.html). Behavior is in the other tests.
type Step = 'friends' | 'budget' | 'summary';

// Stand-in for step 1: a complete flights draft with two friends and 3000 per person, then a jump to `step`.
function Seed() {
  const { setDraft } = useTripDraft();
  const router = useRouter();
  function go(step: Step) {
    setDraft((draft) => {
      const withFriends = withCompanionCount(draft, 2);
      return {
        ...withFriends,
        outbound: [{ ...emptySegment(), fromIata: 'WAW', departTz: 'Europe/Warsaw', toIata: 'BKK', arriveTz: 'Asia/Bangkok', departAt: inDays(29, '22:00'), arriveAt: inDays(30, '14:00') }],
        return: [{ ...emptySegment(), fromIata: 'BKK', departTz: 'Asia/Bangkok', toIata: 'WAW', arriveTz: 'Europe/Warsaw', departAt: inDays(42, '09:00'), arriveAt: inDays(42, '17:00') }],
        friends: [{ ...emptyFriend(), displayName: 'Kasia', interests: ['beaches'] }, { ...emptyFriend(), displayName: 'Ola', interests: ['museums'] }],
        budget: { mode: 'shared', amountText: '3000', friendAmountTexts: [], currency: '' },
      };
    });
    router.push(`/trips/new/${step}`);
  }
  return (
    <>
      {(['friends', 'budget', 'summary'] as const).map((step) => (
        <Pressable key={step} onPress={() => go(step)}>
          <Text>{`test: go to ${step}`}</Text>
        </Pressable>
      ))}
    </>
  );
}

async function open(step: 'flights' | Step) {
  const rendered = await renderRouter(
    {
      _layout: RootLayout,
      '(drawer)/_layout': DrawerLayout,
      '(drawer)/(tabs)/_layout': TabsLayout,
      '(drawer)/(tabs)/index': HomeScreen,
      'trips/new/_layout': NewTripLayout,
      'trips/new/index': FlightsStep,
      'trips/new/seed': Seed,
      'trips/new/friends': FriendsStep,
      'trips/new/budget': BudgetStep,
      'trips/new/summary': SummaryStep,
    },
    { initialUrl: step === 'flights' ? '/trips/new' : '/trips/new/seed' },
  );
  const { container } = await rendered;
  if (step !== 'flights') await fireEvent.press(await screen.findByText(`test: go to ${step}`));
  await screen.findByTestId('wizard-screen');
  return { container };
}

const flat = (element: { props: { style?: unknown } }): ViewStyle => StyleSheet.flatten(element.props.style as ViewStyle) ?? {};

beforeEach(async () => {
  mockScheme = 'light';
  mockWidth = 390;
  await i18n.changeLanguage('pl');
});

describe('Wizard frame', () => {
  it.each([
    ['light', lightTheme],
    ['dark', darkTheme],
  ] as const)('is the background colour in %s mode, with a 560 dp column, 8 dp below the header and 16 dp between blocks', async (scheme, theme) => {
    mockScheme = scheme;
    await open('flights');
    expect(screen.getByTestId('wizard-screen')).toHaveStyle({ flex: 1, backgroundColor: theme.background });
    expect(flat({ props: { style: screen.getByTestId('wizard-scroll').props.contentContainerStyle } })).toMatchObject({
      maxWidth: tokens.layout.maxContentWidth,
      paddingTop: tokens.spacing[2],
      gap: tokens.spacing[4],
    });
  });

  it.each([
    [359, tokens.layout.compactGutter],
    [360, tokens.layout.screenGutter],
  ])('uses the %i dp wide screen\'s gutter of %i dp for the content and the action', async (width, gutter) => {
    mockWidth = width;
    await open('flights');
    const content = flat({ props: { style: screen.getByTestId('wizard-scroll').props.contentContainerStyle } });
    expect(content.paddingHorizontal).toBe(gutter);
    expect(screen.getByTestId('wizard-action')).toHaveStyle({ paddingHorizontal: gutter, maxWidth: tokens.layout.maxContentWidth });
  });

  it('pins the action 12 dp below the content and 16 dp above the bottom edge', async () => {
    await open('flights');
    expect(screen.getByTestId('wizard-action')).toHaveStyle({ paddingTop: tokens.spacing[3], paddingBottom: tokens.spacing[4] });
  });

  it('names the steps under the track: Loty, Budżet, Podsumowanie when travelling alone', async () => {
    await open('flights');
    const bar = within(screen.getByRole('progressbar'));
    expect(screen.getByRole('progressbar').props.accessibilityLabel).toBe('Krok 1 z 3');
    for (const name of ['Loty', 'Budżet', 'Podsumowanie']) expect(bar.getByText(name, { includeHiddenElements: true })).toBeTruthy();
    expect(bar.queryByText('Znajomi', { includeHiddenElements: true })).toBeNull();
  });
});

describe('Wizard header', () => {
  it.each([
    ['light', lightTheme],
    ['dark', darkTheme],
  ] as const)('is the background colour with a textPrimary tint, a centred h4 title and no shadow line in %s mode', async (scheme, theme) => {
    mockScheme = scheme;
    const { container } = await open('flights');
    const header = container.queryAll((node) => node.type === 'RNSScreenStackHeaderConfig' && !node.props.hidden && node.props.title === 'Nowa podróż');
    expect(header.length).toBeGreaterThan(0);
    expect(header[0].props).toMatchObject({
      backgroundColor: theme.background,
      color: theme.textPrimary,
      hideShadow: true,
      titleFontFamily: scale.h4.fontFamily,
      titleFontSize: scale.h4.fontSize,
    });
  });

  it('closes the wizard with an X button labelled "Zamknij" on step 1', async () => {
    await open('flights');
    expect(screen.getByRole('button', { name: 'Zamknij' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Twoje podróże' })).toBeNull();
  });
});

describe('Flights step look', () => {
  it.each([
    ['light', lightTheme],
    ['dark', darkTheme],
  ] as const)('has an h2 heading and a body hint in textSecondary in %s mode', async (scheme, theme) => {
    mockScheme = scheme;
    await open('flights');
    expect(screen.getByRole('header', { name: 'Dodaj swoje loty' })).toHaveStyle({ ...scale.h2, color: theme.textPrimary });
    expect(screen.getByText('Ustalą daty podróży i pierwszy dzień planu.')).toHaveStyle({ ...scale.body, color: theme.textSecondary });
  });

  it('shows the ticket import as an active full-width surfaceSecondary row', async () => {
    await open('flights');
    const row = screen.getByRole('button', { name: 'Wczytaj bilet' });
    expect(row).toBeEnabled();
    expect(row).toHaveStyle({
      minHeight: tokens.layout.touchTarget,
      borderRadius: tokens.radii.sm,
      backgroundColor: lightTheme.surfaceSecondary,
      paddingHorizontal: tokens.components.input.horizontalPadding,
    });
    expect(within(row).getByText('Wczytaj bilet')).toHaveStyle({ ...scale.bodyMedium, color: lightTheme.textPrimary });
    expect(within(row).getByTestId('flights-import-chevron', { includeHiddenElements: true }).props.stroke).toBe(lightTheme.iconMuted);
    expect(screen.queryByText('Wkrótce')).toBeNull();
  });

  it('draws a single segment as plain fields without a card or a title, departure and arrival side by side', async () => {
    await open('flights');
    const segment = screen.getByTestId('Lot tam-Odcinek 1');
    expect(segment).not.toHaveStyle({ borderWidth: tokens.components.card.borderWidth });
    expect(within(segment).queryByText('Odcinek 1')).toBeNull();
    expect(screen.queryByRole('header', { name: 'Lot tam' })).toBeNull();
    expect(within(segment).getByTestId('segment-times')).toHaveStyle({ flexDirection: 'row', gap: tokens.layout.cardGap });
  });

  it('titles every segment once a layover is added, with a 48 dp title row', async () => {
    await open('flights');
    await fireEvent.press(screen.getByRole('button', { name: 'Dodaj przesiadkę' }));
    const title = within(screen.getByTestId('Lot tam-Odcinek 2')).getByText('Odcinek 2');
    expect(title).toHaveStyle({ ...scale.bodyMedium, color: lightTheme.textPrimary });
    expect(title.parent).toHaveStyle({ minHeight: tokens.layout.touchTarget });
    expect(within(screen.getByTestId('Lot tam-Odcinek 1')).getByText('Odcinek 1')).toBeTruthy();
  });
});
