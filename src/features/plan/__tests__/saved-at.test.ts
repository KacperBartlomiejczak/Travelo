import { formatSavedAt } from '../saved-at';

describe('formatSavedAt', () => {
  const now = new Date(2026, 11, 22, 16, 0);
  const at = (date: Date, locale: string) => formatSavedAt(date.toISOString(), locale, now);

  it('gives the time only for today, the date for this year and the year for another one', () => {
    expect(at(new Date(2026, 11, 22, 14, 30), 'pl')).toEqual({ today: true, when: '14:30' });
    expect(at(new Date(2026, 11, 22, 14, 30), 'en')).toEqual({ today: true, when: '2:30 PM' });
    expect(at(new Date(2026, 0, 5, 9, 5), 'pl')).toEqual({ today: false, when: '5 sty, 9:05' });
    expect(at(new Date(2025, 11, 22, 14, 30), 'en')).toEqual({ today: false, when: 'Dec 22, 2025, 2:30 PM' });
  });

  // Built from local fields, so these hold in any zone; east or west of UTC a UTC-based day fails one of them.
  // process.env.TZ does not reach Node from here: the suite is also run with TZ=Pacific/Auckland / America/Los_Angeles.
  it('changes the day at the midnight of the phone', () => {
    const justAfterMidnight = new Date(2026, 11, 22, 0, 10);
    const lateEvening = new Date(2026, 11, 22, 23, 50);
    expect(formatSavedAt(new Date(2026, 11, 21, 23, 50).toISOString(), 'pl', justAfterMidnight)).toEqual({ today: false, when: '21 gru, 23:50' });
    expect(formatSavedAt(justAfterMidnight.toISOString(), 'pl', lateEvening)).toEqual({ today: true, when: '0:10' });
    expect(formatSavedAt(lateEvening.toISOString(), 'pl', lateEvening)).toEqual({ today: true, when: '23:50' });
  });

  it('uses a 24-hour clock and day before month in Indonesian', () => {
    expect(at(new Date(2026, 11, 22, 14, 30), 'id').when).toMatch(/^14\D30$/);
    expect(at(new Date(2026, 0, 5, 9, 5), 'id').when).toMatch(/^5 Jan\D+0?9\D05$/);
  });
});
