import { Redirect, useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Text, View } from 'react-native';

import { Card } from '@/components/Card';
import { CoverPicker } from '@/components/CoverPicker';
import { LayoverLabel } from '@/components/LayoverLabel';
import { TextButton } from '@/components/TextButton';
import { TextField } from '@/components/TextField';
import { FriendAlreadyAddedError, OwnFriendCodeError, UnknownFriendCodeError } from '@/data/errors';
import { toCreateTripInput, tripName, type SegmentDraft } from '@/features/trip-create/draft';
import { stepRoute, type WizardStep } from '@/features/trip-create/steps';
import { useTripDraft } from '@/features/trip-create/TripDraftContext';
import { WizardScreen } from '@/features/trip-create/WizardScreen';
import { useCreateTrip } from '@/hooks/useTrips';
import { destinationName } from '@/lib/airport-search';
import { formatDateRange, formatLocalShort } from '@/lib/date-time';
import { layoverMinutes } from '@/lib/layovers';
import { formatMoney } from '@/lib/money';
import { tripDayCount } from '@/lib/trip-days';
import { deriveTripDates } from '@/lib/trip-dates';
import { CreateTripInputSchema, TRIP_NAME_MAX_LENGTH, TripDetailsInputSchema } from '@/schemas';
import { tokens } from '@/theme/sunline/tokens';
import { useTheme } from '@/theme/sunline/useTheme';

// Not shown anywhere; only lets the redirect guard ignore the name.
const GUARD_NAME = 'Trip';

// Step 4 — check everything, then save (D6, D38).
export default function SummaryStep() {
  const { draft, isComplete } = useTripDraft();
  const { i18n } = useTranslation();
  // Reached only through the earlier steps; an incomplete draft (e.g. a web deep link) starts over.
  // The name is entered and checked on this step (`save`), so the guard uses a valid stand-in: even the
  // default name can be too long (PKY → NLI is 61 characters).
  const withNameFromThisStep = { ...draft, name: GUARD_NAME };
  if (!isComplete && !CreateTripInputSchema.safeParse(toCreateTripInput(withNameFromThisStep, i18n.language)).success) {
    return <Redirect href="/trips/new" />;
  }
  return <Summary />;
}

