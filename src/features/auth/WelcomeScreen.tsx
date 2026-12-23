import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CoverImage } from '@/components/CoverImage';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useStaggerEntrance } from '@/components/useStaggerEntrance';
import { useIsOffline } from '@/providers/BudgetSync';
import { useSession } from '@/providers/Session';
import { imageScrims, neutral, tokens } from '@/theme/tokens';
import { DarkThemeScope, useTheme } from '@/theme/useTheme';

import { SignInSheet } from './SignInSheet';

// The bundled cover behind the welcome screen (auth-onboarding P6): no new asset.
const WELCOME_COVER = 'preset:bali';
const { spacing, typography } = tokens;

/**
 * The first screen of a signed-out user (auth-onboarding D5, D6, P4, P5): a full-screen cover photo under the Alpine `imageScrims.hero`, darkening
 * towards the bottom like the trip hero, with the title, one sentence and "Zaloguj się" in the thumb zone. Always dark. "Zaloguj się" opens the sign-in
 * sheet; offline the button is disabled under the offline banner. The screen never navigates after a sign-in: the gate does.
 */
export function WelcomeScreen() {
  const appTheme = useTheme();
  return (
    <DarkThemeScope>
      <Welcome unfocusedStatusBarStyle={appTheme.mode === 'dark' ? 'light' : 'dark'} />
    </DarkThemeScope>
  );
}

function Welcome({ unfocusedStatusBarStyle }: { unfocusedStatusBarStyle: 'light' | 'dark' }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const offline = useIsOffline();
  const { accountDeleted } = useSession();
  const [sheetOpen, setSheetOpen] = useState(false);
  // Pushed screens stay mounted under the next one (the e-mail screens): only the focused screen keeps the bar light.
  const focused = useIsFocused();
  const titleStyle = useStaggerEntrance(0);
  const bodyStyle = useStaggerEntrance(1);
  const actionStyle = useStaggerEntrance(2);
  const side = width < tokens.layout.compactBreakpoint ? spacing[4] : spacing[5];

  return (
    <View testID="welcome-screen" style={[styles.screen, { backgroundColor: theme.background }]}>
      <StatusBar style={focused ? 'light' : unfocusedStatusBarStyle} />
      <View testID="welcome-photo" aria-hidden style={StyleSheet.absoluteFill}>
        {/* On the dark canvas while it loads, so the light placeholder surface does not flash behind the fade. */}
        <CoverImage
          testID="welcome-image"
          cover={WELCOME_COVER}
          variant="full"
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.background }]}
        />
        {/* The Alpine hero scrim, as on the trip hero (23a: replaces the Sunline dim and canvas fade). */}
        <LinearGradient testID="welcome-scrim" {...imageScrims.hero} style={StyleSheet.absoluteFill} />
      </View>
      {/* Scrolls only when large text does not fit; otherwise the column sits at the bottom of the screen. */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        testID="welcome-content"
        alwaysBounceVertical={false}
        contentContainerStyle={styles.content}
      >
        <View
          testID="welcome-column"
          style={{
            width: '100%',
            maxWidth: tokens.layout.maxContentWidth,
            alignSelf: 'center',
            paddingTop: insets.top + spacing[4],
            paddingHorizontal: side,
            paddingBottom: insets.bottom + spacing[4],
            gap: spacing[4],
          }}
        >
          <View style={{ gap: spacing[2] }}>
            <Animated.View testID="welcome-title" style={titleStyle}>
              <Text accessibilityRole="header" style={[typography.scale.display, { color: neutral[0] }]}>
                {t('auth.welcome.title')}
              </Text>
            </Animated.View>
            <Animated.View testID="welcome-body" style={bodyStyle}>
              <Text style={[typography.scale.bodyLarge, { color: neutral[0] }]}>{t('auth.welcome.body')}</Text>
            </Animated.View>
          </View>
          {accountDeleted && (
            <Text
              testID="welcome-deleted"
              accessibilityLiveRegion="polite"
              style={[typography.scale.body, { color: neutral[0] }]}
            >
              {t('auth.welcome.accountDeleted')}
            </Text>
          )}
          {offline && <OfflineBanner />}
          <Animated.View testID="welcome-action" style={actionStyle}>
            <PrimaryButton label={t('auth.welcome.signIn')} onPress={() => setSheetOpen(true)} disabled={offline} />
          </Animated.View>
        </View>
      </ScrollView>
      <SignInSheet visible={sheetOpen} onClose={() => setSheetOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'flex-end' },
});
