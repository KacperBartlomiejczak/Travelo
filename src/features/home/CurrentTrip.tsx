import { useFocusEffect, useIsFocused, useRouter } from 'expo-router';
import { useDrawerStatus } from 'expo-router/drawer';
import { StatusBar } from 'expo-status-bar';
import {
  ChevronRight,
  Clock,
  Compass,
  Landmark,
  MoonStar,
  Mountain,
  Plane,
  Trees,
  Users,
  Utensils,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import { Fragment, useCallback, type ComponentRef, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Card } from '@/components/Card';
import { LayoverLabel } from '@/components/LayoverLabel';
import { OfflineBanner } from '@/components/OfflineBanner';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { Snackbar } from '@/components/Snackbar';
import { SyncIndicator } from '@/components/SyncIndicator';
import { TextButton } from '@/components/TextButton';
import { TripHero } from '@/components/TripHero';
import { readChartStylePreference } from '@/data/preferences';
import { usePillClearance } from '@/features/nav/usePillClearance';
import { TicketImportFlow } from '@/features/ticket-import/TicketImportFlow';
import { PhotoStrip } from '@/features/trip-photos/PhotoStrip';
import { useExpenses } from '@/hooks/useExpenses';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useIsTripOwner, useMyProfile, useMyProfileId } from '@/hooks/useProfile';
import { useToday } from '@/hooks/useToday';
import { useTripPhotos } from '@/hooks/useTripPhotos';
import { findAirport } from '@/lib/airport-search';
import { computeExpenseBudget, dailySpend } from '@/lib/expense-budget';
import { initialOf } from '@/lib/initial-of';
import { savedLayoverMinutes } from '@/lib/layovers';
import { formatMoney } from '@/lib/money';
import { tripDayCount } from '@/lib/trip-days';
import { useIsOffline, useRequestBudgetSync } from '@/providers/BudgetSync';
import type { FlightSegment, InterestGroup, InterestTag, SyncStatus, TripOverview } from '@/schemas';
import { interestColors, tokens, type InterestCategory } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { BudgetSheet } from './BudgetSheet';
import { DeleteTripSheet } from './DeleteTripSheet';
import { FlightLegsSheet } from './FlightLegsSheet';
import { HeroMenuButton } from './HeroMenuButton';
import {
  directionRoute,
  formatFlightDuration,
  formatShortDay,
  interestGroupCounts,
  memberInterestGroups,
  type DirectionRoute,
} from './trip-overview';
import { TripDetailsSheet } from './TripDetailsSheet';
import { TripMenuButton } from './TripMenuButton';
import { TripMenuSheet } from './TripMenuSheet';
import { TripSpendChart } from './TripSpendChart';
import { WeatherCard } from './WeatherCard';

const { spacing, layout, typography, components, radii, elevation, iconography, screenMetrics } = tokens;
const BUDGET_SKELETON_HEIGHT = 2 * spacing[16] + spacing[4]; // 144 dp, matching TripSpendChart

// D6: map app interest groups to Alpine interest categories.
const GROUP_CATEGORY: Record<InterestGroup, InterestCategory> = {
  food: 'food',
  culture: 'culture',
  nature: 'nature',
  fun: 'nightlife',
  relax: 'chill',
  active: 'adventure',
};

// Main.dc.html:85,93 and DESIGN §6.1 outline icons per interest group.
const GROUP_ICON: Record<InterestGroup, LucideIcon> = {
  food: Utensils,
  culture: Landmark,
  nature: Trees,
  fun: MoonStar,
  relax: Compass,
  active: Mountain,
};

type Props = { overview: TripOverview; budgetSyncStatus: SyncStatus; onOpenMenu: () => void; onDeleted: () => void };
type Sheet = 'menu' | 'details' | 'budget' | 'delete' | 'flights' | 'import';

