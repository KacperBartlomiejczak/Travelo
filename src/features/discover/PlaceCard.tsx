import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { MapPin, Star } from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { AIBadge } from '@/components/AIBadge';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { TextButton } from '@/components/TextButton';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import type { PlacePhoto, PlaceRecommendation } from '@/schemas';
import { aiGradients, imageScrims, neutral, scrimInk, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { spacing, layout } = tokens;
const { scale } = tokens.typography;
const { aiCard, photoCounter } = tokens.components;
const signature = aiGradients.signature;
const scrim = imageScrims.aiPhoto;
// Above the photo and its scrim, so the counter and the credit are drawn over it.
const ABOVE_PHOTO = 1;
const photoFrame = { aspectRatio: aiCard.imageAspectRatio, borderRadius: aiCard.imageRadius, overflow: 'hidden' } as const;

/**
 * One recommended place as an AI card (DESIGN §12, Discover.dc.html; alpine-redesign step 18): signature border, a 4:3 photo
 * carousel inside the padding when Google sent photos, the AI badge, name, rating · type, address, the AI reason and Maps.
 */
export function PlaceCard({ place, index, total }: { place: PlaceRecommendation; index: number; total: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <AICardFrame testID="place-card" label={t('discover.cardLabel', { n: index + 1, total, name: place.name })}>
      {place.photos.length > 0 && <Carousel photos={place.photos} placeName={place.name} />}
      <AIBadge />
      <View style={{ gap: spacing[1] }}>
        <Text accessibilityRole="header" style={[scale.h4, { color: theme.textPrimary }]}>
          {place.name}
        </Text>
        <TypeRow typeLabel={place.typeLabel} rating={place.rating} ratingCount={place.ratingCount} />
        {place.address && (
          <View style={{ flexDirection: 'row', gap: spacing[1] }}>
            <MapPin size={tokens.iconography.size.xxs} strokeWidth={tokens.iconography.strokeWidth} color={theme.iconMuted} aria-hidden />
            <Text style={[scale.caption, { color: theme.textSecondary, flexShrink: 1 }]}>{place.address}</Text>
          </View>
        )}
      </View>
      {place.reason && <Text style={[scale.body, { color: theme.textPrimary }]}>{place.reason}</Text>}
      <TextButton
        variant="secondary"
        label={t('discover.openMaps')}
        accessibilityLabel={`${t('discover.openMaps')}, ${place.name}`}
        onPress={() => void Linking.openURL(place.googleMapsUri).catch(() => {})}
      />
    </AICardFrame>
  );
}

// The AI card shell, drawn the same way as AISuggestionCard: the signature gradient behind a 1 dp inset, then the AI surface.
function AICardFrame({ children, testID, label }: { children: ReactNode; testID: string; label?: string }) {
  const theme = useTheme();
  const surface = aiGradients.surface[theme.mode];
  return (
    <View testID={testID} accessibilityLabel={label} style={{ borderRadius: aiCard.radius, padding: aiCard.borderWidth }}>
      <LinearGradient
        testID="ai-card-border"
        colors={[...signature.colors]}
        locations={[...signature.locations]}
        start={signature.start}
        end={signature.end}
        style={[StyleSheet.absoluteFill, { borderRadius: aiCard.radius }]}
      />
      <LinearGradient
        testID="ai-card-surface"
        colors={[...surface.colors]}
        locations={[...surface.locations]}
        start={surface.start}
        end={surface.end}
        style={{ borderRadius: aiCard.radius - aiCard.borderWidth, padding: aiCard.padding - aiCard.borderWidth, gap: spacing[2] }}
      >
        {children}
      </LinearGradient>
    </View>
  );
}

/** Loading stand-in for a PlaceCard with a photo (discover-card-skeleton D1, D2): the same photo geometry and text rows, so nothing jumps. */
export function PlaceCardSkeleton() {
  // SkeletonBlock takes a numeric height only, so the block follows the frame's measured height.
  const [photoHeight, setPhotoHeight] = useState(0);
  return (
    <AICardFrame testID="place-card-skeleton">
      <View
        testID="place-card-skeleton-frame"
        onLayout={(event: LayoutChangeEvent) => setPhotoHeight(event.nativeEvent.layout.height)}
        style={photoFrame}
      >
        <SkeletonBlock testID="place-card-skeleton-photo" width="100%" height={photoHeight} radius={0} />
      </View>
      <View style={{ gap: spacing[1] }}>
        <SkeletonBlock testID="place-card-skeleton-title" width="60%" height={scale.h4.lineHeight} />
        <SkeletonBlock testID="place-card-skeleton-type" width="40%" height={scale.caption.lineHeight} />
        <SkeletonBlock testID="place-card-skeleton-address" width="70%" height={scale.caption.lineHeight} />
      </View>
      <SkeletonBlock testID="place-card-skeleton-reason-1" width="100%" height={scale.body.lineHeight} />
      <SkeletonBlock testID="place-card-skeleton-reason-2" width="80%" height={scale.body.lineHeight} />
      <SkeletonBlock testID="place-card-skeleton-button" width="50%" height={tokens.components.button.height} />
    </AICardFrame>
  );
}

type TypeRowProps = Pick<PlaceRecommendation, 'typeLabel' | 'rating' | 'ratingCount'>;

// "★ 4,6 (1 234) · Type" (Discover.dc.html): the numbers follow the app language; the rating part is one screen-reader element with plurals.
function TypeRow({ typeLabel, rating, ratingCount }: TypeRowProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const formats = useMemo(
    () => ({
      rating: new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
      count: new Intl.NumberFormat(i18n.language),
    }),
    [i18n.language],
  );
  const caption = [scale.caption, { color: theme.textSecondary }];
  if (rating === undefined) return typeLabel ? <Text style={caption}>{typeLabel}</Text> : null;
  const value = formats.rating.format(rating);
  const label =
    ratingCount === undefined ? t('discover.ratingLabel', { rating: value }) : t('discover.ratingLabelCount', { rating: value, count: ratingCount, n: formats.count.format(ratingCount) });
  return (
    <View testID="place-card-type-row" style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing[1] }}>
      <View accessible accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[1] }}>
        <Star
          testID="place-card-rating-star"
          size={tokens.iconography.size.xs}
          strokeWidth={tokens.iconography.strokeWidth}
          color={theme.icon}
          fill={theme.icon}
          aria-hidden
        />
        <Text style={[scale.bodyMedium, { color: theme.textPrimary, fontVariant: ['tabular-nums'] }]}>{value}</Text>
        {ratingCount !== undefined && (
          <Text style={[...caption, { fontVariant: ['tabular-nums'] }]}>{`(${formats.count.format(ratingCount)})`}</Text>
        )}
      </View>
      {typeLabel && (
        <>
          <Text style={caption} importantForAccessibility="no" accessibilityElementsHidden>
            ·
          </Text>
          <Text style={caption}>{typeLabel}</Text>
        </>
      )}
    </View>
  );
}

