import { planPlaceIds } from '@/hooks/usePlaceDetails';
import type { TripPlan } from '@/schemas';
jest.mock('@/data/app-trip-plan', () => ({ fetchAppPlaceDetails: jest.fn() }));

const item = (placeId: string) => ({ placeId, slot: 'morning' as const, reason: '', forPeople: ['owner' as const] });
const base = { tripId: '11111111-1111-4111-8111-111111111111', model: 'm', createdAt: '2026-11-14T10:00:00+01:00' };

describe('planPlaceIds', () => {
  it('returns only item place ids for a plan with cityIata days', () => {
    const plan: TripPlan = {
      ...base,
      days: [
        { date: '2026-11-20', cityIata: 'BCN', items: [item('a'), item('b')] },
        { date: '2026-11-21', cityIata: 'GRO', items: [item('a')] },
      ],
    };
    expect(planPlaceIds(plan)).toEqual(['a', 'b']);
  });

  it('also returns the cityPlaceId of days, without duplicates', () => {
    const plan: TripPlan = {
      ...base,
      days: [
        { date: '2026-11-20', cityPlaceId: 'city1', items: [item('a')] },
        { date: '2026-11-21', cityPlaceId: 'city1', items: [item('a')] },
        { date: '2026-11-22', cityPlaceId: 'city2', items: [] },
      ],
    };
    expect(planPlaceIds(plan).sort()).toEqual(['a', 'city1', 'city2']);
  });

  it('also returns the place ids of layover items, without duplicates', () => {
    const plan: TripPlan = {
      ...base,
      days: [
        {
          date: '2026-11-20',
          cityIata: 'BCN',
          items: [item('a')],
          layovers: [{ airportIata: 'PEK', start: '2026-11-19T10:00:00Z', end: '2026-11-19T16:00:00Z', items: [{ placeId: 'l1', reason: '', forPeople: ['owner'] }, { placeId: 'a', reason: '', forPeople: ['owner'] }], direction: 'outbound' }],
        },
      ],
    };
    expect(planPlaceIds(plan).sort()).toEqual(['a', 'l1']);
  });
});
