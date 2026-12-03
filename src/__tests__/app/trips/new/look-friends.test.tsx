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
import { darkTheme, lightTheme } from '@/theme/theme';
import { interestColors, tokens } from '@/theme/tokens';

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

// The Alpine look of the friends step (alpine-redesign step 13, D3). Behavior is in friends.test.tsx.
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
  it('shows step 2 of 4 with all four step names under the route track (D3, D10)', async () => {
    await open('friends');
    const bar = screen.getByRole('progressbar');
    expect(bar.props.accessibilityLabel).toBe('Krok 2 z 4');
    for (const name of ['Loty', 'Znajomi', 'Budżet', 'Podsumowanie']) {
      expect(within(bar).getByText(name, { includeHiddenElements: true })).toBeTruthy();
    }
  });

  it.each([
    ['light', lightTheme],
    ['dark', darkTheme],
  ] as const)(
    'uses Alpine h2 heading, body hint, outlined cards, h4 title, label interests heading and D6 chips in %s mode',
    async (scheme, theme) => {
      mockScheme = scheme;
      await open('friends');
      expect(screen.getByTestId('wizard-screen')).toHaveStyle({ backgroundColor: theme.background });
      expect(screen.getByRole('header', { name: 'Kto leci z Tobą?' })).toHaveStyle({ ...scale.h2, color: theme.textPrimary });
      expect(screen.getByText('Zaznacz, co lubią — plan dnia to uwzględni.')).toHaveStyle({ ...scale.body, color: theme.textSecondary });

      const card = screen.getByTestId('friend-1');
      expect(card).toHaveStyle({
        backgroundColor: theme.surface,
        borderRadius: tokens.components.card.radius,
        borderColor: theme.border,
        borderWidth: tokens.components.card.borderWidth,
      });
      expect(within(card).getByText('Znajomy 1')).toHaveStyle({ ...scale.h4, color: theme.textPrimary });
      expect(within(card).getByText('Co lubi?')).toHaveStyle({ ...scale.label, color: theme.textSecondary });

      // D6: beaches belongs to the nature group -> Alpine nature interest palette.
      const beachChip = within(card).getByRole('checkbox', { name: 'Plaże' });
      expect(beachChip).toBeChecked();
      expect(beachChip).toHaveStyle({
        backgroundColor: interestColors.nature[scheme].background,
        borderColor: interestColors.nature[scheme].border,
      });
    },
  );

  it.each([
    ['light', lightTheme],
    ['dark', darkTheme],
  ] as const)('shows the code check as a caption textSecondary line with a textSecondary spinner in %s mode', async (scheme, theme) => {
    mockScheme = scheme;
    const base = await repositoryWithProfile(createInMemoryProfileRepository({}));
    setAppProfileRepository({ ...base, findByFriendCode: () => new Promise(() => {}) });
    await open('friends');
    await fireEvent.changeText(within(screen.getByTestId('friend-1')).getByLabelText(/Kod znajomego/), '5ZMRX8');
    const row = await within(screen.getByTestId('friend-1')).findByTestId('friend-code-checking');
    expect(within(row).getByText('Sprawdzam kod…', { includeHiddenElements: true })).toHaveStyle({
      ...scale.caption,
      color: theme.textSecondary,
    });
    const spinners = row.queryAll((node) => node.type === 'ActivityIndicator');
    expect(spinners).toHaveLength(1);
    expect(spinners[0].props.color).toBe(theme.textSecondary);
  });

  it('separates friend card field groups by layout.formFieldGap (16dp)', async () => {
    await open('friends');
    expect(within(screen.getByTestId('friend-1')).getByTestId('friend-card-fields')).toHaveStyle({ gap: tokens.layout.formFieldGap });
  });

  it('keeps friend card inputs and chips at >= 48 dp touch targets', async () => {
    await open('friends');
    const card = within(screen.getByTestId('friend-1'));
    expect(card.getByLabelText('Kod znajomego')).toHaveStyle({ minHeight: tokens.components.input.height });
    expect(card.getByLabelText('Imię')).toHaveStyle({ minHeight: tokens.components.input.height });
    expect(tokens.components.input.height).toBeGreaterThanOrEqual(tokens.layout.touchTarget);
    const chip = card.getByRole('checkbox', { name: 'Plaże' });
    const hitSlop = chip.props.hitSlop as { top: number; bottom: number };
    expect(tokens.components.chip.visualHeight + hitSlop.top + hitSlop.bottom).toBeGreaterThanOrEqual(tokens.layout.touchTarget);
  });
});

