import { fireEvent, render, screen } from '@testing-library/react-native';
import { Share, StyleSheet } from 'react-native';

import i18n from '@/i18n';

import { FriendCodeBox } from '@/components/FriendCodeBox';
import { darkTheme, lightTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

afterEach(() => jest.restoreAllMocks());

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
    expect(StyleSheet.flatten(screen.getByTestId('friend-code-text').props.style)).toMatchObject({ gap: 2 });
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
});
