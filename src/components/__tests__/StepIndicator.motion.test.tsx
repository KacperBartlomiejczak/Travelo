import { render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { Easing } from 'react-native-reanimated';

import { StepIndicator } from '@/components/StepIndicator';
import { tokens } from '@/theme/tokens';

// Records the timing configs (the Reanimated mock turns animations into plain numbers).
const mockWithTiming = jest.fn((toValue: number, _config?: { duration?: number; easing?: unknown }) => toValue);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (toValue: number, config?: { duration?: number; easing?: unknown }) => mockWithTiming(toValue, config),
}));

const settle = async () => {
  // Let useReduceMotion's promise resolve.
  await screen.findByRole('progressbar');
};

beforeEach(() => mockWithTiming.mockClear());
afterEach(() => jest.restoreAllMocks());

// ui-polish-motion M5 / P12: forward step fills the line and pops the new node; backward, first render and reduce motion are instant.
describe('StepIndicator motion', () => {
  it('fills the line (scaleX) and scales the new node over duration.standard with easeOutStrong on a forward step', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const bezier = jest.spyOn(Easing, 'bezier');
    const view = await render(<StepIndicator current={1} total={3} />);
    await settle();
    expect(mockWithTiming).not.toHaveBeenCalled();
    await view.rerender(<StepIndicator current={2} total={3} />);
    const cfg = expect.objectContaining({ duration: tokens.motion.duration.standard });
    expect(mockWithTiming).toHaveBeenCalledTimes(2);
    expect(mockWithTiming).toHaveBeenNthCalledWith(1, 1, cfg);
    expect(mockWithTiming).toHaveBeenNthCalledWith(2, 1, cfg);
    expect(bezier).toHaveBeenCalledWith(...tokens.motion.easing.easeOutStrong);
    expect(screen.getByTestId('step-indicator-fill', { includeHiddenElements: true })).toBeTruthy();
  });

  it('starts no animation on a backward step', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const view = await render(<StepIndicator current={3} total={3} />);
    await settle();
    await view.rerender(<StepIndicator current={2} total={3} />);
    expect(mockWithTiming).not.toHaveBeenCalled();
  });

  it('starts no animation under reduced motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const view = await render(<StepIndicator current={1} total={3} />);
    await settle();
    await view.rerender(<StepIndicator current={2} total={3} />);
    expect(mockWithTiming).not.toHaveBeenCalled();
  });
});
