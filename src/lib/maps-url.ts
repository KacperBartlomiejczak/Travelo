// Shared with Deno: relative imports with .ts.
import type { PlaceLocation } from '../schemas/place.ts';
import type { PlaceDetails } from '../schemas/trip-plan.ts';

/** Google's link when the details are known; otherwise a search by the stored coordinates and placeId; otherwise none. */
export function placeMapsUrl(placeId: string, place: Pick<PlaceDetails, 'googleMapsUri'> | undefined, location: PlaceLocation | undefined): string | undefined {
  if (place) return place.googleMapsUri;
  if (!location) return undefined;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${location.latitude},${location.longitude}`)}&query_place_id=${encodeURIComponent(placeId)}`;
}
