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

// BKK 18:00 (UTC+7) → WAW 23:00 same day (UTC+2), 10h.
const back: FlightSegment = {
  id: '33333333-3333-4333-8333-333333333333',
  tripId: TRIP_ID,
  direction: 'return',
  order: 0,
  fromIata: 'BKK',
  toIata: 'WAW',
  departAt: '2027-07-28T11:00:00Z',
  departTz: 'Asia/Bangkok',
  arriveAt: '2027-07-28T21:00:00Z',
  arriveTz: 'Europe/Warsaw',
};

async function setup(segments: FlightSegment[] = [back, leg2, leg1], visible = true) {
  const onClose = jest.fn();
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <FlightLegsSheet visible={visible} segments={segments} onClose={onClose} />
    </SafeAreaProvider>,
  );
  return { onClose };
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
});

describe('FlightLegsSheet', () => {
  it('is titled Flights with an outbound then a return section headed by the local day of the first departure', async () => {
    await setup();
    expect(screen.getByRole('header', { name: 'Flights' })).toBeTruthy();
    const headers = screen.getAllByRole('header').map((node) => node.props.children);
    expect(headers.slice(-2)).toEqual(['Outbound · Wed, Jul 14', 'Return · Wed, Jul 28']);
    const back = within(screen.getByTestId('flight-leg-return-0'));
    expect(back.getByText('18:00')).toBeTruthy();
    expect(back.getByText('23:00')).toBeTruthy();
    expect(back.getByText('10h 00m')).toBeTruthy();
  });

  it('shows only the outbound section when there is no return', async () => {
    await setup([leg1, leg2]);
    expect(screen.getByRole('header', { name: 'Outbound · Wed, Jul 14' })).toBeTruthy();
    expect(screen.queryByText(/^Return/)).toBeNull();
    expect(screen.queryByTestId('flight-leg-return-0')).toBeNull();
  });

  it('lists legs in order with airport-local times, duration and the next-day mark', async () => {
    await setup();
    const first = within(screen.getByTestId('flight-leg-outbound-0'));
    expect(first.getByText('EK180')).toBeTruthy();
    expect(first.getByText('WAW')).toBeTruthy();
    expect(first.getByText('22:00')).toBeTruthy();
    expect(first.getByText('DXB')).toBeTruthy();
    expect(first.getByText('06:00')).toBeTruthy();
    expect(first.getByText('+1')).toBeTruthy();
    expect(first.getByText('6h 00m')).toBeTruthy();

    const second = within(screen.getByTestId('flight-leg-outbound-1'));
    expect(second.getByText('08:30')).toBeTruthy();
    expect(second.getByText('BKK')).toBeTruthy();
    expect(second.getByText('17:45')).toBeTruthy();
    expect(second.getByText('6h 15m')).toBeTruthy();
    expect(second.queryByText('+1')).toBeNull();
    expect(second.queryByText(/EK/)).toBeNull();

    const ids = screen.getAllByTestId(/^flight-leg-/).map((node) => node.props.testID);
    expect(ids).toEqual(['flight-leg-outbound-0', 'flight-leg-outbound-1', 'flight-leg-return-0']);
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
