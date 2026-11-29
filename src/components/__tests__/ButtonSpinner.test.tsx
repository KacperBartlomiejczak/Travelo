import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { ButtonSpinner } from '@/components/ButtonSpinner';
import { tokens } from '@/theme/tokens';

// The Reanimated test mock turns animations into plain numbers; this wrapper records whether a loop was started.
const mockWithRepeat = jest.fn((animation: number, _times?: number) => animation);
const mockWithTiming = jest.fn((toValue: number, _config?: { duration?: number }) => toValue);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (toValue: number, config?: { duration?: number }) => mockWithTiming(toValue, config),
  withRepeat: (animation: number, times?: number) => mockWithRepeat(animation, times),
}));

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

// DESIGN §8.1 loading spinner and §7.3 reduced motion (no looping motion).
describe('ButtonSpinner', () => {
  it('draws a 16dp LoaderCircle in the given color', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await render(<ButtonSpinner testID="spin" color="#123456" />);
    const icon = screen.getByTestId('spin-icon', { includeHiddenElements: true });
    expect(icon.props.width).toBe(tokens.components.button.spinnerSize);
    expect(icon.props.stroke).toBe('#123456');
  });

  it('turns in an endless loop when motion is allowed', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await render(<ButtonSpinner testID="spin" color="#123456" />);
    await act(async () => {});
    expect(mockWithRepeat).toHaveBeenCalledWith(expect.anything(), -1);
  });

  it('one turn takes motion.spinnerRotation, or the duration prop', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const { unmount } = await render(<ButtonSpinner testID="spin" color="#123456" />);
    await act(async () => {});
    expect(mockWithTiming).toHaveBeenLastCalledWith(1, expect.objectContaining({ duration: tokens.motion.spinnerRotation }));
    await unmount();
    await render(<ButtonSpinner testID="spin" color="#123456" duration={tokens.motion.duration.aiPulse} />);
    await act(async () => {});
    expect(mockWithTiming).toHaveBeenLastCalledWith(1, expect.objectContaining({ duration: tokens.motion.duration.aiPulse }));
  });

  it('stands still when the system asks to reduce motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(<ButtonSpinner testID="spin" color="#123456" />);
    await act(async () => {});
    expect(mockWithRepeat).not.toHaveBeenCalled();
  });
});
