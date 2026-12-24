import { Image } from 'expo-image';
import { useNavigation, useRouter } from 'expo-router';
import type { DrawerNavigationProp } from 'expo-router/drawer';
import { CircleAlert, Settings, User } from 'lucide-react-native';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { IconButton } from '@/components/IconButton';
import { OfflineBanner } from '@/components/OfflineBanner';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { Snackbar } from '@/components/Snackbar';
import { TextButton } from '@/components/TextButton';
import { AIRPORTS } from '@/data/airports';
import { usePillClearance } from '@/features/nav/usePillClearance';
import { usePickAvatar } from '@/hooks/usePickAvatar';
import { useChangeAvatar, useMyProfile } from '@/hooks/useProfile';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useToday } from '@/hooks/useToday';
import { useCurrentTrip, useSelectTrip, useTripList } from '@/hooks/useTrips';
import { travelStats } from '@/lib/travel-stats';
import { tripSections } from '@/lib/trip-sections';
import { useIsOffline } from '@/providers/BudgetSync';
import { components, iconography, layout, motion, radii, semantic, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { FriendCodeBox } from '@/components/FriendCodeBox';
import { InterestTags } from './InterestTags';
import { PastTrips } from './PastTrips';
import { ProBadge } from './ProBadge';
import { TravelStatsCard } from './TravelStatsCard';

const [x1, y1, x2, y2] = motion.easing.easeOutStrong;

// The "Profil" screen (profile-screen D10): the title with the settings gear, the round photo and the nick, and the
// stats card with the numbers of the past trips (D2, D7). The numbers come from the trip list, which the phone keeps a
// copy of, so they show offline too. While the list loads the values are skeletons; when it failed and there is no copy
// they are dashes (A2). The offline banner sits above the pill like on the home screen.
export function ProfileScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const clearance = usePillClearance();
  const { width } = useWindowDimensions();
  const offline = useIsOffline();
  const myProfile = useMyProfile();
  const profile = myProfile.data?.profile;
  const { refetch: refetchProfile } = myProfile;
  const trips = useTripList();
  const currentId = useCurrentTrip().data?.overview.trip.id;
  const { mutate: select } = useSelectTrip();
  const navigation = useNavigation<DrawerNavigationProp<Record<string, object | undefined>>>();
  const openSettings = () => router.push('/settings');
  // P15: one "Code copied" toast; a copy while it shows keeps the same one (no stacking).
  const [copiedToast, setCopiedToast] = useState<string | null>(null);
  // P16: every copy restarts the toast's full time, so it leaves together with the check.
  const [copies, setCopies] = useState(0);
  // Offline the toast sits above the measured banner slot (as ExpensesScreen does for its FAB).
  const [bannerHeight, setBannerHeight] = useState<number | null>(null);
  const onCopied = () => {
    setCopiedToast(t('profile.codeCopied'));
    setCopies((n) => n + 1);
  };

  // Without a photo a tap opens the gallery and uploads the pick; with one it opens the preview (profile-settings D13).
  const changeAvatar = useChangeAvatar();
  const [addError, setAddError] = useState<'galleryError' | 'uploadError' | null>(null);
  const failAdd = (kind: 'galleryError' | 'uploadError') => {
    setAddError(kind);
    AccessibilityInfo.announceForAccessibility(t(`avatar.${kind}`));
  };
  const pickPhoto = usePickAvatar({
    onPick: (uri) => changeAvatar.mutateAsync(uri).catch(() => failAdd('uploadError')),
    onError: () => failAdd('galleryError'),
  });
  const addPhoto = () => {
    setAddError(null);
    return pickPhoto();
  };
  // The address is temporary and signed: it goes to the preview as a param and is never logged.
  const openPhoto = (uri: string) => profile && router.push({ pathname: '/avatar', params: { uri, avatarId: profile.avatarId ?? '' } });

  // After an offline start the profile is the copy on the phone, which has no signed photo url. When the phone comes back
  // online the profile is read again to get one (D18). A failed read keeps the data that is there: the gate looks at the
  // data first, so it never turns into the error screen. TanStack's online manager is not wired to the network state, so
  // `refetchOnReconnect` does not fire here.
  const wasOffline = useRef(offline);
  useEffect(() => {
    if (wasOffline.current && !offline) void refetchProfile();
    wasOffline.current = offline;
  }, [offline, refetchProfile]);
  const today = useToday();
  const stats = useMemo(() => (trips.data ? travelStats(trips.data, today, AIRPORTS) : undefined), [trips.data, today]);

  const pastTrips = useMemo(() => (trips.data ? tripSections(trips.data, today).past : []), [trips.data, today]);
  // Like the trips drawer: the open trip is not selected again, only shown.
  const openTrip = (tripId: string) => {
    if (tripId !== currentId) select(tripId);
    router.navigate('/');
  };

  return (
    <View
      testID="profile-screen"
      style={{
        flex: 1,
        backgroundColor: theme.background,
        paddingTop: insets.top + spacing[4],
        paddingHorizontal: width < layout.compactBreakpoint ? layout.compactGutter : layout.screenGutter,
      }}
    >
      <View style={{ flex: 1, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' }}>
        <View testID="profile-header" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] }}>
          <Text accessibilityRole="header" style={[typography.scale.h1, { color: theme.textPrimary, flexShrink: 1 }]}>
            {t('nav.profile')}
          </Text>
          <IconButton icon={Settings} label={t('profile.settings')} onPress={openSettings} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          testID="profile-scroll"
          contentContainerStyle={{ gap: spacing[6], paddingTop: spacing[4], paddingBottom: offline ? spacing[6] : clearance + spacing[4] }}
        >
          {!profile && myProfile.isPending && (
            <View
              testID="profile-skeleton"
              accessible
              accessibilityLabel={t('app.loading')}
              accessibilityState={{ busy: true }}
              style={{ gap: spacing[6] }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[4] }}>
                <SkeletonBlock width={components.avatar.lg} height={components.avatar.lg} radius={radii.pill} />
                <SkeletonBlock width={spacing[16] * 2} height={components.skeleton.titleHeight} radius={components.skeleton.radius} />
              </View>
              <View style={{ gap: spacing[2] }}>
                <SkeletonBlock width={spacing[16] * 2} height={components.skeleton.titleHeight} radius={components.skeleton.radius} />
                <View style={{ flexDirection: 'row', gap: spacing[2] }}>
                  <SkeletonBlock width={spacing[16]} height={components.chip.visualHeight} radius={radii.pill} />
                  <SkeletonBlock width={spacing[16] + spacing[4]} height={components.chip.visualHeight} radius={radii.pill} />
                  <SkeletonBlock width={spacing[12] + spacing[4]} height={components.chip.visualHeight} radius={radii.pill} />
                </View>
              </View>
              <SkeletonBlock width="100%" height={spacing[16] + spacing[6]} radius={components.friendCodeBox.radius} />
            </View>
          )}
          {!profile && myProfile.isError && (
            <View
              testID="profile-error"
              style={{
                backgroundColor: theme.surfaceSecondary,
                borderRadius: radii.md,
                padding: spacing[4],
                gap: spacing[3],
                alignItems: 'flex-start',
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
                <CircleAlert
                  testID="profile-error-icon"
                  size={iconography.size.sm}
                  strokeWidth={iconography.strokeWidth}
                  color={semantic.error[theme.mode]}
                  aria-hidden
                />
                <Text accessibilityRole="alert" style={[typography.scale.body, { color: semantic.error[theme.mode], flexShrink: 1 }]}>
                  {t('auth.profileLoadError')}
                </Text>
              </View>
              <TextButton variant="secondary" label={t('auth.retry')} onPress={() => void refetchProfile()} />
            </View>
          )}
          {profile && (
            <View testID="profile-row" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[4] }}>
              <ProfilePhoto
                username={profile.username}
                uri={profile.avatarUrl}
                avatarId={profile.avatarId}
                offline={offline}
                adding={changeAvatar.isPending}
                onAdd={addPhoto}
                onOpen={openPhoto}
              />
              <View testID="profile-name-row" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2], flex: 1 }}>
                <Text style={[typography.scale.h3, { color: theme.textPrimary, flexShrink: 1 }]}>{profile.username}</Text>
                <ProBadge />
              </View>
            </View>
          )}
          {profile?.interests && (
            <View testID="profile-interests" style={{ gap: spacing[2] }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] }}>
                <Text accessibilityRole="header" style={[typography.scale.h4, { color: theme.textPrimary, flexShrink: 1 }]}>
                  {t('profile.interestsTitle')}
                </Text>
                <TextButton variant="ghost" label={t('profile.editInterests')} onPress={() => router.push('/edit-profile')} />
              </View>
              <InterestTags interests={profile.interests} />
            </View>
          )}
          {profile && <FriendCodeBox code={profile.friendCode} onCopied={onCopied} />}
          {addError && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
              <CircleAlert
                testID="profile-add-error-icon"
                size={iconography.size.xs}
                strokeWidth={iconography.strokeWidth}
                color={semantic.error[theme.mode]}
                aria-hidden
              />
              <Text accessibilityRole="alert" style={[typography.scale.body, { color: semantic.error[theme.mode], flexShrink: 1 }]}>
                {t(`avatar.${addError}`)}
              </Text>
            </View>
          )}
          <TravelStatsCard stats={stats} loading={trips.isPending} />
          <PastTrips trips={pastTrips} state={trips.data ? 'ready' : trips.isError ? 'error' : 'loading'} onOpen={openTrip} onSeeAll={() => navigation.openDrawer()} />
        </ScrollView>

        {offline && (
          <View
            testID="offline-banner-slot"
            onLayout={(event) => setBannerHeight(event.nativeEvent.layout.height)}
            style={{ paddingTop: spacing[3], paddingBottom: clearance + spacing[3] }}
          >
            <OfflineBanner />
          </View>
        )}
      </View>
      {/* FriendCodeBox already announces every copy, so the toast stays silent. */}
      <Snackbar
        message={copiedToast}
        onHide={() => setCopiedToast(null)}
        duration={components.snackbar.copyDuration}
        announce={false}
        restartKey={copies}
        // The slot already includes the bottom inset; Snackbar adds it again, so take it off here.
        bottomOffset={offline && bannerHeight !== null ? bannerHeight - insets.bottom : clearance - insets.bottom}
      />
    </View>
  );
}

