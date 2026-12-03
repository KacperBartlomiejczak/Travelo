import { LinearGradient } from 'expo-linear-gradient';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';

import { aiGradients, radii, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { aiBadge } = tokens.components;
const signature = aiGradients.signature;
// Lucide "sparkles" as in the mockup's `.ai-badge`, stroked with the signature gradient (same approach as AIButton).
const sparklesPaths = [
  'M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z',
  'M20 3v4',
  'M22 5h-4',
  'M4 17v2',
  'M5 18H3',
];

function GradientSparkles() {
  const id = `ai-badge-sparkles-${useId().replace(/:/g, '')}`;
  const size = tokens.iconography.size.xs;
  return (
    <Svg testID="ai-badge-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Defs>
        <SvgGradient id={id} x1="0" y1="0" x2="1" y2="0">
          {signature.colors.map((color, index) => (
            <Stop key={color} offset={signature.locations[index]} stopColor={color} />
          ))}
        </SvgGradient>
      </Defs>
      {sparklesPaths.map((d) => (
        <Path
          key={d}
          d={d}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={tokens.iconography.strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  );
}

// AI badge (alpine.css `.ai-badge`): AI surface fill inside a 1 dp signature-gradient border, drawn as a gradient
// frame around an inset core, the same approach as AIButton (no masked-border dependency).
export function AIBadge({ label }: { label?: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const text = label ?? t('ai.suggestion');
  const surface = aiGradients.surface[theme.mode];
  return (
    <View
      testID="ai-badge"
      accessible
      accessibilityLabel={text}
      style={[styles.frame, { height: aiBadge.height, padding: aiBadge.borderWidth }]}
    >
      <LinearGradient
        testID="ai-badge-border"
        colors={[...signature.colors]}
        locations={[...signature.locations]}
        start={signature.start}
        end={signature.end}
        style={[StyleSheet.absoluteFill, styles.pill]}
      />
      <LinearGradient
        colors={[...surface.colors]}
        locations={[...surface.locations]}
        start={surface.start}
        end={surface.end}
        style={[styles.core, { gap: aiBadge.gap, paddingHorizontal: aiBadge.horizontalPadding - aiBadge.borderWidth }]}
      >
        <GradientSparkles />
        <Text style={[tokens.typography.component.aiBadgeLabel, { color: theme.textPrimary }]}>{text}</Text>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: radii.pill },
  frame: { alignSelf: 'flex-start', borderRadius: radii.pill },
  core: { flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: radii.pill },
});
