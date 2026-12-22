import { useCallback, useRef, useState } from 'react';

import { useSession } from '@/providers/Session';

/**
 * Signs out on this phone (profile-screen D16). `signOut` runs the sign-out once at a time and never rejects. A rejection does not
 * say whether the phone is signed out: a failed request removes the stored session first, but the error of a failed token refresh
 * comes back before anything is removed. `failed` is true only in the second case, while the user is still signed in, until
 * `dismissFailed` or the next try. `pending` stays true after a success (the gate takes the screen away a moment later, so the
 * button must not flash enabled) and goes back to false after a rejection.
 */
export function useSignOut() {
  const { signOut, state } = useSession();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const running = useRef(false);

  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setPending(true);
    setFailed(false);
    try {
      await signOut();
    } catch {
      // A removed session reaches the provider one timer later (see `SessionSource.onChange`): let it, so nothing flashes.
      await new Promise((resolve) => setTimeout(resolve, 0));
      running.current = false;
      setPending(false);
      setFailed(true);
    }
  }, [signOut]);

  const dismissFailed = useCallback(() => setFailed(false), []);

  return { signOut: run, pending, failed: failed && state.status === 'signedIn', dismissFailed };
}
