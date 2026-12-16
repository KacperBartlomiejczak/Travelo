import type { CreatedTrip } from '@/data/trip-repository';
import {
  CreateTripMemberPayloadSchema,
  FlightSegmentSchema,
  TripListItemSchema,
  TripMemberSchema,
  TripOverviewSchema,
  TripPhotoSchema,
  TripSummarySchema,
  type CoverUrls,
  type FlightDirection,
  type FlightSegment,
  type TripListItem,
  type TripMember,
  type TripOverview,
  type TripPhoto,
} from '@/schemas';

import type { Database } from './database.types';

type Tables = Database['public']['Tables'];
export type TripRow = Tables['trips']['Row'];
export type MemberRow = Tables['trip_members']['Row'];
export type SegmentRow = Tables['flight_segments']['Row'];
export type PhotoRow = Tables['trip_photos']['Row'];
export type CreateTripArgs = Database['public']['Functions']['create_trip']['Args'];
/**
 * The columns the side panel's query selects (trips-drawer D4), with the embedded route columns of the trip's flight
 * segments (profile-screen D11).
 */
export type TripListRow = Pick<TripRow, 'id' | 'name' | 'cover_image_uri' | 'destination' | 'start_date' | 'end_date'> & {
  flight_segments: Pick<SegmentRow, 'from_iata' | 'to_iata'>[];
  trip_members: Pick<MemberRow, 'id'>[];
};

/** The owner is always the caller (`create_trip` sets it), so it is not sent. */
type TripPayload = Omit<Tables['trips']['Insert'], 'owner_id'>;
type SegmentPayload = Tables['flight_segments']['Insert'];

/** The arguments of `public.create_trip` for a trip built from the wizard. */
export function toCreateTripArgs({ trip, members, friendCodes, segments }: CreatedTrip): CreateTripArgs {
  const tripPayload: TripPayload = {
    id: trip.id,
    name: trip.name,
    cover_image_uri: trip.coverImageUri,
    destination: trip.destination,
    start_date: trip.startDate,
    end_date: trip.endDate,
    base_currency: trip.baseCurrency,
    daily_budget_minor: trip.dailyBudget.amountMinor,
    budget_updated_at: trip.budgetUpdatedAt,
    created_at: trip.createdAt,
  };
  // No `user_id`: the server links an account only from a friend code it resolves itself (friend-invite D12).
  const memberPayloads = members.map((member) =>
    CreateTripMemberPayloadSchema.parse({
      id: member.id,
      trip_id: member.tripId,
      display_name: member.displayName,
      role: member.role,
      interests: member.interests,
      budget_level: member.budgetLevel ?? null,
      pace: member.pace ?? null,
      dietary_notes: member.dietaryNotes ?? null,
      daily_budget_minor: member.dailyBudgetMinor,
      friend_code: friendCodes[member.id] ?? null,
    }),
  );
  const segmentPayloads = segments.map(toSegmentRow);
  return { trip: tripPayload, members: memberPayloads, segments: segmentPayloads };
}

/** A leg as a `flight_segments` row, for `create_trip` and for appending flights (ticket-import-gaps #99). */
export function toSegmentRow(segment: FlightSegment): SegmentPayload {
  return {
    id: segment.id,
    trip_id: segment.tripId,
    direction: segment.direction,
    position: segment.order,
    flight_number: segment.flightNumber ?? null,
    from_iata: segment.fromIata,
    to_iata: segment.toIata,
    depart_at: segment.departAt,
    depart_tz: segment.departTz,
    arrive_at: segment.arriveAt,
    arrive_tz: segment.arriveTz,
  };
}

const DIRECTION_ORDER: Record<FlightDirection, number> = { outbound: 0, return: 1, internal: 2 };

/** The legs in display order: outbound, return, then internal, each by position. */
export function sortSegments(segments: FlightSegment[]): FlightSegment[] {
  return [...segments].sort((a, b) => DIRECTION_ORDER[a.direction] - DIRECTION_ORDER[b.direction] || a.order - b.order);
}

