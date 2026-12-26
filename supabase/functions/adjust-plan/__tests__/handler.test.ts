import { AIRPORTS } from '../../../../src/data/airports';
import { ADJUST_REASON_NOTES } from '../../../../src/lib/adjust-prompt';
import {
  AdjustPlanAcceptResponseSchema,
  AdjustPlanErrorSchema,
  AdjustPlanProposeResponseSchema,
  AdjustPlanRejectResponseSchema,
  AdjustPlanSendResponseSchema,
  PlanAdjustReasonSchema,
  PlanChangeRequestSchema,
  type PlanChangeRequest,
  type PlanChangeStatus,
  type PlanChangeTarget,
} from '../../../../src/schemas/plan-adjust';
import { TripPlanSchema, type StoredPlanDay, type TripPlan } from '../../../../src/schemas/trip-plan';
import type { PlanTrip } from '../../generate-trip-plan/handler';
import { handleAdjustPlan, type AdjustPorts, type PromptInput } from '../handler';

const OWNER = '11111111-1111-4111-8111-111111111111';
const FRIEND = '55555555-5555-4555-8555-555555555555';
const FRIEND2 = '66666666-6666-4666-8666-666666666666';
const TRIP_ID = '22222222-2222-4222-8222-222222222222';
const MEMBER = '33333333-3333-4333-8333-333333333333';
const REQ = '44444444-4444-4444-8444-444444444444';
const OTHER_REQ = '77777777-7777-4777-8777-777777777777';
const OTHER_TRIP = '88888888-8888-4888-8888-888888888888';
/** PRO only through an unlock of this owner's trip (trip-pro): true for exactly one organizer + trip pair. */
const unlockedFor = (tripId: string) => async (ownerId: string, id: string) => ownerId === OWNER && id === tripId;
const DATE = '2026-12-02';
const DAY1 = '2026-12-01';
const VERSION = '2026-12-01T10:00:00.123456+00:00';

const TRIP: PlanTrip = {
  ownerId: OWNER,
  destination: 'LIS',
  startDate: DAY1,
  endDate: '2026-12-03',
  ownerInterests: ['museums'],
  members: [{ id: MEMBER, interests: ['local_cuisine'] }],
  segments: [],
};

const item = (placeId: string, slot: 'morning' | 'afternoon' | 'evening', reason = 'Nice.') => ({
  placeId,
  slot,
  reason,
  forPeople: ['owner' as const],
});
const LAYOVER = {
  airportIata: 'LIS',
  start: '2026-12-01T08:00:00Z',
  end: '2026-12-01T16:00:00Z',
  items: [{ placeId: 'lay', reason: 'Art.', forPeople: ['owner' as const] }],
  direction: 'outbound' as const,
};
const DAYS: StoredPlanDay[] = [
  { date: DAY1, cityIata: 'LIS', items: [item('other-day', 'afternoon')], layovers: [LAYOVER] },
  {
    date: DATE,
    cityIata: 'LIS',
    items: [item('cafe', 'morning', 'Coffee.'), item('park', 'afternoon', 'Walk.'), item('shop', 'afternoon'), item('bar', 'evening')],
    layovers: [],
  },
];
const planOf = (days: StoredPlanDay[] = DAYS): TripPlan => TripPlanSchema.parse({ tripId: TRIP_ID, model: 'm', createdAt: '2026-12-01T10:00:00Z', days });

const TARGETS = {
  item: { kind: 'item', date: DATE, slot: 'afternoon', placeId: 'park' },
  slot: { kind: 'slot', date: DATE, slot: 'afternoon' },
  day: { kind: 'day', date: DATE },
} satisfies Record<string, PlanChangeTarget>;
type Kind = keyof typeof TARGETS;
const KINDS = Object.keys(TARGETS) as Kind[];
const SCOPE: Record<Kind, string[]> = { item: ['park'], slot: ['park', 'shop'], day: ['cafe', 'park', 'shop', 'bar'] };

const place = (id: string, name = `Zzyzx ${id}`) => ({
  id,
  displayName: { text: name },
  formattedAddress: 'Street 1',
  location: { latitude: 38.7, longitude: -9.1 },
  types: ['museum'],
  googleMapsUri: `https://maps.google.com/?cid=${id}`,
});
const FOUND = ['new-1', 'new-2', 'new-3', 'new-4', 'new-5'].map((id) => place(id));

const answer = (ids: string[], slot = 'afternoon', reason = 'A good fit.') =>
  JSON.stringify({ items: ids.map((placeId) => ({ placeId, slot, reason, forPeople: ['P1', 'P2'] })) });

const requestOf = (kind: Kind, over: Partial<PlanChangeRequest> = {}): PlanChangeRequest =>
  PlanChangeRequestSchema.parse({
    id: REQ,
    tripId: TRIP_ID,
    requestedBy: FRIEND,
    target: TARGETS[kind],
    reason: 'not_for_me',
    replacement: [item('new-1', 'afternoon')],
    replacedPlaceIds: SCOPE[kind],
    status: 'pending',
    createdAt: '2026-12-01T12:00:00Z',
    ...over,
  });

// A later plan without the layover, so a request that brings 'lay' in is up to date again.
const NEWER: StoredPlanDay[] = [{ ...DAYS[0]!, layovers: [] }, DAYS[1]!];
/** The first read gets DAYS, every later one `later` (null: the plan is gone). */
const thenPlan = (later: StoredPlanDay[] | null): AdjustPorts['loadPlan'] => {
  let reads = 0;
  return async () => (reads++ === 0 ? { plan: planOf(), version: VERSION } : later && { plan: planOf(later), version: 'newer' });
};

interface Setup {
  user?: string;
  trip?: PlanTrip | null;
  days?: StoredPlanDay[];
  requests?: PlanChangeRequest[];
  over?: Partial<AdjustPorts>;
}

