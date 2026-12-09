import type { SupabaseClient } from '@supabase/supabase-js';
import { createReplanPorts } from '../ports';

const env = { placesApiKey: 'p', geminiApiKey: 'g', geminiModel: 'm', revenueCatSecretKey: 'rc-secret' };
const ok = (json: unknown) => ({ ok: true, status: 200, json: async () => json }) as Response;
const bad = (status: number) => ({ ok: false, status, json: async () => ({}) }) as Response;
const withEntitlements = (entitlements: unknown) => ok({ subscriber: { entitlements } });

function setup(fetchImpl: (url: string, init?: RequestInit) => Promise<Response>) {
  const fetchMock = jest.fn(fetchImpl);
  const ports = createReplanPorts({
    admin: {} as SupabaseClient,
    fetch: fetchMock as unknown as typeof fetch,
    env,
    airports: [],
  });
  return { ports, fetchMock };
}
const isPro = (response: Response) => setup(async () => response).ports.isPro('user 1/x');

describe('replan-day ports: RevenueCat Pro check', () => {
  it('GETs the URL-encoded subscriber with the secret as Bearer and a timeout', async () => {
    const { ports, fetchMock } = setup(async () => withEntitlements({}));
    await ports.isPro('user 1/x');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.revenuecat.com/v1/subscribers/user%201%2Fx');
    expect(init?.method ?? 'GET').toBe('GET');
    expect(init?.headers).toEqual({ Authorization: 'Bearer rc-secret' });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('active travelo_pro without expiry or with a future expiry is Pro', async () => {
    expect(await isPro(withEntitlements({ travelo_pro: { expires_date: null } }))).toBe(true);
    const future = new Date(Date.now() + 86_400_000).toISOString();
    expect(await isPro(withEntitlements({ travelo_pro: { expires_date: future } }))).toBe(true);
  });

  it('expired or missing travelo_pro is not Pro', async () => {
    const past = new Date(Date.now() - 86_400_000).toISOString();
    expect(await isPro(withEntitlements({ travelo_pro: { expires_date: past } }))).toBe(false);
    expect(await isPro(withEntitlements({ other: { expires_date: null } }))).toBe(false);
  });

  it('an unknown subscriber (404) is not Pro, not a failure', async () => {
    expect(await isPro(bad(404))).toBe(false);
  });

  it('throws on non-2xx, a malformed body or a timeout (handler answers 503)', async () => {
    await expect(isPro(bad(500))).rejects.toThrow();
    await expect(isPro(bad(401))).rejects.toThrow();
    await expect(isPro(ok({ nope: true }))).rejects.toThrow();
    await expect(isPro(withEntitlements({ travelo_pro: { expires_date: 5 } }))).rejects.toThrow();
    const timeout = Object.assign(new Error('timed out'), { name: 'TimeoutError' });
    await expect(setup(async () => Promise.reject(timeout)).ports.isPro('u')).rejects.toThrow('timed out');
  });
});
