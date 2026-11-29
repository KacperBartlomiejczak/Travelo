import { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, isHiddenFromAccessibility, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { TripRepository } from '@/data/trip-repository';
import { TripsDrawer } from '@/features/drawer/TripsDrawer';
import i18n from '@/i18n';
import { AppProviders } from '@/providers/AppProviders';
import { DEFAULT_COVER, type CurrentTrip, type TripListItem } from '@/schemas';
import { setNetwork } from '@/test/mock-network';
import { darkTheme, lightTheme } from '@/theme/sunline/theme';
import { tokens } from '@/theme/sunline/tokens';

const { drawer, listRow, skeleton } = tokens.components;
const { styles } = tokens.typography;
const { duration, minOpacity } = tokens.motion.microinteraction.skeletonPulse;

let mockScheme: 'light' | 'dark' = 'light';
// useColorScheme reads Appearance through an internal import, so it is mocked at its module path.
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));

// Jest turns every image into the number 1, so the Bali files are stood in by distinct objects.
jest.mock('../../../../assets/covers/bali.jpg', () => ({ uri: 'bundled/bali.jpg' }));
jest.mock('../../../../assets/covers/bali_thumb.jpg', () => ({ uri: 'bundled/bali_thumb.jpg' }));

const METRICS = { frame: { x: 0, y: 0, width: 320, height: 640 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

// "Today" for the sections: 8 Oct 2026, in the morning on the device.
const NOW = new Date(2026, 9, 8, 9, 0);

const LISBON: TripListItem = { id: '00000000-0000-4000-8000-0000000000a1', name: 'Lizbona', coverImageUri: DEFAULT_COVER, destination: 'BCN', flights: [], startDate: '2026-05-01', endDate: '2026-05-08' };
const OSLO: TripListItem = { id: '00000000-0000-4000-8000-0000000000a2', name: 'Oslo', coverImageUri: DEFAULT_COVER, destination: 'BCN', flights: [], startDate: '2026-08-10', endDate: '2026-08-14' };
const ROME: TripListItem = {
  id: '00000000-0000-4000-8000-0000000000a3',
  name: 'Rzym',
  coverImageUri: 'preset:bali',
  destination: 'BCN',
  flights: [],
  startDate: '2026-10-05',
  endDate: '2026-10-12',
};
const BANGKOK: TripListItem = { id: '00000000-0000-4000-8000-0000000000a4', name: 'Warsaw → Bangkok', coverImageUri: DEFAULT_COVER, destination: 'BCN', flights: [], startDate: '2026-11-03', endDate: '2026-11-15' };

function current(item: TripListItem): CurrentTrip {
  return {
    overview: {
      trip: {
        ...item,
        ownerId: 'local-user',
        destination: 'BKK',
        baseCurrency: 'EUR',
        dailyBudget: { amountMinor: 100000, currency: 'EUR' },
        createdAt: '2026-10-01T12:00:00.000Z',
        budgetUpdatedAt: '2026-10-01T12:00:00.000Z',
        travellerCount: 1,
      },
      members: [],
      segments: [],
    },
    budgetSyncStatus: 'synced',
    fromCache: false,
  };
}

type Setup = { list?: () => Promise<TripListItem[]>; currentId?: string | null };

function setup({ list = async () => [BANGKOK, LISBON, ROME, OSLO], currentId = ROME.id }: Setup = {}) {
  let chosen = currentId;
  const all = [LISBON, OSLO, ROME, BANGKOK];
  const repository: TripRepository = {
    list: jest.fn(list),
    current: jest.fn(async () => {
      const found = all.find((trip) => trip.id === chosen);
      return found ? current(found) : null;
    }),
    select: jest.fn(async (tripId: string) => {
      chosen = tripId;
    }),
    create: jest.fn(async () => {
      throw new Error('unused');
    }),
    setBudget: jest.fn(async () => {}),
    syncBudgets: jest.fn(async () => ({ nextAttemptAt: null })),
    hasUnsentChanges: jest.fn(async () => false),
    updateDetails: jest.fn(async () => {}),
    delete: jest.fn(async () => {}),
    photos: jest.fn(async () => []),
    addPhoto: jest.fn(async () => {}),
    deletePhoto: jest.fn(async () => {}),
  };
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onClose = jest.fn();
  const onCreate = jest.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SafeAreaProvider initialMetrics={METRICS}>
      <AppProviders queryClient={queryClient} tripRepository={repository}>
        {children}
      </AppProviders>
    </SafeAreaProvider>
  );
  const rendered = render(<TripsDrawer onClose={onClose} onCreate={onCreate} />, { wrapper });
  return { repository, queryClient, onClose, onCreate, rendered };
}

beforeEach(async () => {
  mockScheme = 'light';
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  await i18n.changeLanguage('pl');
});

afterEach(() => {
  jest.useRealTimers();
});

/** Every text in the panel, top to bottom. */
function textsInOrder(): string[] {
  return within(screen.getByTestId('trips-drawer'))
    .getAllByText(/.+/)
    .map((node) => [node.props.children].flat().join(''));
}

describe('TripsDrawer (trips-drawer D4)', () => {
  it('lists upcoming trips soonest first and past trips most recently ended first, under their headers', async () => {
    await setup().rendered;
    expect(await screen.findByRole('header', { name: 'Twoje podróże' })).toBeTruthy();
    const upcoming = within(screen.getByTestId('drawer-section-upcoming'));
    expect(upcoming.getByRole('header', { name: 'Nadchodzące' })).toBeTruthy();
    expect(upcoming.getAllByRole('button').map((row) => row.props.accessibilityLabel)).toEqual([
      'Rzym, 5 paź – 12 paź 2026',
      'Warsaw → Bangkok, 3 lis – 15 lis 2026',
    ]);
    const past = within(screen.getByTestId('drawer-section-past'));
    expect(past.getByRole('header', { name: 'Minione' })).toBeTruthy();
    expect(past.getAllByRole('button').map((row) => row.props.accessibilityLabel)).toEqual([
      'Oslo, 10 sie – 14 sie 2026',
      'Lizbona, 1 maj – 8 maj 2026',
    ]);
  });

  it('leaves out a section with no trips', async () => {
    await setup({ list: async () => [BANGKOK] }).rendered;
    expect(await screen.findByTestId('drawer-section-upcoming')).toBeTruthy();
    expect(screen.queryByTestId('drawer-section-past')).toBeNull();
    expect(screen.queryByText('Minione')).toBeNull();
  });

  it('shows each row\'s name and dates, and its cover photo', async () => {
    // Oslo is open, so the rows checked here are not the selected one (that one is D8, below).
    await setup({ currentId: OSLO.id }).rendered;
    await waitFor(() => expect(screen.getByRole('button', { name: 'Oslo, 10 sie – 14 sie 2026' })).toBeSelected());
    const rome = await screen.findByRole('button', { name: 'Rzym, 5 paź – 12 paź 2026' });
    expect(within(rome).getByText('Rzym')).toBeTruthy();
    expect(within(rome).getByText('5 paź – 12 paź 2026')).toBeTruthy();
    const cover = within(rome).getByTestId('trip-row-cover', { includeHiddenElements: true });
    expect(cover.props.source).toEqual([{ uri: 'bundled/bali_thumb.jpg' }]); // expo-image normalises to a list
    expect(cover).toHaveStyle({ width: drawer.thumbnailSize, height: drawer.thumbnailSize, borderRadius: tokens.radii.sm });
    expect([drawer.thumbnailSize, tokens.radii.sm]).toEqual([48, 12]);
    // The placeholder surface sits behind the cover while it loads.
    expect(cover).toHaveStyle({ backgroundColor: lightTheme.background.sunken });
    // Every trip has a cover (trip-covers D1): no row is drawn without one.
    expect(screen.getAllByTestId('trip-row-cover', { includeHiddenElements: true })).toHaveLength(4);
    expect(screen.queryByTestId('trip-row-placeholder', { includeHiddenElements: true })).toBeNull();
  });

  it('shows a gallery cover from its signed thumbnail URL, cached under the cover\'s own id (trip-covers C3)', async () => {
    const photoId = '5b1f0f6a-2c7d-4a8e-9b3c-1d2e3f4a5b6c';
    const coverUrls = { url: 'https://example.com/signed/cover.jpg?token=a', thumbnailUrl: 'https://example.com/signed/cover_thumb.jpg?token=a' };
    await setup({ list: async () => [{ ...OSLO, coverImageUri: `photo:${photoId}`, coverUrls }], currentId: null }).rendered;
    const oslo = await screen.findByRole('button', { name: 'Oslo, 10 sie – 14 sie 2026' });
    const cover = within(oslo).getByTestId('trip-row-cover', { includeHiddenElements: true });
    expect(cover.props.source).toEqual([{ uri: coverUrls.thumbnailUrl, cacheKey: `cover:${photoId}:thumbnail` }]);
  });

  it('shows a preset cover from its bundled thumbnail, never the full file (trip-covers C3)', async () => {
    await setup({ list: async () => [{ ...OSLO, coverImageUri: 'preset:bali' }], currentId: null }).rendered;
    const oslo = await screen.findByRole('button', { name: 'Oslo, 10 sie – 14 sie 2026' });
    const cover = within(oslo).getByTestId('trip-row-cover', { includeHiddenElements: true });
    expect(cover.props.source).toEqual([{ uri: 'bundled/bali_thumb.jpg' }]);
    expect(isHiddenFromAccessibility(cover)).toBe(true);
  });

  it('rows are list rows (§8.8): 56dp minimum, 16/12 padding, no fill by default, background.sunken while pressed', async () => {
    await setup().rendered;
    expect(await screen.findByRole('button', { name: 'Rzym, 5 paź – 12 paź 2026' })).toHaveStyle({
      minHeight: listRow.minHeight,
      paddingHorizontal: listRow.horizontalPadding,
      paddingVertical: listRow.verticalPadding,
    });
    expect([listRow.minHeight, listRow.horizontalPadding, listRow.verticalPadding]).toEqual([56, 16, 12]);
    const oslo = screen.getByRole('button', { name: 'Oslo, 10 sie – 14 sie 2026' });
    expect(StyleSheet.flatten(oslo.props.style).backgroundColor).toBeUndefined();
    await fireEvent(oslo, 'responderGrant', { nativeEvent: { timestamp: Date.now() }, persist: jest.fn() });
    expect(oslo).toHaveStyle({ backgroundColor: lightTheme.background.sunken });
  });

  it('shows a focused row with a 2dp inset border.focus that does not move the text (§8.8)', async () => {
    await setup().rendered;
    const oslo = await screen.findByRole('button', { name: 'Oslo, 10 sie – 14 sie 2026' });
    await fireEvent(oslo, 'focus');
    expect(oslo).toHaveStyle({
      borderWidth: tokens.components.focusRing.width,
      borderColor: lightTheme.border.focus,
      paddingHorizontal: listRow.horizontalPadding - tokens.components.focusRing.width,
      paddingVertical: listRow.verticalPadding - tokens.components.focusRing.width,
    });
    await fireEvent(oslo, 'blur');
    expect(oslo).not.toHaveStyle({ borderColor: lightTheme.border.focus });
  });

  it('draws the row text as labelLG over bodySM, and dividers from the text column, between rows of a section only', async () => {
    await setup().rendered;
    const rome = await screen.findByRole('button', { name: 'Rzym, 5 paź – 12 paź 2026' });
    expect(within(rome).getByText('Rzym')).toHaveStyle({ ...styles.labelLG, color: lightTheme.text.primary });
    expect(within(rome).getByText('5 paź – 12 paź 2026')).toHaveStyle({ ...styles.bodySM, color: lightTheme.text.secondary });
    // Rome is the first upcoming row: no divider above it. Bangkok, the second, has one.
    expect(within(rome).queryByTestId('drawer-trip-divider')).toBeNull();
    const bangkok = screen.getByRole('button', { name: 'Warsaw → Bangkok, 3 lis – 15 lis 2026' });
    expect(within(bangkok).getByTestId('drawer-trip-divider')).toHaveStyle({
      position: 'absolute',
      top: 0,
      left: listRow.horizontalPadding + drawer.thumbnailSize + tokens.spacing[3],
      right: 0,
      height: 1,
      backgroundColor: lightTheme.border.subtle,
    });
    expect(bangkok).not.toHaveStyle({ borderTopWidth: 1 });
    expect(screen.getAllByTestId('drawer-trip-divider')).toHaveLength(2); // one per section: Bangkok and Lizbona
  });

  it('draws the title as a headingLG header and the section headers as secondary captions', async () => {
    await setup().rendered;
    expect(await screen.findByRole('header', { name: 'Twoje podróże' })).toHaveStyle({ ...styles.headingLG, color: lightTheme.text.primary });
    expect(await screen.findByRole('header', { name: 'Nadchodzące' })).toHaveStyle({ ...styles.caption, color: lightTheme.text.secondary });
  });

  it('marks the open trip with a background and a check, never colour alone, and no other row (§15)', async () => {
    await setup().rendered;
    await waitFor(() => expect(screen.getByRole('button', { name: 'Rzym, 5 paź – 12 paź 2026' })).toBeSelected());
    const rome = screen.getByRole('button', { name: 'Rzym, 5 paź – 12 paź 2026' });
    expect(rome).toHaveStyle({ backgroundColor: lightTheme.brand.tint });
    const check = within(rome).getByTestId('trip-row-check', { includeHiddenElements: true });
    expect(check.props.stroke).toBe(lightTheme.text.brand);
    expect(check.props.width).toBe(tokens.iconography.size.sm);
    expect(check.props.strokeWidth).toBe(tokens.iconography.strokeWidth);
    for (const name of ['Warsaw → Bangkok, 3 lis – 15 lis 2026', 'Oslo, 10 sie – 14 sie 2026', 'Lizbona, 1 maj – 8 maj 2026']) {
      const row = screen.getByRole('button', { name });
      expect(row).not.toBeSelected();
      expect(within(row).queryByTestId('trip-row-check', { includeHiddenElements: true })).toBeNull();
    }
  });

  it('opens another trip: remembers the choice and closes the panel', async () => {
    const { repository, onClose, rendered } = setup();
    await rendered;
    await fireEvent.press(await screen.findByRole('button', { name: 'Oslo, 10 sie – 14 sie 2026' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(repository.select).toHaveBeenCalledWith(OSLO.id));
  });

  it('only closes the panel when the open trip is tapped', async () => {
    const { repository, onClose, rendered } = setup();
    await rendered;
    const rome = await screen.findByRole('button', { name: 'Rzym, 5 paź – 12 paź 2026' });
    await waitFor(() => expect(rome).toBeSelected());
    await fireEvent.press(rome);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(repository.select).not.toHaveBeenCalled();
  });

  it('starts a new trip from "Nowa podróż" at the bottom', async () => {
    const { onCreate, rendered } = setup();
    await rendered;
    await fireEvent.press(await screen.findByRole('button', { name: 'Nowa podróż' }));
    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it('shows one busy element while loading', async () => {
    await setup({ list: () => new Promise(() => {}) }).rendered;
    const loading = screen.getByTestId('drawer-loading');
    expect(loading.props.accessible).toBe(true);
    expect(loading.props.accessibilityLabel).toBe('Wczytywanie podróży');
    expect(loading).toBeBusy();
    expect(screen.getByRole('button', { name: 'Nowa podróż' })).toBeTruthy();
  });

  it("draws skeleton rows with a list row's geometry in skeleton.base (§8.19)", async () => {
    await setup({ list: () => new Promise(() => {}) }).rendered;
    const rows = screen.getAllByTestId('drawer-skeleton-row');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveStyle({
      minHeight: listRow.minHeight,
      paddingHorizontal: listRow.horizontalPadding,
      paddingVertical: listRow.verticalPadding,
    });
    expect(within(rows[0]).getByTestId('drawer-skeleton-thumbnail')).toHaveStyle({
      width: drawer.thumbnailSize,
      height: drawer.thumbnailSize,
      borderRadius: tokens.radii.sm,
      backgroundColor: lightTheme.skeleton.base,
    });
    expect(within(rows[0]).getByTestId('drawer-skeleton-title')).toHaveStyle({
      height: skeleton.titleHeight,
      borderRadius: skeleton.radius,
      backgroundColor: lightTheme.skeleton.base,
    });
    expect(within(rows[0]).getByTestId('drawer-skeleton-line')).toHaveStyle({
      height: skeleton.lineHeight,
      borderRadius: skeleton.radius,
      backgroundColor: lightTheme.skeleton.base,
    });
    expect([skeleton.titleHeight, skeleton.lineHeight, skeleton.radius]).toEqual([22, 14, 12]);
  });

  it('uses the dark skeleton color in dark mode', async () => {
    mockScheme = 'dark';
    await setup({ list: () => new Promise(() => {}) }).rendered;
    expect(within(screen.getAllByTestId('drawer-skeleton-row')[0]).getByTestId('drawer-skeleton-thumbnail')).toHaveStyle({
      backgroundColor: darkTheme.skeleton.base,
    });
  });

  describe('skeleton pulse (sunline-redesign D5, D19)', () => {
    const opacity = () => StyleSheet.flatten(screen.getByTestId('drawer-loading').props.style).opacity as number;
    const pass = (ms: number) =>
      act(async () => {
        jest.advanceTimersByTime(ms);
      });

    // The outer clock also follows real time (advanceTimers), which shifts Animated's Date.now() progress by the test's own run time.
    beforeEach(() => {
      jest.useFakeTimers({ now: NOW });
    });
    afterEach(() => jest.restoreAllMocks());

    it('pulses 1 → 0.5 → 1 over 1200 ms once the system has said motion is fine', async () => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
      await setup({ list: () => new Promise(() => {}) }).rendered;
      await act(async () => {}); // the reduce-motion answer arrives
      expect([duration, minOpacity]).toEqual([1200, 0.5]);
      expect(opacity()).toBeCloseTo(1, 1);
      await pass(duration / 2);
      expect(opacity()).toBeCloseTo(minOpacity, 1);
      await pass(duration / 2);
      expect(opacity()).toBeCloseTo(1, 1);
    });

    it('stays static when the system asks to reduce motion', async () => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
      await setup({ list: () => new Promise(() => {}) }).rendered;
      await act(async () => {});
      await pass(duration);
      expect(opacity()).toBe(1);
    });

    it('stays static while the system has not answered yet', async () => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(() => {}));
      await setup({ list: () => new Promise(() => {}) }).rendered;
      await pass(duration / 2);
      expect(opacity()).toBe(1);
    });
  });

  it('shows an error with a retry that loads again', async () => {
    let fail = true;
    await setup({ list: async () => (fail ? Promise.reject(new Error('offline')) : [BANGKOK]) }).rendered;
    expect(await screen.findByText('Nie udało się wczytać podróży.')).toBeTruthy();
    // Error colour + icon + text, never colour alone (§10.3).
    const errorIcon = screen.getByTestId('drawer-error-icon', { includeHiddenElements: true });
    expect(errorIcon.props.stroke).toBe(lightTheme.semantic.error.foreground);
    expect(errorIcon.props.width).toBe(tokens.iconography.size.sm);
    expect(screen.getByText('Nie udało się wczytać podróży.')).toHaveStyle({ ...styles.bodyMD, color: lightTheme.text.primary });
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    expect(await screen.findByRole('button', { name: 'Warsaw → Bangkok, 3 lis – 15 lis 2026' })).toBeTruthy();
  });

  it('keeps the list on screen when a later read fails (§12: keep what is there)', async () => {
    let fail = false;
    const { queryClient, rendered } = setup({ list: async () => (fail ? Promise.reject(new Error('offline')) : [BANGKOK]) });
    await rendered;
    await screen.findByRole('button', { name: 'Warsaw → Bangkok, 3 lis – 15 lis 2026' });
    fail = true;
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ['trips', 'list'] });
      // Query updates reach the component through a setTimeout(0); let it re-render.
      await jest.runOnlyPendingTimersAsync();
    });
    expect(queryClient.getQueryState(['trips', 'list'])?.status).toBe('error');
    expect(screen.getByRole('button', { name: 'Warsaw → Bangkok, 3 lis – 15 lis 2026' })).toBeTruthy();
    expect(screen.queryByText('Nie udało się wczytać podróży.')).toBeNull();
  });

  it('offline: shows the list from the phone with the banner above "Nowa podróż"', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    await setup().rendered;
    expect(await screen.findByRole('button', { name: 'Rzym, 5 paź – 12 paź 2026' })).toBeTruthy();
    expect(textsInOrder()).toEqual(expect.arrayContaining(['Jesteś offline. Zmiany zapiszą się po połączeniu.', 'Nowa podróż']));
    expect(textsInOrder().indexOf('Jesteś offline. Zmiany zapiszą się po połączeniu.')).toBeLessThan(textsInOrder().indexOf('Nowa podróż'));
  });

  it('reads in English', async () => {
    await i18n.changeLanguage('en');
    await setup().rendered;
    expect(await screen.findByRole('header', { name: 'Your trips' })).toBeTruthy();
    expect(await screen.findByRole('header', { name: 'Upcoming' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Past' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New trip' })).toBeTruthy();
  });
});

