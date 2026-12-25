import { ArrowUpRight, ChevronDown, ChevronUp } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Pressable, ScrollView, Text, View, type ScrollViewInstance, type ViewInstance } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { BottomSheet } from '@/components/BottomSheet';
import { Card } from '@/components/Card';
import { IconButton } from '@/components/IconButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { TextButton } from '@/components/TextButton';
import { ProBadge } from '@/features/profile/ProBadge';
import type { PlanAdjustErrorKind } from '@/data/plan-adjust';
import { useAnnounce } from '@/hooks/useAnnounce';
import { useOpenUrl } from '@/hooks/useOpenUrl';
import { usePlaceDetails } from '@/hooks/usePlaceDetails';
import { usePlanAdjust } from '@/hooks/usePlanAdjust';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { planPlaceIds as storedPlaceIds } from '@/lib/adjust-scope';
import { initialOf } from '@/lib/initial-of';
import type { PlanPersonView } from '@/lib/plan-people-view';
import { MAX_REQUIRED_PLACES, type Locale, type PlaceDetails, type PlanChangeRequest, PlanChangeTarget, PlanPersonRef, TripMember, TripPlan } from '@/schemas';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { targetPlaceIds } from './AdjustEntry';
import { ERROR_KEY, errorKind, ErrorLine, RETRYABLE } from './AdjustPlanSheet';
import { ChangePreview, ProposalCards, useSheetMotion } from './proposalParts';

const { spacing, typography, iconography, focusRing, components, radii } = tokens;

/** A request about plan items; the other kind proposes a place from Discover. */
type ItemProposal = PlanChangeRequest & { target: Exclude<PlanChangeTarget, { kind: 'place' }> };
const isItemProposal = (r: PlanChangeRequest): r is ItemProposal => r.target.kind !== 'place';

type Notice = 'plan.adjust.changed' | 'plan.requests.declined' | 'plan.requests.placeAccepted' | 'plan.requests.kept' | 'plan.requests.removed' | 'plan.requests.changed';
type Action = 'accept' | 'reject';

type Props = {
  tripId: string;
  /** Pending only, oldest first. */
  requests: PlanChangeRequest[];
  members: Pick<TripMember, 'userId' | 'displayName'>[];
  /** Null = no plan yet; then only proposals of new places are passed. */
  plan: TripPlan | null;
  places: Record<string, PlaceDetails>;
  locale: Locale;
  isOffline: boolean;
  /** No PRO (or not known yet): accepting leads to the paywall, like the "Adjust" entries. */
  locked: boolean;
  resolvePeople: (forPeople: readonly PlanPersonRef[]) => PlanPersonView[];
  /** Closed by the user, or by itself after the last proposal; then with the message to show. */
  onClose: (message?: string) => void;
  onUpgrade: () => void;
  /** The paywall could not be opened; shown above the open proposal's actions. */
  paywallError?: string | null;
};

