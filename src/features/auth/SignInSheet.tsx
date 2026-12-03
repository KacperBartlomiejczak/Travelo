import { useRouter } from 'expo-router';
import { CircleAlert, Mail } from 'lucide-react-native';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { OfflineBanner } from '@/components/OfflineBanner';
import { TextButton } from '@/components/TextButton';
import type { OAuthProvider } from '@/data/auth';
import { useSignIn } from '@/hooks/useSignIn';
import { useIsOffline } from '@/providers/BudgetSync';
import type { LegalDoc } from '@/schemas/legal';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { DiscordButton } from './DiscordButton';
import { GoogleButton } from './GoogleButton';

type Props = { visible?: boolean; onClose: () => void };

// The sign-in options (auth-onboarding D6, D10, D13, P4, P5): Google, Discord, then e-mail. Kept mounted and driven by
// `visible` so BottomSheet's 180 ms slide-out exit plays cleanly on close. While a browser sign-in runs the tapped button
// shows a spinner, all three are disabled and the sheet cannot be dismissed. Cancelling the browser changes nothing. A failure
// shows fixed copy for the tapped provider, announced, and never the error's own message (it can carry text from a deep link).
// A success needs nothing here: Supabase's SIGNED_IN moves the gate on. E-mail closes the sheet and opens its own screens.
// Offline, everything is disabled.
export function SignInSheet({ visible = true, onClose }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const offline = useIsOffline();
  const signIn = useSignIn();
  const { reset } = signIn;
  const pending = signIn.isPending;
  const tapped: OAuthProvider | undefined = signIn.variables;

  useEffect(() => {
    if (visible) reset();
  }, [visible, reset]);

  const errorCopy: Record<OAuthProvider, string> = {
    google: t('auth.signIn.error.google'),
    discord: t('auth.signIn.error.discord'),
  };

  function start(provider: OAuthProvider) {
    signIn.mutate(provider, { onError: () => AccessibilityInfo.announceForAccessibility(errorCopy[provider]) });
  }

  function chooseEmail() {
    onClose();
    router.push('/email');
  }

  // The sheet is a native modal: it closes first, or the document would open behind it.
  function openLegal(doc: LegalDoc) {
    onClose();
    router.push(`/legal/${doc}`);
  }

  return (
    <BottomSheet visible={visible} title={t('auth.signIn.title')} onClose={onClose} dismissible={!pending}>
      {offline && <OfflineBanner />}
      <View testID="sign-in-options" style={{ gap: tokens.spacing[3] }}>
        <GoogleButton
          label={t('auth.signIn.google')}
          onPress={() => start('google')}
          loading={pending && tapped === 'google'}
          disabled={offline || (pending && tapped !== 'google')}
        />
        <DiscordButton
          label={t('auth.signIn.discord')}
          onPress={() => start('discord')}
          loading={pending && tapped === 'discord'}
          disabled={offline || (pending && tapped !== 'discord')}
        />
        <TextButton variant="secondary" label={t('auth.signIn.email')} icon={Mail} onPress={chooseEmail} disabled={offline || pending} />
      </View>
      <Text style={[tokens.typography.scale.caption, { color: theme.textSecondary }]}>
        {t('auth.signIn.legal')}
      </Text>
      <View testID="sign-in-legal-links" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: tokens.spacing[2] }}>
        <TextButton variant="ghost" label={t('auth.signIn.legalTerms')} onPress={() => openLegal('terms')} />
        <TextButton variant="ghost" label={t('auth.signIn.legalPrivacy')} onPress={() => openLegal('privacy')} />
      </View>
      {signIn.isError && tapped && (
        // Announced by the call in `start`; a live region as well would read it twice.
        <View testID="sign-in-error" style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[1] }}>
          <CircleAlert
            testID="sign-in-error-icon"
            size={tokens.iconography.size.xs}
            strokeWidth={tokens.iconography.strokeWidth}
            color={semantic.error[theme.mode]}
            aria-hidden
          />
          <Text style={[tokens.typography.scale.body, { color: semantic.error[theme.mode], flexShrink: 1 }]}>{errorCopy[tapped]}</Text>
        </View>
      )}
    </BottomSheet>
  );
}
