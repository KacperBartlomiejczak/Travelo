import type { TFunction } from 'i18next';

import type { FriendDraft } from './draft';

export const nameMissing = (friend: FriendDraft) => friend.displayName.trim() === '';
// A friend found by a code has the interests of their account.
export const interestsMissing = (friend: FriendDraft) => friend.friendCode === null && friend.interests.length === 0;

/**
 * The lines of the "something is missing" full-screen error (friends-edit D2), one per friend lacking a name or
 * interests, plus the reason interests are needed. Empty when nothing is missing. `firstNumber` is the number shown for
 * the first friend that has no name yet ("Znajomy 3").
 */
export function missingFriendsMessage(friends: readonly FriendDraft[], t: TFunction, firstNumber = 1): string {
  const missing = friends.map((friend, i) => ({ friend, i })).filter(({ friend }) => nameMissing(friend) || interestsMissing(friend));
  const lines = missing.map(({ friend, i }) =>
    t(`newTrip.friends.missing.${nameMissing(friend) ? (interestsMissing(friend) ? 'both' : 'name') : 'interests'}`, {
      who: friend.displayName.trim() || t('newTrip.friends.card', { number: firstNumber + i }),
    }),
  );
  const why = missing.some(({ friend }) => interestsMissing(friend)) ? t('newTrip.friends.missing.why') : '';
  return [lines.join('\n'), why].filter(Boolean).join('\n\n');
}
