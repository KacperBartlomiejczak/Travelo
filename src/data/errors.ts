/** Supabase could not be reached (no connection or no answer in time); a copy on the device may be shown instead. */
export class ServerUnreachableError extends Error {}

/** `create_trip` refused a friend code that is the organizer's own (SQLSTATE `FI001`, friend-invite D12). */
export class OwnFriendCodeError extends Error {}

/** `create_trip` refused the same friend twice in one trip (unique violation `trip_members_trip_user_key`, friend-invite D12). */
export class FriendAlreadyAddedError extends Error {}

/** `find_profile_by_friend_code` or `create_trip` refused: the daily limit of 30 friend code lookups is used up (SQLSTATE `FI003`, security-hardening). */
export class FriendCodeLimitError extends Error {}

/** `add_trip_member` refused a 20th friend (SQLSTATE `FI004`, friends-edit). */
export class TripMemberLimitError extends Error {}

/** `remove_trip_member` refused: the member still has expenses (`FI005`, or the foreign key `23503`); `count` when the server said it. */
export class MemberHasExpensesError extends Error {
  constructor(
    message: string,
    public readonly count: number | null,
  ) {
    super(message);
  }
}

/** A member's expenses are still waiting on this phone, so removing the member could orphan them (friends-edit). */
export class UnsentExpensesError extends Error {}

/** No row changed: a friend linked by code (or gone) cannot be edited (friends-edit Z1). */
export class MemberNotEditableError extends Error {}