// The organizer's list of friends' proposals (plan-offline step 10). Mounted only while open.
export function ChangeRequestsSheet({ tripId, requests, members, plan, places, locale, isOffline, locked, resolvePeople, onClose, onUpgrade, paywallError }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { accept, reject } = usePlanAdjust(tripId);
  const [picked, setPicked] = useState<string | null>(null);
  // The proposal whose button asked for the paywall: its error is not another one's.
  const [upgrading, setUpgrading] = useState<string | null>(null);
  const upgradeFrom = (requestId: string) => () => {
    setUpgrading(requestId);
    onUpgrade();
  };
  const [working, setWorking] = useState<{ id: string; action: Action } | null>(null);
  const [failed, setFailed] = useState<{ id: string; kind: PlanAdjustErrorKind } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  // State reaches the screen a tick late; this stops a second tap before that.
  const busy = useRef(false);
  // The plan's names are read again after a change; the ones already seen stay on screen meanwhile.
  const [seen, setSeen] = useState(places);
  if (Object.keys(places).some((id) => seen[id] !== places[id])) setSeen({ ...seen, ...places });
  const nameOf = (id: string) => places[id]?.name ?? seen[id]?.name ?? t('plan.result.unavailable');

  const single = requests.length === 1 ? requests[0]!.id : null;
  // A lone proposal is open, and stays open when another one arrives.
  if (single && picked !== single) setPicked(single);

  const reduceMotion = useReduceMotion() !== false;
  const scrollRef = useRef<ScrollViewInstance>(null);
  // The row just opened: its new position is known only after the one above has collapsed.
  const scrollToRow = useRef<string | null>(null);
  const headers = useRef<Record<string, ViewInstance | null>>({});
  const decided = useRef<{ id: string; nextId?: string } | null>(null);
  // Once the decided proposal has left the list: back to the top, and the screen reader goes to the next one.
  useEffect(() => {
    const done = decided.current;
    if (!done || requests.some((r) => r.id === done.id)) return;
    decided.current = null;
    scrollRef.current?.scrollTo({ y: 0, animated: !reduceMotion });
    const next = headers.current[done.nextId ?? ''] ?? headers.current[requests[0]?.id ?? ''];
    if (next) AccessibilityInfo.sendAccessibilityEvent(next, 'focus');
  });

  const empty = requests.length === 0;
  useEffect(() => {
    if (empty && !working) onClose(notice ? t(notice) : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the list running out closes the sheet
  }, [empty, working]);

  const act = async (action: Action, requestId: string, outdated: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setWorking({ id: requestId, action });
    setFailed(null);
    setNotice(null);
    const index = requests.findIndex((r) => r.id === requestId);
    const leaving = { id: requestId, nextId: (requests[index + 1] ?? requests[0])?.id };
    try {
      if (action === 'accept') await accept.mutateAsync({ action, tripId, requestId });
      else await reject.mutateAsync({ action, tripId, requestId });
      decided.current = leaving;
      const isPlace = requests[index]?.target.kind === 'place';
      setNotice(
        action === 'accept'
          ? isPlace
            ? 'plan.requests.placeAccepted'
            : 'plan.adjust.changed'
          : outdated
            ? 'plan.requests.removed'
            : isPlace
              ? 'plan.requests.declined'
              : 'plan.requests.kept',
      );
    } catch (error) {
      const kind = errorKind(error) ?? 'failed';
      setFailed({ id: requestId, kind });
      if (kind === 'expired' || kind === 'not_found') {
        decided.current = leaving;
        setNotice('plan.requests.changed');
      }
    } finally {
      busy.current = false;
      setWorking(null);
    }
  };

  const errorText = (kind: PlanAdjustErrorKind, place = false) => {
    if (kind === 'expired' || kind === 'not_found') return null; // shown as outdated
    if (kind === 'offline' && isOffline) return null; // offline is already said
    // For a place the limit is the list of waiting places, not the daily proposals.
    if (kind === 'limit_reached' && place) return t('plan.places.listFull', { max: MAX_REQUIRED_PLACES });
    return t(`plan.adjust.error.${kind === 'failed' ? 'save' : kind === 'pro_required' ? 'proOwner' : ERROR_KEY[kind]}`);
  };
  // The result of the last decision. "Plan changed" only once its proposal, which says so itself, has left the list.
  const result = notice && !empty && (notice !== 'plan.requests.changed' || !requests.some((r) => r.id === failed?.id)) ? t(notice) : null;
  useAnnounce(result);
  const failedRequest = requests.find((r) => r.id === failed?.id);
  useAnnounce(failed && failedRequest ? errorText(failed.kind, failedRequest.target.kind === 'place') : null);
  const caption = [typography.scale.caption, { color: theme.textSecondary }];

  const whatOf = ({ target }: PlanChangeRequest) => {
    if (target.kind === 'place') return t('plan.requests.newPlace');
    const index = plan!.days.findIndex((d) => d.date === target.date);
    // A day that is no longer in the plan has no number.
    const day = index >= 0 ? t('plan.adjust.day', { n: index + 1 }) : new Intl.DateTimeFormat(i18n.language, { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(new Date(`${target.date}T00:00:00Z`));
    if (target.kind === 'day') return day;
    const slot = t(`plan.replan.slotName.${target.slot}`);
    return target.kind === 'slot' ? t('plan.requests.what.slot', { day, slot }) : t('plan.requests.what.item', { day, slot, place: nameOf(target.placeId) });
  };

  return (
    <BottomSheet visible title={t('plan.requests.title')} onClose={() => onClose()} dismissible={!working}>
      <ScrollView showsVerticalScrollIndicator={false} ref={scrollRef} contentContainerStyle={{ gap: spacing[4] }}>
        {result ? (
          <Text accessibilityLiveRegion="polite" style={caption}>
            {result}
          </Text>
        ) : null}
        {/* An open proposal says it above its own actions. */}
        {isOffline && !requests.some((r) => r.id === picked) ? <Text style={caption}>{t('plan.adjust.error.offline')}</Text> : null}
        {requests.map((request) => {
          const name = members.find((m) => m.userId === request.requestedBy)?.displayName ?? t('plan.requests.friend');
          const what = whatOf(request);
          const reason = request.reason ? t(`plan.adjust.reason.${request.reason}`) : '';
          const open = picked === request.id;
          return (
            <View
              key={request.id}
              testID={`request-row-${request.id}`}
              onLayout={(event) => {
                if (scrollToRow.current !== request.id) return;
                scrollToRow.current = null;
                scrollRef.current?.scrollTo({ y: event.nativeEvent.layout.y, animated: !reduceMotion });
              }}
              style={{ gap: spacing[3], borderTopWidth: components.card.borderWidth, borderTopColor: theme.border, paddingTop: spacing[2] }}
            >
              <ProposalHeader
                ref={(node) => {
                  headers.current[request.id] = node;
                }}
                name={name}
                what={what}
                reason={reason}
                label={reason ? t('plan.requests.rowLabel', { name, what, reason }) : `${name}, ${what}`}
                expanded={single ? undefined : open}
                disabled={!!working}
                onPress={() => {
                  scrollToRow.current = open ? null : request.id;
                  setPicked(open ? null : request.id);
                }}
              />
              {open && !isItemProposal(request) && request.target.kind === 'place' ? (
                <PlaceProposalBody
                  placeId={request.target.placeId}
                  inPlan={storedPlaceIds(plan?.days ?? []).includes(request.target.placeId)}
                  locale={locale}
                  working={working?.id === request.id ? working.action : null}
                  busy={!!working}
                  isOffline={isOffline}
                  locked={locked}
                  failedKind={failed?.id === request.id ? failed.kind : null}
                  errorText={errorText}
                  onAct={(action, outdated) => void act(action, request.id, outdated)}
                  onUpgrade={upgradeFrom(request.id)}
                  paywallError={upgrading === request.id ? paywallError : null}
                />
              ) : null}
              {open && isItemProposal(request) ? (
                <ProposalBody
                  request={request}
                  plan={plan!}
                  nameOf={nameOf}
                  locale={locale}
                  resolvePeople={resolvePeople}
                  working={working}
                  isOffline={isOffline}
                  locked={locked}
                  failedKind={failed?.id === request.id ? failed.kind : null}
                  errorText={errorText}
                  onAct={(action, outdated) => void act(action, request.id, outdated)}
                  onUpgrade={upgradeFrom(request.id)}
                  paywallError={upgrading === request.id ? paywallError : null}
                />
              ) : null}
            </View>
          );
        })}
      </ScrollView>
    </BottomSheet>
  );
}

type HeaderProps = {
  ref: (node: ViewInstance | null) => void;
  name: string;
  what: string;
  reason: string;
  label: string;
  expanded?: boolean;
  disabled: boolean;
  onPress: () => void;
};

/** Who, what and why. A toggle when there are several proposals (`expanded` set), the heading of a lone one. */
function ProposalHeader({ ref, name, what, reason, label, expanded, disabled, onPress }: HeaderProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const content = (
    <>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Avatar name={name} initial={initialOf(name)} size="md" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[typography.scale.bodyMedium, { color: theme.textPrimary }]}>{name}</Text>
        <Text style={[typography.scale.body, { color: theme.textPrimary }]}>{what}</Text>
        <Text style={[typography.scale.caption, { color: theme.textSecondary }]}>{reason}</Text>
      </View>
    </>
  );
  const row = { flexDirection: 'row', alignItems: 'center', gap: spacing[2], minHeight: components.button.height } as const;
  if (expanded === undefined) {
    return (
      <View ref={ref} accessible accessibilityRole="header" accessibilityLabel={label} style={row}>
        {content}
      </View>
    );
  }
  const Chevron = expanded ? ChevronUp : ChevronDown;
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded, disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        row,
        { borderRadius: radii.sm },
        pressed && { backgroundColor: theme.surfaceSecondary },
        focused && { outlineStyle: 'solid', outlineWidth: focusRing.width, outlineOffset: focusRing.offset, outlineColor: semantic.info[theme.mode] },
      ]}
    >
      {content}
      <Chevron size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={theme.textSecondary} aria-hidden />
    </Pressable>
  );
}

