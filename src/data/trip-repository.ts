import { randomUUID } from 'expo-crypto';
import type { z } from 'zod';

import { localToIso } from '@/lib/time';
import { deriveTripDates } from '@/lib/trip-dates';
import { defaultTripId, deviceToday } from '@/lib/trip-sections';
import { photoPaths, sortTripPhotos } from '@/lib/trip-photos';
import {
  AddFlightsInputSchema,
  AddTripMemberInputSchema,
  CreateTripInputSchema,
  CurrentTripSchema,
  DEFAULT_COVER,
  FlightSegmentSchema,
  MAX_COMPANIONS,
  PickedPhotoSchema,
  RemoveTripMemberInputSchema,
  SelectedTripSchema,
  TripListItemSchema,
  TripMemberSchema,
  TripPhotoListSchema,
  TripPhotoSchema,
  TripSchema,
  TripBudgetChangeSchema,
  TripDetailsInputSchema,
  TripSummarySchema,
  UpdateTripMemberInputSchema,
  type AddFlightsInput,
  type CoverChoice,
  type CoverUrls,
  type CreateTripInput,
  type CurrentTrip,
  type FlightSegment,
  type FriendCode,
  type PickedPhoto,
  type SegmentInput,
  type Trip,
  type TripBudgetForm,
  type TripList,
  type TripMember,
  type TripPhoto,
  type TripPhotoList,
} from '@/schemas';

import type { SyncResult } from './budget-sync';
import { FriendAlreadyAddedError, MemberNotEditableError, OwnFriendCodeError, TripMemberLimitError } from './errors';
import { LOCAL_PROFILE_ID } from './profile-repository';
import { sortSegments } from './trip-rows';

/**
 * Owner of every trip in the in-memory repository, which only tests use now (trips-supabase D8). It is the in-memory
 * profile's id, so in tests the signed-in user owns the trips they create (friend-invite A2).
 */
export const LOCAL_OWNER_ID = LOCAL_PROFILE_ID;

/**
 * What the wizard's input becomes. A friend found by code is a member with `userId: null`: only the server turns a code into an
 * account (friend-invite D12). `friendCodes` carries the codes next to the members, by member id (only members that have one).
 */
export type CreatedTrip = { trip: Trip; members: TripMember[]; friendCodes: Record<string, FriendCode>; segments: FlightSegment[] };