describe("TripsDrawer — thumbnail on the open trip's row (trips-drawer D8)", () => {
  it.each([
    ['light', lightTheme],
    ['dark', darkTheme],
  ] as const)("puts the open trip's thumbnail on the panel surface, the others on the sunken surface, so it stays visible on the tint (%s)", async (scheme, theme) => {
    mockScheme = scheme;
    await setup({ currentId: BANGKOK.id }).rendered;
    const bangkok = await screen.findByRole('button', { name: 'Warsaw → Bangkok, 3 lis – 15 lis 2026' });
    await waitFor(() => expect(bangkok).toBeSelected());
    expect(bangkok).toHaveStyle({ backgroundColor: theme.brand.tint });
    expect(within(bangkok).getByTestId('trip-row-cover', { includeHiddenElements: true })).toHaveStyle({
      backgroundColor: theme.surface.elevated,
    });
    const oslo = screen.getByRole('button', { name: 'Oslo, 10 sie – 14 sie 2026' });
    expect(within(oslo).getByTestId('trip-row-cover', { includeHiddenElements: true })).toHaveStyle({
      backgroundColor: theme.background.sunken,
    });
  });

  it("puts a cover on the open trip's row on the panel surface too", async () => {
    await setup({ currentId: ROME.id }).rendered;
    const rome = await screen.findByRole('button', { name: 'Rzym, 5 paź – 12 paź 2026' });
    await waitFor(() => expect(rome).toBeSelected());
    expect(within(rome).getByTestId('trip-row-cover', { includeHiddenElements: true })).toHaveStyle({
      backgroundColor: lightTheme.surface.elevated,
    });
  });

  it('shows a pressed open row as background.sunken', async () => {
    await setup().rendered;
    const rome = await screen.findByRole('button', { name: 'Rzym, 5 paź – 12 paź 2026' });
    await waitFor(() => expect(rome).toBeSelected());
    await fireEvent(rome, 'responderGrant', { nativeEvent: { timestamp: Date.now() }, persist: jest.fn() });
    expect(rome).toHaveStyle({ backgroundColor: lightTheme.background.sunken });
  });
});