// Casts in this file wrap or widen fakes to record calls; the recorded bodies are asserted by value.
function setup({ user = OWNER, trip = TRIP, days = DAYS, requests = [], over = {} }: Setup = {}) {
  const calls: string[] = [];
  const store = new Map(requests.map((r) => [r.id, r]));
  const seen: {
    prompts: PromptInput[];
    searches: { locationRestriction: { circle: { center: unknown; radius: number } } }[];
    located: string[];
    saved?: PlanChangeRequest;
    accepted?: { days: StoredPlanDay[]; expectedVersion: string; nextCreatedAt: string };
    quota?: [string, number];
    pro?: string;
    proTrip?: string;
  } = { prompts: [], searches: [], located: [] };
  const base: AdjustPorts = {
    airports: AIRPORTS,
    authenticate: async () => ({ kind: 'user', id: user }),
    loadTrip: async () => trip,
    // As in the database, an accepted change is what the next read gets.
    loadPlan: async () => ({ plan: planOf(seen.accepted?.days ?? days), version: VERSION }),
    isViewer: async (_tripId, userId) => userId === FRIEND || userId === FRIEND2,
    isPro: async (userId, tripId) => {
      seen.pro = userId;
      seen.proTrip = tripId;
      return true;
    },
    consumeQuota: async (userId, limit) => {
      seen.quota = [userId, limit];
      return 2;
    },
    refundQuota: async () => {},
    remainingQuota: async () => 3,
    placeLocation: async (id) => {
      seen.located.push(id);
      return { latitude: 38.71, longitude: -9.14 };
    },
    nearbySearch: async (body) => {
      seen.searches.push(body as (typeof seen.searches)[number]);
      return { places: FOUND };
    },
    generateReplacement: async (input) => {
      seen.prompts.push(input);
      return answer(['new-1']);
    },
    generateKeep: async (input) => {
      seen.prompts.push(input);
      return JSON.stringify({ keep: ['park'] });
    },
    listRequests: async (_tripId, statuses) => [...store.values()].filter((r) => statuses.includes(r.status)),
    loadRequest: async (id, tripId) => (store.get(id)?.tripId === tripId ? store.get(id)! : null),
    saveDraft: async (request) => {
      seen.saved = request;
      store.set(request.id, request);
      return 'ok';
    },
    setStatus: async (id, from, to) => {
      const current = store.get(id);
      if (current?.status !== from) return 'conflict';
      store.set(id, { ...current, status: to });
      return 'ok';
    },
    friendMemberIds: async () => ({}),
    // The rules of add_place_proposal / accept_place_proposal; their atomicity is tested in SQL.
    addPlaceProposal: async (request, settledIds, limit) => {
      const all = [...store.values()].filter((r) => r.target.kind === 'place');
      const same = (r: PlanChangeRequest) => JSON.stringify(r.target) === JSON.stringify(request.target);
      if (all.some((r) => same(r) && (r.status === 'pending' || (r.status === 'accepted' && !settledIds.includes(r.id))))) return 'duplicate';
      if (all.filter((r) => r.status === 'pending' && r.requestedBy === request.requestedBy).length >= limit) return 'limit_reached';
      store.set(request.id, request);
      return 'ok';
    },
    acceptPlace: async (_tripId, id, settledIds, limit) => {
      const waiting = [...store.values()].filter((r) => r.target.kind === 'place' && r.status === 'accepted' && !settledIds.includes(r.id));
      if (waiting.length >= limit) return 'limit_reached';
      if (store.get(id)?.status !== 'pending') return 'not_pending';
      store.set(id, { ...store.get(id)!, status: 'accepted' });
      return 'accepted';
    },
    acceptChange: async (_tripId, id, newDays, expectedVersion, nextCreatedAt) => {
      seen.accepted = { days: newDays, expectedVersion, nextCreatedAt };
      store.set(id, { ...store.get(id)!, status: 'accepted' });
      return 'accepted';
    },
  };
  // Records the order of every port call, overridden ones too.
  const ports = Object.fromEntries(
    Object.entries({ ...base, ...over }).map(([name, value]) => [
      name,
      typeof value === 'function'
        ? (...args: unknown[]) => {
            calls.push(name);
            return (value as (...a: unknown[]) => unknown)(...args);
          }
        : value,
    ]),
  ) as unknown as AdjustPorts;
  return { ports, calls, seen, store };
}

const call = (ports: AdjustPorts, body: unknown, over: { method?: string; authorization?: string | null } = {}) =>
  handleAdjustPlan({ method: 'POST', authorization: 'Bearer jwt', body, ...over }, ports);
const propose = (target: PlanChangeTarget, reason = 'not_for_me') => ({ action: 'propose', tripId: TRIP_ID, target, reason, locale: 'en' });
const act = (action: 'send' | 'accept' | 'reject', requestId = REQ) => ({ action, tripId: TRIP_ID, requestId });
const error = (status: number, code: string) => ({ status, body: AdjustPlanErrorSchema.parse({ error: code }) });
const boom = async (): Promise<never> => {
  throw new Error('boom');
};
const dataOf = (input: PromptInput) => JSON.parse(input.data.slice(input.data.indexOf('{')));
const proposed = async (ports: AdjustPorts, body: unknown) => {
  const res = await call(ports, body);
  expect(res.status).toBe(200);
  return AdjustPlanProposeResponseSchema.parse(res.body);
};
const fits: Record<Kind, string> = { item: answer(['new-1']), slot: answer(['new-1', 'new-2']), day: answer(['new-1'], 'morning') };
const withAnswer = (text: string): Partial<AdjustPorts> => ({ generateReplacement: async () => text });

let logged: unknown[][];
beforeEach(() => {
  logged = [];
  for (const level of ['error', 'warn', 'log'] as const) jest.spyOn(console, level).mockImplementation((...args) => void logged.push(args));
});
afterEach(() => {
  jest.restoreAllMocks();
  // Event names only.
  for (const args of logged) expect(args).toEqual([expect.stringMatching(/^[a-z_]+$/)]);
});

describe('common', () => {
  it('405 and 401', async () => {
    const { ports } = setup();
    expect(await call(ports, {}, { method: 'GET' })).toEqual(error(405, 'invalid_input'));
    expect(await call(ports, {}, { authorization: null })).toEqual(error(401, 'unauthorized'));
    expect(await call(setup({ over: { authenticate: async () => ({ kind: 'invalid' }) } }).ports, {})).toEqual(error(401, 'unauthorized'));
    expect(await call(setup({ over: { authenticate: boom } }).ports, {})).toEqual(error(500, 'upstream_failed'));
  });

  it('400 for a bad body and for a Discover place with a bad id, before the trip is read', async () => {
    for (const body of [{}, { action: 'propose', tripId: TRIP_ID, target: { kind: 'place', placeId: 'x/../y' }, locale: 'en' }]) {
      const { ports, calls } = setup();
      expect(await call(ports, body)).toEqual(error(400, 'invalid_input'));
      expect(calls).toEqual(['authenticate']);
    }
  });

  const bodies = [propose(TARGETS.day), act('send'), act('accept'), act('reject')];

  it('the same 403 for a stranger, an unlinked member and a missing trip, on every action', async () => {
    for (const body of bodies) {
      for (const opts of [{ user: '99999999-9999-4999-8999-999999999999' }, { user: FRIEND, over: { isViewer: async () => false } }, { trip: null }]) {
        const { ports, calls } = setup({ ...opts, requests: [requestOf('item')] });
        expect(await call(ports, body)).toEqual(error(403, 'forbidden'));
        expect(calls.filter((c) => !['authenticate', 'loadTrip', 'isViewer'].includes(c))).toEqual([]);
      }
    }
  });

  it('403 for a friend calling accept or reject, and for the owner calling send', async () => {
    for (const [user, action] of [[FRIEND, 'accept'], [FRIEND, 'reject'], [OWNER, 'send']] as const) {
      const { ports, store } = setup({ user, requests: [requestOf('item', { status: action === 'send' ? 'draft' : 'pending', requestedBy: user })] });
      expect(await call(ports, act(action))).toEqual(error(403, 'forbidden'));
      expect(store.get(REQ)!.status).toBe(action === 'send' ? 'draft' : 'pending');
    }
  });

  it('500 when the trip or the membership cannot be read', async () => {
    expect(await call(setup({ over: { loadTrip: boom } }).ports, propose(TARGETS.day))).toEqual(error(500, 'upstream_failed'));
    expect(await call(setup({ user: FRIEND, over: { isViewer: boom } }).ports, propose(TARGETS.day))).toEqual(error(500, 'upstream_failed'));
  });
});

