import { CircleAlert } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Platform, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { AIButton } from '@/components/AIButton';
import { BottomSheet } from '@/components/BottomSheet';
import { Chip } from '@/components/Chip';
import { PrimaryButton } from '@/components/PrimaryButton';
import { TextButton } from '@/components/TextButton';
import { PlanAdjustCallError, type PlanAdjustErrorKind } from '@/data/plan-adjust';
import { useOpenUrl } from '@/hooks/useOpenUrl';
import { usePlanAdjust } from '@/hooks/usePlanAdjust';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import type { PlanPersonView } from '@/lib/plan-people-view';
import { PlanAdjustReasonSchema, type PlaceDetails, type PlanAdjustReason, type PlanChangeTarget, type PlanPersonRef, type TripPlan } from '@/schemas';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { ProposalCards, useSheetMotion } from './proposalParts';

const { spacing, typography, motion, iconography } = tokens;

const ERROR_KEY = {
  offline: 'offline',
  limit_reached: 'limit',
  no_places: 'noPlaces',
  expired: 'changed',
  not_found: 'changed',
  already_pending: 'alreadyPending',
  forbidden: 'forbidden',
  unauthorized: 'unauthorized',
  pro_required: 'proRequired',
  failed: 'failed',
} as const satisfies Record<PlanAdjustErrorKind, string>;
// Sending the same draft again can work after these; after the rest it cannot.
const RETRYABLE: readonly PlanAdjustErrorKind[] = ['failed', 'offline', 'unauthorized', 'pro_required'];

const errorKind = (error: Error | null): PlanAdjustErrorKind | null => (error ? (error instanceof PlanAdjustCallError ? error.kind : 'failed') : null);

