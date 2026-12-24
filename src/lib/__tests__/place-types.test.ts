// The fixture is hand-written from the Nearby Search (New) docs; replace it with a recorded response after the first live call (step C3).
import { InterestTagSchema } from '@/schemas/interests';
import { PlaceSchema } from '@/schemas/place';
import {
  buildCitySearchBodies,
  buildNearbySearchBody,
  CITY_FIELD_MASK,
  INTEREST_PLACE_TYPES,
  NEARBY_FIELD_MASK,
  parseCitySearches,
  parseNearbySearch,
  PLAN_NEARBY_FIELD_MASK,
  buildTextSearchBody,
  TEXT_SEARCH_FIELD_MASK,
  textSearchTypeFor,
  parseTextSearch,
  placeTypesFor,
  planSearchGroups,
  SEARCH_RADIUS_METERS,
} from '@/lib/place-types';

import fixture from './fixtures/nearby-search.json';
import cityEmpty from './fixtures/city-search-empty.json';
import cityJakarta from './fixtures/city-search-jakarta.json';

const ALL_TAGS = InterestTagSchema.options;

describe('INTEREST_PLACE_TYPES', () => {
  it('maps all 17 interests to at least one type, without duplicates inside a tag', () => {
    expect(ALL_TAGS).toHaveLength(17);
    for (const tag of ALL_TAGS) {
      const types = INTEREST_PLACE_TYPES[tag];
      expect(types.length).toBeGreaterThan(0);
      expect(new Set(types).size).toBe(types.length);
    }
  });

  it('keeps the union of all interests within the 50 includedTypes cap', () => {
    expect(placeTypesFor([...ALL_TAGS]).length).toBeLessThanOrEqual(50);
  });
});

describe('placeTypesFor', () => {
  it('returns the union deduped in interest order, then type order', () => {
    expect(placeTypesFor(['nature_parks', 'mountains_hiking'])).toEqual([
      'park',
      'national_park',
      'botanical_garden',
      'nature_preserve',
      'hiking_area',
      'mountain_peak',
    ]);
  });
});

describe('buildNearbySearchBody', () => {
  it('builds the request body', () => {
    expect(SEARCH_RADIUS_METERS).toBe(20000);
    expect(buildNearbySearchBody({ latitude: 38.7, longitude: -9.1, interests: ['beaches'], locale: 'pl' })).toEqual({
      includedTypes: ['beach'],
      maxResultCount: 20,
      languageCode: 'pl',
      locationRestriction: { circle: { center: { latitude: 38.7, longitude: -9.1 }, radius: 20000 } },
    });
  });
});

describe('buildNearbySearchBody with explicit types', () => {
  const base = { latitude: 38.7, longitude: -9.1, interests: ['beaches' as const], locale: 'pl' as const };

  it('uses exactly the given types', () => {
    expect(buildNearbySearchBody({ ...base, types: ['bar', 'pub'] }).includedTypes).toEqual(['bar', 'pub']);
  });

  it('is unchanged when types are omitted', () => {
    expect(buildNearbySearchBody(base)).toEqual({
      includedTypes: ['beach'],
      maxResultCount: 20,
      languageCode: 'pl',
      locationRestriction: { circle: { center: { latitude: 38.7, longitude: -9.1 }, radius: 20000 } },
    });
    expect(JSON.stringify(buildNearbySearchBody(base))).toBe(
      '{"includedTypes":["beach"],"maxResultCount":20,"languageCode":"pl","locationRestriction":{"circle":{"center":{"latitude":38.7,"longitude":-9.1},"radius":20000}}}',
    );
  });
});

describe('planSearchGroups', () => {
  const interests = ['nightlife', 'museums', 'local_cuisine', 'beaches', 'shopping'] as const;

  it('returns one group with all types for 3 days or fewer', () => {
    for (const days of [1, 3]) {
      const groups = planSearchGroups([...interests], days);
      expect(groups).toHaveLength(1);
      expect(groups[0].types).toEqual(placeTypesFor([...interests]));
    }
  });

  it('splits by category in fixed order for more than 3 days, omitting empty groups', () => {
    const groups = planSearchGroups([...interests], 4);
    expect(groups).toEqual([
      { category: 'food', types: ['restaurant'] },
      { category: 'museum', types: ['museum', 'art_museum', 'history_museum'] },
      { category: 'outdoor', types: ['beach'] },
      { category: 'nightlife', types: ['bar', 'night_club', 'pub'] },
      { category: 'other', types: ['shopping_mall', 'market'] },
    ]);
    expect(planSearchGroups(['beaches'], 5)).toEqual([{ category: 'outdoor', types: ['beach'] }]);
  });

  it('returns [] when no interests give types', () => {
    expect(planSearchGroups([], 2)).toEqual([]);
    expect(planSearchGroups([], 6)).toEqual([]);
  });
});

