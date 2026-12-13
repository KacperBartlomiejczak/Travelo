import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { StrictMode } from 'react';
import { AccessibilityInfo, Share, StyleSheet } from 'react-native';

import * as haptics from '@/hooks/haptics';
import i18n from '@/i18n';

import { FriendCodeBox } from '@/components/FriendCodeBox';
import { darkTheme, lightTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

// expo-clipboard is a native module; record calls locally.
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
// Records the timing config of the copied-icon entrance (the Reanimated mock turns animations into plain numbers).
const mockWithTiming = jest.fn((toValue: number, _config?: { duration?: number }) => toValue);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (toValue: number, config?: { duration?: number }) => mockWithTiming(toValue, config),
}));

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  jest.useRealTimers();
});

describe('FriendCodeBox (D25, DESIGN §8.12)', () => {
  it('shows the label, the code as given, the status line, and reads the code char by char', async () => {
    await i18n.changeLanguage('pl');
    await render(<FriendCodeBox code="AB12CD" />);
    expect(screen.getByText('Twój kod znajomego')).toBeTruthy();
    expect(screen.getByText('Gotowy · znajomi, którzy go wpiszą, dostaną dostęp tylko do odczytu.')).toBeTruthy();
    expect(screen.getByLabelText('Twój kod znajomego: A B 1 2 C D')).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByText('AB12CD').props.style)).toMatchObject({
      ...tokens.typography.component.friendCode,
      color: lightTheme.textPrimary,
    });
  });

  it('is a padded rounded box from the friendCodeBox token, in theme roles (dark)', async () => {
    await i18n.changeLanguage('en');
    await render(
      <DarkThemeScope>
        <FriendCodeBox code="AB12CD" testID="box" />
      </DarkThemeScope>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('box').props.style)).toMatchObject({
      padding: tokens.components.friendCodeBox.padding,
      borderRadius: tokens.components.friendCodeBox.radius,
      backgroundColor: darkTheme.surfaceSecondary,
      flexDirection: 'column',
      gap: tokens.spacing[2],
    });
  });

  it('puts label+code and the share tile in one row, and the status line full-width below it (Profile.dc.html)', async () => {
    await i18n.changeLanguage('en');
    await render(<FriendCodeBox code="AB12CD" testID="box" />);
    const box = screen.getByTestId('box');
    const [row, status] = box.children as unknown as { props: { style: unknown; testID?: string } }[];
    expect(StyleSheet.flatten(row!.props.style as never)).toMatchObject({ flexDirection: 'row', gap: tokens.spacing[2] });
    expect(screen.getByText('Ready · friends who enter it get read-only access.')).toBe(status);
    expect(StyleSheet.flatten(screen.getByTestId('friend-code-share-tile').props.style)).toMatchObject({
      width: tokens.components.iconButton.size,
      height: tokens.components.iconButton.size,
      borderRadius: 12,
      backgroundColor: lightTheme.surface,
    });
    expect(StyleSheet.flatten(screen.getByTestId('friend-code-text').props.style)).toMatchObject({ gap: tokens.layout.tightGap });
    expect(StyleSheet.flatten(screen.getByText('AB12CD').props.style).lineHeight).toBe(26);
  });

  it.each([
    ['pl', 'Udostępnij kod znajomego'],
    ['en', 'Share friend code'],
  ])('shares the share message with the code once (%s)', async (lng, label) => {
    await i18n.changeLanguage(lng);
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await render(<FriendCodeBox code="AB12CD" />);
    await fireEvent.press(screen.getByLabelText(label));
    expect(share).toHaveBeenCalledTimes(1);
    expect(share.mock.calls[0]![0]).toEqual({ message: i18n.t('profile.shareMessage', { code: 'AB12CD' }) });
  });

  it('stays silent when sharing fails', async () => {
    await i18n.changeLanguage('en');
    const share = jest.spyOn(Share, 'share').mockRejectedValue(new Error('cancelled'));
    await render(<FriendCodeBox code="AB12CD" />);
    await fireEvent.press(screen.getByLabelText('Share friend code'));
    expect(share).toHaveBeenCalledTimes(1);
    expect(screen.getByText('AB12CD')).toBeTruthy();
  });

  describe('copy (P11, DESIGN §7 / §8.12)', () => {
    it.each([
      ['pl', 'Kopiuj kod', 'Skopiowano kod'],
      ['en', 'Copy code', 'Code copied'],
    ])('copies the code, swaps to the check over motion.duration.fast, announces, and returns after copyFeedback (%s)', async (lng, label, copied) => {
      await i18n.changeLanguage(lng);
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
      jest.useFakeTimers();
      await render(<FriendCodeBox code="AB12CD" />);
      expect(screen.getByTestId('friend-code-copy-icon', { includeHiddenElements: true })).toBeTruthy();
      await fireEvent.press(screen.getByLabelText(label));
      expect(Clipboard.setStringAsync).toHaveBeenCalledWith('AB12CD');
      expect(announce).toHaveBeenCalledWith(copied);
      expect(screen.getByTestId('friend-code-check-icon', { includeHiddenElements: true })).toBeTruthy();
      expect(mockWithTiming).toHaveBeenCalledWith(1, expect.objectContaining({ duration: tokens.motion.duration.fast }));
      await act(() => jest.advanceTimersByTime(tokens.motion.copyFeedback - 1));
      expect(screen.getByTestId('friend-code-check-icon', { includeHiddenElements: true })).toBeTruthy();
      await act(() => jest.advanceTimersByTime(1));
      expect(screen.getByTestId('friend-code-copy-icon', { includeHiddenElements: true })).toBeTruthy();
    });

    it('with reduce motion swaps the icon at once: no timing, no scale', async () => {
      await i18n.changeLanguage('en');
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
      await render(<FriendCodeBox code="AB12CD" />);
      await act(async () => {});
      await fireEvent.press(screen.getByLabelText('Copy code'));
      expect(screen.getByTestId('friend-code-check-icon', { includeHiddenElements: true })).toBeTruthy();
      expect(mockWithTiming).not.toHaveBeenCalled();
      const style = StyleSheet.flatten(screen.getByTestId('friend-code-copy-anim').props.style);
      expect(style.opacity).toBe(1);
      expect(style.transform).toEqual([{ scale: 1 }]);
    });

    it('re-arms the revert timer on every copy: two taps 2000 ms apart keep the check until 4200 ms', async () => {
      await i18n.changeLanguage('en');
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
      jest.useFakeTimers();
      await render(<FriendCodeBox code="AB12CD" />);
      await fireEvent.press(screen.getByLabelText('Copy code'));
      await act(() => jest.advanceTimersByTime(2000));
      await fireEvent.press(screen.getByLabelText('Copy code'));
      await act(() => jest.advanceTimersByTime(300));
      expect(screen.getByTestId('friend-code-check-icon', { includeHiddenElements: true })).toBeTruthy();
      await act(() => jest.advanceTimersByTime(tokens.motion.copyFeedback - 300));
      expect(screen.getByTestId('friend-code-copy-icon', { includeHiddenElements: true })).toBeTruthy();
    });

    it('gives selection haptics after a successful copy, never when it fails (P3-a)', async () => {
      await i18n.changeLanguage('en');
      const selection = jest.spyOn(haptics, 'selection');
      await render(<FriendCodeBox code="AB12CD" />);
      await fireEvent.press(screen.getByLabelText('Copy code'));
      await act(async () => {});
      expect(selection).toHaveBeenCalledTimes(1);
      jest.mocked(Clipboard.setStringAsync).mockRejectedValueOnce(new Error('denied'));
      await fireEvent.press(screen.getByLabelText('Copy code'));
      await act(async () => {});
      expect(selection).toHaveBeenCalledTimes(1);
      selection.mockRestore();
    });

    it('calls onCopied once after a successful write, never when it fails', async () => {
      await i18n.changeLanguage('en');
      const onCopied = jest.fn();
      await render(<FriendCodeBox code="AB12CD" onCopied={onCopied} />);
      await fireEvent.press(screen.getByLabelText('Copy code'));
      await act(async () => {});
      expect(onCopied).toHaveBeenCalledTimes(1);
      jest.mocked(Clipboard.setStringAsync).mockRejectedValueOnce(new Error('denied'));
      await fireEvent.press(screen.getByLabelText('Copy code'));
      await act(async () => {});
      expect(onCopied).toHaveBeenCalledTimes(1);
    });

    it('still gives feedback under StrictMode (mount -> cleanup -> mount)', async () => {
      await i18n.changeLanguage('en');
      const onCopied = jest.fn();
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
      await render(
        <StrictMode>
          <FriendCodeBox code="AB12CD" onCopied={onCopied} />
        </StrictMode>,
      );
      await fireEvent.press(screen.getByLabelText('Copy code'));
      await act(async () => {});
      expect(announce).toHaveBeenCalledWith('Code copied');
      expect(onCopied).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('friend-code-check-icon', { includeHiddenElements: true })).toBeTruthy();
    });

    it('shows no check and announces nothing when the clipboard write fails', async () => {
      await i18n.changeLanguage('en');
      jest.mocked(Clipboard.setStringAsync).mockRejectedValueOnce(new Error('denied'));
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
      await render(<FriendCodeBox code="AB12CD" />);
      await fireEvent.press(screen.getByLabelText('Copy code'));
      await act(async () => {});
      expect(screen.getByTestId('friend-code-copy-icon', { includeHiddenElements: true })).toBeTruthy();
      expect(announce).not.toHaveBeenCalled();
    });

    it('does nothing when the clipboard write resolves after unmount: no announce, no pending timer', async () => {
      await i18n.changeLanguage('en');
      let resolveWrite: (v: boolean) => void = () => {};
      jest.mocked(Clipboard.setStringAsync).mockReturnValueOnce(new Promise<boolean>((r) => (resolveWrite = r)));
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
      jest.useFakeTimers();
      const { unmount } = await render(<FriendCodeBox code="AB12CD" />);
      await fireEvent.press(screen.getByLabelText('Copy code'));
      await unmount();
      jest.clearAllTimers();
      resolveWrite(true);
      await Promise.resolve();
      await Promise.resolve();
      expect(announce).not.toHaveBeenCalled();
      expect(jest.getTimerCount()).toBe(0);
    });
  });
});
