import { QueryClient } from '@tanstack/react-query';
import { StyleSheet, AccessibilityInfo } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { createInMemoryTripRepository, type TripRepository } from '@/data/trip-repository';
import i18n from '@/i18n';
import { useCurrentTrip } from '@/hooks/useTrips';
import { AppProviders } from '@/providers/AppProviders';
import { useIsOffline } from '@/providers/BudgetSync';
import type { AddFlightsInput, FlightSegment, TicketSegment } from '@/schemas';
import { createTripInputFixture, inDays } from '@/test/fixtures';
import { lightTheme } from '@/theme/theme';

import { TicketPreviewSheet } from '../TicketPreviewSheet';

jest.mock('@/providers/BudgetSync', () => ({
  ...jest.requireActual('@/providers/BudgetSync'),
  useIsOffline: jest.fn(),
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const TRIP_ID = '0b9e7c4e-6a43-4c4b-9a55-2f6f0f7e1a01';
const TRIP = { id: TRIP_ID, startDate: '2027-07-14', endDate: '2027-07-28' };

const existing: FlightSegment = {
  id: '11111111-1111-4111-8111-111111111111',
  tripId: TRIP_ID,
  direction: 'outbound',
  order: 0,
  flightNumber: 'EK180',
  fromIata: 'WAW',
  toIata: 'DXB',
  departAt: '2027-07-14T20:00:00Z',
  departTz: 'Europe/Warsaw',
  arriveAt: '2027-07-15T02:00:00Z',
  arriveTz: 'Asia/Dubai',
};

const ready: TicketSegment = {
  direction: 'outbound',
  fromIata: 'DXB',
  toIata: 'BKK',
  flightNumber: 'EK372',
  flightDate: '2027-07-15',
  departAt: '2027-07-15T08:30',
  arriveAt: '2027-07-15T17:45',
};
const duplicate: TicketSegment = {
  direction: 'outbound',
  fromIata: 'WAW',
  toIata: 'DXB',
  flightNumber: 'EK180',
  flightDate: '2027-07-14',
  departAt: '2027-07-14T22:00',
  arriveAt: '2027-07-15T06:00',
};
const incomplete: TicketSegment = { ...ready, fromIata: 'BKK', toIata: 'HKT', flightNumber: 'EK999', departAt: null, arriveAt: null };
const outside: TicketSegment = {
  direction: 'return',
  fromIata: 'BKK',
  toIata: 'WAW',
  flightNumber: 'LO80',
  flightDate: '2027-08-02',
  departAt: '2027-08-02T09:00',
  arriveAt: '2027-08-02T17:00',
};

const onClose = jest.fn();
const onAdded = jest.fn();

async function setup(segments: TicketSegment[], repository: Partial<TripRepository> = {}) {
  const base = createInMemoryTripRepository();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AppProviders queryClient={queryClient} tripRepository={{ ...base, ...repository }}>
        <TicketPreviewSheet visible trip={TRIP} existing={[existing]} segments={segments} onClose={onClose} onAdded={onAdded} />
      </AppProviders>
    </SafeAreaProvider>,
  );
}

beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(useIsOffline).mockReturnValue(false);
  await i18n.changeLanguage('pl');
});

