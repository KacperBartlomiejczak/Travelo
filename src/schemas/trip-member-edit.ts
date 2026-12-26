import { z } from 'zod';

import { DailyMinorSchema, FriendInputSchema } from './create-trip-form';
import { InterestTagSchema } from './interests';

// Editing the people of an existing trip (friends-edit). Separate from create-trip-form.ts to avoid an import cycle.

/** A friend added to an existing trip: without a friend code at least one interest; with a code they come from the account. */
export const TripFriendInputSchema = FriendInputSchema.refine(
  (friend) => friend.friendCode !== null || friend.interests.length > 0,
  { path: ['interests'], error: 'validation.interestsRequired' },
);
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
