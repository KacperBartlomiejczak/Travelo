import { Redirect, useRouter } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { ChevronRight, Plane, Plus, Users, Wallet, type LucideIcon } from 'lucide-react-native';
import { Fragment, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Avatar } from '@/components/Avatar';
import { Card } from '@/components/Card';
import { CoverPicker } from '@/components/CoverPicker';
import { IconButton } from '@/components/IconButton';
import { LayoverLabel } from '@/components/LayoverLabel';
import { TextField } from '@/components/TextField';
import { usePressScale } from '@/components/usePressScale';
import { FriendAlreadyAddedError, OwnFriendCodeError, UnknownFriendCodeError } from '@/data/errors';
import { toCreateTripInput, tripName, type SegmentDraft } from '@/features/trip-create/draft';
import { stepRoute, type WizardStep } from '@/features/trip-create/steps';
import { TripCreatedOverlay } from '@/features/trip-create/TripCreatedOverlay';
import { useTripDraft } from '@/features/trip-create/TripDraftContext';
import { WizardScreen } from '@/features/trip-create/WizardScreen';
import { useCreateTrip } from '@/hooks/useTrips';
import { destinationName } from '@/lib/airport-search';
import { formatDateRange, formatLocalShort } from '@/lib/date-time';
import { initialOf } from '@/lib/initial-of';
import { layoverMinutes } from '@/lib/layovers';
import { formatMoney } from '@/lib/money';
import { tripDayCount } from '@/lib/trip-days';
import { deriveTripDates } from '@/lib/trip-dates';
import { CreateTripInputSchema, TRIP_NAME_MAX_LENGTH, TripDetailsInputSchema } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

// Not shown anywhere; only lets the redirect guard ignore the name.
const GUARD_NAME = 'Trip';

const { scale } = tokens.typography;
const tabular = { fontVariant: ['tabular-nums' as const] };

