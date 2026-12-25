import { supabase } from './supabase';
import { fetchTripUnlocked, unlockTrip } from './trip-unlock';

/** `fetchTripUnlocked` on the app's Supabase client. */
export const fetchAppTripUnlocked = (tripId: string, signal?: AbortSignal) => fetchTripUnlocked(supabase, tripId, signal);
/** `unlockTrip` on the app's Supabase client. */
export const unlockAppTrip = (tripId: string) => unlockTrip(supabase, tripId);
