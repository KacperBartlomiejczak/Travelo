import { useWindowDimensions } from 'react-native';

import { tokens } from '@/theme/tokens';

import { SkeletonBlock } from './SkeletonBlock';

const { heroAspectRatio } = tokens.screenMetrics.tripOverview;

// Placeholder with the 1A hero's 390:268 geometry while the current trip loads (DESIGN §8.15, Main.dc.html):
// a full-width, square-cornered SkeletonBlock that shimmers and respects reduce motion.
export function TripHeroSkeleton() {
  const { width } = useWindowDimensions();
  return <SkeletonBlock testID="trip-hero-skeleton" width="100%" height={width / heroAspectRatio} radius={0} />;
}
