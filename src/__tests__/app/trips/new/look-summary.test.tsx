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
const hidden = { includeHiddenElements: true };

// The Alpine look of the summary step (alpine-redesign step 15, mockup 2C NewTrip3.dc.html). Behavior is in summary.test.tsx.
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


beforeEach(async () => {
  mockScheme = 'light';
  mockWidth = 390;
  await i18n.changeLanguage('pl');
});

describe('Summary step look', () => {
  const section = (name: string) => within(screen.getByTestId(`summary-${name}`));

  it.each([
    ['light', lightTheme],
    ['dark', darkTheme],
  ] as const)(
    'uses Alpine typography, card surfaces, icons, avatars and tabular numbers in %s mode',
    async (scheme, theme) => {
      mockScheme = scheme;
      await open('summary');
      expect(screen.getByRole('header', { name: 'Sprawdź podróż' })).toHaveStyle({ ...scale.h2, color: theme.textPrimary });

      for (const id of ['summary-details', 'summary-trip', 'summary-travellers', 'summary-budget']) {
        expect(screen.getByTestId(id)).toHaveStyle({
          backgroundColor: theme.surface,
          borderRadius: tokens.components.card.radius,
          borderColor: theme.border,
        });
      }

      expect(section('details').getByRole('header', { name: 'Nazwa i zdjęcie' })).toHaveStyle({ ...scale.h4, color: theme.textPrimary });
      expect(section('trip').getAllByRole('header')[0]).toHaveStyle({ ...scale.h3, color: theme.textPrimary });
      expect(section('travellers').getByRole('header', { name: 'Podróżni · 3 osoby' })).toHaveStyle({ ...scale.h4, color: theme.textPrimary });
      expect(section('budget').getByRole('header', { name: 'Budżet' })).toHaveStyle({ ...scale.h4, color: theme.textPrimary });

      for (const name of ['trip', 'travellers', 'budget'] as const) {
        const icon = section(name).getByTestId('section-icon', hidden);
        expect(icon.props.width).toBe(tokens.iconography.size.sm);
        expect(icon.props.strokeWidth).toBe(tokens.iconography.strokeWidth);
        expect(icon.props.stroke).toBe(theme.icon);
      }

      expect(section('trip').getByText('WAW → BKK · w obie strony')).toHaveStyle({ ...scale.bodyMedium, color: theme.textPrimary });
      expect(section('trip').getByText(/dni$|dzień$|dnia$/)).toHaveStyle({
        ...scale.body,
        color: theme.textSecondary,
        fontVariant: ['tabular-nums'],
      });
      expect(section('trip').getByText('Lot tam')).toHaveStyle({ ...scale.label, color: theme.textSecondary, marginTop: tokens.spacing[2] });
      expect(section('trip').getByText('Powrót')).toHaveStyle({ ...scale.label, color: theme.textSecondary });
      expect(section('trip').getByText(/^WAW \d/)).toHaveStyle({
        ...scale.body,
        color: theme.textPrimary,
        fontVariant: ['tabular-nums'],
      });

      expect(section('travellers').getByText('Ty')).toHaveStyle({ ...scale.bodyMedium, color: theme.textPrimary });
      expect(section('travellers').getByRole('image', { name: 'Ty' })).toHaveStyle({
        width: tokens.components.avatar.md,
        height: tokens.components.avatar.md,
        backgroundColor: theme.surfaceTertiary,
      });

      expect(section('budget').getByText('dziennie na osobę')).toHaveStyle({ ...scale.body, color: theme.textSecondary });
      expect(section('budget').getByText(/na podróż$/)).toHaveStyle({
        ...scale.body,
        color: theme.textSecondary,
        fontVariant: ['tabular-nums'],
      });
    },
  );

  it.each([
    ['light', lightTheme],
    ['dark', darkTheme],
  ] as const)('shows the budget amount in numericLarge in %s mode', async (scheme, theme) => {
    mockScheme = scheme;
    await open('summary');
    const amount = formatMoney({ amountMinor: 300000, currency: 'THB' }, 'pl');
    expect(section('budget').getByText(amount)).toHaveStyle({ ...scale.numericLarge, color: theme.textPrimary });
  });

  it('uses tabular-nums on individual per-person daily budget lines', async () => {
    await open('budget');
    await fireEvent.press(screen.getByRole('radio', { name: 'Osobno' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Dalej' }));
    await screen.findByTestId('summary-budget');
    expect(section('budget').getByText(/^Ty:/)).toHaveStyle({ fontVariant: ['tabular-nums'] });
    expect(section('budget').getByText(/^Kasia:/)).toHaveStyle({ fontVariant: ['tabular-nums'] });
  });

  it('gives every Change button at least a 48 dp touch target', async () => {
    await open('summary');
    for (const [name, label] of [
      ['trip', 'Zmień: Bangkok'],
      ['travellers', 'Zmień: Podróżni · 3 osoby'],
      ['budget', 'Zmień: Budżet'],
    ] as const) {
      expect(section(name).getByRole('button', { name: label })).toHaveStyle({ height: tokens.components.iconButton.size });
    }
  });
});
