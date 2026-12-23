import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { DateTimeField } from '@/components/DateTimeField.android';
import { inDeviceTimeZone } from '@/test/device-time-zone';

// The real @expo/ui picker; only its native Compose dialogs are faked.
jest.mock('@expo/ui/community/datetime-picker', () =>
  jest.requireActual('../../../node_modules/@expo/ui/src/community/datetime-picker/DateTimePicker.android'),
);

type DialogProps = { initialDate?: string; onDateSelected: (date: Date | null) => void };
const mockDialogs: { date?: DialogProps; time?: DialogProps } = {};
jest.mock('../../../node_modules/@expo/ui/src/jetpack-compose/DatePicker', () => ({
  DatePickerDialog: (props: DialogProps) => {
    mockDialogs.date = props;
    return null;
  },
  TimePickerDialog: (props: DialogProps) => {
    mockDialogs.time = props;
    return null;
  },
  DateTimePicker: () => null,
}));
jest.mock('../../../node_modules/@expo/ui/src/jetpack-compose/Host', () => ({
  Host: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('expo-localization', () => ({
  ...jest.requireActual('expo-localization'),
  getCalendars: () => [{ uses24hourClock: true }],
}));

const cases: [zone: string, start: string, pickDay: string, pickTime: string][] = [
  ['Europe/Warsaw', '2027-01-05T10:15', '2027-06-11', '10:15'],
  ['Europe/Warsaw', '2027-06-10T10:15', '2027-12-11', '10:15'],
  ['Europe/Warsaw', '2027-01-05T10:15', '2027-03-29', '09:00'],
  ['Europe/Warsaw', '2027-01-05T10:15', '2027-03-28', '02:30'],
  ['Europe/Warsaw', '2027-03-28T02:30', '2027-06-11', '08:00'],
  ['Europe/Warsaw', '2027-06-10T10:15', '2027-10-31', '02:30'],
  ['Europe/Warsaw', '2027-10-31T02:30', '2027-01-05', '23:45'],
  ['America/New_York', '2027-01-05T10:15', '2027-06-11', '10:15'],
  ['America/New_York', '2027-06-10T10:15', '2027-06-11', '10:15'],
  ['America/New_York', '2027-06-10T10:15', '2027-12-11', '10:15'],
  ['America/New_York', '2027-01-05T10:15', '2027-03-14', '02:30'],
  ['America/New_York', '2027-03-14T02:30', '2027-06-11', '08:00'],
  ['America/New_York', '2027-06-10T10:15', '2027-11-07', '01:30'],
  ['America/New_York', '2027-11-07T01:30', '2027-01-05', '23:45'],
  ['Asia/Tokyo', '2027-01-05T10:15', '2027-06-11', '10:15'],
];

describe('DateTimeField (Android) with the real @expo/ui picker', () => {
  it.each(cases)('%s: %s → %s %s', (zone, start, pickDay, pickTime) =>
    inDeviceTimeZone(zone, async () => {
      const onChange = jest.fn();
      await render(<DateTimeField label="Wylot" value={start} onChange={onChange} />);
      await fireEvent.press(screen.getByRole('button', { name: 'Wylot' }));
      // Material 3 opens on, and reports, UTC midnight of the day.
      expect(mockDialogs.date?.initialDate).toBe(`${start.slice(0, 10)}T00:00:00.000Z`);
      await act(async () => mockDialogs.date?.onDateSelected(new Date(`${pickDay}T00:00:00Z`)));
      // Like the Kotlin time dialog: the initial instant with hour and minute set in device time.
      const [hour, minute] = pickTime.split(':').map(Number);
      const time = new Date(mockDialogs.time?.initialDate ?? '');
      time.setHours(hour, minute);
      await act(async () => mockDialogs.time?.onDateSelected(time));
      expect(onChange).toHaveBeenCalledWith(`${pickDay}T${pickTime}`);
    }),
  );
});
