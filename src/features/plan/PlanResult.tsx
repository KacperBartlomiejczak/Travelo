import { RotateCcw } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, ScrollView, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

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
import { PlanSlotSchema, type PlaceDetails, type PlanPersonRef, type StoredLayover, type TripPlan } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { PlanDayPicker } from './PlanDayPicker';
import { layoverLocal, PlanLayoverBlock } from './PlanLayoverBlock';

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
const [x1, y1, x2, y2] = motion.easing.easeOutStrong;
const SLOTS = PlanSlotSchema.options;

const localToday = () => {
  const now = new Date();
  return `${String(now.getFullYear())}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

// Outbound layovers come before the day's own plan, return ones after it. By position: the first plan day takes outbound,
// the last takes return; a one-day plan is told apart by the window's airport-local date against the day.
function layoverGoesBefore(layover: StoredLayover, dayIndex: number, dayCount: number, date: string): boolean {
  if (dayCount > 1) return dayIndex < dayCount - 1;
  return layoverLocal(layover.start, layover.airportIata).slice(0, 10) <= date;
}

type ItemProps = {
  index: number;
  animateInitial: boolean;
  reduceMotion: boolean;
  children: ReactNode;
};

function PlanResultItem({ index, animateInitial, reduceMotion, children }: ItemProps) {
  const shouldAnimate = animateInitial && !reduceMotion;
  const progress = useSharedValue(shouldAnimate ? 0 : 1);
  const played = useRef(!shouldAnimate);

  useEffect(() => {
    if (reduceMotion || !animateInitial) {
      cancelAnimation(progress);
      progress.set(1);
      played.current = true;
      return;
    }
    if (played.current) return;
    played.current = true;
    progress.set(0);
    const timing = withTiming(1, {
      duration: cardEnterDuration,
      easing: Easing.bezier(x1, y1, x2, y2),
    });
    const delayMs = Math.min(index, maxStaggeredCards - 1) * cardStagger;
    progress.set(delayMs > 0 ? withDelay(delayMs, timing) : timing);
    return () => cancelAnimation(progress);
  }, [animateInitial, reduceMotion, progress, index]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * spacing[2] }],
  }));

  return (
    <Animated.View testID={`plan-result-item-${index}`} style={animatedStyle}>
      {children}
    </Animated.View>
  );
}

// The generated plan (PlanAI.dc.html, 4A): AI badge + basis, day pills, day header, then slot sections of AI timeline
// rows. Every item is an AI proposal (DESIGN §12); no times, transit or Add/Adjust yet (Part B). Cards stagger in once
// on initial reveal with easeOutStrong; switching days runs a fast 160 ms opacity crossfade instead of re-staggering.
export function PlanResult({ plan, places, cityName, resolvePeople, onRegenerate, canRegenerate, today, isPro = false, onOpenReplan, onUpgrade, isOffline = false }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const reduceMotion = useReduceMotion() !== false;
  const [picked, setPicked] = useState<number | null>(null);
  const [hasSwitchedDay, setHasSwitchedDay] = useState(false);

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
  const layovers = day.layovers ?? [];
  const layoverCount = layovers.reduce((sum, l) => sum + l.items.length, 0);
  const before = layovers.filter((l) => layoverGoesBefore(l, index, plan.days.length, day.date));
  const after = layovers.filter((l) => !before.includes(l));
  const layoverBlock = (l: StoredLayover, i: number) => (
    <PlanLayoverBlock key={`layover-${i}`} layover={l} places={places} cityName={cityName} resolvePeople={resolvePeople} />
  );

  const dayOpacity = useSharedValue(1);
  const prevIndex = useRef(index);
  useEffect(() => {
    if (prevIndex.current === index) return;
    prevIndex.current = index;
    if (reduceMotion) {
      cancelAnimation(dayOpacity);
      dayOpacity.set(1);
      return;
    }
    dayOpacity.set(0);
    dayOpacity.set(
      withTiming(1, {
        duration: motion.duration.fast,
        easing: Easing.bezier(x1, y1, x2, y2),
      }),
    );
    return () => cancelAnimation(dayOpacity);
  }, [index, reduceMotion, dayOpacity]);
  const dayListStyle = useAnimatedStyle(() => ({ opacity: dayOpacity.value }));

  const handleSelectDay = (next: number) => {
    if (next !== index) setHasSwitchedDay(true);
    setPicked(next);
  };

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
      <PlanDayPicker dates={plan.days.map((d) => d.date)} selected={index} onSelect={handleSelectDay} />
      <View style={{ gap: spacing[0] }}>
        <Text accessibilityRole="header" style={[typography.scale.h3, { color: theme.textPrimary }]}>
          {`${t('plan.result.dayHeader', { n: index + 1, weekday, date })} · ${day.cityPlaceId ? (places[day.cityPlaceId]?.name ?? t('plan.result.cityUnknown')) : cityName(day.cityIata ?? '')}`}
        </Text>
        <Text style={[typography.scale.caption, secondary]}>{t('plan.result.aiCount', { count: items.length + layoverCount })}</Text>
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
      <Animated.View testID="plan-result-day-list" style={dayListStyle}>
        {before.map(layoverBlock)}
        {items.length === 0 ? (
          <Text style={[typography.scale.body, secondary]}>{t('plan.result.freeDay')}</Text>
        ) : (
          <View>
            {items.map((item, i) => {
              const place = places[item.placeId];
              const website = place?.websiteUri;
              const people = resolvePeople(item.forPeople).map((p) => ({ ...p, initial: initialOf(p.name) }));
              const firstOfSlot = i === 0 || items[i - 1].slot !== item.slot;
              return (
                <View key={`${index}-${i}`}>
                  {firstOfSlot ? (
                    <Text style={[typography.scale.label, secondary, { paddingTop: i === 0 ? spacing[1] : spacing[3], paddingBottom: spacing[2] }]}>
                      {t(`plan.result.slot.${item.slot}`)}
                    </Text>
                  ) : null}
                  <PlanResultItem index={i} animateInitial={!hasSwitchedDay} reduceMotion={reduceMotion}>
                    <TimelineRow variant="ai" isLast={i === items.length - 1}>
                      <AISuggestionCard
                        title={place?.name ?? t('plan.result.unavailable')}
                        reason={item.reason && !mentionsPersonId(item.reason) ? item.reason : ''}
                        address={place?.address ?? undefined}
                        onOpenMaps={place ? () => void Linking.openURL(place.googleMapsUri).catch(() => {}) : undefined}
                        onOpenWebsite={website ? () => void Linking.openURL(website).catch(() => {}) : undefined}
                      />
                      <View style={{ alignSelf: 'flex-end' }}>
                        <AvatarGroup people={people} />
                      </View>
                    </TimelineRow>
                  </PlanResultItem>
                </View>
              );
            })}
          </View>
        )}
        {after.map(layoverBlock)}
      </Animated.View>
    </ScrollView>
  );
}
