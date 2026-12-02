import type { LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** `plain` is transparent; `floating` is a light circle with level 2 elevation, for use over photos and content. */
  variant?: 'plain' | 'floating';
  /** testID of the icon; HeroIconButton keeps its own. */
  iconTestID?: string;
};

const { iconButton } = tokens.components;
const { focusRing } = tokens;

// Icon button, DESIGN §8.2: 48 dp hit area, 20 dp icon. Icons never replace text for critical actions, so it always has a label.
export function IconButton({ icon: Icon, label, onPress, disabled = false, variant = 'plain', iconTestID = 'icon-button-icon' }: Props) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const floating = variant === 'floating';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        {
          width: iconButton.size,
          height: iconButton.size,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: floating ? iconButton.floatingRadius : iconButton.radius,
          backgroundColor: floating ? theme.surfaceElevated : pressed && !disabled ? theme.surfaceSecondary : 'transparent',
        },
        floating && theme.elevation.level2,
        floating && pressed && !disabled && { backgroundColor: theme.surfaceSecondary },
        focused && {
          outlineStyle: 'solid',
          outlineWidth: focusRing.width,
          outlineOffset: focusRing.offset,
          outlineColor: semantic.info[theme.mode],
        },
      ]}
    >
      <Icon
        testID={iconTestID}
        aria-hidden
        size={iconButton.iconSize}
        strokeWidth={tokens.iconography.strokeWidth}
        color={disabled ? theme.textTertiary : theme.icon}
      />
    </Pressable>
  );
}