describe('propose: checks in order', () => {
  it.each([
    ['another place', { ...TARGETS.item, placeId: 'nope' }],
    ['another slot', { ...TARGETS.item, slot: 'morning' as const }],
    ['another date', { ...TARGETS.item, date: DAY1 }],
    ['an empty part of the day', { kind: 'slot' as const, date: DAY1, slot: 'morning' as const }],
    ['a date outside the plan', { kind: 'day' as const, date: '2026-12-03' }],
    ['a layover place', { kind: 'item' as const, date: DAY1, slot: 'afternoon' as const, placeId: 'lay' }],
  ])('404 for %s, nothing checked or consumed', async (_name, target) => {
    const { ports, calls } = setup();
    expect(await call(ports, propose(target))).toEqual(error(404, 'not_found'));
    expect(calls).not.toContain('isPro');
    expect(calls).not.toContain('consumeQuota');
  });

  it('404 without a plan, 500 when it cannot be read', async () => {
    expect(await call(setup({ over: { loadPlan: async () => null } }).ports, propose(TARGETS.day))).toEqual(error(404, 'not_found'));
    expect(await call(setup({ over: { loadPlan: boom } }).ports, propose(TARGETS.day))).toEqual(error(500, 'upstream_failed'));
  });

  it("checks the organizer's PRO, never the caller's", async () => {
    const without = setup({ user: FRIEND, over: { isPro: async (id) => id === FRIEND } });
    expect(await call(without.ports, propose(TARGETS.item))).toEqual(error(403, 'pro_required'));
    expect(without.calls).not.toContain('consumeQuota');
    const withPro = setup({ user: FRIEND, over: { isPro: async (id) => id === OWNER } });
    await proposed(withPro.ports, propose(TARGETS.item));
  });

  it('503 when RevenueCat fails, nothing consumed', async () => {
    const { ports, calls } = setup({ over: { isPro: boom } });
    expect(await call(ports, propose(TARGETS.item))).toEqual(error(503, 'upstream_failed'));
    expect(calls).not.toContain('consumeQuota');
  });

  it.each(KINDS)('409 already_pending for a friend when the same %s already waits, not for the owner', async (kind) => {
    const requests = [requestOf(kind, { requestedBy: FRIEND2 })];
    const friend = setup({ user: FRIEND, requests });
    expect(await call(friend.ports, propose(TARGETS[kind]))).toEqual(error(409, 'already_pending'));
    expect(friend.calls).not.toContain('consumeQuota');
    const owner = setup({ requests, over: withAnswer(fits[kind]) });
    await proposed(owner.ports, propose(TARGETS[kind]));
  });

  // A plan that changed since the request was sent: its new place is elsewhere in the plan now.
  const stale = (kind: Kind) => requestOf(kind, { requestedBy: FRIEND2, replacement: [item('lay', 'afternoon')] });

  it.each(KINDS)('expires a stale waiting %s request and goes on', async (kind) => {
    const { ports, calls, store } = setup({ user: FRIEND, requests: [stale(kind)], over: withAnswer(fits[kind]) });
    await proposed(ports, propose(TARGETS[kind]));
    expect(store.get(REQ)!.status).toBe('expired');
    expect(calls.indexOf('setStatus')).toBeLessThan(calls.indexOf('consumeQuota'));
  });

  it('keeps a request made for a plan saved after the one first read', async () => {
    const { ports, store } = setup({ user: FRIEND, requests: [stale('item')], over: { loadPlan: thenPlan(NEWER) } });
    expect(await call(ports, propose(TARGETS.item))).toEqual(error(409, 'already_pending'));
    expect(store.get(REQ)!.status).toBe('pending');
  });

  it('500 with nothing consumed when a stale request cannot be expired', async () => {
    const { ports, calls } = setup({ user: FRIEND, requests: [stale('item')], over: { setStatus: boom } });
    expect(await call(ports, propose(TARGETS.item))).toEqual(error(500, 'upstream_failed'));
    expect(calls).not.toContain('consumeQuota');
  });

  it('a waiting request for another target does not block', async () => {
    const { ports } = setup({ user: FRIEND, requests: [requestOf('slot')] });
    await proposed(ports, propose(TARGETS.item));
  });

  it("429 on the caller's daily limit, no Google call and no refund", async () => {
    const { ports, calls } = setup({ user: FRIEND, over: { consumeQuota: async () => null } });
    expect(await call(ports, propose(TARGETS.item))).toEqual(error(429, 'limit_reached'));
    for (const name of ['placeLocation', 'nearbySearch', 'generateReplacement', 'refundQuota']) expect(calls).not.toContain(name);
  });

  it('takes one of 3 daily proposals of the caller', async () => {
    const { ports, seen } = setup({ user: FRIEND });
    expect((await proposed(ports, propose(TARGETS.item))).remainingToday).toBe(2);
    expect(seen.quota).toEqual([FRIEND, 3]);
    expect(seen.pro).toBe(OWNER);
    expect(seen.proTrip).toBe(TRIP_ID);
  });

  it("a friend proposes on the organizer's unlocked trip; an unlock of another trip does not count", async () => {
    await proposed(setup({ user: FRIEND, over: { isPro: unlockedFor(TRIP_ID) } }).ports, propose(TARGETS.item));
    const other = setup({ user: FRIEND, over: { isPro: unlockedFor(OTHER_TRIP) } });
    expect(await call(other.ports, propose(TARGETS.item))).toEqual(error(403, 'pro_required'));
  });

  it('a failed PRO check logs only pro_check_failed', async () => {
    await call(setup({ over: { isPro: boom } }).ports, propose(TARGETS.item));
    expect(logged).toEqual([['pro_check_failed']]);
  });
});

describe('propose: a removal that would empty the plan', () => {
  const only: StoredPlanDay[] = [{ date: DATE, cityIata: 'LIS', items: [item('park', 'afternoon')] }];

  it.each(KINDS)('422 no_places for a %s, owner and friend, nothing consumed or saved', async (kind) => {
    for (const user of [OWNER, FRIEND]) {
      const { ports, calls } = setup({ user, days: only });
      expect(await call(ports, propose(TARGETS[kind], 'too_packed'))).toEqual(error(422, 'no_places'));
      for (const name of ['consumeQuota', 'saveDraft', 'generateKeep', 'nearbySearch']) expect(calls).not.toContain(name);
    }
  });

  it('still replaces the only place for another reason', async () => {
    const { ports } = setup({ days: only });
    await proposed(ports, propose(TARGETS.item));
  });
});

