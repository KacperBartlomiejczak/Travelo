import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from "@expo-google-fonts/inter";
import { Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from "@expo-google-fonts/manrope";
import { useFonts } from "expo-font";
import { ArrowLeft } from "lucide-react-native";
import { router, Stack } from "expo-router";
import { HeaderBackButton } from "expo-router/react-navigation";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Platform } from "react-native";

import "@/i18n";
import { readThemePreference } from "@/data/preferences";
import { applyThemePreference } from "@/hooks/usePreferences";
import { IconButton } from "@/components/IconButton";
import { AnimatedSplash } from "@/components/AnimatedSplash";
import { AppLoading } from "@/features/auth/AppLoading";
import { FullScreenError } from "@/features/auth/FullScreenError";
import { useGateView } from "@/features/auth/useGateView";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { LegalDocSchema } from "@/schemas/legal";
import { AppProviders } from "@/providers/AppProviders";
import { layout, typography } from "@/theme/tokens";
import { useTheme } from "@/theme/useTheme";

// The header title of a legal document; empty for an unknown one (the screen itself shows the error).
function legalTitle(t: TFunction, doc: string | undefined) {
  const name = LegalDocSchema.safeParse(doc);
  return name.success ? t(`legal.${name.data}.title`) : "";
}

SplashScreen.preventAutoHideAsync();
// Before the first render, so the first frame already has the chosen theme (profile-settings D8).
applyThemePreference(readThemePreference());

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    // Alpine Origin fonts (DESIGN §3.1).
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  // On a font error the app still renders, with system fonts.
  const ready = fontsLoaded || fontError !== null;

  if (!ready) {
    return null;
  }

  return (
    <AppProviders>
      <Gate />
    </AppProviders>
  );
}

// What the app shows for who is using it (auth-onboarding step 5). Each group of screens is protected by a guard
// (expo-router `Stack.Protected`): a screen whose guard is false is removed from the navigator, a link or the OAuth
// redirect to it lands on the first screen that is allowed, and when a guard flips the user is moved there too.
// - signed out: the (auth) group only;
// - signed in without a profile: profile setup only;
// - signed in with a profile: the app.
// While the session or the profile is still being read the gate shows the home skeleton (`AppLoading`); a failure to
// read either is a full-screen error with a retry, never the welcome screen or the setup form.
// The animated splash (splash-animation step 5) covers all of it on a cold start: the native splash is hidden as soon as the gate
// mounts (the fonts are loaded) and hands over to it; it goes away once it has played and the gate is no longer loading (an error
// counts as ready), and it is never shown again during the session. After a sign-in the skeleton shows without the splash.
function Gate() {
  const [splashDone, setSplashDone] = useState(false);
  const { view, retry } = useGateView();
  const theme = useTheme();

  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  return (
    <>
      {/* Explicit style from resolved theme.mode so Android never leaves white-on-white icons under System theme (D32). */}
      <StatusBar style={theme.mode === "dark" ? "light" : "dark"} />
      <GateContent view={view} retry={retry} />
      {splashDone ? null : <AnimatedSplash ready={view !== "loading"} onDone={() => setSplashDone(true)} />}
    </>
  );
}

