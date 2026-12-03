import type { ReactNode } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  children: ReactNode;
  testID?: string;
  onLayout?: (event: LayoutChangeEvent) => void;
  /** `outlined` (default): surface + 1 dp border. `grouped`: surfaceSecondary, no border (alpine.css `.group`). */
  variant?: 'outlined' | 'grouped';
};

const { card } = tokens.components;

// Base card (DESIGN §8.8, alpine.css `.card` / `.group`). In dark mode the 1 dp border is also the level 1 tonal border.
export function Card({ children, testID, onLayout, variant = 'outlined' }: Props) {
  const theme = useTheme();
  const grouped = variant === 'grouped';
  return (
    <View
      testID={testID}
      onLayout={onLayout}
      style={{
        backgroundColor: grouped ? theme.surfaceSecondary : theme.surface,
        borderRadius: card.radius,
        padding: card.padding,
        gap: tokens.spacing[3],
        ...(grouped ? null : { borderWidth: card.borderWidth, borderColor: theme.border }),
      }}
    >
      {children}
    </View>
  );
}
