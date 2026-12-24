import { MAX_TOWN_DISTANCE_KM, MAX_TOWN_SUGGESTIONS } from '../../schemas/town';
import { buildTownSearchBody, parseTownDetails, parseTownSearch, TOWN_DETAILS_FIELD_MASK, TOWN_SEARCH_FIELD_MASK, TOWN_TYPES } from '../town-search';

const EARTH_KM = 6371;
const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** The point `km` away from (lat, lon) along `bearing` degrees, on a sphere. */
function destination(lat: number, lon: number, bearing: number, km: number) {
  const d = km / EARTH_KM;
  const φ1 = rad(lat);
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(d) + Math.cos(φ1) * Math.sin(d) * Math.cos(rad(bearing)));
  const λ2 = rad(lon) + Math.atan2(Math.sin(rad(bearing)) * Math.sin(d) * Math.cos(φ1), Math.cos(d) - Math.sin(φ1) * Math.sin(φ2));
  return { latitude: deg(φ2), longitude: ((deg(λ2) + 540) % 360) - 180 };
}

type Rect = ReturnType<typeof buildTownSearchBody>['locationRestriction']['rectangle'];
function contains({ low, high }: Rect, p: { latitude: number; longitude: number }) {
  const inLat = p.latitude >= low.latitude && p.latitude <= high.latitude;
  const inLon =
    low.longitude <= high.longitude
      ? p.longitude >= low.longitude && p.longitude <= high.longitude
      : p.longitude >= low.longitude || p.longitude <= high.longitude;
  return inLat && inLon;
}

const body = (latitude: number, longitude: number) => buildTownSearchBody({ query: 'Sintra', latitude, longitude, locale: 'pl' });

describe('buildTownSearchBody', () => {
  it('sends the query, the explicit town types, the locale and the origin, without a session token', () => {
    const b = body(38.77, -9.13);
    expect(Object.keys(b).sort()).toEqual(['includedPrimaryTypes', 'input', 'languageCode', 'locationRestriction', 'origin']);
    expect(b.input).toBe('Sintra');
    expect(b.includedPrimaryTypes).toEqual(['locality', 'postal_town', 'administrative_area_level_3']);
    expect(TOWN_TYPES).toEqual(['locality', 'postal_town', 'administrative_area_level_3']);
    expect(b.languageCode).toBe('pl');
    expect(b.origin).toEqual({ latitude: 38.77, longitude: -9.13 });
    expect(b).not.toHaveProperty('sessionToken');
  });

  it.each([
    ['Lisbon', 38.77, -9.13],
    ['Warsaw', 52.17, 20.97],
    ['Sydney', -33.95, 151.18],
    ['Fiji, next to 180°', -17.76, 177.44],
    ['Svalbard, 78°', 78.25, 15.47],
  ])('the rectangle encloses the 300 km circle around %s and is not much larger', (_name, lat, lon) => {
    const rect = body(lat, lon).locationRestriction.rectangle;
    for (const bearing of [0, 45, 90, 135, 180, 225, 270, 315]) {
      expect(contains(rect, destination(lat, lon, bearing, 299))).toBe(true);
    }
    for (const v of [rect.low, rect.high]) {
      expect(Math.abs(v.latitude)).toBeLessThanOrEqual(90);
      expect(Math.abs(v.longitude)).toBeLessThanOrEqual(180);
      expect(Number.isFinite(v.latitude) && Number.isFinite(v.longitude)).toBe(true);
    }
    expect(rect.high.latitude - rect.low.latitude).toBeLessThan((2 * MAX_TOWN_DISTANCE_KM) / 111 + 0.5);
    expect(rect.high.latitude).toBeGreaterThan(rect.low.latitude);
  });

  it('a normal airport gets a rectangle about 600 km wide', () => {
    const { low, high } = body(38.77, -9.13).locationRestriction.rectangle;
    expect(high.longitude - low.longitude).toBeLessThan((2 * MAX_TOWN_DISTANCE_KM) / (111 * Math.cos(rad(38.77))) + 0.5);
    expect(high.longitude).toBeGreaterThan(low.longitude);
  });

  it('crossing 180° wraps: low.longitude > high.longitude, both in range', () => {
    const { low, high } = body(-17.76, 179).locationRestriction.rectangle;
    expect(low.longitude).toBeGreaterThan(high.longitude);
    expect(low.longitude).toBeLessThanOrEqual(180);
    expect(high.longitude).toBeGreaterThanOrEqual(-180);
  });

  it('caps the distance at 300 km', () => {
    expect(MAX_TOWN_DISTANCE_KM).toBe(300);
    expect(TOWN_SEARCH_FIELD_MASK).toBe(
      'suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat.mainText.text,suggestions.placePrediction.structuredFormat.secondaryText.text,suggestions.placePrediction.distanceMeters',
    );
  });
});

const prediction = (placeId: string, name: string, over: { region?: string; distanceMeters?: number } = {}) => ({
  placePrediction: {
    placeId,
    structuredFormat: { mainText: { text: name }, ...(over.region ? { secondaryText: { text: over.region } } : {}) },
    ...(over.distanceMeters !== undefined ? { distanceMeters: over.distanceMeters } : {}),
  },
});

