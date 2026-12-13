import { useState } from 'react';
import { fireEvent, render, within } from '@testing-library/react-native';

import { lightTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { SegmentCard } from '../SegmentCard';
import type { SegmentDraft } from '../draft';

jest.mock('@expo/ui/community/datetime-picker', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    DateTimePicker: (props: { value: Date; onValueChange: (e: object, d: Date) => void }) => (
      <Pressable testID="picker" onPress={() => props.onValueChange({}, new Date(Date.UTC(2026, 10, 2, 10, 15)))}>
        <Text>{`picker ${props.value.toISOString()}`}</Text>
      </Pressable>
    ),
  };
});

const mockDateTimeField = jest.fn((_props: { label: string; suggested?: string }) => null);
let mockHideExternalPicker = false;
jest.mock('@/components/DateTimeField', () => {
  const actual = jest.requireActual('@/components/DateTimeField');
  const ActualDateTimeField = actual.DateTimeField;
  function SpyDateTimeField(props: Record<string, unknown>) {
    mockDateTimeField(props as { label: string; suggested?: string });
    return <ActualDateTimeField {...props} />;
  }
  Object.defineProperty(SpyDateTimeField, 'Picker', {
    get: () => (mockHideExternalPicker ? undefined : ActualDateTimeField.Picker),
  });
  return { DateTimeField: SpyDateTimeField };
});
jest.mock('@/components/AirportField', () => ({ AirportField: () => null }));

const base: SegmentDraft = { key: 'a', fromIata: '', toIata: '', departTz: '', arriveTz: '', departAt: '', arriveAt: '' };

function StatefulSegmentCard({ initial = base, suggestedDeparture }: { initial?: SegmentDraft; suggestedDeparture?: string }) {
  const [segment, setSegment] = useState(initial);
  return <SegmentCard testID="segment-card" segment={segment} onChange={setSegment} errors={{}} suggestedDeparture={suggestedDeparture} />;
}

beforeEach(() => {
  mockHideExternalPicker = false;
});

async function suggestions(segment: SegmentDraft, suggestedDeparture?: string) {
  mockDateTimeField.mockClear();
  await render(<SegmentCard title="Lot" segment={segment} onChange={jest.fn()} errors={{}} suggestedDeparture={suggestedDeparture} />);
  const byLabel = (label: string) => mockDateTimeField.mock.calls.find(([props]) => props.label === label)?.[0].suggested;
  return { departure: byLabel('newTrip.flights.departAt'), arrival: byLabel('newTrip.flights.arriveAt') };
}

describe('SegmentCard time suggestions', () => {
  it('opens both pickers on the ticket date when the ticket gave a date but no times', async () => {
    const result = await suggestions({ ...base, suggestedDate: '2026-12-05' }, '2026-12-01T09:00');
    expect(result).toEqual({ departure: '2026-12-05T12:00', arrival: '2026-12-05T12:00' });
  });

  it('suggests the arrival from the departure once it is set', async () => {
    const result = await suggestions({ ...base, suggestedDate: '2026-12-05', departAt: '2026-12-05T08:30' });
    expect(result.arrival).toBe('2026-12-05T08:30');
  });

  it('keeps the previous segment arrival as the departure suggestion without a ticket date', async () => {
    const result = await suggestions(base, '2026-12-01T09:00');
    expect(result).toEqual({ departure: '2026-12-01T09:00', arrival: undefined });
  });
});

