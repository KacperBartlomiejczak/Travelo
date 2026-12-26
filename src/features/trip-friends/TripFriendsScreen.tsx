import { randomUUID } from 'expo-crypto';
import { useIsFocused, useRouter } from 'expo-router';
import { useHeaderHeight, usePreventRemove } from 'expo-router/react-navigation';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorModal } from '@/components/ErrorModal';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { Snackbar } from '@/components/Snackbar';
import { TextButton } from '@/components/TextButton';
import { emptyFriend, withFoundFriend, type FriendDraft } from '@/features/trip-create/draft';
import { FriendCard } from '@/features/trip-create/FriendCard';
import { FriendCodeSheet } from '@/features/trip-create/FriendCodeSheet';
import { FriendInterestsSheet } from '@/features/trip-create/FriendInterestsSheet';
import { missingFriendsMessage } from '@/features/trip-create/missing-friends';
import { useScrollFocusedFieldIntoView } from '@/features/trip-create/WizardScreen';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useMyProfileId } from '@/hooks/useProfile';
import { useAddTripMember, useRemoveTripMember, useUpdateTripMember } from '@/hooks/useTripMembers';
import { useTripPlan } from '@/hooks/useTripPlan';
import { useCurrentTrip } from '@/hooks/useTrips';
import { useIsOffline } from '@/providers/BudgetSync';
import { DISPLAY_NAME_MAX_LENGTH, FriendInputSchema, MAX_COMPANIONS, type InterestTag, type TripMember } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { describeFailure } from './failure';
import { useMemberSaves } from './useMemberSaves';

type Sheet = { key: string; name: string; selected: InterestTag[]; original: readonly InterestTag[] };
const NEW = 'new';
const without = (record: Record<string, string>, key: string) => Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

