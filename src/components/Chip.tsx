import { Check, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable } from 'react-native';
import Animated, { Easing, useAnimatedStyle, withTiming } from 'react-native-reanimated';

import * as haptics from '@/hooks/haptics';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useTheme } from '@/theme/useTheme';
import { components, focusRing, iconography, interestColors, motion, semantic, spacing, typography, type InterestCategory } from '@/theme/tokens';

import { usePressScale } from './usePressScale';

type Props = {
  label: string;
  selected: boolean;
  onToggle: () => void;
  disabled?: boolean;
  /** Interest colour of a selected chip (DESIGN §2.8); without it a selected chip is the pine filter / pill look. */
  category?: InterestCategory;
  size?: 'md' | 'sm';
  /** `radio` for a single-choice group (D37), e.g. the budget currency; the parent supplies the radiogroup. */
  role?: 'checkbox' | 'radio';
  /** Shown in the check mark's place while unselected, so the width never changes when toggled. */
  icon?: LucideIcon;
};

const { chip } = components;
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const [x1, y1, x2, y2] = motion.easing.easeOutStrong;

// Runs inside useAnimatedStyle (UI thread), hence 'worklet'. The first render starts at the target, so nothing plays on mount.
function ease<T extends number | string>(value: T, duration: number, reduceMotion: boolean) {
  'worklet';
  return reduceMotion ? value : withTiming(value, { duration, easing: Easing.bezier(x1, y1, x2, y2) });
}

// Selectable chip (DESIGN §8.6, alpine.css .chip / .chip.on / .chip-sm). Selected adds a check mark, so the state is not
// shown by colour alone. The width is the same selected and unselected: an unselected chip keeps the room of the check
// mark (icon + gap) in its padding, split evenly, so toggling never reflows the chips around it.
export function Chip({ label, selected, onToggle, disabled = false, category, size = 'md', role = 'checkbox', icon: Icon }: Props) {
  const theme = useTheme();
  const reduceMotion = useReduceMotion() !== false;
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  const { style: pressScaleStyle, onPressIn: pressScaleIn, onPressOut: pressScaleOut } = usePressScale(motion.press.chip);
  const compact = size === 'sm';
  const height = compact ? chip.compactHeight : chip.visualHeight;
  const gap = compact ? chip.compactIconGap : chip.iconGap;
  const base = compact ? chip.compactHorizontalPadding : chip.horizontalPadding;
  // Extends the visual height to the 48 dp touch target without changing how it looks.
  const slop = (chip.hitHeight - height) / 2;
  const padding = base + (selected || Icon ? 0 : (chip.iconSize + gap) / 2);

  const palette = category ? interestColors[category][theme.mode] : null;
  const fill = selected && !disabled ? (palette ? palette.background : theme.primarySoft) : theme.surfaceSecondary;
  const contentColor = disabled ? theme.textTertiary : selected ? (palette ? palette.foreground : theme.primary) : theme.textSecondary;
  const borderColor = selected && !disabled ? (palette ? palette.border : theme.primary) : 'transparent';
  // M4, by cause: selection colours ease over `fast`; the pressed colour is a separate layer over `instant` (press feedback).
  const { fast, instant } = motion.duration;
  const colors = useAnimatedStyle(() => ({
    backgroundColor: ease(fill, fast, reduceMotion),
    borderColor: ease(borderColor, fast, reduceMotion),
  }));
  const textColor = useAnimatedStyle(() => ({ color: ease(contentColor, fast, reduceMotion) }));
  const pressedLayer = useAnimatedStyle(() => ({ opacity: ease(pressed && !disabled && !selected ? 1 : 0, instant, reduceMotion) }));

  return (
    <AnimatedPressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      aria-checked={selected}
      disabled={disabled}
      hitSlop={{ top: slop, bottom: slop, left: 0, right: 0 }}
      onPress={() => {
        haptics.selection();
        onToggle();
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPressIn={() => {
        setPressed(true);
        if (!disabled) pressScaleIn();
      }}
      onPressOut={() => {
        setPressed(false);
        pressScaleOut();
      }}
      style={[
        {
          minHeight: height,
          maxWidth: '100%',
          paddingLeft: padding,
          paddingRight: padding,
          paddingVertical: spacing[1],
          borderRadius: chip.radius,
          flexDirection: 'row',
          alignItems: 'center',
          gap,
          borderWidth: chip.borderWidth,
          ...(focused && !disabled
            ? {
                outlineStyle: 'solid' as const,
                outlineWidth: focusRing.width,
                outlineOffset: focusRing.offset,
                outlineColor: semantic[focusRing.color][theme.mode],
              }
            : {}),
        },
        colors,
        pressScaleStyle,
      ]}
    >
      <Animated.View
        testID="chip-press-overlay"
        pointerEvents="none"
        aria-hidden
        style={[
          {
            position: 'absolute',
            top: -chip.borderWidth,
            bottom: -chip.borderWidth,
            left: -chip.borderWidth,
            right: -chip.borderWidth,
            borderRadius: chip.radius,
            backgroundColor: theme.surfaceTertiary,
          },
          pressedLayer,
        ]}
      />
      {selected && (
        <Check
          testID="chip-check"
          size={chip.iconSize}
          strokeWidth={iconography.strokeWidth}
          color={contentColor}
          aria-hidden
        />
      )}
      {!selected && Icon && (
        <Icon testID="chip-icon" size={chip.iconSize} strokeWidth={iconography.strokeWidth} color={contentColor} aria-hidden />
      )}
      <Animated.Text style={[typography.scale.label, { flexShrink: 1 }, textColor]}>{label}</Animated.Text>
    </AnimatedPressable>
  );
}
