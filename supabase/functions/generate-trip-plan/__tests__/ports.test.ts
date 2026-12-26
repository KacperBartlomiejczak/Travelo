import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { CityPickSchema, GeneratedPlanSchema } from '../../../../src/schemas/trip-plan';
import { CITY_FIELD_MASK, PLAN_NEARBY_FIELD_MASK, TEXT_SEARCH_FIELD_MASK } from '../../../../src/lib/place-types';
import { TOWN_DETAILS_FIELD_MASK } from '../../../../src/lib/town-search';
import { CITY_PICK_TIMEOUT_MS, createPorts, GEMINI_TIMEOUT_MS, generateJsonWithGemini, PLACES_TIMEOUT_MS } from '../ports';
import { createGeneratePorts } from '../required-ports';

const env = { placesApiKey: 'places-key', geminiApiKey: 'gemini-key', geminiModel: 'gemini-env-model' };
const airports = [] as const;
// Casts here are partial fakes: only what the port under test reads is provided.
const ok = (json: unknown) => ({ ok: true, status: 200, json: async () => json }) as Response;
const bad = (status: number, json: unknown = {}) => ({ ok: false, status, json: async () => json }) as Response;

function setup(response: Response, admin: unknown = {}) {
  const fetchMock = jest.fn(async (_url: string, _init?: RequestInit) => response);
  const ports = createPorts({
    admin: admin as SupabaseClient,
    fetch: fetchMock as unknown as typeof fetch,
    env,
    airports,
  });
  return { ports, fetchMock };
}

const rpcAdmin = (result: { data?: unknown; error?: unknown }) => {
  const rpc = jest.fn(async (_name: string, _args: unknown) => ({ data: null, error: null, ...result }));
  return { admin: { rpc }, rpc };
};

