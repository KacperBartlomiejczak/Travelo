import { LinearGradient } from 'expo-linear-gradient';
import { CircleAlert } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { CoverImage } from '@/components/CoverImage';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { TextButton } from '@/components/TextButton';
import { usePressScale } from '@/components/usePressScale';
import { findAirport } from '@/lib/airport-search';
import type { TripListItem } from '@/schemas';
import { iconography, imageScrims, neutral, radii, scrimInk, semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { spacing, typography } = tokens;
const { pastTripCard } = tokens.components;
const DAY_MS = 86_400_000;

type Props = {
  /** The past trips, already filtered and in display order. */
  trips: TripListItem[];
  state: 'loading' | 'error' | 'ready';
  onOpen: (tripId: string) => void;
  /** "See all": opens the full trip list (D34). */
  onSeeAll?: () => void;
};

function PastTripCard({ trip, onOpen }: { trip: TripListItem; onOpen: (tripId: string) => void }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { style: motionStyle, ...pressHandlers } = usePressScale();
  const place = findAirport(trip.destination)?.city ?? trip.destination;
  const friendCount = trip.travellerCount === undefined ? undefined : trip.travellerCount - 1;
  const friends = friendCount === undefined ? undefined : friendCount === 0 ? t('profile.pastSolo') : t('profile.pastFriends', { count: friendCount });
  // Dates are plain YYYY-MM-DD; read as UTC so the month never shifts with the time zone. Days count both ends.
  const date = new Intl.DateTimeFormat(i18n.language, { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(trip.startDate));
  const days = Math.round((Date.parse(trip.endDate) - Date.parse(trip.startDate)) / DAY_MS) + 1;
  const meta = t('profile.pastTripMeta', { date, days: t('newTrip.summary.days', { count: days }) });
  const label = [trip.name, place, friends].filter(Boolean).join(', ');
  const onPhoto = { color: neutral[0] };

  return (
    <Animated.View style={motionStyle}>
      <Pressable
        testID={`past-trip-card-${trip.id}`}
        accessibilityRole="button"
        accessibilityLabel={friends ? t('profile.pastTripLabel', { name: trip.name, place, friends }) : label}
        accessibilityHint={t('profile.pastTripHint')}
        onPress={() => onOpen(trip.id)}
        {...pressHandlers}
        style={{
          width: pastTripCard.width,
          minHeight: pastTripCard.height,
          borderRadius: pastTripCard.radius,
          overflow: 'hidden',
          backgroundColor: theme.surfaceSecondary,
        }}
      >
        <View aria-hidden style={StyleSheet.absoluteFill}>
          <CoverImage cover={trip.coverImageUri} urls={trip.coverUrls} variant="full" style={StyleSheet.absoluteFill} />
          <LinearGradient testID="past-trip-scrim" {...imageScrims.hero} style={StyleSheet.absoluteFill} />
        </View>
        {/* In flow, not absolute: the card grows when a 2-line title needs the room (D21). flex 1 is the spacer. */}
        <View testID="past-trip-pill-row" style={{ flex: 1, alignItems: 'flex-end', padding: spacing[3] }}>
          <View
            testID="past-trip-pill"
            style={{ borderRadius: radii.pill, paddingHorizontal: spacing[2], paddingVertical: spacing[1], backgroundColor: scrimInk }}
          >
            <Text style={[typography.scale.caption, onPhoto]}>{place}</Text>
          </View>
        </View>
        <View style={{ padding: spacing[3], gap: spacing[1] }}>
          <Text numberOfLines={2} style={[typography.scale.h4, onPhoto]}>
            {trip.name}
          </Text>
          {/* P3-a: friends and meta share one line, so the overlay is two lines over the scrim. */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1] }}>
            {friends ? (
              <>
                <Text style={[typography.scale.caption, onPhoto]}>{friends}</Text>
                <Text style={[typography.scale.caption, onPhoto]}>·</Text>
              </>
            ) : null}
            <Text style={[typography.scale.caption, onPhoto, { fontVariant: ['tabular-nums'] }]}>{meta}</Text>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

// Past-trips section of the profile (profile-upgrade D1, 5A): presentational, the list is filtered by the caller.
export function PastTrips({ trips, state, onOpen, onSeeAll }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const message = (key: string) => <Text style={[typography.scale.body, { color: theme.textSecondary }]}>{t(key)}</Text>;

  return (
    <View style={{ gap: spacing[1] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] }}>
        <Text accessibilityRole="header" style={[typography.scale.h4, { color: theme.textPrimary, flexShrink: 1 }]}>
          {t('profile.pastTitle')}
        </Text>
        {onSeeAll && <TextButton variant="ghost" label={t('profile.pastSeeAll')} onPress={onSeeAll} />}
      </View>
      {state === 'loading' ? (
        <View accessible accessibilityLabel={t('profile.pastLoading')} accessibilityState={{ busy: true }} style={{ flexDirection: 'row', gap: spacing[3] }}>
          {[0, 1].map((i) => (
            <View key={i} testID="past-trip-skeleton">
              <SkeletonBlock width={pastTripCard.width} height={pastTripCard.height} radius={pastTripCard.radius} />
            </View>
          ))}
        </View>
      ) : state === 'error' ? (
        <View testID="past-trips-error" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
          <CircleAlert
            testID="past-trips-error-icon"
            size={iconography.size.xs}
            strokeWidth={iconography.strokeWidth}
            color={semantic.error[theme.mode]}
            aria-hidden
          />
          <Text style={[typography.scale.body, { color: theme.textSecondary, flexShrink: 1 }]}>{t('profile.pastError')}</Text>
        </View>
      ) : trips.length === 0 ? (
        message('profile.pastEmpty')
      ) : (
        <ScrollView testID="past-trips-scroll" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing[3] }}>
          {trips.map((trip) => (
            <PastTripCard key={trip.id} trip={trip} onOpen={onOpen} />
          ))}
        </ScrollView>
      )}
    </View>
  );
}
