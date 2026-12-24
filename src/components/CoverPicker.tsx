import { launchImageLibraryAsync } from 'expo-image-picker';
import { Check, ImagePlus } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { COVER_PRESETS, presetIdOf } from '@/lib/cover-presets';
import { COVER_PRESET_IDS, CoverChoiceSchema, type CoverChoice, type CoverUrls } from '@/schemas';
import { components, focusRing, iconography, motion, radii, semantic, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { CoverImage } from './CoverImage';
import { Field } from './Field';
import { usePressScale } from './usePressScale';

type Props = {
  /** The chosen cover. Never empty: the wizard starts on `DEFAULT_COVER` (trip-covers D4). */
  value: string;
  onChange: (cover: CoverChoice) => void;
  /** Signed URLs of the trip's own gallery cover (`value` is `photo:…`); the picker shows that cover from them. */
  urls?: CoverUrls;
};

// Crop and preview shape of a cover photo (Android crops to it; iOS always crops square).
const ASPECT: [number, number] = [16, 9];
// Room for a tile's selection outline, which is drawn outside the tile.
const RING_SPACE = focusRing.width + focusRing.offset;
const { coverPicker, destinationHeader, chip } = components;

// A cover is always chosen (trip-covers D1, P1; mockup NewTrip3): a large preview of the selected one, under it a row of square tiles — a photo
// picked from the gallery first, then the bundled presets — and "Z galerii" as the last tile. The row is a radio group.
export function CoverPicker({ value, onChange, urls }: Props) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  // A gallery photo stays in the row after a preset is chosen over it, so the organizer can go back to it.
  const [remembered, setRemembered] = useState<string | null>(() => (presetIdOf(value) ? null : value));
  // A value that is not a valid cover (from before this feature) gets no tile of its own.
  const parsedCustom = CoverChoiceSchema.safeParse(presetIdOf(value) ? remembered : value);
  const custom = parsedCustom.success ? parsedCustom.data : null;
  // The row scrolls sideways, so a selected tile can be off screen when the picker opens: it is brought into view once,
  // without animation (nothing moves, so reduce motion needs no case). Later choices are taps on tiles already in view.
  const row = useRef<ScrollViewInstance>(null);
  const opened = useRef(false);

  function showSelected(event: LayoutChangeEvent) {
    if (opened.current) return;
    opened.current = true;
    row.current?.scrollTo({ x: Math.max(0, event.nativeEvent.layout.x - RING_SPACE), animated: false });
  }

  async function pick() {
    setFailed(false);
    try {
      const result = await launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: ASPECT, quality: 0.8 });
      if (result.canceled) return;
      // The picker's uri is a boundary: only a file on the phone is a cover that can be sent later.
      const picked = CoverChoiceSchema.safeParse(result.assets[0].uri);
      if (!picked.success) {
        setFailed(true);
        return;
      }
      setRemembered(picked.data);
      onChange(picked.data);
      // The picked photo is the first tile, and the row may be scrolled to "Z galerii" at the far end.
      opened.current = true;
      row.current?.scrollTo({ x: 0, animated: false });
    } catch {
      setFailed(true);
    }
  }

  return (
    <Field label={t('coverPicker.label')} error={failed ? t('coverPicker.error') : undefined}>
      <View style={{ gap: spacing[2] }}>
        <CoverImage
          testID="cover-preview"
          cover={value}
          urls={urls}
          variant="full"
          style={{ width: '100%', aspectRatio: destinationHeader.aspectRatio, borderRadius: radii.md }}
        />
        <View accessibilityRole="radiogroup" accessibilityLabel={t('coverPicker.label')}>
          <ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing[2], padding: RING_SPACE }}>
            {custom && (
              <CoverTile cover={custom} urls={urls} label={t('coverPicker.yourPhoto')} checked={custom === value} onLayout={showSelected} onPress={() => onChange(custom)} />
            )}
            {COVER_PRESET_IDS.map((id) => (
              <CoverTile
                key={id}
                cover={`preset:${id}`}
                label={t(COVER_PRESETS[id].nameKey)}
                checked={value === `preset:${id}`}
                onLayout={showSelected}
                onPress={() => onChange(`preset:${id}`)}
              />
            ))}
            <GalleryTile label={t('coverPicker.gallery')} onPress={pick} />
          </ScrollView>
        </View>
      </View>
    </Field>
  );
}

// Every tile is a square; the selected one gets an outline, so choosing one does not move the others.
const tile = {
  width: coverPicker.tileWidth,
  aspectRatio: 1,
  borderRadius: radii.sm,
  overflow: 'hidden' as const,
};

// Outline of the selected tile (pine ring, 2 dp gap) and of the focused one (info ring, §8.0).
function outline(color: string) {
  return {
    outlineStyle: 'solid' as const,
    outlineWidth: focusRing.width,
    outlineColor: color,
    outlineOffset: focusRing.offset,
  };
}

type TileProps = {
  cover: string;
  urls?: CoverUrls;
  label: string;
  checked: boolean;
  onPress: () => void;
  /** Reported only while the tile is the selected one. */
  onLayout: (event: LayoutChangeEvent) => void;
};

// One radio of the group: the selected tile has a pine outline and a check badge, never colour alone.
function CoverTile({ cover, urls, label, checked, onPress, onLayout }: TileProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const { style: motionStyle, ...pressHandlers } = usePressScale(motion.press.card);
  return (
    // onLayout sits on the row's direct child: layout x is parent-relative.
    <Animated.View style={motionStyle} onLayout={checked ? onLayout : undefined}>
      <Pressable
        {...pressHandlers}
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityState={{ checked }}
        onPress={onPress}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={({ pressed }) => [
          tile,
          checked ? outline(pressed ? theme.primaryPressed : theme.primary) : pressed && outline(theme.border),
          focused && outline(semantic[focusRing.color][theme.mode]),
        ]}
      >
        <CoverImage testID="cover-tile-image" cover={cover} urls={urls} variant="thumbnail" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} />
        {checked && (
          <View
            style={{
              position: 'absolute',
              top: spacing[1] + spacing[1] / 2,
              right: spacing[1] + spacing[1] / 2,
              width: chip.iconSize + spacing[2],
              height: chip.iconSize + spacing[2],
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radii.pill,
              backgroundColor: theme.primary,
            }}
          >
            <Check
              testID="cover-tile-check"
              size={chip.iconSize}
              strokeWidth={iconography.strokeWidth}
              color={theme.onPrimary}
              aria-hidden
            />
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

// The last tile: opens the phone's gallery.
function GalleryTile({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const { style: motionStyle, ...pressHandlers } = usePressScale(motion.press.card);
  return (
    <Animated.View style={motionStyle}>
      <Pressable
        {...pressHandlers}
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={({ pressed }) => [
          tile,
          {
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing[1],
            paddingHorizontal: spacing[1],
            borderWidth: components.input.borderWidth,
            borderColor: theme.border,
            backgroundColor: pressed ? theme.surfaceTertiary : theme.surface,
          },
          focused && outline(semantic[focusRing.color][theme.mode]),
        ]}
      >
        <ImagePlus
          testID="cover-gallery-icon"
          size={iconography.size.sm}
          strokeWidth={iconography.strokeWidth}
          color={theme.icon}
          aria-hidden
        />
        <Text style={[typography.scale.caption, { color: theme.textPrimary, textAlign: 'center' }]}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}
