import { Check, CircleAlert, Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CoverImage } from '@/components/CoverImage';
import { IconButton } from '@/components/IconButton';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { TextButton } from '@/components/TextButton';
import { usePressScale } from '@/components/usePressScale';
import { useCurrentTrip, useSelectTrip, useTripList } from '@/hooks/useTrips';
import { formatDateRange } from '@/lib/date-time';
import { deviceToday, tripSections } from '@/lib/trip-sections';
import { useIsOffline } from '@/providers/BudgetSync';
import type { TripListItem } from '@/schemas';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { onClose: () => void; onCreate: () => void };

const SKELETON_ROWS = 3;

const { drawer, skeleton } = tokens.components;
const { focusRing, spacing } = tokens;
const styles = tokens.typography.scale;
// The rows sit inset from the panel edge and 4dp apart (D5, Drawer.dc.html).
const listInset = { paddingHorizontal: spacing[4], gap: spacing[1] };

// The side panel (trips-drawer D4, P1; Alpine "Your trips" drawer): every trip in "Nadchodzące" / "Minione", the open
// one marked, "Nowa podróż" pinned at the bottom. Follows the system theme (A7).
export function TripsDrawer({ onClose, onCreate }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const trips = useTripList();
  const currentId = useCurrentTrip().data?.overview.trip.id;
  const selectTrip = useSelectTrip();
  const offline = useIsOffline();

  // The open trip only closes the panel: choosing it again would reload the home screen for nothing.
  function open(tripId: string) {
    if (tripId !== currentId) selectTrip.mutate(tripId);
    onClose();
  }

  // A list already shown stays when a later read fails (§12); the error shows only when there is nothing to show.
  let body;
  if (trips.data && trips.data.length === 0) {
    // No trips is never an empty panel (D5).
    body = (
      <View style={{ paddingHorizontal: spacing[4], paddingTop: spacing[4], gap: spacing[1] }}>
        <Text style={[styles.bodyMedium, { color: theme.textPrimary }]}>{t('trips.empty.heading')}</Text>
        <Text style={[styles.body, { color: theme.textSecondary }]}>{t('trips.empty.description')}</Text>
      </View>
    );
  } else if (trips.data) {
    const { upcoming, past } = tripSections(trips.data, deviceToday(new Date()));
    body = (
      <>
        <Section id="upcoming" title={t('drawer.upcoming')} trips={upcoming} currentId={currentId} onOpen={open} />
        <Section id="past" title={t('drawer.past')} trips={past} currentId={currentId} onOpen={open} />
      </>
    );
  } else if (trips.isError) {
    body = (
      <View style={{ paddingHorizontal: spacing[4], paddingTop: spacing[4], gap: spacing[3], alignItems: 'flex-start' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
          <CircleAlert
            testID="drawer-error-icon"
            size={tokens.iconography.size.sm}
            strokeWidth={tokens.iconography.strokeWidth}
            color={semantic.error[theme.mode]}
            aria-hidden
          />
          <Text style={[styles.body, { color: theme.textPrimary, flexShrink: 1 }]}>{t('trips.loadError')}</Text>
        </View>
        <TextButton variant="secondary" label={t('trips.retry')} onPress={() => trips.refetch()} />
      </View>
    );
  } else {
    body = <SkeletonRows />;
  }

  return (
    <View testID="trips-drawer" style={{ flex: 1, paddingTop: insets.top + spacing[4] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: spacing[5], paddingRight: spacing[4] }}>
        <Text accessibilityRole="header" style={[styles.h1, { color: theme.textPrimary, flexShrink: 1 }]}>
          {t('trips.title')}
        </Text>
        <IconButton icon={X} label={t('common.close')} onPress={onClose} />
      </View>
      <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: spacing[2] }}>
        {body}
      </ScrollView>
      <View
        testID="drawer-footer"
        style={{ paddingHorizontal: spacing[4], paddingTop: spacing[3], paddingBottom: insets.bottom + spacing[4], gap: spacing[3] }}
      >
        {offline && <OfflineBanner />}
        <PrimaryButton label={t('drawer.newTrip')} icon={Plus} onPress={onCreate} />
      </View>
    </View>
  );
}

type SectionProps = {
  id: 'upcoming' | 'past';
  title: string;
  trips: TripListItem[];
  currentId: string | undefined;
  onOpen: (tripId: string) => void;
};

