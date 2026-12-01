import { LinearGradient } from 'expo-linear-gradient';
import { Calendar } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { CoverImage } from '@/components/CoverImage';
import { formatDateRange } from '@/lib/date-time';
import { tripDayCount } from '@/lib/trip-days';
import type { TripSummary } from '@/schemas';
import { imageScrims, neutral, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { tripOverview } = tokens.screenMetrics;

// Top of the 1A trip overview (Main.dc.html, O9): a 390:268 cover photo under `headerScrim`,
// with the title (Manrope H1) and dates (Body Medium + calendar icon) in white above the overlapping sheet.
export function TripHero({ trip }: { trip: TripSummary }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const gutter = width < tokens.layout.compactBreakpoint ? tokens.layout.compactGutter : tokens.layout.screenGutter;
  const days = tripDayCount(trip.startDate, trip.endDate);

  return (
    <View testID="trip-hero" style={{ width: '100%', aspectRatio: tripOverview.heroAspectRatio, backgroundColor: theme.surfaceSecondary }}>
      <View testID="trip-hero-photo" aria-hidden style={StyleSheet.absoluteFill}>
        <CoverImage
          testID="trip-hero-image"
          cover={trip.coverImageUri}
          urls={trip.coverUrls}
          variant="full"
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient testID="trip-hero-scrim" {...imageScrims.header} style={StyleSheet.absoluteFill} />
      </View>
      <View
        style={{
          position: 'absolute',
          left: gutter,
          right: gutter,
          bottom: tripOverview.sheetOverlap + tokens.spacing[3],
          gap: tokens.spacing[1],
        }}
      >
        <Text accessibilityRole="header" style={[tokens.typography.scale.h1, { color: neutral[0] }]}>
          {trip.name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[1] }}>
          <Calendar
            aria-hidden
            size={tokens.iconography.size.xs}
            strokeWidth={tokens.iconography.strokeWidth}
            color={neutral[0]}
          />
          <Text style={[tokens.typography.scale.bodyMedium, { color: neutral[0], fontVariant: ['tabular-nums'], flexShrink: 1 }]}>
            {t('newTrip.summary.dateLine', {
              range: formatDateRange(trip.startDate, trip.endDate, i18n.language),
              days: t('newTrip.summary.days', { count: days }),
            })}
          </Text>
        </View>
      </View>
    </View>
  );
}