describe('propose: a new place', () => {
  it.each(KINDS)('saves a draft of the caller for a %s', async (kind) => {
    const { ports, seen, calls } = setup({ user: FRIEND, over: withAnswer(fits[kind]) });
    const body = await proposed(ports, propose(TARGETS[kind]));
    expect(body.request).toMatchObject({
      tripId: TRIP_ID,
      requestedBy: FRIEND,
      target: TARGETS[kind],
      reason: 'not_for_me',
      status: 'draft',
      replacedPlaceIds: SCOPE[kind],
    });
    expect(body.request.replacement[0]).toEqual({
      placeId: 'new-1',
      slot: kind === 'day' ? 'morning' : 'afternoon',
      reason: 'A good fit.',
      forPeople: ['owner', MEMBER],
      match: { group: 'culture', count: 1, total: 2 },
    });
    expect(body.places.map((p) => p.placeId)).toEqual(body.request.replacement.map((i) => i.placeId));
    expect(body.places[0]).toMatchObject({ name: 'Zzyzx new-1', websiteUri: null });
    expect(seen.saved).toEqual(body.request);
    expect(calls).not.toContain('refundQuota');
  });

  it("tells the model the slots, the count, the reason and the group's interests, and nothing personal", async () => {
    for (const [kind, slots, count] of [
      ['item', ['afternoon'], { min: 1, max: 1 }],
      ['slot', ['afternoon'], { min: 1, max: 2 }],
      ['day', ['morning', 'afternoon', 'evening'], { min: 1, max: 6 }],
    ] as const) {
      const prompts: PromptInput[] = [];
      const { ports } = setup({ over: { generateReplacement: async (input) => (prompts.push(input), fits[kind]) } });
      await proposed(ports, propose(TARGETS[kind], 'too_expensive'));
      const data = dataOf(prompts[0]!);
      expect(data).toMatchObject({ date: DATE, slots, count, reason: ADJUST_REASON_NOTES.too_expensive });
      expect(data.people).toEqual([
        { personId: 'P1', interests: ['museums'] },
        { personId: 'P2', interests: ['local_cuisine'] },
      ]);
      expect(data.candidates[0]).toEqual({ placeId: 'new-1', name: 'Zzyzx new-1', category: 'museum', types: ['museum'] });
      const all = prompts[0]!.systemInstruction + prompts[0]!.data;
      for (const secret of [MEMBER, OWNER, TRIP_ID]) expect(all).not.toContain(secret);
    }
  });

  it('has a fixed note for every reason', () => {
    expect(Object.keys(ADJUST_REASON_NOTES).sort()).toEqual([...PlanAdjustReasonSchema.options].sort());
    for (const note of Object.values(ADJUST_REASON_NOTES)) expect(note.length).toBeGreaterThan(20);
    expect(ADJUST_REASON_NOTES.too_expensive).toMatch(/cheap or free/);
  });

  it('empties a reason that names a candidate', async () => {
    const { ports } = setup({ over: withAnswer(answer(['new-1'], 'afternoon', 'Better than Zzyzx new-2.')) });
    expect((await proposed(ports, propose(TARGETS.item))).request.replacement[0]!.reason).toBe('');
  });

  it('never offers a place of the plan or one that was turned down', async () => {
    const planPlaces = ['other-day', 'lay', 'cafe', 'park', 'shop', 'bar'];
    const requests = [
      requestOf('item', { id: REQ, status: 'accepted', replacedPlaceIds: ['park'], replacement: [item('newer', 'afternoon')] }),
      requestOf('slot', { id: OTHER_REQ, status: 'rejected', replacement: [item('new-2', 'afternoon')] }),
      requestOf('day', { id: FRIEND2, status: 'accepted', replacedPlaceIds: ['new-3'], replacement: [], reason: 'too_packed' }),
    ];
    const { ports, seen } = setup({
      requests,
      over: { nearbySearch: async () => ({ places: [...FOUND, ...planPlaces.map((id) => place(id))] }) },
    });
    await proposed(ports, propose(TARGETS.item));
    expect(dataOf(seen.prompts[0]!).candidates.map((c: { placeId: string }) => c.placeId)).toEqual(['new-1', 'new-4', 'new-5']);
  });

  it('searches 5 km around the target place', async () => {
    const { ports, seen } = setup();
    await proposed(ports, propose(TARGETS.item));
    expect(seen.located).toEqual(['park']);
    expect(seen.searches).toHaveLength(1);
    expect(seen.searches[0]!.locationRestriction.circle).toEqual({ center: { latitude: 38.71, longitude: -9.14 }, radius: 5000 });
  });

  it('searches again with the normal radius when fewer than 5 places are usable', async () => {
    let n = 0;
    const { ports, seen } = setup({
      over: { nearbySearch: async (body) => (seen.searches.push(body as never), { places: n++ === 0 ? FOUND.slice(0, 4) : FOUND }) },
    });
    await proposed(ports, propose(TARGETS.item));
    expect(seen.searches.map((s) => s.locationRestriction.circle.radius)).toEqual([5000, 20000]);
    expect(dataOf(seen.prompts[0]!).candidates).toHaveLength(5);
  });

  it.each(['item', 'slot'] as const)('too_far for a %s centres on a place outside the scope when there is one', async (kind) => {
    const { ports, seen } = setup({ over: withAnswer(fits[kind]) });
    await proposed(ports, propose(TARGETS[kind], 'too_far'));
    expect(seen.located).toEqual(['cafe']);
  });

  it("too_far for a whole day searches around the day's airport", async () => {
    const { ports, seen } = setup({ over: withAnswer(fits.day) });
    await proposed(ports, propose(TARGETS.day, 'too_far'));
    const lis = AIRPORTS.find((a) => a.iata === 'LIS')!;
    expect(seen.located).toEqual([]);
    expect(seen.searches[0]!.locationRestriction.circle.center).toEqual({ latitude: lis.latitude, longitude: lis.longitude });
  });

  it("too_far for a whole day searches around the day's town", async () => {
    const days: StoredPlanDay[] = [{ date: DATE, cityPlaceId: 'town', items: [item('park', 'afternoon')] }];
    const { ports, seen } = setup({ days, over: withAnswer(fits.day) });
    await proposed(ports, propose(TARGETS.day, 'too_far'));
    expect(seen.located).toEqual(['town']);
  });

  it("uses the day's airport when the place has no location", async () => {
    const { ports, seen } = setup({ over: { placeLocation: async () => null } });
    await proposed(ports, propose(TARGETS.item));
    const lis = AIRPORTS.find((a) => a.iata === 'LIS')!;
    expect(seen.searches[0]!.locationRestriction.circle.center).toEqual({ latitude: lis.latitude, longitude: lis.longitude });
  });

  it("uses Place Details of the day's town when the place has no location", async () => {
    const days: StoredPlanDay[] = [{ date: DATE, cityPlaceId: 'town', items: [item('park', 'afternoon')] }];
    const located: string[] = [];
    const { ports } = setup({
      days,
      over: { placeLocation: async (id) => (located.push(id), id === 'town' ? { latitude: 1, longitude: 2 } : null) },
    });
    await proposed(ports, propose(TARGETS.item));
    expect(located).toEqual(['park', 'town']);
  });

  it.each<[string, Partial<AdjustPorts>, number, string]>([
    ['listing turned-down places fails', { listRequests: boom }, 500, 'upstream_failed'],
    ['Place Details fails', { placeLocation: boom }, 502, 'upstream_failed'],
    ['the search fails', { nearbySearch: boom }, 502, 'upstream_failed'],
    ['the airport of the day is unknown and the place has no location', { placeLocation: async () => null, airports: [] }, 500, 'upstream_failed'],
    ['Gemini fails', { generateReplacement: boom }, 502, 'upstream_failed'],
    ['the answer is not JSON', withAnswer('nope'), 502, 'upstream_failed'],
    ['the answer has no items', withAnswer('{"items":[]}'), 502, 'upstream_failed'],
    ['the answer has an unknown place', withAnswer(answer(['made-up'])), 502, 'upstream_failed'],
    ['the answer has another slot', withAnswer(answer(['new-1'], 'evening')), 502, 'upstream_failed'],
    ['the answer has too many items', withAnswer(answer(['new-1', 'new-2'])), 502, 'upstream_failed'],
    ['saving the draft fails', { saveDraft: boom }, 502, 'upstream_failed'],
  ])('refunds when %s', async (_name, over, status, code) => {
    const { ports, calls } = setup({ over });
    expect(await call(ports, propose(TARGETS.item))).toEqual(error(status, code));
    expect(calls.filter((c) => c === 'refundQuota')).toHaveLength(1);
  });

  it.each([
    ['slot', answer(['new-1', 'new-2', 'new-3'])],
    ['day', answer(['new-1', 'new-2', 'new-3', 'new-4', 'new-5', 'new-1', 'new-2'])],
  ] as const)('refunds too many places for a %s', async (kind, text) => {
    const { ports, calls } = setup({ over: withAnswer(text) });
    expect(await call(ports, propose(TARGETS[kind]))).toEqual(error(502, 'upstream_failed'));
    expect(calls).toContain('refundQuota');
  });

  it.each<[string, Partial<AdjustPorts>, StoredPlanDay[]]>([
    ['no usable place is found', { nearbySearch: async () => ({}) }, DAYS],
    ['there is no centre to search around', { placeLocation: async () => null }, [{ date: DATE, cityPlaceId: 'town', items: DAYS[1]!.items }]],
  ])('keeps the attempt counted when %s (D23)', async (_name, over, days) => {
    const { ports, calls } = setup({ over, days });
    expect(await call(ports, propose(TARGETS.item))).toEqual(error(422, 'no_places'));
    expect(calls).toContain('consumeQuota');
    expect(calls).not.toContain('refundQuota');
  });

  it.each(['conflict', 'gone'] as const)('keeps the attempt counted when saving the draft finds it %s', async (result) => {
    for (const reason of ['not_for_me', 'too_packed']) {
      const { ports, calls } = setup({ over: { saveDraft: async () => result, ...withAnswer(fits.day) } });
      expect(await call(ports, propose(TARGETS.day, reason))).toEqual(error(502, 'upstream_failed'));
      expect(calls).toContain('consumeQuota');
      expect(calls).not.toContain('refundQuota');
    }
  });

  it('a failed refund does not change the answer', async () => {
    const { ports } = setup({ over: { nearbySearch: boom, refundQuota: boom } });
    expect(await call(ports, propose(TARGETS.item))).toEqual(error(502, 'upstream_failed'));
  });
});

