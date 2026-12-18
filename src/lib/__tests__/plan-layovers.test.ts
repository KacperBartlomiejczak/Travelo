import { AIRPORTS } from '../../data/airports';
import { PlanLayoverSchema, type PlanTrip } from '../../schemas/trip-plan';
import { planLayovers } from '../plan-layovers';

type Segment = PlanTrip['segments'][number];
const seg = (
  direction: Segment['direction'],
  order: number,
  [fromIata, departAt]: [string, string],
  [toIata, arriveAt]: [string, string],
): Segment => ({ direction, order, fromIata, toIata, departAt, departTz: 'UTC', arriveAt, arriveTz: 'UTC' });
// WAW -> PEK -> CGK with the given landing and next departure in Beijing.
const viaBeijing = (landing: string, departure: string, direction: Segment['direction'] = 'outbound') => [
  seg(direction, 0, ['WAW', '2026-11-01T00:00:00Z'], ['PEK', landing]),
  seg(direction, 1, ['PEK', departure], ['CGK', '2026-12-30T00:00:00Z']),
];
const run = (segments: Segment[]) => planLayovers(segments, AIRPORTS);
const brief = (segments: Segment[]) => run(segments).map((l) => [l.layoverId, l.direction, l.airport.iata]);

describe('planLayovers', () => {
  it('skips 7 h 59 min and takes 8 h 00 min', () => {
    expect(run(viaBeijing('2026-12-01T01:00:00Z', '2026-12-01T08:59:00Z'))).toEqual([]);
    expect(brief(viaBeijing('2026-12-01T01:00:00Z', '2026-12-01T09:00:00Z'))).toEqual([['L1', 'outbound', 'PEK']]);
  });

  it('the window is landing + 1 h to departure - 2 h, also across midnight', () => {
    expect(run(viaBeijing('2026-12-01T20:00:00+08:00', '2026-12-02T10:00:00+08:00'))[0]).toMatchObject({
      start: '2026-12-01T13:00:00.000Z',
      end: '2026-12-02T00:00:00.000Z',
    });
  });

  it('counts real hours across a DST change', () => {
    const viaLisbon = (departure: string) => [
      seg('outbound', 0, ['WAW', '2026-10-24T18:00:00Z'], ['LIS', '2026-10-25T00:30:00+01:00']),
      seg('outbound', 1, ['LIS', departure], ['OPO', '2026-10-26T00:00:00Z']),
    ];
    // Clocks go back at 02:00: 00:30 -> 07:30 is 7 h on the wall and 8 h on the ground.
    expect(run(viaLisbon('2026-10-25T07:30:00+00:00'))).toHaveLength(1);
    expect(run(viaLisbon('2026-10-25T07:29:00+00:00'))).toEqual([]);
  });

  it('skips a change of airport, an unknown airport and overlapping times', () => {
    const [first, second] = viaBeijing('2026-12-01T00:00:00Z', '2026-12-01T12:00:00Z');
    expect(run([first!, { ...second!, fromIata: 'PKX' }])).toEqual([]);
    expect(run([{ ...first!, toIata: 'ZZZ' }, { ...second!, fromIata: 'ZZZ' }])).toEqual([]);
    expect(run(viaBeijing('2026-12-01T12:00:00Z', '2026-12-01T00:00:00Z'))).toEqual([]);
  });

  it('ignores internal flights and never pairs segments of different directions', () => {
    expect(run(viaBeijing('2026-12-01T00:00:00Z', '2026-12-01T12:00:00Z', 'internal'))).toEqual([]);
    const [first, second] = viaBeijing('2026-12-01T00:00:00Z', '2026-12-01T12:00:00Z');
    expect(run([first!, { ...second!, direction: 'return' }])).toEqual([]);
  });

  it('keeps the return direction and sorts the segments by order', () => {
    expect(brief(viaBeijing('2026-12-01T00:00:00Z', '2026-12-01T12:00:00Z', 'return').reverse())).toEqual([
      ['L1', 'return', 'PEK'],
    ]);
  });

  it('keeps the first two of three layovers in chronological order', () => {
    const home = [
      seg('return', 0, ['CGK', '2026-12-10T00:00:00Z'], ['DOH', '2026-12-10T08:00:00Z']),
      seg('return', 1, ['DOH', '2026-12-10T20:00:00Z'], ['WAW', '2026-12-11T02:00:00Z']),
    ];
    const out = [
      seg('outbound', 0, ['WAW', '2026-12-01T00:00:00Z'], ['DOH', '2026-12-01T06:00:00Z']),
      seg('outbound', 1, ['DOH', '2026-12-01T16:00:00Z'], ['PEK', '2026-12-02T00:00:00Z']),
      seg('outbound', 2, ['PEK', '2026-12-02T10:00:00Z'], ['CGK', '2026-12-02T17:00:00Z']),
    ];
    expect(brief([...home, ...out])).toEqual([
      ['L1', 'outbound', 'DOH'],
      ['L2', 'outbound', 'PEK'],
    ]);
  });
});

describe('PlanLayoverSchema', () => {
  const [layover] = run(viaBeijing('2026-12-01T01:00:00Z', '2026-12-01T12:00:00Z'));

  it('parses a planLayovers() output', () => {
    expect(PlanLayoverSchema.parse(layover)).toEqual(layover);
  });

  it('rejects a missing direction and a non-ISO start', () => {
    const { direction: _direction, ...noDirection } = layover;
    expect(PlanLayoverSchema.safeParse(noDirection).success).toBe(false);
    expect(PlanLayoverSchema.safeParse({ ...layover, start: '1 Dec 2026' }).success).toBe(false);
  });
});
