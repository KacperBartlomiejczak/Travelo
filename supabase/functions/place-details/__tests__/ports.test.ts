import type { SupabaseClient } from '@supabase/supabase-js';
import { PlaceDetailsUpstreamError } from '../handler';
import { createPorts } from '../ports';

const env = { placesApiKey: 'places-key' };
const ok = (json: unknown) => ({ ok: true, status: 200, json: async () => json }) as Response;
const bad = (status: number) => ({ ok: false, status, json: async () => ({}) }) as Response;
const google = {
  id: 'ChIJ1',
  displayName: { text: 'Castle' },
  formattedAddress: 'Rua 1',
  googleMapsUri: 'https://maps.google.com/?cid=1',
  websiteUri: 'https://castle.example.com/',
  location: { latitude: 38.7, longitude: -9.1 },
};

function setup(response: Response) {
  const fetchMock = jest.fn(async (_url: string, _init?: RequestInit) => response);
  const ports = createPorts({ admin: {} as SupabaseClient, fetch: fetchMock as unknown as typeof fetch, env });
  return { ports, fetchMock };
}

const authWith = (getUser: unknown) =>
  createPorts({ admin: { auth: { getUser } } as unknown as SupabaseClient, fetch, env });

describe('place-details ports', () => {
  it('authenticates via the admin client', async () => {
    const ports = authWith(async () => ({ data: { user: { id: 'u' } }, error: null }));
    expect(await ports.authenticate('t')).toEqual({ kind: 'user', id: 'u' });
  });

  it.each([401, 403])('maps %i to invalid', async (status) => {
    const ports = authWith(async () => ({ data: { user: null }, error: { status } }));
    expect(await ports.authenticate('t')).toEqual({ kind: 'invalid' });
  });

  it('throws on other auth failures', async () => {
    const ports = authWith(async () => ({ data: { user: null }, error: { status: 500 } }));
    await expect(ports.authenticate('t')).rejects.toBeDefined();
  });

  it('calls Place Details with key, field mask and languageCode', async () => {
    const { ports, fetchMock } = setup(ok(google));
    expect(await ports.placeDetails('ChIJ1', 'pl')).toEqual({
      placeId: 'ChIJ1',
      name: 'Castle',
      address: 'Rua 1',
      googleMapsUri: 'https://maps.google.com/?cid=1',
      websiteUri: 'https://castle.example.com/',
      location: { latitude: 38.7, longitude: -9.1 },
    });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://places.googleapis.com/v1/places/ChIJ1?languageCode=pl');
    expect(init?.headers).toEqual({
      'X-Goog-Api-Key': 'places-key',
      'X-Goog-FieldMask': 'id,displayName,formattedAddress,googleMapsUri,websiteUri,location',
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('maps a missing address to null', async () => {
    const { formattedAddress: _a, ...noAddress } = google;
    expect((await setup(ok(noAddress)).ports.placeDetails('ChIJ1', 'en')).address).toBeNull();
  });

  it.each([
    ['absent', undefined],
    ['malformed', 'nope'],
    ['not http(s)', 'javascript:alert(1)'],
  ])('maps an %s websiteUri to null and keeps the place', async (_label, websiteUri) => {
    const place = await setup(ok({ ...google, websiteUri })).ports.placeDetails('ChIJ1', 'en');
    expect(place).toMatchObject({ placeId: 'ChIJ1', websiteUri: null });
  });

  it.each([
    ['absent', undefined],
    ['out of range', { latitude: 91, longitude: 0 }],
  ])('maps an %s location to null and keeps the place', async (_label, location) => {
    const place = await setup(ok({ ...google, location })).ports.placeDetails('ChIJ1', 'en');
    expect(place).toMatchObject({ placeId: 'ChIJ1', location: null });
  });

  it.each([404, 400, 503])('throws an upstream error carrying status %i on a non-OK response', async (status) => {
    const err = await setup(bad(status)).ports.placeDetails('x', 'pl').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PlaceDetailsUpstreamError);
    expect(err).toMatchObject({ status });
  });

  it.each([
    ['timeout', new DOMException('timed out', 'TimeoutError')],
    ['network error', new TypeError('fetch failed')],
  ])('surfaces a %s as an outage (status null)', async (_label, cause) => {
    const fetchMock = jest.fn(async () => {
      throw cause;
    });
    const ports = createPorts({ admin: {} as SupabaseClient, fetch: fetchMock as unknown as typeof fetch, env });
    const err = await ports.placeDetails('x', 'pl').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PlaceDetailsUpstreamError);
    expect(err).toMatchObject({ status: null });
  });

  it.each([
    ['abort', new DOMException('aborted', 'AbortError')],
    ['timeout', new DOMException('timed out', 'TimeoutError')],
    ['network drop', new TypeError('terminated')],
  ])('a body read failing with %s is an outage (status null)', async (_label, cause) => {
    const response = { ok: true, status: 200, json: async () => Promise.reject(cause) } as unknown as Response;
    const err = await setup(response).ports.placeDetails('x', 'pl').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PlaceDetailsUpstreamError);
    expect(err).toMatchObject({ status: null });
  });

  it('a body that is not JSON is malformed, not an outage', async () => {
    const response = {
      ok: true,
      status: 200,
      json: async () => Promise.reject(new SyntaxError('x')),
    } as unknown as Response;
    const err = await setup(response).ports.placeDetails('x', 'pl').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SyntaxError);
    expect(err).not.toBeInstanceOf(PlaceDetailsUpstreamError);
  });

  it('throws on a malformed payload', async () => {
    await expect(setup(ok({ id: 'x' })).ports.placeDetails('x', 'pl')).rejects.toBeDefined();
  });

  it('consumes the place_details quota via rpc', async () => {
    const rpc = jest.fn(async () => ({ data: 19, error: null }));
    const ports = createPorts({ admin: { rpc } as unknown as SupabaseClient, fetch, env });
    expect(await ports.consumeQuota('u1', 100)).toBe(19);
    expect(rpc).toHaveBeenCalledWith('consume_ai_quota', { p_user_id: 'u1', p_limit: 100, p_kind: 'place_details' });
  });

  it('returns null when the quota is exhausted and throws on rpc error', async () => {
    const exhausted = createPorts({
      admin: { rpc: async () => ({ data: null, error: null }) } as unknown as SupabaseClient,
      fetch,
      env,
    });
    expect(await exhausted.consumeQuota('u1', 100)).toBeNull();
    const broken = createPorts({
      admin: { rpc: async () => ({ data: null, error: new Error('db') }) } as unknown as SupabaseClient,
      fetch,
      env,
    });
    await expect(broken.consumeQuota('u1', 100)).rejects.toThrow('db');
    await expect(broken.refundQuota('u1')).rejects.toThrow('db');
  });

  it('refunds the place_details quota via rpc', async () => {
    const rpc = jest.fn(async () => ({ data: null, error: null }));
    const ports = createPorts({ admin: { rpc } as unknown as SupabaseClient, fetch, env });
    await ports.refundQuota('u1');
    expect(rpc).toHaveBeenCalledWith('refund_ai_quota', { p_user_id: 'u1', p_kind: 'place_details' });
  });
});