// The profile photo (A3, D20, D21, D22): round, 96dp. A user without a photo gets the placeholder circle
// from profile setup, with a person icon, and tapping it opens the gallery (profile-settings D13). A user with a photo
// sees a pulsing skeleton in the same circle whenever the photo is not shown yet: no signed url (an offline start),
// loading until the Image's `load`, or failed. It keeps pulsing until the photo arrives, offline too, and then fades out
// over the photo (D22). A photo that failed is tried again once, when the phone goes from offline to online (D18); one
// that fails again while online stays the skeleton until the next reconnect or a new photo, so there is no retry loop.
// Every profile read signs a new url for the same file, so "has loaded" belongs to the photo (`avatarId`), not to the
// url: a photo that is shown stays shown while the new url loads, when that url fails (D21), and when a later read has no
// url at all (D23): then the last url that loaded is kept as the source.
type PhotoProps = {
  username: string;
  uri: string | undefined;
  avatarId: string | null;
  offline: boolean;
  /** A photo is being uploaded. */
  adding: boolean;
  onAdd: () => void;
  /** Gets the address that is shown. */
  onOpen: (uri: string) => void;
};

function ProfilePhoto({ username, uri, avatarId, offline, adding, onAdd, onOpen }: PhotoProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const photoSize = components.avatar.lg;
  // What failed (a url), whether this photo has loaded and with which url, and whether its skeleton has faded away. A
  // different photo, or none and then one again, starts over: nothing is shown yet.
  const [failed, setFailed] = useState<string | null>(null);
  const [loadedUri, setLoadedUri] = useState<string | null>(null);
  const [faded, setFaded] = useState(false);
  const [photoId, setPhotoId] = useState(avatarId);
  if (photoId !== avatarId) {
    setPhotoId(avatarId);
    setLoadedUri(null);
    setFaded(false);
  }
  const loaded = loadedUri !== null;
  // The url to show: the newest one, or (D23) the last one that loaded while a read has none.
  const source = uri ?? loadedUri ?? undefined;
  const markFaded = useCallback(() => setFaded(true), []);
  const wasOffline = useRef(offline);
  useEffect(() => {
    if (wasOffline.current && !offline) setFailed(null);
    wasOffline.current = offline;
  }, [offline]);
  const initial = (Array.from(username)[0] ?? '').toUpperCase();
  const circle = { width: photoSize, height: photoSize, borderRadius: radii.pill };
  const skeleton = <SkeletonBlock testID="profile-photo-skeleton" width={photoSize} height={photoSize} radius={radii.pill} />;

  // D13: without a photo the circle opens the gallery (online only, the reason is in the label); with one it opens the preview,
  // which is on the phone's cache and so also works offline, but not while the skeleton is shown. Pressed shows the sunken
  // background in a ring round the circle (§8.7).
  const adds = avatarId === null;
  const disabled = adds ? offline || adding : !(loaded && source) || failed === source;
  const tap = (child: ReactNode) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(adds ? (offline ? 'avatar.addOffline' : 'avatar.add') : 'avatar.open')}
      accessibilityState={{ disabled, busy: adding }}
      disabled={disabled}
      onPress={() => (adds ? onAdd() : source && onOpen(source))}
      style={({ pressed }) => ({
        minWidth: layout.touchTarget,
        minHeight: layout.touchTarget,
        padding: spacing[1],
        borderRadius: radii.pill,
        backgroundColor: pressed ? theme.surfaceTertiary : undefined,
      })}
    >
      {child}
    </Pressable>
  );

  if (avatarId === null) {
    return tap(
      <View
        testID="profile-photo-placeholder"
        aria-hidden
        style={[
          circle,
          { alignItems: 'center', justifyContent: 'center', borderWidth: components.card.borderWidth, borderColor: theme.border, backgroundColor: theme.surface },
        ]}
      >
        <User size={iconography.size.lg} strokeWidth={iconography.strokeWidth} color={theme.iconMuted} aria-hidden />
      </View>,
    );
  }
  // D22: a photo that cannot be shown (no url, or it failed) is the initial of the nick on the sunken background (§8.7).
  if (!source || (!loaded && failed === source)) {
    return tap(
      <View
        testID="profile-photo-initial"
        aria-hidden
        style={[circle, { alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surfaceTertiary }]}
      >
        <Text style={[typography.scale.h3, { color: theme.textPrimary }]}>{initial}</Text>
      </View>,
    );
  }
  // The Image loads under the skeleton in the same box, so the circle does not change size when the photo arrives. It has
  // no `recyclingKey`, so when the url changes expo-image keeps showing the image it has until the new one has loaded
  // (`recyclingKey` is what would blank it: "Changing this prop resets the image view content to blank or a placeholder"),
  // and when the new one fails it keeps it still: on Android Glide's `onLoadFailed` does nothing to the view, on iOS the
  // failure only fires `onError`. So an error after the photo has loaded is ignored (D21).
  return tap(
    <View style={{ width: photoSize, height: photoSize }}>
      <Image
        testID="profile-photo"
        source={{ uri: source }}
        contentFit="cover"
        aria-hidden
        onLoad={() => {
          setLoadedUri(source);
          setFailed(null);
        }}
        onError={() => {
          setFailed(source);
        }}
        style={circle}
      />
      {!(loaded && faded) && (
        <SkeletonCover photoLoaded={loaded} onFaded={markFaded}>
          {skeleton}
        </SkeletonCover>
      )}
    </View>,
  );
}

// The skeleton over the photo (D22). Once the photo has loaded it fades out over `duration.fast` with `easeOutStrong`,
// opacity only (§7.3), then removes itself via `scheduleOnRN` when the timing finishes. With reduced motion on or not
// known yet, it is removed at once.
function SkeletonCover({ photoLoaded, onFaded, children }: { photoLoaded: boolean; onFaded: () => void; children: ReactNode }) {
  const reduceMotion = useReduceMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (!photoLoaded) {
      cancelAnimation(opacity);
      opacity.set(1);
      return;
    }
    if (reduceMotion !== false) {
      onFaded();
      return;
    }
    opacity.set(
      withTiming(
        0,
        { duration: motion.duration.fast, easing: Easing.bezier(x1, y1, x2, y2) },
        (finished) => {
          'worklet';
          if (finished) scheduleOnRN(onFaded);
        },
      ),
    );
    return () => cancelAnimation(opacity);
  }, [photoLoaded, reduceMotion, opacity, onFaded]);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View testID="profile-photo-fade" style={[{ position: 'absolute', top: 0, left: 0 }, animatedStyle]}>
      {children}
    </Animated.View>
  );
}
