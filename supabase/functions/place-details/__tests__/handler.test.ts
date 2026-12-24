import { PlaceDetailsResponseSchema } from '../../../../src/schemas/trip-plan';
import { handlePlaceDetails, PlaceDetailsUpstreamError, type PlaceDetailsPorts } from '../handler';

const outage = () => new PlaceDetailsUpstreamError(503);

const ids = ['a', 'b', 'c'];
const BODY = { placeIds: ids, locale: 'pl' };
const detail = (placeId: string) => ({
  placeId,
  name: `Name ${placeId}`,
  address: null,
  googleMapsUri: `https://maps.google.com/?cid=${placeId}`,
  websiteUri: null,
  location: { latitude: 38.7, longitude: -9.1 },
});

function makePorts(overrides: Partial<PlaceDetailsPorts> = {}) {
  const calls: string[] = [];
  const ports: PlaceDetailsPorts = {
    authenticate: async () => {
      calls.push('authenticate');
      return { kind: 'user', id: 'u1' };
    },
    placeDetails: async (placeId) => {
      calls.push('placeDetails');
      return detail(placeId);
    },
    consumeQuota: async (_userId, limit) => {
      calls.push(`consume:${limit}`);
      return 5;
    },
    refundQuota: async () => {
      calls.push('refund');
    },
    ...overrides,
  };
  return { ports, calls };
}

const req = (over: Partial<Parameters<typeof handlePlaceDetails>[0]> = {}) => ({
  method: 'POST',
  authorization: 'Bearer jwt',
  body: BODY as unknown,
  ...over,
});

