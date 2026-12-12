import { act } from '@testing-library/react-native';
import { Keyboard, type KeyboardEventName } from 'react-native';

type Listener = () => void;

/**
 * Replaces `Keyboard.addListener` / `Keyboard.isVisible` with a fake the test drives. Call in `beforeEach`;
 * `jest.restoreAllMocks()` (or `restoreMocks` config) undoes it. Tests only.
 */
export function mockKeyboard(initiallyVisible = false) {
  const listeners = new Map<KeyboardEventName, Set<Listener>>();
  let visible = initiallyVisible;
  jest.spyOn(Keyboard, 'isVisible').mockImplementation(() => visible);
  const addListener = jest.spyOn(Keyboard, 'addListener').mockImplementation((event, listener) => {
    const set = listeners.get(event) ?? new Set<Listener>();
    listeners.set(event, set);
    const fn = listener as Listener;
    set.add(fn);
    return { remove: () => set.delete(fn) } as unknown as ReturnType<typeof Keyboard.addListener>;
  });
  const emit = (events: KeyboardEventName[], next: boolean): Promise<void> =>
    act(() => {
      visible = next;
      for (const event of events) listeners.get(event)?.forEach((listener) => listener());
    });
  return {
    addListener,
    /** Fires both the iOS Will and Android Did show events, so it works on either `Platform.OS`. */
    showKeyboard: () => emit(['keyboardWillShow', 'keyboardDidShow'], true),
    hideKeyboard: () => emit(['keyboardWillHide', 'keyboardDidHide'], false),
    listenerCount: () => [...listeners.values()].reduce((sum, set) => sum + set.size, 0),
  };
}
