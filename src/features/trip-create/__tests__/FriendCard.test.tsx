import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { useState, type ComponentProps } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import i18n from '@/i18n';
import { interestColors, tokens } from '@/theme/tokens';

import { emptyFriend, withFoundFriend, type FriendDraft } from '../draft';
import { FriendCard } from '../FriendCard';

// friends-edit step 6, PHASE A: the contract of the new FriendCard (reference 1-empty.png, 2-typing.png, 5-complete.png).
// The card is presentational: it opens no sheet and keeps no friend of its own. The screen passes the friend and handles
// the callbacks; the card only remembers which of its states is shown (entry, named summary, linked).

jest.mock('@/hooks/useReduceMotion', () => ({ ...jest.requireActual('@/hooks/useReduceMotion'), useReduceMotion: jest.fn() }));

let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));

type Props = ComponentProps<typeof FriendCard>;

const LINKED = withFoundFriend(emptyFriend(), '5ZMRX8', { username: 'ola_b', interests: ['museums', 'beaches'] });

function handlers() {
  return { onNameChange: jest.fn(), onOpenInterests: jest.fn(), onOpenCode: jest.fn() };
}

const card = (props: Partial<Props> = {}) => (
  <FriendCard title="Znajomy 1" number={1} friend={emptyFriend()} testID="friend-1" {...handlers()} {...props} />
);

// The way the screen holds the name: typing changes what the card is given.
function Typing({ initial = emptyFriend(), ...rest }: Partial<Props> & { initial?: FriendDraft }) {
  const [friend, setFriend] = useState(initial);
  return card({ friend, onNameChange: (displayName) => setFriend((current) => ({ ...current, displayName })), ...rest });
}

const nameField = () => screen.getByLabelText('Znajomy 1');
const hasNameField = () => screen.queryByLabelText('Znajomy 1') !== null;
const typeName = (text: string) => fireEvent.changeText(nameField(), text);
const leaveName = () => fireEvent(nameField(), 'blur');
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const queryButton = (name: string | RegExp) => screen.queryByRole('button', { name });

// A target is at least 48 dp tall counting its hit slop (the way Chip and the sheets are tested).
function expectTarget(element: ReturnType<typeof button>) {
  const style = StyleSheet.flatten(element.props.style) as { minHeight?: number; height?: number };
  const slop = (element.props.hitSlop ?? {}) as { top?: number; bottom?: number };
  expect((style.minHeight ?? style.height ?? 0) + (slop.top ?? 0) + (slop.bottom ?? 0)).toBeGreaterThanOrEqual(tokens.layout.touchTarget);
}

beforeEach(async () => {
  mockScheme = 'light';
  jest.mocked(useReduceMotion).mockReturnValue(false);
  await i18n.changeLanguage('pl');
});
afterEach(() => jest.restoreAllMocks());

