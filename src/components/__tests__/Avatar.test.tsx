import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import i18n from '@/i18n';

import { Avatar } from '@/components/Avatar';
import { AvatarGroup } from '@/components/AvatarGroup';
import { darkTheme, lightTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

const { avatar } = tokens.components;
const person = (n: number) => ({
  key: `p${n}`,
  name: `Person ${n}`,
  initial: String.fromCharCode(64 + n),
  colorIndex: n,
});

beforeEach(async () => {
  await i18n.changeLanguage('pl');
});

describe('Avatar (D15)', () => {
  it('shows initials on the neutral surfaceTertiary circle, md by default', async () => {
    await render(<Avatar name="Ola" initial="O" colorIndex={1} testID="a" />);
    expect(StyleSheet.flatten(screen.getByTestId('a').props.style)).toMatchObject({
      width: avatar.md,
      height: avatar.md,
      borderRadius: avatar.md / 2,
      backgroundColor: lightTheme.surfaceTertiary,
    });
    expect(StyleSheet.flatten(screen.getByText('O').props.style)).toMatchObject({
      ...tokens.typography.component.avatarInitials,
      color: lightTheme.textSecondary,
    });
  });

  it('ignores the colour index', async () => {
    await render(<Avatar name="Ola" initial="O" colorIndex={7} testID="a" />);
    expect(StyleSheet.flatten(screen.getByTestId('a').props.style).backgroundColor).toBe(lightTheme.surfaceTertiary);
  });

  it('uses the dark roles in dark mode', async () => {
    await render(
      <DarkThemeScope>
        <Avatar name="Ola" initial="O" colorIndex={0} testID="a" />
      </DarkThemeScope>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('a').props.style).backgroundColor).toBe(darkTheme.surfaceTertiary);
    expect(StyleSheet.flatten(screen.getByText('O').props.style).color).toBe(darkTheme.textSecondary);
  });

  it.each(['sm', 'md', 'lg', 'xl'] as const)('applies size %s from the token', async (size) => {
    await render(<Avatar name="Ola" initial="O" colorIndex={0} size={size} testID="a" />);
    expect(StyleSheet.flatten(screen.getByTestId('a').props.style)).toMatchObject({
      width: avatar[size],
      height: avatar[size],
    });
  });

  it('is labelled with the name as an image', async () => {
    await render(<Avatar name="Ola" initial="O" colorIndex={0} />);
    expect(screen.getByRole('image', { name: 'Ola' })).toBeTruthy();
  });

  it('shows the photo instead of the letter, and the letter again when it fails to load', async () => {
    await render(<Avatar name="Ola" initial="O" colorIndex={0} photoUri="file:///me.jpg" />);
    expect(screen.queryByText('O')).toBeNull();
    const photo = screen.getByTestId('avatar-photo');
    expect(photo.props.source).toEqual([{ uri: 'file:///me.jpg' }]);
    await fireEvent(photo, 'error', { nativeEvent: { error: 'boom' } });
    expect(screen.queryByTestId('avatar-photo')).toBeNull();
    expect(screen.getByText('O')).toBeTruthy();
  });
});

describe('AvatarGroup (AvatarStack)', () => {
  it('renders nothing for an empty list', async () => {
    await render(<AvatarGroup people={[]} testID="g" />);
    expect(screen.queryByTestId('g')).toBeNull();
  });

  it('shows up to 4 avatars at the sm size and no +N', async () => {
    await render(<AvatarGroup people={[1, 2, 3, 4].map(person)} />);
    for (const letter of ['A', 'B', 'C', 'D'])
      expect(screen.getByText(letter, { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText(/^\+/, { includeHiddenElements: true })).toBeNull();
    const ring = StyleSheet.flatten(
      screen.getByTestId('avatar-group-item-0', { includeHiddenElements: true }).props.style,
    );
    expect(ring.borderRadius).toBe(avatar.sm / 2 + avatar.borderWidth);
  });

  it('shows the first 4 and a +N chip on surfaceTertiary', async () => {
    await render(<AvatarGroup people={[1, 2, 3, 4, 5, 6, 7].map(person)} />);
    expect(avatar.stackMaxVisible).toBe(4);
    expect(screen.queryByText('E', { includeHiddenElements: true })).toBeNull();
    const plus = screen.getByText('+3', { includeHiddenElements: true });
    expect(StyleSheet.flatten(plus.props.style).color).toBe(lightTheme.textSecondary);
    expect(
      StyleSheet.flatten(screen.getByTestId('avatar-group-more', { includeHiddenElements: true }).props.style),
    ).toMatchObject({ backgroundColor: lightTheme.surfaceTertiary, marginLeft: -avatar.stackOverlap });
  });

  it('is one element listing every name', async () => {
    await render(<AvatarGroup people={[1, 2, 3, 4, 5].map(person)} testID="g" />);
    expect(screen.getByTestId('g').props.accessibilityLabel).toBe(
      'Uczestnicy: Person 1, Person 2, Person 3, Person 4, Person 5',
    );
    expect(screen.queryByRole('image')).toBeNull();
  });

  it('overlaps by stackOverlap with a 2 dp surface ring', async () => {
    await render(<AvatarGroup people={[1, 2].map(person)} />);
    const second = StyleSheet.flatten(
      screen.getByTestId('avatar-group-item-1', { includeHiddenElements: true }).props.style,
    );
    expect(second).toMatchObject({
      marginLeft: -avatar.stackOverlap,
      borderWidth: avatar.borderWidth,
      borderColor: lightTheme.surface,
    });
  });
});
