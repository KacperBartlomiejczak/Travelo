import type { LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { ButtonSpinner } from './ButtonSpinner';
import { usePressScale } from './usePressScale';

type Props = {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  /** `plain` is transparent; `floating` is a light circle with level 2 elevation, for use over photos and content. */
  variant?: 'plain' | 'floating';
  /** testID of the icon; HeroIconButton keeps its own. */
  iconTestID?: string;
  /** Layout of the outer layer (e.g. absolute pinning), so the press scale wraps the button directly. */
  style?: StyleProp<ViewStyle>;
};

const { iconButton } = tokens.components;
const { focusRing, motion } = tokens;

// Icon button, DESIGN §8.2: 48 dp hit area, 20 dp icon. Icons never replace text for critical actions, so it always has a label.
export function IconButton({
  icon: Icon,
  label,
  onPress,
  disabled = false,
  loading = false,
  variant = 'plain',
  iconTestID = 'icon-button-icon',
  style,
}: Props) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const { style: motionStyle, ...pressHandlers } = usePressScale(motion.press.chip);
  const floating = variant === 'floating';
  const isDisabled = disabled || loading;
  const iconColor = disabled ? theme.textTertiary : theme.icon;

  return (
    <Animated.View testID="icon-button-motion" style={[style, motionStyle]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        disabled={isDisabled}
        onPress={onPress}
        {...pressHandlers}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={({ pressed }) => [
          {
            width: iconButton.size,
            height: iconButton.size,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: floating ? iconButton.floatingRadius : iconButton.radius,
            backgroundColor: floating ? theme.surfaceElevated : pressed && !isDisabled ? theme.surfaceSecondary : 'transparent',
          },
          floating && theme.elevation.level2,
          floating && pressed && !isDisabled && { backgroundColor: theme.surfaceSecondary },
          focused && {
            outlineStyle: 'solid',
            outlineWidth: focusRing.width,
            outlineOffset: focusRing.offset,
            outlineColor: semantic.info[theme.mode],
          },
        ]}
      >
        {loading ? (
          <ButtonSpinner testID="icon-button-spinner" color={iconColor} size={iconButton.spinnerSize} />
        ) : (
          <Icon
            testID={iconTestID}
            aria-hidden
            size={iconButton.iconSize}
            strokeWidth={tokens.iconography.strokeWidth}
            color={iconColor}
          />
        )}
      </Pressable>
    </Animated.View>
  );
}
