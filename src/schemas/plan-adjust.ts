import { z } from 'zod';

// Deno resolves relative imports only with an explicit extension. Imported by the Edge Functions too.
import { IsoDateSchema, IsoDateTimeSchema, LocaleSchema } from './common.ts';
import { PlaceDetailsSchema, PlanSlotSchema, StoredPlanItemSchema, TripPlanErrorSchema, TripPlanSchema } from './trip-plan.ts';

// "Adjust" and "add from Discover" (plan-offline plan, parts 2 and 3).
export const PLAN_ADJUSTS_PER_DAY = 3;

// No free text from users anywhere in this file: it would reach the prompt.
export const PlanAdjustReasonSchema = z.enum(['not_for_me', 'been_there', 'too_expensive', 'too_far', 'too_packed']);
export type PlanAdjustReason = z.infer<typeof PlanAdjustReasonSchema>;

const placeId = z.string().min(1).max(300);

// What the change is about; `place` is a place picked in Discover.
export const PlanChangeTargetSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('item'), date: IsoDateSchema, slot: PlanSlotSchema, placeId }),
  z.object({ kind: z.literal('slot'), date: IsoDateSchema, slot: PlanSlotSchema }),
  z.object({ kind: z.literal('day'), date: IsoDateSchema }),
  z.object({ kind: z.literal('place'), placeId }),
]);
export type PlanChangeTarget = z.infer<typeof PlanChangeTargetSchema>;

export const PlanChangeStatusSchema = z.enum(['draft', 'pending', 'accepted', 'rejected', 'expired']);
export type PlanChangeStatus = z.infer<typeof PlanChangeStatusSchema>;

export const PlanChangeRequestSchema = z
  .object({
    id: z.uuid(),
    tripId: z.uuid(),
    requestedBy: z.uuid(),
    target: PlanChangeTargetSchema,
    reason: PlanAdjustReasonSchema.nullable(),
    replacement: z.array(StoredPlanItemSchema).max(6),
    // The places of the target when the change was proposed: how a changed target is noticed.
    replacedPlaceIds: z.array(placeId).max(6).refine((ids) => new Set(ids).size === ids.length, 'duplicate places'),
    status: PlanChangeStatusSchema,
    createdAt: IsoDateTimeSchema,
  })
  .refine((r) => (r.target.kind === 'place') === (r.reason === null), { message: 'a reason is for every target but a place', path: ['reason'] })
  // An empty replacement proposes to drop the place or thin out the part of the day.
  .refine((r) => (r.target.kind === 'place' ? r.replacement.length === 0 : r.replacement.length > 0 || r.reason === 'too_packed'), {
    message: 'replacement does not fit the target and reason',
    path: ['replacement'],
  })
  .refine((r) => new Set(r.replacement.map((i) => i.placeId)).size === r.replacement.length, { message: 'duplicate places', path: ['replacement'] })
  .refine(
    ({ target, replacement }) => (target.kind !== 'item' && target.kind !== 'slot') || replacement.every((i) => i.slot === target.slot),
    { message: 'replacement outside the target slot', path: ['replacement'] },
  )
  .refine(
    ({ target, replacedPlaceIds: ids }) =>
      target.kind === 'item' ? ids.length === 1 && ids[0] === target.placeId : target.kind === 'place' ? ids.length === 0 : ids.length > 0,
    { message: 'replaced places do not fit the target', path: ['replacedPlaceIds'] },
  );
export type PlanChangeRequest = z.infer<typeof PlanChangeRequestSchema>;

export const AdjustPlanProposeSchema = z
  .object({
    action: z.literal('propose'),
    tripId: z.uuid(),
    target: PlanChangeTargetSchema,
    reason: PlanAdjustReasonSchema.optional(),
    locale: LocaleSchema,
  })
  .refine((v) => (v.target.kind === 'place') === (v.reason === undefined), { message: 'a reason is for every target but a place', path: ['reason'] });
export type AdjustPlanPropose = z.infer<typeof AdjustPlanProposeSchema>;

const onRequest = { tripId: z.uuid(), requestId: z.uuid() };
export const AdjustPlanSendSchema = z.object({ action: z.literal('send'), ...onRequest });
export type AdjustPlanSend = z.infer<typeof AdjustPlanSendSchema>;
export const AdjustPlanAcceptSchema = z.object({ action: z.literal('accept'), ...onRequest });
export type AdjustPlanAccept = z.infer<typeof AdjustPlanAcceptSchema>;
export const AdjustPlanRejectSchema = z.object({ action: z.literal('reject'), ...onRequest });
export type AdjustPlanReject = z.infer<typeof AdjustPlanRejectSchema>;

export const AdjustPlanRequestSchema = z.discriminatedUnion('action', [
  AdjustPlanProposeSchema,
  AdjustPlanSendSchema,
  AdjustPlanAcceptSchema,
  AdjustPlanRejectSchema,
]);
export type AdjustPlanRequest = z.infer<typeof AdjustPlanRequestSchema>;

export const AdjustPlanProposeResponseSchema = z.object({
  request: PlanChangeRequestSchema,
  places: z.array(PlaceDetailsSchema),
  remainingToday: z.int().nonnegative(),
});
export type AdjustPlanProposeResponse = z.infer<typeof AdjustPlanProposeResponseSchema>;

export const AdjustPlanSendResponseSchema = z.object({ request: PlanChangeRequestSchema });
export type AdjustPlanSendResponse = z.infer<typeof AdjustPlanSendResponseSchema>;
export const AdjustPlanRejectResponseSchema = AdjustPlanSendResponseSchema;
export type AdjustPlanRejectResponse = z.infer<typeof AdjustPlanRejectResponseSchema>;

// A Discover place only goes on the organizer's list, so its answer has no plan: the plan is recalculated later (D14).
export const AdjustPlanAcceptResponseSchema = z
  .union([
    z.object({ request: PlanChangeRequestSchema, plan: TripPlanSchema }),
    z.object({ request: PlanChangeRequestSchema, plan: z.undefined().optional() }),
  ])
  .refine((r) => (r.request.target.kind === 'place') === (r.plan === undefined), { message: 'a plan is for every target but a place', path: ['plan'] });
export type AdjustPlanAcceptResponse = z.infer<typeof AdjustPlanAcceptResponseSchema>;

// Model output (Gemini structured output) for thinning a part of a day: which of the current places stay.
export const GeneratedKeepSchema = z.object({ keep: z.array(placeId).min(1).max(5) });

// `expired`: the target changed in the plan meanwhile. `already_pending`: the same target already waits for the organizer
// (or a place was accepted and not yet added). `already_in_plan`: the plan already has that place.
export const AdjustPlanErrorSchema = z.object({
  error: z.enum([...TripPlanErrorSchema.shape.error.options, 'expired', 'already_pending', 'already_in_plan']),
});
export type AdjustPlanError = z.infer<typeof AdjustPlanErrorSchema>;
