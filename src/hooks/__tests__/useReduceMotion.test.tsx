import { act, render, renderHook, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { ReduceMotionProvider, useReduceMotion } from '@/hooks/useReduceMotion';
import { AppProviders } from '@/providers/AppProviders';

type Deferred = { promise: Promise<boolean>; resolve: (value: boolean) => void; reject: (reason: Error) => void };

function deferred(): Deferred {
  let resolve: Deferred['resolve'] = () => {};
  let reject: Deferred['reject'] = () => {};
  const promise = new Promise<boolean>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** A controllable stand-in for the system: the answer to the first question, and the `reduceMotionChanged` listener. */
function stubSystem(answer: Promise<boolean>) {
  const remove = jest.fn();
  let emit: (enabled: boolean) => void = () => {};
  const isEnabled = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(answer);
  // The overloads of addEventListener are per event name; the stand-in only serves 'reduceMotionChanged'.
  const addListener = jest.fn((_event: string, handler: (enabled: boolean) => void) => {
    emit = handler;
    return { remove };
  });
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(addListener as unknown as typeof AccessibilityInfo.addEventListener);
  return { isEnabled, addListener, remove, change: (enabled: boolean) => emit(enabled) };
}

afterEach(() => {
  // React Native's Jest setup already mocks AccessibilityInfo, so restoring is not enough: forget the calls too.
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

describe('useReduceMotion', () => {
  it('is null until the system answers', async () => {
    const answer = deferred();
    stubSystem(answer.promise);
    const { result } = await renderHook(() => useReduceMotion());
    expect(result.current).toBeNull();
    await act(async () => answer.resolve(false));
    expect(result.current).toBe(false);
  });

  it('follows the answer of the system: true, and false', async () => {
    stubSystem(Promise.resolve(true));
    const on = await renderHook(() => useReduceMotion());
    await waitFor(() => expect(on.result.current).toBe(true));

    stubSystem(Promise.resolve(false));
    const off = await renderHook(() => useReduceMotion());
    await waitFor(() => expect(off.result.current).toBe(false));
  });

  it('follows a reduceMotionChanged event: false, then true, then false', async () => {
    const system = stubSystem(Promise.resolve(false));
    const { result } = await renderHook(() => useReduceMotion());
    await waitFor(() => expect(result.current).toBe(false));
    await act(async () => system.change(true));
    expect(result.current).toBe(true);
    await act(async () => system.change(false));
    expect(result.current).toBe(false);
  });

  it('is true when the system cannot answer (the call rejects)', async () => {
    stubSystem(Promise.reject(new Error('no native module')));
    const { result } = await renderHook(() => useReduceMotion());
    await waitFor(() => expect(result.current).toBe(true));
  });

  it('still follows a change event after the system failed to answer', async () => {
    const system = stubSystem(Promise.reject(new Error('no native module')));
    const { result } = await renderHook(() => useReduceMotion());
    await waitFor(() => expect(result.current).toBe(true));
    await act(async () => system.change(false));
    expect(result.current).toBe(false);
  });

  it('keeps a change event that arrived while the first question was pending, even if the answer differs', async () => {
    const answer = deferred();
    const system = stubSystem(answer.promise);
    const { result } = await renderHook(() => useReduceMotion());
    await act(async () => system.change(true));
    expect(result.current).toBe(true);
    await act(async () => answer.resolve(false));
    expect(result.current).toBe(true);
  });

  it('keeps a change event that arrived while the first question was pending, even if the question then fails', async () => {
    const answer = deferred();
    const system = stubSystem(answer.promise);
    const { result } = await renderHook(() => useReduceMotion());
    await act(async () => system.change(false));
    expect(result.current).toBe(false);
    await act(async () => answer.reject(new Error('no native module')));
    expect(result.current).toBe(false);
  });

  it('removes its listener when it unmounts', async () => {
    const system = stubSystem(Promise.resolve(false));
    const { unmount } = await renderHook(() => useReduceMotion());
    expect(system.remove).not.toHaveBeenCalled();
    await unmount();
    expect(system.remove).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['an answer', (answer: Deferred) => answer.resolve(true)],
    ['a failure', (answer: Deferred) => answer.reject(new Error('no native module'))],
  ])('ignores %s that arrives after it unmounted', async (_name, settle) => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const answer = deferred();
    stubSystem(answer.promise);
    const { result, unmount } = await renderHook(() => useReduceMotion());
    await unmount();
    await act(async () => settle(answer));
    expect(result.current).toBeNull();
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('asks and subscribes once per mount, not on every render', async () => {
    const system = stubSystem(Promise.resolve(false));
    const { rerender } = await renderHook(() => useReduceMotion());
    await rerender({});
    await rerender({});
    await rerender({});
    expect(system.isEnabled).toHaveBeenCalledTimes(1);
    expect(system.addListener).toHaveBeenCalledTimes(1);
    expect(system.addListener).toHaveBeenCalledWith('reduceMotionChanged', expect.any(Function));
  });
});

describe('ReduceMotionProvider & AppProviders caching (Step 3c)', () => {
  it('delivers the resolved boolean synchronously on mount to screens mounted after startup without re-querying OS', async () => {
    const system = stubSystem(Promise.resolve(false));
    const observedOnFirstRender: (boolean | null)[] = [];

    function LateScreen() {
      const value = useReduceMotion();
      if (observedOnFirstRender.length === 0) observedOnFirstRender.push(value);
      return null;
    }

    const view = await render(<ReduceMotionProvider>{null}</ReduceMotionProvider>);
    await act(async () => {});
    expect(system.isEnabled).toHaveBeenCalledTimes(1);

    await view.rerender(
      <ReduceMotionProvider>
        <LateScreen />
      </ReduceMotionProvider>,
    );
    expect(observedOnFirstRender).toEqual([false]);
    expect(system.isEnabled).toHaveBeenCalledTimes(1);
    expect(system.addListener).toHaveBeenCalledTimes(1);
  });

  it('returns null while OS answer is pending and updates live on reduceMotionChanged', async () => {
    const answer = deferred();
    const system = stubSystem(answer.promise);
    const seen: (boolean | null)[] = [];

    function Consumer() {
      seen.push(useReduceMotion());
      return null;
    }

    await render(
      <ReduceMotionProvider>
        <Consumer />
      </ReduceMotionProvider>,
    );
    expect(seen.at(-1)).toBeNull();

    await act(async () => answer.resolve(false));
    expect(seen.at(-1)).toBe(false);

    await act(async () => system.change(true));
    expect(seen.at(-1)).toBe(true);
  });

  it('AppProviders primes reduce motion at startup so late-mounted screens never see a null race', async () => {
    const system = stubSystem(Promise.resolve(true));
    const firstRenderValues: (boolean | null)[] = [];

    function LateScreen() {
      const value = useReduceMotion();
      if (firstRenderValues.length === 0) firstRenderValues.push(value);
      return null;
    }

    const view = await render(<AppProviders>{null}</AppProviders>);
    await act(async () => {});

    await view.rerender(
      <AppProviders>
        <LateScreen />
      </AppProviders>,
    );
    expect(firstRenderValues).toEqual([true]);
    expect(system.isEnabled).toHaveBeenCalledTimes(1);
  });
});
