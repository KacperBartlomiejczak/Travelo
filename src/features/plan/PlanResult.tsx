import { RotateCcw } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, ScrollView, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, Keyframe } from 'react-native-reanimated';

import { AIBadge } from '@/components/AIBadge';
import { AISuggestionCard } from '@/components/AISuggestionCard';
import { AvatarGroup } from '@/components/AvatarGroup';
import { TextButton } from '@/components/TextButton';
import { TimelineRow } from '@/components/TimelineRow';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { initialOf } from '@/lib/initial-of';
import type { PlanPersonView } from '@/lib/plan-people-view';
import { mentionsPersonId } from '@/lib/plan-validate';
import { ProBadge } from '@/features/profile/ProBadge';
import { PlanSlotSchema, type PlaceDetails, type PlanPersonRef, type TripPlan } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { PlanDayPicker } from './PlanDayPicker';

type Props = {
  plan: TripPlan;
  places: Record<string, PlaceDetails>;
  cityName: (iata: string) => string;
  resolvePeople: (forPeople: readonly PlanPersonRef[]) => PlanPersonView[];
  onRegenerate: () => void;
  canRegenerate: boolean;
  /** Local `YYYY-MM-DD`; picks the opening day when it is a plan day. Injectable for tests. */
  today?: string;
  isPro?: boolean;
  /** Replan entry (day-replan); the button is not rendered without it. */
  onOpenReplan?: () => void;
  onUpgrade?: () => void;
  /** Offline disables the upgrade path only; PRO still opens the sheet, which has its own offline state. */
  isOffline?: boolean;
};

const { spacing, typography, motion } = tokens;
const { cardEnterDuration, cardStagger, maxStaggeredCards } = motion.planGenerated;
const SLOTS = PlanSlotSchema.options;

const localToday = () => {
  const now = new Date();
  return `${String(now.getFullYear())}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

// The generated plan (PlanAI.dc.html, 4A): AI badge + basis, day pills, day header, then slot sections of AI timeline
// rows. Every item is an AI proposal (DESIGN §12); no times, transit or Add/Adjust yet (Part B). Cards enter with
// tokens.motion.planGenerated (DESIGN §7.3 under reduced motion) and again when the day changes.
export function PlanResult({ plan, places, cityName, resolvePeople, onRegenerate, canRegenerate, today, isPro = false, onOpenReplan, onUpgrade, isOffline = false }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const reduceMotion = useReduceMotion() === true;
  const [picked, setPicked] = useState<number | null>(null);

  const todayDate = today ?? localToday();
  const todayIndex = plan.days.findIndex((d) => d.date === todayDate);
  const index = picked !== null && picked < plan.days.length ? picked : Math.max(0, todayIndex);
  const day = plan.days[index];
  const at = new Date(`${day.date}T00:00:00Z`);
  const weekday = new Intl.DateTimeFormat(i18n.language, { timeZone: 'UTC', weekday: 'short' }).format(at);
  const date = new Intl.DateTimeFormat(i18n.language, { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(at);
  // Stable sort: slot order first, the plan's own order inside a slot.
  const items = [...day.items].sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
  const secondary = { color: theme.textSecondary };

  const entering = (i: number) =>
    reduceMotion
      ? FadeIn.duration(motion.duration.instant)
      : new Keyframe({
          0: { opacity: 0, transform: [{ translateY: spacing[2] }] },
          100: { opacity: 1, transform: [{ translateY: 0 }], easing: Easing.bezier(...motion.easing.easeOut) },
        })
          .duration(cardEnterDuration)
          .delay(Math.min(i, maxStaggeredCards - 1) * cardStagger);

  return (
    // D55: the scroll reaches up into PlanScreen's top padding so the header fade covers it; content padding keeps the first item in place.
    <ScrollView
      testID="plan-result-scroll"
      style={{ marginTop: -spacing[4] }}
      contentContainerStyle={{ gap: spacing[4], paddingTop: spacing[4] }}
    >
      <View style={{ gap: spacing[1] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing[2] }}>
          <AIBadge label={t('plan.result.ai')} />
          <Text style={[typography.scale.caption, secondary, { flexShrink: 1 }]}>{t('plan.result.basis')}</Text>
        </View>
        <Text style={[typography.scale.caption, secondary]}>{t('plan.result.aiHint')}</Text>
        {canRegenerate ? (
          <View style={{ alignSelf: 'flex-start' }}>
            <TextButton variant="ghost" label={t('plan.result.regenerate')} onPress={onRegenerate} />
          </View>
        ) : null}
      </View>
      <PlanDayPicker dates={plan.days.map((d) => d.date)} selected={index} onSelect={setPicked} />
      <View style={{ gap: spacing[0] }}>
        <Text accessibilityRole="header" style={[typography.scale.h3, { color: theme.textPrimary }]}>
          {`${t('plan.result.dayHeader', { n: index + 1, weekday, date })} · ${day.cityPlaceId ? (places[day.cityPlaceId]?.name ?? t('plan.result.cityUnknown')) : cityName(day.cityIata ?? '')}`}
        </Text>
        <Text style={[typography.scale.caption, secondary]}>{t('plan.result.aiCount', { count: items.length })}</Text>
        {onOpenReplan && day.date === todayDate ? (
          Boolean(day.cityIata) ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing[2] }}>
              <TextButton
                variant="ghost"
                icon={RotateCcw}
                label={t('plan.replan.open')}
                accessibilityLabel={isPro ? undefined : t('plan.replan.openPro')}
                onPress={isPro ? onOpenReplan : () => onUpgrade?.()}
                disabled={!isPro && isOffline}
              />
              {isPro ? null : (
                // The button label already says "PRO feature"; keep the badge out of the reading order.
                <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <ProBadge force />
                </View>
              )}
            </View>
          ) : (
            <Text style={[typography.scale.caption, secondary, { marginTop: spacing[1] }]}>{t('plan.replan.unavailableNearbyCity')}</Text>
          )
        ) : null}
      </View>
      {items.length === 0 ? (
        <Text style={[typography.scale.body, secondary]}>{t('plan.result.freeDay')}</Text>
      ) : (
        <View>
          {items.map((item, i) => {
            const place = places[item.placeId];
            const people = resolvePeople(item.forPeople).map((p) => ({ ...p, initial: initialOf(p.name) }));
            const firstOfSlot = i === 0 || items[i - 1].slot !== item.slot;
            return (
              <View key={`${index}-${i}`}>
                {firstOfSlot ? (
                  <Text style={[typography.scale.label, secondary, { paddingTop: i === 0 ? spacing[1] : spacing[3], paddingBottom: spacing[2] }]}>
                    {t(`plan.result.slot.${item.slot}`)}
                  </Text>
                ) : null}
                <Animated.View testID={`plan-result-item-${i}`} entering={entering(i)}>
                  <TimelineRow variant="ai" isLast={i === items.length - 1}>
                    <AISuggestionCard
                      title={place?.name ?? t('plan.result.unavailable')}
                      reason={item.reason && !mentionsPersonId(item.reason) ? item.reason : ''}
                      address={place?.address ?? undefined}
                      onOpenMaps={place ? () => void Linking.openURL(place.googleMapsUri).catch(() => {}) : undefined}
                    />
                    <View style={{ alignSelf: 'flex-end' }}>
                      <AvatarGroup people={people} />
                    </View>
                  </TimelineRow>
                </Animated.View>
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}
