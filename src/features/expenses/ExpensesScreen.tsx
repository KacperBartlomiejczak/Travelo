import { useNavigation, useRouter } from 'expo-router';
import type { DrawerNavigationProp } from 'expo-router/drawer';
import { CircleX, Menu, Plus, Receipt } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/components/Card';
import { Fab } from '@/components/Fab';
import { IconButton } from '@/components/IconButton';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { Snackbar } from '@/components/Snackbar';
import { TextButton } from '@/components/TextButton';
import { TripsEmptyIllustration } from '@/components/TripsEmptyIllustration';
import { usePillClearance } from '@/features/nav/usePillClearance';
import { useCanEditExpense, useExpenses } from '@/hooks/useExpenses';
import { useIsTripOwner, useMyProfileId } from '@/hooks/useProfile';
import { useToday } from '@/hooks/useToday';
import { useCurrentTrip } from '@/hooks/useTrips';
import { findAirport } from '@/lib/airport-search';
import { computeExpenseBudget } from '@/lib/expense-budget';
import { tripDayCount } from '@/lib/trip-days';
import { useIsOffline } from '@/providers/BudgetSync';
import type { LocalExpense, TripOverview } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { BudgetHero } from './BudgetHero';
import { ExpenseSheet } from './ExpenseSheet';
import { ExpenseTimeline } from './ExpenseTimeline';
import { ExpensesHeader } from './ExpensesHeader';
import { SpendByPersonChart } from './SpendByPersonChart';

const { spacing, layout, typography } = tokens;
const { fab, offlineBanner } = tokens.components;

