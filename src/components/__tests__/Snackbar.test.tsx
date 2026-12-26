import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet } from 'react-native';
import { Easing } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Snackbar } from '@/components/Snackbar';
import { darkTheme, lightTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

const { snackbar } = tokens.components;
const { duration, easing } = tokens.motion;

let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
}));

// Records every timing config while keeping the real (UI-thread in the app, JS timers in Jest) animation.
const mockWithTiming = jest.fn();
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return {
    ...actual,
    __esModule: true,
    default: actual.default,
    withTiming: (...args: unknown[]) => {
      mockWithTiming(...args);
      return actual.withTiming(...args);
    },
  };
});

const HEIGHT = 60;
// Reanimated's Jest build keeps the live animated values in `jestAnimatedStyle`, next to the static `style`.
const containerStyle = () => {
  const { style, jestAnimatedStyle } = screen.getByTestId('snackbar-container').props;
  return { ...StyleSheet.flatten(style), ...jestAnimatedStyle?.value } as { opacity?: number; transform?: { translateY?: number }[] };
};
const translateY = () => containerStyle().transform?.find((entry) => 'translateY' in entry)?.translateY ?? 0;
const layout = async () => fireEvent(screen.getByTestId('snackbar-container'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 350, height: HEIGHT } } });
// One display frame: Reanimated applies even a plain (non-animated) shared value assignment on the next frame.
const FRAME = 16;
const advance = async (ms: number) => {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
};

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

