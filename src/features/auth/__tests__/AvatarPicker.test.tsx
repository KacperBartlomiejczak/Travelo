import { render, screen } from '@testing-library/react-native';

import i18n from '@/i18n';
import { darkTheme, lightTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

import { AvatarPicker } from '../AvatarPicker';

jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));

const modes = [
  ['light', lightTheme, undefined],
  ['dark', darkTheme, DarkThemeScope],
] as const;
const hidden = { includeHiddenElements: true };

describe('AvatarPicker look', () => {
  describe.each(modes)('%s mode', (_name, theme, wrapper) => {
    it('draws the empty placeholder in Alpine colors', async () => {
      await render(<AvatarPicker uri={null} onPick={() => {}} />, { wrapper });
      expect(screen.getByTestId('avatar-placeholder')).toHaveStyle({
        width: tokens.components.avatar.xl,
        height: tokens.components.avatar.xl,
        borderRadius: tokens.radii.pill,
        borderColor: theme.border,
        backgroundColor: theme.surface,
      });
      expect(screen.getByTestId('avatar-camera', hidden).props.stroke).toBe(theme.iconMuted);
      expect(screen.getByText(i18n.t('auth.profile.avatar'))).toHaveStyle({ ...tokens.typography.scale.bodyMedium, color: theme.textPrimary });
    });

    it('draws the disabled placeholder in Alpine colors', async () => {
      await render(<AvatarPicker uri={null} onPick={() => {}} disabled />, { wrapper });
      expect(screen.getByTestId('avatar-placeholder')).toHaveStyle({ backgroundColor: theme.surfaceSecondary });
      expect(screen.getByTestId('avatar-camera', hidden).props.stroke).toBe(theme.textTertiary);
      expect(screen.getByText(i18n.t('auth.profile.avatar'))).toHaveStyle({ color: theme.textTertiary });
    });
  });
});
