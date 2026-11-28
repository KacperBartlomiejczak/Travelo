import type { Airport } from '../../schemas/airport.ts';
import type { GoogleCity } from '../../schemas/place.ts';
import { maxPlanCities, planCandidateCities } from '../plan-cities';
import { parseCitySearches } from '../place-types';
import cityJakarta from './fixtures/city-search-jakarta.json';

// 1 degree of longitude on the equator = 111.195 km.
const KM = 1 / 111.195;
const ap = (iata: string, city: string, km: number, large = true, cc = 'XX'): Airport => ({
  iata,
  name: `${city} Airport`,
  city,
  countryCode: cc,
  timezone: 'UTC',
  currency: 'EUR',
  large,
  latitude: 0,
  longitude: km * KM,
});

const AIRPORTS = [
  ap('AAA', 'Alpha', 0),
  ap('BBB', 'Beta', 50),
  ap('CCC', 'Gamma', 51),
  ap('FFF', 'Phi', 50.4),
  ap('DDD', 'Delta', 20),
  ap('EEE', 'Epsilon', 30),
  ap('SML', 'Small', 10, false),
  ap('ALT', 'Alpha', 5), // second airport of Alpha
  ap('ZZZ', 'Alpha', 40, true, 'YY'), // other country, same city name
];
const gc = (id: string, km: number): GoogleCity => ({
  id,
  displayName: { text: `City ${id}` },
  location: { latitude: 0, longitude: km * KM },
  types: ['locality'],
  googleMapsUri: 'https://maps.google.com/?cid=1',
});
const base = {
  destination: 'AAA',
  scope: { kind: 'city_only' } as const,
  extraCities: [] as string[],
  dayCount: 5,
  airports: AIRPORTS,
  nearbyCities: [] as GoogleCity[],
};
const nearby = (radiusKm: 50 | 100 | 200 | 300) => ({ kind: 'nearby', radiusKm }) as const;
const ids = (input: Parameters<typeof planCandidateCities>[0]) => planCandidateCities(input).map((c) => c.cityId);

