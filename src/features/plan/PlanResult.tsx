import { RotateCcw } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { AIBadge } from '@/components/AIBadge';
import { AISuggestionCard } from '@/components/AISuggestionCard';
import { Snackbar } from '@/components/Snackbar';
import { TextButton } from '@/components/TextButton';
import { TimelineRow } from '@/components/TimelineRow';
import { useOpenUrl } from '@/hooks/useOpenUrl';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { initialOf } from '@/lib/initial-of';
import { placeMapsUrl } from '@/lib/maps-url';
import type { PlanPersonView } from '@/lib/plan-people-view';
import { mentionsPersonId } from '@/lib/plan-validate';
import { ProBadge } from '@/features/profile/ProBadge';
import { PlanSlotSchema, type PlaceDetails, type PlaceLocation, type PlanChangeTarget, type PlanPersonRef, type StoredLayover, type TripPlan } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AddedStopCard } from './AddedStopCard';
import { AdjustEntry, AdjustStatusLine, targetKey, type AdjustStatus } from './AdjustEntry';
import { matchLines } from './matchLines';
import { PickedFor } from './PickedFor';
import { PlanDayPicker } from './PlanDayPicker';
import { PlanResultItem } from './PlanResultItem';
import { PlanLayoverBlock } from './PlanLayoverBlock';

type Props = {
  plan: TripPlan;
  places: Record<string, PlaceDetails>;
  /** Stored coordinates by placeId, for a Maps link when the details are missing. */
  locations?: Record<string, PlaceLocation>;
  /** Names are missing because of being offline: cards get numbered titles (D2). */
  unnamed?: boolean;
  cityName: (iata: string) => string;
  resolvePeople: (forPeople: readonly PlanPersonRef[]) => PlanPersonView[];
  /** Whether the person who added a place is the viewer. */
  isViewer?: (ref: PlanPersonRef) => boolean;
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
  /** "Adjust" entries (plan-offline step 9); not rendered without it, offline or on numbered cards. */
  adjust?: {
    onOpen: (target: Exclude<PlanChangeTarget, { kind: 'place' }>) => void;
    locked: boolean;
    statuses?: ReadonlyMap<string, AdjustStatus>;
  };
};

const { spacing, typography, motion } = tokens;
const [x1, y1, x2, y2] = motion.easing.easeOutStrong;
const SLOTS = PlanSlotSchema.options;

