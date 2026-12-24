import { type GeneratedPlan, type PlanCity, type StoredPlanDay, StoredPlanDaySchema } from '../../schemas/trip-plan.ts';
import { AIRPORTS } from '../../data/airports';
import type { PlanLayover } from '../plan-layovers';
import { mentionsPersonId, parseGeneratedPlan, placeNameMatcher, townsWithoutDay, validateGeneratedPlan } from '../plan-validate';

const M1 = '11111111-1111-4111-8111-111111111111';
const refs = { P1: 'owner', P2: M1 } as const;
const dates = ['2026-12-01', '2026-12-02'];
const city = (cityId: string, kind: PlanCity['kind']): PlanCity => ({ kind, cityId, name: cityId, distanceKm: 1, latitude: 0, longitude: 0 });
const cities = [city('AAA', 'airport'), city('BBB', 'airport'), city('ChIJplace', 'place')];
const placesByCity = { AAA: new Set(['a1', 'a2']), BBB: new Set(['b1']), ChIJplace: new Set(['p1']) };
type Items = GeneratedPlan['days'][number]['items'];
const item = (placeId: string, forPeople = ['P1']) => ({ placeId, slot: 'morning' as const, reason: 'r', forPeople });
const plan = (d1: Items, d2: Items = [item('b1')]): GeneratedPlan => ({
  days: [
    { date: '2026-12-01', cityId: 'AAA', items: d1 },
    { date: '2026-12-02', cityId: 'BBB', items: d2 },
  ],
});
const run = (generated: GeneratedPlan, tripDates: string[] = dates) =>
  validateGeneratedPlan({ plan: generated, placesByCity, cities, dates: tripDates, refs, placeNames: ['Castelo de S. Jorge'] });

describe('mentionsPersonId', () => {
  it.each([
    ['ideal for P1 on arrival', true],
    ["P12's pick", true],
    ['Porto, PPP, MP3 and P0', false],
    ['', false],
  ])('%j -> %s', (reason, expected) => {
    expect(mentionsPersonId(reason)).toBe(expected);
  });
});

describe('placeNameMatcher', () => {
  it.each([
    ['Lippo Mall Puri', 'Grab a bite at Lippo Mall Puri.', true],
    ['Lippo Mall Puri', 'grab a bite at LIPPO   MALL, puri', true],
    ['Lippo Mall Puri', 'A big mall with food.', false],
    ['Żabka Nocna', 'Snacks at zabka nocna.', true],
    ['Zabka Nocna', 'Przekąski: Żabka Nocna.', true],
    ['Łazienki Królewskie', 'Spacer: lazienki krolewskie.', true],
    ['Lazienki Krolewskie', 'Spacer: ŁAZIENKI Królewskie.', true],
    ["St. Mary's", 'See St Mary’s at dusk.', true],
    ["St. Mary's", "st mary's is calm", true],
    ['Colosseum', 'The Colosseum suits the group.', true],
    ['Colosseum', "The Colosseum's arches.", true],
    ['Bistro', 'A cosy bistro for dinner.', false],
    ['Bistro', 'Dinner at Bistro.', true],
    ['Łaźnia', 'Relaks: Laznia.', true],
    ['Łaźnia', 'Parowa łaźnia.', false],
    ['Art Bar', 'A smart barber street.', false],
    ['Colosseum', 'Colosseums are great.', false],
    ['C++ (Bar)', 'Drinks at C (bar).', true],
    ['C++ (Bar)', 'Drinks at a bar.', false],
    ['.*', 'Anything at all.', false],
    ['★ — !', 'Great ★ — ! view.', false],
    ['', 'Anything at all.', false],
    ['Lippo Mall Puri', '', false],
  ])('name %j in %j -> %s', (name, reason, expected) => {
    expect(placeNameMatcher(['Other Place', name])(reason)).toBe(expected);
  });
});

