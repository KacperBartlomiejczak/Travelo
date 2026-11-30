import { Image, type ImageSource } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { ChevronRight, CircleAlert, ImagePlus } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { SkeletonBlock } from '@/components/SkeletonBlock';
import type { PhotoUpload } from '@/hooks/useTripPhotos';
import { photoPaths } from '@/lib/trip-photos';
import type { ShownTripPhoto } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** What one tile of the strip stands for: a photo on the server, or one on its way (trip-photos P3). */
export type StripItem = { kind: 'photo'; photo: ShownTripPhoto } | { kind: 'upload'; upload: PhotoUpload };

const SKELETON_TILES = 3; // trip-photos P3

const { photoStripHeight: TILE_SIZE } = tokens.screenMetrics.tripOverview; // the photo tile is a square of the strip's height (A4)
const { focusRing } = tokens;
const { iconCircle, photoDropzone: zone } = tokens.components;

/** 2dp info ring, 2dp off the tile, while a tile has the keyboard / switch focus (§8.0, same as IconButton). */
function useFocusRing(): { focusProps: { onFocus: () => void; onBlur: () => void }; focusStyle: ViewStyle | undefined } {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  return {
    focusProps: { onFocus: () => setFocused(true), onBlur: () => setFocused(false) },
    focusStyle: focused
      ? { outlineStyle: 'solid', outlineWidth: focusRing.width, outlineColor: tokens.semantic.info[theme.mode], outlineOffset: focusRing.offset }
      : undefined,
  };
}

type TileProps = {
  label: string;
  /** Makes the tile a button; without it the tile is a plain labelled element. */
  onPress?: () => void;
  disabled?: boolean;
  children: ReactNode;
};

// One 80dp square (trip-photos P2): the outer element is the touch target and carries the focus ring, the inner one clips
// its content to the rounded corners, so the ring is not cut off. A disabled tile is surfaceSecondary, never dimmed (§8.0).
function Tile({ label, onPress, disabled = false, children }: TileProps) {
  const theme = useTheme();
  const { focusProps, focusStyle } = useFocusRing();
  const box = { width: TILE_SIZE, height: TILE_SIZE, borderRadius: tokens.radii.md };
  const surface = (pressed: boolean) => (
    <View
      testID="photo-tile-surface"
      style={[
        StyleSheet.absoluteFill,
        { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: tokens.radii.md, backgroundColor: theme.surfaceSecondary },
      ]}
    >
      {children}
      {pressed && (
        <View
          testID="photo-tile-pressed"
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.textPrimary, opacity: tokens.components.button.pressedOverlayOpacity }]}
        />
      )}
    </View>
  );

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} style={box}>
        {surface(false)}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      {...focusProps}
      style={[box, focusStyle]}
    >
      {({ pressed }) => surface(pressed)}
    </Pressable>
  );
}

function TileImage({ source }: { source: ImageSource }) {
  return <Image testID="photo-tile-image" source={source} contentFit="cover" style={StyleSheet.absoluteFill} />;
}

// The DESIGN §2.7 `aiPhoto` image scrim over the preview (darkest at the bottom); the white icon / spinner stays readable on it.
function Scrim({ children }: { children: ReactNode }) {
  return (
    <LinearGradient
      testID="photo-tile-scrim"
      {...tokens.imageScrims.aiPhoto}
      style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}
    >
      {children}
    </LinearGradient>
  );
}

type PhotoTileProps = {
  item: StripItem;
  /** 1-based place in the whole row, for the screen reader label. */
  index: number;
  count: number;
  /** A photo on the server is a button only when this is given (trip-photos D23). */
  onOpen?: (photoId: string) => void;
  onRetry: (uploadId: string) => void;
  /** The tile of a photo that could not be sent is disabled, e.g. while offline (trip-photos D24). */
  retryDisabled?: boolean;
};

/**
 * A photo of the trip, or one being sent (trip-photos P3): the thumbnail, cropped to the square (A6), cached under its
 * own storage path so a photo seen once still shows offline (A2). A photo on its way shows the local preview under the scrim
 * with a spinner; one that could not be sent shows the failed icon and sends again when pressed.
 */
