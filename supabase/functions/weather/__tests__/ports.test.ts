import type { SupabaseClient } from '@supabase/supabase-js';
import { WeatherUpstreamError } from '../handler';
import { createPorts } from '../ports';

const env = { placesApiKey: 'places-key' };
const ok = (json: unknown) => ({ ok: true, status: 200, json: async () => json }) as Response;
const bad = (status: number) => ({ ok: false, status, json: async () => ({}) }) as Response;
const QUERY = { latitude: 38.77, longitude: -9.13, hours: 24 };
const never = () => new AbortController().signal;

function setup(response: Response) {
  const fetchMock = jest.fn(async (_url: string, _init?: RequestInit) => response);
  const ports = createPorts({ admin: {} as SupabaseClient, fetch: fetchMock as unknown as typeof fetch, airports: [], env });
  return { ports, fetchMock };
}

const authWith = (getUser: unknown) =>
  createPorts({ admin: { auth: { getUser } } as unknown as SupabaseClient, fetch, airports: [], env });
const rpcPorts = (rpc: unknown) => createPorts({ admin: { rpc } as unknown as SupabaseClient, fetch, airports: [], env });

describe('weather ports', () => {
  it('authenticates via the admin client', async () => {
    expect(await authWith(async () => ({ data: { user: { id: 'u' } }, error: null })).authenticate('t')).toEqual({ kind: 'user', id: 'u' });
  });

  it.each([401, 403])('maps %i to invalid', async (status) => {
    expect(await authWith(async () => ({ data: { user: null }, error: { status } })).authenticate('t')).toEqual({ kind: 'invalid' });
  });

  it('throws on other auth failures', async () => {
    await expect(authWith(async () => ({ data: { user: null }, error: { status: 500 } })).authenticate('t')).rejects.toBeDefined();
  });

  it('exposes airports and the current time', () => {
    const before = Date.now();
    const ports = createPorts({ admin: {} as SupabaseClient, fetch, airports: [], env });
    expect(ports.airports).toEqual([]);
    expect(ports.now().getTime()).toBeGreaterThanOrEqual(before);
  });

  it('GETs forecast/hours:lookup with only the allowed params and the key in a header', async () => {
    const page = { forecastHours: [] };
    const { ports, fetchMock } = setup(ok(page));
    expect(await ports.forecastPage(QUERY, never())).toEqual(page);
    const [url, init] = fetchMock.mock.calls[0]!;
    const u = new URL(url);
    expect(`${u.origin}${u.pathname}`).toBe('https://weather.googleapis.com/v1/forecast/hours:lookup');
    expect([...u.searchParams]).toEqual([
      ['location.latitude', '38.77'],
      ['location.longitude', '-9.13'],
      ['hours', '24'],
      ['pageSize', '24'],
      ['unitsSystem', 'METRIC'],
    ]);
    expect(url).not.toContain('places-key');
    expect(init?.method ?? 'GET').toBe('GET');
    expect(init?.headers).toEqual({ 'X-Goog-Api-Key': 'places-key' });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('sends the page token', async () => {
    const { ports, fetchMock } = setup(ok({}));
    await ports.forecastPage({ ...QUERY, pageToken: 'tok/+=' }, never());
    expect(new URL(fetchMock.mock.calls[0]![0]).searchParams.get('pageToken')).toBe('tok/+=');
  });

  it('the overall deadline aborts the page request', async () => {
    const { ports, fetchMock } = setup(ok({}));
    const deadline = new AbortController();
    await ports.forecastPage(QUERY, deadline.signal);
    const signal = fetchMock.mock.calls[0]![1]!.signal!;
    expect(signal.aborted).toBe(false);
    deadline.abort();
    expect(signal.aborted).toBe(true);
  });

  it.each([400, 403, 503])('throws an upstream error carrying status %i', async (status) => {
    const err = await setup(bad(status)).ports.forecastPage(QUERY, never()).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(WeatherUpstreamError);
    expect(err).toMatchObject({ status });
  });

  it.each([
    ['timeout', new DOMException('timed out', 'TimeoutError')],
    ['network error', new TypeError('fetch failed')],
  ])('surfaces a %s as an outage (status null)', async (_label, cause) => {
    const fetchMock = jest.fn(async () => {
      throw cause;
    });
    const ports = createPorts({ admin: {} as SupabaseClient, fetch: fetchMock as unknown as typeof fetch, airports: [], env });
    const err = await ports.forecastPage(QUERY, never()).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(WeatherUpstreamError);
    expect(err).toMatchObject({ status: null });
  });

  it('returns undefined for a body that is not JSON, so the handler treats it as malformed', async () => {
    const notJson = { ok: true, status: 200, json: async () => Promise.reject(new SyntaxError('x')) } as unknown as Response;
    expect(await setup(notJson).ports.forecastPage(QUERY, never())).toBeUndefined();
  });

  it.each([
    ['abort', new DOMException('aborted', 'AbortError')],
    ['timeout', new DOMException('timed out', 'TimeoutError')],
    ['network drop', new TypeError('terminated')],
  ])('a body read failing with %s is an outage (status null)', async (_label, cause) => {
    const res = { ok: true, status: 200, json: async () => Promise.reject(cause) } as unknown as Response;
    const err = await setup(res).ports.forecastPage(QUERY, never()).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(WeatherUpstreamError);
    expect(err).toMatchObject({ status: null });
  });

  it('each page has its own 10 s timeout', async () => {
    const timeout = jest.spyOn(AbortSignal, 'timeout');
    await setup(ok({})).ports.forecastPage(QUERY, never());
    expect(timeout).toHaveBeenCalledWith(10_000);
    timeout.mockRestore();
  });

  it('never logs the key', async () => {
    const logs: unknown[] = [];
    for (const level of ['log', 'warn', 'error', 'info'] as const) {
      jest.spyOn(console, level).mockImplementation((...args) => void logs.push(args));
    }
    await setup(bad(403)).ports.forecastPage(QUERY, never()).catch(() => undefined);
    expect(JSON.stringify(logs)).not.toContain('places-key');
    jest.restoreAllMocks();
  });

  it('consumes and refunds the weather quota via rpc', async () => {
    const rpc = jest.fn(async () => ({ data: 49, error: null }));
    const ports = rpcPorts(rpc);
    expect(await ports.consumeQuota('u1', 50)).toBe(49);
    expect(rpc).toHaveBeenCalledWith('consume_ai_quota', { p_user_id: 'u1', p_limit: 50, p_kind: 'weather' });
    await ports.refundQuota('u1');
    expect(rpc).toHaveBeenCalledWith('refund_ai_quota', { p_user_id: 'u1', p_kind: 'weather' });
  });

  it('returns null when the quota is exhausted and throws on rpc error', async () => {
    expect(await rpcPorts(async () => ({ data: null, error: null })).consumeQuota('u1', 50)).toBeNull();
    const broken = rpcPorts(async () => ({ data: null, error: new Error('db') }));
    await expect(broken.consumeQuota('u1', 50)).rejects.toThrow('db');
    await expect(broken.refundQuota('u1')).rejects.toThrow('db');
  });
});
