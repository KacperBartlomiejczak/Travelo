import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused } from 'expo-router';
import { CircleAlert, Sparkles } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { AIButton } from '@/components/AIButton';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { OfflineBanner } from '@/components/OfflineBanner';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { Snackbar } from '@/components/Snackbar';
import { TextButton } from '@/components/TextButton';
import { TripPlanCallError } from '@/data/trip-plan';
import { useGenerateTripPlan } from '@/hooks/useGenerateTripPlan';
import { planPlaceIds, usePlaceDetails } from '@/hooks/usePlaceDetails';
import { replanErrorCode, useReplanDay } from '@/hooks/useReplanDay';
import { useIsTripOwner, useMyProfile } from '@/hooks/useProfile';
import { useRevenueCatPresenter } from '@/hooks/useRevenueCatPresenter';
import { useTripPlan } from '@/hooks/useTripPlan';
import { findAirport } from '@/lib/airport-search';
import { planPeopleView } from '@/lib/plan-people-view';
import { slotsFrom } from '@/lib/replan-slots';
import { deviceToday } from '@/lib/trip-sections';
import { useIsOffline } from '@/providers/BudgetSync';
import { useIsPro } from '@/providers/Purchases';
import { PLANS_PER_DAY, type GenerateTripPlanRequest, type PlanPersonRef, type PlanSlot, type TripMember, type TripSummary } from '@/schemas';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { PlanGenerating } from './PlanGenerating';
import { PlanResult } from './PlanResult';
import { PlanWizard } from './PlanWizard';
import { ReplanDaySheet } from './ReplanDaySheet';

const { spacing, typography, iconography } = tokens;

// The "Plan" side of the Plan tab (ai-trip-plan step 9): load the saved plan, or let the owner generate one.
type Props = {
  trip: Pick<TripSummary, 'id' | 'ownerId' | 'destination'>;
  members: Pick<TripMember, 'id' | 'userId' | 'displayName'>[];
  /** The organizer's nick when the viewer is a linked member (friend-invite D4). */
  organizerUsername?: string;
  /** True while PlanWizard or PlanGenerating is shown, so PlanScreen hides its header and Plan/Discover switch (D31). */
  onHideHeaderChange?: (hidden: boolean) => void;
};

