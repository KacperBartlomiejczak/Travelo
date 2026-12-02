import { CalendarDays, Flag, Luggage, Plane, Route, type LucideIcon } from 'lucide-react-native';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, useWindowDimensions, View } from 'react-native';

import { Card } from '@/components/Card';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import type { TravelStats } from '@/lib/travel-stats';
import { radii, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { spacing, typography, iconography } = tokens;

type Props = {
  /** The numbers; without them (the list failed and the phone has no copy) every value is a dash. */
  stats?: TravelStats;
  /** The trip list is still loading: the values are pulsing skeletons. */
  loading: boolean;
};

const ITEMS: { key: keyof TravelStats; Icon: LucideIcon }[] = [
  { key: 'trips', Icon: Luggage },
  { key: 'countries', Icon: Flag },
  { key: 'days', Icon: CalendarDays },
  { key: 'flights', Icon: Plane },
  { key: 'km', Icon: Route },
];

// Above this font scale the two-column grid gives way to one column, so no label is cut off (same limit as the pill
// navigation, pill-nav-and-dialog R1).
const MAX_FONT_SCALE_TWO_COLUMNS = 1.3;
const EARTH_KM = 40075;

// The stats card of the profile (profile-screen A6): a title and a grid of five stats, two columns with "km" alone on
// the last row, one column at large Dynamic Type. Each stat is a single screen-reader element, "<value> <label>". While the
// values load, the card is a single "loading" element and the values are skeletons of the same size (§10.18).
export function TravelStatsCard({ stats, loading }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const format = useMemo(() => new Intl.NumberFormat(i18n.language), [i18n.language]);
  const oneDecimal = useMemo(() => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }), [i18n.language]);

  const columns = fontScale > MAX_FONT_SCALE_TWO_COLUMNS ? 1 : 2;
  const rows = Array.from({ length: Math.ceil(ITEMS.length / columns) }, (_, row) => ITEMS.slice(row * columns, (row + 1) * columns));

  return (
    <Card>
      <Text accessibilityRole="header" style={[typography.scale.h4, { color: theme.textPrimary }]}>
        {t('profile.statsTitle')}
      </Text>
      <View
        accessible={loading}
        accessibilityLabel={loading ? t('profile.statsLoading') : undefined}
        accessibilityState={loading ? { busy: true } : undefined}
        style={{ gap: spacing[2] }}
      >
        {rows.map((row) => (
          <View key={row[0].key} testID="stats-row" style={{ flexDirection: 'row', gap: spacing[2] }}>
            {row.map(({ key, Icon }) => {
              // D34: km also says how many times around the Earth (40 075 km), to one decimal.
              const label =
                key === 'km' && stats
                  ? t('profile.stats.kmEarth', { times: oneDecimal.format(stats.km / EARTH_KM) })
                  : t(`profile.stats.${key}`);
              const value = stats ? format.format(stats[key]) : '–';
              const spoken = stats ? value : t('profile.noData');
              return (
                <View
                  key={key}
                  testID={`stat-${key}`}
                  accessible={!loading}
                  accessibilityLabel={loading ? undefined : `${spoken} ${label}`}
                  style={{ flex: 1, gap: spacing[1], padding: spacing[3], borderRadius: radii.sm, backgroundColor: theme.surfaceSecondary }}
                >
                  <Icon size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={theme.iconMuted} aria-hidden />
                  {loading ? (
                    <SkeletonBlock testID="stat-skeleton" width={spacing[12]} height={typography.scale.numericLarge.lineHeight * fontScale} />
                  ) : (
                    <Text style={[typography.scale.numericLarge, { color: theme.textPrimary }]}>{value}</Text>
                  )}
                  <Text style={[typography.scale.caption, { color: theme.textSecondary }]}>{label}</Text>
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </Card>
  );
}
