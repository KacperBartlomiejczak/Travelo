import { z } from 'zod';

import { isExistingLocalTime, todayIn, zonedLocalToDate } from '@/lib/time';

import { CoverChoiceSchema } from './cover';
import { CurrencyCodeSchema, IATA_CODE_PATTERN, isLocalDateTime, isTimeZone } from './common';
import { FLIGHT_NUMBER_MAX_LENGTH } from './flight';
import { InterestTagSchema } from './interests';
import { DISPLAY_NAME_MAX_LENGTH } from './member';
import { FriendCodeSchema } from './profile';
import { MAX_TICKET_SEGMENTS } from './ticket';
import { TRIP_NAME_MAX_LENGTH } from './trip';

// Create-trip wizard input. Error messages are i18n keys, translated by the screens.

export const MAX_COMPANIONS = 19;

const airportCode = z.string().regex(IATA_CODE_PATTERN, { error: 'validation.airportRequired' });
const airportTimezone = z.string().refine(isTimeZone, { error: 'validation.airportRequired' });
const localDateTime = z.string().refine(isLocalDateTime, { error: 'validation.dateTimeRequired' });

// Cross-field checks run only once every field parsed, so they never see half-filled input.
const onlyWhenFieldsValid = { when: (payload: { issues: readonly unknown[] }) => payload.issues.length === 0 };

function instant(local: string, timeZone: string): number {
  return zonedLocalToDate(local, timeZone).getTime();
}

/** One flight segment as entered: airport-local times + the airports' time zones. */
export const SegmentInputSchema = z
  .object({
    fromIata: airportCode,
    departTz: airportTimezone,
    toIata: airportCode,
    arriveTz: airportTimezone,
    departAt: localDateTime,
    arriveAt: localDateTime,
    flightNumber: z
      .string()
      .trim()
      .max(FLIGHT_NUMBER_MAX_LENGTH, { error: 'validation.flightNumberInvalid' })
      .optional()
      .transform((value) => value || undefined)
      .refine((value) => value === undefined || value.length >= 2, { error: 'validation.flightNumberInvalid' }),
  })
  .superRefine((segment, ctx) => {
    if (segment.fromIata === segment.toIata) {
      ctx.addIssue({ code: 'custom', path: ['toIata'], message: 'validation.sameAirport' });
    }
    const departs = isExistingLocalTime(segment.departAt, segment.departTz);
    const arrives = isExistingLocalTime(segment.arriveAt, segment.arriveTz);
    if (!departs) ctx.addIssue({ code: 'custom', path: ['departAt'], message: 'validation.timeDoesNotExist' });
    if (!arrives) ctx.addIssue({ code: 'custom', path: ['arriveAt'], message: 'validation.timeDoesNotExist' });
    // One clear error per segment: times are compared only when both exist.
    if (departs && arrives && instant(segment.arriveAt, segment.arriveTz) <= instant(segment.departAt, segment.departTz)) {
      ctx.addIssue({ code: 'custom', path: ['arriveAt'], message: 'validation.arrivalBeforeDeparture' });
    }
  }, onlyWhenFieldsValid);
export type SegmentInput = z.infer<typeof SegmentInputSchema>;

/** One flight added to an existing trip, as entered: a `SegmentInput` with its direction (no internal flights here). */
export const AddFlightSegmentInputSchema = z.object({ direction: z.enum(['outbound', 'return']) }).and(SegmentInputSchema);
export type AddFlightSegmentInput = z.infer<typeof AddFlightSegmentInputSchema>;

/**
 * Flights appended to an existing trip (ticket-import-gaps #99): at most one ticket's worth. Duplicates and date
 * warnings are the caller's business (D4–D6); this only checks each segment on its own.
 */
export const AddFlightsInputSchema = z.object({
  tripId: z.uuid(),
  segments: z.array(AddFlightSegmentInputSchema).min(1).max(MAX_TICKET_SEGMENTS),
});
export type AddFlightsInput = z.infer<typeof AddFlightsInputSchema>;

function checkChain(segments: SegmentInput[], direction: 'outbound' | 'return', ctx: z.RefinementCtx) {
  for (let i = 1; i < segments.length; i++) {
    const previous = segments[i - 1];
    const current = segments[i];
    if (current.fromIata !== previous.toIata) {
      ctx.addIssue({ code: 'custom', path: [direction, i, 'fromIata'], message: 'validation.layoverAirportMismatch' });
    } else if (instant(current.departAt, current.departTz) <= instant(previous.arriveAt, previous.arriveTz)) {
      ctx.addIssue({
        code: 'custom',
        path: [direction, i, 'departAt'],
        message: 'validation.departsBeforePreviousArrival',
      });
    }
  }
}