/** Where trips live: Supabase in the app (trips-supabase), in memory in tests. */
export interface TripRepository {
  /** Every trip of the organizer, for the side panel (trips-drawer D4). */
  list(): Promise<TripList>;
  /** The chosen trip, else the default trip (A1), with its members and flights; null when there are no trips. */
  current(): Promise<CurrentTrip | null>;
  /** Remembers the chosen trip on this phone (D2); no network. */
  select(tripId: string): Promise<void>;
  /**
   * Saves a new trip; it becomes the chosen trip (A3).
   * A `preset:` cover is stored as is. A `file://` cover (a gallery photo) needs the trip to exist first (the Storage rules check the owner),
   * so the trip is created with `DEFAULT_COVER`, then the photo is sent and the cover changed to `photo:<id>` (trip-covers D5).
   * If sending the photo fails, the trip stays on `DEFAULT_COVER` and `create` still resolves (Q1): the returned trip's cover is
   * `DEFAULT_COVER` although a `file://` cover was asked for, which is how the caller tells the photo did not make it.
   */
  create(input: z.input<typeof CreateTripInputSchema>): Promise<Trip>;
  /**
   * Saves new daily budgets (whole amounts in minor units, the trip's base currency): the organizer's and the friends', as one change, on the device.
   * Members not listed keep their amount.
   */
  setBudget(trip: Pick<Trip, 'id' | 'baseCurrency'>, budget: Pick<TripBudgetForm, 'organizerDailyMinor' | 'members'>): Promise<void>;
  /** Sends budget changes still on the device; says when the next retry is due. */
  syncBudgets(): Promise<SyncResult>;
  /** True while the device holds budget changes the server has not got yet (pending or failed): signing out would lose them. */
  hasUnsentChanges(): Promise<boolean>;
  /**
   * Changes the trip's name and cover on the server; online only (trip-edit-menu D5).
   * A `file://` cover is sent first and stored as `photo:<id>`; a `preset:` cover is stored as is; an unchanged `photo:` cover sends nothing.
   * After the update, the files of a replaced `photo:` cover are removed (best effort: a failed removal does not reject).
   * If sending the photo fails it rejects and changes nothing (trip-covers D5).
   */
  updateDetails(tripId: string, input: z.input<typeof TripDetailsInputSchema>): Promise<void>;
  /**
   * Deletes the trip on the server, then forgets the phone's copies of it (A5); online only (D8). A trip already gone counts as deleted (D13).
   * The trip's photo files in Storage are removed first, so none stay behind a deleted trip; if that fails the trip is not deleted (trip-photos P7).
   */
  delete(tripId: string): Promise<void>;
  /** The trip's photos in display order (D10, D13) with signed URLs (A2); offline: the phone's copy (D8). Rejects offline without a copy. */
  photos(tripId: string): Promise<TripPhotoList>;
  /**
   * Sends one picked photo (D2, D7, D14): prepared, thumbnail + file to Storage, then its row. Online only; the same photoId again adds nothing (A5).
   * `tripId` and `photoId` become part of the Storage paths, which the server accepts only in lowercase: pass lowercase UUIDs (`randomUUID()` gives one);
   * the Supabase repository rejects capitals before any network call.
   */
  addPhoto(tripId: string, photoId: string, picked: PickedPhoto): Promise<void>;
  /** Deletes the photo's row, then its files (R6). Online only. A photo already gone counts as deleted. */
  deletePhoto(photo: TripPhoto): Promise<void>;
  /**
   * Appends flights to an existing trip (ticket-import-gaps #99): each leg goes after the existing legs of its direction
   * (position = current max + 1, or 0 for an empty direction), in the order given. Online only, like `updateDetails`
   * (flights are server-first); the input is validated before any network call. On success the phone's copy of the trip
   * shows the new legs (`current()` returns them); on failure nothing on the phone changes. Duplicates and date
   * warnings are not checked here: the caller classifies the legs first (D4–D6).
   */
  addSegments(input: z.input<typeof AddFlightsInputSchema>): Promise<FlightSegment[]>;
  /**
   * Adds a friend to an existing trip (friends-edit). Online only; the caller makes the id, so a retry adds nothing twice.
   * A friend code links the account like `create`; at most MAX_COMPANIONS friends (TripMemberLimitError).
   */
  addMember(input: z.input<typeof AddTripMemberInputSchema>): Promise<void>;
  /** Changes the name and/or interests of a friend without an account; a friend linked by code is not editable (Z1). */
  updateMember(input: z.input<typeof UpdateTripMemberInputSchema>): Promise<void>;
  /**
   * Removes a friend. Refused while the friend has expenses (MemberHasExpensesError) or unsent ones on this phone
   * (UnsentExpensesError). The caller re-reads the trip afterwards.
   */
  removeMember(input: z.input<typeof RemoveTripMemberInputSchema>): Promise<void>;
}

type Deps = { now: Date; newId: () => string; ownerId: string };

/** One entered leg as stored: airport-local times become ISO timestamps with offset. */
function toSegment(
  segment: SegmentInput,
  direction: 'outbound' | 'return',
  order: number,
  tripId: string,
  newId: () => string,
): FlightSegment {
  return FlightSegmentSchema.parse({
    id: newId(),
    tripId,
    direction,
    order,
    ...(segment.flightNumber ? { flightNumber: segment.flightNumber } : {}),
    fromIata: segment.fromIata,
    toIata: segment.toIata,
    departAt: localToIso(segment.departAt, segment.departTz),
    departTz: segment.departTz,
    arriveAt: localToIso(segment.arriveAt, segment.arriveTz),
    arriveTz: segment.arriveTz,
  });
}

function toSegments(
  segments: SegmentInput[],
  direction: 'outbound' | 'return',
  tripId: string,
  newId: () => string,
): FlightSegment[] {
  return segments.map((segment, order) => toSegment(segment, direction, order, tripId, newId));
}