// Step 4 — check everything, then save (D6, D38).
export default function SummaryStep() {
  const { draft, isComplete } = useTripDraft();
  const { i18n } = useTranslation();
  // Reached only through the earlier steps; an incomplete draft (e.g. a web deep link) starts over.
  // The name is entered and checked on this step (`save`), so the guard uses a valid stand-in: even the
  // default name can be too long (PKY → NLI is 61 characters).
  const withNameFromThisStep = { ...draft, name: GUARD_NAME };
  // Without outbound flights there is nothing to summarise, even after the trip was saved.
  if (draft.outbound.length === 0) return <Redirect href={stepRoute('flights')} />;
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
  // Back is blocked (not cancelling) while the trip saves, so the wizard cannot pop under a pending save (P26).
  usePreventRemove(createTrip.isPending, () => {});
  const locale = i18n.language;
  // The name error appears after the first "Utwórz podróż" and then follows every change.
  const [submitted, setSubmitted] = useState(false);
  // A gallery photo that could not be sent leaves the trip on a preset (trip-covers Q1); home says so.
  const [coverUploadFailed, setCoverUploadFailed] = useState(false);

  // Leave only after the guard knows the trip was saved (D38: no discard question), once the overlay has had its time (M10).
  function leave() {
    if (coverUploadFailed) router.dismissTo({ pathname: '/', params: { coverUploadFailed: '1' } });
    else router.dismissTo('/');
  }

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
  const text = (style: 'primary' | 'secondary') => [scale.body, { color: style === 'primary' ? theme.textPrimary : theme.textSecondary }];
  const directionLabel = [scale.label, { color: theme.textSecondary, marginTop: tokens.spacing[2] }];

  const goTo = (step: WizardStep) => router.dismissTo(stepRoute(step));

  // When the server refuses a friend code, the text says which one of the friends' problems it is (friend-invite D14);
  // the organizer fixes it through the change button on the travellers card. Anything else is the general save error.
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
          <Text style={[text('primary'), tabular]}>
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
    <View style={{ flex: 1 }}>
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
        <Text accessibilityRole="header" style={[scale.h2, { color: theme.textPrimary }]}>
          {t('newTrip.summary.heading')}
        </Text>

        <Card testID="summary-details">
          <Text accessibilityRole="header" style={[scale.h4, { color: theme.textPrimary }]}>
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

        <SummaryCard testID="summary-trip" title={destinationName(destination)} icon={Plane} heading onChange={() => goTo('flights')}>
          <Text style={[scale.bodyMedium, { color: theme.textPrimary }]}>
            {t('newTrip.summary.routeReturn', { from: draft.outbound[0].fromIata, to: destination })}
          </Text>
          <Text style={[text('secondary'), tabular]}>
            {t('newTrip.summary.dateLine', {
              range: formatDateRange(startDate, endDate, locale),
              days: t('newTrip.summary.days', { count: days }),
            })}
          </Text>
          {/* Extra space above each direction so outbound and return read as separate groups. */}
          <Text style={directionLabel}>{t('newTrip.flights.outbound')}</Text>
          {segmentLines(draft.outbound)}
          <Text style={directionLabel}>{t('newTrip.flights.return')}</Text>
          {segmentLines(draft.return)}
        </SummaryCard>

        <SummaryCard
          testID="summary-travellers"
          title={t('newTrip.summary.travellers', { count: travellers })}
          icon={Users}
          onChange={() => goTo(draft.companionCount > 0 ? 'friends' : 'flights')}
        >
          <Person name={t('newTrip.summary.you')} />
          {draft.friends.map((friend, index) => (
            <Person
              key={index}
              name={friend.displayName.trim()}
              meta={
                friend.interests.length > 0
                  ? friend.interests.map((interest) => t(`interests.${interest}`)).join(', ')
                  : t('newTrip.summary.noInterests')
              }
            />
          ))}
        </SummaryCard>

        <SummaryCard testID="summary-budget" title={t('newTrip.summary.budgetTitle')} icon={Wallet} onChange={() => goTo('budget')}>
          {individualBudget ? (
            dailyMinor.map((amount, i) => (
              <Text key={i} style={[text('primary'), tabular]}>
                {t('newTrip.summary.personDaily', { name: names[i], amount: money(amount) })}
              </Text>
            ))
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: tokens.spacing[2] }}>
              <Text style={[scale.numericLarge, { color: theme.textPrimary }]}>{money(budget.organizerDailyMinor)}</Text>
              <Text style={text('secondary')}>{t(travellers > 1 ? 'newTrip.summary.perPerson' : 'newTrip.summary.perDay')}</Text>
            </View>
          )}
          <Text style={[text('secondary'), tabular]}>{t(travellers > 1 ? 'newTrip.summary.totals' : 'newTrip.summary.soloTotal', { total })}</Text>
        </SummaryCard>
      </WizardScreen>
      {isComplete && <TripCreatedOverlay onDone={leave} />}
    </View>
  );
}

// One traveller row: avatar with the initial, then the name over the interests (mockup 2C; P3-a two-level hierarchy).
function Person({ name, meta }: { name: string; meta?: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[3] }}>
      <Avatar name={name} initial={initialOf(name)} size="md" />
      <View style={{ flexShrink: 1, gap: tokens.spacing[1] }}>
        <Text style={[scale.bodyMedium, { color: theme.textPrimary }]}>{name}</Text>
        {meta ? <Text style={[scale.caption, { color: theme.textSecondary }]}>{meta}</Text> : null}
      </View>
    </View>
  );
}

function SummaryCard({
  title,
  icon: Icon,
  heading = false,
  onChange,
  testID,
  children,
}: {
  title: string;
  icon: LucideIcon;
  heading?: boolean;
  onChange: () => void;
  testID: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { style: motionStyle, ...pressHandlers } = usePressScale(tokens.motion.press.card);
  return (
    // The whole tile edits its step (R11); screen readers use the chevron button, so the tile itself is not an element.
    <Animated.View style={motionStyle}>
      <Pressable accessible={false} onPress={onChange} {...pressHandlers}>
        <Card testID={testID}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacing[2] }}>
            <Icon
              testID="section-icon"
              size={tokens.iconography.size.sm}
              strokeWidth={tokens.iconography.strokeWidth}
              color={theme.icon}
              aria-hidden
            />
            <Text accessibilityRole="header" style={[heading ? scale.h3 : scale.h4, { color: theme.textPrimary, flex: 1 }]}>
              {title}
            </Text>
            <IconButton icon={ChevronRight} label={t('newTrip.summary.changeSection', { section: title })} onPress={onChange} />
          </View>
          {children}
        </Card>
      </Pressable>
    </Animated.View>
  );
}
