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
import { createInMemoryProfileRepository } from '@/data/profile-repository';
import { emptyFriend, emptySegment, withCompanionCount } from '@/features/trip-create/draft';
import { useTripDraft } from '@/features/trip-create/TripDraftContext';
import i18n from '@/i18n';
import { inDays } from '@/test/fixtures';
import { repositoryWithProfile, setAppProfileRepository } from '@/test/fake-profile-repository';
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

describe('Friends step look', () => {
  it('has a headingLG heading, a bodyMD secondary hint, and cards with labelLG title and labelMD group label', async () => {
    await open('friends');
    expect(screen.getByRole('header', { name: 'Kto leci z Tobą?' })).toHaveStyle({ ...styles.headingLG, color: lightTheme.text.primary });
    expect(screen.getByText('Zaznacz, co lubią — plan dnia to uwzględni.')).toHaveStyle({ ...styles.bodyMD, color: lightTheme.text.secondary });

    const card = screen.getByTestId('friend-1');
    expect(card).toHaveStyle({
      backgroundColor: alpineLightTheme.surface,
      borderRadius: alpine.components.card.radius,
      borderColor: alpineLightTheme.border,
    });
    expect(within(card).getByText('Znajomy 1')).toHaveStyle({ ...styles.labelLG, color: lightTheme.text.primary });
    expect(within(card).getByText('Co lubi?')).toHaveStyle({ ...styles.labelMD, color: lightTheme.text.primary });
  });

  it('draws the hint in text.secondary and the card in the dark theme', async () => {
    mockScheme = 'dark';
    await open('friends');
    expect(screen.getByText('Zaznacz, co lubią — plan dnia to uwzględni.')).toHaveStyle({ color: darkTheme.text.secondary });
    expect(screen.getByTestId('friend-1')).toHaveStyle({ backgroundColor: alpineDarkTheme.surface });
  });

  it('shows the code check as a bodySM text.secondary line while the code is being checked', async () => {
    const base = await repositoryWithProfile(createInMemoryProfileRepository({}));
    setAppProfileRepository({ ...base, findByFriendCode: () => new Promise(() => {}) });
    await open('friends');
    await fireEvent.changeText(within(screen.getByTestId('friend-1')).getByLabelText(/Kod znajomego/), '5ZMRX8');
    const row = await within(screen.getByTestId('friend-1')).findByTestId('friend-code-checking');
    expect(within(row).getByText('Sprawdzam kod…', { includeHiddenElements: true })).toHaveStyle({ ...styles.bodySM, color: lightTheme.text.secondary });
  });
});