// Expenses tab (expenses D7, D9, D10, D11): the trip bar, then the budget. Loading, no trip, error and empty have their own
// views; offline the local data renders as usual and the banner sits above the floating pill.
// The floating add button, the empty-state action and the rows open the add / edit sheet (step 10, D14).
export function ExpensesScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const navigation = useNavigation<DrawerNavigationProp<Record<string, object | undefined>>>();
  const insets = useSafeAreaInsets();
  const clearance = usePillClearance();
  const { width } = useWindowDimensions();
  const trips = useCurrentTrip();
  const offline = useIsOffline();
  const side = width < layout.compactBreakpoint ? layout.compactGutter : layout.screenGutter;
  const openMenu = () => navigation.openDrawer();

  useEffect(() => {
    if (trips.isError) AccessibilityInfo.announceForAccessibility(t('trips.loadError'));
  }, [trips.isError, t]);

  let body: ReactNode;
  if (trips.data) {
    body = <TripExpenses overview={trips.data.overview} onOpenMenu={openMenu} offline={offline} />;
  } else if (trips.isPending) {
    body = (
      <View testID="expenses-loading" accessible accessibilityLabel={t('trips.loading')} accessibilityState={{ busy: true }} style={{ gap: spacing[4] }}>
        <ExpensesSkeleton />
      </View>
    );
  } else if (trips.isError) {
    body = <ErrorView message={t('trips.loadError')} onRetry={() => trips.refetch()} />;
  } else {
    body = (
      <ScrollView
        showsVerticalScrollIndicator={false}
        testID="expenses-no-trip-scroll"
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
        <Text style={[typography.scale.h3, { marginTop: spacing[4] }, { color: theme.textPrimary, textAlign: 'center' }]}>{t('trips.empty.heading')}</Text>
        <Text style={[typography.scale.body, { color: theme.textSecondary, textAlign: 'center' }]}>{t('trips.empty.description')}</Text>
        <View style={{ marginTop: spacing[4], alignSelf: 'stretch' }}>
          <PrimaryButton label={t('trips.create')} icon={Plus} onPress={() => router.push('/trips/new')} />
        </View>
      </ScrollView>
    );
  }

  return (
    <View
      testID="expenses-screen"
      style={{
        flex: 1,
        backgroundColor: theme.background,
        paddingTop: insets.top + spacing[4],
        paddingHorizontal: side,
      }}
    >
      <View style={{ flex: 1, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' }}>
        {/* Without a trip bar (loading, no trip, error) the panel is still one tap away, like on Home (trips-drawer P5). */}
        {!trips.data && (
          <View style={{ alignSelf: 'flex-start' }}>
            <IconButton icon={Menu} label={t('trips.openList')} onPress={openMenu} />
          </View>
        )}
        {body}
      </View>
    </View>
  );
}

type TripProps = { overview: TripOverview; onOpenMenu: () => void; offline: boolean };

function TripExpenses({ overview, onOpenMenu, offline }: TripProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const clearance = usePillClearance();
  const insets = useSafeAreaInsets();
  // The add / edit sheet stays mounted so BottomSheet's 180ms slide-out plays; `sheetPayload` keeps the last mode/expense until dismissed.
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetPayload, setSheetPayload] = useState<{ expense: LocalExpense | null }>({ expense: null });
  const [snackbar, setSnackbar] = useState<string | null>(null);
  // The sheet's closing animation outlives its trigger; a late second tap on Save would land on the FAB or a row beneath it.
  const closedAt = useRef(0);
  const openSheet = (expense: LocalExpense | null) => {
    if (Date.now() - closedAt.current >= tokens.motion.duration.slow) {
      setSheetPayload({ expense });
      setSheetOpen(true);
    }
  };
  const closeSheet = () => {
    closedAt.current = Date.now();
    setSheetOpen(false);
  };
  const [bannerHeight, setBannerHeight] = useState<number | null>(null);
  const { trip, members } = overview;
  const expenses = useExpenses(trip.id);
  const owner = useIsTripOwner(trip.ownerId);
  const myId = useMyProfileId();
  const canEdit = useCanEditExpense(overview);
  const today = useToday(findAirport(trip.destination)?.timezone ?? 'UTC');
  const ownMemberId = owner ? null : (members.find((member) => member.userId === myId)?.id ?? undefined);
  const list = expenses.data;
  // Above the pill; offline, above the banner slot (measured, so a wrapped banner is cleared too; its top padding is the gap).
  const fabLift = offline && bannerHeight !== null ? bannerHeight : clearance + spacing[4] + (offline ? offlineBanner.minHeight + spacing[3] : 0);
  const days = tripDayCount(trip.startDate, trip.endDate);
  // Before the trip the caption says day 1, after it the last day.
  const day = Math.min(days, Math.max(1, tripDayCount(trip.startDate, today)));

  const budget = useMemo(
    () =>
      list &&
      computeExpenseBudget({
        expenses: list,
        organizerDailyMinor: trip.dailyBudget.amountMinor,
        startDate: trip.startDate,
        endDate: trip.endDate,
        today,
        organizerName: t('newTrip.summary.you'),
        members,
      }),
    [list, trip, today, members, t],
  );
  // "Ja" (A2): the organizer is memberId null, a linked friend is their own member row.
  const me = ownMemberId === undefined ? undefined : budget?.people.find((person) => person.memberId === ownMemberId);

  useEffect(() => {
    if (expenses.isError) AccessibilityInfo.announceForAccessibility(t('expenses.loadError'));
  }, [expenses.isError, t]);

  return (
    <>
      <ExpensesHeader tripName={trip.name} onPress={onOpenMenu} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        testID="expenses-scroll"
        style={{ flex: 1 }}
        contentContainerStyle={{ gap: spacing[5], paddingTop: spacing[3], paddingBottom: (offline ? 0 : fabLift) + fab.size + spacing[4] }}
      >
        {expenses.isError ? (
          <ErrorView message={t('expenses.loadError')} onRetry={() => expenses.refetch()} />
        ) : !budget ? (
          <View testID="expenses-loading" accessible accessibilityLabel={t('trips.loading')} accessibilityState={{ busy: true }}>
            <ExpensesSkeleton hero />
          </View>
        ) : (
          <>
            <BudgetHero testID="budget-hero" group={budget.group} me={me} solo={members.length === 0} currency={trip.baseCurrency} day={day} days={days} />
            {list && list.length > 0 && <SpendByPersonChart people={budget.people} currency={trip.baseCurrency} />}
            {list && list.length === 0 ? (
              <Card testID="expenses-empty" variant="grouped">
                <View style={{ alignItems: 'center', gap: spacing[2] }}>
                  {/* 56 like the FAB: ExpensesEmpty.dc.html has no own token for this circle. */}
                  <View
                    style={{
                      width: fab.size,
                      height: fab.size,
                      borderRadius: tokens.radii.pill,
                      backgroundColor: theme.primarySoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: spacing[2],
                    }}
                  >
                    <Receipt aria-hidden size={tokens.iconography.size.lg} strokeWidth={tokens.iconography.strokeWidth} color={theme.primary} />
                  </View>
                  <Text accessibilityRole="header" style={[typography.scale.h3, { color: theme.textPrimary, textAlign: 'center' }]}>
                    {t('empty.expenses.title')}
                  </Text>
                  <Text style={[typography.scale.body, { color: theme.textSecondary, textAlign: 'center' }]}>{t('empty.expenses.body')}</Text>
                  <View style={{ marginTop: spacing[3], alignSelf: 'stretch' }}>
                    <PrimaryButton label={t('empty.expenses.action')} icon={Plus} onPress={() => openSheet(null)} />
                  </View>
                </View>
              </Card>
            ) : null}
            {list && list.length > 0 && (
              <ExpenseTimeline expenses={list} people={budget.people} currency={trip.baseCurrency} today={today} canEdit={canEdit} onEditExpense={openSheet} />
            )}
          </>
        )}
      </ScrollView>
      {/* D24: while the list is empty, the empty state's action is the only add button. */}
      {list && list.length > 0 && (
        <View testID="fab-slot" style={{ position: 'absolute', right: spacing[5], bottom: fabLift }}>
          <Fab testID="fab-add-expense" label={t('a11y.addExpense')} onPress={() => openSheet(null)} />
        </View>
      )}
      {offline && (
        <View testID="offline-banner-slot" onLayout={(event) => setBannerHeight(event.nativeEvent.layout.height)} style={{ paddingTop: spacing[3], paddingBottom: clearance + spacing[3] }}>
          <OfflineBanner />
        </View>
      )}
      <ExpenseSheet
        visible={sheetOpen}
        overview={overview}
        expense={sheetPayload.expense}
        today={today}
        onClose={closeSheet}
        onDismissed={() => {
          if (!sheetOpen) setSheetPayload({ expense: null });
        }}
        onSaved={setSnackbar}
      />
      <Snackbar message={snackbar} onHide={() => setSnackbar(null)} bottomOffset={clearance - insets.bottom + fab.size + spacing[2]} />
    </>
  );
}

function ErrorView({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing[3], paddingVertical: spacing[6] }}>
      <CircleX size={tokens.iconography.size.lg} strokeWidth={tokens.iconography.strokeWidth} color={tokens.semantic.error[theme.mode]} aria-hidden />
      <Text style={[typography.scale.body, { color: theme.textPrimary, textAlign: 'center' }]}>{message}</Text>
      <TextButton variant="secondary" label={t('trips.retry')} onPress={onRetry} />
    </View>
  );
}

// Same geometry as the loaded view: the trip bar (unless already drawn) and the budget card with its toggle and amount.
function ExpensesSkeleton({ hero = false }: { hero?: boolean }) {
  return (
    <>
      {!hero && <SkeletonBlock width="60%" height={typography.scale.h3.lineHeight} />}
      <Card>
        <SkeletonBlock width="100%" height={tokens.components.segmentedControl.height} />
        <SkeletonBlock width="55%" height={typography.scale.numericDisplay.lineHeight} />
        <SkeletonBlock width="40%" height={typography.scale.body.lineHeight} />
      </Card>
    </>
  );
}