/** Step 1: flights (outbound + return, layovers as extra segments) and how many friends fly along. */
export const FlightsStepInputSchema = z
  .object({
    outbound: z.array(SegmentInputSchema).min(1),
    return: z.array(SegmentInputSchema).min(1),
    companionCount: z.int().min(0).max(MAX_COMPANIONS),
  })
  .superRefine((flights, ctx) => {
    checkChain(flights.outbound, 'outbound', ctx);
    checkChain(flights.return, 'return', ctx);

    const firstOut = flights.outbound[0];
    // "Today" at the departure airport (D15).
    if (firstOut.departAt.slice(0, 10) < todayIn(firstOut.departTz)) {
      ctx.addIssue({ code: 'custom', path: ['outbound', 0, 'departAt'], message: 'validation.departureInPast' });
    }

    const lastOut = flights.outbound[flights.outbound.length - 1];
    const firstBack = flights.return[0];
    if (instant(firstBack.departAt, firstBack.departTz) <= instant(lastOut.arriveAt, lastOut.arriveTz)) {
      ctx.addIssue({ code: 'custom', path: ['return', 0, 'departAt'], message: 'validation.returnBeforeOutbound' });
    }
  }, onlyWhenFieldsValid);
export type FlightsStepInput = z.infer<typeof FlightsStepInputSchema>;

export const FriendInputSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, { error: 'validation.nameRequired' })
    .max(DISPLAY_NAME_MAX_LENGTH, { error: 'validation.nameTooLong' }),
  interests: z.array(InterestTagSchema),
  /** Set when the friend was found by their code (friend-invite D1, D12); null = friend without an account. */
  friendCode: FriendCodeSchema.nullable().default(null),
}).refine((friend) => friend.friendCode !== null || friend.interests.length > 0, {
  // A friend with a code has the interests of their account.
  path: ['interests'],
  error: 'validation.interestsRequired',
});
export type FriendInput = z.infer<typeof FriendInputSchema>;

/** Step 2: one entry per companion. The same friend code cannot be used twice. */
export const FriendsStepInputSchema = z.object({ friends: z.array(FriendInputSchema) }).superRefine((step, ctx) => {
  const seen = new Set<string>();
  step.friends.forEach((friend, i) => {
    if (friend.friendCode === null) return;
    if (seen.has(friend.friendCode)) {
      ctx.addIssue({ code: 'custom', path: ['friends', i, 'friendCode'], message: 'validation.friendDuplicate' });
    }
    seen.add(friend.friendCode);
  });
});
export type FriendsStepInput = z.infer<typeof FriendsStepInputSchema>;

/** A daily budget in minor units; the one rule and error key every budget form shares. */
export const DailyMinorSchema = z.int().positive({ error: 'validation.amountPositive' });

/** The form-only "Razem / Osobno" switch (daily-budget A1): never stored, "shared" just means one amount for everyone. */
export const BudgetModeSchema = z.enum(['shared', 'individual']);

/** The "Razem" rule shared by the wizard and the budget sheet: every friend's amount equals the organizer's. */
export function addSharedModeIssues(
  ctx: z.RefinementCtx,
  mode: z.infer<typeof BudgetModeSchema>,
  organizerDailyMinor: number,
  friendAmounts: number[],
  pathOf: (index: number) => (string | number)[],
): void {
  if (mode !== 'shared') return;
  friendAmounts.forEach((amount, i) => {
    if (amount !== organizerDailyMinor) {
      ctx.addIssue({ code: 'custom', path: pathOf(i), message: 'validation.budgetSharedMismatch' });
    }
  });
}

/** Step 3: a daily budget per person, the organizer's and each friend's (daily-budget B1, B2). Friends in the order of `friends.friends`. */
export const BudgetStepInputSchema = z
  .object({
    mode: BudgetModeSchema,
    currency: CurrencyCodeSchema,
    organizerDailyMinor: DailyMinorSchema,
    friendDailyMinor: z.array(DailyMinorSchema),
  })
  .superRefine((budget, ctx) => {
    addSharedModeIssues(ctx, budget.mode, budget.organizerDailyMinor, budget.friendDailyMinor, (i) => ['friendDailyMinor', i]);
  }, onlyWhenFieldsValid);
export type BudgetStepInput = z.infer<typeof BudgetStepInputSchema>;

/** Summary step: the trip's name and its cover, a preset or a gallery photo not yet sent (trip-covers D1). */
export const TripDetailsInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: 'validation.tripNameRequired' })
    .max(TRIP_NAME_MAX_LENGTH, { error: 'validation.tripNameTooLong' }),
  coverImageUri: CoverChoiceSchema,
});
export type TripDetailsInput = z.infer<typeof TripDetailsInputSchema>;

/** Everything the wizard collects; what the summary saves. */
export const CreateTripInputSchema = z
  .object({
    flights: FlightsStepInputSchema,
    friends: FriendsStepInputSchema,
    budget: BudgetStepInputSchema,
    details: TripDetailsInputSchema,
  })
  .refine((input) => input.friends.friends.length === input.flights.companionCount, {
    path: ['friends', 'friends'],
    error: 'validation.friendCountMismatch',
  })
  .refine((input) => input.budget.friendDailyMinor.length === input.friends.friends.length, {
    path: ['budget', 'friendDailyMinor'],
    error: 'validation.friendCountMismatch',
  });
export type CreateTripInput = z.infer<typeof CreateTripInputSchema>;
