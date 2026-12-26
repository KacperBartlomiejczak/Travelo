import { z } from 'zod';

import { IsoDateTimeSchema } from './common.ts';

// PRO for one trip (trip-pro plan): one store purchase unlocks one trip.
export const UnlockTripRequestSchema = z.object({ tripId: z.uuid() });
export type UnlockTripRequest = z.infer<typeof UnlockTripRequestSchema>;

export const UnlockTripResponseSchema = z.object({ status: z.enum(['unlocked', 'already_unlocked', 'no_purchase']) });
export type UnlockTripResponse = z.infer<typeof UnlockTripResponseSchema>;

export const TripUnlockSchema = z.object({ tripId: z.uuid(), createdAt: IsoDateTimeSchema });
export type TripUnlock = z.infer<typeof TripUnlockSchema>;

export const TRIP_PRO_PRODUCT_ID = 'trip_pro'; // the store product of PRO for one trip

export const UnlockTripErrorSchema = z.object({ error: z.enum(['invalid_input', 'unauthorized', 'forbidden', 'upstream_failed']) });
export type UnlockTripError = z.infer<typeof UnlockTripErrorSchema>;