describe('propose: too packed', () => {
  const single: StoredPlanDay[] = [{ date: DATE, cityIata: 'LIS', items: [item('park', 'afternoon')] }, DAYS[0]!];

  it.each<[Kind, StoredPlanDay[]]>([
    ['item', DAYS],
    ['slot', single],
    ['day', single],
  ])('removes a single %s without AI, search or quota', async (kind, days) => {
    const { ports, calls, seen } = setup({ user: FRIEND, days });
    const body = await proposed(ports, propose(TARGETS[kind], 'too_packed'));
    expect(body).toMatchObject({ places: [], remainingToday: 3, request: { replacement: [], replacedPlaceIds: ['park'], status: 'draft' } });
    expect(seen.saved).toEqual(body.request);
    for (const name of ['consumeQuota', 'placeLocation', 'nearbySearch', 'generateReplacement', 'generateKeep']) expect(calls).not.toContain(name);
  });

  it.each(['slot', 'day'] as const)('lets the model choose what stays in a %s, without a search', async (kind) => {
    const days: StoredPlanDay[] = [
      {
        date: DATE,
        cityIata: 'LIS',
        items: [{ ...item('park', 'afternoon', 'Walk.'), addedBy: 'owner' }, { ...item('shop', 'afternoon'), forPeople: [MEMBER] }],
      },
    ];
    const { ports, calls, seen } = setup({ days });
    const body = await proposed(ports, propose(TARGETS[kind], 'too_packed'));
    // Kept items are stored exactly as in the plan.
    expect(body.request.replacement).toEqual([days[0]!.items[0]]);
    expect(body).toMatchObject({ places: [], remainingToday: 2, request: { replacedPlaceIds: ['park', 'shop'] } });
    for (const name of ['placeLocation', 'nearbySearch', 'generateReplacement']) expect(calls).not.toContain(name);
    expect(dataOf(seen.prompts[0]!)).toEqual({
      reason: ADJUST_REASON_NOTES.too_packed,
      count: { min: 1, max: 1 },
      people: [
        { personId: 'P1', interests: ['museums'] },
        { personId: 'P2', interests: ['local_cuisine'] },
      ],
      items: [
        { placeId: 'park', slot: 'afternoon', reason: 'Walk.', forPeople: ['P1'] },
        { placeId: 'shop', slot: 'afternoon', reason: 'Nice.', forPeople: ['P2'] },
      ],
    });
  });

  it.each([
    ['nothing is left', '{"keep":[]}'],
    ['nothing is removed', '{"keep":["park","shop"]}'],
    ['a place is not there', '{"keep":["bar"]}'],
    ['a place repeats', '{"keep":["park","park"]}'],
    ['it is not JSON', 'x'],
  ])('refunds when %s', async (_name, text) => {
    const { ports, calls } = setup({ over: { generateKeep: async () => text } });
    expect(await call(ports, propose(TARGETS.slot, 'too_packed'))).toEqual(error(502, 'upstream_failed'));
    expect(calls).toContain('refundQuota');
  });
});

describe('send', () => {
  const draft = (kind: Kind = 'item', over: Partial<PlanChangeRequest> = {}) => requestOf(kind, { status: 'draft', ...over });

  it('turns the own draft into a pending request', async () => {
    const { ports, store } = setup({ user: FRIEND, requests: [draft()] });
    const res = await call(ports, act('send'));
    expect(res.status).toBe(200);
    expect(AdjustPlanSendResponseSchema.parse(res.body).request.status).toBe('pending');
    expect(store.get(REQ)!.status).toBe('pending');
  });

  it.each<[string, PlanChangeRequest[]]>([
    ['unknown', []],
    ["somebody else's", [draft('item', { requestedBy: FRIEND2 })]],
    ['already sent', [requestOf('item')]],
    ['from another trip', [draft('item', { tripId: OTHER_REQ })]],
  ])('404 for a request that is %s', async (_name, requests) => {
    const { ports } = setup({ user: FRIEND, requests });
    expect(await call(ports, act('send'))).toEqual(error(404, 'not_found'));
  });

  it('expires a draft whose target changed', async () => {
    const { ports, store } = setup({ user: FRIEND, requests: [draft('slot', { replacedPlaceIds: ['park'] })] });
    expect(await call(ports, act('send'))).toEqual(error(409, 'expired'));
    expect(store.get(REQ)!.status).toBe('expired');
  });

  // The unique index: no second pending request while the other one waits.
  const uniquePending = (store: () => Map<string, PlanChangeRequest>): AdjustPorts['setStatus'] => async (id, from, to) => {
    const current = store().get(id);
    if (current?.status !== from) return 'conflict';
    if (to === 'pending' && [...store().values()].some((r) => r.status === 'pending')) return 'duplicate';
    store().set(id, { ...current, status: to });
    return 'ok';
  };

  it.each([
    ['stale', [item('lay', 'afternoon')], 200, 'pending', 'expired'],
    ['still valid', [item('new-2', 'afternoon')], 409, 'draft', 'pending'],
  ] as const)('a waiting request that is %s', async (_name, replacement, status, mine, theirs) => {
    const other = requestOf('item', { id: OTHER_REQ, requestedBy: FRIEND2, replacement: [...replacement] });
    const made: { store?: Map<string, PlanChangeRequest> } = {};
    const { ports, store } = setup({ user: FRIEND, requests: [draft(), other], over: { setStatus: uniquePending(() => made.store!) } });
    made.store = store;
    const res = await call(ports, act('send'));
    expect(res.status).toBe(status);
    if (status === 409) expect(res).toEqual(error(409, 'already_pending'));
    expect(store.get(REQ)!.status).toBe(mine);
    expect(store.get(OTHER_REQ)!.status).toBe(theirs);
  });

  it.each([
    ['made for a newer plan stays', NEWER, 409, 'pending'],
    ['stale when the plan is gone still expires', null, 200, 'expired'],
  ] as const)('a waiting request %s', async (_name, later, status, theirs) => {
    const other = requestOf('item', { id: OTHER_REQ, requestedBy: FRIEND2, replacement: [item('lay', 'afternoon')] });
    const made: { store?: Map<string, PlanChangeRequest> } = {};
    const over = { setStatus: uniquePending(() => made.store!), loadPlan: thenPlan(later) };
    const { ports, store } = setup({ user: FRIEND, requests: [draft(), other], over });
    made.store = store;
    expect((await call(ports, act('send'))).status).toBe(status);
    expect(store.get(OTHER_REQ)!.status).toBe(theirs);
  });

  it('retries only once', async () => {
    const { ports, calls } = setup({ user: FRIEND, requests: [draft()], over: { setStatus: async () => 'duplicate' } });
    expect(await call(ports, act('send'))).toEqual(error(409, 'already_pending'));
    expect(calls.filter((c) => c === 'setStatus')).toHaveLength(2);
  });

  it('409 already_pending when another request won, 404 when the draft is gone meanwhile', async () => {
    for (const [result, expected] of [['duplicate', error(409, 'already_pending')], ['conflict', error(404, 'not_found')]] as const) {
      const { ports } = setup({ user: FRIEND, requests: [draft()], over: { setStatus: async () => result } });
      expect(await call(ports, act('send'))).toEqual(expected);
    }
  });

  it('500 on a failure', async () => {
    const { ports } = setup({ user: FRIEND, over: { loadRequest: boom } });
    expect(await call(ports, act('send'))).toEqual(error(500, 'upstream_failed'));
  });
});

