import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused } from 'expo-router';
import { CircleAlert, Sparkles, Users } from 'lucide-react-native';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AIButton } from '@/components/AIButton';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { OfflineBanner } from '@/components/OfflineBanner';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { Snackbar } from '@/components/Snackbar';
import { TextButton } from '@/components/TextButton';
import { TripPlanCallError, TripPlanPlaceUnavailableError, TripPlanTownUnavailableError } from '@/data/trip-plan';
import { ProPaywall } from '@/features/pro/ProPaywall';
import { useGenerateTripPlan } from '@/hooks/useGenerateTripPlan';
import { planPlaceIds, usePlaceDetails } from '@/hooks/usePlaceDetails';
import { usePlaceLocations } from '@/hooks/usePlaceLocations';
import { replanErrorCode, useReplanDay } from '@/hooks/useReplanDay';
import { usePlanChangeRequests } from '@/hooks/usePlanChangeRequests';
import { useIsTripOwner, useMyProfile } from '@/hooks/useProfile';
import { useToday } from '@/hooks/useToday';
import { useTripPlan } from '@/hooks/useTripPlan';
import { useTripPro } from '@/hooks/useTripPro';
import { findAirport } from '@/lib/airport-search';
import { toLocale } from '@/lib/app-locale';
import { planPeopleView } from '@/lib/plan-people-view';
import { slotsFrom } from '@/lib/replan-slots';
import { tripDayCount } from '@/lib/trip-days';
import { deviceToday } from '@/lib/trip-sections';
import { useIsOffline } from '@/providers/BudgetSync';
import { MAX_PLAN_DAYS, PLANS_PER_DAY, type GenerateTripPlanRequest, type PlanChangeTarget, type PlanPersonRef, type PlanSlot, type TripMember, type TripSummary } from '@/schemas';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { adjustStatuses } from './AdjustEntry';
import { AdjustPlanSheet } from './AdjustPlanSheet';
import { ChangeRequestsSheet } from './ChangeRequestsSheet';
import { PlanGenerating } from './PlanGenerating';
import { PlanResult } from './PlanResult';
import { PlanWizard, type PlanWizardChoices } from './PlanWizard';
import { ReplanDaySheet } from './ReplanDaySheet';
import { formatSavedAt } from './saved-at';
import { selectedPlaces, type PlacePick } from './selectedPlaces';

const { spacing, typography, iconography } = tokens;

// The "Plan" side of the Plan tab (ai-trip-plan step 9): load the saved plan, or let the owner generate one.
type Props = {
  trip: Pick<TripSummary, 'id' | 'ownerId' | 'destination' | 'startDate' | 'endDate'>;
  members: Pick<TripMember, 'id' | 'userId' | 'displayName'>[];
  /** The organizer's nick when the viewer is a linked member (friend-invite D4). */
  organizerUsername?: string;
  /** True while PlanWizard or PlanGenerating is shown, so PlanScreen hides its header and Plan/Discover switch (D31). */
  onHideHeaderChange?: (hidden: boolean) => void;
  /** Places to recalculate the plan with (plan-offline step 10c); taken once. */
  recalculate?: string[] | null;
  onRecalculateTaken?: () => void;
  /** These places went into a new plan. */
  onPlacesUsed?: (tripId: string, placeIds: string[]) => void;
  /** Back to the list of selected places. */
  onShowPlaces?: () => void;
  /** The organizer's Discover picks. */
  picks?: PlacePick[];
};

