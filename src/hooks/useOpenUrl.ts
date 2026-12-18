import { useCallback, useState } from 'react';
import { Linking } from 'react-native';

// Opens an external link; a rejection (no handler, bad URL) is contained and surfaced as `failed` for the caller to show.
export function useOpenUrl() {
  const [failed, setFailed] = useState(false);
  const open = useCallback((url: string) => {
    setFailed(false);
    Linking.openURL(url).catch(() => setFailed(true));
  }, []);
  const clear = useCallback(() => setFailed(false), []);
  return { open, failed, clear };
}
