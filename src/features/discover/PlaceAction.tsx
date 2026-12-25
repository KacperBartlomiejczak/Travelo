import { Check, Plus } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { TextButton } from '@/components/TextButton';
import { PlanAdjustCallError, type PlanAdjustErrorKind } from '@/data/plan-adjust';
import { ErrorLine, ERROR_KEY } from '@/features/plan/AdjustPlanSheet';
import { TripProSheet } from '@/features/plan/TripProSheet';
import { MAX_SELECTED, selectedPlaces, type PlacePick } from '@/features/plan/selectedPlaces';
import { ProBadge } from '@/features/profile/ProBadge';
import { useAnnounce } from '@/hooks/useAnnounce';
import { usePlanAdjust } from '@/hooks/usePlanAdjust';
import { usePlanChangeRequests } from '@/hooks/usePlanChangeRequests';
import { useIsTripOwner } from '@/hooks/useProfile';
import { useTripPlan } from '@/hooks/useTripPlan';
import { useTripPro } from '@/hooks/useTripPro';
import { planPlaceIds } from '@/lib/adjust-scope';
import { toLocale } from '@/lib/app-locale';
import { waitingPlaces } from '@/lib/plan-waiting-places';
import { useIsOffline } from '@/providers/BudgetSync';
import { MAX_REQUIRED_PLACES, type TripMember } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { spacing, typography } = tokens;

type TripRef = { tripId: string; ownerId: string };

function useCutOff(tripId: string) {
  const offline = useIsOffline();
  const plan = useTripPlan(tripId);
  return { plan, cutOff: offline || plan.isError || !!plan.data?.fromCopy };
}

/** One explanation above the results: PRO (organizer without it) and offline or no server. */
export function PlacesNote({ tripId, ownerId }: TripRef) {
  const { t } = useTranslation();
  const theme = useTheme();
  const owner = useIsTripOwner(ownerId);
  const locked = useTripPro(tripId) === 'free';
  const { cutOff } = useCutOff(tripId);
  const caption = [typography.scale.caption, { color: theme.textSecondary, flexShrink: 1 }];
  return (
    <>
      {owner && locked ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
          <Text style={caption}>{t('plan.places.pro')}</Text>
          {/* The line already says "PRO feature"; keep the badge out of the reading order. */}
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <ProBadge force />
          </View>
        </View>
      ) : null}
      {cutOff ? <Text style={caption}>{t('plan.places.offline')}</Text> : null}
    </>
  );
}

type Props = TripRef & {
  members: Pick<TripMember, 'userId' | 'displayName'>[];
  place: { placeId: string; name: string };
  picks: PlacePick[];
  onPick: (pick: PlacePick) => void;
  onUnpick: (placeId: string) => void;
};

/** The add / propose action of a Discover card (plan-offline step 10c). */
export function PlaceAction({ tripId, ownerId, members, place, picks, onPick, onUnpick }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const owner = useIsTripOwner(ownerId);
  const trip = useTripPro(tripId);
  const { plan, cutOff } = useCutOff(tripId);
  const requests = usePlanChangeRequests(tripId);
  const { propose } = usePlanAdjust(tripId);
  const [full, setFull] = useState(false);
  const [proOpen, setProOpen] = useState(false);
  const busy = useRef(false);

  const days = plan.data?.days ?? [];
  const list = requests.data ?? [];
  const selected = selectedPlaces(list, days, picks);
  const entry = selected.find((s) => s.placeId === place.placeId);
  const fullText = full && !entry && selected.length >= MAX_SELECTED ? t('plan.places.full', { max: MAX_SELECTED }) : null;
  const kind: PlanAdjustErrorKind | null = propose.error ? (propose.error instanceof PlanAdjustCallError ? propose.error.kind : 'failed') : null;
  const errorKey =
    kind === 'limit_reached'
      ? 'plan.places.error.limit'
      : kind === 'already_pending'
        ? 'plan.places.error.alreadyPending'
        : kind && `plan.adjust.error.${ERROR_KEY[kind]}`;
  const error = errorKey ? t(errorKey, { max: MAX_REQUIRED_PLACES }) : null;
  useAnnounce(fullText);
  useAnnounce(error);
  // Only the note this press brought is announced; the ones already there are just read.
  useAnnounce(!owner && propose.isSuccess ? t('plan.adjust.waiting') : null);
  const caption = [typography.scale.caption, { color: theme.textSecondary }];
  // As tall as the button it replaces.
  const note = (text: string) => (
    <View testID="place-note" style={{ minHeight: tokens.layout.touchTarget, justifyContent: 'center' }}>
      <Text accessibilityLiveRegion={propose.isSuccess ? 'polite' : undefined} style={caption}>
        {text}
      </Text>
    </View>
  );
  const loading = plan.isPending || requests.isPending;

  if (planPlaceIds(days).includes(place.placeId)) return note(t('plan.places.inPlan'));
  // A friend reads only their own requests (RLS), so an accepted one waiting here is theirs.
  if (!owner && waitingPlaces(list, days).some((w) => w.placeId === place.placeId)) return note(t('plan.places.accepted'));
  if (!owner && (propose.isSuccess || list.some((r) => r.status === 'pending' && r.target.kind === 'place' && r.target.placeId === place.placeId))) {
    return note(t('plan.adjust.waiting'));
  }

  const named = (key: string) => t(key, { name: place.name });
  // Locked only when the trip is known to be free: while unknown the press goes on and the server decides.
  const locked = owner && trip === 'free';
  const addLabel = named(owner ? 'plan.places.addLabel' : 'plan.places.proposeLabel');
  const press = () => {
    if (!owner) {
      if (busy.current) return;
      busy.current = true;
      propose.mutate(
        { action: 'propose', tripId, target: { kind: 'place', placeId: place.placeId }, locale: toLocale(i18n.language) },
        { onSettled: () => (busy.current = false) },
      );
    } else if (locked) setProOpen(true);
    else if (entry) onUnpick(place.placeId);
    else if (selected.length >= MAX_SELECTED) setFull(true);
    else onPick({ ...place, at: Date.now() });
  };

  return (
    <View style={{ alignItems: 'flex-start', gap: spacing[1] }}>
      <TextButton
        variant="secondary"
        icon={entry ? Check : Plus}
        label={t(entry ? 'plan.places.selected' : owner ? 'plan.places.add' : 'plan.places.propose')}
        accessibilityLabel={locked ? t('plan.adjust.proLabel', { label: addLabel }) : addLabel}
        selected={owner ? !!entry : undefined}
        loading={propose.isPending}
        // A friend's waiting place is taken off the list in the recalculation sheet, not here.
        disabled={cutOff || loading || !!entry?.requestId}
        onPress={press}
      />
      {entry?.requestId ? (
        <Text style={caption}>{t('plan.places.by', { name: members.find((m) => m.userId === entry.requestedBy)?.displayName ?? t('plan.requests.friend') })}</Text>
      ) : null}
      {fullText ? (
        <Text accessibilityLiveRegion="polite" style={[typography.scale.caption, { color: theme.textSecondary }]}>
          {fullText}
        </Text>
      ) : null}
      {error ? <ErrorLine message={error} /> : null}
      <TripProSheet tripId={tripId} visible={proOpen} onClose={() => setProOpen(false)} />
    </View>
  );
}
