import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { AccessibilityInfo, AppState, type AppStateStatus, Share } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/i18n';
import { lightTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { ProfileScreen } from '../ProfileScreen';

// The profile is not there yet (still being read) and the trip list is whatever the test sets.
type TripsQuery = { data: unknown[] | undefined; isPending: boolean; isError: boolean };
let mockTrips: TripsQuery = { data: [], isPending: false, isError: false };
let mockOffline = false;
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
jest.mock('@/providers/BudgetSync', () => ({ useIsOffline: () => mockOffline }));
let mockPro = true;
jest.mock('@/providers/Purchases', () => ({ useIsPro: () => mockPro }));
let mockProfile: unknown;
let mockProfilePending = false;
let mockProfileError = false;
const mockRefetchProfile = jest.fn();
const mockSelect = jest.fn();
const mockNavigate = jest.fn();
let mockCurrentId: string | undefined;
jest.mock('@/hooks/useProfile', () => ({
  useMyProfile: () => ({
    data: mockProfile,
    isPending: mockProfilePending,
    isError: mockProfileError,
    refetch: mockRefetchProfile,
  }),
  useChangeAvatar: () => ({ mutateAsync: jest.fn(), isPending: false }),
}));
jest.mock('@/hooks/useTrips', () => ({
  useTripList: () => mockTrips,
  useSelectTrip: () => ({ mutate: mockSelect }),
  useCurrentTrip: () => ({ data: mockCurrentId ? { overview: { trip: { id: mockCurrentId } } } : undefined }),
}));
const mockPush = jest.fn();
const mockOpenDrawer = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: mockNavigate }),
  useNavigation: () => ({ openDrawer: mockOpenDrawer }),
  useIsFocused: () => true,
}));

const METRICS = { frame: { x: 0, y: 0, width: 375, height: 812 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

function renderScreen() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ProfileScreen />
    </SafeAreaProvider>,
  );
}

beforeEach(async () => {
  mockTrips = { data: [], isPending: false, isError: false };
  mockProfile = undefined;
  mockProfilePending = false;
  mockProfileError = false;
  mockRefetchProfile.mockReset();
  mockPro = true;
  mockOffline = false;
  mockCurrentId = undefined;
  mockSelect.mockReset();
  mockNavigate.mockReset();
  mockPush.mockReset();
  mockOpenDrawer.mockReset();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  await i18n.changeLanguage('pl');
});

