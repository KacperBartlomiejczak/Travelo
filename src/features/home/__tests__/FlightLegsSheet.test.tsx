import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/i18n';
import type { FlightSegment } from '@/schemas';

import { FlightLegsSheet } from '../FlightLegsSheet';

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const TRIP_ID = '0b9e7c4e-6a43-4c4b-9a55-2f6f0f7e1a01';

// WAW 22:00 (UTC+2) → DXB 06:00 next day (UTC+4), 6h; 2h 30m in DXB; DXB 08:30 → BKK 17:45 (UTC+7), 6h 15m.
const leg1: FlightSegment = {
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
const leg2: FlightSegment = {
  id: '22222222-2222-4222-8222-222222222222',
  tripId: TRIP_ID,
  direction: 'outbound',
  order: 1,
  fromIata: 'DXB',
  toIata: 'BKK',
  departAt: '2027-07-15T04:30:00Z',
  departTz: 'Asia/Dubai',
  arriveAt: '2027-07-15T10:45:00Z',
  arriveTz: 'Asia/Bangkok',
};

async function setup(segments: FlightSegment[] = [leg2, leg1]) {
  const onClose = jest.fn();
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <FlightLegsSheet label="Outbound" segments={segments} onClose={onClose} />
    </SafeAreaProvider>,
  );
  return { onClose };
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
});

describe('FlightLegsSheet', () => {
  it('is titled with the direction and the local day of the first departure', async () => {
    await setup();
    expect(screen.getByRole('header', { name: 'Outbound · Wed, Jul 14' })).toBeTruthy();
  });

  it('lists legs in order with airport-local times, duration and the next-day mark', async () => {
    await setup();
    const first = within(screen.getByTestId('flight-leg-0'));
    expect(first.getByText('EK180')).toBeTruthy();
    expect(first.getByText('WAW')).toBeTruthy();
    expect(first.getByText('22:00')).toBeTruthy();
    expect(first.getByText('DXB')).toBeTruthy();
    expect(first.getByText('06:00')).toBeTruthy();
    expect(first.getByText('+1')).toBeTruthy();
    expect(first.getByText('6h 00m')).toBeTruthy();

    const second = within(screen.getByTestId('flight-leg-1'));
    expect(second.getByText('08:30')).toBeTruthy();
    expect(second.getByText('BKK')).toBeTruthy();
    expect(second.getByText('17:45')).toBeTruthy();
    expect(second.getByText('6h 15m')).toBeTruthy();
    expect(second.queryByText('+1')).toBeNull();
    expect(second.queryByText(/EK/)).toBeNull();

    const ids = screen.getAllByTestId(/^flight-leg-/).map((node) => node.props.testID);
    expect(ids).toEqual(['flight-leg-0', 'flight-leg-1']);
  });

  it('shows one layover label between legs, none for a single leg', async () => {
    await setup();
    expect(screen.getAllByText('2h 30m layover in DXB')).toHaveLength(1);
    await setup([leg1]);
    expect(screen.queryByText(/layover/)).toBeNull();
  });

  it('calls onClose from the close button', async () => {
    const { onClose } = await setup();
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });
});
