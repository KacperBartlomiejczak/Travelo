import { LinearGradient } from 'expo-linear-gradient';
import { Calendar } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Animated, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CoverImage } from '@/components/CoverImage';
import { formatDateRange } from '@/lib/date-time';
import { tripDayCount } from '@/lib/trip-days';
import type { TripSummary } from '@/schemas';
import { imageScrims, neutral, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { tripOverview } = tokens.screenMetrics;

// Top of the 1A trip overview (Main.dc.html, O9): a 390:268 cover photo under `heroScrim` (DESIGN §2.7) and a status-bar scrim,
// with the title (Manrope H1) and dates (Body Medium + calendar icon) in white above the overlapping sheet.
export function TripHero({ trip, scrollY }: { trip: TripSummary; scrollY?: Animated.Value }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const gutter = width < tokens.layout.compactBreakpoint ? tokens.layout.compactGutter : tokens.layout.screenGutter;
  const days = tripDayCount(trip.startDate, trip.endDate);
  // D41: the title block grows up from its bottom anchor; give the title only as many lines as fit between the dates and
  // the round menu buttons (pinned insets.top + spacing[2], one icon button tall), so it is never covered and never clipped.
  const { h1, bodyMedium } = tokens.typography.scale;
  const bottom = tripOverview.sheetOverlap + tokens.spacing[3];
  const buttonsClear = insets.top + tokens.spacing[2] + tokens.components.iconButton.size + tokens.spacing[2];
  const titleSpace =
    width / tripOverview.heroAspectRatio - bottom - buttonsClear - tokens.spacing[1] - bodyMedium.lineHeight * fontScale;
  // shortcut: at extreme scale on a narrow phone even one line may not fit; we keep one line rather than hide the name.
  const titleLines = Math.max(1, Math.min(2, Math.floor(titleSpace / (h1.lineHeight * fontScale))));
  // D41, §7.2: scrolling fades the title block (opacity only) to 0 by the offset where its top edge would reach the
  // bottom of the round buttons, so it is never drawn under them. Scroll-linked, not timed, so reduce motion keeps it.
  const [titleTop, setTitleTop] = useState<number | null>(null);
  const fadeEnd = titleTop === null ? null : Math.max(1, titleTop - (insets.top + tokens.spacing[2] + tokens.components.iconButton.size));
  const opacity =
    scrollY && fadeEnd !== null
      ? scrollY.interpolate({ inputRange: [0, fadeEnd], outputRange: [1, 0], extrapolate: 'clamp' })
      : 1;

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
        <LinearGradient testID="trip-hero-scrim" {...imageScrims.hero} style={StyleSheet.absoluteFill} />
        <LinearGradient
          testID="trip-hero-status-scrim"
          {...imageScrims.statusBar}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: buttonsClear }}
        />
      </View>
      <Animated.View
        testID="trip-hero-title-block"
        onLayout={(event) => setTitleTop(event.nativeEvent.layout.y)}
        style={{
          opacity,
          position: 'absolute',
          left: gutter,
          right: gutter,
          bottom,
          gap: tokens.spacing[1],
        }}
      >
        <Text
          accessibilityRole="header"
          numberOfLines={titleLines}
          style={[h1, { color: neutral[0] }]}
        >
          {trip.name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[1] }}>
          <Calendar
            aria-hidden
            size={tokens.iconography.size.xs}
            strokeWidth={tokens.iconography.strokeWidth}
            color={neutral[0]}
          />
          <Text numberOfLines={1} style={[bodyMedium, { color: neutral[0], fontVariant: ['tabular-nums'], flexShrink: 1 }]}>
            {t('newTrip.summary.dateLine', {
              range: formatDateRange(trip.startDate, trip.endDate, i18n.language),
              days: t('newTrip.summary.days', { count: days }),
            })}
          </Text>
        </View>
      </Animated.View>
    </View>
  );
}
