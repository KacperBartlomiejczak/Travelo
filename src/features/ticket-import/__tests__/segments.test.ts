import type { FlightSegment, TicketSegment } from '@/schemas';

import { buildAddFlightsInput, classifyTicketSegments, ticketLegFields } from '../segments';

const TRIP_ID = '0b9e7c4e-6a43-4c4b-9a55-2f6f0f7e1a01';
const TRIP = { startDate: '2027-07-14', endDate: '2027-07-28' };

const TIMEZONES: Record<string, string> = {
  WAW: 'Europe/Warsaw',
  DXB: 'Asia/Dubai',
  BKK: 'Asia/Bangkok',
};
const timezoneOf = (iata: string) => TIMEZONES[iata];

// WAW 22:00 (UTC+2) -> DXB 06:00 next day (UTC+4).
const existing: FlightSegment = {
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
const existingNoNumber: FlightSegment = { ...existing, id: '22222222-2222-4222-8222-222222222222', flightNumber: undefined };

const ticket: TicketSegment = {
  direction: 'outbound',
  fromIata: 'DXB',
  toIata: 'BKK',
  flightNumber: 'EK372',
  flightDate: '2027-07-15',
  departAt: '2027-07-15T08:30',
  arriveAt: '2027-07-15T17:45',
};

const classify = (segments: TicketSegment[], current: FlightSegment[] = [existing], trip = TRIP) =>
  classifyTicketSegments(segments, current, trip, timezoneOf);

describe('classifyTicketSegments', () => {
  it('a complete new segment inside the trip dates is ready', () => {
    expect(classify([ticket])).toEqual([expect.objectContaining({ segment: ticket, status: 'ready', outsideTripDates: false })]);
  });

  it('keeps the order of the ticket', () => {
    const other = { ...ticket, flightNumber: 'EK373' };
    expect(classify([ticket, other]).map((c) => c.segment.flightNumber)).toEqual(['EK372', 'EK373']);
  });

  describe('duplicates (D5)', () => {
    // WAW 22:00 local on 2027-07-14.
    const sameLeg: TicketSegment = {
      direction: 'outbound',
      fromIata: 'WAW',
      toIata: 'DXB',
      flightNumber: 'EK180',
      flightDate: '2027-07-14',
      departAt: '2027-07-14T22:00',
      arriveAt: '2027-07-15T06:00',
    };

    it('same flight number and same local departure date is a duplicate', () => {
      expect(classify([sameLeg])[0].status).toBe('duplicate');
    });

    it('compares the local date in the departure zone, not the UTC date', () => {
      // 2027-07-15 01:30 local in Warsaw is still 2027-07-14 in UTC; the existing leg departs on the 14th local.
      const nextLocalDay = { ...sameLeg, departAt: '2027-07-15T01:30' };
      expect(classify([nextLocalDay])[0].status).toBe('ready');
    });

    it('the flight-number branch compares the local date, not the UTC date', () => {
      // 2027-07-14T23:30Z is 01:30 on the 15th in Warsaw (UTC+2): a ticket for the same flight on the 15th is a duplicate.
      const lateLeg: FlightSegment = { ...existing, departAt: '2027-07-14T23:30:00Z', arriveAt: '2027-07-15T08:00:00Z' };
      const onThe15th = { ...sameLeg, flightDate: '2027-07-15', departAt: '2027-07-15T01:30', arriveAt: '2027-07-15T12:00' };
      const onThe14th = { ...sameLeg, flightDate: '2027-07-14', departAt: '2027-07-14T23:30', arriveAt: '2027-07-15T12:00' };
      expect(classify([onThe15th], [lateLeg])[0].status).toBe('duplicate');
      expect(classify([onThe14th], [lateLeg])[0].status).toBe('ready');
    });

    it('same flight number on another date is not a duplicate', () => {
      const another = { ...sameLeg, flightDate: '2027-07-21', departAt: '2027-07-21T22:00', arriveAt: '2027-07-22T06:00' };
      expect(classify([another])[0].status).toBe('ready');
    });

    it('another flight number on the same route and time is not a duplicate while both have numbers', () => {
      expect(classify([{ ...sameLeg, flightNumber: 'LO9999' }])[0].status).toBe('ready');
    });

    it('without a number on the ticket: same route and same local departure date-time is a duplicate', () => {
      expect(classify([{ ...sameLeg, flightNumber: null }])[0].status).toBe('duplicate');
    });

    it('without a number on the existing leg: same route and same local departure date-time is a duplicate', () => {
      expect(classify([sameLeg], [existingNoNumber])[0].status).toBe('duplicate');
    });

    it('without a number: another departure time is not a duplicate', () => {
      expect(classify([{ ...sameLeg, flightNumber: null, departAt: '2027-07-14T09:00' }])[0].status).toBe('ready');
    });

    it('without a number: another route is not a duplicate', () => {
      expect(classify([{ ...sameLeg, flightNumber: null, toIata: 'BKK' }])[0].status).toBe('ready');
    });
  });

  describe('incomplete (D6)', () => {
    it.each([
      ['departure time', { departAt: null }],
      ['arrival time', { arriveAt: null }],
      ['both times', { departAt: null, arriveAt: null }],
    ])('missing %s is incomplete', (_name, patch) => {
      expect(classify([{ ...ticket, ...patch }])[0]).toMatchObject({ status: 'incomplete', outsideTripDates: false });
    });

    it('an airport with an unknown time zone is incomplete, with its own reason', () => {
      expect(classify([{ ...ticket, toIata: 'ZZZ' }])[0]).toMatchObject({ status: 'incomplete', reason: 'unknownAirport' });
      expect(classify([{ ...ticket, fromIata: 'ZZZ' }])[0]).toMatchObject({ status: 'incomplete', reason: 'unknownAirport' });
    });

    it('missing times have the "missingTimes" reason, and so does an arrival not after the departure (D9)', () => {
      expect(classify([{ ...ticket, departAt: null }])[0]).toMatchObject({ status: 'incomplete', reason: 'missingTimes' });
      expect(classify([{ ...ticket, arriveAt: '2027-07-15T08:30' }])[0]).toMatchObject({ status: 'incomplete', reason: 'missingTimes' });
    });

    it('an unknown airport with missing times is reported as an unknown airport', () => {
      expect(classify([{ ...ticket, toIata: 'ZZZ', departAt: null }])[0].reason).toBe('unknownAirport');
    });

    it('ready and duplicate legs have no reason', () => {
      expect(classify([ticket])[0].reason).toBeUndefined();
    });

    it('incomplete wins over duplicate', () => {
      const dup: TicketSegment = { ...ticket, fromIata: 'WAW', toIata: 'DXB', flightNumber: 'EK180', arriveAt: null };
      expect(classify([dup])[0].status).toBe('incomplete');
    });
  });

  describe('outside the trip dates (D4)', () => {
    it('a departure before the start date is flagged but still ready', () => {
      const early = { ...ticket, flightDate: '2027-07-13', departAt: '2027-07-13T08:30', arriveAt: '2027-07-13T17:45' };
      expect(classify([early])[0]).toMatchObject({ status: 'ready', outsideTripDates: true });
    });

    it('an arrival after the end date is flagged but still ready', () => {
      const late = { ...ticket, flightDate: '2027-07-28', departAt: '2027-07-28T22:00', arriveAt: '2027-07-29T05:00' };
      expect(classify([late])[0]).toMatchObject({ status: 'ready', outsideTripDates: true });
    });

    it('the first and the last day are inside', () => {
      const first = { ...ticket, flightDate: '2027-07-14', departAt: '2027-07-14T08:30', arriveAt: '2027-07-14T17:45' };
      const last = { ...ticket, flightDate: '2027-07-28', departAt: '2027-07-28T08:30', arriveAt: '2027-07-28T17:45' };
      expect(classify([first, last]).map((c) => c.outsideTripDates)).toEqual([false, false]);
    });
  });

  it('classifies a mixed list segment by segment', () => {
    const dup: TicketSegment = { ...ticket, direction: 'outbound', fromIata: 'WAW', toIata: 'DXB', flightNumber: 'EK180', departAt: '2027-07-14T22:00', arriveAt: '2027-07-15T06:00' };
    const noTimes: TicketSegment = { ...ticket, flightNumber: 'EK999', departAt: null, arriveAt: null };
    const outside: TicketSegment = { ...ticket, direction: 'return', flightNumber: 'EK373', departAt: '2027-08-02T08:30', arriveAt: '2027-08-02T17:45' };
    expect(classify([ticket, dup, noTimes, outside]).map((c) => [c.status, c.outsideTripDates])).toEqual([
      ['ready', false],
      ['duplicate', false],
      ['incomplete', false],
      ['ready', true],
    ]);
  });
});

describe('buildAddFlightsInput', () => {
  it('sends only the ready segments, with the airports time zones and the direction', () => {
    const noTimes: TicketSegment = { ...ticket, flightNumber: 'EK999', departAt: null, arriveAt: null };
    const dup: TicketSegment = { ...ticket, fromIata: 'WAW', toIata: 'DXB', flightNumber: 'EK180', departAt: '2027-07-14T22:00', arriveAt: '2027-07-15T06:00' };
    const back: TicketSegment = { ...ticket, direction: 'return', fromIata: 'BKK', toIata: 'DXB', flightNumber: null, departAt: '2027-07-28T08:30', arriveAt: '2027-07-28T12:00' };
    const input = buildAddFlightsInput(TRIP_ID, classify([noTimes, ticket, dup, back]));
    expect(input).toEqual({
      tripId: TRIP_ID,
      segments: [
        {
          direction: 'outbound',
          fromIata: 'DXB',
          departTz: 'Asia/Dubai',
          toIata: 'BKK',
          arriveTz: 'Asia/Bangkok',
          departAt: '2027-07-15T08:30',
          arriveAt: '2027-07-15T17:45',
          flightNumber: 'EK372',
        },
        {
          direction: 'return',
          fromIata: 'BKK',
          departTz: 'Asia/Bangkok',
          toIata: 'DXB',
          arriveTz: 'Asia/Dubai',
          departAt: '2027-07-28T08:30',
          arriveAt: '2027-07-28T12:00',
          flightNumber: undefined,
        },
      ],
    });
  });

  it('returns null when nothing is ready', () => {
    expect(buildAddFlightsInput(TRIP_ID, classify([{ ...ticket, departAt: null }]))).toBeNull();
  });
});

describe('ticketLegFields (shared with the wizard draft)', () => {
  it('fills the airports, zones, times and flight number; missing times become empty strings', () => {
    expect(ticketLegFields({ ...ticket, departAt: null, arriveAt: null }, timezoneOf)).toEqual({
      fromIata: 'DXB',
      toIata: 'BKK',
      departTz: 'Asia/Dubai',
      arriveTz: 'Asia/Bangkok',
      departAt: '',
      arriveAt: '',
      flightNumber: 'EK372',
    });
  });

  it('an unknown airport has an empty zone', () => {
    expect(ticketLegFields({ ...ticket, toIata: 'ZZZ' }, timezoneOf)).toMatchObject({ arriveTz: '' });
  });
});