describe('parseTownSearch', () => {
  it('maps predictions to suggestions in Google order, region null when missing', () => {
    expect(
      parseTownSearch({
        suggestions: [prediction('p1', 'Sintra', { region: 'Lisbon, Portugal', distanceMeters: 20_000 }), prediction('p2', 'Cascais')],
      }),
    ).toEqual([
      { placeId: 'p1', name: 'Sintra', region: 'Lisbon, Portugal' },
      { placeId: 'p2', name: 'Cascais', region: null },
    ]);
  });

  it('drops towns over 300 km, keeps exactly 300 km and a missing distance', () => {
    const towns = parseTownSearch({
      suggestions: [
        prediction('far', 'Far', { distanceMeters: 300_001 }),
        prediction('edge', 'Edge', { distanceMeters: 300_000 }),
        prediction('unknown', 'Unknown'),
      ],
    });
    expect(towns.map((t) => t.placeId)).toEqual(['edge', 'unknown']);
  });

  it(`keeps at most ${MAX_TOWN_SUGGESTIONS}`, () => {
    const suggestions = Array.from({ length: 7 }, (_, i) => prediction(`p${i}`, `Town ${i}`));
    expect(parseTownSearch({ suggestions }).map((t) => t.placeId)).toEqual(['p0', 'p1', 'p2', 'p3', 'p4']);
  });

  it('an empty answer is an empty list', () => {
    expect(parseTownSearch({})).toEqual([]);
  });

  it('drops an entry that is not a valid suggestion', () => {
    const towns = parseTownSearch({ suggestions: [prediction('x'.repeat(301), 'Long'), prediction('', 'Empty'), prediction('ok', 'Ok')] });
    expect(towns.map((t) => t.placeId)).toEqual(['ok']);
  });

  it.each([null, 'x', { suggestions: 'no' }, { suggestions: [{ placePrediction: { placeId: 1 } }] }])('throws on a wrong shape: %p', (raw) => {
    expect(() => parseTownSearch(raw)).toThrow();
  });
});

describe('parseTownDetails', () => {
  const location = { latitude: 50.06, longitude: 19.94 };
  const component = (longText: string, ...types: string[]) => ({ longText, types });
  const raw = (types: string[], addressComponents: unknown[], over: object = {}) => ({
    types,
    location,
    formattedAddress: 'Somewhere, Country',
    addressComponents,
    ...over,
  });
  const MAPS = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('50.06,19.94')}&query_place_id=ChIJ-town`;

  it.each([
    ['locality', [component('Street 1', 'route'), component('Wieliczka', 'locality', 'political')]],
    ['postal_town', [component('Area', 'sublocality'), component('Bath', 'postal_town')]],
    ['administrative_area_level_3', [component('Gmina', 'administrative_area_level_2'), component('Sintra', 'administrative_area_level_3')]],
  ])('names a %s place by the component of its own type', (type, components) => {
    const town = parseTownDetails('ChIJ-town', raw([type, 'political'], components));
    expect(town).toEqual({
      id: 'ChIJ-town',
      displayName: { text: components[1]!.longText },
      location,
      types: [type, 'political'],
      formattedAddress: 'Somewhere, Country',
      googleMapsUri: MAPS,
    });
  });

  it('follows TOWN_TYPES order among the types the place itself has', () => {
    const components = [component('Level3', 'administrative_area_level_3'), component('Town', 'locality')];
    expect(parseTownDetails('ChIJ-town', raw(['administrative_area_level_3', 'locality'], components))?.displayName.text).toBe('Town');
    // A component of a type the place does not have is not its name.
    expect(parseTownDetails('ChIJ-town', raw(['administrative_area_level_3'], components))?.displayName.text).toBe('Level3');
  });

  it('falls back to the first component without one of its own type', () => {
    expect(parseTownDetails('ChIJ-town', raw(['locality'], [component('First', 'colloquial_area'), component('Second')]))?.displayName.text).toBe(
      'First',
    );
  });

  it('keeps the requested id, whatever the answer carries', () => {
    expect(parseTownDetails('ChIJ-asked', raw(['locality'], [component('X', 'locality')], { id: 'ChIJ-other' }))?.id).toBe('ChIJ-asked');
  });

  it.each([
    ['a business', raw(['restaurant', 'establishment'], [component('X', 'locality')])],
    ['no types', raw([], [component('X', 'locality')])],
    ['no name', raw(['locality'], [])],
    ['no location', raw(['locality'], [component('X', 'locality')], { location: undefined })],
    ['null', null],
    ['a string', 'x'],
    ['bad components', raw(['locality'], [{ longText: 1 }])],
  ])('null for %s', (_name, body) => {
    expect(parseTownDetails('ChIJ-town', body)).toBeNull();
  });

  it('requests only Essentials fields: no displayName and no googleMapsUri', () => {
    expect(TOWN_DETAILS_FIELD_MASK).toBe('types,location,formattedAddress,addressComponents');
    expect(TOWN_DETAILS_FIELD_MASK).not.toMatch(/displayName|googleMapsUri/);
  });
});