describe('TicketPreviewSheet', () => {
  it('lists each leg by direction with its route, flight number and local times', async () => {
    await setup([ready, outside]);
    expect(screen.getByRole('header', { name: 'Loty z biletu' })).toBeTruthy();
    const leg = within(screen.getByTestId('ticket-leg-0'));
    expect(leg.getByText('EK372')).toBeTruthy();
    expect(leg.getByText('DXB')).toBeTruthy();
    expect(leg.getByText('08:30')).toBeTruthy();
    expect(leg.getByText('BKK')).toBeTruthy();
    expect(leg.getByText('17:45')).toBeTruthy();
    expect(screen.getByText('Lot tam')).toBeTruthy();
    expect(screen.getByText('Powrót')).toBeTruthy();
  });

  it('marks a duplicate, an incomplete leg and a leg outside the trip dates, each with text', async () => {
    await setup([ready, duplicate, incomplete, outside]);
    expect(within(screen.getByTestId('ticket-leg-0')).queryByText(/Już w podróży|Brak godzin|Poza datami/)).toBeNull();
    expect(within(screen.getByTestId('ticket-leg-1')).getByText('Już w podróży')).toBeTruthy();
    expect(within(screen.getByTestId('ticket-leg-2')).getByText('Brak godzin — nie zostanie dodany')).toBeTruthy();
    expect(within(screen.getByTestId('ticket-leg-3')).getByText('Poza datami podróży')).toBeTruthy();
  });

  it('when nothing is ready: says so, offers "Zamknij" instead of a disabled add button (D10)', async () => {
    const onCloseSpy = onClose;
    await setup([duplicate, incomplete]);
    expect(screen.getByText('Nie ma nowych lotów do dodania.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Dodaj loty/ })).toBeNull();
    // The sheet's own X is also named "Zamknij"; the text button is the second one.
    const closers = screen.getAllByRole('button', { name: 'Zamknij' });
    expect(closers).toHaveLength(2);
    await fireEvent.press(closers[1]);
    expect(onCloseSpy).toHaveBeenCalled();
  });

  it('with no legs at all it also says there is nothing to add', async () => {
    await setup([]);
    expect(screen.getByText('Nie ma nowych lotów do dodania.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Dodaj loty/ })).toBeNull();
  });

  it('shows no "nothing to add" text while something is ready', async () => {
    await setup([ready]);
    expect(screen.queryByText('Nie ma nowych lotów do dodania.')).toBeNull();
  });

  it('shows the number of legs that will be added on the button', async () => {
    await setup([ready, duplicate, incomplete, outside]);
    expect(screen.getByRole('button', { name: 'Dodaj loty (2)' })).toBeEnabled();
  });

  it('an unknown airport has its own badge, not "Brak godzin"', async () => {
    await setup([ready, { ...ready, toIata: 'ZZZ', flightNumber: 'EK1' }]);
    const leg = within(screen.getByTestId('ticket-leg-1'));
    expect(leg.getByText('Nieznane lotnisko — nie zostanie dodany')).toBeTruthy();
    expect(leg.queryByText(/Brak godzin/)).toBeNull();
  });

  it('announces a failed save once: the live region only', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await setup([ready], { addSegments: jest.fn().mockRejectedValue(new Error('down')) });
    await fireEvent.press(screen.getByRole('button', { name: 'Dodaj loty (1)' }));
    expect(await screen.findByText('Nie udało się dodać lotów. Spróbuj ponownie.')).toBeTruthy();
    expect(announce).not.toHaveBeenCalled();
  });

  it('a skipped leg shows its airports and times in the secondary text colour, not faded', async () => {
    await setup([duplicate]);
    const leg = within(screen.getByTestId('ticket-leg-0'));
    expect(StyleSheet.flatten(leg.getByText('WAW').props.style)).toMatchObject({ color: lightTheme.textSecondary });
    expect(StyleSheet.flatten(leg.getByText('22:00').props.style)).toMatchObject({ color: lightTheme.textSecondary });
    expect(StyleSheet.flatten(screen.getByTestId('ticket-leg-0').props.style).opacity).toBeUndefined();
  });

  it('a long badge wraps instead of overflowing the row', async () => {
    await setup([incomplete]);
    const text = screen.getByText('Brak godzin — nie zostanie dodany');
    expect(StyleSheet.flatten(text.props.style).flexShrink).toBe(1);
    expect(StyleSheet.flatten(text.parent!.props.style)).toMatchObject({ alignItems: 'flex-start', maxWidth: '100%' });
  });

  it('is disabled offline', async () => {
    jest.mocked(useIsOffline).mockReturnValue(true);
    await setup([ready]);
    expect(screen.getByRole('button', { name: 'Dodaj loty (1)' })).toBeDisabled();
    expect(screen.getByText('Połącz się z internetem, aby dodać loty.')).toBeTruthy();
  });

  it('saves only the ready legs (outside dates included), then reports the count and closes', async () => {
    const addSegments = jest.fn(async () => []);
    await setup([ready, duplicate, incomplete, outside], { addSegments });
    await fireEvent.press(screen.getByRole('button', { name: 'Dodaj loty (2)' }));
    await waitFor(() => expect(onAdded).toHaveBeenCalledWith(2));
    expect(addSegments).toHaveBeenCalledTimes(1);
    expect(addSegments).toHaveBeenCalledWith({
      tripId: TRIP_ID,
      segments: [
        expect.objectContaining({ direction: 'outbound', fromIata: 'DXB', toIata: 'BKK', flightNumber: 'EK372', departAt: '2027-07-15T08:30' }),
        expect.objectContaining({ direction: 'return', fromIata: 'BKK', toIata: 'WAW', flightNumber: 'LO80', departAt: '2027-08-02T09:00' }),
      ],
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('shows a loading button while saving and cannot be pressed twice', async () => {
    let resolve: (value: FlightSegment[]) => void = () => {};
    const addSegments = jest.fn(() => new Promise<FlightSegment[]>((r) => (resolve = r)));
    await setup([ready], { addSegments });
    await fireEvent.press(screen.getByRole('button', { name: 'Dodaj loty (1)' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Dodaj loty (1)' })).toBeBusy());
    await fireEvent.press(screen.getByRole('button', { name: 'Dodaj loty (1)' }));
    expect(addSegments).toHaveBeenCalledTimes(1);
    await act(async () => resolve([]));
    await waitFor(() => expect(onAdded).toHaveBeenCalledWith(1));
  });

  it('on failure keeps the preview, says it did not work and offers a retry that saves', async () => {
    const addSegments = jest.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce([]);
    await setup([ready, duplicate], { addSegments });
    await fireEvent.press(screen.getByRole('button', { name: 'Dodaj loty (1)' }));
    expect(await screen.findByText('Nie udało się dodać lotów. Spróbuj ponownie.')).toBeTruthy();
    expect(onAdded).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('ticket-leg-0')).toBeTruthy();
    expect(screen.getByTestId('ticket-leg-1')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    await waitFor(() => expect(onAdded).toHaveBeenCalledWith(1));
    expect(addSegments).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.queryByText('Nie udało się dodać lotów. Spróbuj ponownie.')).toBeNull());
  });

  it('is in English too', async () => {
    await i18n.changeLanguage('en');
    await setup([ready, duplicate, incomplete, outside]);
    expect(screen.getByRole('header', { name: 'Flights from the ticket' })).toBeTruthy();
    expect(screen.getByText('Already in this trip')).toBeTruthy();
    expect(screen.getByText("No times — won't be added")).toBeTruthy();
    expect(screen.getByText('Outside the trip dates')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add flights (2)' })).toBeEnabled();
  });

  it('the error row aligns its icon to the top, so wrapped text does not float the icon', async () => {
    await setup([ready], { addSegments: jest.fn().mockRejectedValue(new Error('down')) });
    await fireEvent.press(screen.getByRole('button', { name: 'Dodaj loty (1)' }));
    const text = await screen.findByText('Nie udało się dodać lotów. Spróbuj ponownie.');
    expect(StyleSheet.flatten(text.parent!.props.style)).toMatchObject({ alignItems: 'flex-start' });
  });

  it('the date line uses tabular figures', async () => {
    await setup([ready]);
    const day = within(screen.getByTestId('ticket-leg-0')).getByText(/15/);
    expect(StyleSheet.flatten(day.props.style).fontVariant).toContain('tabular-nums');
  });

  it('the row label includes the displayed date, so same-number legs on different dates differ', async () => {
    const later: TicketSegment = { ...ready, flightDate: '2027-07-22', departAt: '2027-07-22T08:30', arriveAt: '2027-07-22T17:45' };
    await setup([ready, later]);
    const first = screen.getByTestId('ticket-leg-0');
    const second = screen.getByTestId('ticket-leg-1');
    expect(first.props.accessibilityLabel).not.toBe(second.props.accessibilityLabel);
    expect(first.props.accessibilityLabel).toContain(within(first).getByText(/15/).props.children);
    expect(second.props.accessibilityLabel).toContain(within(second).getByText(/22/).props.children);
  });

  describe('after a save whose answer was lost', () => {
    const legA: TicketSegment = {
      direction: 'outbound',
      fromIata: 'BKK',
      toIata: 'HKT',
      flightNumber: 'EK999',
      flightDate: inDays(31, '08:30').slice(0, 10),
      departAt: inDays(31, '08:30'),
      arriveAt: inDays(31, '10:00'),
    };
    const legB: TicketSegment = {
      direction: 'return',
      fromIata: 'HKT',
      toIata: 'BKK',
      flightNumber: 'EK998',
      flightDate: inDays(40, '11:00').slice(0, 10),
      departAt: inDays(40, '11:00'),
      arriveAt: inDays(40, '12:30'),
    };
    const noLegs = 'Nie udało się dodać lotów. Spróbuj ponownie.';

    // The sheet gets `existing` from the current trip's query, as on the home screen. The first save commits on the "server"
    // (only the first `committed` legs) and then rejects, as when the response is lost.
    async function setupLive(committed: number) {
      let n = 0;
      const repository = createInMemoryTripRepository({ now: () => new Date(), newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}` });
      await repository.create(createTripInputFixture());
      let calls = 0;
      const addSegments = jest.fn(async (input: AddFlightsInput) => {
        calls += 1;
        if (calls > 1) return repository.addSegments(input);
        await repository.addSegments({ ...input, segments: input.segments.slice(0, committed) });
        throw new Error('response lost');
      });
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
      function Harness() {
        const overview = useCurrentTrip().data?.overview;
        if (!overview) return null;
        return (
          <TicketPreviewSheet
            visible
            trip={{ id: overview.trip.id, startDate: overview.trip.startDate, endDate: overview.trip.endDate }}
            existing={overview.segments}
            segments={[legA, legB]}
            onClose={onClose}
            onAdded={onAdded}
          />
        );
      }
      await render(
        <SafeAreaProvider initialMetrics={metrics}>
          <AppProviders queryClient={queryClient} tripRepository={{ ...repository, addSegments }}>
            <Harness />
          </AppProviders>
        </SafeAreaProvider>,
      );
      return { addSegments };
    }

    it('when everything was stored: marks the legs as already in the trip, shows no error and no retry', async () => {
      const { addSegments } = await setupLive(2);
      await fireEvent.press(await screen.findByRole('button', { name: 'Dodaj loty (2)' }));

      expect(await screen.findByText('Nie ma nowych lotów do dodania.')).toBeTruthy();
      expect(screen.queryByText(noLegs)).toBeNull();
      expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).toBeNull();
      expect(screen.getAllByRole('button', { name: 'Zamknij' })).toHaveLength(2);
      expect(within(screen.getByTestId('ticket-leg-0')).getByText('Już w podróży')).toBeTruthy();
      expect(within(screen.getByTestId('ticket-leg-1')).getByText('Już w podróży')).toBeTruthy();
      expect(addSegments).toHaveBeenCalledTimes(1);
    });

    it('when only some were stored: keeps the error and a retry that sends only the missing leg', async () => {
      const { addSegments } = await setupLive(1);
      await fireEvent.press(await screen.findByRole('button', { name: 'Dodaj loty (2)' }));

      expect(await screen.findByText(noLegs)).toBeTruthy();
      expect(within(screen.getByTestId('ticket-leg-0')).getByText('Już w podróży')).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

      await waitFor(() => expect(onAdded).toHaveBeenCalledWith(1));
      expect(addSegments).toHaveBeenCalledTimes(2);
      expect(addSegments.mock.calls[1][0].segments).toEqual([expect.objectContaining({ flightNumber: 'EK998' })]);
    });
  });
});