describe('TripsDrawer — no trips (trips-drawer D5)', () => {
  it('says there are no trips yet above "Nowa podróż", never an empty panel', async () => {
    await setup({ list: async () => [], currentId: null }).rendered;
    expect(await screen.findByText('Nie masz jeszcze żadnej podróży.')).toBeTruthy();
    expect(screen.queryByText('Nadchodzące')).toBeNull();
    expect(screen.queryByText('Minione')).toBeNull();
    expect(screen.getByRole('button', { name: 'Nowa podróż' })).toBeTruthy();
    expect(textsInOrder()).toEqual(['Twoje podróże', 'Nie masz jeszcze żadnej podróży.', 'Zaplanuj pierwszą i zaproś znajomych.', 'Nowa podróż']);
    expect(screen.getByText('Nie masz jeszcze żadnej podróży.')).toHaveStyle({ ...styles.labelLG, color: lightTheme.text.primary });
    expect(screen.getByText('Zaplanuj pierwszą i zaproś znajomych.')).toHaveStyle({ ...styles.bodySM, color: lightTheme.text.secondary });
  });

  it('says the same offline with an empty copy of the list, with the banner', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    await setup({ list: async () => [], currentId: null }).rendered;
    expect(await screen.findByText('Nie masz jeszcze żadnej podróży.')).toBeTruthy();
    expect(screen.getByText('Jesteś offline. Zmiany zapiszą się po połączeniu.')).toBeTruthy();
  });
});