describe('validateGeneratedPlan', () => {
  it.each([
    ['Awww. Great view', 'Awww. Great view'],
    ['See (www.x.example)', ''],
  ])('link check on %j', (reason, expected) => {
    const res = run(plan([{ ...item('a1'), reason }]));
    expect(res.ok && res.days[0]!.items[0]!.reason).toBe(expected);
  });
  it('empties a reason that names a place, keeping the item', () => {
    const res = run(plan([{ ...item('a1'), reason: 'Visit Castelo de S. Jorge.' }]));
    expect(res.ok && res.days[0]!.items).toEqual([{ placeId: 'a1', slot: 'morning', reason: '', forPeople: ['owner'] }]);
  });

  it('maps a valid plan to stored days with person refs', () => {
    expect(run(plan([item('a1', ['P1', 'P2'])]))).toEqual({
      ok: true,
      days: [
        { date: '2026-12-01', cityIata: 'AAA', items: [{ placeId: 'a1', slot: 'morning', reason: 'r', forPeople: ['owner', M1] }] },
        { date: '2026-12-02', cityIata: 'BBB', items: [{ placeId: 'b1', slot: 'morning', reason: 'r', forPeople: ['owner'] }] },
      ],
    });
  });

  it('drops a foreign placeId', () => {
    const res = run(plan([item('zzz'), item('a1')]));
    expect(res.ok && res.days[0]!.items.map((i) => i.placeId)).toEqual(['a1']);
  });

  it('drops a placeId from another city', () => {
    const res = run(plan([item('b1'), item('a1')]));
    expect(res.ok && res.days[0]!.items.map((i) => i.placeId)).toEqual(['a1']);
  });

  it('drops a placeId repeated across the trip, keeping the first', () => {
    const res = run({
      days: [
        { date: '2026-12-01', cityId: 'AAA', items: [item('a1'), item('a2')] },
        { date: '2026-12-02', cityId: 'AAA', items: [item('a1'), item('a2')] },
      ],
    });
    expect(res.ok && res.days[0]!.items).toHaveLength(2);
    expect(res.ok && res.days[1]!.items).toHaveLength(0);
  });

  it('drops unknown personIds and items left without people', () => {
    const res = run(plan([item('a1', ['P1', 'P9']), item('a2', ['P8'])]));
    expect(res.ok && res.days[0]!.items).toEqual([{ placeId: 'a1', slot: 'morning', reason: 'r', forPeople: ['owner'] }]);
  });

  it('drops prototype keys used as personIds', () => {
    const res = run(plan([item('a1', ['toString', 'constructor']), item('a2', ['toString', 'P1'])]));
    expect(res.ok && res.days[0]!.items).toEqual([{ placeId: 'a2', slot: 'morning', reason: 'r', forPeople: ['owner'] }]);
  });

  it.each([
    ['ideal for P1 on arrival', ''],
    ["P12's pick", ''],
    ['Porto, PPP, MP3 and P0', 'Porto, PPP, MP3 and P0'],
  ])('reason %j becomes %j', (reason, expected) => {
    const res = run(plan([{ ...item('a1'), reason }]));
    expect(res.ok && res.days[0]!.items).toEqual([expect.objectContaining({ placeId: 'a1', reason: expected })]);
  });

  it('rejects a city that is not allowed', () => {
    const bad: GeneratedPlan = { days: [{ date: '2026-12-01', cityId: 'XXX', items: [item('a1')] }, plan([]).days[1]!] };
    expect(run(bad).ok).toBe(false);
  });

  it('stores a place city as cityPlaceId without cityIata, an airport city as cityIata only', () => {
    const res = run({
      days: [
        { date: '2026-12-01', cityId: 'ChIJplace', items: [item('p1')] },
        { date: '2026-12-02', cityId: 'BBB', items: [item('b1')] },
      ],
    });
    if (!res.ok) throw new Error('expected ok');
    expect(res.days[0]).toHaveProperty('cityPlaceId', 'ChIJplace');
    expect(res.days[0]).not.toHaveProperty('cityIata');
    expect(res.days[1]).toHaveProperty('cityIata', 'BBB');
    expect(res.days[1]).not.toHaveProperty('cityPlaceId');
    for (const d of res.days) expect(StoredPlanDaySchema.safeParse(d).success).toBe(true);
  });

  it('rejects an unknown city with unknown_city', () => {
    const bad: GeneratedPlan = { days: [{ date: '2026-12-01', cityId: 'XXX', items: [item('a1')] }, plan([]).days[1]!] };
    expect(run(bad)).toEqual({ ok: false, error: 'unknown_city' });
  });

  it('keeps a day with empty items', () => {
    const res = run(plan([]));
    expect(res.ok && res.days[0]!.items).toEqual([]);
  });

  it.each([
    ['missing', ['2026-12-01']],
    ['extra', ['2026-12-01', '2026-12-02', '2026-12-03']],
    ['reordered', ['2026-12-02', '2026-12-01']],
  ])('rejects %s dates', (_name, tripDates) => {
    expect(run(plan([item('a1')]), tripDates).ok).toBe(false);
  });

  it('rejects when every day ends up empty', () => {
    expect(run(plan([item('zzz')], [item('nope')])).ok).toBe(false);
  });
});