function Summary() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const { draft, setDraft, isComplete, complete } = useTripDraft();
  const createTrip = useCreateTrip();
  const locale = i18n.language;
  // The name error appears after the first "Utwórz podróż" and then follows every change.
  const [submitted, setSubmitted] = useState(false);
  // A gallery photo that could not be sent leaves the trip on a preset (trip-covers Q1); home says so.
  const [coverUploadFailed, setCoverUploadFailed] = useState(false);

  // Leave only after the guard knows the trip was saved (D38: no discard question).
  useEffect(() => {
    if (!isComplete) return;
    if (coverUploadFailed) router.dismissTo({ pathname: '/', params: { coverUploadFailed: '1' } });
    else router.dismissTo('/');
  }, [isComplete, coverUploadFailed, router]);

  const destination = draft.outbound[draft.outbound.length - 1].toIata;
  const { startDate, endDate } = deriveTripDates(draft);
  const days = tripDayCount(startDate, endDate);
  const travellers = draft.companionCount + 1;
  const input = toCreateTripInput(draft, locale);
  const { budget } = input;
  const money = (amountMinor: number) => formatMoney({ amountMinor, currency: budget.currency }, locale);
  const individualBudget = travellers > 1 && budget.mode === 'individual';
  const dailyMinor = [budget.organizerDailyMinor, ...budget.friendDailyMinor];
  const names = [t('newTrip.summary.you'), ...draft.friends.map((friend) => friend.displayName.trim())];
  const total = money(dailyMinor.reduce((sum, amount) => sum + amount, 0) * days);
  const details = TripDetailsInputSchema.safeParse(input.details);
  const nameError = submitted && !details.success ? details.error.issues[0].message : undefined;
  const text = (style: 'primary' | 'secondary') => [tokens.typography.styles.bodyMD, { color: theme.text[style] }];

  const goTo = (step: WizardStep) => router.dismissTo(stepRoute(step));

  // When the server refuses a friend code, the text says which one of the friends' problems it is (friend-invite D14);
  // the organizer fixes it through "Zmień" on the travellers card. Anything else is the general save error.
  function saveErrorText(error: unknown): string {
    if (error instanceof OwnFriendCodeError) return t('newTrip.friends.codeOwn');
    if (error instanceof UnknownFriendCodeError) return t('newTrip.friends.codeUnknown');
    if (error instanceof FriendAlreadyAddedError) return t('newTrip.friends.codeDuplicate');
    return t('newTrip.summary.saveError');
  }

  function save() {
    setSubmitted(true);
    if (!details.success) {
      AccessibilityInfo.announceForAccessibility(t('newTrip.fixErrors'));
      return;
    }
    createTrip.mutate(input, {
      onSuccess: (trip) => {
        setCoverUploadFailed(input.details.coverImageUri.startsWith('file://') && trip.coverImageUri.startsWith('preset:'));
        complete();
      },
      // The message is also shown above the button; VoiceOver needs it announced.
      onError: (error) => AccessibilityInfo.announceForAccessibility(saveErrorText(error)),
    });
  }

  function segmentLines(segments: SegmentDraft[]) {
    return segments.map((segment, index) => {
      const previous = segments[index - 1];
      const layover = previous ? layoverMinutes(previous, segment) : null;
      return (
        <Fragment key={segment.key}>
          {previous && layover !== null && <LayoverLabel minutes={layover} airportIata={previous.toIata} />}
          <Text style={text('primary')}>
            {t('newTrip.summary.segment', {
              from: segment.fromIata,
              departAt: formatLocalShort(segment.departAt, locale),
              to: segment.toIata,
              arriveAt: formatLocalShort(segment.arriveAt, locale),
            })}
          </Text>
        </Fragment>
      );
    });
  }

  return (
    <WizardScreen
      step="summary"
      action={{
        label: t('newTrip.summary.create'),
        icon: Plus,
        onPress: save,
        loading: createTrip.isPending,
        error: createTrip.isError ? saveErrorText(createTrip.error) : undefined,
      }}
    >
      <Text accessibilityRole="header" style={[tokens.typography.styles.headingLG, { color: theme.text.primary }]}>
        {t('newTrip.summary.heading')}
      </Text>

      <Card testID="summary-details">
        <Text accessibilityRole="header" style={[tokens.typography.styles.labelLG, { color: theme.text.primary }]}>
          {t('newTrip.summary.detailsTitle')}
        </Text>
        <TextField
          label={t('newTrip.summary.name')}
          value={tripName(draft)}
          onChangeText={(name) => setDraft((current) => ({ ...current, name }))}
          maxLength={TRIP_NAME_MAX_LENGTH}
          error={nameError ? t(nameError, { max: TRIP_NAME_MAX_LENGTH }) : undefined}
        />
        <CoverPicker value={draft.coverImageUri} onChange={(coverImageUri) => setDraft((current) => ({ ...current, coverImageUri }))} />
      </Card>

      <SummaryCard testID="summary-trip" title={destinationName(destination)} heading onChange={() => goTo('flights')}>
        <Text style={text('secondary')}>
          {t('newTrip.summary.dateLine', {
            range: formatDateRange(startDate, endDate, locale),
            days: t('newTrip.summary.days', { count: days }),
          })}
        </Text>
        {/* Extra space above each direction so outbound and return read as separate groups. */}
        <Text style={[tokens.typography.styles.labelMD, { color: theme.text.primary, marginTop: tokens.spacing[2] }]}>
          {t('newTrip.flights.outbound')}
        </Text>
        {segmentLines(draft.outbound)}
        <Text style={[tokens.typography.styles.labelMD, { color: theme.text.primary, marginTop: tokens.spacing[2] }]}>
          {t('newTrip.flights.return')}
        </Text>
        {segmentLines(draft.return)}
      </SummaryCard>

      <SummaryCard
        testID="summary-travellers"
        title={t('newTrip.summary.travellers', { count: travellers })}
        onChange={() => goTo(draft.companionCount > 0 ? 'friends' : 'flights')}
      >
        <Text style={text('primary')}>{t('newTrip.summary.you')}</Text>
        {draft.friends.map((friend, index) => (
          <Text key={index} style={text('primary')}>
            {friend.interests.length > 0
              ? t('newTrip.summary.friendInterests', {
                  name: friend.displayName.trim(),
                  interests: friend.interests.map((interest) => t(`interests.${interest}`)).join(', '),
                })
              : t('newTrip.summary.friendNoInterests', { name: friend.displayName.trim() })}
          </Text>
        ))}
      </SummaryCard>

      <SummaryCard testID="summary-budget" title={t('newTrip.summary.budgetTitle')} onChange={() => goTo('budget')}>
        {individualBudget ? (
          dailyMinor.map((amount, i) => (
            <Text key={i} style={text('primary')}>
              {t('newTrip.summary.personDaily', { name: names[i], amount: money(amount) })}
            </Text>
          ))
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: tokens.spacing[2] }}>
            <Text style={[tokens.typography.styles.moneyLG, { color: theme.text.primary }]}>{money(budget.organizerDailyMinor)}</Text>
            <Text style={text('secondary')}>{t(travellers > 1 ? 'newTrip.summary.perPerson' : 'newTrip.summary.perDay')}</Text>
          </View>
        )}
        <Text style={text('secondary')}>{t(travellers > 1 ? 'newTrip.summary.totals' : 'newTrip.summary.soloTotal', { total })}</Text>
      </SummaryCard>
    </WizardScreen>
  );
}

function SummaryCard({
  title,
  heading = false,
  onChange,
  testID,
  children,
}: {
  title: string;
  heading?: boolean;
  onChange: () => void;
  testID: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Card testID={testID}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacing[2] }}>
        <Text
          accessibilityRole="header"
          style={[heading ? tokens.typography.styles.headingSM : tokens.typography.styles.labelLG, { color: theme.text.primary, flexShrink: 1 }]}
        >
          {title}
        </Text>
        <TextButton
          variant="ghost"
          label={t('newTrip.summary.change')}
          accessibilityLabel={t('newTrip.summary.changeSection', { section: title })}
          onPress={onChange}
        />
      </View>
      {children}
    </Card>
  );
}
