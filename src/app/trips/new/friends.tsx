import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Text, View, type ScrollViewInstance } from 'react-native';
import Animated, { LayoutAnimationConfig } from 'react-native-reanimated';

import { ErrorModal } from '@/components/ErrorModal';
import { useRowMotion } from '@/components/rowMotion';
import { Snackbar } from '@/components/Snackbar';
import { emptyFriend, withFoundFriend, type FriendDraft } from '@/features/trip-create/draft';
import { fieldErrors } from '@/features/trip-create/field-errors';
import { FriendCard } from '@/features/trip-create/FriendCard';
import { FriendCodeSheet } from '@/features/trip-create/FriendCodeSheet';
import { FriendInterestsSheet } from '@/features/trip-create/FriendInterestsSheet';
import { useTripDraft } from '@/features/trip-create/TripDraftContext';
import { useGoToNextStep, WizardScreen } from '@/features/trip-create/WizardScreen';
import { DISPLAY_NAME_MAX_LENGTH, FriendsStepInputSchema, type FoundFriend } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const nameMissing = (friend: FriendDraft) => friend.displayName.trim() === '';
const interestsMissing = (friend: FriendDraft) => friend.friendCode === null && friend.interests.length === 0;

// Step 2 — who flies along and what they like (D7, D11, D32). A friend with an account is linked by the friend code (friend-invite).
// The cards only show and ask; the two sheets (interests, code) belong to the screen and open for the card that was tapped.
export default function FriendsStep() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { draft, setDraft } = useTripDraft();
  const goNext = useGoToNextStep('friends');
  const [submitted, setSubmitted] = useState(false);
  const [missingOpen, setMissingOpen] = useState(false);
  // The sheets keep the friend they were opened for while they slide out.
  const [interestsFor, setInterestsFor] = useState(0);
  const [interestsOpen, setInterestsOpen] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [codeFor, setCodeFor] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const unlinked = useRef<{ index: number; friend: FriendDraft } | null>(null);
  const input = { friends: draft.friends };
  const result = FriendsStepInputSchema.safeParse(input);
  const errors = submitted ? fieldErrors(result) : {};
  const scrollRef = useRef<ScrollViewInstance>(null);
  const cardY = useRef<Record<number, number>>({});
  const rowMotion = useRowMotion();

  const setFriend = (index: number, friend: FriendDraft) =>
    setDraft((current) => ({ ...current, friends: current.friends.map((f, i) => (i === index ? friend : f)) }));

  function scrollToFirstProblem() {
    const failed = Object.keys(fieldErrors(result));
    const index = draft.friends.findIndex((friend, i) => nameMissing(friend) || interestsMissing(friend) || failed.some((key) => key.startsWith(`friends.${i}.`)));
    if (index >= 0) scrollRef.current?.scrollTo({ y: Math.max(0, (cardY.current[index] ?? 0) - tokens.spacing[4]), animated: true });
  }

  function next() {
    setSubmitted(true);
    if (result.success) {
      goNext();
      return;
    }
    // Missing names or interests get the full-screen error, which announces itself; other problems stay on the cards.
    if (draft.friends.some((friend) => nameMissing(friend) || interestsMissing(friend))) {
      setMissingOpen(true);
      return;
    }
    AccessibilityInfo.announceForAccessibility(t('newTrip.fixErrors'));
    scrollToFirstProblem();
  }

  function link(code: string, found: FoundFriend) {
    if (!codeOpen) return; // a second tap on "Add friend" while the sheet is leaving
    setCodeOpen(false);
    setFriend(codeFor, withFoundFriend(emptyFriend(), code, found));
  }

  function unlink(index: number) {
    const friend = draft.friends[index];
    unlinked.current = { index, friend };
    setFriend(index, emptyFriend());
    setNotice(t('newTrip.friends.unlinked', { name: friend.displayName }));
  }

  // Undo puts the friend back only into a card that is still empty and only while nobody else has the code.
  function undoUnlink() {
    const gone = unlinked.current;
    setNotice(null);
    if (!gone) return;
    setDraft((current) => {
      const slot = current.friends[gone.index];
      const empty = slot && nameMissing(slot) && slot.interests.length === 0 && slot.friendCode === null;
      const taken = current.friends.some((f) => f.friendCode !== null && f.friendCode === gone.friend.friendCode);
      if (!empty || taken) return current;
      return { ...current, friends: current.friends.map((f, i) => (i === gone.index ? gone.friend : f)) };
    });
  }

  const sheetFriend = draft.friends[interestsFor] ?? emptyFriend();
  const takenCodes = draft.friends.flatMap((other, i) => (i !== codeFor && other.friendCode ? [other.friendCode] : []));

  const missing = draft.friends.map((friend, i) => ({ friend, i })).filter(({ friend }) => nameMissing(friend) || interestsMissing(friend));
  const lines = missing.map(({ friend, i }) =>
    t(`newTrip.friends.missing.${nameMissing(friend) ? (interestsMissing(friend) ? 'both' : 'name') : 'interests'}`, {
      who: friend.displayName.trim() || t('newTrip.friends.card', { number: i + 1 }),
    }),
  );
  const needsInterests = missing.some(({ friend }) => interestsMissing(friend));

  return (
    <>
      <WizardScreen step="friends" scrollRef={scrollRef} action={{ label: t('newTrip.next'), onPress: next }}>
        <View style={{ gap: tokens.spacing[1] }}>
          <Text accessibilityRole="header" style={[tokens.typography.scale.h2, { color: theme.textPrimary }]}>
            {t('newTrip.friends.heading')}
          </Text>
          <Text style={[tokens.typography.scale.body, { color: theme.textSecondary }]}>{t('newTrip.friends.hint')}</Text>
        </View>
        {/* M6, P13: cards added or removed by the companion count animate; the cards the screen opens with do not. */}
        <LayoutAnimationConfig skipEntering>
          {draft.friends.map((friend, index) => {
            const nameError = errors[`friends.${index}.displayName`];
            const interestsError = errors[`friends.${index}.interests`];
            const codeError = errors[`friends.${index}.friendCode`];
            return (
              // Friends are only added/removed at the end (D10), so the index is a stable key.
              <Animated.View
                key={index}
                testID={`friend-row-${index + 1}`}
                onLayout={(event) => (cardY.current[index] = event.nativeEvent.layout.y)}
                {...rowMotion}
              >
                <FriendCard
                  testID={`friend-${index + 1}`}
                  title={t('newTrip.friends.card', { number: index + 1 })}
                  number={index + 1}
                  friend={friend}
                  nameError={nameError ? t(nameError, { max: DISPLAY_NAME_MAX_LENGTH }) : undefined}
                  interestsError={interestsError ? t(interestsError) : undefined}
                  codeError={codeError ? t(codeError) : undefined}
                  onNameChange={(displayName) => setFriend(index, { ...friend, displayName })}
                  onOpenInterests={() => {
                    setInterestsFor(index);
                    setInterestsOpen(true);
                  }}
                  onOpenCode={() => {
                    setCodeFor(index);
                    setCodeOpen(true);
                  }}
                  linkedAction={{ label: t('newTrip.friends.unlink'), onPress: () => unlink(index) }}
                />
              </Animated.View>
            );
          })}
        </LayoutAnimationConfig>
      </WizardScreen>
      <FriendInterestsSheet
        visible={interestsOpen}
        name={sheetFriend.displayName}
        selected={sheetFriend.interests}
        onChange={(interests) => setFriend(interestsFor, { ...sheetFriend, interests })}
        onDone={() => setInterestsOpen(false)}
        onClose={() => setInterestsOpen(false)}
      />
      <FriendCodeSheet
        visible={codeOpen}
        takenCodes={takenCodes}
        onFound={link}
        onClose={() => setCodeOpen(false)}
      />
      <ErrorModal
        visible={missingOpen}
        title={t('newTrip.friends.missing.title')}
        message={[lines.join('\n'), needsInterests ? t('newTrip.friends.missing.why') : ''].filter(Boolean).join('\n\n')}
        actionLabel={t('newTrip.friends.missing.action')}
        onAction={() => {
          setMissingOpen(false);
          scrollToFirstProblem();
        }}
      />
      <Snackbar
        message={notice}
        onHide={() => setNotice(null)}
        duration={tokens.components.snackbar.undoDuration}
        action={{ label: t('newTrip.friends.undo'), onPress: undoUnlink }}
        bottomOffset={tokens.components.button.primaryHeight + tokens.spacing[4]}
      />
    </>
  );
}