describe('layovers', () => {
  const airport = AIRPORTS.find((a) => a.iata === 'PEK')!;
  const window = { start: '2026-12-01T00:00:00.000Z', end: '2026-12-01T08:00:00.000Z' };
  const L1: PlanLayover = { layoverId: 'L1', direction: 'outbound', airport, ...window };
  const L2: PlanLayover = { layoverId: 'L2', direction: 'return', airport, ...window };
  const sets = { ...placesByCity, L1: new Set(['x1', 'x2', 'x3', 'x4', 'a1']), L2: new Set(['y1', 'x1']) };
  const stop = (placeId: string, over: object = {}) => ({ placeId, reason: 'r', forPeople: ['P1'], ...over });
  const check = (blocks: GeneratedPlan['layovers'], base = plan([item('a1')]), layovers = [L1, L2]) => {
    const res = validateGeneratedPlan({ plan: { ...base, layovers: blocks }, placesByCity: sets, cities, dates, refs, layovers, placeNames: [] });
    return res.ok ? res.days.map((d) => d.layovers?.map((l) => l.items.map((i) => i.placeId))) : res.error;
  };

  it('stores outbound on the first day and return on the last, with the airport, window and person refs', () => {
    const res = validateGeneratedPlan({
      plan: { ...plan([item('a1')]), layovers: [{ layoverId: 'L2', items: [stop('y1')] }, { layoverId: 'L1', items: [stop('x1', { forPeople: ['P2', 'P9'] })] }] },
      placesByCity: sets, cities, dates, refs, layovers: [L1, L2], placeNames: [],
    });
    if (!res.ok) throw new Error('expected ok');
    expect(res.days[0]!.layovers).toEqual([{ airportIata: 'PEK', direction: 'outbound', ...window, items: [{ placeId: 'x1', reason: 'r', forPeople: [M1] }] }]);
    expect(res.days[1]!.layovers).toEqual([{ airportIata: 'PEK', direction: 'return', ...window, items: [{ placeId: 'y1', reason: 'r', forPeople: ['owner'] }] }]);
    for (const d of res.days) expect(StoredPlanDaySchema.parse(d)).toEqual(d);
  });

  it('a one-day trip keeps both blocks on its day', () => {
    const res = validateGeneratedPlan({
      plan: { days: [plan([item('a1')]).days[0]!], layovers: [{ layoverId: 'L1', items: [stop('x1')] }, { layoverId: 'L2', items: [stop('y1')] }] },
      placesByCity: sets, cities, dates: ['2026-12-01'], refs, layovers: [L1, L2], placeNames: [],
    });
    expect(res.ok && res.days[0]!.layovers!.map((l) => l.direction)).toEqual(['outbound', 'return']);
  });

  it('drops places of another set, places of a trip day and repeats across layovers', () => {
    expect(check([{ layoverId: 'L1', items: [stop('b1'), stop('a1'), stop('y1'), stop('x1'), stop('x1')] }, { layoverId: 'L2', items: [stop('x1'), stop('y1')] }]))
      .toEqual([[['x1']], [['y1']]]);
  });

  it('drops a layover id the trip does not have and blocks with no valid item', () => {
    expect(check([{ layoverId: 'L2', items: [stop('y1')] }], undefined, [L1])).toEqual([undefined, undefined]);
    expect(check([{ layoverId: 'L1', items: [stop('zzz'), stop('x1', { forPeople: ['P9'] })] }])).toEqual([undefined, undefined]);
  });

  it('blanks a reason with a person id and keeps at most 3 items', () => {
    expect(check([{ layoverId: 'L1', items: ['x1', 'x2', 'x3', 'x4'].map((id) => stop(id)) }])).toEqual([[['x1', 'x2', 'x3']], undefined]);
    const res = validateGeneratedPlan({
      plan: { ...plan([item('a1')]), layovers: [{ layoverId: 'L1', items: [stop('x1', { reason: 'for P1' })] }] },
      placesByCity: sets, cities, dates, refs, layovers: [L1], placeNames: [],
    });
    expect(res.ok && res.days[0]!.layovers![0]!.items[0]!.reason).toBe('');
  });

  it('a plan with places only in a layover is still an empty plan', () => {
    expect(check([{ layoverId: 'L1', items: [stop('x1')] }], plan([], []))).toBe('empty_plan');
  });
});