function memberFromRow(row: MemberRow): TripMember {
  return TripMemberSchema.parse({
    id: row.id,
    tripId: row.trip_id,
    userId: row.user_id,
    displayName: row.display_name,
    role: row.role,
    interests: row.interests,
    ...(row.budget_level !== null ? { budgetLevel: row.budget_level } : {}),
    ...(row.pace !== null ? { pace: row.pace } : {}),
    ...(row.dietary_notes !== null ? { dietaryNotes: row.dietary_notes } : {}),
    dailyBudgetMinor: row.daily_budget_minor,
  });
}

function segmentFromRow(row: SegmentRow): FlightSegment {
  return FlightSegmentSchema.parse({
    id: row.id,
    tripId: row.trip_id,
    direction: row.direction,
    order: row.position,
    ...(row.flight_number !== null ? { flightNumber: row.flight_number } : {}),
    fromIata: row.from_iata,
    toIata: row.to_iata,
    departAt: row.depart_at,
    departTz: row.depart_tz,
    arriveAt: row.arrive_at,
    arriveTz: row.arrive_tz,
  });
}

/**
 * One trip as the home screen shows it, from Supabase rows. Every row is parsed with its Zod schema.
 * `coverUrls` are the signed urls of a gallery cover (trip-covers D5), signed by the caller; a preset has none.
 */
export function overviewFromRows(
  tripRow: TripRow,
  memberRows: MemberRow[],
  segmentRows: SegmentRow[],
  coverUrls?: CoverUrls,
): TripOverview {
  const members = memberRows.map(memberFromRow).sort((a, b) => a.displayName.localeCompare(b.displayName));
  const segments = sortSegments(segmentRows.map(segmentFromRow));
  const trip = TripSummarySchema.parse({
    id: tripRow.id,
    ownerId: tripRow.owner_id,
    name: tripRow.name,
    coverImageUri: tripRow.cover_image_uri,
    ...(coverUrls ? { coverUrls } : {}),
    destination: tripRow.destination,
    startDate: tripRow.start_date,
    endDate: tripRow.end_date,
    baseCurrency: tripRow.base_currency,
    dailyBudget: { amountMinor: tripRow.daily_budget_minor, currency: tripRow.base_currency },
    createdAt: tripRow.created_at,
    budgetUpdatedAt: tripRow.budget_updated_at,
    // The organizer is not a member row (trips-supabase A4).
    travellerCount: members.length + 1,
  });
  return TripOverviewSchema.parse({ trip, members, segments });
}

/** `YYYY-MM-DDTHH:mm`, the length of a `LocalDateTime` (PostgREST adds `:ss` to a `timestamp without time zone`). */
const LOCAL_DATE_TIME_LENGTH = 16;

/** One trip photo from a Supabase row (trip-photos). Parsed with Zod. */
export function photoFromRow(row: PhotoRow): TripPhoto {
  return TripPhotoSchema.parse({
    id: row.id,
    tripId: row.trip_id,
    ...(row.taken_at !== null ? { takenAt: row.taken_at.slice(0, LOCAL_DATE_TIME_LENGTH) } : {}),
    createdAt: row.created_at,
  });
}

/** The row to insert for a trip photo (trip-photos A5: the id comes from the device). */
export function toPhotoRow(photo: TripPhoto): Tables['trip_photos']['Insert'] {
  return {
    id: photo.id,
    trip_id: photo.tripId,
    taken_at: photo.takenAt ?? null,
    created_at: photo.createdAt,
  };
}

/**
 * One trip for the side panel, from the columns `list()` selects (trips-drawer D4). Parsed with Zod.
 * `coverUrls` are the signed urls of a gallery cover (trip-covers D5), signed by the caller; a preset has none.
 */
export function listItemFromRow(row: TripListRow, coverUrls?: CoverUrls): TripListItem {
  return TripListItemSchema.parse({
    id: row.id,
    name: row.name,
    coverImageUri: row.cover_image_uri,
    ...(coverUrls ? { coverUrls } : {}),
    destination: row.destination,
    flights: row.flight_segments.map((segment) => ({ fromIata: segment.from_iata, toIata: segment.to_iata })),
    startDate: row.start_date,
    endDate: row.end_date,
    travellerCount: row.trip_members.length + 1,
  });
}
