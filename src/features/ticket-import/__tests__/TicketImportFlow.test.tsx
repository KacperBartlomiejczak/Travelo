import { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { createInMemoryTripRepository } from '@/data/trip-repository';
import { extractTicket } from '@/data/ticket-import';
import i18n from '@/i18n';
import { AppProviders } from '@/providers/AppProviders';
import { useIsOffline } from '@/providers/BudgetSync';
import type { ExtractTicketResponse, FlightSegment } from '@/schemas';

import { TicketImportFlow } from '../TicketImportFlow';
import { pickTicketFile } from '../ticket-pick';

jest.mock('expo-router', () => ({ ...jest.requireActual('expo-router'), useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));
jest.mock('@/data/ticket-import', () => ({ ...jest.requireActual('@/data/ticket-import'), extractTicket: jest.fn() }));
jest.mock('../ticket-pick', () => ({ pickTicketFile: jest.fn(), pickTicketPhoto: jest.fn() }));
jest.mock('@/providers/BudgetSync', () => ({ ...jest.requireActual('@/providers/BudgetSync'), useIsOffline: jest.fn() }));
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
const response: ExtractTicketResponse = {
  segments: [
    {
      direction: 'outbound',
      fromIata: 'DXB',
      toIata: 'BKK',
      flightNumber: 'EK372',
      flightDate: '2027-07-15',
      departAt: '2027-07-15T08:30',
      arriveAt: '2027-07-15T17:45',
    },
    {
      direction: 'outbound',
      fromIata: 'WAW',
      toIata: 'DXB',
      flightNumber: 'EK180',
      flightDate: '2027-07-14',
      departAt: '2027-07-14T22:00',
      arriveAt: '2027-07-15T06:00',
    },
  ],
  source: 'parser',
  complete: true,
  remainingToday: 4,
};

const onClose = jest.fn();
const onDismissed = jest.fn();
const onAdded = jest.fn();
const addSegments = jest.fn(async () => []);

async function setup() {
  const repository = { ...createInMemoryTripRepository(), addSegments };
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AppProviders queryClient={queryClient} tripRepository={repository}>
        <TicketImportFlow visible trip={TRIP} existing={[existing]} onClose={onClose} onDismissed={onDismissed} onAdded={onAdded} />
      </AppProviders>
    </SafeAreaProvider>,
  );
}

// The sheet's Modal reports onDismiss once it is gone; the next presentation waits for it (iOS cannot present during a dismissal).
const dismissOf = () => screen.getByTestId('bottom-sheet-modal').props.onDismiss as () => void;

async function importTicket() {
  jest.mocked(pickTicketFile).mockResolvedValue({ mimeType: 'application/pdf', dataBase64: 'JVBERi0=' });
  jest.mocked(extractTicket).mockResolvedValue(response);
  const dismissed = dismissOf();
  await fireEvent.press(screen.getByRole('button', { name: 'Wczytaj z pliku' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: /Rozumiem i akceptuję/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Wyślij' }));
  await waitFor(() => expect(extractTicket).toHaveBeenCalled());
  return dismissed;
}

beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(useIsOffline).mockReturnValue(false);
  await i18n.changeLanguage('pl');
});

describe('TicketImportFlow (existing trip)', () => {
  it('starts with the import sheet: file or photo only, no boarding-pass scan (D8)', async () => {
    await setup();
    expect(screen.getByRole('button', { name: 'Wczytaj z pliku' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Zeskanuj kartę pokładową' })).toBeNull();
    expect(screen.queryByText('Loty z biletu')).toBeNull();
  });

  it('shows the preview after the import sheet has dismissed, with duplicates marked', async () => {
    await setup();
    const dismissed = await importTicket();
    expect(screen.queryByRole('header', { name: 'Loty z biletu' })).toBeNull();
    await act(async () => dismissed());
    expect(await screen.findByRole('header', { name: 'Loty z biletu' })).toBeTruthy();
    expect(screen.getByText('Już w podróży')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dodaj loty (1)' })).toBeEnabled();
    expect(onDismissed).not.toHaveBeenCalled(); // the flow is still open
  });

  it('saves only the new leg, then reports the count and closes', async () => {
    await setup();
    const dismissed = await importTicket();
    await act(async () => dismissed());
    await fireEvent.press(await screen.findByRole('button', { name: 'Dodaj loty (1)' }));
    await waitFor(() => expect(onAdded).toHaveBeenCalledWith(1));
    expect(addSegments).toHaveBeenCalledWith({
      tripId: TRIP_ID,
      segments: [expect.objectContaining({ fromIata: 'DXB', toIata: 'BKK', flightNumber: 'EK372' })],
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('the import sheet dismissing without a next step reports the flow as dismissed', async () => {
    await setup();
    const dismissed = dismissOf();
    await act(async () => dismissed());
    expect(onDismissed).toHaveBeenCalledTimes(1);
  });
});
