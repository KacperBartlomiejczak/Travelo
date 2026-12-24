import { isoToLocal } from '../../../../src/lib/time';
import type { Airport } from '../../../../src/schemas/airport';
import type { GoogleForecastHours } from '../../../../src/schemas/weather';
import { WeatherResponseSchema } from '../../../../src/schemas/weather';
import {
  conditionOf,
  handleWeather,
  offsetOf,
  WEATHER_PER_DAY,
  WeatherUpstreamError,
  type ForecastQuery,
  type WeatherPorts,
} from '../handler';

const airport = (iata: string, countryCode: string, timezone: string): Airport => ({
  iata,
  name: `${iata} Airport`,
  city: iata,
  countryCode,
  timezone,
  currency: 'EUR',
  large: true,
  latitude: 38.77,
  longitude: -9.13,
});
const AIRPORTS = [
  airport('LIS', 'PT', 'Europe/Lisbon'),
  airport('LAX', 'US', 'America/Los_Angeles'),
  airport('HND', 'JP', 'Asia/Tokyo'),
  airport('PEK', 'CN', 'Asia/Shanghai'),
  airport('SGN', 'VN', 'Asia/Ho_Chi_Minh'),
  airport('DEL', 'IN', 'Asia/Kolkata'),
  airport('KTM', 'NP', 'Asia/Kathmandu'),
  airport('WAW', 'PL', 'Europe/Warsaw'),
];

// 2026-12-24 10:30 in Lisbon (UTC+0 in winter).
const NOW = new Date('2026-12-24T10:30:00Z');

type GHour = GoogleForecastHours['forecastHours'][number];
const gHour = (date: string, hours: number, over: { utcOffset?: string; type?: string } = {}): GHour => {
  const [year, month, day] = date.split('-').map(Number);
  return {
    displayDateTime: { year, month, day, hours, utcOffset: over.utcOffset ?? '0s' },
    isDaytime: hours >= 8 && hours < 17,
    weatherCondition: { type: over.type ?? 'CLEAR' },
    temperature: { degrees: 15 },
    feelsLikeTemperature: { degrees: 14 },
    precipitation: { probability: { percent: 20.4 } },
  };
};
/** Consecutive hours from `date` `startHour`, in pages of 24 with tokens between them. */
function pagesFrom(date: string, startHour: number, count: number, utcOffset = '0s'): GoogleForecastHours[] {
  const hours: GHour[] = [];
  let t = Date.parse(`${date}T00:00:00Z`) + startHour * 3_600_000;
  for (let i = 0; i < count; i++, t += 3_600_000) {
    const d = new Date(t).toISOString();
    hours.push(gHour(d.slice(0, 10), Number(d.slice(11, 13)), { utcOffset }));
  }
  const pages: GoogleForecastHours[] = [];
  for (let i = 0; i < hours.length; i += 24) pages.push({ forecastHours: hours.slice(i, i + 24), nextPageToken: `t${i / 24 + 1}` });
  delete pages[pages.length - 1].nextPageToken;
  return pages;
}

/** Consecutive hours from the UTC hour `startUtc`, labelled in `timeZone` with its real offsets. */
function zonePages(startUtc: string, count: number, timeZone: string, perPage = 24): GoogleForecastHours[] {
  const hours: GHour[] = [];
  for (let i = 0; i < count; i++) {
    const utc = Date.parse(startUtc) + i * 3_600_000;
    const local = isoToLocal(new Date(utc).toISOString(), timeZone);
    const offsetS = (Date.parse(`${local}:00Z`) - utc) / 1000;
    hours.push(gHour(local.slice(0, 10), Number(local.slice(11, 13)), { utcOffset: `${offsetS}s` }));
  }
  const pages: GoogleForecastHours[] = [];
  for (let i = 0; i < hours.length; i += perPage) {
    pages.push({ forecastHours: hours.slice(i, i + perPage), nextPageToken: `t${i / perPage + 1}` });
  }
  delete pages[pages.length - 1].nextPageToken;
  return pages;
}

