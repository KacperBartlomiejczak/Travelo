import { z } from 'zod';

import { DailyMinorSchema, FriendInputSchema } from './create-trip-form';
import { InterestTagSchema } from './interests';

// Editing the people of an existing trip (friends-edit). Separate from create-trip-form.ts to avoid an import cycle.

/** A friend added to an existing trip: the same rule as in the wizard (interests unless found by a code). */
export const TripFriendInputSchema = FriendInputSchema;
export type TripFriendInput = z.infer<typeof TripFriendInputSchema>;

export const AddTripMemberInputSchema = z.object({
  id: z.uuid(),
  tripId: z.uuid(),
  friend: TripFriendInputSchema,
  dailyBudgetMinor: DailyMinorSchema,
});
export type AddTripMemberInput = z.infer<typeof AddTripMemberInputSchema>;

export const UpdateTripMemberInputSchema = z
  .object({
    id: z.uuid(),
    tripId: z.uuid(),
    displayName: FriendInputSchema.shape.displayName.optional(),
    interests: z.array(InterestTagSchema).min(1, { error: 'validation.interestsRequired' }).optional(),
  })
  .refine((update) => update.displayName !== undefined || update.interests !== undefined);
export type UpdateTripMemberInput = z.infer<typeof UpdateTripMemberInputSchema>;

export const RemoveTripMemberInputSchema = z.object({ id: z.uuid(), tripId: z.uuid() });
export type RemoveTripMemberInput = z.infer<typeof RemoveTripMemberInputSchema>;
