import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation, useRouter } from 'expo-router';
import type { DrawerNavigationProp } from 'expo-router/drawer';
import { CircleAlert, Menu, Plus } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/IconButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SegmentedControl } from '@/components/SegmentedControl';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { Snackbar } from '@/components/Snackbar';
import { TextButton } from '@/components/TextButton';
import { TripsEmptyIllustration } from '@/components/TripsEmptyIllustration';
import { DiscoverScreen } from '@/features/discover/DiscoverScreen';
import { PlaceAction, PlacesNote } from '@/features/discover/PlaceAction';
import { RecalculateBar } from '@/features/plan/RecalculateBar';
import type { PlacePick } from '@/features/plan/selectedPlaces';
import { TripPlanSide } from '@/features/plan/TripPlanSide';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useCurrentTrip } from '@/hooks/useTrips';
import { usePillClearance } from '@/features/nav/usePillClearance';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { layout, spacing, typography } = tokens;

type Mode = 'plan' | 'discover';

// The Plan tab (plan-discover-switch D1-D6, 4A; alpine-redesign D31): an h1 "Plan" over a "Plan" / "Odkryj" switch;
// Discover renders inside the tab. Both header and switch hide during PlanWizard and PlanGenerating.
export function PlanScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const navigation = useNavigation<DrawerNavigationProp<Record<string, object | undefined>>>();
  const insets = useSafeAreaInsets();
  const clearance = usePillClearance();
  const { width } = useWindowDimensions();
  const [mode, setMode] = useState<Mode>('plan');
  const [hideHeader, setHideHeader] = useState(false);
  const trips = useCurrentTrip();
  const keyboardVisible = useKeyboardVisible();
  // Discover picks per trip, shared by both sides; in memory only, so a restart forgets them.
  const [picks, setPicks] = useState<Record<string, PlacePick[]>>({});
  const [sheetOpen, setSheetOpen] = useState(false);
  const [barShown, setBarShown] = useState(false);
  /** Counts picks, so each one restarts the confirmation. */
  const [picked, setPicked] = useState<{ n: number; shown: boolean }>({ n: 0, shown: false });
  /** The places the sheet sent off, until the Plan side takes them. */
  const [run, setRun] = useState<string[] | null>(null);
  const takeRun = useCallback(() => setRun(null), []);
  const removePicks = useCallback((tripId: string, ids: string[]) => {
    setPicks((all) => ({ ...all, [tripId]: (all[tripId] ?? []).filter((p) => !ids.includes(p.placeId)) }));
    // "The place waits..." is no longer true.
    setPicked(({ n }) => ({ n, shown: false }));
  }, []);
  const gutter = width < layout.compactBreakpoint ? layout.compactGutter : layout.screenGutter;
  const column = { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' } as const;

  // Without a current trip (loading, error, none) there is no switch (D3).
  // Exception (D8): a reload after the first load (trip switch) keeps the tree so Discover state survives.
  const [hadTrip, setHadTrip] = useState(false);
  const show = !!trips.data || (hadTrip && trips.isPending);
  if (hadTrip !== show) setHadTrip(show);
  // U1/U1b: loading is a skeleton, an error has a retry, no trip is the Expenses no-trip state; no switch until a trip exists (D3).
  if (!show) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background, paddingTop: insets.top + spacing[4], paddingHorizontal: gutter }}>
        <View style={[column, { flex: 1, gap: spacing[4] }]}>
          {/* U1c: like Expenses without a trip, the trips panel stays one tap away (only with no trip at all). */}
          {!trips.isPending && !trips.isError && (
            <View style={{ alignSelf: 'flex-start' }}>
              <IconButton icon={Menu} label={t('trips.openList')} onPress={() => navigation.openDrawer()} />
            </View>
          )}
          <Text accessibilityRole="header" style={[typography.scale.h1, { color: theme.textPrimary }]}>
            {t('nav.plan')}
          </Text>
          {trips.isError ? (
            <View testID="plan-error" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing[3], paddingBottom: clearance + layout.scrollBottomExtra }}>
              <CircleAlert
                testID="plan-error-icon"
                size={tokens.iconography.size.lg}
                strokeWidth={tokens.iconography.strokeWidth}
                color={tokens.semantic.error[theme.mode]}
                aria-hidden
              />
              <Text style={[typography.scale.body, { color: theme.textPrimary, textAlign: 'center' }]}>{t('trips.loadError')}</Text>
              <TextButton variant="secondary" label={t('trips.retry')} onPress={() => void trips.refetch()} />
            </View>
          ) : trips.isPending ? (
            <View
              testID="plan-loading-skeleton"
              accessible
              accessibilityLabel={t('plan.side.loading')}
              accessibilityState={{ busy: true }}
              style={{ gap: spacing[3] }}
            >
              <SkeletonBlock width="100%" height={spacing[10]} />
              <SkeletonBlock width="100%" height={spacing[10]} />
            </View>
          ) : (
            <ScrollView
              showsVerticalScrollIndicator={false}
              testID="plan-no-trip-scroll"
              style={{ flex: 1 }}
              contentContainerStyle={{
                flexGrow: 1,
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing[2],
                paddingBottom: clearance + layout.scrollBottomExtra,
              }}
            >
              <TripsEmptyIllustration />
              <Text style={[typography.scale.h3, { marginTop: spacing[4], color: theme.textPrimary, textAlign: 'center' }]}>{t('trips.empty.heading')}</Text>
              <Text style={[typography.scale.body, { color: theme.textSecondary, textAlign: 'center' }]}>{t('trips.empty.description')}</Text>
              <View style={{ marginTop: spacing[4], alignSelf: 'stretch' }}>
                <PrimaryButton label={t('trips.create')} icon={Plus} onPress={() => router.push('/trips/new')} />
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    );
  }

  const showHeader = !(mode === 'plan' && hideHeader);
  const trip = trips.data?.overview.trip;
  const tripPicks = (trip && picks[trip.id]) ?? [];
  const tripRef = trip && { tripId: trip.id, ownerId: trip.ownerId };

  return (
    // TripPlanSide passes this top padding to PlanWizard as the keyboard offset; change them together.
    <View testID="plan-screen" style={{ flex: 1, backgroundColor: theme.background, paddingTop: insets.top + spacing[4] }}>
      {showHeader && (
        <View style={{ paddingHorizontal: gutter }}>
          <View style={[column, { gap: spacing[2] }]}>
            <Text accessibilityRole="header" style={[typography.scale.h1, { color: theme.textPrimary }]}>
              {t(mode === 'discover' ? 'nav.discover' : 'nav.plan')}
            </Text>
            <SegmentedControl
              label={t('nav.planView')}
              options={[
                { value: 'plan', label: t('nav.plan') },
                { value: 'discover', label: t('nav.discover') },
              ]}
              value={mode}
              onChange={setMode}
            />
          </View>
        </View>
      )}
      <View style={{ flex: 1 }}>
      {mode === 'plan' ? (
        <View
          testID="plan-content"
          style={{
            flex: 1,
            paddingTop: showHeader ? spacing[4] : 0,
            paddingBottom: barShown ? 0 : clearance + layout.scrollBottomExtra,
            paddingHorizontal: gutter,
          }}
        >
          <View style={[column, { flex: 1 }]}>
            {trips.data && (
              <TripPlanSide
                key={trips.data.overview.trip.id}
                trip={trips.data.overview.trip}
                members={trips.data.overview.members}
                organizerUsername={trips.data.overview.organizerUsername}
                onHideHeaderChange={setHideHeader}
                recalculate={run}
                onRecalculateTaken={takeRun}
                onPlacesUsed={removePicks}
                picks={tripPicks}
                onShowPlaces={() => setSheetOpen(true)}
              />
            )}
          </View>
        </View>
      ) : (
        <DiscoverScreen
          embedded
          bottomInset={barShown ? 0 : clearance}
          destination={trip?.destination}
          placesNote={tripRef && <PlacesNote {...tripRef} />}
          placeAction={
            tripRef &&
            ((place) => (
              <PlaceAction
                key={`${tripRef.tripId}-${place.placeId}`}
                {...tripRef}
                members={trips.data!.overview.members}
                place={{ placeId: place.placeId, name: place.name }}
                picks={tripPicks}
                onPick={(pick) => {
                  setPicks((all) => ({ ...all, [tripRef.tripId]: [...(all[tripRef.tripId] ?? []), pick] }));
                  setPicked(({ n }) => ({ n: n + 1, shown: true }));
                }}
                onUnpick={(placeId) => removePicks(tripRef.tripId, [placeId])}
              />
            ))
          }
        />
      )}
      {showHeader && (
        // D55: content scrolling up fades out under the switch instead of a hard edge; height matches the content's top padding.
        <LinearGradient
          testID="plan-header-fade"
          // shortcut: appending "00" works only for 6-digit hex background tokens (guarded in tokens.test.ts); use a real alpha helper if tokens change format.
          colors={[theme.background, `${theme.background}00`]}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: spacing[4] }}
        />
      )}
      {/* Inside the content, which ends above the bar, so it covers neither the bar nor the navigation. */}
      <Snackbar
        message={picked.shown ? t('plan.requests.placeAccepted') : null}
        restartKey={picked.n}
        onHide={() => setPicked(({ n }) => ({ n, shown: false }))}
      />
      </View>
      {trip && (
        // In the layout, under the content, so it never covers the last card or the offline banner.
        <View style={{ paddingHorizontal: gutter }}>
          <RecalculateBar
            key={trip.id}
            tripId={trip.id}
            ownerId={trip.ownerId}
            destination={trip.destination}
            members={trips.data!.overview.members}
            picks={tripPicks}
            onRemovePick={(placeId) => removePicks(trip.id, [placeId])}
            sheetOpen={sheetOpen}
            onSheetChange={setSheetOpen}
            onRecalculate={(ids) => {
              setRun(ids);
              setMode('plan');
            }}
            hidden={!showHeader || keyboardVisible}
            bottomPadding={clearance + spacing[4]}
            onShownChange={setBarShown}
          />
        </View>
      )}
    </View>
  );
}
