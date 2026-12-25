import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { fetchAppTripUnlocked } from '@/data/app-trip-unlock';
import { TripPlanCallError } from '@/data/trip-plan';
import { createInMemoryTripRepository, type TripRepository } from '@/data/trip-repository';
import i18n from '@/i18n';
import { AppProviders } from '@/providers/AppProviders';
import type { TripSummary } from '@/schemas';
import { drawsCircleAlert } from '@/test/alert-icon';
import { setNetwork } from '@/test/mock-network';
import { lightTheme } from '@/theme/theme';
import { semantic, tokens } from '@/theme/tokens';

import { DeleteTripSheet } from '../DeleteTripSheet';

// The RevenueCat status: a subscriber can also own a purchased trip, so the warning does not depend on it.
// useTripPro reads through useTripPlan, whose app modules build the Supabase client.
jest.mock('@/data/app-trip-plan', () => ({}));
jest.mock('@/data/app-local-store', () => ({ appLocalStore: jest.fn() }));
let mockSubscriber: boolean | null = false;
jest.mock('@/providers/Purchases', () => ({
  ...jest.requireActual('@/providers/Purchases'),
  useIsPro: () => mockSubscriber === true,
  useProStatus: () => mockSubscriber,
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const TRIP_ID = '0b9e7c4e-6a43-4c4b-9a55-2f6f0f7e1a01';

function trip(patch: Partial<TripSummary> = {}): TripSummary {
  return {
    id: TRIP_ID,
    ownerId: 'local-user',
    name: 'Warsaw → Bangkok',
    coverImageUri: 'preset:auckland',
    destination: 'BKK',
    startDate: '2026-11-03',
    endDate: '2026-11-15',
    baseCurrency: 'THB',
    dailyBudget: { amountMinor: 300000, currency: 'THB' },
    createdAt: '2026-10-04T12:00:00.000Z',
    budgetUpdatedAt: '2026-10-04T12:00:00.000Z',
    travellerCount: 3,
    ...patch,
  };
}

type Remove = jest.Mock<Promise<void>, [string]>;
const remove = (impl: () => Promise<void> = async () => {}): Remove => jest.fn((_tripId: string) => impl());

// TanStack Query tells its observers on a zero-delay timer, so the unlock read is waited out.
const settle = async () => {
  for (let round = 0; round < 3; round += 1) await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
};

// The delete button waits for the unlock read; `settled = false` leaves that read running.
async function setup(deleteTrip: Remove = remove(), visible = true, settled = true) {
  const onClose = jest.fn();
  const onDeleted = jest.fn();
  const repository: TripRepository = { ...createInMemoryTripRepository(), delete: deleteTrip };
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AppProviders tripRepository={repository}>
        <DeleteTripSheet visible={visible} trip={trip()} onClose={onClose} onDeleted={onDeleted} />
      </AppProviders>
    </SafeAreaProvider>,
  );
  if (settled) await settle();
  return { onClose, onDeleted, deleteTrip };
}

const confirm = () => screen.getByRole('button', { name: 'Usuń podróż' });
const cancel = () => screen.getByRole('button', { name: 'Anuluj' });
const OFFLINE_HINT = 'Bez internetu nie zmienisz nazwy ani nie usuniesz podróży.';

beforeEach(async () => {
  mockSubscriber = false;
  jest.mocked(fetchAppTripUnlocked).mockReset().mockResolvedValue(false);
  await i18n.changeLanguage('pl');
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('DeleteTripSheet (trip-edit-menu D7, D8, D10, D19)', () => {
  it('asks with the trip\'s name in the title and says what goes away', async () => {
    await setup();
    expect(screen.getByRole('header', { name: 'Usunąć podróż „Warsaw → Bangkok”?' })).toBeTruthy();
    expect(screen.getByText('Znikną loty, uczestnicy, budżet i zdjęcia. Tego nie da się cofnąć.')).toHaveStyle({
      ...tokens.typography.scale.body,
      color: lightTheme.textSecondary,
    });
  });

  it('puts the destructive "Usuń podróż" above "Anuluj", full width and 16dp apart, never adjacent (D19)', async () => {
    await setup();
    expect(screen.getByText('Usuń podróż')).toHaveStyle({ color: lightTheme.onError });
    // One column, "Usuń podróż" first; the gap between the two is spacing[4].
    const actions = screen.getByTestId('delete-trip-actions');
    expect(actions).toHaveStyle({ gap: tokens.spacing[4] });
    expect(within(actions).getAllByRole('button').map((button) => button.props.accessibilityLabel)).toEqual(['Usuń podróż', 'Anuluj']);
    // Stretched across the sheet: no centring or row direction on the container that would shrink them.
    expect(StyleSheet.flatten(actions.props.style).alignItems).toBeUndefined();
    expect(StyleSheet.flatten(actions.props.style).flexDirection).toBeUndefined();
  });

  it('"Anuluj" closes the sheet and deletes nothing', async () => {
    const { onClose, onDeleted, deleteTrip } = await setup();
    await fireEvent.press(cancel());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(deleteTrip).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('"Usuń podróż" deletes the trip, then reports it', async () => {
    const { onClose, onDeleted, deleteTrip } = await setup();
    await fireEvent.press(confirm());
    expect(deleteTrip).toHaveBeenCalledTimes(1);
    expect(deleteTrip).toHaveBeenCalledWith(TRIP_ID);
    await act(async () => {});
    expect(onDeleted).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('while deleting, both buttons are disabled and a second press does not delete twice', async () => {
    let finish: () => void = () => {};
    const { deleteTrip, onDeleted } = await setup(remove(() => new Promise<void>((resolve) => (finish = resolve))));
    await fireEvent.press(confirm());
    // The mutation reports "pending" a tick after the press.
    await waitFor(() => expect(confirm()).toBeDisabled());
    expect(cancel()).toBeDisabled();
    expect(within(confirm()).getByTestId('text-button-spinner')).toBeTruthy();
    expect(confirm().props.accessibilityState).toMatchObject({ busy: true });
    await fireEvent.press(confirm());
    expect(deleteTrip).toHaveBeenCalledTimes(1);
    expect(onDeleted).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(onDeleted).toHaveBeenCalledTimes(1);
  });

  it('keeps the sheet open with an inline error when deleting fails, and lets the user try again', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const deleteTrip = remove();
    deleteTrip.mockRejectedValueOnce(new Error('trip-not-deletable'));
    const { onClose, onDeleted } = await setup(deleteTrip);
    await fireEvent.press(confirm());
    expect(await screen.findByText('Nie udało się usunąć podróży. Spróbuj ponownie.')).toHaveStyle({
      ...tokens.typography.scale.caption,
      color: semantic.error.light,
    });
    // CircleAlert at 16dp in the error colour next to the text, never colour alone (§8.0 error, D28).
    const icon = screen.getByTestId('delete-trip-error-icon', { includeHiddenElements: true });
    expect(icon.props).toMatchObject({ width: tokens.iconography.size.xs, stroke: semantic.error.light, strokeWidth: tokens.iconography.strokeWidth });
    expect(drawsCircleAlert(icon)).toBe(true);
    // Announced once, by the call; a live region on the text would read it a second time (as in Snackbar).
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Nie udało się usunąć podróży. Spróbuj ponownie.');
    expect(screen.getByText('Nie udało się usunąć podróży. Spróbuj ponownie.').props.accessibilityLiveRegion).toBeUndefined();
    expect(onDeleted).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(confirm()).toBeEnabled();
    expect(cancel()).toBeEnabled();
    await fireEvent.press(confirm());
    await act(async () => {});
    expect(deleteTrip).toHaveBeenCalledTimes(2);
    expect(onDeleted).toHaveBeenCalledTimes(1);
  });

  it('while deleting, a backdrop tap and the back button do not dismiss the sheet', async () => {
    let finish: () => void = () => {};
    const { onClose } = await setup(remove(() => new Promise<void>((resolve) => (finish = resolve))));
    await fireEvent.press(confirm());
    await waitFor(() => expect(confirm()).toBeDisabled());
    await fireEvent.press(screen.getAllByRole('button', { name: 'Zamknij', includeHiddenElements: true })[0]); // [0] = the scrim, rendered before the header close button
    await fireEvent(screen.getByTestId('bottom-sheet-modal'), 'requestClose');
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => finish());
  });

  it('after deleting fails, the error stays visible and a backdrop tap closes the sheet again', async () => {
    const deleteTrip = remove();
    deleteTrip.mockRejectedValueOnce(new Error('trip-not-deletable'));
    const { onClose } = await setup(deleteTrip);
    await fireEvent.press(confirm());
    expect(await screen.findByText('Nie udało się usunąć podróży. Spróbuj ponownie.')).toBeTruthy();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Zamknij', includeHiddenElements: true })[0]); // [0] = the scrim, rendered before the header close button
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('offline while open: delete is disabled with the offline hint, nothing is sent (D8)', async () => {
    const { deleteTrip } = await setup();
    expect(screen.queryByText(OFFLINE_HINT)).toBeNull();
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    expect(screen.getByText(OFFLINE_HINT)).toHaveStyle({ ...tokens.typography.scale.caption, color: lightTheme.textSecondary });
    expect(confirm()).toBeDisabled();
    await fireEvent.press(confirm());
    expect(deleteTrip).not.toHaveBeenCalled();
    // Cancelling stays possible.
    expect(cancel()).toBeEnabled();
  });

  it('reads in English', async () => {
    await i18n.changeLanguage('en');
    await setup();
    expect(screen.getByRole('header', { name: 'Delete trip “Warsaw → Bangkok”?' })).toBeTruthy();
    expect(screen.getByText("Flights, members, budget and photos will be gone. This can't be undone.")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete trip' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
  });
});

describe('DeleteTripSheet: PRO bought for the trip (trip-pro P3)', () => {
  const WARNING = 'Przepadnie też PRO kupione dla tej podróży. Nie przeniesiesz go na inną.';
  const BODY = 'Znikną loty, uczestnicy, budżet i zdjęcia. Tego nie da się cofnąć.';

  it('warns under the body, above the buttons, when the trip was unlocked by a purchase; deleting stays possible', async () => {
    jest.mocked(fetchAppTripUnlocked).mockResolvedValue(true);
    const { deleteTrip } = await setup();
    // Heavier than the body text, in the primary text colour, and read out politely when it appears.
    const warning = await screen.findByText(WARNING);
    expect(warning).toHaveStyle({ ...tokens.typography.scale.bodyMedium, color: lightTheme.textPrimary });
    expect(warning.props.accessibilityLiveRegion).toBe('polite');
    expect(jest.mocked(fetchAppTripUnlocked).mock.calls[0]![0]).toBe(TRIP_ID);
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf(BODY)).toBeLessThan(tree.indexOf(WARNING));
    expect(tree.indexOf(WARNING)).toBeLessThan(tree.indexOf('delete-trip-actions'));
    expect(confirm()).toBeEnabled();
    await fireEvent.press(confirm());
    expect(deleteTrip).toHaveBeenCalledWith(TRIP_ID);
  });

  it('warns a subscriber too, who can own a purchased trip as well', async () => {
    mockSubscriber = true;
    jest.mocked(fetchAppTripUnlocked).mockResolvedValue(true);
    await setup();
    expect(await screen.findByText(WARNING)).toBeOnTheScreen();
  });

  it('has no line when the trip was not unlocked, also for a subscriber', async () => {
    await setup();
    await settle();
    expect(screen.queryByText(WARNING)).toBeNull();
    await screen.unmount();
    mockSubscriber = true;
    await setup();
    await settle();
    expect(screen.queryByText(WARNING)).toBeNull();
  });

  it.each([['offline'], ['failed']] as const)('has no line when it is not known (the read failed: %s), and the delete still works', async (kind) => {
    jest.mocked(fetchAppTripUnlocked).mockRejectedValue(new TripPlanCallError(kind, 'x'));
    const { deleteTrip } = await setup();
    await settle();
    expect(screen.queryByText(WARNING)).toBeNull();
    await fireEvent.press(confirm());
    expect(deleteTrip).toHaveBeenCalledTimes(1);
  });

  it('announces the warning once when it appears (iOS)', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear();
    jest.mocked(fetchAppTripUnlocked).mockResolvedValue(true);
    await setup();
    expect(announce.mock.calls.filter(([text]) => text === WARNING)).toHaveLength(1);
  });

  it('keeps the delete button disabled until the first unlock read has settled', async () => {
    let answer: (unlocked: boolean) => void = () => {};
    jest.mocked(fetchAppTripUnlocked).mockReturnValue(new Promise<boolean>((resolve) => (answer = resolve)));
    const { deleteTrip } = await setup(remove(), true, false);
    expect(confirm()).toBeDisabled();
    await fireEvent.press(confirm());
    expect(deleteTrip).not.toHaveBeenCalled();
    expect(cancel()).toBeEnabled();
    answer(true);
    await settle();
    expect(screen.getByText(WARNING)).toBeOnTheScreen();
    expect(confirm()).toBeEnabled();
  });

  it('lets the delete through after a failed read', async () => {
    jest.mocked(fetchAppTripUnlocked).mockRejectedValue(new TripPlanCallError('failed', 'x'));
    await setup();
    expect(confirm()).toBeEnabled();
  });

  it('reads only while the sheet is visible', async () => {
    jest.mocked(fetchAppTripUnlocked).mockResolvedValue(true);
    await setup(remove(), false);
    await settle();
    expect(fetchAppTripUnlocked).not.toHaveBeenCalled();
  });

  it('reads in English', async () => {
    await i18n.changeLanguage('en');
    jest.mocked(fetchAppTripUnlocked).mockResolvedValue(true);
    await setup();
    expect(await screen.findByText("The PRO you bought for this trip will be lost too. You can't move it to another trip.")).toBeOnTheScreen();
  });
});
