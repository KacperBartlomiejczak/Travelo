import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';

const UNPROVIDED = Symbol('ReduceMotionContext.unprovided');
const ReduceMotionContext = createContext<boolean | null | typeof UNPROVIDED>(UNPROVIDED);

function useReduceMotionSystem(enabled: boolean): boolean | null {
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    // A change event is newer than the first answer: once one has arrived, the late answer (or failure) must not overwrite it.
    let changed = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => active && !changed && setReduceMotion(value))
      .catch(() => active && !changed && setReduceMotion(true));
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      changed = true;
      setReduceMotion(value);
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [enabled]);

  return reduceMotion;
}

/**
 * Queries `AccessibilityInfo.isReduceMotionEnabled()` once at app startup and shares the live value via context so
 * screens mounted later receive the resolved boolean synchronously without a `null` race.
 */
export function ReduceMotionProvider({ children }: { children: ReactNode }) {
  const value = useReduceMotionSystem(true);
  return createElement(ReduceMotionContext.Provider, { value }, children);
}

/**
 * Whether the system asks to reduce motion (design-context §7.3): `null` until it has answered, then `true` / `false`,
 * and it follows the setting while the app runs. Inside `ReduceMotionProvider` (mounted by `AppProviders`), returns the
 * primed shared value immediately; outside (e.g. isolated unit tests), subscribes locally so tests stay isolated.
 * If the system cannot answer (the call can reject), plays it safe: `true`, no decorative motion.
 */
export function useReduceMotion(): boolean | null {
  const provided = useContext(ReduceMotionContext);
  const local = useReduceMotionSystem(provided === UNPROVIDED);
  return provided === UNPROVIDED ? local : provided;
}
