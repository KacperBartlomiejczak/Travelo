import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { Easing } from 'react-native-reanimated';

import { PlanGenerating } from '@/features/plan/PlanGenerating';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import i18n from '@/i18n';
import { tokens } from '@/theme/tokens';

// The Reanimated test mock turns every animation into a plain number; this wrapper records how the sweep was built.
const mockWithTiming = jest.fn((toValue: number, _config?: { duration?: number; easing?: unknown }) => toValue);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (toValue: number, config?: { duration?: number; easing?: unknown }) => mockWithTiming(toValue, config),
  Easing: {
    ...jest.requireActual('react-native-reanimated/mock').Easing,
    bezier: (...points: number[]) => ({ bezierV: points }),
  },
  FadeIn: {
    duration: (ms: number) => ({ durationV: ms, easing: (fn: unknown) => ({ durationV: ms, easingV: fn }) }),
  },
}));
jest.mock('@/hooks/useReduceMotion');
const mockReduceMotion = jest.mocked(useReduceMotion);

beforeEach(async () => {
  jest.useFakeTimers();
  await i18n.changeLanguage('pl');
  mockReduceMotion.mockReturnValue(false);
  mockWithTiming.mockClear();
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('PlanGenerating', () => {
  it('starts on the first message', async () => {
    await render(<PlanGenerating />);
    expect(screen.getByText('Szukam miejsc…')).toBeOnTheScreen();
  });

  it('advances through the sequence and stays on the last message', async () => {
    await render(<PlanGenerating />);
    await act(() => jest.advanceTimersByTime(4000));
    expect(screen.getByText('Układam dni…')).toBeOnTheScreen();
    await act(() => jest.advanceTimersByTime(4000));
    expect(screen.getByText('Już prawie gotowe…')).toBeOnTheScreen();
    await act(() => jest.advanceTimersByTime(60000));
    expect(screen.getByText('Już prawie gotowe…')).toBeOnTheScreen();
  });

  it('is a busy progressbar labelled with the current message', async () => {
    await render(<PlanGenerating />);
    const bar = screen.getByRole('progressbar', { name: 'Szukam miejsc…' });
    expect(bar).toHaveProp('accessibilityState', expect.objectContaining({ busy: true }));
    await act(() => jest.advanceTimersByTime(4000));
    expect(screen.getByRole('progressbar', { name: 'Układam dni…' })).toBeOnTheScreen();
  });

  it('slides a segment normally and shows a static full track with reduced motion', async () => {
    const view = await render(<PlanGenerating />);
    expect(screen.getByTestId('plan-generating-segment')).toBeOnTheScreen();
    expect(screen.queryByTestId('plan-generating-static')).toBeNull();
    mockReduceMotion.mockReturnValue(true);
    await view.rerender(<PlanGenerating />);
    expect(screen.queryByTestId('plan-generating-segment')).toBeNull();
    expect(screen.getByTestId('plan-generating-static')).toBeOnTheScreen();
    await act(() => jest.advanceTimersByTime(4000));
    expect(screen.getByText('Układam dni…')).toBeOnTheScreen();
  });

  it('uses AI visual contract (AICardFrame, AI signature gradient bar, Sparkles strokeWidth + aria-hidden) and treats null reduceMotion as reduced', async () => {
    const view = await render(<PlanGenerating />);
    expect(screen.getByTestId('ai-card-border')).toBeTruthy();
    expect(screen.getByTestId('plan-generating-bar-gradient')).toBeTruthy();
    const icon = screen.getByTestId('plan-generating-icon', { includeHiddenElements: true });
    expect(icon.props.strokeWidth).toBe(tokens.iconography.strokeWidth);
    expect(icon.props['aria-hidden']).toBe(true);

    mockReduceMotion.mockReturnValue(null);
    await view.rerender(<PlanGenerating />);
    expect(screen.queryByTestId('plan-generating-segment')).toBeNull();
    expect(screen.getByTestId('plan-generating-static')).toBeOnTheScreen();
  });

  it('sweeps the segment across the measured track in one skeleton shimmer, linearly; no sweep under reduced motion', async () => {
    const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 8 } } };
    const view = await render(<PlanGenerating />);
    await fireEvent(screen.getByRole('progressbar'), 'layout', layout);
    expect(mockWithTiming).toHaveBeenCalledWith(300, { duration: tokens.motion.skeletonShimmer, easing: Easing.linear });

    mockWithTiming.mockClear();
    mockReduceMotion.mockReturnValue(true);
    await view.rerender(<PlanGenerating />);
    await fireEvent(screen.getByRole('progressbar'), 'layout', { nativeEvent: { layout: { ...layout.nativeEvent.layout, width: 320 } } });
    expect(mockWithTiming).not.toHaveBeenCalled();
  });

  it('clears its timer on unmount', async () => {
    const set = jest.spyOn(global, 'setTimeout');
    const clear = jest.spyOn(global, 'clearTimeout');
    const view = await render(<PlanGenerating />);
    const id = set.mock.results.find((_, i) => set.mock.calls[i][1] === 4000)?.value;
    expect(id).toBeDefined();
    await view.unmount();
    expect(clear).toHaveBeenCalledWith(id);
  });

  it('crossfades the message over 220 ms, instantly under reduced motion', async () => {
    const view = await render(<PlanGenerating />);
    const { standard } = tokens.motion.duration;
    const { entering } = screen.getByTestId('plan-generating-message').props;
    expect(entering.durationV).toBe(standard);
    expect(entering.easingV).toEqual({ bezierV: [...tokens.motion.easing.easeOutStrong] });
    mockReduceMotion.mockReturnValue(true);
    await view.rerender(<PlanGenerating />);
    expect(screen.getByTestId('plan-generating-message').props.entering).toBeUndefined();
  });

  it('has its own headline', async () => {
    await render(<PlanGenerating />);
    expect(screen.getByText('Układam plan podróży…')).toBeOnTheScreen();
    await i18n.changeLanguage('en');
    await render(<PlanGenerating />);
    expect(screen.getByText('Building your trip plan…')).toBeOnTheScreen();
  });

  it('is centered on the screen: container, title row and message', async () => {
    await render(<PlanGenerating testID="gen" />);
    expect(StyleSheet.flatten(screen.getByTestId('gen').props.style)).toMatchObject({
      flex: 1,
      justifyContent: 'center',
    });
    const titleRow = screen.getByText('Układam plan podróży…').parent;
    expect(StyleSheet.flatten(titleRow?.props.style)).toMatchObject({ justifyContent: 'center' });
    expect(StyleSheet.flatten(screen.getByTestId('plan-generating-message').props.style)).toMatchObject({
      textAlign: 'center',
    });
  });

  it('speaks English', async () => {
    await i18n.changeLanguage('en');
    await render(<PlanGenerating />);
    expect(screen.getByText('Finding places…')).toBeOnTheScreen();
  });
});