describe('accept', () => {
  const merged: Record<Kind, string[]> = {
    item: ['cafe', 'new-1', 'shop', 'bar'],
    slot: ['cafe', 'new-1', 'bar'],
    day: ['new-1'],
  };

  it.each(KINDS)('merges only the %s and saves with the raw plan version', async (kind) => {
    const { ports, seen, store } = setup({ requests: [requestOf(kind)] });
    const res = await call(ports, act('accept'));
    expect(res.status).toBe(200);
    const body = AdjustPlanAcceptResponseSchema.parse(res.body);
    expect(body.request.status).toBe('accepted');
    expect(body.plan!.days[1]!.items.map((i) => i.placeId)).toEqual(merged[kind]);
    expect(body.plan!.days[0]).toEqual(planOf().days[0]);
    expect(body.plan!.days).toEqual(seen.accepted!.days);
    expect(body.plan!.createdAt).toBe(seen.accepted!.nextCreatedAt);
    expect(seen.accepted!.expectedVersion).toBe(VERSION);
    expect(store.get(REQ)!.status).toBe('accepted');
    expect(seen.pro).toBe(OWNER);
  });

  it('keeps the slot order of a day replacement', async () => {
    const replacement = [item('new-1', 'evening'), item('new-2', 'morning')];
    const { ports, seen } = setup({ requests: [requestOf('day', { replacement })] });
    await call(ports, act('accept'));
    expect(seen.accepted!.days[1]!.items.map((i) => i.placeId)).toEqual(['new-2', 'new-1']);
  });

  it('removes a place and lets a day end up empty', async () => {
    const { ports, seen } = setup({ requests: [requestOf('day', { replacement: [], reason: 'too_packed' })] });
    expect((await call(ports, act('accept'))).status).toBe(200);
    expect(seen.accepted!.days[1]!.items).toEqual([]);
  });

  it('409 expired without any change when the whole plan would end up empty', async () => {
    const days: StoredPlanDay[] = [{ date: DATE, cityIata: 'LIS', items: [item('park', 'afternoon')] }];
    const { ports, calls, store } = setup({ days, requests: [requestOf('item', { replacement: [], reason: 'too_packed' })] });
    expect(await call(ports, act('accept'))).toEqual(error(409, 'expired'));
    expect(calls).not.toContain('acceptChange');
    expect(store.get(REQ)!.status).toBe('expired');
  });

  it("takes the owner's own draft even while a friend's request for the same target waits, which then expires", async () => {
    const requests = [requestOf('item', { status: 'draft', requestedBy: OWNER }), requestOf('item', { id: OTHER_REQ })];
    const { ports, store } = setup({ requests });
    expect((await call(ports, act('accept'))).status).toBe(200);
    expect(store.get(OTHER_REQ)!.status).toBe('expired');
  });

  it('expires only the other requests whose scope no longer matches', async () => {
    const bar: PlanChangeTarget = { kind: 'item', date: DATE, slot: 'evening', placeId: 'bar' };
    const requests = [
      requestOf('item'),
      requestOf('slot', { id: OTHER_REQ }),
      requestOf('item', { id: FRIEND2, target: bar, replacedPlaceIds: ['bar'], replacement: [item('new-2', 'evening')] }),
      requestOf('item', { id: MEMBER, target: bar, replacedPlaceIds: ['bar'], replacement: [item('new-1', 'evening')] }),
    ];
    const { ports, store } = setup({ requests });
    await call(ports, act('accept'));
    expect(store.get(OTHER_REQ)!.status).toBe('expired');
    expect(store.get(FRIEND2)!.status).toBe('pending');
    // Its new place is in the plan now.
    expect(store.get(MEMBER)!.status).toBe('expired');
  });

  it('keeps a request made for a plan saved after the accept', async () => {
    const bar: PlanChangeTarget = { kind: 'item', date: DATE, slot: 'evening', placeId: 'bar' };
    const newer = requestOf('item', { id: OTHER_REQ, target: bar, replacedPlaceIds: ['bar'], replacement: [item('lay', 'evening')] });
    const { ports, store } = setup({ requests: [requestOf('item'), newer], over: { loadPlan: thenPlan(NEWER) } });
    expect((await call(ports, act('accept'))).status).toBe(200);
    expect(store.get(OTHER_REQ)!.status).toBe('pending');
  });

  it('still succeeds when expiring the others fails', async () => {
    const { ports } = setup({ requests: [requestOf('item')], over: { listRequests: boom } });
    expect((await call(ports, act('accept'))).status).toBe(200);
  });

  it.each<[string, PlanChangeRequest[]]>([
    ['unknown', []],
    ["a friend's draft", [requestOf('item', { status: 'draft' })]],
    ['rejected', [requestOf('item', { status: 'rejected' })]],
    ['expired', [requestOf('item', { status: 'expired' })]],
    ['from another trip', [requestOf('item', { tripId: OTHER_REQ })]],
  ])('404 for a request that is %s', async (_name, requests) => {
    const { ports, calls } = setup({ requests });
    expect(await call(ports, act('accept'))).toEqual(error(404, 'not_found'));
    expect(calls).not.toContain('acceptChange');
  });

  it('cannot accept twice', async () => {
    const { ports } = setup({ requests: [requestOf('item')] });
    expect((await call(ports, act('accept'))).status).toBe(200);
    expect(await call(ports, act('accept'))).toEqual(error(404, 'not_found'));
  });

  it("needs the organizer's PRO", async () => {
    const without = setup({ requests: [requestOf('item')], over: { isPro: async () => false } });
    expect(await call(without.ports, act('accept'))).toEqual(error(403, 'pro_required'));
    expect(without.calls).not.toContain('acceptChange');
    const down = setup({ requests: [requestOf('item')], over: { isPro: boom } });
    expect(await call(down.ports, act('accept'))).toEqual(error(503, 'upstream_failed'));
  });

  it("accepting a friend's request works on the unlocked trip, not with an unlock of another trip", async () => {
    const requests = [requestOf('item', { requestedBy: FRIEND })];
    const unlocked = setup({ requests, over: { isPro: unlockedFor(TRIP_ID) } });
    expect((await call(unlocked.ports, act('accept'))).status).toBe(200);
    const other = setup({ requests: [requestOf('item', { requestedBy: FRIEND })], over: { isPro: unlockedFor(OTHER_TRIP) } });
    expect(await call(other.ports, act('accept'))).toEqual(error(403, 'pro_required'));
    const { ports, seen } = setup({ requests: [requestOf('item', { requestedBy: FRIEND })] });
    await call(ports, act('accept'));
    expect([seen.pro, seen.proTrip]).toEqual([OWNER, TRIP_ID]);
  });

  it.each<[string, Kind, StoredPlanDay[], Partial<PlanChangeRequest>]>([
    ['the place left the slot', 'item', [{ ...DAYS[1]!, items: [item('park', 'evening')] }], {}],
    ['the slot got another place', 'slot', [{ ...DAYS[1]!, items: [...DAYS[1]!.items, item('extra', 'afternoon')] }], {}],
    ['the day lost a place', 'day', [{ ...DAYS[1]!, items: DAYS[1]!.items.slice(1) }], {}],
    ['the day is gone', 'day', [DAYS[0]!], {}],
    ['the new place appeared elsewhere', 'item', DAYS, { replacement: [item('lay', 'afternoon')] }],
  ])('409 expired when %s, plan untouched', async (_name, kind, days, over) => {
    const { ports, calls, store } = setup({ days, requests: [requestOf(kind, over)] });
    expect(await call(ports, act('accept'))).toEqual(error(409, 'expired'));
    expect(calls).not.toContain('acceptChange');
    expect(store.get(REQ)!.status).toBe('expired');
  });

  it('reloads and retries when the plan changed meanwhile', async () => {
    let tries = 0;
    const versions: string[] = [];
    const { ports } = setup({
      requests: [requestOf('item')],
      over: {
        loadPlan: async () => ({ plan: planOf(), version: `v${tries}` }),
        acceptChange: async (_t, _r, _d, version) => (versions.push(version), tries++ === 0 ? 'plan_changed' : 'accepted'),
      },
    });
    expect((await call(ports, act('accept'))).status).toBe(200);
    expect(versions).toEqual(['v0', 'v1']);
  });

  it('checks the scope again before the retry', async () => {
    let tries = 0;
    const { ports } = setup({
      requests: [requestOf('item')],
      over: {
        loadPlan: async () => ({ plan: planOf(tries ? [DAYS[0]!] : DAYS), version: VERSION }),
        acceptChange: async () => (tries++, 'plan_changed'),
      },
    });
    expect(await call(ports, act('accept'))).toEqual(error(409, 'expired'));
    expect(tries).toBe(1);
  });

  it('gives up with 500 after 3 attempts; not_pending is 404; a failure is 500', async () => {
    const always = setup({ requests: [requestOf('item')], over: { acceptChange: async () => 'plan_changed' } });
    expect(await call(always.ports, act('accept'))).toEqual(error(500, 'upstream_failed'));
    expect(always.calls.filter((c) => c === 'acceptChange')).toHaveLength(3);
    const gone = setup({ requests: [requestOf('item')], over: { acceptChange: async () => 'not_pending' } });
    expect(await call(gone.ports, act('accept'))).toEqual(error(404, 'not_found'));
    const failed = setup({ requests: [requestOf('item')], over: { acceptChange: boom } });
    expect(await call(failed.ports, act('accept'))).toEqual(error(500, 'upstream_failed'));
  });
});

