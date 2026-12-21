import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeIn, FadeOut, Keyframe, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { AIButton } from '@/components/AIButton';
import { AISuggestionCard } from '@/components/AISuggestionCard';
import { AvatarGroup } from '@/components/AvatarGroup';
import { BottomSheet } from '@/components/BottomSheet';
import { Chip } from '@/components/Chip';
import { PrimaryButton } from '@/components/PrimaryButton';
import { TextButton } from '@/components/TextButton';
import { TextField } from '@/components/TextField';
import { TimelineRow } from '@/components/TimelineRow';
import { useOpenUrl } from '@/hooks/useOpenUrl';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { initialOf } from '@/lib/initial-of';
import type { PlanPersonView } from '@/lib/plan-people-view';
import { mentionsPersonId } from '@/lib/plan-validate';
import { DayReplanReasonSchema, REPLAN_OTHER_MAX_LENGTH, type DayReplanReason, type PlaceDetails, type PlanPersonRef, type PlanSlot, type ReplanDayPropose, type StoredPlanItem } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type ReplanProposal = Pick<ReplanDayPropose, 'reasons' | 'otherText'>;

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Slots that will change (from slotsFrom), shown in the subtitle. */
  slots: PlanSlot[];
  status: 'form' | 'loading' | 'preview' | 'applying';
  items?: StoredPlanItem[];
  places?: PlaceDetails[];
  resolvePeople: (forPeople: readonly PlanPersonRef[]) => PlanPersonView[];
  isOffline: boolean;
  errorCode?: 'quota' | 'no_places' | 'pro_required' | 'generic' | null;
  /** The last apply failed; Zamień stays enabled to retry. */
  applyError?: boolean;
  onPropose: (proposal: ReplanProposal) => void;
  onApply: () => void;
  onUpgrade: () => void;
};

const { spacing, typography, motion } = tokens;
const REASONS = DayReplanReasonSchema.options;
const ERROR_KEY = { quota: 'quota', no_places: 'noPlaces', generic: 'generic' } as const;
const rise = { 0: { opacity: 0, transform: [{ translateY: spacing[2] }] }, 100: { opacity: 1, transform: [{ translateY: 0 }], easing: Easing.bezier(...motion.easing.easeOut) } };

