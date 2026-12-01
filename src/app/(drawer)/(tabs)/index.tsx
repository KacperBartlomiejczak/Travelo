import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import type { DrawerNavigationProp } from 'expo-router/drawer';
import { CircleX, Menu, Plus } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/IconButton';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Snackbar } from '@/components/Snackbar';
import { TextButton } from '@/components/TextButton';
import { TripsEmptyIllustration } from '@/components/TripsEmptyIllustration';
import { CurrentTrip } from '@/features/home/CurrentTrip';
import { HeroMenuButton } from '@/features/home/HeroMenuButton';
import { HomeSkeleton } from '@/features/home/HomeSkeleton';
import { PILL_HEIGHT, usePillClearance } from '@/features/nav/usePillClearance';
import { useCurrentTrip } from '@/hooks/useTrips';
import { useIsOffline } from '@/providers/BudgetSync';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { spacing, layout, typography, components, iconography, semantic } = tokens;

// Home screen: loading, error, empty, or the current trip (DESIGN §9.1, §10, §11.2).
// Every state has the menu button that opens the side panel with all trips.
// The "trip deleted" message lives here, not in CurrentTrip: that unmounts when the last trip is gone and while the next
// one loads, and the message has to survive both. The snackbar is drawn in every state, in the active theme.
export default function HomeScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const navigation = useNavigation<DrawerNavigationProp<Record<string, object | undefined>>>();
  const insets = useSafeAreaInsets();
  const clearance = usePillClearance();
  const { width } = useWindowDimensions();
  const isCompact = width < layout.compactBreakpoint;
  const trips = useCurrentTrip();
  const offline = useIsOffline();
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const { coverUploadFailed } = useLocalSearchParams<{ coverUploadFailed?: string }>();
  const create = () => router.push('/trips/new');
  const openMenu = () => navigation.openDrawer();

  // The wizard closes with this flag when the gallery cover could not be sent. The message is taken once and the flag
  // cleared on this screen's own route, so a re-render or returning to this screen does not show it again.
  const coverFailedPending = coverUploadFailed === '1';
  if (coverFailedPending && snackbar === null) setSnackbar(t('newTrip.summary.coverUploadFailed'));
  useEffect(() => {
    if (coverFailedPending) navigation.setParams({ coverUploadFailed: undefined });
  }, [coverFailedPending, navigation]);

  // The error replaces the skeleton without focus moving; VoiceOver needs it announced.
  useEffect(() => {
    if (trips.isError) AccessibilityInfo.announceForAccessibility(t('trips.loadError'));
  }, [trips.isError, t]);

  // The owner clears the message in `onHide`, so the same text can show again after a later delete.
  // Empty and error states pin buttons above the floating pill; the snackbar clears every pinned button
  // (DESIGN §8.13: above bottom navigation if present).
  const toast = (pinnedButtons = 0) => (
    <Snackbar
      message={snackbar}
      onHide={() => setSnackbar(null)}
      bottomOffset={PILL_HEIGHT + spacing[4] + pinnedButtons * (components.button.primaryHeight + spacing[3])}
    />
  );

  if (trips.data) {
    return (
      <>
        <CurrentTrip
          overview={trips.data.overview}
          budgetSyncStatus={trips.data.budgetSyncStatus}
          onOpenMenu={openMenu}
          onDeleted={() => setSnackbar(t('deleteTrip.deleted'))}
        />
        {toast()}
      </>
    );
  }

  if (trips.isPending) {
    // Same geometry as the trip view: the hero, metric row and three cards as placeholders, with the menu button pinned over it.
    return (
      <View testID="trips-screen" style={[styles.screen, { backgroundColor: theme.background }]}>
        <HeroMenuButton onPress={openMenu} />
        <View
          testID="trips-loading"
          accessible
          accessibilityLabel={t('trips.loading')}
          accessibilityState={{ busy: true }}
          style={styles.fill}
        >
          <HomeSkeleton />
        </View>
        {toast()}
      </View>
    );
  }

  let body: ReactNode;
  if (trips.isError) {
    body = (
      <View style={[styles.centered, { gap: spacing[3] }]}>
        <CircleX size={iconography.size.lg} strokeWidth={iconography.strokeWidth} color={semantic.error[theme.mode]} aria-hidden />
        <Text style={[typography.scale.body, styles.textCentered, { color: theme.textPrimary }]}>{t('trips.loadError')}</Text>
        <TextButton variant="secondary" label={t('trips.retry')} onPress={() => trips.refetch()} />
      </View>
    );
  } else {
    body = (
      <View style={styles.centered}>
        <TripsEmptyIllustration />
        <Text style={[typography.scale.h2, styles.textCentered, { color: theme.textPrimary, marginTop: spacing[6] }]}>
          {t('trips.empty.heading')}
        </Text>
        <Text style={[typography.scale.body, styles.textCentered, { color: theme.textSecondary, marginTop: spacing[2] }]}>
          {t('trips.empty.description')}
        </Text>
      </View>
    );
  }

  return (
    <View
      testID="trips-screen"
      style={[
        styles.screen,
        {
          backgroundColor: theme.background,
          paddingTop: insets.top + spacing[4],
          // O1: the pinned buttons and offline banner clear the floating pill plus the screen's own 24 dp.
          paddingBottom: clearance + layout.scrollBottomExtra,
          paddingHorizontal: isCompact ? layout.compactGutter : layout.screenGutter,
        },
      ]}
    >
      <View style={[styles.content, { maxWidth: layout.maxContentWidth }]}>
        <View style={[styles.titleRow, { gap: spacing[2] }]}>
          <IconButton icon={Menu} label={t('trips.openList')} onPress={openMenu} />
          <Text accessibilityRole="header" style={[typography.scale.h1, styles.title, { color: theme.textPrimary }]}>
            {t('trips.title')}
          </Text>
        </View>

        {body}

        {offline && (
          <View style={{ marginBottom: spacing[3] }}>
            <OfflineBanner />
          </View>
        )}
        <PrimaryButton label={t('trips.create')} icon={Plus} onPress={create} />
        {/* Discover's entry on the empty Trip tab (not shown in the error state). */}
        {!trips.isError && (
          <View style={{ marginTop: spacing[3] }}>
            <TextButton variant="secondary" label={t('trips.empty.discover')} onPress={() => router.push('/discover')} />
          </View>
        )}
      </View>
      {toast(trips.isError ? 1 : 2)}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  // Full width on phones, centred column on tablets (DESIGN §4.2).
  content: { flex: 1, width: '100%', alignSelf: 'center' },
  fill: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  title: { flexShrink: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  textCentered: { textAlign: 'center' },
});