function makePorts(pages: GoogleForecastHours[] = pagesFrom('2026-12-24', 10, 24), overrides: Partial<WeatherPorts> = {}) {
  const calls: string[] = [];
  const queries: ForecastQuery[] = [];
  const signals: AbortSignal[] = [];
  const ports: WeatherPorts = {
    airports: AIRPORTS,
    now: () => NOW,
    authenticate: async () => {
      calls.push('authenticate');
      return { kind: 'user', id: 'u1' };
    },
    consumeQuota: async (_userId, limit) => {
      calls.push(`consume:${limit}`);
      return 5;
    },
    refundQuota: async () => {
      calls.push('refund');
    },
    forecastPage: async (query, signal) => {
      calls.push('page');
      queries.push(query);
      signals.push(signal);
      const page = pages[queries.length - 1];
      if (!page) throw new Error('no more fixture pages');
      return page;
    },
    ...overrides,
  };
  return { ports, calls, queries, signals };
}

const req = (body: unknown = { airport: 'LIS', date: null }, over: Partial<Parameters<typeof handleWeather>[0]> = {}) => ({
  method: 'POST',
  authorization: 'Bearer jwt',
  body,
  ...over,
});

const hoursOf = (res: Awaited<ReturnType<typeof handleWeather>>) => {
  expect(res.status).toBe(200);
  return WeatherResponseSchema.parse(res.body).hours.map((h) => h.time);
};