// Day replan sheet (day-replan plan, interaction design 2–6). Presentational: the caller owns the propose/apply calls.
export function ReplanDaySheet({ visible, onClose, slots, status, items = [], places = [], resolvePeople, isOffline, errorCode, applyError = false, onPropose, onApply, onUpgrade }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { open: openUrl, failed: openFailed } = useOpenUrl();
  const reduceMotion = useReduceMotion() === true;
  const [reasons, setReasons] = useState<DayReplanReason[]>([]);
  const [otherText, setOtherText] = useState('');
  const loading = status === 'loading';
  const preview = status === 'preview' || status === 'applying';

  // Same rules as ReplanDayProposeSchema: ≥1 reason, a non-blank text (≤ max) only with 'other'.
  const other = reasons.includes('other');
  const trimmed = otherText.trim();
  const valid = reasons.length > 0 && (!other || (trimmed.length > 0 && trimmed.length <= REPLAN_OTHER_MAX_LENGTH));
  const propose = () => onPropose(other ? { reasons, otherText: trimmed } : { reasons });
  const toggle = (r: DayReplanReason) => setReasons((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]));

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
  // shortcut: one token stagger (45 ms) instead of the plan's non-uniform 30–60 ms; no such token or useStaggerEntrance exists yet.
  const stagger = (i: number) => Math.min(i, motion.planGenerated.maxStaggeredCards - 1) * motion.planGenerated.cardStagger;

  // "rano, popołudnie i wieczór" / "morning, afternoon and evening"; one slot is just its name.
  const names = slots.map((s) => t(`plan.replan.slotName.${s}`));
  const slotNames = names.length > 1 ? `${names.slice(0, -1).join(', ')} ${t('plan.replan.listAnd')} ${names[names.length - 1]}` : (names[0] ?? '');
  const secondary = { color: theme.textSecondary };
  const error = errorCode && errorCode !== 'pro_required' ? t(`plan.replan.error.${ERROR_KEY[errorCode]}`) : null;

  return (
    <BottomSheet visible={visible} title={t('plan.replan.title')} subtitle={t('plan.replan.subtitle', { slots: slotNames })} onClose={onClose}>
      <ScrollView contentContainerStyle={{ gap: spacing[4] }}>
        {preview ? (
          <Animated.View testID="replan-preview" entering={enter(motion.duration.standard)} style={{ gap: spacing[4] }}>
            <Text accessibilityRole="header" style={[typography.scale.h4, { color: theme.textPrimary }]}>
              {t('plan.replan.previewTitle')}
            </Text>
            <View>
              {items.map((item, i) => {
                const place = places.find((p) => p.placeId === item.placeId);
                const people = resolvePeople(item.forPeople).map((p) => ({ ...p, initial: initialOf(p.name) }));
                const firstOfSlot = i === 0 || items[i - 1].slot !== item.slot;
                return (
                  <View key={`${item.placeId}-${i}`}>
                    {firstOfSlot ? (
                      <Text style={[typography.scale.label, secondary, { paddingTop: i === 0 ? spacing[1] : spacing[3], paddingBottom: spacing[2] }]}>
                        {t(`plan.result.slot.${item.slot}`)}
                      </Text>
                    ) : null}
                    <Animated.View testID={`replan-item-${i}`} entering={enter(motion.duration.standard, reduceMotion ? undefined : stagger(i))}>
                      <TimelineRow variant="ai" isLast={i === items.length - 1}>
                        <AISuggestionCard
                          title={place?.name ?? t('plan.result.unavailable')}
                          reason={item.reason && !mentionsPersonId(item.reason) ? item.reason : ''}
                          address={place?.address ?? undefined}
                          onOpenMaps={place ? () => openUrl(place.googleMapsUri) : undefined}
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
            {openFailed ? <Text style={[typography.scale.body, { color: theme.textPrimary }]}>{t('plan.result.openFailed')}</Text> : null}
            {applyError ? <Text style={[typography.scale.body, { color: theme.textPrimary }]}>{t('plan.replan.error.apply')}</Text> : null}
            {isOffline ? <Text style={[typography.scale.caption, secondary]}>{t('plan.replan.error.offline')}</Text> : null}
            <View style={{ gap: spacing[2] }}>
              <PrimaryButton label={t('plan.replan.accept')} onPress={onApply} loading={status === 'applying'} disabled={isOffline} />
              <TextButton variant="ghost" label={t('plan.replan.keep')} onPress={onClose} disabled={status === 'applying'} />
            </View>
          </Animated.View>
        ) : (
          <Animated.View exiting={exit} style={[{ gap: spacing[4] }, pulseStyle]}>
            <View style={{ gap: spacing[2] }}>
              <Text style={[typography.scale.label, { color: theme.textPrimary }]}>{t('plan.replan.reasonsLabel')}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] }}>
                {REASONS.map((r) => (
                  <Chip key={r} label={t(`plan.replan.reason.${r}`)} selected={reasons.includes(r)} onToggle={() => toggle(r)} disabled={loading} />
                ))}
              </View>
            </View>
            {other ? (
              <Animated.View testID="replan-other" entering={enter(motion.duration.fast)}>
                <TextField
                  label={t('plan.replan.reason.other')}
                  value={otherText}
                  onChangeText={setOtherText}
                  placeholder={t('plan.replan.otherPlaceholder')}
                  maxLength={REPLAN_OTHER_MAX_LENGTH}
                  editable={!loading}
                />
              </Animated.View>
            ) : null}
            {isOffline ? <Text style={[typography.scale.caption, secondary]}>{t('plan.replan.error.offline')}</Text> : null}
            {error ? (
              <View style={{ gap: spacing[2], alignItems: 'flex-start' }}>
                <Text style={[typography.scale.body, { color: theme.textPrimary }]}>{error}</Text>
                {/* Only a generic failure is worth retrying: quota resets tomorrow, no_places will not change. */}
                {errorCode === 'generic' ? <TextButton variant="secondary" label={t('plan.replan.retry')} onPress={propose} disabled={!valid || isOffline} /> : null}
              </View>
            ) : null}
            {errorCode === 'pro_required' ? (
              <View style={{ alignItems: 'flex-start' }}>
                <TextButton variant="secondary" label={t('plan.replan.seePro')} onPress={onUpgrade} />
              </View>
            ) : null}
            <AIButton label={t('plan.replan.submit')} onPress={propose} loading={loading} disabled={!valid || isOffline} />
          </Animated.View>
        )}
      </ScrollView>
    </BottomSheet>
  );
}
