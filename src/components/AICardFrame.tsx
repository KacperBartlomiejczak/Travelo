import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { aiGradients, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  children: ReactNode;
  testID?: string;
  accessibilityLabel?: string;
  /** Extra layout for the content box (the AI surface), e.g. a row. */
  contentStyle?: StyleProp<ViewStyle>;
};

const { aiCard } = tokens.components;
const signature = aiGradients.signature;

// The AI card shell (DESIGN §8.9): the signature gradient behind a 1 dp inset, then the AI surface holding the content.
export function AICardFrame({ children, testID, accessibilityLabel, contentStyle }: Props) {
  const theme = useTheme();
  const surface = aiGradients.surface[theme.mode];
  return (
    <View testID={testID} accessibilityLabel={accessibilityLabel} style={{ borderRadius: aiCard.radius, padding: aiCard.borderWidth }}>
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
        style={[{ borderRadius: aiCard.radius - aiCard.borderWidth, padding: aiCard.padding - aiCard.borderWidth, gap: tokens.spacing[2] }, contentStyle]}
      >
        {children}
      </LinearGradient>
    </View>
  );
}
