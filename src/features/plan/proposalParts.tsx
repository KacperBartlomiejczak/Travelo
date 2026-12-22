import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeIn, FadeOut, Keyframe, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { AISuggestionCard } from '@/components/AISuggestionCard';
import { TimelineRow } from '@/components/TimelineRow';
import { initialOf } from '@/lib/initial-of';
import type { PlanPersonView } from '@/lib/plan-people-view';
import { mentionsPersonId } from '@/lib/plan-validate';
import type { PlaceDetails, PlanPersonRef, StoredPlanItem } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { matchLines } from './matchLines';
import { PickedFor } from './PickedFor';

const { spacing, typography, motion } = tokens;
const rise = { 0: { opacity: 0, transform: [{ translateY: spacing[2] }] }, 100: { opacity: 1, transform: [{ translateY: 0 }], easing: Easing.bezier(...motion.easing.easeOut) } };

// Motion shared by the AI proposal sheets (day replan, adjust).
export function useSheetMotion(loading: boolean, reduceMotion: boolean) {
  // aiPulse on the form while the AI works (DESIGN §7); none under reduced motion.
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (!loading || reduceMotion) return;
    pulse.value = withRepeat(withTiming(motion.aiPulseMinOpacity, { duration: motion.duration.aiPulse / 2 }), -1, true);
    return () => {
      cancelAnimation(pulse);
      pulse.value = 1;
    };
  }, [loading, reduceMotion, pulse]);
  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));

  const enter = (duration: number, delay?: number) =>
    reduceMotion ? FadeIn.duration(Math.min(duration, motion.reducedMaxDuration)) : delay ? new Keyframe(rise).duration(duration).delay(delay) : new Keyframe(rise).duration(duration);
  const exit = FadeOut.duration(reduceMotion ? Math.min(motion.duration.fast, motion.reducedMaxDuration) : motion.duration.fast);
  return { pulseStyle, enter, exit };
}

type CardsProps = {
  items: StoredPlanItem[];
  places: PlaceDetails[];
  resolvePeople: (forPeople: readonly PlanPersonRef[]) => PlanPersonView[];
  onOpenUrl: (url: string) => void;
  enter: ReturnType<typeof useSheetMotion>['enter'];
  reduceMotion: boolean;
  testIDPrefix: string;
};

/** The proposed places as AI cards, with a heading per part of the day. */
export function ProposalCards({ items, places, resolvePeople, onOpenUrl, enter, reduceMotion, testIDPrefix }: CardsProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  // shortcut: one token stagger (45 ms) instead of the plan's non-uniform 30–60 ms; no such token or useStaggerEntrance exists yet.
  const stagger = (i: number) => Math.min(i, motion.planGenerated.maxStaggeredCards - 1) * motion.planGenerated.cardStagger;

  return (
    <View>
      {items.map((item, i) => {
        const place = places.find((p) => p.placeId === item.placeId);
        const people = resolvePeople(item.forPeople).map((p) => ({ ...p, initial: initialOf(p.name) }));
        const firstOfSlot = i === 0 || items[i - 1].slot !== item.slot;
        return (
          <View key={`${item.placeId}-${i}`}>
            {firstOfSlot ? (
              <Text style={[typography.scale.label, { color: theme.textSecondary, paddingTop: i === 0 ? spacing[1] : spacing[3], paddingBottom: spacing[2] }]}>
                {t(`plan.result.slot.${item.slot}`)}
              </Text>
            ) : null}
            <Animated.View testID={`${testIDPrefix}-${i}`} entering={enter(motion.duration.standard, reduceMotion ? undefined : stagger(i))}>
              <TimelineRow variant="ai" isLast={i === items.length - 1}>
                <AISuggestionCard
                  title={place?.name ?? t('plan.result.unavailable')}
                  reason={item.reason && !mentionsPersonId(item.reason) ? item.reason : ''}
                  address={place?.address ?? undefined}
                  matches={matchLines(t, item.match)}
                  onOpenMaps={place ? () => onOpenUrl(place.googleMapsUri) : undefined}
                />
                <PickedFor people={people} />
              </TimelineRow>
            </Animated.View>
          </View>
        );
      })}
    </View>
  );
}

type PreviewProps = {
  testIDPrefix: string;
  /** "Too much at once": places only go away or stay, so there is nothing new to show. */
  thinning: boolean;
  removed: string[];
  kept: string[];
  nameOf: (placeId: string) => string;
  /** The proposed places; not rendered when thinning. */
  children: ReactNode;
};

/** Old against new for one plan change: what goes, what stays, what comes instead. */
export function ChangePreview({ testIDPrefix, thinning, removed, kept, nameOf, children }: PreviewProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const label = [typography.scale.label, { color: theme.textPrimary }];
  const names = (testID: string, heading: string, ids: string[], live = false) => (
    <View testID={testID} style={{ gap: spacing[1] }}>
      <Text accessibilityRole="header" accessibilityLiveRegion={live ? 'polite' : undefined} style={label}>
        {heading}
      </Text>
      {ids.map((id) => (
        <Text key={id} style={[typography.scale.body, { color: theme.textPrimary }]}>
          {nameOf(id)}
        </Text>
      ))}
    </View>
  );
  return (
    <View testID={`${testIDPrefix}-changes`} style={{ gap: spacing[4] }}>
      {names(`${testIDPrefix}-removed`, thinning ? t('plan.adjust.removed', { count: removed.length }) : t('plan.adjust.instead'), removed, thinning)}
      {thinning && kept.length > 0 ? names(`${testIDPrefix}-staying`, t('plan.adjust.staying', { count: kept.length }), kept) : null}
      {thinning ? null : (
        <View style={{ gap: spacing[2] }}>
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={label}>
            {t('plan.adjust.newSuggestion')}
          </Text>
          {children}
        </View>
      )}
    </View>
  );
}
