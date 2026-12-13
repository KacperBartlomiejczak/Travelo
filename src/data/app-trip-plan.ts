import { supabase } from './supabase';
import { applyDayReplan, fetchPlaceDetails, fetchTripPlan, generateTripPlan, proposeDayReplan } from './trip-plan';

import type { GenerateTripPlanRequest, PlaceDetailsRequest, ReplanDayApply, ReplanDayPropose } from '@/schemas';

/** The trip-plan calls on the app's Supabase client. */
export const generateAppTripPlan = (request: GenerateTripPlanRequest) => generateTripPlan(supabase, request);
export const fetchAppTripPlan = (tripId: string, signal?: AbortSignal) => fetchTripPlan(supabase, tripId, signal);
export const fetchAppPlaceDetails = (placeIds: string[], locale: PlaceDetailsRequest['locale']) => fetchPlaceDetails(supabase, placeIds, locale);
export const proposeAppDayReplan = (input: ReplanDayPropose) => proposeDayReplan(supabase, input);
export const applyAppDayReplan = (input: ReplanDayApply) => applyDayReplan(supabase, input);
