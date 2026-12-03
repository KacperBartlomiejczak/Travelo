import * as Haptics from 'expo-haptics';
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { TripCreatedOverlay } from '@/features/trip-create/TripCreatedOverlay';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import i18n from '@/i18n';
import { lightTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

jest.mock('@/hooks/useReduceMotion');
const mockReduceMotion = jest.mocked(useReduceMotion);
const hold = tokens.motion.tripCreatedHold;

beforeEach(async () => {
  jest.useFakeTimers();
  mockReduceMotion.mockReturnValue(false);
  await i18n.changeLanguage('pl');
});

afterEach(() => {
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

  it('shows the spreading dots with motion allowed', async () => {
    await render(<TripCreatedOverlay onDone={() => {}} />);
    expect(screen.getAllByTestId('trip-created-dot').length).toBeGreaterThan(0);
  });

  it.each([true, null])('with reduce motion (%s) shows no dots, keeps the same hold time', async (reduced) => {
    mockReduceMotion.mockReturnValue(reduced);
    const onDone = jest.fn();
    await render(<TripCreatedOverlay onDone={onDone} />);
    expect(screen.queryAllByTestId('trip-created-dot')).toHaveLength(0);
    await pass(hold - 1);
    expect(onDone).not.toHaveBeenCalled();
    await pass(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