describe('planCandidateCities', () => {
  it('city_only returns the destination with coordinates and distance 0', () => {
    expect(planCandidateCities(base)).toEqual([{ kind: 'airport', cityId: 'AAA', name: 'Alpha', distanceKm: 0, latitude: 0, longitude: 0 }]);
  });

  it('dedupes the same city name within a country but keeps another country', () => {
    const airports = AIRPORTS.filter((a) => ['AAA', 'ALT', 'ZZZ'].includes(a.iata));
    expect(ids({ ...base, airports, extraCities: ['ALT', 'ZZZ'] })).toEqual(['AAA', 'ZZZ']);
  });

  it('orders destination, arrival, departure, extra and dedupes duplicates', () => {
    expect(ids({ ...base, arrival: 'EEE', departure: 'AAA', extraCities: ['EEE', 'DDD'] })).toEqual(['AAA', 'EEE', 'DDD']);
  });

  it('caps arrival / departure / extra cities by maxPlanCities (5 days -> 3)', () => {
    expect(ids({ ...base, arrival: 'BBB', departure: 'CCC', extraCities: ['DDD', 'EEE'] })).toEqual(['AAA', 'BBB', 'CCC']);
  });

  it('ignores unknown IATA codes', () => {
    expect(ids({ ...base, arrival: 'QQQ', extraCities: ['WWW', 'DDD'] })).toEqual(['AAA', 'DDD']);
  });

  it('a 1-day trip uses the destination only', () => {
    expect(ids({ ...base, dayCount: 1, arrival: 'BBB', extraCities: ['DDD'], scope: { kind: 'nearby', radiusKm: 100 } })).toEqual(['AAA']);
  });

  it('airport cities are not filtered by airport size', () => {
    expect(ids({ ...base, arrival: 'SML' })).toEqual(['AAA', 'SML']);
  });

  it('unknown destination returns []', () => {
    expect(ids({ ...base, destination: 'QQQ' })).toEqual([]);
  });

  describe('maxPlanCities', () => {
    it.each([[1, 3], [7, 3], [8, 3], [14, 4], [21, 6], [60, 6]])('%i days -> %i', (days, cap) => {
      expect(maxPlanCities(days)).toBe(cap);
    });
  });

  describe('Google cities (nearby)', () => {
    const scope = nearby(300);
    const cities = [gc('g1', 100), gc('g2', 200), gc('g3', 300), gc('g4', 400)];

    it('adds them in given order as kind place with Google id and name', () => {
      const res = planCandidateCities({ ...base, scope, dayCount: 21, nearbyCities: cities });
      expect(res.slice(1)).toEqual([
        { kind: 'place', cityId: 'g1', name: 'City g1', distanceKm: 100, latitude: 0, longitude: 100 * KM },
        { kind: 'place', cityId: 'g2', name: 'City g2', distanceKm: 200, latitude: 0, longitude: 200 * KM },
        { kind: 'place', cityId: 'g3', name: 'City g3', distanceKm: 300, latitude: 0, longitude: 300 * KM },
      ]);
      expect(res[0]!.kind).toBe('airport');
    });

    it('keeps Google order even when a farther city comes first', () => {
      expect(ids({ ...base, scope, dayCount: 21, nearbyCities: [gc('far', 250), gc('mid', 150), gc('near', 60)] })).toEqual(['AAA', 'far', 'mid', 'near']);
    });

    it('includes a city exactly on the radius and excludes radius + 1 km', () => {
      expect(ids({ ...base, scope: nearby(300), dayCount: 21, nearbyCities: [gc('in', 300), gc('out', 301)] })).toEqual(['AAA', 'in']);
    });

    it('keeps >= 40 km from every chosen city (39 km rejected, 41 km kept)', () => {
      const input = { ...base, scope, dayCount: 21 };
      expect(ids({ ...input, nearbyCities: [gc('near', 39), gc('ok', 41), gc('close', 79), gc('ok2', 82)] })).toEqual(['AAA', 'ok', 'ok2']);
    });

    it('keeps the gap also from arrival / extra airport cities', () => {
      expect(ids({ ...base, scope, dayCount: 21, arrival: 'DDD', nearbyCities: [gc('x', 50)] })).toEqual(['AAA', 'DDD']);
    });

    it('respects maxPlanCities (7 days -> 3, 14 -> 4)', () => {
      expect(ids({ ...base, scope, dayCount: 7, nearbyCities: cities })).toEqual(['AAA', 'g1', 'g2']);
      expect(ids({ ...base, scope, dayCount: 14, nearbyCities: cities })).toEqual(['AAA', 'g1', 'g2', 'g3']);
    });

    it('arrival / departure / extra cities come first and count toward the cap', () => {
      expect(ids({ ...base, scope, dayCount: 7, arrival: 'BBB', nearbyCities: cities })).toEqual(['AAA', 'BBB', 'g1']);
      expect(ids({ ...base, scope, dayCount: 7, arrival: 'BBB', departure: 'CCC', nearbyCities: cities })).toEqual(['AAA', 'BBB', 'CCC']);
    });

    it('city_only ignores them', () => {
      expect(ids({ ...base, dayCount: 21, nearbyCities: cities })).toEqual(['AAA']);
    });

    it('a 1-day trip uses the destination only', () => {
      expect(ids({ ...base, scope, dayCount: 1, nearbyCities: cities })).toEqual(['AAA']);
    });

    it('report case: CGK, 200 km, 21 days (Jakarta too close, Tasikmalaya ~218 km too far)', () => {
      const airports = [{ ...ap('CGK', 'Jakarta', 0), latitude: -6.1256, longitude: 106.656 }];
      const res = planCandidateCities({
        ...base,
        destination: 'CGK',
        airports,
        scope: nearby(200),
        dayCount: 21,
        nearbyCities: parseCitySearches([cityJakarta]),
      });
      expect(res.map((c) => c.name)).toEqual(['Jakarta', 'Bandung', 'Bogor', 'Karawang', 'Serang', 'Subang']);
      const names = res.map((c) => c.name);
      expect(names).toContain('Bandung');
      expect(names).toContain('Karawang');
      expect(res.filter((c) => c.kind === 'place').map((c) => c.name)).not.toContain('Jakarta');
      expect(names).not.toContain('Tasikmalaya');
      expect(res.length).toBeLessThanOrEqual(6);
    });
  });
});