describe('FriendCard: entry (1-empty.png, 2-typing.png)', () => {
  it('has exactly one field, the name, labelled with the card title and an "Imię" placeholder', async () => {
    await render(card());
    expect(screen.getByTestId('friend-1').queryAll((node) => node.type === 'TextInput')).toHaveLength(1);
    expect(nameField().props.placeholder).toBe('Imię');
    expect(nameField().props.value).toBe('');
    // The friend code is no longer a field of the card: it is a row that opens a sheet.
    expect(screen.queryByLabelText('Kod znajomego')).toBeNull();
  });

  it('shows the number in the avatar, and the initial once a name is typed', async () => {
    await render(<Typing />);
    expect(within(screen.getByTestId('friend-avatar', { includeHiddenElements: true })).getByText('1', { includeHiddenElements: true })).toBeTruthy();
    await typeName('ola');
    expect(within(screen.getByTestId('friend-avatar', { includeHiddenElements: true })).getByText('O', { includeHiddenElements: true })).toBeTruthy();
    expect(within(screen.getByTestId('friend-avatar', { includeHiddenElements: true })).queryByText('1', { includeHiddenElements: true })).toBeNull();
    await typeName('   ');
    expect(within(screen.getByTestId('friend-avatar', { includeHiddenElements: true })).getByText('1', { includeHiddenElements: true })).toBeTruthy();
  });

  it('reports every typed text to the screen, as typed', async () => {
    const onNameChange = jest.fn();
    await render(card({ onNameChange }));
    await typeName('Kas');
    expect(onNameChange).toHaveBeenCalledWith('Kas');
  });

  it('offers "+ Dodaj zainteresowania" only once a non-blank name is typed, and never calls it optional', async () => {
    await render(<Typing />);
    expect(queryButton(/Dodaj zainteresowania/)).toBeNull();
    await typeName('   ');
    expect(queryButton(/Dodaj zainteresowania/)).toBeNull();
    await typeName('Kasia');
    expect(screen.getByText('+ Dodaj zainteresowania')).toBeTruthy();
    expect(button(/Dodaj zainteresowania/)).toBeTruthy();
    expect(screen.queryByText(/opcjonaln|pomiń/i)).toBeNull();
  });

  it('stays in entry while typing, without leaving the field', async () => {
    await render(<Typing />);
    await typeName('Kasia');
    expect(hasNameField()).toBe(true);
    expect(queryButton(/Edytuj imię/)).toBeNull();
  });

  it('pressing "+ Dodaj zainteresowania" asks the screen to open the interests', async () => {
    const onOpenInterests = jest.fn();
    await render(<Typing onOpenInterests={onOpenInterests} />);
    await typeName('Kasia');
    await fireEvent.press(button(/Dodaj zainteresowania/));
    expect(onOpenInterests).toHaveBeenCalledTimes(1);
  });

  it('shows the interests error under the "+ Dodaj zainteresowania" pill, and only once a name is typed', async () => {
    const view = await render(card({ interestsError: 'Wybierz co najmniej jedno.' }));
    expect(screen.queryByText('Wybierz co najmniej jedno.')).toBeNull();
    await view.unmount();
    await render(<Typing interestsError="Wybierz co najmniej jedno." />);
    await typeName('Kasia');
    expect(screen.getByText('Wybierz co najmniej jedno.')).toBeTruthy();
  });

  it('has a full-width row "Ma Travelo? Użyj kodu" at the bottom, which asks the screen to open the code sheet', async () => {
    const onOpenCode = jest.fn();
    await render(card({ onOpenCode }));
    expect(screen.getByText('Ma Travelo? Użyj kodu')).toBeTruthy();
    await fireEvent.press(button(/Ma Travelo\? Użyj kodu/));
    expect(onOpenCode).toHaveBeenCalledTimes(1);
  });

  it('shows the name error under the field', async () => {
    await render(card({ nameError: 'Wpisz imię' }));
    expect(screen.getByText('Wpisz imię')).toBeTruthy();
  });

  it('keeps the touch targets at 48 dp or more', async () => {
    await render(<Typing />);
    await typeName('Kasia');
    expect(nameField()).toHaveStyle({ minHeight: tokens.components.input.height });
    expect(tokens.components.input.height).toBeGreaterThanOrEqual(tokens.layout.touchTarget);
    expectTarget(button(/Dodaj zainteresowania/));
    expectTarget(button(/Ma Travelo\? Użyj kodu/));
  });
});

