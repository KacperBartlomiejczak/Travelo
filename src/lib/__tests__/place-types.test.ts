// The fixture is hand-written from the Nearby Search (New) docs; replace it with a recorded response after the first live call (step C3).
import { InterestTagSchema } from '@/schemas/interests';
import { PlaceSchema } from '@/schemas/place';
import {
  buildNearbySearchBody,
  INTEREST_PLACE_TYPES,
  NEARBY_FIELD_MASK,
  parseNearbySearch,
  placeTypesFor,
  planSearchGroups,
  SEARCH_RADIUS_METERS,
} from '@/lib/place-types';

import fixture from './fixtures/nearby-search.json';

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