// The people of an existing trip (friends-edit step 7): every change is saved at once, per person, and a failure opens a
// full-screen error that says what failed and why. Only the organizer of the current trip gets here.
export function TripFriendsScreen({ tripId }: { tripId: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const offline = useIsOffline();
  const keyboardVisible = useKeyboardVisible();
  const current = useCurrentTrip();
  const myId = useMyProfileId();
  const hasPlan = Boolean(useTripPlan(tripId).data);
  const update = useUpdateTripMember();
  const add = useAddTripMember();
  const remove = useRemoveTripMember();

  const overview = current.data?.overview;
  const trip = overview?.trip;
  const members = overview?.members ?? [];
  const allowed = trip !== undefined && trip.id === tripId && myId !== undefined && trip.ownerId === myId;
  const leaving = current.isSuccess && (current.data === null || (trip !== undefined && (trip.id !== tripId || (myId !== undefined && trip.ownerId !== myId))));
  useEffect(() => {
    if (!leaving) return;
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [leaving, router]);

  const [typed, setTyped] = useState<Record<string, string>>({});
  const [nameErrors, setNameErrors] = useState<Record<string, string | undefined>>({});
  const [newCard, setNewCard] = useState<{ id: string; friend: FriendDraft } | null>(null);
  // Once the person is in the list (the add, a retry of it or a lost answer saved them) the card is dropped for good: kept, it
  // would come back with their name when they are removed later. Adjusted while rendering, like `wasBlocked` in useMemberSaves.
  if (newCard && members.some((m) => m.id === newCard.id)) setNewCard(null);
  const [missingOpen, setMissingOpen] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [removeFor, setRemoveFor] = useState<{ id: string; name: string; linked: boolean } | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);
  // One dialog for leaving and for "Anuluj" on a new card with something in it: what "Odrzuć" does is in `confirm`.
  const [pendingDiscard, setPendingDiscard] = useState<{ confirm: () => void } | null>(null);
  const [leaveConfirmed, setLeaveConfirmed] = useState(false);
  const flushing = useRef(false);
  // "Zostań" cancels a leave that still waits for saves; a new back press or a confirm arms it again.
  const leaveCancelled = useRef(false);
  // The name being saved per member: a commit of the same name meanwhile (a late blur) is not saved twice.
  const savingName = useRef(new Map<string, string>());
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrolledTo = useRef<string | null>(null);
  const keyboardScroll = useScrollFocusedFieldIntoView(scrollRef, tokens.spacing[4]);
  const saves = useMemberSaves({
    hasPlan,
    // Every modal of this screen: iOS presents one at a time.
    // Not focused (e.g. the expenses are open on top): a failure waits and shows when the user is back.
    blocked: removeOpen || sheetOpen || codeOpen || pendingDiscard !== null || missingOpen || !focused,
    onDone: (key) => setTyped((all) => without(all, key)), // the card shows the trip's real data again
  });
  const { run, busy } = saves;

  const filledIn = (card: { friend: FriendDraft } | null) =>
    card !== null && (card.friend.displayName.trim() !== '' || card.friend.interests.length > 0 || card.friend.friendCode !== null);
  const dirty = filledIn(newCard);
  // The new card whose discard the user already confirmed for this leave: not asked about twice.
  const discardConfirmed = useRef<string | null>(null);
  // A new object asks for one pass of the leave check; the effect runs it after the render, so it sees fresh state.
  const [leaveCheck, setLeaveCheck] = useState<{ repeat: () => void } | null>(null);
  const handledCheck = useRef(leaveCheck);
  // One pass of leaving: saves the names typed but not left; if any save ran, waits for them and asks for another pass (more may
  // have changed meanwhile), so nothing is read from a stale render. A new card with something in it asks first; a failed save
  // keeps the user here. An invalid name (blank or too long) only shows its error: it does not keep the user here, is not saved.
  async function leavePass(repeat: () => void) {
    if (flushing.current || leaveCancelled.current) return;
    flushing.current = true;
    try {
      const started = members.filter((member) => typed[member.id] !== undefined && !busy.includes(member.id) && commitName(member, typed[member.id])).length;
      if (started > 0 || busy.length > 0) {
        if (!(await saves.allSaved()) || leaveCancelled.current) return;
        setLeaveCheck({ repeat }); // the guard is released below, before the render that runs this pass again
        return;
      }
      if (saves.hasFailure) return; // a save failed meanwhile: its error is shown, the user stays until it is closed
      if (filledIn(newCard) && newCard && discardConfirmed.current !== newCard.id) {
        const { id } = newCard;
        setPendingDiscard(
          (cur) =>
            cur ?? {
              confirm: () => {
                discardConfirmed.current = id;
                leaveCancelled.current = false;
                setLeaveCheck({ repeat });
              },
            },
        );
        return;
      }
      setLeaveConfirmed(true);
      repeat();
    } finally {
      flushing.current = false;
    }
  }
  usePreventRemove(
    (dirty || busy.length > 0 || Object.keys(typed).length > 0) && !leaveConfirmed,
    ({ repeat }) => {
      leaveCancelled.current = false;
      if (!dirty) return setLeaveCheck({ repeat });
      setPendingDiscard(
        (cur) =>
          cur ?? {
            confirm: () => {
              discardConfirmed.current = newCard?.id ?? null;
              leaveCancelled.current = false;
              setLeaveCheck({ repeat });
            },
          },
      );
    },
  );

  /** True when a save was started. */
  function commitName(member: TripMember, raw: string): boolean {
    const name = raw.trim();
    const parsed = FriendInputSchema.shape.displayName.safeParse(name);
    if (!parsed.success) {
      setNameErrors((errors) => ({ ...errors, [member.id]: parsed.error.issues[0].message }));
      return false;
    }
    if (savingName.current.get(member.id) === name) return false;
    if (name === member.displayName) {
      setTyped((all) => without(all, member.id));
      return false;
    }
    setTyped((all) => ({ ...all, [member.id]: name }));
    savingName.current.set(member.id, name);
    const job = async () => {
      savingName.current.set(member.id, name); // a retry is a save again
      try {
        await update.mutateAsync({ id: member.id, tripId, displayName: name });
      } finally {
        if (savingName.current.get(member.id) === name) savingName.current.delete(member.id);
      }
    };
    void run(member.id, 'change', member.displayName, job, 'name');
    return true;
  }

  useEffect(() => {
    if (leaveCheck === null || handledCheck.current === leaveCheck) return;
    handledCheck.current = leaveCheck;
    void leavePass(leaveCheck.repeat);
  });

  function openInterests(key: string, name: string, interests: readonly InterestTag[]) {
    setSheet({ key, name, selected: [...interests], original: interests });
    setSheetOpen(true);
  }

  // "Gotowe", X and swipe all keep a changed, non-empty choice; closed empty, what was there stays.
  function closeSheet() {
    if (!sheetOpen) return; // a second tap while the sheet slides out
    setSheetOpen(false);
    if (!sheet || sheet.selected.length === 0 || sameSet(sheet.selected, sheet.original)) return;
    if (sheet.key === NEW) {
      setNewCard((card) => card && { ...card, friend: { ...card.friend, interests: sheet.selected } });
      return;
    }
    const member = members.find((m) => m.id === sheet.key);
    if (member && member.userId === null) {
      void run(member.id, 'change', member.displayName, () => update.mutateAsync({ id: member.id, tripId, interests: sheet.selected }), 'interests');
    }
  }

  async function submitNew() {
    if (!newCard) {
      setNewCard({ id: randomUUID(), friend: emptyFriend() });
      return;
    }
    if (!trip) return;
    if (missingFriendsMessage([newCard.friend], t, members.length + 1)) return setMissingOpen(true);
    const parsed = FriendInputSchema.safeParse({ ...newCard.friend, displayName: newCard.friend.displayName.trim() });
    if (!parsed.success) return setNameErrors((errors) => ({ ...errors, [NEW]: parsed.error.issues[0].message }));
    const { id } = newCard;
    const saved = await run(NEW, 'add', parsed.data.displayName, () =>
      add.mutateAsync({ id, tripId, friend: parsed.data, dailyBudgetMinor: trip.dailyBudget.amountMinor }),
      'add',
    );
    if (saved) setNewCard(null);
  }

  const { failing } = saves;
  const failure = failing && describeFailure(failing.kind, failing.error, failing.name, t);
  const padding = { paddingHorizontal: tokens.layout.screenGutter, width: '100%', maxWidth: tokens.layout.maxContentWidth, alignSelf: 'center' } as const;
  const nameError = (key: string) => {
    const message = nameErrors[key];
    return message ? t(message, { max: DISPLAY_NAME_MAX_LENGTH }) : undefined;
  };
  const clearNameError = (key: string) => setNameErrors((errors) => ({ ...errors, [key]: undefined }));

  if (current.isPending || current.data === null || (overview !== undefined && !allowed)) {
    return (
      <View testID="trip-friends-skeleton" accessibilityLabel={t('app.loading')} style={[{ flex: 1, gap: tokens.spacing[4], paddingTop: tokens.spacing[4], backgroundColor: theme.background }, padding]}>
        {[0, 1].map((i) => (
          <SkeletonBlock key={i} width="100%" height={tokens.spacing[16] + tokens.spacing[8]} radius={tokens.components.card.radius} />
        ))}
      </View>
    );
  }
  if (!overview) {
    return (
      <View style={[{ flex: 1, gap: tokens.spacing[3], paddingTop: tokens.spacing[4], backgroundColor: theme.background }, padding]}>
        <Text accessibilityRole="alert" style={[tokens.typography.scale.body, { color: theme.textPrimary }]}>
          {t('tripFriends.loadError')}
        </Text>
        <TextButton variant="secondary" label={t('tripFriends.retry')} onPress={() => void current.refetch()} />
      </View>
    );
  }

  const atLimit = members.length >= MAX_COMPANIONS && newCard === null;
  return (
    <>
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={{ flex: 1, backgroundColor: theme.background }}>
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          {...keyboardScroll}
          contentContainerStyle={[padding, { paddingTop: tokens.spacing[2], paddingBottom: tokens.spacing[4], gap: tokens.spacing[4] }]}
        >
          {offline && <OfflineBanner text={t('tripFriends.offline')} />}
          {members.length === 0 && !newCard && (
            <Text style={[tokens.typography.scale.body, { color: theme.textSecondary }]}>{t('tripFriends.empty')}</Text>
          )}
          {members.map((member, index) => (
            <FriendCard
              key={member.id}
              testID={`trip-friend-${member.id}`}
              title={t('newTrip.friends.card', { number: index + 1 })}
              number={index + 1}
              // A friend with an account shows as linked (the card reads `friendCode` for that); the account id stands in for it.
              friend={{ displayName: typed[member.id] ?? member.displayName, interests: member.interests, friendCode: member.userId }}
              nameError={nameError(member.id)}
              onNameChange={(name) => {
                clearNameError(member.id);
                setTyped((all) => ({ ...all, [member.id]: name }));
              }}
              onNameCommit={(name) => commitName(member, name)}
              onOpenInterests={() => openInterests(member.id, member.displayName, member.interests)}
              busy={saves.saving[member.id] ?? false}
              disabled={offline}
              bottomAction={{
                label: t('tripFriends.remove'),
                accessibilityLabel: t('tripFriends.removeLabel', { name: member.displayName }),
                destructive: true,
                onPress: () => {
                  setRemoveFor({ id: member.id, name: member.displayName, linked: member.userId !== null });
                  setRemoveOpen(true);
                },
              }}
            />
          ))}
          {newCard && (
            <View
              onLayout={(event) => {
                if (scrolledTo.current === newCard.id) return;
                scrolledTo.current = newCard.id;
                scrollRef.current?.scrollTo({ y: Math.max(0, event.nativeEvent.layout.y - tokens.spacing[4]), animated: true });
              }}
            >
              <FriendCard
                testID="trip-friend-new"
                title={t('newTrip.friends.card', { number: members.length + 1 })}
                number={members.length + 1}
                friend={newCard.friend}
                nameError={nameError(NEW)}
                onNameChange={(displayName) => {
                  clearNameError(NEW);
                  setNewCard({ ...newCard, friend: { ...newCard.friend, displayName } });
                }}
                onOpenInterests={() => openInterests(NEW, newCard.friend.displayName, newCard.friend.interests)}
                onOpenCode={() => setCodeOpen(true)}
                linkedAction={{ label: t('newTrip.friends.unlink'), onPress: () => setNewCard({ ...newCard, friend: emptyFriend() }) }}
                busy={saves.saving[NEW] ?? false}
                disabled={offline}
                bottomAction={{ label: t('tripFriends.cancelNew'), destructive: false, onPress: () => (dirty ? setPendingDiscard({ confirm: () => setNewCard(null) }) : setNewCard(null)) }}
              />
            </View>
          )}
        </ScrollView>
        <View style={[padding, { paddingTop: tokens.spacing[3], paddingBottom: (keyboardVisible ? 0 : insets.bottom) + tokens.spacing[4] }]}>
          {atLimit ? (
            <Text style={[tokens.typography.scale.body, { color: theme.textSecondary }]}>{t('tripFriends.limit')}</Text>
          ) : (
            <PrimaryButton
              label={t(newCard ? 'tripFriends.submit' : 'tripFriends.add')}
              disabled={offline}
              loading={busy.includes(NEW)}
              onPress={() => void submitNew()}
            />
          )}
        </View>
      </KeyboardAvoidingView>
      <FriendInterestsSheet
        visible={sheetOpen}
        name={sheet?.name ?? ''}
        selected={sheet?.selected ?? []}
        onChange={(selected) => setSheet((s) => s && { ...s, selected })}
        onDone={closeSheet}
        onClose={closeSheet}
      />
      <FriendCodeSheet
        visible={codeOpen}
        takenCodes={[]}
        onFound={(code, found) => {
          if (!codeOpen) return; // a second tap while the sheet is leaving
          setCodeOpen(false);
          setNewCard((card) => card && { ...card, friend: withFoundFriend(emptyFriend(), code, found) });
        }}
        onClose={() => setCodeOpen(false)}
      />
      <ConfirmDialog
        visible={removeOpen}
        destructive
        title={t('tripFriends.confirm.title', { name: removeFor?.name })}
        message={t(removeFor?.linked ? 'tripFriends.confirm.messageLinked' : 'tripFriends.confirm.message', { name: removeFor?.name })}
        confirmLabel={t('tripFriends.confirm.confirm')}
        cancelLabel={t('tripFriends.confirm.cancel')}
        onCancel={() => setRemoveOpen(false)}
        onConfirm={() => {
          setRemoveOpen(false);
          if (removeFor) {
            const { id, name } = removeFor;
            void run(id, 'remove', name, () => remove.mutateAsync({ id, tripId }), 'remove');
          }
        }}
      />
      <ConfirmDialog
        visible={pendingDiscard !== null}
        destructive
        title={t('tripFriends.leave.title')}
        message={t('tripFriends.leave.message')}
        confirmLabel={t('tripFriends.leave.confirm')}
        cancelLabel={t('tripFriends.leave.cancel')}
        onCancel={() => {
          leaveCancelled.current = true;
          setPendingDiscard(null);
        }}
        onConfirm={() => {
          const discard = pendingDiscard;
          setPendingDiscard(null);
          discard?.confirm();
        }}
      />
      <ErrorModal
        testID="trip-friends-error"
        visible={saves.failureVisible && failure !== null}
        title={failure?.title ?? ''}
        message={failure?.message ?? ''}
        actionLabel={failure?.retry ? t('tripFriends.retry') : failure?.expenses ? t('tripFriends.error.showExpenses') : t('tripFriends.error.ok')}
        onAction={() => {
          saves.closeFailure();
          if (failure?.retry) failing?.retry();
          else if (failure?.expenses) router.navigate('/expenses');
        }}
        onClose={failure?.retry || failure?.expenses ? saves.closeFailure : undefined}
        closeLabel={t('tripFriends.error.close')}
      />
      <ErrorModal
        visible={missingOpen}
        title={t('newTrip.friends.missing.title')}
        message={newCard ? missingFriendsMessage([newCard.friend], t, members.length + 1) : ''}
        actionLabel={t('newTrip.friends.missing.action')}
        onAction={() => setMissingOpen(false)}
      />
      <Snackbar message={saves.notice} onHide={saves.clearNotice} bottomOffset={tokens.components.button.primaryHeight + tokens.spacing[4]} />
    </>
  );
}