describe('FriendCard: named summary (5-complete.png)', () => {
  it('replaces the entry when the name field loses focus with a non-blank name', async () => {
    await render(<Typing />);
    await typeName('Kasia');
    await leaveName();
    expect(hasNameField()).toBe(false);
    expect(screen.getByText('Kasia')).toBeTruthy();
    expect(screen.getByText('Edytuj imię')).toBeTruthy();
    expect(queryButton(/Ma Travelo\? Użyj kodu/)).toBeNull();
  });

  it('shows the initial in the avatar', async () => {
    await render(<Typing />);
    await typeName('ola');
    await leaveName();
    expect(within(screen.getByTestId('friend-avatar', { includeHiddenElements: true })).getByText('O', { includeHiddenElements: true })).toBeTruthy();
  });

  it('stays in entry when the field loses focus with a blank name', async () => {
    await render(<Typing />);
    await leaveName();
    expect(hasNameField()).toBe(true);
    await typeName('   ');
    await leaveName();
    expect(hasNameField()).toBe(true);
    expect(queryButton(/Edytuj imię/)).toBeNull();
  });

  it('is shown at once for a card mounted with a name, and entry for one mounted without', async () => {
    const view = await render(card({ friend: { ...emptyFriend(), displayName: 'Kasia' } }));
    expect(hasNameField()).toBe(false);
    expect(button(/Edytuj imię/)).toBeTruthy();
    await view.unmount();
    await render(card());
    expect(hasNameField()).toBe(true);
  });

  it('names the person in the accessible name of the button, so several cards are told apart', async () => {
    await render(card({ friend: { ...emptyFriend(), displayName: 'Kasia' } }));
    expect(button(/Edytuj imię.*Kasia/)).toBeTruthy();
    expectTarget(button(/Edytuj imię/));
  });

  it('"Edytuj imię" returns to entry with the name in the field and the field focused', async () => {
    const focus = jest.mocked(TextInput.prototype.focus);
    focus.mockClear();
    await render(<Typing initial={{ ...emptyFriend(), displayName: 'Kasia' }} />);
    expect(hasNameField()).toBe(false);
    await fireEvent.press(button(/Edytuj imię/));
    expect(nameField().props.value).toBe('Kasia');
    await waitFor(() => expect(focus).toHaveBeenCalled());
    expect(queryButton(/Edytuj imię/)).toBeNull();
  });

  it('shows at most 3 interests with their icons, then "+N"', async () => {
    const friend = { ...emptyFriend(), displayName: 'Kasia', interests: ['museums', 'beaches', 'nightlife', 'cycling', 'landmarks'] as FriendDraft['interests'] };
    await render(card({ friend }));
    for (const tag of ['museums', 'beaches', 'nightlife'] as const) {
      expect(screen.getByTestId(`interest-pill-${tag}`)).toBeTruthy();
      expect(within(screen.getByTestId(`interest-pill-${tag}`)).getByTestId('interest-pill-icon', { includeHiddenElements: true })).toBeTruthy();
    }
    expect(screen.getByText('Muzea')).toBeTruthy();
    expect(screen.getByText('Plaże')).toBeTruthy();
    expect(screen.getByText('Imprezy i nocne życie')).toBeTruthy();
    expect(screen.queryByTestId('interest-pill-cycling')).toBeNull();
    expect(screen.queryByTestId('interest-pill-landmarks')).toBeNull();
    expect(screen.getByText('+2')).toBeTruthy();
  });

  it('shows no "+N" for 3 interests or fewer', async () => {
    const friend = { ...emptyFriend(), displayName: 'Kasia', interests: ['museums', 'beaches', 'nightlife'] as FriendDraft['interests'] };
    await render(card({ friend }));
    expect(screen.queryByText(/^\+\d/)).toBeNull();
  });

  it.each(['light', 'dark'] as const)('colours each interest pill by its category in %s mode', async (scheme) => {
    mockScheme = scheme;
    const friend = { ...emptyFriend(), displayName: 'Kasia', interests: ['beaches', 'museums'] as FriendDraft['interests'] };
    await render(card({ friend }));
    // beaches belongs to the nature group, museums to culture (GROUP_CATEGORY).
    expect(screen.getByTestId('interest-pill-beaches')).toHaveStyle({
      backgroundColor: interestColors.nature[scheme].background,
      borderColor: interestColors.nature[scheme].border,
    });
    expect(screen.getByTestId('interest-pill-museums')).toHaveStyle({
      backgroundColor: interestColors.culture[scheme].background,
      borderColor: interestColors.culture[scheme].border,
    });
  });

  it('ends the interests with "+ Dodaj więcej", which asks the screen to open them', async () => {
    const onOpenInterests = jest.fn();
    await render(card({ friend: { ...emptyFriend(), displayName: 'Kasia', interests: ['museums'] }, onOpenInterests }));
    expect(screen.getByText('+ Dodaj więcej')).toBeTruthy();
    expect(queryButton(/Dodaj zainteresowania/)).toBeNull();
    expectTarget(button(/Dodaj więcej/));
    await fireEvent.press(button(/Dodaj więcej/));
    expect(onOpenInterests).toHaveBeenCalledTimes(1);
  });

  it('with no interests shows "+ Dodaj zainteresowania" instead of "+ Dodaj więcej"', async () => {
    const onOpenInterests = jest.fn();
    await render(card({ friend: { ...emptyFriend(), displayName: 'Kasia' }, onOpenInterests }));
    expect(queryButton(/Dodaj więcej/)).toBeNull();
    await fireEvent.press(button(/Dodaj zainteresowania/));
    expect(onOpenInterests).toHaveBeenCalledTimes(1);
  });

  it('shows the interests error as text on the card', async () => {
    await render(card({ friend: { ...emptyFriend(), displayName: 'Kasia' }, interestsError: 'Wybierz co najmniej jedno.' }));
    expect(screen.getByText('Wybierz co najmniej jedno.')).toBeTruthy();
  });

  it('an invalid name returns the card to entry, with the error under the field', async () => {
    const view = await render(card({ friend: { ...emptyFriend(), displayName: 'Kasia' } }));
    expect(hasNameField()).toBe(false);
    await view.rerender(card({ friend: { ...emptyFriend(), displayName: 'Kasia' }, nameError: 'Imię może mieć do 40 znaków' }));
    expect(hasNameField()).toBe(true);
    expect(screen.getByText('Imię może mieć do 40 znaków')).toBeTruthy();
  });

  it('a name cleared on the screen (a blank one) also returns to entry', async () => {
    const view = await render(card({ friend: { ...emptyFriend(), displayName: 'Kasia' } }));
    await view.rerender(card({ friend: emptyFriend() }));
    expect(hasNameField()).toBe(true);
  });
});