type BodyProps = {
  request: ItemProposal;
  plan: TripPlan;
  nameOf: (placeId: string) => string;
  locale: Locale;
  resolvePeople: (forPeople: readonly PlanPersonRef[]) => PlanPersonView[];
  working: { id: string; action: Action } | null;
  isOffline: boolean;
  locked: boolean;
  failedKind: PlanAdjustErrorKind | null;
  errorText: (kind: PlanAdjustErrorKind) => string | null;
  onAct: (action: Action, outdated: boolean) => void;
  onUpgrade: () => void;
  paywallError?: string | null;
};

function ProposalBody({ request, plan, nameOf, locale, resolvePeople, working, isOffline, locked, failedKind, errorText, onAct, onUpgrade, paywallError }: BodyProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const reduceMotion = useReduceMotion() !== false;
  const { enter } = useSheetMotion(false, reduceMotion);
  const { open: openUrl, failed: openFailed } = useOpenUrl();

  const thinning = request.reason === 'too_packed';
  const kept = request.replacement.map((i) => i.placeId);
  const replaced = request.replacedPlaceIds;
  const removed = thinning ? replaced.filter((id) => !kept.includes(id)) : replaced;
  // Names of new places are never stored with the request (Google terms): read now, kept in memory only.
  const newIds = thinning ? [] : kept;
  const details = usePlaceDetails(newIds, locale);
  const named = newIds.every((id) => details.data?.[id]);
  const loading = !named && (details.isFetching || (!details.data && !details.isError));

  const current = targetPlaceIds(plan, request.target);
  const mine = working?.id === request.id ? working.action : null;
  // While this one is being accepted the plan changes before the list does.
  const gone =
    failedKind === 'expired' || failedKind === 'not_found' || (mine !== 'accept' && (current.length !== replaced.length || !replaced.every((id) => current.includes(id))));
  const blocked = failedKind !== null && !RETRYABLE.includes(failedKind);
  const error = failedKind ? errorText(failedKind) : null;
  useAnnounce(!gone && !named && !loading ? t('plan.requests.namesError') : null);
  useAnnounce(gone ? t('plan.requests.outdated') : null);
  const caption = [typography.scale.caption, { color: theme.textSecondary }];

  return (
    <View style={{ gap: spacing[3] }}>
      {gone ? (
        <Text accessibilityLiveRegion="polite" style={caption}>
          {t('plan.requests.outdated')}
        </Text>
      ) : (
        <ChangePreview testIDPrefix="request" thinning={thinning} removed={removed} kept={kept} nameOf={nameOf}>
          {named ? (
            <ProposalCards
              testIDPrefix="request-item"
              items={request.replacement}
              places={Object.values(details.data ?? {})}
              resolvePeople={resolvePeople}
              onOpenUrl={openUrl}
              enter={enter}
              reduceMotion={reduceMotion}
            />
          ) : loading ? (
            <View accessible accessibilityLabel={t('plan.requests.namesLoading')} accessibilityState={{ busy: true }} style={{ gap: spacing[3] }}>
              {newIds.map((id) => (
                <SkeletonBlock key={id} testID="request-names-block" width="100%" height={components.aiCard.imageMinHeight} />
              ))}
            </View>
          ) : (
            <View style={{ gap: spacing[2], alignItems: 'flex-start' }}>
              <ErrorLine message={t('plan.requests.namesError')} />
              <TextButton variant="secondary" label={t('plan.side.retry')} onPress={() => void details.refetch()} />
            </View>
          )}
        </ChangePreview>
      )}
      {openFailed ? <Text style={[typography.scale.body, { color: theme.textPrimary }]}>{t('plan.result.openFailed')}</Text> : null}
      <Decision
        error={error}
        failedKind={failedKind}
        isOffline={isOffline}
        locked={locked}
        gone={gone}
        acceptLabel={thinning ? t('plan.adjust.remove') : t('plan.replan.accept')}
        destructive={thinning}
        accepting={mine === 'accept'}
        rejecting={mine === 'reject'}
        busy={!!working}
        acceptBlocked={blocked || (!locked && !named)}
        onAct={onAct}
        onUpgrade={onUpgrade}
        paywallError={paywallError}
      />
    </View>
  );
}