describe('reject', () => {
  it('rejects a pending request without asking about PRO', async () => {
    const { ports, calls, store } = setup({ requests: [requestOf('item')] });
    const res = await call(ports, act('reject'));
    expect(res.status).toBe(200);
    expect(AdjustPlanRejectResponseSchema.parse(res.body).request.status).toBe('rejected');
    expect(store.get(REQ)!.status).toBe('rejected');
    expect(calls).not.toContain('isPro');
  });

  it.each(['draft', 'accepted', 'rejected', 'expired'] satisfies PlanChangeStatus[])('404 for a %s request', async (status) => {
    const { ports, store } = setup({ requests: [requestOf('item', { status, requestedBy: OWNER })] });
    expect(await call(ports, act('reject'))).toEqual(error(404, 'not_found'));
    expect(store.get(REQ)!.status).toBe(status);
  });

  it('404 when another call decided first, and for a request of another trip', async () => {
    const raced = setup({ requests: [requestOf('item')], over: { setStatus: async () => 'conflict' } });
    expect(await call(raced.ports, act('reject'))).toEqual(error(404, 'not_found'));
    const foreign = setup({ requests: [requestOf('item', { tripId: OTHER_REQ })] });
    expect(await call(foreign.ports, act('reject'))).toEqual(error(404, 'not_found'));
  });
});