/**
 * The legs `addSegments` stores: each after the existing legs of its direction (max position + 1, or 0), in input order.
 * `existing` are the trip's stored legs (only their direction and position matter).
 */
export function appendSegments(
  { tripId, segments }: AddFlightsInput,
  existing: Pick<FlightSegment, 'direction' | 'order'>[],
  newId: () => string,
): FlightSegment[] {
  const next = new Map<string, number>();
  for (const { direction, order } of existing) next.set(direction, Math.max(next.get(direction) ?? 0, order + 1));
  return segments.map(({ direction, ...segment }) => {
    const order = next.get(direction) ?? 0;
    next.set(direction, order + 1);
    return toSegment(segment, direction, order, tripId, newId);
  });
}

/** Turns the wizard's input into the entities that get stored. */
export function buildTrip(input: CreateTripInput, { now, newId, ownerId }: Deps): CreatedTrip {
  const tripId = newId();
  const { outbound } = input.flights;
  const destination = outbound[outbound.length - 1].toIata;
  const { currency, organizerDailyMinor, friendDailyMinor } = input.budget;
  const { name, coverImageUri } = input.details;

  const trip = TripSchema.parse({
    id: tripId,
    ownerId,
    name,
    // A gallery photo is sent after the trip exists (trip-covers Q1), so the trip starts on the default cover.
    coverImageUri: coverImageUri.startsWith('file://') ? DEFAULT_COVER : coverImageUri,
    destination,
    ...deriveTripDates(input.flights),
    baseCurrency: currency,
    dailyBudget: { amountMinor: organizerDailyMinor, currency },
    createdAt: now.toISOString(),
    budgetUpdatedAt: now.toISOString(),
  });
  const members = input.friends.friends.map((friend, i) =>
    TripMemberSchema.parse({
      id: newId(),
      tripId,
      userId: null,
      displayName: friend.displayName,
      role: 'viewer',
      interests: friend.interests,
      dailyBudgetMinor: friendDailyMinor[i],
    }),
  );
  const segments = [...toSegments(outbound, 'outbound', tripId, newId), ...toSegments(input.flights.return, 'return', tripId, newId)];

  const friendCodes = Object.fromEntries(
    input.friends.friends.flatMap((friend, i) => (friend.friendCode ? [[members[i].id, friend.friendCode] as const] : [])),
  );

  return { trip, members, friendCodes, segments };
}

const PHOTO_COVER_PREFIX = 'photo:';

/** Fake but valid http(s) urls for a gallery cover (`.invalid` is a reserved top-level domain); a preset has none. */
function fakeCoverUrls(trip: Pick<Trip, 'id' | 'coverImageUri'>): { coverUrls?: CoverUrls } {
  if (!trip.coverImageUri.startsWith(PHOTO_COVER_PREFIX)) return {};
  const { file, thumbnail } = photoPaths({ id: trip.coverImageUri.slice(PHOTO_COVER_PREFIX.length), tripId: trip.id });
  return { coverUrls: { url: `https://photos.invalid/${file}`, thumbnailUrl: `https://photos.invalid/${thumbnail}` } };
}