type PlaceBodyProps = {
  placeId: string;
  inPlan: boolean;
  locale: Locale;
  working: Action | null;
  busy: boolean;
  isOffline: boolean;
  locked: boolean;
  failedKind: PlanAdjustErrorKind | null;
  errorText: (kind: PlanAdjustErrorKind, place?: boolean) => string | null;
  onAct: (action: Action, outdated: boolean) => void;
  onUpgrade: () => void;
  paywallError?: string | null;
};

/** A place a friend picked in Discover: it only goes on the list, the plan is recalculated later. */
function PlaceProposalBody({ placeId, inPlan, locale, working, busy, isOffline, locked, failedKind, errorText, onAct, onUpgrade, paywallError }: PlaceBodyProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { open: openUrl, failed: openFailed } = useOpenUrl();
  const details = usePlaceDetails([placeId], locale);
  const place = details.data?.[placeId];
  const loading = !place && (details.isFetching || (!details.data && !details.isError));
  const there = inPlan || failedKind === 'already_in_plan';
  const gone = there || failedKind === 'expired' || failedKind === 'not_found';
  useAnnounce(!gone && !place && !loading ? t('plan.requests.placeNameError') : null);
  const body = [typography.scale.body, { color: theme.textPrimary }];

  return (
    <View style={{ gap: spacing[3] }}>
      {gone ? (
        <Text accessibilityLiveRegion="polite" style={[typography.scale.caption, { color: theme.textSecondary }]}>
          {t(there ? 'plan.places.inPlan' : 'plan.requests.changed')}
        </Text>
      ) : place ? (
        <Card>
          <Text style={[typography.scale.h4, { color: theme.textPrimary }]}>{place.name}</Text>
          {place.address ? <Text style={[typography.scale.caption, { color: theme.textSecondary }]}>{place.address}</Text> : null}
          <View style={{ alignSelf: 'flex-end' }}>
            <IconButton icon={ArrowUpRight} label={t('plan.result.openMapsLabel', { place: place.name })} onPress={() => openUrl(place.googleMapsUri)} />
          </View>
        </Card>
      ) : loading ? (
        <View accessible accessibilityLabel={t('plan.requests.namesLoading')} accessibilityState={{ busy: true }}>
          <SkeletonBlock width="100%" height={components.aiCard.imageMinHeight} />
        </View>
      ) : (
        <View style={{ gap: spacing[2], alignItems: 'flex-start' }}>
          <ErrorLine message={t('plan.requests.placeNameError')} />
          <TextButton variant="secondary" label={t('plan.side.retry')} onPress={() => void details.refetch()} />
        </View>
      )}
      {openFailed ? <Text style={body}>{t('plan.result.openFailed')}</Text> : null}
      <Decision
        error={failedKind && !there ? errorText(failedKind, true) : null}
        failedKind={failedKind}
        isOffline={isOffline}
        locked={locked}
        gone={gone}
        acceptLabel={t('plan.requests.addToList')}
        rejectLabel={t('plan.requests.dontAdd')}
        destructive={false}
        accepting={working === 'accept'}
        rejecting={working === 'reject'}
        busy={busy}
        // A full list frees up without closing the sheet, so it can be tried again.
        acceptBlocked={(failedKind !== null && failedKind !== 'limit_reached' && !RETRYABLE.includes(failedKind)) || (!locked && !place)}
        onAct={onAct}
        onUpgrade={onUpgrade}
        paywallError={paywallError}
      />
    </View>
  );
}