describe('ProfileScreen without a profile', () => {
  it('renders the header and the stats and no profile row', async () => {
    await renderScreen();
    expect(screen.getByRole('header', { name: 'Profil' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ustawienia' })).toBeTruthy();
    expect(screen.queryByTestId('profile-row')).toBeNull();
    expect(screen.getByLabelText('0 Podróże')).toBeTruthy();
  });
});

describe('ProfileScreen — the trip list failed (A2)', () => {
  it('shows a dash for every stat when there is no list at all, read as "no data" — no retry, no blame', async () => {
    mockTrips = { data: undefined, isPending: false, isError: true };
    await renderScreen();
    expect(screen.getAllByText('–')).toHaveLength(5);
    expect(screen.getByLabelText('brak danych Podróże')).toBeTruthy();
    expect(screen.queryAllByTestId('stat-skeleton', { includeHiddenElements: true })).toHaveLength(0);
    expect(screen.queryByText('Spróbuj ponownie')).toBeNull();
  });

  it('keeps the numbers it already has when a later read fails', async () => {
    mockTrips = {
      data: [
        {
          id: '00000000-0000-4000-8000-0000000000b1',
          name: 'Past',
          coverImageUri: 'preset:auckland',
          destination: 'JFK',
          flights: [{ fromIata: 'WAW', toIata: 'JFK' }],
          startDate: '2024-05-01',
          endDate: '2024-05-05',
        },
      ],
      isPending: false,
      isError: true,
    };
    await renderScreen();
    expect(screen.getByLabelText('1 Podróże')).toBeTruthy();
    expect(screen.getByLabelText('5 Dni w podróży')).toBeTruthy();
    expect(screen.queryByText('–')).toBeNull();
  });
});

const PAST = (id: string, name: string) => ({
  id,
  name,
  coverImageUri: 'preset:auckland',
  destination: 'JFK',
  flights: [],
  startDate: '2024-05-01',
  endDate: '2024-05-05',
});
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';

describe('ProfileScreen — badge and friend code', () => {
  it('shows the PRO badge next to the nick and the friend code card when the profile is there', async () => {
    mockProfile = { profile: { username: 'kacper', avatarId: null, friendCode: 'ABC234' } };
    await renderScreen();
    expect(screen.getByLabelText('Konto PRO')).toBeTruthy();
    expect(screen.getByText('ABC234')).toBeTruthy();
  });

  it('keeps a long nick wrapping while the PRO badge stays fully visible', async () => {
    mockProfile = { profile: { username: 'kacperbartlomiejczak', avatarId: null, friendCode: 'ABC234' } };
    await renderScreen();
    expect(screen.getByTestId('profile-name-row')).toHaveStyle({ flex: 1 });
    expect(screen.getByTestId('pro-badge')).toHaveStyle({ flexShrink: 0 });
  });

  it('hides the PRO badge when the account is not PRO but still shows the friend code', async () => {
    mockPro = false;
    mockProfile = { profile: { username: 'kacper', avatarId: null, friendCode: 'ABC234' } };
    await renderScreen();
    expect(screen.queryByTestId('pro-badge')).toBeNull();
    expect(screen.getByText('ABC234')).toBeTruthy();
  });

  it('shows neither before the profile is there', async () => {
    await renderScreen();
    expect(screen.queryByLabelText('Konto PRO')).toBeNull();
    expect(screen.queryByText('Kod znajomego')).toBeNull();
  });
});

describe('ProfileScreen — past trips', () => {
  const trips = () => [PAST(A, 'Alpha'), PAST(B, 'Beta'), { ...PAST('00000000-0000-4000-8000-0000000000c3', 'Future'), startDate: '2999-01-01', endDate: '2999-01-05' }];

  it('shows a card for each past trip only', async () => {
    mockTrips = { data: trips(), isPending: false, isError: false };
    await renderScreen();
    expect(screen.getByTestId(`past-trip-card-${A}`)).toBeTruthy();
    expect(screen.getByTestId(`past-trip-card-${B}`)).toBeTruthy();
    expect(screen.queryByText('Future')).toBeNull();
  });

  it('selects the tapped trip once and goes home', async () => {
    mockTrips = { data: trips(), isPending: false, isError: false };
    await renderScreen();
    fireEvent.press(screen.getByTestId(`past-trip-card-${A}`));
    expect(mockSelect).toHaveBeenCalledTimes(1);
    expect(mockSelect).toHaveBeenCalledWith(A);
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('only goes home when the current trip is tapped', async () => {
    mockCurrentId = A;
    mockTrips = { data: trips(), isPending: false, isError: false };
    await renderScreen();
    fireEvent.press(screen.getByTestId(`past-trip-card-${A}`));
    expect(mockSelect).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('shows the loading state while the list loads', async () => {
    mockTrips = { data: undefined, isPending: true, isError: false };
    await renderScreen();
    expect(screen.getAllByTestId('past-trip-skeleton', { includeHiddenElements: true }).length).toBeGreaterThan(0);
  });

  it('shows the error message when there is no list', async () => {
    mockTrips = { data: undefined, isPending: false, isError: true };
    await renderScreen();
    expect(screen.queryByTestId(`past-trip-card-${A}`)).toBeNull();
    expect(screen.getByText(i18n.t('profile.pastError'))).toBeTruthy();
  });

  it('keeps the cards when a later read fails', async () => {
    mockTrips = { data: trips(), isPending: false, isError: true };
    await renderScreen();
    expect(screen.getByTestId(`past-trip-card-${A}`)).toBeTruthy();
  });
});

describe('ProfileScreen — past trips, the rules', () => {
  const C = '00000000-0000-4000-8000-0000000000c3';
  const D = '00000000-0000-4000-8000-0000000000d4';
  const list = () => [
    PAST(A, 'Older'),
    { ...PAST(B, 'Newer'), startDate: '2024-09-01', endDate: '2024-09-05' },
    { ...PAST(C, 'Ongoing'), startDate: '2000-01-01', endDate: '2999-01-01' },
    // D10: linked-member trip (another organizer, more travellers); TripListItem has no owner field, so it is a card like any other.
    { ...PAST(D, 'Linked member'), travellerCount: 4, startDate: '2023-01-01', endDate: '2023-01-05' },
  ];

  it('does not make a card of an ongoing trip, orders newest finished first and includes the linked-member trip', async () => {
    mockTrips = { data: list(), isPending: false, isError: false };
    await renderScreen();
    expect(screen.queryByTestId(`past-trip-card-${C}`)).toBeNull();
    const ids = (await screen.findAllByTestId(/^past-trip-card-/, { includeHiddenElements: true })).map((node) => node.props.testID);
    expect(ids).toEqual([`past-trip-card-${B}`, `past-trip-card-${A}`, `past-trip-card-${D}`]);
  });

  it('has as many cards as the "Podróże" stat, and the stats card still shows its values (D6)', async () => {
    mockTrips = { data: list(), isPending: false, isError: false };
    await renderScreen();
    expect(await screen.findAllByTestId(/^past-trip-card-/, { includeHiddenElements: true })).toHaveLength(3);
    expect(screen.getByLabelText('3 Podróże')).toBeTruthy();
  });

  it('offline: cards and the offline banner show, the friend code is there and sharing still works', async () => {
    mockOffline = true;
    mockProfile = { profile: { username: 'kacper', avatarId: null, friendCode: 'ABC234' } };
    mockTrips = { data: list(), isPending: false, isError: true };
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await renderScreen();
    expect(await screen.findByTestId(`past-trip-card-${A}`, { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Jesteś offline. Zmiany zapiszą się po połączeniu.')).toBeTruthy();
    expect(screen.getByText('ABC234')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Udostępnij kod znajomego' }));
    expect(share).toHaveBeenCalledTimes(1);
  });
});

describe('ProfileScreen — 5A interests and past trips (step 19)', () => {
  it('shows the interests as read-only chips with an Edit link to the profile editor', async () => {
    mockProfile = { profile: { username: 'kacper', avatarId: null, friendCode: 'ABC234', interests: ['museums', 'mountains_hiking'] } };
    await renderScreen();
    expect(screen.getByRole('header', { name: 'Twoje zainteresowania' })).toHaveStyle({
      fontSize: tokens.typography.scale.h4.fontSize,
      color: lightTheme.textPrimary,
    });
    expect(screen.getByText('kacper')).toHaveStyle({ fontSize: tokens.typography.scale.h3.fontSize, color: lightTheme.textPrimary });
    expect(screen.getByText(i18n.t('interests.museums'))).toBeTruthy();
    expect(screen.getByText(i18n.t('interests.mountains_hiking'))).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Edytuj' }));
    expect(mockPush).toHaveBeenCalledWith('/edit-profile');
  });

  it('opens the trips drawer from "See all" (D34)', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Zobacz wszystkie' }));
    expect(mockOpenDrawer).toHaveBeenCalled();
  });
});

describe('ProfileScreen — border token (U6, R19)', () => {
  it('uses components.card.borderWidth for the photo placeholder, not a literal', () => {
    // The token value is 1 too, so only the source can tell a literal from the token.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { readFileSync } = require('fs') as typeof import('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { join } = require('path') as typeof import('path');
    const source = readFileSync(join(__dirname, '..', 'ProfileScreen.tsx'), 'utf8');
    expect(source).not.toMatch(/borderWidth:\s*\d/);
    expect(source).toContain('borderWidth: components.card.borderWidth');
  });
});

describe('ProfileScreen — "today" after midnight', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('moves a trip that ended today into the past trips and the stats when the app returns to the foreground after midnight', async () => {
    const listeners: ((state: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
      listeners.push(listener);
      return { remove: jest.fn() } as never;
    });
    jest.useFakeTimers({ now: new Date(2026, 10, 10, 12, 0) });
    mockTrips = { data: [{ ...PAST(A, 'Ends today'), startDate: '2026-11-06', endDate: '2026-11-10' }], isPending: false, isError: false };
    await renderScreen();
    expect(screen.queryByTestId(`past-trip-card-${A}`, { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByLabelText('1 Podróże')).toBeNull();
    jest.setSystemTime(new Date(2026, 10, 11, 12, 0)); // midnight passes while the app stays in memory
    await act(async () => listeners.forEach((listener) => listener('active')));
    expect(await screen.findByTestId(`past-trip-card-${A}`, { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByLabelText('1 Podróże')).toBeTruthy();
  });
});

describe('ProfileScreen — "Code copied" toast (P15, P16, DESIGN §7 / §8.12)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockProfile = { profile: { username: 'kacper', avatarId: null, friendCode: 'ABC234' } };
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  const copy = async () => {
    await fireEvent.press(screen.getByRole('button', { name: 'Kopiuj kod' }));
    await act(async () => {});
  };
  const advance = async (ms: number) => {
    await act(async () => {
      jest.advanceTimersByTime(ms);
    });
  };

  it('shows one toast per copy for copyDuration, announced once, and repeated copies never stack', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    announce.mockClear();
    await renderScreen();
    await copy();
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('ABC234');
    expect(screen.getAllByTestId('snackbar')).toHaveLength(1);
    expect(screen.getByText('Skopiowano kod')).toBeTruthy();
    expect(announce.mock.calls.filter(([m]) => m === 'Skopiowano kod')).toHaveLength(1);
    await copy();
    expect(screen.getAllByTestId('snackbar')).toHaveLength(1);
    expect(announce.mock.calls.filter(([m]) => m === 'Skopiowano kod')).toHaveLength(2);
    await advance(tokens.components.snackbar.copyDuration);
    expect(screen.queryByTestId('snackbar')).toBeNull();
  });

  it('P16: a copy while the toast shows restarts its full copyDuration without remounting it', async () => {
    await renderScreen();
    await copy();
    const toast = screen.getByTestId('snackbar');
    await advance(2000);
    await copy();
    await advance(2000);
    expect(screen.getByTestId('snackbar')).toBe(toast);
    await advance(tokens.components.snackbar.copyDuration - 2000);
    expect(screen.queryByTestId('snackbar')).toBeNull();
  });

  it('online: the toast sits spacing[4] above the pill, the bottom inset counted once', async () => {
    await renderScreen();
    await copy();
    const clearance = METRICS.insets.bottom + tokens.components.tabBar.inset + tokens.components.tabBar.pillHeight;
    expect(screen.getByTestId('snackbar-container')).toHaveStyle({ bottom: clearance + tokens.spacing[4] });
  });

  it('offline: the toast sits above the measured offline banner slot', async () => {
    mockOffline = true;
    await renderScreen();
    const BANNER = 120;
    await fireEvent(screen.getByTestId('offline-banner-slot'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 375, height: BANNER } } });
    await copy();
    expect(screen.getByTestId('snackbar-container')).toHaveStyle({ bottom: BANNER + tokens.spacing[4] });
  });
});

describe('ProfileScreen — profile loading/error states (R23) and skeleton fade', () => {
  it('renders an accessible skeleton for avatar, interests and friend code while myProfile is pending', async () => {
    mockProfilePending = true;
    await renderScreen();
    const skeleton = screen.getByTestId('profile-skeleton');
    expect(skeleton.props.accessible).toBe(true);
    expect(skeleton.props.accessibilityState).toMatchObject({ busy: true });
    expect(screen.queryByTestId('profile-row')).toBeNull();
    expect(screen.queryByTestId('profile-error')).toBeNull();
  });

  it('renders an inline error with CircleAlert icon and retry button calling refetch when myProfile fails with no data', async () => {
    mockProfileError = true;
    await renderScreen();
    expect(screen.getByTestId('profile-error')).toBeTruthy();
    expect(screen.getByTestId('profile-error-icon', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText(i18n.t('auth.profileLoadError'))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: i18n.t('auth.retry') }));
    expect(mockRefetchProfile).toHaveBeenCalledTimes(1);
  });

  it('keeps showing cached profile data when a background refetch errors', async () => {
    mockProfile = { profile: { username: 'kacper', avatarId: null, friendCode: 'ABC234' } };
    mockProfileError = true;
    await renderScreen();
    expect(screen.getByText('kacper')).toBeTruthy();
    expect(screen.queryByTestId('profile-error')).toBeNull();
  });

  it('fades the photo skeleton with easeOutStrong and scheduleOnRN (no setTimeout)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { readFileSync } = require('fs') as typeof import('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { join } = require('path') as typeof import('path');
    const source = readFileSync(join(__dirname, '..', 'ProfileScreen.tsx'), 'utf8');
    expect(source).toContain('easeOutStrong');
    expect(source).toContain('scheduleOnRN');
    expect(source).not.toContain('setTimeout');
  });
});
