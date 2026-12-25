import { useEffect } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

// iOS has no live regions, so it always announces. Android reads a polite live region on its own: pass `onAndroid` only for
// text that has no live region (e.g. a list of suggestions), otherwise it would be said twice.
export function useAnnounce(message: string | null, onAndroid = false) {
  useEffect(() => {
    if (message && (Platform.OS === 'ios' || (Platform.OS === 'android' && onAndroid))) AccessibilityInfo.announceForAccessibility(message);
  }, [message, onAndroid]);
}