type DecisionProps = {
  error: string | null;
  failedKind: PlanAdjustErrorKind | null;
  isOffline: boolean;
  locked: boolean;
  /** Nothing to accept any more: the request can only be removed. */
  gone: boolean;
  acceptLabel: string;
  /** Instead of "Keep as is". */
  rejectLabel?: string;
  destructive: boolean;
  accepting: boolean;
  rejecting: boolean;
  busy: boolean;
  acceptBlocked: boolean;
  onAct: (action: Action, outdated: boolean) => void;
  onUpgrade: () => void;
  paywallError?: string | null;
};

/** The error and the accept / reject actions of one proposal. */
function Decision({ error, failedKind, isOffline, locked, gone, acceptLabel, rejectLabel, destructive, accepting, rejecting, busy, acceptBlocked, onAct, onUpgrade, paywallError }: DecisionProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  // The paywall accepts nothing, so it does not wait for the names.
  const acceptProps = {
    onPress: locked ? onUpgrade : () => onAct('accept', false),
    loading: accepting,
    disabled: isOffline || acceptBlocked || (busy && !accepting),
  };
  const acceptName = locked ? t('plan.adjust.proLabel', { label: acceptLabel }) : undefined;
  const accept = destructive ? (
    <TextButton variant="destructive" label={acceptLabel} accessibilityLabel={acceptName} {...acceptProps} />
  ) : (
    <PrimaryButton label={acceptLabel} accessibilityLabel={acceptName} {...acceptProps} />
  );
  const rejectProps = {
    onPress: () => onAct('reject', gone),
    loading: rejecting,
    disabled: isOffline || (busy && !rejecting),
  };

  return (
    <>
      {error ? <ErrorLine message={error} /> : null}
      {paywallError ? <ErrorLine message={paywallError} /> : null}
      {failedKind === 'pro_required' ? (
        <View style={{ alignItems: 'flex-start' }}>
          <TextButton variant="secondary" label={t('plan.replan.seePro')} onPress={onUpgrade} />
        </View>
      ) : null}
      {isOffline ? <Text style={[typography.scale.caption, { color: theme.textSecondary }]}>{t('plan.adjust.error.offline')}</Text> : null}
      <View testID="request-actions" style={{ gap: spacing[3] }}>
        {gone ? (
          <TextButton variant="secondary" label={t('plan.requests.remove')} {...rejectProps} />
        ) : (
          <>
            {locked ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
                <View style={{ flex: 1 }}>{accept}</View>
                {/* The button's label already says "PRO feature"; keep the badge out of the reading order. */}
                <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <ProBadge force />
                </View>
              </View>
            ) : (
              accept
            )}
            <TextButton variant="ghost" label={rejectLabel ?? t('plan.requests.keep')} {...rejectProps} />
          </>
        )}
      </View>
    </>
  );
}
