import type { TFunction } from 'i18next';

import {
  FriendAlreadyAddedError,
  FriendCodeLimitError,
  MemberHasExpensesError,
  MemberNotEditableError,
  OwnFriendCodeError,
  ServerUnreachableError,
  TripMemberLimitError,
  UnsentExpensesError,
} from '@/data/errors';

export type FailureKind = 'change' | 'add' | 'remove';
export type Failure = { title: string; message: string; /** a retry can help */ retry: boolean; /** offers "Pokaż wydatki" */ expenses: boolean };

// Error class -> the sentence that says why, and whether trying again can help (friends-edit D2). Anything else is a plain sentence.
const BY_CLASS: [abstract new (...args: never[]) => Error, key: string, retry: boolean][] = [
  [ServerUnreachableError, 'tripFriends.error.unreachable', true],
  [OwnFriendCodeError, 'tripFriends.error.ownCode', false],
  [FriendAlreadyAddedError, 'tripFriends.error.alreadyAdded', false],
  [FriendCodeLimitError, 'tripFriends.error.codeLimit', false],
  [TripMemberLimitError, 'tripFriends.limit', false],
  [UnsentExpensesError, 'tripFriends.error.unsent', false],
  [MemberNotEditableError, 'tripFriends.error.notEditable', false],
];

/** What the full-screen error says for a failed `kind` of change of `name`. */
export function describeFailure(kind: FailureKind, error: unknown, name: string, t: TFunction): Failure {
  const title = t(`tripFriends.error.${kind}`);
  if (error instanceof MemberHasExpensesError) {
    const message = error.count === null ? t('tripFriends.error.expensesNoCount', { name }) : t('tripFriends.error.expenses', { name, count: error.count });
    return { title, message, retry: false, expenses: true };
  }
  const known = BY_CLASS.find(([type]) => error instanceof type);
  return { title, message: t(known?.[1] ?? 'tripFriends.error.unknown', { name }), retry: known?.[2] ?? true, expenses: false };
}
