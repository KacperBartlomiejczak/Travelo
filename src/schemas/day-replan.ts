import { z } from 'zod';

// Deno resolves relative imports only with an explicit extension. Imported by the Edge Functions too.
import { IsoDateSchema } from './common.ts';
import {
  GeneratedPlanItemSchema,
  LocaleSchema,
  PlaceDetailsSchema,
  PlanSlotSchema,
  StoredPlanItemSchema,
  TripPlanSchema,
} from './trip-plan.ts';

// Day replan (day-replan plan, step 1).
export const REPLANS_PER_DAY = 5;
export const REPLAN_OTHER_MAX_LENGTH = 120;

export const DayReplanReasonSchema = z.enum(['rain', 'heat', 'place_closed', 'tired', 'other']);
export type DayReplanReason = z.infer<typeof DayReplanReasonSchema>;

export const ReplanDayProposeSchema = z
  .object({
    action: z.literal('propose'),
    tripId: z.uuid(),
    date: IsoDateSchema,
    fromSlot: PlanSlotSchema,
    reasons: z
      .array(DayReplanReasonSchema)
      .min(1)
      .max(5)
      .refine((r) => new Set(r).size === r.length, 'duplicate reasons'),
    otherText: z.string().trim().max(REPLAN_OTHER_MAX_LENGTH).optional(),
    locale: LocaleSchema,
  })
  // With 'other' a non-blank text is required; without it otherText must be absent (not even blank).
  .refine((v) => (v.reasons.includes('other') ? Boolean(v.otherText) : v.otherText === undefined), {
    message: "otherText is required with 'other' and only allowed with it",
    path: ['otherText'],
  });
export type ReplanDayPropose = z.infer<typeof ReplanDayProposeSchema>;

export const ReplanDayApplySchema = z.object({
  action: z.literal('apply'),
  tripId: z.uuid(),
  draftId: z.uuid(),
});
export type ReplanDayApply = z.infer<typeof ReplanDayApplySchema>;

export const ReplanDayRequestSchema = z.discriminatedUnion('action', [ReplanDayProposeSchema, ReplanDayApplySchema]);
export type ReplanDayRequest = z.infer<typeof ReplanDayRequestSchema>;

export const ReplanDayProposeResponseSchema = z.object({
  draftId: z.uuid(),
  items: z.array(StoredPlanItemSchema).min(1).max(6),
  places: z.array(PlaceDetailsSchema),
  remainingToday: z.int().nonnegative(),
});
export type ReplanDayProposeResponse = z.infer<typeof ReplanDayProposeResponseSchema>;

export const ReplanDayApplyResponseSchema = TripPlanSchema;
export type ReplanDayApplyResponse = z.infer<typeof ReplanDayApplyResponseSchema>;

// Model output (Gemini structured output), converted with z.toJSONSchema like GeneratedPlanSchema.
export const GeneratedReplanSchema = z.object({
  items: z.array(GeneratedPlanItemSchema).min(1).max(6),
});
export type GeneratedReplan = z.infer<typeof GeneratedReplanSchema>;
