import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { FriendCodeLimitError, ServerUnreachableError } from '@/data/errors';
import { useFriendLookup } from '@/hooks/useFriendLookup';
import { useMyProfile } from '@/hooks/useProfile';
import i18n from '@/i18n';
import type { FoundFriend } from '@/schemas';
import { setNetwork } from '@/test/mock-network';

import { FriendCodeSheet } from '../FriendCodeSheet';

// The lookup and the own profile are faked here; the status rules themselves are tested in friend-code.test.ts.
jest.mock('@/hooks/useFriendLookup', () => ({ useFriendLookup: jest.fn() }));
jest.mock('@/hooks/useProfile', () => ({ useMyProfile: jest.fn() }));
jest.mock('expo-clipboard', () => ({ getStringAsync: jest.fn(), setStringAsync: jest.fn() }));

const OWN_CODE = 'K7PQ2D';
const OLA_CODE = '5ZMRX8';
const OLA: FoundFriend = { username: 'ola_b', interests: ['museums', 'beaches'] };
type Lookup = { data: FoundFriend | null | undefined; error: unknown; isError: boolean };
const PENDING: Lookup = { data: undefined, error: null, isError: false };

// What the server answers per code; a code that is not listed is still being checked.
let answers: Record<string, Lookup> = {};
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

type Props = Partial<React.ComponentProps<typeof FriendCodeSheet>>;
const sheet = ({ visible = true, takenCodes = [], ...rest }: Props = {}) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <FriendCodeSheet visible={visible} takenCodes={takenCodes} onFound={jest.fn()} onClose={jest.fn()} {...rest} />
  </SafeAreaProvider>
);

const field = () => screen.getByLabelText('Kod znajomego');
const type = (text: string) => fireEvent.changeText(field(), text);
const addButton = () => screen.getByRole('button', { name: 'Dodaj znajomego' });
const lookupCodes = () => jest.mocked(useFriendLookup).mock.calls.map(([code]) => code);

// The first render of a Modal loads react-native's lazy modules and is slow; pay it once, with its own timeout.
beforeAll(async () => {
  jest.mocked(useFriendLookup).mockReturnValue(PENDING as never);
  jest.mocked(useMyProfile).mockReturnValue({ data: undefined } as never);
  await render(sheet());
  screen.unmount();
}, 60_000);

beforeEach(async () => {
  await i18n.changeLanguage('pl');
  answers = {};
  jest.mocked(useFriendLookup).mockReset().mockImplementation(((code: string | null) => (code === null ? PENDING : (answers[code] ?? PENDING))) as never);
  jest.mocked(useMyProfile).mockReturnValue({ data: { profile: { friendCode: OWN_CODE } } } as never);
  jest.mocked(Clipboard.getStringAsync).mockReset().mockResolvedValue('');
});
afterEach(() => jest.restoreAllMocks());

