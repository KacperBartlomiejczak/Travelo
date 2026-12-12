import { Stack, router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { StyleSheet, Text } from 'react-native';

import { ServerUnreachableError } from '@/data/errors';
import { createInMemoryProfileRepository, UsernameTakenError, type ProfileRepository } from '@/data/profile-repository';
import i18n from '@/i18n';
import { useMyProfile } from '@/hooks/useProfile';
import { AppProviders } from '@/providers/AppProviders';
import { repositoryWithProfile, setAppProfileRepository, withMyProfile } from '@/test/fake-profile-repository';
import { mockKeyboard } from '@/test/keyboard';
import { setNetwork } from '@/test/mock-network';
import { colors, interestColors, semantic, tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

import { EditProfileScreen } from '../EditProfileScreen';

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 47, left: 0, right: 0, bottom: 34 }),
}));

const NICK_LABEL = 'Nazwa użytkownika';
const NICK_TAKEN = 'Ten nick jest zajęty.';
const SAVE = 'Zapisz';
const SAVE_ERROR = 'Nie udało się zapisać profilu. Spróbuj ponownie.';
const LOAD_ERROR = 'Nie udało się wczytać profilu.';

function Layout() {
  return (
    <AppProviders>
      <Stack screenOptions={{ headerShown: false }} />
    </AppProviders>
  );
}

// A stand-in for the settings screen that shows the profile's nick, to prove the profile query holds the new one.
function SettingsStub() {
  const username = useMyProfile().data?.profile.username;
  return <Text testID="settings-stub">{username}</Text>;
}

async function openEdit() {
  const rendered = await renderRouter({ _layout: Layout, settings: SettingsStub, 'edit-profile': EditProfileScreen }, { initialUrl: '/settings' });
  await waitFor(() => expect(screen.getByTestId('settings-stub').props.children).toBe('kacper'));
  await act(async () => router.push('/edit-profile'));
  await waitFor(() => expect(screen.getByTestId('edit-profile-screen')).toBeTruthy());
  return { getPathname: () => rendered.getPathname() };
}

const nickField = () => screen.getByLabelText(NICK_LABEL);
const saveButton = () => screen.getByRole('button', { name: SAVE });
const chip = (name: string) => screen.getByRole('checkbox', { name });

async function useRepository(options: Parameters<typeof createInMemoryProfileRepository>[0] = {}) {
  const base = await repositoryWithProfile(createInMemoryProfileRepository(options));
  const updateProfile = jest.fn<ReturnType<ProfileRepository['updateProfile']>, Parameters<ProfileRepository['updateProfile']>>((input) =>
    base.updateProfile(input),
  );
  setAppProfileRepository({ ...base, updateProfile });
  return updateProfile;
}

beforeEach(async () => {
  await i18n.changeLanguage('pl');
});

