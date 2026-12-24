import {
  GoogleForecastHoursSchema,
  WeatherErrorSchema,
  WeatherHourSchema,
  WeatherRequestSchema,
  WeatherResponseSchema,
} from '../weather';

const hour = {
  time: '2026-12-24T15:00:00+01:00',
  temperatureC: 4.5,
  feelsLikeC: 1,
  condition: 'partly_cloudy',
  isDaytime: true,
  rainChance: 30,
};

const googleHour = {
  displayDateTime: { year: 2025, month: 2, day: 5, hours: 15, utcOffset: '-28800s' },
  isDaytime: true,
  weatherCondition: {
    iconBaseUri: 'https://maps.gstatic.com/weather/v1/sunny',
    description: { text: 'Sunny', languageCode: 'en' },
    type: 'CLEAR',
  },
  temperature: { degrees: 12.7, unit: 'CELSIUS' },
  feelsLikeTemperature: { degrees: 12, unit: 'CELSIUS' },
  precipitation: { probability: { percent: 0, type: 'RAIN' }, qpf: { quantity: 0, unit: 'MILLIMETERS' } },
};

describe('WeatherRequestSchema', () => {
  it('accepts a date or null', () => {
    expect(WeatherRequestSchema.safeParse({ airport: 'WAW', date: '2026-12-25' }).success).toBe(true);
    expect(WeatherRequestSchema.safeParse({ airport: 'WAW', date: null }).success).toBe(true);
  });
  it('rejects bad IATA and bad date', () => {
    expect(WeatherRequestSchema.safeParse({ airport: 'waw', date: null }).success).toBe(false);
    expect(WeatherRequestSchema.safeParse({ airport: 'WAW', date: '2026-13-01' }).success).toBe(false);
  });
});

describe('WeatherHourSchema', () => {
  it('accepts a valid hour', () => {
    expect(WeatherHourSchema.safeParse(hour).success).toBe(true);
  });
  it.each([
    ['temperature too high', { temperatureC: 61 }],
    ['temperature too low', { temperatureC: -91 }],
    ['feels-like too high', { feelsLikeC: 91 }],
    ['feels-like too low', { feelsLikeC: -121 }],
    ['rain chance over 100', { rainChance: 101 }],
    ['negative rain chance', { rainChance: -1 }],
    ['non-integer rain chance', { rainChance: 12.5 }],
    ['unknown condition', { condition: 'fog' }],
    ['time without offset', { time: '2026-12-24T15:00:00' }],
  ])('rejects %s', (_, patch) => {
    expect(WeatherHourSchema.safeParse({ ...hour, ...patch }).success).toBe(false);
  });
});

describe('WeatherResponseSchema', () => {
  const fetchedAt = '2026-12-24T12:00:00Z';
  it('accepts 1 and 24 hours', () => {
    expect(WeatherResponseSchema.safeParse({ hours: [hour], fetchedAt }).success).toBe(true);
    expect(WeatherResponseSchema.safeParse({ hours: Array(24).fill(hour), fetchedAt }).success).toBe(true);
  });
  it('rejects 0 and 25 hours', () => {
    expect(WeatherResponseSchema.safeParse({ hours: [], fetchedAt }).success).toBe(false);
    expect(WeatherResponseSchema.safeParse({ hours: Array(25).fill(hour), fetchedAt }).success).toBe(false);
  });
});

describe('WeatherErrorSchema', () => {
  it('accepts known codes and rejects unknown', () => {
    for (const error of ['invalid_input', 'unauthorized', 'limit_reached', 'upstream_failed']) {
      expect(WeatherErrorSchema.safeParse({ error }).success).toBe(true);
    }
    expect(WeatherErrorSchema.safeParse({ error: 'boom' }).success).toBe(false);
  });
});

describe('GoogleForecastHoursSchema', () => {
  it('parses the documented hour and strips extra fields', () => {
    const parsed = GoogleForecastHoursSchema.parse({ forecastHours: [googleHour], timeZone: { id: 'X' } });
    expect(parsed).toEqual({
      forecastHours: [
        {
          displayDateTime: { year: 2025, month: 2, day: 5, hours: 15, utcOffset: '-28800s' },
          isDaytime: true,
          weatherCondition: { type: 'CLEAR' },
          temperature: { degrees: 12.7 },
          feelsLikeTemperature: { degrees: 12 },
          precipitation: { probability: { percent: 0 } },
        },
      ],
    });
  });
  it('accepts an optional nextPageToken', () => {
    expect(GoogleForecastHoursSchema.parse({ forecastHours: [googleHour], nextPageToken: 'abc' }).nextPageToken).toBe('abc');
  });
  it('fills omitted protobuf default values', () => {
    const parsed = GoogleForecastHoursSchema.parse({
      forecastHours: [
        {
          displayDateTime: { year: 2025, month: 2, day: 5 },
          weatherCondition: { type: 'CLOUDY' },
          temperature: {},
          feelsLikeTemperature: {},
          precipitation: { probability: {} },
        },
      ],
    });
    expect(parsed.forecastHours[0]).toEqual({
      displayDateTime: { year: 2025, month: 2, day: 5, hours: 0, utcOffset: '0s' },
      isDaytime: false,
      weatherCondition: { type: 'CLOUDY' },
      temperature: { degrees: 0 },
      feelsLikeTemperature: { degrees: 0 },
      precipitation: { probability: { percent: 0 } },
    });
  });
  it.each(['-8h', '19800', '1.5s', ''])('rejects malformed utcOffset %p', (utcOffset) => {
    const bad = { ...googleHour, displayDateTime: { ...googleHour.displayDateTime, utcOffset } };
    expect(GoogleForecastHoursSchema.safeParse({ forecastHours: [bad] }).success).toBe(false);
  });
  it.each(['temperature', 'weatherCondition', 'displayDateTime'])('rejects a missing %s', (key) => {
    const bad: Record<string, unknown> = { ...googleHour };
    delete bad[key];
    expect(GoogleForecastHoursSchema.safeParse({ forecastHours: [bad] }).success).toBe(false);
  });
});
