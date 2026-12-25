import nearby from '../../../../src/lib/__tests__/fixtures/nearby-search.json';
import { AIRPORTS } from '../../../../src/data/airports';
import { ReplanDayProposeResponseSchema } from '../../../../src/schemas/day-replan';
import { TripPlanSchema, type TripPlan } from '../../../../src/schemas/trip-plan';
import type { PlanTrip } from '../../generate-trip-plan/handler';
import { handleReplanDay, type ReplanDraft, type ReplanPorts } from '../handler';

const USER = '11111111-1111-4111-8111-111111111111';
const TRIP_ID = '22222222-2222-4222-8222-222222222222';
const MEMBER = '33333333-3333-4333-8333-333333333333';
const DRAFT_ID = '44444444-4444-4444-8444-444444444444';
const PROPOSE = {
  action: 'propose',
  tripId: TRIP_ID,
  date: '2026-12-02',
  fromSlot: 'afternoon',
  reasons: ['rain'],
  locale: 'en',
};
const APPLY = { action: 'apply', tripId: TRIP_ID, draftId: DRAFT_ID };

const TRIP: PlanTrip = {
  ownerId: USER,
  destination: 'LIS',
  startDate: '2026-12-01',
  endDate: '2026-12-03',
  ownerInterests: ['museums'],
  members: [{ id: MEMBER, interests: ['local_cuisine'] }],
  segments: [],
};

const PLAN: TripPlan = {
  tripId: TRIP_ID,
  model: 'm',
  createdAt: '2026-12-01T10:00:00Z',
  days: [
    {
      date: '2026-12-01',
      cityIata: 'LIS',
      items: [{ placeId: 'ChIJ-lisbon-castle', slot: 'afternoon', reason: 'View.', forPeople: ['owner'] }],
    },
    {
      date: '2026-12-02',
      cityIata: 'LIS',
      items: [
        { placeId: 'ChIJ-lisbon-cafe', slot: 'morning', reason: 'Coffee.', forPeople: ['owner'] },
        { placeId: 'ChIJ-lisbon-park', slot: 'afternoon', reason: 'Walk.', forPeople: [MEMBER] },
      ],
    },
  ],
};

const GOOD = JSON.stringify({
  items: [{ placeId: 'ChIJ-lisbon-museum', slot: 'afternoon', reason: 'Indoors.', forPeople: ['P1', 'P2'] }],
});

const DRAFT: ReplanDraft = {
  id: DRAFT_ID,
  date: '2026-12-02',
  fromSlot: 'afternoon',
  items: [{ placeId: 'ChIJ-lisbon-museum', slot: 'evening', reason: 'Art.', forPeople: ['owner'] }],
};

const PLAN_VERSION = '2026-12-01T10:00:00.123456+00:00';

function makePorts(overrides: Partial<ReplanPorts> = {}) {
  const calls: string[] = [];
  const seen: {
    draft?: unknown;
    savedDays?: unknown;
    savedPlanArgs?: [string, unknown, string, string];
    data?: string;
    quota?: [string, number];
    pro?: [string, string];
  } = {};
  const ports: ReplanPorts = {
    airports: AIRPORTS,
    authenticate: async () => {
      calls.push('authenticate');
      return { kind: 'user', id: USER };
    },
    loadTrip: async () => {
      calls.push('loadTrip');
      return TRIP;
    },
    loadPlan: async () => {
      calls.push('loadPlan');
      return { plan: PLAN, version: PLAN_VERSION };
    },
    isPro: async (ownerId, tripId) => {
      calls.push('isPro');
      seen.pro = [ownerId, tripId];
      return true;
    },
    consumeQuota: async (userId, limit) => {
      calls.push('consumeQuota');
      seen.quota = [userId, limit];
      return 4;
    },
    refundQuota: async () => {
      calls.push('refundQuota');
    },
    nearbySearch: async () => {
      calls.push('nearbySearch');
      return nearby;
    },
    generateWithGemini: async ({ data }) => {
      calls.push('generateWithGemini');
      seen.data = data;
      return GOOD;
    },
    saveDraft: async (draft) => {
      calls.push('saveDraft');
      seen.draft = draft;
      return DRAFT_ID;
    },
    loadDraft: async () => {
      calls.push('loadDraft');
      return DRAFT;
    },
    savePlanDays: async (tripId, days, expectedVersion, nextCreatedAt) => {
      calls.push('savePlanDays');
      seen.savedDays = days;
      seen.savedPlanArgs = [tripId, days, expectedVersion, nextCreatedAt];
      return true;
    },
    deleteDraft: async () => {
      calls.push('deleteDraft');
    },
    ...overrides,
  };
  return { ports, calls, seen };
}