export function TripPlanSide({ trip, members, organizerUsername, onHideHeaderChange, recalculate, onRecalculateTaken, onPlacesUsed, onShowPlaces, picks = [] }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const offline = useIsOffline();
  const owner = useIsTripOwner(trip.ownerId);
  const me = useMyProfile().data?.profile;
  const locale = toLocale(i18n.language);
  const plan = useTripPlan(trip.id);
  const placeIds = plan.data ? planPlaceIds(plan.data) : [];
  const details = usePlaceDetails(placeIds, locale);
  const locations = usePlaceLocations(placeIds).data;
  const detailsKind = details.error instanceof TripPlanCallError ? details.error.kind : null;
  const [memory, setMemory] = useState({ numbered: false, offlineErrors: 0, offlineRead: 0 });
  // Numbered places (D2): names missing because of being offline. Once shown they stay until the names arrive, so a reload
  // after a reconnect never swaps the plan for a skeleton or an error. A trip change remounts this component (key).
  const numbered = !!plan.data && !details.data && (memory.numbered || (details.isError ? detailsKind === 'offline' : offline));
  // Names failed with the phone online (a failure from the offline time does not count), also while a retry runs.
  const offlineErrors = offline ? details.errorUpdateCount : memory.offlineErrors;
  const namesUnreachable = !offline && numbered && details.errorUpdateCount > offlineErrors && (!details.isError || detailsKind === 'offline');
  // The plan read that was current while offline: until a newer one settles after a reconnect, nothing has failed yet.
  const lastRead = Math.max(plan.dataUpdatedAt, plan.errorUpdatedAt);
  const offlineRead = offline ? lastRead : memory.offlineRead;
  const reloading = !offline && lastRead === offlineRead;
  if (numbered !== memory.numbered || offlineErrors !== memory.offlineErrors || offlineRead !== memory.offlineRead) setMemory({ numbered, offlineErrors, offlineRead });
  // Offline, or the server cannot be reached: nothing that needs it is offered.
  const cutOff = offline || !!plan.data?.fromCopy || namesUnreachable;
  const unreachable = plan.error instanceof TripPlanCallError && plan.error.kind === 'offline';
  // A plan query refused by the server hides the copy; only "cannot reach it" keeps the plan.
  const loadFailed = plan.isError && !(plan.data && unreachable);
  const generate = useGenerateTripPlan(trip.id);
  const [wizard, setWizard] = useState(false);
  const [wizardPlaces, setWizardPlaces] = useState<string[]>([]);
  // The last form's choices, in memory only: Google's terms forbid storing place names. Only "Change settings" reopens the form with them.
  // A recalculation from the saved settings replaces them with those settings, keeping only the towns whose ids it saved.
  const [choices, setChoices] = useState<PlanWizardChoices | undefined>();
  const [wizardInitial, setWizardInitial] = useState<PlanWizardChoices | undefined>();
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [lastRequest, setLastRequest] = useState<GenerateTripPlanRequest | null>(null);
  // Locked only when the trip is known to be free: while unknown the action goes on and the server's pro_required opens the sheet.
  const isPro = useTripPro(trip.id) !== 'free';
  const replan = useReplanDay(trip.id);
  const [snackbar, setSnackbar] = useState<string | null>(null);
  // Whether the PRO sheet is open, and whether a sheet was open at that moment: it renders inside that sheet (iOS cannot show two
  // sibling modals), so it is closed when that sheet goes.
  const [proIn, setProIn] = useState<boolean | null>(null);
  // Slots and date are fixed when the sheet opens (D2), so a clock tick mid-flow does not change the request.
  const [replanFrom, setReplanFrom] = useState<{ date: string; slots: PlanSlot[] } | null>(null);
  // A friend sees statuses on the plan; the organizer gets the pending proposals in a sheet.
  const changes = usePlanChangeRequests(trip.id);
  // Without a plan only proposals of new places can be decided.
  const proposals = (changes.data ?? [])
    .filter((r) => r.status === 'pending' && (!!plan.data || r.target.kind === 'place'))
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const [reviewing, setReviewing] = useState(false);
  // Coming back to the tab reads the list again; the first mount already does.
  const wasFocused = useRef(focused);
  const refetchChanges = changes.refetch;
  useEffect(() => {
    if (focused && !wasFocused.current) void refetchChanges({ cancelRefetch: false });
    wasFocused.current = focused;
  }, [focused, refetchChanges]);
  const [adjusting, setAdjusting] = useState<Exclude<PlanChangeTarget, { kind: 'place' }> | null>(null);
  const sheetOpen = !!replanFrom || !!adjusting || reviewing;
  if (proIn !== null && proIn !== sheetOpen) setProIn(null);
  const proSheet = <ProPaywall tripId={trip.id} visible={proIn !== null} onClose={() => setProIn(null)} />;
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
  const failure = (text: string, retry: () => void, retryLabel = t('plan.side.retry'), alert = false) => (
    <View style={{ gap: spacing[2], alignItems: 'flex-start' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[1] }}>
        <CircleAlert size={iconography.size.xs} strokeWidth={iconography.strokeWidth} color={semantic.error[theme.mode]} aria-hidden />
        <Text accessibilityRole={alert ? 'alert' : undefined} style={[typography.scale.body, { color: theme.textPrimary, flexShrink: 1 }]}>
          {text}
        </Text>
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
  const openWizard = (placeIds: string[] = [], initial?: PlanWizardChoices) => {
    generate.reset();
    setWizardPlaces(placeIds);
    setWizardInitial(initial);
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
  const upgrade = () => setProIn(sheetOpen);
  // `mutateAsync` also settles after this screen is gone (trip switched), so used picks are still cleared.
  const start = (request: GenerateTripPlanRequest) => {
    setLastRequest(request);
    const first = !plan.data;
    generate.mutateAsync(request).then(
      () => {
        if (!request.requiredPlaceIds?.length) return;
        onPlacesUsed?.(request.tripId, request.requiredPlaceIds);
        setSnackbar(t(first ? 'plan.places.ready' : 'plan.places.done'));
      },
      (error: unknown) => {
        if (error instanceof TripPlanCallError && error.kind === 'pro_required') upgrade();
      },
    );
  };
  const takeRecalculation = useEffectEvent((placeIds: string[]) => {
    onRecalculateTaken?.();
    const settings = plan.data?.settings;
    if (!isPro) upgrade();
    else if (settings) {
      setChoices({
        scope: settings.scope.kind,
        radiusKm: settings.scope.kind === 'nearby' ? settings.scope.radiusKm : 100,
        cities: settings.extraCities.flatMap((iata) => findAirport(iata) ?? []),
        towns: (choices?.towns ?? []).filter((town) => settings.townPlaceIds?.includes(town.placeId)),
        preferences: settings.preferences,
      });
      start({ tripId: trip.id, ...settings, locale, requiredPlaceIds: placeIds });
    } else openWizard(placeIds);
  });
  useEffect(() => {
    if (!recalculate || plan.isPending) return;
    // Outside the effect body: taking it changes state.
    const timer = setTimeout(() => takeRecalculation(recalculate));
    return () => clearTimeout(timer);
  }, [recalculate, plan.isPending]);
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
  const doesNotFit = generate.error instanceof TripPlanPlaceUnavailableError;
  const townFails = generate.error instanceof TripPlanTownUnavailableError;
  const errorText = townFails
    ? t('plan.error.townUnavailable')
    : doesNotFit
      ? t('plan.places.doesNotFit')
      : kind === 'limit_reached'
        ? t('plan.error.limit', { count: PLANS_PER_DAY })
        : kind === 'trip_too_long'
          ? t('plan.error.tripTooLong', { max: MAX_PLAN_DAYS })
          : kind === 'no_places'
            ? t('plan.error.noPlaces')
            : kind === 'offline'
              ? t('plan.error.offline')
              : t('plan.error.title');
  // Shown alone when there is no saved plan, above the plan when a regeneration failed (DESIGN §9.4, §12 #8).
  const errorPanel = (
    <View style={{ gap: spacing[2], alignItems: 'flex-start' }}>
      {kind === 'limit_reached' || kind === 'trip_too_long'
        ? message(errorText, true)
        : townFails
          ? // The same towns would fail again: back to the form, with the places picked before.
            failure(errorText, () => openWizard(lastRequest?.requiredPlaceIds ?? [], choices), t('plan.error.changeSettings'), true)
          : doesNotFit
            ? // The same list would fail again: back to it instead of a retry.
              failure(
                errorText,
                () => {
                  generate.reset();
                  onShowPlaces?.();
                },
                t('plan.places.backToList'),
                true,
              )
            : failure(errorText, () => (lastRequest ? start(lastRequest) : openWizard()), t('plan.error.retry'), true)}
      <TextButton variant="ghost" label={t('plan.error.cancel')} onPress={() => generate.reset()} />
    </View>
  );

  const detailsFailure =
    detailsKind === 'limit_reached'
      ? message(t('plan.side.detailsLimit'), true)
      : failure(t('plan.side.detailsError'), () => void details.refetch());

  let body;
  if (generate.isPending) {
    body = <PlanGenerating />;
  } else if (wizard && destination) {
    body = (
      <PlanWizard
        tripId={trip.id}
        destination={destination}
        backActive={focused}
        requiredPlaceIds={wizardPlaces}
        initial={wizardInitial}
        onChoices={setChoices}
        isPro={isPro}
        onUpgrade={upgrade}
        tripDays={tripDayCount(trip.startDate, trip.endDate)}
        // Mirrors PlanScreen's top padding (the form is the first thing under it); change them together.
        keyboardOffset={insets.top + spacing[4]}
        onCancel={() => setWizard(false)}
        onSubmit={(request) => {
          setWizard(false);
          start(request);
        }}
      />
    );
  } else if (generate.isError && !plan.data) {
    body = errorPanel;
  } else if (offline && !plan.data && !plan.isPending) {
    body = message(t('plan.side.needsInternet'));
  } else if (plan.isPending) {
    body = skeleton;
  } else if (loadFailed) {
    body = failure(t('plan.side.loadError'), () => void plan.refetch());
  } else if (plan.data) {
    // Existing details win over an error, so a failed background refresh keeps the plan (without links).
    body = details.isError && !details.data && !numbered
      ? detailsFailure
      : details.data || numbered
        ? <PlanResult
            plan={plan.data}
            today={today}
            places={details.data ?? {}}
            locations={locations}
            unnamed={numbered}
            cityName={(iata) => findAirport(iata)?.city ?? iata}
            resolvePeople={resolvePeople}
            isViewer={(ref) => (ref === 'owner' ? owner : !!me && members.some((m) => m.id === ref && m.userId === me.id))}
            canRegenerate={canGenerate && !cutOff}
            onRegenerate={() => setConfirmReplace(true)}
            isPro={isPro}
            onOpenReplan={owner ? openReplan : undefined}
            onUpgrade={upgrade}
            isOffline={cutOff}
            adjust={{
              locked: owner && !isPro,
              statuses: owner ? undefined : adjustStatuses(changes.data ?? []),
              onOpen: (target) => (owner && !isPro ? upgrade() : setAdjusting(target)),
            }}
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

  const showsPlan = !!plan.data && !loadFailed && (!!details.data || numbered) && !wizard && !generate.isPending;
  const showsBanner = offline || (showsPlan && cutOff);
  const serverUnreachable = !offline && !reloading && showsBanner;
  // A numbered plan stays on screen when the names then fail for another reason: the message goes above it.
  const namesError = showsPlan && numbered && details.isError && detailsKind !== 'offline' ? detailsFailure : null;
  // The default text promises a sync, so a shown plan gets its own wording, with the time its copy was saved (D17).
  let bannerText: string | undefined;
  if (showsPlan) {
    const saved = plan.data?.savedAt ? formatSavedAt(plan.data.savedAt, locale, new Date(`${today}T12:00`)) : null;
    const savedText = saved && (saved.today ? t('plan.side.savedToday', { time: saved.when }) : t('plan.side.savedOn', { date: saved.when }));
    bannerText = [serverUnreachable ? t('plan.side.unreachableSaved') : t('plan.side.offlineSaved'), savedText].filter(Boolean).join(' ');
  }
  const retryServer = () => {
    void plan.refetch();
    if (details.isError) void details.refetch();
  };

  // A list already read stays through a failed refresh; only a first load that failed is said.
  const proposalsEntry = !(owner && !cutOff && !wizard && !generate.isPending && (showsPlan || plan.data === null)) ? null : proposals.length > 0 ? (
    <TextButton variant="secondary" icon={Users} label={t('plan.requests.entry', { n: proposals.length })} onPress={() => setReviewing(true)} />
  ) : changes.isError && !changes.data ? (
    failure(t('plan.requests.loadError'), () => void changes.refetch())
  ) : null;

  // With PRO and places selected (or not known yet) the bar is the only way to a first plan, so none are left behind (D15).
  // Without PRO the free first plan stays open and the places keep waiting. `isLoading` is false for a read that is not running.
  const mayHoldPlaces = owner && isPro && ((!offline && changes.isLoading) || selectedPlaces(changes.data ?? [], [], picks).length > 0);
  const noPlan = !plan.data && (offline || (!plan.isError && !plan.isPending));
  return (
    <View testID="plan-side" style={{ flex: 1 }}>
      <View style={{ flex: 1, gap: spacing[4] }}>
        {inlineError}
        {namesError}
        {proposalsEntry}
        <View style={{ flex: 1 }}>{body}</View>
      </View>
      {/* P36-a: offline banner at the bottom, directly above the main action; A11: 12 dp above it, like Home and Expenses. */}
      {showsBanner && (
        <View testID="plan-side-offline-slot" style={{ paddingTop: spacing[3], gap: spacing[2] }}>
          <OfflineBanner text={bannerText} />
          {serverUnreachable && (
            <View style={{ alignItems: 'flex-start' }}>
              <TextButton variant="secondary" label={t('plan.side.retry')} loading={plan.isFetching || details.isFetching} onPress={retryServer} />
            </View>
          )}
        </View>
      )}
      {owner && !!destination && noPlan && !mayHoldPlaces && !wizard && !generate.isPending && !generate.isError && (
        <View testID="plan-side-action-slot" style={{ paddingTop: spacing[4] }}>
          <AIButton label={t('plan.side.emptyAction')} disabled={!canGenerate} onPress={() => openWizard()} />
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
          isOffline={cutOff}
          errorCode={replanError}
          applyError={replan.apply.isError}
          proSheet={proSheet}
          onPropose={({ reasons, otherText }) =>
            replan.propose.mutate({ action: 'propose', tripId: trip.id, date: replanFrom.date, fromSlot: replanFrom.slots[0]!, reasons, otherText, locale })
          }
          onApply={() => replan.propose.data && replan.apply.mutate({ action: 'apply', tripId: trip.id, draftId: replan.propose.data.draftId }, { onSuccess: closeReplan })}
          onUpgrade={upgrade}
        />
      )}
      {adjusting && plan.data && (
        <AdjustPlanSheet
          tripId={trip.id}
          target={adjusting}
          plan={plan.data}
          places={details.data ?? {}}
          locale={locale}
          owner={owner}
          isOffline={cutOff}
          resolvePeople={resolvePeople}
          proSheet={proSheet}
          onClose={() => setAdjusting(null)}
          onDone={(text) => {
            setAdjusting(null);
            setSnackbar(text);
          }}
          onUpgrade={upgrade}
        />
      )}
      {reviewing && plan.data !== undefined && (
        <ChangeRequestsSheet
          tripId={trip.id}
          requests={proposals}
          members={members}
          plan={plan.data}
          places={details.data ?? {}}
          locale={locale}
          isOffline={cutOff}
          locked={!isPro}
          resolvePeople={resolvePeople}
          proSheet={proSheet}
          onClose={(text) => {
            setReviewing(false);
            if (text) setSnackbar(text);
          }}
          onUpgrade={upgrade}
        />
      )}
      {sheetOpen ? null : proSheet}
      <Snackbar message={snackbar} onHide={() => setSnackbar(null)} />
      <ConfirmDialog
        visible={confirmReplace}
        title={t('plan.side.replaceTitle')}
        message={
          plan.data?.days.some((d) => d.items.some((i) => i.addedBy))
            ? `${t('plan.side.replaceMessage')} ${t('plan.places.replaceAdded')}`
            : t('plan.side.replaceMessage')
        }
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