describe('generate-trip-plan ports', () => {
  it('exposes the model from env and the airport list', () => {
    const { ports } = setup(ok({}));
    expect(ports.model).toBe('gemini-env-model');
    expect(ports.airports).toBe(airports);
  });

  it('authenticates via the admin client and maps 401/403 to invalid', async () => {
    const auth = (getUser: unknown) => setup(ok({}), { auth: { getUser } }).ports;
    expect(await auth(async () => ({ data: { user: { id: 'u' } }, error: null })).authenticate('t')).toEqual({
      kind: 'user',
      id: 'u',
    });
    expect(await auth(async () => ({ data: { user: null }, error: { status: 403 } })).authenticate('t')).toEqual({
      kind: 'invalid',
    });
    await expect(auth(async () => ({ data: { user: null }, error: { status: 500 } })).authenticate('t')).rejects.toBeDefined();
  });

  it('consumes the quota with kind trip_plan', async () => {
    const { admin, rpc } = rpcAdmin({ data: 2 });
    expect(await setup(ok({}), admin).ports.consumeQuota('u', 3)).toBe(2);
    expect(rpc).toHaveBeenCalledWith('consume_ai_quota', { p_user_id: 'u', p_limit: 3, p_kind: 'trip_plan' });
  });

  it('returns null at the limit and throws on an rpc error or a bad result', async () => {
    expect(await setup(ok({}), rpcAdmin({ data: null }).admin).ports.consumeQuota('u', 3)).toBeNull();
    await expect(setup(ok({}), rpcAdmin({ error: new Error('x') }).admin).ports.consumeQuota('u', 3)).rejects.toBeDefined();
    await expect(setup(ok({}), rpcAdmin({ data: 'many' }).admin).ports.consumeQuota('u', 3)).rejects.toBeDefined();
  });

  it('refunds with kind trip_plan and throws on an rpc error', async () => {
    const { admin, rpc } = rpcAdmin({});
    await setup(ok({}), admin).ports.refundQuota('u');
    expect(rpc).toHaveBeenCalledWith('refund_ai_quota', { p_user_id: 'u', p_kind: 'trip_plan' });
    await expect(setup(ok({}), rpcAdmin({ error: new Error('x') }).admin).ports.refundQuota('u')).rejects.toBeDefined();
  });

  it('calls Nearby Search with the key, the given field mask and the body', async () => {
    const { ports, fetchMock } = setup(ok({ places: [] }));
    expect(await ports.nearbySearch({ a: 1 }, PLAN_NEARBY_FIELD_MASK)).toEqual({ places: [] });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://places.googleapis.com/v1/places:searchNearby');
    expect(init?.headers).toEqual(
      expect.objectContaining({ 'X-Goog-Api-Key': 'places-key', 'X-Goog-FieldMask': PLAN_NEARBY_FIELD_MASK }),
    );
    expect(JSON.parse(init?.body as string)).toEqual({ a: 1 });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('throws when Nearby Search fails', async () => {
    await expect(setup(bad(500)).ports.nearbySearch({}, PLAN_NEARBY_FIELD_MASK)).rejects.toThrow('Nearby Search failed: 500');
  });

  it('calls Nearby Search for cities with the key, the city field mask and the body', async () => {
    const { ports, fetchMock } = setup(ok({ places: [] }));
    expect(await ports.citySearch({ textQuery: 'city' })).toEqual({ places: [] });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://places.googleapis.com/v1/places:searchNearby');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual(
      expect.objectContaining({ 'X-Goog-Api-Key': 'places-key', 'X-Goog-FieldMask': CITY_FIELD_MASK }),
    );
    expect(JSON.parse(init?.body as string)).toEqual({ textQuery: 'city' });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('throws when the city search fails', async () => {
    await expect(setup(bad(500)).ports.citySearch({})).rejects.toThrow('City search failed: 500');
  });

  it('sends Gemini the instruction apart from the data, with the schema, low thinking and env model', async () => {
    const { fetchMock } = setup(ok({ candidates: [{ content: { parts: [{ text: '{"days":[]}' }] } }] }));
    const { $schema: _m, ...planSchema } = z.toJSONSchema(GeneratedPlanSchema);
    expect(
      await generateJsonWithGemini(
        { fetch: fetchMock as unknown as typeof fetch, apiKey: 'gemini-key', model: 'gemini-env-model', jsonSchema: planSchema },
        { systemInstruction: 'RULES', data: 'DATA {}' },
      ),
    ).toBe('{"days":[]}');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-env-model:generateContent');
    expect(init?.headers).toEqual({ 'Content-Type': 'application/json', 'x-goog-api-key': 'gemini-key' });
    const sent = JSON.parse(init?.body as string);
    expect(sent.systemInstruction).toEqual({ parts: [{ text: 'RULES' }] });
    expect(sent.contents).toEqual([{ role: 'user', parts: [{ text: 'DATA {}' }] }]);
    expect(sent.generationConfig.responseMimeType).toBe('application/json');
    expect(sent.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'low' });
    const { $schema: _marker, ...expected } = z.toJSONSchema(GeneratedPlanSchema);
    expect(sent.generationConfig.responseJsonSchema).toEqual(expected);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('keeps 2 Places stages (10 s) + city pick (15 s) + Gemini (80 s) under the 120 s the app waits', () => {
    expect(PLACES_TIMEOUT_MS).toBe(10_000);
    expect(CITY_PICK_TIMEOUT_MS).toBe(15_000);
    expect(GEMINI_TIMEOUT_MS).toBe(80_000);
    expect(2 * PLACES_TIMEOUT_MS + CITY_PICK_TIMEOUT_MS + GEMINI_TIMEOUT_MS).toBeLessThan(120_000);
  });

  it('city pick: same endpoint, instruction apart from data, CityPickSchema, low thinking, short timeout', async () => {
    const { ports, fetchMock } = setup(ok({ candidates: [{ content: { parts: [{ text: '{"cityIds":["C1"]}' }] } }] }));
    expect(await ports.pickCitiesWithGemini({ systemInstruction: 'RULES', data: 'DATA {}' })).toBe('{"cityIds":["C1"]}');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-env-model:generateContent');
    expect(init?.headers).toEqual({ 'Content-Type': 'application/json', 'x-goog-api-key': 'gemini-key' });
    const sent = JSON.parse(init?.body as string);
    expect(sent.systemInstruction).toEqual({ parts: [{ text: 'RULES' }] });
    expect(sent.contents).toEqual([{ role: 'user', parts: [{ text: 'DATA {}' }] }]);
    expect(sent.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'low' });
    const { $schema: _marker, ...expected } = z.toJSONSchema(CityPickSchema);
    expect(sent.generationConfig.responseJsonSchema).toEqual(expected);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('city pick: throws on an error status or an empty answer', async () => {
    const input = { systemInstruction: 's', data: 'd' };
    await expect(setup(bad(500)).ports.pickCitiesWithGemini(input)).rejects.toThrow('Gemini failed: 500');
    await expect(setup(ok({})).ports.pickCitiesWithGemini(input)).rejects.toThrow('Gemini returned no text');
  });

  it('throws on a Gemini error status or an empty answer', async () => {
    const gemini = (fetchMock: jest.Mock) =>
      generateJsonWithGemini({ fetch: fetchMock as unknown as typeof fetch, apiKey: 'k', model: 'm', jsonSchema: {} }, { systemInstruction: 's', data: 'd' });
    await expect(
      gemini(setup(bad(429, { error: { status: 'RESOURCE_EXHAUSTED', message: 'quota' } })).fetchMock),
    ).rejects.toThrow('Gemini failed: 429 RESOURCE_EXHAUSTED quota');
    await expect(gemini(setup(ok({})).fetchMock)).rejects.toThrow(
      'Gemini returned no text',
    );
  });

  it('upserts the plan per trip', async () => {
    const upsert = jest.fn(async (_row: unknown, _opts: unknown) => ({ error: null }));
    const from = jest.fn((_table: string) => ({ upsert }));
    const plan = {
      tripId: '22222222-2222-4222-8222-222222222222',
      days: [{ date: '2026-12-01', cityIata: 'LIS', items: [] }],
      model: 'm',
      createdAt: '2026-11-14T10:00:00.000Z',
    };
    await setup(ok({}), { from }).ports.savePlan(plan);
    expect(from).toHaveBeenCalledWith('trip_plans');
    expect(upsert).toHaveBeenCalledWith(
      { trip_id: plan.tripId, days: plan.days, model: 'm', created_at: plan.createdAt },
      { onConflict: 'trip_id' },
    );
  });

  it('throws when the upsert fails', async () => {
    const admin = { from: () => ({ upsert: async () => ({ error: new Error('x') }) }) };
    await expect(
      setup(ok({}), admin).ports.savePlan({ tripId: 't', days: [], model: 'm', createdAt: 'x' }),
    ).rejects.toBeDefined();
  });

  describe('loadTrip', () => {
    const rows: Record<string, unknown> = {
      trips: { owner_id: 'owner-1', destination: 'LIS', start_date: '2026-12-01', end_date: '2026-12-03' },
      trip_members: [
        { id: 'm-owner', role: 'owner', interests: ['museums'] },
        { id: 'm-friend', role: 'viewer', interests: ['nightlife'] },
      ],
      flight_segments: [
        {
          direction: 'outbound',
          position: 0,
          from_iata: 'WAW',
          to_iata: 'LIS',
          depart_at: '2026-12-01T10:00:00+00:00',
          depart_tz: 'Europe/Warsaw',
          arrive_at: '2026-12-01T14:30:00+00:00',
          arrive_tz: 'Europe/Lisbon',
        },
      ],
      profiles: { interests: ['local_cuisine'] },
    };
    // Minimal query builder: .select().eq() resolves to the rows, .maybeSingle() to one row.
    const adminFor = (data: Record<string, unknown>) => ({
      from: (table: string) => ({
        select: () => ({
          eq: () => {
            const result = { data: data[table], error: null };
            return { then: (f: (v: unknown) => unknown) => f(result), maybeSingle: async () => result };
          },
        }),
      }),
    });

    it('maps rows to the trip: organizer from the profile, friends without the owner row', async () => {
      const trip = await setup(ok({}), adminFor(rows)).ports.loadTrip('t');
      expect(trip).toEqual({
        ownerId: 'owner-1',
        destination: 'LIS',
        startDate: '2026-12-01',
        endDate: '2026-12-03',
        ownerInterests: ['local_cuisine'],
        members: [{ id: 'm-friend', interests: ['nightlife'] }],
        segments: [
          {
            direction: 'outbound',
            order: 0,
            fromIata: 'WAW',
            toIata: 'LIS',
            departAt: '2026-12-01T10:00:00+00:00',
            departTz: 'Europe/Warsaw',
            arriveAt: '2026-12-01T14:30:00+00:00',
            arriveTz: 'Europe/Lisbon',
          },
        ],
      });
    });

    it('returns null for a missing trip', async () => {
      expect(await setup(ok({}), adminFor({ ...rows, trips: null })).ports.loadTrip('t')).toBeNull();
    });
  });

  it('calls Text Search with the key, the text field mask and the body unchanged', async () => {
    const { ports, fetchMock } = setup(ok({ places: [] }));
    expect(await ports.textSearch({ textQuery: 'q' })).toEqual({ places: [] });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://places.googleapis.com/v1/places:searchText');
    expect(init?.headers).toEqual(
      expect.objectContaining({ 'X-Goog-Api-Key': 'places-key', 'X-Goog-FieldMask': TEXT_SEARCH_FIELD_MASK }),
    );
    const body = init?.body;
    if (typeof body !== 'string') throw new Error('body is not a string');
    expect(JSON.parse(body)).toEqual({ textQuery: 'q' });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    await expect(setup(bad(500)).ports.textSearch({})).rejects.toThrow('Text Search failed: 500');
  });

  describe('generateWithTools', () => {
    const tools = [{ functionDeclarations: [{ name: 'search_places' }] }];
    const contents = [{ role: 'user', parts: [{ text: 'DATA' }] }];
    const content = {
      role: 'model',
      parts: [{ functionCall: { id: 'c1', name: 'search_places', args: { query: 'x' } }, thoughtSignature: 'SIG==' }],
    };

    it('sends tools, toolConfig, schema and returns the content unchanged', async () => {
      const { ports, fetchMock } = setup(ok({ candidates: [{ content }] }));
      const toolConfig = { functionCallingConfig: { mode: 'AUTO' } };
      const schema = { type: 'object', marker: 'per-request' };
      const out = await ports.generateWithTools({
        systemInstruction: 'RULES',
        contents,
        tools,
        toolConfig,
        responseJsonSchema: schema,
        timeoutMs: 5,
      });
      expect(out).toEqual(content);
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-env-model:generateContent');
      expect(init?.headers).toEqual(expect.objectContaining({ 'x-goog-api-key': 'gemini-key' }));
      const body = init?.body;
      if (typeof body !== 'string') throw new Error('body is not a string');
      expect(JSON.parse(body)).toEqual({
        systemInstruction: { parts: [{ text: 'RULES' }] },
        contents,
        tools,
        toolConfig,
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: schema,
          thinkingConfig: { thinkingLevel: 'low' },
        },
      });
      expect(init?.signal).toBeInstanceOf(AbortSignal);
    });

    it('omits toolConfig when not given', async () => {
      const { ports, fetchMock } = setup(ok({ candidates: [{ content }] }));
      await ports.generateWithTools({ systemInstruction: 's', contents, tools, responseJsonSchema: {}, timeoutMs: 5 });
      const body = fetchMock.mock.calls[0]![1]?.body;
      if (typeof body !== 'string') throw new Error('body is not a string');
      expect(JSON.parse(body)).not.toHaveProperty('toolConfig');
    });

    it('throws with the Google status on failure and when there is no content', async () => {
      const input = { systemInstruction: 's', contents, tools, responseJsonSchema: {}, timeoutMs: 5 };
      await expect(
        setup(bad(429, { error: { status: 'RESOURCE_EXHAUSTED', message: 'quota' } })).ports.generateWithTools(input),
      ).rejects.toThrow('Gemini failed: 429 RESOURCE_EXHAUSTED quota');
      await expect(setup(ok({})).ports.generateWithTools(input)).rejects.toThrow('Gemini returned no content');
      await expect(setup(bad(503, null)).ports.generateWithTools(input)).rejects.toThrow('Gemini failed: 503');
      await expect(setup(ok(null)).ports.generateWithTools(input)).rejects.toThrow();
    });
  });
});

describe('generate-trip-plan ports: required places', () => {
  const details = {
    id: 'ChIJ-new-id',
    displayName: { text: 'Museu' },
    types: ['museum'],
    location: { latitude: 1, longitude: 2 },
    formattedAddress: 'Rua 1',
    googleMapsUri: 'https://maps.google.com/?cid=1',
  };

  it('reads Place Details with a small field mask', async () => {
    const { ports, fetchMock } = setup(ok(details));
    expect(await ports.placeDetails('ChIJ-a_1', 'pl')).toEqual({
      name: 'Museu',
      types: ['museum'],
      location: details.location,
      address: 'Rua 1',
      googleMapsUri: details.googleMapsUri,
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://places.googleapis.com/v1/places/ChIJ-a_1?languageCode=pl');
    expect(init.headers).toEqual({
      'X-Goog-Api-Key': 'places-key',
      'X-Goog-FieldMask': 'id,displayName,types,location,formattedAddress,googleMapsUri',
    });
    expect(init.signal).toBeDefined();
  });

  const badRequest = { code: 400, status: 'INVALID_ARGUMENT', message: 'bad' };

  it.each([
    ['404', bad(404)],
    ['400 without details', bad(400, { error: badRequest })],
    ['400 with details but no reason', bad(400, { error: { ...badRequest, details: [{ fieldViolations: [] }] } })],
    // Any other reason stays an unknown place: a refund here would make invented ids free (D23).
    ['400 with another reason', bad(400, { error: { ...badRequest, details: [{ reason: 'INVALID_PLACE_ID' }] } })],
    ['400 without an error object', bad(400, {})],
  ])('a %s answer is an unknown place', async (_name, response) => {
    expect(await setup(response).ports.placeDetails('ChIJ-a', 'en')).toBeNull();
  });

  // A bad key is our outage: the handler refunds a throw.
  it('throws on a 400 for a bad API key', async () => {
    const details = [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'API_KEY_INVALID' }];
    await expect(setup(bad(400, { error: { ...badRequest, details } })).ports.placeDetails('ChIJ-a', 'en')).rejects.toBeDefined();
  });

  it('throws on a 400 whose body is not JSON', async () => {
    const notJson = { ok: false, status: 400, json: async () => JSON.parse('<html>') } as unknown as Response;
    await expect(setup(notJson).ports.placeDetails('ChIJ-a', 'en')).rejects.toThrow(SyntaxError);
  });

  it('a place without a location is unavailable', async () => {
    expect(await setup(ok({ ...details, location: undefined })).ports.placeDetails('ChIJ-a', 'en')).toBeNull();
  });

  it('never calls Google with an id that could change the URL', async () => {
    const { ports, fetchMock } = setup(ok(details));
    for (const id of ['..', 'a/b', 'a?key=1']) expect(await ports.placeDetails(id, 'en')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['no name', { ...details, displayName: undefined }],
    ['no maps link', { ...details, googleMapsUri: undefined }],
    ['no body fields', null],
  ])('a 200 answer with %s is unavailable', async (_name, body) => {
    expect(await setup(ok(body)).ports.placeDetails('ChIJ-a', 'en')).toBeNull();
  });

  it('throws on another error', async () => {
    await expect(setup(bad(500)).ports.placeDetails('ChIJ-a', 'en')).rejects.toBeDefined();
  });

  it('throws when the body is not JSON', async () => {
    const notJson = { ok: true, status: 200, json: async () => JSON.parse('<html>') } as unknown as Response;
    await expect(setup(notJson).ports.placeDetails('ChIJ-a', 'en')).rejects.toThrow(SyntaxError);
  });

  it('saves the settings with the plan', async () => {
    const upsert = jest.fn(async (_row: unknown, _opts: unknown) => ({ error: null }));
    const settings = { scope: { kind: 'city_only' as const }, extraCities: [], preferences: [] };
    await setup(ok({}), { from: () => ({ upsert }) }).ports.savePlan({ tripId: 't', days: [], model: 'm', createdAt: 'x', settings });
    expect(upsert.mock.calls[0]![0]).toMatchObject({ settings });
  });
});

describe('generate-trip-plan ports: save over an expected version', () => {
  const plan = { tripId: 't', days: [], model: 'm', createdAt: 'new' };
  const table = (result: { data: unknown; error: Error | null }) => {
    const maybeSingle = jest.fn(async () => result);
    const select = jest.fn((_cols: string) => ({ maybeSingle }));
    const eqVersion = jest.fn((_col: string, _val: string) => ({ select }));
    const eqTrip = jest.fn((_col: string, _val: string) => ({ eq: eqVersion }));
    const update = jest.fn((_row: unknown) => ({ eq: eqTrip }));
    return { admin: { from: () => ({ update }) }, update, eqTrip, eqVersion };
  };

  it('updates only the row that still has that version', async () => {
    const t = table({ data: { trip_id: 't' }, error: null });
    await setup(ok({}), t.admin).ports.savePlan(plan, 'old');
    expect(t.update).toHaveBeenCalledWith({ trip_id: 't', days: [], model: 'm', created_at: 'new' });
    expect(t.eqTrip).toHaveBeenCalledWith('trip_id', 't');
    expect(t.eqVersion).toHaveBeenCalledWith('created_at', 'old');
  });

  it('reports a conflict when no row has that version (changed or gone)', async () => {
    await expect(setup(ok({}), table({ data: null, error: null }).admin).ports.savePlan(plan, 'old')).resolves.toBe('conflict');
  });

  it('throws when the database fails', async () => {
    const t = table({ data: null, error: new Error('x') });
    await expect(setup(ok({}), t.admin).ports.savePlan(plan, 'old')).rejects.toBeDefined();
  });

  it('a first save reports the trip as gone on a foreign key violation, throws on any other error', async () => {
    const save = (error: unknown) => setup(ok({}), { from: () => ({ upsert: async () => ({ error }) }) }).ports.savePlan(plan);
    await expect(save(null)).resolves.toBe('saved');
    await expect(save({ code: '23503' })).resolves.toBe('gone');
    await expect(save({ code: '08006' })).rejects.toBeDefined();
  });
});

describe('generate-trip-plan ports: save when there was no plan', () => {
  const plan = { tripId: 't', days: [], model: 'm', createdAt: 'new' };
  const save = (error: unknown) => {
    const insert = jest.fn(async (_row: unknown) => ({ error }));
    // No upsert here: it would overwrite a plan another run saved meanwhile.
    return { insert, result: setup(ok({}), { from: () => ({ insert }) }).ports.savePlan(plan, null) };
  };

  it('inserts only', async () => {
    const { insert, result } = save(null);
    await expect(result).resolves.toBe('saved');
    expect(insert).toHaveBeenCalledWith({ trip_id: 't', days: [], model: 'm', created_at: 'new' });
  });

  it('reports a plan saved meanwhile as a conflict and a deleted trip as gone, throws on any other error', async () => {
    await expect(save({ code: '23505' }).result).resolves.toBe('conflict');
    await expect(save({ code: '23503' }).result).resolves.toBe('gone');
    await expect(save({ code: '08006' }).result).rejects.toBeDefined();
  });
});

describe('generate-trip-plan ports: picked towns', () => {
  const town = {
    types: ['locality', 'political'],
    location: { latitude: 50.06, longitude: 19.94 },
    formattedAddress: 'Wieliczka, Poland',
    addressComponents: [{ longText: 'Wieliczka', types: ['locality', 'political'] }],
  };
  const badRequest = { code: 400, status: 'INVALID_ARGUMENT', message: 'bad' };

  it('reads Place Details with the Essentials town mask and parses the town', async () => {
    const { ports, fetchMock } = setup(ok(town));
    expect(await ports.townDetails('ChIJ-t_1', 'pl')).toEqual({
      id: 'ChIJ-t_1',
      displayName: { text: 'Wieliczka' },
      location: town.location,
      types: town.types,
      formattedAddress: 'Wieliczka, Poland',
      googleMapsUri: expect.stringMatching(/^https:\/\/www\.google\.com\/maps\/search\/.*query_place_id=ChIJ-t_1$/),
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://places.googleapis.com/v1/places/ChIJ-t_1?languageCode=pl');
    expect(init.headers).toEqual({ 'X-Goog-Api-Key': 'places-key', 'X-Goog-FieldMask': TOWN_DETAILS_FIELD_MASK });
    expect(init.signal).toBeDefined();
  });

  it('never calls Google with an id that could change the URL', async () => {
    const { ports, fetchMock } = setup(ok(town));
    for (const id of ['..', 'a/b', 'a?key=1']) expect(await ports.townDetails(id, 'en')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['404', bad(404)],
    ['400', bad(400, { error: { ...badRequest, details: [{ reason: 'INVALID_PLACE_ID' }] } })],
    ['200 with a business', ok({ ...town, types: ['restaurant'] })],
  ])('a %s answer is no town', async (_name, response) => {
    expect(await setup(response).ports.townDetails('ChIJ-t', 'en')).toBeNull();
  });

  it.each([
    ['a 400 for a bad API key', bad(400, { error: { ...badRequest, details: [{ reason: 'API_KEY_INVALID' }] } })],
    ['a 500', bad(500)],
  ])('throws on %s', async (_name, response) => {
    await expect(setup(response).ports.townDetails('ChIJ-t', 'en')).rejects.toBeDefined();
  });
});

describe('createGeneratePorts', () => {
  it('adds the Pro check, the saved plan and the change requests to the plan ports', () => {
    const ports = createGeneratePorts({
      admin: {} as SupabaseClient,
      fetch: jest.fn() as unknown as typeof fetch,
      env: { ...env, revenueCatSecretKey: 'rc' },
      airports,
    });
    for (const name of ['isPro', 'loadPlan', 'listRequests', 'friendMemberIds', 'placeDetails', 'townDetails', 'textSearch', 'savePlan'] as const) {
      expect(ports[name]).toEqual(expect.any(Function));
    }
    expect(ports.model).toBe('gemini-env-model');
  });

  it('isPro is the trip-aware check: an unlocked trip is PRO without asking RevenueCat', async () => {
    const fetchMock = jest.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }) as Response);
    const chain = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data: { trip_id: 't1' }, error: null }) };
    const from = jest.fn(() => chain);
    const ports = createGeneratePorts({
      admin: { from } as unknown as SupabaseClient,
      fetch: fetchMock as unknown as typeof fetch,
      env: { ...env, revenueCatSecretKey: 'rc' },
      airports,
    });
    expect(await ports.isPro('u1', 't1')).toBe(true);
    expect(from).toHaveBeenCalledWith('trip_unlocks');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
