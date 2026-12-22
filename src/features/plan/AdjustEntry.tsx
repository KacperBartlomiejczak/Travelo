import { SlidersHorizontal } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { IconButton } from '@/components/IconButton';
import { TextButton } from '@/components/TextButton';
import { ProBadge } from '@/features/profile/ProBadge';
import type { PlanChangeRequest, PlanChangeTarget, TripPlan } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { spacing, typography } = tokens;

export type AdjustStatus = 'pending' | 'rejected';

/** Exact-target identity: kind, day, part of the day and place. */
export const targetKey = (t: PlanChangeTarget) => [t.kind, 'date' in t && t.date, 'slot' in t && t.slot, 'placeId' in t && t.placeId].join('|');

/** The places the plan now holds in the target. */
export function targetPlaceIds(plan: TripPlan, target: Exclude<PlanChangeTarget, { kind: 'place' }>): string[] {
  return (plan.days.find((d) => d.date === target.date)?.items ?? [])
    .filter((i) => target.kind === 'day' || (i.slot === target.slot && (target.kind === 'slot' || i.placeId === target.placeId)))
    .map((i) => i.placeId);
}

/** The status to show per target: the latest sent request wins (an unsent draft says nothing). */
export function adjustStatuses(requests: readonly PlanChangeRequest[]): Map<string, AdjustStatus> {
  const sent = requests.filter((r) => r.status !== 'draft').sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const latest = new Map(sent.map((r) => [targetKey(r.target), r.status]));
  const shown = new Map<string, AdjustStatus>();
  for (const [key, status] of latest) if (status === 'pending' || status === 'rejected') shown.set(key, status);
  return shown;
}

/** The status on its own full-width line, under a day or part-of-day heading. */
export function AdjustStatusLine({ status }: { status?: AdjustStatus }) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (!status) return null;
  return <Text style={[typography.scale.caption, { color: theme.textSecondary, flexShrink: 1 }]}>{t(status === 'pending' ? 'plan.adjust.waiting' : 'plan.adjust.kept')}</Text>;
}

type Props = {
  label: string;
  /** Under the day heading a text button, at a slot heading a quiet icon, on a card a text button with the status beside it. */
  place: 'day' | 'slot' | 'card';
  status?: AdjustStatus;
  /** The organizer without PRO: the action leads to the paywall. */
  locked: boolean;
  onPress: () => void;
};

export function AdjustEntry({ label, place, status, locked, onPress }: Props) {
  const { t } = useTranslation();
  // The heading entries leave their status to `AdjustStatusLine`.
  if (status === 'pending') return place === 'card' ? <AdjustStatusLine status={status} /> : null;
  const accessibilityLabel = locked ? t('plan.adjust.proLabel', { label }) : label;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', flexShrink: 1, alignItems: 'center', justifyContent: 'flex-end', gap: spacing[2] }}>
      {place === 'card' ? <AdjustStatusLine status={status} /> : null}
      {place === 'slot' ? (
        <IconButton icon={SlidersHorizontal} label={accessibilityLabel} onPress={onPress} />
      ) : (
        <TextButton
          variant="ghost"
          icon={place === 'day' ? SlidersHorizontal : undefined}
          label={t(place === 'day' ? 'plan.adjust.openDayShort' : 'plan.adjust.open')}
          accessibilityLabel={accessibilityLabel}
          onPress={onPress}
          flushLeft={place === 'day'}
        />
      )}
      {locked && place === 'day' ? (
        // The button label already says "PRO feature"; keep the badge out of the reading order.
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <ProBadge force />
        </View>
      ) : null}
    </View>
  );
}