describe('parseGeneratedPlan', () => {
  const days = plan([item('a1')]).days;
  const good = { placeId: 'x1', reason: 'r', forPeople: ['P1'] };

  it.each([['missing', undefined], ['null', null], ['not an array', 'x'], ['junk blocks', [1, null, { layoverId: 'L9', items: [] }, { layoverId: 'L1' }]]])(
    '%s layovers leave the days intact',
    (_name, layovers) => {
      expect(parseGeneratedPlan({ days, layovers })).toEqual({ days, layovers: [] });
    },
  );

  it('keeps the valid items of a partly malformed block', () => {
    const blocks = [{ layoverId: 'L1', items: [{ placeId: 1 }, good] }, { layoverId: 'L2', items: 'x' }];
    expect(parseGeneratedPlan({ days, layovers: blocks })).toEqual({ days, layovers: [{ layoverId: 'L1', items: [good] }] });
  });

  it.each([null, 'x', {}, { days: [] }])('is null for bad days: %j', (raw) => {
    expect(parseGeneratedPlan(raw)).toBeNull();
  });
});

describe('townsWithoutDay', () => {
  const day = (city: { cityIata: string } | { cityPlaceId: string }, items: StoredPlanDay['items'] = []): StoredPlanDay =>
    StoredPlanDaySchema.parse({ date: '2026-12-01', ...city, items });
  const days = [day({ cityIata: 'LIS' }), day({ cityPlaceId: 't1' })];

  it('returns the towns no day is in, in their order', () => {
    expect(townsWithoutDay(days, ['t2', 't1', 't3'])).toEqual(['t2', 't3']);
  });

  it('a day without items still counts for its town', () => {
    expect(townsWithoutDay(days, ['t1'])).toEqual([]);
  });

  it('an airport day counts for its IATA id, not for a place id, and no towns means none missing', () => {
    expect(townsWithoutDay(days, ['LIS'])).toEqual([]);
    expect(townsWithoutDay([day({ cityIata: 'LIS' })], ['t1'])).toEqual(['t1']);
    expect(townsWithoutDay(days, [])).toEqual([]);
  });
});