describe('FriendCodeSheet (friends-edit step 5, reference 3-code.png)', () => {
  it('renders nothing while hidden', async () => {
    await render(sheet({ visible: false }));
    expect(screen.queryByText('Dodaj przez kod znajomego')).toBeNull();
  });

  describe('at rest', () => {
    it('has a title, says where the friend finds the code, and has one big code field, a Paste button and a disabled Add friend', async () => {
      await render(sheet());
      expect(screen.getByRole('header', { name: 'Dodaj przez kod znajomego' })).toBeTruthy();
      expect(screen.getByText('Poproś znajomego o kod. Jest w Travelo, w zakładce Profil.')).toBeTruthy();
      expect(field().props.value).toBe('');
      expect(screen.getByText('6 znaków: litery i cyfry')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Wklej kod ze schowka' })).toBeEnabled();
      expect(addButton()).toBeDisabled();
    });

    it('the field is uppercased, 6 characters, no autocorrect, on the keyboard that does not compose (D40)', async () => {
      await render(sheet());
      expect(field().props).toMatchObject({ maxLength: 6, autoCapitalize: 'characters', autoCorrect: false, keyboardType: 'visible-password' });
      await type('5zmrx8');
      expect(field().props.value).toBe('5ZMRX8');
    });

    it('the Paste button is a 48dp target at least', async () => {
      await render(sheet());
      const target = screen.getByRole('button', { name: 'Wklej kod ze schowka' });
      const { height, minHeight } = StyleSheet.flatten(target.props.style) ?? {};
      const slop = (target.props.hitSlop?.top ?? 0) + (target.props.hitSlop?.bottom ?? 0);
      expect(Math.max(Number(height ?? 0), Number(minHeight ?? 0)) + slop).toBeGreaterThanOrEqual(48);
    });

    it('the field can shrink and the Paste pill cannot, so Paste stays inside the box', async () => {
      await render(sheet());
      expect(StyleSheet.flatten(field().props.style).minWidth).toBe(0);
      expect(StyleSheet.flatten(screen.getByRole('button', { name: 'Wklej kod ze schowka' }).props.style).flexShrink).toBe(0);
    });

    it('typing an incomplete code asks nothing of the server and stays quiet, with the button off', async () => {
      await render(sheet());
      await type('5ZMRX');
      expect(lookupCodes().every((code) => code === null)).toBe(true);
      expect(screen.getByText('6 znaków: litery i cyfry')).toBeTruthy();
      expect(addButton()).toBeDisabled();
    });
  });

  describe('status under the field, never a full-screen error (D2)', () => {
    const noFullScreenError = () => expect(screen.queryByTestId('error-modal')).toBeNull();

    it('checking: says so, politely announced, with the button off', async () => {
      await render(sheet());
      await type(OLA_CODE);
      const checking = screen.getByLabelText('Sprawdzam kod…');
      expect(checking.props.accessibilityLiveRegion).toBe('polite');
      expect(lookupCodes()).toContain(OLA_CODE);
      expect(addButton()).toBeDisabled();
    });

    it('found: shows the friend\'s nick and turns Add friend on; nothing is added before it is pressed', async () => {
      answers[OLA_CODE] = { data: OLA, error: null, isError: false };
      const onFound = jest.fn();
      await render(sheet({ onFound }));
      await type(OLA_CODE);
      expect(screen.getByText('Znaleziono: ola_b')).toBeTruthy();
      expect(addButton()).toBeEnabled();
      expect(onFound).not.toHaveBeenCalled();
      await fireEvent.press(addButton());
      expect(onFound).toHaveBeenCalledTimes(1);
      expect(onFound).toHaveBeenCalledWith(OLA_CODE, OLA);
    });

    it('found, then the code is edited: the nick goes away and Add friend turns off again', async () => {
      answers[OLA_CODE] = { data: OLA, error: null, isError: false };
      await render(sheet());
      await type(OLA_CODE);
      expect(addButton()).toBeEnabled();
      await type('5ZMRX');
      expect(screen.queryByText('Znaleziono: ola_b')).toBeNull();
      expect(addButton()).toBeDisabled();
    });

    it('nobody has the code', async () => {
      answers[OLA_CODE] = { data: null, error: null, isError: false };
      await render(sheet());
      await type(OLA_CODE);
      expect(screen.getByText('Nie ma użytkownika z tym kodem.')).toBeTruthy();
      expect(addButton()).toBeDisabled();
      noFullScreenError();
    });

    it('look-alike letters: no such user, without asking the server', async () => {
      await render(sheet());
      await type('ABCDE0');
      expect(screen.getByText('Nie ma użytkownika z tym kodem.')).toBeTruthy();
      expect(lookupCodes().every((code) => code === null)).toBe(true);
    });

    it('the own code, without asking the server', async () => {
      await render(sheet());
      await type(OWN_CODE.toLowerCase());
      expect(screen.getByText('To Twój kod.')).toBeTruthy();
      expect(lookupCodes().every((code) => code === null)).toBe(true);
      expect(addButton()).toBeDisabled();
      noFullScreenError();
    });

    it('a friend that is already added, without asking the server', async () => {
      await render(sheet({ takenCodes: [OLA_CODE] }));
      await type(OLA_CODE);
      expect(screen.getByText('Ten znajomy jest już dodany.')).toBeTruthy();
      expect(lookupCodes().every((code) => code === null)).toBe(true);
      expect(addButton()).toBeDisabled();
    });

    it('the server cannot be reached: asks to connect', async () => {
      answers[OLA_CODE] = { data: undefined, error: new ServerUnreachableError('offline'), isError: true };
      await render(sheet());
      await type(OLA_CODE);
      expect(screen.getByText('Połącz się z internetem, żeby sprawdzić kod.')).toBeTruthy();
      expect(addButton()).toBeDisabled();
      noFullScreenError();
    });

    it('any other failure: says the check failed and to try again', async () => {
      answers[OLA_CODE] = { data: undefined, error: new Error('boom'), isError: true };
      await render(sheet());
      await type(OLA_CODE);
      expect(screen.getByText('Nie udało się sprawdzić kodu. Spróbuj ponownie.')).toBeTruthy();
      expect(addButton()).toBeDisabled();
      noFullScreenError();
    });

    it('the daily limit: an alert under the field, with the button off', async () => {
      answers[OLA_CODE] = { data: undefined, error: new FriendCodeLimitError('limit'), isError: true };
      await render(sheet());
      await type(OLA_CODE);
      const message = screen.getByText(/Dzisiejszy limit wyszukiwania kodów został wykorzystany\. Zamknij to okno i wpisz imię albo spróbuj jutro\./);
      expect(message.props.accessibilityRole).toBe('alert');
      expect(screen.queryByText('Nie udało się sprawdzić kodu. Spróbuj ponownie.')).toBeNull();
      expect(addButton()).toBeDisabled();
      noFullScreenError();
    });

    it('offline: the field and Paste are off and it says to connect, calmly while nothing is typed', async () => {
      setNetwork({ isConnected: false, isInternetReachable: false });
      await render(sheet());
      expect(screen.getByText('Połącz się z internetem, żeby sprawdzić kod.')).toBeTruthy();
      expect(field().props.editable).toBe(false);
      expect(screen.getByRole('button', { name: 'Wklej kod ze schowka' })).toBeDisabled();
      expect(addButton()).toBeDisabled();
      expect(lookupCodes().every((code) => code === null)).toBe(true);
      await act(async () => setNetwork({ isConnected: true, isInternetReachable: true }));
      expect(field().props.editable).not.toBe(false);
      expect(screen.queryByText('Połącz się z internetem, żeby sprawdzić kod.')).toBeNull();
    });

    it('going offline after typing turns Add friend off even for a code that was found', async () => {
      answers[OLA_CODE] = { data: OLA, error: null, isError: false };
      await render(sheet());
      await type(OLA_CODE);
      expect(addButton()).toBeEnabled();
      await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
      expect(screen.getByText('Połącz się z internetem, żeby sprawdzić kod.')).toBeTruthy();
      expect(addButton()).toBeDisabled();
    });
  });

  describe('Paste', () => {
    it('puts a copied code in the field, trimmed and uppercased, and checks it', async () => {
      jest.mocked(Clipboard.getStringAsync).mockResolvedValue('  5zmrx8\n');
      await render(sheet());
      await fireEvent.press(screen.getByRole('button', { name: 'Wklej kod ze schowka' }));
      await waitFor(() => expect(field().props.value).toBe('5ZMRX8'));
      expect(lookupCodes()).toContain(OLA_CODE);
    });

    it('treats anything that is not a code as typed text: cut to 6 characters and judged like typing', async () => {
      jest.mocked(Clipboard.getStringAsync).mockResolvedValue(' ab-cd?ef ');
      await render(sheet());
      await fireEvent.press(screen.getByRole('button', { name: 'Wklej kod ze schowka' }));
      await waitFor(() => expect(field().props.value).toBe('AB-CD?'));
      expect(screen.getByText('Nie ma użytkownika z tym kodem.')).toBeTruthy();
      expect(addButton()).toBeDisabled();
    });

    it('an empty clipboard changes nothing and shows no error', async () => {
      await render(sheet());
      await type('5ZM');
      await fireEvent.press(screen.getByRole('button', { name: 'Wklej kod ze schowka' }));
      await waitFor(() => expect(Clipboard.getStringAsync).toHaveBeenCalled());
      expect(field().props.value).toBe('5ZM');
      expect(screen.getByText('6 znaków: litery i cyfry')).toBeTruthy();
    });

    // Step 7b D: a clipboard read that answers late must not overwrite newer input.
    describe('a late clipboard answer', () => {
      const PASTE = { name: 'Wklej kod ze schowka' };
      /** A clipboard whose answers the test gives, one per tap. */
      function slowClipboard() {
        const answers: ((text: string) => void)[] = [];
        jest.mocked(Clipboard.getStringAsync).mockImplementation(() => new Promise<string>((resolve) => answers.push(resolve)));
        return answers;
      }

      it('is ignored when the user typed since the tap', async () => {
        const answers = slowClipboard();
        await render(sheet());
        await fireEvent.press(screen.getByRole('button', PASTE));
        await type('AB');
        await act(async () => answers[0]('5ZMRX8'));
        expect(field().props.value).toBe('AB');
      });

      it('is ignored when a newer paste was tapped, which still works', async () => {
        const answers = slowClipboard();
        await render(sheet());
        await fireEvent.press(screen.getByRole('button', PASTE));
        await fireEvent.press(screen.getByRole('button', PASTE));
        await act(async () => answers[0]('AAAAAA'));
        expect(field().props.value).toBe('');
        await act(async () => answers[1]('5ZMRX8'));
        expect(field().props.value).toBe('5ZMRX8');
      });

      it('is ignored when the sheet was closed, also if it was opened again since', async () => {
        const answers = slowClipboard();
        const view = await render(sheet());
        await fireEvent.press(screen.getByRole('button', PASTE));
        await view.rerender(sheet({ visible: false }));
        await view.rerender(sheet({ visible: true }));
        await waitFor(() => expect(field().props.value).toBe(''));
        await act(async () => answers[0]('5ZMRX8'));
        expect(field().props.value).toBe('');
      });
    });

    it('a clipboard that cannot be read changes nothing and shows no error', async () => {
      jest.mocked(Clipboard.getStringAsync).mockRejectedValue(new Error('no access'));
      await render(sheet());
      await fireEvent.press(screen.getByRole('button', { name: 'Wklej kod ze schowka' }));
      await waitFor(() => expect(Clipboard.getStringAsync).toHaveBeenCalled());
      expect(field().props.value).toBe('');
      expect(screen.getByText('6 znaków: litery i cyfry')).toBeTruthy();
    });
  });

  describe('opening and closing', () => {
    it('the text and the result are cleared every time the sheet opens', async () => {
      answers[OLA_CODE] = { data: OLA, error: null, isError: false };
      const view = await render(sheet());
      await type(OLA_CODE);
      expect(addButton()).toBeEnabled();
      await view.rerender(sheet({ visible: false }));
      await view.rerender(sheet({ visible: true }));
      expect(field().props.value).toBe('');
      expect(screen.queryByText('Znaleziono: ola_b')).toBeNull();
      expect(addButton()).toBeDisabled();
    });

    it('the close button calls onClose and the sheet dismissal reports onDismissed', async () => {
      const onClose = jest.fn();
      const onDismissed = jest.fn();
      await render(sheet({ onClose, onDismissed }));
      await fireEvent.press(screen.getByRole('button', { name: 'Zamknij' }));
      expect(onClose).toHaveBeenCalledTimes(1);
      await fireEvent(screen.getByTestId('bottom-sheet-modal'), 'dismiss');
      expect(onDismissed).toHaveBeenCalledTimes(1);
    });

    it('speaks English', async () => {
      await i18n.changeLanguage('en');
      answers[OLA_CODE] = { data: OLA, error: null, isError: false };
      await render(sheet());
      expect(screen.getByRole('header', { name: 'Add with a friend code' })).toBeTruthy();
      expect(screen.getByText("Ask your friend for the code. It's in Travelo, on their Profile tab.")).toBeTruthy();
      expect(screen.getByText('6 letters and numbers')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Paste code from clipboard' })).toBeTruthy();
      await fireEvent.changeText(screen.getByLabelText('Friend code'), OLA_CODE);
      expect(screen.getByText('Found: ola_b')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Add friend' })).toBeEnabled();
    });
  });
});
