import * as Haptics from 'expo-haptics';

// M11 (P2): fire-and-forget haptics. A device without haptics (or web) rejects; that must never break a flow.
const ignore = () => {};
export const selection = () => void Haptics.selectionAsync().catch(ignore);
export const success = () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(ignore);
export const warning = () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(ignore);
