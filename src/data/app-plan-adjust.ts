import { acceptPlanChange, fetchPlanChangeRequests, proposePlanChange, rejectPlanChange, sendPlanChange } from './plan-adjust';
import { supabase } from './supabase';

import type { AdjustPlanAccept, AdjustPlanPropose, AdjustPlanReject, AdjustPlanSend } from '@/schemas';

/** The plan-proposal calls on the app's Supabase client. */
export const proposeAppPlanChange = (input: AdjustPlanPropose) => proposePlanChange(supabase, input);
export const sendAppPlanChange = (input: AdjustPlanSend) => sendPlanChange(supabase, input);
export const acceptAppPlanChange = (input: AdjustPlanAccept) => acceptPlanChange(supabase, input);
export const rejectAppPlanChange = (input: AdjustPlanReject) => rejectPlanChange(supabase, input);
export const fetchAppPlanChangeRequests = (tripId: string, signal?: AbortSignal) => fetchPlanChangeRequests(supabase, tripId, signal);
