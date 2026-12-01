import { useFonts } from 'expo-font';
import { useRouter } from 'expo-router';
import { fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { Pressable, Text } from 'react-native';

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
import { formatMoney } from '@/lib/money';
import { inDays } from '@/test/fixtures';
import { darkTheme, lightTheme } from '@/theme/sunline/theme';
import { tokens } from '@/theme/sunline/tokens';
import { darkTheme as alpineDarkTheme, lightTheme as alpineLightTheme } from '@/theme/theme';
import { tokens as alpine } from '@/theme/tokens';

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

const { styles } = tokens.typography;

// The new look of the wizard (sunline-redesign step 9): canvas, gutters, headings, cards, header. Behavior is in the other tests.
// Split from look.test.tsx per step (alpine-redesign O6); assertions unchanged.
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
        friends: [{ ...emptyFriend(), displayName: 'Kasia', interests: ['beaches'] }, { ...emptyFriend(), displayName: 'Ola' }],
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


beforeEach(async () => {
  mockScheme = 'light';
  mockWidth = 390;
  await i18n.changeLanguage('pl');
});

describe('Summary step look', () => {
  const section = (name: string) => within(screen.getByTestId(`summary-${name}`));

  it('has a headingLG heading and cards with a headingSM destination, labelLG titles, labelMD groups and bodyMD lines', async () => {
    await open('summary');
    expect(screen.getByRole('header', { name: 'Sprawdź podróż' })).toHaveStyle({ ...styles.headingLG, color: lightTheme.text.primary });

    for (const id of ['summary-details', 'summary-trip', 'summary-travellers', 'summary-budget']) {
      expect(screen.getByTestId(id)).toHaveStyle({
        backgroundColor: alpineLightTheme.surface,
        borderRadius: alpine.components.card.radius,
        borderColor: alpineLightTheme.border,
      });
    }
    expect(within(screen.getByTestId('summary-details')).getByRole('header', { name: 'Nazwa i zdjęcie' })).toHaveStyle({ ...styles.labelLG, color: lightTheme.text.primary });
    expect(section('trip').getAllByRole('header')[0]).toHaveStyle({ ...styles.headingSM, color: lightTheme.text.primary });
    expect(section('travellers').getByRole('header', { name: 'Podróżni · 3 osoby' })).toHaveStyle({ ...styles.labelLG, color: lightTheme.text.primary });
    expect(section('budget').getByRole('header', { name: 'Budżet' })).toHaveStyle({ ...styles.labelLG, color: lightTheme.text.primary });

    expect(section('trip').getByText('Lot tam')).toHaveStyle({ ...styles.labelMD, color: lightTheme.text.primary, marginTop: tokens.spacing[2] });
    expect(section('trip').getByText('Powrót')).toHaveStyle({ ...styles.labelMD, color: lightTheme.text.primary });
    expect(section('trip').getByText(/dni$|dzień$|dnia$/)).toHaveStyle({ ...styles.bodyMD, color: lightTheme.text.secondary });
    expect(section('trip').getByText(/^WAW /)).toHaveStyle({ ...styles.bodyMD, color: lightTheme.text.primary });
    expect(section('travellers').getByText('Ty')).toHaveStyle({ ...styles.bodyMD, color: lightTheme.text.primary });
    expect(section('budget').getByText('dziennie na osobę')).toHaveStyle({ ...styles.bodyMD, color: lightTheme.text.secondary });
  });

  it('shows the budget amount in moneyLG', async () => {
    await open('summary');
    const amount = formatMoney({ amountMinor: 300000, currency: 'THB' }, 'pl');
    expect(section('budget').getByText(amount)).toHaveStyle({ ...styles.moneyLG, color: lightTheme.text.primary });
  });

  it('draws the cards and texts in the dark theme', async () => {
    mockScheme = 'dark';
    await open('summary');
    expect(screen.getByTestId('summary-budget')).toHaveStyle({ backgroundColor: alpineDarkTheme.surface });
    expect(section('travellers').getByText('Ty')).toHaveStyle({ color: darkTheme.text.primary });
    expect(section('budget').getByText('dziennie na osobę')).toHaveStyle({ color: darkTheme.text.secondary });
  });
});