describe('NEARBY_FIELD_MASK', () => {
  it('asks for rating (Enterprise SKU) but no other Enterprise fields', () => {
    expect(NEARBY_FIELD_MASK).not.toMatch(/openingHours|reviews|priceLevel/);
    expect(NEARBY_FIELD_MASK).toContain('places.rating');
    expect(NEARBY_FIELD_MASK).toContain('places.userRatingCount');
    expect(NEARBY_FIELD_MASK).toContain('places.id');
    expect(NEARBY_FIELD_MASK).toContain('places.photos');
  });
});

describe('PLAN_NEARBY_FIELD_MASK', () => {
  it('has no photos or ratings (Pro SKU) but keeps what the plan needs', () => {
    expect(PLAN_NEARBY_FIELD_MASK).not.toMatch(/photos|rating|userRatingCount|openingHours|reviews|priceLevel/);
    for (const field of ['id', 'displayName', 'formattedAddress', 'location', 'types', 'googleMapsUri']) {
      expect(PLAN_NEARBY_FIELD_MASK).toContain(`places.${field}`);
    }
  });

  it('is accepted by parseNearbySearch for a response without photos and ratings', () => {
    const bare = { places: [{ id: 'p1', displayName: { text: 'A' }, location: { latitude: 1, longitude: 2 }, googleMapsUri: 'https://maps.google.com/?cid=1' }] };
    expect(parseNearbySearch(bare)[0]).toMatchObject({ placeId: 'p1', photoRefs: [] });
  });
});

describe('parseNearbySearch', () => {
  it('maps the fixture to valid Places and strips unknown fields', () => {
    const places = parseNearbySearch(fixture);
    expect(places).toHaveLength(5);
    for (const place of places) {
      expect(PlaceSchema.parse(place)).toEqual(place);
      expect(place).not.toHaveProperty('businessStatus');
    }
    expect(places[0]).toMatchObject({
      placeId: 'ChIJ-lisbon-castle',
      name: 'Castelo de S. Jorge',
      typeLabel: 'Zamek',
      address: 'R. de Santa Cruz do Castelo, 1100-129 Lisboa, Portugal',
    });
  });

  it('maps photos to photoRefs (first 3 only, authors renamed) and [] when missing', () => {
    const photo = (n: number, authorAttributions: unknown[] = []) => ({
      name: `places/x/photos/${n}`,
      widthPx: 800,
      heightPx: 600,
      authorAttributions,
    });
    const [withPhotos, without] = parseNearbySearch({
      places: [
        {
          ...fixture.places[0],
          photos: [
            photo(1, [{ displayName: 'Ann', uri: 'https://maps.google.com/ann', photoUri: 'https://x/p.jpg' }]),
            photo(2),
            photo(3),
            photo(4),
          ],
        },
        fixture.places[1],
      ],
    });
    expect(withPhotos.photoRefs).toHaveLength(3);
    expect(withPhotos.photoRefs[0]).toEqual({
      name: 'places/x/photos/1',
      width: 800,
      height: 600,
      authors: [{ name: 'Ann', uri: 'https://maps.google.com/ann' }],
    });
    expect(without.photoRefs).toEqual([]);
  });

  it('maps rating and userRatingCount to rating and ratingCount; absent stays absent', () => {
    const [rated, unrated] = parseNearbySearch({
      places: [{ ...fixture.places[0], rating: 4.6, userRatingCount: 1200 }, fixture.places[1]],
    });
    expect(rated).toMatchObject({ rating: 4.6, ratingCount: 1200 });
    expect(unrated.rating).toBeUndefined();
    expect(unrated.ratingCount).toBeUndefined();
  });

  it('keeps a place whose rating from Google is invalid', () => {
    const [place] = parseNearbySearch({ places: [{ ...fixture.places[0], rating: 7, userRatingCount: -1 }] });
    expect(place.rating).toBeUndefined();
    expect(place.ratingCount).toBeUndefined();
  });

  it('dedupes by placeId', () => {
    expect(parseNearbySearch({ places: [fixture.places[0], fixture.places[0]] })).toHaveLength(1);
  });

  it('returns [] for an empty response', () => {
    expect(parseNearbySearch({})).toEqual([]);
  });

  it('throws on a malformed response', () => {
    expect(() => parseNearbySearch({ places: [{ id: 'x' }] })).toThrow(Error);
    expect(() => parseNearbySearch('nope')).toThrow(Error);
  });
});

