import { useIsFocused } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { todayIn } from '@/lib/time';
import { deviceToday } from '@/lib/trip-sections';

const subscribe = (onChange: () => void) => {
  const subscription = AppState.addEventListener('change', onChange);
  return () => subscription.remove();
};

/**
 * Today's date (`YYYY-MM-DD`) in `timeZone`, or on the phone's calendar without one. React Compiler caches a bare
 * render-time read of the date, so it stays yesterday's after midnight; the store's snapshot is read again on every
 * render, on focus and on return to the foreground.
 */
export function useToday(timeZone?: string): string {
  useIsFocused(); // A focus change re-renders, which reads the date again.
  const read = () => (timeZone ? todayIn(timeZone) : deviceToday(new Date()));
  // The third argument is the server snapshot: the web output is static, so the drawer panel renders on a server.
  return useSyncExternalStore(subscribe, read, read);
}