const localToday = () => {
  const now = new Date();
  return `${String(now.getFullYear())}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

// The generated plan (PlanAI.dc.html, 4A): AI badge + basis, day pills, day header, then slot sections of AI timeline
// rows. Every item is an AI proposal (DESIGN §12); no times, transit or Add yet (Part B). Cards stagger in once
// on initial reveal with easeOutStrong; switching days runs a fast 160 ms opacity crossfade instead of re-staggering.
export function PlanResult({ plan, places, cityName, resolvePeople, onRegenerate, canRegenerate, today, isPro = false, onOpenReplan, onUpgrade, isOffline = false, locations = {}, unnamed = false, adjust, isViewer }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const reduceMotion = useReduceMotion() !== false;
  const { open: openUrl, failed: openFailed, clear: clearOpenFailed } = useOpenUrl();
  const [picked, setPicked] = useState<number | null>(null);
  const [hasSwitchedDay, setHasSwitchedDay] = useState(false);

  const todayDate = today ?? localToday();
  const todayIndex = plan.days.findIndex((d) => d.date === todayDate);
  const index = picked !== null && picked < plan.days.length ? picked : Math.max(0, todayIndex);
  const day = plan.days[index];
  const city = day.cityPlaceId ? (places[day.cityPlaceId]?.name ?? (unnamed ? null : t('plan.result.cityUnknown'))) : cityName(day.cityIata ?? '');
  const at = new Date(`${day.date}T00:00:00Z`);
  const weekday = new Intl.DateTimeFormat(i18n.language, { timeZone: 'UTC', weekday: 'short' }).format(at);
  const date = new Intl.DateTimeFormat(i18n.language, { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(at);
  // Stable sort: slot order first, the plan's own order inside a slot.
  const items = [...day.items].sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
  const secondary = { color: theme.textSecondary };
  // Places people added are not AI suggestions.
  const aiItems = items.filter((i) => !i.addedBy);
  const addedByText = (ref: PlanPersonRef) => {
    if (isViewer?.(ref)) return t('plan.places.addedByYou');
    // A member who left is not the organizer (D26).
    const name = resolvePeople([ref])[0]?.name;
    return name ? t('plan.places.addedBy', { name }) : t('plan.places.addedByFriend');
  };
  const layovers = day.layovers ?? [];
  const layoverCount = layovers.reduce((sum, l) => sum + l.items.length, 0);
  // Outbound layovers come before the day's own plan, return ones after it.
  const before = layovers.filter((l) => l.direction === 'outbound');
  const after = layovers.filter((l) => !before.includes(l));
  // Stagger indices run in visual order: before blocks, then the day's items, then after blocks.
  const beforeCount = before.reduce((sum, l) => sum + l.items.length, 0);
  const layoverBlock = (l: StoredLayover, startIndex: number, key: string) => (
    <PlanLayoverBlock
      key={key}
      layover={l}
      places={places}
      locations={locations}
      unnamed={unnamed}
      cityName={cityName}
      resolvePeople={resolvePeople}
      startIndex={startIndex}
      animateInitial={!hasSwitchedDay}
      reduceMotion={reduceMotion}
      onOpenUrl={openUrl}
    />
  );
  const startOf = (list: StoredLayover[], i: number, base: number) => list.slice(0, i).reduce((sum, l) => sum + l.items.length, base);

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

  const adjustShown = !!adjust && !isOffline && !unnamed;
  const adjustEntry = (target: Exclude<PlanChangeTarget, { kind: 'place' }>, label: string) =>
    adjust && adjustShown ? (
      <AdjustEntry
        label={label}
        place={target.kind === 'item' ? 'card' : target.kind}
        status={adjust.statuses?.get(targetKey(target))}
        locked={adjust.locked}
        onPress={() => adjust.onOpen(target)}
      />
    ) : null;
  const adjustStatus = (target: PlanChangeTarget) => (adjustShown ? <AdjustStatusLine status={adjust?.statuses?.get(targetKey(target))} /> : null);

  const handleSelectDay = (next: number) => {
    if (next !== index) setHasSwitchedDay(true);
    setPicked(next);
  };

    // D55: the scroll reaches up into PlanScreen's top padding so the header fade covers it; content padding keeps the first item in place.
  return (
    <>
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
      {unnamed ? <Text style={[typography.scale.body, { color: theme.textPrimary }]}>{t('plan.result.namesOffline')}</Text> : null}
      <PlanDayPicker dates={plan.days.map((d) => d.date)} selected={index} onSelect={handleSelectDay} />
      <View style={{ gap: spacing[0] }}>
        <Text accessibilityRole="header" style={[typography.scale.h3, { color: theme.textPrimary }]}>
          {[t('plan.result.dayHeader', { n: index + 1, weekday, date }), city].filter(Boolean).join(' · ')}
        </Text>
        {items.length > 0 ? adjustStatus({ kind: 'day', date: day.date }) : null}
        {aiItems.length + layoverCount > 0 || items.length === 0 ? (
          <Text style={[typography.scale.caption, secondary]}>{t('plan.result.aiCount', { count: aiItems.length + layoverCount })}</Text>
        ) : null}
        <View testID="day-actions" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing[2] }}>
          {items.length > 0 ? adjustEntry({ kind: 'day', date: day.date }, t('plan.adjust.openDay', { n: index + 1 })) : null}
          {onOpenReplan && day.date === todayDate && day.cityIata ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: spacing[2] }}>
              <TextButton
                variant="ghost"
                icon={RotateCcw}
                label={t('plan.replan.open')}
                accessibilityLabel={isPro ? undefined : t('plan.replan.openPro')}
                onPress={isPro ? onOpenReplan : () => onUpgrade?.()}
                flushLeft
                disabled={!isPro && isOffline}
              />
              {isPro ? null : (
                // The button label already says "PRO feature"; keep the badge out of the reading order.
                <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <ProBadge force />
                </View>
              )}
            </View>
          ) : null}
        </View>
        {onOpenReplan && day.date === todayDate && !day.cityIata ? (
          <Text style={[typography.scale.caption, secondary, { marginTop: spacing[1] }]}>{t('plan.replan.unavailableNearbyCity')}</Text>
        ) : null}
      </View>
      <Animated.View testID="plan-result-day-list" style={[{ gap: tokens.layout.sectionGap }, dayListStyle]}>
        {before.map((l, i) => layoverBlock(l, startOf(before, i, 0), `layover-before-${i}`))}
        {items.length === 0 ? (
          <Text style={[typography.scale.body, secondary]}>{t('plan.result.freeDay')}</Text>
        ) : (
          <View>
            {items.map((item, i) => {
              const place = places[item.placeId];
              const website = place?.websiteUri;
              const maps = placeMapsUrl(item.placeId, place, locations[item.placeId]);
              const people = resolvePeople(item.forPeople).map((p) => ({ ...p, initial: initialOf(p.name) }));
              const firstOfSlot = i === 0 || items[i - 1].slot !== item.slot;
              const title = unnamed ? t('plan.result.placeNumber', { n: beforeCount + i + 1 }) : (place?.name ?? t('plan.result.unavailable'));
              return (
                <View key={`${index}-${i}`}>
                  {firstOfSlot ? (
                    <View style={{ paddingTop: i === 0 ? spacing[1] : spacing[3], paddingBottom: spacing[2] }}>
                      <View testID="slot-heading-row" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] }}>
                        <Text style={[typography.scale.label, secondary]}>{t(`plan.result.slot.${item.slot}`)}</Text>
                        {adjustEntry({ kind: 'slot', date: day.date, slot: item.slot }, t('plan.adjust.openLabel', { name: t(`plan.replan.slotName.${item.slot}`) }))}
                      </View>
                      {adjustStatus({ kind: 'slot', date: day.date, slot: item.slot })}
                    </View>
                  ) : null}
                  <PlanResultItem index={beforeCount + i} animateInitial={!hasSwitchedDay} reduceMotion={reduceMotion}>
                    <TimelineRow variant={item.addedBy ? 'confirmed' : 'ai'} isLast={i === items.length - 1}>
                      {item.addedBy ? (
                        <AddedStopCard
                          title={title}
                          action={adjustEntry({ kind: 'item', date: day.date, slot: item.slot, placeId: item.placeId }, t('plan.adjust.openLabel', { name: title }))}
                          address={place?.address ?? undefined}
                          addedBy={addedByText(item.addedBy)}
                          onOpenMaps={maps ? () => openUrl(maps) : undefined}
                          onOpenWebsite={website ? () => openUrl(website) : undefined}
                        />
                      ) : (
                      <>
                      <AISuggestionCard
                        title={title}
                        action={adjustEntry({ kind: 'item', date: day.date, slot: item.slot, placeId: item.placeId }, t('plan.adjust.openLabel', { name: title }))}
                        reason={item.reason && !mentionsPersonId(item.reason) ? item.reason : ''}
                        address={place?.address ?? undefined}
                        matches={matchLines(t, item.match)}
                        onOpenMaps={maps ? () => openUrl(maps) : undefined}
                        onOpenWebsite={website ? () => openUrl(website) : undefined}
                      />
                      <PickedFor people={people} />
                      </>
                      )}
                    </TimelineRow>
                  </PlanResultItem>
                </View>
              );
            })}
          </View>
        )}
        {after.map((l, i) => layoverBlock(l, startOf(after, i, beforeCount + items.length), `layover-after-${i}`))}
      </Animated.View>
    </ScrollView>
    <Snackbar message={openFailed ? t('plan.result.openFailed') : null} onHide={clearOpenFailed} />
    </>
  );
}