type CarouselProps = { photos: PlacePhoto[]; placeName: string };

function Carousel({ photos, placeName }: CarouselProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [index, setIndex] = useState(0);
  // The pages are as wide as the frame, known after layout; the frame's aspect ratio reserves the height at once.
  const [width, setWidth] = useState(0);
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) =>
    setIndex(Math.min(Math.max(Math.round(event.nativeEvent.contentOffset.x / width), 0), photos.length - 1));
  return (
    <View
      testID="place-card-photo-frame"
      onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
      style={[photoFrame, { backgroundColor: theme.surfaceTertiary }]}
    >
      {width > 0 && (
        <FlatList
          testID="place-card-pager"
          horizontal
          pagingEnabled
          data={photos}
          keyExtractor={(photo) => photo.uri}
          renderItem={({ item, index: i }) => (
            <Page photo={item} width={width} label={t('discover.photoLabel', { index: i + 1, count: photos.length, name: placeName })} />
          )}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          onScroll={onScroll}
          scrollEventThrottle={16}
          showsHorizontalScrollIndicator={false}
        />
      )}
      {photos.length > 1 && (
        <View
          testID="place-card-photo-counter"
          pointerEvents="none"
          style={{
            position: 'absolute',
            zIndex: ABOVE_PHOTO,
            top: spacing[2],
            right: spacing[2],
            height: photoCounter.height,
            justifyContent: 'center',
            backgroundColor: scrimInk,
            borderRadius: tokens.radii.pill,
            paddingHorizontal: spacing[2],
          }}
        >
          <Text style={[scale.label, { color: neutral[0], fontVariant: ['tabular-nums'] }]}>
            {t('discover.photoCounter', { index: index + 1, count: photos.length })}
          </Text>
        </View>
      )}
    </View>
  );
}

type PageProps = { photo: PlacePhoto; width: number; label: string };

// One photo, kept in memory only (D5: Google content is not stored on the phone), under the AI photo scrim. A photo that fails
// to load (its short-lived address may have expired) leaves the placeholder surface, never a hole.
function Page({ photo, width, label }: PageProps) {
  const theme = useTheme();
  const reduceMotion = useReduceMotion() === true;
  const [failed, setFailed] = useState(false);
  return (
    <View style={{ width, height: '100%' }}>
      {failed ? (
        <View testID="place-card-placeholder" style={{ flex: 1, backgroundColor: theme.surfaceTertiary }} />
      ) : (
        <Image
          testID="place-card-image"
          accessible
          accessibilityLabel={label}
          source={{ uri: photo.uri }}
          cachePolicy="memory"
          contentFit="cover"
          transition={reduceMotion ? 0 : tokens.motion.duration.standard}
          onError={() => setFailed(true)}
          style={{ flex: 1, backgroundColor: theme.surfaceTertiary }}
        />
      )}
      <LinearGradient
        testID="place-card-photo-scrim"
        pointerEvents="none"
        colors={[...scrim.colors]}
        locations={[...scrim.locations]}
        start={scrim.start}
        end={scrim.end}
        style={StyleSheet.absoluteFill}
      />
      {photo.authors.length > 0 && <Credit authors={photo.authors} />}
    </View>
  );
}

// "Fot. <names>" on the scrim at the bottom of the photo (D6, required by Google); a link to the first author's page when given.
function Credit({ authors }: { authors: PlacePhoto['authors'] }) {
  const { t } = useTranslation();
  const names = authors.map((author) => author.name).join(', ');
  const uri = authors[0].uri;
  const text = (
    <Text style={[scale.caption, { color: neutral[0] }]} numberOfLines={1}>
      {t('discover.photoCredit', { names })}
    </Text>
  );
  const box = { position: 'absolute', zIndex: ABOVE_PHOTO, left: 0, right: 0, bottom: 0, paddingHorizontal: spacing[3] } as const;
  return uri ? (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={t('discover.photoCreditLabel', { names })}
      onPress={() => void Linking.openURL(uri).catch(() => {})}
      style={[box, { minHeight: layout.touchTarget, justifyContent: 'center' }]}
    >
      {text}
    </Pressable>
  ) : (
    <View style={[box, { paddingVertical: spacing[2] }]}>{text}</View>
  );
}
