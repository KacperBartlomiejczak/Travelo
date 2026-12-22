import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useSaveExpense } from '@/hooks/useExpenses';
import i18n from '@/i18n';
import { useIsOffline } from '@/providers/BudgetSync';
import type { TripOverview } from '@/schemas';
import { inDeviceTimeZone } from '@/test/device-time-zone';

import { ExpenseSheet } from '../ExpenseSheet';

jest.mock('@/hooks/useExpenses');
jest.mock('@/providers/BudgetSync', () => ({ ...jest.requireActual('@/providers/BudgetSync'), useIsOffline: jest.fn() }));

// Android: the real @expo/ui picker with only its native Compose dialogs faked. iOS: a plain stand-in that records its props.
type DialogProps = { initialDate?: string; onDateSelected: (date: Date | null) => void };
const mockDialog: { current?: DialogProps } = {};
const mockIos: { props?: { value: Date; timeZoneName?: string; onValueChange: (e: object, d: Date | undefined) => void } } = {};
jest.mock('@expo/ui/community/datetime-picker', () => {
  const { Platform: Os, Pressable: Press } = jest.requireActual('react-native');
  const android = jest.requireActual('../../../../node_modules/@expo/ui/src/community/datetime-picker/DateTimePicker.android');
  return {
    DateTimePicker: (props: { value: Date; timeZoneName?: string; onValueChange: (e: object, d: Date | undefined) => void }) => {
      if (Os.OS === 'android') return <android.DateTimePicker {...props} />;
      mockIos.props = props;
      return <Press testID="ios-picker" />;
    },
  };
});
jest.mock('../../../../node_modules/@expo/ui/src/jetpack-compose/DatePicker', () => ({
  DatePickerDialog: (props: DialogProps) => {
    mockDialog.current = props;
    return null;
  },
  TimePickerDialog: () => null,
  DateTimePicker: () => null,
}));
jest.mock('../../../../node_modules/@expo/ui/src/jetpack-compose/Host', () => ({
  Host: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('expo-localization', () => ({
  ...jest.requireActual('expo-localization'),
  getCalendars: () => [{ uses24hourClock: true }],
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const TRIP_ID = '0b9e7c4e-6a43-4c4b-9a55-2f6f0f7e1a01';
const overview: TripOverview = {
  trip: {
    id: TRIP_ID,
    ownerId: '11111111-1111-4111-8111-111111111111',
    name: 'Warszawa → Bangkok',
    coverImageUri: 'preset:auckland',
    destination: 'BKK',
    startDate: '2027-01-01',
    endDate: '2027-12-31',
    baseCurrency: 'PLN',
    dailyBudget: { amountMinor: 10000, currency: 'PLN' },
    createdAt: '2026-10-04T12:00:00.000Z',
    budgetUpdatedAt: '2026-10-04T12:00:00.000Z',
    travellerCount: 1,
  },
  members: [],
  segments: [],
};

const mutate = jest.fn();
async function openDateField(today: string) {
  // Cast: the full mutation result type is huge; the sheet reads only `mutate` and `isPending`.
  jest.mocked(useSaveExpense).mockReturnValue({ mutate, isPending: false } as never);
  jest.mocked(useIsOffline).mockReturnValue(false);
  const { useExpenseWriter, useDeleteExpense } = jest.requireMock('@/hooks/useExpenses');
  useExpenseWriter.mockReturnValue({ isOwner: true, ownMemberId: null });
  useDeleteExpense.mockReturnValue({ mutate: jest.fn(), isPending: false });
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ExpenseSheet visible overview={overview} expense={null} today={today} onClose={jest.fn()} onSaved={jest.fn()} />
    </SafeAreaProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Data' }));
}

beforeEach(async () => {
  jest.clearAllMocks();
  mockDialog.current = undefined;
  mockIos.props = undefined;
  await i18n.changeLanguage('pl');
});

const cases: [zone: string, start: string, pick: string][] = [
  ['Europe/Warsaw', '2027-01-05', '2027-06-11'],
  ['Europe/Warsaw', '2027-06-10', '2027-12-11'],
  ['Europe/Warsaw', '2027-01-05', '2027-03-28'],
  ['Europe/Warsaw', '2027-01-05', '2027-03-29'],
  ['Europe/Warsaw', '2027-06-10', '2027-10-31'],
  ['America/New_York', '2027-06-10', '2027-06-11'],
  ['America/New_York', '2027-01-05', '2027-06-11'],
  ['America/New_York', '2027-01-05', '2027-03-14'],
  ['America/New_York', '2027-06-10', '2027-11-07'],
  ['Asia/Tokyo', '2027-01-05', '2027-06-11'],
];

describe('ExpenseSheet date field (Android) with the real @expo/ui picker', () => {
  it.each(cases)('%s: %s → %s', (zone, start, pick) =>
    inDeviceTimeZone(zone, async () => {
      const os = jest.replaceProperty(Platform, 'OS', 'android');
      try {
        await openDateField(start);
        // Material 3 opens on, and reports, UTC midnight of the day.
        expect(mockDialog.current?.initialDate).toBe(`${start}T00:00:00.000Z`);
        await act(async () => mockDialog.current?.onDateSelected(new Date(`${pick}T00:00:00Z`)));
        const shown = new Intl.DateTimeFormat('pl', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${pick}T00:00:00Z`));
        expect(screen.getByRole('button', { name: 'Data' })).toHaveTextContent(shown);
        // The saved expense carries the picked day.
        await fireEvent.changeText(screen.getByLabelText('Kwota'), '12');
        await fireEvent.press(screen.getByRole('checkbox', { name: 'Inne' }));
        await fireEvent.changeText(screen.getByLabelText('Nazwa'), 'Pamiątka');
        await fireEvent.press(screen.getByRole('button', { name: 'Zapisz wydatek' }));
        expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ input: expect.objectContaining({ spentOn: pick }) }), expect.anything());
      } finally {
        os.restore();
      }
    }),
  );
});

describe('ExpenseSheet date field (iOS) keeps UTC', () => {
  it('America/New_York: the picker gets UTC midnight and a UTC midnight result is that day', () =>
    inDeviceTimeZone('America/New_York', async () => {
      await openDateField('2027-06-10');
      expect(mockIos.props?.value.toISOString()).toBe('2027-06-10T00:00:00.000Z');
      expect(mockIos.props?.timeZoneName).toBe('UTC');
      await act(async () => mockIos.props?.onValueChange({}, new Date('2027-06-11T00:00:00Z')));
      expect(screen.getByRole('button', { name: 'Data' })).toHaveTextContent('11 cze 2027');
    }));
});
