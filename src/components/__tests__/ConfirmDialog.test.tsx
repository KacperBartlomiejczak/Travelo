import * as Haptics from 'expo-haptics';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, Animated as RNAnimated, StyleSheet } from 'react-native';
import { Easing } from 'react-native-reanimated';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import i18n from '@/i18n';
import { darkTheme, lightTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

const { dialog } = tokens.components;
const { duration, easing } = tokens.motion;

// Records every timing config while keeping the real Reanimated JS-timer animation in Jest.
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

const TITLE = 'Odrzucić wpisane dane?';
const MESSAGE = 'Podróż nie zostanie zapisana.';

type Overrides = { visible?: boolean; destructive?: boolean };

function ui({ visible = true, destructive }: Overrides = {}, onConfirm: () => void = () => {}, onCancel: () => void = () => {}) {
  return (
    <ConfirmDialog
      visible={visible}
      title={TITLE}
      message={MESSAGE}
      confirmLabel="Odrzuć"
      cancelLabel="Zostań"
      destructive={destructive}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}

async function renderDialog(overrides: Overrides = {}) {
  const onConfirm = jest.fn();
  const onCancel = jest.fn();
  await render(ui(overrides, onConfirm, onCancel));
  return { onConfirm, onCancel };
}

const confirmButton = () => screen.getByRole('button', { name: 'Odrzuć' });
const cancelButton = () => screen.getByRole('button', { name: 'Zostań' });
const style = (element: ReturnType<typeof screen.getByTestId>) => StyleSheet.flatten(element.props.style);
const animatedStyle = (testId: string) => {
  const { style: staticStyle, jestAnimatedStyle } = screen.getByTestId(testId).props;
  return { ...StyleSheet.flatten(staticStyle), ...jestAnimatedStyle?.value } as {
    opacity?: number;
    transform?: { scale?: number }[];
  };
};
const dialogScale = () => animatedStyle('confirm-dialog').transform?.find((entry) => 'scale' in entry)?.scale;

beforeEach(async () => {
  jest.useFakeTimers();
  mockWithTiming.mockClear();
  await i18n.changeLanguage('pl');
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('ConfirmDialog (DESIGN §8.14)', () => {
  describe('content', () => {
    it('renders nothing when not visible', async () => {
      await renderDialog({ visible: false });
      expect(screen.queryByText(TITLE)).toBeNull();
      expect(screen.queryByText(MESSAGE)).toBeNull();
      expect(screen.queryByRole('button', { name: 'Odrzuć' })).toBeNull();
    });

    it('shows the title as a header, the message and both actions when visible', async () => {
      await renderDialog();
      expect(screen.getByRole('header', { name: TITLE })).toBeTruthy();
      expect(screen.getByText(MESSAGE)).toBeTruthy();
      expect(confirmButton()).toBeTruthy();
      expect(cancelButton()).toBeTruthy();
    });

    it('uses h3 for the title and body for the message', async () => {
      await renderDialog();
      expect(screen.getByText(TITLE)).toHaveStyle({ ...tokens.typography.scale.h3, color: lightTheme.textPrimary });
      expect(screen.getByText(MESSAGE)).toHaveStyle({ ...tokens.typography.scale.body, color: lightTheme.textSecondary });
    });
  });

  describe('actions', () => {
    it('calls onConfirm, and only onConfirm, when the confirm button is pressed', async () => {
      const { onConfirm, onCancel } = await renderDialog();
      await fireEvent.press(confirmButton());
      expect(onConfirm).toHaveBeenCalledTimes(1);
      expect(onCancel).not.toHaveBeenCalled();
    });

    it('a plain confirm or cancel gives no haptic (M11)', async () => {
      const notify = jest.mocked(Haptics.notificationAsync);
      notify.mockClear();
      await renderDialog();
      await fireEvent.press(confirmButton());
      await fireEvent.press(cancelButton());
      expect(notify).not.toHaveBeenCalled();
    });

    it('a destructive confirm gives a warning haptic, its cancel none (M11)', async () => {
      const notify = jest.mocked(Haptics.notificationAsync);
      notify.mockClear();
      await renderDialog({ destructive: true });
      await fireEvent.press(cancelButton());
      expect(notify).not.toHaveBeenCalled();
      await fireEvent.press(confirmButton());
      expect(notify).toHaveBeenCalledTimes(1);
      expect(notify).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Warning);
    });

    it('calls onCancel, and only onCancel, when the cancel button is pressed', async () => {
      const { onConfirm, onCancel } = await renderDialog();
      await fireEvent.press(cancelButton());
      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(onConfirm).not.toHaveBeenCalled();
    });

    it('cancels on a scrim tap, never confirms, and the scrim is a labelled button in the sheetScrim colour', async () => {
      const { onConfirm, onCancel } = await renderDialog();
      // With accessibilityViewIsModal on the dialog, a screen reader skips its sibling the scrim (the cancel button is its way out).
      const scrim = screen.getByRole('button', { name: 'Zamknij', includeHiddenElements: true });
      expect(style(scrim)).toMatchObject({ backgroundColor: lightTheme.sheetScrim });
      await fireEvent.press(scrim);
      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(onConfirm).not.toHaveBeenCalled();
    });

    it('cancels on the Android back button, never confirms', async () => {
      const { onConfirm, onCancel } = await renderDialog();
      await fireEvent(screen.getByTestId('confirm-dialog-modal'), 'requestClose');
      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(onConfirm).not.toHaveBeenCalled();
    });

    it('is a transparent modal drawn under the status bar', async () => {
      await renderDialog();
      const modal = screen.getByTestId('confirm-dialog-modal');
      expect(modal.props.transparent).toBe(true);
      expect(modal.props.statusBarTranslucent).toBe(true);
    });

    it('lays the actions in a right-aligned row, 16dp apart (DESIGN §8.14), with the safe cancel before the confirm action', async () => {
      await renderDialog();
      const actions = screen.getByTestId('confirm-dialog-actions');
      expect(style(actions)).toMatchObject({ flexDirection: 'row', justifyContent: 'flex-end', gap: tokens.spacing[4] });
      const labels = screen.getAllByRole('button').map((button) => button.props.accessibilityLabel);
      expect(labels.indexOf('Zostań')).toBeLessThan(labels.indexOf('Odrzuć'));
    });

    it.each([
      ['destructive', true],
      ['primary', false],
    ])('makes the %s confirm button and the cancel button at least 44dp tall', async (_, destructive) => {
      await renderDialog({ destructive });
      expect(style(confirmButton()).minHeight).toBeGreaterThanOrEqual(tokens.layout.touchTarget);
      expect(style(cancelButton()).minHeight).toBeGreaterThanOrEqual(tokens.layout.touchTarget);
    });
  });

  it.each([true, false])('D23: both actions are dialog.actionHeight (48) tall, destructive=%s', async (destructive) => {
    await renderDialog({ destructive });
    expect(style(confirmButton()).minHeight).toBe(tokens.components.dialog.actionHeight);
    expect(style(cancelButton()).minHeight).toBe(tokens.components.dialog.actionHeight);
  });

  describe('destructive', () => {
    it('draws the confirm label in onError on the destructive button (D12), still with its text label', async () => {
      await renderDialog({ destructive: true });
      expect(screen.getByText('Odrzuć')).toHaveStyle({ color: lightTheme.onError });
      expect(confirmButton()).toBeTruthy(); // the label carries the meaning, not the colour
      expect(screen.getByText('Zostań')).toHaveStyle({ color: lightTheme.textPrimary }); // the secondary button
    });

    it('uses the primary button when it is not destructive', async () => {
      await renderDialog();
      expect(confirmButton()).toHaveStyle({ backgroundColor: lightTheme.primary });
      expect(screen.getByText('Odrzuć')).toHaveStyle({ color: lightTheme.onPrimary });
      expect(confirmButton()).not.toHaveStyle({ backgroundColor: tokens.semantic.error.light });
    });
  });

  describe('theme', () => {
    it('lays the dialog out with the §8.14 sizes, in light mode: 420dp wide at most, 24dp padding, 20dp corners, level 4', async () => {
      await renderDialog();
      const element = screen.getByTestId('confirm-dialog');
      expect(element).toHaveStyle({
        width: '100%',
        maxWidth: dialog.maxWidth,
        borderRadius: dialog.radius,
        padding: dialog.padding,
        backgroundColor: lightTheme.surfaceElevated,
        ...lightTheme.elevation.level4,
      });
      expect([dialog.maxWidth, dialog.radius, dialog.padding]).toEqual([420, 20, 24]);
      expect(screen.getByTestId('confirm-dialog-container')).toHaveStyle({ paddingHorizontal: dialog.horizontalMargin });
    });

    it('uses the dark tokens in dark mode: the elevated surface and a level 4 border instead of a shadow', async () => {
      await render(ui(), { wrapper: DarkThemeScope });
      const element = screen.getByTestId('confirm-dialog');
      expect(element).toHaveStyle({ backgroundColor: darkTheme.surfaceElevated, borderRadius: dialog.radius, ...darkTheme.elevation.level4 });
      expect(style(element).shadowOpacity).toBe(0);
      expect(style(element).elevation).toBe(0);
      expect(style(element).borderWidth).toBe(1);
      expect(screen.getByText(TITLE)).toHaveStyle({ color: darkTheme.textPrimary });
      expect(screen.getByText(MESSAGE)).toHaveStyle({ color: darkTheme.textSecondary });
      expect(style(screen.getByRole('button', { name: 'Zamknij', includeHiddenElements: true }))).toMatchObject({
        backgroundColor: darkTheme.sheetScrim,
      });
    });
  });

  describe('accessibility', () => {
    it('marks the dialog as a modal view so a screen reader stays inside it', async () => {
      await renderDialog();
      expect(screen.getByTestId('confirm-dialog').props.accessibilityViewIsModal).toBe(true);
    });

    it('reads the title, then the message, then the actions', async () => {
      await renderDialog();
      const tree = JSON.stringify(screen.toJSON());
      const at = (text: string) => tree.indexOf(JSON.stringify(text));
      expect(at(TITLE)).toBeGreaterThan(-1);
      expect(at(TITLE)).toBeLessThan(at(MESSAGE));
      expect(at(MESSAGE)).toBeLessThan(at('Zostań'));
      expect(at('Zostań')).toBeLessThan(at('Odrzuć'));
    });
  });

  describe('Dynamic Type resilience (DESIGN §3.2)', () => {
    it('always caps dialog height and wraps content in a ScrollView even without children', async () => {
      await renderDialog();
      const card = screen.getByTestId('confirm-dialog');
      expect(style(card).maxHeight).toBeDefined();
      const scroll = screen.getByTestId('confirm-dialog-scroll');
      expect(within(scroll).getByText(TITLE)).toBeTruthy();
      expect(within(scroll).getByText(MESSAGE)).toBeTruthy();
      expect(within(scroll).getByRole('button', { name: 'Odrzuć' })).toBeTruthy();
      expect(within(scroll).getByRole('button', { name: 'Zostań' })).toBeTruthy();
    });
  });

  describe('motion (DESIGN §7)', () => {
    const pass = async (ms: number) => {
      await act(async () => {
        jest.advanceTimersByTime(ms);
      });
    };

    it('uses asymmetric duration tokens: standard (220 ms) enter, fast (160 ms) exit', () => {
      expect(duration.standard).toBe(220);
      expect(duration.fast).toBe(160);
    });

    it('enters on Reanimated (no legacy RN Animated.timing) over 220 ms with easeOutStrong and scales 0.95 -> 1', async () => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
      const legacyTiming = jest.spyOn(RNAnimated, 'timing');
      const bezier = jest.spyOn(Easing, 'bezier');
      await renderDialog();
      expect(legacyTiming).not.toHaveBeenCalled();
      expect(mockWithTiming).toHaveBeenCalledWith(1, expect.objectContaining({ duration: duration.standard }), expect.any(Function));
      expect(bezier).toHaveBeenCalledWith(...easing.easeOutStrong);
      await pass(duration.standard / 4);
      expect(animatedStyle('confirm-dialog-container').opacity).toBeLessThan(1);
      expect(dialogScale()).toBeGreaterThanOrEqual(0.95);
      expect(dialogScale()).toBeLessThan(1);
      await pass(duration.standard);
      expect(animatedStyle('confirm-dialog-container').opacity).toBe(1);
      expect(dialogScale()).toBeCloseTo(1, 3);
    });

    it('exits faster over 160 ms (fast) with easeOutStrong and scales 1 -> 0.95, then unmounts', async () => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
      const bezier = jest.spyOn(Easing, 'bezier');
      const view = await render(ui());
      await pass(duration.standard + 50);
      mockWithTiming.mockClear();
      bezier.mockClear();
      await view.rerender(ui({ visible: false }));
      expect(mockWithTiming).toHaveBeenCalledWith(0, expect.objectContaining({ duration: duration.fast }), expect.any(Function));
      expect(bezier).toHaveBeenCalledWith(...easing.easeOutStrong);
      expect(screen.getByText(TITLE)).toBeTruthy(); // still mounted while exiting
      await pass(duration.fast / 2);
      expect(dialogScale()).toBeLessThan(1);
      expect(dialogScale()).toBeGreaterThanOrEqual(0.95);
      await pass(duration.fast);
      expect(screen.queryByText(TITLE)).toBeNull();
    });

    it('under reduced motion, fades opacity-only capped at reducedMaxDuration (120 ms) without scaling', async () => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
      const view = await render(ui());
      expect(mockWithTiming).toHaveBeenCalledWith(1, expect.objectContaining({ duration: tokens.motion.reducedMaxDuration }), expect.any(Function));
      await pass(tokens.motion.reducedMaxDuration / 2);
      expect(dialogScale()).toBe(1);
      await pass(tokens.motion.reducedMaxDuration);
      expect(animatedStyle('confirm-dialog-container').opacity).toBe(1);
      expect(dialogScale()).toBe(1);

      mockWithTiming.mockClear();
      await view.rerender(ui({ visible: false }));
      expect(mockWithTiming).toHaveBeenCalledWith(0, expect.objectContaining({ duration: tokens.motion.reducedMaxDuration }), expect.any(Function));
      await pass(tokens.motion.reducedMaxDuration / 2);
      expect(dialogScale()).toBe(1);
      await pass(tokens.motion.reducedMaxDuration);
      expect(screen.queryByText(TITLE)).toBeNull();
    });

    it('when reduce motion preference is unknown or rejected, stays opacity-only capped at reducedMaxDuration', async () => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockRejectedValue(new Error('no native module'));
      const view = await render(ui());
      expect(mockWithTiming).toHaveBeenCalledWith(1, expect.objectContaining({ duration: tokens.motion.reducedMaxDuration }), expect.any(Function));
      expect(dialogScale()).toBe(1);
      await pass(tokens.motion.reducedMaxDuration + 50);
      expect(animatedStyle('confirm-dialog-container').opacity).toBe(1);
      mockWithTiming.mockClear();
      await view.rerender(ui({ visible: false }));
      expect(mockWithTiming).toHaveBeenCalledWith(0, expect.objectContaining({ duration: tokens.motion.reducedMaxDuration }), expect.any(Function));
      await pass(tokens.motion.reducedMaxDuration + 50);
      expect(screen.queryByText(TITLE)).toBeNull();
    });

    it('can be opened again after it was closed', async () => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
      const view = await render(ui({ visible: false }));
      await view.rerender(ui());
      expect(screen.getByText(TITLE)).toBeTruthy();
      await pass(duration.standard + 50);
      await view.rerender(ui({ visible: false }));
      await pass(duration.fast + 50);
      expect(screen.queryByText(TITLE)).toBeNull();
      await view.rerender(ui());
      expect(screen.getByText(TITLE)).toBeTruthy();
    });
  });
});