// Places picked in Discover (step 10b): a friend only proposes, the organizer decides, the plan is recalculated later.
describe('Discover places', () => {
  const proposePlace = (placeId = 'picked') => ({ action: 'propose', tripId: TRIP_ID, target: { kind: 'place', placeId }, locale: 'en' });
  const uuid = (n: number) => `99999999-9999-4999-8999-${String(n).padStart(12, '0')}`;
  const placeRequest = (placeId: string, over: Partial<PlanChangeRequest> = {}) =>
    requestOf('item', { target: { kind: 'place', placeId }, reason: null, replacement: [], replacedPlaceIds: [], ...over });
  const many = (n: number, over: Partial<PlanChangeRequest>, prefix = 'w') =>
    Array.from({ length: n }, (_, i) => placeRequest(`${prefix}-${i}`, { id: uuid(i + 1), ...over }));
  const friend = (s: Setup = {}) => setup({ user: FRIEND, ...s });

  describe('propose', () => {
    it('a linked friend creates a pending request: no AI, no Google, no quota, no draft', async () => {
      const { ports, calls, seen, store } = friend();
      const res = await call(ports, proposePlace());
      expect(res.status).toBe(200);
      const body = AdjustPlanProposeResponseSchema.parse(res.body);
      expect(body).toMatchObject({ places: [], remainingToday: 3 });
      expect(body.request).toMatchObject({
        tripId: TRIP_ID,
        requestedBy: FRIEND,
        target: { kind: 'place', placeId: 'picked' },
        reason: null,
        replacement: [],
        replacedPlaceIds: [],
        status: 'pending',
      });
      expect(store.get(body.request.id)).toEqual(body.request);
      expect(seen.pro).toBe(OWNER);
      for (const name of ['consumeQuota', 'placeLocation', 'nearbySearch', 'generateReplacement', 'generateKeep', 'saveDraft']) {
        expect(calls).not.toContain(name);
      }
    });

    it('works without a saved plan (D15)', async () => {
      const { ports } = friend({ over: { loadPlan: async () => null } });
      expect((await call(ports, proposePlace())).status).toBe(200);
    });

    it('400 for the owner: they pick places in the app', async () => {
      const { ports, calls } = setup();
      expect(await call(ports, proposePlace())).toEqual(error(400, 'invalid_input'));
      expect(calls).not.toContain('addPlaceProposal');
    });

    it('403 for a stranger or an unlinked member', async () => {
      const { ports, calls } = setup({ user: MEMBER });
      expect(await call(ports, proposePlace())).toEqual(error(403, 'forbidden'));
      expect(calls).not.toContain('addPlaceProposal');
    });

    it("needs the organizer's PRO; RevenueCat down is 503", async () => {
      const without = friend({ over: { isPro: async () => false } });
      expect(await call(without.ports, proposePlace())).toEqual(error(403, 'pro_required'));
      const down = friend({ over: { isPro: boom } });
      expect(await call(down.ports, proposePlace())).toEqual(error(503, 'upstream_failed'));
      for (const t of [without, down]) expect(t.calls).not.toContain('addPlaceProposal');
    });

    it("a friend proposes a place on the organizer's unlocked trip; an unlock of another trip does not count", async () => {
      expect((await call(friend({ over: { isPro: unlockedFor(TRIP_ID) } }).ports, proposePlace())).status).toBe(200);
      const other = friend({ over: { isPro: unlockedFor(OTHER_TRIP) } });
      expect(await call(other.ports, proposePlace())).toEqual(error(403, 'pro_required'));
      expect(other.calls).not.toContain('addPlaceProposal');
      const { ports, seen } = friend();
      await call(ports, proposePlace());
      expect([seen.pro, seen.proTrip]).toEqual([OWNER, TRIP_ID]);
    });

    it.each(['cafe', 'lay'])('409 already_in_plan for %s', async (placeId) => {
      const { ports, calls } = friend();
      expect(await call(ports, proposePlace(placeId))).toEqual(error(409, 'already_in_plan'));
      expect(calls).not.toContain('addPlaceProposal');
    });

    it('409 already_pending when the same place waits, whoever proposed it, or is accepted and not in the plan yet', async () => {
      for (const status of ['pending', 'accepted'] as const) {
        const { ports } = friend({ requests: [placeRequest('picked', { status, requestedBy: FRIEND2 })] });
        expect(await call(ports, proposePlace())).toEqual(error(409, 'already_pending'));
      }
    });

    it('takes it again after a rejection, or once a later accepted change turned it down', async () => {
      const removal = requestOf('item', {
        id: OTHER_REQ,
        status: 'accepted',
        replacedPlaceIds: ['picked'],
        target: { kind: 'item', date: DATE, slot: 'afternoon', placeId: 'picked' },
        createdAt: '2026-12-01T13:00:00Z',
      });
      for (const requests of [[placeRequest('picked', { status: 'rejected' })], [placeRequest('picked', { status: 'accepted' }), removal]]) {
        expect((await call(friend({ requests }).ports, proposePlace())).status).toBe(200);
      }
    });

    it('429 after 10 waiting proposals of this friend; those of others do not count', async () => {
      const own = friend({ requests: many(10, {}) });
      expect(await call(own.ports, proposePlace())).toEqual(error(429, 'limit_reached'));
      const others = friend({ requests: many(10, { requestedBy: FRIEND2 }) });
      expect((await call(others.ports, proposePlace())).status).toBe(200);
    });

    it('one of two parallel proposals of a place wins', async () => {
      const { ports } = friend();
      const results = await Promise.all([call(ports, proposePlace()), call(ports, proposePlace())]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    });

    it('500 when it cannot be saved', async () => {
      expect(await call(friend({ over: { addPlaceProposal: boom } }).ports, proposePlace())).toEqual(error(500, 'upstream_failed'));
    });
  });

  describe('accept', () => {
    it('marks it accepted and leaves the plan alone; no plan in the answer, no quota', async () => {
      const { ports, calls, seen, store } = setup({ requests: [placeRequest('picked')] });
      const res = await call(ports, act('accept'));
      expect(res.status).toBe(200);
      const body = AdjustPlanAcceptResponseSchema.parse(res.body);
      expect(body).toEqual({ request: expect.objectContaining({ id: REQ, status: 'accepted' }) });
      expect(store.get(REQ)!.status).toBe('accepted');
      expect(seen.pro).toBe(OWNER);
      for (const name of ['acceptChange', 'consumeQuota', 'placeLocation']) expect(calls).not.toContain(name);
    });

    it('works without a saved plan', async () => {
      const { ports } = setup({ requests: [placeRequest('picked')], over: { loadPlan: async () => null } });
      expect((await call(ports, act('accept'))).status).toBe(200);
    });

    it('403 for a friend; PRO required; 404 for another trip or when decided meanwhile', async () => {
      const requests = [placeRequest('picked')];
      expect(await call(friend({ requests }).ports, act('accept'))).toEqual(error(403, 'forbidden'));
      expect(await call(setup({ requests, over: { isPro: async () => false } }).ports, act('accept'))).toEqual(error(403, 'pro_required'));
      expect(await call(setup({ requests: [placeRequest('picked', { tripId: OTHER_REQ })] }).ports, act('accept'))).toEqual(error(404, 'not_found'));
      expect(await call(setup({ requests, over: { acceptPlace: async () => 'not_pending' } }).ports, act('accept'))).toEqual(error(404, 'not_found'));
    });

    it('429 when 10 accepted places already wait for a recalculation; those in the plan do not count', async () => {
      const full = setup({ requests: [placeRequest('picked'), ...many(10, { status: 'accepted' })] });
      expect(await call(full.ports, act('accept'))).toEqual(error(429, 'limit_reached'));
      expect(full.store.get(REQ)!.status).toBe('pending');
      const days: StoredPlanDay[] = [{ date: DATE, cityIata: 'LIS', items: [item('w-0', 'morning')] }];
      const one = setup({ days, requests: [placeRequest('picked'), ...many(10, { status: 'accepted' })] });
      expect((await call(one.ports, act('accept'))).status).toBe(200);
    });

    it('409 already_in_plan when the place got in meanwhile, and the request expires', async () => {
      const { ports, store } = setup({ requests: [placeRequest('cafe')] });
      expect(await call(ports, act('accept'))).toEqual(error(409, 'already_in_plan'));
      expect(store.get(REQ)!.status).toBe('expired');
    });
  });

  describe('reject', () => {
    it.each(['pending', 'accepted'] as const)('rejects a %s place that is not in the plan, without PRO', async (status) => {
      const { ports, calls, store } = setup({ requests: [placeRequest('picked', { status })] });
      const res = await call(ports, act('reject'));
      expect(res.status).toBe(200);
      expect(AdjustPlanRejectResponseSchema.parse(res.body).request.status).toBe('rejected');
      expect(store.get(REQ)!.status).toBe('rejected');
      expect(calls).not.toContain('isPro');
    });

    it('an accepted place that is in the plan stays accepted', async () => {
      const { ports, store } = setup({ requests: [placeRequest('cafe', { status: 'accepted' })] });
      expect(await call(ports, act('reject'))).toEqual(error(409, 'already_in_plan'));
      expect(store.get(REQ)!.status).toBe('accepted');
    });

    it('a pending place that got into the plan meanwhile is stored as expired', async () => {
      const { ports, store } = setup({ requests: [placeRequest('cafe')] });
      expect(AdjustPlanRejectResponseSchema.parse((await call(ports, act('reject'))).body).request.status).toBe('expired');
      expect(store.get(REQ)!.status).toBe('expired');
    });

    it('403 for a friend', async () => {
      expect(await call(friend({ requests: [placeRequest('picked')] }).ports, act('reject'))).toEqual(error(403, 'forbidden'));
    });
  });
});

describe('reject of a change whose target is not what it was', () => {
  it.each<[string, Partial<AdjustPorts>]>([
    ['the plan changed', { loadPlan: async () => ({ plan: planOf([DAYS[0]!]), version: VERSION }) }],
    ['the plan is gone', { loadPlan: async () => null }],
  ])('stores expired when %s', async (_name, over) => {
    const { ports, store } = setup({ requests: [requestOf('item')], over });
    const res = await call(ports, act('reject'));
    expect(AdjustPlanRejectResponseSchema.parse(res.body).request.status).toBe('expired');
    expect(store.get(REQ)!.status).toBe('expired');
  });
});
