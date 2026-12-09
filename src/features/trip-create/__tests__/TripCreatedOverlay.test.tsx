import * as Haptics from 'expo-haptics';
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet, processColor } from 'react-native';

import { TripCreatedOverlay } from '@/features/trip-create/TripCreatedOverlay';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import i18n from '@/i18n';
import { lightTheme } from '@/theme/theme';
import { semantic, tokens } from '@/theme/tokens';

type Config = { duration?: number; easing?: unknown };
// The Reanimated mock jumps animations to their target; this records each timing (and the delay wrapping it) instead.
// With mockAtStart every progress value stays at 0, so the styles show where each animation starts.
const mockTimings: { to: unknown; config?: Config; delay?: number }[] = [];
let mockAtStart = false;
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (to: unknown, config?: Config) => {
    mockTimings.push({ to, config });
    return mockAtStart ? 0 : to;
  },
  withDelay: (delay: number, animation: unknown) => {
    mockTimings[mockTimings.length - 1]!.delay = delay; // the wrapped withTiming is evaluated just before
    return animation;
  },
}));
jest.mock('@/hooks/useReduceMotion');
const mockReduceMotion = jest.mocked(useReduceMotion);
const hold = tokens.motion.tripCreatedHold;
const { duration } = tokens.motion;
const { motion } = tokens;
const flat = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;
const checkAt = duration.slow + duration.standard; // M12/P30: ring draws, disk fills, then the check draws