describe('buildCitySearchBodies', () => {
  type Circle = { center: { latitude: number; longitude: number }; radius: number };
  const bodies = (radiusKm: number, latitude = -6.1256, longitude = 106.6559) =>
    buildCitySearchBodies({ latitude, longitude, radiusKm, locale: 'pl' });
  const circle = (b: ReturnType<typeof bodies>[number]) => b.locationRestriction.circle as Circle;
  const haversineKm = (a: Circle['center'], b: Circle['center']) => {
    const rad = (d: number) => (d * Math.PI) / 180;
    const h =
      Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
      Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  };

  it('returns 1, 6, 9, 9 bodies for 50, 100, 200, 300 km', () => {
    expect([50, 100, 200, 300].map((r) => bodies(r).length)).toEqual([1, 6, 9, 9]);
  });

  it('asks for popular localities only, in the given language', () => {
    expect(bodies(200)[0]).toEqual({
      includedTypes: ['locality'],
      maxResultCount: 20,
      rankPreference: 'POPULARITY',
      languageCode: 'pl',
      locationRestriction: { circle: { center: { latitude: -6.1256, longitude: 106.6559 }, radius: 50000 } },
    });
  });

  it('centres the first circle on the destination with radius min(50, R) km', () => {
    expect(circle(bodies(30)[0]!)).toEqual({ center: { latitude: -6.1256, longitude: 106.6559 }, radius: 30000 });
    expect(circle(bodies(300)[0]!).radius).toBe(50000);
  });

  it('places ring circles of 50 km at 0.6R from the destination, the first due north', () => {
    const [, ...ring] = bodies(200);
    expect(ring).toHaveLength(8);
    for (const b of ring) {
      expect(circle(b).radius).toBe(50000);
      expect(Math.abs(haversineKm({ latitude: -6.1256, longitude: 106.6559 }, circle(b).center) - 120)).toBeLessThan(1);
    }
    expect(circle(ring[0]!).center.longitude).toBeCloseTo(106.6559, 5);
    expect(circle(ring[0]!).center.latitude).toBeGreaterThan(-6.1256);
  });

  it('keeps ring longitudes within [-180, 180] across the antimeridian', () => {
    const lons = bodies(300, 10, 179.5).map((b) => circle(b).center.longitude);
    expect(lons.every((l) => l >= -180 && l <= 180)).toBe(true);
    expect(lons.some((l) => l < 0)).toBe(true);
  });
});

describe('CITY_FIELD_MASK', () => {
  it('requests only Pro fields', () => {
    expect(CITY_FIELD_MASK).toBe(
      'places.id,places.displayName,places.location,places.types,places.formattedAddress,places.googleMapsUri',
    );
  });
});

describe('parseCitySearches', () => {
  const city = (id: string) => ({ ...cityJakarta.places[0]!, id });
  const ids = (raws: unknown[]) => parseCitySearches(raws).map((c) => c.id);

  it('parses the hand-written Jakarta fixture and ignores nextPageToken', () => {
    const cities = parseCitySearches([cityJakarta]);
    expect(cities).toHaveLength(12);
    expect(cities.map((c) => c.displayName.text)).toEqual(expect.arrayContaining(['Bandung', 'Karawang', 'Tasikmalaya']));
    expect(cities[0]).not.toHaveProperty('nextPageToken');
  });

  it('returns [] for empty responses', () => {
    expect(parseCitySearches([cityEmpty])).toEqual([]);
    expect(parseCitySearches([{}, {}])).toEqual([]);
  });

  it('merges round-robin: the first of each response, then the second', () => {
    expect(ids([{ places: [city('a1'), city('a2'), city('a3')] }, { places: [city('b1')] }, { places: [city('c1'), city('c2')] }])).toEqual([
      'a1', 'b1', 'c1', 'a2', 'c2', 'a3',
    ]);
  });

  it('keeps the first of duplicate ids', () => {
    const dup = { ...city('a1'), displayName: { text: 'Other' } };
    const cities = parseCitySearches([{ places: [city('a1')] }, { places: [dup, city('b1')] }]);
    expect(cities.map((c) => c.id)).toEqual(['a1', 'b1']);
    expect(cities[0]!.displayName.text).not.toBe('Other');
  });

  it('throws on a malformed record', () => {
    expect(() => parseCitySearches([cityJakarta, { places: [{ id: 'x' }] }])).toThrow(Error);
  });
});

