import { Redirect } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Wallet } from 'lucide-react-native';
import { AccessibilityInfo, Text, View, type ScrollViewInstance } from 'react-native';

import { AmountField } from '@/components/AmountField';
import { Chip } from '@/components/Chip';
import { SegmentedControl } from '@/components/SegmentedControl';
import { budgetCurrency, budgetCurrencyOptions, toCreateTripInput } from '@/features/trip-create/draft';
import { useTripDraft } from '@/features/trip-create/TripDraftContext';
import { useGoToNextStep, WizardScreen } from '@/features/trip-create/WizardScreen';
import { currencyMinorDigits, formatMoney, parseAmountToMinor } from '@/lib/money';
import { tripDayCount } from '@/lib/trip-days';
import { deriveTripDates } from '@/lib/trip-dates';
import { BudgetStepInputSchema, FlightsStepInputSchema } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { scale } = tokens.typography;
const { card, iconCircle } = tokens.components;

// Step 3 — daily budget per person, without flights: one amount for everyone or one per person (daily-budget B1, B2, B4).
export default function BudgetStep() {
  const { draft } = useTripDraft();
  // Reached only through step 1; a draft without valid flights (e.g. a deep link) has no trip days, so start over.
  const flights = { outbound: draft.outbound, return: draft.return, companionCount: draft.companionCount };
  if (!FlightsStepInputSchema.safeParse(flights).success) return <Redirect href="/trips/new" />;
  return <Budget />;
}