describe('EditProfileScreen', () => {
  it('is filled in with the current nick and interests, and the save button is disabled until something changes', async () => {
    await useRepository();
    await openEdit();

    expect(nickField().props.value).toBe('kacper');
    expect(chip('Muzea')).toBeChecked();
    expect(saveButton()).toBeDisabled();

    await fireEvent.press(chip('Plaże'));
    expect(saveButton()).toBeEnabled();
    await fireEvent.press(chip('Plaże'));
    expect(saveButton()).toBeDisabled();
  });

  it('keeps save disabled when the nick is typed back in upper case with spaces, or the interests are only reordered', async () => {
    const base = createInMemoryProfileRepository();
    await base.createProfile({ username: 'kacper', interests: ['museums', 'beaches'], avatarUri: null });
    setAppProfileRepository(base);
    await openEdit();

    await fireEvent.changeText(nickField(), ' KACPER ');
    expect(saveButton()).toBeDisabled();
    await fireEvent.changeText(nickField(), 'kacper');
    await fireEvent.press(chip('Muzea'));
    await fireEvent.press(chip('Muzea'));
    expect(saveButton()).toBeDisabled();
  });

  it('disables the save button for an invalid nick and for no interests', async () => {
    const update = await useRepository();
    await openEdit();

    await fireEvent.changeText(nickField(), 'ab');
    expect(saveButton()).toBeDisabled();
    await fireEvent.changeText(nickField(), 'kacper2');
    expect(saveButton()).toBeEnabled();
    await fireEvent.press(chip('Muzea'));
    expect(saveButton()).toBeDisabled();
    await fireEvent.press(saveButton());
    expect(update).not.toHaveBeenCalled();
  });

  it('is disabled offline, under the offline banner, and sends nothing', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    const update = await useRepository();
    await openEdit();

    await fireEvent.changeText(nickField(), 'kacper2');
    expect(screen.getByTestId('offline-banner')).toBeTruthy();
    expect(screen.getByText('Jesteś offline. Zmiana profilu wymaga internetu.')).toBeTruthy();
    expect(screen.queryByText('Jesteś offline. Zmiany zapiszą się po połączeniu.')).toBeNull();
    expect(saveButton()).toBeDisabled();
    await fireEvent.press(saveButton());
    expect(update).not.toHaveBeenCalled();
  });

  it('saves the lower-cased nick and interests, goes back to settings, and the profile shows the new nick', async () => {
    const update = await useRepository();
    const { getPathname } = await openEdit();

    await fireEvent.changeText(nickField(), 'Nowy_Nick');
    await fireEvent.press(chip('Plaże'));
    await fireEvent.press(saveButton());

    await waitFor(() => expect(getPathname()).toBe('/settings'));
    expect(update).toHaveBeenCalledWith({ username: 'nowy_nick', interests: ['museums', 'beaches'] });
    await waitFor(() => expect(screen.getByTestId('settings-stub').props.children).toBe('nowy_nick'));
  });

  it('shows a taken nick as an error on the field, with the setup text, and keeps the form', async () => {
    await useRepository({ takenUsernames: ['zajety'] });
    const { getPathname } = await openEdit();

    await fireEvent.changeText(nickField(), 'zajety');
    await fireEvent.press(saveButton());

    await waitFor(() => expect(screen.getByText(NICK_TAKEN)).toBeTruthy());
    expect(getPathname()).toBe('/edit-profile');
    expect(nickField().props.value).toBe('zajety');
    await fireEvent.changeText(nickField(), 'zajety2');
    expect(screen.queryByText(NICK_TAKEN)).toBeNull();
  });

  it('shows fixed copy for any other failure and keeps the data', async () => {
    const base = await repositoryWithProfile();
    const failing = jest.fn(() => Promise.reject(new ServerUnreachableError('boom: secret detail')));
    setAppProfileRepository({ ...base, updateProfile: failing });
    const { getPathname } = await openEdit();

    await fireEvent.changeText(nickField(), 'kacper2');
    await fireEvent.press(saveButton());

    await waitFor(() => expect(screen.getByText(SAVE_ERROR)).toBeTruthy());
    expect(screen.queryByText(/secret detail/)).toBeNull();
    expect(getPathname()).toBe('/edit-profile');
    expect(nickField().props.value).toBe('kacper2');
    expect(saveButton()).toBeEnabled();
  });

  it('treats UsernameTakenError as the field error only, not the general one', async () => {
    const base = await repositoryWithProfile();
    setAppProfileRepository({ ...base, updateProfile: () => Promise.reject(new UsernameTakenError('username-taken')) });
    await openEdit();

    await fireEvent.changeText(nickField(), 'kacper2');
    await fireEvent.press(saveButton());

    await waitFor(() => expect(screen.getByText(NICK_TAKEN)).toBeTruthy());
    expect(screen.queryByText(SAVE_ERROR)).toBeNull();
  });
});

describe('EditProfileScreen footer and the keyboard', () => {
  afterEach(() => jest.restoreAllMocks());

  it('drops the safe-area inset from the bottom padding while the keyboard is open, and restores it after', async () => {
    const { showKeyboard, hideKeyboard } = mockKeyboard();
    await useRepository();
    await openEdit();
    const padding = () => StyleSheet.flatten(screen.getByTestId('edit-profile-footer-content').props.style).paddingBottom;
    expect(padding()).toBe(34 + tokens.spacing[4]);
    await showKeyboard();
    expect(padding()).toBe(tokens.spacing[4]);
    await hideKeyboard();
    expect(padding()).toBe(34 + tokens.spacing[4]);
  });
});

