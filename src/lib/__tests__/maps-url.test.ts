import { placeMapsUrl } from '../maps-url';

const location = { latitude: 38.7, longitude: -9.1 };

describe('placeMapsUrl', () => {
  it('prefers the Google link of known details', () => {
    expect(placeMapsUrl('p1', { googleMapsUri: 'https://maps.google.com/?cid=1' }, location)).toBe('https://maps.google.com/?cid=1');
  });

  it('builds an encoded search link from stored coordinates', () => {
    expect(placeMapsUrl('a&b c', undefined, location)).toBe('https://www.google.com/maps/search/?api=1&query=38.7%2C-9.1&query_place_id=a%26b%20c');
  });

  it('has no link without details and coordinates', () => {
    expect(placeMapsUrl('p1', undefined, undefined)).toBeUndefined();
  });
});