function Budget() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { draft, setDraft } = useTripDraft();
  const goNext = useGoToNextStep('budget');
  const [submitted, setSubmitted] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const fieldY = useRef<Record<number, number>>({});

  const currencies = budgetCurrencyOptions(draft);
  const currency = budgetCurrency(draft);
  const solo = draft.companionCount === 0;
  const { mode, amountText, friendAmountTexts } = draft.budget;
  const individual = !solo && mode === 'individual';
  const input = toCreateTripInput(draft, i18n.language).budget;
  const result = BudgetStepInputSchema.safeParse(input);

  // P35-a: like every wizard step, errors show only after the first "Next", then update live.
  function errorFor(text: string): string | undefined {
    const amountMinor = parseAmountToMinor(text, currency, i18n.language);
    if (submitted && text.trim() !== '' && amountMinor === null) {
      return t(currencyMinorDigits(currency) === 0 ? 'validation.amountInvalidWhole' : 'validation.amountInvalid');
    }
    if (submitted && text.trim() === '') return t('validation.amountRequired');
    if (submitted && amountMinor === 0) return t('validation.amountPositive');
    return undefined;
  }

  const travellers = draft.companionCount + 1;
  const { startDate, endDate } = deriveTripDates(draft);
  const days = tripDayCount(startDate, endDate);
  const friendNames = draft.friends.map((friend, i) => friend.displayName.trim() || t('newTrip.friends.card', { number: i + 1 }));
  // Everyone's daily amount, the organizer first; shared mode already makes them equal.
  const dailyMinor = [input.organizerDailyMinor, ...input.friendDailyMinor];
  const money = (amountMinor: number) => formatMoney({ amountMinor, currency }, i18n.language);

  const isValidAmount = (text: string) => (parseAmountToMinor(text, currency, i18n.language) ?? 0) > 0;

  function next() {
    setSubmitted(true);
    if (result.success) goNext();
    else {
      AccessibilityInfo.announceForAccessibility(t('newTrip.fixErrors'));
      // Like the friends step: scroll to the first amount with an error (Razem has a single field at the top).
      const first = individual ? [amountText, ...draft.friends.map((_, i) => friendAmountTexts[i] ?? '')].findIndex((text) => !isValidAmount(text)) : 0;
      if (first >= 0) scrollRef.current?.scrollTo({ y: Math.max(0, (fieldY.current[first] ?? 0) - tokens.spacing[4]), animated: true });
    }
  }

  const setBudget = (patch: Partial<typeof draft.budget>) =>
    setDraft((current) => ({ ...current, budget: { ...current.budget, ...patch } }));
  const setFriendAmount = (index: number, text: string) =>
    setBudget({ friendAmountTexts: draft.friends.map((_, i) => (i === index ? text : (friendAmountTexts[i] ?? ''))) });
  // Razem → Osobno: amounts already typed are kept; an empty one gets the shared amount. Osobno → Razem: the organizer's amount is already the shared one.
  const setMode = (next: typeof mode) =>
    setBudget({
      mode: next,
      ...(next === 'individual' && { friendAmountTexts: draft.friends.map((_, i) => ((friendAmountTexts[i] ?? '').trim() === '' ? amountText : friendAmountTexts[i])) }),
    });

  return (
    <WizardScreen step="budget" scrollRef={scrollRef} action={{ label: t('newTrip.next'), onPress: next }}>
      <View style={{ gap: tokens.spacing[2] }}>
        <Text accessibilityRole="header" style={[scale.h2, { color: theme.textPrimary }]}>
          {t(solo ? 'newTrip.budget.headingSolo' : 'newTrip.budget.heading')}
        </Text>
        <Text style={[scale.body, { color: theme.textSecondary }]}>{t('newTrip.budget.hint')}</Text>
      </View>
      {!solo && (
        <SegmentedControl
          label={t('newTrip.budget.mode')}
          options={[
            { value: 'shared', label: t('newTrip.budget.modeShared') },
            { value: 'individual', label: t('newTrip.budget.modeIndividual') },
          ]}
          value={mode}
          onChange={setMode}
        />
      )}
      {individual ? (
        [t('newTrip.budget.you'), ...friendNames].map((name, i) => {
          const text = i === 0 ? amountText : (friendAmountTexts[i - 1] ?? '');
          return (
            <View key={i} testID={`budget-field-${i}`} onLayout={(event) => (fieldY.current[i] = event.nativeEvent.layout.y)}>
              <AmountField
                label={name}
                amountText={text}
                currency={currency}
                error={errorFor(text)}
                onChangeText={(value) => (i === 0 ? setBudget({ amountText: value }) : setFriendAmount(i - 1, value))}
              />
            </View>
          );
        })
      ) : (
        <AmountField
          label={t(solo ? 'newTrip.budget.amountSolo' : 'newTrip.budget.amountShared')}
          amountText={amountText}
          currency={currency}
          error={errorFor(amountText)}
          onChangeText={(text) => setBudget({ amountText: text, friendAmountTexts: draft.friends.map(() => text) })}
        />
      )}
      <View style={{ gap: tokens.spacing[2] }}>
        <Text style={[scale.label, { color: theme.textSecondary }]}>{t('newTrip.budget.currency')}</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('newTrip.budget.currency')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: tokens.spacing[2] }}>
          {currencies.map((code) => (
            <Chip key={code} role="radio" label={code} selected={code === currency} onToggle={() => setBudget({ currency: code })} />
          ))}
        </View>
      </View>
      {result.success && (
        <View
          testID="budget-summary"
          style={{ backgroundColor: theme.surfaceSecondary, borderRadius: card.radius, padding: card.padding, gap: tokens.spacing[2] }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[3] }}>
            <View
              testID="budget-summary-icon"
              style={{ width: iconCircle.size, height: iconCircle.size, borderRadius: iconCircle.radius, backgroundColor: theme.primarySoft, alignItems: 'center', justifyContent: 'center' }}
            >
              <Wallet aria-hidden size={iconCircle.iconSize} strokeWidth={tokens.iconography.strokeWidth} color={theme.primary} />
            </View>
            <Text style={[scale.label, { color: theme.textSecondary }]}>{t('newTrip.budget.travellers', { count: travellers })}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: tokens.spacing[2] }}>
            <Text testID="budget-summary-total" style={[scale.numericLarge, { color: theme.textPrimary }]}>
              {money(dailyMinor.reduce((sum, amount) => sum + amount, 0) * days)}
            </Text>
            <Text style={[scale.body, { color: theme.textSecondary }]}>{t('newTrip.budget.forTrip')}</Text>
          </View>
          {!individual && (
            <Text testID="budget-summary-breakdown" style={[scale.caption, { color: theme.textSecondary, fontVariant: ['tabular-nums'] }]}>
              {t('newTrip.budget.breakdown', { amount: money(input.organizerDailyMinor), travellers, days: t('newTrip.summary.days', { count: days }) })}
            </Text>
          )}
          {individual &&
            [t('newTrip.budget.you'), ...friendNames].map((name, i) => (
              <Text key={i} style={[scale.body, { color: theme.textSecondary, fontVariant: ['tabular-nums'] }]}>
                {t('newTrip.budget.personTotal', { name, total: money(dailyMinor[i] * days) })}
              </Text>
            ))}
        </View>
      )}
    </WizardScreen>
  );
}
