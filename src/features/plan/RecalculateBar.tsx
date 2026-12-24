import { Trash2, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { AIButton } from '@/components/AIButton';
import { BottomSheet } from '@/components/BottomSheet';
import { Checkbox } from '@/components/Checkbox';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { IconButton } from '@/components/IconButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { TextButton } from '@/components/TextButton';
import { ProBadge } from '@/features/profile/ProBadge';
import { useAnnounce } from '@/hooks/useAnnounce';
import { usePlaceDetails } from '@/hooks/usePlaceDetails';
import { usePlanAdjust } from '@/hooks/usePlanAdjust';
import { usePlanChangeRequests } from '@/hooks/usePlanChangeRequests';
import { useIsTripOwner } from '@/hooks/useProfile';
import { useRevenueCatPresenter } from '@/hooks/useRevenueCatPresenter';
import { useTripPlan } from '@/hooks/useTripPlan';
import { findAirport } from '@/lib/airport-search';
import { toLocale } from '@/lib/app-locale';
import { useIsOffline } from '@/providers/BudgetSync';
import { useIsPro } from '@/providers/Purchases';
import { PLANS_PER_DAY, type TripMember } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { ErrorLine } from './AdjustPlanSheet';
import { MAX_SELECTED, selectedPlaces, type PlacePick, type SelectedPlace } from './selectedPlaces';

const { spacing, typography } = tokens;
// The most ids one details request takes.
const DETAILS_LIMIT = 40;
// Above this the footer scrolls with the list, so large text cannot push the main button off the sheet.
const MAX_FONT_SCALE_FIXED_FOOTER = 1.3;

type Props = {
  tripId: string;
  ownerId: string;
  destination: string;
  members: Pick<TripMember, 'userId' | 'displayName'>[];
  picks: PlacePick[];
  onRemovePick: (placeId: string) => void;
  sheetOpen: boolean;
  onSheetChange: (open: boolean) => void;
  onRecalculate: (placeIds: string[]) => void;
  /** True while the bar must not show (wizard, generating, keyboard). It stays mounted, so the ticks survive. */
  hidden: boolean;
  bottomPadding: number;
  onShownChange: (shown: boolean) => void;
};

/** "Recalculate itinerary (n)" and its sheet, for the organizer with selected places (plan-offline step 10c). */
export function RecalculateBar({ tripId, ownerId, destination, members, picks, onRemovePick, sheetOpen, onSheetChange, onRecalculate, hidden, bottomPadding, onShownChange }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const owner = useIsTripOwner(ownerId);
  const offline = useIsOffline();
  const plan = useTripPlan(tripId);
  const requests = usePlanChangeRequests(tripId);
  const entries = owner && plan.data !== undefined ? selectedPlaces(requests.data ?? [], plan.data?.days ?? [], picks) : [];
  const cutOff = offline || plan.isError || !!plan.data?.fromCopy;
  const [chosen, setChosen] = useState<Record<string, boolean>>({});
  const isPro = useIsPro();
  const [paywallError, setPaywallError] = useState<string | null>(null);
  const { presentPaywall } = useRevenueCatPresenter(setPaywallError);
  useAnnounce(paywallError);
  const shown = !hidden && entries.length > 0;
  useEffect(() => {
    onShownChange(shown);
    return () => onShownChange(false);
  }, [shown, onShownChange]);
  const emptied = sheetOpen && entries.length === 0;
  useEffect(() => {
    if (emptied) onSheetChange(false);
  }, [emptied, onSheetChange]);
  if (!shown) return null;
  const barLabel = t(plan.data ? 'plan.places.bar' : 'plan.places.barFirst', { n: Math.min(entries.length, MAX_SELECTED) });

  return (
    <View testID="recalculate-bar" style={{ paddingTop: spacing[3], paddingBottom: bottomPadding, backgroundColor: theme.background }}>
      <View style={{ width: '100%', maxWidth: tokens.layout.maxContentWidth, alignSelf: 'center' }}>
        {isPro ? (
          <PrimaryButton label={barLabel} disabled={cutOff} onPress={() => onSheetChange(true)} />
        ) : (
          <View style={{ alignItems: 'center', gap: spacing[1] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
              <View style={{ flexShrink: 1 }}>
                <TextButton
                  variant="secondary"
                  label={barLabel}
                  accessibilityLabel={t('plan.adjust.proLabel', { label: barLabel })}
                  disabled={cutOff}
                  onPress={() => {
                    setPaywallError(null);
                    void presentPaywall();
                  }}
                />
              </View>
              {/* The button label already says "PRO feature"; keep the badge out of the reading order. */}
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <ProBadge force />
              </View>
            </View>
            {paywallError ? <ErrorLine message={paywallError} /> : null}
          </View>
        )}
      </View>
      {sheetOpen ? (
        <PlacesSheet
          tripId={tripId}
          entries={entries}
          members={members}
          hasPlan={!!plan.data}
          needsWizard={!plan.data?.settings}
          cutOff={cutOff}
          initialChosen={chosen}
          needsAirport={!plan.data?.settings && !findAirport(destination)}
          onRemovePick={onRemovePick}
          onClose={() => {
            setChosen({});
            onSheetChange(false);
          }}
          onSubmit={(ids, own) => {
            // Kept for "back to the selected places" after a failed run.
            setChosen(own);
            onSheetChange(false);
            onRecalculate(ids);
          }}
        />
      ) : null}
    </View>
  );
}

type SheetProps = {
  tripId: string;
  entries: SelectedPlace[];
  members: Pick<TripMember, 'userId' | 'displayName'>[];
  hasPlan: boolean;
  /** No saved settings: the wizard comes before anything is generated. */
  needsWizard: boolean;
  cutOff: boolean;
  initialChosen: Record<string, boolean>;
  /** The wizard would be needed, but it cannot open without the destination airport. */
  needsAirport: boolean;
  onRemovePick: (placeId: string) => void;
  onClose: () => void;
  onSubmit: (placeIds: string[], chosen: Record<string, boolean>) => void;
};

function PlacesSheet({ tripId, entries, members, hasPlan, needsWizard, cutOff, initialChosen, needsAirport, onRemovePick, onClose, onSubmit }: SheetProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const { reject } = usePlanAdjust(tripId);
  // Only the user's own ticks and unticks; the automatic ones are computed, so they follow what is left after a run.
  const [chosen, setChosen] = useState(initialChosen);
  // Kept while the dialog fades out, so its text does not change.
  const [asked, setAsked] = useState<{ requestId: string; name: string; open: boolean } | null>(null);
  const busy = useRef(false);
  // shortcut: names beyond the request limit show as unavailable; chunk the request if a trip ever holds that many.
  const wanted = entries.filter((e) => !e.name).map((e) => e.placeId).slice(0, DETAILS_LIMIT);
  const details = usePlaceDetails(wanted, toLocale(i18n.language));
  // A new waiting place changes the query; names already read stay on screen meanwhile.
  const [seen, setSeen] = useState(details.data ?? {});
  if (Object.entries(details.data ?? {}).some(([id, place]) => seen[id] !== place)) setSeen({ ...seen, ...details.data });
  const rows = entries.map((e) => ({ ...e, name: e.name ?? details.data?.[e.placeId]?.name ?? seen[e.placeId]?.name }));
  const loading = rows.some((r) => !r.name) && wanted.length > 0 && (details.isFetching || (!details.data && !details.isError));
  // By default the oldest up to the cap. Unticking one does not pull another in; an own tick takes a slot first.
  const named = rows.filter((r) => r.name);
  let room = MAX_SELECTED - named.filter((r) => chosen[r.placeId]).length;
  // The slice: a ticked place can leave the list and come back after others took its slot; the oldest ones stay.
  const ids = named.filter((r, i) => chosen[r.placeId] ?? (i < MAX_SELECTED && room-- > 0)).slice(0, MAX_SELECTED).map((r) => r.placeId);
  const rejectError = reject.isError ? t('plan.places.removeError') : null;
  useAnnounce(rejectError);
  const caption = [typography.scale.caption, { color: theme.textSecondary }];

  const unlist = (requestId: string) => {
    if (busy.current) return;
    busy.current = true;
    reject.mutate({ action: 'reject', tripId, requestId }, { onSettled: () => (busy.current = false) });
  };
  const nameOfFriend = (entry: SelectedPlace) => members.find((m) => m.userId === entry.requestedBy)?.displayName ?? t('plan.requests.friend');
  const who = (entry: SelectedPlace) => (entry.requestId ? t('plan.places.by', { name: nameOfFriend(entry) }) : t('plan.places.own'));
  const closeQuestion = () => setAsked((a) => a && { ...a, open: false });
  const submitLabel = t(needsWizard ? 'plan.places.next' : 'plan.places.submit');
  // The sheet unmounts on submit, and two calls in one tick start one run, so no guard against a double tap is needed.
  const submit = () => onSubmit(ids, chosen);
  const submitDisabled = cutOff || reject.isPending || loading || needsAirport || ids.length === 0;
  const warning = [t(hasPlan ? 'plan.places.warning' : 'plan.places.warningFirst', { max: PLANS_PER_DAY }), needsWizard ? t('plan.places.settingsFirst') : null]
    .filter(Boolean)
    .join(' ');

  const footer = (
    <View style={{ gap: spacing[2] }}>
      {entries.length > MAX_SELECTED ? <Text style={caption}>{t('plan.places.overflow', { max: MAX_SELECTED })}</Text> : null}
      {rejectError ? <ErrorLine message={rejectError} /> : null}
      {needsAirport ? <ErrorLine message={t('plan.places.noAirport')} /> : <Text style={caption}>{warning}</Text>}
      {cutOff ? <Text style={caption}>{t('plan.places.offline')}</Text> : null}
      {!loading && !needsAirport && !rejectError && named.length > 0 && ids.length === 0 ? <Text style={caption}>{t('plan.places.tickOne')}</Text> : null}
      {/* The wizard step generates nothing, so it is not an AI button. */}
      {needsWizard ? (
        <PrimaryButton label={submitLabel} disabled={submitDisabled} onPress={submit} />
      ) : (
        <AIButton label={submitLabel} disabled={submitDisabled} onPress={submit} />
      )}
    </View>
  );
  const footerScrolls = fontScale > MAX_FONT_SCALE_FIXED_FOOTER;

  return (
    <BottomSheet visible title={t('plan.places.title')} onClose={onClose} dismissible={!reject.isPending}>
      <Text style={caption}>{t('plan.places.later')}</Text>
      {/* Only the list scrolls; two rows stay visible however tall the footer gets. With large text the footer scrolls too. */}
      <ScrollView showsVerticalScrollIndicator={false} testID="places-list" style={{ flexShrink: 1, minHeight: 2 * tokens.layout.touchTarget + spacing[2] }} contentContainerStyle={{ gap: spacing[2] }}>
        {rows.map((row) => {
          const name = row.name ?? (loading ? t('plan.requests.namesLoading') : t('plan.result.unavailable'));
          const checked = ids.includes(row.placeId);
          return (
            <View key={row.placeId} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
              <View style={{ flex: 1 }}>
                <Checkbox
                  checked={checked}
                  disabled={!row.name || (!checked && ids.length >= MAX_SELECTED)}
                  onChange={(next) => setChosen({ ...chosen, [row.placeId]: next })}
                  label={
                    <View>
                      <Text style={[typography.scale.body, { color: theme.textPrimary }]}>{name}</Text>
                      <Text style={caption}>{who(row)}</Text>
                    </View>
                  }
                />
              </View>
              {row.requestId ? (
                <IconButton
                  icon={Trash2}
                  label={t('plan.places.unlistLabel', { name })}
                  disabled={cutOff || reject.isPending}
                  onPress={() => setAsked({ requestId: row.requestId!, name: nameOfFriend(row), open: true })}
                />
              ) : (
                <IconButton icon={X} label={t('plan.places.removeLabel', { name })} onPress={() => onRemovePick(row.placeId)} />
              )}
            </View>
          );
        })}
        {details.isError && !loading ? (
          <View style={{ gap: spacing[2], alignItems: 'flex-start' }}>
            <ErrorLine message={t('plan.side.detailsError')} />
            <TextButton variant="secondary" label={t('plan.side.retry')} onPress={() => void details.refetch()} />
          </View>
        ) : null}
        {footerScrolls ? footer : null}
      </ScrollView>
      {footerScrolls ? null : footer}
      <ConfirmDialog
        visible={!!asked?.open && rows.some((r) => r.requestId === asked.requestId)}
        title={t('plan.places.removeTitle')}
        message={t('plan.places.removeMessage', { name: asked?.name })}
        destructive
        confirmLabel={t('plan.places.remove')}
        cancelLabel={t('plan.side.replaceCancel')}
        onCancel={closeQuestion}
        onConfirm={() => {
          closeQuestion();
          if (asked) unlist(asked.requestId);
        }}
      />
    </BottomSheet>
  );
}