describe('FriendCard: linked by a code (Z1)', () => {
  it('shows the initial, the name, "Używa Travelo" and the interests, without any way to edit them', async () => {
    await render(card({ friend: LINKED, linkedAction: { label: 'Odłącz', onPress: jest.fn() } }));
    expect(hasNameField()).toBe(false);
    expect(screen.getByText('ola_b')).toBeTruthy();
    expect(within(screen.getByTestId('friend-avatar', { includeHiddenElements: true })).getByText('O', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Używa Travelo')).toBeTruthy();
    expect(screen.getByTestId('interest-pill-museums')).toBeTruthy();
    expect(screen.getByTestId('interest-pill-beaches')).toBeTruthy();
    expect(queryButton(/Edytuj imię/)).toBeNull();
    expect(queryButton(/Dodaj więcej|Dodaj zainteresowania/)).toBeNull();
    expect(queryButton(/Ma Travelo\? Użyj kodu/)).toBeNull();
    // The pills are only a summary: pressing one does nothing.
    expect(queryButton(/Muzea/)).toBeNull();
  });

  it('has one text action, with the label the screen gives it, that is a 48 dp target', async () => {
    const onPress = jest.fn();
    await render(card({ friend: LINKED, linkedAction: { label: 'Odłącz', onPress } }));
    expectTarget(button(/Odłącz/));
    await fireEvent.press(button(/Odłącz/));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('uses the label the screen passes, whatever it is', async () => {
    await render(card({ friend: LINKED, linkedAction: { label: 'Usuń z podróży', onPress: jest.fn() } }));
    expect(button(/Usuń z podróży/)).toBeTruthy();
    expect(queryButton(/Odłącz/)).toBeNull();
  });

  it('shows no action when the screen passes none', async () => {
    await render(card({ friend: LINKED }));
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('a linked friend without interests shows no pills and no error', async () => {
    await render(card({ friend: { ...LINKED, interests: [] } }));
    expect(screen.queryByTestId('interest-pill-museums')).toBeNull();
    expect(screen.getByText('Używa Travelo')).toBeTruthy();
  });
});

describe('FriendCard: motion and layout', () => {
  it('eases the height of the card between states, and does not under reduced motion', async () => {
    const view = await render(card());
    expect(screen.getByTestId('friend-card-body').props.layout).toBeDefined();
    jest.mocked(useReduceMotion).mockReturnValue(true);
    await view.rerender(card());
    expect(screen.getByTestId('friend-card-body').props.layout).toBeUndefined();
  });

  it('separates the name field, the pills and the code row by layout.formFieldGap', async () => {
    await render(card());
    expect(screen.getByTestId('friend-card-fields')).toHaveStyle({ gap: tokens.layout.formFieldGap });
  });
});

describe('FriendCard in English', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('reads Edit name, + Add more, + Add interests, Has Travelo? Use their code, Uses Travelo', async () => {
    // Each state is mounted fresh: a card that is mounted with a name shows the summary at once.
    let view = await render(<Typing title="Friend 1" />);
    expect(screen.getByLabelText('Friend 1').props.placeholder).toBe('Name');
    expect(screen.getByText('Has Travelo? Use their code')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Friend 1'), 'Kasia');
    expect(screen.getByText('+ Add interests')).toBeTruthy();
    await view.unmount();
    view = await render(card({ title: 'Friend 1', friend: { ...emptyFriend(), displayName: 'Kasia', interests: ['museums'] } }));
    expect(button(/Edit name.*Kasia/)).toBeTruthy();
    expect(screen.getByText('Edit name')).toBeTruthy();
    expect(screen.getByText('+ Add more')).toBeTruthy();
    await view.unmount();
    view = await render(card({ title: 'Friend 1', friend: { ...emptyFriend(), displayName: 'Kasia' } }));
    expect(screen.getByText('+ Add interests')).toBeTruthy();
    await view.unmount();
    await render(card({ title: 'Friend 1', friend: LINKED, linkedAction: { label: 'Unlink', onPress: jest.fn() } }));
    expect(screen.getByText('Uses Travelo')).toBeTruthy();
  });
});
