import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Text, View, type ScrollViewInstance } from 'react-native';
import Animated, { LayoutAnimationConfig } from 'react-native-reanimated';

import { useRowMotion } from '@/components/rowMotion';
import { hasUnresolvedCode } from '@/features/trip-create/draft';
import { fieldErrors } from '@/features/trip-create/field-errors';
import { FriendCard } from '@/features/trip-create/FriendCard';
import { useTripDraft } from '@/features/trip-create/TripDraftContext';
import { useGoToNextStep, WizardScreen } from '@/features/trip-create/WizardScreen';
import { DISPLAY_NAME_MAX_LENGTH, FriendsStepInputSchema } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

// Step 2 — who flies along and what they enjoy (D7, D11, D32). A friend with an account is linked by the friend code (friend-invite).
export default function FriendsStep() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { draft, setDraft } = useTripDraft();
  const goNext = useGoToNextStep('friends');
  const [submitted, setSubmitted] = useState(false);
  const input = { friends: draft.friends };
  const errors = submitted ? fieldErrors(FriendsStepInputSchema.safeParse(input)) : {};
  const scrollRef = useRef<ScrollViewInstance>(null);
  const cardY = useRef<Record<number, number>>({});
  const rowMotion = useRowMotion();

  function next() {
    setSubmitted(true);
    const result = FriendsStepInputSchema.safeParse(input);
    // A code that is not found (unknown, own, duplicate, short, failed or still being checked) blocks "Dalej" (D13).
    const waitingForCode = draft.friends.map(hasUnresolvedCode);
    if (result.success && !waitingForCode.includes(true)) {
      goNext();
      return;
    }
    // Same as the flights step (D29): announce and scroll to the first friend with an error.
    AccessibilityInfo.announceForAccessibility(t('newTrip.fixErrors'));
    const failed = Object.keys(fieldErrors(result));
    const index = draft.friends.findIndex((_, i) => waitingForCode[i] || failed.some((key) => key.startsWith(`friends.${i}.`)));
    if (index >= 0) scrollRef.current?.scrollTo({ y: Math.max(0, (cardY.current[index] ?? 0) - tokens.spacing[4]), animated: true });
  }

  return (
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
          const codeError = errors[`friends.${index}.friendCode`];
          const takenCodes = draft.friends.flatMap((other, i) => (i !== index && other.friendCode ? [other.friendCode] : []));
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
                friend={friend}
                nameError={nameError ? t(nameError, { max: DISPLAY_NAME_MAX_LENGTH }) : undefined}
                codeError={codeError ? t(codeError) : undefined}
                takenCodes={takenCodes}
                submitted={submitted}
                onChange={(changed) =>
                  setDraft((current) => ({ ...current, friends: current.friends.map((f, i) => (i === index ? changed : f)) }))
                }
              />
            </Animated.View>
          );
        })}
      </LayoutAnimationConfig>
    </WizardScreen>
  );
}
