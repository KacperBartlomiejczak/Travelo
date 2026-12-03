import * as Haptics from 'expo-haptics';

import { selection, success, warning } from '@/hooks/haptics';

beforeEach(() => jest.clearAllMocks());

it('maps each function to its expo-haptics call', () => {
  selection();
  success();
  warning();
  expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  expect(Haptics.notificationAsync).toHaveBeenNthCalledWith(1, Haptics.NotificationFeedbackType.Success);
  expect(Haptics.notificationAsync).toHaveBeenNthCalledWith(2, Haptics.NotificationFeedbackType.Warning);
});

it('swallows a rejected haptic (unsupported device or web)', async () => {
  jest.mocked(Haptics.selectionAsync).mockRejectedValueOnce(new Error('unsupported'));
  jest.mocked(Haptics.notificationAsync).mockRejectedValue(new Error('unsupported'));
  const unhandled = jest.fn();
  process.on('unhandledRejection', unhandled);
  expect(() => {
    selection();
    success();
    warning();
  }).not.toThrow();
  await new Promise((resolve) => setImmediate(resolve));
  process.off('unhandledRejection', unhandled);
  jest.mocked(Haptics.notificationAsync).mockImplementation(() => Promise.resolve());
  expect(unhandled).not.toHaveBeenCalled();
});