describe('handleWeather', () => {
  afterEach(() => jest.restoreAllMocks());

  it('rejects non-POST with 405', async () => {
    const { ports, calls } = makePorts();
    expect(await handleWeather(req(undefined, { method: 'GET' }), ports)).toEqual({ status: 405, body: { error: 'invalid_input' } });
    expect(calls).toEqual([]);
  });

  it.each([null, '', 'Basic x', 'Bearer'])('401 for authorization %p', async (authorization) => {
    const { ports } = makePorts();
    expect(await handleWeather(req(undefined, { authorization }), ports)).toEqual({ status: 401, body: { error: 'unauthorized' } });
  });

  it('401 for an invalid jwt', async () => {
    const { ports } = makePorts([], { authenticate: async () => ({ kind: 'invalid' }) });
    expect((await handleWeather(req(), ports)).status).toBe(401);
  });

  it('500 upstream_failed when authenticate throws', async () => {
    const { ports } = makePorts([], {
      authenticate: async () => {
        throw new Error('down');
      },
    });
    expect(await handleWeather(req(), ports)).toEqual({ status: 500, body: { error: 'upstream_failed' } });
  });

  it.each([
    ['no body', null],
    ['bad airport', { airport: 'lis', date: null }],
    ['bad date', { airport: 'LIS', date: '24.12.2026' }],
    ['missing date', { airport: 'LIS' }],
    ['unknown airport', { airport: 'ZZZ', date: null }],
    ['China', { airport: 'PEK', date: null }],
    ['Vietnam', { airport: 'SGN', date: null }],
    ['yesterday', { airport: 'LIS', date: '2026-12-23' }],
    ['today + 10', { airport: 'LIS', date: '2027-01-03' }],
    ['Japan today + 3', { airport: 'HND', date: '2026-12-27' }],
  ])('400 without spending quota: %s', async (_name, body) => {
    const { ports, calls } = makePorts();
    expect(await handleWeather(req(body), ports)).toEqual({ status: 400, body: { error: 'invalid_input' } });
    expect(calls).toEqual(['authenticate']);
  });

  it('judges "today" in the airport zone, not UTC', async () => {
    // 03:00 UTC on the 24th is still 19:00 on the 23rd in Los Angeles.
    const now = new Date('2026-12-24T03:00:00Z');
    const { ports, queries } = makePorts(pagesFrom('2026-12-23', 19, 24, '-28800s'), { now: () => now });
    const times = hoursOf(await handleWeather(req({ airport: 'LAX', date: '2026-12-23' }), ports));
    expect(times).toEqual(['19', '20', '21', '22', '23'].map((h) => `2026-12-23T${h}:00:00-08:00`));
    expect(queries[0].hours).toBe(5);
    const later = makePorts([], { now: () => now });
    expect((await handleWeather(req({ airport: 'LAX', date: '2027-01-02' }), later.ports)).status).toBe(400);
  });

  it('date null: one page of 24 hours from the airport coordinates', async () => {
    const { ports, calls, queries } = makePorts();
    const res = await handleWeather(req(), ports);
    expect(hoursOf(res)).toHaveLength(24);
    expect(queries).toEqual([{ latitude: 38.77, longitude: -9.13, hours: 24 }]);
    expect(calls).toEqual(['authenticate', `consume:${WEATHER_PER_DAY}`, 'page']);
    expect(WEATHER_PER_DAY).toBe(50);
    expect(res.body).toMatchObject({ fetchedAt: NOW.toISOString() });
  });

  it('ignores coordinates sent by the client', async () => {
    const { ports, queries } = makePorts();
    const res = await handleWeather(req({ airport: 'LIS', date: null, latitude: 1, longitude: 2 }), ports);
    expect(res.status).toBe(200);
    expect(queries).toEqual([{ latitude: 38.77, longitude: -9.13, hours: 24 }]);
  });

  it('maps an hour', async () => {
    const { ports } = makePorts([{ forecastHours: [gHour('2026-12-24', 11, { type: 'LIGHT_RAIN' })] }]);
    const res = await handleWeather(req(), ports);
    expect(res.body).toEqual({
      hours: [
        {
          time: '2026-12-24T11:00:00+00:00',
          temperatureC: 15,
          feelsLikeC: 14,
          condition: 'rain',
          isDaytime: true,
          rainChance: 20,
        },
      ],
      fetchedAt: NOW.toISOString(),
    });
  });

  it('today: only the remaining hours, one page', async () => {
    const { ports, queries } = makePorts();
    const times = hoursOf(await handleWeather(req({ airport: 'LIS', date: '2026-12-24' }), ports));
    expect(times[0]).toBe('2026-12-24T10:00:00+00:00');
    expect(times.at(-1)).toBe('2026-12-24T23:00:00+00:00');
    expect(times).toHaveLength(14);
    expect(queries.map((q) => q.hours)).toEqual([14]);
  });

  it('today + 9: follows tokens sequentially and keeps only that date', async () => {
    const { ports, queries } = makePorts(pagesFrom('2026-12-24', 10, 240));
    const times = hoursOf(await handleWeather(req({ airport: 'LIS', date: '2027-01-02' }), ports));
    expect(times).toHaveLength(24);
    expect(times[0]).toBe('2027-01-02T00:00:00+00:00');
    expect(times[23]).toBe('2027-01-02T23:00:00+00:00');
    expect(queries).toHaveLength(10);
    expect(queries.every((q) => q.hours === 230)).toBe(true); // 14 hours left today + 9 days
    expect(queries.map((q) => q.pageToken)).toEqual([undefined, 't1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9']);
  });

  it('asks for at most 240 hours', async () => {
    const now = new Date('2026-12-24T00:30:00Z');
    const { ports, queries } = makePorts(pagesFrom('2026-12-24', 0, 240), { now: () => now });
    expect(hoursOf(await handleWeather(req({ airport: 'LIS', date: '2027-01-02' }), ports))).toHaveLength(24);
    expect(queries[0].hours).toBe(240);
  });

  it('Japan today + 2: at most 72 hours', async () => {
    const now = new Date('2026-12-24T01:30:00Z'); // 10:30 in Tokyo
    const { ports, queries } = makePorts(pagesFrom('2026-12-24', 10, 72, '32400s'), { now: () => now });
    const times = hoursOf(await handleWeather(req({ airport: 'HND', date: '2026-12-26' }), ports));
    expect(times[0]).toBe('2026-12-26T00:00:00+09:00');
    expect(times).toHaveLength(24);
    expect(queries[0].hours).toBe(62);
  });

  it('stops as soon as the date is complete', async () => {
    const { ports, queries } = makePorts(pagesFrom('2026-12-24', 10, 240));
    const times = hoursOf(await handleWeather(req({ airport: 'LIS', date: '2026-12-25' }), ports));
    expect(times).toHaveLength(24);
    expect(queries).toHaveLength(2);
    expect(queries[0].hours).toBe(38);
  });

  it('never fetches more than 10 pages', async () => {
    const endless = Array.from({ length: 20 }, (_, i) => ({ forecastHours: [gHour('2026-12-24', 10)], nextPageToken: `x${i}` }));
    const { ports, queries } = makePorts(endless);
    const res = await handleWeather(req({ airport: 'LIS', date: '2027-01-02' }), ports);
    expect(queries).toHaveLength(10);
    expect(res).toEqual({ status: 502, body: { error: 'upstream_failed' } });
  });

  it('502 without refund when the token runs out before the date', async () => {
    const { ports, calls } = makePorts(pagesFrom('2026-12-24', 10, 24));
    expect(await handleWeather(req({ airport: 'LIS', date: '2026-12-27' }), ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
    expect(calls).not.toContain('refund');
  });

  it('a 23-hour spring-forward day returns 23 hours with real offsets', async () => {
    const now = new Date('2027-03-27T10:30:00Z');
    const { ports, queries } = makePorts(zonePages('2027-03-27T10:00:00Z', 48, 'Europe/Warsaw'), { now: () => now });
    const times = hoursOf(await handleWeather(req({ airport: 'WAW', date: '2027-03-28' }), ports));
    expect(times).toHaveLength(23);
    expect(times.slice(0, 3)).toEqual(['2027-03-28T00:00:00+01:00', '2027-03-28T01:00:00+01:00', '2027-03-28T03:00:00+02:00']);
    expect(times.at(-1)).toBe('2027-03-28T23:00:00+02:00');
    expect(queries[0].hours).toBe(36);
  });

  it('a 25-hour fall-back day keeps the first 24: the repeated hour stays, 23:00 is dropped', async () => {
    const now = new Date('2027-10-30T10:30:00Z');
    const { ports, queries } = makePorts(zonePages('2027-10-30T10:00:00Z', 48, 'Europe/Warsaw'), { now: () => now });
    const times = hoursOf(await handleWeather(req({ airport: 'WAW', date: '2027-10-31' }), ports));
    expect(times).toHaveLength(24);
    expect(times.slice(2, 4)).toEqual(['2027-10-31T02:00:00+02:00', '2027-10-31T02:00:00+01:00']);
    expect(times.at(-1)).toBe('2027-10-31T22:00:00+01:00');
    expect(queries[0].hours).toBe(37);
  });

  it.each([
    ['DEL', 'Asia/Kolkata', 225],
    ['KTM', 'Asia/Kathmandu', 225],
  ])('%s today + 9 (half-hour zone) reaches local 23:00 within 240 hours', async (iata, tz, hours) => {
    const { ports, queries } = makePorts(zonePages('2026-12-24T10:00:00Z', 240, tz));
    const times = hoursOf(await handleWeather(req({ airport: iata, date: '2027-01-02' }), ports));
    expect(queries[0].hours).toBe(hours);
    expect(times.at(-1)).toMatch(/^2027-01-02T23:00:00\+05:(30|45)$/);
  });

  it('DEL just after local midnight, today + 9: requests at most 240 hours', async () => {
    const now = new Date('2026-12-23T18:40:00Z'); // 00:10 on the 24th in Delhi
    const { ports, queries } = makePorts(zonePages('2026-12-23T18:00:00Z', 240, 'Asia/Kolkata'), { now: () => now });
    expect((await handleWeather(req({ airport: 'DEL', date: '2027-01-02' }), ports)).status).toBe(200);
    expect(queries.every((q) => q.hours === 240)).toBe(true);
  });

  it('Japan just after local midnight, today + 2: exactly 72 hours, never more', async () => {
    const now = new Date('2026-12-23T15:10:00Z'); // 00:10 on the 24th in Tokyo
    const { ports, queries } = makePorts(zonePages('2026-12-23T15:00:00Z', 72, 'Asia/Tokyo'), { now: () => now });
    const times = hoursOf(await handleWeather(req({ airport: 'HND', date: '2026-12-26' }), ports));
    expect(queries.every((q) => q.hours === 72)).toBe(true);
    expect(times).toHaveLength(24);
  });

  it('pages of fewer than 24 hours: follows tokens and completes the date', async () => {
    const { ports, queries } = makePorts(zonePages('2026-12-24T10:00:00Z', 60, 'Europe/Lisbon', 10));
    const times = hoursOf(await handleWeather(req({ airport: 'LIS', date: '2026-12-25' }), ports));
    expect(times).toHaveLength(24);
    expect(queries).toHaveLength(4);
  });

  it('completes on an hour after the date when 23:00 is missing, without another page', async () => {
    const day = Array.from({ length: 23 }, (_, h) => gHour('2026-12-25', h));
    const { ports, queries } = makePorts([
      { forecastHours: [...day, gHour('2026-12-26', 0)], nextPageToken: 'more' },
      { forecastHours: [gHour('2026-12-26', 1)] },
    ]);
    const times = hoursOf(await handleWeather(req({ airport: 'LIS', date: '2026-12-25' }), ports));
    expect(times).toHaveLength(23);
    expect(queries).toHaveLength(1);
  });

  it('pages with no hour of the date and no token: 502 without refund', async () => {
    const { ports, calls, queries } = makePorts([{ forecastHours: [gHour('2026-12-24', 10), gHour('2026-12-24', 11)] }]);
    expect(await handleWeather(req({ airport: 'LIS', date: '2026-12-26' }), ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
    expect(queries).toHaveLength(1);
    expect(calls).not.toContain('refund');
  });

  it('defaults omitted protobuf fields: isDaytime false, rainChance 0', async () => {
    const { isDaytime: _d, ...h } = { ...gHour('2026-12-24', 22), precipitation: { probability: {} } };
    const { ports } = makePorts([{ forecastHours: [h] } as unknown as GoogleForecastHours]);
    const res = await handleWeather(req(), ports);
    expect(res.body).toMatchObject({ hours: [{ isDaytime: false, rainChance: 0 }] });
  });

  it('counts quota once for many pages', async () => {
    const { ports, calls } = makePorts(pagesFrom('2026-12-24', 10, 240));
    await handleWeather(req({ airport: 'LIS', date: '2027-01-02' }), ports);
    expect(calls.filter((c) => c.startsWith('consume'))).toHaveLength(1);
  });

  it('429 when the limit is reached, before Google', async () => {
    const { ports, calls } = makePorts(undefined, { consumeQuota: async () => null });
    expect(await handleWeather(req(), ports)).toEqual({ status: 429, body: { error: 'limit_reached' } });
    expect(calls).not.toContain('page');
  });

  it('500 when consumeQuota throws', async () => {
    const { ports } = makePorts(undefined, {
      consumeQuota: async () => {
        throw new Error('db');
      },
    });
    expect(await handleWeather(req(), ports)).toEqual({ status: 500, body: { error: 'upstream_failed' } });
  });

  it.each([[503], [null]])('refunds a Google outage (%p) with 502', async (status) => {
    const { ports, calls } = makePorts([], {
      forecastPage: async () => {
        throw new WeatherUpstreamError(status);
      },
    });
    expect(await handleWeather(req(), ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
    expect(calls).toContain('refund');
  });

  it.each([400, 401, 403, 429])('does not refund a Google %i', async (status) => {
    const { ports, calls } = makePorts([], {
      forecastPage: async () => {
        throw new WeatherUpstreamError(status);
      },
    });
    expect(await handleWeather(req(), ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
    expect(calls).not.toContain('refund');
  });

  it('an outage on page 2 fails the whole request and refunds', async () => {
    const pages = pagesFrom('2026-12-24', 10, 240);
    let n = 0;
    const { ports, calls } = makePorts([], {
      forecastPage: async () => {
        if (++n === 2) throw new WeatherUpstreamError(500);
        return pages[n - 1];
      },
    });
    expect(await handleWeather(req({ airport: 'LIS', date: '2026-12-26' }), ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
    expect(calls).toContain('refund');
  });

  it('a malformed Google page is 502 without refund', async () => {
    const { ports, calls } = makePorts([{ forecastHours: 'nope' } as unknown as GoogleForecastHours]);
    expect(await handleWeather(req(), ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
    expect(calls).not.toContain('refund');
  });

  it('an out-of-range value is 502 with refund', async () => {
    const bad = gHour('2026-12-24', 10);
    bad.temperature.degrees = 500;
    const { ports, calls } = makePorts([{ forecastHours: [bad] }]);
    expect(await handleWeather(req(), ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
    expect(calls).toContain('refund');
  });

  it('500 and refund on an unexpected throw', async () => {
    const { ports, calls } = makePorts([], {
      forecastPage: async () => {
        throw new Error('boom');
      },
    });
    // A non-Google error from the port is unexpected.
    expect((await handleWeather(req(), ports)).status).toBe(500);
    expect(calls).toContain('refund');
  });

  it('a failed refund is still 502', async () => {
    const { ports } = makePorts([], {
      forecastPage: async () => {
        throw new WeatherUpstreamError(503);
      },
      refundQuota: async () => {
        throw new Error('db');
      },
    });
    expect((await handleWeather(req(), ports)).status).toBe(502);
  });

  it('passes one overall deadline signal to every page', async () => {
    const { ports, signals } = makePorts(pagesFrom('2026-12-24', 10, 240));
    await handleWeather(req({ airport: 'LIS', date: '2026-12-26' }), ports);
    expect(signals.length).toBeGreaterThan(1);
    expect(new Set(signals).size).toBe(1);
  });

  it('the overall deadline aborts a slow lookup as an outage', async () => {
    const { ports, calls } = makePorts([], {
      forecastPage: (_q, signal) =>
        new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new WeatherUpstreamError(null)))),
    });
    const res = await handleWeather(req(), ports, { deadlineMs: 20 });
    expect(res).toEqual({ status: 502, body: { error: 'upstream_failed' } });
    expect(calls).toContain('refund');
  });

  it('logs no user id, airport or coordinates', async () => {
    const logs: unknown[] = [];
    for (const level of ['log', 'warn', 'error', 'info'] as const) {
      jest.spyOn(console, level).mockImplementation((...args) => void logs.push(args));
    }
    const { ports } = makePorts([], {
      forecastPage: async () => {
        throw new WeatherUpstreamError(503);
      },
    });
    await handleWeather(req(), ports);
    expect(logs.length).toBeGreaterThan(0);
    const text = JSON.stringify(logs);
    for (const secret of ['u1', 'LIS', '38.77', '-9.13', 'jwt']) expect(text).not.toContain(secret);
  });
});

describe('conditionOf', () => {
  it.each([
    ['CLEAR', 'clear'],
    ['MOSTLY_CLEAR', 'clear'],
    ['PARTLY_CLOUDY', 'partly_cloudy'],
    ['MOSTLY_CLOUDY', 'cloudy'],
    ['CLOUDY', 'cloudy'],
    ['WINDY', 'wind'],
    ['WIND_AND_RAIN', 'rain'],
    ['LIGHT_RAIN_SHOWERS', 'rain'],
    ['SCATTERED_SHOWERS', 'rain'],
    ['HAIL', 'rain'],
    ['THUNDERSTORM', 'thunderstorm'],
    ['THUNDERSHOWER', 'thunderstorm'],
    ['LIGHT_THUNDERSTORM_RAIN', 'thunderstorm'],
    ['RAIN_AND_SNOW', 'snow'],
    ['HEAVY_SNOW_STORM', 'snow'],
    ['CLEAR_WITH_PERIODIC_CLOUDS', 'cloudy'],
    ['TYPE_UNSPECIFIED', 'cloudy'],
    ['SOMETHING_NEW', 'cloudy'],
  ])('%s → %s', (type, condition) => expect(conditionOf(type)).toBe(condition));
});

describe('offsetOf', () => {
  it.each([
    ['-28800s', '-08:00'],
    ['19800s', '+05:30'],
    ['0s', '+00:00'],
    ['-1800s', '-00:30'],
    ['46800s', '+13:00'],
  ])('%s → %s', (input, out) => expect(offsetOf(input)).toBe(out));
});