const req = (over: Partial<Parameters<typeof handleReplanDay>[0]> = {}) => ({
  method: 'POST',
  authorization: 'Bearer jwt',
  body: PROPOSE as unknown,
  ...over,
});
const throws = (): never => {
  throw new Error('boom');
};

describe('handleReplanDay', () => {
  beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it('401 without a token and for a rejected token', async () => {
    expect((await handleReplanDay(req({ authorization: null }), makePorts().ports)).status).toBe(401);
    const { ports } = makePorts({ authenticate: async () => ({ kind: 'invalid' }) });
    expect(await handleReplanDay(req(), ports)).toEqual({ status: 401, body: { error: 'unauthorized' } });
  });

  it('400 for an invalid body', async () => {
    const { ports, calls } = makePorts();
    const res = await handleReplanDay(req({ body: { ...PROPOSE, reasons: [] } }), ports);
    expect(res).toEqual({ status: 400, body: { error: 'invalid_input' } });
    expect(calls).toEqual(['authenticate']);
  });

  it('403 forbidden for a non-owner or missing trip, on both actions', async () => {
    for (const body of [PROPOSE, APPLY]) {
      for (const loadTrip of [async () => null, async () => ({ ...TRIP, ownerId: 'other' })]) {
        const { ports, calls } = makePorts({ loadTrip });
        expect(await handleReplanDay(req({ body }), ports)).toEqual({ status: 403, body: { error: 'forbidden' } });
        expect(calls).not.toContain('consumeQuota');
        expect(calls).not.toContain('loadDraft');
      }
    }
  });

  it('404 not_found when there is no plan or the date is not a plan day', async () => {
    for (const over of [{ loadPlan: async () => null }, {}]) {
      const { ports, calls } = makePorts(over);
      const body = 'loadPlan' in over ? PROPOSE : { ...PROPOSE, date: '2026-12-03' };
      expect(await handleReplanDay(req({ body }), ports)).toEqual({ status: 404, body: { error: 'not_found' } });
      expect(calls).not.toContain('consumeQuota');
    }
  });

  it('403 pro_required without the entitlement, no quota consumed', async () => {
    const { ports, calls } = makePorts({ isPro: async () => false });
    expect(await handleReplanDay(req(), ports)).toEqual({ status: 403, body: { error: 'pro_required' } });
    expect(calls).not.toContain('consumeQuota');
  });

  it('503 upstream_failed when RevenueCat fails, no quota consumed', async () => {
    const { ports, calls } = makePorts({ isPro: async () => throws() });
    expect(await handleReplanDay(req(), ports)).toEqual({ status: 503, body: { error: 'upstream_failed' } });
    expect(calls).not.toContain('consumeQuota');
  });

  it('the PRO check gets the organizer and the requested trip', async () => {
    const { ports, seen } = makePorts();
    await handleReplanDay(req(), ports);
    expect(seen.pro).toEqual([USER, TRIP_ID]);
  });

  it('a failed PRO check logs only the event name', async () => {
    await handleReplanDay(req(), makePorts({ isPro: async () => throws() }).ports);
    expect(jest.mocked(console.error).mock.calls).toEqual([['pro_check_failed']]);
  });

  it('429 after the daily limit, with the replan limit and no Google call', async () => {
    const { ports, calls, seen } = makePorts({
      consumeQuota: async (u, l) => {
        seen.quota = [u, l];
        return null;
      },
    });
    expect(await handleReplanDay(req(), ports)).toEqual({ status: 429, body: { error: 'limit_reached' } });
    expect(seen.quota).toEqual([USER, 5]);
    expect(calls).not.toContain('nearbySearch');
    expect(calls).not.toContain('refundQuota');
  });

  it.each<[string, Partial<ReplanPorts>]>([
    ['Places fails', { nearbySearch: async () => throws() }],
    ['Gemini fails', { generateWithGemini: async () => throws() }],
    ['Gemini returns non-JSON', { generateWithGemini: async () => 'nope' }],
    [
      'validation rejects a place outside the candidates',
      {
        generateWithGemini: async () =>
          JSON.stringify({ items: [{ placeId: 'ChIJ-made-up', slot: 'evening', reason: 'x', forPeople: ['P1'] }] }),
      },
    ],
    [
      'validation rejects a place already in the plan',
      {
        generateWithGemini: async () =>
          JSON.stringify({ items: [{ placeId: 'ChIJ-lisbon-castle', slot: 'evening', reason: 'x', forPeople: ['P1'] }] }),
      },
    ],
    ['saving the draft fails', { saveDraft: async () => throws() }],
  ])('502 + refund when %s', async (_name, over) => {
    const { ports, calls } = makePorts(over);
    expect(await handleReplanDay(req(), ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
    expect(calls).toContain('refundQuota');
  });

  it('422 no_places, counted (D23), when every candidate is already used', async () => {
    const { ports, calls } = makePorts({ nearbySearch: async () => ({}) });
    expect(await handleReplanDay(req(), ports)).toEqual({ status: 422, body: { error: 'no_places' } });
    expect(calls).not.toContain('refundQuota');
    expect(calls).not.toContain('generateWithGemini');
  });

  it('counts the attempt when the trip was deleted before the draft was saved', async () => {
    const { ports, calls } = makePorts({ saveDraft: async () => null });
    expect(await handleReplanDay(req(), ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
    expect(calls).not.toContain('refundQuota');
  });

  it('propose stores the draft and returns items, places and remaining', async () => {
    const { ports, calls, seen } = makePorts();
    const res = await handleReplanDay(req(), ports);
    expect(res.status).toBe(200);
    const body = ReplanDayProposeResponseSchema.parse(res.body);
    const items = [{ placeId: 'ChIJ-lisbon-museum', slot: 'afternoon', reason: 'Indoors.', forPeople: ['owner', MEMBER], match: { group: 'culture', count: 1, total: 2 } }];
    expect(body.items).toEqual(items);
    expect(body).toMatchObject({ draftId: DRAFT_ID, items, remainingToday: 4 });
    expect(body.places.map((p) => p.placeId)).toEqual(['ChIJ-lisbon-museum']);
    // Raw body: links are loaded later through place-details.
    expect((res.body as { places: unknown[] }).places[0]).toHaveProperty('websiteUri', null);
    expect(body.places[0]!.location).toEqual({ latitude: expect.any(Number), longitude: expect.any(Number) });
    expect(seen.draft).toEqual({ tripId: TRIP_ID, userId: USER, date: '2026-12-02', fromSlot: 'afternoon', items });
    // Places already in the plan are not offered to the model; only slots from fromSlot onward are.
    const data = JSON.parse(seen.data!.slice(seen.data!.indexOf('{')));
    expect(data.slots).toEqual(['afternoon', 'evening']);
    expect(data.candidates.map((c: { placeId: string }) => c.placeId)).not.toContain('ChIJ-lisbon-castle');
    expect(calls).not.toContain('refundQuota');
  });

  it('empties a reason that names a candidate, in the proposal and in the draft', async () => {
    const reason = 'Then walk to Miradouro das Portas do Sol.';
    const { ports, seen } = makePorts({
      generateWithGemini: async () =>
        JSON.stringify({ items: [{ placeId: 'ChIJ-lisbon-museum', slot: 'afternoon', reason, forPeople: ['P1'] }] }),
    });
    const body = ReplanDayProposeResponseSchema.parse((await handleReplanDay(req(), ports)).body);
    expect(body.items).toEqual([expect.objectContaining({ placeId: 'ChIJ-lisbon-museum', reason: '' })]);
    expect(seen.draft).toMatchObject({ items: body.items });
  });

  it('keeps the match of kept items, takes the draft one on apply and never shows it to the model', async () => {
    const kept = { group: 'food' as const, count: 2, total: 2 };
    const fresh = { group: 'culture' as const, count: 1, total: 2 };
    const day = PLAN.days[1]!;
    const stored: TripPlan = {
      ...PLAN,
      days: [PLAN.days[0]!, { ...day, items: day.items.map((i) => ({ ...i, match: kept })) }],
    };
    const loadPlan = async () => ({ plan: stored, version: PLAN_VERSION });

    const proposing = makePorts({ loadPlan });
    expect((await handleReplanDay(req(), proposing.ports)).status).toBe(200);
    expect(proposing.seen.data).not.toContain('"match"');

    const applying = makePorts({
      loadPlan,
      loadDraft: async () => ({ ...DRAFT, items: [{ ...DRAFT.items[0]!, match: fresh }] }),
    });
    const res = await handleReplanDay(req({ body: APPLY }), applying.ports);
    const items = TripPlanSchema.parse(res.body).days[1]!.items;
    expect(items.map((i) => i.match)).toEqual([kept, fresh]);
    expect(applying.seen.savedDays).toEqual(TripPlanSchema.parse(res.body).days);
  });

  it('never offers or accepts a place already used in a layover block', async () => {
    const layover = {
      airportIata: 'LIS',
      start: '2026-12-01T08:00:00Z',
      end: '2026-12-01T16:00:00Z',
      items: [{ placeId: 'ChIJ-lisbon-museum', reason: 'Art.', forPeople: ['owner' as const] }],
      direction: 'outbound' as const,
    };
    // The castle is free here, so it is still offered while the museum is not.
    const days = [{ ...PLAN.days[0], items: [], layovers: [layover] }, PLAN.days[1]];
    const { ports, calls, seen } = makePorts({
      loadPlan: async () => ({ plan: TripPlanSchema.parse({ ...PLAN, days }), version: PLAN_VERSION }),
    });
    // GOOD picks the museum.
    const res = await handleReplanDay(req(), ports);
    const data = JSON.parse(seen.data!.slice(seen.data!.indexOf('{')));
    const offered = data.candidates.map((c: { placeId: string }) => c.placeId);
    expect(offered).toContain('ChIJ-lisbon-castle');
    expect(offered).not.toContain('ChIJ-lisbon-museum');
    expect(res).toEqual({ status: 502, body: { error: 'upstream_failed' } });
    expect(calls).not.toContain('saveDraft');
    expect(calls).toContain('refundQuota');
  });

  it('apply merges the day, saves it with version guard, deletes the draft and returns the plan with updated createdAt, without Pro or quota', async () => {
    const { ports, calls, seen } = makePorts();
    const res = await handleReplanDay(req({ body: APPLY }), ports);
    expect(res.status).toBe(200);
    const plan = TripPlanSchema.parse(res.body);
    const expectedDays = [
      PLAN.days[0],
      {
        date: '2026-12-02',
        cityIata: 'LIS',
        items: [
          { placeId: 'ChIJ-lisbon-cafe', slot: 'morning', reason: 'Coffee.', forPeople: ['owner'] },
          { placeId: 'ChIJ-lisbon-museum', slot: 'evening', reason: 'Art.', forPeople: ['owner'] },
        ],
      },
    ];
    expect(plan.days).toEqual(expectedDays);
    const [, , , nextCreatedAt] = seen.savedPlanArgs!;
    expect(seen.savedPlanArgs).toEqual([TRIP_ID, expectedDays, PLAN_VERSION, nextCreatedAt]);
    expect(plan.createdAt).toBe(nextCreatedAt);
    expect(calls).toContain('deleteDraft');
    expect(calls).not.toContain('isPro');
    expect(calls).not.toContain('consumeQuota');
  });

  it('apply returns 404 not_found and does not delete draft when savePlanDays returns false', async () => {
    const savePlanDays = jest.fn(async () => false);
    const { ports, calls } = makePorts({ savePlanDays });
    expect(await handleReplanDay(req({ body: APPLY }), ports)).toEqual({ status: 404, body: { error: 'not_found' } });
    expect(savePlanDays).toHaveBeenCalledTimes(1);
    expect(calls).not.toContain('deleteDraft');
  });

  it('apply with a missing or foreign draft is 404', async () => {
    const { ports, calls } = makePorts({ loadDraft: async () => null });
    expect(await handleReplanDay(req({ body: APPLY }), ports)).toEqual({ status: 404, body: { error: 'not_found' } });
    expect(calls).not.toContain('savePlanDays');
  });
});
