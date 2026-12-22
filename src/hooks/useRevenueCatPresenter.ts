import { router } from 'expo-router';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import RevenueCatUI, { PAYWALL_RESULT } from 'react-native-purchases-ui';

import { useIsOffline } from '@/providers/BudgetSync';
import { useIsProIdentityConfirmed } from '@/providers/Purchases';

/**
 * Opens RevenueCat screens (paywall, customer center). A screen that fails or cannot be opened is reported as translated
 * text via `onError`.
 */
export function useRevenueCatPresenter(onError: (message: string) => void) {
  const { t } = useTranslation();
  const offline = useIsOffline();
  const confirmed = useIsProIdentityConfirmed();
  // Ignores taps while a RevenueCat screen is open, so a double tap cannot open two.
  const presenting = useRef(false);

  // Only once the SDK user is the session user, so a purchase cannot be credited to another account.
  async function present(open: () => Promise<boolean>, errorKey: string) {
    if (presenting.current) return;
    if (!confirmed || offline) {
      onError(t(errorKey));
      return;
    }
    presenting.current = true;
    let failed = false;
    try {
      failed = await open();
    } catch {
      failed = true;
    }
    presenting.current = false;
    if (failed) onError(t(errorKey));
  }

  const presentPaywall = () =>
    present(async () => {
      const result = await RevenueCatUI.presentPaywall();
      if (result === PAYWALL_RESULT.PURCHASED) router.push('/pro-welcome');
      return result === PAYWALL_RESULT.ERROR;
    }, 'settings.pro.error');

  return { present, presentPaywall, confirmed };
}