function ui(message: string | null, onHide: () => void = () => {}) {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <Snackbar message={message} onHide={onHide} />
    </SafeAreaProvider>
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  mockWidth = 390;
  mockWithTiming.mockClear();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('Snackbar (DESIGN §8.13)', () => {
  it('shows the message on the inverse surface in light mode, 16 × 12 padding, 12dp corners', async () => {
    await render(ui('Podróż usunięta.'));
    expect(screen.getByText('Podróż usunięta.')).toHaveStyle({ ...tokens.typography.scale.bodyMedium, color: tokens.neutral[0] });
    expect(screen.getByTestId('snackbar')).toHaveStyle({
      backgroundColor: lightTheme.snackbarBackground,
      borderRadius: snackbar.radius,
      paddingHorizontal: snackbar.horizontalPadding,
    });
    expect(snackbar.radius).toBe(12);
  });

  it('uses the inverse colours in dark mode', async () => {
    await render(ui('Podróż usunięta.'), { wrapper: DarkThemeScope });
    expect(screen.getByText('Podróż usunięta.')).toHaveStyle({ color: tokens.neutral[0] });
    expect(screen.getByTestId('snackbar')).toHaveStyle({ backgroundColor: darkTheme.snackbarBackground });
  });

  it('is at least 48dp high and at most 560dp wide, 20dp from the sides and 16dp above the safe area at the bottom', async () => {
    await render(ui('Podróż usunięta.'));
    expect(screen.getByTestId('snackbar')).toHaveStyle({ minHeight: snackbar.minHeight, maxWidth: tokens.layout.maxContentWidth });
    expect([snackbar.minHeight, tokens.layout.maxContentWidth]).toEqual([48, 560]);
    expect(screen.getByTestId('snackbar-container')).toHaveStyle({
      position: 'absolute',
      bottom: metrics.insets.bottom + tokens.spacing[4],
      left: tokens.layout.screenGutter,
      right: tokens.layout.screenGutter,
    });
  });

  it.each([
    [tokens.layout.compactBreakpoint - 1, tokens.layout.compactGutter],
    [tokens.layout.compactBreakpoint, tokens.layout.screenGutter],
  ])('uses responsive horizontal gutter (%s dp -> %s dp) (DESIGN §4.2)', async (width, gutter) => {
    mockWidth = width;
    await render(ui('Podróż usunięta.'));
    expect(screen.getByTestId('snackbar-container')).toHaveStyle({ left: gutter, right: gutter });
  });

  it('sits above what is pinned at the bottom when given a bottomOffset (§10.16, trip-edit-menu D21)', async () => {
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <Snackbar message="Podróż usunięta." onHide={() => {}} bottomOffset={64} />
      </SafeAreaProvider>,
    );
    expect(screen.getByTestId('snackbar-container')).toHaveStyle({ bottom: metrics.insets.bottom + tokens.spacing[4] + 64 });
  });

  it('with no message mounts without starting an animation (already at rest)', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await render(ui(null));
    await advance(FRAME);
    expect(mockWithTiming).not.toHaveBeenCalled();
  });

  it('renders nothing without a message', async () => {
    await render(ui(null));
    expect(screen.queryByTestId('snackbar')).toBeNull();
  });

  it('is an alert and announces the message', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    announce.mockClear(); // RN's Jest setup already mocks it, so calls from earlier tests would still be counted.
    await render(ui('Podróż usunięta.'));
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Podróż usunięta.');
    // TalkBack would read a live region and the announcement twice.
    expect(screen.getByTestId('snackbar').props.accessibilityLiveRegion).toBeUndefined();
  });

  it('calls onHide after 3000 ms, and not before', async () => {
    const onHide = jest.fn();
    await render(ui('Podróż usunięta.', onHide));
    await act(async () => {
      jest.advanceTimersByTime(2999);
    });
    expect(onHide).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(onHide).toHaveBeenCalledTimes(1);
  });

  describe('with an owner that clears the message in onHide', () => {
    // The owner holds `message` in state, like the home screen does.
    function Owner() {
      const [message, setMessage] = useState<string | null>(null);
      return (
        <SafeAreaProvider initialMetrics={metrics}>
          <Pressable accessibilityRole="button" accessibilityLabel="show" onPress={() => setMessage('Podróż usunięta.')} />
          <Pressable accessibilityRole="button" accessibilityLabel="show other" onPress={() => setMessage('Inna wiadomość.')} />
          <Snackbar message={message} onHide={() => setMessage(null)} />
        </SafeAreaProvider>
      );
    }

    async function show(name: 'show' | 'show other') {
      await fireEvent.press(screen.getByRole('button', { name }));
    }

    async function pass(ms: number) {
      await act(async () => {
        jest.advanceTimersByTime(ms);
      });
    }

    it('is gone after 3000 ms and the fade-out', async () => {
      await render(<Owner />);
      await show('show');
      expect(screen.getByText('Podróż usunięta.')).toBeTruthy();
      await pass(3000);
      expect(screen.getByText('Podróż usunięta.')).toBeTruthy(); // keeps its text while it fades out
      await pass(tokens.motion.duration.standard + 50);
      expect(screen.queryByText('Podróż usunięta.')).toBeNull();
    });

    it('is gone at once after 3000 ms when the system asks to reduce motion', async () => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValueOnce(true);
      await render(<Owner />);
      await show('show');
      await pass(3000);
      expect(screen.queryByText('Podróż usunięta.')).toBeNull();
    });

    it('shows the same text again after it was hidden: announced again, with a new timer', async () => {
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
      announce.mockClear();
      await render(<Owner />);
      await show('show');
      await pass(3000);
      await pass(tokens.motion.duration.standard + 50);
      expect(screen.queryByText('Podróż usunięta.')).toBeNull();
      await show('show');
      expect(screen.getByText('Podróż usunięta.')).toBeTruthy();
      expect(announce).toHaveBeenCalledTimes(2);
      await pass(3499);
      expect(screen.getByText('Podróż usunięta.')).toBeTruthy();
      await pass(1);
      await pass(tokens.motion.duration.standard + 50);
      expect(screen.queryByText('Podróż usunięta.')).toBeNull();
    });

    it('shows a different message after it was hidden', async () => {
      await render(<Owner />);
      await show('show');
      await pass(3000);
      await pass(tokens.motion.duration.standard + 50);
      await show('show other');
      expect(screen.getByText('Inna wiadomość.')).toBeTruthy();
    });
  });

  it('stays for the given duration instead of the default (copy toast, P15)', async () => {
    const onHide = jest.fn();
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <Snackbar message="Code copied" onHide={onHide} duration={snackbar.copyDuration} />
      </SafeAreaProvider>,
    );
    await advance(snackbar.copyDuration - 1);
    expect(onHide).not.toHaveBeenCalled();
    await advance(1);
    expect(onHide).toHaveBeenCalledTimes(1);
  });

  it('restarts the full duration when restartKey changes with the same message', async () => {
    const onHide = jest.fn();
    const at = (key: number) => (
      <SafeAreaProvider initialMetrics={metrics}>
        <Snackbar message="Code copied" onHide={onHide} duration={snackbar.copyDuration} restartKey={key} />
      </SafeAreaProvider>
    );
    const view = await render(at(0));
    await advance(2000);
    await view.rerender(at(1));
    await advance(2000);
    expect(onHide).not.toHaveBeenCalled();
    await advance(snackbar.copyDuration - 2000);
    expect(onHide).toHaveBeenCalledTimes(1);
  });

  it('does not announce when the owner already announced (announce={false})', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    announce.mockClear();
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <Snackbar message="Code copied" onHide={() => {}} announce={false} />
      </SafeAreaProvider>,
    );
    expect(screen.getByText('Code copied')).toBeTruthy();
    expect(announce).not.toHaveBeenCalled();
  });

  it('restarts the timer when a new message arrives', async () => {
    const onHide = jest.fn();
    const view = await render(ui('Pierwsza.', onHide));
    await act(async () => {
      jest.advanceTimersByTime(2500);
    });
    await view.rerender(ui('Druga.', onHide));
    expect(screen.getByText('Druga.')).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(2500);
    });
    expect(onHide).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    expect(onHide).toHaveBeenCalledTimes(1);
  });

  it('clears the timer when it unmounts', async () => {
    const onHide = jest.fn();
    const view = await render(ui('Podróż usunięta.', onHide));
    await view.unmount();
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(onHide).not.toHaveBeenCalled();
  });

  it('fades out once the message is gone, then removes itself', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const view = await render(ui('Podróż usunięta.'));
    await view.rerender(ui(null));
    expect(screen.getByText('Podróż usunięta.')).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(tokens.motion.duration.standard + 50);
    });
    expect(screen.queryByText('Podróż usunięta.')).toBeNull();
  });

  it('appears at full opacity at once when the system asks to reduce motion (DESIGN §7.3)', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValueOnce(true);
    await render(ui('Podróż usunięta.'));
    await advance(FRAME);
    expect(containerStyle().opacity).toBe(1);
  });

  it('when the system cannot say whether to reduce motion, it shows without animation', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockRejectedValue(new Error('no native module'));
    await render(ui('Podróż usunięta.'));
    await advance(FRAME);
    expect(containerStyle().opacity).toBe(1);
  });

  it('fades in over the standard duration with the strong ease-out when motion is allowed (§9.1 small transition, D14, M8)', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const bezier = jest.spyOn(Easing, 'bezier');
    await render(ui('Podróż usunięta.'));
    await layout();
    expect(mockWithTiming).toHaveBeenCalledWith(1, expect.objectContaining({ duration: duration.standard }), expect.any(Function));
    expect(bezier).toHaveBeenCalledWith(...easing.easeOutStrong);
    await advance(duration.standard + 50);
    expect(containerStyle().opacity).toBe(1);
  });

  it('slides up from below by its own height on enter (M8)', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    // Cold start: motion is unknown (= reduced, R3) until the answer, so the message arrives after it.
    const view = await render(ui(null));
    await act(async () => {});
    await view.rerender(ui('Podróż usunięta.'));
    await advance(FRAME); // the layout arrives a frame after mount, as on a device
    await layout();
    expect(translateY()).toBe(HEIGHT); // t = 0 of the enter: starts exactly one own height below its place
    await advance(duration.standard / 4);
    expect(translateY()).toBeGreaterThan(0);
    expect(translateY()).toBeLessThanOrEqual(HEIGHT);
    expect(containerStyle().opacity).toBeLessThan(1);
    await advance(duration.standard);
    expect(translateY()).toBe(0);
  });

  it('slides back down by its own height and fades on exit faster over fast duration (160 ms) (M8)', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const bezier = jest.spyOn(Easing, 'bezier');
    const view = await render(ui('Podróż usunięta.'));
    await layout();
    await advance(duration.standard + 50);
    mockWithTiming.mockClear();
    bezier.mockClear();
    await view.rerender(ui(null));
    expect(mockWithTiming).toHaveBeenCalledWith(0, expect.objectContaining({ duration: duration.fast }), expect.any(Function));
    expect(bezier).toHaveBeenCalledWith(...easing.easeOutStrong);
    await advance(duration.fast / 2);
    expect(translateY()).toBeGreaterThan(0);
    expect(translateY()).toBeLessThanOrEqual(HEIGHT);
    expect(containerStyle().opacity).toBeLessThan(1);
    // Last frame before removal: back exactly one own height down, fully faded.
    const ends: { translateY: number; opacity?: number }[] = [];
    for (let t = 0; t < duration.fast && screen.queryByTestId('snackbar-container'); t += FRAME) {
      ends.push({ translateY: translateY(), opacity: containerStyle().opacity });
      await advance(FRAME);
    }
    // The frame that reaches exactly 0 also removes it, so the last rendered frame is within a hair of the end.
    expect(ends.at(-1)?.translateY).toBeCloseTo(HEIGHT, 1);
    expect(ends.at(-1)?.opacity).toBeCloseTo(0, 3);
    expect(screen.queryByTestId('snackbar-container')).toBeNull();
  });

  it('stays invisible and does not start the enter until it knows its height (first-frame guard, M8b)', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    // Cold start: motion is unknown (= reduced, R3) until the answer, so the message arrives after it.
    const view = await render(ui(null));
    await act(async () => {});
    await view.rerender(ui('Podróż usunięta.'));
    await advance(duration.standard + 50);
    expect(containerStyle().opacity ?? 0).toBe(0);
    expect(mockWithTiming).not.toHaveBeenCalledWith(1, expect.anything(), expect.anything());
    await layout();
    expect(translateY()).toBe(HEIGHT);
  });

  it('does not slide while reduced motion is still unknown: shown at once (R3)', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(() => {}));
    await render(ui('Podróż usunięta.'));
    await layout();
    await advance(FRAME);
    expect(translateY()).toBe(0);
    expect(containerStyle().opacity).toBe(1);
  });

  it('stays shown without re-entering when unknown motion turns out to be allowed before layout (R3)', async () => {
    let answer: (value: boolean) => void = () => {};
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise<boolean>((resolve) => (answer = resolve)));
    await render(ui('Podróż usunięta.'));
    await act(async () => answer(false));
    await advance(FRAME);
    expect(containerStyle().opacity).toBe(1);
    expect(translateY()).toBe(0);
    await layout();
    await advance(FRAME);
    expect(containerStyle().opacity).toBe(1);
    expect(translateY()).toBe(0);
  });

  it('does not slide under reduced motion: shown at once, opacity only (DESIGN §7.3, M8)', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(ui('Podróż usunięta.'));
    await layout();
    await advance(FRAME);
    expect(translateY()).toBe(0);
    expect(containerStyle().opacity).toBe(1);
  });
});

