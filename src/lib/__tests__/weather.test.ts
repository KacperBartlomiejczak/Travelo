import { forecastDays } from '../weather';

describe('forecastDays', () => {
  it.each(['CN', 'CU', 'IR', 'KP', 'SY', 'VN'])('is 0 where Google has no data (%s)', (cc) => {
    expect(forecastDays(cc)).toBe(0);
  });
  it.each(['JP', 'KR'])('is 3 for %s', (cc) => expect(forecastDays(cc)).toBe(3));
  it.each(['PL', 'US', 'PT'])('is 10 elsewhere (%s)', (cc) => expect(forecastDays(cc)).toBe(10));
});
