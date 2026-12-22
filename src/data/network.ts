import { getNetworkStateAsync, type NetworkState } from 'expo-network';

/** Unknown counts as online: only a reported loss of connection is offline. */
export const isOffline = (network: NetworkState) => network.isConnected === false || network.isInternetReachable === false;

/** `isOffline` asked now, for code outside React (`useNetworkState` is still empty on the first render). A failed question counts as online. */
export async function phoneIsOffline(): Promise<boolean> {
  try {
    return isOffline(await getNetworkStateAsync());
  } catch {
    return false;
  }
}

/**
 * Offline, a session that can be read at all is read at once; only an expired token waits, through about 25 s of refresh
 * retries that cannot succeed (D32).
 */
export const OFFLINE_SESSION_READ_MS = 1_000;

/**
 * Reads the session; without a network it is given up after `OFFLINE_SESSION_READ_MS` and `late` is the answer.
 * The abandoned read runs on and its outcome is ignored. Online or unknown: no limit.
 */
export async function withinOfflineLimit<T, L>(read: () => Promise<T>, late: L): Promise<T | L> {
  if (!(await phoneIsOffline())) return read();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // `race` also handles a rejection that arrives after the limit.
    return await Promise.race([read(), new Promise<L>((resolve) => (timer = setTimeout(resolve, OFFLINE_SESSION_READ_MS, late)))]);
  } finally {
    clearTimeout(timer);
  }
}
