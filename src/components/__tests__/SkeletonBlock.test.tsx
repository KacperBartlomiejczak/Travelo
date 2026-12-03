import { act, isHiddenFromAccessibility, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { Easing } from 'react-native-reanimated';

import { SkeletonBlock } from '@/components/SkeletonBlock';
import { colors, tokens } from '@/theme/tokens';

const shimmer = tokens.motion.skeletonShimmer;
const skeletonRadius = tokens.components.skeleton.radius;

let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));

// The Reanimated test mock turns every animation into a plain number; these wrappers record how the pulse was built.
const mockWithTiming = jest.fn((toValue: number, _config?: { duration?: number }) => toValue);
const mockWithSequence = jest.fn((...steps: number[]) => steps[steps.length - 1]);
const mockWithRepeat = jest.fn((animation: number, _times?: number) => animation);
const mockCancelAnimation = jest.fn();
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (toValue: number, config?: { duration?: number }) => mockWithTiming(toValue, config),
  withSequence: (...steps: number[]) => mockWithSequence(...steps),
  withRepeat: (animation: number, times?: number) => mockWithRepeat(animation, times),
  cancelAnimation: (value: unknown) => mockCancelAnimation(value),
}));

const style = (element: ReturnType<typeof screen.getByTestId>) => StyleSheet.flatten(element.props.style);

beforeEach(() => {
  mockScheme = 'light';
  jest.clearAllMocks();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});

describe('SkeletonBlock (DESIGN §8.15)', () => {
  it('has the geometry it is given and is hidden from screen readers', async () => {
    await render(<SkeletonBlock testID="block" width={48} height={30} />);
    const block = screen.getByTestId('block', { includeHiddenElements: true });
    expect(style(block)).toMatchObject({ width: 48, height: 30 });
    expect(isHiddenFromAccessibility(block)).toBe(true);
  });

  it('rounds its corners with components.skeleton.radius unless a radius is given', async () => {
    const { unmount } = await render(<SkeletonBlock testID="block" width={48} height={30} />);
    expect(style(screen.getByTestId('block', { includeHiddenElements: true })).borderRadius).toBe(skeletonRadius);
    await unmount();
    await render(<SkeletonBlock testID="block" width={48} height={30} radius={0} />);
    expect(style(screen.getByTestId('block', { includeHiddenElements: true })).borderRadius).toBe(0);
  });

  it('is surfaceSecondary with a surfaceTertiary highlight in light and in dark mode', async () => {
    const { unmount } = await render(<SkeletonBlock testID="block" width={48} height={30} />);
    expect(style(screen.getByTestId('block', { includeHiddenElements: true })).backgroundColor).toBe(colors.light.surfaceSecondary);
    expect(style(screen.getByTestId('block-highlight', { includeHiddenElements: true })).backgroundColor).toBe(colors.light.surfaceTertiary);
    await unmount();
    mockScheme = 'dark';
    await render(<SkeletonBlock testID="block" width={48} height={30} />);
    expect(style(screen.getByTestId('block', { includeHiddenElements: true })).backgroundColor).toBe(colors.dark.surfaceSecondary);
    expect(style(screen.getByTestId('block-highlight', { includeHiddenElements: true })).backgroundColor).toBe(colors.dark.surfaceTertiary);
  });

  it('uses the colour it is given instead of the default (app-loading-skeleton D5)', async () => {
    mockScheme = 'dark';
    const { unmount } = await render(<SkeletonBlock testID="block" width={48} height={30} color={colors.dark.surfaceElevated} />);
    expect(style(screen.getByTestId('block', { includeHiddenElements: true })).backgroundColor).toBe(colors.dark.surfaceElevated);
    await unmount();
    mockScheme = 'light';
    await render(<SkeletonBlock testID="block" width={48} height={30} color={colors.light.primarySoft} />);
    expect(style(screen.getByTestId('block', { includeHiddenElements: true })).backgroundColor).toBe(colors.light.primarySoft);
  });

  it.each(['light', 'dark'] as const)('reduced motion off (%s): shimmers the highlight 0 -> 1 -> 0, forever, one pass = motion.skeletonShimmer (1400 ms) with easeInOut token', async (scheme) => {
    mockScheme = scheme;
    const bezier = jest.spyOn(Easing, 'bezier');
    await render(<SkeletonBlock testID="block" width={48} height={30} />);
    await act(async () => {});
    expect(mockWithRepeat).toHaveBeenCalled();

    const legs = mockWithTiming.mock.calls.map(([toValue, config]) => ({ toValue, duration: config?.duration }));
    expect(legs.map((leg) => leg.toValue)).toEqual([1, 0]);
    expect(legs.reduce((sum, leg) => sum + (leg.duration ?? 0), 0)).toBe(shimmer);
    expect(bezier).toHaveBeenCalledWith(...tokens.motion.easing.easeInOut);
    expect(mockWithSequence).toHaveBeenCalledTimes(1);
    expect(mockWithRepeat).toHaveBeenCalledWith(expect.anything(), -1);
  });

  it('cancels the shimmer when it unmounts, and not before', async () => {
    const { unmount } = await render(<SkeletonBlock testID="block" width={48} height={30} />);
    await act(async () => {});
    expect(mockWithRepeat).toHaveBeenCalled();
    expect(mockCancelAnimation).not.toHaveBeenCalled();
    await unmount();
    expect(mockCancelAnimation).toHaveBeenCalledTimes(1);
  });

  it('never scales: only the highlight opacity is animated', async () => {
    await render(<SkeletonBlock testID="block" width={48} height={30} />);
    await act(async () => {});
    expect(mockWithRepeat).toHaveBeenCalled();
    expect(style(screen.getByTestId('block', { includeHiddenElements: true })).transform).toBeUndefined();
  });

  it('reduced motion on (D22): no animation, a static two-tone with the highlight at the reduced token', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(<SkeletonBlock testID="block" width={48} height={30} />);
    await act(async () => {});
    expect(mockWithTiming).not.toHaveBeenCalled();
    expect(mockWithRepeat).not.toHaveBeenCalled();
    expect(style(screen.getByTestId('block-highlight', { includeHiddenElements: true })).opacity).toBe(
      tokens.components.skeleton.reducedHighlightOpacity,
    );
  });

  it('waits for the system to answer before moving: no animation while reduced motion is unknown', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(() => {}));
    await render(<SkeletonBlock testID="block" width={48} height={30} />);
    expect(mockWithTiming).not.toHaveBeenCalled();
    expect(style(screen.getByTestId('block-highlight', { includeHiddenElements: true })).opacity).toBe(0);
  });
});
