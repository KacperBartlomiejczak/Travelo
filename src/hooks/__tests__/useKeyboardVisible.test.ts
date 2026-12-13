import { renderHook } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { mockKeyboard } from '@/test/keyboard';

const originalOS = Platform.OS;
afterEach(() => {
  Platform.OS = originalOS;
  jest.restoreAllMocks();
});

describe('useKeyboardVisible', () => {
  it('is false at start, true after show, false after hide', async () => {
    const keyboard = mockKeyboard();
    const { result } = await renderHook(() => useKeyboardVisible());
    expect(result.current).toBe(false);
    await keyboard.showKeyboard();
    expect(result.current).toBe(true);
    await keyboard.hideKeyboard();
    expect(result.current).toBe(false);
  });

  it('starts true when the keyboard is already open', async () => {
    mockKeyboard(true);
    expect((await renderHook(() => useKeyboardVisible())).result.current).toBe(true);
  });

  it.each([
    ['ios', ['keyboardWillShow', 'keyboardWillHide']],
    ['android', ['keyboardDidShow', 'keyboardDidHide']],
  ] as const)('on %s listens to %j', async (os, events) => {
    Platform.OS = os;
    const keyboard = mockKeyboard();
    await renderHook(() => useKeyboardVisible());
    expect(keyboard.addListener.mock.calls.map(([event]) => event).sort()).toEqual([...events].sort());
  });

  it('removes its listeners on unmount', async () => {
    const keyboard = mockKeyboard();
    const { unmount } = await renderHook(() => useKeyboardVisible());
    expect(keyboard.listenerCount()).toBe(2);
    await unmount();
    expect(keyboard.listenerCount()).toBe(0);
  });
});
