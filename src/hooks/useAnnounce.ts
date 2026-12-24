import { useEffect } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

// iOS has no live regions; Android reads the polite live region on the same text, so announcing there would say it twice.
export function useAnnounce(message: string | null) {
  useEffect(() => {
    if (message && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
}