describe('Text Search body', () => {
  const base = { latitude: 0, longitude: 10, query: 'ramen', locale: 'pl' as const };
  const width = (b: ReturnType<typeof buildTextSearchBody>) =>
    b.locationRestriction.rectangle.high.longitude - b.locationRestriction.rectangle.low.longitude;

  it('restricts to a rectangle around the centre, ~2r wide at the equator', () => {
    const body = buildTextSearchBody({ ...base, includedType: 'restaurant' });
    const { low, high } = body.locationRestriction.rectangle;
    expect(low.latitude).toBeLessThan(0);
    expect(high.latitude).toBeGreaterThan(0);
    expect(low.longitude).toBeLessThan(10);
    expect(high.longitude).toBeGreaterThan(10);
    expect(width(body) * 111_320).toBeCloseTo(2 * SEARCH_RADIUS_METERS, 0);
    expect(body).toMatchObject({ textQuery: 'ramen', includedType: 'restaurant', pageSize: 10, languageCode: 'pl' });
  });

  it('is wider in degrees at latitude 60', () => {
    expect(width(buildTextSearchBody({ ...base, latitude: 60 }))).toBeCloseTo(2 * width(buildTextSearchBody(base)), 5);
  });

  it('leaves the box of a city away from the antimeridian unwrapped', () => {
    const dLng = SEARCH_RADIUS_METERS / 111_320;
    const { low, high } = buildTextSearchBody(base).locationRestriction.rectangle;
    expect([low.longitude, high.longitude]).toEqual([10 - dLng, 10 + dLng]);
  });

  it.each([179.9, -179.9])('wraps the box across the antimeridian for a city at longitude %p', (longitude) => {
    const { low, high } = buildTextSearchBody({ ...base, longitude }).locationRestriction.rectangle;
    const dLng = SEARCH_RADIUS_METERS / 111_320;
    // The crossing form: low (east) > high (west).
    expect(low.longitude).toBeCloseTo(longitude > 0 ? longitude - dLng : longitude - dLng + 360, 6);
    expect(high.longitude).toBeCloseTo(longitude > 0 ? longitude + dLng - 360 : longitude + dLng, 6);
    expect(low.longitude).toBeGreaterThan(high.longitude);
    for (const lng of [low.longitude, high.longitude]) expect(Math.abs(lng)).toBeLessThanOrEqual(180);
  });

  it.each([89.95, 90, -90])('covers every longitude when the box spans the globe at latitude %p', (latitude) => {
    const { low, high } = buildTextSearchBody({ ...base, latitude }).locationRestriction.rectangle;
    expect([low.longitude, high.longitude]).toEqual([-180, 180]);
  });

  it('omits includedType when absent', () => {
    expect(buildTextSearchBody(base)).not.toHaveProperty('includedType');
  });

  it('uses the plan nearby field mask and the first interest type', () => {
    expect(TEXT_SEARCH_FIELD_MASK).toBe(
      `${PLAN_NEARBY_FIELD_MASK},places.rating,places.priceLevel,places.currentOpeningHours.openNow`,
    );
    expect(textSearchTypeFor('museums')).toBe(INTEREST_PLACE_TYPES.museums[0]);
  });
});

describe('parseTextSearch', () => {
  const place = (extra: object) => ({
    id: 'p1',
    displayName: { text: 'Ramen Bar' },
    location: { latitude: 1, longitude: 2 },
    types: ['restaurant'],
    googleMapsUri: 'https://maps.google.com/?cid=1',
    ...extra,
  });

  it('picks up rating, price level and openNow', () => {
    const [hit] = parseTextSearch({
      places: [place({ rating: 4.5, priceLevel: 'PRICE_LEVEL_MODERATE', currentOpeningHours: { openNow: true } })],
    });
    expect(hit).toMatchObject({ place: { placeId: 'p1', rating: 4.5 }, priceLevel: 'PRICE_LEVEL_MODERATE', openNow: true });
  });

  it('leaves missing extras undefined and drops a malformed openNow only', () => {
    expect(parseTextSearch({ places: [place({})] })[0]).toMatchObject({ priceLevel: undefined, openNow: undefined });
    const [hit] = parseTextSearch({ places: [place({ priceLevel: 'PRICE_LEVEL_CHEAP', currentOpeningHours: { openNow: 'yes' } })] });
    expect(hit).toMatchObject({ place: { placeId: 'p1' }, priceLevel: 'PRICE_LEVEL_CHEAP', openNow: undefined });
  });

  it('throws on an invalid response', () => {
    expect(() => parseTextSearch({ places: [{ id: 'x' }] })).toThrow(Error);
  });
});

describe('search radius override', () => {
  const base = { latitude: 0, longitude: 10, locale: 'en' as const };

  it('Nearby Search and Text Search take a wider radius', () => {
    const nearby = buildNearbySearchBody({ ...base, interests: ['beaches'], radiusMeters: 40_000 });
    expect(nearby.locationRestriction.circle.radius).toBe(40_000);
    const { low, high } = buildTextSearchBody({ ...base, query: 'ramen', radiusMeters: 40_000 }).locationRestriction.rectangle;
    expect((high.latitude - low.latitude) * 111_320).toBeCloseTo(80_000, 0);
    expect((high.longitude - low.longitude) * 111_320).toBeCloseTo(80_000, 0);
  });
});

describe('buildNearbySearchBody Indonesian', () => {
  it('sends languageCode id', () => {
    expect(buildNearbySearchBody({ latitude: 0, longitude: 0, interests: ['beaches'], locale: 'id' }).languageCode).toBe('id');
  });
});