describe('SegmentCard layout (alpine-redesign 2A)', () => {
  it('has no title row without a title, and puts departure and arrival side by side 12 dp apart', async () => {
    const { queryByText, getByTestId } = await render(<SegmentCard segment={base} onChange={jest.fn()} errors={{}} />);
    expect(queryByText('newTrip.flights.remove')).toBeNull();
    expect(getByTestId('segment-times')).toHaveStyle({ flexDirection: 'row', gap: 12 });
  });

  it('separates field groups by layout.formFieldGap (16dp)', async () => {
    const { getByTestId } = await render(<SegmentCard testID="seg" segment={base} onChange={jest.fn()} errors={{}} />);
    expect(getByTestId('seg')).toHaveStyle({ gap: tokens.layout.formFieldGap });
  });

  it('shows the title and the remove button when given', async () => {
    const { getByText } = await render(<SegmentCard title="Odcinek 2" segment={base} onChange={jest.fn()} errors={{}} onRemove={jest.fn()} />);
    expect(getByText('Odcinek 2')).toBeTruthy();
    expect(getByText('newTrip.flights.remove')).toBeTruthy();
  });

  it('sets minWidth: 0 on both flex: 1 time column wrappers', async () => {
    const { getByTestId } = await render(<SegmentCard segment={base} onChange={jest.fn()} errors={{}} />);
    const columns = getByTestId('segment-times').children;
    expect(columns).toHaveLength(2);
    for (const column of columns) {
      expect(column).toHaveStyle({ flex: 1, minWidth: 0 });
    }
  });

  it('renders the open picker full-width below segment-times (not inside the narrow column) and closes on a second tap', async () => {
    const { getByRole, getByTestId, queryByTestId } = await render(<StatefulSegmentCard suggestedDeparture="2026-11-01T12:00" />);

    await fireEvent.press(getByRole('button', { name: 'newTrip.flights.departAt' }));

    expect(within(getByTestId('segment-times')).queryByTestId('picker')).toBeNull();
    const pickerContainer = getByTestId('segment-time-picker');
    expect(within(pickerContainer).getByTestId('picker')).toBeTruthy();
    expect(pickerContainer).toHaveStyle({
      width: '100%',
      backgroundColor: lightTheme.surfaceSecondary,
      borderRadius: tokens.radii.md,
      padding: tokens.spacing[3],
      gap: tokens.spacing[1],
    });
    expect(pickerContainer.props.accessibilityLabel).toBe('newTrip.flights.departAt');
    expect(within(pickerContainer).getByText('newTrip.flights.departAt')).toHaveStyle({
      ...tokens.typography.scale.label,
      color: lightTheme.textSecondary,
    });

    const rootChildren = getByTestId('segment-card').children;
    const timesIndex = rootChildren.findIndex((child) => typeof child !== 'string' && child.props.testID === 'segment-times');
    const pickerIndex = rootChildren.findIndex((child) => typeof child !== 'string' && child.props.testID === 'segment-time-picker');
    expect(timesIndex).toBeGreaterThanOrEqual(0);
    expect(pickerIndex).toBe(timesIndex + 1);

    await fireEvent.press(getByRole('button', { name: 'newTrip.flights.departAt' }));
    expect(queryByTestId('picker')).toBeNull();
  });

  it('closes the previous picker when opening the other time field', async () => {
    const onChange = jest.fn();
    function Controlled() {
      const [segment, setSegment] = useState(base);
      return (
        <SegmentCard
          testID="segment-card"
          segment={segment}
          onChange={(next) => {
            onChange(next);
            setSegment(next);
          }}
          errors={{}}
          suggestedDeparture="2026-11-01T12:00"
        />
      );
    }
    const { getAllByTestId, getByRole, getByTestId } = await render(<Controlled />);

    await fireEvent.press(getByRole('button', { name: 'newTrip.flights.departAt' }));
    expect(getAllByTestId('picker')).toHaveLength(1);
    expect(getByRole('button', { name: 'newTrip.flights.departAt' }).props.accessibilityState).toEqual({ expanded: true });
    expect(getByTestId('segment-time-picker').props.accessibilityLabel).toBe('newTrip.flights.departAt');
    expect(within(getByTestId('segment-time-picker')).getByText('newTrip.flights.departAt')).toBeTruthy();

    await fireEvent.press(getByRole('button', { name: 'newTrip.flights.arriveAt' }));
    expect(getAllByTestId('picker')).toHaveLength(1);
    expect(getByRole('button', { name: 'newTrip.flights.departAt' }).props.accessibilityState).toEqual({ expanded: false });
    expect(getByRole('button', { name: 'newTrip.flights.arriveAt' }).props.accessibilityState).toEqual({ expanded: true });
    expect(getByTestId('segment-time-picker').props.accessibilityLabel).toBe('newTrip.flights.arriveAt');
    expect(within(getByTestId('segment-time-picker')).getByText('newTrip.flights.arriveAt')).toBeTruthy();
    expect(within(getByTestId('segment-time-picker')).queryByText('newTrip.flights.departAt')).toBeNull();

    await fireEvent.press(getByTestId('picker'));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ arriveAt: '2026-11-02T10:15' }));
  });

  it('does not crash or render an external picker container when DateTimeField has no Picker (Android/Web)', async () => {
    mockHideExternalPicker = true;
    const { getByRole, queryByTestId } = await render(<StatefulSegmentCard />);
    await fireEvent.press(getByRole('button', { name: 'newTrip.flights.departAt' }));
    expect(queryByTestId('segment-time-picker')).toBeNull();
  });
});