beforeEach(async () => {
  jest.useFakeTimers();
  mockTimings.length = 0;
  mockAtStart = false;
  mockReduceMotion.mockReturnValue(false);
  await i18n.changeLanguage('pl');
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function pass(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

describe('TripCreatedOverlay (ui-polish-motion M10, P17/P18)', () => {
  it('covers the screen on the background, blocks touches and says "Podróż utworzona"', async () => {
    await render(<TripCreatedOverlay onDone={() => {}} />);
    expect(screen.getByText('Podróż utworzona')).toBeTruthy();
    const overlay = screen.getByTestId('trip-created-overlay');
    expect(overlay).toHaveStyle({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: lightTheme.background });
    expect(overlay.props.pointerEvents).not.toBe('none');
    expect(overlay.props.pointerEvents).not.toBe('box-none');
  });

  it('sits in a Modal over the header that hardware back cannot close, so the timer always runs', async () => {
    const onDone = jest.fn();
    await render(<TripCreatedOverlay onDone={onDone} />);
    const modal = screen.getByTestId('trip-created-modal');
    expect(modal.props).toMatchObject({ visible: true, transparent: true, animationType: 'none', statusBarTranslucent: true });
    await act(async () => modal.props.onRequestClose());
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.getByText('Podróż utworzona')).toBeTruthy();
  });

  it('reads in English', async () => {
    await i18n.changeLanguage('en');
    await render(<TripCreatedOverlay onDone={() => {}} />);
    expect(screen.getByText('Trip created')).toBeTruthy();
  });

  it('announces the success once', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear(); // the RN mock keeps calls from earlier tests
    const view = await render(<TripCreatedOverlay onDone={() => {}} />);
    await view.rerender(<TripCreatedOverlay onDone={() => {}} />);
    await pass(hold);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Podróż utworzona');
  });

  it('gives one success haptic per mount, whatever re-renders happen (M11)', async () => {
    const notify = jest.mocked(Haptics.notificationAsync);
    notify.mockClear();
    const view = await render(<TripCreatedOverlay onDone={() => {}} />);
    await view.rerender(<TripCreatedOverlay onDone={() => {}} />);
    await pass(hold);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
  });

  it('calls onDone once after the hold time, not before', async () => {
    const onDone = jest.fn();
    await render(<TripCreatedOverlay onDone={onDone} />);
    await pass(hold - 1);
    expect(onDone).not.toHaveBeenCalled();
    await pass(1);
    expect(onDone).toHaveBeenCalledTimes(1);
    await pass(hold);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('never calls onDone after unmounting', async () => {
    const onDone = jest.fn();
    const view = await render(<TripCreatedOverlay onDone={onDone} />);
    await view.unmount();
    await pass(hold * 2);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('holds for 2.4 s (M12/P28)', () => {
    expect(hold).toBe(2400);
  });

  it('draws a success-coloured ring and fills a success-coloured disk, with no dots (M12/P27/P29)', async () => {
    await render(<TripCreatedOverlay onDone={() => {}} />);
    expect(screen.queryAllByTestId('trip-created-dot')).toHaveLength(0);
    // RNSVG host nodes drop testID and store colours processed
    const [ring] = screen.container.queryAll((node) => node.type === 'RNSVGCircle');
    expect(ring?.props.stroke).toEqual({ type: 0, payload: processColor(semantic.success.light) });
    expect(screen.getByTestId('trip-created-disk')).toHaveStyle({ backgroundColor: semantic.success.light });
  });

  it('runs the choreography from tokens: fade, ring, disk, check, text (M12/P27)', async () => {
    await render(<TripCreatedOverlay onDone={() => {}} />);
    const easing = mockTimings[0]?.config?.easing;
    expect(easing).toBeDefined();
    expect(mockTimings).toEqual([
      { to: 1, config: { duration: duration.fast, easing } }, // overlay fade, t0
      { to: 1, config: { duration: duration.slow, easing } }, // ring draw, t0
      { to: 1, config: { duration: duration.standard, easing }, delay: duration.slow }, // disk fill
      { to: 1, config: { duration: duration.standard, easing }, delay: duration.slow + duration.standard }, // check
      { to: 1, config: { duration: duration.standard, easing }, delay: duration.slow + 2 * duration.standard }, // text
    ]);
  });

  it('starts hidden: disk at opacity 0 and enterScale, text at opacity 0 lifted by addRowOffset', async () => {
    mockAtStart = true;
    await render(<TripCreatedOverlay onDone={() => {}} />);
    expect(flat(screen.getByTestId('trip-created-overlay'))).toMatchObject({ opacity: 0 });
    expect(flat(screen.getByTestId('trip-created-disk'))).toMatchObject({ opacity: 0, transform: [{ scale: motion.enterScale }] });
    expect(flat(screen.getByText('Podróż utworzona'))).toMatchObject({ opacity: 0, transform: [{ translateY: -motion.addRowOffset }] });
  });

  it.each([true, null])('with reduce motion (%s) only fades within reducedMaxDuration and shows the final state at once', async (reduced) => {
    mockReduceMotion.mockReturnValue(reduced);
    mockAtStart = true; // anything still animating would show its start value
    await render(<TripCreatedOverlay onDone={() => {}} />);
    expect(mockTimings).toHaveLength(1);
    expect(mockTimings[0]?.delay).toBeUndefined();
    expect(mockTimings[0]?.config?.duration).toBeLessThanOrEqual(motion.reducedMaxDuration);
    expect(flat(screen.getByTestId('trip-created-disk'))).toMatchObject({ opacity: 1, transform: [{ scale: 1 }] });
    expect(flat(screen.getByText('Podróż utworzona'))).toMatchObject({ opacity: 1, transform: [{ translateY: 0 }] });
  });

  it('decides once at mount: reduce motion answering false later does not start the sequence', async () => {
    mockReduceMotion.mockReturnValue(null);
    const view = await render(<TripCreatedOverlay onDone={() => {}} />);
    mockReduceMotion.mockReturnValue(false);
    await view.rerender(<TripCreatedOverlay onDone={() => {}} />);
    expect(mockTimings.length).toBeGreaterThan(0);
    for (const { config, delay } of mockTimings) {
      expect(delay).toBeUndefined();
      expect(config?.duration).toBeLessThanOrEqual(motion.reducedMaxDuration);
    }
  });

  it('fires the haptic when the check starts drawing, not at mount (M12/P30)', async () => {
    const notify = jest.mocked(Haptics.notificationAsync);
    notify.mockClear();
    await render(<TripCreatedOverlay onDone={() => {}} />);
    await pass(checkAt - 1);
    expect(notify).not.toHaveBeenCalled();
    await pass(1);
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('never fires the haptic after unmounting before the check', async () => {
    const notify = jest.mocked(Haptics.notificationAsync);
    notify.mockClear();
    const view = await render(<TripCreatedOverlay onDone={() => {}} />);
    await view.unmount();
    await pass(hold);
    expect(notify).not.toHaveBeenCalled();
  });

  it.each([true, null])('with reduce motion (%s) shows no dots, buzzes at mount, keeps the same hold time', async (reduced) => {
    mockReduceMotion.mockReturnValue(reduced);
    const notify = jest.mocked(Haptics.notificationAsync);
    notify.mockClear();
    const onDone = jest.fn();
    await render(<TripCreatedOverlay onDone={onDone} />);
    expect(screen.queryAllByTestId('trip-created-dot')).toHaveLength(0);
    expect(notify).toHaveBeenCalledTimes(1);
    await pass(hold - 1);
    expect(onDone).not.toHaveBeenCalled();
    await pass(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
