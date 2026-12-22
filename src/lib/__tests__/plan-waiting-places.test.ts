import { waitingPlaces } from '@/lib/plan-waiting-places';
import type { PlanChangeRequest, StoredPlanDay } from '@/schemas';

const item = (placeId: string) => ({ placeId, slot: 'morning' as const, reason: '', forPeople: ['owner'] });
const DAYS: StoredPlanDay[] = [
  { date: '2026-12-01', cityIata: 'LIS', items: [item('in-plan')], layovers: [] },
  {
    date: '2026-12-02',
    cityIata: 'LIS',
    items: [],
    layovers: [{ airportIata: 'LIS', start: '2026-12-02T08:00:00Z', end: '2026-12-02T16:00:00Z', direction: 'return', items: [item('in-layover')] }],
  },
];
let n = 0;
const proposal = (placeId: string, over: Partial<PlanChangeRequest> = {}): PlanChangeRequest => ({
  id: `r${++n}`,
  tripId: 't',
  requestedBy: 'friend-1',
  target: { kind: 'place', placeId },
  reason: null,
  replacement: [],
  replacedPlaceIds: [],
  status: 'accepted',
  createdAt: '2026-12-01T10:00:00Z',
  ...over,
});
const change = (replaced: string[], kept: string[], createdAt: string, status: PlanChangeRequest['status'] = 'accepted'): PlanChangeRequest =>
  proposal('x', {
    target: { kind: 'day', date: '2026-12-01' },
    reason: 'too_far',
    replacement: kept.map(item),
    replacedPlaceIds: replaced,
    createdAt,
    status,
  });
const ids = (requests: PlanChangeRequest[], days = DAYS) => waitingPlaces(requests, days).map((w) => w.placeId);

it('lists accepted places missing from the plan, with who proposed them, oldest first', () => {
  const newer = proposal('b', { requestedBy: 'friend-2', createdAt: '2026-12-02T10:00:00Z' });
  const older = proposal('a');
  expect(waitingPlaces([newer, older], DAYS)).toEqual([
    { requestId: older.id, placeId: 'a', requestedBy: 'friend-1' },
    { requestId: newer.id, placeId: 'b', requestedBy: 'friend-2' },
  ]);
});

it('without a plan every accepted place waits', () => {
  expect(ids([proposal('in-plan')], [])).toEqual(['in-plan']);
});

it('leaves out places in the plan (layovers too), and requests that are not accepted places', () => {
  expect(
    ids([
      proposal('in-plan'),
      proposal('in-layover'),
      proposal('p', { status: 'pending' }),
      proposal('r', { status: 'rejected' }),
      change([], ['new'], '2026-12-02T10:00:00Z'),
    ]),
  ).toEqual([]);
});

it('leaves out a place a later accepted change turned down, not one turned down before it was proposed', () => {
  const place = proposal('a');
  expect(ids([place, change(['a'], [], '2026-12-02T10:00:00Z')])).toEqual([]);
  expect(ids([place, change(['a'], [], '2026-11-30T10:00:00Z')])).toEqual(['a']);
  expect(ids([place, change(['a'], [], '2026-12-02T10:00:00Z', 'rejected')])).toEqual(['a']);
  // Kept by a thinning: not turned down.
  expect(ids([place, change(['a', 'z'], ['a'], '2026-12-02T10:00:00Z')])).toEqual(['a']);
});

it('lists a place once, as proposed last', () => {
  const again = proposal('a', { requestedBy: 'friend-2', createdAt: '2026-12-03T10:00:00Z' });
  expect(waitingPlaces([again, proposal('a')], DAYS)).toEqual([{ requestId: again.id, placeId: 'a', requestedBy: 'friend-2' }]);
});

it('orders a place proposed twice by its last proposal', () => {
  const first = proposal('a');
  const b = proposal('b', { createdAt: '2026-12-02T10:00:00Z' });
  const again = proposal('a', { createdAt: '2026-12-03T10:00:00Z' });
  expect(ids([first, b, again])).toEqual(['b', 'a']);
});