/** Trips in memory, lost on restart. Tests only (trips-supabase D8). */
export function createInMemoryTripRepository(
  deps: {
    now: () => Date;
    newId: () => string;
    /** Account ids by friend code (uppercase): what `create` links a friend to, like the server does (friend-invite D12). Default: none. */
    friendAccounts?: Readonly<Record<string, string>>;
    /** The organizer's own friend code: `create` refuses it like the server does. Default: none. */
    ownFriendCode?: string;
  } = { now: () => new Date(), newId: randomUUID },
): TripRepository {
  const build = (input: z.input<typeof CreateTripInputSchema>) =>
    buildTrip(CreateTripInputSchema.parse(input), { now: deps.now(), newId: deps.newId, ownerId: LOCAL_OWNER_ID });
  /**
   * Links the members that came with a friend code to the account that has it, with the server's errors (the helper behind
   * `create_trip`): the organizer's own code, the same account twice. An unknown code stays a friend without an account.
   */
  const linkFriends = ({ members, friendCodes }: CreatedTrip): TripMember[] => {
    const linked = new Set<string>();
    return members.map((member) => {
      const code = friendCodes[member.id];
      if (!code) return member;
      const userId = deps.friendAccounts?.[code];
      if (code === deps.ownFriendCode) throw new OwnFriendCodeError('own-friend-code');
      if (!userId) return member;
      if (linked.has(userId)) throw new FriendAlreadyAddedError('friend-already-added');
      linked.add(userId);
      return TripMemberSchema.parse({ ...member, userId });
    });
  };
  /** No files here: a gallery photo just becomes a stored cover with a new id, like after a successful upload. */
  const storedCover = (choice: CoverChoice) => (choice.startsWith('file://') ? `${PHOTO_COVER_PREFIX}${deps.newId()}` : choice);
  const stored: CreatedTrip[] = [];
  const storedPhotos: TripPhoto[] = [];
  let selectedId: string | null = null;
  const summary = ({ trip, members }: CreatedTrip) =>
    TripSummarySchema.parse({ ...trip, ...fakeCoverUrls(trip), travellerCount: members.length + 1 });
  // Same order as the Supabase query: start date, then creation time.
  const list = (): TripList =>
    [...stored]
      .sort((a, b) => a.trip.startDate.localeCompare(b.trip.startDate) || a.trip.createdAt.localeCompare(b.trip.createdAt))
      .map(({ trip, segments, members }) =>
        TripListItemSchema.parse({
          ...trip,
          ...fakeCoverUrls(trip),
          flights: segments.map(({ fromIata, toIata }) => ({ fromIata, toIata })),
          travellerCount: members.length + 1,
        }),
      );
  return {
    async list() {
      return list();
    },
    async current() {
      // A chosen trip that is gone is forgotten, like in the Supabase repository.
      if (!stored.some((entry) => entry.trip.id === selectedId)) selectedId = null;
      const id = selectedId ?? defaultTripId(list(), deviceToday(deps.now()));
      const found = stored.find((entry) => entry.trip.id === id);
      if (!found) return null;
      const overview = { trip: summary(found), members: found.members, segments: found.segments };
      return CurrentTripSchema.parse({ overview, budgetSyncStatus: 'synced', fromCache: false });
    },
    async select(tripId) {
      selectedId = SelectedTripSchema.parse({ tripId }).tripId;
    },
    async create(input) {
      const created = build(input);
      created.members = linkFriends(created);
      const asked = CreateTripInputSchema.parse(input).details.coverImageUri;
      if (asked.startsWith('file://')) created.trip = TripSchema.parse({ ...created.trip, coverImageUri: storedCover(asked) });
      stored.push(created);
      selectedId = created.trip.id;
      return created.trip;
    },
    async setBudget(trip, budget) {
      const change = TripBudgetChangeSchema.parse({
        tripId: trip.id,
        organizerDailyBudget: { amountMinor: budget.organizerDailyMinor, currency: trip.baseCurrency },
        members: budget.members.map(({ memberId, dailyMinor }) => ({ memberId, dailyBudgetMinor: dailyMinor })),
        updatedAt: deps.now().toISOString(),
      });
      const found = stored.find((entry) => entry.trip.id === trip.id);
      if (!found) return;
      const amounts = new Map(change.members.map((member) => [member.memberId, member.dailyBudgetMinor]));
      found.trip = TripSchema.parse({ ...found.trip, dailyBudget: change.organizerDailyBudget, budgetUpdatedAt: change.updatedAt });
      found.members = found.members.map((member) => ({ ...member, dailyBudgetMinor: amounts.get(member.id) ?? member.dailyBudgetMinor }));
    },
    async syncBudgets() {
      return { nextAttemptAt: null };
    },
    // No device copy here: `setBudget` applies at once and `syncBudgets` has nothing to send, so nothing is ever waiting.
    async hasUnsentChanges() {
      return false;
    },
    async updateDetails(tripId, input) {
      const { name, coverImageUri } = TripDetailsInputSchema.parse(input);
      const found = stored.find((entry) => entry.trip.id === tripId);
      if (!found) throw new Error('trip-not-found');
      // Like the Supabase repository: a stored cover can only be kept, never swapped for another one's.
      if (coverImageUri.startsWith(PHOTO_COVER_PREFIX) && coverImageUri !== found.trip.coverImageUri) throw new Error('cover-not-current');
      found.trip = TripSchema.parse({ ...found.trip, name, coverImageUri: storedCover(coverImageUri) });
    },
    async delete(tripId) {
      // An unknown id is already gone: success, like the Supabase repository (trip-edit-menu D13).
      const index = stored.findIndex((entry) => entry.trip.id === tripId);
      if (index >= 0) stored.splice(index, 1);
      // The photos go with the trip (trip-photos P7).
      for (let i = storedPhotos.length - 1; i >= 0; i--) if (storedPhotos[i].tripId === tripId) storedPhotos.splice(i, 1);
    },
    async photos(tripId) {
      // No files here: the urls are fake but valid http(s) ones (`.invalid` is a reserved top-level domain).
      const shown = storedPhotos
        .filter((photo) => photo.tripId === tripId)
        .map((photo) => {
          const { file, thumbnail } = photoPaths(photo);
          return { ...photo, url: `https://photos.invalid/${file}`, thumbnailUrl: `https://photos.invalid/${thumbnail}` };
        });
      return sortTripPhotos(TripPhotoListSchema.parse(shown));
    },
    async addPhoto(tripId, photoId, picked) {
      const { takenAt } = PickedPhotoSchema.parse(picked);
      const photo = TripPhotoSchema.parse({ id: photoId, tripId, ...(takenAt ? { takenAt } : {}), createdAt: deps.now().toISOString() });
      // Like the server: a photo needs a trip, and an id that exists already adds nothing (trip-photos A5).
      if (!stored.some((entry) => entry.trip.id === photo.tripId)) throw new Error('trip-not-found');
      if (!storedPhotos.some((entry) => entry.id === photo.id)) storedPhotos.push(photo);
    },
    async deletePhoto(photo) {
      const { id } = TripPhotoSchema.parse(photo);
      // An unknown photo is already gone: success, like the Supabase repository.
      const index = storedPhotos.findIndex((entry) => entry.id === id);
      if (index >= 0) storedPhotos.splice(index, 1);
    },
    async addSegments(input) {
      const parsed = AddFlightsInputSchema.parse(input);
      const found = stored.find((entry) => entry.trip.id === parsed.tripId);
      if (!found) throw new Error('trip-not-found');
      const added = appendSegments(parsed, found.segments, deps.newId);
      found.segments = sortSegments([...found.segments, ...added]);
      return added;
    },
    async addMember(input) {
      const { id, tripId, friend, dailyBudgetMinor } = AddTripMemberInputSchema.parse(input);
      const found = stored.find((entry) => entry.trip.id === tripId);
      if (!found) throw new Error('trip-not-found');
      if (found.members.some((member) => member.id === id)) return;
      if (found.members.length >= MAX_COMPANIONS) throw new TripMemberLimitError('trip-member-limit');
      const member = TripMemberSchema.parse({ id, tripId, userId: null, displayName: friend.displayName, role: 'viewer', interests: friend.interests, dailyBudgetMinor });
      const friendCodes = friend.friendCode ? { ...found.friendCodes, [id]: friend.friendCode } : found.friendCodes;
      // Linking again from scratch also refuses an account already in the trip, like the server's unique index.
      found.members = linkFriends({ ...found, members: [...found.members, member], friendCodes });
      found.friendCodes = friendCodes;
    },
    async updateMember(input) {
      const { id, tripId, displayName, interests } = UpdateTripMemberInputSchema.parse(input);
      const found = stored.find((entry) => entry.trip.id === tripId);
      const index = found?.members.findIndex((member) => member.id === id && member.userId === null) ?? -1;
      if (!found || index < 0) throw new MemberNotEditableError('member-not-editable');
      const member = found.members[index];
      found.members[index] = { ...member, displayName: displayName ?? member.displayName, interests: interests ?? member.interests };
    },
    async removeMember(input) {
      const { id, tripId } = RemoveTripMemberInputSchema.parse(input);
      const found = stored.find((entry) => entry.trip.id === tripId);
      if (found) found.members = found.members.filter((member) => member.id !== id);
    },
  };
}
