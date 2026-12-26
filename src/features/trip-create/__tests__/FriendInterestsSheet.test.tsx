import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/i18n';
import type { InterestTag } from '@/schemas';

import { FriendInterestsSheet } from '../FriendInterestsSheet';

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

type Props = Partial<React.ComponentProps<typeof FriendInterestsSheet>>;
const sheet = ({ visible = true, name = 'Ania', selected = [], ...rest }: Props = {}) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <FriendInterestsSheet visible={visible} name={name} selected={selected} onChange={jest.fn()} onDone={jest.fn()} onClose={jest.fn()} {...rest} />
  </SafeAreaProvider>
);

// The sheet is controlled; this holds the selection the way a card does.
function Controlled({ initial = [], onDone }: { initial?: InterestTag[]; onDone: () => void }) {
  const [selected, setSelected] = useState<InterestTag[]>(initial);
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <FriendInterestsSheet visible name="Ania" selected={selected} onChange={setSelected} onDone={onDone} onClose={jest.fn()} />
    </SafeAreaProvider>
  );
}

// The first render of a Modal loads react-native's lazy modules and is slow; pay it once, with its own timeout.
beforeAll(async () => {
  await render(sheet());
  screen.unmount();
}, 60_000);

beforeEach(async () => {
  await i18n.changeLanguage('pl');
});
afterEach(() => jest.restoreAllMocks());

describe('FriendInterestsSheet (friends-edit D5: interests are required)', () => {
  it('renders nothing while hidden', async () => {
    await render(sheet({ visible: false }));
    expect(screen.queryByText('Co lubi Ania?')).toBeNull();
  });

  it('asks what the friend likes, by name, as the header', async () => {
    await render(sheet({ name: 'Ania' }));
    expect(screen.getByRole('header', { name: 'Co lubi Ania?' })).toBeTruthy();
  });

  it('works with any name as typed, and falls back without one', async () => {
    const view = await render(sheet({ name: 'Zbigniew' }));
    expect(screen.getByRole('header', { name: 'Co lubi Zbigniew?' })).toBeTruthy();
    await view.rerender(sheet({ name: '' }));
    expect(screen.getByRole('header', { name: 'Co lubi ta osoba?' })).toBeTruthy();
    await view.rerender(sheet({ name: '   ' }));
    expect(screen.getByRole('header', { name: 'Co lubi ta osoba?' })).toBeTruthy();
  });

  it('says the answer is used for the day plans, and never calls it optional or offers to skip', async () => {
    await render(sheet());
    expect(screen.getByText('Na tej podstawie ułożymy plany dni.')).toBeTruthy();
    expect(screen.queryByText(/opcjonaln/i)).toBeNull();
    expect(screen.queryByText(/pomiń/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /pomiń|skip/i })).toBeNull();
  });

  it('shows the 17 interests as chips with icons, and a selected one is checked', async () => {
    await render(sheet({ selected: ['museums', 'beaches'] }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(17);
    expect(screen.getByRole('checkbox', { name: 'Muzea', checked: true })).toBeTruthy();
    expect(screen.getAllByTestId('chip-icon', { includeHiddenElements: true })).toHaveLength(15);
  });

  it('puts the chips in the scroll area and the button outside it, pinned', async () => {
    await render(sheet({ selected: ['museums'] }));
    const scroll = screen.getByTestId('bottom-sheet-scroll');
    expect(within(scroll).getAllByRole('checkbox')).toHaveLength(17);
    expect(within(scroll).queryByRole('button', { name: 'Gotowe (1)' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Gotowe (1)' })).toBeTruthy();
  });

  it('toggling a chip reports the new selection, adding and removing', async () => {
    const onChange = jest.fn();
    const view = await render(sheet({ selected: ['museums'], onChange }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Plaże' }));
    expect(onChange).toHaveBeenLastCalledWith(['museums', 'beaches']);
    await view.rerender(sheet({ selected: ['museums'], onChange }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Muzea' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('with none selected the button is disabled and says to pick at least one; it does nothing when pressed', async () => {
    const onDone = jest.fn();
    await render(sheet({ selected: [], onDone }));
    const button = screen.getByRole('button', { name: 'Wybierz co najmniej jedno' });
    expect(button).toBeDisabled();
    await fireEvent.press(button);
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.queryByText(/Gotowe/)).toBeNull();
  });

  it('with some selected the button counts them and calls onDone', async () => {
    const onDone = jest.fn();
    await render(sheet({ selected: ['museums', 'beaches'], onDone }));
    const button = screen.getByRole('button', { name: 'Gotowe (2)' });
    expect(button).toBeEnabled();
    await fireEvent.press(button);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('the count follows every tap and the button turns on at the first interest', async () => {
    const onDone = jest.fn();
    await render(<Controlled onDone={onDone} />);
    expect(screen.getByRole('button', { name: 'Wybierz co najmniej jedno' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Plaże' }));
    expect(screen.getByRole('button', { name: 'Gotowe (1)' })).toBeEnabled();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Muzea' }));
    expect(screen.getByRole('button', { name: 'Gotowe (2)' })).toBeEnabled();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Plaże' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Muzea' }));
    expect(screen.getByRole('button', { name: 'Wybierz co najmniej jedno' })).toBeDisabled();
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
    await render(sheet({ name: 'Ania', selected: ['museums'] }));
    expect(screen.getByRole('header', { name: 'What does Ania like?' })).toBeTruthy();
    expect(screen.getByText("We'll use this for the day plans.")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Done (1)' })).toBeTruthy();
  });

  it('English: with none selected it says to pick at least one', async () => {
    await i18n.changeLanguage('en');
    await render(sheet({ name: '', selected: [] }));
    expect(screen.getByRole('header', { name: 'What does this person like?' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pick at least one' })).toBeDisabled();
  });
});
