import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SegmentedControl } from '@/components/SegmentedControl';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { TextButton } from '@/components/TextButton';
import { DiscoverScreen } from '@/features/discover/DiscoverScreen';
import { EmptyScreen } from '@/features/nav/EmptyScreen';
import { TripPlanSide } from '@/features/plan/TripPlanSide';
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
  const insets = useSafeAreaInsets();
  const clearance = usePillClearance();
  const { width } = useWindowDimensions();
  const [mode, setMode] = useState<Mode>('plan');
  const [hideHeader, setHideHeader] = useState(false);
  const trips = useCurrentTrip();
  const gutter = width < layout.compactBreakpoint ? layout.compactGutter : layout.screenGutter;
  const column = { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' } as const;

  // Without a current trip (loading, error, none) there is no switch (D3); only "none" is the plain placeholder.
  // Exception (D8): a reload after the first load (trip switch) keeps the tree so Discover state survives.
  const [hadTrip, setHadTrip] = useState(false);
  const show = !!trips.data || (hadTrip && trips.isPending);
  if (hadTrip !== show) setHadTrip(show);
  if (!show && !trips.isPending && !trips.isError) return <EmptyScreen title={t('nav.plan')} message={t('nav.comingSoon')} />;
  // U1: loading is a skeleton, an error has a retry; no switch until a trip exists (D3), no fade into content (D3 ui-polish).
  if (!show) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background, paddingTop: insets.top + spacing[4], paddingHorizontal: gutter }}>
        <View style={[column, { gap: spacing[4] }]}>
          <Text accessibilityRole="header" style={[typography.scale.h1, { color: theme.textPrimary }]}>
            {t('nav.plan')}
          </Text>
          {trips.isError ? (
            <View style={{ gap: spacing[2], alignItems: 'flex-start' }}>
              <Text style={[typography.scale.body, { color: theme.textPrimary }]}>{t('trips.loadError')}</Text>
              <TextButton variant="secondary" label={t('trips.retry')} onPress={() => void trips.refetch()} />
            </View>
          ) : (
            <View testID="plan-loading-skeleton" accessibilityLabel={t('plan.side.loading')} style={{ gap: spacing[3] }}>
              <SkeletonBlock width="100%" height={spacing[10]} />
              <SkeletonBlock width="100%" height={spacing[10]} />
            </View>
          )}
        </View>
      </View>
    );
  }

  const showHeader = !(mode === 'plan' && hideHeader);

  return (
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
            paddingBottom: clearance + layout.scrollBottomExtra,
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
              />
            )}
          </View>
        </View>
      ) : (
        <DiscoverScreen bottomInset={clearance} destination={trips.data?.overview.trip.destination} />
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
      </View>
    </View>
  );
}
