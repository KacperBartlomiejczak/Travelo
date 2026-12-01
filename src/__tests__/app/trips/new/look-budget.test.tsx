import { useFonts } from 'expo-font';
import { useRouter } from 'expo-router';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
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
import { inDays } from '@/test/fixtures';
import { darkTheme, lightTheme } from '@/theme/sunline/theme';
import { tokens } from '@/theme/sunline/tokens';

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

describe('Budget step look', () => {
  it('has a headingLG heading, a bodyMD secondary hint, a labelMD currency label and bodyMD totals', async () => {
    await open('budget');
    expect(screen.getByRole('header', { name: 'Ile każdy może wydać dziennie?' })).toHaveStyle({ ...styles.headingLG, color: lightTheme.text.primary });
    expect(screen.getByText(/^Bez lotów/)).toHaveStyle({ ...styles.bodyMD, color: lightTheme.text.secondary });
    // The label above the segmented control (the control itself is a radiogroup with the same name).
    expect(screen.getByText('Waluta')).toHaveStyle({ ...styles.labelMD, color: lightTheme.text.primary });
    await fireEvent.changeText(screen.getByLabelText('Kwota dziennie na osobę'), '3000');
    expect(screen.getByText(/^Razem dla 3 osób/)).toHaveStyle({ ...styles.bodyMD, color: lightTheme.text.primary });
    expect(screen.getByText(/na osobę na podróż$/)).toHaveStyle({ ...styles.bodyMD, color: lightTheme.text.secondary });
  });

  it('draws the texts in the dark theme', async () => {
    mockScheme = 'dark';
    await open('budget');
    expect(screen.getByRole('header', { name: 'Ile każdy może wydać dziennie?' })).toHaveStyle({ color: darkTheme.text.primary });
    await fireEvent.changeText(screen.getByLabelText('Kwota dziennie na osobę'), '3000');
    expect(screen.getByText(/na osobę na podróż$/)).toHaveStyle({ color: darkTheme.text.secondary });
  });
});

