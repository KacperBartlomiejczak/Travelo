import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { AccessibilityInfo, processColor, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { readLanguagePreference } from '@/data/preferences';
import { createInMemoryProfileRepository, type ProfileRepository } from '@/data/profile-repository';
import i18n from '@/i18n';
import { AppProviders } from '@/providers/AppProviders';
import { setAppProfileRepository } from '@/test/fake-profile-repository';
import { useFakeAppSession } from '@/test/fake-session-source';
import { setNetwork } from '@/test/mock-network';
import { PURCHASES_ERROR_CODE, purchasesError, purchasesMock, purchasesUiMock } from '@/test/mock-purchases';
import { darkTheme, lightTheme } from '@/theme/theme';
import { aiGradients, semantic, tokens } from '@/theme/tokens';

import { SettingsScreen } from '../SettingsScreen';

// P3-a: every offline reason is one line of the screen's single offline banner.
const findBannerLine = async (line: string) =>
  within(await screen.findByTestId('offline-banner')).getByText(new RegExp(`^${line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'), { normalizer: (text) => text });


// The device store is not available in tests: the language choice lives in this variable instead.
let mockLanguage = 'system';
jest.mock('@/data/preferences', () => ({
  ...jest.requireActual('@/data/preferences'),
  readLanguagePreference: () => mockLanguage,
  writeLanguagePreference: (value: string) => { mockLanguage = value; },
}));

// Records the scale each pressIn asks the shared press hook for (ui-polish-motion M2).
const mockPressIn = jest.fn();
jest.mock('@/components/usePressScale', () => {
  const actual: typeof import('@/components/usePressScale') = jest.requireActual('@/components/usePressScale');
  return {
    usePressScale: (scale?: number) => {
      const hook = actual.usePressScale(scale);
      return { ...hook, onPressIn: () => { mockPressIn(scale); hook.onPressIn(); } };
    },
  };
});

// The mocked sheet unmounts at once, so the props it gets while closing are recorded here (the real BottomSheet still renders).
const mockSheetProps: { visible: boolean; title: string; children: { props: { accessibilityLabel: string; children: { props: { label: string } }[] } } }[] = [];
jest.mock('@/components/BottomSheet', () => {
  const { createElement } = jest.requireActual('react');
  const actual = jest.requireActual('@/components/BottomSheet');
  return { BottomSheet: (props: (typeof mockSheetProps)[number]) => { mockSheetProps.push(props); return createElement(actual.BottomSheet, props); } };
});
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useRouter: () => ({ push: jest.fn() }) }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.2.3' } } }));
let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));

let mockPro = false;
let mockConfirmed = true;
// Only the status hook is faked: AppProviders still needs the real PurchasesProvider from the same module.
jest.mock('@/providers/Purchases', () => ({ ...jest.requireActual('@/providers/Purchases'), useIsPro: () => mockPro, useIsProIdentityConfirmed: () => mockConfirmed }));

const METRICS = { frame: { x: 0, y: 0, width: 375, height: 812 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const EMAIL = 'kacper@example.com';

type Options = { photo?: boolean; email?: string | null; patch?: Partial<ProfileRepository> };

let session: ReturnType<typeof useFakeAppSession>;

async function renderSettings({ photo = false, email = EMAIL, patch = {} }: Options = {}) {
  session.setEmail(email);
  const base = createInMemoryProfileRepository({ newId: () => '00000000-0000-4000-8000-0000000000aa' });
  await base.createProfile({ username: 'kacper', interests: ['museums'], avatarUri: photo ? 'file:///old.jpg' : null });
  setAppProfileRepository({ ...base, ...patch });
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <AppProviders>
        <SettingsScreen />
      </AppProviders>
    </SafeAreaProvider>,
  );
}

const hidden = { includeHiddenElements: true };

beforeEach(async () => {
  session = useFakeAppSession();
  mockScheme = 'light';
  mockPro = false;
  mockConfirmed = true;
  purchasesUiMock.presentPaywall.mockReset();
  purchasesUiMock.presentCustomerCenter.mockReset();
  purchasesUiMock.presentCustomerCenter.mockResolvedValue(undefined);
  setNetwork({ isConnected: true, isInternetReachable: true });
  await i18n.changeLanguage('pl');
});

describe('Settings identity block (settings-redesign step 5)', () => {
  it('shows the nick and, under it, the e-mail', async () => {
    await renderSettings();
    expect(await screen.findByText('kacper')).toBeTruthy();
    expect(await screen.findByText(EMAIL)).toBeTruthy();
  });

  it('has no e-mail line when the e-mail is unknown, and no placeholder text', async () => {
    await renderSettings({ email: null });
    await screen.findByText('kacper');
    expect(screen.queryByTestId('settings-email')).toBeNull();
    expect(screen.queryByText('-')).toBeNull();
  });

  // ui-polish-motion A9 (P38-a): nick and e-mail wrap, centred, never truncate (design-context §3.3).
  it('wraps a long e-mail and the nick instead of truncating, centred', async () => {
    const longEmail = `${'a'.repeat(40)}@example.com`;
    await renderSettings({ email: longEmail });
    const line = await screen.findByTestId('settings-email');
    expect(line.props.children).toBe(longEmail);
    expect(line.props.numberOfLines).toBeUndefined();
    expect(line.props.ellipsizeMode).toBeUndefined();
    expect(StyleSheet.flatten(line.props.style)).toMatchObject({ textAlign: 'center' });
    const nick = screen.getByText('kacper');
    expect(nick.props.numberOfLines).toBeUndefined();
    expect(nick.props.ellipsizeMode).toBeUndefined();
    expect(StyleSheet.flatten(nick.props.style)).toMatchObject({ textAlign: 'center' });
  });

  it('shows the photo from avatarUrl via shared Avatar', async () => {
    await renderSettings({ photo: true });
    const avatar = await screen.findByTestId('settings-avatar', hidden);
    const image = within(avatar).getByTestId('avatar-photo', hidden);
    expect([image.props.source].flat()[0]).toMatchObject({ uri: expect.stringContaining('https://avatars.invalid/') });
    expect(StyleSheet.flatten(image.props.style)).toMatchObject({ width: tokens.components.avatar.lg, height: tokens.components.avatar.lg });
  });

  it('shows the initial of the nick on surfaceTertiary when there is no photo', async () => {
    await renderSettings();
    await screen.findByText('kacper');
    const avatar = screen.getByTestId('settings-avatar', hidden);
    const circle = within(avatar).getByRole('image', hidden);
    expect(StyleSheet.flatten(circle.props.style)).toMatchObject({
      width: tokens.components.avatar.lg,
      height: tokens.components.avatar.lg,
      backgroundColor: lightTheme.surfaceTertiary,
    });
    expect(within(avatar).getByText('K', hidden)).toBeTruthy();
  });

  it('falls back to the initial when the photo fails to load', async () => {
    await renderSettings({ photo: true });
    const avatar = await screen.findByTestId('settings-avatar', hidden);
    await fireEvent(within(avatar).getByTestId('avatar-photo', hidden), 'error', { nativeEvent: { error: 'x' } });
    expect(within(avatar).queryByTestId('avatar-photo', hidden)).toBeNull();
    expect(within(avatar).getByText('K', hidden)).toBeTruthy();
  });

  it('shows skeletons for the avatar and the nick while the profile loads', async () => {
    await renderSettings({ patch: { myProfile: () => new Promise(() => undefined) } });
    expect(await screen.findByTestId('settings-avatar-skeleton', hidden)).toBeTruthy();
    expect(screen.getByTestId('settings-nick-skeleton', hidden)).toBeTruthy();
    expect(screen.queryByText('kacper')).toBeNull();
  });

  it('shows no nick block when the profile cannot be read', async () => {
    await renderSettings({ patch: { myProfile: () => Promise.reject(new Error('boom')) } });
    await screen.findByTestId('settings-screen');
    // The query settles asynchronously (the rejection may still be in flight): wait for the error state first.
    await waitFor(() => expect(screen.queryByTestId('settings-nick-skeleton', hidden)).toBeNull());
    expect(screen.queryByTestId('settings-identity')).toBeNull();
  });

  // A8 (P37-a): a profile that could not be read shows an error line with a retry, and why delete is off.
  it('shows the profile error with a retry that refetches once, and the delete reason (P37-a)', async () => {
    const myProfile = jest.fn(() => Promise.reject(new Error('boom')));
    await renderSettings({ patch: { myProfile } });
    expect(await screen.findByText('Nie udało się wczytać profilu.')).toBeTruthy();
    expect(screen.getByText('Aby usunąć konto, najpierw wczytaj profil.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Usuń konto' })).toBeDisabled();
    const calls = myProfile.mock.calls.length;
    await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Spróbuj ponownie' })); });
    await waitFor(() => expect(myProfile.mock.calls.length).toBe(calls + 1));
  });

  it('shows the profile error in English', async () => {
    await i18n.changeLanguage('en');
    await renderSettings({ patch: { myProfile: () => Promise.reject(new Error('boom')) } });
    expect(await screen.findByText("Couldn't load your profile.")).toBeTruthy();
    expect(screen.getByText('Load your profile first to delete your account.')).toBeTruthy();
  });

  it('shows no profile error and no delete reason while loading', async () => {
    await renderSettings({ patch: { myProfile: () => new Promise(() => undefined) } });
    await screen.findByTestId('settings-avatar-skeleton', hidden);
    expect(screen.queryByText('Nie udało się wczytać profilu.')).toBeNull();
    expect(screen.queryByText('Aby usunąć konto, najpierw wczytaj profil.')).toBeNull();
  });

  it('shows no delete reason under the button offline after a profile error (the banner holds it)', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    await renderSettings({ patch: { myProfile: () => Promise.reject(new Error('boom')) } });
    await screen.findByText('Nie udało się wczytać profilu.');
    expect(screen.queryByText('Aby usunąć konto, najpierw wczytaj profil.')).toBeNull();
  });

  it('shows none of the profile error lines once the profile is loaded', async () => {
    await renderSettings();
    await screen.findByText('kacper');
    expect(screen.queryByText('Nie udało się wczytać profilu.')).toBeNull();
    expect(screen.queryByText('Aby usunąć konto, najpierw wczytaj profil.')).toBeNull();
  });

  it('has an avatar that is hidden from screen readers and is not a button', async () => {
    await renderSettings({ photo: true });
    await screen.findByText('kacper');
    const avatar = screen.getByTestId('settings-avatar', hidden);
    expect(avatar.props['aria-hidden']).toBe(true);
    expect(avatar.props.onPress).toBeUndefined();
    expect(screen.queryByRole('button', { name: /zdjęcie|avatar/i })).toBeNull();
  });

  it.each([
    ['light', lightTheme],
    ['dark', darkTheme],
  ] as const)('takes its colors and type from tokens in %s mode', async (scheme, theme) => {
    mockScheme = scheme;
    await renderSettings();
    const nick = await screen.findByText('kacper');
    expect(StyleSheet.flatten(nick.props.style)).toMatchObject({ color: theme.textPrimary, ...tokens.typography.scale.h3 });
    const email = await screen.findByText(EMAIL);
    expect(StyleSheet.flatten(email.props.style)).toMatchObject({ color: theme.textSecondary, ...tokens.typography.scale.body });
    const avatarCircle = within(screen.getByTestId('settings-avatar', hidden)).getByRole('image', hidden);
    expect(StyleSheet.flatten(avatarCircle.props.style)).toMatchObject({ backgroundColor: theme.surfaceTertiary });
  });
});

describe('Settings PRO banner (settings-redesign step 6)', () => {
  const TITLE = { pl: 'Przejdź na PRO', en: 'Go PRO' };
  const LABEL = { pl: 'Przejdź na PRO. Więcej możliwości w Travelo', en: 'Go PRO. More from Travelo' };
  const ERROR = { pl: 'Nie udało się otworzyć oferty. Spróbuj ponownie.', en: "Couldn't open the offer. Try again." };

  beforeEach(() => jest.mocked(router.push).mockClear());

  it.each([
    ['online', true],
    ['offline', false],
  ] as const)('is visible %s, as a button', async (_name, connected) => {
    setNetwork({ isConnected: connected, isInternetReachable: connected });
    await renderSettings();
    expect(await screen.findByRole('button', { name: LABEL.pl })).toBeTruthy();
    expect(screen.getByText(TITLE.pl)).toBeTruthy();
  });

  it.each(['pl', 'en'] as const)('reads title and subtitle as one label in %s', async (lang) => {
    await i18n.changeLanguage(lang);
    await renderSettings();
    expect(await screen.findByRole('button', { name: LABEL[lang] })).toBeTruthy();
  });

  it('is at least 56 high, with the AI card radius (D43)', async () => {
    await renderSettings();
    const banner = await screen.findByRole('button', { name: LABEL.pl });
    const style = StyleSheet.flatten(banner.props.style);
    expect(style.minHeight).toBeGreaterThanOrEqual(56);
    expect(style).toMatchObject({ borderRadius: tokens.components.aiCard.radius });
    const frameStyle = StyleSheet.flatten(within(banner).getByTestId('settings-pro-frame').props.style);
    expect(frameStyle).toMatchObject({ borderRadius: tokens.components.aiCard.radius, padding: tokens.components.aiCard.borderWidth });
  });

  // trip-pro step 6b: the banner opens the app's own paywall (a Modal over the screen), never RevenueCat's, never a route.
  it('opens our own paywall on tap, with two plan cards (monthly, yearly) and no navigation', async () => {
    await renderSettings();
    expect(screen.queryByRole('header', { name: 'Travelo PRO' })).toBeNull();
    await fireEvent.press(await screen.findByRole('button', { name: LABEL.pl }));
    expect(await screen.findByRole('header', { name: 'Travelo PRO' })).toBeTruthy();
    expect(screen.getByText('Działa w każdej podróży, którą organizujesz.')).toBeTruthy();
    expect(within(screen.getByTestId('pro-paywall-panel')).getAllByRole('radio').map((node) => node.props.accessibilityLabel)).toEqual([
      'Miesięcznie, 9,99 $, miesięcznie',
      'Rocznie, 79,99 $, 6,67 $ / mies., Najlepsza oferta',
    ]);
    expect(purchasesMock.getOfferings).toHaveBeenCalledTimes(1);
    expect(purchasesUiMock.presentPaywall).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('opens it on top, and "Zamknij" brings Settings back', async () => {
    await renderSettings();
    await fireEvent.press(await screen.findByRole('button', { name: LABEL.pl }));
    await screen.findByRole('header', { name: 'Travelo PRO' });
    await fireEvent.press(screen.getByRole('button', { name: 'Zamknij' }));
    await waitFor(() => expect(screen.queryByRole('header', { name: 'Travelo PRO' })).toBeNull());
    expect(screen.getByRole('button', { name: LABEL.pl })).toBeTruthy();
  });

  it('opens it again after it was closed, with a clean state', async () => {
    await renderSettings();
    const banner = await screen.findByRole('button', { name: LABEL.pl });
    await fireEvent.press(banner);
    await fireEvent.press(await screen.findByRole('radio', { name: /^Miesięcznie/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Zamknij' }));
    await waitFor(() => expect(screen.queryByRole('header', { name: 'Travelo PRO' })).toBeNull());
    await fireEvent.press(screen.getByRole('button', { name: LABEL.pl }));
    expect((await screen.findByRole('radio', { name: /^Rocznie/ })).props.accessibilityState).toMatchObject({ checked: true });
  });

  it('a purchase in it shows the PRO welcome in the same modal, not another screen; "Super!" closes it', async () => {
    await renderSettings();
    await fireEvent.press(await screen.findByRole('button', { name: LABEL.pl }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Kontynuuj' }));
    expect(await screen.findByRole('header', { name: 'Witaj w Travelo PRO' })).toBeTruthy();
    expect(purchasesMock.purchasePackage).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Super!' }));
    await waitFor(() => expect(screen.queryByRole('header', { name: 'Witaj w Travelo PRO' })).toBeNull());
  });

  it('a failed purchase shows its error inside the paywall, not in a snackbar behind it', async () => {
    purchasesMock.purchasePackage.mockRejectedValue(purchasesError(PURCHASES_ERROR_CODE.STORE_PROBLEM_ERROR));
    await renderSettings();
    await fireEvent.press(await screen.findByRole('button', { name: LABEL.pl }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Kontynuuj' }));
    expect(await screen.findByText(/Nie udało się dokończyć zakupu/)).toBeTruthy();
    expect(screen.queryByText(ERROR.pl)).toBeNull();
  });

  it('has no Subscription row for a non-PRO user', async () => {
    await renderSettings();
    await screen.findByRole('button', { name: LABEL.pl });
    expect(screen.queryByText('Subskrypcja')).toBeNull();
  });

  it('is disabled offline with the reason shown, and a press opens nothing', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    await renderSettings();
    const banner = await screen.findByRole('button', { name: LABEL.pl });
    expect(banner.props.accessibilityState).toMatchObject({ disabled: true });
    expect(await findBannerLine('Połącz się z internetem, żeby przejść na PRO.')).toBeTruthy();
    await fireEvent.press(banner);
    expect(screen.queryByRole('header', { name: 'Travelo PRO' })).toBeNull();
    expect(purchasesMock.getOfferings).not.toHaveBeenCalled();
  });

  it('is disabled while the RevenueCat identity is unconfirmed, with no offline reason, and a press opens nothing', async () => {
    mockConfirmed = false;
    await renderSettings();
    const banner = await screen.findByRole('button', { name: LABEL.pl });
    expect(banner.props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.queryByText('Połącz się z internetem, żeby przejść na PRO.')).toBeNull();
    await fireEvent.press(banner);
    expect(screen.queryByRole('header', { name: 'Travelo PRO' })).toBeNull();
    expect(purchasesMock.getOfferings).not.toHaveBeenCalled();
  });

  it('is enabled online, with no offline reason', async () => {
    await renderSettings();
    const banner = await screen.findByRole('button', { name: LABEL.pl });
    expect(banner.props.accessibilityState).not.toMatchObject({ disabled: true });
    expect(screen.queryByText('Połącz się z internetem, żeby przejść na PRO.')).toBeNull();
  });

  it.each(['light', 'dark'] as const)('is drawn like the mockup ai-card in %s mode: 1 dp signature border, AI surface (D43)', async (mode) => {
    mockScheme = mode;
    await renderSettings();
    const banner = await screen.findByRole('button', { name: LABEL.pl });
    const border = within(banner).getByTestId('ai-card-border', hidden);
    expect(border.props.colors).toEqual(aiGradients.signature.colors.map((c) => processColor(c)));
    expect(border.props.locations).toEqual(aiGradients.signature.locations);
    const surface = within(banner).getByTestId('ai-card-surface', hidden);
    expect(surface.props.colors).toEqual(aiGradients.surface[mode].colors.map((c) => processColor(c)));
    expect(surface.props.locations).toEqual(aiGradients.surface[mode].locations);
  });

  it('hides the gradient and the illustration from screen readers', async () => {
    await renderSettings();
    await screen.findByRole('button', { name: LABEL.pl });
    expect(screen.getByTestId('settings-pro-art', hidden).props['aria-hidden']).toBe(true);
  });
});

describe('Settings subscription row for PRO (revenuecat step 4)', () => {
  const ERROR = { pl: 'Nie udało się otworzyć subskrypcji. Spróbuj ponownie.', en: "Couldn't open your subscription. Try again." };
  const ROW = { pl: 'Subskrypcja', en: 'Subscription' };

  beforeEach(() => {
    mockPro = true;
  });

  it('shows no PRO banner', async () => {
    await renderSettings();
    expect(await screen.findByRole('button', { name: ROW.pl })).toBeTruthy();
    expect(screen.queryByText('Przejdź na PRO')).toBeNull();
  });

  it.each(['pl', 'en'] as const)('shows the Subscription row first in card A in %s', async (lang) => {
    await i18n.changeLanguage(lang);
    await renderSettings();
    await screen.findByRole('button', { name: ROW[lang] });
    const rows = screen.getAllByTestId('settings-row');
    expect(within(rows[0]).getByText(ROW[lang])).toBeTruthy();
    expect(within(rows[1]).getByText(lang === 'pl' ? 'Edytuj profil' : 'Edit profile')).toBeTruthy();
  });

  it('opens the customer center on tap', async () => {
    await renderSettings();
    await fireEvent.press(await screen.findByRole('button', { name: ROW.pl }));
    await waitFor(() => expect(purchasesUiMock.presentCustomerCenter).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(ERROR.pl)).toBeNull();
  });

  it.each(['pl', 'en'] as const)('shows the error snackbar when the customer center rejects in %s', async (lang) => {
    await i18n.changeLanguage(lang);
    purchasesUiMock.presentCustomerCenter.mockRejectedValue(new Error('boom'));
    await renderSettings();
    await fireEvent.press(await screen.findByRole('button', { name: ROW[lang] }));
    expect(await screen.findByText(ERROR[lang])).toBeTruthy();
  });

  it('is disabled offline with the reason shown, and a press opens nothing', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    await renderSettings();
    const row = await screen.findByRole('button', { name: ROW.pl });
    expect(row.props.accessibilityState).toMatchObject({ disabled: true });
    expect(await findBannerLine('Połącz się z internetem, żeby zarządzać subskrypcją.')).toBeTruthy();
    await fireEvent.press(row);
    expect(purchasesUiMock.presentCustomerCenter).not.toHaveBeenCalled();
  });

  it('is disabled while the RevenueCat identity is unconfirmed, without the offline reason, and a press opens nothing', async () => {
    mockConfirmed = false;
    await renderSettings();
    const row = await screen.findByRole('button', { name: ROW.pl });
    expect(row.props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.queryByText('Połącz się z internetem, żeby zarządzać subskrypcją.')).toBeNull();
    await fireEvent.press(row);
    expect(purchasesUiMock.presentCustomerCenter).not.toHaveBeenCalled();
  });

  it('shows the offline reason in English', async () => {
    await i18n.changeLanguage('en');
    setNetwork({ isConnected: false, isInternetReachable: false });
    await renderSettings();
    expect(await findBannerLine('Connect to the internet to manage your subscription.')).toBeTruthy();
  });
});

describe('Settings chart style row (trip-spend-chart step 4)', () => {
  it.each([
    ['pl', 'Wykres budżetu', 'Liniowy', 'Słupkowy'],
    ['en', 'Budget chart', 'Line', 'Bar'],
  ] as const)('shows the current style and shows the picked one in %s', async (lang, label, current, picked) => {
    await i18n.changeLanguage(lang);
    await renderSettings();
    const row = await screen.findByRole('button', { name: `${label}, ${current}` });
    await fireEvent.press(row);
    await fireEvent.press(await screen.findByRole('radio', { name: picked }));
    expect(await screen.findByRole('button', { name: `${label}, ${picked}` })).toBeTruthy();
  });
});

describe('Settings language picker (indonesian step 4)', () => {
  const rowName = (label: string, value: string) => ({ name: `${label}, ${value}` });
  const openSheet = async (label = 'Język', value = 'Systemowy') => {
    await fireEvent.press(await screen.findByRole('button', rowName(label, value)));
    const group = await screen.findByLabelText(label);
    expect(group.props.accessibilityRole).toBe('radiogroup');
    return group;
  };
  const closed = () => waitFor(() => expect(screen.queryByRole('radio', { name: 'Polski' })).toBeNull());

  beforeEach(() => {
    mockLanguage = 'system';
    jest.mocked(Haptics.selectionAsync).mockClear();
  });

  it('shows the current language as the row value', async () => {
    mockLanguage = 'pl';
    await renderSettings();
    expect(await screen.findByRole('button', rowName('Język', 'Polski'))).toBeTruthy();
  });

  it('lists the four options with the current one checked, and no check on the others', async () => {
    await renderSettings();
    const group = await openSheet();
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((r) => r.props.accessibilityLabel)).toEqual(['Systemowy', 'Polski', 'English', 'Bahasa Indonesia']);
    expect(radios.map((r) => r.props.accessibilityState.checked)).toEqual([true, false, false, false]);
    expect(within(group).getAllByTestId('language-check', hidden)).toHaveLength(1);
    for (const radio of radios) expect(StyleSheet.flatten(radio.props.style)).toMatchObject({ minHeight: tokens.components.listRow.minHeight });
  });

  it('chooses Bahasa Indonesia: saves id, switches the language at once, closes the sheet and gives a selection haptic', async () => {
    await renderSettings();
    const group = await openSheet();
    await fireEvent.press(within(group).getByRole('radio', { name: 'Bahasa Indonesia' }));
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    expect(readLanguagePreference()).toBe('id');
    expect(i18n.language).toBe('id');
    expect(await screen.findByRole('button', rowName('Bahasa', 'Bahasa Indonesia'))).toBeTruthy();
    await closed();
  });

  it('chooses System again after another language', async () => {
    mockLanguage = 'en';
    await i18n.changeLanguage('en');
    await renderSettings();
    const group = await openSheet('Language', 'English');
    await fireEvent.press(within(group).getByRole('radio', { name: 'System' }));
    expect(readLanguagePreference()).toBe('system');
    await closed();
  });

  it('keeps the sheet text in the language it was opened in while the screen behind switches', async () => {
    await renderSettings();
    const group = await openSheet();
    await fireEvent.press(within(group).getByRole('radio', { name: 'English' }));
    expect(i18n.language).toBe('en');
    expect(await screen.findByRole('button', { name: 'Language, English' })).toBeTruthy();
    const closing = mockSheetProps.filter((p) => !p.visible && p.children.props.accessibilityLabel).at(-1)!;
    expect(closing.title).toBe('Język');
    expect(closing.children.props.accessibilityLabel).toBe('Język');
    expect(closing.children.props.children[0].props.label).toBe('Systemowy');
    await fireEvent.press(await screen.findByRole('button', { name: 'Language, English' }));
    const reopened = await screen.findByLabelText('Language');
    expect(within(reopened).getAllByRole('radio')[0].props.accessibilityLabel).toBe('System');
    expect(screen.getByRole('header', { name: 'Language' })).toBeTruthy();
  });

  it('caps the row value at 40 % and right-aligns it, so only the value wraps', async () => {
    await i18n.changeLanguage('id');
    await renderSettings();
    const row = await screen.findByRole('button', rowName('Bahasa', 'Sistem'));
    const label = within(row).getByText('Bahasa');
    expect(StyleSheet.flatten(label.parent!.props.style)).toMatchObject({ flex: 1 });
    const value = within(row).getByText('Sistem');
    expect(StyleSheet.flatten(value.props.style)).toMatchObject({ maxWidth: '40%', textAlign: 'right' });
  });

  it('lays the option text flush with the sheet title', async () => {
    await renderSettings();
    const group = await openSheet();
    const radio = within(group).getByRole('radio', { name: 'Polski' });
    expect(StyleSheet.flatten(radio.props.style)).toMatchObject({ borderRadius: tokens.radii.md });
    expect(StyleSheet.flatten(radio.props.style).paddingHorizontal).toBeUndefined();
  });

  it('only closes the sheet when the selected row is tapped', async () => {
    await renderSettings();
    const group = await openSheet();
    await fireEvent.press(within(group).getByRole('radio', { name: 'Systemowy' }));
    expect(readLanguagePreference()).toBe('system');
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    await closed();
    expect(screen.queryByLabelText('Język')).toBeNull();
  });
});

describe('Settings Alpine layout (alpine-redesign step 21, D44-D47)', () => {
  it.each([
    ['light', lightTheme],
    ['dark', darkTheme],
  ] as const)('shows the section labels as headers in %s mode', async (mode, theme) => {
    mockScheme = mode;
    await renderSettings();
    for (const name of ['Preferencje', 'Prawne i informacje o aplikacji']) {
      const header = await screen.findByRole('header', { name });
      expect(StyleSheet.flatten(header.props.style)).toMatchObject({ color: theme.textSecondary, ...tokens.typography.scale.label });
    }
  });

  it('labels the sections in English', async () => {
    await i18n.changeLanguage('en');
    await renderSettings();
    expect(await screen.findByRole('header', { name: 'Preferences' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Legal & app info' })).toBeTruthy();
  });

  it('shows theme as an in-row switch with System first, and language as a row that opens a sheet (D44)', async () => {
    await renderSettings();
    const theme = await screen.findByLabelText('Motyw');
    expect(within(theme).getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual(['Systemowy', 'Jasny', 'Ciemny']);
    expect(theme.props.accessibilityRole).toBe('radiogroup');
    expect(screen.queryByRole('radiogroup', { name: 'Język' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Motyw/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Język, Systemowy' })).toBeTruthy();
  });

  it.each([
    ['light', lightTheme],
    ['dark', darkTheme],
  ] as const)('shows "Mapy offline" greyed, disabled and not pressable, with "Wkrótce" in %s mode (D45)', async (mode, theme) => {
    mockScheme = mode;
    await renderSettings();
    const row = await screen.findByLabelText('Mapy offline i zapisane podróże, Wkrótce');
    expect(row.props.accessibilityState).toMatchObject({ disabled: true });
    expect(row.props.onPress).toBeUndefined();
    expect(screen.queryByRole('button', { name: /Mapy offline/ })).toBeNull();
    expect(StyleSheet.flatten(screen.getByText('Mapy offline i zapisane podróże').props.style).color).toBe(theme.textTertiary);
    expect(StyleSheet.flatten(screen.getByText('Wkrótce').props.style).color).toBe(theme.textSecondary);
  });

  it.each([
    ['pl', 'Język', 'Systemowy'],
    ['en', 'Language', 'System'],
  ] as const)('names the languages natively in %s, only "System" is translated (D52)', async (lang, group, system) => {
    await i18n.changeLanguage(lang);
    await renderSettings();
    await fireEvent.press(await screen.findByRole('button', { name: `${group}, ${system}` }));
    const language = await screen.findByLabelText(group);
    expect(within(language).getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual([system, 'Polski', 'English', 'Bahasa Indonesia']);
  });

  it('shows "Mapy offline" in English', async () => {
    await i18n.changeLanguage('en');
    await renderSettings();
    expect(await screen.findByLabelText('Offline maps & cached trips, Coming soon')).toBeTruthy();
  });

  it.each([
    ['light', lightTheme],
    ['dark', darkTheme],
  ] as const)('signs out with a secondary button and keeps "Usuń konto" red with its caption in %s mode (D46)', async (mode, theme) => {
    mockScheme = mode;
    await renderSettings();
    await screen.findByText('kacper');
    const signOut = screen.getByRole('button', { name: 'Wyloguj się' });
    expect(StyleSheet.flatten(signOut.props.style).backgroundColor).toBe(theme.surfaceSecondary);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Usuń konto' })).toBeEnabled());
    expect(StyleSheet.flatten(screen.getByRole('button', { name: 'Usuń konto' }).props.style).backgroundColor).toBe(semantic.error[mode]);
    const caption = screen.getByText('Usuwa konto i podróże, które organizujesz. Najpierw potwierdzisz.');
    expect(StyleSheet.flatten(caption.props.style)).toMatchObject({ color: theme.textSecondary, ...tokens.typography.scale.caption });
  });

  it('uses the Alpine canvas in dark mode', async () => {
    mockScheme = 'dark';
    await renderSettings();
    expect(screen.getByTestId('settings-screen')).toHaveStyle({ backgroundColor: darkTheme.background });
  });
});

describe('Settings groups as grouped cards (ui-polish-motion U4)', () => {
  it('draws every group on surfaceSecondary with no border and the card radius', async () => {
    await renderSettings();
    const groups = await screen.findAllByTestId('settings-group', hidden);
    expect(groups.length).toBeGreaterThan(0);
    for (const group of groups) {
      const style = StyleSheet.flatten(group.props.style);
      expect(style.backgroundColor).toBe(lightTheme.surfaceSecondary);
      expect(style.borderWidth ?? 0).toBe(0);
      expect(style.borderRadius).toBe(tokens.components.card.radius);
      expect(style.overflow).toBe('hidden');
    }
  });

  it('shows a pressed row on surfaceTertiary', async () => {
    await renderSettings();
    const button = (await screen.findAllByRole('button')).find((b) => within(b).queryByTestId('settings-row') !== null);
    if (!button) throw new Error('no pressable settings row');
    // Pressable keeps `pressed` in Pressability, which reacts to responder events, not to an onPressIn prop.
    await fireEvent(button, 'responderGrant', { nativeEvent: { timestamp: 0, pageX: 0, pageY: 0, touches: [], changedTouches: [] }, persist: jest.fn() });
    const pressed = within(button).getByTestId('settings-row');
    expect(StyleSheet.flatten(pressed.props.style).backgroundColor).toBe(lightTheme.surfaceTertiary);
  });
});

describe('Settings press motion, arrow contrast & focus rings (step 2c)', () => {
  it('scales a pressed settings row by motion.press.card', async () => {
    await renderSettings();
    const button = (await screen.findAllByRole('button')).find((b) => within(b).queryByTestId('settings-row') !== null);
    if (!button) throw new Error('no pressable settings row');
    await fireEvent(button, 'pressIn');
    expect(mockPressIn).toHaveBeenLastCalledWith(tokens.motion.press.card);
  });

  it('scales ProBanner on pressIn via usePressScale(motion.press.card)', async () => {
    await renderSettings();
    mockPressIn.mockClear();
    const banner = await screen.findByRole('button', { name: 'Przejdź na PRO. Więcej możliwości w Travelo' });
    await fireEvent(banner, 'pressIn');
    expect(mockPressIn).toHaveBeenLastCalledWith(tokens.motion.press.card);
  });

  it.each([
    ['light', lightTheme],
    ['dark', darkTheme],
  ] as const)('draws settings-row-arrow on theme.surface in %s mode so it contrasts against surfaceSecondary', async (mode, theme) => {
    mockScheme = mode;
    await renderSettings();
    const pills = await screen.findAllByTestId('settings-row-arrow', hidden);
    expect(pills.length).toBeGreaterThan(0);
    for (const pill of pills) {
      expect(StyleSheet.flatten(pill.props.style).backgroundColor).toBe(theme.surface);
    }
  });

  it('tints the trailing ArrowRight with textTertiary on a disabled pressable row and icon on enabled rows', async () => {
    mockPro = true;
    setNetwork({ isConnected: false, isInternetReachable: false });
    await renderSettings();
    const disabledRow = await screen.findByRole('button', { name: 'Subskrypcja' });
    const enabledRow = screen.getByRole('button', { name: 'Edytuj profil' });
    const disabledArrow = within(disabledRow).getByTestId('settings-row-arrow-icon', hidden);
    const enabledArrow = within(enabledRow).getByTestId('settings-row-arrow-icon', hidden);
    expect(disabledArrow.props.stroke).toBe(lightTheme.textTertiary);
    expect(enabledArrow.props.stroke).toBe(lightTheme.icon);
  });

  it('shows focus rings on SettingsRow and ProBanner when focused and clears on blur', async () => {
    await renderSettings();
    const row = await screen.findByRole('button', { name: 'Edytuj profil' });
    const banner = screen.getByRole('button', { name: 'Przejdź na PRO. Więcej możliwości w Travelo' });

    expect(row).not.toHaveStyle({ outlineWidth: tokens.focusRing.width });
    await fireEvent(row, 'focus');
    expect(row).toHaveStyle({ outlineWidth: tokens.focusRing.width, outlineColor: semantic.info.light });
    await fireEvent(row, 'blur');
    expect(row).not.toHaveStyle({ outlineWidth: tokens.focusRing.width });

    expect(banner).not.toHaveStyle({ outlineWidth: tokens.focusRing.width });
    await fireEvent(banner, 'focus');
    expect(banner).toHaveStyle({ outlineWidth: tokens.focusRing.width, outlineColor: semantic.info.light });
    await fireEvent(banner, 'blur');
    expect(banner).not.toHaveStyle({ outlineWidth: tokens.focusRing.width });
  });
});

describe('Settings sign-out that fails', () => {
  const FAILED = { pl: 'Nie udało się wylogować. Spróbuj ponownie.', en: "Couldn't sign out. Try again." };
  const BUTTON = { pl: ['Wyloguj się', 'Wyloguj'], en: ['Sign out', 'Sign out'] };

  async function signOut(lang: 'pl' | 'en') {
    await fireEvent.press(await screen.findByRole('button', { name: BUTTON[lang][0] }));
    const confirm = await screen.findAllByRole('button', { name: BUTTON[lang][1] });
    await fireEvent.press(confirm[confirm.length - 1]);
  }

  it.each(['pl', 'en'] as const)('says so in %s, to screen readers too, and can be tried again while the session survives', async (lang) => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await i18n.changeLanguage(lang);
    session.signOut.mockRejectedValue(new Error('network request failed'));
    await renderSettings();
    await signOut(lang);
    expect(await screen.findByText(FAILED[lang])).toBeTruthy();
    expect(announce).toHaveBeenCalledWith(FAILED[lang]);
    expect(screen.getByRole('button', { name: BUTTON[lang][0] }).props.accessibilityState).toMatchObject({ disabled: false });
    expect(session.clearUserData).not.toHaveBeenCalled();
    announce.mockRestore();
  });

  afterEach(() => jest.useRealTimers());

  async function failWithFakeTimers() {
    session.signOut.mockRejectedValue(new Error('network request failed'));
    await renderSettings();
    await screen.findByRole('button', { name: BUTTON.pl[0] });
    jest.useFakeTimers();
    await signOut('pl');
    await act(() => jest.advanceTimersByTimeAsync(0));
    expect(screen.getByText(FAILED.pl)).toBeTruthy();
  }
  const passSnackbar = () => act(() => jest.advanceTimersByTimeAsync(tokens.components.snackbar.duration));

  it('hides the error after the snackbar duration', async () => {
    await failWithFakeTimers();
    await passSnackbar();
    await passSnackbar();
    expect(screen.queryByText(FAILED.pl)).toBeNull();
  });

  it('keeps a message that arrives behind the error and shows it next', async () => {
    // The paywall is the app's own now (no snackbar); the second message comes from the Customer Center row of a subscriber.
    const PAYWALL = 'Nie udało się otworzyć subskrypcji. Spróbuj ponownie.';
    mockPro = true;
    purchasesUiMock.presentCustomerCenter.mockRejectedValue(new Error('boom'));
    await failWithFakeTimers();
    await fireEvent.press(screen.getByRole('button', { name: 'Subskrypcja' }));
    await act(() => jest.advanceTimersByTimeAsync(0));
    expect(screen.queryByText(PAYWALL)).toBeNull();
    await passSnackbar();
    expect(screen.getByText(PAYWALL)).toBeTruthy();
    await passSnackbar();
    await passSnackbar();
    expect(screen.queryByText(PAYWALL)).toBeNull();
  });

  it('says nothing when the request fails after the session has ended', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear();
    session.holdClear();
    // As the real source does: the listener hears of the removed session one timer later, the rejection comes first.
    session.signOut.mockImplementation(async () => {
      setTimeout(() => session.emit({ type: 'signedOut' }), 0);
      throw new Error('network request failed');
    });
    await renderSettings();
    await signOut('pl');
    await waitFor(() => expect(session.clearUserData).toHaveBeenCalled());
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.queryByText(FAILED.pl)).toBeNull();
    expect(announce).not.toHaveBeenCalledWith(FAILED.pl);
    announce.mockRestore();
  });
});
