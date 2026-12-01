import { useWindowDimensions, View } from 'react-native';

import { Card } from '@/components/Card';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { TripHeroSkeleton } from '@/components/TripHeroSkeleton';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { spacing, layout, typography, components, radii, elevation, screenMetrics } = tokens;
const METRIC_COUNT = 3;

// Loading skeleton of the 1A trip view (DESIGN §8.15, Main.dc.html): the hero, the overlapping sheet, three level-0
// metric cards and the three section cards (Budget with its action placeholder), in the same column and gutters.
// No photo strip (a trip may have none). Hidden from screen readers: the caller announces "loading".
export function HomeSkeleton() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const side = width < layout.compactBreakpoint ? layout.compactGutter : layout.screenGutter;

  return (
    <View testID="home-skeleton" aria-hidden>
      <TripHeroSkeleton />
      <View
        testID="home-skeleton-sheet"
        style={{
          marginTop: -screenMetrics.tripOverview.sheetOverlap,
          borderTopLeftRadius: radii.xl,
          borderTopRightRadius: radii.xl,
          backgroundColor: theme.background,
          paddingTop: spacing[5],
        }}
      >
        <View
          style={{
            gap: layout.cardGap,
            paddingHorizontal: side,
            width: '100%',
            maxWidth: layout.maxContentWidth,
            alignSelf: 'center',
          }}
        >
          <View style={{ flexDirection: 'row', gap: spacing[2] }}>
            {Array.from({ length: METRIC_COUNT }, (_, index) => (
              <View
                key={index}
                testID="home-skeleton-metric"
                style={{
                  ...elevation[theme.mode].level0,
                  flex: 1,
                  backgroundColor: theme.surface,
                  borderRadius: components.card.radius,
                  padding: components.card.compactPadding,
                  borderWidth: components.card.borderWidth,
                  borderColor: theme.border,
                  gap: spacing[1],
                }}
              >
                <SkeletonBlock testID="home-skeleton-line" width="60%" height={typography.scale.caption.lineHeight} />
                <SkeletonBlock testID="home-skeleton-line" width="80%" height={typography.scale.scheduleTitle.lineHeight} />
              </View>
            ))}
          </View>
          <SkeletonCard testID="home-skeleton-flights" lines={[{ width: '70%' }, { width: '55%' }, { width: '45%' }]} />
          <SkeletonCard testID="home-skeleton-travellers" lines={[{ width: '55%' }, { width: '45%' }]} />
          <SkeletonCard
            testID="home-skeleton-budget"
            action
            lines={[{ width: '50%', numeric: true }, { width: '70%' }, { width: '45%' }]}
          />
        </View>
      </View>
    </View>
  );
}

type Line = { width: `${number}%`; numeric?: boolean };

// Matches the base `Card` (DESIGN §8.8) of `CurrentTrip`: H4 title bar, optional 48 dp action placeholder, and body/numeric lines.
function SkeletonCard({ testID, lines, action = false }: { testID: string; lines: Line[]; action?: boolean }) {
  return (
    <Card testID={testID}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] }}>
        <SkeletonBlock testID="home-skeleton-title" width="40%" height={typography.scale.h4.lineHeight} />
        {action && <SkeletonBlock testID="home-skeleton-action" width="20%" height={components.button.height} />}
      </View>
      {lines.map((line, index) => (
        <SkeletonBlock
          key={index}
          testID="home-skeleton-line"
          width={line.width}
          height={line.numeric ? typography.scale.numericLarge.lineHeight : typography.scale.body.lineHeight}
        />
      ))}
    </Card>
  );
}