// 1A Trip overview (Main.dc.html, D29, O9, R3): full-bleed hero, overlapping content sheet with metric cards,
// photo strip, merged flight routes, travellers with interests & shared bar, and budget with spend chart.
// A friend linked by code sees the same trip read-only: no trip menu, no budget "Change", no add-photo tile.
export function CurrentTrip({ overview, budgetSyncStatus, onOpenMenu, onDeleted }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const clearance = usePillClearance();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const side = width < layout.compactBreakpoint ? layout.compactGutter : layout.screenGutter;
  const { trip, members, segments, organizerUsername } = overview;
  const owner = useIsTripOwner(trip.ownerId);
  const myId = useMyProfileId();
  const myProfile = useMyProfile().data?.profile;
  // A linked friend on a trip without photos gets no strip and no space for it; the owner keeps the add dropzone.
  const photoCount = useTripPhotos(trip.id).data?.length;
  const noPhotosToShow = !owner && photoCount === 0;
  // Only the focused screen keeps the status bar light while over the dark hero; once scrolled past the hero,
  // over the open drawer, or when focus leaves, use the explicit resolved theme bar style (D32).
  const focused = useIsFocused();
  const panelOpen = useDrawerStatus() === 'open';
  const heroHeight = width / screenMetrics.tripOverview.heroAspectRatio;
  const heroScrollThreshold = Math.max(0, heroHeight - screenMetrics.tripOverview.sheetOverlap - insets.top);
  const [pastHero, setPastHero] = useState(false);
  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrolledTo.current = event.nativeEvent.contentOffset.y;
      const next = event.nativeEvent.contentOffset.y >= heroScrollThreshold;
      setPastHero((prev) => (prev === next ? prev : next));
    },
    [heroScrollThreshold],
  );
  // Drives the hero title fade on the native thread (D41); the listener keeps the status bar threshold above.
  const [scrollY] = useState(() => new Animated.Value(0));
  // Keeping an opened weather card in view (home-weather): where the list is scrolled to, how tall it is, and when the user last dragged it.
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrolledTo = useRef(0);
  const viewportHeight = useRef(0);
  const draggedAt = useRef(0);
  const reduceMotion = useReduceMotion() !== false;
  // The listener only writes a ref when a scroll event arrives; nothing reads it while rendering.
  const onScroll = useMemo(
    // eslint-disable-next-line react-hooks/refs
    () => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true, listener: handleScroll }),
    [scrollY, handleScroll],
  );
  const themeBarStyle = theme.mode === 'dark' ? 'light' : 'dark';
  const offline = useIsOffline();
  // Opening the weather card: scroll just enough that its bottom clears the pill (offline the banner sits below the list, so only
  // the card gap), never past the card's own top, and never if the user began scrolling after the tap.
  const revealWeather = (card: ComponentRef<typeof View> | null, cardHeight: number, pressedAt: number) => {
    const inner = scrollRef.current?.getInnerViewRef();
    if (!inner) return;
    card?.measureLayout(inner, (_x, top) => {
      if (draggedAt.current >= pressedAt) return;
      const covered = (offline ? 0 : clearance) + layout.cardGap;
      const hidden = top + cardHeight - (scrolledTo.current + viewportHeight.current - covered);
      const y = Math.min(scrolledTo.current + hidden, top - insets.top);
      if (hidden > 0 && y > scrolledTo.current) scrollRef.current?.scrollTo({ y, animated: !reduceMotion });
    });
  };
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const sheetOpenRef = useRef(false);
  // Cached while the delete sheet is shown or sliding out; a fresh mount (key) per delete gives each one a fresh mutation.
  const [deleteTarget, setDeleteTarget] = useState<TripOverview['trip'] | null>(null);
  const openSheet = (next: Sheet) => {
    if (next === 'delete') setDeleteTarget(trip);
    sheetOpenRef.current = true;
    setSheet(next);
    setSheetOpen(true);
  };
  const closeSheet = () => {
    sheetOpenRef.current = false;
    setSheetOpen(false);
  };
  const handleDismissed = () => {
    if (!sheetOpenRef.current) setSheet(null);
  };
  const editPeople = () => router.push({ pathname: '/trips/[tripId]/friends', params: { tripId: trip.id } });
  const days = tripDayCount(trip.startDate, trip.endDate);

  return (
    <View testID="home-screen" style={{ flex: 1, backgroundColor: theme.background }}>
      <StatusBar style={focused && !panelOpen && !pastHero ? 'light' : themeBarStyle} />
      {/* First, so screen readers reach navigation before the trip (DESIGN §13); drawn above the hero. */}
      <HeroMenuButton onPress={onOpenMenu} />
      {owner && <TripMenuButton onPress={() => openSheet('menu')} />}
      {/* O1: online cards clear the floating pill plus 24 dp; offline the banner below clears the pill. */}
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        ref={scrollRef}
        testID="home-scroll"
        onScroll={onScroll}
        onScrollBeginDrag={() => {
          draggedAt.current = Date.now();
        }}
        onLayout={(event) => {
          viewportHeight.current = event.nativeEvent.layout.height;
        }}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: offline ? spacing[6] : clearance + layout.scrollBottomExtra }}
      >
        <TripHero trip={trip} scrollY={scrollY} />
        <View
          testID="home-sheet"
          style={{
            backgroundColor: theme.background,
            marginTop: -screenMetrics.tripOverview.sheetOverlap,
            borderTopLeftRadius: radii.xl,
            borderTopRightRadius: radii.xl,
            paddingTop: spacing[5],
            gap: layout.cardGap,
          }}
        >
          <View style={{ paddingHorizontal: side, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' }}>
            <MetricsRow days={days} travellerCount={trip.travellerCount} dailyBudget={trip.dailyBudget} />
          </View>
          {/* Own unpadded wrapper so sideways scrolling photo tiles are not clipped by the side gutter. */}
          {!noPhotosToShow && (
            <View
              testID="home-photos"
              style={{ width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', marginBottom: layout.cardGap }}
            >
              <PhotoStrip
                tripId={trip.id}
                sidePadding={side}
                readOnly={!owner}
                onOpenPhoto={(photoId) => router.push({ pathname: '/trips/[tripId]/photos', params: { tripId: trip.id, photoId } })}
              />
            </View>
          )}
          <View
            style={{
              gap: layout.cardGap,
              paddingHorizontal: side,
              width: '100%',
              maxWidth: layout.maxContentWidth,
              alignSelf: 'center',
            }}
          >
            <FlightsCard segments={segments} onOpen={() => openSheet('flights')} />
            <TravellersCard
              trip={trip}
              members={members}
              owner={owner}
              myId={myId}
              organizerUsername={organizerUsername}
              organizerInterests={myProfile?.interests ?? []}
              myProfile={myProfile}
              onEdit={owner ? editPeople : undefined}
            />
            <WeatherCard trip={trip} onReveal={revealWeather} />
            <BudgetCard
              trip={trip}
              members={members}
              days={days}
              syncStatus={budgetSyncStatus}
              onChangeBudget={owner ? () => openSheet('budget') : undefined}
            />
          </View>
        </View>
      </Animated.ScrollView>
      {/* Always mounted: closing only flips `visible`, so BottomSheet can play its exit slide (menu -> details animates both). */}
      <TripMenuSheet
        visible={sheetOpen && sheet === 'menu'}
        trip={trip}
        members={members}
        offline={offline}
        onEditDetails={() => openSheet('details')}
        onEditPeople={() => {
          closeSheet();
          editPeople();
        }}
        onChangeBudget={() => openSheet('budget')}
        onDelete={() => openSheet('delete')}
        onClose={closeSheet}
        onDismissed={handleDismissed}
      />
      <TripDetailsSheet visible={sheetOpen && sheet === 'details'} trip={trip} onClose={closeSheet} onDismissed={handleDismissed} />
      <BudgetSheet visible={sheetOpen && sheet === 'budget'} trip={trip} members={members} onClose={closeSheet} onDismissed={handleDismissed} />
      {deleteTarget && (
        <DeleteTripSheet
          key={deleteTarget.id}
          visible={sheetOpen && sheet === 'delete'}
          trip={deleteTarget}
          onClose={closeSheet}
          onDismissed={() => {
            handleDismissed();
            if (!sheetOpenRef.current) setDeleteTarget(null);
          }}
          onDeleted={() => {
            closeSheet();
            onDeleted();
          }}
        />
      )}
      <FlightLegsSheet
        visible={sheetOpen && sheet === 'flights'}
        segments={segments}
        onClose={closeSheet}
        onDismissed={handleDismissed}
        onImport={owner ? () => openSheet('import') : undefined}
        offline={offline}
      />
      {owner && (
        <TicketImportFlow
          visible={sheetOpen && sheet === 'import'}
          trip={trip}
          existing={segments}
          onClose={closeSheet}
          onDismissed={handleDismissed}
          onAdded={(count) => setNotice(t('home.flightImport.added', { count }))}
        />
      )}
      <Snackbar message={notice} onHide={() => setNotice(null)} bottomOffset={clearance + spacing[4]} />
      {offline && (
        <View
          testID="home-action"
          style={{
            width: '100%',
            maxWidth: layout.maxContentWidth,
            alignSelf: 'center',
            paddingHorizontal: side,
            paddingTop: spacing[3],
            paddingBottom: clearance + spacing[3],
          }}
        >
          <OfflineBanner />
        </View>
      )}
    </View>
  );
}

function Divider() {
  const theme = useTheme();
  return <View style={{ height: components.card.borderWidth, backgroundColor: theme.divider }} />;
}

function MetricsRow({
  days,
  travellerCount,
  dailyBudget,
}: {
  days: number;
  travellerCount: number;
  dailyBudget: TripOverview['trip']['dailyBudget'];
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const items: { key: string; icon: LucideIcon; label: string; value: string }[] = [
    { key: 'duration', icon: Clock, label: t('home.metrics.duration'), value: t('newTrip.summary.days', { count: days }) },
    { key: 'travellers', icon: Users, label: t('home.metrics.travellers'), value: t('drawer.people', { count: travellerCount }) },
    { key: 'budget', icon: Wallet, label: t('home.metrics.dailyBudget'), value: formatMoney(dailyBudget, i18n.language) },
  ];

  return (
    <View testID="home-metrics" style={{ flexDirection: 'row', gap: spacing[2] }}>
      {items.map(({ key, icon: Icon, label, value }) => (
        <View
          key={key}
          testID="home-metric"
          style={{
            ...elevation[theme.mode].level0,
            flex: 1,
            backgroundColor: theme.surface,
            borderColor: theme.border,
            borderWidth: components.card.borderWidth,
            borderRadius: components.card.radius,
            padding: components.card.compactPadding,
            gap: spacing[1],
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[1] }}>
            <Icon aria-hidden size={iconography.size.xxs} strokeWidth={iconography.strokeWidth} color={theme.textSecondary} />
            <Text style={[typography.scale.caption, { color: theme.textSecondary, flexShrink: 1 }]}>{label}</Text>
          </View>
          <Text style={[typography.scale.scheduleTitle, { color: theme.textPrimary, fontVariant: ['tabular-nums'] }]}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

function FlightsCard({
  segments,
  onOpen,
}: {
  segments: FlightSegment[];
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const outboundSegments = segments.filter((segment) => segment.direction === 'outbound');
  const returnSegments = segments.filter((segment) => segment.direction === 'return');
  const outbound = directionRoute(outboundSegments);
  const back = directionRoute(returnSegments);
  const routes = [outbound, back].filter((route): route is DirectionRoute => route !== null);
  const totalStops = routes.reduce((sum, route) => sum + route.stops, 0);
  const summary =
    routes.length > 0
      ? `${t('home.flightLegs', { count: routes.length })} · ${
          totalStops > 0 ? t('home.flightStops', { count: totalStops }) : t('home.flightNonstop')
        }`
      : null;

  return (
    // The whole card opens every leg of both directions (flight-layover-details iteration 2); Card has no onPress, so it is drawn here.
    <Pressable
      testID="home-flights"
      accessibilityRole="button"
      accessibilityHint={t('home.flightLegsHint')}
      onPress={onOpen}
      style={({ pressed }) => ({
        backgroundColor: pressed ? theme.surfaceSecondary : theme.surface,
        borderRadius: components.card.radius,
        padding: components.card.padding,
        gap: spacing[3],
        borderWidth: components.card.borderWidth,
        borderColor: theme.border,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
        <Plane aria-hidden size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={theme.icon} />
        <Text accessibilityRole="header" style={[typography.scale.h4, { color: theme.textPrimary, flex: 1 }]}>
          {t('home.flights')}
        </Text>
        {summary && (
          <Text style={[typography.scale.caption, { color: theme.textSecondary, fontVariant: ['tabular-nums'] }]}>{summary}</Text>
        )}
        <ChevronRight testID="home-flights-chevron" aria-hidden size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={theme.iconMuted} />
      </View>
      {outbound && (
        <DirectionRow testID="home-route-outbound" label={t('newTrip.flights.outbound')} route={outbound} segments={outboundSegments} />
      )}
      {outbound && back && <Divider />}
      {back && <DirectionRow testID="home-route-return" label={t('newTrip.flights.return')} route={back} segments={returnSegments} />}
    </Pressable>
  );
}

function DirectionRow({
  testID,
  label,
  route,
  segments,
}: {
  testID: string;
  label: string;
  route: DirectionRoute;
  segments: FlightSegment[];
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const sorted = [...segments].sort((a, b) => a.order - b.order);
  const duration = formatFlightDuration(route.minutes, t);
  const detail = route.via.length > 0 ? `${duration} · ${t('home.flightVia', { airport: route.via.join(', ') })}` : duration;

  return (
    <View testID={testID} style={{ gap: spacing[2] }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing[2] }}>
        <Text style={[typography.scale.label, { color: theme.textSecondary, flexShrink: 1 }]}>
          {`${label} · ${formatShortDay(route.departLocal, i18n.language)}`}
        </Text>
        {route.flightNumbers.length > 0 && (
          <Text style={[typography.scale.label, { color: theme.textSecondary, fontVariant: ['tabular-nums'] }]}>
            {route.flightNumbers.join(' · ')}
          </Text>
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
        <View style={{ alignItems: 'flex-start' }}>
          <Text style={[typography.scale.h2, { color: theme.textPrimary }]}>{route.from}</Text>
          <Text style={[typography.scale.scheduleTime, { color: theme.textPrimary }]}>{route.departLocal.slice(11, 16)}</Text>
        </View>
        <View style={{ flex: 1, alignItems: 'center', gap: spacing[1] }}>
          <View aria-hidden style={{ width: '100%', flexDirection: 'row', alignItems: 'center', gap: spacing[1] }}>
            <View
              style={{
                flex: 1,
                borderTopWidth: components.timeline.railWidth,
                borderStyle: components.timeline.transitRailStyle,
                borderColor: theme.border,
              }}
            />
            {/* D48: react-native-svg copies a style transform onto its inner <G>, which rotates about the viewBox origin (top-left) and
                pushes the glyph out of its viewBox; a fixed, non-shrinking View rotates about its centre instead. */}
            <View
              testID="home-route-plane-box"
              style={{ width: iconography.size.xs, height: iconography.size.xs, flexShrink: 0, transform: [{ rotate: '45deg' }] }}
            >
              <Plane testID="home-route-plane" size={iconography.size.xs} strokeWidth={iconography.strokeWidth} color={theme.primary} />
            </View>
            <View
              style={{
                flex: 1,
                borderTopWidth: components.timeline.railWidth,
                borderStyle: components.timeline.transitRailStyle,
                borderColor: theme.border,
              }}
            />
          </View>
          <Text style={[typography.scale.caption, { color: theme.textSecondary, fontVariant: ['tabular-nums'], textAlign: 'center' }]}>
            {detail}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[typography.scale.h2, { color: theme.textPrimary }]}>{route.to}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing[1] }}>
            <Text style={[typography.scale.scheduleTime, { color: theme.textPrimary }]}>{route.arriveLocal.slice(11, 16)}</Text>
            {route.dayOffset !== 0 && (
              <Text style={[typography.scale.caption, { color: theme.textSecondary, fontVariant: ['tabular-nums'] }]}>
                {route.dayOffset > 0 ? `+${route.dayOffset}` : `${route.dayOffset}`}
              </Text>
            )}
          </View>
        </View>
      </View>
      {sorted.slice(1).map((next, index) => {
        const previous = sorted[index];
        const layover = savedLayoverMinutes(previous, next);
        return layover !== null ? <LayoverLabel key={next.id} minutes={layover} airportIata={previous.toIata} /> : null;
      })}
    </View>
  );
}

type TravellerRowItem = {
  key: string;
  testID?: string;
  name: string;
  initial: string;
  photoUri?: string;
  /** "· Ty" after the organizer's own nick, as a muted caption (mockup 1A). */
  youLabel?: string;
  interests: readonly InterestTag[];
};

function TravellersCard({
  trip,
  members,
  owner,
  myId,
  organizerUsername,
  organizerInterests,
  myProfile,
  onEdit,
}: {
  trip: TripOverview['trip'];
  members: TripOverview['members'];
  owner: boolean;
  myId: string | undefined;
  organizerUsername?: string;
  organizerInterests: readonly InterestTag[];
  myProfile?: { username: string; avatarUrl?: string };
  /** The organizer's way to the screen of the trip's people. */
  onEdit?: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();

  // D49: for the owner, their own row ("Anna · You", profile photo and interests) comes first, then the friends; until the
  // profile is read (or offline without a copy) only the friends show. D29: the organizer counts in the shared-interests bar.
  // For a linked friend (read-only), keep the organizer, "You", then the rest.
  const rows: TravellerRowItem[] = owner
    ? [
        ...(myProfile
          ? [
              {
                key: 'me',
                testID: 'home-traveller-me',
                name: myProfile.username,
                youLabel: `· ${t('newTrip.summary.you')}`,
                initial: initialOf(myProfile.username),
                photoUri: myProfile.avatarUrl,
                interests: organizerInterests,
              },
            ]
          : []),
        ...members.map((member) => ({
          key: member.id,
          testID: `home-traveller-${member.id}`,
          name: member.displayName,
          initial: initialOf(member.displayName),
          interests: member.interests,
        })),
      ]
    : (() => {
        const organizerLabel = organizerUsername ? t('home.organizer', { name: organizerUsername }) : t('home.organizerUnknown');
        const youLabel = t('newTrip.summary.you');
        const ownMember = members.find((member) => member.userId === myId);
        return [
          { key: 'organizer', name: organizerLabel, initial: initialOf(organizerUsername ?? organizerLabel), interests: [] },
          { key: 'you', name: youLabel, initial: initialOf(youLabel), interests: ownMember?.interests ?? [] },
          ...members
            .filter((member) => member.userId !== myId)
            .map((member) => ({
              key: member.id,
              testID: `home-traveller-${member.id}`,
              name: member.displayName,
              initial: initialOf(member.displayName),
              interests: member.interests,
            })),
        ];
      })();

  const peopleInterests: readonly (readonly InterestTag[])[] = owner
    ? [organizerInterests, ...members.map((member) => member.interests)]
    : members.map((member) => member.interests);
  const shared = interestGroupCounts(peopleInterests);

  return (
    <Card testID="home-travellers">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2], flexShrink: 1 }}>
          <Users aria-hidden size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={theme.icon} />
          <Text accessibilityRole="header" style={[typography.scale.h4, { color: theme.textPrimary, flexShrink: 1 }]}>
            {t('newTrip.summary.travellers', { count: trip.travellerCount })}
          </Text>
        </View>
        {onEdit && <TextButton variant="ghost" compact label={t('tripFriends.edit')} accessibilityLabel={t('tripFriends.editLabel')} onPress={onEdit} />}
      </View>
      {rows.map((row, index) => {
        const groups = memberInterestGroups(row.interests);
        return (
          <Fragment key={row.key}>
            {index > 0 && <Divider />}
            <View testID={row.testID} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] }}>
              <Avatar name={row.name} initial={row.initial} photoUri={row.photoUri} size="md" />
              <View style={{ flex: 1, gap: spacing[1] }}>
                <Text testID="home-traveller-name" style={[typography.component.friendName, { color: theme.textPrimary }]}>
                  {row.youLabel ? (
                    <>
                      {`${row.name} `}
                      <Text style={[typography.scale.caption, { color: theme.textSecondary }]}>{row.youLabel}</Text>
                    </>
                  ) : (
                    row.name
                  )}
                </Text>
                {groups.length > 0 && (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1] }}>
                    {groups.map((group) => (
                      <InterestBadge key={group} group={group} />
                    ))}
                  </View>
                )}
              </View>
            </View>
          </Fragment>
        );
      })}
      {shared.length > 0 && (
        <>
          {rows.length > 0 && <Divider />}
          <View style={{ gap: spacing[2] }}>
            <View
              aria-hidden
              style={{
                flexDirection: 'row',
                height: components.progress.trackHeight,
                borderRadius: radii.pill,
                overflow: 'hidden',
                gap: layout.tightGap,
              }}
            >
              {shared.map(({ group, count }) => (
                <View
                  key={group}
                  testID="home-shared-segment"
                  style={{ flex: count, backgroundColor: interestColors[GROUP_CATEGORY[group]][theme.mode].border }}
                />
              ))}
            </View>
            <Text style={[typography.scale.label, { color: theme.textPrimary }]}>
              {t('home.travellersShared', {
                interest: t(`interestGroups.${shared[0].group}`),
                count: shared[0].count,
                total: trip.travellerCount,
              })}
            </Text>
          </View>
        </>
      )}
    </Card>
  );
}

function InterestBadge({ group }: { group: InterestGroup }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const palette = interestColors[GROUP_CATEGORY[group]][theme.mode];
  const Icon = GROUP_ICON[group];
  return (
    <View
      style={{
        minHeight: components.chip.compactHeight,
        maxWidth: '100%',
        paddingHorizontal: components.chip.compactHorizontalPadding,
        paddingVertical: spacing[1],
        borderRadius: components.chip.radius,
        borderWidth: components.chip.borderWidth,
        borderColor: palette.border,
        backgroundColor: palette.background,
        flexDirection: 'row',
        alignItems: 'center',
        gap: components.chip.compactIconGap,
      }}
    >
      <Icon aria-hidden size={components.chip.iconSize} strokeWidth={iconography.strokeWidth} color={palette.foreground} />
      <Text style={[typography.scale.label, { color: palette.foreground, flexShrink: 1 }]}>{t(`interestGroups.${group}`)}</Text>
    </View>
  );
}

type BudgetProps = {
  trip: TripOverview['trip'];
  members: TripOverview['members'];
  days: number;
  syncStatus: SyncStatus;
  onChangeBudget?: () => void;
};

function BudgetCard({ trip, members, days, syncStatus, onChangeBudget }: BudgetProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const requestSync = useRequestBudgetSync();
  const owner = useIsTripOwner(trip.ownerId);
  const myId = useMyProfileId();
  const expenses = useExpenses(trip.id);
  // State refreshed on focus: React Compiler caches a bare render-time read once per instance.
  const [chartStyle, setChartStyle] = useState(readChartStylePreference);
  useFocusEffect(useCallback(() => setChartStyle(readChartStylePreference()), []));
  const today = useToday(findAirport(trip.destination)?.timezone ?? 'UTC');

  const ownMemberId = owner ? null : (members.find((member) => member.userId === myId)?.id ?? undefined);
  const list = expenses.data;
  const me = useMemo(
    () =>
      list &&
      ownMemberId !== undefined &&
      computeExpenseBudget({
        expenses: list,
        organizerDailyMinor: trip.dailyBudget.amountMinor,
        startDate: trip.startDate,
        endDate: trip.endDate,
        today,
        organizerName: t('newTrip.summary.you'),
        members,
      }).people.find((person) => person.memberId === ownMemberId),
    [list, ownMemberId, trip, today, members, t],
  );
  const hasOwn = !!list?.some((expense) => expense.deletedAt === null && expense.memberId === ownMemberId);

  const groupDailyMinor = trip.dailyBudget.amountMinor + members.reduce((sum, member) => sum + member.dailyBudgetMinor, 0);
  const totalTripMinor = groupDailyMinor * days;
  const money = (amountMinor: number) => formatMoney({ amountMinor, currency: trip.baseCurrency }, i18n.language);

  let body: ReactNode;
  if (expenses.isError) {
    body = (
      <View style={{ gap: spacing[2], alignItems: 'flex-start' }}>
        <Text style={[typography.scale.body, { color: theme.textPrimary }]}>{t('expenses.loadError')}</Text>
        <TextButton variant="secondary" label={t('trips.retry')} onPress={() => expenses.refetch()} />
      </View>
    );
  } else if (!list) {
    body = (
      <View testID="home-budget-loading" accessible accessibilityLabel={t('trips.loading')} accessibilityState={{ busy: true }}>
        <SkeletonBlock width="100%" height={BUDGET_SKELETON_HEIGHT} />
      </View>
    );
  } else if (ownMemberId === undefined || !me || !hasOwn) {
    body = (
      <View style={{ gap: spacing[1] }}>
        <Text style={[typography.scale.body, { color: theme.textPrimary }]}>{t('home.noExpenses')}</Text>
        {me && (
          <Text style={[typography.scale.body, { color: theme.textSecondary }]}>
            {t('home.ownBudget', { amount: money(me.spentMinor + me.leftMinor) })}
          </Text>
        )}
      </View>
    );
  } else {
    body = (
      <TripSpendChart
        style={chartStyle}
        days={dailySpend({ expenses: list, memberId: ownMemberId, startDate: trip.startDate, endDate: trip.endDate, today })}
        spentMinor={me.spentMinor}
        leftMinor={me.leftMinor}
        currency={trip.baseCurrency}
        onPress={() => router.navigate('/expenses')}
      />
    );
  }

  return (
    <Card testID="home-budget">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2], flexShrink: 1 }}>
          <Wallet aria-hidden size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={theme.icon} />
          <Text accessibilityRole="header" style={[typography.scale.h4, { color: theme.textPrimary, flexShrink: 1 }]}>
            {t('newTrip.summary.budgetTitle')}
          </Text>
        </View>
        {onChangeBudget && (
          <TextButton
            variant="secondary"
            label={t('newTrip.summary.change')}
            accessibilityLabel={t('home.changeBudget')}
            onPress={onChangeBudget}
          />
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: spacing[2] }}>
        <Text style={[typography.scale.numericLarge, { color: theme.textPrimary }]}>{formatMoney(trip.dailyBudget, i18n.language)}</Text>
        <Text style={[typography.scale.body, { color: theme.textSecondary }]}>
          {trip.travellerCount === 1 ? t('newTrip.summary.perDay') : t('newTrip.summary.perPerson')}
        </Text>
      </View>
      <Divider />
      <View style={{ gap: spacing[1] }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: spacing[2] }}>
          <Text style={[typography.scale.body, { color: theme.textSecondary }]}>{t('home.budgetTotal')}</Text>
          <Text style={[typography.scale.scheduleTitle, { color: theme.textPrimary, fontVariant: ['tabular-nums'] }]}>
            {money(totalTripMinor)}
          </Text>
        </View>
        {trip.travellerCount > 1 && (
          <Text style={[typography.scale.caption, { color: theme.textSecondary, fontVariant: ['tabular-nums'] }]}>
            {t('home.budgetGroupDaily', { amount: money(groupDailyMinor) })}
          </Text>
        )}
      </View>
      <Divider />
      {body}
      <SyncIndicator status={syncStatus} onRetry={requestSync} />
    </Card>
  );
}