// friends-edit step 6: an optional action (Undo) next to the message.
describe('Snackbar with an action', () => {
  const withAction = (onPress: () => void = () => {}) => (
    <SafeAreaProvider initialMetrics={metrics}>
      <Snackbar message="Odłączono ola_b." onHide={() => {}} action={{ label: 'Cofnij', onPress }} />
    </SafeAreaProvider>
  );

  it('shows the action label as a button that calls onPress', async () => {
    const onPress = jest.fn();
    await render(withAction(onPress));
    expect(screen.getByText('Odłączono ola_b.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Cofnij' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('makes the button a target of at least 48 dp, with its hit slop', async () => {
    await render(withAction());
    const button = screen.getByRole('button', { name: 'Cofnij' });
    const style = StyleSheet.flatten(button.props.style) as { minHeight?: number };
    const slop = (button.props.hitSlop ?? {}) as { top?: number; bottom?: number };
    expect((style.minHeight ?? 0) + (slop.top ?? 0) + (slop.bottom ?? 0)).toBeGreaterThanOrEqual(tokens.layout.touchTarget);
  });

  it('is not one accessible element, so a screen reader can reach the button', async () => {
    await render(withAction());
    expect(screen.getByTestId('snackbar').props.accessible).not.toBe(true);
    expect(screen.getByRole('button', { name: 'Cofnij' })).toBeTruthy();
  });

  it('without an action it is one accessible alert, as before', async () => {
    await render(ui('Podróż usunięta.'));
    expect(screen.getByTestId('snackbar').props.accessible).toBe(true);
    expect(screen.queryByRole('button')).toBeNull();
    // The layout is as it was before the action existed: centred text, no row.
    const style = StyleSheet.flatten(screen.getByTestId('snackbar').props.style) as { justifyContent?: string; flexDirection?: string };
    expect(style.justifyContent).toBe('center');
    expect(style.flexDirection).toBeUndefined();
  });

  it('has a longer stay for an undo, kept as a token', () => {
    expect(snackbar.undoDuration).toBe(6000);
    expect(snackbar.undoDuration).toBeGreaterThan(snackbar.duration);
  });
});