export function TripPlanSide({ trip, members, organizerUsername, onHideHeaderChange }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const focused = useIsFocused();
  const offline = useIsOffline();
  const owner = useIsTripOwner(trip.ownerId);
  const me = useMyProfile().data?.profile;
  const locale = i18n.language.startsWith('pl') ? 'pl' : 'en';
  const plan = useTripPlan(trip.id);
  const details = usePlaceDetails(plan.data ? planPlaceIds(plan.data) : [], locale);
  const generate = useGenerateTripPlan(trip.id);
  const [wizard, setWizard] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [lastRequest, setLastRequest] = useState<GenerateTripPlanRequest | null>(null);
  const isPro = useIsPro();
  const replan = useReplanDay(trip.id);
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const { presentPaywall } = useRevenueCatPresenter(setSnackbar);
  // Slots and date are fixed when the sheet opens (D2), so a clock tick mid-flow does not change the request.
  const [replanFrom, setReplanFrom] = useState<{ date: string; slots: PlanSlot[] } | null>(null);
  const destination = findAirport(trip.destination);
  const canGenerate = owner && !offline && !!destination;
  const hideHeader = generate.isPending || (wizard && !!destination);

  useEffect(() => {
    onHideHeaderChange?.(hideHeader);
    return () => onHideHeaderChange?.(false);
  }, [hideHeader, onHideHeaderChange]);

  const message = (text: string, alert = false) => (
    <Text accessibilityRole={alert ? 'alert' : undefined} style={[typography.scale.body, { color: theme.textPrimary }]}>
      {text}
    </Text>
  );
  const failure = (text: string, retry: () => void, retryLabel = t('plan.side.retry')) => (
    <View style={{ gap: spacing[2], alignItems: 'flex-start' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[1] }}>
        <CircleAlert size={iconography.size.xs} strokeWidth={iconography.strokeWidth} color={semantic.error[theme.mode]} aria-hidden />
        <Text style={[typography.scale.body, { color: theme.textPrimary, flexShrink: 1 }]}>{text}</Text>
      </View>
      <TextButton variant="secondary" label={retryLabel} onPress={retry} />
    </View>
  );
  const skeleton = (
    <View
      testID="plan-side-loading-skeleton"
      accessible
      accessibilityLabel={t('plan.side.loading')}
      accessibilityState={{ busy: true }}
      style={{ gap: spacing[3] }}
    >
      <SkeletonBlock width="100%" height={spacing[10]} />
      <SkeletonBlock width="100%" height={spacing[10]} />
    </View>
  );
  const openWizard = () => {
    generate.reset();
    setWizard(true);
  };

  const resolvePeople = (forPeople: readonly PlanPersonRef[]) =>
    planPeopleView(forPeople, {
      ownerId: trip.ownerId,
      organizerName: (owner ? me?.username : organizerUsername) ?? t('home.organizerUnknown'),
      members,
      myUserId: me?.id ?? null,
      myPhotoUri: me?.avatarUrl,
    });
  const upgrade = () => void presentPaywall();
  const openReplan = () => {
    replan.propose.reset();
    replan.apply.reset();
    const now = new Date();
    setReplanFrom({ date: deviceToday(now), slots: slotsFrom(now) });
  };
  const closeReplan = () => {
    setReplanFrom(null);
    replan.propose.reset();
    replan.apply.reset();
  };
  const replanError = replan.propose.error instanceof TripPlanCallError ? replanErrorCode(replan.propose.error.kind) : replan.propose.isError ? 'generic' : null;

  const kind = generate.error instanceof TripPlanCallError ? generate.error.kind : 'failed';
  const errorText =
    kind === 'limit_reached'
      ? t('plan.error.limit', { count: PLANS_PER_DAY })
      : kind === 'no_places'
        ? t('plan.error.noPlaces')
        : kind === 'offline'
          ? t('plan.error.offline')
          : t('plan.error.title');
  // Shown alone when there is no saved plan, above the plan when a regeneration failed (DESIGN §9.4, §12 #8).
  const errorPanel = (
    <View style={{ gap: spacing[2], alignItems: 'flex-start' }}>
      {kind === 'limit_reached' ? message(errorText, true) : failure(errorText, () => (lastRequest ? generate.mutate(lastRequest) : openWizard()), t('plan.error.retry'))}
      <TextButton variant="ghost" label={t('plan.error.cancel')} onPress={() => generate.reset()} />
    </View>
  );

  let body;
  if (generate.isPending) {
    body = <PlanGenerating />;
  } else if (wizard && destination) {
    body = (
      <PlanWizard
        tripId={trip.id}
        destination={destination}
        backActive={focused}
        onCancel={() => setWizard(false)}
        onSubmit={(request) => {
          setWizard(false);
          setLastRequest(request);
          generate.mutate(request);
        }}
      />
    );
  } else if (generate.isError && !plan.data) {
    body = errorPanel;
  } else if (offline) {
    body = message(t('plan.side.needsInternet'));
  } else if (plan.isPending) {
    body = skeleton;
  } else if (plan.isError) {
    body = failure(t('plan.side.loadError'), () => void plan.refetch());
  } else if (plan.data) {
    // Existing details win over an error, so a failed background refresh keeps the plan (without links).
    body = details.isError && !details.data
      ? details.error instanceof TripPlanCallError && details.error.kind === 'limit_reached'
        ? message(t('plan.side.detailsLimit'), true)
        : failure(t('plan.side.detailsError'), () => void details.refetch())
      : details.data
        ? <PlanResult
            plan={plan.data}
            places={details.data}
            cityName={(iata) => findAirport(iata)?.city ?? iata}
            resolvePeople={resolvePeople}
            canRegenerate={canGenerate}
            onRegenerate={() => setConfirmReplace(true)}
            isPro={isPro}
            onOpenReplan={owner ? openReplan : undefined}
            onUpgrade={upgrade}
            isOffline={offline}
          />
        : skeleton;
  } else {
    const surface = tokens.aiGradients.surface[theme.mode];
    body = owner ? (
      <View testID="plan-side-empty" style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: spacing[3] }}>
        <LinearGradient
          testID="plan-side-empty-icon"
          colors={[...surface.colors]}
          locations={[...surface.locations]}
          start={surface.start}
          end={surface.end}
          style={{
            width: tokens.components.fab.size,
            height: tokens.components.fab.size,
            borderRadius: tokens.radii.pill,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Sparkles
            size={iconography.size.lg}
            strokeWidth={iconography.strokeWidth}
            color={tokens.aiGradients.signature.colors[0]}
            aria-hidden
          />
        </LinearGradient>
        <Text accessibilityRole="header" style={[typography.scale.h3, { color: theme.textPrimary, textAlign: 'center' }]}>
          {t('plan.side.emptyTitle')}
        </Text>
        <Text style={[typography.scale.body, { color: theme.textSecondary, textAlign: 'center' }]}>
          {t('plan.side.emptyDescription')}
        </Text>
      </View>
    ) : (
      message(t('plan.side.friendEmpty'))
    );
  }

  // Always the same tree shape, so PlanResult stays mounted when the error shows or is dismissed (no replayed entry animation).
  const inlineError = generate.isError && plan.data && !wizard && !generate.isPending ? errorPanel : null;

  const noPlan = offline || (!plan.data && !plan.isError && !plan.isPending);
  return (
    <View testID="plan-side" style={{ flex: 1 }}>
      <View style={{ flex: 1, gap: spacing[4] }}>
        {inlineError}
        <View style={{ flex: 1 }}>{body}</View>
      </View>
      {/* P36-a: offline banner at the bottom, directly above the main action; A11: 12 dp above it, like Home and Expenses. */}
      {offline && (
        <View testID="plan-side-offline-slot" style={{ paddingTop: spacing[3] }}>
          <OfflineBanner />
        </View>
      )}
      {owner && !!destination && noPlan && !wizard && !generate.isPending && !generate.isError && (
        <View testID="plan-side-action-slot" style={{ paddingTop: spacing[4] }}>
          <AIButton label={t('plan.side.emptyAction')} disabled={!canGenerate} onPress={openWizard} />
        </View>
      )}
      {replanFrom && (
        <ReplanDaySheet
          visible
          onClose={closeReplan}
          slots={replanFrom.slots}
          status={replan.apply.isPending ? 'applying' : replan.propose.isPending ? 'loading' : replan.propose.data ? 'preview' : 'form'}
          items={replan.propose.data?.items}
          places={replan.propose.data?.places}
          resolvePeople={resolvePeople}
          isOffline={offline}
          errorCode={replanError}
          applyError={replan.apply.isError}
          onPropose={({ reasons, otherText }) =>
            replan.propose.mutate({ action: 'propose', tripId: trip.id, date: replanFrom.date, fromSlot: replanFrom.slots[0]!, reasons, otherText, locale })
          }
          onApply={() => replan.propose.data && replan.apply.mutate({ action: 'apply', tripId: trip.id, draftId: replan.propose.data.draftId }, { onSuccess: closeReplan })}
          onUpgrade={upgrade}
        />
      )}
      <Snackbar message={snackbar} onHide={() => setSnackbar(null)} />
      <ConfirmDialog
        visible={confirmReplace}
        title={t('plan.side.replaceTitle')}
        message={t('plan.side.replaceMessage')}
        destructive
        confirmLabel={t('plan.side.replaceConfirm')}
        cancelLabel={t('plan.side.replaceCancel')}
        onCancel={() => setConfirmReplace(false)}
        onConfirm={() => {
          setConfirmReplace(false);
          openWizard();
        }}
      />
    </View>
  );
}