function Section({ id, title, trips, currentId, onOpen }: SectionProps) {
  const theme = useTheme();
  if (trips.length === 0) return null;
  return (
    <View testID={`drawer-section-${id}`}>
      <Text
        accessibilityRole="header"
        style={[styles.label, { color: theme.textSecondary, marginHorizontal: spacing[4], paddingHorizontal: spacing[1], paddingTop: spacing[5], paddingBottom: spacing[2] }]}
      >
        {title}
      </Text>
      <View testID={`drawer-list-${id}`} style={listInset}>
        {trips.map((trip) => (
          <TripRow key={trip.id} trip={trip} selected={trip.id === currentId} onPress={() => onOpen(trip.id)} />
        ))}
      </View>
    </View>
  );
}

type RowProps = { trip: TripListItem; selected: boolean; onPress: () => void };

// Trip row as in the mockup (D5): a rounded 8dp-padded row, thumbnail, name over a "dates · people" caption, a check on
// the open trip. The open trip is marked by the `primarySoft` tint and the check, never colour alone; pressed is
// `surfaceSecondary`, focused a 2dp inset focus ring paid for by the padding so the text stays put.
function TripRow({ trip, selected, onPress }: RowProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const { style: motionStyle, ...pressHandlers } = usePressScale(tokens.motion.press.card);
  const dates = formatDateRange(trip.startDate, trip.endDate, i18n.language);
  // A copy kept from before has no count (profile-upgrade D1): dates only.
  const meta = trip.travellerCount === undefined ? dates : `${dates} · ${t('drawer.people', { count: trip.travellerCount })}`;
  // The placeholder surface sits behind the cover while it loads; on the selected (tinted) row it takes the panel's
  // surface instead, so it stays visible (D8).
  const thumbnail = {
    width: drawer.thumbnailSize,
    height: drawer.thumbnailSize,
    borderRadius: tokens.radii.sm,
    backgroundColor: selected ? theme.surfaceElevated : theme.surfaceSecondary,
  };
  return (
    <Animated.View style={motionStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('drawer.trip', { name: trip.name, dates })}
        accessibilityState={{ selected }}
        onPress={onPress}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        {...pressHandlers}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing[3],
          padding: spacing[2] - (focused ? focusRing.width : 0),
          borderRadius: tokens.radii.md,
          backgroundColor: pressed ? theme.surfaceSecondary : selected ? theme.primarySoft : undefined,
          ...(focused ? { borderWidth: focusRing.width, borderColor: semantic[focusRing.color][theme.mode] } : {}),
        })}
      >
        <CoverImage testID="trip-row-cover" cover={trip.coverImageUri} urls={trip.coverUrls} variant="thumbnail" style={thumbnail} />
        <View style={{ flex: 1, gap: drawer.textGap }}>
          <Text numberOfLines={2} style={[styles.bodyMedium, { color: theme.textPrimary }]}>
            {trip.name}
          </Text>
          <Text style={[styles.caption, { color: theme.textSecondary }]}>{meta}</Text>
        </View>
        {selected && (
          <Check
            testID="trip-row-check"
            aria-hidden
            size={tokens.iconography.size.sm}
            strokeWidth={tokens.iconography.strokeWidth}
            color={theme.primary}
            style={{ marginRight: drawer.checkInset }}
          />
        )}
      </Pressable>
    </Animated.View>
  );
}

// Placeholder rows with a list row's geometry while the list loads. SkeletonBlock shimmers, and is a static two-tone
// under reduce motion (D22).
function SkeletonRows() {
  const { t } = useTranslation();
  return (
    <View testID="drawer-loading" accessible accessibilityLabel={t('trips.loading')} accessibilityState={{ busy: true }} style={listInset}>
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <View
          key={index}
          testID="drawer-skeleton-row"
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3], padding: spacing[2] }}
        >
          <SkeletonBlock testID="drawer-skeleton-thumbnail" width={drawer.thumbnailSize} height={drawer.thumbnailSize} radius={tokens.radii.sm} />
          <View style={{ flex: 1, gap: spacing[2] }}>
            <SkeletonBlock testID="drawer-skeleton-title" width="70%" height={skeleton.titleHeight} />
            <SkeletonBlock testID="drawer-skeleton-line" width="45%" height={skeleton.lineHeight} />
          </View>
        </View>
      ))}
    </View>
  );
}