describe('EditProfileScreen without a profile', () => {
  it('shows a skeleton while the profile is read', async () => {
    const base = await repositoryWithProfile();
    setAppProfileRepository(withMyProfile(base, () => new Promise(() => {})));
    await renderRouter({ _layout: Layout, 'edit-profile': EditProfileScreen }, { initialUrl: '/edit-profile' });

    await waitFor(() => expect(screen.getByTestId('edit-profile-loading')).toBeTruthy());
    expect(screen.queryByLabelText(NICK_LABEL)).toBeNull();
  });

  it('shows an error with a retry when the profile cannot be read, and recovers on retry', async () => {
    const base = await repositoryWithProfile();
    let fail = true;
    setAppProfileRepository(withMyProfile(base, () => (fail ? Promise.reject(new ServerUnreachableError('x')) : base.myProfile())));
    await renderRouter({ _layout: Layout, 'edit-profile': EditProfileScreen }, { initialUrl: '/edit-profile' });

    await waitFor(() => expect(screen.getByText(LOAD_ERROR)).toBeTruthy());
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    await waitFor(() => expect(nickField().props.value).toBe('kacper'));
  });
});

function DarkLayout() {
  return (
    <AppProviders>
      <DarkThemeScope>
        <Stack screenOptions={{ headerShown: false }} />
      </DarkThemeScope>
    </AppProviders>
  );
}

const flatStyle = (element: ReturnType<typeof screen.getByTestId>) => StyleSheet.flatten(element.props.style);

async function renderEditDirect(layout: typeof Layout = Layout) {
  await renderRouter({ _layout: layout, 'edit-profile': EditProfileScreen }, { initialUrl: '/edit-profile' });
  await waitFor(() => expect(screen.getByTestId('edit-profile-screen')).toBeTruthy());
}

