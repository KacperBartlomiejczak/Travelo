import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable } from 'react-native';
import Animated from 'react-native-reanimated';

import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { usePressScale } from './usePressScale';

type Props = { label: string; onPress: () => void; testID?: string };

const { fab } = tokens.components;
const { focusRing } = tokens;

// Floating quick-add button (DESIGN §8.3): 56 dp pill, `primary` (forest in light), level 2 elevation, a 24 dp Plus.
// The caller places it (right inset, above the pill). Pressed = primaryPressed and scale .97; focused = 2 dp `info` ring.
export function Fab({ label, onPress, testID }: Props) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const { style: motionStyle, ...pressHandlers } = usePressScale(tokens.motion.press.fab);
  return (
    <Animated.View testID="fab-motion" style={motionStyle}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        {...pressHandlers}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={({ pressed }) => [
          {
            width: fab.size,
            height: fab.size,
            borderRadius: fab.radius,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? theme.primaryPressed : theme.primary,
            ...theme.elevation.level2,
          },
          focused && {
            outlineStyle: 'solid',
            outlineWidth: focusRing.width,
            outlineColor: semantic.info[theme.mode],
            outlineOffset: focusRing.offset,
          },
        ]}
      >
        <Plus testID="fab-icon" size={fab.iconSize} strokeWidth={tokens.iconography.strokeWidth} color={theme.onPrimary} aria-hidden />
      </Pressable>
    </Animated.View>
  );
}
