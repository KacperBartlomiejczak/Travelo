import { assignRequiredCities, withRequiredTowns } from '@/lib/plan-required';
import type { GoogleCity, PlanCity } from '@/schemas';

// One degree of latitude is about 111 km.
const at = (km: number) => ({ latitude: 40 + km / 111.195, longitude: 10 });
const town = (id: string, km: number): GoogleCity => ({ id, displayName: { text: id }, location: at(km), types: ['locality'], googleMapsUri: 'https://maps.google.com/?cid=1' });
const city = (cityId: string, km: number): PlanCity => ({ kind: 'place', cityId, name: cityId, distanceKm: 0, ...at(km) });
// Two towns 30 km apart. P2 is within 20 km of both (nearer B), P1 only of A.
const A = town('A', 0);
const B = town('B', 30);
const P1 = at(-5);
const P2 = at(17);

describe('two towns close to each other', () => {
  it.each([
    ['P1 first', [P1, P2]],
    ['P2 first', [P2, P1]],
  ])('%s: both towns stay, whatever the order of the places', (_name, places) => {
    expect(withRequiredTowns(places, [A, B], [B], []).map((t) => t.id)).toEqual(['A', 'B']);
  });

  it.each([
    ['P1 first', [P1, P2], ['A', 'A']],
    ['P2 first', [P2, P1], ['A', 'A']],
  ])('%s: the place that fits both joins the town already needed', (_name, places, expected) => {
    expect(assignRequiredCities(places, [city('A', 0), city('B', 30)])).toEqual(expected);
  });

  it('a place alone takes the nearest city; one nobody holds gets none', () => {
    expect(assignRequiredCities([P2, at(200)], [city('A', 0), city('B', 30)])).toEqual(['B', undefined]);
  });
});

describe('towns in a row', () => {
  it.each<[string, number[], number[], string]>([
    ['0 / 25 / 50 km, places at 10 and 35', [0, 25, 50], [10, 35], 'T25'],
    ['0 / 30 km, places at 14 and 16', [0, 30], [14, 16], 'T0'],
  ])('%s: one town for both, in either order', (_name, towns, spots, one) => {
    const list = towns.map((km) => town(`T${km}`, km));
    for (const places of [spots.map(at), [...spots].reverse().map(at)]) {
      expect(withRequiredTowns(places, list, [], []).map((t) => t.id)).toEqual([one]);
      expect(assignRequiredCities(places, towns.map((km) => city(`T${km}`, km)))).toEqual([one, one]);
    }
  });

  it('takes the fewest towns even when the town holding most places is not one of them', () => {
    // M holds four places, L and R three each: L and R cover all six, M would need two more towns.
    const list = [town('L', 0), town('M', 30), town('R', 60)];
    const places = [-10, 15, 17, 43, 45, 70].map(at);
    for (const order of [places, [...places].reverse()]) {
      expect(withRequiredTowns(order, list, [], []).map((t) => t.id)).toEqual(['L', 'R']);
    }
  });
});