describe('EditProfileScreen Alpine Origin look (5B)', () => {
  it('uses Alpine tokens in Light mode for surfaces, typography, xl avatar, D6 interest chips, and divided sticky footer', async () => {
    await useRepository();
    await renderEditDirect();

    expect(flatStyle(screen.getByTestId('edit-profile-screen')).backgroundColor).toBe(colors.light.background);

    const title = screen.getByRole('header', { name: 'Edytuj profil' });
    expect(flatStyle(title)).toMatchObject({ ...tokens.typography.scale.h1, color: colors.light.textPrimary });

    const avatar = screen.getByTestId('edit-profile-avatar');
    expect(flatStyle(avatar)).toMatchObject({
      width: tokens.components.avatar.xl,
      height: tokens.components.avatar.xl,
      backgroundColor: colors.light.surfaceTertiary,
    });
    expect(screen.getByText('K')).toBeTruthy();

    // Only existing fields (D5, B6/B7): no preset avatars or currency radio groups.
    expect(screen.queryByRole('radiogroup')).toBeNull();

    const interestsHeading = screen.getByRole('header', { name: 'Twoje zainteresowania' });
    expect(flatStyle(interestsHeading)).toMatchObject({ ...tokens.typography.scale.h4, color: colors.light.textPrimary });
    const interestsHint = screen.getByText('Wybierz co najmniej jedno.');
    expect(flatStyle(interestsHint)).toMatchObject({ ...tokens.typography.scale.body, color: colors.light.textSecondary });

    expect(flatStyle(chip('Muzea'))).toMatchObject({
      backgroundColor: interestColors.culture.light.background,
      borderColor: interestColors.culture.light.border,
    });

    const footer = screen.getByTestId('edit-profile-footer');
    expect(flatStyle(footer)).toMatchObject({
      backgroundColor: colors.light.background,
      borderTopWidth: 1,
      borderTopColor: colors.light.divider,
    });
    expect(flatStyle(saveButton()).minHeight).toBeGreaterThanOrEqual(tokens.layout.touchTarget);
  });

  it('shows the profile photo inside the xl avatar when the profile has one', async () => {
    const base = await repositoryWithProfile();
    const loaded = await base.myProfile();
    setAppProfileRepository(
      withMyProfile(base, async () =>
        loaded ? { ...loaded, profile: { ...loaded.profile, avatarUrl: 'https://example.com/me.jpg' } } : null,
      ),
    );
    await renderEditDirect();

    expect(screen.getByTestId('avatar-photo').props.source).toEqual([{ uri: 'https://example.com/me.jpg' }]);
    expect(flatStyle(screen.getByTestId('edit-profile-avatar')).width).toBe(tokens.components.avatar.xl);
  });

  it('uses Alpine dark tokens from the same component under DarkThemeScope', async () => {
    const base = await repositoryWithProfile();
    setAppProfileRepository({ ...base, updateProfile: () => Promise.reject(new ServerUnreachableError('boom')) });
    await renderEditDirect(DarkLayout);

    expect(flatStyle(screen.getByTestId('edit-profile-screen')).backgroundColor).toBe(colors.dark.background);
    expect(flatStyle(screen.getByRole('header', { name: 'Edytuj profil' })).color).toBe(colors.dark.textPrimary);
    expect(flatStyle(screen.getByTestId('edit-profile-avatar')).backgroundColor).toBe(colors.dark.surfaceTertiary);
    expect(flatStyle(screen.getByRole('header', { name: 'Twoje zainteresowania' })).color).toBe(colors.dark.textPrimary);
    expect(flatStyle(screen.getByText('Wybierz co najmniej jedno.')).color).toBe(colors.dark.textSecondary);
    expect(flatStyle(chip('Muzea'))).toMatchObject({
      backgroundColor: interestColors.culture.dark.background,
      borderColor: interestColors.culture.dark.border,
    });
    expect(flatStyle(screen.getByTestId('edit-profile-footer'))).toMatchObject({
      backgroundColor: colors.dark.background,
      borderTopWidth: 1,
      borderTopColor: colors.dark.divider,
    });

    await fireEvent.changeText(nickField(), 'kacper2');
    await fireEvent.press(saveButton());
    await waitFor(() => expect(screen.getByTestId('edit-profile-save-error')).toBeTruthy());
    expect(screen.getByTestId('edit-profile-save-error-icon', { includeHiddenElements: true }).props.stroke).toBe(
      semantic.error.dark,
    );
    expect(flatStyle(screen.getByText(SAVE_ERROR)).color).toBe(semantic.error.dark);
  });

  it('uses the Alpine background on the loading skeleton in Light and Dark themes', async () => {
    const base = await repositoryWithProfile();
    setAppProfileRepository(withMyProfile(base, () => new Promise(() => {})));

    await renderRouter({ _layout: Layout, 'edit-profile': EditProfileScreen }, { initialUrl: '/edit-profile' });
    await waitFor(() => expect(screen.getByTestId('edit-profile-loading')).toBeTruthy());
    expect(flatStyle(screen.getByTestId('edit-profile-loading')).backgroundColor).toBe(colors.light.background);

    await renderRouter({ _layout: DarkLayout, 'edit-profile': EditProfileScreen }, { initialUrl: '/edit-profile' });
    await waitFor(() => expect(screen.getByTestId('edit-profile-loading')).toBeTruthy());
    expect(flatStyle(screen.getByTestId('edit-profile-loading')).backgroundColor).toBe(colors.dark.background);
  });

  it('renders localized English copy including the offline banner', async () => {
    await i18n.changeLanguage('en');
    setNetwork({ isConnected: false, isInternetReachable: false });
    await useRepository();
    await renderEditDirect();

    expect(screen.getByRole('header', { name: 'Edit profile' })).toBeTruthy();
    expect(screen.getByLabelText('Username')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Your interests' })).toBeTruthy();
    expect(screen.getByText('Pick at least one.')).toBeTruthy();
    expect(screen.getByText("You're offline. Editing your profile needs internet.")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });
});
