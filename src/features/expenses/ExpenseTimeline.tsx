import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { LayoutAnimationConfig } from 'react-native-reanimated';

import { useRowMotion } from '@/components/rowMotion';
import { SyncIndicator } from '@/components/SyncIndicator';
import { groupExpensesByDay } from '@/lib/expense-budget';
import { formatMoney } from '@/lib/money';
import { useRequestBudgetSync } from '@/providers/BudgetSync';
import type { LocalExpense, PersonBudget } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { CATEGORY_META } from './category-meta';

type Props = {
  expenses: LocalExpense[];
  /** Same list the chart uses: it names the organizer ("Ty") and the friends. */
  people: PersonBudget[];
  currency: string;
  /** Today at the destination (YYYY-MM-DD): that day is headed "Dziś". */
  today: string;
  canEdit: (expense: { memberId: string | null }) => boolean;
  /** Without it the rows are plain (the sheet is wired in step 10). */
  onEditExpense?: (expense: LocalExpense) => void;
};

const { spacing, typography, interestColors, expenseCategoryInterest } = tokens;
const { iconCircle, expenseRow } = tokens.components;
const tabular = { fontVariant: ['tabular-nums' as const] };

// Expenses by day, newest first (expenses D12): a card per day with the date and the day total, then one row per expense.
// A row opens its edit only when the user may edit it (D15); a failed one can be retried from the row without opening it.
export function ExpenseTimeline({ expenses, people, currency, today, canEdit, onEditExpense }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const requestSync = useRequestBudgetSync();
  const rowMotion = useRowMotion();
  const days = useMemo(() => groupExpensesByDay(expenses), [expenses]);
  const money = (amountMinor: number) => formatMoney({ amountMinor, currency }, i18n.language);
  const dayLabel = (spentOn: string) => {
    const date = new Intl.DateTimeFormat(i18n.language, { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${spentOn}T00:00:00Z`));
    return spentOn === today ? t('expenses.today', { date }) : date;
  };

  // First render does not animate (M6); a new day's rows come in with their day card, not on their own. Exits are never
  // skipped here: `skipExiting` would wrap each row in its own config, remounting them and turning a single removal off.
  return (
    <LayoutAnimationConfig skipEntering>
      {days.map((day) => (
        <Animated.View key={day.spentOn} testID={`expense-day-${day.spentOn}`} {...rowMotion}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: spacing[2], marginBottom: spacing[1] }}>
            <Text accessibilityRole="header" style={[typography.scale.label, { color: theme.textSecondary, flexShrink: 1 }]}>
              {dayLabel(day.spentOn)}
            </Text>
            <Text testID="expense-day-total" style={[typography.scale.label, tabular, { color: theme.textSecondary }]}>
              {money(day.totalMinor)}
            </Text>
          </View>
          <LayoutAnimationConfig skipEntering>
            {day.expenses.map((expense, index) => {
              const meta = CATEGORY_META.find(({ key }) => key === expense.category) ?? CATEGORY_META[CATEGORY_META.length - 1];
              const Icon = meta.icon;
              const category = t(`expenses.category.${meta.key}`);
              const person = people.find((p) => p.memberId === expense.memberId)?.displayName;
              const amount = money(expense.amount.amountMinor);
              const palette = interestColors[expenseCategoryInterest[meta.key]][theme.mode];
              const content = (
                <>
                  <View
                    testID={`expense-icon-${expense.id}`}
                    style={{
                      width: iconCircle.size,
                      height: iconCircle.size,
                      borderRadius: iconCircle.radius,
                      backgroundColor: palette.background,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon aria-hidden size={iconCircle.iconSize} strokeWidth={tokens.iconography.strokeWidth} color={palette.foreground} />
                  </View>
                  <View testID={`expense-text-${expense.id}`} style={{ flex: 1, minWidth: 0, gap: spacing[1] }}>
                    <Text style={[typography.scale.bodyMedium, { color: theme.textPrimary }]}>{expense.name}</Text>
                    <Text style={[typography.scale.caption, { color: theme.textSecondary }]}>
                      {person === undefined ? category : `${category} · ${t('expenses.paidBy', { name: person })}`}
                    </Text>
                  </View>
                  <Text style={[typography.scale.bodyMedium, tabular, { color: theme.textPrimary }]}>{amount}</Text>
                </>
              );
              const rowStyle = { minHeight: expenseRow.minHeight, flexDirection: 'row', alignItems: 'center', gap: spacing[3] } as const;
              const a11y = {
                testID: `expense-row-${expense.id}`,
                accessibilityLabel: expense.name,
                accessibilityValue: { text: [category, person, amount].filter(Boolean).join(', ') },
              };
              return (
                <Animated.View
                key={expense.id}
                testID={`expense-item-${expense.id}`}
                {...rowMotion}
                // A day's last row leaves with its day card; its own exit on top would stack the fade and the rise.
                exiting={day.expenses.length > 1 ? rowMotion.exiting : undefined}
              >
                  {index > 0 && <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.divider, marginLeft: iconCircle.size + spacing[3] }} />}
                  {onEditExpense && canEdit(expense) ? (
                    <Pressable
                      {...a11y}
                      accessibilityRole="button"
                      onPress={() => onEditExpense(expense)}
                      style={({ pressed }) => [rowStyle, { backgroundColor: pressed ? theme.surfaceSecondary : undefined }]}
                    >
                      {content}
                    </Pressable>
                  ) : (
                    <View {...a11y} accessible style={rowStyle}>
                      {content}
                    </View>
                  )}
                  <SyncIndicator status={expense.syncStatus} onRetry={requestSync} />
                </Animated.View>
              );
            })}
          </LayoutAnimationConfig>
        </Animated.View>
      ))}
    </LayoutAnimationConfig>
  );
}