describe('handlePlaceDetails', () => {
  it('returns the coordinates of each place', async () => {
    const { ports } = makePorts();
    const res = await handlePlaceDetails(req({ body: { placeIds: ['a'], locale: 'en' } }), ports);
    expect(res.body).toMatchObject({ places: [{ placeId: 'a', location: { latitude: 38.7, longitude: -9.1 } }] });
  });

  afterEach(() => jest.restoreAllMocks());

  it('rejects non-POST with 405', async () => {
    const { ports, calls } = makePorts();
    expect(await handlePlaceDetails(req({ method: 'GET' }), ports)).toEqual({
      status: 405,
      body: { error: 'invalid_input' },
    });
    expect(calls).toEqual([]);
  });

  it.each([null, '', 'Basic x', 'Bearer'])('401 for authorization %p', async (authorization) => {
    const { ports } = makePorts();
    expect(await handlePlaceDetails(req({ authorization }), ports)).toEqual({
      status: 401,
      body: { error: 'unauthorized' },
    });
  });

  it('401 for an invalid jwt', async () => {
    const { ports } = makePorts({ authenticate: async () => ({ kind: 'invalid' }) });
    expect((await handlePlaceDetails(req(), ports)).status).toBe(401);
  });

  it('500 upstream_failed when authenticate throws', async () => {
    const { ports } = makePorts({
      authenticate: async () => {
        throw new Error('down');
      },
    });
    expect(await handlePlaceDetails(req(), ports)).toEqual({ status: 500, body: { error: 'upstream_failed' } });
  });

  it.each([
    ['41 ids', { placeIds: Array.from({ length: 41 }, (_, i) => `p${i}`), locale: 'pl' }],
    ['duplicate ids', { placeIds: ['a', 'a'], locale: 'pl' }],
    ['missing locale', { placeIds: ['a'] }],
  ])('400 for %s', async (_name, body) => {
    const { ports } = makePorts();
    expect(await handlePlaceDetails(req({ body }), ports)).toEqual({ status: 400, body: { error: 'invalid_input' } });
  });

  it('returns places in input order', async () => {
    const { ports } = makePorts({
      placeDetails: async (id) => {
        await new Promise((r) => setTimeout(r, id === 'a' ? 10 : 0));
        return detail(id);
      },
    });
    expect(await handlePlaceDetails(req(), ports)).toEqual({ status: 200, body: { places: ids.map(detail) } });
  });

  it('passes the locale to the port', async () => {
    const seen: string[] = [];
    const { ports } = makePorts({
      placeDetails: async (id, locale) => {
        seen.push(locale);
        return detail(id);
      },
    });
    await handlePlaceDetails(req({ body: { placeIds: ['a'], locale: 'en' } }), ports);
    expect(seen).toEqual(['en']);
  });

  it('drops a failed lookup and warns once without ids', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { ports } = makePorts({
      placeDetails: async (id) => {
        if (id === 'b') throw new Error('404');
        return detail(id);
      },
    });
    expect(await handlePlaceDetails(req(), ports)).toEqual({
      status: 200,
      body: { places: [detail('a'), detail('c')] },
    });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith('details_failed', { count: 1 });
  });

  it('drops a malformed port result', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { ports } = makePorts({
      placeDetails: async (id) => (id === 'a' ? ({ placeId: 'a', name: '' } as never) : detail(id)),
    });
    expect(await handlePlaceDetails(req(), ports)).toEqual({
      status: 200,
      body: { places: [detail('b'), detail('c')] },
    });
  });

  it('502 upstream_failed when every lookup failed', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { ports } = makePorts({
      placeDetails: async () => {
        throw new Error('x');
      },
    });
    expect(await handlePlaceDetails(req(), ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
  });

  describe('daily quota', () => {
    it('consumes 100 per user once per call before lookups', async () => {
      const { ports, calls } = makePorts();
      expect((await handlePlaceDetails(req(), ports)).status).toBe(200);
      expect(calls.filter((c) => c.startsWith('consume'))).toEqual(['consume:100']);
      expect(calls.indexOf('consume:100')).toBeLessThan(calls.indexOf('placeDetails'));
      expect(calls).not.toContain('refund');
    });

    it('429 limit_reached when exhausted, no lookups', async () => {
      const { ports, calls } = makePorts({ consumeQuota: async () => null });
      expect(await handlePlaceDetails(req(), ports)).toEqual({ status: 429, body: { error: 'limit_reached' } });
      expect(calls).not.toContain('placeDetails');
    });

    it('500 upstream_failed when the quota rpc fails, no lookups', async () => {
      const { ports, calls } = makePorts({
        consumeQuota: async () => {
          throw new Error('rpc');
        },
      });
      expect(await handlePlaceDetails(req(), ports)).toEqual({ status: 500, body: { error: 'upstream_failed' } });
      expect(calls).not.toContain('placeDetails');
    });

    it('refunds exactly once when every lookup hit an outage', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      const refundQuota = jest.fn(async () => undefined);
      const { ports } = makePorts({
        refundQuota,
        placeDetails: async () => {
          throw outage();
        },
      });
      expect((await handlePlaceDetails(req(), ports)).status).toBe(502);
      expect(refundQuota).toHaveBeenCalledTimes(1);
      expect(refundQuota).toHaveBeenCalledWith('u1');
    });

    it.each([
      ['timeouts/network errors', () => new PlaceDetailsUpstreamError(null)],
      ['500s', () => new PlaceDetailsUpstreamError(500)],
    ])('refunds exactly once when every lookup failed with %s', async (_label, err) => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      const refundQuota = jest.fn(async () => undefined);
      const { ports } = makePorts({
        refundQuota,
        placeDetails: async () => {
          throw err();
        },
      });
      expect((await handlePlaceDetails(req(), ports)).status).toBe(502);
      expect(refundQuota).toHaveBeenCalledTimes(1);
      expect(refundQuota).toHaveBeenCalledWith('u1');
    });

    it('still 502 when the refund itself fails', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      const { ports } = makePorts({
        placeDetails: async () => {
          throw outage();
        },
        refundQuota: async () => {
          throw new Error('rpc');
        },
      });
      expect(await handlePlaceDetails(req(), ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
    });

    it('refunds once when the response fails validation', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      jest
        .spyOn(PlaceDetailsResponseSchema, 'safeParse')
        .mockReturnValue({ success: false } as ReturnType<typeof PlaceDetailsResponseSchema.safeParse>);
      const refundQuota = jest.fn(async () => undefined);
      const { ports } = makePorts({ refundQuota });
      expect(await handlePlaceDetails(req(), ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
      expect(refundQuota).toHaveBeenCalledTimes(1);
    });

    it('refunds once and 500s on an unexpected throw after consume', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      jest.spyOn(console, 'warn').mockImplementation(() => {
        throw new Error('boom');
      });
      const refundQuota = jest.fn(async () => undefined);
      const { ports } = makePorts({
        refundQuota,
        placeDetails: async (id) => {
          if (id === 'b') throw new Error('x');
          return detail(id);
        },
      });
      expect(await handlePlaceDetails(req(), ports)).toEqual({ status: 500, body: { error: 'upstream_failed' } });
      expect(refundQuota).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['404s', (_id: string) => new PlaceDetailsUpstreamError(404)],
      ['400s', (_id: string) => new PlaceDetailsUpstreamError(400)],
      ['a 404 mixed with 503s', (id: string) => new PlaceDetailsUpstreamError(id === 'b' ? 404 : 503)],
      ['untyped errors', (_id: string) => new Error('x')],
    ])('no refund when every lookup failed with %s (P9)', async (_label, err) => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      const refundQuota = jest.fn(async () => undefined);
      const { ports } = makePorts({
        refundQuota,
        placeDetails: async (id) => {
          throw err(id);
        },
      });
      expect(await handlePlaceDetails(req(), ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
      expect(refundQuota).not.toHaveBeenCalled();
    });

    it('no refund on partial success', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { ports, calls } = makePorts({
        placeDetails: async (id) => {
          if (id === 'b') throw new Error('x');
          return detail(id);
        },
      });
      expect((await handlePlaceDetails(req(), ports)).status).toBe(200);
      expect(calls).not.toContain('refund');
    });

    it.each([
      ['missing jwt', { authorization: null }, undefined],
      ['bad body', { body: { placeIds: [] } }, undefined],
      ['invalid jwt', {}, { authenticate: async () => ({ kind: 'invalid' as const }) }],
    ])('does not consume quota for %s', async (_n, over, portOver) => {
      const { ports, calls } = makePorts(portOver);
      await handlePlaceDetails(req(over), ports);
      expect(calls.some((c) => c.startsWith('consume'))).toBe(false);
    });
  });
});

describe('handlePlaceDetails Indonesian', () => {
  it('passes locale id to Place Details', async () => {
    const seen: string[] = [];
    const { ports } = makePorts({ placeDetails: async (placeId, locale) => (seen.push(locale), detail(placeId)) });
    const res = await handlePlaceDetails(req({ body: { placeIds: ['a'], locale: 'id' } }), ports);
    expect(res.status).toBe(200);
    expect(seen).toEqual(['id']);
  });
});
