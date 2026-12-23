import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { AIButton } from '@/components/AIButton';
import { BottomSheet } from '@/components/BottomSheet';
import { Chip } from '@/components/Chip';
import { PrimaryButton } from '@/components/PrimaryButton';
import { TextButton } from '@/components/TextButton';
import { TextField } from '@/components/TextField';
import { useOpenUrl } from '@/hooks/useOpenUrl';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import type { PlanPersonView } from '@/lib/plan-people-view';
import { DayReplanReasonSchema, REPLAN_OTHER_MAX_LENGTH, type DayReplanReason, type PlaceDetails, type PlanPersonRef, type PlanSlot, type ReplanDayPropose, type StoredPlanItem } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { ErrorLine } from './ErrorLine';
import { ProposalCards, useSheetMotion } from './proposalParts';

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
  /** The paywall could not be opened; shown under its button. */
  paywallError?: string | null;
  onPropose: (proposal: ReplanProposal) => void;
  onApply: () => void;
  onUpgrade: () => void;
};

const { spacing, typography, motion } = tokens;
const REASONS = DayReplanReasonSchema.options;
const ERROR_KEY = { quota: 'quota', no_places: 'noPlaces', generic: 'generic' } as const;

// Day replan sheet (day-replan plan, interaction design 2–6). Presentational: the caller owns the propose/apply calls.
export function ReplanDaySheet({ visible, onClose, slots, status, items = [], places = [], resolvePeople, isOffline, errorCode, applyError = false, paywallError, onPropose, onApply, onUpgrade }: Props) {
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

  const { pulseStyle, enter, exit } = useSheetMotion(loading, reduceMotion);

  // "rano, popołudnie i wieczór" / "morning, afternoon and evening"; one slot is just its name.
  const names = slots.map((s) => t(`plan.replan.slotName.${s}`));
  const slotNames = names.length > 1 ? `${names.slice(0, -1).join(', ')} ${t('plan.replan.listAnd')} ${names[names.length - 1]}` : (names[0] ?? '');
  const secondary = { color: theme.textSecondary };
  const error = errorCode && errorCode !== 'pro_required' ? t(`plan.replan.error.${ERROR_KEY[errorCode]}`) : null;

  return (
    <BottomSheet visible={visible} title={t('plan.replan.title')} subtitle={t('plan.replan.subtitle', { slots: slotNames })} onClose={onClose}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: spacing[4] }}>
        {preview ? (
          <Animated.View testID="replan-preview" entering={enter(motion.duration.standard)} style={{ gap: spacing[4] }}>
            <Text accessibilityRole="header" style={[typography.scale.h4, { color: theme.textPrimary }]}>
              {t('plan.replan.previewTitle')}
            </Text>
            <ProposalCards
              testIDPrefix="replan-item"
              items={items}
              places={places}
              resolvePeople={resolvePeople}
              onOpenUrl={openUrl}
              enter={enter}
              reduceMotion={reduceMotion}
            />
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
              <View style={{ alignItems: 'flex-start', gap: spacing[1] }}>
                <TextButton variant="secondary" label={t('plan.replan.seePro')} onPress={onUpgrade} />
                {paywallError ? <ErrorLine message={paywallError} /> : null}
              </View>
            ) : null}
            <AIButton label={t('plan.replan.submit')} onPress={propose} loading={loading} disabled={!valid || isOffline} />
          </Animated.View>
        )}
      </ScrollView>
    </BottomSheet>
  );
}
