import { router } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { CircleAlert } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, KeyboardAvoidingView, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { InterestChips } from '@/components/InterestChips';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { TextField } from '@/components/TextField';
import { UsernameTakenError } from '@/data/profile-repository';
import { FullScreenError } from '@/features/auth/FullScreenError';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useMyProfile, useUpdateProfile } from '@/hooks/useProfile';
import { useIsOffline } from '@/providers/BudgetSync';
import { ProfileEditInputSchema, type InterestTag, type ShownProfile } from '@/schemas';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((item) => b.includes(item));

/**
 * Edit profile (5B, profile-settings D9, A8; Alpine Origin D5, D6, D24): the current xl avatar, nick and interests,
 * filled in with the current values. The save button is disabled until `ProfileEditInputSchema` accepts the form AND
 * something changed, and offline (it needs the server). A taken nick is an error on the field; any other failure is
 * fixed copy above the button and the data stays. A success returns to settings; the profile query already holds the
 * new data. While the profile is read there is a skeleton; when it cannot be read (or there is none) there is an error
 * with a retry.
 */
export function EditProfileScreen() {
  const { t } = useTranslation();
  const myProfile = useMyProfile();
  const profile = myProfile.data?.profile;

  if (profile) return <EditForm profile={profile} />;
  if (myProfile.isPending) return <EditSkeleton />;
  return (
    <FullScreenError
      testID="edit-profile-error"
      message={t('auth.profileLoadError')}
      retryLabel={t('auth.retry')}
      onRetry={() => void myProfile.refetch()}
    />
  );
}

function EditFrame({
  testID,
  title,
  offlineText,
  footer,
  children,
}: {
  testID: string;
  title: string;
  offlineText?: string;
  footer: ReactNode;
  children: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const keyboardVisible = useKeyboardVisible();
  const { width } = useWindowDimensions();
  const offline = useIsOffline();
  const { spacing, layout, typography, components } = tokens;
  const side = width < layout.compactBreakpoint ? layout.compactGutter : layout.screenGutter;

  return (
    <KeyboardAvoidingView
      testID={testID}
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
      style={[styles.screen, { backgroundColor: theme.background }]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        testID={`${testID}-scroll`}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.column,
          {
            maxWidth: layout.maxContentWidth,
            paddingHorizontal: side,
            paddingTop: spacing[2],
            paddingBottom: spacing[6],
            gap: layout.formFieldGap,
          },
        ]}
      >
        <Text accessibilityRole="header" style={[typography.scale.h1, { color: theme.textPrimary }]}>
          {title}
        </Text>
        {offline && <OfflineBanner text={offlineText} />}
        {children}
      </ScrollView>
      {footer !== null && (
        <View
          testID="edit-profile-footer"
          style={{
            backgroundColor: theme.background,
            borderTopWidth: components.card.borderWidth,
            borderTopColor: theme.divider,
          }}
        >
          <View
            testID="edit-profile-footer-content"
            style={[
              styles.column,
              {
                maxWidth: layout.maxContentWidth,
                paddingHorizontal: side,
                paddingTop: spacing[3],
                // The padding KAV adds already covers the bottom inset while the keyboard is open.
                paddingBottom: (keyboardVisible ? 0 : insets.bottom) + spacing[4],
                gap: spacing[3],
              },
            ]}
          >
            {footer}
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

function EditSkeleton() {
  const { t } = useTranslation();
  const { spacing, components, radii } = tokens;
  return (
    <EditFrame
      testID="edit-profile-loading"
      title={t('settings.editProfile')}
      offlineText={t('settings.editProfileOffline')}
      footer={null}
    >
      <View accessibilityLabel={t('app.loading')} style={{ gap: spacing[4] }}>
        <View style={{ alignItems: 'center', marginBottom: spacing[1] }}>
          <SkeletonBlock width={components.avatar.xl} height={components.avatar.xl} radius={radii.pill} />
        </View>
        <SkeletonBlock width="100%" height={components.input.height} />
        <SkeletonBlock width="100%" height={spacing[10]} />
      </View>
    </EditFrame>
  );
}

function EditForm({ profile }: { profile: ShownProfile }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const offline = useIsOffline();
  const update = useUpdateProfile();
  const [username, setUsername] = useState(profile.username);
  const [interests, setInterests] = useState<InterestTag[]>(profile.interests);
  const [usernameError, setUsernameError] = useState<string>();
  // `update.isPending` only updates on the next render; this closes the gap between two taps in the same moment.
  const saving = useRef(false);

  const parsed = ProfileEditInputSchema.safeParse({ username, interests });
  const changed = !parsed.success || parsed.data.username !== profile.username || !sameSet(parsed.data.interests, profile.interests);
  const busy = update.isPending;
  const saveFailed = update.isError && !(update.error instanceof UsernameTakenError);
  const initial = (Array.from(profile.username)[0] ?? '').toUpperCase();
  const errorColor = semantic.error[theme.mode];

  function submit() {
    if (offline || busy || saving.current || !parsed.success || !changed) return;
    saving.current = true;
    update.mutate(parsed.data, {
      onSuccess: () => router.back(),
      onError: (error) => {
        if (error instanceof UsernameTakenError) setUsernameError(t('auth.profile.usernameTaken'));
        else AccessibilityInfo.announceForAccessibility(t('auth.profile.saveError'));
      },
      onSettled: () => {
        saving.current = false;
      },
    });
  }

  return (
    <EditFrame
      testID="edit-profile-screen"
      offlineText={t('settings.editProfileOffline')}
      title={t('settings.editProfile')}
      footer={
        <>
          {saveFailed && (
            <View testID="edit-profile-save-error" style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[1] }}>
              <CircleAlert
                testID="edit-profile-save-error-icon"
                size={tokens.iconography.size.xs}
                strokeWidth={tokens.iconography.strokeWidth}
                color={errorColor}
                aria-hidden
              />
              <Text style={[tokens.typography.scale.caption, { color: errorColor, flexShrink: 1 }]}>
                {t('auth.profile.saveError')}
              </Text>
            </View>
          )}
          <PrimaryButton
            label={t('settings.saveProfile')}
            onPress={submit}
            loading={busy}
            disabled={offline || !parsed.success || !changed}
          />
        </>
      }
    >
      <View style={{ alignItems: 'center', marginBottom: tokens.spacing[1] }}>
        <Avatar
          testID="edit-profile-avatar"
          name={profile.username}
          initial={initial}
          photoUri={profile.avatarUrl}
          size="xl"
        />
      </View>
      <TextField
        label={t('auth.profile.username')}
        hint={t('auth.profile.usernameHint')}
        value={username}
        onChangeText={(text) => {
          setUsername(text.toLowerCase());
          setUsernameError(undefined);
        }}
        error={usernameError}
        editable={!busy}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      <View style={{ gap: tokens.spacing[3], marginTop: tokens.spacing[1] }}>
        <View style={{ gap: tokens.spacing[1] }}>
          <Text accessibilityRole="header" style={[tokens.typography.scale.h4, { color: theme.textPrimary }]}>
            {t('auth.profile.interests')}
          </Text>
          <Text style={[tokens.typography.scale.body, { color: theme.textSecondary }]}>
            {t('auth.profile.interestsHint')}
          </Text>
        </View>
        <InterestChips selected={interests} onChange={setInterests} disabled={busy} />
      </View>
    </EditFrame>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { width: '100%', alignSelf: 'center' },
});