// iOS has no live regions; Android reads the polite live region on the same text, so announcing there would say it twice.
function useAnnounce(message: string | null) {
  useEffect(() => {
    if (message && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
}

type Props = {
  tripId: string;
  target: Exclude<PlanChangeTarget, { kind: 'place' }>;
  plan: TripPlan;
  places: Record<string, PlaceDetails>;
  locale: 'pl' | 'en';
  owner: boolean;
  isOffline: boolean;
  resolvePeople: (forPeople: readonly PlanPersonRef[]) => PlanPersonView[];
  onClose: () => void;
  /** The proposal was sent or applied; the message confirms it. */
  onDone: (message: string) => void;
  onUpgrade: () => void;
};

// "Adjust" sheet (plan-offline step 9). Mounted only while open, so closing it discards the draft.
export function AdjustPlanSheet({ tripId, target, plan, places, locale, owner, isOffline, resolvePeople, onClose, onDone, onUpgrade }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { propose, send, accept } = usePlanAdjust(tripId);
  const { open: openUrl, failed: openFailed } = useOpenUrl();
  const reduceMotion = useReduceMotion() !== false;
  const [reason, setReason] = useState<PlanAdjustReason | null>(null);
  // Names as they were on open: after a plan change the gone places still need a name.
  const [placesOnOpen] = useState(places);
  const loading = propose.isPending;
  // `isPending` reaches the screen a tick late; this stops a second tap before that.
  const busy = useRef(false);
  const settled = () => {
    busy.current = false;
  };
  const { pulseStyle, enter, exit } = useSheetMotion(loading, reduceMotion);

  const nameOf = (id: string) => places[id]?.name ?? placesOnOpen[id]?.name ?? t('plan.result.unavailable');
  const dayIndex = plan.days.findIndex((d) => d.date === target.date);
  const current = (plan.days[dayIndex]?.items ?? [])
    .filter((i) => target.kind === 'day' || (i.slot === target.slot && (target.kind === 'slot' || i.placeId === target.placeId)))
    .map((i) => i.placeId);
  const dayName = t('plan.adjust.day', { n: dayIndex + 1 });
  const subtitle =
    target.kind === 'item' ? nameOf(target.placeId) : target.kind === 'slot' ? `${dayName}, ${t(`plan.replan.slotName.${target.slot}`)}` : dayName;
  // Dropping the only place of the whole plan would leave nothing.
  const lastPlace = plan.days.reduce((sum, d) => sum + d.items.length, 0) <= 1;
  const reasons = PlanAdjustReasonSchema.options.filter((r) => r !== 'too_packed' || !lastPlace);

  const request = propose.data?.request;
  const saving = send.isPending || accept.isPending;
  const saved = send.isSuccess || accept.isSuccess;
  const replaced = request?.replacedPlaceIds ?? [];
  const stale = !!request && !saving && !saved && (current.length !== replaced.length || !replaced.every((id) => current.includes(id)));
  const thinning = request?.reason === 'too_packed';
  const kept = request?.replacement.map((i) => i.placeId) ?? [];
  const removed = thinning ? replaced.filter((id) => !kept.includes(id)) : replaced;
  const saveKind = errorKind(send.error ?? accept.error);
  const proposeKind = errorKind(propose.error);
  const blocked = stale || (saveKind !== null && !RETRYABLE.includes(saveKind));

  const errorMessage = (kind: PlanAdjustErrorKind | null, onSave: boolean) => {
    if (!kind || (kind === 'offline' && isOffline)) return null; // offline is already said
    const key = kind === 'failed' && onSave ? 'save' : kind === 'pro_required' && owner ? 'proOwner' : ERROR_KEY[kind];
    return t(`plan.adjust.error.${key}`);
  };
  const changed = stale || saveKind === 'expired' || saveKind === 'not_found';
  const saveError = stale ? t('plan.adjust.error.changed') : errorMessage(saveKind, true);
  const proposeError = errorMessage(proposeKind, false);
  const limitReached = proposeKind === 'limit_reached';
  const preparing = loading ? t('plan.adjust.preparing') : null;
  useAnnounce(request ? t(thinning ? 'plan.adjust.removed' : 'plan.adjust.newSuggestion') : null);
  useAnnounce(preparing);
  useAnnounce(proposeError);
  useAnnounce(saveError);

  const submit = () => {
    if (!reason || busy.current) return;
    busy.current = true;
    propose.mutate({ action: 'propose', tripId, target, reason, locale }, { onSettled: settled });
  };
  const back = () => {
    propose.reset();
    send.reset();
    accept.reset();
  };
  const apply = () => {
    if (!request || busy.current) return;
    busy.current = true;
    const input = { tripId, requestId: request.id };
    if (owner) accept.mutate({ action: 'accept', ...input }, { onSuccess: () => onDone(t('plan.adjust.changed')), onSettled: settled });
    else send.mutate({ action: 'send', ...input }, { onSuccess: () => onDone(t('plan.adjust.sent')), onSettled: settled });
  };

  const body = [typography.scale.body, { color: theme.textPrimary }];
  const label = [typography.scale.label, { color: theme.textPrimary }];
  const offlineText = isOffline ? <Text style={[typography.scale.caption, { color: theme.textSecondary }]}>{t('plan.adjust.error.offline')}</Text> : null;
  const caption = [typography.scale.caption, { color: theme.textSecondary }];
  const errorLine = (message: string | null) =>
    message ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[1] }}>
        <CircleAlert testID="adjust-error-icon" size={iconography.size.xs} strokeWidth={iconography.strokeWidth} color={semantic.error[theme.mode]} aria-hidden />
        <Text accessibilityLiveRegion="polite" style={[typography.scale.caption, { color: semantic.error[theme.mode], flexShrink: 1 }]}>
          {message}
        </Text>
      </View>
    ) : null;
  const seePro = (kind: PlanAdjustErrorKind | null) =>
    kind === 'pro_required' && owner ? (
      <View style={{ alignItems: 'flex-start' }}>
        <TextButton variant="secondary" label={t('plan.replan.seePro')} onPress={onUpgrade} />
      </View>
    ) : null;
  const names = (testID: string, heading: string, ids: string[], live = false) => (
    <View testID={testID} style={{ gap: spacing[1] }}>
      <Text accessibilityRole="header" accessibilityLiveRegion={live ? 'polite' : undefined} style={label}>
        {heading}
      </Text>
      {ids.map((id) => (
        <Text key={id} style={body}>
          {nameOf(id)}
        </Text>
      ))}
    </View>
  );

  return (
    <BottomSheet visible title={t('plan.adjust.open')} subtitle={subtitle} onClose={onClose} dismissible={!saving}>
      <ScrollView contentContainerStyle={{ gap: spacing[4] }}>
        {request ? (
          <Animated.View testID="adjust-preview" entering={enter(motion.duration.standard)} style={{ gap: spacing[4] }}>
            {names('adjust-removed', t(thinning ? 'plan.adjust.removed' : 'plan.adjust.instead'), removed, thinning)}
            {thinning && kept.length > 0 ? names('adjust-staying', t('plan.adjust.staying'), kept) : null}
            {!thinning ? (
              <View style={{ gap: spacing[2] }}>
                <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={label}>
                  {t('plan.adjust.newSuggestion')}
                </Text>
                <ProposalCards
                  testIDPrefix="adjust-item"
                  items={request.replacement}
                  places={propose.data?.places ?? []}
                  resolvePeople={resolvePeople}
                  onOpenUrl={openUrl}
                  enter={enter}
                  reduceMotion={reduceMotion}
                />
              </View>
            ) : null}
            {openFailed ? <Text style={body}>{t('plan.result.openFailed')}</Text> : null}
            {errorLine(saveError)}
            {seePro(saveKind)}
            {offlineText}
            <View style={{ gap: spacing[2] }}>
              {changed ? null : <Text style={caption}>{t(owner ? 'plan.adjust.notYetOwner' : 'plan.adjust.notYetFriend')}</Text>}
              {owner && thinning ? (
                <TextButton variant="destructive" label={t('plan.adjust.remove')} onPress={apply} loading={saving} disabled={isOffline || blocked} />
              ) : (
                <PrimaryButton label={owner ? t('plan.replan.accept') : t('plan.adjust.send')} onPress={apply} loading={saving} disabled={isOffline || blocked} />
              )}
              <TextButton variant="ghost" label={t('plan.adjust.back')} onPress={back} disabled={saving} />
            </View>
          </Animated.View>
        ) : (
          <Animated.View exiting={exit} style={[{ gap: spacing[4] }, pulseStyle]}>
            <View style={{ gap: spacing[2] }}>
              <Text style={label}>{t('plan.adjust.question')}</Text>
              <View accessibilityRole="radiogroup" accessibilityLabel={t('plan.adjust.question')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] }}>
                {reasons.map((r) => (
                  <Chip
                    key={r}
                    role="radio"
                    label={t(`plan.adjust.reason.${r}`)}
                    selected={reason === r}
                    onToggle={() => {
                      setReason(r);
                      // The daily limit stays spent whatever the reason.
                      if (!limitReached) propose.reset();
                    }}
                    disabled={loading}
                  />
                ))}
              </View>
            </View>
            {offlineText}
            {errorLine(proposeError)}
            {seePro(proposeKind)}
            {preparing ? (
              <Text accessibilityLiveRegion="polite" style={caption}>
                {preparing}
              </Text>
            ) : null}
            <AIButton label={t('plan.replan.submit')} onPress={submit} loading={loading} disabled={!reason || isOffline || limitReached} />
          </Animated.View>
        )}
      </ScrollView>
    </BottomSheet>
  );
}