function GateContent({ view, retry }: ReturnType<typeof useGateView>) {
  const { t } = useTranslation();
  const theme = useTheme();
  // Pushes slide in from the right on both platforms, full-screen modals from below; reduced motion only fades (null = not reduced).
  const reduceMotion = useReduceMotion() === true;
  const modalAnimation = reduceMotion ? "fade" : "slide_from_bottom";

  if (view === "loading") {
    return <AppLoading />;
  }
  if (view === "startError") {
    return <FullScreenError testID="start-error" message={t("auth.startError")} retryLabel={t("auth.retry")} onRetry={retry} />;
  }
  if (view === "profileError") {
    return <FullScreenError testID="profile-error" message={t("auth.profileLoadError")} retryLabel={t("auth.retry")} onRetry={retry} />;
  }

  // Where a failed guard sends the user (expo-router 58): the screen of the current state. Its default, the first unguarded route, can
  // be a pathless group that shares the URL "/" with the guarded home, which leaves "Unmatched Route".
  const redirectTo = view === "signedOut" ? "/welcome" : view === "onboarding" ? "/onboarding" : "/";
  return (
    <Stack screenOptions={{ animation: reduceMotion ? "fade" : "slide_from_right" }}>
      <Stack.Protected guard={view === "signedOut"} redirectTo={redirectTo}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={view === "onboarding"} redirectTo={redirectTo}>
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={view === "app"} redirectTo={redirectTo}>
        <Stack.Screen name="(drawer)" options={{ headerShown: false }} />
        <Stack.Screen name="trips/new" options={{ headerShown: false }} />
        {/* Settings above the drawer, so without the pill (profile-screen A4); its back button returns to the profile. */}
        <Stack.Screen
          name="settings"
          options={{
            title: t("profile.settings"),
            headerStyle: { backgroundColor: theme.background },
            headerTintColor: theme.icon,
            headerTitleStyle: typography.scale.h4,
            headerShadowVisible: false,
            headerTitleAlign: "center",
            headerLeft: () => <IconButton icon={ArrowLeft} label={t("settings.back")} onPress={() => router.back()} />,
          }}
        />
        {/* Edit profile above settings; its back button returns there (profile-settings D9). */}
        <Stack.Screen
          name="edit-profile"
          options={{
            title: "",
            headerStyle: { backgroundColor: theme.background },
            headerTintColor: theme.icon,
            headerShadowVisible: false,
            headerLeft: ({ tintColor }) => (
              <HeaderBackButton
                label={t("profile.settings")}
                accessibilityLabel={t("settings.backFromEdit")}
                tintColor={tintColor}
                style={
                  Platform.OS === "ios"
                    ? { minWidth: layout.touchTarget, minHeight: layout.touchTarget }
                    : { minHeight: layout.touchTarget }
                }
                onPress={() => router.back()}
              />
            ),
          }}
        />
        {/* Discover places above the drawer (places step C5); its back button returns to where it was opened. */}
        <Stack.Screen
          name="discover"
          options={{
            title: "",
            headerStyle: { backgroundColor: theme.background },
            headerTintColor: theme.icon,
            headerShadowVisible: false,
            headerLeft: ({ tintColor }) => (
              <HeaderBackButton
                accessibilityLabel={t("discover.back")}
                tintColor={tintColor}
                style={
                  Platform.OS === "ios"
                    ? { minWidth: layout.touchTarget, minHeight: layout.touchTarget }
                    : { minHeight: layout.touchTarget }
                }
                onPress={() => router.back()}
              />
            ),
          }}
        />
        {/* The profile photo full screen over the profile screen (profile-settings D13). */}
        <Stack.Screen name="avatar" options={{ headerShown: false, presentation: 'fullScreenModal', animation: modalAnimation }} />
        {/* The thank-you after a PRO subscription starts (premium-welcome-screen D2). */}
        <Stack.Screen name="pro-welcome" options={{ headerShown: false, presentation: 'fullScreenModal', animation: modalAnimation }} />
        {/* The trip's photos full screen over the home screen (trip-photos D6, P4). */}
        <Stack.Screen name="trips/[tripId]/photos" options={{ headerShown: false, presentation: 'fullScreenModal', animation: modalAnimation }} />
      </Stack.Protected>
      {/* The OAuth redirect can open the app here in any state; the screen only redirects to /. */}
      <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
      {/* The legal documents open signed out (from the sign-in sheet) and signed in (from Settings), so outside every guard. */}
      <Stack.Screen
        name="legal/[doc]"
        options={({ route }) => ({
          title: legalTitle(t, (route.params as { doc?: string } | undefined)?.doc),
          headerStyle: { backgroundColor: theme.background },
          headerTintColor: theme.icon,
          headerTitleStyle: typography.scale.h4,
          headerShadowVisible: false,
          headerLeft: ({ tintColor }) => (
            <HeaderBackButton
              label={t("legal.back")}
              accessibilityLabel={t("legal.back")}
              tintColor={tintColor}
              style={
                Platform.OS === "ios"
                  ? { minWidth: layout.touchTarget, minHeight: layout.touchTarget }
                  : { minHeight: layout.touchTarget }
              }
              onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
            />
          ),
        })}
      />
    </Stack>
  );
}
