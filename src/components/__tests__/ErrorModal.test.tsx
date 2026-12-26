import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ErrorModal } from '@/components/ErrorModal';
import { darkTheme, lightTheme } from '@/theme/theme';

let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const TITLE = 'Nie dodamy Ani do podróży';
const MESSAGE = 'Ania ma 3 wydatki.\nUsuń je albo przypisz komuś innemu.';

type Props = Partial<React.ComponentProps<typeof ErrorModal>>;
function modal({ visible = true, ...rest }: Props = {}) {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <ErrorModal testID="error-modal" visible={visible} title={TITLE} message={MESSAGE} actionLabel="Rozumiem" onAction={jest.fn()} {...rest} />
    </SafeAreaProvider>
  );
}

// The first render of a Modal loads react-native's lazy modules and is slow; pay it once, with its own timeout.
beforeAll(async () => {
  await render(modal());
  screen.unmount();
}, 60_000);

beforeEach(() => {
  mockScheme = 'light';
});
afterEach(() => jest.restoreAllMocks());

describe('ErrorModal (friends-edit D2: a full-screen error says what failed and why)', () => {
  it('renders nothing while hidden', async () => {
    await render(modal({ visible: false }));
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(screen.queryByText('Rozumiem')).toBeNull();
  });

  it('says what failed (title as a header) and why (every line of the message)', async () => {
    await render(modal());
    expect(screen.getByRole('header', { name: TITLE })).toBeTruthy();
    expect(screen.getByText(MESSAGE)).toBeTruthy();
  });

  it('has one primary button, which runs onAction, and no second one by default', async () => {
    const onAction = jest.fn();
    await render(modal({ onAction }));
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Rozumiem' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('shows a second text button only when both onClose and closeLabel are given', async () => {
    const onClose = jest.fn();
    const view = await render(modal({ onClose }));
    expect(screen.getAllByRole('button')).toHaveLength(1); // onClose alone: no button
    await view.rerender(modal({ closeLabel: 'Anuluj' }));
    expect(screen.queryByText('Anuluj')).toBeNull(); // closeLabel alone: no button
    await view.rerender(modal({ onClose, closeLabel: 'Anuluj' }));
    expect(screen.getAllByRole('button')).toHaveLength(2);
    await fireEvent.press(screen.getByRole('button', { name: 'Anuluj' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('the Android back button runs onClose, or onAction when there is no onClose', async () => {
    const onAction = jest.fn();
    const onClose = jest.fn();
    const view = await render(modal({ onAction }));
    await fireEvent(screen.getByTestId('error-modal'), 'requestClose');
    expect(onAction).toHaveBeenCalledTimes(1);
    await view.rerender(modal({ onAction, onClose }));
    await fireEvent(screen.getByTestId('error-modal'), 'requestClose');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('announces the title and the message to screen readers when it opens, not while hidden', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear();
    const view = await render(modal({ visible: false }));
    expect(announce).not.toHaveBeenCalled();
    await view.rerender(modal());
    expect(announce).toHaveBeenCalledTimes(1);
    const said = String(announce.mock.calls[0][0]);
    expect(said).toContain(TITLE);
    expect(said).toContain(MESSAGE);
  });

  it('keeps VoiceOver inside the modal and the screen is opaque (theme background), in both modes', async () => {
    const view = await render(modal());
    expect(screen.getByTestId('error-modal').props.accessibilityViewIsModal).toBe(true);
    expect(StyleSheet.flatten(screen.getByTestId('error-modal').props.style).backgroundColor).toBe(lightTheme.background);
    mockScheme = 'dark';
    await view.rerender(modal());
    expect(StyleSheet.flatten(screen.getByTestId('error-modal').props.style).backgroundColor).toBe(darkTheme.background);
  });

  it('long text scrolls on its own; the primary button stays outside the scroll area', async () => {
    const long = Array.from({ length: 60 }, (_, line) => `Linia ${line}`).join('\n');
    await render(modal({ message: long }));
    const scroll = screen.getByTestId('error-modal-scroll');
    expect(within(scroll).getByText(long)).toBeTruthy();
    expect(within(scroll).queryByRole('button')).toBeNull();
    expect(screen.getByRole('button', { name: 'Rozumiem' })).toBeTruthy();
  });

  it('fades in, never slides (reduced motion safe)', async () => {
    await render(modal());
    expect(screen.getByTestId('error-modal-modal').props.animationType).toBe('fade');
  });
});
