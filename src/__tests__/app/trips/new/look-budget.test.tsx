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
const { chip, iconCircle, card } = tokens.components;

// The Alpine look of the budget step (alpine-redesign step 14, mockup 2B NewTrip2.dc.html). Behavior is in budget.test.tsx.
// Split from look.test.tsx per step (alpine-redesign O6).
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

const themes = [
  ['light', lightTheme],
  ['dark', darkTheme],
] as const;

describe('Budget step look', () => {
  it.each(themes)('has an h2 heading, a body secondary hint, a label currency title and body totals in %s mode', async (scheme, theme) => {
    mockScheme = scheme;
    await open('budget');
    expect(screen.getByRole('header', { name: 'Ile każdy może wydać dziennie?' })).toHaveStyle({ ...scale.h2, color: theme.textPrimary });
    expect(screen.getByText(/^Bez lotów/)).toHaveStyle({ ...scale.body, color: theme.textSecondary });
    // The label above the currency chips (the chips themselves are a radiogroup with the same name).
    expect(screen.getByText('Waluta')).toHaveStyle({ ...scale.label, color: theme.textSecondary });
    await fireEvent.changeText(screen.getByLabelText('Kwota dziennie na osobę'), '3000');
    // D38: the big total in the summary card replaces the "Razem dla N osób" line.
    expect(screen.queryByText(/^Razem dla/)).toBeNull();
    expect(screen.getByText('na podróż')).toHaveStyle({ ...scale.body, color: theme.textSecondary });
    expect(screen.queryByText(/na osobę na podróż/)).toBeNull(); // D39
  });

  it.each(themes)('offers the currencies as a radiogroup of 36 dp pill chips with a 48 dp hit area in %s mode (D35)', async (scheme, theme) => {
    mockScheme = scheme;
    await open('budget');
    // A plain View group is not an accessibility element, so RNTL getByRole skips it (same query as SegmentedControl.test).
    const group = screen.getAllByLabelText('Waluta').find((node) => node.props.accessibilityRole === 'radiogroup');
    if (!group) throw new Error('no Waluta radiogroup');
    const selected = within(group).getByRole('radio', { name: 'THB' });
    const other = within(group).getByRole('radio', { name: 'PLN' });
    expect(selected).toBeChecked();
    expect(selected).toHaveStyle({
      minHeight: chip.visualHeight,
      borderRadius: chip.radius,
      borderWidth: chip.borderWidth,
      backgroundColor: theme.primarySoft,
      borderColor: theme.primary,
    });
    expect(other).toHaveStyle({ backgroundColor: theme.surfaceSecondary, borderColor: 'transparent' });
    const slop = (chip.hitHeight - chip.visualHeight) / 2;
    expect(selected.props.hitSlop).toMatchObject({ top: slop, bottom: slop });
    expect(chip.visualHeight + 2 * slop).toBeGreaterThanOrEqual(tokens.layout.touchTarget);
    // The state is not shown by colour alone: the selected chip has a check mark.
    expect(within(selected).getByTestId('chip-check', { includeHiddenElements: true })).toBeTruthy();
    expect(within(other).queryByTestId('chip-check', { includeHiddenElements: true })).toBeNull();
    expect(within(selected).getByText('THB')).toHaveStyle({ ...scale.label, color: theme.primary });
    expect(within(other).getByText('PLN')).toHaveStyle({ ...scale.label, color: theme.textSecondary });
  });

  it.each(themes)('sums the trip up in a grouped card with a wallet icon circle in %s mode', async (scheme, theme) => {
    mockScheme = scheme;
    await open('budget');
    const summary = screen.getByTestId('budget-summary');
    expect(summary).toHaveStyle({ backgroundColor: theme.surfaceSecondary, borderRadius: card.radius, padding: card.padding });
    expect(within(summary).getByTestId('budget-summary-icon')).toHaveStyle({
      width: iconCircle.size,
      height: iconCircle.size,
      borderRadius: iconCircle.radius,
      backgroundColor: theme.primarySoft,
    });
    expect(within(summary).getByTestId('budget-summary-total')).toHaveStyle({ ...scale.numericLarge, color: theme.textPrimary });
    expect(within(summary).getByText('na podróż')).toHaveStyle({ ...scale.body, color: theme.textSecondary });
    expect(within(summary).getByTestId('budget-summary-breakdown')).toHaveStyle({
      ...scale.caption,
      color: theme.textSecondary,
      fontVariant: ['tabular-nums'],
    });
  });

  it('uses tabular-nums on individual per-person budget totals', async () => {
    await open('budget');
    await fireEvent.press(screen.getByRole('radio', { name: 'Osobno' }));
    const summary = within(screen.getByTestId('budget-summary'));
    expect(summary.getByText(/^Ty:/)).toHaveStyle({ fontVariant: ['tabular-nums'] });
    expect(summary.getByText(/^Kasia:/)).toHaveStyle({ fontVariant: ['tabular-nums'] });
  });

  it('draws the summary card and the texts in the dark theme', async () => {
    mockScheme = 'dark';
    await open('budget');
    expect(screen.getByRole('header', { name: 'Ile każdy może wydać dziennie?' })).toHaveStyle({ color: darkTheme.textPrimary });
    await fireEvent.changeText(screen.getByLabelText('Kwota dziennie na osobę'), '3000');
    expect(screen.getByText('na podróż')).toHaveStyle({ color: darkTheme.textSecondary });
  });
});
