import {
  androidDateValue,
  androidPickedDay,
  androidResultToLocal,
  androidTimeValue,
  formatDateRange,
  formatLocalDateTime,
  formatLocalShort,
  fromPickerDate,
  toPickerDate,
} from '@/lib/date-time';
import { inDeviceTimeZone } from '@/test/device-time-zone';

describe('formatLocalDateTime', () => {
  it('formats an airport-local time for the UI language, without shifting time zones', () => {
    expect(formatLocalDateTime('2026-11-02T10:15', 'pl')).toBe('2 lis 2026, 10:15');
    expect(formatLocalDateTime('2026-11-02T10:15', 'en')).toBe('Nov 2, 2026, 10:15 AM');
  });
});

describe('iOS picker conversion (picker shown in UTC)', () => {
  it('round-trips any wall clock, whatever the device time zone', () => {
    for (const zone of ['Europe/Warsaw', 'America/Los_Angeles', 'Asia/Jakarta', 'UTC']) {
      inDeviceTimeZone(zone, () => {
        expect(fromPickerDate(toPickerDate('2026-11-02T23:05'))).toBe('2026-11-02T23:05');
        // 02:30 on 29 Mar 2026 does not exist in Warsaw (DST starts) but is a real time in Bangkok.
        expect(fromPickerDate(toPickerDate('2026-03-29T02:30'))).toBe('2026-03-29T02:30');
      });
    }
  });
});

describe('Android dialogs', () => {
  it('really switches the device time zone', () => {
    inDeviceTimeZone('Asia/Tokyo', () => {
      expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('Asia/Tokyo');
    });
  });

  it('passes the day as local noon and reads the date dialog result as a local day', () => {
    inDeviceTimeZone('America/Los_Angeles', () => {
      const value = androidDateValue('2026-11-02T10:15');
      expect([value.getFullYear(), value.getMonth(), value.getDate(), value.getHours(), value.getMinutes()]).toEqual([2026, 10, 2, 12, 0]);
      expect(androidDateValue('2026-11-02').getTime()).toBe(value.getTime());
      // @expo/ui returns the chosen day as a local date (keeping the value's time); the time dialog a device-local time.
      const pickedDay = new Date(2026, 10, 2, 12);
      const pickedTime = new Date(2000, 0, 1, 10, 15);
      expect(androidPickedDay(pickedDay)).toBe('2026-11-02');
      expect(androidResultToLocal(pickedDay, pickedTime)).toBe('2026-11-02T10:15');
    });
  });

  it('gives the time dialog the wall clock on a day without a DST change', () => {
    inDeviceTimeZone('Europe/Warsaw', () => {
      const value = androidTimeValue('2026-03-29T02:30');
      expect([value.getFullYear(), value.getMonth(), value.getDate(), value.getHours(), value.getMinutes()]).toEqual([2000, 0, 1, 2, 30]);
    });
  });
});

describe('formatLocalShort', () => {
  it('shows day, month and time without the year, with idiomatic hours', () => {
    expect(formatLocalShort('2026-11-02T22:00', 'pl')).toBe('2 lis, 22:00');
    expect(formatLocalShort('2026-11-03T06:30', 'pl')).toBe('3 lis, 6:30');
    expect(formatLocalShort('2026-11-03T06:30', 'en')).toBe('Nov 3, 6:30 AM');
  });
});

describe('formatDateRange', () => {
  it('shows both years when the trip crosses New Year', () => {
    expect(formatDateRange('2026-12-28', '2027-01-03', 'pl')).toBe('28 gru 2026 – 3 sty 2027');
  });

  it('shows the first and last day with the year once', () => {
    expect(formatDateRange('2026-11-03', '2026-11-15', 'pl')).toBe('3 lis – 15 lis 2026');
    expect(formatDateRange('2026-11-03', '2026-11-15', 'en')).toBe('Nov 3 – Nov 15, 2026');
  });
});

describe('Indonesian dates and times', () => {
  it('orders day before month and uses a 24-hour clock', () => {
    expect(formatLocalShort('2026-11-02T22:00', 'id')).toMatch(/^2 Nov\D+22\D00$/);
    expect(formatLocalDateTime('2026-11-02T22:00', 'id')).toMatch(/^2 Nov 2026\D+22\D00$/);
    expect(formatDateRange('2026-11-03', '2026-11-15', 'id')).toBe('3 Nov – 15 Nov 2026');
  });
});
