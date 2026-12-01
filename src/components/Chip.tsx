import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useTheme } from '@/theme/useTheme';
import { brand, components, focusRing, iconography, interestColors, motion, semantic, spacing, typography, type InterestCategory } from '@/theme/tokens';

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
};

const { chip } = components;

// Selectable chip (DESIGN §8.6, alpine.css .chip / .chip.on / .chip-sm). Selected adds a check mark, so the state is not
// shown by colour alone. The width is the same selected and unselected: an unselected chip keeps the room of the check
// mark (icon + gap) in its padding, split evenly, so toggling never reflows the chips around it.
export function Chip({ label, selected, onToggle, disabled = false, category, size = 'md', role = 'checkbox' }: Props) {
  const theme = useTheme();
  const reduceMotion = useReduceMotion() === true;
  const [focused, setFocused] = useState(false);
  const compact = size === 'sm';
  const height = compact ? chip.compactHeight : chip.visualHeight;
  const gap = compact ? chip.compactIconGap : chip.iconGap;
  const base = compact ? chip.compactHorizontalPadding : chip.horizontalPadding;
  // Extends the visual height to the 48 dp touch target without changing how it looks.
  const slop = (chip.hitHeight - height) / 2;
  const padding = base + (selected ? 0 : (chip.iconSize + gap) / 2);

  const palette = category ? interestColors[category][theme.mode] : null;
  const fill = selected && !disabled ? (palette ? palette.background : theme.primarySoft) : theme.surfaceSecondary;
  const contentColor = disabled ? theme.textTertiary : selected ? (palette ? palette.foreground : theme.primary) : theme.textSecondary;
  const borderColor = selected && !disabled ? (palette ? palette.border : brand.pine) : 'transparent';

  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      aria-checked={selected}
      disabled={disabled}
      hitSlop={{ top: slop, bottom: slop, left: 0, right: 0 }}
      onPress={onToggle}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => ({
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
        borderColor,
        backgroundColor: pressed && !disabled && !selected ? theme.surfaceTertiary : fill,
        ...(pressed && !disabled && !reduceMotion ? { transform: [{ scale: motion.press.chip }] } : {}),
        ...(focused && !disabled
          ? {
              outlineStyle: 'solid' as const,
              outlineWidth: focusRing.width,
              outlineOffset: focusRing.offset,
              outlineColor: semantic[focusRing.color][theme.mode],
            }
          : {}),
      })}
    >
      {selected && (
        <Check
          testID="chip-check"
          size={chip.iconSize}
          strokeWidth={iconography.strokeWidth}
          color={contentColor}
          aria-hidden
        />
      )}
      <Text style={[typography.scale.label, { color: contentColor, flexShrink: 1 }]}>{label}</Text>
    </Pressable>
  );
}