export function PhotoTile({ item, index, count, onOpen, onRetry, retryDisabled = false }: PhotoTileProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const place = { index, count };
  const onPhoto = tokens.neutral[0];

  if (item.kind === 'photo') {
    const { photo } = item;
    return (
      <Tile label={t('tripPhotos.photo', place)} onPress={onOpen && (() => onOpen(photo.id))}>
        <TileImage source={{ uri: photo.thumbnailUrl, cacheKey: photoPaths(photo).thumbnail }} />
      </Tile>
    );
  }

  const { upload } = item;
  if (upload.status === 'failed') {
    const alert = (color: string) => (
      <CircleAlert testID="photo-tile-failed-icon" aria-hidden size={tokens.iconography.size.sm} strokeWidth={tokens.iconography.strokeWidth} color={color} />
    );
    // A disabled tile has nothing to tap for, so its label leaves out the instruction (trip-photos D29). It drops the preview
    // for the plain surface with the alert icon in textTertiary, instead of a dimmed photo (§8.0).
    return (
      <Tile
        label={t(retryDisabled ? 'tripPhotos.photoFailedOffline' : 'tripPhotos.photoFailed', place)}
        onPress={() => onRetry(upload.id)}
        disabled={retryDisabled}
      >
        {retryDisabled ? (
          alert(theme.textTertiary)
        ) : (
          <>
            <TileImage source={{ uri: upload.uri }} />
            <Scrim>{alert(onPhoto)}</Scrim>
          </>
        )}
      </Tile>
    );
  }
  return (
    <Tile label={t('tripPhotos.photoSending', place)}>
      <TileImage source={{ uri: upload.uri }} />
      <Scrim>
        <ActivityIndicator testID="photo-tile-spinner" size="small" color={onPhoto} />
      </Scrim>
    </Tile>
  );
}

/**
 * The add button (trip-photos P2, Main.dc.html dropzone): a dashed `photoDropzone` with a primarySoft icon circle.
 * `wide` (no photos yet): a full-width row with the title and the gallery hint; otherwise the 80dp first tile of the strip (R3).
 * Disabled offline (D8): surfaceSecondary and textTertiary, never dimmed.
 */
export function AddPhotoTile({ onPress, disabled, wide = false }: { onPress: () => void; disabled: boolean; wide?: boolean }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { focusProps, focusStyle } = useFocusRing();
  const box = wide ? { flex: 1, minHeight: zone.minHeight } : { width: TILE_SIZE, height: TILE_SIZE };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('tripPhotos.add')}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      {...focusProps}
      style={[box, { borderRadius: zone.radius }, focusStyle]}
    >
      {({ pressed }) => (
        <View
          testID="photo-add-tile"
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: wide ? 'flex-start' : 'center',
            gap: zone.gap,
            paddingVertical: wide ? zone.verticalPadding : 0,
            paddingHorizontal: wide ? zone.horizontalPadding : 0,
            borderWidth: zone.borderWidth,
            borderStyle: zone.borderStyle,
            borderColor: theme[zone.borderColor],
            borderRadius: zone.radius,
            backgroundColor: disabled || pressed ? theme.surfaceSecondary : theme.surface,
          }}
        >
          <View
            testID="photo-add-icon-circle"
            style={{
              width: iconCircle.size,
              height: iconCircle.size,
              borderRadius: iconCircle.radius,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: disabled ? theme.surfaceSecondary : theme.primarySoft,
            }}
          >
            <ImagePlus
              testID="photo-add-icon"
              aria-hidden
              size={iconCircle.iconSize}
              strokeWidth={tokens.iconography.strokeWidth}
              color={disabled ? theme.textTertiary : theme.primary}
            />
          </View>
          {wide && (
            <View style={{ flex: 1 }}>
              <Text style={[tokens.typography.scale.bodyMedium, { color: disabled ? theme.textTertiary : theme.textPrimary }]}>
                {t('tripPhotos.emptyHint')}
              </Text>
              <Text style={[tokens.typography.scale.caption, { color: theme.textSecondary }]}>{t('tripPhotos.galleryHint')}</Text>
            </View>
          )}
          {wide && (
            <ChevronRight
              testID="photo-add-chevron"
              aria-hidden
              size={tokens.iconography.size.sm}
              strokeWidth={tokens.iconography.strokeWidth}
              color={theme.textTertiary}
            />
          )}
        </View>
      )}
    </Pressable>
  );
}

/**
 * Three placeholders with the tiles' geometry while the photos load (§8.15), in the Alpine SkeletonBlock look (D22):
 * a shimmer, or a static two-tone under reduce motion. One element for a screen reader: the strip's title, marked busy.
 */
export function PhotoSkeleton({ label }: { label: string }) {
  return (
    <View
      testID="photo-strip-loading"
      accessible
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      style={{ flexDirection: 'row', gap: tokens.spacing[2] }}
    >
      {Array.from({ length: SKELETON_TILES }, (_, index) => (
        <SkeletonBlock key={index} testID="photo-skeleton-tile" width={TILE_SIZE} height={TILE_SIZE} radius={tokens.radii.md} />
      ))}
    </View>
  );
}
