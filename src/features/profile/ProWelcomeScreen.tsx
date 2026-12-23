import { router } from 'expo-router';
import { Crown } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { useStaggerEntrance } from '@/components/useStaggerEntrance';
import { iconography, radii, spacing, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const ART_SIZE = spacing[16] * 2; // 128dp

// Solid brand green like ProBadge: gradients are for AI only (alpine D8).
/** Shown once after a subscription starts (premium-welcome-screen): a PRO crown, a thank-you and "Super!" in the thumb zone. */
export function ProWelcomeScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const artStyle = useStaggerEntrance(0);
  const titleStyle = useStaggerEntrance(1);
  const bodyStyle = useStaggerEntrance(2);
  const actionStyle = useStaggerEntrance(3);

  return (
    <View testID="pro-welcome-screen" style={[styles.screen, { backgroundColor: theme.background }]}>
      <ScrollView showsVerticalScrollIndicator={false} testID="pro-welcome-content" alwaysBounceVertical={false} contentContainerStyle={styles.content}>
        <View
          testID="pro-welcome-column"
          style={{
            flexGrow: 1,
            width: '100%',
            maxWidth: tokens.layout.maxContentWidth,
            alignSelf: 'center',
            paddingTop: insets.top + spacing[4],
            paddingHorizontal: width < tokens.layout.compactBreakpoint ? tokens.layout.compactGutter : tokens.layout.screenGutter,
            paddingBottom: insets.bottom + spacing[4],
            gap: spacing[6],
          }}
        >
          <View style={styles.middle}>
            <Animated.View
              testID="pro-welcome-art"
              aria-hidden
              style={[
                artStyle,
                { width: ART_SIZE, height: ART_SIZE, borderRadius: radii.pill, backgroundColor: theme.primary, alignItems: 'center', justifyContent: 'center' },
              ]}
            >
              <Crown size={spacing[16]} strokeWidth={iconography.strokeWidth} color={theme.onPrimary} />
            </Animated.View>
            <Animated.View testID="pro-welcome-title" style={titleStyle}>
              <Text accessibilityRole="header" style={[tokens.typography.scale.display, styles.centered, { color: theme.textPrimary }]}>
                {t('proWelcome.title')}
              </Text>
            </Animated.View>
            <Animated.View testID="pro-welcome-body" style={bodyStyle}>
              <Text style={[tokens.typography.scale.bodyLarge, styles.centered, { color: theme.textSecondary }]}>{t('proWelcome.body')}</Text>
            </Animated.View>
          </View>
          <Animated.View testID="pro-welcome-action" style={actionStyle}>
            <PrimaryButton label={t('proWelcome.done')} onPress={() => router.back()} />
          </Animated.View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'space-between' },
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: spacing[4] },
  centered: { textAlign: 'center' },
});
