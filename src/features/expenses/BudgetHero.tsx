import { CircleAlert, TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { SegmentedControl } from '@/components/SegmentedControl';
import { formatMoney } from '@/lib/money';
import type { GroupBudget, PersonBudget } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  group: GroupBudget;
  me?: PersonBudget;
  solo?: boolean;
  currency: string;
  /** Trip day shown in the caption (1…days) and the trip length. */
  day: number;
  days: number;
  testID?: string;
};
type Scope = 'group' | 'me';
type BudgetState = keyof typeof tokens.budgetState;

// Design-context §2.7 thresholds on today's allowance: up to 80% spent is under, up to 100% near, more is over.
// An allowance of zero or less with nothing left counts as near.
function todayState({ allowedMinor, leftMinor }: { allowedMinor: number; leftMinor: number }): BudgetState {
  if (leftMinor < 0) return 'over';
  return allowedMinor <= 0 || (allowedMinor - leftMinor) * 5 > allowedMinor * 4 ? 'near' : 'under';
}

// D28 on the whole budget: from 80% spent near, above 100% over.
function totalState(spentMinor: number, leftMinor: number): BudgetState {
  if (leftMinor < 0) return 'over';
  return spentMinor * 5 >= (spentMinor + leftMinor) * 4 && spentMinor > 0 ? 'near' : 'under';
}

const { spacing, typography, semantic, budgetState } = tokens;
const { progress } = tokens.components;

// What is left of the budget (expenses D7, D9, D10; 3A, step 16): the group by default, switchable to the own share. The
// "today" line exists only while the trip runs (the budget has no `today` outside it); the carryover only when it is above
// zero. Without an own row (`me` missing) there is nothing to switch to, so the toggle is left out. On a solo trip (only the
// organizer) there is no group to compare with: no toggle, the card always shows the own numbers.
export function BudgetHero({ group, me, solo, currency, day, days, testID }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const [scope, setScope] = useState<Scope>('group');
  const ownScope = (solo || scope === 'me') && me !== undefined;
  const shown = ownScope ? me : group;
  const money = (amountMinor: number) => formatMoney({ amountMinor: Math.abs(amountMinor), currency }, i18n.language);
  const today = shown.today;
  const totalMinor = shown.spentMinor + shown.leftMinor;
  const remaining = totalMinor <= 0 ? 0 : Math.min(1, Math.max(0, shown.leftMinor / totalMinor));
  const stateColor = (state: BudgetState) => semantic[budgetState[state]][theme.mode];

  const todayText = today
    ? today.leftMinor > 0
      ? t('budget.today.left', { amount: money(today.leftMinor) })
      : today.leftMinor === 0
        ? t('budget.today.atLimit')
        : t('budget.today.over', { amount: money(today.leftMinor) })
    : null;
  const state = today ? todayState(today) : null;
  // A trip with broken dates has no usable day count: drop the day part, and the per-day line when nothing is spent.
  const validDays = Number.isFinite(days) && days >= 1;
  const spentText = money(shown.spentMinor);
  const captionText =
    shown.spentMinor === 0
      ? validDays
        ? t('expenses.nothingSpent', { amount: money(Math.floor(totalMinor / days)) })
        : null
      : validDays
        ? t('expenses.progress', { spent: spentText, total: money(totalMinor), day, days })
        : t('expenses.spentOfTotal', { spent: spentText, total: money(totalMinor) });
  const overBudget = shown.leftMinor < 0;
  const iconProps = { 'aria-hidden': true, size: tokens.iconography.size.sm, strokeWidth: tokens.iconography.strokeWidth } as const;

  return (
    <View testID={testID} style={{ gap: spacing[5] }}>
      {me && !solo && (
        <SegmentedControl
          label={`${t('budget.group')} / ${t('budget.me')}`}
          options={[
            { value: 'group', label: t('budget.group') },
            { value: 'me', label: t('budget.me') },
          ]}
          value={scope}
          onChange={setScope}
        />
      )}
      <View style={{ gap: spacing[1] }}>
        <Text style={[typography.scale.label, { color: theme.textSecondary }]}>{ownScope ? t('budget.me') : t('expenses.groupBudget')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
          {overBudget && <CircleAlert testID="budget-icon-over" color={stateColor('over')} {...iconProps} />}
          <Text style={[typography.scale.numericDisplay, { color: stateColor(totalState(shown.spentMinor, shown.leftMinor)), flexShrink: 1 }]}>
            {overBudget ? t('budget.over', { amount: money(shown.leftMinor) }) : t('budget.left', { amount: money(shown.leftMinor) })}
          </Text>
        </View>
        {/* Decoration: the amount and the caption carry the numbers. */}
        <View
          testID="budget-progress"
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          style={{ height: progress.trackHeight, borderRadius: progress.radius, backgroundColor: theme.surfaceTertiary, marginTop: spacing[2], overflow: 'hidden' }}
        >
          <View
            testID="budget-progress-fill"
            style={{ width: `${Math.round(remaining * 100)}%`, height: progress.trackHeight, borderRadius: progress.radius, backgroundColor: theme.primary }}
          />
        </View>
        {captionText && (
          <Text style={[typography.scale.caption, { color: theme.textSecondary, marginTop: spacing[1], fontVariant: ['tabular-nums'] }]}>{captionText}</Text>
        )}
      </View>
      {(todayText || (today && today.carryoverMinor > 0)) && (
        <View style={{ gap: spacing[2] }}>
          {todayText && state && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                alignSelf: 'flex-start',
                gap: spacing[2],
                paddingHorizontal: spacing[3],
                paddingVertical: spacing[2],
                borderRadius: tokens.radii.sm,
                backgroundColor: semantic[budgetState[state]][theme.mode === 'light' ? 'lightContainer' : 'darkContainer'],
              }}
            >
              {state === 'near' && <TriangleAlert testID="budget-icon-near" color={stateColor('near')} {...iconProps} />}
              {state === 'over' && <CircleAlert testID="budget-icon-over" color={stateColor('over')} {...iconProps} />}
              <Text style={[typography.scale.body, { color: stateColor(state), flexShrink: 1 }]}>{todayText}</Text>
            </View>
          )}
          {today && today.carryoverMinor > 0 && (
            <Text style={[typography.scale.body, { color: theme.textSecondary }]}>{t('budget.carryover', { amount: money(today.carryoverMinor) })}</Text>
          )}
        </View>
      )}
    </View>
  );
}
